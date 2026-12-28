import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleApp, onTimer } from './app';
import { handleMcp } from './mcp';
import { readDays, readStatus, saveToken } from './store';
import { localDate, midnight, minuteOfDay } from './time';
import type { Env } from './types';

const KEY = 'test-key-that-is-long-enough-000';
const NOW = Date.parse('2026-12-28T16:00:00Z'); // 9 pm in Karachi
let kv: Map<string, string>;
let env: Env;
const makeKv = () => ({
  get: async (k: string, t?: string) => { const v = kv.get(k) ?? null; return v && t === 'json' ? JSON.parse(v) : v; },
  put: async (k: string, v: string) => void kv.set(k, v),
  delete: async (k: string) => void kv.delete(k),
  list: async ({ prefix }: { prefix: string }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
}) as unknown as KVNamespace;

const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const date = (d: number) => ({ year: 2026, month: 12, day: d });
/** Replies shaped by Google's published API description. */
function google(url: string, init?: RequestInit): Response {
  if (url.includes('oauth2.googleapis.com/token')) return reply({ access_token: 'A', refresh_token: 'R', expires_in: 3600 });
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.includes('/steps/dataPoints:dailyRollUp')) {
    expect(body.range).toEqual({ start: { date: date(27) }, end: { date: date(29) } });
    return reply({ rollupDataPoints: [{ civilStartTime: { date: date(27) }, steps: { countSum: '9120' } }, { civilStartTime: { date: date(28) }, steps: { countSum: '6840' } }] });
  }
  if (url.includes('/daily-resting-heart-rate/')) return reply({ dataPoints: [{ dailyRestingHeartRate: { date: date(28), beatsPerMinute: '58' } }] });
  if (url.includes('/daily-heart-rate-variability/')) return reply({ dataPoints: [{ dailyHeartRateVariability: { date: date(28), averageHeartRateVariabilityMilliseconds: 47.6 } }] });
  if (url.includes('/daily-vo2-max/')) return reply({ error: { message: 'Not enough data' } }, 400);
  if (url.includes('/weight/')) return reply({ dataPoints: [{ weight: { weightGrams: 90400, sampleTime: { physicalTime: '2026-12-28T03:05:00Z' } } }] });
  if (url.includes('/sleep/')) return reply({ dataPoints: [{ dataPointName: 's1', sleep: { interval: { startTime: '2026-12-27T21:00:00Z', endTime: '2026-12-28T04:50:00Z' }, metadata: { nap: false }, summary: { minutesAsleep: '425' }, stages: [{ type: 'LIGHT', startTime: '2026-12-27T21:00:00Z', endTime: '2026-12-28T00:00:00Z' }, { type: 'DEEP', startTime: '2026-12-28T00:00:00Z', endTime: '2026-12-28T01:30:00Z' }] } }] });
  if (url.includes('/exercise/')) return reply({ dataPoints: [{ dataPointName: 'x1', exercise: { exerciseType: 'SQUASH', interval: { startTime: '2026-12-27T14:00:00Z', endTime: '2026-12-27T14:50:00Z' }, metricsSummary: { caloriesKcal: 610, averageHeartRateBeatsPerMinute: '152' } } }] });
  if (url.includes('/heart-rate/dataPoints:rollUp')) return reply({ rollupDataPoints: [{ startTime: body.range.startTime, heartRate: { beatsPerMinuteAvg: 71.6 } }] });
  return reply({});
}

const call = (path: string, init: RequestInit & { key?: string | null } = {}) =>
  handleApp(new Request(`https://p85.example${path}`, { ...init, headers: { ...(init.key === null ? {} : { Authorization: `Bearer ${init.key ?? KEY}` }) } }), env);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  kv = new Map();
  env = { STORE: makeKv(), OAUTH_KV: makeKv(), APP_ORIGIN: 'https://shamikhahmed.github.io', TIME_ZONE: 'Asia/Karachi', APP_KEY: KEY, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' };
  vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => google(String(u), i)));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const connect = () => saveToken(env, 'google', { refresh: 'R', access: 'A', expiresAt: NOW + 3_600_000 });

describe('local time', () => {
  it('knows Karachi days from a server in UTC', () => {
    expect(localDate('2026-12-27T20:00:00Z', 'Asia/Karachi')).toBe('2026-12-28');
    expect(new Date(midnight('2026-12-28', 'Asia/Karachi')).toISOString()).toBe('2026-12-27T19:00:00.000Z');
    expect(minuteOfDay(Date.parse('2026-12-27T19:30:00Z'), 'Asia/Karachi')).toBe(30);
  });
});

describe('private', () => {
  it('needs the key, only answers the app, and stops guessing', async () => {
    expect((await call('/v1/status', { key: null })).status).toBe(401);
    const ok = await call('/v1/status');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://shamikhahmed.github.io');
    for (let i = 0; i < 12; i++) await call('/v1/status', { key: `wrong-${i}` });
    expect((await call('/v1/status')).status).toBe(401);
  });
  it('refuses to work with a short key, and stores tokens unreadable', async () => {
    env.APP_KEY = 'short';
    expect((await call('/v1/status', { key: 'short' })).status).toBe(401);
    env.APP_KEY = KEY;
    await connect();
    expect(kv.get('token:google')).not.toContain('"refresh"');
  });
  it('a sign-in link works once and cannot be made up', async () => {
    const { url } = (await (await call('/v1/connect?source=google', { method: 'POST' })).json()) as { url: string };
    expect(url).toContain('access_type=offline');
    expect(url).not.toContain(KEY);
    const state = new URL(url).searchParams.get('state')!;
    expect((await call(`/callback/google?state=google.made-up&code=c`, { key: null })).status).toBe(400);
    expect((await call(`/callback/google?state=${state}&code=c`, { key: null })).status).toBe(200);
    expect((await call(`/callback/google?state=${state}&code=c`, { key: null })).status).toBe(400);
  });
});

describe('Google Health', () => {
  it('stores each day once, on the right local day, however often it runs', async () => {
    await connect();
    await onTimer({ ...env }, NOW).catch(() => undefined);
    kv.set('weekpull', '2026-12-28');
    await onTimer(env, NOW);
    await onTimer(env, NOW);
    const [a, b] = await readDays(env, '2026-12-27', '2026-12-28');
    expect(a.google).toMatchObject({ steps: 9120, workouts: [{ name: 'Squash', kcal: 610, avgHr: 152 }] });
    expect(b.google).toMatchObject({ steps: 6840, restingHr: 58, hrvMs: 47.6, weights: [{ kg: 90.4 }], sleep: [{ asleepMin: 425, nap: false }] });
    expect(b.google!.sleep).toHaveLength(1);
    expect(b.google!.vo2Max).toBeUndefined();
  });
  it('one missing reading type is noted and never stops the rest', async () => {
    await connect();
    kv.set('weekpull', '2026-12-28');
    await onTimer(env, NOW);
    const s = await readStatus(env, 'google');
    expect(s.connected).toBe(true);
    expect(s.lastError).toContain('cardio fitness');
    expect(s.newestReadingAt).toBeTruthy();
  });
  it('a total failure keeps the old data and says so', async () => {
    await connect();
    kv.set('weekpull', '2026-12-28');
    await onTimer(env, NOW);
    vi.stubGlobal('fetch', vi.fn(async () => reply({ error: { message: 'down' } }, 503)));
    await onTimer(env, NOW);
    expect((await readDays(env, '2026-12-28', '2026-12-28'))[0].google!.steps).toBe(6840);
    expect((await readStatus(env, 'google')).lastError).toContain('503');
  });
});

describe('Apple Health by Shortcut', () => {
  it('takes known readings and ignores nonsense', async () => {
    const r = await call('/v1/apple', { method: 'POST', body: JSON.stringify({ date: '2026-12-28', steps: '7,412', weightKg: 9000, sleepStart: '2026-12-27T21:05:00Z', sleepEnd: '2026-12-28T04:55:00Z', hack: 1 }) });
    expect(await r.json()).toMatchObject({ ok: true, saved: ['steps', 'sleep'] });
    expect((await call('/v1/apple', { method: 'POST', body: '{"hack":1}' })).status).toBe(400);
  });
});

describe('Claude connector', () => {
  const rpc = async (method: string, params?: unknown) => (await (await handleMcp(new Request('https://p85.example/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), env)).json()) as any;
  it('starts, lists tools and answers with nulls rather than made-up zeros', async () => {
    expect((await rpc('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion).toBe('2025-06-18');
    expect((await rpc('tools/list')).result.tools.map((t: any) => t.name)).toEqual(['get_today', 'get_days', 'get_workouts']);
    const t = (await rpc('tools/call', { name: 'get_today' })).result.structuredContent;
    expect(t).toMatchObject({ steps: null, recovery: null, problem: 'Google Health is not connected' });
  });
  it('gives live band numbers next to what the app shared', async () => {
    await connect();
    kv.set('weekpull', '2026-12-28');
    await onTimer(env, NOW);
    await call('/v1/summary', { method: 'POST', body: JSON.stringify({ date: '2026-12-28', weightKg: 90.4, recovery: 72, bodyAge: 27.1, session: 'Chest + Biceps', junk: 'x' }) });
    const t = (await rpc('tools/call', { name: 'get_today' })).result.structuredContent;
    expect(t).toMatchObject({ steps: 6840, recovery: 72, weight_kg: 90.4, body_age: 27.1, resting_heart_rate: 58, session: 'Chest + Biceps' });
    const w = (await rpc('tools/call', { name: 'get_workouts', arguments: { from: '2026-12-20', to: '2026-12-28' } })).result.structuredContent;
    expect(w.workouts).toHaveLength(1);
    expect((await rpc('tools/call', { name: 'get_days', arguments: { from: '2026-01-01', to: '2026-12-28' } })).result.isError).toBe(true);
  });
});

describe('copy of the log', () => {
  it('keeps the newest one and refuses anything that is not a backup', async () => {
    expect((await call('/v1/backup')).status).toBe(404);
    expect((await call('/v1/backup', { method: 'POST', body: '{"hello":1}' })).status).toBe(400);
    expect((await call('/v1/backup', { method: 'POST', body: '{', key: null })).status).toBe(401);
    await call('/v1/backup', { method: 'POST', body: JSON.stringify({ version: 1, exportedAt: 'x', weights: [{ id: 'old' }] }) });
    vi.setSystemTime(NOW + 86_400_000);
    await call('/v1/backup', { method: 'POST', body: JSON.stringify({ version: 1, exportedAt: 'y', weights: [{ id: 'new' }] }) });
    expect(await (await call('/v1/backup')).json()).toMatchObject({ date: '2026-12-29', backup: { weights: [{ id: 'new' }] } });
  });
});

it('answers the Home Screen widget, with the key only', async () => {
  expect((await call('/v1/today', { key: null })).status).toBe(401);
  expect(await (await call('/v1/today')).json()).toMatchObject({ date: '2026-12-28', recovery: null, steps: null });
});
