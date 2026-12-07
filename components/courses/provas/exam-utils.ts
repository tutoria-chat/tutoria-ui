/**
 * Shared helpers for the Provas (graded exams) dashboard screens.
 *
 * Dates: the API stores and returns UTC ISO strings; the DateTimePicker works with
 * a local "YYYY-MM-DDTHH:mm" string. Convert at the edges, never in between.
 */
import { ApiError } from '@/lib/api';
import type { ExamBankMatch } from '@/lib/types';

/** UTC ISO → local "YYYY-MM-DDTHH:mm" for the DateTimePicker. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Local "YYYY-MM-DDTHH:mm" (parsed as local time) → UTC ISO for the API. */
export function localInputToIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function apiErrorCode(err: unknown): string | undefined {
  return err instanceof ApiError ? err.code : undefined;
}

export function isExamLockedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409 && err.code === 'exam_locked';
}

/** 409 {code:"bank_match", bankMatch:{quizId, questionText}} → the bank question, else null. */
export function getBankMatch(err: unknown): ExamBankMatch | null {
  if (!(err instanceof ApiError) || err.status !== 409 || err.code !== 'bank_match') return null;
  const raw = err.body?.bankMatch as Partial<ExamBankMatch> | undefined;
  return {
    quizId: typeof raw?.quizId === 'number' ? raw.quizId : 0,
    questionText: typeof raw?.questionText === 'string' ? raw.questionText : '',
  };
}

export function formatPoints(points: number | null | undefined): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(points ?? 0);
}

export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

/** Short local date-time ("07/12/2026 14:30"), in the browser's time zone like the pickers. */
export function formatExamDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(d);
  } catch {
    return d.toLocaleString();
  }
}
