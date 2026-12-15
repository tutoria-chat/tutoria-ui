'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { useAuth } from '@/components/auth/auth-provider';

const THEMES = ['light', 'dark', 'system'];

/**
 * The theme saved on the account ("Tema da Interface") wins over whatever this browser
 * remembered, so every device shows what the settings say. Skipped while impersonating,
 * so "Entrar como" doesn't change the real user's screen.
 */
export function AccountThemeSync() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const preference = user && !user.impersonator ? user.themePreference : undefined;

  useEffect(() => {
    if (preference && THEMES.includes(preference) && preference !== theme) setTheme(preference);
    // Only when the account's preference is (re)loaded: a later change made in this tab stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, preference]);

  return null;
}
