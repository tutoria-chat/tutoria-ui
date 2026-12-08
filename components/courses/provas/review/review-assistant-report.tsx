'use client';

/**
 * Guarded score: how often the professors kept or changed the assistant's
 * suggested grade, per exam and per question. For monitoring agreement and bias
 * (CNE/CP 1/2026 high-risk safeguards) — never a ranking of professors.
 */
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiClient } from '@/lib/api';
import type { ExamAssistantReport } from '@/lib/types';
import { formatPoints } from '../exam-utils';
import { apiMessage } from './review-window';

interface ReviewAssistantReportProps {
  examId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReviewAssistantReport({ examId, open, onOpenChange }: ReviewAssistantReportProps) {
  const t = useTranslations('provas.review.report');
  const [report, setReport] = useState<ExamAssistantReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError(null);
    apiClient.getExamAssistantReport(examId)
      .then((data) => { if (alive) setReport(data); })
      .catch((err) => {
        console.error('Assistant report failed:', err);
        if (alive) setError(apiMessage(err, t('loadError')));
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [examId, open, reloadKey, t]);

  const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
  const diff = (n: number | null | undefined) => (n == null ? '—' : formatPoints(n));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        {loading && !report ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner size="lg" className="text-primary" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw className="mr-2 h-4 w-4" />
              {t('retry')}
            </Button>
          </div>
        ) : report && report.suggestions === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</p>
        ) : report ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat label={t('suggestions')} value={String(report.suggestions)} />
              <Stat label={t('accepted')} value={`${report.accepted} (${pct(report.accepted, report.suggestions)}%)`} />
              <Stat label={t('changed')} value={`${report.changed} (${pct(report.changed, report.suggestions)}%)`} />
              <Stat label={t('raised')} value={String(report.raised)} />
              <Stat label={t('lowered')} value={String(report.lowered)} />
              <Stat label={t('avgAbsDifference')} value={diff(report.avgAbsDifference)} />
            </dl>

            {report.questions.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('question')}</TableHead>
                    <TableHead className="text-right">{t('suggestions')}</TableHead>
                    <TableHead className="text-right">{t('accepted')}</TableHead>
                    <TableHead className="text-right">{t('changed')}</TableHead>
                    <TableHead className="text-right">{t('avgAbsDifferenceShort')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...report.questions].sort((a, b) => a.position - b.position).map((q) => (
                    <TableRow key={q.questionId}>
                      <TableCell>{t('questionNumber', { position: q.position })}</TableCell>
                      <TableCell className="text-right tabular-nums">{q.suggestions}</TableCell>
                      <TableCell className="text-right tabular-nums">{q.accepted}</TableCell>
                      <TableCell className="text-right tabular-nums">{q.changed}</TableCell>
                      <TableCell className="text-right tabular-nums">{diff(q.avgAbsDifference)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <p className="text-xs text-muted-foreground">{t('note')}</p>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
