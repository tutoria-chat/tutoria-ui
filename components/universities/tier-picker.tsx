'use client';

import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

const TIERS = [[1, 'tierStarter'], [2, 'tierProfessional'], [3, 'tierBusiness']] as const;

/** The three subscription tiers as cards, so each description can be read in full. */
export function TierPicker({ value, onChange }: { value: number; onChange: (tier: number) => void }) {
  const t = useTranslations('universities.subscription');
  return (
    <div role="radiogroup" aria-label={t('tierLabel')} className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
      {TIERS.map(([tier, key]) => {
        const selected = value === tier;
        return (
          <button
            key={tier}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(tier)}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              selected ? 'border-primary bg-primary/5 ring-1 ring-primary/40' : 'hover:border-primary/50',
            )}
          >
            <span className="flex items-center justify-between gap-2 font-medium">
              {t(key)}
              {selected && <Check aria-hidden="true" className="h-4 w-4 text-primary" />}
            </span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{t(`${key}Desc`)}</span>
          </button>
        );
      })}
    </div>
  );
}
