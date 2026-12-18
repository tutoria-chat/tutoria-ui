'use client';

import { useEffect, useRef, useState } from 'react';
import { apiClient, ApiError } from '@/lib/api';
import { requestKey } from '@/lib/pricing';
import type { SimulateRequest, SimulationResult } from '@/lib/types';

export interface SimulationState {
  result: SimulationResult | null;
  /** Key of the inputs the result belongs to (compare with requestKey(input) before trusting it). */
  resultKey: string | null;
  loading: boolean;
  error: ApiError | Error | null;
}

/**
 * Prices the inputs on the server, 250 ms after they stop changing. Out-of-order answers are
 * ignored. Nothing is computed in the browser.
 */
export function useSimulation(input: SimulateRequest | null, includeInternal: boolean, delayMs = 250): SimulationState {
  const [state, setState] = useState<SimulationState>({ result: null, resultKey: null, loading: false, error: null });
  const seq = useRef(0);
  const key = input ? requestKey(input) : null;

  useEffect(() => {
    if (!input || !key) {
      setState({ result: null, resultKey: null, loading: false, error: null });
      return;
    }
    const mine = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    const timer = setTimeout(async () => {
      try {
        const result = await apiClient.simulatePricing(input, includeInternal);
        if (mine === seq.current) setState({ result, resultKey: key, loading: false, error: null });
      } catch (error) {
        if (mine === seq.current) setState((s) => ({ ...s, loading: false, error: error as Error }));
      }
    }, delayMs);
    return () => clearTimeout(timer);
    // key carries the whole input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, includeInternal, delayMs]);

  return state;
}
