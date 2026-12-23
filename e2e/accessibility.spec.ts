import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './support/test';
import type { StaffRole } from './support/auth';

/**
 * WCAG 2.2 AA baseline (plan 5.4) on the pages staff use every day. A page fails on any
 * serious or critical violation; moderate ones are listed in the test output to fix over time.
 */
const PAGES: Array<[StaffRole, string]> = [
  ['professor', '/dashboard'],
  ['professor', '/courses/14'],
  ['professor', '/courses/14?tab=modules'],
  ['professor', '/courses/14?tab=assignments'],
  ['professor', '/courses/14?tab=assistant'],
  ['professor', '/courses/14?tab=modules&module=31&panel=assistant'],
  ['professor', '/courses/14?tab=modules&module=31&panel=access'],
  ['professor', '/corrections'],
  ['manager', '/dashboard'],
  ['manager', '/courses/15'],
  ['manager', '/people'],
  ['manager', '/integrations'],
  ['manager', '/integrations?section=keys'],
  ['super_admin', '/models'],
  ['super_admin', '/universities/9/edit'],
  ['super_admin', '/universities/9/edit?section=plan'],
  ['super_admin', '/universities/9/edit?section=contract'],
  ['super_admin', '/admin/calculator'],
];

for (const [role, path] of PAGES) {
  test(`${role} ${path}`, async ({ page, as }) => {
    await as(role);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      // Next.js dev overlay and toasts portal are not part of the product.
      .exclude('nextjs-portal')
      .analyze();
    const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    const describe = (v: (typeof results.violations)[number]) =>
      `${v.impact} ${v.id}: ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`;
    const minor = results.violations.filter((v) => !blocking.includes(v));
    if (minor.length) console.log(`[a11y] ${role} ${path}\n  ` + minor.map(describe).join('\n  '));
    expect(blocking.map(describe), 'serious or critical accessibility violations').toEqual([]);
  });
}

test('professor ultrawide course workspace (outline, editor and live test)', async ({ page, as }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await as('professor');
  await page.goto('/courses/14?tab=modules&module=31&panel=assistant');
  await expect(page.getByRole('complementary', { name: 'Testar assistente' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('nextjs-portal')
    // The widget inside the frame has its own accessibility checks in tutoria-widget.
    .exclude('iframe')
    .analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(blocking.map((v) => `${v.impact} ${v.id}: ${v.help}`), 'serious or critical accessibility violations').toEqual([]);
});

test('super admin Calculadora with every Licensed option on screen', async ({ page, as }) => {
  await as('super_admin');
  await page.goto('/admin/calculator');
  await page.getByRole('spinbutton', { name: 'Só Central de apoio', exact: true }).fill('7400');
  await page.getByRole('spinbutton', { name: 'Central de apoio e correção', exact: true }).fill('600');
  await expect(page.getByRole('table', { name: /Licenciado: valor por mês/ }).getByText('R$ 15.600,00')).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('nextjs-portal')
    .analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(blocking.map((v) => `${v.impact} ${v.id}: ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`),
    'serious or critical accessibility violations').toEqual([]);
});
