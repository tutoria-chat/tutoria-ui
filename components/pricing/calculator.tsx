'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Building2, Download, FileSignature, FolderOpen, Loader2, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { AsyncCombobox } from '@/components/ui/async-combobox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/layout/page-header';
import { useAuth } from '@/components/auth/auth-provider';
import { apiClient } from '@/lib/api';
import { allScenarios, MAX_COMPARE, PER_STUDENT_KEY, requestKey, simulationPdfFileName, totalStudents } from '@/lib/pricing';
import { buildSimulationPdf, loadTutoriaLogo, type SimulationPdfLabels } from '@/lib/pricing-pdf';
import type { NegotiatedPrices, PricingCatalog, PricingScenario, SimulateRequest, StudentCounts, StudentType } from '@/lib/types';
import { PricingInputs } from './pricing-inputs';
import { ScenarioDetail } from './scenario-detail';
import { CompareTable, LicensedGrid, PerStudentCard } from './scenario-views';
import { SavedSimulationsDialog } from './saved-simulations-dialog';
import { usePricingLabels } from './use-pricing-labels';
import { useSimulation } from './use-simulation';

/** Prefill handed from the Calculadora to a university's "Contrato e preço" (sessionStorage). */
export const CONTRACT_PREFILL_KEY = 'tutoria_contract_prefill';

export interface ContractPrefill {
  universityId: number;
  pricingMode: 'PerStudentUnlimited' | 'Licensed';
  students: StudentCounts;
  messageLimit: number | null;
  correctionsPerYear: number | null;
  lengthMonths: number;
  setupFee: number;
  chargeSetup: boolean;
  negotiated: NegotiatedPrices | null;
  simulationNumber: number | null;
}

interface Institution {
  universityId: number | null;
  name: string;
}

interface Saved {
  id: number;
  number: number;
  /** requestKey + selection + institution when saved: anything else means unsaved changes. */
  stamp: string;
}

export function Calculator() {
  const { t, locale, brl, scenarioTitle } = usePricingLabels();
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [catalog, setCatalog] = useState<PricingCatalog | null>(null);
  const [institution, setInstitution] = useState<Institution>({ universityId: null, name: '' });
  const [students, setStudents] = useState<StudentCounts>({ chatOnly: 0, both: 0, gradingOnly: 0 });
  const [lengthMonths, setLengthMonths] = useState(12);
  const [setupFee, setSetupFee] = useState(10000);
  const [chargeSetup, setChargeSetup] = useState(true);
  const [negotiated, setNegotiated] = useState<Record<string, NegotiatedPrices>>({});
  const [internal, setInternal] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [savedListOpen, setSavedListOpen] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [busy, setBusy] = useState<'save' | 'export' | null>(null);

  useEffect(() => {
    apiClient.getPricingCatalog()
      .then((c) => {
        setCatalog(c);
        setSetupFee((v) => (v === 10000 ? c.setupFee : v));
      })
      .catch(() => setCatalog(null));
  }, []);

  const input: SimulateRequest | null = useMemo(() => {
    if (totalStudents(students) === 0) return null;
    const cleaned = Object.fromEntries(Object.entries(negotiated).filter(([, n]) =>
      [n.chatOnly, n.both, n.gradingOnly].some((v) => v !== null && v !== undefined)));
    return {
      chatOnlyStudents: students.chatOnly,
      bothStudents: students.both,
      gradingOnlyStudents: students.gradingOnly,
      lengthMonths,
      setupFee,
      chargeSetup,
      negotiated: Object.keys(cleaned).length ? cleaned : undefined,
    };
  }, [students, lengthMonths, setupFee, chargeSetup, negotiated]);

  const { result, resultKey, loading, error } = useSimulation(input, internal);
  const fresh = !!input && resultKey === requestKey(input);
  const scenarios = useMemo(() => allScenarios(result), [result]);
  const byKey = useMemo(() => new Map(scenarios.map((s) => [s.key, s])), [scenarios]);

  // Selections that no longer exist (a module went to zero students) are dropped.
  useEffect(() => {
    if (!result) return;
    setCompare((c) => c.filter((k) => byKey.has(k)));
  }, [result, byKey]);

  const stamp = (key: string | null) => JSON.stringify([key, compare, institution]);
  const dirty = !saved || saved.stamp !== stamp(input ? requestKey(input) : null);

  // ---- Reopen a saved simulation (?simulation=<id>) ----
  const openSimulation = useCallback(async (id: number) => {
    try {
      const sim = await apiClient.getPricingSimulation(id);
      const i = sim.input;
      setInstitution({ universityId: sim.universityId, name: sim.institutionName });
      setStudents({ chatOnly: i.chatOnlyStudents, both: i.bothStudents, gradingOnly: i.gradingOnlyStudents });
      setLengthMonths(i.lengthMonths);
      setSetupFee(i.setupFee);
      setChargeSetup(i.chargeSetup);
      setNegotiated(i.negotiated ?? {});
      setCompare(sim.selectedScenarios ?? []);
      const reopenedInput: SimulateRequest = { ...i, negotiated: i.negotiated && Object.keys(i.negotiated).length ? i.negotiated : undefined };
      setSaved({
        id: sim.id,
        number: sim.number,
        stamp: JSON.stringify([requestKey(reopenedInput), sim.selectedScenarios ?? [], { universityId: sim.universityId, name: sim.institutionName }]),
      });
    } catch {
      toast.error(t('calculator.openError'));
    }
  }, [t]);

  useEffect(() => {
    const id = Number(searchParams.get('simulation'));
    if (id > 0) void openSimulation(id);
  }, [searchParams, openSimulation]);

  // ---- Actions ----
  const toggleCompare = (key: string) =>
    setCompare((c) => (c.includes(key) ? c.filter((k) => k !== key) : c.length >= MAX_COMPARE ? c : [...c, key]));

  const negotiate = (key: string, type: StudentType, value: number | null) =>
    setNegotiated((all) => ({ ...all, [key]: { ...(all[key] ?? {}), [type]: value } }));

  const save = async (): Promise<Saved | null> => {
    if (!input) return null;
    if (!institution.name.trim() && !institution.universityId) {
      toast.error(t('calculator.needInstitution'));
      return null;
    }
    const body = {
      institutionName: institution.name.trim() || null,
      universityId: institution.universityId,
      input,
      selectedScenarios: compare,
    };
    const sim = saved ? await apiClient.updatePricingSimulation(saved.id, body) : await apiClient.createPricingSimulation(body);
    const next = { id: sim.id, number: sim.number, stamp: stamp(requestKey(input)) };
    setSaved(next);
    return next;
  };

  const onSave = async () => {
    setBusy('save');
    try {
      const s = await save();
      if (s) toast.success(t('calculator.saved', { number: s.number }));
    } catch {
      toast.error(t('calculator.saveError'));
    } finally {
      setBusy(null);
    }
  };

  /** The PDF needs the simulation number, so an unsaved or changed simulation is saved first. */
  const onExport = async () => {
    if (!result || !fresh || !input) return;
    setBusy('export');
    try {
      const s = dirty ? await save() : saved;
      if (!s) return;
      const chosen = compare.length
        ? compare.map((k) => byKey.get(k)).filter((x): x is PricingScenario => !!x)
        : defaultPdfScenarios(result.perStudent, result.licensed);
      const logo = await loadTutoriaLogo();
      const date = new Date();
      const name = institution.name.trim() || '—';
      const doc = buildSimulationPdf({
        number: s.number,
        institution: name,
        date,
        preparedBy: user ? `${user.firstName} ${user.lastName}`.trim() : '—',
        students,
        lengthMonths,
        scenarios: chosen,
      }, pdfLabels, locale, logo);
      doc.save(simulationPdfFileName(name, date));
    } catch {
      toast.error(t('calculator.exportError'));
    } finally {
      setBusy(null);
    }
  };

  const sendToContract = (scenario: PricingScenario) => {
    if (!institution.universityId) return;
    const prefill: ContractPrefill = {
      universityId: institution.universityId,
      pricingMode: scenario.mode,
      students,
      messageLimit: scenario.messageLimit,
      correctionsPerYear: scenario.correctionsPerYear,
      lengthMonths,
      setupFee,
      chargeSetup,
      negotiated: negotiated[scenario.key] ?? null,
      simulationNumber: saved?.number ?? null,
    };
    sessionStorage.setItem(CONTRACT_PREFILL_KEY, JSON.stringify(prefill));
    router.push(`/universities/${institution.universityId}/edit?section=contract`);
  };

  const pdfLabels = usePdfLabels(catalog);
  const opened = openKey ? byKey.get(openKey) ?? null : null;
  const compared = compare.map((k) => byKey.get(k)).filter((x): x is PricingScenario => !!x);
  const negotiatedKeys = new Set(Object.entries(negotiated)
    .filter(([, n]) => [n.chatOnly, n.both, n.gradingOnly].some((v) => v !== null && v !== undefined)).map(([k]) => k));

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('calculator.title')}
        description={t('calculator.description')}
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setSavedListOpen(true)}>
              <FolderOpen aria-hidden="true" className="mr-2 h-4 w-4" />{t('calculator.savedList')}
            </Button>
            <Button variant="outline" size="sm" onClick={onSave} disabled={!input || busy !== null}>
              {busy === 'save' ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <Save aria-hidden="true" className="mr-2 h-4 w-4" />}
              {t('calculator.save')}
            </Button>
            <Button size="sm" onClick={onExport} disabled={!result || !fresh || busy !== null}>
              {busy === 'export' ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <Download aria-hidden="true" className="mr-2 h-4 w-4" />}
              {t('calculator.exportPdf')}
            </Button>
          </div>
        )}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]">
        <Card className="h-fit py-0">
          <CardContent className="space-y-5 p-5">
            <div className="space-y-2">
              <label htmlFor="calc-institution" className="text-sm font-medium">{t('inputs.institution')}</label>
              <AsyncCombobox
                id="calc-institution"
                value={institution.universityId ? String(institution.universityId) : undefined}
                selectedLabel={institution.universityId ? institution.name : undefined}
                icon={<Building2 aria-hidden="true" className="h-4 w-4" />}
                placeholder={t('inputs.institutionPlaceholder')}
                fetchPage={async (search, page) => {
                  const res = await apiClient.getUniversities({ search: search || undefined, page, size: 20 });
                  return {
                    items: res.items.map((u) => ({ value: String(u.id), label: u.name, description: u.code })),
                    hasMore: page * 20 < res.total,
                  };
                }}
                onValueChange={(value, option) => setInstitution(value
                  ? { universityId: Number(value), name: option?.label ?? institution.name }
                  : { universityId: null, name: '' })}
                clearOptionLabel={t('inputs.institutionClear')}
              />
              <Input
                aria-label={t('inputs.prospectLabel')}
                placeholder={t('inputs.prospectPlaceholder')}
                value={institution.universityId ? '' : institution.name}
                disabled={!!institution.universityId}
                onChange={(e) => setInstitution({ universityId: null, name: e.target.value })}
                maxLength={255}
              />
              <p className="text-xs text-muted-foreground">{t('inputs.prospectHelp')}</p>
            </div>

            <PricingInputs
              catalog={catalog}
              students={students}
              onStudents={setStudents}
              lengthMonths={lengthMonths}
              onLengthMonths={setLengthMonths}
              setupFee={setupFee}
              onSetupFee={setSetupFee}
              chargeSetup={chargeSetup}
              onChargeSetup={setChargeSetup}
            />

            <div className="flex items-start justify-between gap-3 rounded-md border border-dashed p-3">
              <div>
                <label htmlFor="calc-internal" className="text-sm font-medium">{t('calculator.internalView')}</label>
                <p className="text-xs text-muted-foreground">{t('calculator.internalHint')}</p>
              </div>
              <Switch id="calc-internal" checked={internal} onCheckedChange={setInternal} />
            </div>
            {saved && (
              <p className="text-xs text-muted-foreground">
                {t('calculator.savedAs', { number: saved.number })}{dirty ? ` · ${t('calculator.unsavedChanges')}` : ''}
              </p>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4" aria-busy={loading}>
          {!input && (
            <Card className="py-0"><CardContent className="p-8 text-center text-sm text-muted-foreground">{t('calculator.enterStudents')}</CardContent></Card>
          )}
          {input && error && !result && (
            <Card className="py-0"><CardContent className="p-6 text-sm text-destructive">{error.message || t('calculator.error')}</CardContent></Card>
          )}
          {input && result && (
            <>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground" aria-live="polite">
                <span>{loading || !fresh ? t('calculator.recalculating') : t('calculator.upToDate')}</span>
                {compare.length > 0 && (
                  <span className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setCompareOpen(true)}>
                      {t('calculator.compareCount', { count: compare.length, max: MAX_COMPARE })}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setCompare([])}>
                      <X aria-hidden="true" className="mr-1 h-3.5 w-3.5" />{t('calculator.clearCompare')}
                    </Button>
                  </span>
                )}
              </div>
              <PerStudentCard
                scenario={result.perStudent}
                compared={compare.includes(PER_STUDENT_KEY)}
                compareFull={compare.length >= MAX_COMPARE}
                onOpen={() => setOpenKey(PER_STUDENT_KEY)}
                onToggleCompare={() => toggleCompare(PER_STUDENT_KEY)}
              />
              <section aria-labelledby="licensed-title" className="space-y-2">
                <h2 id="licensed-title" className="text-base font-semibold">{t('modes.Licensed')}</h2>
                <LicensedGrid
                  result={result}
                  internal={internal}
                  compare={compare}
                  compareFull={compare.length >= MAX_COMPARE}
                  negotiatedKeys={negotiatedKeys}
                  onOpen={setOpenKey}
                  onToggleCompare={toggleCompare}
                />
              </section>
            </>
          )}
        </div>
      </div>

      <Dialog open={!!opened} onOpenChange={(o) => !o && setOpenKey(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {opened && (
            <>
              <DialogHeader>
                <DialogTitle>{scenarioTitle(opened)}</DialogTitle>
                <DialogDescription>{t('calculator.detailDescription', { value: brl(opened.monthlyTotal) })}</DialogDescription>
              </DialogHeader>
              <ScenarioDetail
                scenario={opened}
                internal={internal}
                negotiated={negotiated[opened.key]}
                onNegotiate={(type, value) => negotiate(opened.key, type, value)}
              />
              <DialogFooter className="gap-2 sm:justify-between">
                <Button variant="outline" onClick={() => toggleCompare(opened.key)}
                  disabled={!compare.includes(opened.key) && compare.length >= MAX_COMPARE}>
                  {compare.includes(opened.key) ? t('calculator.removeFromCompare') : t('calculator.addToCompare')}
                </Button>
                <Button onClick={() => sendToContract(opened)} disabled={!institution.universityId}
                  title={!institution.universityId ? t('calculator.useInContractHint') : undefined}>
                  <FileSignature aria-hidden="true" className="mr-2 h-4 w-4" />{t('calculator.useInContract')}
                </Button>
              </DialogFooter>
              {!institution.universityId && <p className="text-right text-xs text-muted-foreground">{t('calculator.useInContractHint')}</p>}
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{t('calculator.compareTitle')}</DialogTitle>
            <DialogDescription>{t('calculator.compareDescription')}</DialogDescription>
          </DialogHeader>
          <CompareTable scenarios={compared} />
        </DialogContent>
      </Dialog>

      <SavedSimulationsDialog
        open={savedListOpen}
        onOpenChange={setSavedListOpen}
        onOpenSimulation={(id) => {
          setSavedListOpen(false);
          router.replace(`/admin/calculator?simulation=${id}`);
          void openSimulation(id);
        }}
      />
    </div>
  );
}

/** Without a comparison chosen, the PDF shows the cheapest option and "Por aluno, sem limite". */
function defaultPdfScenarios(perStudent: PricingScenario, licensed: PricingScenario[]): PricingScenario[] {
  const cheapest = [perStudent, ...licensed].find((s) => s.isCheapest) ?? perStudent;
  return cheapest.key === perStudent.key ? [perStudent] : [cheapest, perStudent];
}

function usePdfLabels(catalog: PricingCatalog | null): SimulationPdfLabels {
  const { t, int, type, scenarioTitle } = usePricingLabels();
  return {
    title: t('pdf.title'),
    number: (n) => t('pdf.number', { number: n }),
    date: (d) => t('pdf.date', { date: d }),
    validity: t('pdf.validity'),
    preparedBy: (name) => t('pdf.preparedBy', { name }),
    institution: t('pdf.institution'),
    dataTitle: t('pdf.dataTitle'),
    modules: t('pdf.modules'),
    modulesChat: t('pdf.modulesChat'),
    modulesGrading: t('pdf.modulesGrading'),
    length: t('pdf.length'),
    lengthValue: (months) => t('inputs.months', { count: months }),
    types: { chatOnly: type('chatOnly'), both: type('both'), gradingOnly: type('gradingOnly') },
    scenarioTitle,
    typeCol: t('pdf.typeCol'),
    quantity: t('detail.quantity'),
    price: t('detail.pricePerStudent'),
    value: t('detail.valuePerMonth'),
    total: t('detail.total'),
    monthly: t('detail.monthlyTotal'),
    contract: t('detail.contractTotalShort'),
    setup: t('detail.setup'),
    setupNone: t('detail.setupNotCharged'),
    totalWithSetup: t('detail.totalWithSetup'),
    includedTitle: t('pdf.includedTitle'),
    includedMessages: (limit) => t('detail.messageLimitValue', { limit }),
    includedUnlimited: t('pdf.includedUnlimited'),
    includedCorrections: (count) => t('pdf.includedCorrections', { count }),
    includedCorrectionsUnlimited: t('pdf.includedCorrectionsUnlimited'),
    includedIntegrity: t('pdf.includedIntegrity'),
    includedAttempts: (mode) => {
      const limits = mode === 'PerStudentUnlimited' ? catalog?.perStudentCorrectionLimits : catalog?.licensedCorrectionLimits;
      return limits ? t('pdf.includedAttempts', { perDay: limits.perDay, total: limits.total }) : null;
    },
    compareTitle: t('calculator.compareTitle'),
    scheduleTitle: (scenario) => t('pdf.scheduleTitle', { scenario }),
    month: t('detail.month'),
    setupCol: t('detail.setupShort'),
    monthlyCol: t('detail.monthlyFee'),
    totalCol: t('detail.total'),
    totalRow: t('detail.total'),
    conditionsTitle: t('pdf.conditionsTitle'),
    conditions: [t('pdf.condition1'), t('pdf.condition2'), t('pdf.condition3'), t('pdf.condition4')],
    contact: t('pdf.contact'),
    footer: (number, page, pages) => t('pdf.footer', { number, page: int(page), pages: int(pages) }),
  };
}
