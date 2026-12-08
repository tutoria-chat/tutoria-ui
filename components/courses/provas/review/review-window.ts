/**
 * The review (correção) window: one named browser window per exam. The results
 * tab opens/focuses it; the window broadcasts changes back so the results table
 * refreshes without polling.
 */
import { ApiError } from '@/lib/api';

export const REVIEW_CHANNEL = 'tutoria-provas-review';

export type ReviewMessage =
  | { type: 'review-changed'; examId: number }
  | { type: 'select-attempt'; examId: number; attemptId: number };

export function reviewWindowName(examId: number): string {
  return `tutoria-review-${examId}`;
}

export function reviewWindowUrl(examId: number, attemptId?: number): string {
  return `/provas/${examId}/revisao${attemptId ? `?attempt=${attemptId}` : ''}`;
}

/**
 * Opens the exam's review window, or focuses it when it's already open (keeping
 * its state; an `attemptId` is then selected via postMessage). false = blocked.
 */
export function openReviewWindow(examId: number, attemptId?: number): boolean {
  if (typeof window === 'undefined') return false;
  const name = reviewWindowName(examId);
  const url = reviewWindowUrl(examId, attemptId);
  try {
    // '' as the URL returns the existing named window without navigating it.
    const existing = window.open('', name);
    if (!existing) return false;
    let isBlank = true;
    try {
      isBlank = existing.location.href === 'about:blank' || !existing.location.pathname.includes('/revisao');
    } catch {
      isBlank = true;
    }
    if (isBlank) {
      existing.location.href = url;
    } else if (attemptId) {
      const message: ReviewMessage = { type: 'select-attempt', examId, attemptId };
      existing.postMessage(message, window.location.origin);
    }
    existing.focus();
    return true;
  } catch {
    const w = window.open(url, name);
    w?.focus();
    return !!w;
  }
}

/** Tell other tabs (the results table) that something changed. */
export function broadcastReviewChanged(examId: number) {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(REVIEW_CHANNEL);
    const message: ReviewMessage = { type: 'review-changed', examId };
    channel.postMessage(message);
    channel.close();
  } catch {
    // Best effort: the results table also has a refresh button.
  }
}

/** The API's PT-BR `message` when there is one, else the fallback. */
export function apiMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message && !/^HTTP error!/.test(err.message)) return err.message;
  return fallback;
}
