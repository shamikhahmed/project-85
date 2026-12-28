/** Strava, optional. Since June 2026 Strava only gives API access to paying subscribers. */
import { addDays, daysBetween, localDate, midnight } from './time';
import { mergeKept } from './merge';
import { putSourceDays, readToken, saveToken, setStatus } from './store';
import type { Env, SourceDay } from './types';

interface Tokens {
  refresh: string;
  access: string;
  expiresAt: number;
}
export const stravaReady = (env: Env) => !!(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET);
export const stravaSignInUrl = (env: Env, origin: string, state: string) =>
  `https://www.strava.com/oauth/authorize?${new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID!, redirect_uri: `${origin}/callback/strava`, response_type: 'code', approval_prompt: 'auto', scope: 'activity:read_all', state })}`;

async function tokenCall(env: Env, body: Record<string, string>): Promise<Tokens> {
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, ...body }),
  });
  if (!res.ok) throw new Error(res.status === 402 || res.status === 403 ? 'Strava needs a paid subscription for this.' : `Strava sign-in failed (${res.status}).`);
  const t = (await res.json()) as { access_token: string; refresh_token: string; expires_at: number };
  const saved = { refresh: t.refresh_token, access: t.access_token, expiresAt: t.expires_at * 1000 };
  await saveToken(env, 'strava', saved); // Strava replaces the refresh token each time: save at once
  return saved;
}
export async function finishStrava(env: Env, code: string): Promise<void> {
  await tokenCall(env, { code, grant_type: 'authorization_code' });
  await setStatus(env, 'strava', { connected: true, lastError: null });
}

export async function pullStrava(env: Env, from: string, to: string): Promise<number> {
  if (!stravaReady(env)) return 0;
  let t = await readToken<Tokens>(env, 'strava');
  if (!t) return 0;
  try {
    if (t.expiresAt < Date.now() + 60_000) t = await tokenCall(env, { refresh_token: t.refresh, grant_type: 'refresh_token' });
    const zone = env.TIME_ZONE;
    const q = new URLSearchParams({ after: String(Math.floor(midnight(from, zone) / 1000)), before: String(Math.floor(midnight(addDays(to, 1), zone) / 1000)), per_page: '100' });
    const res = await fetch(`https://www.strava.com/api/v3/athlete/activities?${q}`, { headers: { Authorization: `Bearer ${t.access}` } });
    if (!res.ok) throw new Error(res.status === 402 || res.status === 403 ? 'Strava needs a paid subscription for this.' : `Strava answered ${res.status}.`);
    const list = (await res.json()) as { id: number; sport_type?: string; type?: string; start_date: string; elapsed_time: number; distance?: number; average_heartrate?: number; max_heartrate?: number; calories?: number }[];
    const days = new Map<string, SourceDay>(daysBetween(from, to).map((d) => [d, {}]));
    let newest = '';
    for (const a of list) {
      const end = new Date(Date.parse(a.start_date) + a.elapsed_time * 1000).toISOString();
      const d = days.get(localDate(a.start_date, zone));
      if (!d) continue;
      if (end > newest) newest = end;
      (d.workouts ??= []).push({
        id: `strava|${a.id}`,
        name: (a.sport_type ?? a.type ?? 'Workout').replace(/([a-z])([A-Z])/g, '$1 $2'),
        start: a.start_date,
        end,
        kcal: a.calories ?? null,
        avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
        maxHr: a.max_heartrate ? Math.round(a.max_heartrate) : null,
        distanceM: a.distance ? Math.round(a.distance) : null,
      });
    }
    const n = await putSourceDays(env, 'strava', await mergeKept(env, 'strava', days));
    await setStatus(env, 'strava', { connected: true, lastOkAt: new Date().toISOString(), lastError: null, ...(newest ? { newestReadingAt: newest } : {}) });
    return n;
  } catch (e) {
    await setStatus(env, 'strava', { lastError: e instanceof Error ? e.message : 'failed' });
    return 0;
  }
}
