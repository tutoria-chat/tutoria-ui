'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, CheckCircle2, Edit, FileQuestion, Library, ListChecks, Loader2, PenLine, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
import type { ExamDetail, ExamQuestion, ExamQuestionType } from '@/lib/types';
import { ExamQuestionDialog } from './exam-question-dialog';
import { ExamImportDialog } from './exam-import-dialog';
import { formatPoints, isExamLockedError, OPTION_LETTERS } from './exam-utils';

interface ExamQuestionsProps {
  exam: ExamDetail;
  courseId: number;
  /** Questions changed: the parent refetches the exam (totals, hasOpenQuestions…). */
  onChanged: () => void;
  /** API said exam_locked: the parent refetches so the lock shows everywhere. */
  onLocked: () => void;
}

export function ExamQuestions({ exam, courseId, onChanged, onLocked }: ExamQuestionsProps) {
  const t = useTranslations('provas.questions');
  const tToasts = useTranslations('provas.toasts');
  const tCommon = useTranslations('provas');

  const [questions, setQuestions] = useState<ExamQuestion[]>(() => sortQuestions(exam.questions));
  const [syncedFrom, setSyncedFrom] = useState(exam.questions);
  const [formOpen, setFormOpen] = useState(false);
  const [formType, setFormType] = useState<ExamQuestionType>('multiple_choice');
  const [editing, setEditing] = useState<ExamQuestion | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ExamQuestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [toSend, setToSend] = useState<ExamQuestion | null>(null);
  const [sending, setSending] = useState(false);

  // Follow the parent's fresh copy after a refetch.
  if (syncedFrom !== exam.questions) {
    setSyncedFrom(exam.questions);
    setQuestions(sortQuestions(exam.questions));
  }

  const locked = exam.locked;

  const handleError = (err: unknown, fallback: string) => {
    console.error(err);
    if (isExamLockedError(err)) {
      toast.error(tToasts('locked'));
      onLocked();
    } else {
      toast.error(err instanceof Error && err.message ? err.message : fallback);
    }
  };

  const openAdd = (type: ExamQuestionType) => {
    setEditing(null);
    setFormType(type);
    setFormOpen(true);
  };

  const move = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    const previous = questions;
    setQuestions(next); // optimistic
    setBusy(true);
    try {
      const saved = await apiClient.reorderExamQuestions(exam.id, next.map((q) => q.id));
      if (Array.isArray(saved) && saved.length) setQuestions(sortQuestions(saved));
    } catch (err) {
      setQuestions(previous);
      handleError(err, t('reorderError'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await apiClient.deleteExamQuestion(exam.id, toDelete.id);
      toast.success(t('deleted'));
      setToDelete(null);
      onChanged();
    } catch (err) {
      setToDelete(null);
      handleError(err, t('deleteError'));
    } finally {
      setBusy(false);
    }
  };

  const handleSendToBank = async () => {
    if (!toSend) return;
    setSending(true);
    try {
      await apiClient.sendExamQuestionToBank(exam.id, toSend.id);
      toast.success(t('sentToBank'));
      setToSend(null);
      onChanged();
    } catch (err) {
      console.error(err);
      setToSend(null);
      toast.error(err instanceof Error && err.message ? err.message : t('sendToBankError'));
    } finally {
      setSending(false);
    }
  };

  /** MC questions written for this exam can feed the practice bank once graded. */
  const renderBankAction = (q: ExamQuestion) => {
    if (q.type !== 'multiple_choice') return null;
    if (q.sentToBankQuizId != null) {
      return (
        <div className="pt-1">
          <Badge variant="outline" className="text-xs border-emerald-300 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            {t('inBank')}
          </Badge>
        </div>
      );
    }
    if (q.sourceQuizId != null) return null; // already came from the bank
    const optionCount = q.options?.length ?? 0;
    const reason = optionCount < 4 || optionCount > 5
      ? t('sendToBankOptionCount')
      : !exam.canSendToBank
        ? t('sendToBankUnavailable')
        : null;
    const button = (
      <Button
        size="sm"
        variant="outline"
        className="h-7 text-xs"
        disabled={!!reason || sending}
        onClick={() => setToSend(q)}
      >
        <Send className="mr-1.5 h-3.5 w-3.5" />
        {t('sendToBank')}
      </Button>
    );
    if (!reason) return <div className="pt-1">{button}</div>;
    return (
      <div className="pt-1">
        <Tooltip>
          <TooltipTrigger asChild>
            {/* Disabled buttons swallow pointer events: the span carries the tooltip. */}
            <span tabIndex={0} className="inline-flex">{button}</span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{reason}</TooltipContent>
        </Tooltip>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {!locked && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => openAdd('multiple_choice')}>
            <ListChecks className="mr-2 h-4 w-4" />
            {t('addMultipleChoice')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => openAdd('open')}>
            <PenLine className="mr-2 h-4 w-4" />
            {t('addOpen')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
            <Library className="mr-2 h-4 w-4" />
            {t('import')}
          </Button>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="text-center py-10 text-muted-foreground border rounded-lg border-dashed">
          <FileQuestion className="h-10 w-10 mx-auto mb-2 opacity-40" />
          <p className="text-sm">{t('empty')}</p>
        </div>
      ) : (
        <ol className="space-y-3">
          {questions.map((q, i) => (
            <li key={q.id} className="rounded-lg border bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-xs">
                      {q.type === 'multiple_choice' ? t('typeMultipleChoice') : t('typeOpen')}
                    </Badge>
                    <Badge variant="outline" className="text-xs">{t('points', { points: formatPoints(q.points) })}</Badge>
                    {q.sourceQuizId !== null ? (
                      <Badge variant="outline" className="text-xs text-amber-700 border-amber-300 dark:text-amber-300">
                        {t('fromBank')}
                      </Badge>
                    ) : q.bankMatch ? (
                      <Badge
                        variant="outline"
                        className="text-xs text-amber-700 border-amber-300 dark:text-amber-300"
                        title={q.bankMatch.questionText}
                      >
                        {t('bankMatch')}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{q.text}</p>
                  {q.type === 'multiple_choice' && q.options && (
                    <ul className="space-y-1">
                      {q.options.map((opt, oi) => {
                        const isCorrect = oi === q.correctOptionIndex;
                        return (
                          <li
                            key={oi}
                            className={cn(
                              'flex items-start gap-2 text-sm rounded px-2 py-1',
                              isCorrect && 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200',
                            )}
                          >
                            <span className="font-medium w-4 shrink-0">{OPTION_LETTERS[oi]}</span>
                            <span className="min-w-0 flex-1">{opt}</span>
                            {isCorrect && (
                              <span className="flex items-center gap-1 text-xs shrink-0">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {t('correct')}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {renderBankAction(q)}
                  {q.type === 'open' && q.expectedAnswer && (
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                      <span className="font-medium">{t('expectedAnswer')}</span> {q.expectedAnswer}
                    </p>
                  )}
                </div>
                {!locked && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => move(i, -1)}
                      disabled={busy || i === 0}
                      aria-label={t('moveUp')}
                      title={t('moveUp')}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => move(i, 1)}
                      disabled={busy || i === questions.length - 1}
                      aria-label={t('moveDown')}
                      title={t('moveDown')}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => { setEditing(q); setFormOpen(true); }}
                      disabled={busy}
                      aria-label={t('edit')}
                      title={t('edit')}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setToDelete(q)}
                      disabled={busy}
                      aria-label={t('delete')}
                      title={t('delete')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <ExamQuestionDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        examId={exam.id}
        type={formType}
        question={editing}
        onSaved={onChanged}
        onLocked={onLocked}
      />

      <ExamImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        examId={exam.id}
        courseId={courseId}
        onImported={onChanged}
        onLocked={onLocked}
      />

      <AlertDialog open={!!toSend} onOpenChange={(o) => !o && !sending && setToSend(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('sendToBankTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('sendToBankDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>{tCommon('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void handleSendToBank(); }}
              disabled={sending}
            >
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {sending ? t('sending') : t('sendToBankConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && !busy && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('deleteDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{tCommon('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void handleDelete(); }}
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function sortQuestions(questions: ExamQuestion[]): ExamQuestion[] {
  return [...questions].sort((a, b) => a.position - b.position);
}
