'use client';

import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { PricingCatalog, StudentCounts } from '@/lib/types';
import { StudentCountInput } from './student-count-input';
import { usePricingLabels } from './use-pricing-labels';

interface Props {
  students: StudentCounts;
  onStudents: (s: StudentCounts) => void;
  lengthMonths: number;
  onLengthMonths: (m: number) => void;
  setupFee: number;
  onSetupFee: (v: number) => void;
  chargeSetup: boolean;
  onChargeSetup: (v: boolean) => void;
  catalog: PricingCatalog | null;
}

/** The inputs both the Calculadora and "Contrato e preço" share: students by type, prazo, implantação. */
export function PricingInputs(props: Props) {
  const { t, int } = usePricingLabels();
  const id = useId();
  const steps = props.catalog?.sliderSteps;
  const lengths = props.catalog?.lengthOptions ?? [6, 12];
  const set = (patch: Partial<StudentCounts>) => props.onStudents({ ...props.students, ...patch });
  const total = props.students.chatOnly + props.students.both + props.students.gradingOnly;

  return (
    <div className="space-y-5">
      <div className="space-y-4">
        <StudentCountInput label={t('types.chatOnly')} value={props.students.chatOnly} steps={steps}
          onChange={(v) => set({ chatOnly: v })} />
        <StudentCountInput label={t('types.both')} value={props.students.both} steps={steps}
          onChange={(v) => set({ both: v })} />
        <StudentCountInput label={t('types.gradingOnly')} value={props.students.gradingOnly} steps={steps}
          onChange={(v) => set({ gradingOnly: v })} />
        <p className="text-sm text-muted-foreground" aria-live="polite">{t('inputs.totalStudents', { count: int(total) })}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-length`} className="text-sm font-medium">{t('inputs.length')}</label>
          <Select value={String(props.lengthMonths)} onValueChange={(v) => props.onLengthMonths(Number(v))}>
            <SelectTrigger id={`${id}-length`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {lengths.map((m) => <SelectItem key={m} value={String(m)}>{t('inputs.months', { count: m })}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-setup`} className="text-sm font-medium">{t('inputs.setup')}</label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">R$</span>
            <Input id={`${id}-setup`} type="number" min={0} step={100} className="tabular-nums" value={props.setupFee}
              disabled={!props.chargeSetup}
              onChange={(e) => props.onSetupFee(Math.max(0, Number(e.target.value) || 0))} />
          </div>
          <label className="flex items-center gap-2 pt-1 text-sm">
            <Checkbox checked={props.chargeSetup} onCheckedChange={(v) => props.onChargeSetup(v === true)} />
            {t('inputs.chargeSetup')}
          </label>
        </div>
      </div>
    </div>
  );
}
