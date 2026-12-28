/**
 * Body age: how old your habits and heart look, next to your real age. An estimate, not a medical test.
 *
 * Method: each input is compared with a sensible reference (where it adds 0 years). Published studies
 * say how much each one changes the risk of dying early; adult risk doubles about every 8 years, so a
 * risk ratio converts to years. The inputs overlap (fit people also walk more), so every effect is cut
 * by 40% and capped. That cut and the caps are our own judgement.
 */
import { fitnessReference } from './fitnessAge';

export type BodyAgeKey = 'vo2' | 'rhr' | 'steps' | 'cardio' | 'strength' | 'sleep' | 'rhythm' | 'waist' | 'smoking';

export interface BodyAgeInput {
  age: number;
  sex: 'male' | 'female' | null;
  /** mL/kg/min */
  vo2: number | null;
  restingHr: number | null;
  /** Average a day */
  steps: number | null;
  /** Hard cardio minutes a week (squash, running, zones 4–5) */
  cardioMin: number | null;
  /** Lifting minutes a week */
  strengthMin: number | null;
  sleepHours: number | null;
  /** How far bed and wake times spread, in minutes */
  rhythmMin: number | null;
  waistToHeight: number | null;
  /** Average a day */
  cigarettes: number | null;
}

export interface BodyAgePart {
  key: BodyAgeKey;
  label: string;
  /** Years added (+) or taken off (−) */
  years: number;
  value: string;
  /** What would move it, in plain words. Null when it is already good. */
  next: string | null;
  source: string;
}

export interface BodyAgeResult {
  status: 'ready' | 'needs_data';
  age: number;
  bodyAge: number | null;
  /** Half-width of the honest range, in years */
  range: number;
  parts: BodyAgePart[];
  missing: { key: BodyAgeKey; label: string }[];
}

export const BODY_AGE_LABEL: Record<BodyAgeKey, string> = {
  vo2: 'Cardio fitness',
  rhr: 'Resting heart rate',
  steps: 'Steps',
  cardio: 'Hard cardio',
  strength: 'Lifting',
  sleep: 'Sleep length',
  rhythm: 'Sleep rhythm',
  waist: 'Waist to height',
  smoking: 'Smoking',
};

export const BODY_AGE_SOURCES: Record<BodyAgeKey, string> = {
  vo2: 'Kodama 2009, JAMA: 13% lower risk per 1 MET',
  rhr: 'Zhang 2016, CMAJ: 9% higher risk per 10 bpm',
  steps: 'Paluch 2022, Lancet Public Health: gains level off at 8,000 to 10,000 a day under 60',
  cardio: 'WHO 2020 activity guidelines: 75 minutes of hard cardio a week',
  strength: 'Momma 2022, Br J Sports Med: 10 to 17% lower risk with regular strength work',
  sleep: 'Cappuccio 2010, Sleep: 12% higher risk with short sleep',
  rhythm: 'Windred 2024, Sleep: regular sleepers had 20 to 48% lower risk',
  waist: 'Jayedi 2020, BMJ: 24% higher risk per 0.1 waist-to-height',
  smoking: 'Inoue-Choi 2017, JAMA Intern Med: 64% higher risk below 1 a day, 87% at 1 to 10',
};

const DOUBLING_YEARS = 8;
const OVERLAP = 0.6;
const YEARS_PER_LN = (DOUBLING_YEARS / Math.LN2) * OVERLAP;
const CAP = { down: -3, up: 5 };
export const MIN_INPUTS = 4;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const lerp = (x: number, pts: [number, number][]): number => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return pts[pts.length - 1][1];
};

/** Natural log of the risk ratio against the reference, per input. */
export const RISK: Record<BodyAgeKey, (x: number, i: BodyAgeInput) => number> = {
  vo2: (x, i) => Math.log(0.87) * clamp((x - fitnessReference(i.age, i.sex)) / 3.5, -4, 3),
  rhr: (x) => (Math.log(1.09) / 10) * (clamp(x, 45, 100) - 62),
  steps: (x) => lerp(x, [[2000, 0.62], [3500, 0.5], [5800, 0.09], [7000, 0], [8000, -0.06], [10000, -0.16], [12000, -0.18]]),
  cardio: (x) => lerp(x, [[0, 0.1], [40, 0], [75, -0.1], [150, -0.16]]),
  strength: (x) => lerp(x, [[0, 0.08], [20, 0], [45, -0.12], [60, -0.14]]),
  sleep: (x) => lerp(x, [[5, 0.16], [6, 0.11], [7, 0], [7.5, -0.04], [8.5, -0.04], [9.5, 0.06]]),
  rhythm: (x) => lerp(x, [[30, -0.15], [60, 0], [120, 0.18]]),
  waist: (x) => (Math.log(1.24) / 0.1) * (clamp(x, 0.43, 0.7) - 0.5),
  smoking: (x) => lerp(x, [[0, 0], [0.05, Math.log(1.3)], [1, Math.log(1.64)], [5, Math.log(1.87)], [20, Math.log(2.8)]]),
};

const n0 = (x: number) => Math.round(x).toLocaleString('en');
const SHOW: Record<BodyAgeKey, (x: number) => string> = {
  vo2: (x) => `${x.toFixed(1)} VO₂ max`,
  rhr: (x) => `${n0(x)} bpm`,
  steps: (x) => `${n0(x)} a day`,
  cardio: (x) => `${n0(x)} min a week`,
  strength: (x) => `${n0(x)} min a week`,
  sleep: (x) => `${Math.floor(x)} h ${String(Math.round((x % 1) * 60)).padStart(2, '0')} a night`,
  rhythm: (x) => `within ${n0(x)} min`,
  waist: (x) => x.toFixed(2),
  smoking: (x) => (x === 0 ? 'none' : x < 1 ? 'under 1 a day' : `${n0(x)} a day`),
};

const NEXT: Record<BodyAgeKey, (x: number) => string | null> = {
  vo2: () => 'One more hard cardio session a week raises this fastest.',
  rhr: (x) => (x > 58 ? 'Easy cardio and longer sleep bring it down over weeks.' : null),
  steps: (x) => (x < 9500 ? `About ${n0(10000 - x)} more steps a day gets nearly all the benefit.` : null),
  cardio: (x) => (x < 75 ? `${n0(75 - x)} more minutes a week, which is about one squash match.` : null),
  strength: (x) => (x < 45 ? 'Two lifting sessions a week is enough.' : null),
  sleep: (x) => (x < 7 ? `${n0((7.25 - x) * 60)} more minutes a night.` : x > 9 ? 'Longer than most people need.' : null),
  rhythm: (x) => (x > 45 ? 'Keep bed and wake times within 45 minutes, weekends too.' : null),
  waist: (x) => (x > 0.5 ? 'Under 0.50 is the usual goal: waist less than half your height.' : null),
  smoking: (x) => (x > 0 ? 'The biggest single change you can make.' : null),
};

export function bodyAge(i: BodyAgeInput): BodyAgeResult {
  const values: Record<BodyAgeKey, number | null> = {
    vo2: i.vo2, rhr: i.restingHr, steps: i.steps, cardio: i.cardioMin, strength: i.strengthMin,
    sleep: i.sleepHours, rhythm: i.rhythmMin, waist: i.waistToHeight, smoking: i.cigarettes,
  };
  const parts: BodyAgePart[] = [];
  const missing: BodyAgeResult['missing'] = [];
  for (const key of Object.keys(values) as BodyAgeKey[]) {
    const x = values[key];
    if (x == null || !Number.isFinite(x)) {
      missing.push({ key, label: BODY_AGE_LABEL[key] });
      continue;
    }
    const raw = clamp(RISK[key](x, i) * YEARS_PER_LN, CAP.down, CAP.up);
    parts.push({ key, label: BODY_AGE_LABEL[key], years: Math.round(raw * 10) / 10 + 0, value: SHOW[key](x), next: NEXT[key](x), source: BODY_AGE_SOURCES[key] });
  }
  parts.sort((a, b) => b.years - a.years);
  // The heart is the strongest signal: without either heart input it would only be a habits quiz.
  const heart = i.vo2 != null || i.restingHr != null;
  const ready = parts.length >= MIN_INPUTS && heart;
  const total = clamp(parts.reduce((s, p) => s + p.years, 0), -8, 15);
  return {
    status: ready ? 'ready' : 'needs_data',
    age: i.age,
    bodyAge: ready ? Math.max(18, Math.round((i.age + total) * 10) / 10) : null,
    range: Math.round((1.5 + missing.length * 0.5) * 2) / 2,
    parts,
    missing,
  };
}
