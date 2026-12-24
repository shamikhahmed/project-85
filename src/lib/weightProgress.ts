import { differenceInCalendarDays } from 'date-fns';
import { addLocalCalendarDays, parseLocalDate } from './dates';

export interface WeightProgressInput {
  startingWeightKg: number;
  targetWeightKg: number;
  currentWeightKg: number | null;
}

export interface WeightProgress {
  requiredLossKg: number;
  lostKg: number;
  remainingKg: number;
  percentComplete: number;
  isOnOrPastTarget: boolean;
}

/** Pure weight-loss progress. Bounded 0–100. Never invents current weight. */
export function computeWeightProgress(input: WeightProgressInput): WeightProgress {
  const requiredLossKg = round1(input.startingWeightKg - input.targetWeightKg);
  const current = input.currentWeightKg;

  if (current === null || Number.isNaN(current)) {
    return {
      requiredLossKg,
      lostKg: 0,
      remainingKg: Math.max(0, requiredLossKg),
      percentComplete: 0,
      isOnOrPastTarget: false,
    };
  }

  const lostKg = round1(input.startingWeightKg - current);
  const remainingKg = round1(Math.max(0, current - input.targetWeightKg));
  const isOnOrPastTarget = current <= input.targetWeightKg;

  let percentComplete = 0;
  if (requiredLossKg > 0) {
    percentComplete = clamp((lostKg / requiredLossKg) * 100, 0, 100);
  } else if (requiredLossKg === 0) {
    percentComplete = isOnOrPastTarget ? 100 : 0;
  } else {
    // Target above start (gain mission) — treat symmetrically
    percentComplete = clamp((lostKg / requiredLossKg) * 100, 0, 100);
  }

  return {
    requiredLossKg,
    lostKg: Math.max(0, lostKg),
    remainingKg,
    percentComplete: round1(percentComplete),
    isOnOrPastTarget,
  };
}

/** Required average weekly loss to hit target by deadline. Null if impossible inputs. */
export function requiredWeeklyLossKg(
  remainingKg: number,
  daysRemaining: number,
): number | null {
  if (daysRemaining <= 0) return remainingKg <= 0 ? 0 : null;
  const weeks = daysRemaining / 7;
  return round2(remainingKg / weeks);
}

export interface WeightProjection {
  /** Null when confidence is insufficient_data and no last weigh-in exists */
  projectedKg: number | null;
  confidence: 'estimate' | 'insufficient_data';
  /** Estimated ISO date of hitting target at current rate; null if insufficient or rate ≥ 0 */
  estimatedArrivalDate: string | null;
  /** kg/week implied by recent rate (negative = losing). Null if insufficient. */
  recentWeeklyRateKg: number | null;
  paceNote: string;
}

const PACE_WINDOW_DAYS = 28;

/** Least-squares line through (day, kg). `at` is the fitted value on the last day. */
function fitLine(rows: { day: number; kg: number }[]): { perDay: number; at: number } {
  const n = rows.length;
  const mx = rows.reduce((s, r) => s + r.day, 0) / n;
  const my = rows.reduce((s, r) => s + r.kg, 0) / n;
  const sxx = rows.reduce((s, r) => s + (r.day - mx) ** 2, 0);
  const perDay = sxx > 0 ? rows.reduce((s, r) => s + (r.day - mx) * (r.kg - my), 0) / sxx : 0;
  return { perDay, at: my + perDay * (rows[n - 1].day - mx) };
}

/**
 * Projected weight from a line fitted to the last 28 days (all weigh-ins if those are too few).
 * A fitted line uses every weigh-in, so one salty dinner on the first or last day cannot swing it.
 * Requires ≥3 primary weights spanning ≥7 days. Label as estimate only.
 */
export function projectWeightAtDeadline(opts: {
  weights: { date: string; weightKg: number }[];
  deadline: string;
  startDate: string;
  targetWeightKg: number;
}): WeightProjection {
  const sorted = [...opts.weights]
    .filter((w) => Number.isFinite(w.weightKg))
    .sort((a, b) => a.date.localeCompare(b.date));
  const insufficient = (projectedKg: number | null): WeightProjection => ({
    projectedKg,
    confidence: 'insufficient_data',
    estimatedArrivalDate: null,
    recentWeeklyRateKg: null,
    paceNote: 'Need ≥3 morning weigh-ins spanning ≥7 days before projecting.',
  });

  if (sorted.length < 3) {
    const last = sorted.at(-1)?.weightKg;
    return insufficient(last != null && Number.isFinite(last) ? last : null);
  }
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const spanDays = Math.max(
    1,
    differenceInCalendarDays(parseLocalDate(last.date), parseLocalDate(first.date)),
  );
  if (spanDays < 7) {
    return insufficient(last.weightKg);
  }
  const dayOf = (date: string) => differenceInCalendarDays(parseLocalDate(date), parseLocalDate(first.date));
  const rows = sorted.map((w) => ({ day: dayOf(w.date), kg: w.weightKg }));
  const recent = rows.filter((r) => r.day >= spanDays - PACE_WINDOW_DAYS);
  const { perDay: ratePerDay, at: fittedKg } = fitLine(
    recent.length >= 3 && spanDays - recent[0].day >= 7 ? recent : rows,
  );
  const recentWeeklyRateKg = round2(ratePerDay * 7);
  const daysToDeadline = Math.max(
    0,
    differenceInCalendarDays(parseLocalDate(opts.deadline), parseLocalDate(last.date)),
  );
  const projectedKg = round1(fittedKg + ratePerDay * daysToDeadline);

  let estimatedArrivalDate: string | null = null;
  if (ratePerDay < -0.01 && fittedKg > opts.targetWeightKg) {
    const daysNeeded = (fittedKg - opts.targetWeightKg) / -ratePerDay;
    estimatedArrivalDate = addLocalCalendarDays(last.date, Math.ceil(daysNeeded));
  }

  let paceNote: string;
  if (recentWeeklyRateKg >= 0) {
    paceNote =
      'Recent rate is not losing weight. Projection is an estimate only — not a promise or a crash-diet plan.';
  } else if (Math.abs(recentWeeklyRateKg) > 0.9) {
    paceNote = `Recent pace ~${Math.abs(recentWeeklyRateKg)} kg/week is ambitious. Prefer sustainable loss; never crash diet to force the birthday date.`;
  } else {
    paceNote = `Recent pace ~${Math.abs(recentWeeklyRateKg)} kg/week (estimate). Birthday date is a milestone, not a medical guarantee.`;
  }

  return {
    projectedKg,
    confidence: 'estimate',
    estimatedArrivalDate,
    recentWeeklyRateKg,
    paceNote,
  };
}

/** Rolling mean of weigh-ins within the prior 6 local calendar days (inclusive window of 7). */
export function sevenDayRollingAverage(
  points: { date: string; weightKg: number }[],
): { date: string; avgKg: number }[] {
  const sorted = [...points]
    .filter((w) => Number.isFinite(w.weightKg))
    .sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((p) => {
    const windowStart = addLocalCalendarDays(p.date, -6);
    const window = sorted.filter((w) => w.date >= windowStart && w.date <= p.date);
    const avg = window.reduce((s, w) => s + w.weightKg, 0) / window.length;
    return { date: p.date, avgKg: round2(avg) };
  });
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}
function round1(n: number) {
  return Math.round(n * 10) / 10;
}
function round2(n: number) {
  return Math.round(n * 100) / 100;
}
