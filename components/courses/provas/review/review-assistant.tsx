'use client';

/**
 * The assistant's suggestion for one open answer. A suggestion only: it never ticks
 * "Conferida"; the professor may copy the feedback into the comment box. Drafts are
 * made for the whole test at once ("Corrigir prova", ReviewCorrectTest: 1 correction
 * per test, up to 3 requests), never one answer at a time.
 *
 * Read gate (education institution, any grading mode, CNE/CP 1/2026): locked
 * until THIS reviewer ticks "Li a resposta inteira" (avoids anchoring; both APIs
 * answer 409 read_first otherwise, and the review payload carries no draft).
 *
 * Guarded score: the suggested grade is labelled as a suggestion; once this
 * reviewer has read the answer it pre-fills EMPTY points (onSuggestionShown), and
 * "Usar nota sugerida" fills the points of this one answer.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Lock, MessageSquarePlus, Sparkles, ArrowDownToLine, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ExamAiDraft } from '@/lib/types';
import { formatPoints } from '../exam-utils';

interface ReviewAssistantProps {
  initialDraft: ExamAiDraft | null;
  /** Approved attempt: show an existing draft, no actions. */
  readOnly: boolean;
  onUseFeedback: (feedback: string) => void;
  /** Guarded score (score mode at an education institution): shows the suggested grade. */
  guarded?: boolean;
  /** Read gate applies: the assistant stays locked until answerRead. */
  readRequired?: boolean;
  /** false until this reviewer confirmed reading the whole answer. */
  answerRead?: boolean;
  /** Guarded score: stored snapshot, used when the draft has no suggested_points. */
  suggestedPoints?: number | null;
  /** The question's points (the "de Y" of the suggestion). */
  maxPoints?: number;
  /** Guarded score: fill this answer's points (never ticks "Conferida"); null = button disabled. */
  onUseSuggestedPoints?: ((points: number) => void) | null;
  /** Guarded score: called once when a suggestion becomes visible (after this reviewer's read), to pre-fill empty points. */
  onSuggestionShown?: ((points: number) => void) | null;
}

export function ReviewAssistant({
  initialDraft,
  readOnly,
  onUseFeedback,
  guarded = false,
  readRequired = guarded,
  answerRead = true,
  suggestedPoints = null,
  maxPoints,
  onUseSuggestedPoints = null,
  onSuggestionShown = null,
}: ReviewAssistantProps) {
  const t = useTranslations('provas.review.assistant');
  const [draft, setDraft] = useState<ExamAiDraft | null>(initialDraft);
  // The review payload has no draft until this reviewer read the answer; the read PUT
  // returns it (e.g. one another professor asked for), so pick it up when it arrives.
  useEffect(() => {
    if (initialDraft) setDraft(initialDraft);
  }, [initialDraft]);

  // Guarded score: once this reviewer read the answer and a suggestion is on screen, hand it to the card so
  // it can fill EMPTY points. "Conferida" stays the professor's tick, answer by answer.
  const shownFor = useRef<ExamAiDraft | null>(null);
  const visiblePoints = draft ? (draft.suggested_points ?? suggestedPoints) : null;
  useEffect(() => {
    if (!guarded || (readRequired && !answerRead) || readOnly || !draft || visiblePoints == null || !onSuggestionShown) return;
    if (shownFor.current === draft) return;
    shownFor.current = draft;
    onSuggestionShown(visiblePoints);
  }, [guarded, readRequired, answerRead, readOnly, draft, visiblePoints, onSuggestionShown]);

  if (readOnly && !draft) return null;

  // Read gate: nothing of the suggestion before this reviewer read the whole answer.
  if (readRequired && !answerRead) {
    if (readOnly) return null;
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />
        {t('readFirst')}
      </p>
    );
  }

  if (!draft) {
    if (readOnly) return null;
    return <p className="text-xs text-muted-foreground">{t('noDraft')}</p>;
  }

  const verdict = draft.suggested_verdict;
  const guardedPoints = draft.suggested_points ?? suggestedPoints;

  return (
    <div className="rounded-md border border-violet-200 bg-violet-50/60 p-3 text-sm dark:border-violet-900/60 dark:bg-violet-950/20">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-900 dark:text-violet-200">
          <Sparkles className="h-3.5 w-3.5" />
          {t('label')}
        </p>
      </div>

      <div className="space-y-2.5">
        {draft.summary && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t('summary')}</p>
            <p className="whitespace-pre-wrap">{draft.summary}</p>
          </div>
        )}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t('covered')}</p>
            {draft.covered?.length ? (
              <ul className="mt-0.5 space-y-0.5">
                {draft.covered.map((item, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">{t('empty')}</p>
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t('missing')}</p>
            {draft.missing?.length ? (
              <ul className="mt-0.5 space-y-0.5">
                {draft.missing.map((item, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">{t('empty')}</p>
            )}
          </div>
        </div>
        {guarded && guardedPoints != null && (
          <div className="space-y-1.5 rounded-md border border-violet-300 bg-background/70 p-2.5 dark:border-violet-800">
            <p className="text-sm font-semibold">
              {t('suggestedGrade', {
                points: formatPoints(guardedPoints),
                max: formatPoints(maxPoints ?? guardedPoints),
              })}
            </p>
            {verdict && (
              <p className="text-xs text-muted-foreground">
                {t('verdict', { verdict: t(`verdicts.${verdict}`) })}
              </p>
            )}
            {!readOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                disabled={!onUseSuggestedPoints}
                onClick={() => onUseSuggestedPoints?.(guardedPoints)}
                title={onUseSuggestedPoints ? undefined : t('useSuggestedLocked')}
              >
                <ArrowDownToLine className="mr-1.5 h-3.5 w-3.5" />
                {t('useSuggested')}
              </Button>
            )}
          </div>
        )}
        {!guarded && verdict && (
          <p className="text-xs font-medium">
            {draft.suggested_points != null
              ? t('verdictPoints', { verdict: t(`verdicts.${verdict}`), points: formatPoints(draft.suggested_points) })
              : t('verdict', { verdict: t(`verdicts.${verdict}`) })}
          </p>
        )}
        {draft.feedback && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t('feedback')}</p>
            <p className="whitespace-pre-wrap">{draft.feedback}</p>
            {!readOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1.5 h-7 text-xs"
                onClick={() => onUseFeedback(draft.feedback)}
              >
                <MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />
                {t('useAsComment')}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
