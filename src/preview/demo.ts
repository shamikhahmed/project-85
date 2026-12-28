/** Made-up numbers for the shareable preview. Loaded only when built with VITE_PREVIEW=1. */
import { db } from '../data/db';
import * as repo from '../data/repository';
import type { SleepEntry, WorkoutEntry, WorkoutExercise } from '../domain/types';
import type { HealthMetricRecord } from '../health/types';
import { addLocalCalendarDays, parseLocalDate, toLocalISODate } from '../lib/dates';

const FLAG = 'p85-preview-filled';
const wob = (i: number, a: number) => Math.sin(i * 1.7) * a + Math.cos(i * 0.6) * a * 0.5;
/** Weights as they stand on a rack */
const half = (x: number) => (x < 10 ? Math.round(x) : Math.round(x / 2.5) * 2.5);

export async function fillDemo(): Promise<void> {
  const bar = document.createElement('p');
  bar.textContent = 'Preview with made-up numbers. Nothing here touches your real app.';
  bar.style.cssText = 'margin:0;padding:8px 14px;background:#2A3137;color:#F4F6F1;font:600 13px system-ui;text-align:center';
  document.body.prepend(bar);
  try {
    if (localStorage.getItem(FLAG)) return;
  } catch {
    /* fill again */
  }
  await repo.ensureInitialized();
  await repo.updateSettings({ birthYear: 2000, biologicalSex: 'male', heightCm: 178, tourDone: true });
  const today = toLocalISODate();
  const weights: unknown[] = [], steps: unknown[] = [], water: unknown[] = [], foods: unknown[] = [];
  const sleep: SleepEntry[] = [], workouts: WorkoutEntry[] = [], health: HealthMetricRecord[] = [];
  for (let i = 0; i < 55; i++) {
    const date = addLocalCalendarDays(today, -i);
    const at = parseLocalDate(date).toISOString();
    const c = { date, createdAt: at, updatedAt: at };
    weights.push({ id: `dw${i}`, ...c, weightKg: Math.round((92.6 + i * 0.07 + wob(i, 0.35)) * 10) / 10, isEstimate: false, isPrimaryMorning: true });
    steps.push({ id: `ds${i}`, ...c, totalSteps: i ? Math.round(9200 + wob(i, 2200)) : 3120, source: 'manual' });
    water.push({ id: `da${i}`, ...c, amountMl: i ? 2400 : 900 });
    foods.push({ id: `df${i}`, ...c, category: 'lunch', name: 'Chicken tikka', calories: i ? 1900 : 640, proteinG: i ? 165 : 62, carbsG: 40, fatG: 20, confidence: 'estimated' });
    const eve = addLocalCalendarDays(date, -1);
    const bed = parseLocalDate(eve).getTime() + (23 * 60 + 25 + wob(i, 15)) * 60_000;
    const total = 7 * 60 + 40 + wob(i + 3, 14);
    const parts: [string, number][] = [['awake', 0.02], ['light', 0.12], ['deep', 0.12], ['light', 0.1], ['rem', 0.07], ['light', 0.12], ['deep', 0.06], ['awake', 0.015], ['light', 0.12], ['rem', 0.1], ['light', 0.1], ['rem', 0.055]];
    const sum = { deep: 0, rem: 0, light: 0, awake: 0 };
    let t = bed;
    const segments = parts.map(([stage, k]) => {
      const end = t + k * total * 60_000;
      const s = { stage, startAt: new Date(t).toISOString(), endAt: new Date(end).toISOString() };
      sum[stage as keyof typeof sum] += Math.round(k * total);
      t = end;
      return s;
    });
    sleep.push({ id: `dn${i}`, date: eve, createdAt: at, updatedAt: at, bedtime: new Date(bed).toISOString(), wakeTime: new Date(t).toISOString(), asleepMin: sum.deep + sum.rem + sum.light, stages: sum, segments });
    const reading = (metricId: string, category: HealthMetricRecord['category'], value: number, unit: string) =>
      health.push({ id: `dh${metricId}${i}`, sourceRecordId: `${metricId}${i}`, metricId, category, value, unit, originalValue: value, originalUnit: unit, startAt: at, endAt: at, timeZone: null, ingestedAt: new Date(Date.now() - 600_000).toISOString(), provider: 'google_health', deviceName: null, sourceApp: 'Google Health', kind: 'imported', quality: 'high', deletedAt: null, createdAt: at, updatedAt: at });
    reading('hrv', 'heart', Math.round(56 + wob(i, 7) + (i ? 0 : 6)), 'ms');
    reading('resting_heart_rate', 'heart', Math.round(57 - wob(i, 2)), 'bpm');
    reading('respiratory_rate', 'respiratory', Math.round((14.2 + wob(i, 0.4)) * 10) / 10, 'breaths/min');
    if (i % 3 === 0) reading('vo2_max', 'fitness', 44.5, 'mL/kg/min');
    if (!i) {
      const now = Math.max(17 * 60, new Date().getHours() * 60 + new Date().getMinutes()); // a full enough day to look at
      const hr = Array.from({ length: Math.floor(now / 5) }, (_, k) => {
        const m = k * 5;
        return [m, Math.round(m < 430 ? 54 + wob(k / 4, 3) : 76 + wob(k, 7) + wob(k / 9, 9))];
      });
      reading('heart_rate_day', 'heart', 70, 'bpm');
      Object.assign(health.at(-1)!, { provenanceJson: JSON.stringify(hr) });
    }
    if (!i) continue;
    const u = (60 - i) / 12;
    const mk = (name: string, kg: number, reps: number): WorkoutExercise => ({ name, weightKg: half(kg), reps: reps + 1, sets: 3, setLogs: [{ kind: 'warmup', kg: half(kg / 2), reps: 12 }, { kind: 'work', kg: half(kg), reps: reps + 1 }, { kind: 'work', kg: half(kg), reps }, { kind: 'work', kg: half(kg), reps: reps - 1 }] });
    const day = parseLocalDate(date).getDay();
    const lift = (title: string, durationMin: number, exercises: WorkoutExercise[]) => workouts.push({ id: `dl${i}`, ...c, type: 'strength', durationMin, perceivedEffort: 8, notes: `Plan: ${title}`, exercises });
    if (day === 1) lift('Chest + Biceps', 68, [mk('Incline dumbbell press', 22 + u * 2, 8), mk('Dumbbell bench press', 24 + u * 2, 8), mk('Low-to-high cable fly', 12 + u, 12), mk('Cable lateral raise', 6 + u / 2, 14), mk('EZ-bar curl', 24 + u, 10)]);
    if (day === 3) lift('Back + Triceps', 71, [mk('Lat pulldown', 52 + u * 2, 9), mk('Machine row', 45 + u * 2, 9), mk('Seated cable row', 48 + u * 2, 10)]);
    if (day === 5) lift('Leg day', 64, [mk('Leg press', 120 + u * 5, 10), mk('Leg extension', 45 + u * 2, 12)]);
    if (day === 2 || day === 4) workouts.push({ id: `dq${i}`, ...c, type: 'squash', durationMin: 48, perceivedEffort: 8, squash: { kind: 'match', opponent: i % 2 ? 'Player B' : 'Player A', games: i % 4 ? [{ me: 11, them: 7 }, { me: 8, them: 11 }, { me: 11, them: 9 }, { me: 11, them: 6 }] : [{ me: 9, them: 11 }, { me: 11, them: 8 }, { me: 7, them: 11 }, { me: 10, them: 12 }] } });
  }
  await Promise.all([db.table('weights').bulkPut(weights), db.table('steps').bulkPut(steps), db.table('water').bulkPut(water), db.table('foods').bulkPut(foods), db.sleep.bulkPut(sleep), db.workouts.bulkPut(workouts), db.healthRecords.bulkPut(health), db.dailyScores.clear()]);
  await db.table('bodyMeasurements').put({ id: 'dm', date: addLocalCalendarDays(today, -5), type: 'waist_navel', valueCm: 95, originalValue: 95, originalUnit: 'cm', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  try {
    localStorage.setItem(FLAG, '1');
  } catch {
    /* fine */
  }
}
