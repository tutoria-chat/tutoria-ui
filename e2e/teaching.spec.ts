import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/test';
import { formField } from './support/mock-api';

/**
 * What a professor does inside a discipline once it exists: modules and material,
 * tasks and exams. Each test checks the request the dashboard sends to the API.
 */

const PDF = { name: 'derivadas.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') };

test.describe('modules and material', () => {
  test('a professor creates a module from the discipline in one step', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/modules/create?courseId=14');
    await expect(page).toHaveURL(/\/courses\/14/);

    const dialog = page.getByRole('dialog', { name: 'Novo módulo' });
    await dialog.getByLabel('Nome').fill('Integrais');
    await expect(dialog.getByLabel('Código')).toHaveValue('CALC1-M3');
    await dialog.getByRole('button', { name: 'Criar módulo' }).click();

    await expect.poll(() => api.callsTo('POST', /^\/api\/modules\/?$/).length).toBe(1);
    expect(api.callsTo('POST', /^\/api\/modules\/?$/)[0].body).toMatchObject({
      name: 'Integrais',
      code: 'CALC1-M3',
      courseId: 14,
      systemPrompt: '',
      tutorLanguage: 'pt-br',
    });
    await expect(page.locator('ol[aria-label="Módulos da disciplina"]').getByRole('button', { name: /^Integrais/ })).toBeVisible();
  });

  test('a professor uploads a file to a module without leaving the discipline', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=modules');
    const card = page.locator('#module-card-32');
    await expect(card.getByRole('button', { name: /^Derivadas/ })).toHaveAttribute('aria-expanded', 'true');
    await card.getByRole('button', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();

    const dialog = page.getByRole('dialog', { name: 'Enviar Arquivo' });
    await dialog.locator('input[type=file]').setInputFiles(PDF);
    await dialog.getByRole('button', { name: 'Enviar Arquivo' }).click();

    await expect.poll(() => api.callsTo('POST', '/api/files').length).toBe(1);
    const body = api.callsTo('POST', '/api/files')[0].body;
    expect(formField(body, 'ModuleId')).toBe('32');
    expect(formField(body, 'Name')).toBe('derivadas.pdf');
    expect(String(body)).toContain('filename="derivadas.pdf"');
    await expect(card.getByText('derivadas.pdf')).toBeVisible();
  });
});

/** Opens one of the dashboard's date pickers and chooses the 15th of the current month, next year. */
async function pickDayNextYear(page: Page, trigger: Locator): Promise<number> {
  const year = new Date().getFullYear() + 1;
  await trigger.click();
  await page.getByRole('combobox', { name: 'Choose the Year' }).selectOption(String(year));
  await page.getByRole('grid').getByRole('button', { name: /15th/ }).click();
  await page.keyboard.press('Escape');
  return year;
}

test.describe('tasks', () => {
  test('a professor creates a task due next year and publishes it', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=assignments');
    await page.getByRole('button', { name: 'Nova Tarefa' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nova Tarefa' });
    await dialog.getByPlaceholder('Título da tarefa').fill('Lista 1 de derivadas');
    await dialog.getByPlaceholder('Descreva os requisitos da tarefa...').fill('Resolva os exercícios 1 a 10.');
    const year = await pickDayNextYear(page, dialog.getByRole('button', { name: 'Escolha data e hora' }));
    await dialog.locator('input[type=file]').first().setInputFiles(PDF);
    await dialog.getByRole('button', { name: 'Criar Tarefa' }).click();

    await expect.poll(() => api.callsTo('POST', '/api/assignments').length).toBe(1);
    const body = api.callsTo('POST', '/api/assignments')[0].body;
    expect(formField(body, 'CourseId')).toBe('14');
    expect(formField(body, 'Title')).toBe('Lista 1 de derivadas');
    expect(formField(body, 'Description')).toBe('Resolva os exercícios 1 a 10.');
    expect(formField(body, 'DueDate')).toMatch(new RegExp(`^${year}-`));
    expect(String(body)).toContain('name="File"; filename="derivadas.pdf"');

    await expect(page.getByText('Lista 1 de derivadas')).toBeVisible();
    await expect(page.getByText('Rascunho')).toBeVisible();

    await page.getByRole('switch').click();
    await expect.poll(() => api.callsTo('POST', /^\/api\/assignments\/\d+\/publish$/).length).toBe(1);
    await expect(page.getByText('Publicado')).toBeVisible();
  });
});

test.describe('exams', () => {
  test('a professor creates an exam and adds a question', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/courses/14?tab=provas');
    await page.getByRole('button', { name: 'Nova prova' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nova prova' });
    await dialog.getByRole('textbox', { name: 'Título' }).fill('Prova 1');
    await dialog.getByRole('radio', { name: /Manual/ }).check();
    await dialog.getByRole('spinbutton', { name: 'Tempo limite (minutos)' }).fill('90');
    await dialog.getByRole('switch', { name: 'Embaralhar questões' }).click();
    await dialog.getByRole('button', { name: 'Criar prova' }).click();

    await expect.poll(() => api.callsTo('POST', '/api/exams').length).toBe(1);
    expect(api.callsTo('POST', '/api/exams')[0].body).toEqual({
      courseId: 14,
      moduleId: null,
      title: 'Prova 1',
      instructions: null,
      availabilityMode: 'manual',
      opensAt: null,
      closesAt: null,
      timeLimitMinutes: 90,
      maxAttempts: 1,
      shuffleQuestions: true,
      shuffleOptions: false,
    });
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Múltipla escolha' }).click();

    const question = page.getByRole('dialog', { name: /Nova questão/ });
    await question.getByRole('textbox', { name: 'Enunciado' }).fill('Qual é a derivada de x²?');
    for (const [letter, text] of [['A', 'x'], ['B', '2x'], ['C', 'x²'], ['D', '2']]) {
      await question.getByRole('textbox', { name: `Alternativa ${letter}` }).fill(text);
    }
    // The radio itself is visually hidden; the professor clicks the letter that labels it.
    await question.getByTitle('Marcar B como correta').click();
    await expect(question.getByRole('radio', { name: 'Marcar B como correta' })).toBeChecked();
    await question.getByRole('spinbutton', { name: 'Pontos' }).fill('2');
    await question.getByRole('button', { name: 'Adicionar', exact: true }).click();

    const created = /^\/api\/exams\/\d+\/questions$/;
    await expect.poll(() => api.callsTo('POST', created).length).toBe(1);
    expect(api.callsTo('POST', created)[0].body).toEqual({
      type: 'multiple_choice',
      text: 'Qual é a derivada de x²?',
      points: 2,
      options: ['x', '2x', 'x²', '2'],
      correctOptionIndex: 1,
      expectedAnswer: null,
      acknowledgeBankMatch: false,
    });
    await expect(question).toBeHidden();
    await expect(page.getByRole('tabpanel').getByText('Qual é a derivada de x²?')).toBeVisible();

    await page.getByRole('switch', { name: 'Visível para os alunos' }).click();
    const visibility = /^\/api\/exams\/\d+\/visibility$/;
    await expect.poll(() => api.callsTo('POST', visibility).length).toBe(1);
    expect(api.callsTo('POST', visibility)[0].body).toEqual({ isVisible: true });
  });
});
