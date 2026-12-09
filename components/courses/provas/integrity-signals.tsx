'use client';

/**
 * Integrity signal chips + legend, shared by the results table and the review
 * window. Signals are never verdicts: chips only describe what happened.
 */
import { useTranslations } from 'next-intl';
import { HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { ExamIntegrityCounts } from '@/lib/types';

export type SignalKey =
  | 'leftPage'
  | 'paste'
  | 'copyBlocked'
  | 'keylessInput'
  | 'fullscreenExit'
  | 'aiExtension'
  | 'concurrentSession'
  | 'resumed';

export const SIGNALS: SignalKey[] = [
  'leftPage',
  'paste',
  'keylessInput',
  'aiExtension',
  'concurrentSession',
  'copyBlocked',
  'fullscreenExit',
  'resumed',
];

/**
 * Same signals the API uses for `flagged` ("Vale conferir"); shown with a warmer chip.
 * aiExtension is not one of them: an installed extension says nothing about use,
 * so it stays a neutral chip.
 */
const STRONG_SIGNALS = new Set<SignalKey>(['paste', 'keylessInput', 'concurrentSession']);

export function activeSignals(integrity: ExamIntegrityCounts | null | undefined): SignalKey[] {
  return SIGNALS.filter((key) => (integrity?.[key] ?? 0) > 0);
}

export function IntegrityChips({
  integrity,
  className,
}: {
  integrity: ExamIntegrityCounts | null | undefined;
  className?: string;
}) {
  const t = useTranslations('provas.results');
  const active = activeSignals(integrity);
  if (!integrity || active.length === 0) {
    return <span className="text-xs text-muted-foreground">{t('noSignals')}</span>;
  }

  const chipLabel = (key: SignalKey) => {
    switch (key) {
      case 'leftPage':
        return t('chips.leftPage', { count: integrity.leftPage, seconds: integrity.leftPageSeconds });
      case 'paste':
        return t('chips.paste', { count: integrity.paste, chars: integrity.pastedChars });
      default:
        return t(`chips.${key}`, { count: integrity[key] });
    }
  };

  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {active.map((key) => (
        <Tooltip key={key}>
          <TooltipTrigger asChild>
            <span
              className={cn(
                'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] cursor-help whitespace-nowrap',
                STRONG_SIGNALS.has(key) || (key === 'leftPage' && integrity.leftPageSeconds >= 30)
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {chipLabel(key)}
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{t(`legend.${key}`)}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

export function IntegrityLegendButton({ className }: { className?: string }) {
  const t = useTranslations('provas.results');
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className={cn('text-muted-foreground', className)}>
          <HelpCircle className="mr-1.5 h-4 w-4" />
          {t('legendButton')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 max-w-[90vw] text-sm">
        <p className="font-medium mb-2">{t('legendTitle')}</p>
        <dl className="space-y-1.5">
          {SIGNALS.map((key) => (
            <div key={key}>
              <dt className="text-xs font-medium">{t(`signalNames.${key}`)}</dt>
              <dd className="text-xs text-muted-foreground">{t(`legend.${key}`)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 border-t pt-2 text-xs text-muted-foreground">{t('legendFooter')}</p>
      </PopoverContent>
    </Popover>
  );
}

export function FlaggedBadge({ className }: { className?: string }) {
  const t = useTranslations('provas.results');
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-flex items-center rounded-md border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-200 whitespace-nowrap',
            className,
          )}
        >
          {t('flagged')}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{t('flaggedHelp')}</TooltipContent>
    </Tooltip>
  );
}
