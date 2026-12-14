import type { Page } from '@playwright/test';

/** Permission codes exactly as seeded by the API (DbSeederService), by display order. */
const ALL_PERMISSIONS = [
  'universities:create', 'universities:read', 'universities:update', 'universities:delete',
  'courses:create', 'courses:read', 'courses:update', 'courses:delete',
  'modules:create', 'modules:read', 'modules:update', 'modules:delete',
  'staff:create', 'staff:read', 'staff:update', 'staff:delete',
  'students:create', 'students:read', 'students:update', 'students:delete',
  'files:create', 'files:read', 'files:update', 'files:delete',
  'tokens:create', 'tokens:read', 'tokens:update', 'tokens:delete',
  'analytics:read', 'subscription:manage',
] as const;

const byId = (ids: number[]) => ids.map((id) => ALL_PERMISSIONS[id - 1]);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export type StaffRole = 'super_admin' | 'manager' | 'professor' | 'tutor' | 'platform_coordinator';

/** Role → permissions, mirroring the RolePermissions seed. */
export const ROLE_PERMISSIONS: Record<StaffRole, string[]> = {
  super_admin: byId(range(1, 30)),
  manager: byId(range(5, 30)),
  tutor: byId([5, 6, 7, 8, 9, 10, 11, 12, 18, 21, 22, 23, 24, 25, 26, 27, 28]),
  platform_coordinator: byId([6, 10, 18, 22, 25, 26, 27, 28]),
  professor: byId([6, 9, 10, 11, 12, 18, 21, 22, 23, 24, 25, 26, 27, 28]),
};

export interface TestUser {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: StaffRole;
  role: StaffRole;
  isActive: boolean;
  universityId?: number;
  universities: Array<{ id: number; name: string; code?: string }>;
  isAdmin: boolean;
  assignedCourses: number[];
  permissions: string[];
  extraPermissions: string[];
  createdAt: string;
  updatedAt: string;
  languagePreference: string;
  themePreference: string;
}

export const UNIVERSITY_ID = 9;

const NAMES: Record<StaffRole, [string, string]> = {
  super_admin: ['Sofia', 'Plataforma'],
  manager: ['Marina', 'Gestora'],
  professor: ['Paulo', 'Professor'],
  tutor: ['Tiago', 'Tutor'],
  platform_coordinator: ['Carla', 'Coordenadora'],
};

export function buildUser(role: StaffRole, overrides: Partial<TestUser> = {}): TestUser {
  const [firstName, lastName] = NAMES[role];
  return {
    id: 100 + Object.keys(NAMES).indexOf(role),
    username: `${role}.e2e`,
    email: `${role}@e2e.test`,
    firstName,
    lastName,
    userType: role,
    role,
    isActive: true,
    universityId: role === 'super_admin' ? undefined : UNIVERSITY_ID,
    universities: role === 'super_admin' ? [] : [{ id: UNIVERSITY_ID, name: 'Uniteste', code: 'UNITESTE' }],
    isAdmin: false,
    assignedCourses: role === 'professor' ? [14] : [],
    permissions: ROLE_PERMISSIONS[role],
    extraPermissions: [],
    createdAt: '2026-01-10T12:00:00Z',
    updatedAt: '2026-01-10T12:00:00Z',
    languagePreference: 'pt-br',
    themePreference: 'light',
    ...overrides,
  };
}

const b64url = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

/** An unsigned token: the dashboard only decodes it, the mocked API never verifies it. */
export function fakeJwt(user: TestUser): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    userId: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    type: user.role,
    universityId: user.universityId,
    isAdmin: user.isAdmin,
    permissions: JSON.stringify(user.permissions),
    iat: now,
    exp: now + 8 * 3600,
  };
  return `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url(payload)}.e2e`;
}

/** Puts a signed-in session in localStorage before any app code runs. */
export async function signInAs(page: Page, user: TestUser): Promise<void> {
  const token = fakeJwt(user);
  await page.addInitScript(
    ({ user, token }) => {
      // Only once per tab: later navigations keep whatever session the app stored
      // (sign-out, "Entrar como" and switching back must survive a reload).
      if (window.sessionStorage.getItem('e2e_signed_in')) return;
      window.sessionStorage.setItem('e2e_signed_in', '1');
      window.localStorage.setItem('tutoria_user', JSON.stringify(user));
      window.localStorage.setItem('tutoria_token', token);
      window.localStorage.setItem('tutoria_refresh_token', 'e2e-refresh');
    },
    { user, token },
  );
}

/** The /api/auth/me payload for a user (the provider maps userId/userType from it). */
export function meResponse(user: TestUser) {
  return {
    userId: user.id,
    username: user.username,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    userType: user.role,
    isActive: true,
    universityId: user.universityId,
    universities: user.universities,
    isAdmin: user.isAdmin,
    professorCourseIds: user.assignedCourses,
    permissions: user.permissions,
    extraPermissions: [],
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    themePreference: user.themePreference,
    languagePreference: user.languagePreference,
  };
}
