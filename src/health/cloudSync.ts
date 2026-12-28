/**
 * Talks to the owner's private sync server (server/). The address is in Settings; the key stays in
 * this browser only and never goes into a backup file. Nothing runs until both are set.
 */
import { db } from '../data/db';
import * as repo from '../data/repository';
import { addLocalCalendarDays, toLocalISODate } from '../lib/dates';
import type { AppSummary, DayDoc, SourceDay, SourceStatus } from '../../server/src/shapes';
import { projectHealthRecordsIntoApp } from './projectHealthIntoApp';
import { recomputeDailyScoresForDates } from './recomputeScores';
import { replaceHealthRecords, withHealthSyncLock } from './syncEngine';
import type { HealthMetricCategory, HealthMetricRecord, HealthProvider } from './types';

const KEY = 'p85-sync-key';
const LAST = 'p85-sync-last';
export const SYNC_EVERY_MS = 10 * 60_000;

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

export const hasSyncKey = () => !!ls.get(KEY);
export const setSyncKey = (v: string | null) => ls.set(KEY, v?.trim() || null);
export const lastCloudSync = (): string | null => ls.get(LAST);

/** Only a real https address (or this computer, for testing). */
export function cleanUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim().includes('://') ? raw.trim() : `https://${raw.trim()}`);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export interface CloudStatus {
  google: SourceStatus;
  strava: SourceStatus & { available: boolean };
  apple: SourceStatus;
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = (await repo.getSettings()).syncUrl;
  const key = ls.get(KEY);
  if (!base || !key) throw new Error('The sync server is not set up yet.');
  let res: Response;
  try {
    res = await fetch(base + path, { ...init, headers: { Authorization: `Bearer ${key}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch {
    throw new Error(navigator.onLine === false ? 'No internet. Your last data is still here.' : 'The sync server did not answer.');
  }
  if (res.status === 401) throw new Error('The server did not accept the key.');
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `The server answered ${res.status}.`);
  return res.json() as Promise<T>;
}

export const cloudStatus = () => api<CloudStatus>('/v1/status');
export const connectUrl = async (source: 'google' | 'strava') => (await api<{ url: string }>(`/v1/connect?source=${source}`, { method: 'POST' })).url;
export const disconnect = (source: 'google' | 'strava') => api(`/v1/disconnect?source=${source}`, { method: 'POST' });

/** Server days → the app's own records. Ids are fixed per day and reading, so a second sync replaces, never adds. */
export function recordsFromDays(days: DayDoc[], ingestedAt = new Date().toISOString()): HealthMetricRecord[] {
  const out: HealthMetricRecord[] = [];
  const from = (doc: DayDoc, s: SourceDay | undefined, provider: HealthProvider, sourceApp: string) => {
    if (!s) return;
    const add = (metricId: string, category: HealthMetricCategory, value: number, unit: string, startAt: string, endAt: string, id: string, more: Partial<HealthMetricRecord> = {}) =>
      out.push({
        id: `cloud|${provider}|${metricId}|${id}`, sourceRecordId: `cloud|${metricId}|${id}`, metricId, category, value, unit, originalValue: value, originalUnit: unit,
        startAt, endAt, timeZone: null, ingestedAt, provider, deviceName: null, sourceApp, kind: 'imported', quality: 'high', deletedAt: null, createdAt: ingestedAt, updatedAt: ingestedAt, ...more,
      });
    const a = `${doc.date}T00:00:00.000`;
    const z = `${doc.date}T23:59:59.999`;
    const day = (metricId: string, category: HealthMetricCategory, value: number | undefined, unit: string) => value != null && add(metricId, category, value, unit, a, z, doc.date);
    day('steps', 'activity', s.steps, 'count');
    day('distance', 'activity', s.distanceM, 'm');
    day('active_energy', 'energy', s.activeKcal, 'kcal');
    day('resting_heart_rate', 'heart', s.restingHr, 'bpm');
    day('hrv', 'heart', s.hrvMs, 'ms');
    day('vo2_max', 'fitness', s.vo2Max, 'mL/kg/min');
    day('respiratory_rate', 'respiratory', s.breathing, 'breaths/min');
    day('spo2', 'respiratory', s.spo2, '%');
    for (const w of s.weights ?? []) add('weight', 'body', w.kg, 'kg', w.at, w.at, w.at);
    for (const f of s.bodyFat ?? []) add('body_fat', 'body', f.pct, '%', f.at, f.at, f.at);
    for (const n of s.sleep ?? []) {
      if (n.nap) continue;
      const pieces = n.stages.length ? n.stages : [{ stage: 'asleep' as const, start: n.start, end: n.end }];
      for (const p of pieces) {
        const mins = Math.round((Date.parse(p.end) - Date.parse(p.start)) / 60_000);
        if (mins > 0) add(p.stage === 'awake' ? 'sleep_awake' : 'sleep_asleep', 'sleep', mins, 'min', p.start, p.end, `${n.id}|${p.start}`, { stage: p.stage });
      }
    }
    for (const w of s.workouts ?? []) {
      add('workout', 'activity', Math.round((Date.parse(w.end) - Date.parse(w.start)) / 60_000), 'min', w.start, w.end, w.id, {
        provenanceJson: JSON.stringify({ activity: w.name, kcal: w.kcal, avgHr: w.avgHr, maxHr: w.maxHr, distanceM: w.distanceM }),
      });
    }
    // One row for the whole day, not 1,440.
    if (s.hr?.length) add('heart_rate_day', 'heart', Math.round(s.hr.reduce((t, h) => t + h[1], 0) / s.hr.length), 'bpm', a, z, doc.date, { provenanceJson: JSON.stringify(s.hr) });
  };
  for (const d of days) {
    from(d, d.google, 'google_health', 'Google Health');
    from(d, d.strava, 'strava', 'Strava');
    from(d, d.apple, 'apple_health', 'Apple Health');
  }
  return out;
}

const isCloud = (r: HealthMetricRecord) => r.id.startsWith('cloud|');

/** Swap in the fetched days: what the server no longer has (a deleted workout) goes too. */
export async function applyDays(days: DayDoc[]): Promise<string[]> {
  if (!days.length) return [];
  return withHealthSyncLock(async () => {
    const dates = new Set(days.map((d) => d.date));
    const fresh = recordsFromDays(days);
    const dayOf = (r: HealthMetricRecord) => toLocalISODate(new Date(r.startAt));
    // Sleep is filed by the morning it ended, so it can start the day before.
    const covers = (r: HealthMetricRecord) => dates.has(r.metricId.startsWith('sleep') ? toLocalISODate(new Date(r.endAt ?? r.startAt)) : dayOf(r));
    const freshIds = new Set(fresh.map((r) => r.id));
    const kept = (await db.healthRecords.toArray()).filter((r) => !freshIds.has(r.id) && !(isCloud(r) && covers(r)));
    const all = [...kept, ...fresh];
    await replaceHealthRecords(all);
    // Look one day either side, for nights and workouts across midnight.
    const near = new Set([...dates].flatMap((d) => [addLocalCalendarDays(d, -1), d, addLocalCalendarDays(d, 1)]));
    await projectHealthRecordsIntoApp(all.filter((r) => r.provider !== 'manual' && near.has(dayOf(r))), dates);
    await recomputeDailyScoresForDates([...near].filter((d) => d <= toLocalISODate()));
    return [...dates];
  });
}

/** Tell the server today's figures, so the widget and Claude show what the app shows. */
export async function shareSummary(s: Omit<AppSummary, 'updatedAt'>): Promise<void> {
  await api('/v1/summary', { method: 'POST', body: JSON.stringify(s) });
}

const BACKUP = 'p85-backup-last';
export const lastCloudBackup = (): string | null => ls.get(BACKUP);
/** Every three days, a copy of the log goes to his own server. Readings that came from there are left out. */
export async function cloudBackup(force = false): Promise<boolean> {
  if (!(await repo.getSettings()).syncUrl || !hasSyncKey()) return false;
  const last = lastCloudBackup();
  if (!force && last && Date.now() - Date.parse(last) < 3 * 86_400_000) return false;
  const b = await repo.createBackup();
  // An empty phone must never replace a full copy.
  if (b.weights.length + b.foods.length + b.workouts.length < 5) return false;
  await api('/v1/backup', { method: 'POST', body: JSON.stringify({ ...b, healthRecords: b.healthRecords?.filter((r) => !isCloud(r)) }) });
  ls.set(BACKUP, new Date().toISOString());
  return true;
}
export const fetchCloudBackup = () => api<{ date: string; backup: unknown }>('/v1/backup');

/** Returns null when nothing is set up or it ran a moment ago. */
export async function cloudSync(opts: { force?: boolean; days?: number } = {}): Promise<{ days: number } | null> {
  const s = await repo.getSettings();
  if (!s.syncUrl || !hasSyncKey()) return null;
  const last = lastCloudSync();
  if (!opts.force && last && Date.now() - Date.parse(last) < SYNC_EVERY_MS) return null;
  const today = toLocalISODate();
  // After a gap, fetch from the last sync; the first time, the last 30 days.
  const gap = last ? Math.ceil((Date.now() - Date.parse(last)) / 86_400_000) + 2 : 30;
  const back = Math.min(44, opts.days ?? gap);
  if (opts.force) await api('/v1/pull', { method: 'POST' }).catch(() => undefined); // ask for the newest readings first
  const { days } = await api<{ days: DayDoc[] }>(`/v1/days?from=${addLocalCalendarDays(today, -back)}&to=${today}`);
  await applyDays(days);
  ls.set(LAST, new Date().toISOString());
  return { days: days.length };
}
