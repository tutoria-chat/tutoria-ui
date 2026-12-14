'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { GraduationCap, Users } from 'lucide-react';
import { PageHeader, EmbeddedPage } from '@/components/layout/page-header';
import { SectionNav } from '@/components/layout/section-nav';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useAuth } from '@/components/auth/auth-provider';
import { StudentsSection } from '@/components/people/students-section';
import { TeamSection } from '@/components/people/team-section';

/** One "Pessoas" area: students and the institution's team (replaces /professors). */
function PeopleHub() {
  const t = useTranslations('peopleHub');
  const { user } = useAuth();
  const canSeeTeam = user?.role === 'super_admin' || (user?.permissions?.includes('staff:read') ?? false);
  const requested = useSearchParams().get('section');
  const section = requested === 'team' && canSeeTeam ? 'team' : 'students';

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('description')} />
      <SectionNav
        label={t('navLabel')}
        active={section}
        items={[
          { key: 'students', label: t('sections.students'), icon: GraduationCap },
          ...(canSeeTeam ? [{ key: 'team', label: t('sections.team'), icon: Users }] : []),
        ]}
      />
      <EmbeddedPage>
        {section === 'students' && <StudentsSection />}
        {section === 'team' && <TeamSection />}
      </EmbeddedPage>
    </div>
  );
}

export default function PeoplePage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="xl" className="text-primary" /></div>}>
      <PeopleHub />
    </Suspense>
  );
}
