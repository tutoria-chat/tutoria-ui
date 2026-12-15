'use client';

import { useParams } from 'next/navigation';
import { ModuleRedirect } from '@/components/modules/module-redirect';

export default function ModulePage() {
  const params = useParams();
  return <ModuleRedirect moduleId={Number(params.id)} />;
}
