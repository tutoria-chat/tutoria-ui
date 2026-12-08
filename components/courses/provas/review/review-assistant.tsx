'use client';

/**
 * "Ajuda do assistente" for one open answer. A suggestion only: it never fills
 * the points nor ticks "Conferida"; the professor may copy the feedback into the
 * comment box. Max 3 drafts per answer (server-enforced).
 */
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Loader2, MessageSquarePlus, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError, apiClient } from '@/lib/api';
import type { ExamAiDraft } from '@/lib/types';
import { formatPoints } from '../exam-utils';
import { apiMessage } from './review-window';

interface ReviewAssistantProps {
  examId: number;
  attemptId: number;
  questionId: number;
  initialDraft: ExamAiDraft | null;
  initialLeft: number;
  /** Approved attempt: show an existing draft, no actions. */
  readOnly: boolean;
  onUseFeedback: (feedback: string) => void;
}

export function ReviewAssistant({
  examId,
  attemptId,
  questionId,
  initialDraft,
  initialLeft,
  readOnly,
  onUseFeedback,
}: ReviewAssistantProps) {
  const t = useTranslations('provas.review.assistant');
  const [draft, setDraft] = useState<ExamAiDraft | null>(initialDraft);
  const [left, setLeft] = useState(initialLeft);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (regenerate: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.requestExamAiDraft(examId, attemptId, questionId, regenerate);
      setDraft(res.ai_draft);
      setLeft(res.ai_drafts_left);
    } catch (err) {
      console.error('AI draft failed:', err);
      if (err instanceof ApiError && err.code === 'ai_draft_limit') setLeft(0);
      setError(apiMessage(err, t('error')));
    } finally {
      setLoading(false);
    }
  };

  if (readOnly && !draft) return null;

  if (!draft) {
    return (
      <div className="space-y-1.5">
        <Button type="button" variant="outline" size="sm" onClick={() => void ask(false)} disabled={loading}>
          {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
          {loading ? t('loading') : t('button')}
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  const verdict = draft.suggested_verdict;

  return (
    <div className="rounded-md border border-violet-200 bg-violet-50/60 p-3 text-sm dark:border-violet-900/60 dark:bg-violet-950/20">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-900 dark:text-violet-200">
          <Sparkles className="h-3.5 w-3.5" />
          {t('label')}
        </p>
        {!readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => void ask(true)}
            disabled={loading || left <= 0}
          >
            {loading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
            {loading ? t('loading') : t('regenerate', { count: Math.max(0, left) })}
          </Button>
        )}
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
        {verdict && (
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
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}
