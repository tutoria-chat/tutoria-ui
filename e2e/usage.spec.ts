import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './support/test';
import { UNIVERSITY_ID } from './support/auth';

/**
 * Pricing v3 phase 5: "Uso do contrato" on Assinatura (staff with subscription:manage) and on the university detail
 * (super admin), and the dashboard banner (corrections 70% / 90% / none left, students over contract, pool).
 * Counts only: never the formula, never percentages.
 */

function usage(overrides: { alerts?: string[]; balance?: { total: number; used: number; left: number } | null; pool?: boolean } = {}) {
  const pool = overrides.pool ?? false;
  return {
    universityId: UNIVERSITY_ID,
    pricingMode: 'Licensed',
    contract: {
      startsAt: '2026-12-01T03:00:00Z', endsAt: '2027-12-01T03:00:00Z', lengthMonths: 12,
      chatOnlyStudents: 7400, bothStudents: 600, gradingOnlyStudents: 0,
      priceChatOnly: 1.83, priceBoth: 3.43, priceGradingOnly: 0, monthlyTotal: 15600,
    },
    chat: {
      month: '2026-12', dailyLimit: 40, messageLimitPerStudent: 100, capScope: pool ? 'institution' : 'student',
      studentsUsing: 8100, studentsContracted: 8000, studentsAtLimit: pool ? null : 12,
      poolSize: pool ? 800000 : null, poolUsed: pool ? 760000 : null, renewsOn: '2027-01-01',
    },
    corrections: {
      limits: { perDay: 3, total: 7 }, maxOpenQuestions: 10,
      balance: overrides.balance === undefined ? { total: 14500, used: 10500, left: 4000 } : overrides.balance,
      runOutDate: '2027-03-20', runsOutAfterEnd: false,
    },
    alerts: overrides.alerts ?? ['students_over_contract', 'corrections_low'],
  };
}

test.describe('contract usage', () => {
  test('Assinatura shows the card in counts, and the banner can be closed for a day', async ({ page, as, api }) => {
    await as('manager');
    api.get('/api/universities/:id/usage', usage());
    await page.goto('/subscription');

    const card = page.getByText('Uso do contrato').locator('xpath=ancestor::*[contains(@class,"rounded")][1]');
    await expect(page.getByText('10.500 de 14.500 correções usadas · restam 4.000')).toBeVisible();
    await expect(page.getByText('No ritmo atual, elas acabam por volta de 20 de março de 2027.')).toBeVisible();
    await expect(page.getByText('8.100 alunos usaram o tutor (contrato: 8.000).')).toBeVisible();
    await expect(page.getByText(/Mais alunos estão usando o tutor do que o contratado\. Ninguém é bloqueado/)).toBeVisible();
    await expect(page.getByText('12 alunos chegaram ao limite deste mês; voltam em 1 de janeiro de 2027.')).toBeVisible();
    await expect(page.getByText(/até 3 tentativas de correção por dia, 7 no total/)).toBeVisible();
    await expect(card).not.toContainText('%');

    const banner = page.getByRole('status').filter({ hasText: 'Mais alunos estão usando o tutor do que o contratado.' });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole('link', { name: 'Ver o uso' })).toHaveAttribute('href', '/subscription');
    await banner.getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('10.500 de 14.500 correções usadas · restam 4.000')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Mais alunos estão usando o tutor' })).toHaveCount(0);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('nextjs-portal')
      .analyze();
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });

  test('none left is urgent, and the institution pool shows its messages', async ({ page, as, api }) => {
    await as('manager');
    api.get('/api/universities/:id/usage', usage({ alerts: ['corrections_empty'], balance: { total: 14500, used: 14500, left: 0 }, pool: true }));
    await page.goto('/subscription');
    await expect(page.getByRole('status').filter({ hasText: 'As correções com IA do contrato acabaram' })).toBeVisible();
    await expect(page.getByText(/As correções do contrato acabaram\. Provas já iniciadas continuam/)).toBeVisible();
    await expect(page.getByText('760.000 de 800.000 mensagens usadas pela instituição neste mês')).toBeVisible();
    await expect(page.getByRole('meter', { name: 'Mensagens da instituição neste mês' })).toBeVisible();
  });

  test('professors without subscription:manage never ask for usage', async ({ page, as, api }) => {
    await as('professor');
    await page.goto('/dashboard');
    await expect(page.locator('#main-content')).toBeVisible();
    expect(api.callsTo('GET', '/api/universities/:id/usage')).toHaveLength(0);
  });

  test('super admins see the card on the institution, without the banner', async ({ page, as, api }) => {
    await as('super_admin');
    api.get('/api/universities/:id/usage', usage());
    await page.goto(`/universities/${UNIVERSITY_ID}?section=institution`);
    await expect(page.getByText('10.500 de 14.500 correções usadas · restam 4.000')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Mais alunos estão usando o tutor do que o contratado.' })).toHaveCount(0);
  });
});
