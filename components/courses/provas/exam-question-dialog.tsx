'use client';

/**
 * Add / edit one exam question (multiple choice or open-ended). Handles the
 * 409 bank_match warning: shows the similar practice-bank question and, on
 * confirm, re-sends with acknowledgeBankMatch: true.
 */
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamQuestion, ExamQuestionType, ExamQuestionUpsertRequest } from '@/lib/types';
import { BankMatchDialog } from './bank-match-dialog';
import { getBankMatch, isExamLockedError, OPTION_LETTERS } from './exam-utils';

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

interface ExamQuestionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  examId: number;
  /** Type for a new question (ignored when editing). */
  type: ExamQuestionType;
  /** null = add a new question. */
  question: ExamQuestion | null;
  onSaved: (question: ExamQuestion) => void;
  onLocked: () => void;
}

export function ExamQuestionDialog({ open, onOpenChange, examId, type: newType, question, onSaved, onLocked }: ExamQuestionDialogProps) {
  const t = useTranslations('provas.questionForm');
  const tQ = useTranslations('provas.questions');
  const tToasts = useTranslations('provas.toasts');

  const type: ExamQuestionType = question?.type ?? newType;
  const [text, setText] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correct, setCorrect] = useState<number | null>(null);
  const [points, setPoints] = useState('1');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [bankMatchText, setBankMatchText] = useState<string | null>(null);
  const [bankMatchOpen, setBankMatchOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setText(question?.text ?? '');
    setOptions(question?.options?.length ? [...question.options] : ['', '', '', '']);
    setCorrect(question?.correctOptionIndex ?? null);
    setPoints(String(question?.points ?? 1));
    setExpectedAnswer(question?.expectedAnswer ?? '');
    setShowErrors(false);
    setBankMatchOpen(false);
    setBankMatchText(null);
  }, [open, question]);

  const pointsNum = Number(points.replace(',', '.'));
  const textError = !text.trim();
  const pointsError = !Number.isFinite(pointsNum) || pointsNum <= 0 || pointsNum > 9999;
  const optionsError = type === 'multiple_choice'
    && (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS || options.some((o) => !o.trim()));
  const correctError = type === 'multiple_choice' && (correct === null || correct < 0 || correct >= options.length);
  const invalid = textError || pointsError || optionsError || correctError;

  const setOption = (i: number, value: string) =>
    setOptions((prev) => prev.map((o, idx) => (idx === i ? value : o)));

  const removeOption = (i: number) => {
    setOptions((prev) => prev.filter((_, idx) => idx !== i));
    setCorrect((prev) => (prev === null ? null : prev === i ? null : prev > i ? prev - 1 : prev));
  };

  const save = async (acknowledgeBankMatch: boolean) => {
    const payload: ExamQuestionUpsertRequest = {
      type,
      text: text.trim(),
      points: Math.round(pointsNum * 100) / 100,
      options: type === 'multiple_choice' ? options.map((o) => o.trim()) : null,
      correctOptionIndex: type === 'multiple_choice' ? correct : null,
      expectedAnswer: type === 'open' ? expectedAnswer.trim() || null : null,
      acknowledgeBankMatch,
    };
    setSaving(true);
    try {
      const saved = question
        ? await apiClient.updateExamQuestion(examId, question.id, payload)
        : await apiClient.createExamQuestion(examId, payload);
      toast.success(question ? tQ('saved') : tQ('added'));
      setBankMatchOpen(false);
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      const match = getBankMatch(err);
      if (match && !acknowledgeBankMatch) {
        setBankMatchText(match.questionText);
        setBankMatchOpen(true);
        return;
      }
      console.error('Failed to save exam question:', err);
      setBankMatchOpen(false);
      if (isExamLockedError(err)) {
        toast.error(tToasts('locked'));
        onLocked();
        onOpenChange(false);
      } else {
        toast.error(err instanceof Error && err.message ? err.message : tQ('saveError'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = () => {
    if (invalid) {
      setShowErrors(true);
      return;
    }
    // A question already acknowledged as bank-like (or imported from the bank)
    // doesn't ask again while its text is unchanged (e.g. only points edited).
    const alreadyAcknowledged = !!question
      && (question.bankMatch !== null || question.sourceQuizId !== null)
      && question.text.trim() === text.trim();
    void save(alreadyAcknowledged);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {question ? t('editTitle') : t('createTitle')}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {type === 'multiple_choice' ? tQ('typeMultipleChoice') : tQ('typeOpen')}
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="exam-q-text">{t('text')}</Label>
              <Textarea
                id="exam-q-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('textPlaceholder')}
                rows={4}
                aria-invalid={showErrors && textError}
              />
              {showErrors && textError && <p className="text-xs text-destructive">{t('validationText')}</p>}
            </div>

            {type === 'multiple_choice' && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t('options')}</legend>
                <p className="text-xs text-muted-foreground">{t('optionsHelp')}</p>
                <div className="space-y-2">
                  {options.map((opt, i) => {
                    const letter = OPTION_LETTERS[i];
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <label
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-sm font-medium cursor-pointer',
                            correct === i ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' : 'hover:bg-muted/40',
                          )}
                          title={t('markCorrect', { letter })}
                        >
                          <input
                            type="radio"
                            name="exam-q-correct"
                            className="sr-only"
                            checked={correct === i}
                            onChange={() => setCorrect(i)}
                            aria-label={t('markCorrect', { letter })}
                          />
                          {letter}
                        </label>
                        <Input
                          value={opt}
                          onChange={(e) => setOption(i, e.target.value)}
                          placeholder={t('optionPlaceholder', { letter })}
                          aria-label={t('optionPlaceholder', { letter })}
                          aria-invalid={showErrors && !opt.trim()}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeOption(i)}
                          disabled={options.length <= MIN_OPTIONS}
                          aria-label={t('removeOption', { letter })}
                          title={t('removeOption', { letter })}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
                {options.length < MAX_OPTIONS && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setOptions((prev) => [...prev, ''])}>
                    <Plus className="mr-1 h-4 w-4" />
                    {t('addOption')}
                  </Button>
                )}
                {showErrors && optionsError && <p className="text-xs text-destructive">{t('validationOptions')}</p>}
                {showErrors && !optionsError && correctError && (
                  <p className="text-xs text-destructive">{t('validationCorrect')}</p>
                )}
              </fieldset>
            )}

            {type === 'open' && (
              <div className="space-y-1.5">
                <Label htmlFor="exam-q-expected">{t('expectedAnswer')}</Label>
                <Textarea
                  id="exam-q-expected"
                  value={expectedAnswer}
                  onChange={(e) => setExpectedAnswer(e.target.value)}
                  placeholder={t('expectedAnswerPlaceholder')}
                  rows={3}
                />
                <p className="text-xs text-muted-foreground">{t('expectedAnswerHelp')}</p>
              </div>
            )}

            <div className="space-y-1.5 max-w-[10rem]">
              <Label htmlFor="exam-q-points">{t('points')}</Label>
              <Input
                id="exam-q-points"
                type="number"
                inputMode="decimal"
                min={0.01}
                step={0.5}
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                aria-invalid={showErrors && pointsError}
              />
              {showErrors && pointsError && <p className="text-xs text-destructive">{t('pointsInvalid')}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                {t('cancel')}
              </Button>
              <Button onClick={handleSubmit} disabled={saving || (showErrors && invalid)}>
                {saving && !bankMatchOpen && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {question ? t('save') : t('add')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <BankMatchDialog
        open={bankMatchOpen}
        onOpenChange={(o) => !saving && setBankMatchOpen(o)}
        bankQuestionText={bankMatchText}
        busy={saving}
        onConfirm={() => void save(true)}
      />
    </>
  );
}
