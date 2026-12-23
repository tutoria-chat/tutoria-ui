'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Edit,
  Plus,
  Users,
  BookOpen,
  Building2,
  GraduationCap,
  Trash2,
  Shield,
  Mail,
  Phone,
  UserCircle,
  Globe,
  MapPin,
  FileText,
  Hash,
  Loader2,
  MoreHorizontal,
  Search,
  Settings2,
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutGrid,
  List,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/shared/data-table';
import { SectionNav } from '@/components/layout/section-nav';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Loading } from '@/components/ui/loading-spinner';
import { AdminOnly, SuperAdminOnly } from '@/components/auth/role-guard';
import { CourseCreationSetting } from '@/components/universities/course-creation-setting';
import { useAuth } from '@/components/auth/auth-provider';
import { useFetch } from '@/lib/hooks';
import type { UniversityWithCourses, Course, Professor, Major, TableColumn, BreadcrumbItem, PaginatedResponse } from '@/lib/types';
import { toast } from 'sonner';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Bot } from 'lucide-react';
import { UsageCard } from '@/components/pricing/usage-card';
import { PricingModeBadge } from '@/components/pricing/pricing-mode-badge';

export default function UniversityDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const universityId = params.id as string;
  const t = useTranslations('universities.detail');
  const tProf = useTranslations('professors.selectTypeDialog');
  const tCommon = useTranslations('common');
  const tTiers = useTranslations('universities.subscription');

  const searchParams = useSearchParams();
  const sectionParam = searchParams.get('section');
  const activeTab: 'courses' | 'professors' | 'institution' =
    sectionParam === 'professors' || sectionParam === 'institution' ? sectionParam : 'courses';
  const [showProfessorTypeDialog, setShowProfessorTypeDialog] = useState(false);

  // Search, pagination, and sorting state for courses
  const [courseSearchTerm, setCourseSearchTerm] = useState('');
  const [coursePage, setCoursePage] = useState(1);
  const courseLimit = 48;
  // Cards for a handful of disciplines, rows for big catalogs; remembered per browser.
  const [courseView, setCourseView] = useState<'grid' | 'list'>('grid');
  React.useEffect(() => {
    const saved = window.localStorage.getItem('tutoria_course_view');
    if (saved === 'grid' || saved === 'list') setCourseView(saved);
  }, []);
  const changeCourseView = (view: 'grid' | 'list') => {
    setCourseView(view);
    window.localStorage.setItem('tutoria_course_view', view);
  };

  // Search, pagination, and sorting state for professors
  const [professorSearchTerm, setProfessorSearchTerm] = useState('');
  const [professorPage, setProfessorPage] = useState(1);
  const [professorLimit, setProfessorLimit] = useState(10);
  const [professorSortColumn, setProfessorSortColumn] = useState<string | null>('firstName');
  const [professorSortDirection, setProfessorSortDirection] = useState<'asc' | 'desc' | null>('asc');

  // Confirm dialog
  const { confirm, dialog } = useConfirmDialog();

  // For professors, ensure they can only access their own university
  React.useEffect(() => {
    if (user && user.role !== 'super_admin' && user.universityId) {
      if (Number(universityId) !== user.universityId) {
        // Redirect to their own university if they try to access another
        window.location.href = `/universities/${user.universityId}`;
      }
    }
  }, [user, universityId]);

  // Fetch university details
  const { data: university, loading: universityLoading } = useFetch<UniversityWithCourses>(`/api/universities/${universityId}`);

  // Majors (degree programs / graduações) — managed locally so add/remove is instant
  const [majors, setMajors] = useState<Major[]>([]);
  const [newMajorName, setNewMajorName] = useState('');
  const [majorBusy, setMajorBusy] = useState(false);

  React.useEffect(() => {
    if (university?.majors) setMajors(university.majors);
  }, [university?.majors]);

  const handleAddMajor = async () => {
    const name = newMajorName.trim();
    if (!name || majorBusy) return;
    setMajorBusy(true);
    try {
      const { apiClient } = await import('@/lib/api');
      const created = await apiClient.createUniversityMajor(Number(universityId), name);
      setMajors(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setNewMajorName('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('majors.addError'));
    } finally {
      setMajorBusy(false);
    }
  };

  const handleDeleteMajor = (major: Major) => {
    confirm({
      title: t('majors.deleteConfirm', { name: major.name }),
      description: t('majors.deleteDescription'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          const { apiClient } = await import('@/lib/api');
          await apiClient.deleteUniversityMajor(Number(universityId), major.id);
          setMajors(prev => prev.filter(m => m.id !== major.id));
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('majors.deleteError'));
        }
      }
    });
  };

  const handleSeedMajors = async () => {
    if (majorBusy) return;
    setMajorBusy(true);
    try {
      const { apiClient } = await import('@/lib/api');
      const list = await apiClient.seedUniversityMajors(Number(universityId));
      setMajors(list);
      toast.success(t('majors.seedSuccess'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('majors.seedError'));
    } finally {
      setMajorBusy(false);
    }
  };

  // Build courses API URL with pagination params and filters
  // Backend now handles role-based filtering:
  // - Super admins: see all courses (no filter beyond universityId)
  // - Admin professors: see all courses in their university (universityId filter)
  // - Regular professors: see ONLY their assigned courses (professorId filter)
  const buildCoursesApiUrl = () => {
    let filters = `page=${coursePage}&size=${courseLimit}`;

    if (courseSearchTerm) {
      filters += `&search=${encodeURIComponent(courseSearchTerm)}`;
    }

    // Always filter by university when on university detail page
    filters += `&universityId=${universityId}`;

    // Regular professor (not admin) - backend filters by professorId
    if (user?.role === 'professor' && user.isAdmin === false && user.id) {
      filters += `&professorId=${user.id}`;
    }

    return `/api/courses/?${filters}`;
  };

  // Fetch courses with pagination
  const { data: coursesResponse, loading: coursesLoading } = useFetch<PaginatedResponse<Course>>(buildCoursesApiUrl());

  // Build professors API URL with pagination params and filters
  const buildProfessorsApiUrl = () => {
    let filters = `page=${professorPage}&size=${professorLimit}`;

    if (professorSearchTerm) {
      filters += `&search=${encodeURIComponent(professorSearchTerm)}`;
    }

    filters += `&universityId=${universityId}`;

    return `/api/professors/?${filters}`;
  };

  // Fetch professors ONLY for admin users (super admin or admin professor)
  // Regular professors get 403 Forbidden and don't need this data
  const isAdmin = user?.role === 'super_admin' || user?.role === 'manager' || user?.role === 'platform_coordinator' || user?.role === 'tutor' || (user?.role === 'professor' && user?.isAdmin);
  const professorsApiUrl = isAdmin ? buildProfessorsApiUrl() : null;
  const { data: professorsResponse, loading: professorsLoading } = useFetch<PaginatedResponse<Professor>>(
    professorsApiUrl
  );

  const courses = coursesResponse?.items || [];
  const totalCourses = coursesResponse?.total || 0;
  const professors = professorsResponse?.items || [];
  const totalProfessors = professorsResponse?.total || 0;

  const breadcrumbs: BreadcrumbItem[] = [
    { label: t('breadcrumb'), href: '/universities' },
    { label: university?.name || tCommon('loading'), isCurrentPage: true }
  ];

  const handleAddProfessor = () => {
    // If super admin, show dialog to choose type
    if (user?.role === 'super_admin') {
      setShowProfessorTypeDialog(true);
    } else {
      // If admin professor, go directly to create regular professor
      router.push(`/professors/create?universityId=${universityId}`);
    }
  };

  const handleSelectProfessorType = (type: 'regular' | 'admin') => {
    setShowProfessorTypeDialog(false);
    if (type === 'admin') {
      router.push(`/professors/create-admin?universityId=${universityId}`);
    } else {
      router.push(`/professors/create?universityId=${universityId}`);
    }
  };

  const professorColumns: TableColumn<Professor>[] = [
    {
      key: 'firstName',
      label: t('professorColumns.name'),
      sortable: true,
      render: (_, professor) => (
        <div className="flex items-center space-x-3">
          <div className="h-10 w-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
            <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <div className="font-medium">{professor.firstName} {professor.lastName}</div>
            <div className="text-sm text-muted-foreground">{professor.email}</div>
          </div>
        </div>
      )
    },
    {
      key: 'isAdmin',
      label: t('professorColumns.type'),
      render: (value) => (
        <Badge variant={value ? "default" : "secondary"}>
          {value ? t('professorColumns.admin') : t('professorColumns.professor')}
        </Badge>
      )
    },
    {
      key: 'coursesCount',
      label: t('professorColumns.courses'),
      render: (value) => (
        <span className="text-sm">{t('professorColumns.coursesCount', { count: value || 0 })}</span>
      )
    },
    {
      key: 'actions',
      label: t('professorColumns.actions'),
      width: '80px',
      render: (_, professor) => (
        <div className="flex items-center space-x-1">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/professors/${professor.id}/edit?returnUrl=${encodeURIComponent(`/universities/${universityId}`)}`}>
              <Edit className="h-4 w-4 text-blue-600" />
            </Link>
          </Button>
        </div>
      )
    }
  ];

  const handleDeleteCourse = async (id: number) => {
    confirm({
      title: t('deleteConfirm'),
      description: t('deleteConfirm'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          const { apiClient } = await import('@/lib/api');
          await apiClient.deleteCourse(id);
          window.location.reload();
        } catch (error) {
          console.error('Erro ao deletar disciplina:', error);
          toast.error(t('deleteError'));
        }
      }
    });
  };

  const handleProfessorSortChange = (column: string) => {
    if (professorSortColumn === column) {
      setProfessorSortDirection(professorSortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setProfessorSortColumn(column);
      setProfessorSortDirection('asc');
    }
  };

  if (universityLoading) {
    return <Loading />;
  }

  if (!university) {
    return <div>{t('notFound')}</div>;
  }

  const isSuperAdmin = user?.role === 'super_admin';
  const tierLabel =
    university.subscriptionTier === 1 ? tTiers('tierStarter') :
    university.subscriptionTier === 2 ? tTiers('tierProfessional') :
    tTiers('tierBusiness');
  const coursesFrom = totalCourses === 0 ? 0 : (coursePage - 1) * courseLimit + 1;
  const coursesTo = Math.min(coursePage * courseLimit, totalCourses);
  const lastCoursePage = Math.max(1, Math.ceil(totalCourses / courseLimit));

  const sectionItems = [
    { key: 'courses', value: 'courses', label: t('tabs.courses'), icon: BookOpen, badge: university.coursesCount ?? undefined },
    ...(isAdmin
      ? [
          { key: 'professors', value: 'professors', label: t('tabs.professors'), icon: Users, badge: university.professorsCount ?? undefined },
          { key: 'institution', value: 'institution', label: t('tabs.institution'), icon: Settings2 },
        ]
      : []),
  ];

  const addressLines = [
    [university.street, university.streetNumber].filter(Boolean).join(', ') + (university.complement ? ` - ${university.complement}` : ''),
    university.neighborhood,
    [university.city, university.state].filter(Boolean).join(' - ') + (university.postalCode ? `, ${university.postalCode}` : ''),
    university.country && university.country !== 'Brazil' ? university.country : '',
  ].filter((line) => line && line.trim());

  const infoItems: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }[] = [
    { icon: Building2, label: t('info.code'), value: university.code },
    { icon: Hash, label: t('info.id'), value: <span className="font-mono">{university.id}</span> },
    ...(university.contactPerson ? [{ icon: UserCircle, label: t('info.contactPerson'), value: university.contactPerson }] : []),
    ...(university.contactEmail ? [{ icon: Mail, label: t('info.contactEmail'), value: <a href={`mailto:${university.contactEmail}`} className="text-primary hover:underline">{university.contactEmail}</a> }] : []),
    ...(university.contactPhone ? [{ icon: Phone, label: t('info.contactPhone'), value: <a href={`tel:${university.contactPhone}`} className="text-primary hover:underline">{university.contactPhone}</a> }] : []),
    ...(university.website ? [{ icon: Globe, label: t('info.website'), value: <a href={university.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{university.website}</a> }] : []),
    ...(addressLines.length ? [{ icon: MapPin, label: t('info.address'), value: addressLines.map((line) => <span key={line} className="block">{line}</span>) }] : []),
    ...(university.taxId ? [{ icon: FileText, label: t('info.taxId'), value: university.taxId }] : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={university.name}
        description={university.description || university.code}
        breadcrumbs={breadcrumbs}
        actions={
          <>
            {user?.role === 'professor' && !user?.isAdmin && (
              <Button variant="outline" size="sm" asChild>
                <Link href="/professor-agent">
                  <Bot className="mr-2 h-4 w-4" />
                  {t('myAIAgent')}
                </Link>
              </Button>
            )}
            <SuperAdminOnly>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/universities/${universityId}/edit`}>
                  <Edit className="mr-2 h-4 w-4" />
                  {t('edit')}
                </Link>
              </Button>
            </SuperAdminOnly>
          </>
        }
      />

      {/* One compact strip instead of five stat cards */}
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card/40 px-4 py-2.5 text-sm">
        <div className="flex items-baseline gap-2">
          <dt className="text-muted-foreground">{t('stats.courses')}</dt>
          <dd className="font-semibold tabular-nums">{university.coursesCount ?? 0}</dd>
        </div>
        {isAdmin && (
          <>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{t('stats.professors')}</dt>
              <dd className="font-semibold tabular-nums">{university.professorsCount ?? 0}</dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{t('stats.students')}</dt>
              <dd className="font-semibold tabular-nums">
                {(university.studentsCount ?? 0).toLocaleString()}
                {university.maxStudents ? <span className="font-normal text-muted-foreground"> / {university.maxStudents.toLocaleString()}</span> : null}
              </dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{t('stats.subscription')}</dt>
              <dd className="font-semibold">{tierLabel}</dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{t('stats.pricingMode')}</dt>
              <dd><PricingModeBadge mode={university.pricingMode} hasContract={university.hasContract} /></dd>
            </div>
          </>
        )}
        <div className="flex items-baseline gap-2">
          <dt className="text-muted-foreground">{t('stats.code')}</dt>
          <dd className="font-mono font-semibold">{university.code}</dd>
        </div>
      </dl>

      <SectionNav items={sectionItems} active={activeTab} param="section" label={t('tabs.label')} />

      {activeTab === 'courses' && (
        <section aria-label={t('tabs.courses')} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative basis-full sm:basis-auto sm:min-w-[12rem] sm:flex-1 sm:max-w-sm">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={courseSearchTerm}
                onChange={(e) => { setCourseSearchTerm(e.target.value); setCoursePage(1); }}
                placeholder={t('coursesTab.searchPlaceholder')}
                aria-label={t('coursesTab.searchPlaceholder')}
                className="h-9 pl-8"
              />
            </div>
            <span className="text-sm text-muted-foreground tabular-nums">
              {t('coursesTab.showing', { from: coursesFrom, to: coursesTo, total: totalCourses })}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <div role="group" aria-label={t('coursesTab.viewLabel')} className="flex rounded-md border p-0.5">
                {(['grid', 'list'] as const).map((view) => {
                  const Icon = view === 'grid' ? LayoutGrid : List;
                  return (
                    <button
                      key={view}
                      type="button"
                      onClick={() => changeCourseView(view)}
                      aria-pressed={courseView === view}
                      aria-label={t(`coursesTab.view.${view}`)}
                      title={t(`coursesTab.view.${view}`)}
                      className={cn(
                        'rounded px-1.5 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        courseView === view && 'bg-muted text-foreground',
                      )}
                    >
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
              {lastCoursePage > 1 && (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" disabled={coursePage <= 1} onClick={() => setCoursePage(coursePage - 1)} aria-label={tCommon('pagination.previousPage')}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" disabled={coursePage >= lastCoursePage} onClick={() => setCoursePage(coursePage + 1)} aria-label={tCommon('pagination.nextPage')}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <AdminOnly>
                <Button size="sm" asChild>
                  <Link href={`/courses/create?universityId=${universityId}`}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    {t('coursesTab.newCourse')}
                  </Link>
                </Button>
              </AdminOnly>
            </div>
          </div>

          {coursesLoading && courses.length === 0 ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : courses.length === 0 ? (
            <div className="rounded-lg border border-dashed px-6 py-12 text-center">
              <BookOpen aria-hidden="true" className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {courseSearchTerm ? t('coursesTab.noResults') : t('coursesTab.emptyMessage')}
              </p>
            </div>
          ) : (
            <ul
              className={cn(
                courseView === 'grid'
                  ? 'grid gap-3 grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]'
                  : 'divide-y rounded-lg border bg-card',
                coursesLoading && 'opacity-60',
              )}
            >
              {courses.map((course) => {
                const modules = course.modulesCount ?? 0;
                return (
                  <li key={course.id} className="group relative">
                    <Link
                      href={`/courses/${course.id}`}
                      className={cn(
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        courseView === 'grid'
                          ? 'flex h-full flex-col gap-3 rounded-lg border bg-card p-3.5 transition-colors hover:border-primary/60 hover:bg-primary/5'
                          : 'flex flex-col gap-1 px-3 py-2 pr-11 hover:bg-primary/5 sm:flex-row sm:items-center sm:gap-4',
                        course.deactivatedAt && 'opacity-60',
                      )}
                    >
                      <div className={cn('flex min-w-0 items-start gap-3', courseView === 'grid' ? 'pr-7' : 'sm:flex-1 sm:items-center')}>
                        <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary', courseView === 'grid' ? 'h-9 w-9' : 'h-7 w-7')}>
                          <BookOpen className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="line-clamp-2 font-medium leading-snug">{course.name}</p>
                          {course.code && <p className="truncate font-mono text-xs text-muted-foreground">{course.code}</p>}
                        </div>
                      </div>
                      <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground', courseView === 'grid' ? 'mt-auto' : 'pl-10 sm:shrink-0 sm:pl-0')}>
                        <span className={cn('inline-flex items-center gap-1', modules === 0 && 'text-amber-500')}>
                          <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                          {modules === 0 ? t('coursesTab.noModules') : t('courseColumns.modulesCount', { count: modules })}
                        </span>
                        {isAdmin && (
                          <span className="inline-flex items-center gap-1">
                            <Users aria-hidden="true" className="h-3.5 w-3.5" />
                            {t('courseColumns.professorsCount', { count: course.professorsCount ?? 0 })}
                          </span>
                        )}
                        {typeof course.studentsCount === 'number' && (
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" />
                            {t('coursesTab.studentsCount', { count: course.studentsCount })}
                          </span>
                        )}
                        {course.deactivatedAt && <Badge variant="outline" className="text-[0.7rem]">{t('coursesTab.inactive')}</Badge>}
                      </div>
                    </Link>
                    <AdminOnly>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className={cn('absolute right-1.5 h-7 w-7 p-0 opacity-70 hover:opacity-100', courseView === 'grid' ? 'top-1.5' : 'top-1/2 -translate-y-1/2')}
                            aria-label={t('coursesTab.actionsFor', { name: course.name })}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link href={`/courses/${course.id}/edit`}>
                              <Edit className="mr-2 h-4 w-4" />
                              {tCommon('buttons.edit')}
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => handleDeleteCourse(course.id)}>
                            <Trash2 className="mr-2 h-4 w-4" />
                            {tCommon('buttons.delete')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </AdminOnly>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Professors - admin only */}
      <AdminOnly>
        {activeTab === 'professors' && (
          <section aria-label={t('tabs.professors')} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{t('professorsTab.description')}</p>
              <Button size="sm" onClick={handleAddProfessor}>
                <Plus className="mr-1.5 h-4 w-4" />
                {t('professorsTab.newProfessor')}
              </Button>
            </div>
            <DataTable
              data={professors}
              columns={professorColumns}
              loading={professorsLoading}
              search={{
                value: professorSearchTerm,
                placeholder: t('professorsTab.searchPlaceholder'),
                onSearchChange: setProfessorSearchTerm
              }}
              pagination={{
                page: professorPage,
                limit: professorLimit,
                total: totalProfessors,
                onPageChange: setProfessorPage,
                onLimitChange: setProfessorLimit
              }}
              sorting={{
                column: professorSortColumn,
                direction: professorSortDirection,
                onSortChange: handleProfessorSortChange
              }}
              emptyMessage={t('professorsTab.emptyMessage')}
            />
          </section>
        )}
      </AdminOnly>

      {/* Institution: details + settings, out of the way of the disciplines */}
      <AdminOnly>
        {activeTab === 'institution' && (
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {isSuperAdmin && <UsageCard universityId={university.id} />}
            {isSuperAdmin && (
              <section aria-labelledby="institution-info-title" className="rounded-lg border bg-card p-4">
                <h2 id="institution-info-title" className="mb-3 text-base font-semibold">{t('info.title')}</h2>
                <dl className="grid gap-x-6 gap-y-3 grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]">
                  {infoItems.map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex min-w-0 items-start gap-2.5">
                      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="break-words text-sm">{value}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <div className="space-y-4">
              <CourseCreationSetting
                universityId={Number(universityId)}
                initial={!!(university as { allowProfessorCourseCreation?: boolean } | null)?.allowProfessorCourseCreation}
              />

              <section aria-labelledby="majors-title" className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 id="majors-title" className="flex items-center gap-2 text-base font-semibold">
                      <GraduationCap aria-hidden="true" className="h-4 w-4" />
                      {t('majors.title')}
                    </h2>
                    <p className="text-sm text-muted-foreground">{t('majors.description')}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleSeedMajors} disabled={majorBusy}>
                    {majorBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    <span className="ml-1">{t('majors.addDefaults')}</span>
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={newMajorName}
                    onChange={(e) => setNewMajorName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddMajor(); } }}
                    placeholder={t('majors.placeholder')}
                    aria-label={t('majors.placeholder')}
                    disabled={majorBusy}
                    className="h-9"
                  />
                  <Button size="sm" onClick={handleAddMajor} disabled={majorBusy || !newMajorName.trim()}>
                    {t('majors.add')}
                  </Button>
                </div>
                {majors.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('majors.empty')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {majors.map((major) => (
                      <Badge key={major.id} variant="secondary" className="flex items-center gap-1 py-0.5 pl-2.5 pr-1">
                        <span>{major.name}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMajor(major)}
                          className="rounded-full p-0.5 transition-colors hover:bg-destructive/20 hover:text-destructive"
                          aria-label={t('majors.deleteAria', { name: major.name })}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </AdminOnly>

      {/* Professor Type Selection Dialog */}
      <Dialog open={showProfessorTypeDialog} onOpenChange={setShowProfessorTypeDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{tProf('title')}</DialogTitle>
            <DialogDescription>
              {tProf('description')}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-4">
            <Button
              variant="outline"
              className="h-auto flex items-start justify-start p-4 hover:bg-blue-50 hover:border-blue-500 dark:hover:bg-blue-950"
              onClick={() => handleSelectProfessorType('regular')}
            >
              <div className="h-12 w-12 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center flex-shrink-0">
                <Users className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="ml-4 text-left flex-1">
                <div className="font-semibold text-base mb-1">{tProf('regularProfessor')}</div>
                <p className="text-sm text-muted-foreground">
                  {tProf('regularDescription')}
                </p>
              </div>
            </Button>

            <Button
              variant="outline"
              className="h-auto flex items-start justify-start p-4 hover:bg-purple-50 hover:border-purple-500 dark:hover:bg-purple-950"
              onClick={() => handleSelectProfessorType('admin')}
            >
              <div className="h-12 w-12 rounded-full bg-purple-100 dark:bg-purple-900 flex items-center justify-center flex-shrink-0">
                <Shield className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
              <div className="ml-4 text-left flex-1">
                <div className="font-semibold text-base mb-1">{tProf('adminProfessor')}</div>
                <p className="text-sm text-muted-foreground">
                  {tProf('adminDescription')}
                </p>
              </div>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {dialog}
    </div>
  );
}
