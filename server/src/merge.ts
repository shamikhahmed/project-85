import { readDays } from './store';
import type { Env, SourceDay } from './types';

/** New values over what was saved before, per field. Empty days are dropped, so nothing is ever blanked by a bad pull. */
export async function mergeKept(env: Env, source: 'google' | 'strava', days: Map<string, SourceDay>): Promise<Map<string, SourceDay>> {
  const dates = [...days.keys()].sort();
  const old = new Map((dates.length ? await readDays(env, dates[0], dates[dates.length - 1]) : []).map((d) => [d.date, d[source]]));
  const out = new Map<string, SourceDay>();
  for (const [date, value] of days) if (Object.keys(value).length) out.set(date, { ...old.get(date), ...value });
  return out;
}
