/**
 * What to train today and with which exercises, for one goal: lean with a V taper. Wide shoulders and back,
 * full upper chest and arms, a small waist. Exercises get harder as he gets stronger; muscles that fall behind
 * in the week are added to whatever day it is.
 */
import { EXERCISE_BY_ID, muscleWords } from '../domain/exerciseLibrary';
import { atGym } from '../domain/gym';
import type { MuscleStatus } from '../domain/muscleRecovery';
import type { WorkoutEntry } from '../domain/types';
import type { Muscle } from '../move3d/poses';
import { liftOf, musclesOf, type Group } from './kit';
import type { StrengthModel } from './strength';

/** Hard sets a week. 20 where the look comes from, enough to grow or keep elsewhere. */
export const WEEK_SETS: Record<Muscle, number> = {
  sideDelt: 18, lats: 18, chest: 18, biceps: 16, triceps: 14, abs: 16, rearDelt: 12, midBack: 14, frontDelt: 6, obliques: 6,
  quads: 12, hamstrings: 10, glutes: 8, calves: 8, traps: 4, forearms: 4, lowerBack: 2, adductors: 2,
};
export const MUSCLE_NAME: Record<Muscle, string> = {
  sideDelt: 'Side shoulders', lats: 'Lats', chest: 'Chest', biceps: 'Biceps', triceps: 'Triceps', abs: 'Abs', rearDelt: 'Rear shoulders', midBack: 'Mid back', frontDelt: 'Front shoulders',
  obliques: 'Obliques', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', traps: 'Traps', forearms: 'Forearms', lowerBack: 'Lower back', adductors: 'Inner thigh',
};
/** Shown on the goal page, most important first */
export const SHAPE: Muscle[] = ['sideDelt', 'lats', 'chest', 'abs', 'biceps', 'triceps', 'rearDelt', 'midBack', 'quads', 'hamstrings', 'glutes', 'calves'];

type Slot = {
  /** Library ids from easier to harder. The last ones need more strength and practice. */
  ladder: string[];
  /** Same job, another feel: used when a lift is stuck */
  alt: string;
  group: Group;
  reps: [number, number];
  rest: number;
  sets: number;
};
const s = (ladder: string[], alt: string, group: Group, reps: [number, number], rest: number, sets = 3): Slot => ({ ladder, alt, group, reps, rest, sets });
export const SLOTS = {
  upperPress: s(['smith-incline', 'incline-db', 'incline-db', 'incline-bb'], 'smith-incline', 'push', [6, 10], 150, 4),
  flatPress: s(['machine-press', 'db-bench', 'bb-bench', 'bb-bench'], 'smith-bench', 'push', [6, 10], 150),
  fly: s(['pec-deck', 'low-high-fly', 'low-high-fly', 'incline-db-fly'], 'cable-fly', 'push', [10, 15], 75),
  vertical: s(['lat-pulldown', 'lat-pulldown', 'pull-up', 'pull-up'], 'close-pulldown', 'pull', [6, 10], 135, 4),
  row: s(['cable-row', 'cable-row', 'db-row', 'bb-row'], 'incline-db-row', 'pull', [8, 12], 120),
  latIso: s(['straight-arm', 'straight-arm', 'db-pullover', 'db-pullover'], 'close-pulldown', 'pull', [10, 15], 75),
  press: s(['machine-shoulder-press', 'db-shoulder-press', 'db-shoulder-press', 'ohp'], 'arnold', 'shoulders', [6, 10], 135),
  side: s(['db-lateral', 'cable-lateral', 'cable-lateral', 'cable-lateral'], 'db-lateral', 'shoulders', [12, 20], 60, 4),
  side2: s(['cable-lateral', 'db-lateral', 'db-lateral', 'db-lateral'], 'db-front-raise', 'shoulders', [12, 20], 60),
  rear: s(['reverse-pec-deck', 'rope-rear-row', 'cable-rear-fly', 'cable-rear-fly'], 'db-rear-fly', 'shoulders', [12, 20], 60),
  curl: s(['db-curl', 'ez-curl', 'ez-curl', 'bb-curl'], 'cable-curl', 'arms', [8, 12], 90),
  curlLong: s(['cable-curl', 'incline-curl', 'incline-curl', 'incline-curl'], 'db-curl', 'arms', [10, 15], 75),
  hammer: s(['hammer-curl', 'hammer-curl', 'rope-hammer-curl', 'cross-hammer'], 'rope-hammer-curl', 'arms', [10, 15], 60, 2),
  triLong: s(['db-overhead-ext', 'overhead-cable-ext', 'overhead-cable-ext', 'skull-crusher'], 'db-overhead-ext', 'triceps', [10, 15], 75),
  triOuter: s(['rope-pushdown', 'rope-pushdown', 'vbar-pushdown', 'close-grip-bench'], 'db-lying-ext', 'triceps', [8, 12], 75),
  absTop: s(['cable-crunch', 'cable-crunch', 'cable-crunch', 'cable-crunch'], 'decline-crunch', 'core', [10, 15], 60),
  absLow: s(['reverse-crunch', 'hanging-knee-raise', 'hanging-knee-raise', 'hanging-knee-raise'], 'lying-leg-raise', 'core', [8, 15], 60),
  absHold: s(['plank', 'dead-bug', 'dead-bug', 'dead-bug'], 'side-plank', 'core', [8, 12], 60, 2),
  sides: s(['bicycle-crunch', 'russian-twist', 'russian-twist', 'russian-twist'], 'side-plank', 'core', [12, 20], 45, 2),
  quad: s(['leg-press', 'smith-squat', 'back-squat', 'back-squat'], 'leg-press', 'legs', [6, 10], 165, 4),
  quadIso: s(['leg-ext', 'leg-ext', 'leg-ext', 'bss'], 'leg-ext', 'legs', [10, 15], 75, 3),
  hinge: s(['db-rdl', 'rdl', 'rdl', 'rdl'], 'pull-through', 'hinge', [8, 12], 135),
  hamCurl: s(['seated-leg-curl', 'seated-leg-curl', 'seated-leg-curl', 'seated-leg-curl'], 'sl-rdl', 'hinge', [10, 15], 75),
  calf: s(['leg-press-calf', 'leg-press-calf', 'smith-calf', 'smith-calf'], 'db-calf', 'calves', [10, 15], 60),
} satisfies Record<string, Slot>;
export type SlotId = keyof typeof SLOTS;

export interface Focus {
  id: string;
  title: string;
  /** One line on what it is for */
  line: string;
  slots: SlotId[];
  /** The ones that matter most for his shape. Everything else is a bonus. Missing: all of them. */
  must?: SlotId[];
  main: Muscle[];
  kind: 'day' | 'routine' | 'short';
}
export const FOCUS: Focus[] = [
  { id: 'chestBi', title: 'Chest + Biceps', line: 'Upper chest first, then arms', slots: ['upperPress', 'flatPress', 'fly', 'curl', 'curlLong', 'hammer'], must: ['upperPress', 'flatPress', 'curl'], main: ['chest', 'biceps'], kind: 'day' },
  { id: 'backTri', title: 'Back + Triceps', line: 'Width for the V, then arms', slots: ['vertical', 'row', 'latIso', 'rear', 'triLong', 'triOuter'], must: ['vertical', 'row', 'triLong'], main: ['lats', 'midBack', 'triceps'], kind: 'day' },
  { id: 'legDay', title: 'Leg day', line: 'Strong legs, lean waist', slots: ['quad', 'hinge', 'hamCurl', 'quadIso', 'calf'], must: ['quad', 'hinge', 'hamCurl'], main: ['quads', 'hamstrings'], kind: 'day' },
  { id: 'shoulders', title: 'Shoulders + Abs', line: 'The part you keep missing', slots: ['press', 'side', 'rear', 'side2', 'absTop', 'absLow', 'sides'], must: ['press', 'side', 'absTop'], main: ['sideDelt', 'rearDelt', 'abs'], kind: 'day' },
  { id: 'vtaper', title: 'V taper', line: 'Wide shoulders and lats, upper chest', slots: ['side', 'vertical', 'upperPress', 'latIso', 'rear', 'absLow'], main: ['sideDelt', 'lats'], kind: 'routine' },
  { id: 'arms', title: 'Bigger arms', line: 'Biceps and triceps, all heads', slots: ['curl', 'triOuter', 'curlLong', 'triLong', 'hammer'], main: ['biceps', 'triceps'], kind: 'routine' },
  { id: 'waist', title: 'Abs + Waist', line: 'Every part of the abs, then a walk', slots: ['absTop', 'absLow', 'sides', 'absHold'], main: ['abs', 'obliques'], kind: 'routine' },
  { id: 'upperChest', title: 'Upper chest', line: 'The square, lifted look', slots: ['upperPress', 'fly', 'flatPress', 'side'], main: ['chest'], kind: 'routine' },
  { id: 'fullBody', title: 'Whole body', line: 'When you only get one day', slots: ['upperPress', 'vertical', 'quad', 'side', 'hinge', 'absTop'], must: ['upperPress', 'vertical', 'quad', 'side'], main: ['chest', 'lats', 'quads'], kind: 'routine' },
  { id: 'short', title: '20 minutes', line: 'Short on time, still counts', slots: ['side', 'vertical', 'absLow'], main: ['sideDelt', 'lats', 'abs'], kind: 'short' },
];
export const focusById = (id: string) => FOCUS.find((f) => f.id === id);

/** How far up the ladder he is. Strength and practice both count. */
export type Level = 0 | 1 | 2 | 3;
export const LEVEL_NAME = ['Building the base', 'Solid', 'Strong', 'Advanced'] as const;
export function levelOf(model: StrengthModel, g: Group, sessions: number): Level {
  if (g === 'core') return sessions >= 24 ? 2 : sessions >= 5 ? 1 : 0;
  const k = model.groupLevel(g);
  if (k >= 1.38 && sessions >= 18) return 3;
  if (k >= 1.18 && sessions >= 9) return 2;
  return k >= 0.92 && sessions >= 3 ? 1 : 0;
}
/** Days he trained each group */
export function groupSessions(history: WorkoutEntry[]): Map<Group, number> {
  const days = new Map<Group, Set<string>>();
  for (const w of history) for (const e of w.exercises ?? []) {
    const g = liftOf(e.name).group;
    days.set(g, (days.get(g) ?? new Set()).add(w.date));
  }
  return new Map([...days].map(([g, d]) => [g, d.size]));
}

/** No new best in the last four sessions, over at least three weeks. */
export function stuck(model: StrengthModel, name: string): boolean {
  const log = model.seen.get(liftOf(name).key)?.log ?? [];
  if (log.length < 6) return false;
  const recent = log.slice(-4);
  const before = Math.max(...log.slice(0, -4).map((x) => x.y));
  return Math.max(...recent.map((x) => x.y)) < before + 0.005 && Date.parse(recent.at(-1)!.date) - Date.parse(recent[0].date) >= 14 * 86_400_000;
}

export interface CoachRow {
  slot: SlotId;
  name: string;
  muscle: string;
  sets: number;
  range: [number, number];
  rest: number;
  cues: string[];
  alts: string[];
  /** Finish the last set with a lighter one straight after */
  drop: boolean;
  /** Why this exercise is here, when it is news */
  note: string | null;
  extra: boolean;
  /** Do this one even on a short day */
  must: boolean;
}

export function rowFor(slot: SlotId, ctx: { model: StrengthModel; sessions: Map<Group, number>; easy: boolean; extra?: boolean; sets?: number }): CoachRow {
  const t: Slot = SLOTS[slot];
  const lvl = levelOf(ctx.model, t.group, ctx.sessions.get(t.group) ?? 0);
  // Only what his gym has: the step he is on, else the nearest easier one, else harder, else the stand-in.
  const has = (x: string) => atGym(EXERCISE_BY_ID.get(x)!.name);
  const at = (l: number) => [...t.ladder.slice(0, l + 1).reverse(), ...t.ladder.slice(l + 1), t.alt].find(has) ?? t.ladder[l];
  let id = at(lvl);
  let note: string | null = null;
  const nameOf = (x: string) => EXERCISE_BY_ID.get(x)!.name;
  const news = (x: string) => !ctx.model.seen.has(liftOf(nameOf(x)).key);
  if (stuck(ctx.model, nameOf(id)) && t.alt !== id && has(t.alt)) {
    note = `${nameOf(id)} has not moved for weeks, so a different angle for a while`;
    id = t.alt;
  } else if (lvl > 0 && id !== at(lvl - 1) && news(id) && !news(at(lvl - 1))) note = `You have outgrown ${nameOf(at(lvl - 1)).toLowerCase()}. This is the next step up.`;
  const e = EXERCISE_BY_ID.get(id)!;
  const small = t.reps[1] >= 12;
  return {
    slot, name: e.name, muscle: muscleWords(e).replace(/^./, (x) => x.toUpperCase()).replace(/\bdelts\b/, 'shoulders'), range: t.reps, rest: t.rest, cues: e.cues,
    sets: Math.max(2, (ctx.sets ?? t.sets) - (ctx.easy ? 1 : 0)),
    alts: [...new Set([t.alt, ...t.ladder])].filter((x) => x !== id && has(x)).map(nameOf),
    drop: lvl >= 2 && small && !ctx.easy && t.group !== 'core',
    note, extra: !!ctx.extra, must: false,
  };
}

const monday = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const dayOfWeek = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Hard sets this week for each muscle. Helping muscles count for half of their share. */
export function weekSets(history: WorkoutEntry[], today: string): Record<Muscle, number> {
  const out = Object.fromEntries(Object.keys(WEEK_SETS).map((m) => [m, 0])) as Record<Muscle, number>;
  const from = monday(today);
  for (const w of history) {
    if (w.date < from || w.date > today) continue;
    for (const e of w.exercises ?? []) {
      const n = e.setLogs ? e.setLogs.filter((x) => x.kind !== 'warmup').length : Math.max(1, e.sets ?? 1);
      for (const [m, k] of Object.entries(musclesOf(e.name)) as [Muscle, number][]) out[m] += n * (k >= 0.75 ? 1 : k >= 0.35 ? 0.5 : 0);
    }
  }
  return out;
}

/** Vigorous minutes count double, as in the WHO advice of 150 minutes a week. */
export const CARDIO_WEEK = 150;
export function cardioWeek(history: WorkoutEntry[], today: string): number {
  const from = monday(today);
  return history.filter((w) => w.date >= from && w.date <= today && w.type !== 'strength' && w.type !== 'rest').reduce((t, w) => {
    const min = w.recorded?.minutes ?? w.durationMin ?? 0;
    const hard = w.type === 'squash' || w.type === 'running' || (w.recorded?.avgHr ?? 0) >= 140;
    return t + min * (hard ? 2 : 1);
  }, 0);
}

/** An easy week after six weeks of real training in a row. */
export function easyWeek(history: WorkoutEntry[], today: string): boolean {
  const start = Date.parse(monday(today));
  const days = (k: number) => new Set(history.filter((w) => w.type === 'strength' && Date.parse(w.date) >= start - k * 7 * 86_400_000 && Date.parse(w.date) < start - (k - 1) * 7 * 86_400_000).map((w) => w.date)).size;
  let n = 0;
  while (n < 30 && days(n + 1) >= 2) n++;
  return n > 0 && n % 7 === 6;
}

export interface Session {
  focus: Focus;
  rows: CoachRow[];
  minutes: number;
  /** Only the must-dos */
  shortMinutes: number;
  easy: boolean;
  /** Muscles added because they are behind */
  added: Muscle[];
  cardio: { minutes: number; text: string } | null;
}

/** Slots that can be added to any day for a muscle that is behind */
const TOP_UP: [Muscle, SlotId][] = [['sideDelt', 'side'], ['abs', 'absTop'], ['abs', 'absLow'], ['rearDelt', 'rear'], ['calves', 'calf'], ['obliques', 'sides']];

export function buildSession(focus: Focus, ctx: { model: StrengthModel; history: WorkoutEntry[]; today: string; recovery: number | null; muscles: MuscleStatus[]; hrMax: number | null }): Session {
  const sessions = groupSessions(ctx.history);
  const easy = easyWeek(ctx.history, ctx.today);
  const base = { model: ctx.model, sessions, easy };
  const rows = focus.slots.map((x) => rowFor(x, base));
  const done = weekSets(ctx.history.filter((w) => w.date < ctx.today), ctx.today);
  for (const r of rows) for (const [m, k] of Object.entries(musclesOf(r.name)) as [Muscle, number][]) done[m] += r.sets * (k >= 0.75 ? 1 : k >= 0.35 ? 0.5 : 0);
  const added: Muscle[] = [];
  if (focus.kind === 'day' && !easy && !(ctx.recovery != null && ctx.recovery < 34)) {
    // By Friday most of the week should be done; the pace is set over five days.
    const pace = Math.min(1, (dayOfWeek(ctx.today) + 1.5) / 5);
    const behind = TOP_UP.filter(([, slot]) => !focus.slots.includes(slot))
      .map(([m, slot]) => ({ m, slot, gap: (WEEK_SETS[m] * pace - done[m]) / WEEK_SETS[m] }))
      .filter((x) => x.gap > 0.12)
      .sort((a, b) => b.gap - a.gap || (SHAPE.indexOf(a.m) + 99) % 99 - (SHAPE.indexOf(b.m) + 99) % 99);
    for (const x of behind) {
      if (added.length >= 2 || added.includes(x.m)) continue;
      rows.push(rowFor(x.slot, { ...base, extra: true, sets: 3 }));
      added.push(x.m);
    }
  }
  for (const r of rows) r.must = !r.extra && (focus.must ?? focus.slots).includes(r.slot);
  // Must-dos first, so leaving early still leaves the right work done.
  rows.sort((a, b) => Number(b.must) - Number(a.must));
  const length = (list: CoachRow[]) => Math.max(10, Math.round(list.reduce((t, r) => t + r.sets * (42 + r.rest) + 50, 0) / 300) * 5);
  const did = cardioWeek(ctx.history, ctx.today);
  const need = CARDIO_WEEK - did;
  const cardio = need > 20 && focus.kind !== 'short' ? { minutes: focus.id === 'legDay' ? 15 : 20, text: ctx.hrMax ? `Incline walk, heart rate ${Math.round(ctx.hrMax * 0.62)} to ${Math.round(ctx.hrMax * 0.72)}. Your band records it.` : 'Incline walk, easy enough to talk. Your band records it.' } : null;
  return { focus, rows, minutes: length(rows), shortMinutes: length(rows.filter((r) => r.must)), easy, added, cardio };
}

export interface Pick {
  id: string;
  /** Why this one today */
  why: string;
}
/** The best thing to train today. `planned` is what his usual week says. */
export function pickToday(ctx: { planned: string; /** What the days next to today were meant to be: he often swaps them */ near?: string[]; history: WorkoutEntry[]; today: string; muscles: MuscleStatus[] }): { best: Pick; next: Pick | null } {
  const done = weekSets(ctx.history.filter((w) => w.date < ctx.today), ctx.today);
  const pct = (m: Muscle): number => {
    const g = ({ lats: 'back', midBack: 'back', sideDelt: 'shoulders', rearDelt: 'shoulders', frontDelt: 'shoulders', abs: 'core', obliques: 'core' } as Partial<Record<Muscle, string>>)[m] ?? m;
    return ctx.muscles.find((x) => x.id === g)?.pct ?? 100;
  };
  const days = FOCUS.filter((f) => f.kind === 'day').map((f) => {
    const need = f.main.reduce((t, m) => t + Math.max(0, 1 - done[m] / (WEEK_SETS[m] * 0.75)), 0) / f.main.length;
    const fresh = Math.min(...f.main.map(pct));
    return { f, need, fresh, score: need * (fresh >= 85 ? 1 : fresh >= 60 ? 0.6 : 0.15) + (f.id === ctx.planned ? 0.35 : ctx.near?.includes(f.id) && need > 0.4 && fresh >= 60 ? 0.3 : 0) };
  }).sort((a, b) => b.score - a.score);
  const say = (x: (typeof days)[number]): Pick => ({
    id: x.f.id,
    why: x.f.id === ctx.planned && x.fresh >= 60 ? 'Your usual day, and those muscles are ready' : ctx.near?.includes(x.f.id) && x.fresh >= 60 ? 'Swap it with the day next to it. Those muscles are ready' : x.need > 0.6 ? `Not trained enough this week, and ${x.fresh >= 85 ? 'fully rested' : 'rested enough'}` : 'The most rested option',
  });
  const lifted = ctx.history.some((w) => w.type === 'strength' && w.date < ctx.today && Date.parse(ctx.today) - Date.parse(w.date) <= 6 * 86_400_000);
  // Nothing lifted for a week, and one day to do it: train everything rather than one part.
  if (!lifted && ctx.history.some((w) => w.type === 'strength') && ctx.planned !== 'squash' && ctx.planned !== 'rest') return { best: { id: 'fullBody', why: 'No lifting for a week, so hit everything today' }, next: say(days[0]) };
  // No leg day on top of a match.
  if (ctx.planned === 'squash') return { best: { id: 'squash', why: 'Squash day' }, next: say(days.find((d) => d.f.id !== 'legDay')!) };
  if (ctx.planned === 'rest') return days[0].need > 0.45 && days[0].fresh >= 85 ? { best: { id: 'rest', why: 'Muscles grow today. A walk still helps' }, next: say(days[0]) } : { best: { id: 'rest', why: 'The week is done. A walk still helps' }, next: null };
  return { best: say(days[0]), next: say(days[1]) };
}
