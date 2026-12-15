'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { BookPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { apiClient } from '@/lib/api';
import { invalidateInstitution } from '@/lib/hooks/use-institution';

/**
 * Institution setting: professors may create their own disciplines (and are assigned to them),
 * instead of asking a manager for every new course. Managers and super admins only.
 */
export function CourseCreationSetting({ universityId, initial }: { universityId: number; initial: boolean }) {
  const t = useTranslations('universities.courseCreation');
  const [allow, setAllow] = useState(initial);
  const [saving, setSaving] = useState(false);
  useEffect(() => setAllow(initial), [initial]);

  const change = async (next: boolean) => {
    setSaving(true);
    setAllow(next);
    try {
      await apiClient.setProfessorCourseCreation(universityId, next);
      invalidateInstitution(universityId);
      toast.success(next ? t('enabled') : t('disabled'));
    } catch (err) {
      setAllow(!next);
      toast.error(err instanceof Error && err.message ? err.message : t('error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="py-0">
      <CardContent className="flex items-start gap-4 p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <BookPlus className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor="allow-professor-course-creation" className="font-medium">{t('label')}</label>
          <p className="text-sm text-muted-foreground">{t('help')}</p>
        </div>
        <Switch id="allow-professor-course-creation" checked={allow} onCheckedChange={change} disabled={saving} />
      </CardContent>
    </Card>
  );
}
