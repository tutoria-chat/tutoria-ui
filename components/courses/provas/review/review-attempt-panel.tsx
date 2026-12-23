'use client';

/**
 * The attempt under review: student header, integrity signals (never verdicts)
 * with the events timeline, one card per question, and the sticky footer that
 * confirms / releases / reopens the correction.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from './review-toast';
import { BookOpenCheck, ChevronDown, ChevronRight, Eye, Lock, Loader2, RotateCcw, ShieldCheck, SkipForward } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
import { ApiError, apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamAppeal, ExamAttemptReview, ExamIntegrityEvent, ExamReviewQuestion } from '@/lib/types';
import { formatExamDateTime, formatPoints } from '../exam-utils';
import { FlaggedBadge, IntegrityChips, IntegrityLegendButton } from '../integrity-signals';
import { ReviewCorrectTest } from './review-correct-test';
import { ReviewAppeals } from './review-appeals';
import { ReviewQuestionCard } from './review-question-card';
import { apiMessage } from './review-window';

const KNOWN_EVENTS = new Set([
  'left_page',
  'paste',
  'copy_blocked',
  'context_menu_blocked',
  'keyless_input',
  'fullscreen_exit',
  'ai_extension',
  'concurrent_session',
  'resumed',
]);

const commentStorageKey = (attemptId: number) => `tutoria-review-comment-${attemptId}`;

interface ReviewAttemptPanelProps {
  examId: number;
  review: ExamAttemptReview;
  onQuestionSaved: (attemptId: number, question: ExamReviewQuestion) => void;
  /** approve / reopen returned the fresh attempt. */
  onReplaced: (review: ExamAttemptReview) => void;
  /** Something changed server-side (release): refetch the attempt and the list. */
  onReload: () => void;
  onNextPending: () => void;
  hasNextPending: boolean;
  /** exam.assistantMode === 'guarded_score' (score mode at an education institution). */
  guarded?: boolean;
  /** This attempt's contestações. */
  appeals?: ExamAppeal[];
  onAppealResponded?: (appeal: ExamAppeal) => void;
}

export function ReviewAttemptPanel({
  examId,
  review,
  onQuestionSaved,
  onReplaced,
  onReload,
  onNextPending,
  hasNextPending,
  guarded = false,
  appeals = [],
  onAppealResponded,
}: ReviewAttemptPanelProps) {
  const t = useTranslations('provas.review');
  const tList = useTranslations('provas.review.list');
  const tFooter = useTranslations('provas.review.footer');
  const tIntegrity = useTranslations('provas.review.integrity');
  const locale = useLocale();

  const approved = review.reviewStatus === 'approved';
  const questions = useMemo(
    () => [...review.questions].sort((a, b) => a.position - b.position),
    [review.questions],
  );
  const total = questions.length;
  const done = questions.filter((q) => q.answer.reviewedAt !== null).length;
  const maxScore = review.maxScore ?? questions.reduce((sum, q) => sum + q.points, 0);
  // Education institution, any grading mode: open answers need this reviewer's "Li a resposta inteira".
  const readGate = questions.some((q) => q.answer.readRequired === true);

  const [showEvents, setShowEvents] = useState(false);
  const [generalComment, setGeneralComment] = useState('');
  const [busy, setBusy] = useState<'approve' | 'release' | 'reopen' | null>(null);
  const [footerError, setFooterError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'release' | 'reopen' | null>(null);

  // General comment: the server keeps it on approve; until then a per-attempt draft.
  useEffect(() => {
    let draft: string | null = null;
    try {
      draft = sessionStorage.getItem(commentStorageKey(review.id));
    } catch {
      draft = null;
    }
    setGeneralComment(draft ?? review.reviewerComment ?? '');
    setFooterError(null);
  }, [review.id, review.reviewerComment]);

  const updateGeneralComment = (text: string) => {
    setGeneralComment(text);
    try {
      sessionStorage.setItem(commentStorageKey(review.id), text);
    } catch {
      // storage full / disabled: the comment still goes on approve
    }
  };

  const flushers = useRef(new Map<number, () => Promise<void>>());
  const registerFlush = useCallback((questionId: number, flush: (() => Promise<void>) | null) => {
    if (flush) flushers.current.set(questionId, flush);
    else flushers.current.delete(questionId);
  }, []);

  const positionByQuestion = useMemo(
    () => new Map(questions.map((q) => [q.questionId, q.position])),
    [questions],
  );

  const approve = async () => {
    setBusy('approve');
    setFooterError(null);
    try {
      await Promise.all([...flushers.current.values()].map((f) => f()));
      const saved = await apiClient.approveExamAttempt(examId, review.id, generalComment.trim() || null);
      try {
        sessionStorage.removeItem(commentStorageKey(review.id));
      } catch {
        // ignore
      }
      toast.success(tFooter('approvedToast'));
      onReplaced(saved);
    } catch (err) {
      console.error('Approve failed:', err);
      setFooterError(apiMessage(err, t('genericError')));
      if (err instanceof ApiError && err.status === 409) onReload();
    } finally {
      setBusy(null);
    }
  };

  const release = async () => {
    setBusy('release');
    setFooterError(null);
    try {
      await apiClient.releaseExamGrades(examId, [review.id]);
      toast.success(tFooter('releasedToast'));
      setConfirm(null);
      onReload();
    } catch (err) {
      console.error('Release failed:', err);
      setConfirm(null);
      setFooterError(apiMessage(err, t('genericError')));
    } finally {
      setBusy(null);
    }
  };

  const reopen = async () => {
    setBusy('reopen');
    setFooterError(null);
    try {
      const saved = await apiClient.reopenExamAttempt(examId, review.id);
      toast.success(tFooter('reopenedToast'));
      setConfirm(null);
      onReplaced(saved);
    } catch (err) {
      console.error('Reopen failed:', err);
      setConfirm(null);
      setFooterError(apiMessage(err, t('genericError')));
    } finally {
      setBusy(null);
    }
  };

  const eventLabel = (e: ExamIntegrityEvent) =>
    tIntegrity(`events.${KNOWN_EVENTS.has(e.type) ? e.type : 'other'}`);

  const eventTime = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat(locale, { timeStyle: 'medium' }).format(d);
    } catch {
      return d.toLocaleTimeString();
    }
  };

  const statusBadge = approved ? (
    review.releasedAt ? (
      <Badge variant="outline" className="text-xs border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
        {tList('statusReleased')}
      </Badge>
    ) : (
      <Badge variant="outline" className="text-xs border-transparent bg-sky-100 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
        {tList('statusApproved')}
      </Badge>
    )
  ) : (
    <Badge variant="outline" className="text-xs">{tList('statusPending')}</Badge>
  );

  const events = review.events ?? [];

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1 space-y-4 p-4 lg:p-6">
        {/* Student */}
        <section className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold break-words">{review.studentName}</h2>
                {statusBadge}
                {review.flagged && <FlaggedBadge />}
              </div>
              <p className="text-sm text-muted-foreground">
                {[
                  review.matricula ? t('student.matricula', { matricula: review.matricula }) : null,
                  t('student.attempt', { number: review.attemptNumber }),
                  review.status === 'expired'
                    ? t('student.expiredAt', { time: formatExamDateTime(review.submittedAt ?? review.deadlineAt, locale) })
                    : review.submittedAt
                      ? t('student.submittedAt', { time: formatExamDateTime(review.submittedAt, locale) })
                      : null,
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={onNextPending} disabled={!hasNextPending} title={hasNextPending ? undefined : t('noNextPending')}>
              <SkipForward className="mr-1.5 h-4 w-4" />
              {t('nextPending')}
            </Button>
          </div>

          {/* Integrity: signals, never verdicts */}
          <div className="mt-4 space-y-2 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" />
                {tIntegrity('title')}
              </p>
              <IntegrityLegendButton className="h-7" />
            </div>
            <IntegrityChips integrity={review.integrity} />
            <p className="text-xs text-muted-foreground">{tIntegrity('note')}</p>
            {events.length > 0 ? (
              <div>
                <button
                  type="button"
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  onClick={() => setShowEvents((v) => !v)}
                  aria-expanded={showEvents}
                >
                  {showEvents ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  {showEvents ? tIntegrity('hideEvents') : tIntegrity('showEvents', { count: events.length })}
                </button>
                {showEvents && (
                  <ol className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-md border p-2 text-xs">
                    {events.map((e, i) => {
                      const position = e.questionId != null ? positionByQuestion.get(e.questionId) : undefined;
                      const extras = [
                        position ? tIntegrity('eventQuestion', { position }) : null,
                        e.chars ? tIntegrity('eventChars', { count: e.chars }) : null,
                        e.durationMs ? tIntegrity('eventDuration', { seconds: Math.round(e.durationMs / 1000) }) : null,
                      ].filter(Boolean);
                      return (
                        <li key={i} className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-mono tabular-nums text-muted-foreground">{eventTime(e.occurredAt)}</span>
                          <span className="font-medium">{eventLabel(e)}</span>
                          {extras.length > 0 && <span className="text-muted-foreground">{extras.join(' · ')}</span>}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{tIntegrity('noEvents')}</p>
            )}
          </div>
        </section>

        <ReviewAppeals examId={examId} appeals={appeals} onResponded={(a) => onAppealResponded?.(a)} />

        {guarded && !approved && (
          <div className="flex items-start gap-2 rounded-md border border-violet-300 bg-violet-50 p-3 text-sm text-violet-900 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200">
            <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('guarded.notice')}</span>
          </div>
        )}

        {!guarded && readGate && !approved && (
          <div className="flex items-start gap-2 rounded-md border border-violet-300 bg-violet-50 p-3 text-sm text-violet-900 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200">
            <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('readNotice')}</span>
          </div>
        )}

        {!approved && (
          <ReviewCorrectTest
            key={review.id}
            examId={examId}
            attemptId={review.id}
            requestsUsed={review.assistantRequestsUsed ?? 0}
            questions={questions}
            beforeRequest={async () => {
              await Promise.all([...flushers.current.values()].map((f) => f()));
            }}
            onDone={onReload}
          />
        )}

        {approved && (
          <div className="flex items-start gap-2 rounded-md border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{tFooter('readOnly')}</span>
          </div>
        )}

        {/* Questions */}
        <div className="space-y-3">
          {questions.map((q) => (
            <ReviewQuestionCard
              key={`${review.id}-${review.reviewStatus}-${q.questionId}`}
              examId={examId}
              attemptId={review.id}
              question={q}
              readOnly={approved}
              onSaved={onQuestionSaved}
              registerFlush={registerFlush}
              guarded={guarded}
            />
          ))}
        </div>
      </div>

      {/* Sticky footer */}
      <footer className="sticky bottom-0 z-10 border-t bg-background/95 px-4 py-3 shadow-[0_-4px_12px_-6px_rgba(0,0,0,0.15)] backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:px-6">
        {!approved ? (
          <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <div className="shrink-0 space-y-0.5">
              <p className={cn('text-sm font-semibold', done === total ? 'text-emerald-700 dark:text-emerald-300' : '')}>
                {tFooter('progress', { done, total })}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {tFooter('score', { score: formatPoints(review.currentScore), max: formatPoints(maxScore) })}
              </p>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <label htmlFor={`general-comment-${review.id}`} className="text-xs font-medium text-muted-foreground">
                {tFooter('generalComment')}
              </label>
              <Textarea
                id={`general-comment-${review.id}`}
                value={generalComment}
                onChange={(e) => updateGeneralComment(e.target.value)}
                placeholder={tFooter('generalCommentPlaceholder')}
                rows={1}
                className="min-h-[2.5rem] text-sm"
              />
            </div>
            <div className="shrink-0 space-y-1 md:text-right">
              <Button onClick={() => void approve()} disabled={done < total || total === 0 || busy !== null}>
                {busy === 'approve' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {tFooter('approve')}
              </Button>
              {/* Always rendered (invisible when done) so the button never moves under the cursor. */}
              <p className={cn('text-xs text-muted-foreground', done >= total && 'invisible')} aria-hidden={done >= total}>
                {tFooter('approveHint')}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="space-y-0.5">
              <p className="text-base font-semibold tabular-nums">
                {tFooter('finalScore', {
                  score: formatPoints(review.finalScore ?? review.currentScore),
                  max: formatPoints(maxScore),
                })}
              </p>
              <p className="text-xs text-muted-foreground">
                {review.approvedByName
                  ? tFooter('approvedBy', { name: review.approvedByName, time: formatExamDateTime(review.approvedAt, locale) })
                  : tFooter('approvedAt', { time: formatExamDateTime(review.approvedAt, locale) })}
              </p>
              <p className="text-xs text-muted-foreground">
                {review.releasedAt
                  ? review.releasedByName
                    ? tFooter('releasedBy', { name: review.releasedByName, time: formatExamDateTime(review.releasedAt, locale) })
                    : tFooter('releasedAt', { time: formatExamDateTime(review.releasedAt, locale) })
                  : tFooter('notReleased')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setConfirm('reopen')} disabled={busy !== null}>
                <RotateCcw className="mr-2 h-4 w-4" />
                {tFooter('reopen')}
              </Button>
              {!review.releasedAt && (
                <Button onClick={() => setConfirm('release')} disabled={busy !== null}>
                  <Eye className="mr-2 h-4 w-4" />
                  {tFooter('release')}
                </Button>
              )}
            </div>
          </div>
        )}
        {footerError && <p className="mt-2 text-sm text-destructive" role="alert">{footerError}</p>}
      </footer>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && busy === null && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'release' ? tFooter('releaseTitle') : tFooter('reopenTitle')}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                {confirm === 'release' ? (
                  <p>{tFooter('releaseDescription', { name: review.studentName })}</p>
                ) : (
                  <>
                    <p>{tFooter('reopenDescription')}</p>
                    {review.releasedAt && (
                      <p className="font-medium text-amber-700 dark:text-amber-300">{tFooter('reopenReleasedWarning')}</p>
                    )}
                  </>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy !== null}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy !== null}
              onClick={(e) => {
                e.preventDefault();
                void (confirm === 'release' ? release() : reopen());
              }}
            >
              {busy !== null && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {confirm === 'release' ? tFooter('release') : tFooter('reopen')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
