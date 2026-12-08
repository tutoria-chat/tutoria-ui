'use client';

/**
 * Chrome-less review (correção) window for one exam: attempts list on the left,
 * the attempt under review on the right. Opened from the Resultados tab.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from './review-toast';
import { BarChart3, ClipboardList, Eye, Loader2, MessageSquareWarning, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamAppeal, ExamAttemptReview, ExamAttemptSummary, ExamDetail, ExamReviewQuestion } from '@/lib/types';
import { ExamStatusBadge } from '../exam-status-badge';
import { formatPoints } from '../exam-utils';
import { FlaggedBadge } from '../integrity-signals';
import { ReviewAssistantReport } from './review-assistant-report';
import { ReviewAttemptPanel } from './review-attempt-panel';
import { hasPendingReviewSaves } from './review-question-card';
import { apiMessage, broadcastReviewChanged, type ReviewMessage } from './review-window';

type Filter = 'all' | 'pending' | 'approved' | 'released' | 'flagged' | 'appeals';
const FILTERS: Filter[] = ['all', 'pending', 'approved', 'released', 'flagged', 'appeals'];

const isInProgress = (a: ExamAttemptSummary) => a.status === 'in_progress';
const isPending = (a: ExamAttemptSummary) => !isInProgress(a) && a.reviewStatus !== 'approved';
/** "Confirmadas" = approved and not released yet (released ones have their own chip). */
const isApprovedOnly = (a: ExamAttemptSummary) => a.reviewStatus === 'approved' && !a.releasedAt;
const isReleased = (a: ExamAttemptSummary) => a.reviewStatus === 'approved' && !!a.releasedAt;
const hasOpenAppeals = (a: ExamAttemptSummary) => (a.openAppeals ?? 0) > 0;

function matchesFilter(a: ExamAttemptSummary, filter: Filter): boolean {
  switch (filter) {
    case 'pending': return isPending(a);
    case 'approved': return isApprovedOnly(a);
    case 'released': return isReleased(a);
    case 'flagged': return a.flagged;
    case 'appeals': return hasOpenAppeals(a);
    default: return true;
  }
}

/** Lowercase, accents stripped — "João" matches "joao". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

interface ExamReviewWindowProps {
  examId: number;
  initialAttemptId: number | null;
}

export function ExamReviewWindow({ examId, initialAttemptId }: ExamReviewWindowProps) {
  const t = useTranslations('provas.review');
  const tList = useTranslations('provas.review.list');

  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [courseName, setCourseName] = useState<string | null>(null);
  const [examError, setExamError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<ExamAttemptSummary[]>([]);
  const [attemptsLoaded, setAttemptsLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Read once: the URL's ?attempt= is rewritten below as the selection changes.
  const [startAttemptId] = useState(initialAttemptId);
  const [selectedId, setSelectedId] = useState<number | null>(initialAttemptId);
  const [review, setReview] = useState<ExamAttemptReview | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [releaseAllOpen, setReleaseAllOpen] = useState(false);
  const [releasingAll, setReleasingAll] = useState(false);
  const [appeals, setAppeals] = useState<ExamAppeal[]>([]);
  const [reportOpen, setReportOpen] = useState(false);

  const reviewRequest = useRef(0);
  const broadcastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- loading -------------------------------------------------------------

  const loadExam = useCallback(async () => {
    try {
      const data = await apiClient.getExam(examId);
      setExam(data);
      setExamError(null);
      return data;
    } catch (err) {
      console.error('Failed to load exam:', err);
      setExamError(apiMessage(err, t('loadError')));
      return null;
    }
  }, [examId, t]);

  const loadAttempts = useCallback(async () => {
    try {
      const data = await apiClient.getExamAttempts(examId);
      setAttempts(data);
      return data;
    } catch (err) {
      console.error('Failed to load attempts:', err);
      toast.error(apiMessage(err, t('loadError')));
      return null;
    } finally {
      setAttemptsLoaded(true);
    }
  }, [examId, t]);

  // Contestações: best effort, the review works without them.
  const loadAppeals = useCallback(async () => {
    try {
      const data = await apiClient.getExamAppeals(examId);
      setAppeals(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load appeals:', err);
    }
  }, [examId]);

  const loadReview = useCallback(async (attemptId: number, quiet = false) => {
    const request = ++reviewRequest.current;
    if (!quiet) {
      setReviewLoading(true);
      setReview(null);
    }
    setReviewError(null);
    try {
      const data = await apiClient.getExamAttemptReview(examId, attemptId);
      if (request === reviewRequest.current) setReview(data);
    } catch (err) {
      console.error('Failed to load attempt review:', err);
      if (request === reviewRequest.current) setReviewError(apiMessage(err, t('attemptLoadError')));
    } finally {
      if (request === reviewRequest.current) setReviewLoading(false);
    }
  }, [examId, t]);

  // First load: exam + attempts; default to ?attempt= or the first pending one.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [examData, list] = await Promise.all([loadExam(), loadAttempts(), loadAppeals()]);
      if (cancelled) return;
      if (examData) {
        apiClient.getCourse(examData.courseId)
          .then((c) => { if (!cancelled) setCourseName(c?.name ?? null); })
          .catch(() => { /* the course name is only decoration */ });
      }
      if (startAttemptId === null && list) {
        const first = list.find(isPending);
        if (first) setSelectedId(first.id);
      }
    })();
    return () => { cancelled = true; };
  }, [startAttemptId, loadAppeals, loadAttempts, loadExam]);

  const selected = useMemo(() => attempts.find((a) => a.id === selectedId) ?? null, [attempts, selectedId]);
  const selectedInProgress = selected ? isInProgress(selected) : false;

  useEffect(() => {
    if (selectedId === null || selectedInProgress) {
      setReview(null);
      return;
    }
    void loadReview(selectedId);
  }, [loadReview, selectedId, selectedInProgress]);

  // Keep ?attempt= in the URL so a reload lands on the same attempt.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (selectedId) url.searchParams.set('attempt', String(selectedId));
    else url.searchParams.delete('attempt');
    window.history.replaceState(window.history.state, '', url.toString());
  }, [selectedId]);

  // Title: "Revisão — <exam>"
  useEffect(() => {
    document.title = exam ? t('pageTitle', { title: exam.title }) : t('windowTitle');
  }, [exam, t]);

  // The results tab asks this (already open) window to show an attempt.
  useEffect(() => {
    const onMessage = (e: MessageEvent<ReviewMessage>) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === 'select-attempt' && e.data.examId === examId) setSelectedId(e.data.attemptId);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [examId]);

  // Warn before closing with unsaved points/comments.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasPendingReviewSaves()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => () => {
    if (broadcastTimer.current) clearTimeout(broadcastTimer.current);
  }, []);

  const notifyChanged = useCallback((immediate = false) => {
    if (broadcastTimer.current) clearTimeout(broadcastTimer.current);
    if (immediate) {
      broadcastReviewChanged(examId);
      return;
    }
    broadcastTimer.current = setTimeout(() => broadcastReviewChanged(examId), 1500);
  }, [examId]);

  // --- mutations -----------------------------------------------------------

  const onQuestionSaved = useCallback((attemptId: number, saved: ExamReviewQuestion) => {
    setReview((current) => {
      if (!current || current.id !== attemptId) return current;
      const questions = current.questions.map((q) => (q.questionId === saved.questionId ? saved : q));
      const reviewedCount = questions.filter((q) => q.answer.reviewedAt !== null).length;
      const currentScore = questions.reduce((sum, q) => sum + (q.answer.reviewedPoints ?? 0), 0);
      return { ...current, questions, reviewedCount, currentScore };
    });
    // The list row follows through the effect below.
    notifyChanged();
  }, [notifyChanged]);

  // Keep the list row's progress in step with the attempt under review.
  useEffect(() => {
    if (!review) return;
    setAttempts((list) => {
      let changed = false;
      const next = list.map((a) => {
        if (a.id !== review.id) return a;
        if (
          a.reviewedCount === review.reviewedCount
          && a.reviewStatus === review.reviewStatus
          && a.finalScore === review.finalScore
          && a.releasedAt === review.releasedAt
        ) return a;
        changed = true;
        return {
          ...a,
          reviewedCount: review.reviewedCount,
          questionCount: review.questionCount || a.questionCount,
          reviewStatus: review.reviewStatus,
          finalScore: review.finalScore,
          maxScore: review.maxScore,
          approvedAt: review.approvedAt,
          releasedAt: review.releasedAt,
        };
      });
      return changed ? next : list;
    });
  }, [review]);

  const onReplaced = useCallback((fresh: ExamAttemptReview) => {
    reviewRequest.current += 1; // drop any in-flight GET for the old state
    setReview(fresh);
    setReviewLoading(false);
    void loadAttempts();
    void loadExam();
    notifyChanged(true);
  }, [loadAttempts, loadExam, notifyChanged]);

  const reloadCurrent = useCallback(() => {
    if (selectedId !== null) void loadReview(selectedId, true);
    void loadAttempts();
    void loadExam();
    void loadAppeals();
    notifyChanged(true);
  }, [loadAppeals, loadAttempts, loadExam, loadReview, notifyChanged, selectedId]);

  const onAppealResponded = useCallback((saved: ExamAppeal) => {
    setAppeals((list) => list.map((a) => (a.id === saved.id ? { ...a, ...saved } : a)));
    setAttempts((list) => list.map((a) => (
      a.id === saved.attemptId ? { ...a, openAppeals: Math.max(0, (a.openAppeals ?? 0) - 1) } : a
    )));
    notifyChanged();
  }, [notifyChanged]);

  const refreshAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadExam(),
        loadAttempts(),
        loadAppeals(),
        selectedId !== null && !selectedInProgress ? loadReview(selectedId, true) : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const releaseAll = async () => {
    setReleasingAll(true);
    try {
      const res = await apiClient.releaseExamGrades(examId);
      toast.success(t('releasedToast', { count: res?.released ?? 0 }));
      setReleaseAllOpen(false);
      reloadCurrent();
    } catch (err) {
      console.error('Release all failed:', err);
      setReleaseAllOpen(false);
      toast.error(apiMessage(err, t('genericError')));
    } finally {
      setReleasingAll(false);
    }
  };

  // --- derived -------------------------------------------------------------

  const counts = useMemo(() => ({
    all: attempts.length,
    pending: attempts.filter(isPending).length,
    approved: attempts.filter(isApprovedOnly).length,
    released: attempts.filter(isReleased).length,
    flagged: attempts.filter((a) => a.flagged).length,
    appeals: attempts.filter(hasOpenAppeals).length,
  }), [attempts]);
  const openAppealsTotal = useMemo(
    () => attempts.reduce((sum, a) => sum + (a.openAppeals ?? 0), 0),
    [attempts],
  );
  const selectedAppeals = useMemo(
    () => appeals
      .filter((a) => a.attemptId === selectedId)
      .sort((a, b) => (a.status === b.status ? a.createdAt.localeCompare(b.createdAt) : a.status === 'open' ? -1 : 1)),
    [appeals, selectedId],
  );
  const guarded = exam?.assistantMode === 'guarded_score';

  const visible = useMemo(() => {
    const q = normalize(search.trim());
    return attempts.filter((a) => {
      if (!matchesFilter(a, filter)) return false;
      if (!q) return true;
      return normalize(a.studentName).includes(q) || normalize(a.matricula ?? '').includes(q);
    });
  }, [attempts, filter, search]);

  const nextPendingId = useMemo(() => {
    if (attempts.length === 0) return null;
    const start = attempts.findIndex((a) => a.id === selectedId);
    for (let step = 1; step <= attempts.length; step++) {
      const a = attempts[(start + step + attempts.length) % attempts.length];
      if (a.id !== selectedId && isPending(a)) return a.id;
    }
    return null;
  }, [attempts, selectedId]);

  // --- render --------------------------------------------------------------

  if (examError && !exam) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-destructive">{examError}</p>
        <Button variant="outline" size="sm" onClick={() => void refreshAll()}>
          <RefreshCw className="mr-2 h-4 w-4" />
          {t('refresh')}
        </Button>
      </div>
    );
  }

  if (!exam || !attemptsLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner size="xl" className="text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background lg:h-screen">
      {/* Header */}
      <header className="shrink-0 border-b bg-card px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold break-words">{exam.title}</h1>
              <ExamStatusBadge status={exam.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {[courseName, exam.moduleName].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-md bg-muted px-2 py-1">{t('counters.pending', { count: counts.pending })}</span>
              <span className="rounded-md bg-sky-100 px-2 py-1 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                {t('counters.approved', { count: counts.approved })}
              </span>
              <span className="rounded-md bg-emerald-100 px-2 py-1 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                {t('counters.released', { count: counts.released })}
              </span>
              {openAppealsTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter('appeals')}
                  className="flex items-center gap-1 rounded-md bg-orange-100 px-2 py-1 text-orange-900 hover:bg-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:hover:bg-orange-950/60"
                >
                  <MessageSquareWarning className="h-3.5 w-3.5" />
                  {t('counters.appeals', { count: openAppealsTotal })}
                </button>
              )}
            </div>
            {guarded && (
              <Button variant="outline" size="sm" onClick={() => setReportOpen(true)}>
                <BarChart3 className="mr-1.5 h-4 w-4" />
                {t('assistantReport')}
              </Button>
            )}
            <Button size="sm" onClick={() => setReleaseAllOpen(true)} disabled={counts.approved === 0}>
              <Eye className="mr-1.5 h-4 w-4" />
              {t('releaseAll', { count: counts.approved })}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void refreshAll()}
              disabled={refreshing}
              aria-label={t('refresh')}
              title={t('refresh')}
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Attempts list */}
        <aside className="flex flex-col border-b lg:min-h-0 lg:border-b-0 lg:border-r">
          <div className="shrink-0 space-y-2 border-b p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tList('search')}
                aria-label={tList('search')}
                className="h-9 pl-8"
              />
            </div>
            <div className="flex flex-wrap gap-1" role="group">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
                    filter === f
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  {tList(`filters.${f}`)} <span className="tabular-nums opacity-80">{counts[f]}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto lg:max-h-none lg:min-h-0 lg:flex-1">
            {attempts.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">{tList('empty')}</p>
            ) : visible.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">{tList('noResults')}</p>
            ) : (
              <ul className="divide-y">
                {visible.map((a) => {
                  const inProgress = isInProgress(a);
                  const active = a.id === selectedId;
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        disabled={inProgress}
                        onClick={() => setSelectedId(a.id)}
                        aria-current={active ? 'true' : undefined}
                        title={inProgress ? tList('inProgressHelp') : undefined}
                        className={cn(
                          'flex w-full flex-col gap-1 px-3 py-2.5 text-left transition-colors',
                          active ? 'bg-primary/10' : 'hover:bg-muted/60',
                          inProgress && 'cursor-not-allowed opacity-60 hover:bg-transparent',
                          active && 'border-l-2 border-l-primary pl-[10px]',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 truncate text-sm font-medium">{a.studentName}</span>
                          <RowStatus attempt={a} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            {[a.matricula, tList('attemptNumber', { number: a.attemptNumber })].filter(Boolean).join(' · ')}
                          </span>
                          <span className="tabular-nums">
                            {inProgress
                              ? tList('inProgress')
                              : a.reviewStatus === 'approved' && a.finalScore !== null
                                ? `${formatPoints(a.finalScore)} / ${formatPoints(a.maxScore)}`
                                : tList('progress', { done: a.reviewedCount ?? 0, total: a.questionCount ?? 0 })}
                          </span>
                        </div>
                        {(a.flagged || hasOpenAppeals(a)) && (
                          <div className="flex flex-wrap gap-1">
                            {a.flagged && <FlaggedBadge />}
                            {hasOpenAppeals(a) && <AppealBadge count={a.openAppeals ?? 0} />}
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Attempt under review */}
        <main className="lg:min-h-0 lg:overflow-y-auto">
          {selectedId === null ? (
            <EmptyState text={t('selectPrompt')} />
          ) : selectedInProgress ? (
            <EmptyState text={t('inProgressAttempt')} />
          ) : reviewLoading || (!review && !reviewError) ? (
            <div className="flex items-center justify-center py-24">
              <LoadingSpinner size="lg" className="text-primary" />
            </div>
          ) : reviewError || !review ? (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
              <p className="text-sm text-destructive">{reviewError}</p>
              <Button variant="outline" size="sm" onClick={() => void loadReview(selectedId)}>
                <RefreshCw className="mr-2 h-4 w-4" />
                {t('refresh')}
              </Button>
            </div>
          ) : (
            <ReviewAttemptPanel
              examId={examId}
              review={review}
              onQuestionSaved={onQuestionSaved}
              onReplaced={onReplaced}
              onReload={reloadCurrent}
              onNextPending={() => nextPendingId !== null && setSelectedId(nextPendingId)}
              hasNextPending={nextPendingId !== null}
              guarded={guarded}
              appeals={selectedAppeals}
              onAppealResponded={onAppealResponded}
            />
          )}
        </main>
      </div>

      {guarded && <ReviewAssistantReport examId={examId} open={reportOpen} onOpenChange={setReportOpen} />}

      <AlertDialog open={releaseAllOpen} onOpenChange={(o) => !o && !releasingAll && setReleaseAllOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('releaseAllTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('releaseAllDescription', { count: counts.approved })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={releasingAll}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={releasingAll}
              onClick={(e) => { e.preventDefault(); void releaseAll(); }}
            >
              {releasingAll && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('releaseConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RowStatus({ attempt }: { attempt: ExamAttemptSummary }) {
  const tList = useTranslations('provas.review.list');
  const base = 'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap';
  if (isInProgress(attempt)) {
    return <span className={cn(base, 'bg-muted text-muted-foreground')}>{tList('inProgress')}</span>;
  }
  if (isReleased(attempt)) {
    return (
      <span className={cn(base, 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200')}>
        {tList('statusReleased')}
      </span>
    );
  }
  if (isApprovedOnly(attempt)) {
    return (
      <span className={cn(base, 'bg-sky-100 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200')}>
        {tList('statusApproved')}
      </span>
    );
  }
  return <span className={cn(base, 'border text-muted-foreground')}>{tList('statusPending')}</span>;
}

function AppealBadge({ count }: { count: number }) {
  const tList = useTranslations('provas.review.list');
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-medium text-orange-900 dark:bg-orange-950/40 dark:text-orange-200">
      <MessageSquareWarning className="h-3 w-3" />
      {count > 1 ? tList('appealBadgeCount', { count }) : tList('appealBadge')}
    </span>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-24 text-center text-muted-foreground">
      <ClipboardList className="h-10 w-10 opacity-40" />
      <p className="max-w-sm text-sm">{text}</p>
    </div>
  );
}
