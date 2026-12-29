/** Every lifting session the Train page can show: the original plan days plus the squash-week days. */
import plan from './trainingPlan.json';
import { groupsForMuscle } from './muscleRecovery';
import { loggedSetRow } from '../lib/trainingLog';
import { forGym } from './gym';
import type { WorkoutEntry } from './types';

export interface PlanExercise {
  code: string;
  name: string;
  muscle: string;
  sets: string[][];
  rest: string;
  cues: string[];
  why: string;
  alts: string[];
  advanced: string | null;
  blockB: string | null;
  demo: string;
  warmupSet: boolean;
  note: string | null;
  pair: string | null;
}

const base = plan.days as Record<string, PlanExercise[]>;

function take(day: string, name: string, over: Partial<PlanExercise>): PlanExercise {
  const ex = base[day]?.find((e) => e.name === name);
  if (!ex) throw new Error(`${day}: no exercise "${name}"`);
  return { ...ex, note: null, pair: null, ...over };
}

const pairA = (n: number, rest = '45 sec') => ({ code: `${n}A`, pair: `Pair (with ${n}B)`, rest: `${rest}, then ${n}B.` });
const pairB = (n: number, rest = '45 sec') => ({ code: `${n}B`, pair: `Pair (with ${n}A)`, rest: `${rest}, then back to ${n}A.` });

/** Monday: chest first while fresh, side delts added because no other day trains them. */
const chestBi: PlanExercise[] = [
  take('push', 'Smith incline press', { code: '1' }),
  take('push', 'Smith flat bench press', { code: '2' }),
  take('push', 'High-to-low cable fly', pairA(3)),
  take('push', 'Cable lateral raise', {
    ...pairB(3),
    why: 'The only direct side-delt work of the week, so do not skip it. Pairs with the fly because it uses a different muscle.',
  }),
  take('pull', 'EZ bar curl', {
    code: '4',
    rest: '90 sec.',
    why: 'Heavy biceps work. They are fresh here: pressing does not tire them.',
  }),
  take('pull', 'Incline dumbbell curl', { code: '5', rest: '60 sec.' }),
  take('arms', 'Rope hammer curl', pairA(6)),
  take('push', 'Cable crunch', pairB(6)),
];

/** Wednesday: back, rear delts, triceps. */
const backTri: PlanExercise[] = [
  take('pull', 'Lat pulldown, wide grip', { code: '1' }),
  take('pull', 'Chest-supported row machine', { code: '2' }),
  take('pull', 'Seated cable row, close grip', { code: '3' }),
  take('pull', 'Straight-arm cable pulldown', pairA(4)),
  take('pull', 'Rear delt fly machine', {
    ...pairB(4),
    why: 'Rear delts balance all the pressing and the racket arm. This is their main work of the week.',
  }),
  take('push', 'Rope pushdown', pairA(5)),
  take('pull', 'Hanging knee raise', pairB(5)),
  take('push', 'Overhead cable triceps extension', { code: '6', rest: '60 sec.' }),
];

/** Friday: one squat, one hinge, then isolation. Lunges are left out: squash is full of them. */
const legDay: PlanExercise[] = [
  take('legs', 'Barbell squat', { code: '1' }),
  take('lower', 'Romanian deadlift', {
    code: '2',
    why: 'The hip hinge: hamstrings and glutes under a long stretch. Squat and hinge together cover the whole leg.',
  }),
  take('legs', 'Leg extension', pairA(3)),
  take('legs', 'Seated leg curl', pairB(3)),
  take('legs', 'Standing calf raise', { code: '4' }),
  take('upper', 'Incline dumbbell press', {
    ...pairA(5, '60 sec'),
    why: 'Top-up. Chest gets its second session of the week here.',
  }),
  take('upper', 'Single-arm cable row', {
    ...pairB(5, '60 sec'),
    why: 'Top-up. Back gets its second session of the week here.',
  }),
];

export const SESSIONS: Record<string, PlanExercise[]> = { ...base, chestBi, backTri, legDay };

export interface SessionCardio {
  title: string;
  how: string[];
}

export const SESSION_CARDIO: Record<string, SessionCardio> = {
  ...(plan.cardio as Record<string, SessionCardio>),
  chestBi: {
    title: 'Incline walk, 12 min',
    how: ['Speed 5.0-5.5 km/h, incline 8-10%', 'Keep it easy enough to talk. Squash is tomorrow.'],
  },
  backTri: {
    title: 'Easy bike, 12 min',
    how: ['Steady, easy enough to talk', 'No intervals today: squash tomorrow is your hard cardio.'],
  },
  legDay: {
    title: 'Easy walk, 10 min',
    how: ['Flat and slow', 'Two hard squash days already cover the hard cardio.'],
  },
};

/** RPE × minutes (Foster's session load) from which a squash day counts as hard on the legs. */
export const HARD_SQUASH_LOAD = 240;

export type LegDayCheck = { light: boolean; reason: 'logged' | 'planned' | 'easy' | 'none' };

/**
 * Did yesterday's squash take something out of the legs? Uses what was logged; with no log, a planned
 * match counts as played unless it was skipped. Research on the day after squash itself is thin, so
 * this is a precaution, not a measured effect.
 */
export function squashBefore(yesterday: WorkoutEntry[], planned: boolean, skipped: boolean): LegDayCheck {
  const played = yesterday.filter((w) => w.type === 'squash');
  if (played.length) {
    // Time or effort not logged: be careful with the legs, as for a planned match.
    if (played.some((w) => w.durationMin == null || w.perceivedEffort == null)) return { light: true, reason: 'planned' };
    const load = played.reduce((s, w) => s + w.durationMin! * w.perceivedEffort!, 0);
    return load >= HARD_SQUASH_LOAD ? { light: true, reason: 'logged' } : { light: false, reason: 'easy' };
  }
  return planned && !skipped ? { light: true, reason: 'planned' } : { light: false, reason: 'none' };
}

const LOWER = ['quads', 'hamstrings', 'glutes'];

/** Leg day after hard squash: the first three leg exercises lose one set each. The logged top set stays. */
export function lightenLegs(list: PlanExercise[]): PlanExercise[] {
  let cuts = 3;
  return list.map((ex) => {
    if (cuts === 0 || ex.sets.length < 3 || !groupsForMuscle(ex.muscle).some((g) => LOWER.includes(g))) return ex;
    cuts -= 1;
    const keep = loggedSetRow(ex.sets);
    let drop = ex.sets.length - 1;
    if (ex.sets[drop] === keep) drop -= 1;
    return { ...ex, sets: ex.sets.filter((_, i) => i !== drop) };
  });
}


/** A plan day with only what his gym has. The stand-in keeps the sets, the place in the day and the swaps. */
export function gymSession(key: string): PlanExercise[] {
  return (SESSIONS[key] ?? []).map((e) => {
    const name = forGym(e.name, e.alts);
    return { ...e, name, blockB: e.blockB && forGym(e.blockB, e.alts), alts: [...new Set(e.alts.map((a) => forGym(a)))].filter((a) => a !== name) };
  });
}
