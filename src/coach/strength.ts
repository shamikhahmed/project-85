/**
 * How strong he is on every lift, learned from every set.
 *
 * Strength on a lift is split into three parts, in logs: him overall, the muscle group, and the lift
 * itself. A set moves all three by how sure each one is (a Kalman filter), so beating the plan on incline
 * press also raises flat and shoulder press, and nudges everything else a little.
 * One-rep strength from a set: Epley, kg × (1 + reps he could have done ÷ 30).
 */
import type { WorkoutEntry, SetLog } from '../domain/types';
import { liftOf, type Group, type Lift } from './kit';

const S0 = { all: 0.2, group: 0.14, lift: 0.16 };
/** How far each can drift in a day */
const DRIFT = { all: 0.004, group: 0.005, lift: 0.008 };
/**
 * Reps he had left. "Easy" only says "at least this many", so it counts for more than its number.
 * When he says nothing: meeting the target means he stopped because he was asked to, missing it means he was done.
 */
function left(s: SetLog): { rir: number; sd: number } {
  if (s.rpe != null) return s.rpe >= 8 ? { rir: 10 - s.rpe, sd: 0 } : s.rpe >= 7 ? { rir: 3.5, sd: 0.01 } : s.rpe >= 6 ? { rir: 5.5, sd: 0.03 } : { rir: 8, sd: 0.05 };
  if (s.kind === 'failure') return { rir: 0, sd: 0 };
  const same = s.plan?.reps && (s.plan.kg == null || s.kg == null || s.kg >= s.plan.kg);
  if (same && s.reps! < s.plan!.reps!) return { rir: 0.5, sd: 0.02 };
  return { rir: same && s.reps === s.plan!.reps ? 3 : 2, sd: 0.025 };
}

export interface Seen {
  /** log one-rep strength this set shows */
  y: number;
  sd: number;
}

export function readSet(l: Lift, s: SetLog, bodyKg: number): Seen | null {
  if (s.kind === 'warmup' || l.timed || l.assist || !s.reps || s.reps < 1) return null;
  const kg = (s.kg ?? 0) + l.own * bodyKg;
  if (kg <= 0) return null;
  const { rir, sd: loose } = left(s);
  const could = s.reps + rir;
  // Above about 15 reps the formula says little about one-rep strength.
  const sd = 0.02 + 0.0025 * could + loose + (could > 15 ? (could - 15) * 0.012 : 0) + (s.kind === 'drop' ? 0.08 : 0);
  return { y: Math.log(kg * (1 + Math.min(could, 25) / 30)), sd };
}
/** The set that shows the most strength. Later sets are tired ones. */
export function bestSeen(l: Lift, sets: SetLog[], bodyKg: number): Seen | null {
  return sets.map((s) => readSet(l, s, bodyKg)).filter((x): x is Seen => !!x).sort((a, b) => b.y - b.sd * 0.5 - (a.y - a.sd * 0.5))[0] ?? null;
}

export interface Estimate {
  /** One-rep strength in kg on the bar (his own weight taken off for pull-ups) */
  oneRep: number;
  /** Spread, as a share: 0.05 is very sure, 0.2 a guess */
  sd: number;
  sessions: number;
  lastDate: string | null;
}

export class StrengthModel {
  private x: number[] = [0];
  private P: number[][] = [[S0.all ** 2]];
  private at = new Map<string, number>([['all', 0]]);
  private day: number | null = null;
  readonly seen = new Map<string, { n: number; last: string; log: { date: string; y: number }[] }>();

  readonly bodyKg: number;
  constructor(bodyKg: number) {
    this.bodyKg = bodyKg;
  }

  private add(key: string, sd: number): number {
    const i = this.at.get(key);
    if (i != null) return i;
    const n = this.x.length;
    this.at.set(key, n);
    this.x.push(0);
    this.P.forEach((r) => r.push(0));
    this.P.push([...Array(n).fill(0), sd * sd]);
    return n;
  }
  private rows(l: Lift) {
    return [0, this.add(`g:${l.group}`, S0.group), this.add(`l:${l.key}`, S0.lift)];
  }
  private prior = (l: Lift) => Math.log(l.share * this.bodyKg);

  /** Let time pass: old knowledge gets a little less sure. */
  private to(date: string) {
    const d = Date.parse(date) / 86_400_000;
    if (this.day != null && d > this.day) {
      const days = Math.min(60, d - this.day);
      for (const [k, i] of this.at) this.P[i][i] += days * (k === 'all' ? DRIFT.all : k.startsWith('g:') ? DRIFT.group : DRIFT.lift) ** 2;
    }
    this.day = Math.max(this.day ?? d, d);
  }

  learn(name: string, sets: SetLog[], date: string): Seen | null {
    const l = liftOf(name);
    const s = bestSeen(l, sets, this.bodyKg);
    if (!s) return null;
    this.to(date);
    const idx = this.rows(l);
    const n = this.x.length;
    const Ph = Array.from({ length: n }, (_, i) => idx.reduce((t, j) => t + this.P[i][j], 0));
    const S = idx.reduce((t, j) => t + Ph[j], 0) + s.sd ** 2;
    let err = s.y - (this.prior(l) + idx.reduce((t, j) => t + this.x[j], 0));
    // A typing slip (600 for 60) must not rewrite everything: beyond four spreads it counts for less.
    const lim = 4 * Math.sqrt(S);
    if (Math.abs(err) > lim) err = Math.sign(err) * lim * (lim / Math.abs(err));
    for (let i = 0; i < n; i++) this.x[i] += (Ph[i] / S) * err;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) this.P[i][j] -= (Ph[i] * Ph[j]) / S;
    const rec = this.seen.get(l.key) ?? { n: 0, last: date, log: [] };
    rec.n++;
    rec.last = date;
    rec.log.push({ date, y: s.y });
    this.seen.set(l.key, rec);
    return s;
  }

  estimate(name: string): Estimate {
    const l = liftOf(name);
    const idx = this.rows(l);
    const m = this.prior(l) + idx.reduce((t, j) => t + this.x[j], 0);
    let v = 0;
    for (const i of idx) for (const j of idx) v += this.P[i][j];
    const rec = this.seen.get(l.key);
    return { oneRep: Math.exp(m) - l.own * this.bodyKg, sd: Math.sqrt(Math.max(1e-6, v)), sessions: rec?.n ?? 0, lastDate: rec?.last ?? null };
  }

  /** Strength of a muscle group next to the starting guess: 1 is a few months of training. */
  groupLevel(g: Group): number {
    const i = this.at.get(`g:${g}`);
    return Math.exp(this.x[0] + (i == null ? 0 : this.x[i]));
  }
}

const setsOf = (e: NonNullable<WorkoutEntry['exercises']>[number]): SetLog[] => e.setLogs ?? (e.reps ? [{ kind: 'work', kg: e.weightKg, reps: e.reps }] : []);

export function learnAll(history: WorkoutEntry[], bodyKg: number): StrengthModel {
  const m = new StrengthModel(bodyKg);
  for (const w of [...history].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))) for (const e of w.exercises ?? []) m.learn(e.name, setsOf(e), w.date);
  return m;
}
