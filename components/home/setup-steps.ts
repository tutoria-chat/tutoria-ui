import type { StaffCourseSetup } from '@/lib/types';

/** The five steps that make a discipline ready for students (plan section 11). */
export const SETUP_STEPS = ['hasModules', 'hasMaterial', 'hasAssistantInstructions', 'hasStudents', 'hasAccess'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export function setupProgress(setup: StaffCourseSetup | null | undefined) {
  const done = SETUP_STEPS.filter((s) => !!setup?.[s]).length;
  return { done, total: SETUP_STEPS.length, complete: done === SETUP_STEPS.length, next: SETUP_STEPS.find((s) => !setup?.[s]) ?? null };
}
