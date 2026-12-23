'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Home,
  Building2,
  BookOpen,
  Users,
  GraduationCap,
  BarChart3,
  Shield,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Bot,
  CreditCard,
  Receipt,
  Library,
  LifeBuoy,
  CalendarRange,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Sparkles,
  UserCog,
  Settings2, Calculator } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useAuth } from '@/components/auth/auth-provider';
import type { User } from '@/lib/types';
import { FEATURE_FLAGS } from '@/lib/constants';
import { useStaffHome } from '@/lib/hooks/use-staff-home';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  /** Extra paths that also mark this item active (old routes that now live inside it). */
  alsoActive?: string[];
}

interface NavSection {
  key: string;
  title?: string;
  items: NavItem[];
}

const MAX_SIDEBAR_COURSES = 8;
const COURSES_OPEN_KEY = 'tutoria_sidebar_courses_open';

function has(user: User, code: string) {
  return user.permissions?.includes(code) ?? false;
}

/** Staff who run the institution (not only their own courses). */
export function isInstitutionAdmin(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'manager' || user.role === 'platform_coordinator' || user.role === 'tutor') return true;
  return user.role === 'professor' && has(user, 'staff:create');
}

/**
 * Navigation follows the person's job, not the feature list (plan section 11):
 * teaching first (my disciplines, corrections, students), then the institution
 * (people, integrations, reports, settings), then resources, and the platform
 * section for super admins.
 */
export function buildNavSections(user: User, t: (key: string, values?: Record<string, string | number>) => string, pendingReviews: number): NavSection[] {
  const superAdmin = user.role === 'super_admin';
  const admin = isInstitutionAdmin(user);
  const sections: NavSection[] = [];

  sections.push({ key: 'home', items: [{ key: 'home', label: t('home'), href: '/dashboard', icon: Home }] });

  if (!superAdmin) {
    const teaching: NavItem[] = [];
    if (has(user, 'courses:read')) {
      teaching.push({
        key: 'courses',
        label: admin ? t('courses') : t('myCourses'),
        href: '/courses',
        icon: BookOpen,
        alsoActive: ['/courses/', '/modules'],
      });
    }
    teaching.push({ key: 'corrections', label: t('corrections'), href: '/corrections', icon: ClipboardCheck, badge: pendingReviews });
    if (!admin && has(user, 'students:read')) {
      teaching.push({ key: 'students', label: t('students'), href: '/students', icon: GraduationCap });
    }
    if (has(user, 'students:read')) {
      teaching.push({ key: 'assistant', label: t('myAgent'), href: '/professor-agent', icon: Sparkles });
    }
    sections.push({ key: 'teaching', title: t('sections.teaching'), items: teaching });

    const institution: NavItem[] = [];
    if (has(user, 'staff:read')) {
      institution.push({ key: 'people', label: t('people'), href: '/people', icon: Users, alsoActive: ['/professors', '/students'] });
    }
    if (has(user, 'tokens:read')) {
      institution.push({ key: 'integrations', label: t('integrations'), href: '/integrations', icon: Plug, alsoActive: ['/tokens', '/ava'] });
    }
    if (has(user, 'analytics:read') || user.role === 'professor') {
      institution.push({ key: 'reports', label: t('reports'), href: '/analytics', icon: BarChart3 });
    }
    if (admin && user.universityId) {
      institution.push({ key: 'institution', label: t('institutionSettings'), href: `/universities/${user.universityId}`, icon: Settings2 });
    }
    if (has(user, 'subscription:manage')) {
      institution.push({ key: 'subscription', label: t('subscription'), href: '/subscription', icon: CreditCard });
    }
    if (admin && has(user, 'analytics:read')) {
      institution.push({ key: 'audit', label: t('auditLogs'), href: '/audit-logs', icon: ClipboardList });
    }
    if (admin) {
      institution.push({ key: 'semesters', label: t('semesters'), href: '/semesters', icon: CalendarRange });
    }
    if (institution.length) sections.push({ key: 'institution', title: t('sections.institution'), items: institution });
  }

  if (superAdmin) {
    sections.push({
      key: 'platform',
      title: t('sections.platform'),
      items: [
        { key: 'universities', label: t('universities'), href: '/universities', icon: Building2, alsoActive: ['/courses', '/modules'] },
        { key: 'users', label: t('users'), href: '/users', icon: UserCog },
        // Super admins set up Moodle, LTI and keys for any institution (each section has an institution picker).
        { key: 'integrations', label: t('integrations'), href: '/integrations', icon: Plug, alsoActive: ['/tokens', '/ava'] },
        { key: 'reports', label: t('reports'), href: '/analytics', icon: BarChart3 },
        { key: 'models', label: t('aiModels'), href: '/models', icon: Bot },
        { key: 'plans', label: t('plans'), href: '/admin/plans', icon: Receipt },
        { key: 'subscriptions', label: t('subscriptions'), href: '/admin/subscriptions', icon: CreditCard },
        { key: 'calculator', label: t('calculator'), href: '/admin/calculator', icon: Calculator },
        { key: 'permissions', label: t('permissions'), href: '/admin/permissions', icon: Shield },
        { key: 'audit', label: t('auditLogs'), href: '/audit-logs', icon: ClipboardList },
        { key: 'superAdmins', label: t('superAdmins'), href: '/admin/super-admins', icon: Shield },
        { key: 'semesters', label: t('semesters'), href: '/semesters', icon: CalendarRange },
      ],
    });
  }

  const resources: NavItem[] = [];
  if (superAdmin || has(user, 'courses:read')) {
    resources.push({ key: 'enem', label: t('enemBank'), href: '/enem', icon: Library });
  }
  if (FEATURE_FLAGS.TUTORIALS_ENABLED && has(user, 'courses:read')) {
    resources.push({ key: 'tutorials', label: t('tutorials'), href: '/tutorials', icon: BookOpen });
  }
  resources.push({ key: 'help', label: t('help'), href: '/user-guide', icon: LifeBuoy });
  sections.push({ key: 'resources', title: t('sections.resources'), items: resources });

  return sections;
}

export function Sidebar({ isOpen = true, onClose, isCollapsed = false, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const t = useTranslations('sidebar');
  const tCommon = useTranslations('common');
  const home = useStaffHome();
  const [coursesOpen, setCoursesOpen] = useState(true);

  // Collapse mode only applies on desktop (lg = 1024px); mobile always shows the full menu.
  const [isLgScreen, setIsLgScreen] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    setIsLgScreen(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsLgScreen(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  useEffect(() => {
    setCoursesOpen(localStorage.getItem(COURSES_OPEN_KEY) !== 'false');
  }, []);
  const collapsed = isCollapsed && isLgScreen;

  if (!user) return null;

  const pending = home.data?.pendingReviewsTotal ?? 0;
  const sections = buildNavSections(user, (key, values) => t(key as Parameters<typeof t>[0], values), pending);
  const myCourses = (home.data?.courses ?? []).filter((c) => !c.deactivatedAt);
  const visibleCourses = myCourses.slice(0, MAX_SIDEBAR_COURSES);

  const isActive = (item: NavItem) => {
    if (item.href === '/dashboard') return pathname === '/dashboard';
    if (pathname === item.href || pathname.startsWith(item.href + '/')) return true;
    return (item.alsoActive ?? []).some((p) => pathname.startsWith(p));
  };
  // A more specific item wins (e.g. "Alunos" over "Pessoas" when both could match).
  const activeKey = (() => {
    const all = sections.flatMap((s) => s.items);
    const exact = all.find((i) => i.href !== '/dashboard' && (pathname === i.href || pathname.startsWith(i.href + '/')));
    if (exact) return exact.key;
    if (pathname === '/dashboard') return 'home';
    return all.find(isActive)?.key;
  })();

  const handleItemClick = () => onClose?.();

  const toggleCourses = () => {
    setCoursesOpen((prev) => {
      localStorage.setItem(COURSES_OPEN_KEY, String(!prev));
      return !prev;
    });
  };

  const renderItem = (item: NavItem) => {
    const active = activeKey === item.key;
    const Icon = item.icon;
    const showCourses = item.key === 'courses' && !collapsed && visibleCourses.length > 0;
    const link = (
      <Link
        href={item.href}
        onClick={handleItemClick}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'group flex h-9 items-center rounded-lg text-sm transition-colors outline-none',
          'focus-visible:ring-2 focus-visible:ring-ring',
          collapsed ? 'justify-center px-0' : 'gap-3 px-3',
          active
            ? 'bg-primary/10 font-semibold text-primary'
            : 'text-foreground/80 hover:bg-accent hover:text-foreground',
        )}
      >
        <span className="relative shrink-0">
          <Icon className={cn('h-[18px] w-[18px]', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
          {collapsed && !!item.badge && (
            <span className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-sidebar" />
          )}
        </span>
        {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
        {!collapsed && !!item.badge && (
          <span
            className="ml-auto min-w-6 rounded-full bg-primary px-1.5 py-0.5 text-center text-xs font-semibold leading-4 text-primary-foreground"
            aria-label={t('pendingCount', { count: item.badge })}
          >
            {item.badge > 99 ? '99+' : item.badge}
          </span>
        )}
      </Link>
    );

    return (
      <li key={item.key}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">
              {item.label}
              {!!item.badge && ` (${item.badge})`}
            </TooltipContent>
          </Tooltip>
        ) : showCourses ? (
          <div className="flex items-center">
            <div className="min-w-0 flex-1">{link}</div>
            <button
              type="button"
              onClick={toggleCourses}
              aria-expanded={coursesOpen}
              aria-label={coursesOpen ? t('hideCourses') : t('showCourses')}
              className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {coursesOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          </div>
        ) : (
          link
        )}

        {showCourses && coursesOpen && (
          <ul className="mb-1 ml-[22px] mt-1 space-y-0.5 border-l border-border/70 pl-2" aria-label={t('myCoursesList')}>
            {visibleCourses.map((c) => {
              const courseActive = pathname === `/courses/${c.id}` || pathname.startsWith(`/courses/${c.id}/`);
              return (
                <li key={c.id}>
                  <Link
                    href={`/courses/${c.id}`}
                    onClick={handleItemClick}
                    aria-current={courseActive ? 'page' : undefined}
                    className={cn(
                      'flex h-8 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      courseActive ? 'bg-primary/5 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                    title={c.name}
                  >
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {c.pendingReviews > 0 && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label={t('pendingCount', { count: c.pendingReviews })} />
                    )}
                  </Link>
                </li>
              );
            })}
            {myCourses.length > MAX_SIDEBAR_COURSES && (
              <li>
                <Link
                  href="/courses"
                  onClick={handleItemClick}
                  className="flex h-8 items-center rounded-md px-2 text-sm text-primary hover:underline"
                >
                  {t('seeAllCourses', { count: myCourses.length })}
                </Link>
              </li>
            )}
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      {isOpen && <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden" onClick={onClose} />}

      <div
        className={cn(
          'fixed z-[60] flex flex-col overflow-hidden bg-sidebar transition-all duration-300 ease-in-out',
          'border-r border-sidebar-border lg:border lg:border-sidebar-border',
          'lg:bottom-3 lg:left-3 lg:top-3 lg:rounded-2xl lg:shadow-xl',
          'dark:ring-1 dark:ring-white/[0.06] dark:lg:shadow-[0_0_40px_rgba(0,0,0,0.5)]',
          collapsed ? 'lg:w-[4.5rem]' : 'lg:w-64',
          'bottom-0 left-0 top-0 w-72 rounded-none shadow-2xl',
          'lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="relative flex h-full flex-col overflow-hidden">
          <div className={cn('flex h-16 shrink-0 items-center', collapsed ? 'justify-center px-2' : 'px-5')}>
            <Link href="/dashboard" className="flex items-center overflow-hidden" onClick={handleItemClick}>
              {collapsed ? (
                <Image src="/favicon.svg" alt="Tutoria" width={32} height={32} priority unoptimized className="h-8 w-8 object-contain" />
              ) : (
                <Image
                  src="/Color_01.png"
                  alt="Tutoria"
                  width={160}
                  height={58}
                  priority
                  quality={100}
                  sizes="160px"
                  className="h-10 w-auto max-w-full object-contain"
                />
              )}
            </Link>
          </div>

          <nav aria-label={tCommon('mainNavigation')} className="flex-1 overflow-y-auto overflow-x-hidden pb-4 pt-1">
            {sections.map((section) => (
              <div key={section.key} className={cn('mt-3 first:mt-0', collapsed ? 'px-2' : 'px-3')}>
                {section.title && !collapsed && (
                  <h2 className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {section.title}
                  </h2>
                )}
                {section.title && collapsed && <div className="mx-2 mb-2 h-px bg-border" aria-hidden />}
                <ul className="space-y-0.5">{section.items.map(renderItem)}</ul>
              </div>
            ))}
          </nav>

          <div className={cn('shrink-0 border-t border-border/60 p-2', collapsed && 'flex justify-center')}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onToggleCollapse}
                  className={cn(
                    'hidden rounded-lg text-muted-foreground hover:text-foreground lg:flex',
                    collapsed ? 'w-full justify-center px-0' : 'w-full justify-start',
                  )}
                >
                  {collapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <>
                      <PanelLeftClose className="mr-2 h-4 w-4" />
                      <span className="text-sm">{t('collapse')}</span>
                    </>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">{collapsed ? t('expand') : t('collapse')}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    </>
  );
}
