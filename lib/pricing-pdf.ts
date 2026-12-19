/**
 * "Simulação de investimento": the customer PDF of the Calculadora (A4 portrait, Tutoria branding),
 * built with jspdf + autotable like exam-export.ts. Labels come in already translated.
 *
 * It prints ONLY what a customer may see: price per type of student, totals, setup, limits,
 * corrections and the schedule. Never blocks, the platform value, expected messages, minimums,
 * break-even, costs, vendors, percentages or any e-mail other than servico@tutoria40.com.br.
 */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { integer, money } from './pricing';
import type { PricingScenario, StudentCounts, StudentType } from './types';

const PURPLE: [number, number, number] = [0x5e, 0x17, 0xeb];
const CYAN: [number, number, number] = [0x5c, 0xe1, 0xe6];
const INK: [number, number, number] = [0x1f, 0x1f, 0x2e];
const MUTED: [number, number, number] = [0x6b, 0x6b, 0x7b];

export interface SimulationPdfLabels {
  title: string;
  number: (n: string) => string;
  date: (d: string) => string;
  validity: string;
  preparedBy: (name: string) => string;
  institution: string;
  dataTitle: string;
  modules: string;
  modulesChat: string;
  modulesGrading: string;
  length: string;
  lengthValue: (months: number) => string;
  types: Record<StudentType, string>;
  scenarioTitle: (s: PricingScenario) => string;
  typeCol: string;
  quantity: string;
  price: string;
  value: string;
  total: string;
  monthly: string;
  contract: string;
  setup: string;
  setupNone: string;
  totalWithSetup: string;
  includedTitle: string;
  includedMessages: (limit: string) => string;
  includedUnlimited: string;
  includedCorrections: (count: string) => string;
  includedCorrectionsUnlimited: string;
  includedIntegrity: string;
  /** Correction attempts per student test of the scenario's mode (null = catalog not loaded: line omitted). */
  includedAttempts: (mode: PricingScenario['mode']) => string | null;
  compareTitle: string;
  scheduleTitle: (scenario: string) => string;
  month: string;
  setupCol: string;
  monthlyCol: string;
  totalCol: string;
  totalRow: string;
  conditionsTitle: string;
  conditions: string[];
  contact: string;
  footer: (number: string, page: number, pages: number) => string;
}

export interface SimulationPdfData {
  number: number;
  institution: string;
  date: Date;
  preparedBy: string;
  students: StudentCounts;
  lengthMonths: number;
  /** Up to 4; the first one gets the payment schedule. */
  scenarios: PricingScenario[];
}

/** Builds the document (call .save(fileName) or .output() on it). */
export function buildSimulationPdf(data: SimulationPdfData, labels: SimulationPdfLabels, locale: string,
  logoDataUrl?: string | null): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const brl = money(locale);
  const int = integer(locale);
  const dateText = new Intl.DateTimeFormat(locale === 'pt-br' ? 'pt-BR' : locale, { dateStyle: 'long' }).format(data.date);
  const number = String(data.number).padStart(5, '0');
  const scenarios = data.scenarios.slice(0, 4);

  // ---- 1. Header ----
  doc.setFillColor(...PURPLE);
  doc.rect(0, 0, pageWidth, 3, 'F');
  doc.setFillColor(...CYAN);
  doc.rect(0, 3, pageWidth, 1.2, 'F');
  let y = 14;
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', margin, y - 4, 42, 15);
    } catch {
      // A broken logo must not stop the export.
    }
  }
  doc.setTextColor(...PURPLE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(labels.title, pageWidth - margin, y + 2, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text([labels.number(number), labels.date(dateText), labels.validity, labels.preparedBy(data.preparedBy)],
    pageWidth - margin, y + 8, { align: 'right' });
  y += 28;
  doc.setTextColor(...INK);
  doc.setFontSize(10);
  doc.text(labels.institution, margin, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(data.institution, margin, y + 6);
  y += 14;

  const sectionTitle = (text: string) => {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...PURPLE);
    const lines = doc.splitTextToSize(text, pageWidth - margin * 2) as string[];
    doc.text(lines, margin, y);
    y += (lines.length - 1) * 5.2;
    doc.setDrawColor(...CYAN);
    doc.setLineWidth(0.6);
    doc.line(margin, y + 1.6, margin + 24, y + 1.6);
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'normal');
    y += 5;
  };
  const table = (head: string[][], body: (string | number)[][], foot?: string[][], columnStyles?: Record<number, object>) => {
    autoTable(doc, {
      startY: y,
      head,
      body: body.map((r) => r.map(String)),
      foot,
      margin: { left: margin, right: margin, bottom: 18 },
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 2, textColor: INK, lineColor: [225, 225, 235] },
      headStyles: { fillColor: PURPLE, textColor: [255, 255, 255], fontStyle: 'bold' },
      footStyles: { fillColor: [243, 240, 253], textColor: INK, fontStyle: 'bold' },
      columnStyles,
      // Number columns are right-aligned in the header and the total row too.
      didParseCell: (cell) => {
        const style = columnStyles?.[cell.column.index] as { halign?: 'left' | 'center' | 'right' } | undefined;
        if (style?.halign && cell.section !== 'body') cell.cell.styles.halign = style.halign;
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 6;
  };
  const right = { halign: 'right' as const };

  // ---- 2. Dados da simulação ----
  sectionTitle(labels.dataTitle);
  const s = data.students;
  const typeRows = (['chatOnly', 'both', 'gradingOnly'] as StudentType[])
    .filter((t) => s[t] > 0)
    .map((t) => [labels.types[t], int(s[t])]);
  const modules = [s.chatOnly + s.both > 0 ? labels.modulesChat : null, s.both + s.gradingOnly > 0 ? labels.modulesGrading : null]
    .filter(Boolean)
    .join(' · ');
  table([], [
    ...typeRows,
    [labels.modules, modules],
    [labels.length, labels.lengthValue(data.lengthMonths)],
  ], undefined, { 1: right });

  // ---- 3. One block per scenario ----
  for (const scenario of scenarios) {
    sectionTitle(labels.scenarioTitle(scenario));
    table(
      [[labels.typeCol, labels.quantity, labels.price, labels.value]],
      scenario.lines.map((l) => [labels.types[l.type], int(l.students), brl(l.pricePerStudent), brl(l.monthlyTotal)]),
      undefined,
      { 1: right, 2: right, 3: right },
    );
    table([], [
      [labels.monthly, brl(scenario.monthlyTotal)],
      [labels.contract, brl(scenario.contractTotal)],
      [labels.setup, scenario.chargeSetup ? brl(scenario.setupFee) : labels.setupNone],
      [labels.totalWithSetup, brl(scenario.totalWithSetup)],
    ], undefined, { 0: { fontStyle: 'bold' }, 1: right });

    const included: string[] = [];
    if (s.chatOnly + s.both > 0) {
      included.push(scenario.messageLimit ? labels.includedMessages(int(scenario.messageLimit)) : labels.includedUnlimited);
    }
    if (s.both + s.gradingOnly > 0) {
      included.push(scenario.correctionsIncluded !== null && scenario.correctionsIncluded !== undefined
        ? labels.includedCorrections(int(scenario.correctionsIncluded))
        : labels.includedCorrectionsUnlimited);
      const attempts = labels.includedAttempts(scenario.mode);
      if (attempts) included.push(attempts);
      included.push(labels.includedIntegrity);
    }
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(labels.includedTitle, margin, y);
    doc.setFont('helvetica', 'normal');
    y += 4.5;
    for (const line of included) {
      doc.text(`•  ${line}`, margin + 2, y);
      y += 4.5;
    }
    y += 3;
  }

  // ---- 4. Comparativo ----
  if (scenarios.length > 1) {
    sectionTitle(labels.compareTitle);
    const rows: string[][] = [];
    for (const t of ['chatOnly', 'both', 'gradingOnly'] as StudentType[]) {
      if (s[t] === 0) continue;
      rows.push([labels.types[t], ...scenarios.map((sc) => brl(sc.prices[t]))]);
    }
    rows.push([labels.monthly, ...scenarios.map((sc) => brl(sc.monthlyTotal))]);
    rows.push([labels.contract, ...scenarios.map((sc) => brl(sc.contractTotal))]);
    rows.push([labels.totalWithSetup, ...scenarios.map((sc) => brl(sc.totalWithSetup))]);
    const colStyles: Record<number, object> = {};
    scenarios.forEach((_, i) => (colStyles[i + 1] = right));
    table([['', ...scenarios.map((sc) => labels.scenarioTitle(sc))]], rows, undefined, colStyles);
  }

  // ---- 5. Cronograma de pagamentos (first scenario) ----
  if (scenarios.length > 0) {
    const first = scenarios[0];
    sectionTitle(labels.scheduleTitle(labels.scenarioTitle(first)));
    table(
      [[labels.month, labels.setupCol, labels.monthlyCol, labels.totalCol]],
      first.schedule.map((r) => [String(r.month), r.setup > 0 ? brl(r.setup) : '—', brl(r.monthly), brl(r.total)]),
      [[labels.totalRow, first.chargeSetup ? brl(first.setupFee) : '—', brl(first.contractTotal), brl(first.totalWithSetup)]],
      { 0: { halign: 'center' }, 1: right, 2: right, 3: right },
    );
  }

  // ---- 6. Condições ----
  sectionTitle(labels.conditionsTitle);
  doc.setFontSize(9);
  for (const c of labels.conditions) {
    const lines = doc.splitTextToSize(`•  ${c}`, pageWidth - margin * 2 - 2) as string[];
    if (y + lines.length * 4.5 > pageHeight - 20) {
      doc.addPage();
      y = 20;
    }
    doc.text(lines, margin + 2, y);
    y += lines.length * 4.5 + 1;
  }
  y += 2;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PURPLE);
  doc.text(labels.contact, margin, y);

  // ---- Footer on every page ----
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...CYAN);
    doc.setLineWidth(0.4);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(labels.footer(number, p, pages), pageWidth - margin, pageHeight - 7, { align: 'right' });
    doc.text('tutoria40.com.br', margin, pageHeight - 7);
  }
  return doc;
}

/** Loads the logo from /brand as a data URL (null when it can't be read). */
export async function loadTutoriaLogo(): Promise<string | null> {
  try {
    const response = await fetch('/brand/tutoria-logo.png');
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
