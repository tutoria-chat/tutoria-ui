'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Plus,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useAuth } from '@/components/auth/auth-provider';
import { ClassicHome } from '@/components/dashboard/classic-home';
import { UsageSummary } from '@/components/home/usage-summary';
import { CorrectionRow } from '@/components/home/correction-row';
import { setupProgress } from '@/components/home/setup-steps';
import { formatWhen, timeOfDayGreeting } from '@/components/home/when';
import { isInstitutionAdmin } from '@/components/layout/sidebar';
import { useStaffHome } from '@/lib/hooks/use-staff-home';
import { useCanCreateCourse } from '@/lib/hooks/use-institution';
import { cn } from '@/lib/utils';
import type { StaffHomeCourse, StaffUpcomingItem } from '@/lib/types';

const UPCOMING_ICON: Record<StaffUpcomingItem['kind'], typeof FileText> = {
  assignment: FileText,
  exam_opens: ClipboardCheck,
  exam_closes: ClipboardCheck,
  event: CalendarClock,
};

/**
 * Home for staff: "what needs me today" (plan section 11). Corrections waiting,
 * disciplines that are not ready for students yet, and the next 14 days, with
 * each item one click away. Super admins keep the platform overview.
 */
export default function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === 'super_admin') return <ClassicHome />;
  return <StaffHomePage />;
}

function StaffHomePage() {
  const { user } = useAuth();
  const t = useTranslations('home');
  const locale = useLocale();
  const { data, loading, partial } = useStaffHome();
  const { canCreate } = useCanCreateCourse();
  const admin = isInstitutionAdmin(user);

  const courses = (data?.courses ?? []).filter((c) => !c.deactivatedAt);
  const notReady = courses.filter((c) => !setupProgress(c.setup).complete);
  const weekAhead = (data?.upcoming ?? []).filter((u) => new Date(u.at).getTime() - Date.now() < 7 * 86_400_000);
  const firstName = user?.firstName || user?.email?.split('@')[0] || '';
  const today = new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t(`greeting.${timeOfDayGreeting()}`, { name: firstName })}
          </h1>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate && (
            <Button asChild>
              <Link href="/courses/create">
                <Plus className="mr-2 h-4 w-4" />
                {t('actions.newCourse')}
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href="/professor-agent">
              <Sparkles className="mr-2 h-4 w-4" />
              {t('actions.assistant')}
            </Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <LoadingSpinner size="xl" className="text-primary" />
        </div>
      ) : (
        <>
          {/* What needs me */}
          <section aria-labelledby="needs-me" className="space-y-3">
            <h2 id="needs-me" className="sr-only">{t('needsMe')}</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <SummaryTile
                href="/corrections"
                icon={ClipboardCheck}
                value={data?.pendingReviewsTotal ?? 0}
                label={t('tiles.corrections')}
                hint={partial ? t('tiles.unavailable') : (data?.pendingReviewsTotal ?? 0) === 0 ? t('tiles.correctionsNone') : t('tiles.correctionsHint')}
                tone={(data?.pendingReviewsTotal ?? 0) > 0 ? 'attention' : 'calm'}
              />
              <SummaryTile
                href="#my-courses"
                icon={Wrench}
                value={partial ? '—' : notReady.length}
                label={t('tiles.setup')}
                hint={partial ? t('tiles.unavailable') : notReady.length === 0 ? t('tiles.setupNone') : t('tiles.setupHint')}
                tone={!partial && notReady.length > 0 ? 'attention' : 'calm'}
              />
              <SummaryTile
                href="#upcoming"
                icon={CalendarClock}
                value={partial ? '—' : weekAhead.length}
                label={t('tiles.week')}
                hint={partial ? t('tiles.unavailable') : weekAhead.length === 0 ? t('tiles.weekNone') : t('tiles.weekHint')}
                tone="calm"
              />
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-3">
            {/* My courses */}
            <section id="my-courses" aria-labelledby="my-courses-title" className="space-y-3 xl:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h2 id="my-courses-title" className="text-lg font-semibold">
                  {admin ? t('courses.titleAdmin') : t('courses.title')}
                </h2>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/courses">
                    {t('courses.seeAll')}
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
              {courses.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                    <BookOpen className="h-8 w-8 text-muted-foreground" />
                    <p className="font-medium">{t('courses.emptyTitle')}</p>
                    <p className="max-w-md text-sm text-muted-foreground">
                      {canCreate ? t('courses.emptyCanCreate') : t('courses.emptyAskManager')}
                    </p>
                    {canCreate && (
                      <Button asChild>
                        <Link href="/courses/create">
                          <Plus className="mr-2 h-4 w-4" />
                          {t('actions.newCourse')}
                        </Link>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {sortForHome(courses).slice(0, 8).map((c) => (
                    <CourseCard key={c.id} course={c} partial={partial} />
                  ))}
                </div>
              )}
            </section>

            {/* Corrections and next days */}
            <div className="space-y-6">
              <Card className="gap-3">
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <h2 className="text-base font-semibold leading-none tracking-tight">{t('corrections.title')}</h2>
                  <Link href="/corrections" className="text-sm text-primary hover:underline">
                    {t('corrections.open')}
                  </Link>
                </CardHeader>
                <CardContent>
                  {(data?.pendingReviews ?? []).length === 0 ? (
                    <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {t('corrections.none')}
                    </p>
                  ) : (
                    <ul className="divide-y">
                      {data!.pendingReviews.slice(0, 5).map((item) => (
                        <CorrectionRow key={`${item.kind}-${item.attemptId}-${item.appealId}`} item={item} compact />
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card id="upcoming" className="gap-3">
                <CardHeader>
                  <h2 className="text-base font-semibold leading-none tracking-tight">{t('upcoming.title')}</h2>
                </CardHeader>
                <CardContent>
                  {(data?.upcoming ?? []).length === 0 ? (
                    <p className="py-2 text-sm text-muted-foreground">{partial ? t('tiles.unavailable') : t('upcoming.none')}</p>
                  ) : (
                    <ul className="space-y-3">
                      {data!.upcoming.slice(0, 8).map((u, i) => {
                        const Icon = UPCOMING_ICON[u.kind] ?? CalendarClock;
                        const tab = u.kind === 'assignment' ? 'assignments' : u.kind === 'event' ? 'calendar' : 'provas';
                        return (
                          <li key={`${u.kind}-${u.courseId}-${i}`}>
                            <Link
                              href={`/courses/${u.courseId}?tab=${tab}${u.examId ? `&exam=${u.examId}` : ''}`}
                              className="group flex items-start gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                <Icon className="h-4 w-4" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium group-hover:text-primary">{u.title}</span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {t(`upcoming.kind.${u.kind}`)} · {u.courseName}
                                </span>
                              </span>
                              <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(u.at, locale)}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {admin && <UsageSummary />}
        </>
      )}
    </div>
  );
}

/** Courses that need attention first: pending corrections, then setup not finished, then by name. */
function sortForHome(courses: StaffHomeCourse[]) {
  return [...courses].sort((a, b) => {
    if ((b.pendingReviews > 0 ? 1 : 0) !== (a.pendingReviews > 0 ? 1 : 0)) return b.pendingReviews - a.pendingReviews;
    const pa = setupProgress(a.setup).complete ? 1 : 0;
    const pb = setupProgress(b.setup).complete ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name);
  });
}

function SummaryTile({
  href,
  icon: Icon,
  value,
  label,
  hint,
  tone,
}: {
  href: string;
  icon: typeof ClipboardCheck;
  value: number | string;
  label: string;
  hint: string;
  tone: 'attention' | 'calm';
}) {
  return (
    <Link href={href} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={cn('h-full py-0 transition-colors group-hover:border-primary/40', tone === 'attention' && 'border-primary/30 bg-primary/[0.03]')}>
        <CardContent className="flex items-center gap-4 p-5">
          <span
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg',
              tone === 'attention' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums">{value}</span>
              <span className="truncate text-sm font-medium">{label}</span>
            </span>
            <span className="block truncate text-xs text-muted-foreground">{hint}</span>
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

function CourseCard({ course, partial }: { course: StaffHomeCourse; partial: boolean }) {
  const t = useTranslations('home.courses');
  const tSteps = useTranslations('courseWorkspace.setup.steps');
  const locale = useLocale();
  const progress = setupProgress(course.setup);

  return (
    <Link href={`/courses/${course.id}`} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full py-0 transition-all group-hover:border-primary/40 group-hover:shadow-md">
        <CardContent className="flex h-full flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-semibold group-hover:text-primary">{course.name}</h3>
              <p className="truncate text-xs text-muted-foreground">
                {[course.code, t('students', { count: course.studentsCount }), t('modules', { count: course.modulesCount })]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            {course.pendingReviews > 0 && (
              <Badge className="shrink-0">{t('toReview', { count: course.pendingReviews })}</Badge>
            )}
          </div>

          {!partial && (
            progress.complete ? (
              <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {t('ready')}
              </p>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{t('setup', { done: progress.done, total: progress.total })}</span>
                  {progress.next && <span className="truncate text-muted-foreground">{t('next', { step: tSteps(`${progress.next}.short`) })}</span>}
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.done}
                  aria-label={t('setup', { done: progress.done, total: progress.total })}
                >
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                </div>
              </div>
            )
          )}

          <div className="mt-auto flex items-center gap-2 text-xs text-muted-foreground">
            {course.nextDeadline ? (
              <>
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {course.nextDeadline.title} · {formatWhen(course.nextDeadline.at, locale)}
                </span>
              </>
            ) : (
              <>
                <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                <span>{t('noDeadline')}</span>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
