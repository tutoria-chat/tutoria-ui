'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { SectionNav } from '@/components/layout/section-nav';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { CorrectionRow } from '@/components/home/correction-row';
import { REVIEW_CHANNEL } from '@/components/courses/provas/review/review-window';
import { apiClient } from '@/lib/api';
import { invalidateStaffHome, useStaffHome } from '@/lib/hooks/use-staff-home';
import type { CorrectionKind, CorrectionsPage } from '@/lib/types';

const PAGE_SIZE = 25;

/**
 * One queue for everything a professor has to correct (plan 5.5 item 3): submitted
 * exam attempts waiting for review and students' contestações. Each item opens the
 * review window, where the read-first rule applies.
 */
function CorrectionsInbox() {
  const t = useTranslations('corrections');
  const router = useRouter();
  const search = useSearchParams();
  const home = useStaffHome();
  const kindParam = search.get('kind');
  const kind: CorrectionKind | 'all' = kindParam === 'exam_attempt' || kindParam === 'appeal' ? kindParam : 'all';
  const courseId = Number(search.get('courseId')) || undefined;

  const [page, setPage] = useState(1);
  const [data, setData] = useState<CorrectionsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiClient.getCorrections({ courseId, kind: kind === 'all' ? undefined : kind, page, size: PAGE_SIZE }));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [courseId, kind, page]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [courseId, kind]);

  // The review window tells us when a correction changed, so the list stays current.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(REVIEW_CHANNEL);
    channel.onmessage = () => { void load(); invalidateStaffHome(); };
    return () => channel.close();
  }, [load]);

  const setCourse = (value: string) => {
    const params = new URLSearchParams(search.toString());
    if (value) params.set('courseId', value);
    else params.delete('courseId');
    router.replace(`/corrections${params.size ? `?${params}` : ''}`, { scroll: false });
  };

  const courseOptions = (home.data?.courses ?? []).map((c) => ({ value: String(c.id), label: c.name }));
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" />
            {t('refresh')}
          </Button>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SectionNav
          variant="pills"
          param="kind"
          keep={['courseId']}
          label={t('filterLabel')}
          active={kind}
          items={[
            { key: 'all', label: t('filters.all'), badge: data ? data.counts.examAttempts + data.counts.appeals : undefined },
            { key: 'exam_attempt', label: t('filters.exam_attempt'), badge: data?.counts.examAttempts },
            { key: 'appeal', label: t('filters.appeal'), badge: data?.counts.appeals },
          ]}
        />
        <div className="w-full md:w-72">
          <Combobox
            options={[{ value: '', label: t('allCourses') }, ...courseOptions]}
            value={courseId ? String(courseId) : ''}
            onValueChange={setCourse}
            placeholder={t('allCourses')}
            searchPlaceholder={t('searchCourse')}
            emptyMessage={t('noCourse')}
            aria-label={t('courseFilter')}
          />
        </div>
      </div>

      <Card className="py-0">
        <CardContent className="px-5 py-1">
          {loading && !data ? (
            <div className="flex min-h-[30vh] items-center justify-center">
              <LoadingSpinner size="lg" className="text-primary" />
            </div>
          ) : failed ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t('loadError')}</p>
          ) : !data || data.items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              <p className="font-medium">{t('emptyTitle')}</p>
              <p className="max-w-md text-sm text-muted-foreground">{t('emptyDescription')}</p>
            </div>
          ) : (
            <ul className="divide-y">
              {data.items.map((item) => (
                <CorrectionRow key={`${item.kind}-${item.attemptId}-${item.appealId}`} item={item} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {data && totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('previous')}</Button>
          <span className="tabular-nums text-muted-foreground">{t('pageOf', { page, total: totalPages })}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>{t('next')}</Button>
        </div>
      )}
    </div>
  );
}

export default function CorrectionsPageRoute() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="xl" className="text-primary" /></div>}>
      <CorrectionsInbox />
    </Suspense>
  );
}
