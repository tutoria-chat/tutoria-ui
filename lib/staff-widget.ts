import { APP_CONFIG } from '@/lib/constants';

/**
 * URL of the unified widget for a signed-in staff member. The widget trades the
 * dashboard token for a staff session and removes it from its address bar.
 *
 * - no module: opens the professor agent (default view).
 * - with a module + mode "test": opens test mode on that module, as a "fake student".
 * - universityId: which institution (super admins, staff linked to several).
 */
type StaffWidgetOptions = {
  moduleToken?: string;
  mode?: 'agent' | 'test';
  universityId?: number | null;
  dark?: boolean;
};

export function staffWidgetUrl(options: StaffWidgetOptions = {}): string {
  const jwt = typeof window !== 'undefined' ? localStorage.getItem('tutoria_token') : null;
  const params = new URLSearchParams();
  if (options.moduleToken) params.set('module_token', options.moduleToken);
  if (options.mode === 'test') params.set('mode', 'test');
  if (options.universityId) params.set('university_id', String(options.universityId));
  if (options.dark !== undefined) params.set('dark', options.dark ? 'true' : 'false');
  if (jwt) params.set('auth_token', jwt);
  const qs = params.toString();
  return `${APP_CONFIG.widgetUrl}/${qs ? `?${qs}` : ''}`;
}

export function openStaffWidget(options: StaffWidgetOptions = {}): void {
  window.open(staffWidgetUrl(options), '_blank', 'noopener');
}

