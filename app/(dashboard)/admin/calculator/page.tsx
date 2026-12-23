'use client';

import { Suspense } from 'react';
import { SuperAdminOnly } from '@/components/auth/role-guard';
import { Loading } from '@/components/ui/loading-spinner';
import { Calculator } from '@/components/pricing/calculator';

/** "Calculadora" (Tutoria staff only): both ways of charging, every Licensed option, PDF for the customer. */
export default function CalculatorPage() {
  return (
    <SuperAdminOnly>
      <Suspense fallback={<Loading />}>
        <Calculator />
      </Suspense>
    </SuperAdminOnly>
  );
}
