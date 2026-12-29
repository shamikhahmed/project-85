/** One file in: a Hevy export, or the small profile file with his details. Never replaces a set he already logged. */
import * as repo from '../data/repository';
import { withWeek, ROUTINE_LABEL, type RoutineWeek } from '../domain/routine';
import type { AppSettings } from '../domain/types';
import { TIMINGS, type Supplement } from '../domain/supplements';
import { readHevy, type HevyDay } from './hevy';

export interface Incoming {
  days: HevyDay[];
  settings: Partial<AppSettings>;
  week: RoutineWeek | null;
  /** What it will change, in words */
  lines: [string, string][];
}

const within = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
export function readFile(text: string): Incoming {
  if (!text.trimStart().startsWith('{')) {
    const days = readHevy(text);
    return { days, settings: {}, week: null, lines: hevyLines(days) };
  }
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('This file could not be read.');
  }
  if (raw.p90 !== 'profile') throw new Error('This is not a P90 profile or a Hevy file. For a backup, use Settings, Restore.');
  const settings: Partial<AppSettings> = {};
  const lines: [string, string][] = [];
  if (within(raw.heightCm, 120, 230)) { settings.heightCm = raw.heightCm; lines.push(['Height', `${raw.heightCm} cm`]); }
  if (within(raw.birthYear, 1920, 2015)) { settings.birthYear = raw.birthYear; lines.push(['Born', String(raw.birthYear)]); }
  if (raw.sex === 'male' || raw.sex === 'female') { settings.biologicalSex = raw.sex; lines.push(['Sex', raw.sex === 'male' ? 'Male' : 'Female']); }
  if (within(raw.targetWeightKg, 60, 200)) { settings.targetWeightKg = raw.targetWeightKg; lines.push(['Birthday target', `${raw.targetWeightKg} kg`]); }
  if (within(raw.finalWeightKg, 60, 200)) { settings.finalWeightKg = raw.finalWeightKg; lines.push(['After that', `${raw.finalWeightKg} kg`]); }
  if (Array.isArray(raw.supplements)) {
    const s = raw.supplements.filter((x): x is Supplement => typeof x?.name === 'string' && TIMINGS.some((t) => t.id === x.timing)).map((x) => ({ name: x.name.slice(0, 40), timing: x.timing }));
    if (s.length) { settings.supplements = s; lines.push(['Supplements', s.map((x) => x.name).join(', ')]); }
  }
  const week = Array.isArray(raw.week) && raw.week.length === 7 && raw.week.every((k) => typeof k === 'string' && k in ROUTINE_LABEL) ? (raw.week as RoutineWeek) : null;
  if (week) lines.push(['Your week', [1, 2, 3, 4, 5, 6, 0].map((i) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]} ${ROUTINE_LABEL[week[i]].toLowerCase()}`).join(', ')]);
  const days = typeof raw.hevy === 'string' ? readHevy(raw.hevy) : [];
  return { days, settings, week, lines: [...lines, ...hevyLines(days)] };
}
const hevyLines = (days: HevyDay[]): [string, string][] => (days.length ? [['Gym sessions', `${days.length}, with ${days.flatMap((d) => d.exercises).reduce((t, e) => t + (e.setLogs?.length ?? 0), 0)} sets`]] : []);

/** Names version 1.4.0 and before gave these, so an older import is recognised and not added again */
const BEFORE: Record<string, string> = { 'dumbbell seal row': 'machine row', 'reverse grip triceps pushdown': 'reverse-grip pushdown', 'weighted hyperextension back extension': 'back extension' };
const key = (n: string) => {
  const k = n.trim().toLowerCase();
  return BEFORE[k] ?? k;
};
/** Returns how many gym days were added. Doing it twice adds nothing. */
export async function saveIncoming(x: Incoming, today: string): Promise<{ added: number; already: number }> {
  let added = 0;
  let already = 0;
  for (const d of x.days) {
    const there = (await repo.getWorkoutsByDate(d.date)).filter((w) => w.type === 'strength');
    const have = new Set(there.flatMap((w) => w.exercises ?? []).map((e) => key(e.name)));
    const fresh = d.exercises.filter((e) => !have.has(key(e.name)));
    if (!fresh.length) { already++; continue; }
    const band = there.find((w) => w.imported && !w.exercises?.length);
    if (band) await repo.logSeenSession(band, 'From Hevy', fresh);
    else await repo.saveLiftSession({ date: d.date, note: 'From Hevy', exercises: fresh, startedAt: d.startedAt, endedAt: d.endedAt });
    added++;
  }
  const now = await repo.getSettings();
  const patch = { ...x.settings };
  if (patch.supplements) {
    const names = new Set(patch.supplements.map((s) => key(s.name)));
    patch.supplements = [...(now.supplements ?? []).filter((s) => !names.has(key(s.name))), ...patch.supplements];
  }
  if (x.week) patch.routines = withWeek(now.routines, today, x.week);
  if (Object.keys(patch).length) await repo.updateSettings(patch);
  return { added, already };
}
