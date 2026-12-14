'use client';

/**
 * Create / edit an exam's settings (everything except questions, visibility and
 * the manual open switch, which have their own endpoints and live on the exam view).
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Info, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Combobox } from '@/components/ui/combobox';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamAvailabilityMode, ExamDetail, ExamUpsertRequest, Module } from '@/lib/types';
import { apiErrorCode, isExamLockedError, isoToLocalInput, localInputToIso } from './exam-utils';

const ALL_MODULES = 'all';

interface ExamSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: number;
  modules: Pick<Module, 'id' | 'name'>[];
  /** null = create a new exam. */
  exam: ExamDetail | null;
  onSaved: (exam: ExamDetail) => void;
  /** New exam placed in this module (from the module's "Adicionar" menu). */
  defaultModuleId?: number | null;
}

export function ExamSettingsDialog({ open, onOpenChange, courseId, modules, exam, onSaved, defaultModuleId = null }: ExamSettingsDialogProps) {
  const t = useTranslations('provas.form');
  const tToasts = useTranslations('provas.toasts');
  const tList = useTranslations('provas.list');
  const tCommon = useTranslations('common');

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [moduleValue, setModuleValue] = useState<string>(ALL_MODULES);
  const [mode, setMode] = useState<ExamAvailabilityMode>('schedule');
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [timeLimit, setTimeLimit] = useState('');
  const [maxAttempts, setMaxAttempts] = useState('1');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(exam?.title ?? '');
    setInstructions(exam?.instructions ?? '');
    setModuleValue(exam?.moduleId ? String(exam.moduleId) : !exam && defaultModuleId ? String(defaultModuleId) : ALL_MODULES);
    setMode(exam?.availabilityMode ?? 'schedule');
    setOpensAt(isoToLocalInput(exam?.opensAt));
    setClosesAt(isoToLocalInput(exam?.closesAt));
    setTimeLimit(exam?.timeLimitMinutes ? String(exam.timeLimitMinutes) : '');
    setMaxAttempts(String(exam?.maxAttempts ?? 1));
    setShuffleQuestions(exam?.shuffleQuestions ?? false);
    setShuffleOptions(exam?.shuffleOptions ?? false);
    setShowErrors(false);
  }, [open, exam]);

  const locked = !!exam?.locked;
  const hasOpenQuestions = !!exam?.hasOpenQuestions;
  const attemptsDisabled = locked || hasOpenQuestions;

  const moduleOptions = useMemo(
    () => [
      { value: ALL_MODULES, label: tList('allModules') },
      ...modules.map((m) => ({ value: String(m.id), label: m.name })),
    ],
    [modules, tList],
  );

  // Validation (mirrors the API rules; the API stays the source of truth).
  const titleError = !title.trim();
  const timeLimitNum = timeLimit.trim() === '' ? null : Number(timeLimit);
  const timeLimitError = timeLimitNum !== null && (!Number.isInteger(timeLimitNum) || timeLimitNum < 1 || timeLimitNum > 600);
  const attemptsNum = Number(maxAttempts);
  const attemptsError = !Number.isInteger(attemptsNum) || attemptsNum < 1 || attemptsNum > 10
    || (hasOpenQuestions && attemptsNum > 1);
  const opensIso = localInputToIso(opensAt);
  const closesIso = localInputToIso(closesAt);
  const datesMissing = mode === 'schedule' && (!opensIso || !closesIso);
  const datesOrderError = mode === 'schedule' && !!opensIso && !!closesIso && new Date(closesIso) <= new Date(opensIso);
  const invalid = titleError || timeLimitError || attemptsError || datesMissing || datesOrderError;

  const handleSave = async () => {
    if (invalid) {
      setShowErrors(true);
      return;
    }
    const payload: ExamUpsertRequest = {
      courseId,
      moduleId: moduleValue === ALL_MODULES ? null : Number(moduleValue),
      title: title.trim(),
      instructions: instructions.trim() || null,
      availabilityMode: mode,
      opensAt: mode === 'schedule' ? opensIso : null,
      closesAt: mode === 'schedule' ? closesIso : null,
      timeLimitMinutes: timeLimitNum,
      maxAttempts: attemptsNum,
      shuffleQuestions,
      shuffleOptions,
    };
    setSaving(true);
    try {
      const saved = exam ? await apiClient.updateExam(exam.id, payload) : await apiClient.createExam(payload);
      toast.success(exam ? tToasts('updated') : tToasts('created'));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      console.error('Failed to save exam:', err);
      if (isExamLockedError(err)) toast.error(tToasts('locked'));
      else if (apiErrorCode(err) === 'exams_not_contracted') toast.error(tToasts('notContracted'));
      else toast.error(err instanceof Error && err.message ? err.message : tToasts('saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{exam ? t('editTitle') : t('createTitle')}</DialogTitle>
          {locked && <DialogDescription>{t('lockedHint')}</DialogDescription>}
        </DialogHeader>

        <div className="space-y-5 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="exam-title">{t('title')}</Label>
            <Input
              id="exam-title"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('titlePlaceholder')}
              aria-invalid={showErrors && titleError}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exam-instructions">
              {t('instructions')}
              <span className="ml-1 text-xs font-normal text-muted-foreground">({tCommon('optional')})</span>
            </Label>
            <Textarea
              id="exam-instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={t('instructionsPlaceholder')}
              rows={3}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exam-module">{t('module')}</Label>
            <Combobox
              id="exam-module"
              options={moduleOptions}
              value={moduleValue}
              onValueChange={(v) => setModuleValue(v || ALL_MODULES)}
              searchPlaceholder={t('moduleSearch')}
              emptyMessage={t('moduleEmpty')}
              placeholder={tList('allModules')}
            />
            <p className="text-xs text-muted-foreground">{t('moduleHelp')}</p>
          </div>

          {/* Availability */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium mb-1">{t('availability')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['schedule', 'manual'] as const).map((m) => (
                <label
                  key={m}
                  className={cn(
                    'flex items-center gap-2 rounded-md border p-3 text-sm cursor-pointer transition-colors',
                    mode === m ? 'border-primary bg-primary/5' : 'hover:bg-muted/40',
                  )}
                >
                  <input
                    type="radio"
                    name="exam-availability"
                    value={m}
                    checked={mode === m}
                    onChange={() => setMode(m)}
                    className="accent-primary"
                  />
                  {m === 'schedule' ? t('modeSchedule') : t('modeManual')}
                </label>
              ))}
            </div>
            {mode === 'schedule' && (
              <div className="space-y-2 pt-1">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="text-sm font-medium">{t('opensAt')}</span>
                    <DateTimePicker value={opensAt} onChange={setOpensAt} placeholder={t('datePlaceholder')} />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-sm font-medium">{t('closesAt')}</span>
                    <DateTimePicker value={closesAt} onChange={setClosesAt} placeholder={t('datePlaceholder')} />
                  </div>
                </div>
                {showErrors && datesMissing && <p className="text-xs text-destructive">{t('datesRequired')}</p>}
                {datesOrderError && <p className="text-xs text-destructive">{t('datesOrder')}</p>}
                <p className="text-xs text-muted-foreground">{t('datesHint')}</p>
              </div>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exam-time-limit">{t('timeLimit')}</Label>
              <Input
                id="exam-time-limit"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                value={timeLimit}
                onChange={(e) => setTimeLimit(e.target.value)}
                placeholder={t('timeLimitPlaceholder')}
                aria-invalid={timeLimitError}
              />
              <p className={cn('text-xs', timeLimitError ? 'text-destructive' : 'text-muted-foreground')}>
                {timeLimitError ? t('timeLimitInvalid') : t('timeLimitHelp')}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exam-attempts">{t('maxAttempts')}</Label>
              <Input
                id="exam-attempts"
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
                disabled={attemptsDisabled}
                aria-invalid={showErrors && attemptsError}
              />
              {hasOpenQuestions ? (
                <p className="text-xs text-muted-foreground flex items-start gap-1">
                  <Info className="h-3.5 w-3.5 mt-px shrink-0" />
                  {t('maxAttemptsHint')}
                </p>
              ) : showErrors && attemptsError ? (
                <p className="text-xs text-destructive">{t('maxAttemptsInvalid')}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label htmlFor="exam-shuffle-questions" className="font-normal">{t('shuffleQuestions')}</Label>
              <Switch
                id="exam-shuffle-questions"
                checked={shuffleQuestions}
                onCheckedChange={setShuffleQuestions}
                disabled={locked}
              />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label htmlFor="exam-shuffle-options" className="font-normal">{t('shuffleOptions')}</Label>
              <Switch
                id="exam-shuffle-options"
                checked={shuffleOptions}
                onCheckedChange={setShuffleOptions}
                disabled={locked}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              {t('cancel')}
            </Button>
            <Button onClick={handleSave} disabled={saving || (showErrors && invalid)}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {exam ? t('save') : t('create')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
