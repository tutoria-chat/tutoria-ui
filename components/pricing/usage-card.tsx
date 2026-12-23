'use client';

/**
 * "Uso do contrato" (pricing v3): the institution's mode, prices, limits, corrections balance with the projected
 * run-out date, and this month's chat use. Shown on Assinatura (staff with subscription:manage) and on the
 * university detail page (super admins). Counts only ("X de Y"): never the formula, never percentages.
 */
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loading } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import { integer, money, toIntlLocale } from '@/lib/pricing';
import type { UniversityUsage } from '@/lib/types';
import { cn } from '@/lib/utils';

function Meter({ used, total, label }: { used: number; total: number; label: string }) {
  const ratio = total > 0 ? Math.min(1, used / total) : 0;
  const tone = ratio >= 0.9 ? 'bg-destructive' : ratio >= 0.7 ? 'bg-amber-500' : 'bg-primary';
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(used, total)}
    >
      <div className={cn('h-full rounded-full', tone)} style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}

export function UsageCard({ universityId }: { universityId: number }) {
  const t = useTranslations('pricing.usage');
  const tModes = useTranslations('pricing.modes');
  const tTypes = useTranslations('pricing.types');
  const locale = useLocale();
  const int = integer(locale);
  const brl = money(locale);
  const [data, setData] = useState<UniversityUsage | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient.getUniversityUsage(universityId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [universityId]);

  const date = (iso: string | null | undefined) => {
    if (!iso) return '—';
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(toIntlLocale(locale), { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const monthName = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(toIntlLocale(locale), { month: 'long', year: 'numeric' });
  };

  if (error) return <Card><CardContent className="py-6 text-sm text-destructive">{t('loadError')}</CardContent></Card>;
  if (!data) return <Card><CardContent className="py-6"><Loading /></CardContent></Card>;

  const c = data.contract;
  const chat = data.chat;
  const corr = data.corrections;
  const prices = c
    ? ([['chatOnly', c.chatOnlyStudents, c.priceChatOnly], ['both', c.bothStudents, c.priceBoth], ['gradingOnly', c.gradingOnlyStudents, c.priceGradingOnly]] as const)
      .filter(([, n]) => n > 0)
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>
          {c
            ? t('contractLine', { mode: tModes(data.pricingMode ?? 'noContract'), start: date(c.startsAt), end: date(c.endsAt) })
            : t('noContract')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {c && prices.length > 0 && (
          <section aria-labelledby="usage-prices" className="space-y-2">
            <h3 id="usage-prices" className="text-sm font-medium">{t('pricesTitle')}</h3>
            <ul className="grid gap-2 sm:grid-cols-3">
              {prices.map(([type, n, price]) => (
                <li key={type} className="rounded-md border p-3 text-sm">
                  <p className="text-muted-foreground">{tTypes(type)}</p>
                  <p className="font-medium">{t('pricePerStudent', { price: brl(price), students: int(n) })}</p>
                </li>
              ))}
            </ul>
            <p className="text-sm">{t('monthlyTotal', { value: brl(c.monthlyTotal) })}</p>
          </section>
        )}

        <section aria-labelledby="usage-chat" className="space-y-2">
          <h3 id="usage-chat" className="text-sm font-medium">{t('chatTitle', { month: monthName(chat.month) })}</h3>
          <p className="text-sm">
            {chat.studentsContracted != null
              ? t('studentsUsingOf', { using: int(chat.studentsUsing), contracted: int(chat.studentsContracted) })
              : t('studentsUsing', { using: int(chat.studentsUsing) })}
          </p>
          {chat.studentsContracted != null && chat.studentsContracted > 0 && chat.studentsUsing > chat.studentsContracted && (
            <p className="text-sm text-amber-700 dark:text-amber-400">{t('overContract')}</p>
          )}
          {chat.capScope === 'institution' && chat.poolSize != null ? (
            <div className="space-y-1.5">
              <p className="text-sm">{t('pool', { used: int(chat.poolUsed ?? 0), size: int(chat.poolSize) })}</p>
              <Meter used={chat.poolUsed ?? 0} total={chat.poolSize} label={t('poolLabel')} />
              <p className="text-xs text-muted-foreground">{t('poolHelp', { date: date(chat.renewsOn) })}</p>
            </div>
          ) : chat.messageLimitPerStudent != null ? (
            <>
              <p className="text-sm">{t('perStudentLimit', { limit: int(chat.messageLimitPerStudent), daily: int(chat.dailyLimit) })}</p>
              {chat.studentsAtLimit != null && (
                <p className="text-sm text-muted-foreground">{t('atLimit', { count: chat.studentsAtLimit, date: date(chat.renewsOn) })}</p>
              )}
            </>
          ) : (
            <p className="text-sm">{t('dailyOnly', { daily: int(chat.dailyLimit) })}</p>
          )}
        </section>

        <section aria-labelledby="usage-corrections" className="space-y-2">
          <h3 id="usage-corrections" className="text-sm font-medium">{t('correctionsTitle')}</h3>
          <p className="text-sm">{t('attempts', { perDay: corr.limits.perDay, total: corr.limits.total, max: corr.maxOpenQuestions })}</p>
          {corr.balance ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">
                {t('balance', { used: int(corr.balance.used), total: int(corr.balance.total), left: int(corr.balance.left) })}
              </p>
              <Meter used={corr.balance.used} total={corr.balance.total} label={t('balanceLabel')} />
              <p className="text-xs text-muted-foreground">
                {corr.balance.left === 0
                  ? t('balanceEmpty')
                  : corr.runsOutAfterEnd || !corr.runOutDate
                    ? t('projectionAfterEnd')
                    : t('projection', { date: date(corr.runOutDate) })}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('noBalance')}</p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
