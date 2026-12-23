import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect } from './support/test';
import { UNIVERSITY_ID } from './support/auth';

/**
 * Pricing v3: the Calculadora (super admin), its customer PDF and the "Contrato e preço" section.
 * The mocked API answers with a test copy of the engine, so the numbers are the owner's reference
 * case: 7.400 chat only + 600 both, up to 100 messages, 24 corrections, 12 months.
 */

const lastBody = (calls: { body: unknown }[]) => calls[calls.length - 1]?.body as Record<string, unknown>;

async function fillReferenceCase(page: Page) {
  await page.getByRole('spinbutton', { name: 'Só Central de apoio', exact: true }).fill('7400');
  await page.getByRole('spinbutton', { name: 'Central de apoio e correção', exact: true }).fill('600');
}

/** Text drawn on the PDF pages (jsPDF writes every string as "(…) Tj"). */
function pdfText(path: string): string {
  const raw = readFileSync(path).toString('latin1');
  const parts: string[] = [];
  for (const m of raw.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) parts.push(m[1].replace(/\\(.)/g, '$1'));
  return parts.join('\n').replace(/\u00a0/g, ' ');
}

test.describe('Calculadora', () => {
  test('is in the super admin sidebar', async ({ page, as }) => {
    await as('super_admin');
    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: 'Calculadora' })).toHaveAttribute('href', '/admin/calculator');
  });

  test('is refused to an institution manager', async ({ page, as }) => {
    await as('manager');
    await page.goto('/admin/calculator');
    await expect(page.getByText('Esta página não está disponível para o seu perfil')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Calculadora' })).toHaveCount(0);
  });

  test('prices both modes from the server and shows every Licensed combination', async ({ page, as, api }) => {
    await as('super_admin');
    await page.goto('/admin/calculator');
    await expect(page.getByRole('heading', { level: 1, name: 'Calculadora' })).toBeVisible();
    await expect(page.getByText('Informe os alunos para ver os preços.')).toBeVisible();

    await fillReferenceCase(page);
    await expect(page.getByText('R$ 48.600,00').first()).toBeVisible(); // Por aluno, sem limite
    const grid = page.getByRole('table', { name: /Licenciado: valor por mês/ });
    await expect(grid.getByRole('columnheader')).toHaveCount(6); // corner + 16/24/32/48/60
    await expect(grid.getByRole('rowheader')).toHaveText([/Até 50/, /Até 100/, /Até 200/]);
    await expect(grid.getByText('R$ 15.600,00')).toBeVisible();
    await expect(grid.getByText('R$ 8.882,00')).toBeVisible(); // 50 messages, 16 corrections: the cheapest
    await expect(grid.getByText('Mais em conta')).toHaveCount(1);
    await expect(grid.getByText('Economia de R$ 33.000,00 por mês')).toBeVisible();

    // The default view never asks for internals and never shows them.
    const simulate = api.callsTo('POST', '/api/pricing/simulate');
    expect(simulate.every((c) => !('includeInternal' in c.query))).toBe(true);
    expect(lastBody(simulate)).toMatchObject({ chatOnlyStudents: 7400, bothStudents: 600, gradingOnlyStudents: 0, lengthMonths: 12, setupFee: 10000, chargeSetup: true });
    await expect(page.getByText('Bloco da plataforma')).toHaveCount(0);

    // A module without students leaves one axis only.
    await page.getByRole('spinbutton', { name: 'Só Central de apoio', exact: true }).fill('0');
    await page.getByRole('spinbutton', { name: 'Central de apoio e correção', exact: true }).fill('0');
    await page.getByRole('spinbutton', { name: 'Só correção', exact: true }).fill('600');
    await expect(grid.getByRole('rowheader')).toHaveCount(1);
    await expect(grid.getByText('R$ 5.952,00')).toBeVisible();
    await expect(page.getByText('R$ 2.400,00').first()).toBeVisible();
  });

  test('detail, negotiated price with the manual lock, internal view', async ({ page, as, api }) => {
    await as('super_admin');
    await page.goto('/admin/calculator');
    await fillReferenceCase(page);
    const grid = page.getByRole('table', { name: /Licenciado: valor por mês/ });
    await grid.getByRole('button', { name: /^Ver detalhes: R\$ 15\.600,00/ }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Licenciado · até 100 mensagens por mês · 24 correções por aluno por ano' })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Preço negociado: Só Central de apoio' })).toHaveValue('1,83');
    await expect(dialog.getByRole('textbox', { name: 'Preço negociado: Central de apoio e correção' })).toHaveValue('3,43');
    await expect(dialog).toContainText('R$ 187.200,00');
    await expect(dialog).toContainText('R$ 197.200,00');
    await expect(dialog).toContainText('14.400');

    // Negotiate below the minimum: the server flags it; the number of the minimum stays hidden.
    const price = dialog.getByRole('textbox', { name: 'Preço negociado: Só Central de apoio' });
    await price.fill('1,40');
    await price.press('Enter');
    await expect(dialog.getByText('Abaixo do mínimo', { exact: true })).toBeVisible();
    await expect(dialog.getByText('manual').first()).toBeVisible();
    expect(lastBody(api.callsTo('POST', '/api/pricing/simulate')).negotiated).toEqual({ 'licensed:100:24': { chatOnly: 1.4 } });
    await dialog.getByRole('button', { name: 'Voltar ao automático' }).click();
    await expect(price).toHaveValue('1,83');
    await page.keyboard.press('Escape');

    await page.getByRole('switch', { name: 'Visão interna' }).click();
    await expect.poll(() => api.callsTo('POST', '/api/pricing/simulate').some((c) => c.query.includeInternal === 'true')).toBe(true);
    await grid.getByRole('button', { name: /^Ver detalhes: R\$ 15\.600,00/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Bloco da plataforma');
    await expect(page.getByRole('dialog')).toContainText('R$ 0,63');
  });

  test('exports the customer PDF: saves first, numbers right, nothing internal', async ({ page, as, api }) => {
    await as('super_admin');
    await page.goto('/admin/calculator');
    await page.getByRole('textbox', { name: 'Nome da instituição nova' }).fill('Faculdade Exemplo');
    await fillReferenceCase(page);
    const grid = page.getByRole('table', { name: /Licenciado: valor por mês/ });
    await expect(grid.getByText('R$ 15.600,00')).toBeVisible();
    // Compare the reference option and "Por aluno, sem limite".
    await grid.getByRole('button', { name: /^Ver detalhes: R\$ 15\.600,00/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Comparar', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Comparar', exact: true }).first().click(); // the per-student card
    await expect(page.getByRole('button', { name: 'Comparar (2/4)' })).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar PDF' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^Simulacao-Tutoria-Faculdade-Exemplo-\d{4}-\d{2}-\d{2}\.pdf$/);

    const saved = api.callsTo('POST', '/api/pricing/simulations');
    expect(saved).toHaveLength(1);
    expect(lastBody(saved)).toMatchObject({ institutionName: 'Faculdade Exemplo', selectedScenarios: ['licensed:100:24', 'per_student'] });

    // E2E_SAVE_PDF=<path> keeps a copy to look at.
    if (process.env.E2E_SAVE_PDF) await file.saveAs(process.env.E2E_SAVE_PDF);
    const text = pdfText(await file.path());
    for (const expected of ['Simulação de investimento', 'Simulação nº 00001', 'Válida por 30 dias', 'Faculdade Exemplo',
      'R$ 1,83', 'R$ 3,43', 'R$ 15.600,00', 'R$ 187.200,00', 'R$ 197.200,00', 'R$ 48.600,00', 'Comparativo',
      'Cronograma de pagamentos', 'Condições', 'até 3 tentativas de correção por dia, 7 no total, por prova',
      'até 6 tentativas de correção por dia, 15 no total, por prova', '1 correção = 1 prova inteira de um aluno', 'Página 1 de']) {
      expect(text, `PDF should contain "${expected}"`).toContain(expected);
    }
    for (const forbidden of [/4\.990/, /4990/, /bloco/i, /m[íi]nimo/i, /ponto de virada/i, /%/, /mensagens esperadas/i,
      /openai|anthropic|gemini|claude|gpt|aws|azure|amazon/i, /custo/i]) {
      expect(text, `PDF must not contain ${forbidden}`).not.toMatch(forbidden);
    }
    const emails = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
    expect(new Set(emails)).toEqual(new Set(['servico@tutoria40.com.br']));

    // Exporting again without changes doesn't save a second time.
    const again = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar PDF' }).click();
    await again;
    expect(api.callsTo('POST', '/api/pricing/simulations')).toHaveLength(1);
    expect(api.callsTo('PUT', /\/api\/pricing\/simulations\/\d+/)).toHaveLength(0);
  });

  test('saved simulations reopen, duplicate and delete', async ({ page, as, api, world }) => {
    await as('super_admin');
    world.simulations.push({
      id: 77, number: 5, institutionName: 'Faculdade Salva', universityId: null, createdAt: '2026-12-10T10:00:00Z', updatedAt: null,
      input: { chatOnlyStudents: 8000, bothStudents: 0, gradingOnlyStudents: 0, lengthMonths: 6, setupFee: 10000, chargeSetup: true },
      results: null, selectedScenarios: [],
    });
    await page.goto('/admin/calculator');
    await page.getByRole('button', { name: 'Simulações salvas' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Nº 5 · Faculdade Salva');
    await dialog.getByRole('button', { name: 'Duplicar a simulação nº 5' }).click();
    await expect.poll(() => api.callsTo('POST', '/api/pricing/simulations/77/duplicate').length).toBe(1);
    await dialog.getByRole('button', { name: 'Abrir' }).first().click();
    await expect(page.getByRole('spinbutton', { name: 'Só Central de apoio', exact: true })).toHaveValue('8000');
    await expect(page.getByText('Simulação nº 5')).toBeVisible();
  });
});

test.describe('Contrato e preço', () => {
  test('new Licensed contract with the institution message cap', async ({ page, as, api }) => {
    await as('super_admin');
    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=contract`);
    await expect(page.getByText(/não tem contrato e funciona como hoje/)).toBeVisible();
    await page.getByRole('button', { name: 'Novo contrato' }).click();
    await fillReferenceCase(page);
    await page.getByRole('radio', { name: /Limite da instituição/ }).check();
    await expect(page.getByRole('button', { name: 'Editar à mão: Preço: Só Central de apoio' })).toContainText('R$ 1,83');
    await expect(page.getByRole('button', { name: 'Editar à mão: Valor por mês' })).toContainText('R$ 15.600,00');
    await page.getByRole('button', { name: 'Salvar contrato' }).click();

    await expect.poll(() => api.callsTo('POST', `/api/universities/${UNIVERSITY_ID}/contracts`).length).toBe(1);
    expect(lastBody(api.callsTo('POST', `/api/universities/${UNIVERSITY_ID}/contracts`))).toMatchObject({
      pricingMode: 'Licensed', chatOnlyStudents: 7400, bothStudents: 600, gradingOnlyStudents: 0, messageLimitPerStudent: 100,
      messageCapScope: 'institution', correctionsPerStudentPerYear: 24, lengthMonths: 12, priceChatOnly: 1.83, priceBoth: 3.43,
      monthlyTotal: 15600, contractTotal: 187200, correctionsIncluded: 14400, manualFields: [], confirmBelowMinimum: false,
    });
    await expect(page.getByText('Licenciado').first()).toBeVisible();
    await expect(page.getByText('Até 100 mensagens por aluno por mês · Limite da instituição')).toBeVisible();
  });

  test('a manual price below the minimum asks for confirmation, then saves with it', async ({ page, as, api }) => {
    await as('super_admin');
    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=contract`);
    await page.getByRole('button', { name: 'Novo contrato' }).click();
    await fillReferenceCase(page);
    await page.getByRole('button', { name: 'Editar à mão: Preço: Só Central de apoio' }).click();
    const input = page.getByRole('textbox', { name: 'Preço: Só Central de apoio' });
    await input.fill('1,40');
    await input.press('Enter');
    await expect(page.getByText('Abaixo do mínimo', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Salvar contrato' }).click();

    await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toContainText('Preço abaixo do mínimo');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect.poll(() => api.callsTo('POST', `/api/universities/${UNIVERSITY_ID}/contracts`).length).toBe(2);
    expect(lastBody(api.callsTo('POST', `/api/universities/${UNIVERSITY_ID}/contracts`))).toMatchObject({
      priceChatOnly: 1.4, manualFields: ['priceChatOnly'], confirmBelowMinimum: true,
    });
  });

  test('"Usar no contrato" brings the chosen option to the institution', async ({ page, as }) => {
    await as('super_admin');
    await page.goto('/admin/calculator');
    await page.getByRole('combobox', { name: 'Instituição' }).click();
    await page.getByRole('option', { name: /Uniteste/ }).click();
    await fillReferenceCase(page);
    const grid = page.getByRole('table', { name: /Licenciado: valor por mês/ });
    await grid.getByRole('button', { name: /^Ver detalhes: R\$ 15\.600,00/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usar no contrato' }).click();
    await expect(page).toHaveURL(new RegExp(`/universities/${UNIVERSITY_ID}/edit\\?section=contract`));
    await expect(page.getByRole('heading', { name: 'Novo contrato' })).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Só Central de apoio', exact: true })).toHaveValue('7400');
    await expect(page.getByRole('button', { name: 'Editar à mão: Valor por mês' })).toContainText('R$ 15.600,00');
  });

  test('a new contract starts on the Brazilian day, also after 21:00', async ({ page, as }) => {
    await as('super_admin');
    await page.clock.setFixedTime(new Date('2026-12-23T02:44:00Z')); // 22/12, 23:44 in Brasília
    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=contract`);
    await page.getByRole('button', { name: 'Novo contrato' }).click();
    await expect(page.getByLabel('Início do contrato')).toHaveValue('2026-12-22');
  });

  test('ending a contract asks first and returns the institution to no contract', async ({ page, as, api, world }) => {
    await as('super_admin');
    world.contracts.push({
      id: 500, universityId: UNIVERSITY_ID, pricingMode: 'PerStudentUnlimited', status: 'active', chatOnlyStudents: 300, bothStudents: 0,
      gradingOnlyStudents: 0, messageLimitPerStudent: null, messageCapScope: 'student', correctionsPerStudentPerYear: null, lengthMonths: 6,
      startsAt: '2026-08-01T00:00:00Z', endsAt: '2027-02-01T00:00:00Z', priceChatOnly: 6, priceBoth: 0, priceGradingOnly: 0,
      monthlyTotal: 1800, contractTotal: 10800, setupFee: 10000, chargeSetup: true, correctionsIncluded: null, correctionsTopUps: 0,
      manualFields: [], belowMinimumConfirmed: false, setupOverrideConfirmed: false, billingNote: null, createdAt: null, updatedAt: null,
      endedAt: null, endReason: null, topUps: [],
    });
    world.university.pricingMode = 'PerStudentUnlimited';
    world.university.hasContract = true;
    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=contract`);
    // Stored at midnight UTC; the screen must not show the day before.
    await expect(page.getByText(/01\/08\/2026 a 01\/02\/2027/)).toBeVisible();
    await page.getByRole('button', { name: 'Encerrar contrato' }).click();
    await page.getByRole('textbox', { name: 'Motivo (opcional)' }).fill('Fim do piloto');
    await page.getByRole('dialog').getByRole('button', { name: 'Encerrar contrato' }).click();
    await expect.poll(() => api.callsTo('POST', `/api/universities/${UNIVERSITY_ID}/contracts/500/end`).length).toBe(1);
    expect(lastBody(api.callsTo('POST', `/api/universities/${UNIVERSITY_ID}/contracts/500/end`))).toEqual({ reason: 'Fim do piloto' });
    await expect(page.getByText(/não tem contrato e funciona como hoje/)).toBeVisible();
    await expect(page.getByText('Contratos anteriores')).toBeVisible();
  });
});

test.describe('universities: mode label and create toggles', () => {
  test('list and detail show how the institution pays', async ({ page, as }) => {
    await as('super_admin');
    await page.goto('/universities');
    await expect(page.getByText('Por aluno, sem limite').first()).toBeVisible();
    await expect(page.getByText('(sem contrato)').first()).toBeVisible();
    await page.goto(`/universities/${UNIVERSITY_ID}`);
    await expect(page.getByText('Forma de cobrar')).toBeVisible();
  });

  test('create sends the module toggles and the daily limit', async ({ page, as, api }) => {
    await as('super_admin');
    api.post('/api/universities/', ({ body }) => ({ status: 201, json: { id: 55, ...body } }));
    await page.goto('/universities/create');
    await page.locator('#name').fill('Faculdade Nova');
    await page.locator('#code').fill('NOVA');
    await page.getByRole('switch', { name: 'Provas (avaliações oficiais)' }).click();
    await page.getByRole('spinbutton', { name: 'Limite diário de mensagens do tutor' }).fill('40');
    await page.getByRole('button', { name: 'Criar Instituição de Ensino' }).click();
    await expect.poll(() => api.callsTo('POST', '/api/universities/').length).toBe(1);
    expect(lastBody(api.callsTo('POST', '/api/universities/'))).toMatchObject({
      name: 'Faculdade Nova', code: 'NOVA', hasTutorChat: true, hasExams: true, dailyChatMessageLimit: 40,
    });
  });
});
