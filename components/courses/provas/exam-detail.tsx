'use client';

/**
 * One exam: settings summary, visibility / manual open switches, locked banner,
 * and the Questões / Resultados sub-tabs.
 */
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ArrowLeft, Lock, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { ApiError, apiClient } from '@/lib/api';
import type { ExamDetail as ExamDetailType, Module } from '@/lib/types';
import { ExamStatusBadge } from './exam-status-badge';
import { ExamSettingsDialog } from './exam-settings-dialog';
import { ExamQuestions } from './exam-questions';
import { ExamResults } from './exam-results';
import { ExamExportMenu } from './exam-export-menu';
import { ExamGradeDeliveries } from './exam-grade-deliveries';
import { formatExamDateTime, formatPoints } from './exam-utils';

interface ExamDetailProps {
  examId: number;
  courseId: number;
  modules: Pick<Module, 'id' | 'name'>[];
  onBack: () => void;
  /** Something changed that the list shows (status, counts…). */
  onExamChanged: () => void;
}

export function ExamDetail({ examId, courseId, modules, onBack, onExamChanged }: ExamDetailProps) {
  const t = useTranslations('provas.detail');
  const tList = useTranslations('provas.list');
  const tToasts = useTranslations('provas.toasts');
  const locale = useLocale();

  const [exam, setExam] = useState<ExamDetailType | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toggling, setToggling] = useState<'visible' | 'open' | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setExam(await apiClient.getExam(examId));
    } catch (err) {
      console.error('Failed to load exam:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => { void load(); }, [load]);

  const refresh = useCallback(() => {
    void load();
    onExamChanged();
  }, [load, onExamChanged]);

  const toggleVisible = async (isVisible: boolean) => {
    if (!exam) return;
    setToggling('visible');
    try {
      setExam(await apiClient.setExamVisibility(exam.id, isVisible));
      toast.success(isVisible ? tToasts('visibleOn') : tToasts('visibleOff'));
      onExamChanged();
    } catch (err) {
      console.error('Failed to change exam visibility:', err);
      if (isVisible && err instanceof ApiError && err.status === 400) toast.error(err.message || tToasts('visibilityRequirements'));
      else toast.error(tToasts('visibilityError'));
    } finally {
      setToggling(null);
    }
  };

  const toggleOpen = async (isOpen: boolean) => {
    if (!exam) return;
    setToggling('open');
    try {
      setExam(await apiClient.setExamOpen(exam.id, isOpen));
      toast.success(isOpen ? tToasts('openOn') : tToasts('openOff'));
      onExamChanged();
    } catch (err) {
      console.error('Failed to open/close exam:', err);
      toast.error(tToasts('openError'));
    } finally {
      setToggling(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoadingSpinner size="lg" className="text-primary" />
      </div>
    );
  }

  if (failed || !exam) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t('back')}
        </Button>
        <p className="py-8 text-center text-sm text-destructive">{t('loadError')}</p>
      </div>
    );
  }

  const moduleLabel = exam.moduleName || (exam.moduleId ? modules.find((m) => m.id === exam.moduleId)?.name : null) || tList('allModules');

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        {t('back')}
      </Button>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold break-words">{exam.title}</h2>
                <ExamStatusBadge status={exam.status} />
              </div>
              <p className="text-sm text-muted-foreground">
                {[
                  moduleLabel,
                  exam.availabilityMode === 'manual'
                    ? tList('manualMode')
                    : exam.opensAt && exam.closesAt
                      ? tList('scheduleRange', {
                        opens: formatExamDateTime(exam.opensAt, locale),
                        closes: formatExamDateTime(exam.closesAt, locale),
                      })
                      : tList('noDates'),
                  exam.timeLimitMinutes ? tList('timeLimit', { minutes: exam.timeLimitMinutes }) : tList('noTimeLimit'),
                  t('attemptsRule', { count: exam.maxAttempts }),
                  t('totalPoints', { points: formatPoints(exam.totalPoints) }),
                ].join(' · ')}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="mr-2 h-4 w-4" />
              {t('settings')}
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-md border p-3">
              <div>
                <label htmlFor={`exam-visible-${exam.id}`} className="text-sm font-medium">{t('visible')}</label>
                <p className="text-xs text-muted-foreground">{t('visibleHelp')}</p>
              </div>
              <Switch
                id={`exam-visible-${exam.id}`}
                checked={exam.isVisible}
                disabled={toggling !== null}
                onCheckedChange={(v) => void toggleVisible(v)}
              />
            </div>
            {exam.availabilityMode === 'manual' && (
              <div className="flex items-center justify-between gap-3 rounded-md border p-3">
                <div>
                  <label htmlFor={`exam-open-${exam.id}`} className="text-sm font-medium">{t('openNow')}</label>
                  <p className="text-xs text-muted-foreground">{t('openNowHelp')}</p>
                </div>
                <Switch
                  id={`exam-open-${exam.id}`}
                  checked={exam.isOpen}
                  disabled={toggling !== null}
                  onCheckedChange={(v) => void toggleOpen(v)}
                />
              </div>
            )}
          </div>

          {exam.locked && (
            <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <Lock className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{t('lockedBanner')}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="questions">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="questions">
              {t('tabQuestions')}
              <span className="ml-1.5 text-xs text-muted-foreground">{exam.questionCount}</span>
            </TabsTrigger>
            <TabsTrigger value="results">
              {t('tabResults')}
              {exam.attemptCount > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{exam.attemptCount}</span>}
            </TabsTrigger>
          </TabsList>
          <ExamExportMenu examId={exam.id} disabled={exam.attemptCount === 0} />
        </div>
        <TabsContent value="questions" className="pt-3">
          <ExamQuestions exam={exam} courseId={courseId} onChanged={refresh} onLocked={refresh} />
        </TabsContent>
        <TabsContent value="results" className="space-y-4 pt-3">
          <ExamResults examId={exam.id} onReviewChanged={refresh} />
          {exam.attemptCount > 0 && <ExamGradeDeliveries examId={exam.id} />}
        </TabsContent>
      </Tabs>

      <ExamSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        courseId={courseId}
        modules={modules}
        exam={exam}
        onSaved={(saved) => {
          setExam(saved);
          onExamChanged();
        }}
      />
    </div>
  );
}
