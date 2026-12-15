import { test, expect } from './support/test';
import { buildUser, fakeJwt } from './support/auth';
import { installWorld } from './support/world';

test.describe('sign-in', () => {
  test('a visitor without a session is sent to the login page', async ({ page, api }) => {
    void api;
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('signing in opens the dashboard', async ({ page, api, world }) => {
    const user = buildUser('manager');
    installWorld(api, world, user);
    // The browser posts to the app's own route handler, which adds the client secret server-side.
    await page.route('**/api/auth/login', async (route) => {
      const sent = route.request().postDataJSON();
      expect(sent).toEqual({ username: 'manager.e2e', password: 'uma-senha-de-teste' });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ accessToken: fakeJwt(user), refreshToken: 'e2e-refresh', tokenType: 'Bearer' }),
      });
    });

    await page.goto('/login');
    await page.locator('#username, input[name="username"], input[type="text"], input[type="email"]').first().fill('manager.e2e');
    await page.locator('input[type="password"]').first().fill('uma-senha-de-teste');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Marina');
    expect(api.callsTo('GET', '/api/auth/me').length).toBeGreaterThan(0);
  });

  test('a student account never reaches the dashboard', async ({ page, as }) => {
    await as('manager', { role: 'student' as never, userType: 'student' as never, permissions: ['courses:read'] });
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});
