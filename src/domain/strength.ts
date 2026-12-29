/**
 * Strength progress from logged top sets.
 *
 * Estimated 1-rep max uses Epley, kg × (1 + reps / 30), and only from sets of 10 reps or fewer:
 * prediction gets unreliable above that (Reynolds et al. 2006). Higher-rep work is tracked by the
 * weight itself, bodyweight work by reps.
 */
import { isAssisted } from './gym';
import { differenceInCalendarDays } from 'date-fns';
import { parseLocalDate } from '../lib/dates';
import { isDeload } from './plan';
import type { ISODate, WorkoutEntry } from './types';

export const MAX_E1RM_REPS = 10;

export function e1rm(kg: number | undefined, reps: number | undefined): number | null {
  if (!kg || kg <= 0 || !reps || reps < 1 || reps > MAX_E1RM_REPS) return null;
  return reps === 1 ? kg : Math.round(kg * (1 + reps / 30) * 10) / 10;
}

export interface StrengthPoint {
  date: ISODate;
  weightKg: number | null;
  reps: number | null;
  /** What the chart plots, in `metric` units */
  value: number;
  /** Deload week: shown, but left out of the trend */
  deload: boolean;
}

export type StrengthMetric = 'e1rm' | 'weight' | 'reps';
export type StrengthStatus = 'new' | 'up' | 'steady' | 'stalled' | 'slipping';

export interface LiftProgress {
  name: string;
  metric: StrengthMetric;
  points: StrengthPoint[];
  best: StrengthPoint;
  latest: StrengthPoint;
  status: StrengthStatus;
  /** Sessions since the best one */
  sinceBest: number;
}

/** Sessions without a new best, over at least this many days, before a lift counts as stalled. */
export const STALL_SESSIONS = 3;
export const STALL_DAYS = 14;

export const METRIC_LABEL: Record<StrengthMetric, string> = {
  e1rm: 'Estimated 1-rep max',
  weight: 'Top weight',
  reps: 'Best reps',
};

type Raw = { date: ISODate; kg: number | null; reps: number | null };

function beats(metric: StrengthMetric, a: StrengthPoint, b: StrengthPoint): boolean {
  if (a.value !== b.value) return a.value > b.value;
  // Same weight for more reps is still progress.
  return metric === 'weight' && (a.reps ?? 0) > (b.reps ?? 0);
}

function buildLift(name: string, rows: Raw[], today: ISODate): LiftProgress | null {
  const loaded = rows.filter((r) => r.kg != null && r.kg > 0);
  const withMax = loaded.filter((r) => e1rm(r.kg!, r.reps ?? undefined) != null);
  // One metric per lift, or the line would jump when the rep range changes.
  const metric: StrengthMetric = loaded.length === 0 ? 'reps' : withMax.length * 2 >= loaded.length ? 'e1rm' : 'weight';
  const use = metric === 'e1rm' ? withMax : metric === 'weight' ? loaded : rows.filter((r) => r.reps != null && r.reps > 0);

  const byDate = new Map<ISODate, StrengthPoint>();
  for (const r of use) {
    const value = metric === 'e1rm' ? e1rm(r.kg!, r.reps!)! : metric === 'weight' ? r.kg! : r.reps!;
    const p: StrengthPoint = { date: r.date, weightKg: r.kg, reps: r.reps, value, deload: isDeload(r.date) };
    const prev = byDate.get(r.date);
    if (!prev || beats(metric, p, prev)) byDate.set(r.date, p);
  }
  const points = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!points.length) return null;

  const trend = points.filter((p) => !p.deload);
  const series = trend.length ? trend : points;
  let bestAt = 0;
  series.forEach((p, i) => {
    if (beats(metric, p, series[bestAt])) bestAt = i;
  });
  const best = series[bestAt];
  const latest = series[series.length - 1];
  const sinceBest = series.length - 1 - bestAt;
  const idleDays = differenceInCalendarDays(parseLocalDate(today), parseLocalDate(best.date));

  let status: StrengthStatus = 'steady';
  if (series.length < 3) status = 'new';
  else if (sinceBest >= 2 && series.slice(-2).every((p) => p.value < best.value * 0.95)) status = 'slipping';
  else if (sinceBest >= STALL_SESSIONS && idleDays >= STALL_DAYS) status = 'stalled';
  else if (sinceBest === 0) status = 'up';
  return { name, metric, points, best, latest, status, sinceBest };
}

const ORDER: Record<StrengthStatus, number> = { slipping: 0, stalled: 1, up: 2, steady: 3, new: 4 };

/** Every logged lift: the ones needing attention first, then by how often they are trained. */
export function strengthProgress(workouts: WorkoutEntry[], today: ISODate): LiftProgress[] {
  const rows = new Map<string, { name: string; list: Raw[] }>();
  for (const w of [...workouts].sort((a, b) => a.date.localeCompare(b.date))) {
    if (w.date > today) continue;
    for (const ex of w.exercises ?? []) {
      const name = ex.name.trim();
      if (!name || isAssisted(name)) continue;
      const hit = rows.get(name.toLowerCase()) ?? { name, list: [] };
      hit.list.push({ date: w.date, kg: ex.weightKg ?? null, reps: ex.reps ?? null });
      rows.set(name.toLowerCase(), hit);
    }
  }
  return [...rows.values()]
    .map(({ name, list }) => buildLift(name, list, today))
    .filter((l): l is LiftProgress => l != null)
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.points.length - a.points.length || a.name.localeCompare(b.name));
}

/** What to do about it. In a calorie deficit, holding a lift is already a good result. */
export function liftAdvice(l: LiftProgress): string {
  switch (l.status) {
    case 'slipping':
      return 'Down more than 5% two sessions running. Check sleep and protein first, then take one light session at about 80% before pushing again.';
    case 'stalled':
      return `No new best in ${l.sinceBest} sessions. While losing fat, holding is fine. To restart it: drop the weight 10% and build back up, or swap to an alternative for a few weeks.`;
    case 'up':
      return 'Your last session was your best. Keep adding a rep or a small plate.';
    case 'new':
      return 'Log it three times and the trend shows up here.';
    default:
      return 'Close to your best. Nothing to change.';
  }
}
