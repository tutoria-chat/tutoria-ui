'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ExamStatus } from '@/lib/types';

const STATUS_CLASSES: Record<ExamStatus, string> = {
  hidden: 'bg-muted text-muted-foreground border-transparent',
  upcoming: 'bg-amber-100 text-amber-900 border-transparent dark:bg-amber-950/40 dark:text-amber-200',
  open: 'bg-emerald-100 text-emerald-900 border-transparent dark:bg-emerald-950/40 dark:text-emerald-200',
  closed: 'bg-slate-200 text-slate-800 border-transparent dark:bg-slate-800 dark:text-slate-200',
};

export function ExamStatusBadge({ status, className }: { status: ExamStatus; className?: string }) {
  const t = useTranslations('provas.status');
  return (
    <Badge variant="outline" className={cn('text-xs shrink-0', STATUS_CLASSES[status], className)}>
      {t(status)}
    </Badge>
  );
}
