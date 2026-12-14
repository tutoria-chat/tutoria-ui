'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/components/auth/auth-provider';
import type { University } from '@/lib/types';

/**
 * The signed-in staff member's institution (feature switches such as hasExams, and settings
 * such as allowProfessorCourseCreation). Cached per institution for the page session.
 */
const cache = new Map<number, Promise<University | null>>();

export function invalidateInstitution(universityId?: number) {
  if (universityId) cache.delete(universityId);
  else cache.clear();
}

export function useInstitution(universityId?: number | null) {
  const { user } = useAuth();
  const id = universityId ?? (user?.role === 'super_admin' ? null : user?.universityId) ?? null;
  const [university, setUniversity] = useState<University | null>(null);
  const [loading, setLoading] = useState(!!id);

  useEffect(() => {
    if (!id) { setUniversity(null); setLoading(false); return; }
    let alive = true;
    if (!cache.has(id)) {
      cache.set(id, apiClient.get<University>(`/api/universities/${id}`).catch(() => { cache.delete(id); return null; }));
    }
    setLoading(true);
    cache.get(id)!.then((u) => { if (alive) { setUniversity(u); setLoading(false); } });
    return () => { alive = false; };
  }, [id]);

  return { university, loading };
}

/** Whether this user may create a discipline (managers, or professors when the institution allows it). */
export function useCanCreateCourse() {
  const { user } = useAuth();
  const { university, loading } = useInstitution();
  if (!user) return { canCreate: false, loading: false };
  if (user.role === 'super_admin' || user.permissions?.includes('courses:create')) return { canCreate: true, loading: false };
  if (user.role === 'professor') return { canCreate: !!university?.allowProfessorCourseCreation, loading };
  return { canCreate: false, loading: false };
}
