'use client';

/**
 * Import questions from the course's practice quiz bank (Python API, same call
 * the "Banco de Questões" tab uses). Searchable multi-pick list; importing always
 * asks first, since every imported question is one students may have practiced.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamQuestion, QuizQuestion } from '@/lib/types';
import { BankMatchDialog } from './bank-match-dialog';
import { isExamLockedError } from './exam-utils';

interface ExamImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  examId: number;
  courseId: number;
  onImported: (questions: ExamQuestion[]) => void;
  onLocked: () => void;
}

export function ExamImportDialog({ open, onOpenChange, examId, courseId, onImported, onLocked }: ExamImportDialogProps) {
  const t = useTranslations('provas.import');
  const tQ = useTranslations('provas.questions');
  const tToasts = useTranslations('provas.toasts');

  const [quizzes, setQuizzes] = useState<QuizQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [points, setPoints] = useState('1');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected(new Set());
    setPoints('1');
    setConfirmOpen(false);
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    apiClient
      .getCourseQuizzes(courseId)
      .then((data) => { if (!cancelled) setQuizzes(data); })
      .catch((err) => {
        console.error('Failed to load quiz bank:', err);
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, courseId]);

  const sorted = useMemo(
    // Active questions first; inactive ones stay pickable but marked.
    () => [...quizzes].sort((a, b) => Number(b.is_active !== false) - Number(a.is_active !== false)),
    [quizzes],
  );

  const pointsNum = Number(points.replace(',', '.'));
  const pointsError = !Number.isFinite(pointsNum) || pointsNum <= 0 || pointsNum > 9999;

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const doImport = async () => {
    setImporting(true);
    try {
      const imported = await apiClient.importExamQuestions(examId, {
        quizIds: Array.from(selected),
        points: Math.round(pointsNum * 100) / 100,
        acknowledgeBankMatch: true,
      });
      toast.success(tQ('imported', { count: imported.length }));
      setConfirmOpen(false);
      onImported(imported);
      onOpenChange(false);
    } catch (err) {
      console.error('Failed to import exam questions:', err);
      setConfirmOpen(false);
      if (isExamLockedError(err)) {
        toast.error(tToasts('locked'));
        onLocked();
        onOpenChange(false);
      } else {
        toast.error(err instanceof Error && err.message ? err.message : tQ('importError'));
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !importing && onOpenChange(o)}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : loadFailed ? (
            <p className="py-8 text-center text-sm text-destructive">{t('loadError')}</p>
          ) : quizzes.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('bankEmpty')}</p>
          ) : (
            <Command className="border rounded-md min-h-0">
              <CommandInput placeholder={t('search')} />
              <CommandList className="max-h-[45vh]">
                <CommandEmpty>{t('empty')}</CommandEmpty>
                <CommandGroup>
                  {sorted.map((q) => {
                    const isSelected = selected.has(q.id);
                    const optionText = [q.options.A, q.options.B, q.options.C, q.options.D, q.options.E]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <CommandItem
                        key={q.id}
                        value={String(q.id)}
                        keywords={[q.question_text, optionText, ...(q.concepts_covered ?? [])]}
                        onSelect={() => toggle(q.id)}
                        className="items-start gap-2"
                        data-checked={isSelected}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border',
                            isSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-input',
                          )}
                          aria-hidden="true"
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-3 text-sm">{q.question_text}</span>
                          {q.is_active === false && (
                            <Badge variant="secondary" className="mt-1 text-[10px]">{t('inactive')}</Badge>
                          )}
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3 pt-3 border-t">
            <div className="flex items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="exam-import-points" className="text-xs">{t('points')}</Label>
                <Input
                  id="exam-import-points"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step={0.5}
                  className="w-24"
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  aria-invalid={pointsError}
                />
              </div>
              <div className="pb-2 text-xs text-muted-foreground">
                {t('selected', { count: selected.size })}
                {selected.size > 0 && (
                  <button type="button" className="ml-2 underline hover:text-foreground" onClick={() => setSelected(new Set())}>
                    {t('clear')}
                  </button>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={importing}>
                {t('cancel')}
              </Button>
              <Button onClick={() => setConfirmOpen(true)} disabled={importing || selected.size === 0 || pointsError}>
                {t('confirm')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <BankMatchDialog
        open={confirmOpen}
        onOpenChange={(o) => !importing && setConfirmOpen(o)}
        isImport
        busy={importing}
        onConfirm={() => void doImport()}
      />
    </>
  );
}
