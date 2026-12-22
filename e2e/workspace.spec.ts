import { test, expect } from './support/test';

/**
 * The redesigned staff experience (plan section 11): a home that says what needs the
 * professor, a course workspace with a setup checklist, one corrections inbox, and one
 * page for every integration.
 */
test.describe('home', () => {
  test('a professor sees what needs them today', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Paulo');
    await expect(page.getByRole('link', { name: /2\s*correções/ })).toBeVisible();

    const course = page.getByRole('link', { name: /Cálculo I/ }).filter({ hasText: 'alunos' });
    await expect(course).toContainText('3 alunos');
    await expect(course).toContainText('2 para corrigir');
    await expect(course).toContainText('Pronta para os alunos');

    await expect(page.getByRole('heading', { name: 'Para corrigir' })).toBeVisible();
    await expect(page.getByText('Ana Teste')).toBeVisible();
    await expect(page.getByText('Lista 1').first()).toBeVisible();
    expect(api.callsTo('GET', '/api/staff/home').length).toBe(1);
  });

  test('a manager sees the institution and its usage, never the AI cost', async ({ page, as }) => {
    await as('manager');
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Disciplinas da instituição' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Uso nos últimos 30 dias' })).toBeVisible();
    await expect(page.getByText(/custo/i)).toHaveCount(0);
    await expect(page.getByText('$')).toHaveCount(0);
  });

  test('the home still lists courses when the API has no staff endpoint yet', async ({ page, as, api }) => {
    await as('professor');
    api.get('/api/staff/home', { status: 404, json: { message: 'not found' } });
    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: /Cálculo I/ }).filter({ hasText: 'alunos' })).toBeVisible();
    await expect(page.getByText('Disponível após a atualização da API').first()).toBeVisible();
  });
});

test.describe('course workspace', () => {
  test('opens on the overview with the setup checklist and its next step', async ({ page, as }) => {
    await as('manager');
    await page.goto('/courses/15');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Introdução à Programação');
    await expect(page.getByRole('navigation', { name: 'Áreas da disciplina' }).getByRole('link', { name: 'Visão geral' })).toHaveAttribute('aria-current', 'page');

    await expect(page.getByText('Deixe a disciplina pronta para os alunos')).toBeVisible();
    await expect(page.getByText('1 de 5 passos').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar material' })).toBeVisible();

    await page.getByRole('button', { name: 'Adicionar alunos' }).click();
    await expect(page).toHaveURL(/tab=students/);
    await expect(page.getByRole('navigation', { name: 'Áreas da disciplina' }).getByRole('link', { name: /^Pessoas/ })).toHaveAttribute('aria-current', 'page');
  });

  test('a finished course says it is ready', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14?tab=overview');
    await expect(page.getByText('Disciplina pronta para os alunos')).toBeVisible();
  });

  test('activities group tasks, exams, the question bank and assisted grading', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14');
    await page.getByRole('link', { name: 'Atividades', exact: true }).click();
    const kinds = page.getByRole('navigation', { name: 'Tipos de atividade' });
    for (const name of [/^Tarefas/, /^Provas/, /^Banco de Questões/, /^Correção assistida/]) {
      await expect(kinds.getByRole('link', { name })).toBeVisible();
    }
    await kinds.getByRole('link', { name: /^Provas/ }).click();
    await expect(page.getByRole('button', { name: 'Nova prova' })).toBeVisible();
    await expect(page).toHaveURL(/tab=provas/);
  });

  test('a feature outside the plan shows why instead of disappearing', async ({ page, as, world }) => {
    world.university.hasExams = false;
    await as('professor');
    await page.goto('/courses/14?tab=provas');
    await expect(page.getByText('Provas não estão no plano da instituição')).toBeVisible();
  });

  test('old links to a course tab still open that tab', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14?tab=quiz-bank');
    await expect(page.getByRole('link', { name: /^Banco de Questões/ })).toHaveAttribute('aria-current', 'page');
  });
});

test.describe('corrections inbox', () => {
  test('lists exams to grade and appeals, filterable by kind', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/corrections');
    await expect(page.getByRole('heading', { level: 1, name: 'Correções' })).toBeVisible();
    await expect(page.getByText('Ana Teste')).toBeVisible();
    await expect(page.getByText('Bruno Teste')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Corrigir: Ana Teste/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Responder: Bruno Teste/ })).toBeVisible();

    await page.getByRole('link', { name: /^Contestações/ }).click();
    await expect(page).toHaveURL(/kind=appeal/);
    await expect(page.getByText('Ana Teste')).toHaveCount(0);
    await expect(page.getByText('Bruno Teste')).toBeVisible();
    expect(api.callsTo('GET', '/api/staff/corrections').some((c) => c.query.kind === 'appeal')).toBe(true);
  });

  test('says when everything is done', async ({ page, as, world }) => {
    world.corrections = [];
    await as('professor');
    await page.goto('/corrections');
    await expect(page.getByText('Tudo em dia')).toBeVisible();
  });
});

test.describe('integrations hub', () => {
  test('explains every way to connect and opens each one', async ({ page, as }) => {
    await as('manager');
    await page.goto('/integrations');
    for (const name of ['Moodle (plugins)', 'LTI 1.3 (qualquer AVA)', 'Link ou incorporação (chaves de acesso)', 'Notas para o sistema acadêmico']) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
    }
    await page.getByRole('link', { name: /Link ou incorporação/ }).click();
    await expect(page).toHaveURL(/section=keys/);
    await expect(page.getByRole('button', { name: /Criar Chave/ }).first()).toBeVisible();
  });

  test('the Moodle plugin link to the grading setup still works', async ({ page, as }) => {
    await as('manager');
    await page.goto('/ava?tab=grading');
    await expect(page).toHaveURL(/\/integrations\?section=moodle&tab=grading/);
    await expect(page.getByRole('tab', { name: /Assistente de Correção/ })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('module outline and panel', () => {
  test('a ready course opens on its content', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14');
    await expect(page).toHaveURL(/tab=modules/);
    await expect(page.getByRole('button', { name: 'Pronta para os alunos' })).toBeVisible();
    const outline = page.locator('ol[aria-label="Módulos da disciplina"]');
    await expect(outline.locator('li').first()).toContainText('Limites');
    await expect(page.locator('#module-card-31')).toContainText('Instruções próprias');
    await expect(page.locator('#module-card-32')).toContainText('Instruções da disciplina');
    await expect(page.locator('#module-card-32').getByRole('button', { name: 'Gerar link de Derivadas' })).toBeVisible();
  });

  test('the student link is copied straight from the outline', async ({ page, context, as, api }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await as('professor');
    await page.goto('/courses/14?tab=modules');
    await page.getByRole('button', { name: 'Copiar link de Limites' }).click();
    await expect(page.getByText('Link dos alunos copiado')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/\?module_token=/);
    expect(copied).not.toMatch(/tutoria_token|session/);
    // A module without a key opens its access section instead.
    await page.getByRole('button', { name: 'Gerar link de Derivadas' }).click();
    await expect(page).toHaveURL(/module=32&panel=access/);
    void api;
  });

  test('on a wide screen the module panel sits beside the outline; on a laptop it slides over', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules&module=31&panel=assistant');
    await expect(page.getByRole('complementary', { name: 'Limites' })).toBeVisible();
    await expect(page.locator('#module-card-31')).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole('dialog', { name: 'Limites' })).toBeVisible();
  });

  test('on an ultrawide screen the assistant can be tried live beside its editor', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules&module=31&panel=assistant');
    // 1512px (16" laptop): outline + editor only.
    await expect(page.getByRole('complementary', { name: 'Limites' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Testar assistente' })).toHaveCount(0);

    await page.setViewportSize({ width: 2560, height: 1080 });
    const pane = page.getByRole('complementary', { name: 'Testar assistente' });
    const frame = pane.locator('iframe[title="Teste do assistente de Limites"]');
    await expect(frame).toHaveAttribute('src', /module_token=.+&mode=test/);
    await expect(page.locator('#module-card-31')).toBeVisible();

    // Closing it is remembered.
    await pane.getByRole('button', { name: 'Fechar teste' }).click();
    await expect(pane).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('complementary', { name: 'Limites' })).toBeVisible();
    await expect(pane).toHaveCount(0);
    await page.getByRole('button', { name: 'Mostrar teste ao lado' }).click();
    await expect(frame).toBeVisible();

    // A module without a key points to where the link is created.
    await page.goto('/courses/14?tab=modules&module=32&panel=assistant');
    await pane.getByRole('button', { name: 'Gerar link' }).click();
    await expect(page).toHaveURL(/module=32&panel=access/);
  });

  test('a module follows the course instructions or gets its own, from the panel', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules&module=32&panel=assistant');
    const panel = page.getByRole('complementary', { name: 'Derivadas' });
    await expect(panel.getByRole('radio', { name: /Usar as instruções da disciplina/ })).toBeChecked();
    await expect(panel.getByText('Explique passo a passo, com exemplos.')).toBeVisible();

    await panel.getByRole('radio', { name: /Instruções próprias para este módulo/ }).check();
    await panel.getByLabel('Como o assistente deve ajudar neste módulo').fill('Só dicas, nunca a resposta final.');
    await panel.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/modules/32').length).toBe(1);
    expect(api.callsTo('PUT', '/api/modules/32')[0].body).toMatchObject({ systemPrompt: 'Só dicas, nunca a resposta final.', tutorLanguage: 'pt-br' });

    await panel.getByRole('radio', { name: /Usar as instruções da disciplina/ }).check();
    await panel.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/modules/32').length).toBe(2);
    expect(api.callsTo('PUT', '/api/modules/32')[1].body).toMatchObject({ systemPrompt: '' });
  });

  test('the course assistant tab edits the default every module follows', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=assistant');
    const field = page.getByRole('textbox', { name: 'Instruções da disciplina' });
    await expect(field).toHaveValue('Explique passo a passo, com exemplos.');
    await field.fill('Use exemplos de engenharia.');
    await page.getByRole('button', { name: 'Salvar instruções' }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/courses/14/assistant').length).toBe(1);
    expect(api.callsTo('PUT', '/api/courses/14/assistant')[0].body).toEqual({ instructions: 'Use exemplos de engenharia.' });
    await expect(page.getByText('Segue a disciplina').first()).toBeVisible();
  });

  test('modules can be reordered', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules');
    await page.getByRole('button', { name: 'Mais ações para Derivadas' }).click();
    await page.getByRole('menuitem', { name: 'Mover para cima' }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/courses/14/modules/order').length).toBe(1);
    expect(api.callsTo('PUT', '/api/courses/14/modules/order')[0].body).toEqual({ moduleIds: [32, 31] });
    await expect(page.locator('ol[aria-label="Módulos da disciplina"] > li').first()).toContainText('Derivadas');
  });

  test('a task added from a module is placed in that module', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules');
    await page.locator('#module-card-32').getByRole('button', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: 'Tarefa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nova Tarefa' });
    await expect(dialog.getByRole('combobox', { name: 'Módulo' })).toContainText('Derivadas');
    await expect(page).toHaveURL(/tab=assignments/);
    void api;
  });

  test('access keys are created and shared from the module panel', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules&module=31&panel=access');
    const panel = page.getByRole('complementary', { name: 'Limites' });
    await expect(panel.getByText('Turma 2027.1')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Código para incorporar' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Testar como aluno' })).toBeVisible();
    await expect(panel.getByText(/sessão de aluno/)).toHaveCount(0);
  });
});

test.describe('module outline: found on dev', () => {
  test('saving a module in the panel refreshes the course assistant list', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14?tab=assistant');
    await expect(page.getByText('Instruções próprias').first()).toBeVisible();
    await page.getByRole('button', { name: 'Editar o assistente de Limites' }).click();
    const panel = page.getByRole('dialog', { name: 'Limites' });
    await panel.getByRole('radio', { name: /Usar as instruções da disciplina/ }).check();
    await panel.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Instruções próprias', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Segue a disciplina', { exact: true })).toHaveCount(2);
  });

  test('a file being processed turns ready without a reload', async ({ page, as, world }) => {
    world.files[0].processingStatus = 'processing';
    await as('professor');
    await page.goto('/courses/14?tab=modules');
    const card = page.locator('#module-card-31');
    await expect(card.getByText('Processando')).toBeVisible();
    world.files[0].processingStatus = 'ready';
    await expect(card.getByText('Pronto')).toBeVisible({ timeout: 15000 });
  });
});
