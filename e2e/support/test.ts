import { test as base, expect, type Page } from '@playwright/test';
import { MockApi } from './mock-api';
import { buildUser, signInAs, type StaffRole, type TestUser } from './auth';
import { createWorld, installWorld, type World } from './world';

/**
 * Endpoints a page may call without a handler. Keep this list short and explained:
 * every entry is a place where the suite is not checking the real contract yet.
 */
const TOLERATED_UNMOCKED: RegExp[] = [
  // Analytics panels each load their own aggregate; the suite only checks that the page opens.
  /^GET api\/api\/analytics\//,
];

interface Fixtures {
  world: World;
  api: MockApi;
  /** Signs in as a staff role and wires the mocked API. Call before the first navigation. */
  as: (role: StaffRole, overrides?: Partial<TestUser>) => Promise<TestUser>;
}

export const test = base.extend<Fixtures>({
  world: async ({}, use) => {
    await use(createWorld());
  },

  api: async ({ page }, use, testInfo) => {
    const api = new MockApi();
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await api.install(page);

    await use(api);

    // A test that already failed keeps its own error; these checks only add information.
    if (testInfo.status === testInfo.expectedStatus) {
      expect(pageErrors, 'uncaught errors in the page').toEqual([]);
      const unexpected = api.unmocked
        .map((c) => `${c.method} ${c.host}${c.path}`)
        .filter((line) => !TOLERATED_UNMOCKED.some((re) => re.test(line)));
      expect([...new Set(unexpected)], 'requests without a mock handler').toEqual([]);
    }
  },

  as: async ({ page, api, world }, use) => {
    await use(async (role, overrides) => {
      const user = buildUser(role, overrides);
      installWorld(api, world, user);
      await signInAs(page, user);
      return user;
    });
  },
});

export { expect };

/** Picks an option in one of the dashboard's searchable comboboxes or selects. */
export async function pick(page: Page, combobox: ReturnType<Page['getByRole']>, option: string | RegExp): Promise<void> {
  await combobox.click();
  await page.getByRole('option', { name: option }).first().click();
}
