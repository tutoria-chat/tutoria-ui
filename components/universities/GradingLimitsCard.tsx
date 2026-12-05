'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import type { GradingExtraAllowance, GradingLimits } from '@/lib/types';

/**
 * Super_admin-only: AI grading re-analysis limits of an institution.
 * A re-analysis is a run that re-sends answers already analysed for a quiz; first
 * analyses and new answers are free. Limits are never unlimited (min 1). Extra
 * re-analyses for one quiz are granted by Tutoria staff and charged: the list below
 * is the billing record.
 */
export function GradingLimitsCard({ universityId }: { universityId: number }) {
  const t = useTranslations('universities.gradingLimits');
  const [data, setData] = useState<GradingLimits | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [daily, setDaily] = useState('3');
  const [total, setTotal] = useState('10');
  const [savingLimits, setSavingLimits] = useState(false);
  const [quizKey, setQuizKey] = useState('');
  const [extra, setExtra] = useState('5');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [granting, setGranting] = useState(false);
  const [toDelete, setToDelete] = useState<GradingExtraAllowance | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    apiClient.getGradingLimits(universityId)
      .then((d) => {
        setData(d);
        setDaily(String(d.dailyLimit));
        setTotal(String(d.totalLimit));
        setError('');
      })
      .catch(() => setError(t('loadError')))
      .finally(() => setLoading(false));
  }, [universityId, t]);

  useEffect(() => { load(); }, [load]);

  const quizOptions = useMemo(() => (data?.quizzes || []).map((q) => ({
    value: `${q.externalCourseId}|${q.externalQuizId}`,
    label: t('quizOption', { course: q.courseName || String(q.externalCourseId), quiz: q.externalQuizId }),
  })), [data, t]);

  const dailyNum = Number(daily);
  const totalNum = Number(total);
  const limitsValid = Number.isInteger(dailyNum) && dailyNum >= 1 && dailyNum <= 50
    && Number.isInteger(totalNum) && totalNum >= 1 && totalNum <= 500;
  const limitsChanged = !!data && (dailyNum !== data.dailyLimit || totalNum !== data.totalLimit);

  const saveLimits = async () => {
    setSavingLimits(true);
    try {
      await apiClient.updateGradingLimits(universityId, { dailyLimit: dailyNum, totalLimit: totalNum });
      toast.success(t('saved'));
      load();
    } catch {
      toast.error(t('saveError'));
    } finally {
      setSavingLimits(false);
    }
  };

  const extraNum = Number(extra);
  const priceNum = Number(price.replace(',', '.'));
  const grantValid = !!quizKey && Number.isInteger(extraNum) && extraNum >= 1 && extraNum <= 500
    && price.trim() !== '' && !Number.isNaN(priceNum) && priceNum >= 0;

  const grant = async () => {
    const [courseId, quizId] = quizKey.split('|').map(Number);
    setGranting(true);
    try {
      await apiClient.grantGradingExtra(universityId, {
        externalCourseId: courseId, quizCmid: quizId, extraReanalyses: extraNum, priceBRL: priceNum,
        note: note.trim() || undefined,
      });
      toast.success(t('granted'));
      setQuizKey(''); setExtra('5'); setPrice(''); setNote('');
      load();
    } catch {
      toast.error(t('grantError'));
    } finally {
      setGranting(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await apiClient.deleteGradingExtra(universityId, toDelete.id);
      toast.success(t('deleted'));
      load();
    } catch {
      toast.error(t('deleteError'));
    } finally {
      setToDelete(null);
    }
  };

  const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const when = (v?: string | null) => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

  return (
    <Card className="max-w-4xl w-full">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading && !data ? <LoadingSpinner /> : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : data && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label htmlFor="gl-daily" className="block text-sm font-medium mb-1">{t('dailyLabel')}</label>
                <Input id="gl-daily" type="number" min={1} max={50} value={daily} onChange={(e) => setDaily(e.target.value)} />
              </div>
              <div>
                <label htmlFor="gl-total" className="block text-sm font-medium mb-1">{t('totalLabel')}</label>
                <Input id="gl-total" type="number" min={1} max={500} value={total} onChange={(e) => setTotal(e.target.value)} />
              </div>
              <Button type="button" onClick={saveLimits} disabled={!limitsValid || !limitsChanged || savingLimits}>
                {savingLimits && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t('saveLimits')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground -mt-3">{t('limitsHelp')}</p>

            <div>
              <h3 className="text-sm font-semibold mb-2">{t('usageTitle')}</h3>
              {data.quizzes.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('noUsage')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b">
                        <th className="py-2 pr-2">{t('colQuiz')}</th>
                        <th className="py-2 pr-2 text-right">{t('colRuns')}</th>
                        <th className="py-2 pr-2 text-right">{t('colToday')}</th>
                        <th className="py-2 pr-2 text-right">{t('colTotal')}</th>
                        <th className="py-2 pr-2">{t('colLast')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.quizzes.map((q) => (
                        <tr key={`${q.externalCourseId}|${q.externalQuizId}`} className="border-b last:border-0">
                          <td className="py-2 pr-2">{q.courseName || q.externalCourseId} · {t('quizShort', { quiz: q.externalQuizId })}</td>
                          <td className="py-2 pr-2 text-right">{q.runs}</td>
                          <td className={`py-2 pr-2 text-right ${q.reanalysesToday >= q.dailyLimit ? 'text-destructive font-medium' : ''}`}>{q.reanalysesToday} / {q.dailyLimit}</td>
                          <td className={`py-2 pr-2 text-right ${q.reanalysesTotal >= q.totalLimit ? 'text-destructive font-medium' : ''}`}>
                            {q.reanalysesTotal} / {q.totalLimit}{q.extraGranted > 0 ? ` (+${q.extraGranted})` : ''}
                          </td>
                          <td className="py-2 pr-2">{when(q.lastRunAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="border rounded-md p-4 space-y-3">
              <h3 className="text-sm font-semibold">{t('grantTitle')}</h3>
              <p className="text-xs text-muted-foreground">{t('grantHelp')}</p>
              <div>
                <label className="block text-sm font-medium mb-1">{t('quizLabel')}</label>
                <Combobox
                  options={quizOptions}
                  value={quizKey}
                  onValueChange={setQuizKey}
                  placeholder={t('quizPlaceholder')}
                  searchPlaceholder={t('quizSearch')}
                  emptyMessage={t('quizEmpty')}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="gl-extra" className="block text-sm font-medium mb-1">{t('extraLabel')}</label>
                  <Input id="gl-extra" type="number" min={1} max={500} value={extra} onChange={(e) => setExtra(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="gl-price" className="block text-sm font-medium mb-1">{t('priceLabel')}</label>
                  <Input id="gl-price" inputMode="decimal" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="gl-note" className="block text-sm font-medium mb-1">{t('noteLabel')}</label>
                  <Input id="gl-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
              <Button type="button" onClick={grant} disabled={!grantValid || granting}>
                {granting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t('grantButton')}
              </Button>
            </div>

            <div>
              <h3 className="text-sm font-semibold mb-2">{t('extrasTitle')}</h3>
              {data.extras.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('noExtras')}</p>
              ) : (
                <ul className="divide-y text-sm">
                  {data.extras.map((e) => (
                    <li key={e.id} className="py-2 flex items-center justify-between gap-3">
                      <span>
                        {t('extraLine', { extra: e.extraReanalyses, course: e.externalCourseId, quiz: e.externalQuizId, price: brl(e.priceBRL), date: when(e.createdAt) })}
                        {e.note ? <span className="text-muted-foreground"> · {e.note}</span> : null}
                      </span>
                      <Button type="button" variant="ghost" size="sm" aria-label={t('delete')} onClick={() => setToDelete(e)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </CardContent>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => { if (!o) setToDelete(null); }}
        title={t('deleteTitle')}
        description={t('deleteDescription')}
        confirmText={t('delete')}
        onConfirm={remove}
        variant="destructive"
      />
    </Card>
  );
}
