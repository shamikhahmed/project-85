/** The one-look answer for the widget and for Claude. Uses the app's own maths so the numbers agree. */
import { computeRecovery, type RecoveryDayInput } from '../../src/health/scores/recovery';
import { strainFromTrimp, trimpFromSteps, edwardsTrimp, hrMaxFromAge } from '../../src/health/scores/strain';
import { readDays, readStatus, readSummary } from './store';
import { addDays, localDate, midnight } from './time';
import type { DayDoc, Env, SleepDoc } from './types';

export const mainSleep = (d?: DayDoc): SleepDoc | null =>
  [...(d?.google?.sleep ?? []), ...(d?.google?.sleep?.length ? [] : (d?.apple?.sleep ?? []))].filter((s) => !s.nap).sort((a, b) => b.asleepMin - a.asleepMin)[0] ?? null;

const pct = (s: SleepDoc | null) => (s ? Math.min(100, Math.round((s.asleepMin / 480) * 100)) : null);

export async function today(env: Env, now = Date.now()) {
  const date = localDate(now, env.TIME_ZONE);
  const [days, app, google] = await Promise.all([readDays(env, addDays(date, -30), date), readSummary(env), readStatus(env, 'google')]);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const t = byDate.get(date);
  const input = (d: DayDoc): RecoveryDayInput => {
    const g = d.google;
    const p = pct(mainSleep(d));
    return { date: d.date, ...(g?.hrvMs ? { hrv: { value: g.hrvMs, kind: 'rmssd' as const } } : {}), ...(g?.restingHr ? { rhr: g.restingHr } : {}), ...(p != null ? { sleepPerf: p / 100 } : {}) };
  };
  const mine = app?.date === date ? app : null;
  const recovery = t && mainSleep(t) ? computeRecovery(input(t), days.filter((d) => d.date < date).map(input)) : null;
  const steps = t?.google?.steps ?? t?.apple?.steps ?? mine?.steps ?? null;
  const start = midnight(date, env.TIME_ZONE);
  const hr = (t?.google?.hr ?? []).map(([m, bpm]) => ({ at: new Date(start + m * 60_000).toISOString(), bpm }));
  const load = hr.length ? strainFromTrimp(edwardsTrimp(hr, hrMaxFromAge(app?.age ?? 30)).trimp) : steps != null ? strainFromTrimp(trimpFromSteps(steps)) : null;
  const s = mainSleep(t);
  return {
    date,
    // The app counts food, typed weights and logged sessions too, so its own figures lead when they are from today.
    recovery: mine?.recovery ?? (recovery?.status === 'ready' ? recovery.score : null),
    sleep_score: mine?.sleepScore ?? pct(s),
    asleep_minutes: s?.asleepMin ?? null,
    load: load ?? mine?.load ?? null,
    steps,
    steps_target: app?.stepsTarget ?? 10_000,
    resting_heart_rate: t?.google?.restingHr ?? null,
    hrv_ms: t?.google?.hrvMs ?? null,
    weight_kg: app?.weightKg ?? null,
    weight_start_kg: app?.startKg ?? null,
    weight_target_kg: app?.targetKg ?? null,
    body_age: app?.bodyAge ?? null,
    calories: mine?.calories ?? null,
    calories_target: app?.caloriesTarget ?? null,
    protein_g: mine?.proteinG ?? null,
    protein_target_g: app?.proteinTarget ?? null,
    session: mine?.session ?? null,
    session_done: mine?.sessionDone ?? false,
    band_reading_at: google.newestReadingAt,
    problem: google.connected ? google.lastError : 'Google Health is not connected',
  };
}
