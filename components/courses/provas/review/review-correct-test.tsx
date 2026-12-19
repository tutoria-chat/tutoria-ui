'use client';

/**
 * "Corrigir prova": the assistant prepares a suggestion for every open answer of this
 * student's test at once (the first 10 answered; a system limitation the professor is told).
 * 1 correction per test (from the contract's balance when it has one), up to 3 requests.
 * At an education institution each suggestion stays hidden until this reviewer ticks
 * "Li a resposta inteira" on that answer (CNE/CP 1/2026): nothing here shows a draft.
 */
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Sparkles } from 'lucide-react';
import { toast } from './review-toast';
import { Button } from '@/components/ui/button';
import { ApiError, apiClient } from '@/lib/api';
import type { ExamReviewQuestion } from '@/lib/types';
import { apiMessage } from './review-window';

export const REQUESTS_PER_TEST = 3;

interface ReviewCorrectTestProps {
  examId: number;
  attemptId: number;
  questions: ExamReviewQuestion[];
  /** Flush unsaved points/comments before the attempt is reloaded. */
  beforeRequest: () => Promise<void>;
  /** Reload the attempt so the drafts (of answers already read) appear. */
  onDone: () => void;
}

export function ReviewCorrectTest({ examId, attemptId, questions, beforeRequest, onDone }: ReviewCorrectTestProps) {
  const t = useTranslations('provas.review.correctTest');
  // Every request drafts every unticked answer, so the busiest answer tells how many were used.
  const initialUsed = Math.min(
    REQUESTS_PER_TEST,
    Math.max(0, ...questions.filter((q) => q.type === 'open').map((q) => q.answer.aiDraftCount ?? 0)),
  );
  const [used, setUsed] = useState(initialUsed);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const openAnswered = questions.some((q) => q.type === 'open' && (q.answer.textAnswer ?? '').trim() !== '');
  if (!openAnswered) return null;
  const left = Math.max(0, REQUESTS_PER_TEST - used);

  const run = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await beforeRequest();
      const res = await apiClient.requestExamAiCorrection(examId, attemptId);
      setUsed(res.requests_used);
      const notes = [t('done')];
      if (res.over_question_limit > 0) notes.push(t('overLimit', { count: res.over_question_limit, max: res.max_open_questions }));
      if (res.failed > 0) notes.push(t('someFailed', { count: res.failed }));
      if (res.answers.some((a) => a.read_required)) notes.push(t('readToSee'));
      setMessage(notes.join(' '));
      toast.success(t('doneToast'));
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'correction_attempt_limit') setUsed(REQUESTS_PER_TEST);
      const fallback = err instanceof ApiError && err.code === 'correction_allowance_exhausted'
        ? t('allowanceExhausted')
        : err instanceof ApiError && err.code === 'correction_attempt_limit'
          ? t('attemptLimit', { max: REQUESTS_PER_TEST })
          : err instanceof ApiError && err.code === 'nothing_to_correct'
            ? t('nothingToCorrect')
            : t('error');
      setError(apiMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void run()} disabled={busy || left <= 0}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
          {busy ? t('loading') : used > 0 ? t('again') : t('button')}
        </Button>
        <span className="text-xs text-muted-foreground">{t('requests', { used, max: REQUESTS_PER_TEST })}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t('help')}</p>
      {message && <p className="text-xs" role="status">{message}</p>}
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}
