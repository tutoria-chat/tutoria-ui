'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Bot, Loader2, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import type { CourseAssistant, Module } from '@/lib/types';

/**
 * The course's assistant in one place: the instructions every module follows by default, and
 * each module's own instructions when it has them. Editing a module opens the same editor as
 * the module panel.
 */
export function CourseAssistantTab({
  courseId,
  modules,
  canEdit,
  onEditModule,
  onDefaultChanged,
  reloadKey = 0,
}: {
  courseId: number;
  modules: Module[];
  canEdit: boolean;
  onEditModule: (moduleId: number) => void;
  onDefaultChanged: (instructions: string | null) => void;
  /** Bump to reload (a module's instructions changed in the module panel). */
  reloadKey?: number;
}) {
  const t = useTranslations('moduleWorkspace.courseAssistant');
  const [data, setData] = useState<CourseAssistant | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.getCourseAssistant(courseId);
      setData(res);
      setText(res.instructions ?? '');
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => { void load(); }, [load, reloadKey]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await apiClient.updateCourseAssistant(courseId, text.trim() || null);
      setData(res);
      onDefaultChanged(res.instructions ?? null);
      toast.success(t('saved'));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><LoadingSpinner size="lg" className="text-primary" /></div>;

  const rows = data?.modules ?? [...modules]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name))
    .map((m) => ({ id: m.id, name: m.name, position: m.position ?? 0, instructions: m.systemPrompt ?? '', usesCourseDefault: !(m.systemPrompt ?? '').trim(), tutorLanguage: m.tutorLanguage ?? 'pt-br' }));
  const dirty = (text.trim() || null) !== (data?.instructions?.trim() || null);

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <Card className="gap-4 xl:col-span-2">
        <CardHeader>
          <h2 className="text-base font-semibold leading-none">{t('defaultTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('defaultHelp')}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {unavailable ? (
            <p className="text-sm text-muted-foreground">{t('unavailable')}</p>
          ) : (
            <>
              <Label htmlFor="course-assistant-default" className="sr-only">{t('defaultTitle')}</Label>
              <Textarea
                id="course-assistant-default"
                rows={10}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('defaultPlaceholder')}
                disabled={!canEdit}
              />
              {canEdit && (
                <Button onClick={save} disabled={saving || !dirty}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t('save')}
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card className="gap-4 xl:col-span-3">
        <CardHeader>
          <h2 className="text-base font-semibold leading-none">{t('modulesTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('modulesHelp')}</p>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noModules')}</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {rows.map((row) => (
                <li key={row.id} className="flex items-start gap-3 p-3">
                  <Bot className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{row.name}</span>
                      <Badge variant={row.usesCourseDefault ? 'secondary' : 'outline'} className="text-xs">
                        {row.usesCourseDefault ? t('usesDefault') : t('ownInstructions')}
                      </Badge>
                    </div>
                    {!row.usesCourseDefault && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{row.instructions}</p>
                    )}
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => onEditModule(row.id)} aria-label={t('editFor', { name: row.name })}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
