/**
 * Provas (graded exams) grade exports built in the browser.
 * The PDF comes from GET /api/exams/{id}/gradebook; CSV/XLSX come ready from the API.
 * Labels are passed in already translated (same pattern as export-utils.ts).
 */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ExamGradebook, ExamGradebookRow } from './types';

export interface ExamGradebookPdfLabels {
  course: string;
  generated: string;
  matricula: string;
  name: string;
  attempt: string;
  situation: string;
  /** Column header for question n, e.g. "Q{n}" already resolved per column by the caller. */
  questionHeader: (position: number) => string;
  score: string;
  max: string;
  percent: string;
  released: string;
  situationReleased: string;
  situationApproved: string;
  situationInProgress: string;
  situationExpired: string;
  situationSubmitted: string;
  empty: string;
}

/** Saves a Blob as a file download. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Same slug rule as the API's export filename: notas-{title-slug}-{examId}.{ext}. */
export function examExportFileName(title: string, examId: number, extension: string): string {
  let slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length > 50) slug = slug.slice(0, 50).replace(/^-|-$/g, '');
  return `notas-${slug || 'prova'}-${examId}.${extension}`;
}

function situation(row: ExamGradebookRow, labels: ExamGradebookPdfLabels): string {
  if (row.releasedAt) return labels.situationReleased;
  if (row.reviewStatus === 'approved') return labels.situationApproved;
  if (row.status === 'in_progress') return labels.situationInProgress;
  if (row.status === 'expired') return labels.situationExpired;
  return labels.situationSubmitted;
}

/** Landscape A4 gradebook: one row per attempt, per-question points, confirmed grade. */
export function exportExamGradebookToPDF(book: ExamGradebook, labels: ExamGradebookPdfLabels, locale: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const pct = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '—' : num.format(n));
  const fmtDate = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : dateTime.format(d);
  };

  let y = 16;
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(book.title, pageWidth / 2, y, { align: 'center', maxWidth: pageWidth - 28 });
  y += 8;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const courseLine = book.courseCode && book.courseCode !== book.courseName
    ? `${book.courseName} (${book.courseCode})`
    : book.courseName;
  doc.text(`${labels.course}: ${courseLine}`, pageWidth / 2, y, { align: 'center', maxWidth: pageWidth - 28 });
  y += 5;
  doc.text(`${labels.generated}: ${dateTime.format(new Date())}`, pageWidth / 2, y, { align: 'center' });
  y += 7;

  const questions = [...book.questions].sort((a, b) => a.position - b.position);
  const head = [[
    labels.matricula,
    labels.name,
    labels.attempt,
    labels.situation,
    ...questions.map((q) => labels.questionHeader(q.position)),
    labels.score,
    labels.max,
    labels.percent,
    labels.released,
  ]];

  const body = book.rows.map((row) => [
    row.matricula || '—',
    row.name,
    String(row.attemptNumber),
    situation(row, labels),
    ...questions.map((q) => fmtNum(row.questionPoints?.[String(q.id)])),
    fmtNum(row.score),
    fmtNum(row.maxScore),
    row.percent === null || row.percent === undefined ? '—' : `${pct.format(row.percent)}%`,
    fmtDate(row.releasedAt),
  ]);

  if (body.length === 0) {
    doc.text(labels.empty, 14, y + 4);
  } else {
    const firstQuestionCol = 4;
    const columnStyles: Record<number, { halign: 'right' | 'center'; cellWidth?: number | 'auto' | 'wrap' }> = {
      2: { halign: 'center' },
    };
    questions.forEach((_, i) => { columnStyles[firstQuestionCol + i] = { halign: 'right' }; });
    const after = firstQuestionCol + questions.length;
    columnStyles[after] = { halign: 'right' };
    columnStyles[after + 1] = { halign: 'right' };
    columnStyles[after + 2] = { halign: 'right' };

    autoTable(doc, {
      startY: y,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 1.5, overflow: 'linebreak' },
      columnStyles,
      margin: { left: 10, right: 10 },
      // Many questions: continue the extra columns on the next page, repeating Matrícula + Nome.
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: [0, 1],
    });
  }

  doc.save(examExportFileName(book.title, book.examId, 'pdf'));
}
