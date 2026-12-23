'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Copy, FolderOpen, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { apiClient } from '@/lib/api';
import type { PricingSimulationSummary } from '@/lib/types';
import { usePricingLabels } from './use-pricing-labels';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenSimulation: (id: number) => void;
}

/** Saved simulations: reopen, duplicate, delete. */
export function SavedSimulationsDialog({ open, onOpenChange, onOpenSimulation }: Props) {
  const { t, locale } = usePricingLabels();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<PricingSimulationSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [toDelete, setToDelete] = useState<PricingSimulationSummary | null>(null);
  const date = new Intl.DateTimeFormat(locale === 'pt-br' ? 'pt-BR' : locale, { dateStyle: 'short', timeStyle: 'short' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.getPricingSimulations({ search: search || undefined, page: 1, size: 50 });
      setItems(res.items);
    } catch {
      toast.error(t('saved.loadError'));
    } finally {
      setLoading(false);
    }
  }, [search, t]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [open, load]);

  const duplicate = async (id: number) => {
    try {
      const copy = await apiClient.duplicatePricingSimulation(id);
      toast.success(t('saved.duplicated', { number: copy.number }));
      void load();
    } catch {
      toast.error(t('saved.actionError'));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await apiClient.deletePricingSimulation(toDelete.id);
      toast.success(t('saved.deleted'));
      setToDelete(null);
      void load();
    } catch {
      toast.error(t('saved.actionError'));
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('saved.title')}</DialogTitle>
            <DialogDescription>{t('saved.description')}</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-8" aria-label={t('saved.search')} placeholder={t('saved.search')} value={search}
              onChange={(e) => setSearch(e.target.value)} />
          </div>
          {loading && <div className="flex justify-center py-6"><LoadingSpinner size="md" /></div>}
          {!loading && items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t('saved.empty')}</p>}
          {!loading && items.length > 0 && (
            <ul className="divide-y rounded-md border">
              {items.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t('saved.number', { number: s.number })} · {s.institutionName}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.createdAt ? date.format(new Date(s.createdAt)) : ''}{s.createdByName ? ` · ${t('saved.by', { name: s.createdByName })}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => onOpenSimulation(s.id)}>
                      <FolderOpen aria-hidden="true" className="mr-1 h-3.5 w-3.5" />{t('saved.reopen')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => duplicate(s.id)} aria-label={t('saved.duplicateOf', { number: s.number })}>
                      <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setToDelete(s)} aria-label={t('saved.deleteOf', { number: s.number })}>
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        onConfirm={remove}
        title={t('saved.deleteTitle')}
        description={toDelete ? t('saved.deleteConfirm', { number: toDelete.number, name: toDelete.institutionName }) : ''}
        confirmText={t('saved.delete')}
        variant="destructive"
      />
    </>
  );
}
