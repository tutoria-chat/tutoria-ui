'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { Copy, ShieldCheck, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/components/auth/auth-provider';
import type { MfaSetup, MfaStatus } from '@/lib/types';

type Step = 'idle' | 'scan' | 'codes' | 'disable';

/** Two-step sign-in with an authenticator app (TOTP), for staff accounts. */
export function MfaSettings() {
  const t = useTranslations('auth.mfaSettings');
  const { user } = useAuth();
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<Step>('idle');
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setStatus(await apiClient.getMfaStatus());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!setup) { setQr(null); return; }
    QRCode.toDataURL(setup.otpauthUri, { margin: 1, width: 192 }).then(setQr).catch(() => setQr(null));
  }, [setup]);

  if (user?.impersonator) {
    return <p className="text-sm text-muted-foreground">{t('notDuringImpersonation')}</p>;
  }
  if (failed) return <p className="text-sm text-muted-foreground">{t('loadError')}</p>;
  if (!status) return <div className="flex justify-center py-6"><LoadingSpinner size="md" /></div>;
  if (!status.available) return <p className="text-sm text-muted-foreground">{t('unavailable')}</p>;

  const begin = async () => {
    setBusy(true);
    try {
      setSetup(await apiClient.setupMfa());
      setCode('');
      setStep('scan');
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('error'));
    } finally {
      setBusy(false);
    }
  };

  const enable = async () => {
    setBusy(true);
    try {
      const result = await apiClient.enableMfa(code.replace(/\s+/g, ''));
      setCodes(result.backupCodes);
      setSetup(null);
      setStep('codes');
      void load();
    } catch {
      toast.error(t('wrongCode'));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      await apiClient.disableMfa(code.replace(/\s+/g, ''));
      toast.success(t('disabled'));
      setStep('idle');
      setCode('');
      void load();
    } catch {
      toast.error(t('wrongCode'));
    } finally {
      setBusy(false);
    }
  };

  const codeField = (id: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{t('codeLabel')}</Label>
      <Input
        id={id}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoComplete="one-time-code"
        inputMode="text"
        placeholder="123 456"
        maxLength={20}
        className="max-w-[12rem] tracking-[0.25em]"
      />
    </div>
  );

  if (step === 'scan' && setup) {
    return (
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>{t('scanStep1')}</li>
          <li>{t('scanStep2')}</li>
          <li>{t('scanStep3')}</li>
        </ol>
        <div className="flex flex-wrap items-start gap-4">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={t('qrAlt')} width={160} height={160} className="rounded-md border bg-white p-1" />
          ) : (
            <div className="h-40 w-40 rounded-md border bg-muted" />
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs text-muted-foreground">{t('manualKey')}</p>
            <div className="flex items-center gap-2">
              <code className="break-all rounded bg-muted px-2 py-1 text-sm">{setup.secret}</code>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('copyKey')}
                onClick={() => navigator.clipboard?.writeText(setup.secret).then(() => toast.success(t('copied')))}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
        {codeField('mfa-enable-code')}
        <div className="flex gap-2">
          <Button onClick={enable} disabled={busy || code.replace(/\s+/g, '').length < 6}>{t('confirm')}</Button>
          <Button variant="ghost" onClick={() => { setStep('idle'); setSetup(null); }}>{t('cancel')}</Button>
        </div>
      </div>
    );
  }

  if (step === 'codes') {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-5 w-5" />
          {t('enabled')}
        </p>
        <p className="text-sm text-muted-foreground">{t('backupCodesHelp')}</p>
        <ul className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-3 font-mono text-sm">
          {codes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => navigator.clipboard?.writeText(codes.join('\n')).then(() => toast.success(t('copied')))}
          >
            <Copy className="mr-2 h-4 w-4" />
            {t('copyCodes')}
          </Button>
          <Button onClick={() => { setCodes([]); setStep('idle'); }}>{t('savedCodes')}</Button>
        </div>
      </div>
    );
  }

  if (step === 'disable') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('disableHelp')}</p>
        {codeField('mfa-disable-code')}
        <div className="flex gap-2">
          <Button variant="destructive" onClick={disable} disabled={busy || code.trim().length < 6}>{t('disable')}</Button>
          <Button variant="ghost" onClick={() => { setStep('idle'); setCode(''); }}>{t('cancel')}</Button>
        </div>
      </div>
    );
  }

  return status.enabled ? (
    <div className="space-y-3">
      <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
        <ShieldCheck className="h-5 w-5" />
        {t('statusOn')}
      </p>
      <p className="text-sm text-muted-foreground">{t('backupLeft', { count: status.backupCodesLeft })}</p>
      <Button variant="outline" onClick={() => { setCode(''); setStep('disable'); }}>
        <ShieldOff className="mr-2 h-4 w-4" />
        {t('disable')}
      </Button>
    </div>
  ) : (
    <div className="space-y-3">
      <p className="font-medium">{t('statusOff')}</p>
      <p className="text-sm text-muted-foreground">{t('pitch')}</p>
      <Button onClick={begin} disabled={busy}>
        <ShieldCheck className="mr-2 h-4 w-4" />
        {t('enable')}
      </Button>
    </div>
  );
}
