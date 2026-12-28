/** Readings sent by an iPhone Shortcut or the iPhone app. Everything is checked: only known fields, sane numbers. */
import { isDate, localDate } from './time';
import type { SourceDay } from './types';

const n = (x: unknown, lo: number, hi: number): number | undefined => {
  const v = typeof x === 'string' ? Number(x.replace(/,/g, '').trim()) : x;
  return typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined;
};
const time = (x: unknown): string | undefined => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? new Date(x).toISOString() : undefined);

export function readApple(body: unknown, zone: string): { date: string; day: SourceDay } | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const date = isDate(b.date) ? b.date : localDate(Date.now(), zone);
  const day: SourceDay = {};
  const steps = n(b.steps, 0, 150_000);
  if (steps != null) day.steps = Math.round(steps);
  const kcal = n(b.activeKcal, 0, 15_000);
  if (kcal != null) day.activeKcal = Math.round(kcal);
  const rhr = n(b.restingHr, 25, 150);
  if (rhr != null) day.restingHr = Math.round(rhr);
  const vo2 = n(b.vo2Max, 10, 95);
  if (vo2 != null) day.vo2Max = vo2;
  const kg = n(b.weightKg, 30, 300);
  if (kg != null) day.weights = [{ at: time(b.weightAt) ?? new Date().toISOString(), kg: Math.round(kg * 100) / 100 }];
  const fat = n(b.bodyFat, 2, 75);
  if (fat != null) day.bodyFat = [{ at: new Date().toISOString(), pct: fat }];
  const s = time(b.sleepStart);
  const e = time(b.sleepEnd);
  if (s && e && Date.parse(e) > Date.parse(s) && Date.parse(e) - Date.parse(s) < 20 * 3_600_000) {
    day.sleep = [{ id: `apple|${s}`, start: s, end: e, nap: false, asleepMin: Math.round((Date.parse(e) - Date.parse(s)) / 60_000), stages: [] }];
  }
  if (Array.isArray(b.workouts)) {
    day.workouts = b.workouts.slice(0, 30).flatMap((w: Record<string, unknown>) => {
      const a = time(w?.start);
      const z = time(w?.end);
      if (!a || !z || Date.parse(z) <= Date.parse(a)) return [];
      return [{ id: `apple|${a}`, name: String(w.name ?? 'Workout').slice(0, 60), start: a, end: z, kcal: n(w.kcal, 0, 10_000) ?? null, avgHr: n(w.avgHr, 30, 240) ?? null, maxHr: null, distanceM: n(w.distanceM, 0, 500_000) ?? null }];
    });
  }
  return Object.keys(day).length ? { date, day } : null;
}
