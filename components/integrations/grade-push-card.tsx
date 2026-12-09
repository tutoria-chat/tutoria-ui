'use client';

/**
 * Provas "Avançado": the institution's REST endpoint that receives released grades,
 * signed with an HMAC secret. Super admins (any institution) and the institution's
 * admins (managers) only — the API enforces the same.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, KeyRound, Send, TriangleAlert, Webhook } from 'lucide-react';
import { useAuth } from '@/components/auth/auth-provider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyField } from '@/components/ui/copy-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Switch } from '@/components/ui/switch';
import { UniversityCombobox } from '@/components/universities/university-combobox';
import { ApiError, apiClient } from '@/lib/api';
import type { GradePushSettings } from '@/lib/types';

const SIGNATURE_HEADERS = ['X-Tutoria-Event', 'X-Tutoria-Delivery', 'X-Tutoria-Timestamp', 'X-Tutoria-Signature'] as const;
const EVENTS = ['exam.grade_released', 'exam.grade_withdrawn', 'test'] as const;

export function GradePushCard() {
  const t = useTranslations('lti.gradePush');
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin' || user?.userType === 'super_admin';
  const canManage = isSuperAdmin || (user?.permissions?.includes('staff:create') ?? false);

  // Super admins may configure any institution; managers only their own.
  const [pickedUniversityId, setPickedUniversityId] = useState<number | null>(null);
  const universityId = (isSuperAdmin ? pickedUniversityId : null) ?? user?.universityId ?? null;

  if (!canManage) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Webhook className="h-4 w-4" />
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {isSuperAdmin && (
          <div className="space-y-1.5">
            <Label htmlFor="grade-push-institution" className="text-xs text-muted-foreground">
              {t('pickInstitution')}
            </Label>
            <UniversityCombobox
              id="grade-push-institution"
              className="sm:w-80"
              value={universityId ? String(universityId) : undefined}
              selectedLabel={
                pickedUniversityId === null
                  ? user?.universities?.find((u) => u.id === user?.universityId)?.name
                  : undefined
              }
              onValueChange={(v) => setPickedUniversityId(v ? Number(v) : null)}
            />
          </div>
        )}

        {universityId ? (
          <GradePushSettingsForm key={universityId} universityId={universityId} />
        ) : (
          <p className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
            {isSuperAdmin ? t('pickInstitutionFirst') : t('noInstitution')}
          </p>
        )}

        <p className="text-xs text-muted-foreground">{t('ltiNote')}</p>

        <SignatureHelp />
      </CardContent>
    </Card>
  );
}

function GradePushSettingsForm({ universityId }: { universityId: number }) {
  const t = useTranslations('lti.gradePush');
  const { confirm, dialog } = useConfirmDialog();

  const [settings, setSettings] = useState<GradePushSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [url, setUrl] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState<'save' | 'secret' | 'test' | null>(null);
  const [newSecret, setNewSecret] = useState<string | null>(null);

  const apply = (s: GradePushSettings) => {
    setSettings(s);
    setUrl(s.url ?? '');
    setEnabled(s.enabled);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const s = await apiClient.getGradePushSettings(universityId);
      setSettings(s);
      setUrl(s.url ?? '');
      setEnabled(s.enabled);
    } catch (err) {
      console.error('Failed to load grade push settings:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [universityId]);

  useEffect(() => { void load(); }, [load]);

  const errorMessage = (err: unknown, fallback: string) =>
    err instanceof ApiError && err.status === 400 && err.message ? err.message : fallback;

  const save = async () => {
    setBusy('save');
    try {
      apply(await apiClient.updateGradePushSettings(universityId, { url: url.trim() || null, enabled }));
      toast.success(t('saved'));
    } catch (err) {
      console.error('Failed to save grade push settings:', err);
      toast.error(errorMessage(err, t('saveError')));
    } finally {
      setBusy(null);
    }
  };

  const rotate = async () => {
    setBusy('secret');
    try {
      const { secret } = await apiClient.rotateGradePushSecret(universityId);
      setNewSecret(secret);
      toast.success(t('secretCreated'));
      try {
        const s = await apiClient.getGradePushSettings(universityId);
        setSettings(s);
      } catch {
        // The secret is already shown; the hint refreshes on the next load.
      }
    } catch (err) {
      console.error('Failed to generate grade push secret:', err);
      toast.error(errorMessage(err, t('secretError')));
    } finally {
      setBusy(null);
    }
  };

  const askRotate = () => {
    if (!settings?.hasSecret) {
      void rotate();
      return;
    }
    confirm({
      title: t('rotateTitle'),
      description: t('rotateDescription'),
      confirmText: t('rotateConfirm'),
      cancelText: t('cancel'),
      variant: 'destructive',
      onConfirm: () => void rotate(),
    });
  };

  const sendTest = async () => {
    setBusy('test');
    try {
      const result = await apiClient.testGradePush(universityId);
      if (result.ok) {
        toast.success(t('testOk', { status: result.status ?? '—' }));
      } else {
        toast.error(t('testFailed', {
          status: result.status ?? '—',
          error: result.error || t('testNoDetails'),
        }));
      }
    } catch (err) {
      console.error('Failed to send grade push test:', err);
      toast.error(errorMessage(err, t('testError')));
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <LoadingSpinner size="md" className="text-primary" />
      </div>
    );
  }

  if (failed || !settings) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-destructive">{t('loadError')}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>{t('retry')}</Button>
      </div>
    );
  }

  const dirty = url.trim() !== (settings.url ?? '') || enabled !== settings.enabled;
  const urlLooksValid = url.trim() === '' || /^https:\/\/\S+$/i.test(url.trim());

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="grade-push-url">{t('urlLabel')}</Label>
          <Input
            id="grade-push-url"
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://sistema.universidade.edu.br/notas"
            aria-invalid={!urlLooksValid}
          />
          <p className={urlLooksValid ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>
            {urlLooksValid ? t('urlHint') : t('urlInvalid')}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border p-3 md:mb-6">
          <Label htmlFor="grade-push-enabled" className="text-sm font-medium">{t('enabledLabel')}</Label>
          <Switch id="grade-push-enabled" checked={enabled} onCheckedChange={setEnabled} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void save()} disabled={!dirty || !urlLooksValid || busy !== null}>
          {busy === 'save' && <LoadingSpinner size="sm" className="mr-2" />}
          {t('save')}
        </Button>
        <Button variant="outline" size="sm" onClick={askRotate} disabled={busy !== null}>
          {busy === 'secret' ? <LoadingSpinner size="sm" className="mr-2" /> : <KeyRound className="mr-2 h-4 w-4" />}
          {settings.hasSecret ? t('rotateSecret') : t('generateSecret')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void sendTest()}
          disabled={busy !== null || !settings.url || !settings.hasSecret || dirty}
          title={dirty ? t('testSaveFirst') : undefined}
        >
          {busy === 'test' ? <LoadingSpinner size="sm" className="mr-2" /> : <Send className="mr-2 h-4 w-4" />}
          {t('sendTest')}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {settings.hasSecret && settings.secretHint
          ? t('secretHint', { hint: settings.secretHint })
          : settings.hasSecret
            ? t('secretSet')
            : t('noSecret')}
      </p>

      {newSecret && (
        <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 dark:bg-amber-950/30">
          <Alert className="border-0 bg-transparent p-0 text-amber-900 dark:text-amber-200">
            <TriangleAlert className="h-4 w-4" />
            <AlertDescription className="text-amber-900 dark:text-amber-200">{t('secretOnce')}</AlertDescription>
          </Alert>
          <CopyField label={t('secretLabel')} value={newSecret} />
        </div>
      )}

      {dialog}
    </div>
  );
}

function SignatureHelp() {
  const t = useTranslations('lti.gradePush.help');
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-md border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 p-3 text-left text-sm font-medium"
        aria-expanded={open}
      >
        {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
        {t('title')}
      </button>
      {open && (
        <div className="space-y-3 border-t bg-muted/20 p-3 text-sm">
          <p className="text-muted-foreground">{t('intro')}</p>
          <ul className="space-y-1">
            {SIGNATURE_HEADERS.map((h) => (
              <li key={h}>
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{h}</code>
                <span className="ml-2 text-muted-foreground">{t(`headers.${h}`)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1">
            <p className="text-muted-foreground">{t('signatureIntro')}</p>
            <code className="block overflow-x-auto rounded bg-muted px-2 py-1.5 text-xs">
              sha256=hex(HMAC-SHA256(secret, timestamp + &quot;.&quot; + rawBody))
            </code>
            <p className="text-xs text-muted-foreground">{t('signatureNote')}</p>
          </div>
          <div className="space-y-1">
            <p className="text-muted-foreground">{t('eventsIntro')}</p>
            <div className="flex flex-wrap gap-1.5">
              {EVENTS.map((e) => (
                <code key={e} className="rounded bg-muted px-1.5 py-0.5 text-xs">{e}</code>
              ))}
            </div>
          </div>
          <p className="text-muted-foreground">{t('retries')}</p>
        </div>
      )}
    </div>
  );
}
