'use client';

/**
 * Contract usage banner (pricing v3) for the institution's staff with subscription:manage: corrections at 70% /
 * 90% / none left, more students using the tutor than contracted, or the month's institution pool close to full.
 * Stays until the situation changes; "Fechar" hides it for 24 hours in this browser.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { AlertTriangle, X } from 'lucide-react';
import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api';
import { hasPermissionCode } from '@/lib/permissions';
import type { UsageAlertCode } from '@/lib/types';
import { cn } from '@/lib/utils';

export const USAGE_BANNER_KEY = 'tutoria_usage_banner_dismissed';
const DAY_MS = 24 * 60 * 60 * 1000;

function dismissedFor(code: string): boolean {
  try {
    const raw = localStorage.getItem(USAGE_BANNER_KEY);
    if (!raw) return false;
    const { code: saved, at } = JSON.parse(raw) as { code: string; at: number };
    return saved === code && Date.now() - at < DAY_MS;
  } catch {
    return false;
  }
}

export function UsageBanner() {
  const t = useTranslations('pricing.usage.banner');
  const { user } = useAuth();
  const [code, setCode] = useState<UsageAlertCode | null>(null);

  const universityId = user?.universityId;
  const eligible = !!user && user.role !== 'super_admin' && !!universityId && hasPermissionCode(user, 'subscription:manage');

  useEffect(() => {
    if (!eligible || !universityId) return;
    let cancelled = false;
    apiClient.getUniversityUsage(universityId)
      .then((u) => {
        const first = u.alerts[0] ?? null;
        if (!cancelled) setCode(first && !dismissedFor(first) ? first : null);
      })
      .catch(() => { /* the banner is a hint; the page works without it */ });
    return () => { cancelled = true; };
  }, [eligible, universityId]);

  if (!code) return null;
  const urgent = code === 'corrections_empty' || code === 'pool_full';

  const dismiss = () => {
    try {
      localStorage.setItem(USAGE_BANNER_KEY, JSON.stringify({ code, at: Date.now() }));
    } catch { /* storage disabled: hide for this page view */ }
    setCode(null);
  };

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 border-b px-4 py-2.5 text-sm sm:px-6 lg:px-8',
        urgent
          ? 'border-destructive/30 bg-destructive/10 text-destructive dark:text-red-300'
          : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200',
      )}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">
        {t(code)}{' '}
        <Link href="/subscription" className="font-medium underline underline-offset-2">{t('see')}</Link>
      </p>
      <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={dismiss} aria-label={t('close')}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
