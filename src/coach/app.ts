/** Joins the coach to the app's logs: today's session with exact weights, and the figures the screens show. */
import * as repo from '../data/repository';
import { muscleRecovery, type MuscleStatus } from '../domain/muscleRecovery';
import { ageFromBirthYear } from '../lib/bodyMetrics';
import { addLocalCalendarDays, toLocalISODate } from '../lib/dates';
import { hrMaxFromAge } from '../health/scores/strain';
import type { SetLog, WorkoutEntry } from '../domain/types';
import { LIBRARY_MUSCLE_INDEX } from '../domain/exerciseLibrary';
import { sessionFor } from '../domain/plan';
import { lastSets, warmupSteps, type LiveExercise, type LiveSession } from '../v1/live';
import { liftOf, loadable } from './kit';
import { learnAll, type StrengthModel } from './strength';
import { prescribe, type Last, type Target, type Today } from './prescribe';
import { buildSession, easyWeek, focusById, pickToday, type Pick, type Session } from './plan';

export interface CoachData {
  today: string;
  history: WorkoutEntry[];
  model: StrengthModel;
  bodyKg: number;
  muscles: MuscleStatus[];
  recovery: number | null;
  sleepHours: number | null;
  hrMax: number | null;
  best: Pick;
  /** He chose it himself today */
  picked: boolean;
  /** Squash is planned and he has not said yet: ask, do not decide */
  ask: boolean;
  next: Pick | null;
  easy: boolean;
  /** A gym session the band saw that has no sets yet */
  unlogged: WorkoutEntry | null;
}

/** Older week plans use other day names */
const SAME: Record<string, string> = { push: 'chestBi', pull: 'backTri', legs: 'legDay', lower: 'legDay', upper: 'vtaper', saturday: 'arms' };
export const focusKey = (k: string) => SAME[k] ?? k;

export async function loadCoach(today = toLocalISODate()): Promise<CoachData> {
  const settings = await repo.getSettings();
  const [history, weights, score, night] = await Promise.all([
    repo.getWorkoutsInRange(addLocalCalendarDays(today, -400), today), repo.getAllWeights(), repo.getDailyScore(today), repo.getSleepByDate(addLocalCalendarDays(today, -1)),
  ]);
  const w = weights.filter((x) => x.isPrimaryMorning).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const bodyKg = w?.weightKg ?? settings.startingWeightKg;
  const muscles = muscleRecovery(history, new Date(), LIBRARY_MUSCLE_INDEX);
  const planned = focusKey(sessionFor(today, settings.routines).key);
  const { best: idea, next } = pickToday({ planned, near: [-1, 1].map((d) => focusKey(sessionFor(addLocalCalendarDays(today, d), settings.routines).key)), history, today, muscles });
  const mine = settings.dayPick?.date === today ? settings.dayPick.id : null;
  const best: Pick = mine ? { id: mine, why: 'Your choice for today' } : idea;
  const didToday = history.some((w) => w.date === today && (w.type === 'squash' || w.type === 'strength'));
  return {
    today, history, bodyKg, muscles, best, next, picked: !!mine, ask: !mine && planned === 'squash' && !didToday,
    model: learnAll(history, bodyKg),
    recovery: score?.recovery ?? null,
    sleepHours: night ? (night.asleepMin ?? (Date.parse(night.wakeTime) - Date.parse(night.bedtime)) / 60_000) / 60 : null,
    hrMax: settings.birthYear == null && !settings.hrMaxOverrideBpm ? null : hrMaxFromAge(ageFromBirthYear(settings.birthYear) ?? 0, settings.hrMaxOverrideBpm),
    easy: easyWeek(history, today),
    unlogged: history.find((x) => x.type === 'strength' && x.imported && !x.exercises?.length && x.date >= addLocalCalendarDays(today, -2)) ?? null,
  };
}

export const sessionOf = (c: CoachData, id: string): Session | null => {
  const f = focusById(id);
  return f ? buildSession(f, c) : null;
};

const GROUP_REC: Record<string, MuscleStatus['id']> = { push: 'chest', shoulders: 'shoulders', pull: 'back', arms: 'biceps', triceps: 'triceps', legs: 'quads', hinge: 'hamstrings', core: 'core', calves: 'calves' };
export function todayFor(c: CoachData, name: string): Today {
  const g = liftOf(name).group;
  const pct = c.muscles.find((m) => m.id === GROUP_REC[g])?.pct ?? 100;
  return { recovery: c.recovery, sleepHours: c.sleepHours, deload: c.easy, muscle: pct < 40 ? 0.92 : pct < 65 ? 0.96 : 1 };
}
export function lastBest(history: WorkoutEntry[], name: string, before: string): Last {
  const sets = lastSets(history, name, before).filter((s) => s.kind !== 'warmup' && s.kind !== 'drop');
  const way = liftOf(name).assist ? -1 : 1;
  return sets.sort((a, b) => way * ((b.kg ?? 0) - (a.kg ?? 0)) || (b.reps ?? 0) - (a.reps ?? 0))[0] ?? null;
}
export const targetFor = (c: CoachData, name: string, range: [number, number], model = c.model): Target => prescribe(model, name, range, todayFor(c, name), lastBest(c.history, name, c.today));

const show = (n: number | null | undefined) => (n == null ? '' : String(n));
/** One exercise ready to log: warm-ups, then working sets with the coach's numbers already in. */
export function liveExercise(c: CoachData, r: { name: string; muscle: string; sets: number; range: [number, number]; rest: number; cues: string[]; alts: string[]; drop: boolean; note: string | null; extra: boolean }, code: string, warm: boolean, model = c.model): LiveExercise {
  const t = targetFor(c, r.name, r.range, model);
  const l = liftOf(r.name);
  const plan = { ...(t.kg != null ? { kg: t.kg } : {}), reps: t.reps };
  const ramp = warm && t.kg ? warmupSteps(t.kg).slice(0, l.kit === 'barbell' && t.kg >= 60 ? 3 : 2).map((w) => ({ kg: loadable(w.kg, l.kit), reps: w.reps })).filter((w, i, a) => w.kg < t.kg! && a.findIndex((q) => q.kg === w.kg) === i) : [];
  const n = Math.max(2, r.sets + t.setsDelta);
  return {
    name: r.name, planName: r.name, code, muscle: r.muscle, target: t.timed ? `${t.reps} seconds` : `${r.range[0]}-${r.range[1]}`, restSec: r.rest, cues: r.cues, alts: r.alts,
    last: lastSets(c.history, r.name, c.today), range: r.range, why: r.note ?? t.why, move: t.move, timed: t.timed, extra: r.extra,
    sets: [
      ...ramp.map((w) => ({ kind: 'warmup' as const, kg: show(w.kg), reps: show(w.reps), rpe: null, done: false })),
      ...Array.from({ length: n }, () => ({ kind: 'work' as const, kg: show(t.kg), reps: show(t.reps), rpe: null, done: false, plan })),
      ...(r.drop && t.kg ? [{ kind: 'drop' as const, kg: show(loadable(t.kg * 0.7, l.kit)), reps: show(r.range[1]), rpe: null, done: false }] : []),
    ],
  };
}

export function coachLive(c: CoachData, s: Session, now = Date.now()): LiveSession {
  const warmed = new Set<string>();
  return {
    v: 1, date: c.today, title: s.focus.title, note: `Plan: ${s.focus.title}`, startedAt: new Date(now).toISOString(), at: 0, coach: true,
    exercises: s.rows.map((r, i) => {
      const g = liftOf(r.name).group;
      const heavy = r.range[0] <= 8;
      const warm = !warmed.has(g) && (heavy || i === 0);
      warmed.add(g);
      return liveExercise(c, r, String(i + 1), warm);
    }),
  };
}

/** What the finished part of this session says about strength, before it is saved. */
export function modelNow(c: CoachData, live: LiveSession): StrengthModel {
  const m = learnAll(c.history, c.bodyKg);
  for (const e of live.exercises) {
    const done = e.sets.filter((x) => x.done).map((x): SetLog => ({ kind: x.kind, kg: x.kg ? Number(x.kg.replace(',', '.')) : undefined, reps: Number(x.reps) || undefined, ...(x.rpe ? { rpe: x.rpe } : {}), ...(x.plan ? { plan: x.plan } : {}) }));
    if (done.length) m.learn(e.name, done, c.today);
  }
  return m;
}
