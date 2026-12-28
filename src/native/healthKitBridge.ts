/**
 * HealthKit / Health Connect bridge via @capgo/capacitor-health.
 *
 * - Browser PWA: always unavailable (no HealthKit store).
 * - Native Capacitor iOS/Android: availability + authorization + sample reads.
 *
 * Live data still requires a signed iOS/Android build. See NATIVE_HEALTHKIT.md.
 */

import { Capacitor } from '@capacitor/core';
import type { HealthDataType, HealthSample } from '@capgo/capacitor-health';
import type { HealthMetricCategory } from '../health/types';

export interface HealthKitBridgeStatus {
  available: boolean;
  platform: 'web' | 'ios' | 'android' | 'unknown';
  reason: string;
  pluginPresent: boolean;
}

export interface BridgeSample {
  metricId: string;
  category: HealthMetricCategory;
  value: number;
  unit: string;
  startAt: string;
  endAt: string | null;
  deviceName: string | null;
  sourceApp: string | null;
  sourceRecordId: string | null;
  sleepState?: string | null;
  /** Workout details: what the app called it, energy, distance */
  meta?: { activity?: string; kcal?: number | null; distanceM?: number | null };
}

const TYPE_MAP: Record<
  string,
  { dataType: HealthDataType; metricId: string; category: HealthMetricCategory }
> = {
  steps: { dataType: 'steps', metricId: 'steps', category: 'activity' },
  distance: { dataType: 'distance', metricId: 'distance', category: 'activity' },
  restingHeartRate: {
    dataType: 'restingHeartRate',
    metricId: 'resting_heart_rate',
    category: 'heart',
  },
  heartRate: {
    dataType: 'heartRate',
    metricId: 'heart_rate',
    category: 'heart',
  },
  heartRateVariability: {
    dataType: 'heartRateVariability',
    metricId: 'hrv',
    category: 'heart',
  },
  sleep: { dataType: 'sleep', metricId: 'sleep_asleep', category: 'sleep' },
  vo2Max: { dataType: 'vo2Max', metricId: 'vo2_max', category: 'fitness' },
  oxygenSaturation: {
    dataType: 'oxygenSaturation',
    metricId: 'spo2',
    category: 'respiratory',
  },
  respiratoryRate: {
    dataType: 'respiratoryRate',
    metricId: 'respiratory_rate',
    category: 'respiratory',
  },
  weight: { dataType: 'weight', metricId: 'weight', category: 'body' },
  bodyFat: { dataType: 'bodyFat', metricId: 'body_fat', category: 'body' },
  activeEnergy: {
    dataType: 'calories',
    metricId: 'active_energy',
    category: 'energy',
  },
  basalCalories: {
    dataType: 'basalCalories',
    metricId: 'basal_energy',
    category: 'energy',
  },
  totalCalories: {
    dataType: 'totalCalories',
    metricId: 'total_energy',
    category: 'energy',
  },
  dietaryEnergyConsumed: {
    dataType: 'dietaryEnergyConsumed',
    metricId: 'nutrition_import',
    category: 'nutrition',
  },
  dietaryWater: {
    dataType: 'dietaryWater',
    metricId: 'hydration',
    category: 'nutrition',
  },
};

/** Metrics requested in the brief that Capgo has no type for — skip + log. */
export const UNSUPPORTED_HEALTH_METRICS = ['protein'] as const;

async function loadHealthPlugin() {
  try {
    const mod = await import('@capgo/capacitor-health');
    return mod.Health;
  } catch {
    return null;
  }
}

export function getHealthKitBridgeStatus(): HealthKitBridgeStatus {
  if (!Capacitor.isNativePlatform()) {
    return {
      available: false,
      platform: 'web',
      pluginPresent: true,
      reason:
        'PWA / browser: HealthKit and Health Connect are unavailable. Install the Capacitor iOS app for Apple Health.',
    };
  }
  const platform = Capacitor.getPlatform() as 'ios' | 'android' | 'web';
  return {
    available: true,
    platform: platform === 'ios' || platform === 'android' ? platform : 'unknown',
    pluginPresent: true,
    reason:
      platform === 'ios'
        ? 'Native iOS — call requestHealthAuthorization() then sync. Requires HealthKit entitlement on device.'
        : 'Native Android — Health Connect may be available after authorization.',
  };
}

export async function checkNativeHealthAvailability(): Promise<HealthKitBridgeStatus> {
  const base = getHealthKitBridgeStatus();
  if (!base.available) return base;
  const Health = await loadHealthPlugin();
  if (!Health) {
    return {
      ...base,
      available: false,
      pluginPresent: false,
      reason: '@capgo/capacitor-health failed to load in the native shell.',
    };
  }
  try {
    const result = await Health.isAvailable();
    return {
      ...base,
      available: !!result.available,
      reason: result.reason ?? base.reason,
    };
  } catch (e) {
    return {
      ...base,
      available: false,
      reason: e instanceof Error ? e.message : 'isAvailable() failed',
    };
  }
}

const DEFAULT_READ: HealthDataType[] = [
  'steps',
  'distance',
  'calories',
  'basalCalories',
  'totalCalories',
  'dietaryEnergyConsumed',
  'heartRate',
  'restingHeartRate',
  'heartRateVariability',
  'sleep',
  'weight',
  'vo2Max',
  'oxygenSaturation',
  'respiratoryRate',
  'bodyFat',
  'dietaryWater',
  'workouts',
];

/** True when at least one DEFAULT_READ type is already authorized (no prompt). */
export async function hasHealthReadPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const Health = await loadHealthPlugin();
  if (!Health) return false;
  try {
    const status = await Health.checkAuthorization({
      read: DEFAULT_READ,
      write: [],
    });
    return (status.readAuthorized?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function requestHealthAuthorization(): Promise<{
  ok: boolean;
  detail: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return {
      ok: false,
      detail: 'Authorization only works inside the Capacitor native app, not the PWA.',
    };
  }
  const Health = await loadHealthPlugin();
  if (!Health) return { ok: false, detail: 'Health plugin missing' };
  try {
    const status = await Health.requestAuthorization({
      read: DEFAULT_READ,
      write: ['weight'],
      requestHistoryAccess: true,
    });
    const granted = status.readAuthorized?.length ?? 0;
    return {
      ok: granted > 0,
      detail:
        granted > 0
          ? `Authorized read types: ${status.readAuthorized.join(', ')}`
          : `No read types granted. Denied: ${(status.readDenied ?? []).join(', ') || 'unknown'}`,
    };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : 'Authorization failed' };
  }
}

export const READ_LIMIT = 10_000;
const HOURS_PER_READ: Record<string, number> = { heart_rate: 6, steps: 24, distance: 24, active_energy: 24, basal_energy: 24 };

/** Split a date range so one read never hits the limit. */
export function readWindows(metricId: string, from: string, to: string): { from: string; to: string }[] {
  const step = (HOURS_PER_READ[metricId] ?? 24 * 31) * 3_600_000;
  const end = Date.parse(to);
  const out: { from: string; to: string }[] = [];
  for (let t = Date.parse(from); t < end; t += step) {
    out.push({ from: new Date(t).toISOString(), to: new Date(Math.min(end, t + step)).toISOString() });
  }
  return out;
}

/** Heart rate every few seconds is more than any score needs: keep one average per minute and source. */
export function perMinute(rows: BridgeSample[]): BridgeSample[] {
  const by = new Map<string, { sum: number; n: number; row: BridgeSample }>();
  for (const r of rows) {
    const at = Math.floor(Date.parse(r.startAt) / 60000) * 60000;
    const key = `${r.sourceApp ?? ''}|${at}`;
    const cur = by.get(key);
    if (cur) {
      cur.sum += r.value;
      cur.n += 1;
    } else {
      by.set(key, { sum: r.value, n: 1, row: { ...r, startAt: new Date(at).toISOString(), endAt: new Date(at + 60000).toISOString(), sourceRecordId: `hr|${key}` } });
    }
  }
  return [...by.values()].map(({ sum, n, row }) => ({ ...row, value: Math.round(sum / n) }));
}

function mapSample(
  sample: HealthSample,
  metricId: string,
  category: HealthMetricCategory,
): BridgeSample {
  return {
    metricId,
    category,
    value: sample.value,
    unit: sample.unit,
    startAt: sample.startDate,
    endAt: sample.endDate ?? null,
    deviceName: sample.deviceType ?? null,
    sourceApp: sample.sourceName ?? null,
    // sourceId is the app, not the reading: on its own it would make every sample look like one.
    sourceRecordId: sample.platformId ?? `${sample.sourceId ?? ''}|${sample.dataType}|${sample.startDate}`,
    sleepState: sample.sleepState ?? null,
  };
}

export async function queryAuthorizedQuantitySamples(opts: {
  identifier: string;
  from: string;
  to: string;
}): Promise<BridgeSample[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const mapping = TYPE_MAP[opts.identifier];
  if (!mapping) {
    console.info(`[health] skip unknown identifier: ${opts.identifier}`);
    return [];
  }
  const Health = await loadHealthPlugin();
  if (!Health) return [];
  try {
    const samples: HealthSample[] = [];
    // The phone returns a limited number per request, oldest first, so a busy type (heart rate every
    // few seconds) must be read in short windows or the newest days are cut off.
    for (const w of readWindows(mapping.metricId, opts.from, opts.to)) {
      const result = await Health.readSamples({
        dataType: mapping.dataType,
        startDate: w.from,
        endDate: w.to,
        limit: READ_LIMIT,
        ascending: true,
      });
      samples.push(...(result.samples ?? []));
    }
    if (mapping.metricId === 'heart_rate') return perMinute(samples.map((x) => mapSample(x, 'heart_rate', 'heart')));
    return samples.map((s) => {
      // Sleep stages: awake separate; inBed separate; rem/deep/light/asleep → asleep.
      if (mapping.dataType === 'sleep') {
        if (s.sleepState === 'inBed') {
          return mapSample(s, 'sleep_in_bed', 'sleep');
        }
        if (s.sleepState === 'awake') {
          return mapSample(s, 'sleep_awake', 'sleep');
        }
        return mapSample(s, 'sleep_asleep', 'sleep');
      }
      return mapSample(s, mapping.metricId, mapping.category);
    });
  } catch (e) {
    console.info(
      `[health] readSamples failed for ${opts.identifier}:`,
      e instanceof Error ? e.message : e,
    );
    return [];
  }
}

export async function queryWorkouts(opts: {
  from: string;
  to: string;
}): Promise<BridgeSample[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const Health = await loadHealthPlugin();
  if (!Health) return [];
  try {
    const workouts = [];
    let anchor: string | undefined;
    for (let page = 0; page < 20; page++) {
      const result = await Health.queryWorkouts({ startDate: opts.from, endDate: opts.to, limit: 100, ...(anchor ? { anchor } : {}) });
      workouts.push(...(result.workouts ?? []));
      if (!result.anchor || !result.workouts?.length) break;
      anchor = result.anchor;
    }
    return workouts.map((w) => ({
      metricId: 'workout',
      category: 'activity' as const,
      value: Math.round((w.duration ?? 0) / 60),
      unit: 'min',
      startAt: w.startDate,
      endAt: w.endDate ?? null,
      deviceName: null,
      sourceApp: w.sourceName ?? null,
      sourceRecordId: w.platformId ?? `${w.sourceId ?? ''}|${w.startDate}`,
      meta: { activity: String(w.workoutType ?? 'Workout'), kcal: w.totalEnergyBurned ?? null, distanceM: w.totalDistance ?? null },
    }));
  } catch (e) {
    console.info('[health] queryWorkouts failed:', e instanceof Error ? e.message : e);
    return [];
  }
}

/** Optional write-back: save a weight sample to Apple Health / Health Connect. */
export async function writeWeightToHealth(weightKg: number, at = new Date()): Promise<{
  ok: boolean;
  detail: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { ok: false, detail: 'Write-back only works in the native app.' };
  }
  const Health = await loadHealthPlugin();
  if (!Health) return { ok: false, detail: 'Health plugin missing' };
  try {
    await Health.saveSample({
      dataType: 'weight',
      value: weightKg,
      unit: 'kilogram',
      startDate: at.toISOString(),
    });
    return { ok: true, detail: 'Weight saved to Apple Health / Health Connect' };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : 'saveSample failed' };
  }
}

/** Pull all mapped types (+ workouts). Logs unsupported brief metrics once. */
export async function pullCommonHealthMetrics(
  days = 7,
  range?: { from: string; to: string },
): Promise<BridgeSample[]> {
  if (!Capacitor.isNativePlatform()) return [];
  for (const m of UNSUPPORTED_HEALTH_METRICS) {
    console.info(`[health] skip unsupported Capgo type: ${m}`);
  }
  const to = range?.to ?? new Date().toISOString();
  const from =
    range?.from ?? new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const keys = Object.keys(TYPE_MAP);
  const out: BridgeSample[] = [];
  for (const key of keys) {
    const rows = await queryAuthorizedQuantitySamples({ identifier: key, from, to });
    out.push(...rows);
  }
  out.push(...(await queryWorkouts({ from, to })));
  return out;
}

export function healthTypeMapKeys(): string[] {
  return Object.keys(TYPE_MAP);
}
