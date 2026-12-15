'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { MessageSquare, TrendingUp, UserCheck } from 'lucide-react';
import { StatsCard } from '@/components/analytics/stats-card';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/components/auth/auth-provider';

/**
 * Institution usage in the last 30 days for managers. Never shows cost: AI costs are
 * internal and only visible to super admins.
 */
export function UsageSummary() {
  const { user } = useAuth();
  const t = useTranslations('analytics');
  const tHome = useTranslations('home');
  const [data, setData] = useState<{ messages: number; students: number; response: number | null; growth: { messages: number; students: number } | null } | null>(null);

  useEffect(() => {
    if (!user?.universityId) return;
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 30);
    apiClient
      .getAnalyticsDashboardUnified({
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
        universityId: user.universityId,
      })
      .then((res) => {
        const s = res?.summary;
        if (!s) return;
        setData({
          messages: s.overview.totalMessages,
          students: s.overview.uniqueStudents,
          response: s.healthIndicators?.averageResponseTime ?? null,
          growth: s.growth ? { messages: s.growth.messagesGrowth, students: s.growth.studentGrowth } : null,
        });
      })
      .catch(() => setData(null));
  }, [user?.universityId]);

  if (!data) return null;

  return (
    <section aria-labelledby="usage-title" className="space-y-3">
      <h2 id="usage-title" className="text-lg font-semibold">{tHome('usage.title')}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <StatsCard
          title={t('summary.totalMessages')}
          value={data.messages.toLocaleString()}
          description={t('dashboard.last30Days')}
          icon={MessageSquare}
          trend={data.growth ? { value: data.growth.messages, label: t('summary.vsPrevious'), isPositive: data.growth.messages >= 0 } : undefined}
        />
        <StatsCard
          title={t('summary.uniqueStudents')}
          value={data.students}
          description={t('dashboard.last30Days')}
          icon={UserCheck}
          trend={data.growth ? { value: data.growth.students, label: t('summary.vsPrevious'), isPositive: data.growth.students >= 0 } : undefined}
        />
        <StatsCard
          title={t('summary.avgResponseTime')}
          value={data.response ? `${(data.response / 1000).toFixed(1)}s` : '—'}
          description={t('dashboard.last30Days')}
          icon={TrendingUp}
        />
      </div>
    </section>
  );
}
