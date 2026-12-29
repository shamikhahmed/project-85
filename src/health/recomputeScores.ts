/**
 * Orchestration: load health + sleep + settings, compute readiness rows, persist dailyScores.
 * All math lives in src/health/scores/*.
 */

import * as repo from '../data/repository';
import type { AppSettings, ISODate, SleepEntry } from '../domain/types';
import { addLocalCalendarDays, localCalendarDay, parseLocalDate, previousISODate, sleepDurationHours } from '../lib/dates';
import { ageFromBirthYear } from '../lib/bodyMetrics';
import type { HealthMetricRecord, HealthProvider } from './types';
import { sourceKey, sourceRank } from './consolidate';
import { dayLoad } from '../domain/readiness';
import {
  computeRecovery,
  computeSleepPerf,
  computeStrain,
  type HrvKind,
  type RecoveryDayInput,
  type RecoveryResult,
} from './scores';

export const DAILY_SCORE_FORMULA_VERSION = 'v1.2';

function hrvKindForProvider(provider: HealthProvider): HrvKind {
  return provider === 'google_health' ? 'rmssd' : 'sdnn';
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Records sorted into local days once: scoring a month asks for each day many times. */
const dayIndex = new WeakMap<HealthMetricRecord[], Map<ISODate, HealthMetricRecord[]>>();
function recordsForDay(records: HealthMetricRecord[], date: ISODate): HealthMetricRecord[] {
  let byDay = dayIndex.get(records);
  if (!byDay) {
    byDay = new Map();
    for (const r of records) {
      if (r.deletedAt) continue;
      const d = localCalendarDay(r.startAt);
      const list = byDay.get(d);
      if (list) list.push(r);
      else byDay.set(d, [r]);
    }
    dayIndex.set(records, byDay);
  }
  return byDay.get(date) ?? [];
}

/** Two apps measuring the same heart: use the best source, never an average of both. */
function bestSource(rows: HealthMetricRecord[]): HealthMetricRecord[] {
  if (rows.length < 2) return rows;
  const best = [...rows].sort((a, b) => sourceRank(a) - sourceRank(b))[0];
  return rows.filter((r) => sourceKey(r) === sourceKey(best));
}

function dailyRhr(records: HealthMetricRecord[], date: ISODate): number | null {
  const rows = bestSource(recordsForDay(records, date).filter((r) => r.metricId === 'resting_heart_rate'));
  return mean(rows.map((r) => r.value));
}

function dailyHrv(
  records: HealthMetricRecord[],
  date: ISODate,
): { value: number; kind: HrvKind } | null {
  const rows = bestSource(recordsForDay(records, date).filter((r) => r.metricId === 'hrv'));
  const avg = mean(rows.map((r) => r.value));
  if (avg == null) return null;
  const provider = rows[0]?.provider ?? 'apple_health';
  return { value: avg, kind: hrvKindForProvider(provider) };
}

export function hrSamplesForDay(
  records: HealthMetricRecord[],
  date: ISODate,
): { at: string; bpm: number }[] {
  // From the sync server: one row holding [minute of the day, bpm] pairs.
  const packed = bestSource(recordsForDay(records, date).filter((r) => r.metricId === 'heart_rate_day' && r.provenanceJson))[0];
  if (packed) {
    try {
      const start = parseLocalDate(date).getTime();
      return (JSON.parse(packed.provenanceJson!) as [number, number][]).map(([m, bpm]) => ({ at: new Date(start + m * 60_000).toISOString(), bpm }));
    } catch {
      /* fall through to single samples */
    }
  }
  return bestSource(recordsForDay(records, date).filter((r) => r.metricId === 'heart_rate' && r.value > 0))
    .map((r) => ({ at: r.startAt, bpm: r.value }));
}

export function asleepMinutesFromSleep(sleep: SleepEntry | undefined): number {
  if (!sleep) return 0;
  if (sleep.asleepMin != null) return sleep.asleepMin;
  const h = sleepDurationHours(sleep.bedtime, sleep.wakeTime);
  if (h == null || h <= 0) return 0;
  return Math.round(h * 60);
}

export type DayComputeBundle = {
  date: ISODate;
  strain: number | null;
  sleepPerf: number | null;
  sleepDetail: ReturnType<typeof computeSleepPerf> | null;
  strainDetail: ReturnType<typeof computeStrain>;
  recovery: RecoveryResult;
  recoveryInput: RecoveryDayInput;
};

export function buildDayComputeOrder(dates: Iterable<ISODate>): ISODate[] {
  const set = new Set<ISODate>();
  for (const d of dates) {
    set.add(d);
    for (let i = 1; i <= 30; i += 1) {
      set.add(addLocalCalendarDays(d, -i));
    }
  }
  return [...set].sort();
}

export function computeDayScoresChronological(input: {
  orderedDates: ISODate[];
  settings: AppSettings;
  healthRecords: HealthMetricRecord[];
  /** Keyed by the morning it ended */
  sleepByDate: Map<ISODate, SleepEntry | undefined>;
  stepsByDate: Map<ISODate, number | null>;
  /** Effort × minutes logged that day, for days without heart rate */
  loadByDate?: Map<ISODate, number>;
}): Map<ISODate, DayComputeBundle> {
  const age = ageFromBirthYear(input.settings.birthYear);
  const baselineNeedMin = (input.settings.sleepNeedBaselineHours ?? 8) * 60;
  const out = new Map<ISODate, DayComputeBundle>();
  const sleepPerfFractionByDate = new Map<ISODate, number>();

  const heart = new Map(input.orderedDates.map((d) => [d, { hrv: dailyHrv(input.healthRecords, d) ?? undefined, rhr: dailyRhr(input.healthRecords, d) ?? undefined }]));

  for (const date of input.orderedDates) {
    const steps = input.stepsByDate.get(date) ?? null;
    const strainDetail = computeStrain({
      age,
      hrMaxOverride: input.settings.hrMaxOverrideBpm,
      hrSamples: hrSamplesForDay(input.healthRecords, date),
      steps,
      sessionLoad: input.loadByDate?.get(date) ?? null,
    });
    const strain = strainDetail.strain;

    const sleep = input.sleepByDate.get(date);
    const tonightMin = asleepMinutesFromSleep(sleep);
    const lastNights: { wakeDay: string; asleepMinutes: number }[] = [];
    const bedWakeLogs: { wakeDay: string; bedtime: string; wake: string }[] = [];
    for (let i = 1; i <= 7; i += 1) {
      const d = addLocalCalendarDays(date, -i);
      const sl = input.sleepByDate.get(d);
      if (sl) {
        const mins = asleepMinutesFromSleep(sl);
        lastNights.push({ wakeDay: d, asleepMinutes: mins });
        bedWakeLogs.push({ wakeDay: d, bedtime: sl.bedtime, wake: sl.wakeTime });
      }
    }

    let sleepDetail: ReturnType<typeof computeSleepPerf> | null = null;
    let sleepPerf: number | null = null;
    if (sleep && tonightMin > 0) {
      sleepDetail = computeSleepPerf({
        baselineNeedMinutes: baselineNeedMin,
        lastNights,
        tonightAsleepMinutes: tonightMin,
        strain: strain ?? 0,
        wakeTargetIso: sleep.wakeTime,
        bedWakeLogs,
      });
      sleepPerf = sleepDetail.performance;
      sleepPerfFractionByDate.set(date, sleepPerf / 100);
    }

    const recoveryInput: RecoveryDayInput = {
      date,
      ...heart.get(date),
      sleepPerf: sleepPerf != null ? sleepPerf / 100 : undefined,
    };

    const history: RecoveryDayInput[] = [];
    for (const priorDate of input.orderedDates) {
      if (priorDate >= date) continue;
      history.push({
        date: priorDate,
        ...heart.get(priorDate),
        sleepPerf: sleepPerfFractionByDate.get(priorDate),
      });
    }

    const recovery = computeRecovery(recoveryInput, history);

    out.set(date, {
      date,
      strain,
      sleepPerf,
      sleepDetail,
      strainDetail,
      recovery,
      recoveryInput,
    });
  }

  return out;
}

export async function recomputeDailyScoresForDates(
  dates: Iterable<ISODate>,
): Promise<number> {
  const touch = [...new Set(dates)];
  if (touch.length === 0) return 0;

  const settings = await repo.getSettings();
  const healthRecords = await repo.listHealthRecords();

  const ordered = buildDayComputeOrder(touch);
  const sleepByDate = new Map<ISODate, SleepEntry | undefined>();
  const stepsByDate = new Map<ISODate, number | null>();
  const loadByDate = new Map<ISODate, number>();

  await Promise.all(ordered.map(async (date) => {
    // Nights are stored under the evening they began; recovery on a day uses the night before it.
    sleepByDate.set(date, await repo.getSleepByDate(previousISODate(date)));
    const steps = await repo.getStepsByDate(date);
    stepsByDate.set(date, steps?.totalSteps ?? null);
    const done = (await repo.getWorkoutsByDate(date)).filter((w) => w.type !== 'walking' && w.type !== 'rest');
    const load = done.length ? dayLoad(done) : null;
    if (load != null) loadByDate.set(date, load);
  }));

  const computed = computeDayScoresChronological({
    orderedDates: ordered,
    settings,
    healthRecords,
    sleepByDate,
    stepsByDate,
    loadByDate,
  });

  let written = 0;
  for (const date of touch) {
    const bundle = computed.get(date);
    if (!bundle) continue;
    const recoveryScore =
      bundle.recovery.status === 'ready' ? bundle.recovery.score : null;
    await repo.upsertDailyScore({
      date,
      recovery: recoveryScore,
      strain: bundle.strain,
      sleepPerf: bundle.sleepPerf,
      formulaVersion: DAILY_SCORE_FORMULA_VERSION,
      inputsJson: JSON.stringify({
        recovery: bundle.recovery,
        strain: bundle.strainDetail,
        sleep: bundle.sleepDetail,
        recoveryInput: bundle.recoveryInput,
      }),
    });
    written += 1;
  }
  return written;
}
