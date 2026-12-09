'use client';

/**
 * "Exportar notas": Excel (.xlsx) and CSV come ready from the API (fetched with the
 * JWT and saved as a blob); the PDF is built here from the gradebook.
 */
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, Download, FileSpreadsheet, FileText, Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import { exportExamGradebookToPDF, saveBlob } from '@/lib/exam-export';
import type { ExamExportFormat } from '@/lib/types';

type ExportKind = ExamExportFormat | 'pdf';

interface ExamExportMenuProps {
  examId: number;
  disabled?: boolean;
}

export function ExamExportMenu({ examId, disabled }: ExamExportMenuProps) {
  const t = useTranslations('provas.export');
  const locale = useLocale();
  const [busy, setBusy] = useState<ExportKind | null>(null);

  const exportFile = async (format: ExamExportFormat) => {
    setBusy(format);
    try {
      const { blob, filename } = await apiClient.exportExamGrades(examId, format);
      saveBlob(blob, filename);
      toast.success(t('success'));
    } catch (err) {
      console.error('Failed to export exam grades:', err);
      toast.error(t('error'));
    } finally {
      setBusy(null);
    }
  };

  const exportPdf = async () => {
    setBusy('pdf');
    try {
      const book = await apiClient.getExamGradebook(examId);
      exportExamGradebookToPDF(book, {
        course: t('pdf.course'),
        generated: t('pdf.generated'),
        matricula: t('pdf.matricula'),
        name: t('pdf.name'),
        attempt: t('pdf.attempt'),
        situation: t('pdf.situation'),
        questionHeader: (position) => t('pdf.question', { n: position }),
        score: t('pdf.score'),
        max: t('pdf.max'),
        percent: t('pdf.percent'),
        released: t('pdf.released'),
        situationReleased: t('pdf.situationReleased'),
        situationApproved: t('pdf.situationApproved'),
        situationInProgress: t('pdf.situationInProgress'),
        situationExpired: t('pdf.situationExpired'),
        situationSubmitted: t('pdf.situationSubmitted'),
        empty: t('pdf.empty'),
      }, locale);
      toast.success(t('success'));
    } catch (err) {
      console.error('Failed to build exam grades PDF:', err);
      toast.error(t('error'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled || busy !== null}>
          {busy ? <LoadingSpinner size="sm" className="mr-2" /> : <Download className="mr-2 h-4 w-4" />}
          {t('button')}
          <ChevronDown className="ml-1.5 h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void exportFile('xlsx')}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          {t('xlsx')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void exportFile('csv')}>
          <Table2 className="mr-2 h-4 w-4" />
          {t('csv')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void exportPdf()}>
          <FileText className="mr-2 h-4 w-4" />
          {t('pdf.label')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
