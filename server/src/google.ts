/**
 * Google Health API v4 (Fitbit Air). Field names follow Google's published API description.
 * Google merges its own sources ("reconcile", "dailyRollUp") before we see them.
 */
import { addDays, daysBetween, localDate, midnight } from './time';
import { putSourceDays, readToken, saveToken, setStatus } from './store';
import type { Env, SleepDoc, SourceDay, Stage } from './types';

const API = 'https://health.googleapis.com/v4/users/me/dataTypes';
const SCOPE = 'https://www.googleapis.com/auth/googlehealth.';
/** Read-only, and only the three groups the app shows. */
export const GOOGLE_SCOPES = ['activity_and_fitness.readonly', 'health_metrics_and_measurements.readonly', 'sleep.readonly'].map((s) => SCOPE + s);

interface Tokens {
  refresh: string;
  access: string;
  expiresAt: number;
}

export const googleRedirect = (origin: string) => `${origin}/callback/google`;

export function googleSignInUrl(env: Env, origin: string, state: string): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirect(origin),
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state,
  })}`;
}

async function tokenCall(env: Env, body: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string }> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...body }),
  });
  if (!res.ok) {
    const why = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `error ${res.status}`;
    throw new Error(why === 'invalid_grant' ? 'Google sign-in expired. Connect again.' : `Google sign-in failed: ${why}`);
  }
  return res.json();
}

export async function finishGoogle(env: Env, origin: string, code: string): Promise<void> {
  const t = await tokenCall(env, { code, redirect_uri: googleRedirect(origin), grant_type: 'authorization_code' });
  if (!t.refresh_token) throw new Error('Google did not give lasting access. Connect again.');
  await saveToken(env, 'google', { refresh: t.refresh_token, access: t.access_token, expiresAt: Date.now() + t.expires_in * 1000 } satisfies Tokens);
  await setStatus(env, 'google', { connected: true, lastError: null });
}

async function accessToken(env: Env): Promise<string | null> {
  const t = await readToken<Tokens>(env, 'google');
  if (!t) return null;
  if (t.expiresAt > Date.now() + 60_000) return t.access;
  const next = await tokenCall(env, { refresh_token: t.refresh, grant_type: 'refresh_token' });
  await saveToken(env, 'google', { refresh: next.refresh_token ?? t.refresh, access: next.access_token, expiresAt: Date.now() + next.expires_in * 1000 } satisfies Tokens);
  return next.access_token;
}

/* ── Reading ──────────────────────────────────────────────── */

type Json = Record<string, any>;

class GoogleRefused extends Error {}

async function call(token: string, url: string, body?: unknown): Promise<Json> {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const e = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new GoogleRefused(`${res.status} ${e.error?.message ?? ''}`.trim());
  }
  return res.json();
}

/** All pages of a reconciled list. */
async function reconcile(token: string, type: string, filter: string, pageSize: number): Promise<Json[]> {
  const out: Json[] = [];
  let pageToken = '';
  for (let i = 0; i < 40; i++) {
    const q = new URLSearchParams({ filter, pageSize: String(pageSize), ...(pageToken ? { pageToken } : {}) });
    const r = await call(token, `${API}/${type}/dataPoints:reconcile?${q}`);
    out.push(...(r.dataPoints ?? []));
    pageToken = r.nextPageToken ?? '';
    if (!pageToken) break;
  }
  return out;
}

const civil = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return { date: { year, month, day } };
};
const fromDate = (d?: { year?: number; month?: number; day?: number }) =>
  d?.year && d.month && d.day ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` : null;
/** Google sends whole numbers as text. */
const num = (x: unknown): number | null => {
  const n = typeof x === 'string' ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

const STAGES: Record<string, Stage> = { AWAKE: 'awake', LIGHT: 'light', DEEP: 'deep', REM: 'rem', ASLEEP: 'asleep', RESTLESS: 'awake' };

export function readSleep(p: Json): SleepDoc | null {
  const s = p.sleep;
  if (!s?.interval?.startTime || !s.interval.endTime) return null;
  const stages = (s.stages ?? [])
    .filter((x: Json) => STAGES[x.type] && x.startTime && x.endTime)
    .map((x: Json) => ({ stage: STAGES[x.type], start: x.startTime, end: x.endTime }));
  const span = (Date.parse(s.interval.endTime) - Date.parse(s.interval.startTime)) / 60_000;
  return {
    id: String(p.dataPointName ?? `sleep|${s.interval.startTime}`),
    start: s.interval.startTime,
    end: s.interval.endTime,
    nap: s.metadata?.nap === true,
    asleepMin: num(s.summary?.minutesAsleep) ?? Math.round(span),
    stages,
  };
}

const words = (x: string) => x.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Read a run of local days. One type failing (say, no VO2 max yet) never loses the others. */
export async function pullGoogle(env: Env, from: string, to: string, opts: { old?: boolean } = {}): Promise<{ days: number; notes: string[]; any: boolean; first: string | null }> {
  const token = await accessToken(env);
  if (!token) {
    if (opts.old) throw new Error('Google Health is not connected');
    return { days: 0, notes: ['not connected'], any: false, first: null };
  }
  const zone = env.TIME_ZONE;
  const end = addDays(to, 1);
  const days = new Map<string, SourceDay>(daysBetween(from, to).map((d) => [d, {}]));
  const notes: string[] = [];
  let newest = '';
  let failed = 0;
  let tried = 0;
  const seen = (iso: string) => {
    if (iso > newest) newest = iso;
  };
  const part = async (name: string, run: () => Promise<void>) => {
    tried++;
    try {
      await run();
    } catch (e) {
      failed++;
      notes.push(`${name}: ${e instanceof Error ? e.message : 'failed'}`);
    }
  };
  const put = (date: string | null, patch: SourceDay) => {
    const d = date && days.get(date);
    if (d) Object.assign(d, patch);
  };

  const roll = (type: string, take: (p: Json) => SourceDay | null) => async () => {
    let pageToken = '';
    for (let i = 0; i < 10; i++) {
      const r = await call(token, `${API}/${type}/dataPoints:dailyRollUp`, { range: { start: civil(from), end: civil(end) }, windowSizeDays: 1, ...(pageToken ? { pageToken } : {}) });
      for (const p of r.rollupDataPoints ?? []) {
        const got = take(p);
        if (got) put(fromDate(p.civilStartTime?.date), got);
      }
      pageToken = r.nextPageToken ?? '';
      if (!pageToken) return;
    }
  };
  const daily = (type: string, take: (p: Json) => [Json | undefined, SourceDay | null]) => async () => {
    const field = type.replace(/-/g, '_');
    for (const p of await reconcile(token, type, `${field}.date >= "${from}" AND ${field}.date < "${end}"`, 1000)) {
      const [body, got] = take(p);
      if (got) put(fromDate(body?.date), got);
    }
  };
  const one = <K extends keyof SourceDay>(key: K, v: unknown): SourceDay | null => {
    const n = num(v);
    return n != null && n > 0 ? { [key]: n } : null;
  };

  await Promise.all([
    part('steps', roll('steps', (p) => (num(p.steps?.countSum) != null ? { steps: num(p.steps.countSum)! } : null))),
    part('distance', roll('distance', (p) => (num(p.distance?.millimetersSum) != null ? { distanceM: Math.round(num(p.distance.millimetersSum)! / 1000) } : null))),
    part('energy', roll('active-energy-burned', (p) => (num(p.activeEnergyBurned?.kcalSum) != null ? { activeKcal: Math.round(num(p.activeEnergyBurned.kcalSum)!) } : null))),
    part('resting heart rate', daily('daily-resting-heart-rate', (p) => [p.dailyRestingHeartRate, one('restingHr', p.dailyRestingHeartRate?.beatsPerMinute)])),
    part('heart rate variability', daily('daily-heart-rate-variability', (p) => [p.dailyHeartRateVariability, one('hrvMs', p.dailyHeartRateVariability?.averageHeartRateVariabilityMilliseconds)])),
    part('cardio fitness', daily('daily-vo2-max', (p) => [p.dailyVo2Max, one('vo2Max', p.dailyVo2Max?.vo2Max)])),
    part('breathing rate', daily('daily-respiratory-rate', (p) => [p.dailyRespiratoryRate, one('breathing', p.dailyRespiratoryRate?.breathsPerMinute)])),
    part('blood oxygen', daily('daily-oxygen-saturation', (p) => [p.dailyOxygenSaturation, one('spo2', p.dailyOxygenSaturation?.averagePercentage)])),
    part('weight', async () => {
      for (const p of await reconcile(token, 'weight', `weight.sample_time.civil_time >= "${from}" AND weight.sample_time.civil_time < "${end}"`, 1000)) {
        const at = p.weight?.sampleTime?.physicalTime;
        const g = num(p.weight?.weightGrams);
        const d = at && days.get(localDate(at, zone));
        if (d && g) (d.weights ??= []).push({ at, kg: Math.round(g / 10) / 100 });
      }
    }),
    part('body fat', async () => {
      for (const p of await reconcile(token, 'body-fat', `body_fat.sample_time.civil_time >= "${from}" AND body_fat.sample_time.civil_time < "${end}"`, 1000)) {
        const at = p.bodyFat?.sampleTime?.physicalTime;
        const pct = num(p.bodyFat?.percentage);
        const d = at && days.get(localDate(at, zone));
        if (d && pct) (d.bodyFat ??= []).push({ at, pct });
      }
    }),
    part('sleep', async () => {
      const a = new Date(midnight(from, zone)).toISOString();
      const b = new Date(midnight(end, zone)).toISOString();
      for (const p of await reconcile(token, 'sleep', `sleep.interval.end_time >= "${a}" AND sleep.interval.end_time < "${b}"`, 25)) {
        const s = readSleep(p);
        const d = s && days.get(localDate(s.end, zone));
        if (s && d) {
          (d.sleep ??= []).push(s);
          seen(s.end);
        }
      }
    }),
    part('workouts', async () => {
      for (const p of await reconcile(token, 'exercise', `exercise.interval.civil_start_time >= "${from}" AND exercise.interval.civil_start_time < "${end}"`, 25)) {
        const x = p.exercise;
        if (!x?.interval?.startTime || !x.interval.endTime) continue;
        const d = days.get(localDate(x.interval.startTime, zone));
        const m = x.metricsSummary ?? {};
        if (!d) continue;
        (d.workouts ??= []).push({
          id: String(p.dataPointName ?? `exercise|${x.interval.startTime}`),
          name: x.exerciseType && x.exerciseType !== 'OTHER' ? words(x.exerciseType) : (x.displayName ?? 'Workout'),
          start: x.interval.startTime,
          end: x.interval.endTime,
          kcal: num(m.caloriesKcal),
          avgHr: num(m.averageHeartRateBeatsPerMinute),
          maxHr: null,
          distanceM: num(m.distanceMillimeters) != null ? Math.round(num(m.distanceMillimeters)! / 1000) : null,
        });
        seen(x.interval.endTime);
      }
    }),
  ]);
  const some = () => [...days].filter(([, d]) => Object.keys(d).length).map(([d]) => d).sort();
  // Going back through empty months, the minute-by-minute heart rate is not worth asking for.
  if (!opts.old || some().length) await part('heart rate', async () => {
      // One average per minute. Google allows 14 days a request; we never ask for more than one.
      for (const date of days.keys()) {
        if (opts.old && !Object.keys(days.get(date)!).length) continue;
        const a = midnight(date, zone);
        const b = Math.min(midnight(addDays(date, 1), zone), Math.floor(Date.now() / 60_000) * 60_000);
        if (b <= a) continue;
        const hr: [number, number][] = [];
        let pageToken = '';
        for (let i = 0; i < 6; i++) {
          const r = await call(token, `${API}/heart-rate/dataPoints:rollUp`, {
            range: { startTime: new Date(a).toISOString(), endTime: new Date(b).toISOString() },
            windowSize: '60s',
            pageSize: 1500,
            ...(pageToken ? { pageToken } : {}),
          });
          for (const p of r.rollupDataPoints ?? []) {
            const bpm = num(p.heartRate?.beatsPerMinuteAvg);
            if (bpm && p.startTime) {
              hr.push([Math.min(1439, Math.floor((Date.parse(p.startTime) - a) / 60_000)), Math.round(bpm)]);
              seen(p.startTime);
            }
          }
          pageToken = r.nextPageToken ?? '';
          if (!pageToken) break;
        }
        if (hr.length) days.get(date)!.hr = hr.sort((x, y) => x[0] - y[0]);
      }
    });

  if (failed === tried) {
    const why = notes[0] ?? 'failed';
    if (!opts.old) await setStatus(env, 'google', { lastError: why });
    throw new Error(why);
  }
  // For old days there is no second look, so a busy moment at Google means trying this piece again.
  const busy = opts.old && notes.find((n) => /: (408|429|5\d\d)\b/.test(n));
  if (busy) throw new Error(busy);
  // A type that failed keeps what was saved before; a day with nothing at all is not written.
  const { mergeKept } = await import('./merge');
  const ready = await mergeKept(env, 'google', days);
  const written = await putSourceDays(env, 'google', ready);
  // Old readings say nothing about how fresh the band's data is.
  if (!opts.old) await setStatus(env, 'google', { connected: true, lastOkAt: new Date().toISOString(), lastError: notes.length ? notes.join('; ').slice(0, 300) : null, ...(newest ? { newestReadingAt: newest } : {}) });
  return { days: written, notes, any: some().length > 0, first: some()[0] ?? null };
}
