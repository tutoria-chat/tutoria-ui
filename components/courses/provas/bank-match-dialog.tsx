'use client';

/**
 * Warning shown when an exam question matches (or comes from) the practice quiz
 * bank: students may have practiced with it. The professor decides; on confirm
 * the caller re-sends with `acknowledgeBankMatch: true`.
 */
import { useTranslations } from 'next-intl';
import { AlertTriangle, Loader2 } from 'lucide-react';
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

interface BankMatchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The similar bank question (single add/edit). Omit for the import flow. */
  bankQuestionText?: string | null;
  /** Import flow: every question comes from the bank. */
  isImport?: boolean;
  busy?: boolean;
  onConfirm: () => void;
}

export function BankMatchDialog({
  open,
  onOpenChange,
  bankQuestionText,
  isImport = false,
  busy = false,
  onConfirm,
}: BankMatchDialogProps) {
  const t = useTranslations('provas.bankMatch');
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
            {isImport ? t('importTitle') : t('title')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isImport ? t('importDescription') : t('description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!isImport && bankQuestionText && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <p className="text-xs font-medium text-muted-foreground mb-1">{t('bankQuestion')}</p>
            <blockquote className="whitespace-pre-wrap line-clamp-6">{bankQuestionText}</blockquote>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(e) => {
              // Keep the dialog open while the re-send runs; the caller closes it.
              e.preventDefault();
              onConfirm();
            }}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
