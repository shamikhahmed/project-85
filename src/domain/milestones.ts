/**
 * Milestones earned from logged data only. A missed day never removes one already earned.
 * Weight milestones use the 7-day average (needs 3+ weigh-ins in the window), so one
 * light morning can't unlock a milestone the trend hasn't reached.
 */
import type { ISODate } from './types';

export interface Milestone {
  id: string;
  kind: 'weight' | 'training' | 'consistency';
  title: string;
  /** When it was reached; null while still ahead */
  reached: ISODate | null;
  /** Progress toward it, 0–1, for the next one in each kind */
  progress?: number;
}

export interface MilestoneInput {
  startKg: number;
  targetKg: number;
  weights: { date: ISODate; weightKg: number }[];
  /** Dates with at least one workout */
  trainingDates: ISODate[];
  /** Dates with anything logged */
  loggedDates: ISODate[];
}

/** Mean of weigh-ins in the 7 days ending on each weigh-in date, from 3 weigh-ins up. */
export function rollingAverages(weights: { date: ISODate; weightKg: number }[]): { date: ISODate; avg: number }[] {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const out: { date: ISODate; avg: number }[] = [];
  const dayNum = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  for (const w of sorted) {
    const win = sorted.filter((x) => x.date <= w.date && dayNum(w.date) - dayNum(x.date) < 7);
    if (win.length >= 3) out.push({ date: w.date, avg: win.reduce((s, x) => s + x.weightKg, 0) / win.length });
  }
  return out;
}

/** Longest run of consecutive calendar days in a sorted, de-duplicated list; with its end date. */
export function longestRun(dates: ISODate[]): { length: number; end: ISODate | null; ends: Map<number, ISODate> } {
  const ds = [...new Set(dates)].sort();
  const dayNum = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  let best = 0;
  let bestEnd: ISODate | null = null;
  let run = 0;
  const ends = new Map<number, ISODate>(); // first date each run length was reached
  ds.forEach((d, i) => {
    run = i > 0 && dayNum(d) - dayNum(ds[i - 1]) === 1 ? run + 1 : 1;
    if (!ends.has(run)) ends.set(run, d);
    if (run > best) {
      best = run;
      bestEnd = d;
    }
  });
  return { length: best, end: bestEnd, ends };
}

export function buildMilestones(input: MilestoneInput): Milestone[] {
  const out: Milestone[] = [];

  // Weight: every 2 kg below the start, and the target itself.
  const avgs = rollingAverages(input.weights);
  const steps: number[] = [];
  for (let kg = input.startKg - 2; kg > input.targetKg; kg -= 2) steps.push(Math.round(kg * 10) / 10);
  steps.push(input.targetKg);
  const latestAvg = avgs.at(-1)?.avg ?? null;
  let nextWeightShown = false;
  for (const kg of steps) {
    const hit = avgs.find((a) => a.avg <= kg);
    if (hit || !nextWeightShown) {
      out.push({
        id: `w-${kg}`,
        kind: 'weight',
        title: kg === input.targetKg ? `Target: ${kg} kg average` : `${kg} kg average`,
        reached: hit?.date ?? null,
        progress: hit || latestAvg == null ? undefined : clamp01((input.startKg - latestAvg) / (input.startKg - kg)),
      });
      if (!hit) nextWeightShown = true;
    }
  }

  // Training: total sessions.
  const sessions = [...new Set(input.trainingDates)].sort();
  let nextTrainShown = false;
  for (const n of [1, 10, 25, 50, 75]) {
    const reached = sessions[n - 1] ?? null;
    if (reached || !nextTrainShown) {
      out.push({
        id: `t-${n}`,
        kind: 'training',
        title: n === 1 ? 'First session logged' : `${n} sessions`,
        reached,
        progress: reached ? undefined : clamp01(sessions.length / n),
      });
      if (!reached) nextTrainShown = true;
    }
  }

  // Consistency: days in a row with anything logged.
  const run = longestRun(input.loggedDates);
  let nextRunShown = false;
  for (const n of [3, 7, 14, 30]) {
    const reached = run.ends.get(n) ?? null;
    if (reached || !nextRunShown) {
      out.push({
        id: `c-${n}`,
        kind: 'consistency',
        title: `${n} days logged in a row`,
        reached,
        progress: reached ? undefined : clamp01(run.length / n),
      });
      if (!reached) nextRunShown = true;
    }
  }
  return out;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
