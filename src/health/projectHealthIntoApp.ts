/**
 * Project imported healthRecords into the app's day tables so Dashboard / Log
 * fill automatically. Manual entries always win.
 */

import * as repo from '../data/repository';
import { localCalendarDay, previousISODate } from '../lib/dates';
import { pickDayTotal } from './dedupe';
import { activityType, couldMatch, mergeActivities, nights, type Activity } from './consolidate';
import type { HealthMetricRecord, HealthProvider } from './types';

function providerToSource(
  provider: HealthProvider,
): 'apple_health' | 'google_health' {
  return provider === 'google_health' ? 'google_health' : 'apple_health';
}

/** Aggregate steps / weight / sleep / hydration from records into domain tables. */
/** `fetched`: dates fetched whole. One with no workout left loses its imported ones. */
export async function projectHealthRecordsIntoApp(records: HealthMetricRecord[], fetched: Iterable<string> = []): Promise<{ steps: number; weights: number; sleep: number; water: number; workouts: number }> {
  const counts = { steps: 0, weights: 0, sleep: 0, water: 0, workouts: 0 };
  const days = new Set(records.map((r) => localCalendarDay(r.startAt)));

  for (const day of days) {
    const dayRows = records.filter((r) => localCalendarDay(r.startAt) === day);

    const steps = pickDayTotal(dayRows, 'steps', day);
    if (steps && steps.provider !== 'manual') {
      const res = await repo.applyHealthStepsIfAllowed(
        day,
        Math.round(steps.value),
        providerToSource(steps.provider),
      );
      if (res === 'applied') counts.steps += 1;
    }

    const weight = pickDayTotal(dayRows, 'weight', day);
    if (weight && weight.provider !== 'manual') {
      const candidates = dayRows
        .filter((r) => r.metricId === 'weight' && r.provider !== 'manual')
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      const pick = candidates[0] ?? weight;
      const res = await repo.applyHealthWeightIfAllowed(
        day,
        pick.value,
        providerToSource(pick.provider),
      );
      if (res === 'applied') counts.weights += 1;
    }

    const water = pickDayTotal(dayRows, 'hydration', day);
    if (water && water.provider !== 'manual' && water.value > 0) {
      const res = await repo.applyHealthWaterIfAllowed(
        day,
        Math.round(water.value),
        providerToSource(water.provider),
      );
      if (res === 'applied') counts.water += 1;
    }
  }

  // The app files a night under the evening it began, so last night belongs to yesterday.
  for (const night of nights(records.filter((r) => r.provider !== 'manual'))) {
    const res = await repo.applyHealthSleepIfAllowed(previousISODate(night.wakeDay), night.bedtime, night.wake, night.source === 'Fitbit Air' ? 'google_health' : 'apple_health', {
      asleepMin: night.asleepMinutes,
      stages: night.stages ?? undefined,
      segments: night.segments,
    });
    if (res === 'applied') counts.sleep += 1;
  }

  counts.workouts = await projectWorkouts(records, fetched);
  return counts;
}

/** Stored next to a workout record: what the source called it and what it measured. */
export interface WorkoutMeta {
  activity?: string;
  kcal?: number | null;
  distanceM?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
}

export function activityFromRecord(r: HealthMetricRecord): Activity | null {
  if (r.metricId !== 'workout' || r.deletedAt || !r.endAt) return null;
  let meta: WorkoutMeta = {};
  try {
    meta = r.provenanceJson ? (JSON.parse(r.provenanceJson) as WorkoutMeta) : {};
  } catch {
    /* unreadable extra details: the times are still good */
  }
  const name = meta.activity ?? 'Workout';
  return {
    id: `${r.provider}:${r.sourceRecordId ?? r.id}`,
    type: activityType(name),
    name,
    startAt: r.startAt,
    endAt: r.endAt,
    provider: r.provider,
    sourceApp: r.sourceApp,
    deviceName: r.deviceName,
    kcal: meta.kcal,
    distanceM: meta.distanceM,
    avgHr: meta.avgHr,
    maxHr: meta.maxHr,
  };
}

/**
 * Put recorded workouts on their days. A recording of something already logged here adds its heart
 * rate and calories to that entry; anything else becomes one new entry. Safe to run again and again.
 */
async function projectWorkouts(records: HealthMetricRecord[], days: Iterable<string>): Promise<number> {
  const merged = mergeActivities(records.map(activityFromRecord).filter((a): a is Activity => a != null));
  const byDay = new Map<string, typeof merged>([...days].map((d) => [d, []]));
  for (const m of merged) byDay.set(localCalendarDay(m.startAt), [...(byDay.get(localCalendarDay(m.startAt)) ?? []), m]);
  let n = 0;
  for (const [day, list] of byDay) n += await repo.applyRecordedWorkouts(day, list, couldMatch);
  return n;
}
