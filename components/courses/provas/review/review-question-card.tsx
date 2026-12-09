'use client';

/**
 * One question of the attempt under review. The professor reads the answer,
 * gives the points (Certa / Errada / partial), optionally comments, and ticks
 * "Conferida" — one by one, never in bulk (CNE/CP 1/2026 Art. 40 §4).
 *
 * Saving: points/comment autosave (debounced) with reviewed=false, or
 * reviewed=true when already ticked. Ticking sends reviewed=true with the
 * current points. MC questions pre-show the key's autoPoints as a suggestion
 * the professor still has to confirm by ticking.
 *
 * Read gate (open answers at an education institution, any grading mode —
 * `answer.readRequired`): the professor first ticks "Li a resposta inteira" —
 * enabled only once both the start and the end of the answer were on screen —
 * which unlocks the assistant and "Conferida". The read is per reviewer
 * (`answer.readByMe`): if another professor read it, this one reads and ticks too.
 * In guarded score the suggested points pre-fill EMPTY points only after this
 * reviewer's read; "Conferida" stays the professor's tick.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { BookOpenCheck, Check, CheckCircle2, ChevronDown, ChevronRight, Loader2, X, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { ApiError, apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamReviewQuestion } from '@/lib/types';
import { formatExamDateTime, formatPoints, OPTION_LETTERS } from '../exam-utils';
import { ReviewAssistant } from './review-assistant';
import { apiMessage } from './review-window';

const AUTOSAVE_MS = 800;

// Saves scheduled or in flight across all cards: the window warns before closing.
const pendingSaves = new Set<string>();
export function hasPendingReviewSaves(): boolean {
  return pendingSaves.size > 0;
}

/** Plain number for the input ("7.5"), '' for null. */
function toInput(n: number | null | undefined): string {
  return n === null || n === undefined ? '' : String(Math.round(n * 100) / 100);
}

/** '' → null; invalid → NaN. Accepts a decimal comma. */
function parsePoints(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : NaN;
}

interface ReviewQuestionCardProps {
  examId: number;
  attemptId: number;
  question: ExamReviewQuestion;
  /** Approved attempt: nothing can change until it is reopened. */
  readOnly: boolean;
  onSaved: (attemptId: number, question: ExamReviewQuestion) => void;
  /** The panel flushes pending autosaves before confirming the correction. */
  registerFlush: (questionId: number, flush: (() => Promise<void>) | null) => void;
  /** exam.assistantMode === 'guarded_score'. */
  guarded?: boolean;
}

export function ReviewQuestionCard({
  examId,
  attemptId,
  question,
  readOnly,
  onSaved,
  registerFlush,
  guarded = false,
}: ReviewQuestionCardProps) {
  const t = useTranslations('provas.review');
  const locale = useLocale();
  const { answer } = question;
  const isMc = question.type === 'multiple_choice';
  const isBlank = answer.answeredAt === null
    && answer.selectedOptionIndex === null
    && !(answer.textAnswer && answer.textAnswer.trim());
  const pendingKey = `${attemptId}-${question.questionId}`;

  // MC: the key's points are pre-shown as a suggestion (not saved until the professor acts).
  const initialPoints = answer.reviewedPoints ?? (isMc ? answer.autoPoints : null);
  const [pointsText, setPointsText] = useState(toInput(initialPoints));
  const [comment, setComment] = useState(answer.reviewerComment ?? '');
  const [reviewed, setReviewed] = useState(answer.reviewedAt !== null);
  /** The points were given by the professor (or saved before), not just the key's suggestion. */
  const [given, setGiven] = useState(answer.reviewedPoints !== null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [showExpected, setShowExpected] = useState(false);

  // "Li a resposta inteira" per open answer and per reviewer, after the end was on screen.
  // Older API without readRequired/readByMe: the gate was guarded-score only and global.
  const requireRead = !isMc && (answer.readRequired ?? guarded);
  const [readByMe, setReadByMe] = useState<boolean>(answer.readByMe ?? (answer.answerReadAt != null));
  /** Latest read by anyone (shown with this reviewer's own tick). */
  const [readAt, setReadAt] = useState<string | null>(answer.answerReadAt ?? null);
  const [readSaving, setReadSaving] = useState(false);
  const [sawStart, setSawStart] = useState(false);
  const [sawEnd, setSawEnd] = useState(false);
  const answerStartRef = useRef<HTMLDivElement | null>(null);
  const answerEndRef = useRef<HTMLDivElement | null>(null);
  const answerRead = !requireRead || readByMe;
  const readByOther = requireRead && !readByMe && readAt !== null;
  const seenWhole = sawStart && sawEnd;

  useEffect(() => {
    if (!requireRead || readByMe || seenWhole) return;
    const start = answerStartRef.current;
    const end = answerEndRef.current;
    if (!start || !end) return;
    if (typeof IntersectionObserver === 'undefined') {
      // Very old browser: don't lock the professor out.
      setSawStart(true);
      setSawEnd(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (entry.target === start) setSawStart(true);
        if (entry.target === end) setSawEnd(true);
      }
    });
    observer.observe(start);
    observer.observe(end);
    return () => observer.disconnect();
  }, [requireRead, readByMe, seenWhole]);

  // Latest values for the debounced/queued saves (state is stale inside timers).
  const latest = useRef({ pointsText, comment, reviewed, given });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const inFlight = useRef(0);

  const syncPending = useCallback(() => {
    if (timer.current || inFlight.current > 0) pendingSaves.add(pendingKey);
    else pendingSaves.delete(pendingKey);
  }, [pendingKey]);

  const pointsValue = parsePoints(pointsText);
  const pointsInvalid = pointsValue !== null && (Number.isNaN(pointsValue) || pointsValue < 0 || pointsValue > question.points);

  /**
   * Queue one PUT with the latest values. reviewed=true needs valid points.
   * markRead = "Li a resposta inteira" by this reviewer (keeps points/comment/reviewed).
   */
  const save = useCallback((reviewedFlag: boolean, markRead = false): Promise<void> => {
    const run = async () => {
      const v = latest.current;
      let parsed = parsePoints(v.pointsText);
      const valid = parsed !== null && !Number.isNaN(parsed) && parsed >= 0 && parsed <= question.points;
      if (parsed !== null && !valid) {
        if (!markRead) return; // the inline error already shows
        // Marking as read must not wait on a half-typed grade: keep the stored points.
        parsed = question.answer.reviewedPoints;
      }
      if (reviewedFlag && parsed === null) return;
      inFlight.current += 1;
      syncPending();
      setSaveState('saving');
      setSaveError(null);
      try {
        const saved = await apiClient.reviewExamQuestion(examId, attemptId, question.questionId, {
          // An untouched MC suggestion isn't "given" points until ticked.
          points: reviewedFlag || v.given ? parsed : null,
          comment: v.comment.trim() ? v.comment : null,
          reviewed: reviewedFlag,
          ...(markRead ? { answerRead: true } : {}),
        });
        setSaveState('saved');
        if (markRead) {
          setReadByMe(saved?.answer?.readByMe ?? true);
          setReadAt(saved?.answer?.answerReadAt ?? new Date().toISOString());
        }
        if (saved?.answer) {
          const isReviewed = saved.answer.reviewedAt !== null;
          // Only follow the server when no newer tick change is waiting.
          if (latest.current.reviewed === reviewedFlag) {
            setReviewed(isReviewed);
            latest.current.reviewed = isReviewed;
          }
          onSaved(attemptId, saved);
        }
      } catch (err) {
        console.error('Review save failed:', err);
        setSaveState('error');
        setSaveError(apiMessage(err, t('grading.saveError')));
        if (reviewedFlag) {
          // The tick didn't stick: show the real state.
          setReviewed(false);
          latest.current.reviewed = false;
        }
        // The server says this reviewer hasn't read it (e.g. stale tab): show the read box again.
        if (markRead || (err instanceof ApiError && err.code === 'read_first')) setReadByMe(false);
      } finally {
        inFlight.current -= 1;
        syncPending();
      }
    };
    chain.current = chain.current.then(run, run);
    return chain.current;
  }, [attemptId, examId, onSaved, question.answer.reviewedPoints, question.points, question.questionId, syncPending, t]);

  const cancelTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const scheduleSave = (immediate = false) => {
    cancelTimer();
    if (immediate) {
      syncPending();
      void save(latest.current.reviewed);
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      void save(latest.current.reviewed);
    }, AUTOSAVE_MS);
    syncPending();
  };

  const flush = useCallback((): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      return save(latest.current.reviewed);
    }
    return chain.current;
  }, [save]);

  // Register for "Confirmar correção"; on unmount (switching attempt) send what's pending.
  useEffect(() => {
    registerFlush(question.questionId, flush);
    return () => {
      registerFlush(question.questionId, null);
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        void save(latest.current.reviewed);
      }
    };
  }, [flush, question.questionId, registerFlush, save]);

  const setPoints = (text: string, immediate = false) => {
    setPointsText(text);
    setGiven(true);
    setHint(null);
    latest.current = { ...latest.current, pointsText: text, given: true };
    const parsed = parsePoints(text);
    const valid = parsed !== null && !Number.isNaN(parsed) && parsed >= 0 && parsed <= question.points;
    if (parsed === null && latest.current.reviewed) {
      setHint(t('grading.needPoints'));
      cancelTimer();
      syncPending();
      return;
    }
    if (parsed !== null && !valid) {
      cancelTimer();
      syncPending();
      return;
    }
    scheduleSave(immediate);
  };

  const setCommentText = (text: string) => {
    setComment(text);
    latest.current = { ...latest.current, comment: text };
    scheduleSave();
  };

  const applyFeedback = (feedback: string) => {
    const current = latest.current.comment.trim();
    setCommentText(current ? `${latest.current.comment.trimEnd()}\n\n${feedback}` : feedback);
  };

  const markRead = async () => {
    if (readByMe || readSaving || !seenWhole) return;
    setReadSaving(true);
    setHint(null);
    cancelTimer(); // the read PUT carries the latest points/comment too
    syncPending();
    try {
      await save(latest.current.reviewed, true);
    } finally {
      setReadSaving(false);
    }
  };

  const toggleReviewed = (checked: boolean) => {
    if (checked) {
      if (!answerRead) {
        setHint(t('guarded.readBeforeReviewed'));
        return;
      }
      if (pointsValue === null || pointsInvalid) {
        setHint(t('grading.needPoints'));
        return;
      }
      setHint(null);
      setReviewed(true);
      setGiven(true);
      latest.current = { ...latest.current, reviewed: true, given: true };
    } else {
      setReviewed(false);
      latest.current = { ...latest.current, reviewed: false };
    }
    cancelTimer();
    syncPending();
    void save(checked);
  };

  const isFull = pointsValue === question.points;
  const isZero = pointsValue === 0;
  const showKeySuggestion = isMc && !given && answer.autoPoints !== null && !reviewed && !readOnly;
  const inputId = `points-${attemptId}-${question.questionId}`;
  const commentId = `comment-${attemptId}-${question.questionId}`;
  const reviewedId = `reviewed-${attemptId}-${question.questionId}`;
  const readId = `read-${attemptId}-${question.questionId}`;
  const decision = answer.suggestionDecision ?? null;

  return (
    <article
      className={cn(
        'rounded-lg border bg-card p-4 shadow-xs transition-colors',
        reviewed && 'border-emerald-300 dark:border-emerald-900',
      )}
      aria-labelledby={`q-${attemptId}-${question.questionId}`}
    >
      {/* Statement */}
      <header className="flex flex-wrap items-center gap-1.5">
        <h3 id={`q-${attemptId}-${question.questionId}`} className="text-sm font-semibold">
          {t('question.number', { position: question.position })}
        </h3>
        <Badge variant="secondary" className="text-xs">
          {isMc ? t('question.typeMultipleChoice') : t('question.typeOpen')}
        </Badge>
        <Badge variant="outline" className="text-xs">{t('question.points', { points: formatPoints(question.points) })}</Badge>
        {isBlank ? (
          <Badge variant="outline" className="text-xs text-muted-foreground">{t('question.blank')}</Badge>
        ) : isMc && answer.isCorrect !== null ? (
          answer.isCorrect ? (
            <Badge variant="outline" className="text-xs border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              <Check className="mr-1 h-3 w-3" />
              {t('question.gotRight')}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs border-transparent bg-rose-100 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              <X className="mr-1 h-3 w-3" />
              {t('question.gotWrong')}
            </Badge>
          )
        ) : null}
      </header>
      <p className="mt-2 text-sm whitespace-pre-wrap">{question.text}</p>

      {/* Answer */}
      <div className="mt-3">
        {isMc ? (
          <ul className="space-y-1" aria-label={t('question.studentChoice')}>
            {(question.options ?? []).map((opt, oi) => {
              const isKey = oi === question.correctOptionIndex;
              const isChosen = oi === answer.selectedOptionIndex;
              return (
                <li
                  key={oi}
                  className={cn(
                    'flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-sm',
                    isChosen && isKey && 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/30',
                    isChosen && !isKey && 'border-rose-400 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30',
                    !isChosen && isKey && 'border-dashed border-emerald-400 dark:border-emerald-700',
                    !isChosen && !isKey && 'border-transparent',
                  )}
                >
                  <span className="w-4 shrink-0 font-medium">{OPTION_LETTERS[oi]}</span>
                  <span className="min-w-0 flex-1">{opt}</span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-xs">
                    {isChosen && (
                      <span className={cn('flex items-center gap-1 font-medium', isKey ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')}>
                        {isKey ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                        {t('question.studentChoice')}
                      </span>
                    )}
                    {isKey && (
                      <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                        {!isChosen && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {t('question.key')}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{t('question.studentAnswer')}</p>
            {requireRead && <div ref={answerStartRef} aria-hidden className="h-px" />}
            {isBlank ? (
              <p className="rounded-md border border-dashed px-3 py-2 text-sm italic text-muted-foreground">{t('question.blank')}</p>
            ) : (
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm whitespace-pre-wrap break-words">
                {answer.textAnswer}
              </div>
            )}
            {requireRead && <div ref={answerEndRef} aria-hidden className="h-px" />}
            {requireRead && (!readOnly || readByMe) && (
              <div
                className={cn(
                  'flex items-start gap-2.5 rounded-md border px-3 py-2',
                  readByMe
                    ? 'border-violet-300 bg-violet-50/60 dark:border-violet-900 dark:bg-violet-950/20'
                    : 'border-dashed border-muted-foreground/40',
                )}
              >
                {readSaving ? (
                  <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
                ) : (
                  <Checkbox
                    id={readId}
                    checked={readByMe}
                    disabled={readOnly || readByMe || !seenWhole}
                    onCheckedChange={(v) => { if (v === true) void markRead(); }}
                    className="mt-0.5"
                  />
                )}
                <div className="min-w-0">
                  <label
                    htmlFor={readId}
                    className={cn('flex items-center gap-1.5 text-sm font-medium', !readOnly && !readByMe && seenWhole && 'cursor-pointer')}
                  >
                    <BookOpenCheck className="h-3.5 w-3.5" />
                    {t('guarded.readCheckbox')}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {readByMe
                      ? t('guarded.readDone', { time: formatExamDateTime(readAt, locale) })
                      : seenWhole
                        ? t('guarded.readHelp')
                        : t('guarded.readLocked')}
                  </p>
                  {readByOther && !readOnly && (
                    <p className="text-xs text-muted-foreground">{t('guarded.readByOther')}</p>
                  )}
                </div>
              </div>
            )}
            <button
              type="button"
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={() => setShowExpected((v) => !v)}
              aria-expanded={showExpected}
            >
              {showExpected ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              {t('question.expectedAnswer')}
            </button>
            {showExpected && (
              <p className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm whitespace-pre-wrap dark:border-emerald-900/60 dark:bg-emerald-950/20">
                {question.expectedAnswer || <span className="italic text-muted-foreground">{t('question.noExpectedAnswer')}</span>}
              </p>
            )}
            {!isBlank && (
              <ReviewAssistant
                examId={examId}
                attemptId={attemptId}
                questionId={question.questionId}
                initialDraft={answer.aiDraft}
                initialLeft={answer.aiDraftsLeft ?? 0}
                readOnly={readOnly}
                onUseFeedback={applyFeedback}
                guarded={guarded}
                readRequired={requireRead}
                answerRead={answerRead}
                suggestedPoints={answer.suggestedPoints ?? null}
                maxPoints={question.points}
                onUseSuggestedPoints={reviewed || readOnly ? null : (p) => setPoints(toInput(p), true)}
                onSuggestionShown={
                  reviewed || readOnly
                    ? null
                    : (p) => {
                        // Pre-fill only empty points; a grade the professor typed is never replaced.
                        if (parsePoints(latest.current.pointsText) === null) setPoints(toInput(p), true);
                      }
                }
              />
            )}
          </div>
        )}
      </div>

      {/* Grading */}
      <div className="mt-4 space-y-3 border-t pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={readOnly}
            aria-pressed={given && isFull}
            className={cn(given && isFull && 'border-emerald-500 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/60')}
            onClick={() => setPoints(toInput(question.points), true)}
          >
            <Check className="mr-1 h-4 w-4" />
            {t('grading.markCorrect')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={readOnly}
            aria-pressed={given && isZero}
            className={cn(given && isZero && 'border-rose-500 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/60')}
            onClick={() => setPoints('0', true)}
          >
            <X className="mr-1 h-4 w-4" />
            {t('grading.markWrong')}
          </Button>
          <div className="flex items-center gap-1.5">
            <label htmlFor={inputId} className="text-xs text-muted-foreground">{t('grading.points')}</label>
            <Input
              id={inputId}
              type="number"
              inputMode="decimal"
              min={0}
              max={question.points}
              step={0.25}
              value={pointsText}
              disabled={readOnly}
              onChange={(e) => setPoints(e.target.value)}
              aria-invalid={pointsInvalid || undefined}
              className={cn('h-8 w-20', showKeySuggestion && 'border-dashed')}
            />
            <span className="text-xs text-muted-foreground">{t('grading.pointsOf', { points: formatPoints(question.points) })}</span>
          </div>
          <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {saveState === 'saving' ? (
              <span className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />{t('grading.saving')}</span>
            ) : saveState === 'saved' ? (
              t('grading.saved')
            ) : null}
          </span>
        </div>
        {pointsInvalid && (
          <p className="text-xs text-destructive">{t('grading.pointsInvalid', { points: formatPoints(question.points) })}</p>
        )}
        {showKeySuggestion && (
          <p className="text-xs text-muted-foreground">{t('grading.keySuggestion', { points: formatPoints(answer.autoPoints) })}</p>
        )}

        <div className="space-y-1">
          <label htmlFor={commentId} className="text-xs font-medium text-muted-foreground">{t('grading.comment')}</label>
          <Textarea
            id={commentId}
            value={comment}
            disabled={readOnly}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={t('grading.commentPlaceholder')}
            rows={2}
            className="min-h-[3.5rem] text-sm"
          />
        </div>

        <div
          className={cn(
            'flex items-center gap-3 rounded-md border px-3 py-2',
            reviewed
              ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
              : 'border-dashed border-muted-foreground/40',
          )}
        >
          <Checkbox
            id={reviewedId}
            checked={reviewed}
            disabled={readOnly}
            onCheckedChange={(v) => toggleReviewed(v === true)}
            className="size-5"
          />
          <div className="min-w-0">
            <label htmlFor={reviewedId} className={cn('text-sm font-semibold', !readOnly && 'cursor-pointer')}>
              {t('grading.reviewed')}
            </label>
            <p className="text-xs text-muted-foreground">{t('grading.reviewedHelp')}</p>
          </div>
          {requireRead && reviewed && decision && (
            <Badge
              variant="outline"
              className={cn(
                'ml-auto shrink-0 text-xs border-transparent',
                decision === 'accepted'
                  ? 'bg-violet-100 text-violet-900 dark:bg-violet-950/40 dark:text-violet-200'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
              )}
            >
              {decision === 'accepted' ? t('guarded.decisionAccepted') : t('guarded.decisionChanged')}
            </Badge>
          )}
        </div>
        {hint && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{hint}</p>}
        {saveState === 'error' && saveError && <p className="text-xs text-destructive">{saveError}</p>}
      </div>
    </article>
  );
}
