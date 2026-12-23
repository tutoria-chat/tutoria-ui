'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { PricingMode } from '@/lib/types';

/** "Por aluno, sem limite" / "Licenciado" label; no contract reads as per student. */
export function PricingModeBadge({ mode, hasContract }: { mode?: PricingMode | null; hasContract?: boolean }) {
  const t = useTranslations('pricing');
  const effective: PricingMode = mode === 'Licensed' ? 'Licensed' : 'PerStudentUnlimited';
  return (
    <Badge variant={effective === 'Licensed' ? 'default' : 'secondary'} className="whitespace-nowrap font-normal">
      {t(`modes.${effective}`)}
      {!hasContract && <span className="ml-1 opacity-70">({t('modes.noContract')})</span>}
    </Badge>
  );
}
