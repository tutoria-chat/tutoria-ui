'use client';

import { useId, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { MAX_STUDENTS, nearestStop, sliderStops } from '@/lib/pricing';

interface Props {
  label: string;
  value: number;
  onChange: (value: number) => void;
  steps?: { from: number; to: number; step: number }[];
  help?: string;
  disabled?: boolean;
}

/** Slider (stepped: 100–1.000 by 50, 1.000–10.000 by 250, 10.000–50.000 by 1.000) plus a free number box. */
export function StudentCountInput({ label, value, onChange, steps, help, disabled }: Props) {
  const id = useId();
  const stops = useMemo(() => sliderStops(steps), [steps]);
  const index = nearestStop(stops, value);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-number`} className="text-sm font-medium">{label}</label>
        <Input
          id={`${id}-number`}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_STUDENTS}
          step={1}
          className="h-8 w-28 text-right tabular-nums"
          value={Number.isFinite(value) ? value : 0}
          disabled={disabled}
          onChange={(e) => {
            const n = Math.floor(Number(e.target.value));
            onChange(Number.isFinite(n) ? Math.min(MAX_STUDENTS, Math.max(0, n)) : 0);
          }}
        />
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={String(value)}
        min={0}
        max={stops.length - 1}
        step={1}
        value={[index]}
        disabled={disabled}
        onValueChange={([i]) => onChange(stops[i] ?? 0)}
      />
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}
