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
    await expect(page.getByRole('link', { name: 'Enviar material' })).toHaveAttribute('href', '/modules/33');

    await page.getByRole('button', { name: 'Adicionar alunos' }).click();
    await expect(page).toHaveURL(/tab=students/);
    await expect(page.getByRole('navigation', { name: 'Áreas da disciplina' }).getByRole('link', { name: /^Pessoas/ })).toHaveAttribute('aria-current', 'page');
  });

  test('a finished course says it is ready', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/14');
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
