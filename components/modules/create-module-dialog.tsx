'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiClient, ApiError } from '@/lib/api';
import { invalidateStaffHome } from '@/lib/hooks/use-staff-home';
import type { Module } from '@/lib/types';

/** Suggests a module code from the course code: "CALC1-M3". */
export function suggestModuleCode(courseCode: string | undefined | null, existing: number) {
  const base = (courseCode || 'MOD').replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase() || 'MOD';
  return `${base}-M${existing + 1}`;
}

/**
 * New module in one step: a name (and its code), and optionally instructions of its own.
 * Without them the module follows the course's instructions. Material is added right after,
 * in the outline.
 */
export function CreateModuleDialog({
  open,
  onOpenChange,
  courseId,
  courseCode,
  modulesCount,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: number;
  courseCode?: string | null;
  modulesCount: number;
  onCreated: (module: Module) => void;
}) {
  const t = useTranslations('moduleWorkspace.create');
  const tCommon = useTranslations('common');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [own, setOwn] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setCode(suggestModuleCode(courseCode, modulesCount));
    setOwn(false);
    setInstructions('');
  }, [open, courseCode, modulesCount]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const created = await apiClient.createModule({
        courseId,
        name: name.trim(),
        code: code.trim(),
        systemPrompt: own ? instructions.trim() : '',
        tutorLanguage: 'pt-br',
        courseType: 'TheoryText',
      });
      invalidateStaffHome();
      toast.success(t('created', { name: created.name }));
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof ApiError && err.isPlanLimitError ? err.message : err instanceof Error && err.message ? err.message : t('error');
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-module-name">{t('name')}</Label>
            <Input id="new-module-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} maxLength={255} autoFocus required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-module-code">{t('code')}</Label>
            <Input id="new-module-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={50} required />
            <p className="text-xs text-muted-foreground">{t('codeHelp')}</p>
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 accent-primary" checked={own} onChange={(e) => setOwn(e.target.checked)} />
            <span>
              <span className="block font-medium">{t('ownInstructions')}</span>
              <span className="block text-xs text-muted-foreground">{t('ownInstructionsHelp')}</span>
            </span>
          </label>
          {own && (
            <div className="space-y-1.5">
              <Label htmlFor="new-module-instructions">{t('instructions')}</Label>
              <Textarea id="new-module-instructions" rows={5} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={t('instructionsPlaceholder')} />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>{tCommon('buttons.cancel')}</Button>
            <Button type="submit" disabled={saving || !name.trim() || !code.trim() || (own && !instructions.trim())}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
