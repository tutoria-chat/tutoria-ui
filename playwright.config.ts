import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end safety net for the staff dashboard.
 *
 * The app runs against a fully mocked API (see e2e/support/mock-api.ts), so the suite needs
 * no backend, no credentials and no network. It builds into `.next-e2e` and serves on its own
 * port, so it never collides with a dev server on :3000.
 *
 *   npm run test:e2e        production build + start (what to run before a push)
 *   npm run test:e2e:dev    next dev (faster while writing tests)
 */
const PORT = Number(process.env.E2E_PORT || 3100);

export const E2E_HOSTS = {
  api: 'http://api.e2e.test',
  ai: 'http://ai.e2e.test',
  files: 'http://files.e2e.test',
  widget: 'http://widget.e2e.test',
} as const;

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Fortaleza',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1512, height: 900 } },
    },
  ],
  webServer: {
    command: process.env.E2E_DEV
      ? `npx next dev -p ${PORT}`
      : `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      NEXT_DIST_DIR: '.next-e2e',
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_API_BASE_URL: E2E_HOSTS.api,
      NEXT_PUBLIC_AI_API_URL: `${E2E_HOSTS.ai}/api/v2`,
      NEXT_PUBLIC_FILES_API_URL: E2E_HOSTS.files,
      NEXT_PUBLIC_WIDGET_URL: E2E_HOSTS.widget,
      TUTORIA_CLIENT_ID: 'e2e',
      TUTORIA_CLIENT_SECRET: 'e2e',
    },
  },
});
