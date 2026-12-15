'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/components/auth/auth-provider';
import type { Course, StaffHome, StaffHomeCourse } from '@/lib/types';

/**
 * One cached copy of GET api/staff/home shared by the sidebar, the home page and the
 * course overview, so opening a page never fires the same aggregate twice.
 *
 * When the endpoint is not available yet (older API), it falls back to the plain course
 * list: the sidebar and home still show the courses, without setup or correction data.
 */

interface State {
  key: string | null;
  data: StaffHome | null;
  loading: boolean;
  /** true when the data came from the course-list fallback. */
  partial: boolean;
  fetchedAt: number;
}

const FRESH_MS = 60_000;
let state: State = { key: null, data: null, loading: false, partial: false, fetchedAt: 0 };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function fromCourse(c: Course): StaffHomeCourse {
  const anyCourse = c as Course & { universityName?: string | null; deactivatedAt?: string | null; modulesCount?: number; studentsCount?: number };
  return {
    id: c.id,
    name: c.name,
    code: c.code ?? null,
    universityId: c.universityId,
    universityName: anyCourse.universityName ?? null,
    deactivatedAt: anyCourse.deactivatedAt ?? null,
    modulesCount: anyCourse.modulesCount ?? 0,
    studentsCount: anyCourse.studentsCount ?? 0,
    filesCount: 0,
    activeKeysCount: 0,
    hasLtiLink: false,
    hasAssistantInstructions: false,
    pendingReviews: 0,
    nextDeadline: null,
    setup: {
      hasModules: (anyCourse.modulesCount ?? 0) > 0,
      hasMaterial: false,
      hasAssistantInstructions: false,
      hasStudents: (anyCourse.studentsCount ?? 0) > 0,
      hasAccess: false,
    },
  };
}

async function load(key: string, universityId?: number) {
  if (inflight) return inflight;
  emit({ loading: true, key });
  inflight = (async () => {
    try {
      const data = await apiClient.getStaffHome(universityId);
      emit({ data, partial: false, fetchedAt: Date.now() });
    } catch {
      try {
        const list = await apiClient.getCourses({ page: 1, size: 100, ...(universityId ? { universityId } : {}) } as Parameters<typeof apiClient.getCourses>[0]);
        emit({
          data: { courses: (list.items || []).map(fromCourse), pendingReviews: [], pendingReviewsTotal: 0, upcoming: [] },
          partial: true,
          fetchedAt: Date.now(),
        });
      } catch {
        emit({ data: { courses: [], pendingReviews: [], pendingReviewsTotal: 0, upcoming: [] }, partial: true, fetchedAt: Date.now() });
      }
    } finally {
      emit({ loading: false });
      inflight = null;
    }
  })();
  return inflight;
}

/** Call after something that changes the home data (new course, review done…). */
export function invalidateStaffHome() {
  emit({ fetchedAt: 0 });
}

export function useStaffHome() {
  const { user } = useAuth();
  const snapshot = useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => state,
    () => state,
  );

  // Super admins have no institution of their own: the home aggregate is per institution.
  const enabled = !!user && user.role !== 'super_admin' && user.role !== 'student';
  const key = user ? `${user.id}:${user.universityId ?? ''}` : null;

  useEffect(() => {
    if (!enabled || !key) return;
    const stale = snapshot.key !== key || Date.now() - snapshot.fetchedAt > FRESH_MS;
    if (stale && !snapshot.loading) void load(key, user?.universityId);
  }, [enabled, key, snapshot.key, snapshot.fetchedAt, snapshot.loading, user?.universityId]);

  const refresh = useCallback(() => {
    if (key) { emit({ fetchedAt: 0 }); void load(key, user?.universityId); }
  }, [key, user?.universityId]);

  const current = snapshot.key === key ? snapshot : { ...snapshot, data: null };
  return {
    enabled,
    data: current.data,
    loading: enabled && (current.loading || !current.data),
    partial: current.partial,
    refresh,
  };
}
