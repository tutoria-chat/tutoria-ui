'use client';

/**
 * Phase 1 results: one row per attempt, closed-ended auto score and integrity
 * signal counts. Signals are never verdicts: a flagged row only says "Vale
 * conferir". The human review window (open-ended grading) arrives in phase 2.
 */
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Eye, HelpCircle, Loader2, RefreshCw, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamAttemptStatus, ExamAttemptSummary, ExamIntegrityCounts } from '@/lib/types';
import { formatExamDateTime, formatPoints } from './exam-utils';

type SignalKey =
  | 'leftPage'
  | 'paste'
  | 'copyBlocked'
  | 'keylessInput'
  | 'fullscreenExit'
  | 'aiExtension'
  | 'concurrentSession'
  | 'resumed';

const SIGNALS: SignalKey[] = [
  'leftPage',
  'paste',
  'keylessInput',
  'aiExtension',
  'concurrentSession',
  'copyBlocked',
  'fullscreenExit',
  'resumed',
];

/** Same signals the API uses for `flagged`; shown with a warmer chip. */
const STRONG_SIGNALS = new Set<SignalKey>(['paste', 'keylessInput', 'aiExtension', 'concurrentSession']);

const STATUS_KEY: Record<ExamAttemptStatus, 'statusInProgress' | 'statusSubmitted' | 'statusExpired'> = {
  in_progress: 'statusInProgress',
  submitted: 'statusSubmitted',
  expired: 'statusExpired',
};

interface ExamResultsProps {
  examId: number;
}

export function ExamResults({ examId }: ExamResultsProps) {
  const t = useTranslations('provas.results');
  const locale = useLocale();

  const [attempts, setAttempts] = useState<ExamAttemptSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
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

  const chipLabel = (key: SignalKey, integrity: ExamIntegrityCounts) => {
    switch (key) {
      case 'leftPage':
        return t('chips.leftPage', { count: integrity.leftPage, seconds: integrity.leftPageSeconds });
      case 'paste':
        return t('chips.paste', { count: integrity.paste, chars: integrity.pastedChars });
      default:
        return t(`chips.${key}`, { count: integrity[key] });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="text-muted-foreground">
              <HelpCircle className="mr-1.5 h-4 w-4" />
              {t('legendButton')}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-96 max-w-[90vw] text-sm">
            <p className="font-medium mb-2">{t('legendTitle')}</p>
            <dl className="space-y-1.5">
              {SIGNALS.map((key) => (
                <div key={key}>
                  <dt className="text-xs font-medium">{t(`signalNames.${key}`)}</dt>
                  <dd className="text-xs text-muted-foreground">{t(`legend.${key}`)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 border-t pt-2 text-xs text-muted-foreground">{t('legendFooter')}</p>
          </PopoverContent>
        </Popover>
        <div className="flex items-center gap-2">
          {/* Phase 2 opens the human review in a separate window. */}
          <Button variant="outline" size="sm" disabled title={t('reviewSoon')}>
            <Eye className="mr-1.5 h-4 w-4" />
            {t('review')}
            <span className="ml-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">{t('reviewSoon')}</span>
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
                <TableHead>{t('integrity')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attempts.map((a) => {
                const active = SIGNALS.filter((key) => (a.integrity?.[key] ?? 0) > 0);
                return (
                  <TableRow key={a.id} className={cn(a.flagged && 'bg-amber-50/60 dark:bg-amber-950/10')}>
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{a.studentName}</span>
                        {a.flagged && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge
                                variant="outline"
                                className="text-[11px] border-amber-400 text-amber-800 bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200"
                              >
                                {t('flagged')}
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs">{t('flaggedHelp')}</TooltipContent>
                          </Tooltip>
                        )}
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
                      {a.hasOpenQuestions && (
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
                    <TableCell>
                      {active.length === 0 ? (
                        <span className="text-xs text-muted-foreground">{t('noSignals')}</span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-md">
                          {active.map((key) => (
                            <Tooltip key={key}>
                              <TooltipTrigger asChild>
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] cursor-help whitespace-nowrap',
                                    STRONG_SIGNALS.has(key) || (key === 'leftPage' && a.integrity.leftPageSeconds >= 30)
                                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                                      : 'bg-muted text-muted-foreground',
                                  )}
                                >
                                  {chipLabel(key, a.integrity)}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-xs">{t(`legend.${key}`)}</TooltipContent>
                            </Tooltip>
                          ))}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
