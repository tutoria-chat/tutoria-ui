import { test, expect, pick } from './support/test';

/**
 * The path a manager and a professor walk to get one discipline working:
 * discipline → module and material → access key → students.
 * Each step checks what the dashboard sends to the API, which must survive any redesign.
 */
test.describe('setting up a discipline', () => {
  test('a manager creates a discipline', async ({ page, as, api }) => {
    await as('manager');
    await page.goto('/courses/create');

    await page.getByRole('textbox', { name: /Nome da Disciplina/ }).fill('Física Geral');
    await page.getByRole('textbox', { name: /Código/ }).fill('FIS1');
    await page.getByRole('textbox', { name: 'Descrição' }).fill('Mecânica clássica');
    await pick(page, page.getByRole('combobox', { name: /Duração da disciplina/ }), /6/);
    await page.getByRole('button', { name: 'Criar Disciplina' }).click();

    await expect.poll(() => api.callsTo('POST', /^\/api\/courses\/?$/).length).toBe(1);
    const sent = api.callsTo('POST', /^\/api\/courses\/?$/)[0].body as Record<string, unknown>;
    expect(sent).toMatchObject({ name: 'Física Geral', code: 'FIS1', universityId: 9, durationMonths: 6 });
  });

  test('the discipline page shows its modules, students and the other tabs', async ({ page, as }) => {
    await as('manager');
    await page.goto('/courses/14?tab=modules');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cálculo I');

    await expect(page.getByText('Limites').first()).toBeVisible();
    await expect(page.getByText('Derivadas').first()).toBeVisible();

    await page.goto('/courses/14?tab=students');
    await expect(page.getByText('ana.teste@e2e.test')).toBeVisible();
    await expect(page.getByText('E2E002')).toBeVisible();

    for (const tab of ['overview', 'professors', 'calendar', 'quiz-bank', 'assignments', 'grading', 'provas', 'settings']) {
      await page.goto(`/courses/14?tab=${tab}`);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Cálculo I');
      await page.waitForLoadState('networkidle');
    }
  });

  test('an old module link opens the module inside its discipline, with its material and access', async ({ page, as }) => {
    await as('professor');
    await page.goto('/modules/31');
    await expect(page).toHaveURL(/\/courses\/14\?.*focus=31/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cálculo I');
    const card = page.locator('#module-card-31');
    await expect(card.getByText('limites.pdf')).toBeVisible();

    await card.getByRole('button', { name: /Assistente e acesso/ }).click();
    // Wide screens dock the panel beside the outline.
    const panel = page.getByRole('complementary', { name: 'Limites' });
    await panel.getByRole('button', { name: 'Acesso' }).click();
    await expect(panel.getByText('Turma 2027.1')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Copiar link para alunos' })).toBeVisible();
  });

  test('a professor creates an access key for a module', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/tokens');
    await page.getByRole('button', { name: /Criar Chave/ }).first().click();

    const dialog = page.getByRole('dialog', { name: 'Criar Chave de Acesso' });
    await pick(page, dialog.getByRole('combobox', { name: 'Módulo' }), /Derivadas/);
    await dialog.getByRole('textbox', { name: 'Nome da Chave' }).fill('Turma da noite');
    await dialog.getByRole('button', { name: 'Criar Chave' }).click();

    await expect.poll(() => api.callsTo('POST', /^\/api\/moduleaccesstokens\/?$/).length).toBe(1);
    const sent = api.callsTo('POST', /^\/api\/moduleaccesstokens\/?$/)[0].body as Record<string, unknown>;
    expect(sent).toMatchObject({ moduleId: 32, name: 'Turma da noite', allowChat: true, allowFileAccess: true });
  });

  test('a manager adds one student to a discipline', async ({ page, as, api }) => {
    api.post('/api/students/import', { jobId: 1, totalRows: 1, createdCount: 1, enrolledCount: 1, skippedCount: 0, errorCount: 0, errors: [] });
    await as('manager');
    await page.goto('/students');
    await page.getByRole('button', { name: 'Adicionar aluno' }).click();

    const dialog = page.getByRole('dialog', { name: 'Adicionar aluno' });
    await pick(page, dialog.getByRole('combobox').first(), /Cálculo I/);
    await dialog.getByRole('textbox', { name: /^Nome/ }).fill('Diego');
    await dialog.getByRole('textbox', { name: 'Sobrenome' }).fill('Teste');
    await dialog.getByRole('textbox', { name: /E-mail/ }).fill('diego.teste@e2e.test');
    await dialog.getByRole('textbox', { name: /Matrícula/ }).fill('E2E004');
    await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click();

    await expect.poll(() => api.callsTo('POST', '/api/students/import').length).toBe(1);
    const raw = String(api.callsTo('POST', '/api/students/import')[0].body);
    expect(raw).toContain('name="courseId"');
    expect(raw).toContain('14');
    expect(raw).toContain('diego.teste@e2e.test');
    expect(raw).toContain('E2E004');
  });
});
