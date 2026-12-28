/** Local dates for one time zone, without relying on the server's own clock zone (it runs in UTC). */
const cache = new Map<string, Intl.DateTimeFormat>();
function parts(at: number, zone: string): Record<string, number> {
  let f = cache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    cache.set(zone, f);
  }
  return Object.fromEntries(f.formatToParts(new Date(at)).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
}
const two = (n: number) => String(n).padStart(2, '0');

export function localDate(at: number | string, zone: string): string {
  const p = parts(typeof at === 'string' ? Date.parse(at) : at, zone);
  return `${p.year}-${two(p.month)}-${two(p.day)}`;
}
export function minuteOfDay(at: number, zone: string): number {
  const p = parts(at, zone);
  return p.hour * 60 + p.minute;
}
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}
/** The instant a local day begins. */
export function midnight(date: string, zone: string): number {
  const guess = Date.parse(`${date}T00:00:00Z`);
  const p = parts(guess, zone);
  const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return guess - (shown - guess);
}
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
