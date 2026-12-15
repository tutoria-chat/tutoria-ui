import { test, expect } from './support/test';
import { canAccessRoute } from '../lib/route-access';
import type { User } from '../lib/types';

/**
 * Navigation follows the person's job (plan section 11). These lists are the contract:
 * when the sidebar changes on purpose, change the expectation in the same commit.
 */
const sidebar = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Navegação principal' });

// A string matches the whole accessible name; "Correções" carries its pending count, so it is a pattern.
async function expectLinks(nav: import('@playwright/test').Locator, present: Array<string | RegExp>, absent: string[]) {
  for (const item of present) {
    await expect(nav.getByRole('link', { name: item, exact: true }).first(), String(item)).toBeVisible();
  }
  for (const item of absent) {
    await expect(nav.getByRole('link', { name: item, exact: true }), item).toHaveCount(0);
  }
}

test.describe('sidebar by role', () => {
  test('manager', async ({ page, as }) => {
    await as('manager');
    await page.goto('/dashboard');
    await expectLinks(
      sidebar(page),
      ['Início', 'Disciplinas', /^Correções/, 'Meu assistente', 'Pessoas', 'Integrações', 'Relatórios', 'Instituição', 'Assinatura', 'Auditoria', 'Semestres (gamificação)', 'Banco ENEM', 'Ajuda'],
      ['Modelos de IA', 'Super administradores', 'Instituições', 'Alunos', 'Chaves de Acesso', 'Configuração do AVA'],
    );
  });

  test('professor', async ({ page, as }) => {
    await as('professor');
    await page.goto('/dashboard');
    await expectLinks(
      sidebar(page),
      ['Início', 'Minhas disciplinas', /^Correções/, 'Alunos', 'Meu assistente', 'Integrações', 'Relatórios', 'Ajuda'],
      ['Pessoas', 'Assinatura', 'Auditoria', 'Modelos de IA', 'Instituição', 'Usuários'],
    );
  });

  test('super admin', async ({ page, as }) => {
    await as('super_admin');
    await page.goto('/dashboard');
    await expectLinks(
      sidebar(page),
      ['Início', 'Instituições', 'Usuários', 'Integrações', 'Modelos de IA', 'Planos', 'Assinaturas', 'Permissões', 'Auditoria', 'Super administradores'],
      ['Assinatura', 'Correções', 'Minhas disciplinas'],
    );
  });

  test('a professor reaches each of their disciplines in one click', async ({ page, as }) => {
    await as('professor');
    await page.goto('/dashboard');
    const courses = sidebar(page).getByRole('list', { name: 'Minhas disciplinas' });
    await courses.getByRole('link', { name: 'Cálculo I' }).click();
    await expect(page).toHaveURL(/\/courses\/14(\?|$)/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cálculo I');
    await expect(courses.getByRole('link', { name: 'Cálculo I' })).toHaveAttribute('aria-current', 'page');
  });

  test('the corrections entry shows how many are waiting', async ({ page, as }) => {
    await as('professor');
    await page.goto('/dashboard');
    await expect(sidebar(page).getByRole('link', { name: 'Correções 2 pendentes' })).toBeVisible();
  });
});

const MANAGER_PAGES: Array<[route: string, heading: string | RegExp]> = [
  ['/dashboard', /^(Bom dia|Boa tarde|Boa noite), Marina/],
  ['/universities/9', 'Uniteste'],
  ['/courses', 'Disciplinas'],
  ['/courses/create', 'Criar Nova Disciplina'],
  ['/courses/14', 'Cálculo I'],
  ['/courses/14?tab=settings', 'Cálculo I'],
  ['/modules/create', 'Criar Novo Módulo'],
  ['/modules/31', 'Cálculo I'],
  ['/courses/14?tab=assistant', 'Cálculo I'],
  ['/corrections', 'Correções'],
  ['/people', 'Pessoas'],
  ['/people?section=team', 'Pessoas'],
  ['/students', 'Gerenciamento de Alunos'],
  ['/integrations', 'Integrações'],
  ['/integrations?section=moodle', 'Integrações'],
  ['/integrations?section=lti', 'Integrações'],
  ['/integrations?section=keys', 'Integrações'],
  ['/integrations?section=grades', 'Integrações'],
  // Old addresses keep working: they land in the hubs.
  ['/tokens', 'Integrações'],
  ['/ava', 'Integrações'],
  ['/ava?tab=grading', 'Integrações'],
  ['/professors', 'Pessoas'],
  ['/analytics', 'Painel de Analíticas'],
  ['/users', 'Gerenciamento de Usuários'],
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

test.describe('sidebar and page access agree', () => {
  for (const role of ['super_admin', 'manager', 'professor', 'tutor', 'platform_coordinator'] as const) {
    test(`every sidebar link opens for a ${role}`, async ({ page, as }) => {
      const user = await as(role);
      await page.goto('/dashboard');
      await expect(sidebar(page).getByRole('link', { name: 'Início' })).toBeVisible();
      const hrefs = await sidebar(page).getByRole('link').evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
      expect(hrefs.length).toBeGreaterThan(3);
      const blocked = hrefs.filter((href) => !canAccessRoute(user as unknown as User, href));
      expect(blocked, 'sidebar links the page guard would refuse').toEqual([]);
    });
  }

  test('a page outside the role shows why instead of a blank screen', async ({ page, as }) => {
    await as('professor');
    await page.goto('/models');
    await expect(page.getByText('Esta página não está disponível para o seu perfil')).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('retired pages send people to the real ones', async ({ page, as }) => {
    await as('super_admin');
    await page.goto('/admin/system-stats');
    await expect(page).toHaveURL(/\/analytics/);
    await page.goto('/modules');
    await expect(page).toHaveURL(/\/courses$/);
  });
});
