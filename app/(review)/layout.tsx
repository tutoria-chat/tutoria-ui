import React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { UserRole } from '@/lib/types';

export const dynamic = 'force-dynamic';

// Chrome-less staff windows (e.g. the Provas review window): same auth as the
// dashboard, without its sidebar/header. Students never get in.
const REVIEW_ALLOWED_ROLES: UserRole[] = [
  'super_admin',
  'manager',
  'tutor',
  'platform_coordinator',
  'professor',
];

export default function ReviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute allowedRoles={REVIEW_ALLOWED_ROLES}>
      <TooltipProvider delayDuration={200}>
        <div className="min-h-screen bg-background text-foreground">{children}</div>
      </TooltipProvider>
    </ProtectedRoute>
  );
}
