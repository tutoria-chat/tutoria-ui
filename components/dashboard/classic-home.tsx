'use client';

import React, { lazy, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/layout/page-header';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import {
  Building2,
  Users,
  Key,
  Plus,
  Bot,
  DollarSign,
  MessageSquare,
  UserCheck,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '@/components/auth/auth-provider';
import { getUserRoleDisplayName } from '@/lib/permissions';
import { apiClient } from '@/lib/api';
import type {
  UsageAnalyticsSummaryResponseDto,
  UnifiedDashboardResponseDto
} from '@/lib/types';

// Lazy load analytics components
const StatsCard = lazy(() => import('@/components/analytics/stats-card').then(mod => ({ default: mod.StatsCard })));

// AI cost per message is a fraction of a cent: below $1 show 4 decimals, so a small
// but real total never reads "$0.00".
function formatUsd(value: number): string {
  return `$${value.toFixed(value > 0 && value < 1 ? 4 : 2)}`;
}

export function ClassicHome() {
  const { user } = useAuth();
  const t = useTranslations('dashboard');
  const tAnalytics = useTranslations('analytics');
  const tNav = useTranslations('sidebar');

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<UsageAnalyticsSummaryResponseDto | null>(null);

  const isSuperAdmin = user?.role === 'super_admin';
  const isAdmin = isSuperAdmin || user?.role === 'manager' || user?.role === 'platform_coordinator' || user?.role === 'tutor' || (user?.role === 'professor' && user?.isAdmin);

  useEffect(() => {
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }

    const loadDashboardData = async () => {
      try {
        setLoading(true);

        // Calculate last 30 days date range
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30);

        const params: Record<string, string> = {
          startDate: startDate.toISOString().split('T')[0],
          endDate: endDate.toISOString().split('T')[0],
        };

        // For prof_admin, filter by their university
        if (!isSuperAdmin && user.universityId) {
          params.universityId = user.universityId.toString();
        }

        // Load all data in a single unified API call (improves performance from ~100 DynamoDB queries to ~25)
        const unifiedData = await apiClient.getAnalyticsDashboardUnified(params).catch(() => null);

        // Extract summary from unified response
        const summaryData = unifiedData?.summary;

        if (summaryData) {
          const transformedSummary: UsageAnalyticsSummaryResponseDto = {
            totalMessages: summaryData.overview.totalMessages,
            totalCostUSD: summaryData.overview.totalCostUSD,
            uniqueStudents: summaryData.overview.uniqueStudents,
            averageResponseTime: summaryData.healthIndicators.averageResponseTime,
            comparedToPrevious: {
              messagesPercentChange: summaryData.growth.messagesGrowth,
              costPercentChange: summaryData.growth.costGrowth,
              studentsPercentChange: summaryData.growth.studentGrowth,
            },
            dailyStats: [],
          };
          setSummary(transformedSummary);
        } else {
          setSummary(null);
        }
      } catch (error) {
        console.error('Error loading dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, [user, isAdmin, isSuperAdmin]);

  if (!user) return null;

  const roleDisplayName = getUserRoleDisplayName(user.role);
  const userName = user.firstName || user.email?.split('@')[0] || t('welcome', { userName: 'User' }).split(',')[1]?.trim() || 'User';

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('welcome', { userName })}
        description={t('description', { roleDisplayName })}
      />

      {/* Shortcuts: the platform pages used most, one click each. */}
      <nav aria-label={t('quickActions.title')} className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(12rem,1fr))]">
        {[
          { href: '/universities/create', label: t('quickActions.createUniversity'), icon: Plus, primary: true },
          { href: '/universities', label: tNav('universities'), icon: Building2 },
          { href: '/users', label: tNav('users'), icon: Users },
          { href: '/integrations', label: tNav('integrations'), icon: Key },
          { href: '/models', label: tNav('aiModels'), icon: Bot },
          { href: '/analytics', label: tNav('reports'), icon: TrendingUp },
        ].map(({ href, label, icon: Icon, primary }) => (
          <Link
            key={href}
            href={href}
            className={
              primary
                ? 'flex items-center gap-3 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                : 'flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
            }
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>

      {/* Stats Cards - Only for Admin Users */}
      {isAdmin && (
        <>
          {loading ? (
            <div className="flex items-center justify-center min-h-[200px]">
              <LoadingSpinner size="xl" className="text-primary" />
            </div>
          ) : (
            <>
              {/* Stats Overview */}
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Suspense fallback={<LoadingSpinner />}>
                  <StatsCard
                    title={tAnalytics('summary.totalMessages')}
                    value={(summary?.totalMessages ?? 0).toLocaleString()}
                    description={tAnalytics('dashboard.last30Days')}
                    icon={MessageSquare}
                    trend={summary?.comparedToPrevious ? {
                      value: summary.comparedToPrevious.messagesPercentChange,
                      label: tAnalytics('summary.vsPrevious'),
                      isPositive: summary.comparedToPrevious.messagesPercentChange >= 0
                    } : undefined}
                  />
                </Suspense>

                {/* Cost is internal-only — shown to super admins (us), never to
                    customers (managers, tutors, coordinators, admin professors). */}
                {isSuperAdmin && (
                  <Suspense fallback={<LoadingSpinner />}>
                    <StatsCard
                      title={tAnalytics('summary.totalCost')}
                      value={formatUsd(summary?.totalCostUSD ?? 0)}
                      description={tAnalytics('dashboard.last30Days')}
                      icon={DollarSign}
                      trend={summary?.comparedToPrevious ? {
                        value: summary.comparedToPrevious.costPercentChange,
                        label: tAnalytics('summary.vsPrevious'),
                        isPositive: summary.comparedToPrevious.costPercentChange <= 0
                      } : undefined}
                    />
                  </Suspense>
                )}

                <Suspense fallback={<LoadingSpinner />}>
                  <StatsCard
                    title={tAnalytics('summary.uniqueStudents')}
                    value={summary?.uniqueStudents ?? 0}
                    description={tAnalytics('dashboard.last30Days')}
                    icon={UserCheck}
                    trend={summary?.comparedToPrevious ? {
                      value: summary.comparedToPrevious.studentsPercentChange,
                      label: tAnalytics('summary.vsPrevious'),
                      isPositive: summary.comparedToPrevious.studentsPercentChange >= 0
                    } : undefined}
                  />
                </Suspense>

                <Suspense fallback={<LoadingSpinner />}>
                  <StatsCard
                    title={tAnalytics('summary.avgResponseTime')}
                    value={summary?.averageResponseTime ? `${(summary.averageResponseTime / 1000).toFixed(2)}s` : 'N/A'}
                    description={tAnalytics('dashboard.last30Days')}
                    icon={TrendingUp}
                  />
                </Suspense>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}