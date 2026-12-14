'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { MessageSquareWarning, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { openReviewWindow } from '@/components/courses/provas/review/review-window';
import { formatWhen } from '@/components/home/when';
import type { CorrectionItem } from '@/lib/types';

/** One item of the corrections inbox: opens the review window on that attempt. */
export function CorrectionRow({ item, compact = false }: { item: CorrectionItem; compact?: boolean }) {
  const t = useTranslations('corrections');
  const locale = useLocale();
  const isAppeal = item.kind === 'appeal';
  const Icon = isAppeal ? MessageSquareWarning : PenLine;

  const open = () => {
    if (!openReviewWindow(item.examId, item.attemptId ?? undefined)) toast.error(t('popupBlocked'));
  };

  return (
    <li className="flex items-center gap-3 py-3">
      <span className={isAppeal
        ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
        : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary'}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {item.studentName}
          {item.matricula && !compact && <span className="ml-2 font-normal text-muted-foreground">{item.matricula}</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {isAppeal ? t('kind.appeal') : t('kind.exam_attempt')} · {item.examTitle}
          {!compact && <> · <Link href={`/courses/${item.courseId}?tab=provas&exam=${item.examId}`} className="hover:underline">{item.courseName}</Link></>}
          {compact && <> · {item.courseName}</>}
        </p>
      </div>
      {!compact && item.questionCount ? (
        <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">
          {t('progress', { done: item.reviewedCount ?? 0, total: item.questionCount })}
        </span>
      ) : null}
      {!compact && item.submittedAt && (
        <span className="hidden w-28 text-right text-xs text-muted-foreground md:block">{formatWhen(item.submittedAt, locale)}</span>
      )}
      <Button size="sm" variant={compact ? 'ghost' : 'outline'} onClick={open} aria-label={t('openAria', { action: isAppeal ? t('answer') : t('review'), student: item.studentName, exam: item.examTitle })}>
        {isAppeal ? t('answer') : t('review')}
      </Button>
    </li>
  );
}
