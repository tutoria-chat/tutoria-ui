'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';

/**
 * Modules now live inside their discipline (Conteúdo). Old addresses — /modules/{id}, which the
 * Moodle plugin and e-mails link to, and /modules/{id}/edit — land on the course with that
 * module open.
 */
export function ModuleRedirect({ moduleId, panel }: { moduleId: number; panel?: 'assistant' | 'access' | 'general' }) {
  const router = useRouter();
  const t = useTranslations('modules.detail');
  const tCommon = useTranslations('common');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    apiClient
      .getModule(moduleId)
      .then((m) => {
        if (!alive) return;
        const params = new URLSearchParams({ tab: 'modules' });
        if (panel) {
          params.set('module', String(moduleId));
          params.set('panel', panel);
        } else {
          params.set('focus', String(moduleId));
        }
        router.replace(`/courses/${m.courseId}?${params.toString()}`);
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [moduleId, panel, router]);

  if (failed) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-4">
        <p className="text-destructive">{t('notFound')}</p>
        <Button onClick={() => router.push('/courses')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {tCommon('buttons.back')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <LoadingSpinner size="xl" className="text-primary" />
    </div>
  );
}
