'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/components/auth/auth-provider';

/**
 * "Entrar como": see the dashboard exactly as one staff member sees it, to support them.
 * Needs a reason; the API audits the start and the end, and blocks password/MFA changes.
 */
export function ImpersonateButton({ userId, name }: { userId: number; name: string }) {
  const t = useTranslations('auth.impersonation');
  const { startImpersonation } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      await startImpersonation(userId, reason.trim());
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('error'));
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => { setReason(''); setOpen(true); }}
        title={t('action')}
        aria-label={t('actionFor', { name })}
      >
        <LogIn aria-hidden="true" className="h-4 w-4 text-violet-600" />
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('title', { name })}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="impersonation-reason">{t('reasonLabel')}</Label>
            <Textarea
              id="impersonation-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('reasonPlaceholder')}
              rows={3}
              maxLength={300}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>{t('cancel')}</Button>
            <Button onClick={start} disabled={busy || reason.trim().length < 5}>
              <LogIn className="mr-2 h-4 w-4" />
              {t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Shown on every page while "Entrar como" is active. */
export function ImpersonationBanner() {
  const t = useTranslations('auth.impersonation');
  const { user, stopImpersonation } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!user?.impersonator) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
      <span>
        {t('banner', { name: `${user.firstName} ${user.lastName}`.trim(), impersonator: user.impersonator.name })}
      </span>
      <Button
        size="sm"
        variant="outline"
        className="border-amber-400 bg-white/70 hover:bg-white dark:bg-transparent"
        disabled={busy}
        onClick={async () => { setBusy(true); await stopImpersonation(); }}
      >
        {t('stop')}
      </Button>
    </div>
  );
}
