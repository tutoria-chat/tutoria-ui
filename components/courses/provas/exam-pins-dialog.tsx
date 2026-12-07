'use client';

/**
 * "PINs dos alunos": the course roster with PIN status, bulk generation for
 * students without one, per-student "Novo PIN" / "Desbloquear".
 *
 * The plaintext PINs exist ONLY in the generate response: they're kept in
 * component state while the result view is open (CSV / print happen fully
 * client-side) and dropped when the professor leaves it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AlertTriangle, Download, KeyRound, Loader2, Lock, Printer, Search, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiClient } from '@/lib/api';
import type { ExamPinGenerated, ExamPinRosterItem } from '@/lib/types';
import { formatExamDateTime } from './exam-utils';

interface ExamPinsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: number;
  courseName?: string;
}

function isLocked(item: ExamPinRosterItem): boolean {
  return !!item.lockedUntil && new Date(item.lockedUntil).getTime() > Date.now();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value: string | null | undefined): string {
  return `"${(value ?? '').replace(/"/g, '""')}"`;
}

export function ExamPinsDialog({ open, onOpenChange, courseId, courseName }: ExamPinsDialogProps) {
  const t = useTranslations('provas.pins');
  const tCommon = useTranslations('provas');
  const locale = useLocale();

  const [roster, setRoster] = useState<ExamPinRosterItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [sendEmail, setSendEmail] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<ExamPinGenerated[] | null>(null);
  const [regenTarget, setRegenTarget] = useState<ExamPinRosterItem | null>(null);
  const [unlockingId, setUnlockingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setRoster(await apiClient.getExamPins(courseId));
    } catch (err) {
      console.error('Failed to load exam PIN roster:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    if (open) {
      setResult(null);
      setSearch('');
      setSendEmail(false);
      void load();
    } else {
      // Never keep plaintext PINs around once the dialog is closed.
      setResult(null);
    }
  }, [open, load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter((r) =>
      [r.name, r.matricula, r.email].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [roster, search]);

  const withPin = roster.filter((r) => r.hasPin).length;
  const missing = roster.length - withPin;

  const generate = async (studentIds: number[] | null, regenerate: boolean) => {
    setGenerating(true);
    try {
      const generated = await apiClient.generateExamPins({ courseId, studentIds, regenerate, sendEmail });
      setResult(generated ?? []);
      setRegenTarget(null);
      void load();
    } catch (err) {
      console.error('Failed to generate exam PINs:', err);
      toast.error(err instanceof Error && err.message ? err.message : t('generateError'));
      setRegenTarget(null);
    } finally {
      setGenerating(false);
    }
  };

  const unlock = async (item: ExamPinRosterItem) => {
    setUnlockingId(item.studentId);
    try {
      await apiClient.unlockExamPin(item.studentId, courseId);
      toast.success(t('unlocked'));
      void load();
    } catch (err) {
      console.error('Failed to unlock exam PIN:', err);
      toast.error(t('unlockError'));
    } finally {
      setUnlockingId(null);
    }
  };

  const downloadCsv = () => {
    if (!result?.length) return;
    const header = [t('student'), t('matricula'), t('email'), t('pin')].map(csvCell).join(',');
    // ="012345" keeps Excel from dropping the PIN's leading zeros.
    const rows = result.map((r) => [csvCell(r.name), csvCell(r.matricula), csvCell(r.email), `="${r.pin}"`].join(','));
    // BOM so Excel opens the accents correctly.
    const blob = new Blob(['﻿' + [header, ...rows].join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
      link.href = url;
      link.download = `${t('csvFileName')}-${new Date().toISOString().slice(0, 10)}.csv`;
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
    } finally {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const print = () => {
    if (!result?.length) return;
    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) {
      toast.error(t('printBlocked'));
      return;
    }
    const slips = result
      .map(
        (r) => `<section class="slip">
  <h2>${escapeHtml(t('printTitle'))}</h2>
  ${courseName ? `<p class="course">${escapeHtml(courseName)}</p>` : ''}
  <p class="name">${escapeHtml(r.name)}</p>
  <p class="meta">${r.matricula ? `${escapeHtml(t('matricula'))}: ${escapeHtml(r.matricula)}` : ''}</p>
  <p class="pin">${escapeHtml(r.pin)}</p>
  <p class="hint">${escapeHtml(t('printInstructions'))}</p>
</section>`,
      )
      .join('\n');
    win.document.open();
    win.document.write(`<!DOCTYPE html><html lang="${escapeHtml(locale)}"><head><meta charset="utf-8">
<title>${escapeHtml(t('title'))}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; margin: 16px; color: #111; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .slip { border: 1px dashed #888; border-radius: 6px; padding: 14px 16px; break-inside: avoid; page-break-inside: avoid; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: #555; margin: 0 0 6px; }
  .course { font-size: 12px; color: #555; margin: 0 0 8px; }
  .name { font-size: 16px; font-weight: 600; margin: 0; }
  .meta { font-size: 12px; color: #555; margin: 2px 0 10px; min-height: 1em; }
  .pin { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 30px; font-weight: 700; letter-spacing: .3em; margin: 0 0 8px; }
  .hint { font-size: 11px; color: #555; margin: 0; }
  @media print { body { margin: 0; } }
</style></head><body><div class="grid">${slips}</div></body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  const closeResult = () => setResult(null);

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !generating && onOpenChange(o)}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              {result ? t('resultTitle') : t('title')}
            </DialogTitle>
            {!result && <DialogDescription>{t('description')}</DialogDescription>}
          </DialogHeader>

          {result ? (
            <div className="flex min-h-0 flex-col gap-3">
              {result.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t('resultEmpty')}</p>
              ) : (
                <>
                  <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{t('resultWarning')}</span>
                  </div>
                  <div className="min-h-0 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('student')}</TableHead>
                          <TableHead>{t('matricula')}</TableHead>
                          <TableHead>{t('pin')}</TableHead>
                          <TableHead>{t('emailed')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {result.map((r) => (
                          <TableRow key={r.studentId}>
                            <TableCell className="font-medium">{r.name}</TableCell>
                            <TableCell className="text-muted-foreground">{r.matricula || '—'}</TableCell>
                            <TableCell className="font-mono text-base tracking-widest">{r.pin}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {r.emailed ? t('emailedYes') : t('emailedNo')}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
              <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                {result.length > 0 && (
                  <>
                    <Button variant="outline" onClick={downloadCsv}>
                      <Download className="mr-2 h-4 w-4" />
                      {t('downloadCsv')}
                    </Button>
                    <Button variant="outline" onClick={print}>
                      <Printer className="mr-2 h-4 w-4" />
                      {t('print')}
                    </Button>
                  </>
                )}
                <Button onClick={closeResult}>{t('backToList')}</Button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border bg-muted/30 p-3">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <Checkbox checked={sendEmail} onCheckedChange={(v) => setSendEmail(v === true)} />
                    {t('sendEmail')}
                  </label>
                  <p className="text-xs text-muted-foreground">{t('sendEmailHelp')}</p>
                  <p className="text-xs text-muted-foreground">{t('regenWarning')}</p>
                </div>
                <Button onClick={() => void generate(null, false)} disabled={generating || loading || missing === 0}>
                  {generating && !regenTarget && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t('generateMissing')}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('search')}
                    className="pl-8"
                    aria-label={t('search')}
                  />
                </div>
                {roster.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {missing === 0 ? t('allHavePins') : t('summary', { withPin, total: roster.length })}
                  </span>
                )}
              </div>

              {loading && roster.length === 0 ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : failed ? (
                <p className="py-8 text-center text-sm text-destructive">{t('loadError')}</p>
              ) : roster.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</p>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">{t('noResults')}</p>
              ) : (
                <div className="min-h-0 overflow-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('student')}</TableHead>
                        <TableHead>{t('matricula')}</TableHead>
                        <TableHead>{t('pinStatus')}</TableHead>
                        <TableHead className="text-right" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((r) => {
                        const locked = isLocked(r);
                        return (
                          <TableRow key={r.studentId}>
                            <TableCell>
                              <div className="font-medium">{r.name}</div>
                              {r.email && <div className="text-xs text-muted-foreground">{r.email}</div>}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{r.matricula || '—'}</TableCell>
                            <TableCell>
                              {locked ? (
                                <Badge
                                  variant="outline"
                                  className="gap-1 text-xs border-destructive/40 text-destructive"
                                  title={t('lockedHelp')}
                                >
                                  <Lock className="h-3 w-3" />
                                  {t('locked', { time: formatExamDateTime(r.lockedUntil, locale) })}
                                </Badge>
                              ) : r.hasPin ? (
                                <Badge variant="secondary" className="text-xs" title={r.issuedAt ? formatExamDateTime(r.issuedAt, locale) : undefined}>
                                  {t('hasPin')}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-xs text-muted-foreground">{t('noPin')}</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              {locked && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => void unlock(r)}
                                  disabled={unlockingId === r.studentId}
                                >
                                  {unlockingId === r.studentId ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Unlock className="mr-1.5 h-3.5 w-3.5" />
                                  )}
                                  {t('unlock')}
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={generating}
                                onClick={() => (r.hasPin ? setRegenTarget(r) : void generate([r.studentId], false))}
                              >
                                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                                {t('newPin')}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!regenTarget} onOpenChange={(o) => !o && !generating && setRegenTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('newPinTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('newPinDescription', { name: regenTarget?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={generating}>{tCommon('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={generating}
              onClick={(e) => {
                e.preventDefault();
                if (regenTarget) void generate([regenTarget.studentId], true);
              }}
            >
              {generating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('newPinConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
