import { test, expect } from './support/test';

/**
 * What each role sees today. These lists are the contract the navigation redesign has to
 * replace on purpose: when the sidebar changes, change the expectation in the same commit.
 */
// The administration block sits outside the "Navegação principal" landmark, so look page-wide.
const sidebar = (page: import('@playwright/test').Page) => page.locator('body');

test.describe('sidebar by role', () => {
  test('manager', async ({ page, as }) => {
    await as('manager');
    await page.goto('/dashboard');
    const nav = sidebar(page);
    for (const item of ['Dashboard', 'Meu agente', 'Chaves de Acesso', 'Integrações', 'Configuração do AVA', 'Alunos', 'Assinatura', 'Usuários', 'Analíticas']) {
      await expect(nav.getByRole('link', { name: item, exact: true }).first()).toBeVisible();
    }
    for (const item of ['Modelos de IA', 'Super Administradores', 'Instituições de Ensino']) {
      await expect(nav.getByRole('link', { name: item, exact: true })).toHaveCount(0);
    }
  });

  test('professor', async ({ page, as }) => {
    await as('professor');
    await page.goto('/dashboard');
    const nav = sidebar(page);
    for (const item of ['Dashboard', 'Meu agente', 'Chaves de Acesso', 'Alunos', 'Analíticas']) {
      await expect(nav.getByRole('link', { name: item, exact: true }).first()).toBeVisible();
    }
    for (const item of ['Usuários', 'Assinatura', 'Modelos de IA', 'Registros de Auditoria']) {
      await expect(nav.getByRole('link', { name: item, exact: true })).toHaveCount(0);
    }
  });

  test('super admin', async ({ page, as }) => {
    await as('super_admin');
    await page.goto('/dashboard');
    const nav = sidebar(page);
    for (const item of ['Instituições de Ensino', 'Modelos de IA', 'Planos', 'Permissões', 'Usuários', 'Super Administradores']) {
      await expect(nav.getByRole('link', { name: item, exact: true }).first()).toBeVisible();
    }
    await expect(nav.getByRole('link', { name: 'Assinatura', exact: true })).toHaveCount(0);
  });
});

const MANAGER_PAGES: Array<[route: string, heading: string | RegExp]> = [
  ['/dashboard', /Bem-vindo de volta/],
  ['/universities/9', 'Uniteste'],
  ['/courses', 'Disciplinas'],
  ['/courses/create', 'Criar Nova Disciplina'],
  ['/courses/14', 'Cálculo I'],
  ['/modules', 'Módulos'],
  ['/modules/create', 'Criar Novo Módulo'],
  ['/modules/31', 'Limites'],
  ['/students', 'Gerenciamento de Estudantes'],
  ['/tokens', 'Chaves de Acesso'],
  ['/integrations', /Integrações/],
  ['/ava', 'Configuração do AVA'],
  ['/analytics', 'Painel de Analíticas'],
  ['/users', 'Gerenciamento de Usuários'],
  ['/professors', 'Gerenciamento de Professores'],
  ['/professor-agent', 'Agente do professor'],
  ['/audit-logs', 'Registros de Auditoria'],
  ['/semesters', 'Semestres'],
  ['/subscription', 'Assinatura'],
  ['/user-guide', 'Guia do Usuário'],
  ['/enem', /ENEM/],
];

test.describe('every main page opens for a manager', () => {
  for (const [route, heading] of MANAGER_PAGES) {
    test(route, async ({ page, as }) => {
      await as('manager');
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
      // Let late requests finish so missing mocks are caught by the fixture.
      await page.waitForLoadState('networkidle');
    });
  }
});

test('plan-gated pages keep students of other roles out', async ({ page, as }) => {
  await as('professor');
  await page.goto('/courses/create');
  // A professor cannot create a discipline today (needs courses:create).
  await expect(page.getByRole('heading', { level: 1, name: 'Criar Nova Disciplina' })).toHaveCount(0);
});
