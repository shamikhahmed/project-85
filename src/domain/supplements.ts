/** Supplement stack + daily ticks, stored in settings so backups carry them. */

export type SupplementTiming = 'morning' | 'pre' | 'post' | 'evening';

export interface Supplement {
  name: string;
  timing: SupplementTiming;
}

export const TIMINGS: { id: SupplementTiming; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'pre', label: 'Pre-workout' },
  { id: 'post', label: 'Post-workout' },
  { id: 'evening', label: 'Evening' },
];

/** Stack grouped by timing in day order; empty groups left out. */
export function groupByTiming(stack: Supplement[]): { timing: SupplementTiming; label: string; items: Supplement[] }[] {
  return TIMINGS.map((t) => ({ timing: t.id, label: t.label, items: stack.filter((s) => s.timing === t.id) })).filter(
    (g) => g.items.length > 0,
  );
}

/** Hours a full pre-workout needs before bed so sleep is not cut (Gardiner 2023 review: 217 mg caffeine, 13.2 h; a coffee, 8.8 h). */
export const isCaffeine = (name: string): boolean => /\bc4\b|pre.?work|caffeine|coffee/i.test(name);
/** Usual bedtime from the last nights, as minutes after noon. Null under five nights. */
export function usualBedtime(nights: { bedtime: string }[]): number | null {
  const m = nights.map((n) => new Date(n.bedtime)).filter((d) => !Number.isNaN(d.getTime())).map((d) => (d.getHours() * 60 + d.getMinutes() + 720) % 1440).sort((a, b) => a - b);
  return m.length < 5 ? null : m[Math.floor(m.length / 2)];
}
export function clock(afterNoon: number): string {
  const t = (((afterNoon + 720) % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(Math.round(t % 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Toggle one supplement for a date; returns a new log. Names compare case-insensitively. */
export function toggleTaken(
  log: Record<string, string[]> | undefined,
  date: string,
  name: string,
): Record<string, string[]> {
  const day = log?.[date] ?? [];
  const has = day.some((n) => n.toLowerCase() === name.toLowerCase());
  const next = has ? day.filter((n) => n.toLowerCase() !== name.toLowerCase()) : [...day, name];
  return { ...log, [date]: next };
}

/** Add to the stack unless the name already exists. Trims, ignores empty names. */
export function addSupplement(stack: Supplement[] | undefined, name: string, timing: SupplementTiming): Supplement[] {
  const clean = name.trim().slice(0, 40);
  const list = stack ?? [];
  if (!clean || list.some((s) => s.name.toLowerCase() === clean.toLowerCase())) return list;
  return [...list, { name: clean, timing }];
}
