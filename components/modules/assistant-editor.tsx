'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, Play, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiClient } from '@/lib/api';
import type { Module } from '@/lib/types';

type CourseType = NonNullable<Module['courseType']>;
const COURSE_TYPES: CourseType[] = ['TheoryText', 'MathLogic', 'Programming'];
const LANGUAGES = ['pt-br', 'en', 'es'] as const;

interface AssistantEditorProps {
  module: Pick<Module, 'id' | 'name' | 'systemPrompt' | 'tutorLanguage' | 'courseType'>;
  /** The course-wide default; modules without their own instructions use it. */
  courseDefault: string | null;
  /** Opens the student view of this module's assistant; null when there is no access key yet. */
  onTest?: (() => void) | null;
  onSaved: (module: Partial<Module>) => void;
  compact?: boolean;
}

/**
 * How the assistant behaves in one module: its own instructions or the course's, the answer
 * language, and (advanced) the kind of subject, which decides the AI model. One editor, used
 * by the module panel and by the course "Assistente" tab.
 */
export function AssistantEditor({ module, courseDefault, onTest, onSaved, compact = false }: AssistantEditorProps) {
  const t = useTranslations('moduleWorkspace.assistant');
  const tTypes = useTranslations('courseTypes');
  const own = (module.systemPrompt ?? '').trim().length > 0;
  const [mode, setMode] = useState<'course' | 'own'>(own ? 'own' : 'course');
  const [text, setText] = useState(module.systemPrompt ?? '');
  const [language, setLanguage] = useState(module.tutorLanguage || 'pt-br');
  const [courseType, setCourseType] = useState<CourseType>(module.courseType ?? 'TheoryText');
  const [saving, setSaving] = useState(false);
  const [improving, setImproving] = useState(false);

  useEffect(() => {
    const hasOwn = (module.systemPrompt ?? '').trim().length > 0;
    setMode(hasOwn ? 'own' : 'course');
    setText(module.systemPrompt ?? '');
    setLanguage(module.tutorLanguage || 'pt-br');
    setCourseType(module.courseType ?? 'TheoryText');
  }, [module.id, module.systemPrompt, module.tutorLanguage, module.courseType]);

  const instructions = mode === 'own' ? text.trim() : '';
  const dirty =
    instructions !== (module.systemPrompt ?? '').trim() ||
    language !== (module.tutorLanguage || 'pt-br') ||
    courseType !== (module.courseType ?? 'TheoryText');

  const save = async () => {
    if (mode === 'own' && !instructions) {
      toast.error(t('emptyOwn'));
      return;
    }
    setSaving(true);
    try {
      const patch = { systemPrompt: instructions, tutorLanguage: language, courseType };
      await apiClient.updateModule(module.id, patch);
      onSaved(patch);
      toast.success(t('saved'));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  const improve = async () => {
    if (!text.trim()) return;
    setImproving(true);
    try {
      const res = await apiClient.improveSystemPrompt(module.id, text);
      setText(res.improved_prompt);
      toast.success(t('improved', { count: res.remaining_improvements }));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('improveError'));
    } finally {
      setImproving(false);
    }
  };

  const textareaId = `assistant-instructions-${module.id}`;

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{t('sourceLabel')}</legend>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
          <input type="radio" name={`source-${module.id}`} className="mt-1 accent-primary" checked={mode === 'course'} onChange={() => setMode('course')} />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{t('useCourse')}</span>
            <span className="block text-xs text-muted-foreground">
              {courseDefault?.trim() ? t('useCourseHelp') : t('useCourseEmpty')}
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
          <input type="radio" name={`source-${module.id}`} className="mt-1 accent-primary" checked={mode === 'own'} onChange={() => setMode('own')} />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{t('useOwn')}</span>
            <span className="block text-xs text-muted-foreground">{t('useOwnHelp')}</span>
          </span>
        </label>
      </fieldset>

      {mode === 'course' ? (
        courseDefault?.trim() ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('courseInstructions')}</p>
            <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm">{courseDefault}</p>
          </div>
        ) : null
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={textareaId}>{t('instructionsLabel')}</Label>
            <Button type="button" variant="ghost" size="sm" onClick={improve} disabled={improving || !text.trim()}>
              {improving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
              {t('improve')}
            </Button>
          </div>
          <Textarea
            id={textareaId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={compact ? 6 : 10}
            placeholder={t('instructionsPlaceholder')}
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">{t('instructionsHelp')}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`assistant-language-${module.id}`}>{t('language')}</Label>
          <select
            id={`assistant-language-${module.id}`}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {LANGUAGES.map((l) => <option key={l} value={l}>{t(`languages.${l}`)}</option>)}
          </select>
        </div>
        <details className="group space-y-1.5 sm:pt-0">
          <summary className="cursor-pointer select-none pt-7 text-sm text-muted-foreground hover:text-foreground">{t('advanced')}</summary>
          <Label htmlFor={`assistant-type-${module.id}`} className="mt-2 block">{t('subjectType')}</Label>
          <select
            id={`assistant-type-${module.id}`}
            value={courseType}
            onChange={(e) => setCourseType(e.target.value as CourseType)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {COURSE_TYPES.map((c) => (
              <option key={c} value={c}>{tTypes(`${c === 'MathLogic' ? 'mathLogic' : c === 'Programming' ? 'programming' : 'theoryText'}.name`)}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">{t('subjectTypeHelp')}</p>
        </details>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <Button onClick={save} disabled={saving || !dirty}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t('save')}
        </Button>
        {onTest !== undefined && (
          <Button variant="outline" onClick={() => onTest?.()} disabled={!onTest} title={onTest ? undefined : t('testNeedsKey')}>
            <Play className="mr-2 h-4 w-4" />
            {t('test')}
          </Button>
        )}
        {onTest === null && <span className="text-xs text-muted-foreground">{t('testNeedsKey')}</span>}
      </div>
    </div>
  );
}
