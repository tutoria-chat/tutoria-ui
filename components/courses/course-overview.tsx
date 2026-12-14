'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  ClipboardCheck,
  FileText,
  GraduationCap,
  KeyRound,
  Sparkles,
  Users,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SETUP_STEPS, setupProgress, type SetupStep } from '@/components/home/setup-steps';
import { formatWhen } from '@/components/home/when';
import { useStaffHome } from '@/lib/hooks/use-staff-home';
import { cn } from '@/lib/utils';
import type { CourseWithDetails, Module, StaffCourseSetup } from '@/lib/types';

export type CourseWorkspaceTab =
  | 'overview'
  | 'modules'
  | 'assistant'
  | 'students'
  | 'professors'
  | 'calendar'
  | 'assignments'
  | 'quiz-bank'
  | 'grading'
  | 'provas'
  | 'settings';

interface CourseOverviewProps {
  course: CourseWithDetails;
  modules: Module[];
  totalStudents: number;
  professorsCount: number;
  showProfessors: boolean;
  /** The course or one of its modules has assistant instructions (null = unknown, use the module data). */
  assistantConfigured?: boolean | null;
  onCreateModule?: () => void;
  onGo: (tab: CourseWorkspaceTab) => void;
}

/**
 * "Visão geral" of the course workspace: what is missing before students can use the
 * course (setup checklist), what is coming, and the numbers that matter. Every step
 * links to the place where it is done.
 */
export function CourseOverview({ course, modules, totalStudents, professorsCount, showProfessors, assistantConfigured, onCreateModule, onGo }: CourseOverviewProps) {
  const t = useTranslations('courseWorkspace');
  const locale = useLocale();
  const home = useStaffHome();
  const fromHome = home.partial ? null : home.data?.courses.find((c) => c.id === course.id) ?? null;

  // What this page knows right now wins when it is newer (a step just done here).
  const local: StaffCourseSetup = {
    hasModules: modules.length > 0,
    hasMaterial: modules.some((m) => (m.filesCount ?? 0) > 0),
    hasAssistantInstructions: assistantConfigured ?? modules.some((m) => !!m.systemPrompt?.trim()),
    hasStudents: totalStudents > 0,
    hasAccess: modules.some((m) => (m.tokensCount ?? 0) > 0),
  };
  const setup: StaffCourseSetup = {
    hasModules: local.hasModules || !!fromHome?.setup.hasModules,
    hasMaterial: local.hasMaterial || !!fromHome?.setup.hasMaterial,
    hasAssistantInstructions: local.hasAssistantInstructions || !!fromHome?.setup.hasAssistantInstructions,
    hasStudents: local.hasStudents || !!fromHome?.setup.hasStudents,
    hasAccess: local.hasAccess || !!fromHome?.setup.hasAccess,
  };
  const progress = setupProgress(setup);
  const upcoming = (home.data?.upcoming ?? []).filter((u) => u.courseId === course.id).slice(0, 5);
  const pending = fromHome?.pendingReviews ?? 0;

  const stepAction: Record<SetupStep, { label: string; href?: string; tab?: CourseWorkspaceTab; onClick?: () => void }> = {
    hasModules: onCreateModule
      ? { label: t('setup.steps.hasModules.action'), onClick: onCreateModule }
      : { label: t('setup.steps.hasModules.action'), href: `/modules/create?courseId=${course.id}` },
    hasMaterial: { label: t('setup.steps.hasMaterial.action'), tab: 'modules' },
    hasAssistantInstructions: { label: t('setup.steps.hasAssistantInstructions.action'), tab: 'assistant' },
    hasStudents: { label: t('setup.steps.hasStudents.action'), tab: 'students' },
    hasAccess: { label: t('setup.steps.hasAccess.action'), href: '/integrations' },
  };

  const stats = [
    { key: 'modules', icon: BookOpen, value: modules.length, label: t('stats.modules'), tab: 'modules' as const },
    { key: 'students', icon: GraduationCap, value: totalStudents, label: t('stats.students'), tab: 'students' as const },
    ...(showProfessors ? [{ key: 'professors', icon: Users, value: professorsCount, label: t('stats.professors'), tab: 'professors' as const }] : []),
    { key: 'reviews', icon: ClipboardCheck, value: pending, label: t('stats.reviews'), href: `/corrections?courseId=${course.id}` },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <Card className={cn('gap-4', !progress.complete && 'border-primary/30')}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold leading-none tracking-tight">
                {progress.complete ? t('setup.doneTitle') : t('setup.title')}
              </h2>
              <span className="text-sm text-muted-foreground">{t('setup.count', { done: progress.done, total: progress.total })}</span>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              aria-label={t('setup.count', { done: progress.done, total: progress.total })}
            >
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            {progress.complete && <p className="pt-2 text-sm text-muted-foreground">{t('setup.doneDescription')}</p>}
          </CardHeader>
          {!progress.complete && (
            <CardContent>
              <ol className="space-y-1">
                {SETUP_STEPS.map((step, index) => {
                  const done = setup[step];
                  const isNext = progress.next === step;
                  const action = stepAction[step];
                  return (
                    <li
                      key={step}
                      className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5', isNext && 'bg-primary/5')}
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                          done ? 'bg-emerald-600 text-white' : isNext ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                        )}
                        aria-hidden
                      >
                        {done ? <Check className="h-4 w-4" /> : index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cn('text-sm font-medium', done && 'text-muted-foreground line-through decoration-muted-foreground/40')}>
                          {t(`setup.steps.${step}.title`)}
                          <span className="sr-only">{done ? ` — ${t('setup.doneLabel')}` : ''}</span>
                        </p>
                        {!done && <p className="text-xs text-muted-foreground">{t(`setup.steps.${step}.description`)}</p>}
                      </div>
                      {!done &&
                        (action.href ? (
                          <Button size="sm" variant={isNext ? 'default' : 'outline'} asChild>
                            <Link href={action.href}>{action.label}</Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant={isNext ? 'default' : 'outline'} onClick={() => (action.onClick ? action.onClick() : action.tab && onGo(action.tab))}>
                            {action.label}
                          </Button>
                        ))}
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          )}
        </Card>

        <div className={cn('grid grid-cols-2 gap-3 sm:gap-4', stats.length === 4 ? 'lg:grid-cols-4' : 'sm:grid-cols-3')}>
          {stats.map((s) => {
            const Icon = s.icon;
            const inner = (
              <Card className="h-full py-0 transition-colors hover:border-primary/40">
                <CardContent className="flex items-center gap-3 p-4">
                  <Icon className="h-5 w-5 text-muted-foreground" />
                  <span>
                    <span className="block text-xl font-bold tabular-nums">{s.value}</span>
                    <span className="block text-xs text-muted-foreground">{s.label}</span>
                  </span>
                </CardContent>
              </Card>
            );
            return 'href' in s && s.href ? (
              <Link key={s.key} href={s.href} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">{inner}</Link>
            ) : (
              <button key={s.key} type="button" onClick={() => onGo((s as { tab: CourseWorkspaceTab }).tab)} className="rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {inner}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-6">
        <Card className="gap-3">
          <CardHeader>
            <h2 className="text-base font-semibold leading-none tracking-tight">{t('upcoming.title')}</h2>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <div className="space-y-3 py-1">
                <p className="text-sm text-muted-foreground">{t('upcoming.none')}</p>
                <Button variant="outline" size="sm" onClick={() => onGo('calendar')}>
                  <CalendarClock className="mr-2 h-4 w-4" />
                  {t('upcoming.openCalendar')}
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {upcoming.map((u, i) => (
                  <li key={`${u.kind}-${i}`} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      {u.kind === 'assignment' ? <FileText className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{u.title}</span>
                      <span className="block text-xs text-muted-foreground">{t(`upcoming.kind.${u.kind}`)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(u.at, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="gap-3">
          <CardHeader>
            <h2 className="text-base font-semibold leading-none tracking-tight">{t('shortcuts.title')}</h2>
          </CardHeader>
          <CardContent className="space-y-1">
            <ShortcutLink href="/professor-agent" icon={Sparkles} label={t('shortcuts.testAssistant')} />
            <ShortcutLink href="/integrations?section=keys" icon={KeyRound} label={t('shortcuts.accessKeys')} />
            <ShortcutLink href="/integrations?section=moodle" icon={BookOpen} label={t('shortcuts.useInLms')} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ShortcutLink({ href, icon: Icon, label }: { href: string; icon: typeof Sparkles; label: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-md px-2 py-2 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
      <span className="flex-1">{label}</span>
      <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}
