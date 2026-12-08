'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import type {
  GradingMode,
  GradingModeSettings,
  InstitutionType,
  ScoreAttestationInput,
  ScoreAttestationItem,
} from '@/lib/types';

const ATTESTATION_ITEMS: ScoreAttestationItem[] = [
  'impactAssessment',
  'dataProtectionReport',
  'studentsInformed',
  'contestChannel',
  'humanDecision',
];

const EMPTY_ATTESTATION: ScoreAttestationInput = {
  signatoryName: '',
  signatoryRole: '',
  impactAssessment: false,
  dataProtectionReport: false,
  studentsInformed: false,
  contestChannel: false,
  humanDecision: false,
};

function attestationFrom(s: GradingModeSettings): ScoreAttestationInput {
  const a = s.attestation;
  if (!a) return EMPTY_ATTESTATION;
  return {
    signatoryName: a.signatoryName ?? '',
    signatoryRole: a.signatoryRole ?? '',
    impactAssessment: !!a.impactAssessment,
    dataProtectionReport: !!a.dataProtectionReport,
    studentsInformed: !!a.studentsInformed,
    contestChannel: !!a.contestChannel,
    humanDecision: !!a.humanDecision,
  };
}

function sameAttestation(a: ScoreAttestationInput, b: ScoreAttestationInput): boolean {
  return a.signatoryName.trim() === b.signatoryName.trim()
    && a.signatoryRole.trim() === b.signatoryRole.trim()
    && ATTESTATION_ITEMS.every((k) => a[k] === b[k]);
}

/**
 * Super_admin-only setting for the grading assistant (Moodle plugin and Provas).
 *
 * - feedback (default, any institution): the assistant never suggests a grade.
 * - score + corporate: grade suggested, a person confirms (kept simple).
 * - score + education institution (MEC): "guarded score" — needs the contract and
 *   the institution's attestation of the CNE/CP 1/2026 high-risk safeguards. The
 *   assistant only suggests; the professor reads each whole answer and decides
 *   each grade (no bulk validation). The API and a DB constraint enforce it.
 */
export function GradingModeCard({ universityId }: { universityId: number }) {
  const t = useTranslations('universities.gradingMode');
  const locale = useLocale();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [current, setCurrent] = useState<GradingModeSettings | null>(null);
  const [institutionType, setInstitutionType] = useState<InstitutionType>('university');
  const [gradingMode, setGradingMode] = useState<GradingMode>('feedback');
  const [contractRef, setContractRef] = useState('');
  const [attestation, setAttestation] = useState<ScoreAttestationInput>(EMPTY_ATTESTATION);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  const applySettings = useCallback((s: GradingModeSettings) => {
    setCurrent(s);
    setInstitutionType(s.institutionType);
    setGradingMode(s.gradingMode);
    setContractRef(s.contractRef || '');
    setAttestation(attestationFrom(s));
  }, []);

  useEffect(() => {
    let alive = true;
    apiClient.getGradingMode(universityId)
      .then((s) => { if (alive) applySettings(s); })
      .catch(() => alive && setError(t('loadError')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [universityId, t, applySettings]);

  const isEducation = institutionType === 'university';
  const guarded = isEducation && gradingMode === 'score';
  const attestationComplete = !!attestation.signatoryName.trim()
    && !!attestation.signatoryRole.trim()
    && ATTESTATION_ITEMS.every((k) => attestation[k]);

  const changed = !!current && (
    current.institutionType !== institutionType
    || current.gradingMode !== gradingMode
    || (current.contractRef || '') !== contractRef.trim()
    || (guarded && !sameAttestation(attestationFrom(current), attestation))
  );
  const needsContract = gradingMode === 'score' && !contractRef.trim();
  const needsAttestation = guarded && !attestationComplete;

  const setItem = (key: ScoreAttestationItem, value: boolean) =>
    setAttestation((a) => ({ ...a, [key]: value }));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const s = await apiClient.updateGradingMode(universityId, {
        institutionType,
        gradingMode,
        contractRef: contractRef.trim() || null,
        attestation: guarded
          ? {
            ...attestation,
            signatoryName: attestation.signatoryName.trim(),
            signatoryRole: attestation.signatoryRole.trim(),
          }
          : null,
      });
      applySettings(s);
      toast.success(t('saved'));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  const onSave = () => {
    // Turning score on is a contract decision: confirm it explicitly.
    const turningOn = gradingMode === 'score'
      && (current?.gradingMode !== 'score' || current?.institutionType !== institutionType);
    if (turningOn) {
      setConfirmOpen(true);
    } else {
      void save();
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(d);
    } catch {
      return d.toLocaleString();
    }
  };

  const stored = current?.attestation;

  return (
    <Card className="max-w-4xl w-full">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{t('title')}</CardTitle>
          {current?.educationInstitution && (
            <Badge variant="secondary" className="text-xs">{t('badgeEducation')}</Badge>
          )}
          {current?.guardedScore && (
            <Badge variant="outline" className="text-xs border-transparent bg-violet-100 text-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
              <ShieldCheck className="mr-1 h-3 w-3" />
              {t('badgeGuardedScore')}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <LoadingSpinner size="sm" className="text-primary" />
        ) : (
          <>
            <div>
              <label htmlFor="institutionType" className="block text-sm font-medium mb-1">{t('institutionTypeLabel')}</label>
              <Select value={institutionType} onValueChange={(v) => setInstitutionType(v as InstitutionType)}>
                <SelectTrigger id="institutionType"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="university">{t('institutionUniversity')}</SelectItem>
                  <SelectItem value="corporate">{t('institutionCorporate')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label htmlFor="gradingMode" className="block text-sm font-medium mb-1">{t('modeLabel')}</label>
              <Select value={gradingMode} onValueChange={(v) => setGradingMode(v as GradingMode)}>
                <SelectTrigger id="gradingMode"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="feedback">{t('modeFeedback')}</SelectItem>
                  <SelectItem value="score">{isEducation ? t('modeScoreGuarded') : t('modeScore')}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                {isEducation ? t('modeHelpUniversity') : t('modeHelpCorporate')}
              </p>
            </div>

            {gradingMode === 'score' && (
              <div>
                <label htmlFor="contractRef" className="block text-sm font-medium mb-1">{t('contractLabel')}</label>
                <Input
                  id="contractRef"
                  value={contractRef}
                  onChange={(e) => setContractRef(e.target.value)}
                  placeholder={t('contractPlaceholder')}
                  maxLength={255}
                />
                <p className="text-xs text-muted-foreground mt-1">{t('contractHelp')}</p>
              </div>
            )}

            {guarded && (
              <section className="space-y-3 rounded-md border border-violet-200 bg-violet-50/50 p-4 dark:border-violet-900/60 dark:bg-violet-950/20">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <ShieldCheck className="h-4 w-4" />
                    {t('attestation.title')}
                  </p>
                  <p className="text-xs text-muted-foreground">{t('attestation.explainer')}</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signatoryName" className="block text-sm font-medium mb-1">{t('attestation.signatoryName')}</label>
                    <Input
                      id="signatoryName"
                      value={attestation.signatoryName}
                      onChange={(e) => setAttestation((a) => ({ ...a, signatoryName: e.target.value }))}
                      placeholder={t('attestation.signatoryNamePlaceholder')}
                      maxLength={200}
                    />
                  </div>
                  <div>
                    <label htmlFor="signatoryRole" className="block text-sm font-medium mb-1">{t('attestation.signatoryRole')}</label>
                    <Input
                      id="signatoryRole"
                      value={attestation.signatoryRole}
                      onChange={(e) => setAttestation((a) => ({ ...a, signatoryRole: e.target.value }))}
                      placeholder={t('attestation.signatoryRolePlaceholder')}
                      maxLength={200}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium">{t('attestation.itemsLabel')}</p>
                  {ATTESTATION_ITEMS.map((key) => (
                    <div key={key} className="flex items-start gap-2.5">
                      <Checkbox
                        id={`attest-${key}`}
                        checked={attestation[key]}
                        onCheckedChange={(v) => setItem(key, v === true)}
                        className="mt-0.5"
                      />
                      <label htmlFor={`attest-${key}`} className="text-sm cursor-pointer">
                        {t(`attestation.items.${key}`)}
                      </label>
                    </div>
                  ))}
                </div>

                {stored?.attestedAt && (
                  <p className="text-xs text-muted-foreground">
                    {t('attestation.stored', {
                      name: stored.signatoryName,
                      role: stored.signatoryRole,
                      date: formatDate(stored.attestedAt),
                    })}
                  </p>
                )}
                {needsAttestation && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{t('attestation.incomplete')}</p>
                )}
              </section>
            )}

            {current?.changedAt && (
              <p className="text-xs text-muted-foreground">
                {t('lastChanged', { date: formatDate(current.changedAt) })}
              </p>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="button" onClick={onSave} disabled={!changed || saving || needsContract || needsAttestation}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('save')}
            </Button>
          </>
        )}
      </CardContent>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => void save()}
        title={t('confirmTitle')}
        description={isEducation ? t('confirmDescriptionGuarded') : t('confirmDescription')}
        confirmText={t('confirmButton')}
        cancelText={t('cancel')}
      />
    </Card>
  );
}
