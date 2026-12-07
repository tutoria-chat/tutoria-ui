'use client';

/**
 * Results: one row per attempt, closed-ended auto score, integrity signal counts
 * and the human correction state. Signals are never verdicts: a flagged row only
 * says "Vale conferir". Grading happens in the separate review window.
 */
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ClipboardCheck, Eye, Loader2, RefreshCw, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamAttemptStatus, ExamAttemptSummary } from '@/lib/types';
import { formatExamDateTime, formatPoints } from './exam-utils';
import { FlaggedBadge, IntegrityChips, IntegrityLegendButton } from './integrity-signals';
import { openReviewWindow, REVIEW_CHANNEL, type ReviewMessage } from './review/review-window';

const STATUS_KEY: Record<ExamAttemptStatus, 'statusInProgress' | 'statusSubmitted' | 'statusExpired'> = {
  in_progress: 'statusInProgress',
  submitted: 'statusSubmitted',
  expired: 'statusExpired',
};

interface ExamResultsProps {
  examId: number;
  /** A correction changed in the review window (counts on the exam may change). */
  onReviewChanged?: () => void;
}

export function ExamResults({ examId, onReviewChanged }: ExamResultsProps) {
  const t = useTranslations('provas.results');
  const locale = useLocale();

  const [attempts, setAttempts] = useState<ExamAttemptSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setFailed(false);
    try {
      setAttempts(await apiClient.getExamAttempts(examId));
    } catch (err) {
      console.error('Failed to load exam attempts:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => { void load(); }, [load]);

  // The review window broadcasts every correction change: refresh quietly.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(REVIEW_CHANNEL);
    channel.onmessage = (e: MessageEvent<ReviewMessage>) => {
      if (e.data?.type === 'review-changed' && e.data.examId === examId) {
        void load(true);
        onReviewChanged?.();
      }
    };
    return () => channel.close();
  }, [examId, load, onReviewChanged]);

  const openReview = (attemptId?: number) => {
    if (!openReviewWindow(examId, attemptId)) toast.error(t('popupBlocked'));
  };

  const correctionCell = (a: ExamAttemptSummary) => {
    if (a.status === 'in_progress') return <span className="text-xs text-muted-foreground">—</span>;
    if (a.reviewStatus === 'approved') {
      return a.releasedAt ? (
        <Badge variant="outline" className="text-xs border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {t('correctionReleased')}
        </Badge>
      ) : (
        <Badge variant="outline" className="text-xs border-transparent bg-sky-100 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
          {t('correctionApproved')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-xs whitespace-nowrap">
        {t('correctionPending', { done: a.reviewedCount ?? 0, total: a.questionCount ?? 0 })}
      </Badge>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <IntegrityLegendButton />
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => openReview()}>
            <Eye className="mr-1.5 h-4 w-4" />
            {t('review')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading} aria-label={t('refresh')} title={t('refresh')}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {loading && attempts.length === 0 ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : failed ? (
        <p className="py-8 text-center text-sm text-destructive">{t('loadError')}</p>
      ) : attempts.length === 0 ? (
        <div className="text-center py-10 text-muted-foreground border rounded-lg border-dashed">
          <Users className="h-10 w-10 mx-auto mb-2 opacity-40" />
          <p className="text-sm">{t('empty')}</p>
        </div>
      ) : (
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('student')}</TableHead>
                <TableHead>{t('matricula')}</TableHead>
                <TableHead className="text-center">{t('attempt')}</TableHead>
                <TableHead>{t('status')}</TableHead>
                <TableHead>{t('started')}</TableHead>
                <TableHead>{t('submitted')}</TableHead>
                <TableHead>{t('score')}</TableHead>
                <TableHead>{t('correction')}</TableHead>
                <TableHead>{t('finalScore')}</TableHead>
                <TableHead>{t('integrity')}</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {attempts.map((a) => (
                <TableRow key={a.id} className={cn(a.flagged && 'bg-amber-50/60 dark:bg-amber-950/10')}>
                  <TableCell className="font-medium">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{a.studentName}</span>
                      {a.flagged && <FlaggedBadge />}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{a.matricula || '—'}</TableCell>
                  <TableCell className="text-center">{a.attemptNumber}</TableCell>
                  <TableCell>
                    <Badge variant={a.status === 'in_progress' ? 'secondary' : 'outline'} className="text-xs">
                      {t(STATUS_KEY[a.status] ?? 'statusSubmitted')}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatExamDateTime(a.startedAt, locale)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatExamDateTime(a.submittedAt, locale)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {a.autoScore !== null && a.autoMaxScore !== null ? (
                      <span>{t('scoreValue', { score: formatPoints(a.autoScore), max: formatPoints(a.autoMaxScore) })}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                    {a.hasOpenQuestions && a.reviewStatus !== 'approved' && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="ml-1.5 text-xs text-muted-foreground underline decoration-dotted cursor-help">
                            {t('openPending')}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">{t('openPendingHelp')}</TooltipContent>
                      </Tooltip>
                    )}
                  </TableCell>
                  <TableCell>{correctionCell(a)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm font-medium">
                    {a.reviewStatus === 'approved' && a.finalScore !== null && a.maxScore !== null ? (
                      t('scoreValue', { score: formatPoints(a.finalScore), max: formatPoints(a.maxScore) })
                    ) : (
                      <span className="font-normal text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <IntegrityChips integrity={a.integrity} className="max-w-md" />
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8"
                      disabled={a.status === 'in_progress'}
                      onClick={() => openReview(a.id)}
                    >
                      <ClipboardCheck className="mr-1.5 h-4 w-4" />
                      {t('correct')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
