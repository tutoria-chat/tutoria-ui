'use client';

import { useParams } from 'next/navigation';
import { ModuleRedirect } from '@/components/modules/module-redirect';

export default function EditModulePage() {
  const params = useParams();
  return <ModuleRedirect moduleId={Number(params.id)} panel="assistant" />;
}
