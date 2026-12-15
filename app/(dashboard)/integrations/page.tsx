'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowRight, Blocks, Building, KeyRound, LayoutGrid, Link2, Send, Workflow } from 'lucide-react';
import { PageHeader, EmbeddedPage } from '@/components/layout/page-header';
import { SectionNav } from '@/components/layout/section-nav';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useAuth } from '@/components/auth/auth-provider';
import { AccessKeysSection } from '@/components/integrations/access-keys-section';
import { LtiSection } from '@/components/integrations/lti-section';
import { MoodleSection } from '@/components/integrations/moodle-section';
import { GradePushCard } from '@/components/integrations/grade-push-card';

const SECTIONS = ['overview', 'moodle', 'lti', 'keys', 'grades'] as const;
type Section = (typeof SECTIONS)[number];

/**
 * One place that explains and configures every way Tutoria connects to the
 * institution (plan section 11): Moodle plugins, LTI 1.3, access keys for links
 * and embeds, grades sent to the academic system. The old /ava, /tokens and
 * /integrations entries redirect here.
 */
function IntegrationsHub() {
  const t = useTranslations('integrationsHub');
  const { user } = useAuth();
  const requested = useSearchParams().get('section');
  const section: Section = (SECTIONS as readonly string[]).includes(requested ?? '') ? (requested as Section) : 'overview';
  const isAdmin = user?.role !== 'professor' || (user?.permissions?.includes('staff:create') ?? false);

  const cards: { key: Section; icon: typeof Blocks; adminOnly?: boolean }[] = [
    { key: 'moodle', icon: Blocks },
    { key: 'lti', icon: Workflow },
    { key: 'keys', icon: KeyRound },
    { key: 'grades', icon: Send, adminOnly: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('description')} />

      <SectionNav
        label={t('navLabel')}
        active={section}
        items={[
          { key: 'overview', label: t('sections.overview'), icon: LayoutGrid },
          { key: 'moodle', label: t('sections.moodle'), icon: Blocks },
          { key: 'lti', label: t('sections.lti'), icon: Workflow },
          { key: 'keys', label: t('sections.keys'), icon: KeyRound },
          ...(isAdmin ? [{ key: 'grades', label: t('sections.grades'), icon: Send }] : []),
        ]}
      />

      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {cards
              .filter((c) => !c.adminOnly || isAdmin)
              .map(({ key, icon: Icon }) => (
                <Link
                  key={key}
                  href={`/integrations?section=${key}`}
                  className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Card className="h-full py-0 transition-colors group-hover:border-primary/50 group-hover:bg-accent/30">
                    <CardContent className="flex h-full gap-4 p-5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <h2 className="font-semibold">{t(`cards.${key}.title`)}</h2>
                        </div>
                        <p className="text-sm text-muted-foreground">{t(`cards.${key}.description`)}</p>
                        <p className="text-xs text-muted-foreground">{t(`cards.${key}.when`)}</p>
                      </div>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </CardContent>
                  </Card>
                </Link>
              ))}
            <Card className="h-full border-dashed py-0">
              <CardContent className="flex h-full gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Building className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold">{t('cards.erp.title')}</h2>
                    <Badge variant="secondary">{t('soon')}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{t('cards.erp.description')}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="bg-muted/30 py-0">
            <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <Link2 className="h-4 w-4 text-muted-foreground" />
              <span className="text-muted-foreground">{t('whichOne')}</span>
            </CardContent>
          </Card>
        </div>
      )}

      <EmbeddedPage>
        {section === 'moodle' && <MoodleSection />}
        {section === 'lti' && <LtiSection />}
        {section === 'keys' && <AccessKeysSection />}
        {section === 'grades' && isAdmin && <GradePushCard />}
      </EmbeddedPage>
    </div>
  );
}

export default function IntegrationsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="xl" className="text-primary" /></div>}>
      <IntegrationsHub />
    </Suspense>
  );
}
