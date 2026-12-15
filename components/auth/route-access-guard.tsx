'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/auth/auth-provider';
import { canAccessRoute } from '@/lib/route-access';

/**
 * One guard for every dashboard page (rules in `lib/route-access.ts`). Someone who opens a
 * page they can't use sees why and a way back, never a blank screen.
 */
export function RouteAccessGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const t = useTranslations('common.routeAccess');

  if (!user || canAccessRoute(user, pathname)) return <>{children}</>;

  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div role="alert" className="max-w-md rounded-xl border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Lock aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
        </div>
        <h1 className="text-lg font-semibold">{t('title')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('body')}</p>
        <Button asChild className="mt-5">
          <Link href="/dashboard">{t('home')}</Link>
        </Button>
      </div>
    </div>
  );
}
