/** Everything the main screens show, worked out once from the logs. Missing stays null. */
import * as repo from '../data/repository';
import { nights, sourceLabel, type Night } from '../health/consolidate';
import { bodyAge, type BodyAgeResult } from '../health/scores/bodyAge';
import type { RecoveryResult } from '../health/scores/recovery';
import { asleepMinutesFromSleep, DAILY_SCORE_FORMULA_VERSION, hrSamplesForDay, recomputeDailyScoresForDates } from '../health/recomputeScores';
import { goToBedBy } from '../health/scores/sleepPerf';
import type { HealthMetricRecord } from '../health/types';
import { LIBRARY_MUSCLE_INDEX } from '../domain/exerciseLibrary';
import { buildExerciseMuscleIndex, groupsForMuscle, muscleRecovery, type MuscleGroup, type MuscleStatus } from '../domain/muscleRecovery';
import type { AppSettings, DailyScoreRow, SleepEntry, WorkoutEntry } from '../domain/types';
import { ageFromBirthYear } from './bodyMetrics';
import { addLocalCalendarDays, previousISODate, toLocalISODate } from './dates';

export interface RangeRow {
  key: 'hrv' | 'rhr' | 'sleep' | 'breathing';
  label: string;
  value: string;
  /** Where today sits: 0–100, with 30–70 the normal range. Null = no normal range yet. */
  at: number | null;
}

export interface Overview {
  today: string;
  score: DailyScoreRow | undefined;
  recovery: RecoveryResult | null;
  recoveryDays: { date: string; score: number | null }[];
  ranges: RangeRow[];
  lastNight: SleepEntry | undefined;
  night: Night | null;
  sleepWeek: { date: string; bedMin: number; wakeMin: number; asleepMin: number }[];
  /** Spread of bed and wake times, minutes */
  rhythm: number | null;
  bedBy: string | null;
  loadTarget: [number, number] | null;
  /** Load came from steps and logged sessions, not heart rate */
  loadFromSteps: boolean;
  /** There is heart rate, but no birth year to read it with */
  needsBirthYear: boolean;
  workouts: WorkoutEntry[];
  /** Today's heart rate: [minute of the day, bpm] */
  heart: [number, number][];
  muscles: MuscleStatus[];
  sets: { id: MuscleGroup; label: string; sets: number }[];
  bodyAge: BodyAgeResult | null;
  bodyAgeBefore: number | null;
  newest: { metric: string; source: string; at: string }[];
}

const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
const sd = (x: number[]) => {
  const m = mean(x)!;
  return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, x.length - 1));
};

const muscleIndex = (() => {
  let map: Map<string, string> | null = null;
  return () => (map ??= new Map([...LIBRARY_MUSCLE_INDEX, ...buildExerciseMuscleIndex()]));
})();

/** Hard sets per muscle: the muscle an exercise is for gets 1, the ones that help get half. Warm-ups never count. */
export function hardSets(workouts: WorkoutEntry[]): Map<MuscleGroup, number> {
  const out = new Map<MuscleGroup, number>();
  const idx = muscleIndex();
  for (const w of workouts)
    for (const ex of w.exercises ?? []) {
      const n = ex.setLogs ? ex.setLogs.filter((s) => s.kind !== 'warmup').length : Math.max(1, ex.sets ?? 1);
      groupsForMuscle(idx.get(ex.name.trim().toLowerCase()) ?? '').forEach((g, i) => out.set(g, (out.get(g) ?? 0) + (i === 0 ? n : n / 2)));
    }
  return out;
}

/** Minutes after 6 pm, so 23:50 and 00:10 sit next to each other. */
const fromSixPm = (iso: string) => {
  const d = new Date(iso);
  return (d.getHours() * 60 + d.getMinutes() - 18 * 60 + 1440) % 1440;
};

export function rhythmOf(nightsIn: { bedtime: string; wakeTime: string }[]): number | null {
  if (nightsIn.length < 4) return null;
  return Math.round((sd(nightsIn.map((n) => fromSixPm(n.bedtime))) + sd(nightsIn.map((n) => fromSixPm(n.wakeTime)))) / 2);
}

/** Load worth aiming for: recovered days can take more. */
export function loadTarget(recovery: number | null): [number, number] | null {
  if (recovery == null) return null;
  return recovery >= 67 ? [12, 15] : recovery >= 34 ? [8, 12] : [4, 8];
}

const CARDIO = new Set(['squash', 'running', 'swimming', 'cardio']);
/** Real minutes only. A session with no time logged stays unknown. */
export const minutesOf = (w: WorkoutEntry): number | null => w.recorded?.minutes ?? w.durationMin ?? null;

async function ageFor(settings: AppSettings, end: string, records: HealthMetricRecord[], sleeps: SleepEntry[], workouts: WorkoutEntry[]): Promise<BodyAgeResult | null> {
  const age = ageFromBirthYear(settings.birthYear);
  if (age == null) return null;
  const from = addLocalCalendarDays(end, -29);
  const inRange = (d: string) => d >= from && d <= end;
  const vals = (metric: string) => records.filter((r) => r.metricId === metric && inRange(toLocalISODate(new Date(r.startAt)))).map((r) => r.value);
  const steps = (await repo.getStepsInRange(from, end)).filter((s) => s.date < toLocalISODate()).map((s) => s.totalSteps);
  const nightsIn = sleeps.filter((s) => inRange(s.date));
  const done = workouts.filter((w) => inRange(w.date) && w.type !== 'rest');
  const weeks = 30 / 7;
  const mins = (ok: (w: WorkoutEntry) => boolean) => (done.length && done.filter(ok).every((w) => minutesOf(w) != null) ? done.filter(ok).reduce((t, w) => t + minutesOf(w)!, 0) / weeks : null);
  const waist = (await repo.getAllBodyMeasurements()).filter((m) => (m.type === 'waist_navel' || m.type === 'waist_natural') && m.date <= end).sort((a, b) => b.date.localeCompare(a.date))[0];
  const cigDays: number[] = [];
  const smoked = await Promise.all(Array.from({ length: 30 }, (_, i) => repo.getCigarettesByDate(addLocalCalendarDays(from, i))));
  for (const c of smoked) if (c.length) cigDays.push(c.reduce((t, x) => t + x.count, 0));
  const vo2 = vals('vo2_max').sort((a, b) => a - b);
  const enough = (x: number[], n: number) => (x.length >= n ? mean(x) : null);
  return bodyAge({
    age,
    sex: settings.biologicalSex === 'male' || settings.biologicalSex === 'female' ? settings.biologicalSex : null,
    vo2: vo2.length ? vo2[Math.floor(vo2.length / 2)] : null,
    restingHr: enough(vals('resting_heart_rate'), 3),
    steps: enough(steps, 7),
    cardioMin: mins((w) => CARDIO.has(w.type)),
    strengthMin: mins((w) => w.type === 'strength'),
    sleepHours: enough(nightsIn.map((n) => asleepMinutesFromSleep(n) / 60).filter((h) => h > 0), 7),
    rhythmMin: nightsIn.length >= 7 ? rhythmOf(nightsIn) : null,
    waistToHeight: waist && settings.heightCm ? waist.valueCm / settings.heightCm : null,
    cigarettes: enough(cigDays, 7),
  });
}

export async function loadOverview(today = toLocalISODate()): Promise<Overview> {
  const settings = await repo.getSettings();
  const from = addLocalCalendarDays(today, -60);
  const dates = Array.from({ length: 61 }, (_, i) => addLocalCalendarDays(from, i));
  // Older days keep their score unless it came from an earlier version of the maths.
  const kept = await Promise.all(dates.slice(-14, -1).map((d) => repo.getDailyScore(d)));
  await recomputeDailyScoresForDates([...dates.slice(-14, -1).filter((_, i) => kept[i]?.formulaVersion !== DAILY_SCORE_FORMULA_VERSION), today]);
  const [records, workouts, scores, sleepsAll] = await Promise.all([
    repo.listHealthRecords(),
    repo.getWorkoutsInRange(from, today),
    Promise.all(dates.slice(-14).map((d) => repo.getDailyScore(d))),
    Promise.all(dates.map((d) => repo.getSleepByDate(d))),
  ]);
  const sleeps = sleepsAll.filter((s): s is SleepEntry => !!s);
  const byDate = new Map(sleeps.map((s) => [s.date, s]));
  const lastNight = byDate.get(previousISODate(today));
  const imported = records.filter((r) => r.provider !== 'manual');
  const night = nights(imported.filter((r) => toLocalISODate(new Date(r.endAt ?? r.startAt)) === today)).at(-1) ?? null;

  const daily = (metric: string) => {
    const m = new Map<string, number>();
    for (const r of imported) if (r.metricId === metric) m.set(toLocalISODate(new Date(r.startAt)), r.value);
    return m;
  };
  const hrv = daily('hrv');
  const rhr = daily('resting_heart_rate');
  const breath = daily('respiratory_rate');
  const hours = new Map(sleeps.map((s) => [addLocalCalendarDays(s.date, 1), asleepMinutesFromSleep(s) / 60]));
  const place = (m: Map<string, number>) => {
    const now = m.get(today);
    const past = [...m].filter(([d]) => d < today && d >= addLocalCalendarDays(today, -30)).map(([, v]) => v);
    if (now == null || past.length < 7) return null;
    const spread = Math.max(sd(past), Math.abs(mean(past)!) * 0.02);
    // One standard deviation either side fills the middle 40% of the bar.
    return Math.round(Math.min(97, Math.max(3, 50 + ((now - mean(past)!) / spread) * 20)));
  };
  const hm = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  const ranges: RangeRow[] = [
    { key: 'hrv' as const, label: 'Heart rate variability', m: hrv, show: (v: number) => `${Math.round(v)} ms` },
    { key: 'rhr' as const, label: 'Resting heart rate', m: rhr, show: (v: number) => `${Math.round(v)} bpm` },
    { key: 'sleep' as const, label: 'Sleep', m: hours, show: hm },
    { key: 'breathing' as const, label: 'Breathing rate', m: breath, show: (v: number) => v.toFixed(1) },
  ].flatMap(({ key, label, m, show }) => (m.get(today) == null ? [] : [{ key, label, value: show(m.get(today)!), at: place(m) }]));

  const score = scores.at(-1);
  let recovery: RecoveryResult | null = null;
  let loadFromSteps = false;
  try {
    const was = score?.inputsJson ? (JSON.parse(score.inputsJson) as { recovery?: RecoveryResult; strain?: { estimatedFromSteps?: boolean } }) : null;
    recovery = was?.recovery ?? null;
    loadFromSteps = !!was?.strain?.estimatedFromSteps;
  } catch {
    recovery = null;
  }

  const week = Array.from({ length: 7 }, (_, i) => addLocalCalendarDays(today, i - 7));
  const last14 = week.map((d) => byDate.get(d)).filter((s): s is SleepEntry => !!s);
  const wake = last14.length ? [...last14].map((s) => fromSixPm(s.wakeTime)).sort((a, b) => a - b)[Math.floor(last14.length / 2)] : null;
  const need = Math.round((settings.sleepNeedBaselineHours ?? 8) * 60);
  let bedBy: string | null = null;
  if (wake != null) {
    const t = new Date(2026, 0, 2, 18, 0);
    t.setMinutes(t.getMinutes() + wake);
    bedBy = goToBedBy(t.toISOString(), need + 15);
  }

  const now = new Date();
  const weekday = (now.getDay() + 6) % 7;
  const monday = addLocalCalendarDays(today, -weekday);
  const muscles = muscleRecovery(workouts, now, muscleIndex());
  const counts = hardSets(workouts.filter((w) => w.date >= monday));

  const newest = new Map<string, HealthMetricRecord>();
  for (const r of imported) {
    const k = r.metricId.startsWith('sleep') ? 'sleep' : r.metricId === 'heart_rate_day' ? 'heart_rate' : r.metricId;
    const cur = newest.get(k);
    if (!cur || r.startAt > cur.startAt) newest.set(k, r);
  }

  const current = await ageFor(settings, today, records, sleeps, workouts);
  const before = await ageFor(settings, addLocalCalendarDays(today, -30), records, sleeps, workouts);
  return {
    today,
    score,
    recovery,
    recoveryDays: dates.slice(-14).map((d, i) => ({ date: d, score: scores[i]?.recovery ?? null })),
    ranges,
    lastNight,
    night,
    sleepWeek: last14.map((s) => ({ date: s.date, bedMin: fromSixPm(s.bedtime), wakeMin: fromSixPm(s.wakeTime), asleepMin: asleepMinutesFromSleep(s) })),
    rhythm: rhythmOf(last14),
    bedBy,
    loadTarget: loadTarget(score?.recovery ?? null),
    loadFromSteps,
    needsBirthYear: settings.birthYear == null,
    workouts,
    heart: hrSamplesForDay(imported, today).map((h) => {
      const d = new Date(h.at);
      return [d.getHours() * 60 + d.getMinutes(), h.bpm];
    }),
    muscles,
    sets: muscles.map((m) => ({ id: m.id, label: m.label, sets: Math.round((counts.get(m.id) ?? 0) * 2) / 2 })),
    bodyAge: current,
    bodyAgeBefore: before?.bodyAge ?? null,
    newest: [...newest].map(([metric, r]) => ({ metric, source: sourceLabel(r), at: r.endAt && r.metricId.startsWith('sleep') ? r.endAt : r.ingestedAt })),
  };
}
