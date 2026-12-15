import type { User } from '@/lib/types';
import { FEATURE_FLAGS } from '@/lib/constants';

/**
 * Who may open each dashboard page. The sidebar shows the same pages to the same people
 * (`e2e/navigation.spec.ts` checks every sidebar link against this table), and
 * `RouteAccessGuard` shows a "no access" card instead of the page. The API still enforces
 * every rule on its own: this only keeps people out of screens they can't use.
 *
 * Rules are checked top to bottom; the first pattern that matches the path decides.
 * A path that matches nothing is open to every staff member.
 */
type Rule = { match: RegExp; allow: (user: User, path: string) => boolean };

const has = (user: User, code: string) => user.permissions?.includes(code) ?? false;
const superAdmin = (user: User) => user.role === 'super_admin';
const perm = (...codes: string[]) => (user: User) => superAdmin(user) || codes.some((c) => has(user, c));
/** Runs the institution (managers, coordinators, tutors, professors with staff:create). */
export const institutionAdmin = (user: User) =>
  superAdmin(user) ||
  user.role === 'manager' ||
  user.role === 'platform_coordinator' ||
  user.role === 'tutor' ||
  (user.role === 'professor' && has(user, 'staff:create'));

const RULES: Rule[] = [
  // Platform (super admins)
  { match: /^\/admin(\/|$)/, allow: superAdmin },
  { match: /^\/models(\/|$)/, allow: superAdmin },
  { match: /^\/semesters(\/|$)/, allow: institutionAdmin }, // API: AdminOrAbove
  { match: /^\/users\/?$/, allow: institutionAdmin }, // API: AdminOrAbove
  { match: /^\/users\/create(\/|$)/, allow: superAdmin },
  { match: /^\/universities\/?$/, allow: superAdmin },
  { match: /^\/universities\/create(\/|$)/, allow: superAdmin },
  { match: /^\/universities\/[^/]+\/edit(\/|$)/, allow: superAdmin },
  // An institution's own page: its admins, only their institution.
  {
    match: /^\/universities\/([^/]+)/,
    allow: (user, path) => {
      if (superAdmin(user)) return true;
      const id = Number(path.split('/')[2]);
      return institutionAdmin(user) && (user.universityId === id || (user.universities ?? []).some((u) => u.id === id));
    },
  },
  { match: /^\/users\/[^/]+/, allow: institutionAdmin },
  { match: /^\/professors\/create-admin(\/|$)/, allow: superAdmin },

  // Institution
  { match: /^\/people(\/|$)/, allow: perm('staff:read', 'students:read') },
  { match: /^\/professors\/create(\/|$)/, allow: perm('staff:create') },
  { match: /^\/professors(\/|$)/, allow: perm('staff:read') },
  { match: /^\/students(\/|$)/, allow: perm('students:read') },
  { match: /^\/(integrations|tokens|ava)(\/|$)/, allow: perm('tokens:read') },
  { match: /^\/analytics(\/|$)/, allow: (u) => perm('analytics:read')(u) || u.role === 'professor' },
  { match: /^\/audit-logs(\/|$)/, allow: (u) => superAdmin(u) || (institutionAdmin(u) && has(u, 'analytics:read')) },
  { match: /^\/subscription(\/|$)/, allow: perm('subscription:manage') },

  // Teaching
  { match: /^\/courses\/create(\/|$)/, allow: perm('courses:create', 'courses:read') }, // the page itself explains when creating is off
  { match: /^\/courses(\/|$)/, allow: perm('courses:read') },
  { match: /^\/modules(\/|$)/, allow: perm('modules:read') },
  { match: /^\/professor-agent(\/|$)/, allow: perm('students:read') },
  { match: /^\/enem(\/|$)/, allow: perm('courses:read') },
  { match: /^\/tutorials(\/|$)/, allow: (u) => FEATURE_FLAGS.TUTORIALS_ENABLED && perm('courses:read')(u) },
];

export function canAccessRoute(user: User | null | undefined, path: string): boolean {
  if (!user) return false;
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  const rule = RULES.find((r) => r.match.test(clean));
  return rule ? rule.allow(user, clean) : true;
}
