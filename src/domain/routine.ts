/**
 * The weekly routine: which session falls on which weekday. Saved in Settings as dated versions, so
 * changing the week never rewrites the past (old reports keep the schedule that was followed then).
 */
import type { ISODate } from './types';

export type RoutineKey =
  | 'chestBi'
  | 'backTri'
  | 'legDay'
  | 'squash'
  | 'push'
  | 'pull'
  | 'legs'
  | 'upper'
  | 'lower'
  | 'arms'
  | 'rest';

/** Seven slots, Sunday first (same order as `Date.getDay`). */
export type RoutineWeek = RoutineKey[];

export interface RoutineVersion {
  /** First day this week applies to */
  from: ISODate;
  days: RoutineWeek;
}

export const ROUTINE_LABEL: Record<RoutineKey, string> = {
  chestBi: 'Chest + Biceps',
  backTri: 'Back + Triceps',
  legDay: 'Leg day',
  squash: 'Squash',
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  upper: 'Upper',
  lower: 'Lower',
  arms: 'Arms + Delts',
  rest: 'Rest',
};

/** Editor order. */
export const ROUTINE_KEYS: RoutineKey[] = [
  'chestBi', 'backTri', 'legDay', 'squash', 'rest', 'push', 'pull', 'legs', 'upper', 'lower', 'arms',
];

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
/** Monday-first order for display. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** The squash week started on Monday 14 Dec 2026; earlier dates keep the original six-day split. */
export const ROUTINE_START: ISODate = '2026-12-14';
export const DEFAULT_WEEK: RoutineWeek = ['rest', 'chestBi', 'squash', 'backTri', 'squash', 'legDay', 'rest'];

const DEFAULT_VERSION: RoutineVersion = { from: ROUTINE_START, days: DEFAULT_WEEK };

function isWeek(x: unknown): x is RoutineWeek {
  return Array.isArray(x) && x.length === 7 && x.every((k) => typeof k === 'string' && k in ROUTINE_LABEL);
}

/** Valid versions, oldest first, always starting with the default week. Bad data is dropped. */
export function routineVersions(raw: unknown): RoutineVersion[] {
  const saved = (Array.isArray(raw) ? raw : []).filter(
    (v): v is RoutineVersion =>
      typeof v === 'object' && v != null && /^\d{4}-\d{2}-\d{2}$/.test(String((v as RoutineVersion).from)) && isWeek((v as RoutineVersion).days),
  );
  const sorted = [...saved].filter((v) => v.from >= ROUTINE_START).sort((a, b) => a.from.localeCompare(b.from));
  return sorted[0]?.from === ROUTINE_START ? sorted : [DEFAULT_VERSION, ...sorted];
}

/** The week in force on a date; null before the routine existed. */
export function weekOn(date: ISODate, raw?: unknown): RoutineWeek | null {
  if (date < ROUTINE_START) return null;
  const all = routineVersions(raw);
  let hit = all[0];
  for (const v of all) if (v.from <= date) hit = v;
  return hit.days;
}

/** Versions with `days` applying from `from`; later versions are replaced. */
export function withWeek(raw: unknown, from: ISODate, days: RoutineWeek): RoutineVersion[] {
  const start = from < ROUTINE_START ? ROUTINE_START : from;
  return [...routineVersions(raw).filter((v) => v.from < start), { from: start, days: [...days] }];
}

type Group = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Legs';
/** What each session trains with real sets (leg day carries the chest + back top-up). */
const TRAINS: Record<RoutineKey, Group[]> = {
  chestBi: ['Chest', 'Shoulders', 'Arms'],
  backTri: ['Back', 'Shoulders', 'Arms'],
  legDay: ['Legs', 'Chest', 'Back'],
  squash: [],
  push: ['Chest', 'Shoulders', 'Arms'],
  pull: ['Back', 'Shoulders', 'Arms'],
  legs: ['Legs'],
  upper: ['Chest', 'Back', 'Shoulders', 'Arms'],
  lower: ['Legs'],
  arms: ['Shoulders', 'Arms'],
  rest: [],
};

export const LEG_SESSIONS: RoutineKey[] = ['legDay', 'legs', 'lower'];

/** How many days a week each group gets trained. */
export function weeklyHits(week: RoutineWeek): { group: Group; days: number }[] {
  return (['Chest', 'Back', 'Shoulders', 'Arms', 'Legs'] as Group[]).map((group) => ({
    group,
    days: week.filter((k) => TRAINS[k].includes(group)).length,
  }));
}

/** Plain-language cautions about a week. Advice only — any week can be saved. */
export function weekNotes(week: RoutineWeek): string[] {
  const out: string[] = [];
  const next = (i: number) => week[(i + 1) % 7];
  const missing = weeklyHits(week).filter((h) => h.days === 0).map((h) => h.group.toLowerCase());
  if (missing.length) out.push(`Nothing trains ${missing.join(', ')} this week.`);
  if (!week.includes('rest')) out.push('No rest day. Keep at least one.');
  week.forEach((k, i) => {
    const n = next(i);
    const day = `${WEEKDAYS[i]}–${WEEKDAYS[(i + 1) % 7]}`;
    if (LEG_SESSIONS.includes(k) && n === 'squash') out.push(`${day}: squash on sore legs. Swap them round if you can.`);
    else if (LEG_SESSIONS.includes(k) && LEG_SESSIONS.includes(n)) out.push(`${day}: two leg days in a row.`);
    else if (k === 'squash' && n === 'squash') out.push(`${day}: squash two days running. Keep one easy.`);
    else if (k === n && k !== 'rest') out.push(`${day}: the same session twice in a row.`);
  });
  return out;
}
