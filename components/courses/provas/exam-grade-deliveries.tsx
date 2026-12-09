'use client';

/**
 * "Envio de notas": where released grades go (the institution's system via REST,
 * the LMS gradebook via LTI) and how each send went. Failed sends can be requeued.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { RefreshCw, RotateCcw, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { GradeDelivery, GradeDeliveryOverview, GradeDeliveryStatus } from '@/lib/types';
import { formatExamDateTime } from './exam-utils';
import { REVIEW_CHANNEL, type ReviewMessage } from './review/review-window';

const MAX_ROWS = 50;

const STATUS_CLASS: Record<GradeDeliveryStatus, string> = {
  sent: 'border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200',
  pending: 'border-transparent bg-sky-100 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200',
  failed: 'border-transparent bg-red-100 text-red-900 dark:bg-red-950/40 dark:text-red-200',
  skipped: '',
};

interface ExamGradeDeliveriesProps {
  examId: number;
}

export function ExamGradeDeliveries({ examId }: ExamGradeDeliveriesProps) {
  const t = useTranslations('provas.deliveries');
  const locale = useLocale();

  const [data, setData] = useState<GradeDeliveryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setFailed(false);
    try {
      setData(await apiClient.getExamGradeDeliveries(examId));
    } catch (err) {
      console.error('Failed to load grade deliveries:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => { void load(); }, [load]);

  // Releasing grades in the review window queues new sends: refresh quietly.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(REVIEW_CHANNEL);
    channel.onmessage = (e: MessageEvent<ReviewMessage>) => {
      if (e.data?.type === 'review-changed' && e.data.examId === examId) void load(true);
    };
    return () => channel.close();
  }, [examId, load]);

  const retry = async () => {
    setRetrying(true);
    try {
      const { requeued } = await apiClient.retryExamGradeDeliveries(examId);
      toast.success(t('retried', { count: requeued }));
      await load(true);
    } catch (err) {
      console.error('Failed to requeue grade deliveries:', err);
      toast.error(t('retryError'));
    } finally {
      setRetrying(false);
    }
  };

  const configured = !!data && (data.restEnabled || data.ltiTargets.length > 0 || data.deliveries.length > 0);

  if (!loading && !failed && data && !configured) {
    return (
      <p className="text-xs text-muted-foreground">
        {t.rich('hint', {
          link: (chunks) => (
            <Link href="/integrations" className="underline underline-offset-2 hover:text-foreground">
              {chunks}
            </Link>
          ),
        })}
      </p>
    );
  }

  const rows = data
    ? [...data.deliveries]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_ROWS)
    : [];

  const destination = (d: GradeDelivery) =>
    d.channel === 'rest' ? t('channelRest') : t('channelLti', { target: d.target || t('lmsCourse') });

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4" />
              {t('title')}
            </CardTitle>
            <CardDescription>{t('description')}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {data && data.failed > 0 && (
              <Button variant="outline" size="sm" onClick={() => void retry()} disabled={retrying}>
                {retrying ? <LoadingSpinner size="sm" className="mr-1.5" /> : <RotateCcw className="mr-1.5 h-4 w-4" />}
                {t('retry')}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void load()}
              disabled={loading}
              aria-label={t('refresh')}
              title={t('refresh')}
            >
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && !data ? (
          <div className="flex items-center justify-center py-8">
            <LoadingSpinner size="md" className="text-primary" />
          </div>
        ) : failed || !data ? (
          <p className="py-4 text-center text-sm text-destructive">{t('loadError')}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t('channels')}</span>
              <Badge variant={data.restEnabled ? 'default' : 'secondary'} className="text-xs">
                {data.restEnabled ? t('restOn') : t('restOff')}
              </Badge>
              {data.ltiTargets.map((name) => (
                <Badge key={name} variant="outline" className="text-xs">
                  {t('channelLti', { target: name })}
                </Badge>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                ['sent', data.sent],
                ['pending', data.pending],
                ['failed', data.failed],
                ['skipped', data.skipped],
              ] as const).map(([key, value]) => (
                <div key={key} className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">{t(`counts.${key}`)}</p>
                  <p className={cn('text-lg font-semibold', key === 'failed' && value > 0 && 'text-destructive')}>
                    {value}
                  </p>
                </div>
              ))}
            </div>

            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('empty')}</p>
            ) : (
              <div className="space-y-1.5">
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('student')}</TableHead>
                        <TableHead>{t('destination')}</TableHead>
                        <TableHead>{t('event')}</TableHead>
                        <TableHead>{t('status')}</TableHead>
                        <TableHead className="text-center">{t('attempts')}</TableHead>
                        <TableHead>{t('lastError')}</TableHead>
                        <TableHead>{t('sentAt')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((d) => (
                        <TableRow key={d.id}>
                          <TableCell>
                            <div className="font-medium">{d.studentName}</div>
                            {d.matricula && <div className="text-xs text-muted-foreground">{d.matricula}</div>}
                          </TableCell>
                          <TableCell className="text-sm">{destination(d)}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm">{t(`events.${d.event}`)}</TableCell>
                          <TableCell>
                            <Badge variant={d.status === 'skipped' ? 'secondary' : 'outline'} className={cn('text-xs whitespace-nowrap', STATUS_CLASS[d.status])}>
                              {t(`statuses.${d.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center text-sm">{d.attemptCount}</TableCell>
                          <TableCell className="max-w-[16rem]">
                            {d.lastError ? (
                              <span className="block truncate text-xs text-muted-foreground" title={d.lastError}>
                                {d.responseStatus ? `${d.responseStatus} · ` : ''}{d.lastError}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">{formatExamDateTime(d.deliveredAt, locale)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {data.deliveries.length > MAX_ROWS && (
                  <p className="text-xs text-muted-foreground">{t('showingLatest', { count: MAX_ROWS, total: data.deliveries.length })}</p>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
