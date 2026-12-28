/** Everything except Claude's sign-in: the app's private API, the sign-in links and the timer. */
import { today } from './today';
import { readApple } from './apple';
import { finishGoogle, googleSignInUrl, pullGoogle } from './google';
import { putSourceDays, readDays, readStatus, readToken, sameSecret, saveSummary, setStatus, dropToken } from './store';
import { finishStrava, pullStrava, stravaReady, stravaSignInUrl } from './strava';
import { addDays, daysBetween, isDate, localDate } from './time';
import type { AppSummary, Env } from './types';

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Strict-Transport-Security': 'max-age=31536000',
};

const safeJson = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};

export function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B0D10;color:#F4F6F1;font:17px/1.45 -apple-system,system-ui,sans-serif}main{max-width:360px;padding:24px}h1{font-size:26px;margin:0 0 8px}p{color:#B8C0B8}input{width:100%;box-sizing:border-box;height:52px;border-radius:14px;border:1px solid #4A545B;background:#14181C;color:inherit;font:inherit;padding:0 14px}button{width:100%;height:52px;margin-top:12px;border:0;border-radius:26px;background:#C4F36B;color:#12150A;font:600 17px -apple-system,system-ui}</style><main>${body}</main></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://claude.ai https://claude.com; frame-ancestors 'none'", ...SECURITY } },
  );
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Ten wrong keys an hour from one place, then a pause. */
export async function keyOk(env: Env, given: string, ip: string): Promise<boolean> {
  if (!env.APP_KEY || env.APP_KEY.length < 24) return false;
  const slot = `tries:${ip}:${Math.floor(Date.now() / 3_600_000)}`;
  const tries = Number((await env.STORE.get(slot)) ?? 0);
  if (tries >= 10) return false;
  if (await sameSecret(given, env.APP_KEY)) return true;
  await env.STORE.put(slot, String(tries + 1), { expirationTtl: 7200 });
  return false;
}

export async function pullAll(env: Env, from: string, to: string) {
  const [g] = await Promise.allSettled([pullGoogle(env, from, to), pullStrava(env, from, to)]);
  return g.status === 'fulfilled' ? g.value : { days: 0, notes: [String(g.reason instanceof Error ? g.reason.message : g.reason)] };
}

/** The heavy fetching runs in the clock, where the free plan allows more work. Tests have no clock. */
const clock = (env: Env) => env.CLOCK?.get(env.CLOCK.idFromName('main'));
const fetchNow = (env: Env, from: string, to: string): Promise<{ days: number; notes: string[] }> => clock(env)?.pull(from, to) ?? pullAll(env, from, to);

/** The timer: today and yesterday every half hour, the last week once a day in case the band synced late. */
export async function onTimer(env: Env, now = Date.now()): Promise<void> {
  const today = localDate(now, env.TIME_ZONE);
  const weekly = (await env.STORE.get('weekpull')) !== today;
  await pullAll(env, addDays(today, weekly ? -6 : -1), today);
  if (weekly) await env.STORE.put('weekpull', today);
}

const SUMMARY_NUMBERS = ['weightKg', 'weightAvg7', 'startKg', 'targetKg', 'recovery', 'sleepScore', 'load', 'bodyAge', 'age', 'steps', 'stepsTarget', 'calories', 'caloriesTarget', 'proteinG', 'proteinTarget'] as const;
export function readSummaryBody(b: unknown): AppSummary | null {
  if (!b || typeof b !== 'object' || !isDate((b as AppSummary).date)) return null;
  const x = b as Record<string, unknown>;
  const out: AppSummary = { date: x.date as string, updatedAt: new Date().toISOString() };
  for (const k of SUMMARY_NUMBERS) out[k] = typeof x[k] === 'number' && Number.isFinite(x[k]) && Math.abs(x[k] as number) < 1e6 ? (x[k] as number) : null;
  out.session = typeof x.session === 'string' ? x.session.slice(0, 40) : null;
  out.sessionDone = x.sessionDone === true;
  return out;
}

export async function handleApp(req: Request, env: Env, wait: (p: Promise<unknown>) => void = () => {}): Promise<Response> {
  const url = new URL(req.url);
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': env.APP_ORIGIN,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    ...SECURITY,
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });

  if (url.pathname.startsWith('/v1/')) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const given = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!(await keyOk(env, given, req.headers.get('CF-Connecting-IP') ?? 'local'))) return json({ error: 'Wrong key' }, 401);

    if (url.pathname === '/v1/status' && req.method === 'GET') {
      const [google, strava, apple] = await Promise.all(['google', 'strava', 'apple'].map((s) => readStatus(env, s)));
      return json({ google, strava: { ...strava, available: stravaReady(env) }, apple, timeZone: env.TIME_ZONE, history: await env.STORE.get('history', 'json') });
    }
    if (url.pathname === '/v1/days' && req.method === 'GET') {
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      if (!isDate(from) || !isDate(to) || from > to || daysBetween(from, to).length > 45) return json({ error: 'Give from and to, 45 days at most' }, 400);
      return json({ days: await readDays(env, from, to) });
    }
    if (url.pathname === '/v1/pull' && req.method === 'POST') {
      const to = localDate(Date.now(), env.TIME_ZONE);
      const back = Math.min(30, Math.max(1, Number(url.searchParams.get('days') ?? 2) || 2));
      return json(await fetchNow(env, addDays(to, -(back - 1)), to));
    }
    // Everything there is, from the first reading. It runs by itself; /v1/status says how far it got.
    if (url.pathname === '/v1/history' && req.method === 'POST') {
      await clock(env)?.history(url.searchParams.get('again') === '1');
      return json({ ok: true });
    }
    // The one-look answer for the Home Screen widget
    if (url.pathname === '/v1/today' && req.method === 'GET') return json(await today(env));
    if (url.pathname === '/v1/summary' && req.method === 'POST') {
      const s = readSummaryBody(await req.json().catch(() => null));
      if (!s) return json({ error: 'Not a summary' }, 400);
      await saveSummary(env, s);
      return json({ ok: true });
    }
    // A copy of the whole log, so a lost phone does not mean a lost year. Dated, and kept 90 days.
    if (url.pathname === '/v1/backup' && req.method === 'POST') {
      const body = await req.text();
      if (body.length > 20_000_000) return json({ error: 'The backup is too big' }, 413);
      const b = safeJson(body) as { version?: unknown; exportedAt?: unknown; weights?: unknown } | null;
      if (!b || typeof b.version !== 'number' || typeof b.exportedAt !== 'string' || !Array.isArray(b.weights)) return json({ error: 'Not a backup' }, 400);
      await env.STORE.put(`backup:${new Date().toISOString().slice(0, 10)}`, body, { expirationTtl: 90 * 86_400 });
      return json({ ok: true });
    }
    if (url.pathname === '/v1/backup' && req.method === 'GET') {
      const { keys } = await env.STORE.list({ prefix: 'backup:' });
      const last = keys.map((k) => k.name).sort().at(-1);
      const body = last && (await env.STORE.get(last));
      return body ? json({ date: last.slice(7), backup: JSON.parse(body) }) : json({ error: 'No backup saved yet' }, 404);
    }
    if (url.pathname === '/v1/apple' && req.method === 'POST') {
      const got = readApple(await req.json().catch(() => null), env.TIME_ZONE);
      if (!got) return json({ error: 'No readings in that' }, 400);
      await putSourceDays(env, 'apple', new Map([[got.date, got.day]]));
      await setStatus(env, 'apple', { connected: true, lastOkAt: new Date().toISOString(), lastError: null, newestReadingAt: new Date().toISOString() });
      return json({ ok: true, date: got.date, saved: Object.keys(got.day) });
    }
    if (url.pathname === '/v1/connect' && req.method === 'POST') {
      const which = url.searchParams.get('source');
      if (which !== 'google' && !(which === 'strava' && stravaReady(env))) return json({ error: 'Not set up on the server' }, 400);
      // A single-use pass, so the key itself never appears in an address.
      const state = `${which}.${crypto.randomUUID()}`;
      await env.STORE.put(`state:${state}`, '1', { expirationTtl: 600 });
      return json({ url: which === 'google' ? googleSignInUrl(env, url.origin, state) : stravaSignInUrl(env, url.origin, state) });
    }
    if (url.pathname === '/v1/disconnect' && req.method === 'POST') {
      const which = url.searchParams.get('source');
      if (which !== 'google' && which !== 'strava') return json({ error: 'Unknown source' }, 400);
      const t = await readToken<{ refresh: string }>(env, which);
      if (which === 'google' && t) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.refresh }) }).catch(() => undefined);
      await dropToken(env, which);
      await setStatus(env, which, { connected: false, lastError: null });
      return json({ ok: true });
    }
    return json({ error: 'Not found' }, 404);
  }

  if (url.pathname === '/callback/google' || url.pathname === '/callback/strava') {
    const which = url.pathname.endsWith('google') ? 'google' : 'strava';
    const state = url.searchParams.get('state') ?? '';
    const known = state.startsWith(`${which}.`) && (await env.STORE.get(`state:${state}`));
    if (!known) return page('Link expired', '<h1>This link has expired</h1><p>Go back to P90 and press Connect again.</p>', 400);
    await env.STORE.delete(`state:${state}`);
    const code = url.searchParams.get('code');
    if (!code) return page('Not connected', '<h1>Not connected</h1><p>You can close this page and try again from P90.</p>', 400);
    try {
      if (which === 'google') await finishGoogle(env, url.origin, code);
      else await finishStrava(env, code);
    } catch (e) {
      return page('Not connected', `<h1>Not connected</h1><p>${esc(e instanceof Error ? e.message : 'Something went wrong.')}</p>`, 502);
    }
    const to = localDate(Date.now(), env.TIME_ZONE);
    // Today and yesterday first, then everything back to the first reading, in the background
    wait(fetchNow(env, addDays(to, -1), to).then(() => clock(env)?.history(true)));
    return page('Connected', `<h1>Connected</h1><p>${which === 'google' ? 'Google Health' : 'Strava'} is linked. Go back to P90. Today arrives in a minute, and all your older readings follow by themselves.</p>`);
  }

  if (url.pathname === '/') return page('P90 Sync', '<h1>P90 Sync</h1><p>Private. There is nothing to see here.</p>');
  return page('Not found', '<h1>Not found</h1>', 404);
}
