'use client';

/**
 * Course "Provas" tab — official graded exams (module switch: university.hasExams).
 *
 * Not the practice quiz bank: students take these in the widget with a PIN and
 * integrity signals always on. Phase 1 = create/schedule, questions, PINs and
 * auto-scored results; the human review window comes in phase 2.
 */
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ClipboardCheck, KeyRound, Loader2, Plus, Settings2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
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
import { ApiError, apiClient } from '@/lib/api';
import type { ExamListItem, Module } from '@/lib/types';
import { ExamStatusBadge } from './provas/exam-status-badge';
import { ExamSettingsDialog } from './provas/exam-settings-dialog';
import { ExamDetail } from './provas/exam-detail';
import { ExamPinsDialog } from './provas/exam-pins-dialog';
import { formatExamDateTime, formatPoints } from './provas/exam-utils';

interface CourseProvasTabProps {
  courseId: number;
  courseName?: string;
  modules: Pick<Module, 'id' | 'name'>[];
  onCountChange?: (count: number) => void;
  /** Opens this exam directly (links from the home page and the corrections inbox). */
  initialExamId?: number | null;
  /** Opens the create form placed in this module. */
  createForModuleId?: number | null;
  onCreateForModuleHandled?: () => void;
}

export function CourseProvasTab({ courseId, courseName, modules, onCountChange, initialExamId = null, createForModuleId = null, onCreateForModuleHandled }: CourseProvasTabProps) {
  const t = useTranslations('provas');
  const locale = useLocale();

  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<'not_contracted' | 'failed' | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(initialExamId);
  const [createOpen, setCreateOpen] = useState(false);
  const [createModuleId, setCreateModuleId] = useState<number | null>(null);
  useEffect(() => {
    if (!createForModuleId) return;
    setCreateModuleId(createForModuleId);
    setCreateOpen(true);
    onCreateForModuleHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createForModuleId]);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ExamListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiClient.getExams(courseId);
      setExams(data);
      setError(null);
      onCountChange?.(data.length);
    } catch (err) {
      console.error('Failed to load exams:', err);
      setError(err instanceof ApiError && err.status === 403 ? 'not_contracted' : 'failed');
    } finally {
      setLoading(false);
    }
    // onCountChange is a notification callback; depending on it would refetch on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  useEffect(() => { void load(); }, [load]);

  const handleToggleVisible = async (exam: ExamListItem, isVisible: boolean) => {
    setTogglingId(exam.id);
    try {
      await apiClient.setExamVisibility(exam.id, isVisible);
      toast.success(isVisible ? t('toasts.visibleOn') : t('toasts.visibleOff'));
      void load();
    } catch (err) {
      console.error('Failed to change exam visibility:', err);
      if (isVisible && err instanceof ApiError && err.status === 400) toast.error(err.message || t('toasts.visibilityRequirements'));
      else toast.error(t('toasts.visibilityError'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await apiClient.deleteExam(toDelete.id);
      toast.success(t('toasts.deleted'));
      setToDelete(null);
      void load();
    } catch (err) {
      console.error('Failed to delete exam:', err);
      toast.error(t('toasts.deleteError'));
    } finally {
      setDeleting(false);
    }
  };

  const pinsDialog = (
    <ExamPinsDialog open={pinsOpen} onOpenChange={setPinsOpen} courseId={courseId} courseName={courseName} />
  );

  if (selectedId !== null) {
    return (
      <>
        <ExamDetail
          examId={selectedId}
          courseId={courseId}
          modules={modules}
          onBack={() => { setSelectedId(null); void load(); }}
          onExamChanged={() => void load()}
        />
        {pinsDialog}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>{t('title')}</CardTitle>
            <CardDescription>{t('description')}</CardDescription>
          </div>
          {error !== 'not_contracted' && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setPinsOpen(true)}>
                <KeyRound className="mr-2 h-4 w-4" />
                {t('pinsButton')}
              </Button>
              <Button size="sm" onClick={() => { setCreateModuleId(null); setCreateOpen(true); }}>
                <Plus className="mr-2 h-4 w-4" />
                {t('newButton')}
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : error === 'not_contracted' ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('notContracted')}</p>
          ) : error === 'failed' ? (
            <p className="py-8 text-center text-sm text-destructive">{t('loadError')}</p>
          ) : exams.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <ClipboardCheck className="h-10 w-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium">{t('emptyTitle')}</p>
              <p className="text-xs mt-1">{t('emptyDescription')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {exams.map((exam) => {
                const when = exam.availabilityMode === 'manual'
                  ? t('list.manualMode')
                  : exam.opensAt && exam.closesAt
                    ? t('list.scheduleRange', {
                      opens: formatExamDateTime(exam.opensAt, locale),
                      closes: formatExamDateTime(exam.closesAt, locale),
                    })
                    : t('list.noDates');
                return (
                  <div
                    key={exam.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 border rounded-lg bg-card hover:bg-muted/30 transition-colors"
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 space-y-1.5 text-left"
                      onClick={() => setSelectedId(exam.id)}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium truncate">{exam.title}</span>
                        <ExamStatusBadge status={exam.status} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {[
                          exam.moduleName || t('list.allModules'),
                          when,
                          exam.timeLimitMinutes ? t('list.timeLimit', { minutes: exam.timeLimitMinutes }) : t('list.noTimeLimit'),
                        ].join(' · ')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          t('list.questions', { count: exam.questionCount }),
                          t('list.points', { points: formatPoints(exam.totalPoints) }),
                          t('list.attempts', { count: exam.attemptCount }),
                        ].join(' · ')}
                      </p>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={exam.isVisible}
                        disabled={togglingId === exam.id}
                        onCheckedChange={(v) => void handleToggleVisible(exam, v)}
                        aria-label={t('list.visible')}
                        title={t('list.visible')}
                      />
                      <Button variant="outline" size="sm" onClick={() => setSelectedId(exam.id)}>
                        <Settings2 className="mr-1.5 h-4 w-4" />
                        {t('list.manage')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setToDelete(exam)}
                        aria-label={t('list.delete')}
                        title={t('list.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ExamSettingsDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        courseId={courseId}
        modules={modules}
        exam={null}
        defaultModuleId={createModuleId}
        onSaved={(created) => {
          void load();
          setSelectedId(created.id);
        }}
      />

      {pinsDialog}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.title ? <span className="font-medium text-foreground">{toDelete.title}. </span> : null}
              {t('deleteDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => { e.preventDefault(); void handleDelete(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
