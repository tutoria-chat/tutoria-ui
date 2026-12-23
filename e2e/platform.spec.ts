import { test, expect } from './support/test';
import { UNIVERSITY_ID } from './support/auth';

/** Super admin screens: AI models and the institution edit page. */
const model = (over: Record<string, unknown>) => ({
  modelName: 'm', displayName: 'M', provider: 'anthropic', maxTokens: 8000, supportsVision: false, supportsFunctionCalling: true,
  useForFileExtraction: false, useForFormatting: false, useForTopicClassification: false,
  inputCostPer1M: 1, outputCostPer1M: 5, requiredTier: 3, isActive: true, isDeprecated: false, ...over,
});

test.describe('AI models', () => {
  test('shows what runs each job, filters by status and turns a model off', async ({ page, as, api }) => {
    await as('super_admin');
    api.get('/api/ai-models/', [
      model({ id: 1, modelName: 'claude-haiku-5-5', displayName: 'Claude Haiku 5.5', useForFileExtraction: true }),
      model({ id: 2, modelName: 'gpt-6-luna', displayName: 'GPT-6 Luna', provider: 'openai', useForFormatting: true }),
      model({ id: 3, modelName: 'claude-3-haiku', displayName: 'Claude 3 Haiku', isActive: false }),
      model({ id: 4, modelName: 'gpt-4o', displayName: 'GPT-4o', provider: 'openai', isActive: false, isDeprecated: true }),
    ]);
    api.put('/api/ai-models/:id', ({ body }) => model({ id: 1, ...body }));
    api.get('/api/provider-keys/', []);
    await page.goto('/models');

    await expect(page.getByRole('navigation', { name: 'Seções de modelos de IA' }).getByRole('link', { name: /Modelos de IA/ })).toHaveAttribute('aria-current', 'page');
    const summary = page.locator('dl').first();
    await expect(summary).toContainText('Claude Haiku 5.5');
    await expect(summary).toContainText('GPT-6 Luna');
    await expect(summary).toContainText('Nenhum modelo ativo'); // topic classification

    // Active only by default.
    await expect(page.getByText('Claude 3 Haiku')).toHaveCount(0);
    await page.getByRole('button', { name: /^Todos 4/ }).click();
    await expect(page.getByText('Claude 3 Haiku')).toBeVisible();
    await expect(page.getByText('GPT-4o', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Descontinuados 1/ }).click();
    await expect(page.getByText('Claude 3 Haiku')).toHaveCount(0);

    await page.getByRole('button', { name: /^Ativos 2/ }).click();
    await page.getByRole('switch', { name: 'Desativar Claude Haiku 5.5' }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/ai-models/1').length).toBe(1);
    expect(api.callsTo('PUT', '/api/ai-models/1')[0].body).toEqual({ isActive: false });

    // Sections are links, so they survive a reload.
    await page.getByRole('link', { name: /Chaves de API/ }).click();
    await expect(page).toHaveURL(/section=keys/);
  });
});

test.describe('institution edit', () => {
  test('details and plan are saved together; AI grading has its own section', async ({ page, as, api }) => {
    api.get('/api/universities/:id/grading-mode', { universityId: UNIVERSITY_ID, institutionType: 'university', gradingMode: 'feedback', educationInstitution: true });
    api.get('/api/universities/:id/corrections', { pricingMode: null, limits: { perDay: 3, total: 7 }, balance: null, quizzes: [] });
    api.put('/api/universities/:id', ({ body }) => body);
    await as('super_admin');
    await page.goto(`/universities/${UNIVERSITY_ID}/edit`);

    await expect(page.getByLabel(/Nome da Instituição de Ensino/)).not.toHaveValue('');
    await page.getByLabel(/Nome da Instituição de Ensino/).fill('Uniteste Renomeada');
    await page.getByRole('link', { name: 'Plano e recursos' }).click();
    await expect(page).toHaveURL(/section=plan/);
    // The test institution already has Provas: turning it off must be sent.
    await page.getByRole('switch', { name: /Provas/ }).click();
    await page.getByRole('radio', { name: /Professional/ }).click();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect.poll(() => api.callsTo('PUT', `/api/universities/${UNIVERSITY_ID}`).length).toBe(1);
    expect(api.callsTo('PUT', `/api/universities/${UNIVERSITY_ID}`)[0].body).toMatchObject({ name: 'Uniteste Renomeada', hasExams: false, subscriptionTier: 2 });
    await expect(page).toHaveURL(new RegExp(`/universities/${UNIVERSITY_ID}$`));

    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=grading`);
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);
    await expect(page.getByText('Correções com IA')).toBeVisible();
  });
});
