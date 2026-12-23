'use client';

import { Check, Crown, Plus, TrendingDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { PricingScenario, SimulationResult, StudentType } from '@/lib/types';
import { usePricingLabels } from './use-pricing-labels';

interface CardProps {
  scenario: PricingScenario;
  compared: boolean;
  compareFull: boolean;
  onOpen: () => void;
  onToggleCompare: () => void;
}

/** "Por aluno, sem limite": price per type, monthly, contract total. */
export function PerStudentCard({ scenario, compared, compareFull, onOpen, onToggleCompare }: CardProps) {
  const { t, brl, type } = usePricingLabels();
  return (
    <Card className={cn('py-0', scenario.isCheapest && 'ring-2 ring-primary')}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{t('modes.PerStudentUnlimited')}</h2>
            <p className="text-xs text-muted-foreground">{t('calculator.perStudentHelp')}</p>
          </div>
          {scenario.isCheapest && <CheapestBadge />}
        </div>
        <ul className="space-y-1 text-sm">
          {scenario.lines.map((l) => (
            <li key={l.type} className="flex justify-between gap-2">
              <span className="text-muted-foreground">{type(l.type)}</span>
              <span className="tabular-nums">{brl(l.pricePerStudent)} <span className="text-xs text-muted-foreground">{t('calculator.perStudentPerMonth')}</span></span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-end justify-between gap-2 border-t pt-3">
          <div>
            <p className="text-xs text-muted-foreground">{t('calculator.monthly')}</p>
            <p className="text-lg font-semibold tabular-nums">{brl(scenario.monthlyTotal)}</p>
            <p className="text-xs text-muted-foreground">{t('calculator.contractTotalValue', { value: brl(scenario.contractTotal), months: scenario.lengthMonths })}</p>
          </div>
          <div className="flex gap-2">
            <CompareButton compared={compared} disabled={!compared && compareFull} onClick={onToggleCompare} />
            <Button size="sm" variant="outline" onClick={onOpen}>{t('calculator.openDetail')}</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface GridProps {
  result: SimulationResult;
  internal: boolean;
  compare: string[];
  compareFull: boolean;
  negotiatedKeys: Set<string>;
  onOpen: (key: string) => void;
  onToggleCompare: (key: string) => void;
}

/**
 * Every Licensed combination: rows = message limit, columns = corrections per year (one axis
 * when a module has no students). Each cell: monthly total, price per type, saving badge.
 */
export function LicensedGrid({ result, internal, compare, compareFull, negotiatedKeys, onOpen, onToggleCompare }: GridProps) {
  const { t, brl, int } = usePricingLabels();
  const rows: (number | null)[] = result.messageAxis.length ? result.messageAxis : [null];
  const cols: (number | null)[] = result.correctionAxis.length ? result.correctionAxis : [null];
  const byKey = new Map(result.licensed.map((s) => [s.key, s]));
  const keyOf = (m: number | null, c: number | null) => `licensed:${m ?? '-'}:${c ?? '-'}`;

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[48rem] table-fixed border-collapse text-sm">
        <caption className="sr-only">{t('calculator.gridCaption')}</caption>
        <thead>
          <tr className="bg-muted/50">
            <th scope="col" className="w-[5.5rem] p-2 text-left text-xs font-medium text-muted-foreground">
              {rows[0] !== null && cols[0] !== null ? t('calculator.gridCorner') : ''}
            </th>
            {cols.map((c) => (
              <th key={String(c)} scope="col" className="p-2 text-left text-xs font-medium">
                {c === null ? t('calculator.licensedTitle') : t('calculator.correctionsCol', { count: int(c) })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={String(m)} className="border-t align-top">
              <th scope="row" className="p-2 text-left text-xs font-medium">
                {m === null ? t('calculator.licensedTitle') : t('calculator.messagesRow', { limit: int(m) })}
              </th>
              {cols.map((c) => {
                const s = byKey.get(keyOf(m, c));
                if (!s) return <td key={String(c)} className="p-2" />;
                const compared = compare.includes(s.key);
                return (
                  <td key={String(c)} className="p-1.5">
                    <div className={cn('flex h-full flex-col gap-1.5 rounded-md border p-2 transition-colors hover:bg-muted/40',
                      s.isCheapest && 'border-primary ring-1 ring-primary', compared && 'bg-primary/5')}>
                      <button type="button" className="text-left" onClick={() => onOpen(s.key)}>
                        <span className="sr-only">{t('calculator.openCellPrefix')} </span>
                        <span className="block whitespace-nowrap text-sm font-semibold tabular-nums">{brl(s.monthlyTotal)}</span>
                        <span className="mt-1 block space-y-0.5">
                          {s.lines.map((l) => (
                            <span key={l.type} className="flex flex-wrap justify-between gap-x-1 text-[0.7rem] tabular-nums">
                              <span className="whitespace-nowrap text-muted-foreground">{t(`typesShort.${l.type}`)}</span>
                              <span className="ml-auto whitespace-nowrap">{brl(l.pricePerStudent)}{l.belowMinimum && <span className="ml-0.5 text-destructive" title={t('detail.belowMinimum')}>!</span>}</span>
                            </span>
                          ))}
                        </span>
                      </button>
                      <div className="flex flex-wrap items-center gap-1">
                        {s.isCheapest && <CheapestBadge />}
                        {s.savingPerMonth !== null && (
                          <Badge variant="outline" className="max-w-full gap-1 whitespace-nowrap border-emerald-500/60 px-1 text-[0.65rem] text-emerald-700 dark:text-emerald-300"
                            title={t('calculator.saving', { value: brl(s.savingPerMonth) })}>
                            <TrendingDown aria-hidden="true" className="h-3 w-3" />
                            <span className="sr-only">{t('calculator.saving', { value: brl(s.savingPerMonth) })}</span>
                            <span aria-hidden="true">{t('calculator.savingShort', { value: brl(s.savingPerMonth) })}</span>
                          </Badge>
                        )}
                        {negotiatedKeys.has(s.key) && <Badge variant="outline" className="px-1.5 text-[0.7rem]">{t('detail.manual')}</Badge>}
                      </div>
                      {internal && s.breakEvens.length > 0 && (
                        <p className="text-[0.7rem] text-amber-700 dark:text-amber-300">
                          {s.breakEvens.map((b) => b.students === null ? t('internal.never') : t('internal.fromStudents', { count: int(b.students) })).join(' · ')}
                        </p>
                      )}
                      <CompareButton compact compared={compared} disabled={!compared && compareFull} onClick={() => onToggleCompare(s.key)} />
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CheapestBadge() {
  const { t } = usePricingLabels();
  return (
    <Badge className="gap-1 px-1.5 text-[0.7rem]">
      <Crown aria-hidden="true" className="h-3 w-3" />
      {t('calculator.cheapest')}
    </Badge>
  );
}

function CompareButton({ compared, disabled, onClick, compact }: { compared: boolean; disabled: boolean; onClick: () => void; compact?: boolean }) {
  const { t } = usePricingLabels();
  return (
    <Button type="button" size="sm" variant={compared ? 'secondary' : 'ghost'} disabled={disabled}
      className={cn(compact && 'h-7 justify-start px-1.5 text-xs')} aria-pressed={compared}
      title={disabled ? t('calculator.compareFull') : undefined} onClick={onClick}>
      {compared ? <Check aria-hidden="true" className="mr-1 h-3.5 w-3.5" /> : <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" />}
      {compared ? t('calculator.inCompare') : t('calculator.addToCompare')}
    </Button>
  );
}

/** Up to 4 scenarios side by side. */
export function CompareTable({ scenarios }: { scenarios: PricingScenario[] }) {
  const { t, brl, int, type, scenarioTitle } = usePricingLabels();
  if (scenarios.length === 0) return null;
  const s = scenarios[0].students;
  const types = (['chatOnly', 'both', 'gradingOnly'] as StudentType[]).filter((x) => s[x] > 0);
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead />
            {scenarios.map((sc) => <TableHead key={sc.key} className="min-w-[10rem] text-right">{scenarioTitle(sc)}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {types.map((ty) => (
            <TableRow key={ty}>
              <TableCell className="text-muted-foreground">{type(ty)}</TableCell>
              {scenarios.map((sc) => <TableCell key={sc.key} className="text-right tabular-nums">{brl(sc.prices[ty])}</TableCell>)}
            </TableRow>
          ))}
          <CompareRow label={t('detail.monthlyTotal')} values={scenarios.map((sc) => brl(sc.monthlyTotal))} strong />
          <CompareRow label={t('detail.contractTotalShort')} values={scenarios.map((sc) => brl(sc.contractTotal))} />
          <CompareRow label={t('detail.setup')} values={scenarios.map((sc) => (sc.chargeSetup ? brl(sc.setupFee) : t('detail.setupNotCharged')))} />
          <CompareRow label={t('detail.totalWithSetup')} values={scenarios.map((sc) => brl(sc.totalWithSetup))} strong />
          {s.chatOnly + s.both > 0 && (
            <CompareRow label={t('detail.messageLimit')} values={scenarios.map((sc) =>
              sc.messageLimit ? t('detail.messageLimitValue', { limit: int(sc.messageLimit) }) : t('detail.unlimitedMessages'))} />
          )}
          {s.both + s.gradingOnly > 0 && (
            <CompareRow label={t('detail.correctionsInContract')} values={scenarios.map((sc) =>
              sc.correctionsIncluded !== null ? int(sc.correctionsIncluded) : t('detail.correctionsNotCounted'))} />
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function CompareRow({ label, values, strong }: { label: string; values: string[]; strong?: boolean }) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">{label}</TableCell>
      {values.map((v, i) => <TableCell key={i} className={cn('text-right tabular-nums', strong && 'font-semibold')}>{v}</TableCell>)}
    </TableRow>
  );
}
