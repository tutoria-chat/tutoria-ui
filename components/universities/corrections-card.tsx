'use client';

/**
 * Super admin: the institution's AI corrections (pricing v3). 1 correction = one student's whole
 * test, counted at its first analysis; batches and re-grades stay inside it. Per test, the mode's
 * limits ("Por aluno, sem limite": 6 a day, 15 in total; Licensed and no contract: 3 and 7).
 * A Licensed contract shows its balance (top-ups are added in "Contrato e preço").
 * "Zerar" starts a test's (or a whole quiz's) count again; the reason goes to the audit log.
 */
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, Loader2, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Loading } from '@/components/ui/loading-spinner';
import { Textarea } from '@/components/ui/textarea';
import { apiClient, ApiError } from '@/lib/api';
import { integer, toIntlLocale } from '@/lib/pricing';
import type { CorrectionOverview, CorrectionQuiz, CorrectionTests } from '@/lib/types';

interface ResetTarget {
  quiz: CorrectionQuiz;
  attemptKey: string | null;
  label: string;
}

export function CorrectionsCard({ universityId }: { universityId: number }) {
  const t = useTranslations('universities.corrections');
  const tModes = useTranslations('pricing.modes');
  const locale = useLocale();
  const fmt = integer(locale);
  const [data, setData] = useState<CorrectionOverview | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, CorrectionTests>>({});
  const [loadingTests, setLoadingTests] = useState<string | null>(null);
  const [reset, setReset] = useState<ResetTarget | null>(null);
  const [reason, setReason] = useState('');
  const [resetting, setResetting] = useState(false);

  const load = useCallback(() => {
    apiClient.getUniversityCorrections(universityId)
      .then((d) => { setData(d); setError(false); })
      .catch(() => setError(true));
  }, [universityId]);

  useEffect(() => { load(); }, [load]);

  const keyOf = (q: CorrectionQuiz) => `${q.source}|${q.quizKey}`;

  const loadTests = useCallback(async (q: CorrectionQuiz) => {
    setLoadingTests(keyOf(q));
    try {
      const res = await apiClient.getCorrectionTests(universityId, q.source, q.quizKey);
      setTests((prev) => ({ ...prev, [keyOf(q)]: res }));
    } catch {
      toast.error(t('loadError'));
    } finally {
      setLoadingTests(null);
    }
  }, [universityId, t]);

  const toggle = (q: CorrectionQuiz) => {
    const key = keyOf(q);
    if (open === key) { setOpen(null); return; }
    setOpen(key);
    if (!tests[key]) void loadTests(q);
  };

  const when = (iso: string | null) => iso
    ? new Date(iso).toLocaleString(toIntlLocale(locale), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—';

  const quizLabel = (q: CorrectionQuiz) => {
    if (q.source === 'provas') return t('sourceProvas', { ref: (q.quizRef ?? '').replace('exam:', '') });
    if (q.quizRef === 'none' || !q.quizRef) return t(q.source === 'moodle' ? 'sourceMoodleNoQuiz' : 'sourceDashboardNoQuiz');
    return t(q.source === 'moodle' ? 'sourceMoodle' : 'sourceDashboard', { ref: q.quizRef });
  };

  const confirmReset = async () => {
    if (!reset || reason.trim().length < 5) return;
    setResetting(true);
    try {
      const res = await apiClient.resetCorrections(universityId, {
        source: reset.quiz.source,
        quizKey: reset.quiz.quizKey,
        attemptKey: reset.attemptKey,
        reason: reason.trim(),
      });
      toast.success(t('resetDone', { count: res.reset }));
      setReset(null);
      setReason('');
      load();
      void loadTests(reset.quiz);
    } catch (err) {
      toast.error(err instanceof ApiError && err.message ? err.message : t('resetError'));
    } finally {
      setResetting(false);
    }
  };

  if (error) return <Card><CardContent className="py-6 text-sm text-destructive">{t('loadError')}</CardContent></Card>;
  if (!data) return <Card><CardContent className="py-6"><Loading /></CardContent></Card>;

  const mode = tModes(data.pricingMode ?? 'noContract');

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">{t('limitsLabel', { mode })}</p>
            <p className="mt-1 text-sm font-medium">{t('limits', { perDay: data.limits.perDay, total: data.limits.total })}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">{t('balanceLabel')}</p>
            {data.balance ? (
              <p className="mt-1 text-sm font-medium">
                {t('balance', {
                  left: fmt(data.balance.left),
                  included: fmt(data.balance.included + data.balance.topUps),
                  used: fmt(data.balance.used),
                })}
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">{t('noBalance')}</p>
            )}
          </div>
        </div>

        {data.quizzes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('columns.course')}</th>
                  <th className="px-3 py-2 font-medium">{t('columns.quiz')}</th>
                  <th className="px-3 py-2 text-right font-medium">{t('columns.tests')}</th>
                  <th className="px-3 py-2 text-right font-medium">{t('columns.used')}</th>
                  <th className="px-3 py-2 text-right font-medium">{t('columns.atLimit')}</th>
                  <th className="px-3 py-2 font-medium">{t('columns.last')}</th>
                </tr>
              </thead>
              <tbody>
                {data.quizzes.map((q) => {
                  const key = keyOf(q);
                  const list = tests[key];
                  return (
                    <Fragment key={key}>
                      <tr className="border-t">
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            className="flex items-center gap-1 text-left font-medium hover:underline"
                            onClick={() => toggle(q)}
                            aria-expanded={open === key}
                          >
                            {open === key ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            {q.courseName ?? t('unknownCourse')}
                          </button>
                        </td>
                        <td className="px-3 py-2">{quizLabel(q)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmt(q.tests)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmt(q.unitsUsed)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {q.testsAtLimit > 0 ? <Badge variant="outline" className="border-amber-300 text-amber-800 dark:text-amber-300">{fmt(q.testsAtLimit)}</Badge> : '0'}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{when(q.lastAnalysedAt)}</td>
                      </tr>
                      {open === key && (
                        <tr className="border-t bg-muted/20">
                          <td colSpan={6} className="px-3 py-3">
                            {loadingTests === key && !list ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-label={t('loading')} />
                            ) : list ? (
                              <div className="space-y-2">
                                <div className="flex justify-end">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setReset({ quiz: q, attemptKey: null, label: quizLabel(q) })}
                                  >
                                    <RotateCcw className="mr-1.5 h-4 w-4" />
                                    {t('resetQuiz')}
                                  </Button>
                                </div>
                                <table className="w-full text-sm">
                                  <thead className="text-left text-xs text-muted-foreground">
                                    <tr>
                                      <th className="py-1 pr-3 font-medium">{t('tests.student')}</th>
                                      <th className="py-1 pr-3 text-right font-medium">{t('tests.today')}</th>
                                      <th className="py-1 pr-3 text-right font-medium">{t('tests.total')}</th>
                                      <th className="py-1 pr-3 font-medium">{t('tests.availableAt')}</th>
                                      <th className="py-1 font-medium"><span className="sr-only">{t('tests.actions')}</span></th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {list.tests.map((test) => (
                                      <tr key={test.attemptKey} className="border-t">
                                        <td className="py-1.5 pr-3">
                                          {test.student ?? test.attemptKey}
                                          {test.resetCount > 0 && (
                                            <span className="ml-2 text-xs text-muted-foreground">{t('tests.resetCount', { count: test.resetCount })}</span>
                                          )}
                                        </td>
                                        <td className="py-1.5 pr-3 text-right tabular-nums">{test.analysesToday}/{list.limits.perDay}</td>
                                        <td className="py-1.5 pr-3 text-right tabular-nums">{test.analysesTotal}/{list.limits.total}</td>
                                        <td className="py-1.5 pr-3 text-muted-foreground">
                                          {test.analysesTotal >= list.limits.total ? t('tests.needsReset') : test.availableAt ? when(test.availableAt) : '—'}
                                        </td>
                                        <td className="py-1.5 text-right">
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            disabled={test.analysesTotal === 0}
                                            onClick={() => setReset({ quiz: q, attemptKey: test.attemptKey, label: test.student ?? test.attemptKey })}
                                          >
                                            {t('tests.reset')}
                                          </Button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={reset !== null} onOpenChange={(o) => { if (!o) { setReset(null); setReason(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('resetTitle')}</DialogTitle>
            <DialogDescription>
              {reset?.attemptKey ? t('resetOne', { name: reset.label }) : t('resetAll', { name: reset?.label ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="corrections-reset-reason">{t('reason')}</Label>
            <Textarea
              id="corrections-reset-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              placeholder={t('reasonPlaceholder')}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setReset(null); setReason(''); }}>{t('cancel')}</Button>
            <Button type="button" onClick={() => void confirmReset()} disabled={resetting || reason.trim().length < 5}>
              {resetting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('resetConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
