/**
 * TEST-ONLY stand-in for TutoriaApi's pricing engine (POST api/pricing/simulate), so the mocked API
 * answers like the real one. Integer cents, every block rounded up before adding (v3). The dashboard
 * never computes prices; this file exists only for the e2e mocks.
 */
const EXPECTED: Record<number, number> = { 50: 10, 100: 30, 200: 60 };
const CORRECTIONS = [16, 24, 32, 48, 60];
const PER_STUDENT = { chatOnly: 600, both: 700, gradingOnly: 400 };
const PER_STUDENT_MIN = { chatOnly: 480, both: 600, gradingOnly: 350 };
const TYPES = ['chatOnly', 'both', 'gradingOnly'] as const;
type Type = (typeof TYPES)[number];

const ceilDiv = (a: number, b: number) => Math.ceil(a / b);
const reais = (cents: number) => Math.round(cents) / 100;

export interface SimInput {
  chatOnlyStudents: number;
  bothStudents: number;
  gradingOnlyStudents: number;
  lengthMonths: number;
  setupFee?: number;
  chargeSetup?: boolean;
  negotiated?: Record<string, { chatOnly?: number | null; both?: number | null; gradingOnly?: number | null }>;
}

function scenario(input: SimInput, mode: 'PerStudentUnlimited' | 'Licensed', limit: number | null, corrections: number | null, internal: boolean) {
  const s = { chatOnly: input.chatOnlyStudents, both: input.bothStudents, gradingOnly: input.gradingOnlyStudents };
  const total = s.chatOnly + s.both + s.gradingOnly;
  const key = mode === 'PerStudentUnlimited' ? 'per_student' : `licensed:${limit ?? '-'}:${corrections ?? '-'}`;
  let computed: Record<Type, number>;
  let minimums: Record<Type, number>;
  let blocks: { platform: number; chat: number; grading: number; platformFloor: number } | null = null;
  let correctionsIncluded: number | null = null;
  if (mode === 'PerStudentUnlimited') {
    computed = { ...PER_STUDENT };
    minimums = { ...PER_STUDENT_MIN };
  } else {
    const platform = ceilDiv(499000, total);
    const floor = ceilDiv(249500, total);
    const chat = limit ? EXPECTED[limit] * 4 : 0;
    const grading = corrections ? ceilDiv(corrections * 80, 12) : 0;
    computed = { chatOnly: platform + chat, both: platform + chat + grading, gradingOnly: platform + grading };
    minimums = { chatOnly: floor + chat, both: floor + chat + grading, gradingOnly: floor + grading };
    blocks = { platform: reais(platform), chat: reais(chat), grading: reais(grading), platformFloor: reais(floor) };
    if (corrections) correctionsIncluded = ((s.both + s.gradingOnly) * corrections * input.lengthMonths) / 12;
  }
  const negotiated = input.negotiated?.[key];
  const prices = {} as Record<Type, number>;
  const lines = [];
  for (const t of TYPES) {
    const n = negotiated?.[t];
    prices[t] = s[t] > 0 ? (n !== null && n !== undefined ? Math.round(n * 100) : computed[t]) : 0;
    if (s[t] === 0) continue;
    lines.push({
      type: t,
      students: s[t],
      pricePerStudent: reais(prices[t]),
      monthlyTotal: reais(prices[t] * s[t]),
      minimum: internal ? reais(minimums[t]) : null,
      belowMinimum: prices[t] < minimums[t],
      negotiated: n !== null && n !== undefined && Math.round(n * 100) !== computed[t],
    });
  }
  const monthly = TYPES.reduce((sum, t) => sum + prices[t] * s[t], 0);
  const setupFee = input.setupFee ?? 10000;
  const chargeSetup = input.chargeSetup ?? true;
  const setupCents = chargeSetup ? setupFee * 100 : 0;
  const schedule = Array.from({ length: input.lengthMonths }, (_, i) => ({
    month: i + 1,
    setup: i === 0 ? reais(setupCents) : 0,
    monthly: reais(monthly),
    total: reais(monthly + (i === 0 ? setupCents : 0)),
  }));
  return {
    key,
    mode,
    messageLimit: limit,
    correctionsPerYear: corrections,
    lengthMonths: input.lengthMonths,
    students: s,
    prices: { chatOnly: reais(prices.chatOnly), both: reais(prices.both), gradingOnly: reais(prices.gradingOnly) },
    lines,
    monthlyTotal: reais(monthly),
    contractTotal: reais(monthly * input.lengthMonths),
    setupFee,
    chargeSetup,
    totalWithSetup: reais(monthly * input.lengthMonths + setupCents),
    averagePerStudent: Math.round(monthly / total) / 100,
    correctionsIncluded,
    schedule,
    savingPerMonth: null as number | null,
    isCheapest: false,
    anyBelowMinimum: lines.some((l) => l.belowMinimum),
    blocks: internal ? blocks : null,
    minimums: internal ? { chatOnly: reais(minimums.chatOnly), both: reais(minimums.both), gradingOnly: reais(minimums.gradingOnly) } : null,
    breakEvens: [] as { type: Type; students: number | null }[],
  };
}

export function simulate(input: SimInput, internal = false) {
  const hasChat = input.chatOnlyStudents + input.bothStudents > 0;
  const hasGrading = input.bothStudents + input.gradingOnlyStudents > 0;
  const perStudent = scenario(input, 'PerStudentUnlimited', null, null, internal);
  const messageAxis = hasChat ? [50, 100, 200] : [];
  const correctionAxis = hasGrading ? CORRECTIONS : [];
  const licensed = [];
  for (const m of messageAxis.length ? messageAxis : [null]) {
    for (const c of correctionAxis.length ? correctionAxis : [null]) {
      const sc = scenario(input, 'Licensed', m, c, internal);
      const saving = Math.round((perStudent.monthlyTotal - sc.monthlyTotal) * 100) / 100;
      sc.savingPerMonth = saving > 0 ? saving : null;
      licensed.push(sc);
    }
  }
  let cheapest = perStudent;
  for (const sc of licensed) if (sc.monthlyTotal < cheapest.monthlyTotal) cheapest = sc;
  perStudent.isCheapest = cheapest.key === perStudent.key;
  for (const sc of licensed) sc.isCheapest = sc.key === cheapest.key;
  return { pricingVersion: 'v3', perStudent, licensed, messageAxis, correctionAxis, cheapestKey: cheapest.key };
}

export const CATALOG = {
  version: 'v3',
  platformMonthly: 4990,
  platformFloorMonthly: 2495,
  pricePerExpectedMessage: 0.04,
  pricePerCorrection: 0.8,
  setupFee: 10000,
  messageOptions: [
    { limit: 50, expectedMessages: 10, block: 0.4 },
    { limit: 100, expectedMessages: 30, block: 1.2 },
    { limit: 200, expectedMessages: 60, block: 2.4 },
  ],
  correctionOptions: [
    { perYear: 16, block: 1.07 },
    { perYear: 24, block: 1.6 },
    { perYear: 32, block: 2.14 },
    { perYear: 48, block: 3.2 },
    { perYear: 60, block: 4.0 },
  ],
  lengthOptions: [6, 12],
  perStudentPrices: { chatOnly: 6, both: 7, gradingOnly: 4 },
  perStudentMinimums: { chatOnly: 4.8, both: 6, gradingOnly: 3.5 },
  licensedCorrectionLimits: { perDay: 3, total: 7 },
  perStudentCorrectionLimits: { perDay: 6, total: 15 },
  maxOpenQuestionsPerTest: 10,
  sliderSteps: [
    { from: 100, to: 1000, step: 50 },
    { from: 1000, to: 10000, step: 250 },
    { from: 10000, to: 50000, step: 1000 },
  ],
};
