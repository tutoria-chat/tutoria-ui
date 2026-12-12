import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/test';
import { formField } from './support/mock-api';

/**
 * What a professor does inside a discipline once it exists: modules and material,
 * tasks and exams. Each test checks the request the dashboard sends to the API.
 */

const PDF = { name: 'derivadas.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') };

test.describe('modules and material', () => {
  test('a professor creates a module through the four-step form', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/modules/create?courseId=14');

    await page.getByRole('textbox', { name: /Nome do Módulo/ }).fill('Integrais');
    await page.getByRole('textbox', { name: /Código do Módulo/ }).fill('INT');
    await page.getByRole('spinbutton', { name: /Ano/ }).fill('2027');
    await page.getByRole('spinbutton', { name: /Semestre/ }).fill('1');
    await page.getByRole('textbox', { name: 'Descrição' }).fill('Integral definida e indefinida');
    await page.getByRole('button', { name: 'Próximo' }).click();

    await page.getByRole('button', { name: 'Selecionar Tipo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Matemática e Lógica/ }).click();
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByRole('button', { name: 'Criar Módulo' }).click();

    await expect.poll(() => api.callsTo('POST', /^\/api\/modules\/?$/).length).toBe(1);
    const sent = api.callsTo('POST', /^\/api\/modules\/?$/)[0].body as Record<string, unknown>;
    expect(sent).toMatchObject({
      name: 'Integrais',
      code: 'INT',
      courseId: 14,
      year: 2027,
      semester: 1,
      description: 'Integral definida e indefinida',
      courseType: 'MathLogic',
    });
    await expect(page).toHaveURL(/\/modules\/\d+$/);
  });

  test('a professor uploads a file to a module', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/modules/32');
    await page.getByRole('button', { name: 'Enviar Arquivo' }).click();

    const dialog = page.getByRole('dialog', { name: 'Enviar Arquivo' });
    await dialog.locator('input[type=file]').setInputFiles(PDF);
    await dialog.getByRole('button', { name: 'Enviar Arquivo' }).click();

    await expect.poll(() => api.callsTo('POST', '/api/files').length).toBe(1);
    const body = api.callsTo('POST', '/api/files')[0].body;
    expect(formField(body, 'ModuleId')).toBe('32');
    expect(formField(body, 'Name')).toBe('derivadas.pdf');
    expect(String(body)).toContain('filename="derivadas.pdf"');
    await expect(page.getByText('derivadas.pdf').first()).toBeVisible();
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
    await page.getByRole('button', { name: 'Nova Atividade' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nova Atividade' });
    await dialog.getByPlaceholder('Título da atividade').fill('Lista 1 de derivadas');
    await dialog.getByPlaceholder('Descreva os requisitos da atividade...').fill('Resolva os exercícios 1 a 10.');
    const year = await pickDayNextYear(page, dialog.getByRole('button', { name: 'Escolha data e hora' }));
    await dialog.locator('input[type=file]').first().setInputFiles(PDF);
    await dialog.getByRole('button', { name: 'Criar Atividade' }).click();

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
