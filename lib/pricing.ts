/**
 * Pricing v3 helpers for the Calculadora and the "Contrato e preço" section.
 * Display only: every price, total and minimum comes from TutoriaApi (POST api/pricing/simulate).
 */
import type { PricingScenario, SimulateRequest, StudentCounts, StudentType } from './types';

export const STUDENT_TYPES: StudentType[] = ['chatOnly', 'both', 'gradingOnly'];
export const PER_STUDENT_KEY = 'per_student';
export const MAX_COMPARE = 4;
export const MAX_STUDENTS = 1_000_000;

/** Slider stops: 0, then 100–1.000 by 50, 1.000–10.000 by 250, 10.000–50.000 by 1.000. */
export function sliderStops(steps: { from: number; to: number; step: number }[] = DEFAULT_STEPS): number[] {
  const stops = new Set<number>([0]);
  for (const s of steps) for (let v = s.from; v <= s.to; v += s.step) stops.add(v);
  return [...stops].sort((a, b) => a - b);
}

export const DEFAULT_STEPS = [
  { from: 100, to: 1000, step: 50 },
  { from: 1000, to: 10000, step: 250 },
  { from: 10000, to: 50000, step: 1000 },
];

/** Index of the stop closest to a typed value (the slider follows the number box). */
export function nearestStop(stops: number[], value: number): number {
  let best = 0;
  for (let i = 0; i < stops.length; i++) {
    if (Math.abs(stops[i] - value) < Math.abs(stops[best] - value)) best = i;
  }
  return best;
}

export function studentsOf(input: Pick<SimulateRequest, 'chatOnlyStudents' | 'bothStudents' | 'gradingOnlyStudents'>): StudentCounts {
  return { chatOnly: input.chatOnlyStudents, both: input.bothStudents, gradingOnly: input.gradingOnlyStudents };
}

export function totalStudents(s: StudentCounts): number {
  return s.chatOnly + s.both + s.gradingOnly;
}

export function money(locale: string) {
  const f = new Intl.NumberFormat(toIntlLocale(locale), { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });
  return (n: number | null | undefined) => (n === null || n === undefined ? '—' : f.format(n));
}

export function integer(locale: string) {
  const f = new Intl.NumberFormat(toIntlLocale(locale), { maximumFractionDigits: 0 });
  return (n: number | null | undefined) => (n === null || n === undefined ? '—' : f.format(n));
}

export function toIntlLocale(locale: string): string {
  return locale === 'pt-br' ? 'pt-BR' : locale === 'es' ? 'es' : locale === 'en' ? 'en-US' : locale;
}

/** Stable key for a request, to know whether a result belongs to the current inputs. */
export function requestKey(input: SimulateRequest): string {
  return JSON.stringify(input);
}

/** Every scenario of a result, per-student first. */
export function allScenarios(result: { perStudent: PricingScenario; licensed: PricingScenario[] } | null): PricingScenario[] {
  if (!result) return [];
  return [result.perStudent, ...result.licensed];
}

/** File name of the customer PDF: Simulacao-Tutoria-<instituicao>-<AAAA-MM-DD>.pdf */
export function simulationPdfFileName(institution: string, date: Date): string {
  const slug = institution
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'Instituicao';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `Simulacao-Tutoria-${slug}-${y}-${m}-${d}.pdf`;
}

/** A decimal for an editable box, with the locale's decimal separator ("1,83" in pt-BR and es). */
export function decimalForInput(value: number, locale: string): string {
  const text = value.toFixed(2);
  return locale === 'en' ? text : text.replace('.', ',');
}

/** Reads "1,83", "1.83", "15.600,00" or "15600.00"; NaN when it isn't a number. */
export function parseDecimal(text: string): number {
  const t = text.trim().replace(/\s|R\$/g, '');
  if (!t) return NaN;
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return Number(normalized);
}
