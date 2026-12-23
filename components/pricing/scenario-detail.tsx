'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Lock, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { decimalForInput, parseDecimal } from '@/lib/pricing';
import type { NegotiatedPrices, PricingScenario, PricingTypeLine, StudentType } from '@/lib/types';
import { usePricingLabels } from './use-pricing-labels';

interface NegotiableProps {
  line: PricingTypeLine;
  locked: boolean;
  internal: boolean;
  onNegotiate?: (type: StudentType, value: number | null) => void;
}

/**
 * The price of one type of student. Typing a value locks it as "manual" (it stops following the
 * formula); "Voltar ao automático" unlocks it. The total always comes back from the server.
 */
export function NegotiablePrice({ line, locked, internal, onNegotiate }: NegotiableProps) {
  const { t, brl, locale } = usePricingLabels();
  const [draft, setDraft] = useState(decimalForInput(line.pricePerStudent, locale));

  useEffect(() => setDraft(decimalForInput(line.pricePerStudent, locale)), [line.pricePerStudent, locale]);

  if (!onNegotiate) return <span className="tabular-nums">{brl(line.pricePerStudent)}</span>;

  const commit = () => {
    const n = parseDecimal(draft);
    if (!Number.isFinite(n) || n < 0) {
      setDraft(decimalForInput(line.pricePerStudent, locale));
      return;
    }
    if (Math.round(n * 100) !== Math.round(line.pricePerStudent * 100)) onNegotiate(line.type, Math.round(n * 100) / 100);
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        {locked && (
          <Badge variant="outline" className="gap-1 px-1.5 text-[0.7rem]" title={t('detail.lockHint')}>
            <Lock aria-hidden="true" className="h-3 w-3" />
            {t('detail.manual')}
          </Badge>
        )}
        <span className="text-xs text-muted-foreground">R$</span>
        <Input
          aria-label={t('detail.negotiatedFor', { type: t(`types.${line.type}`) })}
          className={cn('h-8 w-24 text-right tabular-nums', line.belowMinimum && 'border-destructive')}
          inputMode="decimal"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
        />
        {locked && (
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title={t('detail.backToAuto')}
            aria-label={t('detail.backToAuto')} onClick={() => onNegotiate(line.type, null)}>
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
          </Button>
        )}
      </div>
      {line.belowMinimum && (
        <p className="flex items-center gap-1 text-xs text-destructive" role="status">
          <AlertTriangle aria-hidden="true" className="h-3 w-3" />
          {internal && line.minimum !== null ? t('detail.belowMinimumOf', { value: brl(line.minimum) }) : t('detail.belowMinimum')}
        </p>
      )}
    </div>
  );
}

interface DetailProps {
  scenario: PricingScenario;
  internal: boolean;
  negotiated?: NegotiatedPrices;
  onNegotiate?: (type: StudentType, value: number | null) => void;
  showSchedule?: boolean;
}

/** Everything about one scenario: by type of student, totals, what's included, schedule; internals on demand. */
export function ScenarioDetail({ scenario, internal, negotiated, onNegotiate, showSchedule = true }: DetailProps) {
  const { t, brl, int, type } = usePricingLabels();
  const s = scenario.students;
  const hasChat = s.chatOnly + s.both > 0;
  const hasGrading = s.both + s.gradingOnly > 0;

  return (
    <div className="space-y-5">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('detail.type')}</TableHead>
            <TableHead className="text-right">{t('detail.quantity')}</TableHead>
            <TableHead className="text-right">{t('detail.pricePerStudent')}</TableHead>
            <TableHead className="text-right">{t('detail.valuePerMonth')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {scenario.lines.map((line) => (
            <TableRow key={line.type}>
              <TableCell>{type(line.type)}</TableCell>
              <TableCell className="text-right tabular-nums">{int(line.students)}</TableCell>
              <TableCell className="text-right">
                <NegotiablePrice line={line} internal={internal} onNegotiate={onNegotiate}
                  locked={negotiated?.[line.type] !== undefined && negotiated?.[line.type] !== null} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{brl(line.monthlyTotal)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>{t('detail.monthlyTotal')}</TableCell>
            <TableCell className="text-right tabular-nums">{brl(scenario.monthlyTotal)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <Row label={t('detail.contractTotal', { months: scenario.lengthMonths })} value={brl(scenario.contractTotal)} />
        <Row label={t('detail.setup')} value={scenario.chargeSetup ? brl(scenario.setupFee) : t('detail.setupNotCharged')} />
        <Row label={t('detail.totalWithSetup')} value={brl(scenario.totalWithSetup)} strong />
        <Row label={t('detail.averagePerStudent')} value={brl(scenario.averagePerStudent)} />
        {hasChat && (
          <Row label={t('detail.messageLimit')}
            value={scenario.messageLimit ? t('detail.messageLimitValue', { limit: int(scenario.messageLimit) }) : t('detail.unlimitedMessages')} />
        )}
        {hasGrading && (
          <Row label={t('detail.correctionsInContract')}
            value={scenario.correctionsIncluded !== null ? int(scenario.correctionsIncluded) : t('detail.correctionsNotCounted')} />
        )}
      </dl>

      {internal && <InternalPanel scenario={scenario} />}

      {showSchedule && (
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-medium">{t('detail.schedule')}</summary>
          <Table className="mt-2">
            <TableHeader>
              <TableRow>
                <TableHead>{t('detail.month')}</TableHead>
                <TableHead className="text-right">{t('detail.setupShort')}</TableHead>
                <TableHead className="text-right">{t('detail.monthlyFee')}</TableHead>
                <TableHead className="text-right">{t('detail.total')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scenario.schedule.map((r) => (
                <TableRow key={r.month}>
                  <TableCell>{r.month}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.setup > 0 ? brl(r.setup) : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{brl(r.monthly)}</TableCell>
                  <TableCell className="text-right tabular-nums">{brl(r.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={3}>{t('detail.total')}</TableCell>
                <TableCell className="text-right tabular-nums">{brl(scenario.totalWithSetup)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </details>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('text-right tabular-nums', strong && 'font-semibold')}>{value}</dd>
    </div>
  );
}

/** "Visão interna": blocks, minimum per type, break-even. Never AI costs. */
export function InternalPanel({ scenario }: { scenario: PricingScenario }) {
  const { t, brl, int, type } = usePricingLabels();
  if (!scenario.blocks && !scenario.minimums) return null;
  return (
    <div className="rounded-md border border-dashed border-amber-500/60 bg-amber-50/50 p-3 text-sm dark:bg-amber-950/20">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-300">{t('internal.title')}</p>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {scenario.blocks && (
          <>
            <Row label={t('internal.platform')} value={brl(scenario.blocks.platform)} />
            <Row label={t('internal.platformFloor')} value={brl(scenario.blocks.platformFloor)} />
            {scenario.blocks.chat > 0 && <Row label={t('internal.chat')} value={brl(scenario.blocks.chat)} />}
            {scenario.blocks.grading > 0 && <Row label={t('internal.grading')} value={brl(scenario.blocks.grading)} />}
          </>
        )}
        {scenario.minimums && scenario.lines.map((l) => (
          <Row key={`min-${l.type}`} label={t('internal.minimumFor', { type: type(l.type) })} value={brl(scenario.minimums![l.type])} />
        ))}
        {scenario.breakEvens.map((b) => (
          <Row key={`be-${b.type}`} label={t('internal.breakEvenFor', { type: type(b.type) })}
            value={b.students === null ? t('internal.never') : t('internal.fromStudents', { count: int(b.students) })} />
        ))}
      </dl>
    </div>
  );
}
