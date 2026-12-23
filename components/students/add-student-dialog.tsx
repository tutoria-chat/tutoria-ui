'use client';

/**
 * Add ONE student to a course by hand (name, e-mail, matrícula).
 *
 * Uses the same backend path as the spreadsheet import (a one-row CSV), so the
 * rules are identical: the student is matched by e-mail or matrícula within the
 * institution, created if new, and enrolled in the course.
 */
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CourseCombobox } from '@/components/courses/course-combobox';
import { apiClient, ApiError } from '@/lib/api';
import { translateImportError } from '@/lib/student-import-errors';

interface AddStudentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The course (course page), or the one the picker starts on (students page). */
  courseId?: number | null;
  courseName?: string;
  /** Let the user pick the course (students page); courseName then labels the starting one. */
  pickCourse?: boolean;
  /** Institution whose courses the picker lists. */
  universityId?: number | null;
  onAdded?: () => void;
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

const EMPTY = { firstName: '', lastName: '', email: '', matricula: '' };

export function AddStudentDialog({ open, onOpenChange, courseId, courseName, pickCourse = false, universityId, onAdded }: AddStudentDialogProps) {
  const t = useTranslations('students.add');
  const tImport = useTranslations('students.import');
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const fixedCourse = !pickCourse;
  const [pickedCourseId, setPickedCourseId] = useState<number | null>(courseId ?? null);
  useEffect(() => {
    if (open) setPickedCourseId(courseId ?? null);
  }, [open, courseId]);
  const targetCourseId = fixedCourse ? courseId ?? null : pickedCourseId;

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const canSave = !!targetCourseId && !!form.firstName.trim() && emailOk && !!form.matricula.trim() && !saving;

  const close = (next: boolean) => {
    if (!next) setForm(EMPTY);
    onOpenChange(next);
  };

  const save = async () => {
    if (!canSave || !targetCourseId) return;
    setSaving(true);
    try {
      const row = [form.firstName, form.lastName, form.email, form.matricula].map((v) => csvCell(v.trim()));
      const csv = `nome,sobrenome,email,matricula\r\n${row.join(',')}\r\n`;
      const file = new File([csv], 'estudante.csv', { type: 'text/csv' });
      const result = await apiClient.importStudents(targetCourseId, file);
      if (result.errorCount > 0 && result.errors.length > 0) {
        const err = result.errors[0];
        toast.error(translateImportError(tImport, err.reasonCode, undefined, err.reason));
        return;
      }
      if (result.createdCount > 0) toast.success(t('created'));
      else if (result.enrolledCount > 0) toast.success(t('enrolled'));
      else toast.info(t('alreadyEnrolled'));
      setForm(EMPTY);
      onAdded?.();
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error(error.isPlanLimitError ? error.message : translateImportError(tImport, error.code, error.context, error.message));
      } else {
        toast.error(t('error'));
      }
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof typeof EMPTY, label: string, opts: { type?: string; placeholder?: string; required?: boolean } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`add-student-${key}`}>
        {label}
        {opts.required && <span className="text-destructive"> *</span>}
      </Label>
      <Input
        id={`add-student-${key}`}
        type={opts.type ?? 'text'}
        value={form[key]}
        placeholder={opts.placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
        autoComplete="off"
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            {t('title')}
          </DialogTitle>
          <DialogDescription>
            {fixedCourse && courseName ? t('descriptionCourse', { course: courseName }) : t('description')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {!fixedCourse && (
            <div className="space-y-1.5">
              <Label htmlFor="add-student-course">
                {t('course')}
                <span className="text-destructive"> *</span>
              </Label>
              <CourseCombobox
                id="add-student-course"
                required
                universityId={universityId}
                selectedLabel={pickedCourseId && pickedCourseId === courseId ? courseName : undefined}
                value={pickedCourseId?.toString() ?? ''}
                onValueChange={(val) => setPickedCourseId(val ? parseInt(val) : null)}
                placeholder={t('coursePlaceholder')}
                searchPlaceholder={t('courseSearch')}
                emptyMessage={t('courseEmpty')}
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {field('firstName', t('firstName'), { required: true })}
            {field('lastName', t('lastName'))}
          </div>
          {field('email', t('email'), { type: 'email', placeholder: 'nome@exemplo.com', required: true })}
          {field('matricula', t('matricula'), { required: true })}
          <p className="text-xs text-muted-foreground">{t('hint')}</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={saving}>
            {t('cancel')}
          </Button>
          <Button onClick={save} disabled={!canSave}>
            <UserPlus className="mr-2 h-4 w-4" />
            {saving ? t('saving') : t('submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
