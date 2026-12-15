import { test, expect } from './support/test';
import { buildUser, fakeJwt, meResponse } from './support/auth';
import { installWorld } from './support/world';

/** Staff identity (plan 5.3): two-step sign-in, and "Entrar como" with a visible banner. */
test.describe('two-step verification', () => {
  test('an account with MFA asks for the authenticator code after the password', async ({ page, api, world }) => {
    const user = buildUser('manager');
    installWorld(api, world, user);
    await page.route('**/api/auth/login', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mfaRequired: true, mfaToken: 'mfa-e2e' }) }),
    );
    let verified: unknown = null;
    await page.route('**/api/auth/mfa/verify', async (route) => {
      verified = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ accessToken: fakeJwt(user), refreshToken: 'r', tokenType: 'Bearer' }) });
    });

    await page.goto('/login');
    await page.locator('#email').fill('manager.e2e');
    await page.locator('#password').fill('uma-senha-de-teste');
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText('Digite o código de 6 dígitos do seu aplicativo autenticador.')).toBeVisible();
    await page.getByLabel('Código').fill('123 456');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    expect(verified).toEqual({ mfaToken: 'mfa-e2e', code: '123 456' });
  });

  test('staff turn it on from their settings and get backup codes once', async ({ page, as, api }) => {
    api.post('/api/auth/mfa/setup', { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/Tutoria:manager?secret=JBSWY3DPEHPK3PXP&issuer=Tutoria' });
    api.post('/api/auth/mfa/enable', { backupCodes: ['aaaa-1111', 'bbbb-2222', 'cccc-3333', 'dddd-4444'] });
    await as('manager');
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /Marina/ }).click();
    await page.getByRole('menuitem', { name: /Configurações|Settings/ }).click();
    await page.getByRole('tab', { name: 'Segurança' }).click();
    await page.getByRole('button', { name: 'Ativar verificação em duas etapas' }).click();

    await expect(page.getByRole('img', { name: 'QR code para o aplicativo autenticador' })).toBeVisible();
    await expect(page.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
    await page.getByLabel('Código do aplicativo').fill('654321');
    await page.getByRole('button', { name: 'Ativar', exact: true }).click();

    await expect(page.getByText('bbbb-2222')).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/mfa/enable')[0].body).toEqual({ code: '654321' });
  });
});

test.describe('entrar como', () => {
  test('a manager sees the dashboard as a professor, with a banner, and comes back', async ({ page, as, api }) => {
    const professor = buildUser('professor');
    const impersonationToken = fakeJwt(professor);
    api.post('/api/auth/impersonate', { accessToken: impersonationToken, expiresAt: '2026-12-31T00:00:00Z' });
    api.post('/api/auth/impersonate/stop', { status: 204, text: '' });
    const manager = await as('manager');
    // /me answers for whichever session the request carries.
    api.get('/api/auth/me', ({ request }) =>
      request.headers()['authorization'] === `Bearer ${impersonationToken}`
        ? { ...meResponse(professor), impersonator: { id: manager.id, name: 'Marina Gestora' } }
        : meResponse(manager),
    );

    await page.goto('/people?section=team');
    await page.getByRole('button', { name: 'Entrar como Paulo Professor' }).click();
    const dialog = page.getByRole('dialog', { name: 'Entrar como Paulo Professor' });
    await expect(dialog.getByRole('button', { name: 'Entrar como' })).toBeDisabled();
    await dialog.getByLabel('Motivo').fill('Ajudar a configurar Cálculo I');
    await dialog.getByRole('button', { name: 'Entrar como' }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('status').filter({ hasText: 'Você está vendo a Tutoria como Paulo Professor' })).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/impersonate')[0].body).toEqual({ userId: 104, reason: 'Ajudar a configurar Cálculo I' });

    await page.getByRole('button', { name: 'Voltar para minha conta' }).click();
    await expect(page).toHaveURL(/\/people\?section=team/);
    await expect(page.getByText('Você está vendo a Tutoria como')).toHaveCount(0);
    expect(api.callsTo('POST', '/api/auth/impersonate/stop').length).toBe(1);
  });
});

test.describe('who creates disciplines', () => {
  test('by default a professor is told to ask the manager', async ({ page, as }) => {
    await as('professor');
    await page.goto('/courses/create');
    await expect(page.getByRole('heading', { name: 'Só o gestor cria disciplinas nesta instituição' })).toBeVisible();
  });

  test('a manager allows it, and then a professor creates their own discipline', async ({ page, as, api, world }) => {
    await as('manager');
    await page.goto('/universities/9');
    await page.getByRole('navigation', { name: 'Seções da instituição' }).getByRole('link', { name: /Instituição/ }).click();
    await page.getByRole('switch', { name: 'Professores podem criar disciplinas' }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/universities/9/settings/course-creation').length).toBe(1);
    expect(api.callsTo('PUT', '/api/universities/9/settings/course-creation')[0].body).toEqual({ allow: true });
    expect(world.university.allowProfessorCourseCreation).toBe(true);
  });

  test('a professor at an institution that allows it sees the form', async ({ page, as, world }) => {
    world.university.allowProfessorCourseCreation = true;
    await as('professor');
    await page.goto('/dashboard');
    await page.getByRole('link', { name: 'Nova disciplina' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Criar Nova Disciplina' })).toBeVisible();
  });
});

test.describe('theme preference', () => {
  test('the theme saved on the account wins over what the browser remembered', async ({ page, as, api }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    // This browser last used light (e.g. another account, or an older visit).
    await page.addInitScript(() => { if (!window.localStorage.getItem('theme')) window.localStorage.setItem('theme', 'light'); });
    const user = await as('manager', { themePreference: 'dark' });
    api.put("/api/auth/me", ({ body }) => ({ ...meResponse(user), ...body }));
    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    // The settings show what is applied, and changing it applies at once.
    await page.getByRole('button', { name: /Marina/ }).click();
    await page.getByRole('menuitem', { name: /Configurações|Settings/ }).click();
    await page.getByRole('tab', { name: 'Preferências' }).click();
    const themeSelect = page.getByRole('dialog').getByRole('combobox').first();
    await expect(themeSelect).toHaveText(/Escuro/);
    await themeSelect.click();
    await page.getByRole('option', { name: 'Claro' }).click();
    await page.getByRole('button', { name: 'Salvar Configurações' }).click();
    await expect.poll(() => api.callsTo('PUT', '/api/auth/me').length).toBe(1);
    expect(api.callsTo('PUT', '/api/auth/me')[0].body).toMatchObject({ themePreference: 'light' });
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  });
});
