/** A workout in progress, set by set. Pure logic; the screen saves it after every tap so nothing is lost. */
import { isAssisted } from '../domain/gym';
import type { SetKind, SetLog, WorkoutEntry, WorkoutExercise } from '../domain/types';
import { parseRepRange } from '../lib/trainingLog';
import { parseRestSeconds } from '../domain/restTimer';

export interface LiveSet {
  kind: SetKind;
  kg: string;
  reps: string;
  rpe: number | null;
  done: boolean;
  /** What the coach asked for */
  plan?: { kg?: number; reps?: number };
  /** He typed his own number, so the coach leaves it alone */
  own?: boolean;
}
export interface LiveExercise {
  name: string;
  /** Plan name when swapped */
  planName: string;
  code: string;
  muscle: string;
  target: string;
  restSec: number;
  cues: string[];
  alts: string[];
  last: SetLog[];
  sets: LiveSet[];
  /** Set by the coach */
  range?: [number, number];
  why?: string;
  move?: 'up' | 'same' | 'down' | 'find';
  timed?: boolean;
  extra?: boolean;
}
export interface LiveSession {
  coach?: boolean;
  /** Filling in a session the band already recorded */
  seen?: WorkoutEntry;
  v: 1;
  date: string;
  title: string;
  note: string;
  startedAt: string;
  at: number;
  exercises: LiveExercise[];
}

const kindOf = (label: string): SetKind => (/^warm/i.test(label) ? 'warmup' : /drop/i.test(label) ? 'drop' : /fail/i.test(label) ? 'failure' : 'work');

/** What was done last time, set by set. Older logs only kept the best set, so that one stands in. */
export function lastSets(history: WorkoutEntry[], name: string, before: string): SetLog[] {
  const key = name.trim().toLowerCase();
  const rows = history.filter((w) => w.date < before).sort((a, b) => b.date.localeCompare(a.date));
  for (const w of rows) {
    const ex = w.exercises?.find((e) => e.name.trim().toLowerCase() === key);
    if (!ex || (ex.weightKg == null && ex.reps == null && !ex.setLogs?.length)) continue;
    return ex.setLogs?.length ? ex.setLogs : [{ kind: 'work', kg: ex.weightKg, reps: ex.reps }];
  }
  return [];
}

export interface PlanRow {
  name: string;
  planName: string;
  code: string;
  muscle: string;
  sets: string[][];
  rest: string;
  cues: string[];
  alts: string[];
  /** A new exercise gets a warm-up set first */
  warmupSet?: boolean;
}

/** The set of the same kind and place from last time, else the last one of that kind. */
export function matchLast(last: SetLog[], kind: SetKind, nth: number): SetLog | undefined {
  const same = last.filter((s) => (s.kind === 'warmup') === (kind === 'warmup') && (kind !== 'drop' || s.kind === 'drop'));
  return same[nth] ?? (kind === 'warmup' ? undefined : same.at(-1) ?? (kind === 'drop' ? undefined : last.filter((s) => s.kind !== 'warmup').at(-1)));
}

const show = (n: number | undefined) => (n == null ? '' : String(n));

export function buildLive(input: { date: string; title: string; note: string; rows: PlanRow[]; history: WorkoutEntry[]; now?: number }): LiveSession {
  const now = input.now ?? Date.now();
  return {
    v: 1,
    date: input.date,
    title: input.title,
    note: input.note,
    startedAt: new Date(now).toISOString(),
    at: 0,
    exercises: input.rows.map((r) => fill(r, lastSets(input.history, r.name, input.date))),
  };
}

export function fill(r: PlanRow, last: SetLog[]): LiveExercise {
  const seen: Record<string, number> = {};
  const plan = r.warmupSet && !r.sets.some((x) => /^warm/i.test(x[0] ?? '')) ? [['Warm-up', '12', ''], ...r.sets] : r.sets;
  const sets = plan.map((row): LiveSet => {
    const kind = kindOf(row[0] ?? '');
    const group = kind === 'warmup' ? 'w' : kind === 'drop' ? 'd' : 's';
    const nth = (seen[group] = (seen[group] ?? -1) + 1);
    const prev = matchLast(last, kind, nth);
    const range = parseRepRange(row[1] ?? '');
    return { kind, kg: show(prev?.kg), reps: show(prev?.reps ?? range?.lo), rpe: null, done: false };
  });
  const top = r.sets.find((s) => !/^warm/i.test(s[0] ?? '')) ?? r.sets[0];
  return { name: r.name, planName: r.planName, code: r.code, muscle: r.muscle, target: top?.[1] ?? '', restSec: parseRestSeconds(r.rest) ?? 90, cues: r.cues, alts: r.alts, last, sets: sets.length ? sets : [{ kind: 'work', kg: '', reps: '', rpe: null, done: false }] };
}

export const num = (s: string): number | undefined => {
  const n = Number(s.replace(',', '.').trim());
  return s.trim() === '' || !Number.isFinite(n) ? undefined : n;
};
/** Null when fine, else what to fix. */
export function problem(s: LiveSet): string | null {
  const kg = num(s.kg);
  const reps = num(s.reps);
  if (s.kg.trim() && (kg == null || kg < 0 || kg > 500)) return 'That weight is too high to be right.';
  if (reps == null || !Number.isInteger(reps) || reps < 1 || reps > 200) return 'Add how many reps you did.';
  return null;
}

const strength = (s: SetLog) => (s.kg ?? 0) * (1 + Math.min(12, s.reps ?? 0) / 30);

/** Finished sets → what gets saved. The best working set also fills the old single-set fields. */
export function toExercises(live: LiveSession): WorkoutExercise[] {
  return live.exercises.flatMap((ex) => {
    const setLogs = ex.sets.filter((s) => s.done).map((s): SetLog => ({ kind: s.kind, ...(num(s.kg) != null ? { kg: num(s.kg) } : {}), ...(num(s.reps) != null ? { reps: num(s.reps) } : {}), ...(s.rpe ? { rpe: s.rpe } : {}), ...(s.plan ? { plan: s.plan } : {}) }));
    if (!setLogs.length) return [];
    const hard = setLogs.filter((s) => s.kind !== 'warmup');
    const way = isAssisted(ex.name) ? -1 : 1;
    const best = [...(hard.length ? hard : setLogs)].sort((a, b) => way * (strength(b) - strength(a)) || (b.reps ?? 0) - (a.reps ?? 0))[0];
    return [{ name: ex.name, sets: hard.length, weightKg: best.kg, reps: best.reps, setLogs }];
  });
}

export const fmtKg = (n: number) => String(Math.round(n * 100) / 100);
export const volume = (list: WorkoutExercise[]) =>
  Math.round(list.reduce((t, e) => t + (e.setLogs ?? []).filter((s) => s.kind !== 'warmup').reduce((v, s) => v + (s.kg ?? 0) * (s.reps ?? 0), 0), 0));
export const hardCount = (list: WorkoutExercise[]) => list.reduce((t, e) => t + (e.setLogs ?? []).filter((s) => s.kind !== 'warmup').length, 0);

/** Plates for one side of the bar, heaviest first. */
export function plates(totalKg: number, barKg = 20, have = [25, 20, 15, 10, 5, 2.5, 1.25]): { each: number[]; left: number } {
  let side = Math.max(0, (totalKg - barKg) / 2);
  const each: number[] = [];
  for (const p of have) while (side >= p - 1e-9) {
    each.push(p);
    side -= p;
  }
  return { each, left: Math.round(side * 200) / 100 };
}

/** Warm-up steps to a working weight, rounded to what a gym has. */
export function warmupSteps(kg: number): { kg: number; reps: number }[] {
  if (kg < 20) return kg >= 8 ? [{ kg: Math.round(kg / 2), reps: 10 }] : [];
  const r = (x: number) => Math.round(x / 2.5) * 2.5;
  return [{ kg: r(kg * 0.4), reps: 10 }, { kg: r(kg * 0.6), reps: 6 }, { kg: r(kg * 0.8), reps: 3 }];
}

const KEY = 'p85-live-session';
/** A session left open is offered again for 12 hours. */
export function readLive(now = Date.now()): LiveSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LiveSession | null;
    if (s?.v !== 1 || !Array.isArray(s.exercises) || now - Date.parse(s.startedAt) > 12 * 3_600_000) return null;
    return s;
  } catch {
    return null;
  }
}
export function saveLive(s: LiveSession | null): void {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the session still runs, it just cannot be resumed */
  }
}
