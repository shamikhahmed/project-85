import type { AppSummary, DayDoc, Env, SourceDay } from './types';
import { daysBetween } from './time';

/** Compare secrets without leaking how much of them matched. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const p = new Uint8Array(x);
  const q = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < p.length; i++) diff |= p[i] ^ q[i];
  return diff === 0;
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function cipherKey(env: Env): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`p85-tokens:${env.APP_KEY}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Sign-in tokens are stored encrypted with a key made from APP_KEY. */
export async function saveToken(env: Env, name: string, value: unknown): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cipherKey(env), new TextEncoder().encode(JSON.stringify(value)));
  await env.STORE.put(`token:${name}`, `${b64(iv)}.${b64(new Uint8Array(data))}`);
}
export async function readToken<T>(env: Env, name: string): Promise<T | null> {
  const raw = await env.STORE.get(`token:${name}`);
  if (!raw) return null;
  try {
    const [iv, data] = raw.split('.');
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await cipherKey(env), unb64(data));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null; // APP_KEY changed: connect again
  }
}
export const dropToken = (env: Env, name: string) => env.STORE.delete(`token:${name}`);

export async function readDays(env: Env, from: string, to: string): Promise<DayDoc[]> {
  const rows = await Promise.all(daysBetween(from, to).map((d) => env.STORE.get<DayDoc>(`day:${d}`, 'json')));
  return rows.filter((r): r is DayDoc => r != null);
}

export async function putSourceDays(env: Env, source: 'google' | 'strava' | 'apple', days: Map<string, SourceDay>): Promise<number> {
  let n = 0;
  for (const [date, value] of days) {
    const cur = await env.STORE.get<DayDoc>(`day:${date}`, 'json');
    if (JSON.stringify(cur?.[source]) === JSON.stringify(value)) continue; // nothing new: save a write
    await env.STORE.put(`day:${date}`, JSON.stringify({ ...cur, date, [source]: value, updatedAt: new Date().toISOString() } satisfies DayDoc));
    n++;
  }
  return n;
}

export interface SourceStatus {
  connected: boolean;
  lastOkAt: string | null;
  lastError: string | null;
  /** Newest real reading received. Null = connected but nothing has arrived. */
  newestReadingAt: string | null;
}
export async function readStatus(env: Env, source: string): Promise<SourceStatus> {
  return (await env.STORE.get<SourceStatus>(`status:${source}`, 'json')) ?? { connected: false, lastOkAt: null, lastError: null, newestReadingAt: null };
}
export async function setStatus(env: Env, source: string, patch: Partial<SourceStatus>): Promise<void> {
  await env.STORE.put(`status:${source}`, JSON.stringify({ ...(await readStatus(env, source)), ...patch }));
}

export const readSummary = (env: Env) => env.STORE.get<AppSummary>('summary', 'json');
export const saveSummary = (env: Env, s: AppSummary) => env.STORE.put('summary', JSON.stringify(s));
