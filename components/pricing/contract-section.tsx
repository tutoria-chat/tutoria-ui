'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CalendarRange, Lock, Pencil, Plus, RefreshCw, RotateCcw, StopCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Loading } from '@/components/ui/loading-spinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { apiClient, ApiError } from '@/lib/api';
import { decimalForInput, parseDecimal, PER_STUDENT_KEY, requestKey, totalStudents } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type {
  ContractManualField, ContractRequest, MessageCapScope, NegotiatedPrices, PricingCatalog, PricingMode,
  SimulateRequest, StudentCounts, StudentType, UniversityContract,
} from '@/lib/types';
import { CONTRACT_PREFILL_KEY, type ContractPrefill } from './calculator';
import { PricingInputs } from './pricing-inputs';
import { PricingModeBadge } from './pricing-mode-badge';
import { InternalPanel } from './scenario-detail';
import { usePricingLabels } from './use-pricing-labels';
import { useSimulation } from './use-simulation';

const PRICE_FIELD: Record<StudentType, ContractManualField> = {
  chatOnly: 'priceChatOnly',
  both: 'priceBoth',
  gradingOnly: 'priceGradingOnly',
};

/** "Contrato e preço" of one institution (super admin). Reuses the Calculadora's pieces. */
export function ContractSection({ universityId }: { universityId: number }) {
  const { t, brl, int, type, locale } = usePricingLabels();
  const [contracts, setContracts] = useState<UniversityContract[] | null>(null);
  const [catalog, setCatalog] = useState<PricingCatalog | null>(null);
  const [editing, setEditing] = useState<{ base: UniversityContract | null; prefill: ContractPrefill | null } | null>(null);
  const [ending, setEnding] = useState(false);
  const [endReason, setEndReason] = useState('');
  const [topUp, setTopUp] = useState({ quantity: '', note: '' });
  // Contract dates are calendar days stored at midnight UTC: read them in UTC, or Brazil sees the day before.
  const date = new Intl.DateTimeFormat(locale === 'pt-br' ? 'pt-BR' : locale, { dateStyle: 'short', timeZone: 'UTC' });
  const moment = new Intl.DateTimeFormat(locale === 'pt-br' ? 'pt-BR' : locale, { dateStyle: 'short' });

  const load = useCallback(async () => {
    try {
      setContracts(await apiClient.getUniversityContracts(universityId));
    } catch {
      setContracts([]);
      toast.error(t('contract.loadError'));
    }
  }, [universityId, t]);

  useEffect(() => {
    void load();
    apiClient.getPricingCatalog().then(setCatalog).catch(() => setCatalog(null));
  }, [load]);

  const active = contracts?.find((c) => c.status === 'active') ?? null;
  const history = contracts?.filter((c) => c.status !== 'active') ?? [];

  // A simulation sent here with "Usar no contrato" opens the editor once.
  useEffect(() => {
    if (contracts === null) return;
    const raw = sessionStorage.getItem(CONTRACT_PREFILL_KEY);
    if (!raw) return;
    sessionStorage.removeItem(CONTRACT_PREFILL_KEY);
    try {
      const prefill = JSON.parse(raw) as ContractPrefill;
      if (prefill.universityId === universityId) setEditing({ base: active, prefill });
    } catch {
      // ignore a broken prefill
    }
  }, [contracts, universityId, active]);

  if (contracts === null) return <Loading />;

  if (editing) {
    return (
      <ContractEditor
        universityId={universityId}
        base={editing.base}
        prefill={editing.prefill}
        catalog={catalog}
        onCancel={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void load();
        }}
      />
    );
  }

  const addTopUp = async () => {
    const quantity = Math.floor(Number(topUp.quantity));
    if (!active || !(quantity > 0)) return;
    try {
      const row = await apiClient.addContractCorrections(universityId, active.id, quantity, topUp.note);
      toast.success(t('contract.topUpAdded', { count: int(row.quantity), price: brl(row.priceBRL) }));
      setTopUp({ quantity: '', note: '' });
      void load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('contract.saveError'));
    }
  };

  const endContract = async () => {
    if (!active) return;
    try {
      await apiClient.endUniversityContract(universityId, active.id, endReason);
      toast.success(t('contract.endedToast'));
      setEnding(false);
      setEndReason('');
      void load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('contract.saveError'));
    }
  };

  return (
    <div className="space-y-4">
      <Card className="py-0">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">{t('contract.title')}</h2>
              <p className="text-sm text-muted-foreground">{t('contract.description')}</p>
            </div>
            <div className="flex gap-2">
              {active ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => setEnding(true)}>
                    <StopCircle aria-hidden="true" className="mr-2 h-4 w-4" />{t('contract.end')}
                  </Button>
                  <Button size="sm" onClick={() => setEditing({ base: active, prefill: null })}>
                    <Pencil aria-hidden="true" className="mr-2 h-4 w-4" />{t('contract.edit')}
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={() => setEditing({ base: null, prefill: null })}>
                  <Plus aria-hidden="true" className="mr-2 h-4 w-4" />{t('contract.new')}
                </Button>
              )}
            </div>
          </div>

          {!active && <p className="rounded-md bg-muted/50 p-3 text-sm">{t('contract.noContract')}</p>}

          {active && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <PricingModeBadge mode={active.pricingMode} hasContract />
                <span className="flex items-center gap-1 text-muted-foreground">
                  <CalendarRange aria-hidden="true" className="h-4 w-4" />
                  {t('contract.period', { start: date.format(new Date(active.startsAt)), end: date.format(new Date(active.endsAt)) })}
                </span>
                {active.manualFields.length > 0 && <Badge variant="outline" className="gap-1"><Lock aria-hidden="true" className="h-3 w-3" />{t('contract.hasManual')}</Badge>}
              </div>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {(['chatOnly', 'both', 'gradingOnly'] as StudentType[]).map((ty) => {
                  const count = ty === 'chatOnly' ? active.chatOnlyStudents : ty === 'both' ? active.bothStudents : active.gradingOnlyStudents;
                  if (!count) return null;
                  const price = ty === 'chatOnly' ? active.priceChatOnly : ty === 'both' ? active.priceBoth : active.priceGradingOnly;
                  return <Item key={ty} label={type(ty)} value={t('contract.studentsAt', { count: int(count), price: brl(price) })} />;
                })}
                <Item label={t('detail.monthlyTotal')} value={brl(active.monthlyTotal)} strong />
                <Item label={t('detail.contractTotalShort')} value={brl(active.contractTotal)} />
                <Item label={t('detail.setup')} value={active.chargeSetup ? brl(active.setupFee) : t('detail.setupNotCharged')} />
                {active.messageLimitPerStudent && (
                  <Item label={t('detail.messageLimit')} value={`${t('detail.messageLimitValue', { limit: int(active.messageLimitPerStudent) })} · ${t(`contract.cap.${active.messageCapScope}`)}`} />
                )}
                {active.correctionsIncluded !== null && (
                  <Item label={t('detail.correctionsInContract')}
                    value={active.correctionsTopUps ? t('contract.correctionsWithTopUps', { count: int(active.correctionsIncluded), extra: int(active.correctionsTopUps) }) : int(active.correctionsIncluded)} />
                )}
              </dl>
              {active.billingNote && <p className="whitespace-pre-line rounded-md border p-3 text-sm">{active.billingNote}</p>}

              {active.pricingMode === 'Licensed' && active.correctionsIncluded !== null && (
                <div className="space-y-2 rounded-md border p-3">
                  <h3 className="text-sm font-semibold">{t('contract.topUps')}</h3>
                  <p className="text-xs text-muted-foreground">{t('contract.topUpHelp', { price: brl(catalog?.pricePerCorrection ?? null) })}</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <Input aria-label={t('contract.topUpQuantity')} placeholder={t('contract.topUpQuantity')} type="number" min={1}
                      className="w-36" value={topUp.quantity} onChange={(e) => setTopUp((x) => ({ ...x, quantity: e.target.value }))} />
                    <Input aria-label={t('contract.topUpNote')} placeholder={t('contract.topUpNote')} className="min-w-[12rem] flex-1"
                      maxLength={500} value={topUp.note} onChange={(e) => setTopUp((x) => ({ ...x, note: e.target.value }))} />
                    <Button size="sm" onClick={addTopUp} disabled={!(Number(topUp.quantity) > 0)}>{t('contract.topUpAdd')}</Button>
                  </div>
                  {active.topUps.length > 0 && (
                    <ul className="divide-y text-sm">
                      {active.topUps.map((u) => (
                        <li key={u.id} className="flex justify-between gap-2 py-1.5">
                          <span>{t('contract.topUpRow', { count: int(u.quantity), price: brl(u.priceBRL) })}{u.note ? ` · ${u.note}` : ''}</span>
                          <span className="text-muted-foreground">{u.createdAt ? moment.format(new Date(u.createdAt)) : ''}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {history.length > 0 && (
        <Card className="py-0">
          <CardContent className="space-y-2 p-5">
            <h3 className="text-sm font-semibold">{t('contract.history')}</h3>
            <ul className="divide-y text-sm">
              {history.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex items-center gap-2"><PricingModeBadge mode={c.pricingMode} hasContract />
                    {t('contract.period', { start: date.format(new Date(c.startsAt)), end: date.format(new Date(c.endsAt)) })}</span>
                  <span className="text-muted-foreground">{brl(c.monthlyTotal)} · {t('contract.endedOn', { date: c.endedAt ? moment.format(new Date(c.endedAt)) : '—' })}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Dialog open={ending} onOpenChange={setEnding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('contract.endTitle')}</DialogTitle>
            <DialogDescription>{t('contract.endBody')}</DialogDescription>
          </DialogHeader>
          <label htmlFor="end-reason" className="text-sm font-medium">{t('contract.endReason')}</label>
          <Textarea id="end-reason" value={endReason} maxLength={500} onChange={(e) => setEndReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnding(false)}>{t('contract.cancel')}</Button>
            <Button variant="destructive" onClick={endContract}>{t('contract.end')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Item({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('text-right tabular-nums', strong && 'font-semibold')}>{value}</dd>
    </div>
  );
}

interface EditorProps {
  universityId: number;
  base: UniversityContract | null;
  prefill: ContractPrefill | null;
  catalog: PricingCatalog | null;
  onCancel: () => void;
  onSaved: () => void;
}

type Manual = Partial<Record<ContractManualField, number>>;

/**
 * Create or edit the contract. Values come from the server engine; any derived field can be set by
 * hand (locked as "manual" until "Voltar ao automático" or "Recalcular tudo").
 */
function ContractEditor({ universityId, base, prefill, catalog, onCancel, onSaved }: EditorProps) {
  const { t, brl, int, type } = usePricingLabels();
  const init = useMemo(() => initialState(base, prefill), [base, prefill]);
  const [mode, setMode] = useState<PricingMode>(init.mode);
  const [students, setStudents] = useState<StudentCounts>(init.students);
  const [messageLimit, setMessageLimit] = useState(init.messageLimit);
  const [corrections, setCorrections] = useState(init.corrections);
  const [capScope, setCapScope] = useState<MessageCapScope>(init.capScope);
  const [lengthMonths, setLengthMonths] = useState(init.lengthMonths);
  const [startsAt, setStartsAt] = useState(init.startsAt);
  const [setupFee, setSetupFee] = useState(init.setupFee);
  const [chargeSetup, setChargeSetup] = useState(init.chargeSetup);
  const [billingNote, setBillingNote] = useState(init.billingNote);
  const [manual, setManual] = useState<Manual>(init.manual);
  const [internal, setInternal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<null | 'below_minimum' | 'setup_override_required'>(null);
  const [confirmed, setConfirmed] = useState({ below: false, setup: false });

  const hasChat = students.chatOnly + students.both > 0;
  const hasGrading = students.both + students.gradingOnly > 0;
  const scenarioKey = mode === 'Licensed'
    ? `licensed:${hasChat ? messageLimit : '-'}:${hasGrading ? corrections : '-'}`
    : PER_STUDENT_KEY;

  const negotiated: NegotiatedPrices = {
    chatOnly: manual.priceChatOnly ?? null,
    both: manual.priceBoth ?? null,
    gradingOnly: manual.priceGradingOnly ?? null,
  };
  const hasNegotiated = [negotiated.chatOnly, negotiated.both, negotiated.gradingOnly].some((v) => v !== null);
  const input: SimulateRequest | null = totalStudents(students) === 0 ? null : {
    chatOnlyStudents: students.chatOnly,
    bothStudents: students.both,
    gradingOnlyStudents: students.gradingOnly,
    lengthMonths,
    setupFee,
    chargeSetup,
    negotiated: hasNegotiated ? { [scenarioKey]: negotiated } : undefined,
  };
  const { result, resultKey, loading } = useSimulation(input, internal);
  const fresh = !!input && resultKey === requestKey(input);
  const scenario = result
    ? (scenarioKey === PER_STUDENT_KEY ? result.perStudent : result.licensed.find((s) => s.key === scenarioKey)) ?? null
    : null;

  const setField = (field: ContractManualField, value: number | null) =>
    setManual((m) => {
      const next = { ...m };
      if (value === null) delete next[field];
      else next[field] = value;
      return next;
    });

  const save = async (flags = confirmed) => {
    if (!scenario || !fresh || !input) return;
    setSaving(true);
    const manualFields = (Object.keys(manual) as ContractManualField[]);
    const body: ContractRequest = {
      pricingMode: mode,
      chatOnlyStudents: students.chatOnly,
      bothStudents: students.both,
      gradingOnlyStudents: students.gradingOnly,
      messageLimitPerStudent: mode === 'Licensed' && hasChat ? messageLimit : null,
      messageCapScope: capScope,
      correctionsPerStudentPerYear: mode === 'Licensed' && hasGrading ? corrections : null,
      lengthMonths,
      startsAt: startsAt || null,
      setupFee,
      chargeSetup,
      // What the screen shows; the server checks every value that isn't manual.
      priceChatOnly: students.chatOnly ? scenario.prices.chatOnly : null,
      priceBoth: students.both ? scenario.prices.both : null,
      priceGradingOnly: students.gradingOnly ? scenario.prices.gradingOnly : null,
      monthlyTotal: manual.monthlyTotal ?? scenario.monthlyTotal,
      contractTotal: manual.contractTotal ?? (manual.monthlyTotal !== undefined ? null : scenario.contractTotal),
      correctionsIncluded: manual.correctionsIncluded ?? scenario.correctionsIncluded,
      manualFields,
      confirmBelowMinimum: flags.below,
      confirmSetupOverride: flags.setup,
      billingNote: billingNote || null,
    };
    try {
      if (base) await apiClient.updateUniversityContract(universityId, base.id, body);
      else await apiClient.createUniversityContract(universityId, body);
      toast.success(t('contract.saved'));
      onSaved();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'below_minimum' || e.code === 'setup_override_required')) {
        setConfirm(e.code);
      } else if (e instanceof ApiError && e.code === 'tampered_value') {
        toast.error(t('contract.tampered'));
      } else {
        toast.error(e instanceof ApiError ? e.message : t('contract.saveError'));
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmAndRetry = () => {
    const flags = { below: confirmed.below || confirm === 'below_minimum', setup: confirmed.setup || confirm === 'setup_override_required' };
    setConfirmed(flags);
    setConfirm(null);
    void save(flags);
  };

  return (
    <Card className="py-0">
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{base ? t('contract.editTitle') : t('contract.newTitle')}</h2>
            {prefill?.simulationNumber && <p className="text-sm text-muted-foreground">{t('contract.prefilled', { number: prefill.simulationNumber })}</p>}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="contract-internal" className="text-sm">{t('calculator.internalView')}</label>
            <Switch id="contract-internal" checked={internal} onCheckedChange={setInternal} />
          </div>
        </div>

        <div role="group" aria-label={t('contract.mode')} className="inline-flex rounded-md border p-0.5">
          {(['PerStudentUnlimited', 'Licensed'] as PricingMode[]).map((m) => (
            <Button key={m} type="button" size="sm" variant={mode === m ? 'default' : 'ghost'} aria-pressed={mode === m}
              onClick={() => { setMode(m); setManual({}); }}>
              {t(`modes.${m}`)}
            </Button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <PricingInputs
            catalog={catalog}
            students={students}
            onStudents={(s) => { setStudents(s); }}
            lengthMonths={lengthMonths}
            onLengthMonths={setLengthMonths}
            setupFee={setupFee}
            onSetupFee={setSetupFee}
            chargeSetup={chargeSetup}
            onChargeSetup={setChargeSetup}
          />
          <div className="space-y-4">
            {mode === 'Licensed' && hasChat && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="contract-limit" className="text-sm font-medium">{t('contract.messageLimit')}</label>
                  <Select value={String(messageLimit)} onValueChange={(v) => setMessageLimit(Number(v))}>
                    <SelectTrigger id="contract-limit"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(catalog?.messageOptions.map((o) => o.limit) ?? [50, 100, 200]).map((l) => (
                        <SelectItem key={l} value={String(l)}>{t('detail.messageLimitValue', { limit: int(l) })}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">{t('contract.capTitle')}</legend>
                  {(['student', 'institution'] as MessageCapScope[]).map((scope) => (
                    <label key={scope} className={cn('flex cursor-pointer gap-3 rounded-md border p-3 text-sm', capScope === scope && 'border-primary bg-primary/5')}>
                      <input type="radio" name="cap-scope" className="mt-1" checked={capScope === scope} onChange={() => setCapScope(scope)} />
                      <span>
                        <span className="block font-medium">{t(`contract.cap.${scope}`)}</span>
                        <span className="block text-xs text-muted-foreground">{t(`contract.capHelp.${scope}`)}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {mode === 'Licensed' && hasGrading && (
              <div className="space-y-1.5">
                <label htmlFor="contract-corrections" className="text-sm font-medium">{t('contract.corrections')}</label>
                <Select value={String(corrections)} onValueChange={(v) => setCorrections(Number(v))}>
                  <SelectTrigger id="contract-corrections"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(catalog?.correctionOptions.map((o) => o.perYear) ?? [16, 24, 32, 48, 60]).map((c) => (
                      <SelectItem key={c} value={String(c)}>{t('scenario.corrections', { count: int(c) })}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="contract-start" className="text-sm font-medium">{t('contract.startsAt')}</label>
              <Input id="contract-start" type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contract-note" className="text-sm font-medium">{t('contract.billingNote')}</label>
              <Textarea id="contract-note" rows={3} maxLength={2000} value={billingNote} onChange={(e) => setBillingNote(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border p-4" aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t('contract.values')}</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground" aria-live="polite">{loading || !fresh ? t('calculator.recalculating') : ''}</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setManual({})} disabled={Object.keys(manual).length === 0}>
                <RefreshCw aria-hidden="true" className="mr-2 h-3.5 w-3.5" />{t('contract.recalcAll')}
              </Button>
            </div>
          </div>
          {!input && <p className="text-sm text-muted-foreground">{t('calculator.enterStudents')}</p>}
          {scenario && (
            <div className="grid gap-3 sm:grid-cols-2">
              {scenario.lines.map((l) => (
                <DerivedField key={l.type} label={t('contract.priceFor', { type: type(l.type) })} prefix="R$"
                  auto={l.pricePerStudent} manual={manual[PRICE_FIELD[l.type]]} display={brl}
                  warning={l.belowMinimum ? (internal && l.minimum !== null ? t('detail.belowMinimumOf', { value: brl(l.minimum) }) : t('detail.belowMinimum')) : null}
                  onChange={(v) => setField(PRICE_FIELD[l.type], v)} />
              ))}
              <DerivedField label={t('detail.monthlyTotal')} prefix="R$" auto={scenario.monthlyTotal} manual={manual.monthlyTotal}
                display={brl} onChange={(v) => setField('monthlyTotal', v)} />
              <DerivedField label={t('detail.contractTotalShort')} prefix="R$"
                auto={manual.monthlyTotal !== undefined ? null : scenario.contractTotal} autoText={t('contract.computedOnSave')}
                manual={manual.contractTotal} display={brl} onChange={(v) => setField('contractTotal', v)} />
              {mode === 'Licensed' && scenario.correctionsIncluded !== null && (
                <DerivedField label={t('detail.correctionsInContract')} auto={scenario.correctionsIncluded} manual={manual.correctionsIncluded}
                  display={int} integerOnly onChange={(v) => setField('correctionsIncluded', v)} />
              )}
            </div>
          )}
          {scenario && internal && <InternalPanel scenario={scenario} />}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>{t('contract.cancel')}</Button>
          <Button onClick={() => save()} disabled={!scenario || !fresh || saving}>
            {saving ? t('contract.saving') : t('contract.save')}
          </Button>
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        onConfirm={confirmAndRetry}
        title={confirm === 'below_minimum' ? t('contract.confirmBelowTitle') : t('contract.confirmSetupTitle')}
        description={confirm === 'below_minimum' ? t('contract.confirmBelowBody') : t('contract.confirmSetupBody')}
        confirmText={t('contract.confirm')}
      />
    </Card>
  );
}

interface DerivedProps {
  label: string;
  auto: number | null;
  autoText?: string;
  manual: number | undefined;
  display: (n: number | null | undefined) => string;
  onChange: (v: number | null) => void;
  prefix?: string;
  warning?: string | null;
  integerOnly?: boolean;
}

/** A value that follows the formula until edited by hand ("manual" lock + "Voltar ao automático"). */
function DerivedField({ label, auto, autoText, manual, display, onChange, prefix, warning, integerOnly }: DerivedProps) {
  const { t, locale } = usePricingLabels();
  const locked = manual !== undefined;
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);

  const commit = () => {
    setEditing(false);
    const n = parseDecimal(draft);
    if (!draft.trim() || !Number.isFinite(n) || n < 0) return;
    const value = integerOnly ? Math.floor(n) : Math.round(n * 100) / 100;
    if (auto !== null && value === auto && !locked) return;
    onChange(value);
  };

  return (
    <div className="space-y-1 rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        {locked && (
          <span className="flex items-center gap-1">
            <Badge variant="outline" className="gap-1 px-1.5 text-[0.7rem]" title={t('detail.lockHint')}>
              <Lock aria-hidden="true" className="h-3 w-3" />{t('detail.manual')}
            </Badge>
            <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={t('detail.backToAuto')}
              title={t('detail.backToAuto')} onClick={() => onChange(null)}>
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            </Button>
          </span>
        )}
      </div>
      {editing ? (
        <div className="flex items-center gap-1">
          {prefix && <span className="text-sm text-muted-foreground">{prefix}</span>}
          <Input autoFocus aria-label={label} inputMode="decimal" className="h-8 tabular-nums" value={draft}
            onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') setEditing(false); }} />
        </div>
      ) : (
        <button type="button" className="flex w-full items-center justify-between gap-2 text-left"
          aria-label={t('contract.editField', { field: label })}
          onClick={() => {
            const current = locked ? manual : auto;
            setDraft(current === null || current === undefined ? '' : integerOnly ? String(current) : decimalForInput(current, locale));
            setEditing(true);
          }}>
          <span className="text-base font-semibold tabular-nums">{locked ? display(manual) : auto === null ? (autoText ?? '—') : display(auto)}</span>
          <Pencil aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      )}
      {warning && <p className="text-xs text-destructive" role="status">{warning}</p>}
    </div>
  );
}

function initialState(base: UniversityContract | null, prefill: ContractPrefill | null) {
  // Brasília's day (en-CA writes yyyy-mm-dd); UTC is already tomorrow after 21:00.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  if (prefill) {
    const manual: Manual = {};
    if (prefill.negotiated?.chatOnly != null) manual.priceChatOnly = prefill.negotiated.chatOnly;
    if (prefill.negotiated?.both != null) manual.priceBoth = prefill.negotiated.both;
    if (prefill.negotiated?.gradingOnly != null) manual.priceGradingOnly = prefill.negotiated.gradingOnly;
    return {
      mode: prefill.pricingMode,
      students: prefill.students,
      messageLimit: prefill.messageLimit ?? 100,
      corrections: prefill.correctionsPerYear ?? 24,
      capScope: (base?.messageCapScope ?? 'student') as MessageCapScope,
      lengthMonths: prefill.lengthMonths,
      startsAt: base ? base.startsAt.slice(0, 10) : today,
      setupFee: prefill.setupFee,
      chargeSetup: prefill.chargeSetup,
      billingNote: base?.billingNote ?? '',
      manual,
    };
  }
  if (base) {
    const manual: Manual = {};
    for (const f of base.manualFields) {
      const v = f === 'priceChatOnly' ? base.priceChatOnly : f === 'priceBoth' ? base.priceBoth : f === 'priceGradingOnly' ? base.priceGradingOnly
        : f === 'monthlyTotal' ? base.monthlyTotal : f === 'contractTotal' ? base.contractTotal : base.correctionsIncluded;
      if (v !== null && v !== undefined) manual[f] = v;
    }
    return {
      mode: base.pricingMode,
      students: { chatOnly: base.chatOnlyStudents, both: base.bothStudents, gradingOnly: base.gradingOnlyStudents },
      messageLimit: base.messageLimitPerStudent ?? 100,
      corrections: base.correctionsPerStudentPerYear ?? 24,
      capScope: base.messageCapScope,
      lengthMonths: base.lengthMonths,
      startsAt: base.startsAt.slice(0, 10),
      setupFee: base.setupFee,
      chargeSetup: base.chargeSetup,
      billingNote: base.billingNote ?? '',
      manual,
    };
  }
  return {
    mode: 'Licensed' as PricingMode,
    students: { chatOnly: 0, both: 0, gradingOnly: 0 },
    messageLimit: 100,
    corrections: 24,
    capScope: 'student' as MessageCapScope,
    lengthMonths: 12,
    startsAt: today,
    setupFee: 10000,
    chargeSetup: true,
    billingNote: '',
    manual: {} as Manual,
  };
}
