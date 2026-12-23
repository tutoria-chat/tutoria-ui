'use client';

import { useLocale, useTranslations } from 'next-intl';
import { integer, money } from '@/lib/pricing';
import type { PricingMode, PricingScenario, StudentType } from '@/lib/types';

/** Shared wording for scenarios, modes and student types (PT-BR first, EN and ES). */
export function usePricingLabels() {
  const t = useTranslations('pricing');
  const locale = useLocale();
  const brl = money(locale);
  const int = integer(locale);

  const mode = (m: PricingMode) => t(`modes.${m}`);
  const type = (st: StudentType) => t(`types.${st}`);
  const scenarioTitle = (s: PricingScenario) => {
    if (s.mode === 'PerStudentUnlimited') return t('modes.PerStudentUnlimited');
    const parts = [t('modes.Licensed')];
    if (s.messageLimit) parts.push(t('scenario.messages', { limit: int(s.messageLimit) }));
    if (s.correctionsPerYear) parts.push(t('scenario.corrections', { count: int(s.correctionsPerYear) }));
    return parts.join(' · ');
  };

  return { t, locale, brl, int, mode, type, scenarioTitle };
}
