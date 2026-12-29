/**
 * Readiness, an estimate from what you tell the app — not a medical measurement.
 *
 * Inputs: last night's sleep, a two-question morning check-in (soreness, energy) and
 * yesterday's training load (session RPE = effort 1–10 × minutes; Foster 2001).
 * Self-reported wellness tracks training load better than most objective markers
 * (Saw, Main & Gastin 2016, systematic review). Sleep loss lowers next-day performance
 * (Fullagar et al. 2015). Weights below are our own and deliberately simple.
 *
 * Missing inputs lower the confidence, never the score: the score is averaged over
 * what is known. Fewer than two inputs gives no score at all.
 */
import type { DailyNotes, WorkoutEntry } from './types';

export type ReadinessLevel = 'good' | 'ok' | 'low' | 'unknown';

export interface Readiness {
  level: ReadinessLevel;
  /** 0–100 in steps of 5; null when unknown */
  score: number | null;
  /** How many of the 4 inputs were available */
  inputs: number;
  reasons: string[];
  advice: string;
}

const lerp = (x: number, pts: [number, number][]) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x0, y0] = pts[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return pts[pts.length - 1][1];
};

export const sleepFactor = (h: number) => lerp(h, [[4.5, 0.15], [5, 0.3], [6, 0.6], [7, 0.85], [7.5, 1]]);
const SORE: Record<1 | 2 | 3 | 4, number> = { 1: 1, 2: 0.75, 3: 0.45, 4: 0.2 };
const ENERGY: Record<1 | 2 | 3 | 4, number> = { 1: 0.2, 2: 0.5, 3: 0.8, 4: 1 };

/** Session load for a day: minutes × effort. Null when a session has no time or effort logged, because then it is not known. */
export function dayLoad(workouts: WorkoutEntry[]): number | null {
  let sum = 0;
  for (const w of workouts) {
    const mins = w.recorded?.minutes ?? w.durationMin;
    if (mins == null || w.perceivedEffort == null) return null;
    sum += mins * w.perceivedEffort;
  }
  return sum;
}
export const loadFactor = (load: number) => lerp(load, [[0, 1], [300, 0.85], [450, 0.7], [700, 0.55]]);

const W = { sleep: 0.35, sore: 0.25, energy: 0.25, load: 0.15 };

export function assessReadiness(opts: {
  sleepHours: number | null;
  notes: Pick<DailyNotes, 'soreness' | 'energyLevel'> | undefined;
  yesterday: WorkoutEntry[] | null;
  todayKind: 'lift' | 'squash' | 'rest';
}): Readiness {
  const parts: { w: number; v: number }[] = [];
  const reasons: string[] = [];
  if (opts.sleepHours != null) {
    parts.push({ w: W.sleep, v: sleepFactor(opts.sleepHours) });
    if (opts.sleepHours < 6) reasons.push(`Short sleep (${opts.sleepHours} h)`);
    else if (opts.sleepHours >= 7.5) reasons.push(`Slept ${opts.sleepHours} h`);
  }
  const sore = opts.notes?.soreness;
  if (sore) {
    parts.push({ w: W.sore, v: SORE[sore] });
    if (sore >= 3) reasons.push(sore === 4 ? 'Very sore' : 'Sore');
  }
  const energy = opts.notes?.energyLevel;
  if (energy) {
    parts.push({ w: W.energy, v: ENERGY[energy] });
    if (energy <= 2) reasons.push('Low energy');
  }
  if (opts.yesterday) {
    const load = dayLoad(opts.yesterday);
    if (load != null) {
      parts.push({ w: W.load, v: loadFactor(load) });
      if (load >= 450) reasons.push('Hard session yesterday');
    }
  }
  if (parts.length < 2) {
    return {
      level: 'unknown',
      score: null,
      inputs: parts.length,
      reasons,
      advice: 'Answer the two check-in questions and log last night’s sleep to see this.',
    };
  }
  const total = parts.reduce((s, p) => s + p.w, 0);
  const raw = parts.reduce((s, p) => s + p.w * p.v, 0) / total;
  const score = Math.round((raw * 100) / 5) * 5;
  const level: ReadinessLevel = score >= 75 ? 'good' : score >= 55 ? 'ok' : 'low';
  const advice =
    opts.todayKind === 'rest'
      ? level === 'low'
        ? 'Rest day well timed. Sleep early, walk easy.'
        : 'Rest day. An easy walk or 10 minutes of mobility is plenty.'
      : level === 'good'
        ? 'Train as planned.'
        : level === 'ok'
          ? 'Train, but stop 1–2 reps short of failure on every set.'
          : opts.todayKind === 'squash'
            ? 'Play easier today, or do drills instead of a match.'
            : 'Go about 10% lighter, or swap for a quick mobility session.';
  return { level, score, inputs: parts.length, reasons, advice };
}
