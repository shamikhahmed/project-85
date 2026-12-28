import { createDefaultSettings, SEED_FOOD_LIBRARY } from '../domain/defaults';
import type {
  AppSettings,
  BackupPayload,
  BodyMeasurement,
  BodyMeasurementType,
  CigaretteEntry,
  DailyNotes,
  DailyScoreRow,
  DayAggregate,
  DayScore,
  ExerciseSwapLog,
  JournalTagRow,
  LabPanel,
  FoodEntry,
  FoodLibraryItem,
  JournalEntry,
  MeasurementCondition,
  MetricSource,
  MotivationItem,
  MotivationKind,
  PersonalLetter,
  PhotoPose,
  ProgressPhoto,
  RecordedInfo,
  SleepEntry,
  StepEntry,
  WaterEntry,
  WeightEntry,
  WorkoutEntry,
  WorkoutExercise,
} from '../domain/types';
import type { ActiveSwapMap, SwapReason } from '../domain/exerciseSwap';
import { swapsForDate } from '../domain/exerciseSwap';
import { toLocalISODate } from '../lib/dates';
import { withPlanTargets } from '../domain/plan';
import { buildDayAggregate } from '../lib/aggregates';
import { eachISODate } from '../lib/dates';
import { mergeRowsKeepNewer, rowTimestamp, validateBackupPayload } from './backup';
import { db, newId } from './db';
import { sameActivity, type MergedActivity } from '../health/consolidate';
import { CUSTOM_NOTE_PREFIX, mergeExercise, PLAN_NOTE_PREFIX } from '../lib/trainingLog';

export { backupToCsv, validateBackupPayload } from './backup';

let initPromise: Promise<void> | null = null;

export async function ensureInitialized(): Promise<AppSettings> {
  if (!initPromise) {
    initPromise = (async () => {
      const existing = await db.settings.get('settings');
      if (!existing) {
        await db.settings.put(createDefaultSettings());
      } else {
        await db.settings.put(migrateSettings(existing));
      }
      await ensureSeedFoodLibrary();
      await dedupeFoodLibraryByName();
    })();
  }
  await initPromise;
  const settings = await db.settings.get('settings');
  if (!settings) throw new Error('Settings missing after init');
  return withPlanTargets(migrateSettings(settings), toLocalISODate());
}

/** One-time move to the Project New Me plan (3 Nov 2026, 96 kg, 240 g protein, day-specific kcal). */
export function applyPlanV2(raw: AppSettings): AppSettings {
  if ((raw.planVersion ?? 0) >= 2) return raw;
  return {
    ...raw,
    startDate: '2026-11-03',
    deadline: '2027-01-15',
    startingWeightKg: 96,
    targetWeightKg: 85,
    calorieTarget: 2150,
    proteinTargetG: 240,
    carbsTargetG: 151,
    fatTargetG: 65,
    sleepTargetHours: 7,
    stepsTarget: Math.max(raw.stepsTarget ?? 10000, 10000),
    dayTypeCalories: true,
    planVersion: 2,
  };
}

/** One-time move to the 90 kg birthday target (28 Dec 2026). A target he set himself stays. */
export function applyPlanV3(raw: AppSettings): AppSettings {
  if ((raw.planVersion ?? 0) >= 3) return raw;
  return { ...raw, targetWeightKg: raw.targetWeightKg === 85 ? 90 : raw.targetWeightKg, planVersion: 3 };
}

function migrateSettings(input: AppSettings): AppSettings {
  const raw = applyPlanV3(applyPlanV2(input));
  const defaults = createDefaultSettings(raw.createdAt);
  return {
    ...defaults,
    ...raw,
    focusMode: raw.focusMode ?? defaults.focusMode,
    shoulderCaution: raw.shoulderCaution ?? defaults.shoulderCaution,
    avoidChai: raw.avoidChai ?? defaults.avoidChai,
    personalRewards: raw.personalRewards ?? [],
    lengthUnit: raw.lengthUnit ?? defaults.lengthUnit,
    heightCm: raw.heightCm ?? defaults.heightCm,
    biologicalSex: raw.biologicalSex ?? defaults.biologicalSex,
    birthYear: raw.birthYear ?? defaults.birthYear,
    motivationalTone: raw.motivationalTone ?? defaults.motivationalTone,
    showDailyEncouragement:
      raw.showDailyEncouragement ?? defaults.showDailyEncouragement,
    measurementRemindersEnabled:
      raw.measurementRemindersEnabled ?? defaults.measurementRemindersEnabled,
    scoreWeights: { ...defaults.scoreWeights, ...raw.scoreWeights },
    autoSyncHealth: raw.autoSyncHealth ?? defaults.autoSyncHealth,
    lastAutoSyncAt: raw.lastAutoSyncAt ?? defaults.lastAutoSyncAt,
    offerHealthWriteBack: raw.offerHealthWriteBack ?? defaults.offerHealthWriteBack,
    hrMaxOverrideBpm: raw.hrMaxOverrideBpm ?? defaults.hrMaxOverrideBpm ?? null,
    sleepNeedBaselineHours:
      raw.sleepNeedBaselineHours ?? defaults.sleepNeedBaselineHours ?? 8,
  };
}

/** Insert any seed foods missing by name so existing installs pick up library updates. */
export async function ensureSeedFoodLibrary(): Promise<number> {
  const now = new Date().toISOString();
  const existing = await db.foodLibrary.toArray();
  const names = new Set(existing.map((i) => i.name.toLowerCase()));
  const missing = SEED_FOOD_LIBRARY.filter((item) => !names.has(item.name.toLowerCase()));
  if (missing.length === 0) return 0;
  await db.foodLibrary.bulkAdd(
    missing.map((item) => ({
      id: newId('lib'),
      ...item,
      useCount: 0,
      updatedAt: now,
    })),
  );
  return missing.length;
}

/**
 * Keep one template per name (case-insensitive). Prefers higher useCount, then newer updatedAt.
 * Does not touch logged food entries — only collapses duplicate library templates.
 */
export async function dedupeFoodLibraryByName(): Promise<number> {
  const all = await db.foodLibrary.toArray();
  const byName = new Map<string, FoodLibraryItem[]>();
  for (const item of all) {
    const key = item.name.trim().toLowerCase();
    const list = byName.get(key) ?? [];
    list.push(item);
    byName.set(key, list);
  }
  const toDelete: string[] = [];
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => {
      if (b.useCount !== a.useCount) return b.useCount - a.useCount;
      return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    });
    for (const loser of group.slice(1)) toDelete.push(loser.id);
  }
  if (toDelete.length === 0) return 0;
  await db.foodLibrary.bulkDelete(toDelete);
  return toDelete.length;
}

export async function getSettings(): Promise<AppSettings> {
  return ensureInitialized();
}

export async function updateSettings(
  patch: Partial<Omit<AppSettings, 'id'>>,
): Promise<AppSettings> {
  const current = await getSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
    id: 'settings',
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put(next);
  return next;
}

/* ---------------- Weight ---------------- */

export async function upsertPrimaryWeight(
  entry: Omit<WeightEntry, 'id' | 'createdAt' | 'updatedAt' | 'isPrimaryMorning'> & {
    id?: string;
  },
): Promise<WeightEntry> {
  const now = new Date().toISOString();
  return db.transaction('rw', db.weights, async () => {
    const dayWeights = await db.weights.where('date').equals(entry.date).toArray();
    for (const w of dayWeights) {
      if (w.isPrimaryMorning && w.id !== entry.id) {
        await db.weights.update(w.id, { isPrimaryMorning: false, updatedAt: now });
      }
    }

    if (entry.id) {
      const prev = await db.weights.get(entry.id);
      const next: WeightEntry = {
        ...(prev as WeightEntry),
        ...entry,
        id: entry.id,
        isPrimaryMorning: true,
        source: entry.source ?? 'manual',
        updatedAt: now,
        createdAt: prev?.createdAt ?? now,
      };
      await db.weights.put(next);
      return next;
    }

    const next: WeightEntry = {
      id: newId('wt'),
      date: entry.date,
      weightKg: entry.weightKg,
      waistCm: entry.waistCm,
      notes: entry.notes,
      isEstimate: entry.isEstimate,
      isPrimaryMorning: true,
      source: entry.source ?? 'manual',
      enteredLate: entry.enteredLate,
      createdAt: now,
      updatedAt: now,
    };
    await db.weights.add(next);
    return next;
  });
}

export async function deleteWeight(id: string): Promise<void> {
  await db.weights.delete(id);
}

export async function getWeightsByDate(date: string): Promise<WeightEntry[]> {
  return db.weights.where('date').equals(date).toArray();
}

export async function getAllWeights(): Promise<WeightEntry[]> {
  return db.weights.orderBy('date').toArray();
}

/* ---------------- Food ---------------- */

export async function addFood(
  entry: Omit<FoodEntry, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<FoodEntry> {
  const now = new Date().toISOString();
  const next: FoodEntry = { ...entry, id: newId('food'), createdAt: now, updatedAt: now };
  await db.foods.add(next);
  if (entry.libraryItemId) {
    const lib = await db.foodLibrary.get(entry.libraryItemId);
    if (lib) {
      await db.foodLibrary.update(lib.id, {
        useCount: lib.useCount + 1,
        updatedAt: now,
      });
    }
  }
  return next;
}

export async function updateFood(
  id: string,
  patch: Partial<FoodEntry>,
): Promise<FoodEntry> {
  const prev = await db.foods.get(id);
  if (!prev) throw new Error('Food not found');
  const next = { ...prev, ...patch, id, updatedAt: new Date().toISOString() };
  await db.foods.put(next);
  return next;
}

export async function deleteFood(id: string): Promise<void> {
  await db.foods.delete(id);
}

export async function getFoodsByDate(date: string): Promise<FoodEntry[]> {
  return db.foods.where('date').equals(date).toArray();
}

export async function setFoodFavourite(id: string, favourite: boolean): Promise<void> {
  await db.foodLibrary.update(id, { favourite, updatedAt: new Date().toISOString() });
}

export async function getFoodLibrary(): Promise<FoodLibraryItem[]> {
  return db.foodLibrary.orderBy('useCount').reverse().toArray();
}

export async function saveFoodToLibrary(
  item: Omit<FoodLibraryItem, 'id' | 'useCount' | 'updatedAt'>,
): Promise<FoodLibraryItem> {
  const next: FoodLibraryItem = {
    ...item,
    id: newId('lib'),
    useCount: 0,
    updatedAt: new Date().toISOString(),
  };
  await db.foodLibrary.add(next);
  return next;
}

export async function updateFoodLibraryItem(
  id: string,
  patch: Partial<Omit<FoodLibraryItem, 'id' | 'useCount'>>,
): Promise<FoodLibraryItem> {
  const prev = await db.foodLibrary.get(id);
  if (!prev) throw new Error('Library item not found');
  const next: FoodLibraryItem = {
    ...prev,
    ...patch,
    id,
    useCount: prev.useCount,
    updatedAt: new Date().toISOString(),
  };
  await db.foodLibrary.put(next);
  return next;
}

export async function deleteFoodLibraryItem(id: string): Promise<void> {
  await db.foodLibrary.delete(id);
}

export async function duplicateFoodLibraryItem(id: string): Promise<FoodLibraryItem> {
  const prev = await db.foodLibrary.get(id);
  if (!prev) throw new Error('Library item not found');
  return saveFoodToLibrary({
    name: `${prev.name} (copy)`,
    defaultPortion: prev.defaultPortion,
    calories: prev.calories,
    proteinG: prev.proteinG,
    carbsG: prev.carbsG,
    fatG: prev.fatG,
    fibreG: prev.fibreG,
    confidence: prev.confidence,
    category: prev.category,
  });
}

/* ---------------- Steps (REPLACE TOTAL rule) ---------------- */

/**
 * Documented rule: setStepsForDate REPLACES the day's total.
 * It does not add to previous value. Pass the absolute total from the pedometer/watch.
 * Transactional: collapses any duplicate date rows so aggregates never sum steps.
 */
export async function setStepsForDate(
  date: string,
  totalSteps: number,
  note?: string,
): Promise<StepEntry> {
  const now = new Date().toISOString();
  return db.transaction('rw', db.steps, async () => {
    const existing = await db.steps.where('date').equals(date).toArray();
    if (existing.length > 0) {
      const keep = [...existing].sort((a, b) =>
        (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt),
      )[0]!;
      const drop = existing.filter((r) => r.id !== keep.id);
      if (drop.length) await db.steps.bulkDelete(drop.map((r) => r.id));
      const next: StepEntry = {
        ...keep,
        totalSteps,
        note,
        source: 'manual',
        updatedAt: now,
      };
      await db.steps.put(next);
      return next;
    }
    const next: StepEntry = {
      id: newId('steps'),
      date,
      totalSteps,
      source: 'manual',
      note,
      createdAt: now,
      updatedAt: now,
    };
    await db.steps.add(next);
    return next;
  });
}

/** Prefer newest REPLACE-total row when duplicates exist for one date. */
export function pickLatestStepEntry(rows: StepEntry[]): StepEntry | undefined {
  if (rows.length === 0) return undefined;
  return [...rows].sort((a, b) =>
    (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt),
  )[0];
}

export async function getStepsByDate(date: string): Promise<StepEntry | undefined> {
  const rows = await db.steps.where('date').equals(date).toArray();
  return pickLatestStepEntry(rows);
}

export async function getStepsInRange(start: string, end: string): Promise<StepEntry[]> {
  return db.steps.where('date').between(start, end, true, true).toArray();
}

/* ---------------- Water ---------------- */

export async function addWater(
  date: string,
  amountMl: number,
  source: MetricSource = 'manual',
): Promise<WaterEntry> {
  const entry: WaterEntry = {
    id: newId('h2o'),
    date,
    amountMl,
    source,
    createdAt: new Date().toISOString(),
  };
  await db.water.add(entry);
  return entry;
}

/**
 * Replace the single health-sourced water row for a day.
 * If any manual (or untagged) water exists, skip — manual wins.
 */
export async function applyHealthWaterIfAllowed(
  date: string,
  amountMl: number,
  source: MetricSource,
): Promise<'applied' | 'skipped_manual'> {
  const rows = await db.water.where('date').equals(date).toArray();
  const hasManual = rows.some((r) => r.source === 'manual' || r.source == null);
  if (hasManual) return 'skipped_manual';
  const healthRows = rows.filter(
    (r) => r.source === 'apple_health' || r.source === 'google_health',
  );
  const now = new Date().toISOString();
  return db.transaction('rw', db.water, async (): Promise<'applied' | 'skipped_manual'> => {
    if (healthRows.length) {
      const keep = healthRows[0]!;
      const drop = healthRows.slice(1);
      if (drop.length) await db.water.bulkDelete(drop.map((r) => r.id));
      await db.water.put({ ...keep, amountMl, source, createdAt: keep.createdAt });
      return 'applied';
    }
    await db.water.add({
      id: newId('h2o'),
      date,
      amountMl,
      source,
      createdAt: now,
    });
    return 'applied';
  });
}

export async function undoLastWater(date: string): Promise<WaterEntry | null> {
  const entries = await db.water.where('date').equals(date).sortBy('createdAt');
  const last = entries.at(-1);
  if (!last) return null;
  await db.water.delete(last.id);
  return last;
}

export async function deleteWater(id: string): Promise<void> {
  await db.water.delete(id);
}

export async function getWaterByDate(date: string): Promise<WaterEntry[]> {
  return db.water.where('date').equals(date).sortBy('createdAt');
}

/* ---------------- Workout / Sleep / Cigarettes / Notes ---------------- */

export async function upsertWorkout(
  entry: Omit<WorkoutEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<WorkoutEntry> {
  const now = new Date().toISOString();
  if (entry.id) {
    const prev = await db.workouts.get(entry.id);
    const next = { ...(prev as WorkoutEntry), ...entry, id: entry.id, updatedAt: now };
    await db.workouts.put(next);
    return next;
  }
  const next: WorkoutEntry = {
    id: newId('wo'),
    date: entry.date,
    type: entry.type,
    durationMin: entry.durationMin,
    perceivedEffort: entry.perceivedEffort,
    exercises: entry.exercises,
    ...(entry.squash ? { squash: entry.squash } : {}),
    ...(entry.startedAt ? { startedAt: entry.startedAt } : {}),
    ...(entry.endedAt ? { endedAt: entry.endedAt } : {}),
    notes: entry.notes,
    createdAt: now,
    updatedAt: now,
  };
  await db.workouts.add(next);
  return next;
}

export async function getWorkoutsInRange(start: string, end: string): Promise<WorkoutEntry[]> {
  return db.workouts.where('date').between(start, end, true, true).toArray();
}

/**
 * Log one exercise's top set into the plan session for that date ("Plan: Push" etc.).
 * Creates the strength workout on first log; replaces the same exercise if logged again.
 */
export async function logPlanExercise(
  date: string,
  sessionLabel: string,
  exercise: WorkoutExercise,
): Promise<WorkoutEntry> {
  const note = `${PLAN_NOTE_PREFIX}${sessionLabel}`;
  const sameDay = await db.workouts.where('date').equals(date).toArray();
  const existing = sameDay.find((w) => w.notes === note);
  return upsertWorkout({
    id: existing?.id,
    date,
    type: 'strength',
    notes: note,
    exercises: mergeExercise(existing?.exercises, exercise),
  });
}

/**
 * Log one exercise of a muscle-builder session ("Custom: Chest + Biceps").
 * Same rules as plan sessions: one workout per title per day, same exercise replaced.
 */
export async function logCustomExercise(
  date: string,
  title: string,
  exercise: WorkoutExercise,
): Promise<WorkoutEntry> {
  const note = `${CUSTOM_NOTE_PREFIX}${title}`;
  const sameDay = await db.workouts.where('date').equals(date).toArray();
  const existing = sameDay.find((w) => w.notes === note);
  return upsertWorkout({
    id: existing?.id,
    date,
    type: 'strength',
    notes: note,
    exercises: mergeExercise(existing?.exercises, exercise),
  });
}

/** Mark a guided quick session as finished: keeps anything logged in it and records the time taken. */
export async function finishCustomSession(
  date: string,
  title: string,
  type: 'strength' | 'other',
  durationMin: number,
): Promise<WorkoutEntry> {
  const note = `${CUSTOM_NOTE_PREFIX}${title}`;
  const sameDay = await db.workouts.where('date').equals(date).toArray();
  const existing = sameDay.find((w) => w.notes === note);
  return upsertWorkout({ id: existing?.id, date, type, notes: note, durationMin });
}

/** Put a deleted workout back exactly as it was (undo). */
export async function restoreWorkout(entry: WorkoutEntry): Promise<void> {
  await db.workouts.put(entry);
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.workouts.delete(id);
}

/* ---------------- Exercise swaps (today-only active + history log) ---------------- */

export async function getActiveSwaps(today = toLocalISODate()): Promise<ActiveSwapMap> {
  const settings = await getSettings();
  return swapsForDate(settings.todayExerciseSwaps, today);
}

export async function setExerciseSwap(opts: {
  date: string;
  dayKey: string;
  code: string;
  planName: string;
  swappedName: string;
  reason: SwapReason;
}): Promise<ActiveSwapMap> {
  const settings = await getSettings();
  const map = swapsForDate(settings.todayExerciseSwaps, opts.date);
  const key = `${opts.dayKey}:${opts.code}`;
  map[key] = { name: opts.swappedName, reason: opts.reason };
  await updateSettings({
    todayExerciseSwaps: { date: opts.date, map },
  });
  const log: ExerciseSwapLog = {
    id: newId('swap'),
    date: opts.date,
    dayKey: opts.dayKey,
    code: opts.code,
    planName: opts.planName,
    swappedName: opts.swappedName,
    reason: opts.reason,
    createdAt: new Date().toISOString(),
  };
  await db.exerciseSwaps.add(log);
  return map;
}

export async function clearExerciseSwap(
  date: string,
  dayKey: string,
  code: string,
): Promise<ActiveSwapMap> {
  const settings = await getSettings();
  const map = swapsForDate(settings.todayExerciseSwaps, date);
  delete map[`${dayKey}:${code}`];
  await updateSettings({
    todayExerciseSwaps: { date, map },
  });
  return map;
}

export async function getExerciseSwapLogs(): Promise<ExerciseSwapLog[]> {
  // createdAt is not an index, so sort here (orderBy on it throws a SchemaError).
  const rows = await db.exerciseSwaps.toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** REPLACE steps from health only when the day is empty or already health-sourced (manual wins). */
export async function applyHealthStepsIfAllowed(
  date: string,
  totalSteps: number,
  source: MetricSource,
): Promise<'applied' | 'skipped_manual'> {
  const existing = await getStepsByDate(date);
  if (existing && existing.source === 'manual') return 'skipped_manual';
  const now = new Date().toISOString();
  return db.transaction('rw', db.steps, async () => {
    const rows = await db.steps.where('date').equals(date).toArray();
    if (rows.length > 0) {
      const keep = [...rows].sort((a, b) =>
        (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt),
      )[0]!;
      if (keep.source === 'manual') return 'skipped_manual';
      const drop = rows.filter((r) => r.id !== keep.id);
      if (drop.length) await db.steps.bulkDelete(drop.map((r) => r.id));
      await db.steps.put({
        ...keep,
        totalSteps,
        source,
        updatedAt: now,
      });
      return 'applied';
    }
    await db.steps.add({
      id: newId('steps'),
      date,
      totalSteps,
      source,
      createdAt: now,
      updatedAt: now,
    });
    return 'applied';
  });
}

/** Import morning weight from health when no primary manual weigh-in exists for that date. */
export async function applyHealthWeightIfAllowed(
  date: string,
  weightKg: number,
  source: MetricSource,
): Promise<'applied' | 'skipped_manual'> {
  const existing = await db.weights.where('date').equals(date).toArray();
  const primary = existing.find((w) => w.isPrimaryMorning);
  // Untagged primary rows (pre-v0.11) are treated as manual — never overwrite.
  if (primary && (primary.source === 'manual' || primary.source == null)) {
    return 'skipped_manual';
  }
  const now = new Date().toISOString();
  if (primary && (primary.source === 'apple_health' || primary.source === 'google_health')) {
    await db.weights.put({
      ...primary,
      weightKg,
      source,
      updatedAt: now,
    });
    return 'applied';
  }
  await db.weights.add({
    id: newId('wt'),
    date,
    weightKg,
    isEstimate: false,
    isPrimaryMorning: true,
    source,
    createdAt: now,
    updatedAt: now,
  });
  return 'applied';
}

export async function applyHealthSleepIfAllowed(
  date: string,
  bedtime: string,
  wakeTime: string,
  source: MetricSource,
  measured: Pick<SleepEntry, 'asleepMin' | 'stages' | 'segments'> = {},
): Promise<'applied' | 'skipped_manual'> {
  const existing = await getSleepByDate(date);
  if (existing && (existing.source === 'manual' || existing.source == null)) {
    return 'skipped_manual';
  }
  await upsertSleep({
    id: existing?.id,
    date,
    bedtime,
    wakeTime,
    source,
    ...measured,
    notes: existing?.notes,
    quality: existing?.quality,
  });
  return 'applied';
}

/**
 * Attach recorded workouts to a day. Rebuilds the day's imported entries every time, so a second
 * app arriving later joins the same workout instead of adding another one.
 */
export async function applyRecordedWorkouts(
  date: string,
  recorded: MergedActivity[],
  matches: (logged: WorkoutEntry, rec: MergedActivity) => boolean,
): Promise<number> {
  return db.transaction('rw', db.workouts, async () => {
    const all = await db.workouts.where('date').equals(date).toArray();
    const typed = all.filter((w) => !w.imported);
    const imported = all.filter((w) => w.imported);
    const now = new Date().toISOString();
    const taken = new Set<string>();
    const info = (r: MergedActivity): RecordedInfo => ({
      startAt: r.startAt, endAt: r.endAt, minutes: r.minutes, kcal: r.kcal, avgHr: r.avgHr, maxHr: r.maxHr, distanceM: r.distanceM, sources: r.sources,
    });
    const left: MergedActivity[] = [];
    for (const r of recorded) {
      const hit = typed
        .filter((w) => !taken.has(w.id) && w.type !== 'rest' && matches(w, r))
        // A clock match beats the same kind of workout, which beats a vague one.
        .sort((a, b) => Number(!!b.startedAt) - Number(!!a.startedAt) || Number(b.type === r.type) - Number(a.type === r.type) || Math.abs((a.durationMin ?? 60) - r.minutes) - Math.abs((b.durationMin ?? 60) - r.minutes))[0];
      if (!hit) {
        left.push(r);
        continue;
      }
      taken.add(hit.id);
      const next = info(r);
      if (JSON.stringify(hit.recorded) !== JSON.stringify(next)) await db.workouts.put({ ...hit, recorded: next, updatedAt: hit.updatedAt });
    }
    const keep = new Set<string>();
    for (const r of left) {
      // Same workout as an entry imported before: keep its id and anything added by hand (effort).
      const prev = imported.find((w) => !keep.has(w.id) && w.recorded && sameActivity(w.recorded, r));
      const id = prev?.id ?? newId('wo');
      keep.add(id);
      await db.workouts.put({
        ...prev,
        id,
        date,
        type: r.type,
        durationMin: r.minutes,
        notes: prev?.notes ?? r.name,
        startedAt: r.startAt,
        endedAt: r.endAt,
        recorded: info(r),
        imported: true,
        createdAt: prev?.createdAt ?? now,
        updatedAt: prev?.updatedAt ?? now,
      });
    }
    await db.workouts.bulkDelete(imported.filter((w) => !keep.has(w.id)).map((w) => w.id));
    return recorded.length;
  });
}

export async function getWorkoutsByDate(date: string): Promise<WorkoutEntry[]> {
  return db.workouts.where('date').equals(date).toArray();
}

export async function upsertSleep(
  entry: Omit<SleepEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<SleepEntry> {
  const now = new Date().toISOString();
  const existing = entry.id
    ? await db.sleep.get(entry.id)
    : await db.sleep.where('date').equals(entry.date).first();
  if (existing) {
    const next = { ...existing, ...entry, id: existing.id, updatedAt: now };
    // Typed over a measured night: the measured minutes no longer describe it.
    if (entry.asleepMin == null && (entry.bedtime !== existing.bedtime || entry.wakeTime !== existing.wakeTime)) {
      delete next.asleepMin;
      delete next.stages;
      delete next.segments;
    }
    await db.sleep.put(next);
    return next;
  }
  const next: SleepEntry = {
    id: newId('sleep'),
    date: entry.date,
    bedtime: entry.bedtime,
    wakeTime: entry.wakeTime,
    quality: entry.quality,
    notes: entry.notes,
    source: entry.source,
    ...(entry.asleepMin != null ? { asleepMin: entry.asleepMin } : {}),
    ...(entry.stages ? { stages: entry.stages } : {}),
    ...(entry.segments ? { segments: entry.segments } : {}),
    createdAt: now,
    updatedAt: now,
  };
  await db.sleep.add(next);
  return next;
}

export async function getSleepByDate(date: string): Promise<SleepEntry | undefined> {
  return db.sleep.where('date').equals(date).first();
}

export async function addCigarette(
  entry: Omit<CigaretteEntry, 'id' | 'createdAt'>,
): Promise<CigaretteEntry> {
  const next: CigaretteEntry = {
    ...entry,
    id: newId('cig'),
    createdAt: new Date().toISOString(),
  };
  await db.cigarettes.add(next);
  return next;
}

/** Explicit zero-cigarette day marker */
export async function logZeroCigarettes(date: string): Promise<CigaretteEntry> {
  const existing = await db.cigarettes.where('date').equals(date).toArray();
  if (existing.length === 1 && existing[0].count === 0) return existing[0];
  for (const e of existing) await db.cigarettes.delete(e.id);
  return addCigarette({ date, count: 0, substance: 'tobacco' });
}

export async function deleteCigarette(id: string): Promise<void> {
  await db.cigarettes.delete(id);
}

export async function getCigarettesByDate(date: string): Promise<CigaretteEntry[]> {
  return db.cigarettes.where('date').equals(date).toArray();
}

export async function upsertNotes(
  date: string,
  patch: Partial<Omit<DailyNotes, 'id' | 'date' | 'createdAt'>>,
): Promise<DailyNotes> {
  const now = new Date().toISOString();
  const existing = await db.notes.where('date').equals(date).first();
  if (existing) {
    const next = { ...existing, ...patch, updatedAt: now };
    await db.notes.put(next);
    return next;
  }
  const next: DailyNotes = {
    id: newId('notes'),
    date,
    ...patch,
    createdAt: now,
    updatedAt: now,
  };
  await db.notes.add(next);
  return next;
}

export async function getNotesByDate(date: string): Promise<DailyNotes | undefined> {
  return db.notes.where('date').equals(date).first();
}

export async function saveDayScore(score: DayScore): Promise<void> {
  await db.scores.put(score);
}

export async function getScoreByDate(date: string): Promise<DayScore | undefined> {
  return db.scores.where('date').equals(date).first();
}

/* ---------------- Lab panels & readiness scores ---------------- */

export async function upsertLabPanel(
  panel: Omit<LabPanel, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<LabPanel> {
  const now = new Date().toISOString();
  const id = panel.id ?? newId('lab');
  const prev = panel.id ? await db.labPanels.get(panel.id) : undefined;
  const next: LabPanel = {
    ...panel,
    id,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  await db.labPanels.put(next);
  return next;
}

export async function listLabPanels(): Promise<LabPanel[]> {
  return db.labPanels.orderBy('date').reverse().toArray();
}

export async function upsertDailyScore(
  row: Omit<DailyScoreRow, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<DailyScoreRow> {
  const now = new Date().toISOString();
  const existing = await db.dailyScores.where('date').equals(row.date).first();
  const id = row.id ?? existing?.id ?? newId('dscore');
  const next: DailyScoreRow = {
    ...row,
    id,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.dailyScores.put(next);
  return next;
}

export async function getDailyScore(date: string): Promise<DailyScoreRow | undefined> {
  return db.dailyScores.where('date').equals(date).first();
}

export async function upsertJournalTags(
  row: Omit<JournalTagRow, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<JournalTagRow> {
  const now = new Date().toISOString();
  const existing = await db.journalTags.where('date').equals(row.date).first();
  const id = row.id ?? existing?.id ?? newId('jtag');
  const next: JournalTagRow = {
    ...row,
    id,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.journalTags.put(next);
  return next;
}

export async function getJournalTags(date: string): Promise<JournalTagRow | undefined> {
  return db.journalTags.where('date').equals(date).first();
}

export async function listJournalTagsInRange(
  start: string,
  end: string,
): Promise<JournalTagRow[]> {
  return db.journalTags.where('date').between(start, end, true, true).toArray();
}

/* ---------------- Backup / Export ---------------- */

export async function createBackup(): Promise<BackupPayload> {
  const settings = await ensureInitialized();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    weights: await db.weights.toArray(),
    foods: await db.foods.toArray(),
    foodLibrary: await db.foodLibrary.toArray(),
    steps: await db.steps.toArray(),
    water: await db.water.toArray(),
    workouts: await db.workouts.toArray(),
    sleep: await db.sleep.toArray(),
    cigarettes: await db.cigarettes.toArray(),
    notes: await db.notes.toArray(),
    scores: await db.scores.toArray(),
    xp: await db.xp.toArray(),
    achievements: await db.achievements.toArray(),
    bodyMeasurements: await db.bodyMeasurements.toArray(),
    motivationItems: await db.motivationItems.toArray(),
    personalLetters: await db.personalLetters.toArray(),
    journalEntries: await db.journalEntries.toArray(),
    progressPhotos: await db.progressPhotos.toArray(),
    healthRecords: await db.healthRecords.toArray(),
    healthConnections: await db.healthConnections.toArray(),
    exerciseSwaps: await db.exerciseSwaps.toArray(),
    labPanels: await db.labPanels.toArray(),
    dailyScores: await db.dailyScores.toArray(),
    journalTags: await db.journalTags.toArray(),
  };
}

export type RestoreMode = 'merge_keep_newer' | 'replace';

export interface RestoreResult {
  mode: RestoreMode;
  keptLocalNewer: number;
  imported: number;
  unchanged: number;
}

/**
 * Merge backup into local DB without silently discarding newer local records.
 * Same id: keep whichever has the later updatedAt/createdAt.
 * Local-only ids are always preserved. Backup-only ids are added.
 */
async function mergeTableKeepNewer<T extends { id: string }>(
  table: { toArray: () => Promise<T[]>; clear: () => Promise<unknown>; bulkPut: (rows: T[]) => Promise<unknown> },
  backupRows: T[],
): Promise<{ keptLocalNewer: number; imported: number; unchanged: number }> {
  const local = await table.toArray();
  const { rows, keptLocalNewer, imported, unchanged } = mergeRowsKeepNewer(local, backupRows);
  await table.clear();
  if (rows.length) await table.bulkPut(rows);
  return { keptLocalNewer, imported, unchanged };
}

export async function restoreBackup(
  payload: unknown,
  options: { mode?: RestoreMode } = {},
): Promise<RestoreResult> {
  const mode: RestoreMode = options.mode ?? 'merge_keep_newer';
  const data = validateBackupPayload(payload);

  let keptLocalNewer = 0;
  let imported = 0;
  let unchanged = 0;

  await db.transaction(
    'rw',
    [
      db.settings,
      db.weights,
      db.foods,
      db.foodLibrary,
      db.steps,
      db.water,
      db.workouts,
      db.sleep,
      db.cigarettes,
      db.notes,
      db.scores,
      db.xp,
      db.achievements,
      db.bodyMeasurements,
      db.motivationItems,
      db.personalLetters,
      db.journalEntries,
      db.progressPhotos,
      db.healthRecords,
      db.healthConnections,
      db.exerciseSwaps,
      db.labPanels,
      db.dailyScores,
      db.journalTags,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.settings.clear(),
          db.weights.clear(),
          db.foods.clear(),
          db.foodLibrary.clear(),
          db.steps.clear(),
          db.water.clear(),
          db.workouts.clear(),
          db.sleep.clear(),
          db.cigarettes.clear(),
          db.notes.clear(),
          db.scores.clear(),
          db.xp.clear(),
          db.achievements.clear(),
          db.bodyMeasurements.clear(),
          db.motivationItems.clear(),
          db.personalLetters.clear(),
          db.journalEntries.clear(),
          db.progressPhotos.clear(),
          db.healthRecords.clear(),
          db.healthConnections.clear(),
          db.exerciseSwaps.clear(),
          db.labPanels.clear(),
          db.dailyScores.clear(),
          db.journalTags.clear(),
        ]);
        await db.settings.put(migrateSettings(data.settings));
        if (data.weights.length) await db.weights.bulkAdd(data.weights);
        if (data.foods.length) await db.foods.bulkAdd(data.foods);
        if (data.foodLibrary.length) await db.foodLibrary.bulkAdd(data.foodLibrary);
        if (data.steps.length) await db.steps.bulkAdd(data.steps);
        if (data.water.length) await db.water.bulkAdd(data.water);
        if (data.workouts.length) await db.workouts.bulkAdd(data.workouts);
        if (data.sleep.length) await db.sleep.bulkAdd(data.sleep);
        if (data.cigarettes.length) await db.cigarettes.bulkAdd(data.cigarettes);
        if (data.notes.length) await db.notes.bulkAdd(data.notes);
        if (data.scores.length) await db.scores.bulkAdd(data.scores);
        if (data.xp.length) await db.xp.bulkAdd(data.xp);
        if (data.achievements.length) await db.achievements.bulkAdd(data.achievements);
        if (data.bodyMeasurements?.length)
          await db.bodyMeasurements.bulkAdd(data.bodyMeasurements);
        if (data.motivationItems?.length)
          await db.motivationItems.bulkAdd(data.motivationItems);
        if (data.personalLetters?.length)
          await db.personalLetters.bulkAdd(data.personalLetters);
        if (data.journalEntries?.length)
          await db.journalEntries.bulkAdd(data.journalEntries);
        if (data.progressPhotos?.length)
          await db.progressPhotos.bulkAdd(data.progressPhotos);
        if (data.healthRecords?.length)
          await db.healthRecords.bulkAdd(data.healthRecords);
        if (data.healthConnections?.length)
          await db.healthConnections.bulkAdd(data.healthConnections);
        if (data.exerciseSwaps?.length)
          await db.exerciseSwaps.bulkAdd(data.exerciseSwaps);
        if (data.labPanels?.length) await db.labPanels.bulkAdd(data.labPanels);
        if (data.dailyScores?.length) await db.dailyScores.bulkAdd(data.dailyScores);
        if (data.journalTags?.length) await db.journalTags.bulkAdd(data.journalTags);
        imported =
          data.weights.length +
          data.foods.length +
          data.foodLibrary.length +
          data.steps.length +
          data.water.length +
          data.workouts.length +
          data.sleep.length +
          data.cigarettes.length +
          data.notes.length +
          data.scores.length +
          data.xp.length +
          data.achievements.length +
          (data.bodyMeasurements?.length ?? 0) +
          (data.motivationItems?.length ?? 0) +
          (data.personalLetters?.length ?? 0) +
          (data.journalEntries?.length ?? 0) +
          (data.progressPhotos?.length ?? 0) +
          (data.healthRecords?.length ?? 0) +
          (data.healthConnections?.length ?? 0) +
          (data.exerciseSwaps?.length ?? 0) +
          (data.labPanels?.length ?? 0) +
          (data.dailyScores?.length ?? 0) +
          (data.journalTags?.length ?? 0);
        return;
      }

      // merge_keep_newer (default)
      const localSettings = await db.settings.get('settings');
      // Same tie-break as mergeRowsKeepNewer: local wins when local timestamp >= backup.
      // A new install writes default settings dated today. They must not beat the owner's real
      // profile from the backup, so on a device with no entries yet the backup's settings win.
      const entries = await Promise.all(
        [db.weights, db.foods, db.steps, db.water, db.workouts, db.sleep, db.bodyMeasurements].map(
          (table) => table.count(),
        ),
      );
      const blankDevice = entries.every((n) => n === 0);
      if (
        !localSettings ||
        blankDevice ||
        rowTimestamp(localSettings) < rowTimestamp(data.settings)
      ) {
        await db.settings.put(migrateSettings(data.settings));
        imported += 1;
      } else {
        keptLocalNewer += 1;
      }

      const rWeights = await mergeTableKeepNewer(db.weights, data.weights);
      const rFoods = await mergeTableKeepNewer(db.foods, data.foods);
      const rLib = await mergeTableKeepNewer(db.foodLibrary, data.foodLibrary);
      const rSteps = await mergeTableKeepNewer(db.steps, data.steps);
      const rWater = await mergeTableKeepNewer(db.water, data.water);
      const rWork = await mergeTableKeepNewer(db.workouts, data.workouts);
      const rSleep = await mergeTableKeepNewer(db.sleep, data.sleep);
      const rCig = await mergeTableKeepNewer(db.cigarettes, data.cigarettes);
      const rNotes = await mergeTableKeepNewer(db.notes, data.notes);
      const rScores = await mergeTableKeepNewer(db.scores, data.scores);
      const rXp = await mergeTableKeepNewer(db.xp, data.xp);
      const rAch = await mergeTableKeepNewer(db.achievements, data.achievements);
      const rMeas = await mergeTableKeepNewer(
        db.bodyMeasurements,
        data.bodyMeasurements ?? [],
      );
      const rMot = await mergeTableKeepNewer(
        db.motivationItems,
        data.motivationItems ?? [],
      );
      const rLet = await mergeTableKeepNewer(
        db.personalLetters,
        data.personalLetters ?? [],
      );
      const rJour = await mergeTableKeepNewer(
        db.journalEntries,
        data.journalEntries ?? [],
      );
      const rPhoto = await mergeTableKeepNewer(
        db.progressPhotos,
        data.progressPhotos ?? [],
      );
      const rHealth = await mergeTableKeepNewer(
        db.healthRecords,
        data.healthRecords ?? [],
      );
      const rConn = await mergeTableKeepNewer(
        db.healthConnections,
        data.healthConnections ?? [],
      );
      const rSwaps = await mergeTableKeepNewer(
        db.exerciseSwaps,
        data.exerciseSwaps ?? [],
      );
      const rLabs = await mergeTableKeepNewer(db.labPanels, data.labPanels ?? []);
      const rDaily = await mergeTableKeepNewer(db.dailyScores, data.dailyScores ?? []);
      const rJTags = await mergeTableKeepNewer(db.journalTags, data.journalTags ?? []);
      for (const r of [
        rWeights,
        rFoods,
        rLib,
        rSteps,
        rWater,
        rWork,
        rSleep,
        rCig,
        rNotes,
        rScores,
        rXp,
        rAch,
        rMeas,
        rMot,
        rLet,
        rJour,
        rPhoto,
        rHealth,
        rConn,
        rSwaps,
        rLabs,
        rDaily,
        rJTags,
      ]) {
        keptLocalNewer += r.keptLocalNewer;
        imported += r.imported;
        unchanged += r.unchanged;
      }
    },
  );
  initPromise = null;
  return { mode, keptLocalNewer, imported, unchanged };
}

/** Build day aggregates for an inclusive date range (for weekly review). */
export async function loadAggregatesInRange(
  start: string,
  end: string,
): Promise<DayAggregate[]> {
  const dates = eachISODate(start, end);
  const out: DayAggregate[] = [];
  for (const date of dates) {
    const bundle = await loadDayBundle(date);
    out.push(
      buildDayAggregate({
        date,
        settings: bundle.settings,
        weights: bundle.weights,
        foods: bundle.foods,
        steps: bundle.steps,
        water: bundle.water,
        workouts: bundle.workouts,
        sleep: bundle.sleep,
        cigarettes: bundle.cigarettes,
        notes: bundle.notes,
        score: bundle.score,
      }),
    );
  }
  return out;
}

export async function clearAllData(): Promise<void> {
  await db.delete();
  initPromise = null;
  // Recreate
  await ensureInitialized();
}

/* ─── Body measurements (append-only history; edits update row, never overwrite siblings) ─── */

export async function addBodyMeasurement(input: {
  type: BodyMeasurementType;
  valueCm: number;
  date: string;
  measuredAt?: string;
  note?: string;
  condition?: MeasurementCondition;
  customLabel?: string;
}): Promise<BodyMeasurement> {
  const now = new Date().toISOString();
  const row: BodyMeasurement = {
    id: newId('bm'),
    type: input.type,
    customLabel: input.customLabel,
    valueCm: input.valueCm,
    date: input.date,
    measuredAt: input.measuredAt ?? now,
    note: input.note,
    condition: input.condition ?? 'unspecified',
    createdAt: now,
    updatedAt: now,
  };
  await db.bodyMeasurements.add(row);
  if (input.type === 'height') {
    await updateSettings({ heightCm: input.valueCm });
  }
  return row;
}

export async function updateBodyMeasurement(
  id: string,
  patch: Partial<
    Pick<BodyMeasurement, 'valueCm' | 'date' | 'measuredAt' | 'note' | 'condition' | 'customLabel'>
  >,
): Promise<BodyMeasurement> {
  const existing = await db.bodyMeasurements.get(id);
  if (!existing) throw new Error('Measurement not found');
  const next: BodyMeasurement = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await db.bodyMeasurements.put(next);
  if (next.type === 'height') {
    await updateSettings({ heightCm: next.valueCm });
  }
  return next;
}

export async function deleteBodyMeasurement(id: string): Promise<void> {
  await db.bodyMeasurements.delete(id);
}

export async function getAllBodyMeasurements(): Promise<BodyMeasurement[]> {
  return db.bodyMeasurements.orderBy('date').toArray();
}

export async function getBodyMeasurementsByType(
  type: BodyMeasurementType,
): Promise<BodyMeasurement[]> {
  return db.bodyMeasurements.where('type').equals(type).sortBy('date');
}

export async function getLatestMeasurement(
  type: BodyMeasurementType,
): Promise<BodyMeasurement | undefined> {
  const rows = await getBodyMeasurementsByType(type);
  return rows.at(-1);
}

/* ─── Motivation / letters / journal ─── */

export async function listMotivationItems(): Promise<MotivationItem[]> {
  return db.motivationItems.orderBy('createdAt').reverse().toArray();
}

export async function upsertMotivationItem(input: {
  id?: string;
  kind: MotivationKind;
  source?: 'user' | 'suggested';
  title: string;
  body: string;
  pinned?: boolean;
  hidden?: boolean;
  showOnDashboard?: boolean;
}): Promise<MotivationItem> {
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await db.motivationItems.get(input.id);
    if (!existing) throw new Error('Motivation item not found');
    const next: MotivationItem = {
      ...existing,
      kind: input.kind,
      title: input.title,
      body: input.body,
      pinned: input.pinned ?? existing.pinned,
      hidden: input.hidden ?? existing.hidden,
      showOnDashboard: input.showOnDashboard ?? existing.showOnDashboard,
      updatedAt: now,
    };
    await db.motivationItems.put(next);
    return next;
  }
  const row: MotivationItem = {
    id: newId('mot'),
    kind: input.kind,
    source: input.source ?? 'user',
    title: input.title,
    body: input.body,
    pinned: input.pinned ?? false,
    hidden: input.hidden ?? false,
    showOnDashboard: input.showOnDashboard ?? false,
    createdAt: now,
    updatedAt: now,
  };
  await db.motivationItems.add(row);
  return row;
}

export async function deleteMotivationItem(id: string): Promise<void> {
  await db.motivationItems.delete(id);
}

export async function listPersonalLetters(): Promise<PersonalLetter[]> {
  return db.personalLetters.orderBy('openOn').toArray();
}

export async function upsertPersonalLetter(input: {
  id?: string;
  title: string;
  body: string;
  openOn: string;
  hidden?: boolean;
}): Promise<PersonalLetter> {
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await db.personalLetters.get(input.id);
    if (!existing) throw new Error('Letter not found');
    const next: PersonalLetter = {
      ...existing,
      title: input.title,
      body: input.body,
      openOn: input.openOn,
      hidden: input.hidden ?? existing.hidden,
      updatedAt: now,
    };
    await db.personalLetters.put(next);
    return next;
  }
  const row: PersonalLetter = {
    id: newId('ltr'),
    title: input.title,
    body: input.body,
    openOn: input.openOn,
    openedAt: null,
    hidden: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.personalLetters.add(row);
  return row;
}

export async function openPersonalLetter(id: string): Promise<PersonalLetter> {
  const existing = await db.personalLetters.get(id);
  if (!existing) throw new Error('Letter not found');
  const next: PersonalLetter = {
    ...existing,
    openedAt: existing.openedAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await db.personalLetters.put(next);
  return next;
}

export async function deletePersonalLetter(id: string): Promise<void> {
  await db.personalLetters.delete(id);
}

export async function listJournalEntries(): Promise<JournalEntry[]> {
  return db.journalEntries.orderBy('date').reverse().toArray();
}

export async function upsertJournalEntry(input: {
  id?: string;
  date: string;
  body: string;
  prompt?: string;
  fromVoice?: boolean;
  hidden?: boolean;
}): Promise<JournalEntry> {
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await db.journalEntries.get(input.id);
    if (!existing) throw new Error('Journal entry not found');
    const next: JournalEntry = {
      ...existing,
      date: input.date,
      body: input.body,
      prompt: input.prompt ?? existing.prompt,
      fromVoice: input.fromVoice ?? existing.fromVoice,
      hidden: input.hidden ?? existing.hidden,
      updatedAt: now,
    };
    await db.journalEntries.put(next);
    return next;
  }
  const row: JournalEntry = {
    id: newId('jou'),
    date: input.date,
    body: input.body,
    prompt: input.prompt,
    fromVoice: input.fromVoice ?? false,
    hidden: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.journalEntries.add(row);
  return row;
}

export async function deleteJournalEntry(id: string): Promise<void> {
  await db.journalEntries.delete(id);
}

/* ─── Progress photos (local data URLs only) ─── */

export async function listProgressPhotos(): Promise<ProgressPhoto[]> {
  return db.progressPhotos.orderBy('date').reverse().toArray();
}

export async function addProgressPhoto(input: {
  date: string;
  pose: PhotoPose;
  dataUrl: string;
  mimeType: string;
  note?: string;
  consentExternalAnalysis?: boolean;
}): Promise<ProgressPhoto> {
  if (!input.dataUrl.startsWith('data:')) {
    throw new Error('Photos must stay local (data URL only)');
  }
  const now = new Date().toISOString();
  const row: ProgressPhoto = {
    id: newId('pho'),
    date: input.date,
    pose: input.pose,
    note: input.note,
    dataUrl: input.dataUrl,
    mimeType: input.mimeType,
    consentExternalAnalysis: input.consentExternalAnalysis ?? false,
    createdAt: now,
    updatedAt: now,
  };
  await db.progressPhotos.add(row);
  return row;
}

export async function updateProgressPhotoConsent(
  id: string,
  consentExternalAnalysis: boolean,
): Promise<ProgressPhoto> {
  const existing = await db.progressPhotos.get(id);
  if (!existing) throw new Error('Photo not found');
  const next: ProgressPhoto = {
    ...existing,
    consentExternalAnalysis,
    updatedAt: new Date().toISOString(),
  };
  await db.progressPhotos.put(next);
  return next;
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  await db.progressPhotos.delete(id);
}

/* ─── Health intelligence (canonical records + connection diagnostics) ─── */

export async function listHealthRecords(): Promise<
  import('../health/types').HealthMetricRecord[]
> {
  return db.healthRecords.toArray();
}

export async function refreshHealthConnectionDiagnostics(): Promise<
  import('../health/types').HealthConnectionState[]
> {
  const { diagnoseAllConnections, mergeConnectionDiagnostics } = await import(
    '../health/adapters'
  );
  const existing = await db.healthConnections.toArray();
  const states = mergeConnectionDiagnostics(diagnoseAllConnections(), existing);
  await db.healthConnections.bulkPut(states);
  return states;
}

export async function listHealthConnections(): Promise<
  import('../health/types').HealthConnectionState[]
> {
  const existing = await db.healthConnections.toArray();
  if (existing.length === 0) return refreshHealthConnectionDiagnostics();
  return existing;
}

/**
 * Stamp an auto-sync / plugin error onto native health connections.
 * Never resets status to ok; preserves prior lastSuccessAt.
 */
export async function recordHealthSyncError(message: string): Promise<void> {
  const existing = await db.healthConnections.toArray();
  const ts = new Date().toISOString();
  const next = existing.map((c) => {
    if (c.provider !== 'apple_health' && c.provider !== 'google_health') return c;
    return {
      ...c,
      status: c.status === 'ok' ? c.status : ('error' as const),
      lastError: message,
      lastAttemptAt: ts,
      updatedAt: ts,
      notes: message,
    };
  });
  if (next.length) await db.healthConnections.bulkPut(next);
}

export async function loadDayBundle(date: string) {
  const [
    settings,
    weights,
    foods,
    steps,
    water,
    workouts,
    sleep,
    cigarettes,
    notes,
    score,
  ] = await Promise.all([
    getSettings(),
    getWeightsByDate(date),
    getFoodsByDate(date),
    getStepsByDate(date),
    getWaterByDate(date),
    getWorkoutsByDate(date),
    getSleepByDate(date),
    getCigarettesByDate(date),
    getNotesByDate(date),
    getScoreByDate(date),
  ]);
  return {
    settings,
    weights,
    foods,
    steps: steps ? [steps] : [],
    water,
    workouts,
    sleep: sleep ? [sleep] : [],
    cigarettes,
    notes,
    score,
  };
}

/** Save a whole lifting session at once: every set, the clock times and how hard it was. */
export async function saveLiftSession(input: {
  date: string;
  note: string;
  exercises: WorkoutExercise[];
  startedAt: string;
  endedAt: string;
  effort?: number;
}): Promise<WorkoutEntry> {
  const sameDay = await db.workouts.where('date').equals(input.date).toArray();
  const existing = sameDay.find((w) => w.notes === input.note);
  const minutes = Math.max(1, Math.round((Date.parse(input.endedAt) - Date.parse(input.startedAt)) / 60000));
  let exercises = existing?.exercises;
  for (const ex of input.exercises) exercises = mergeExercise(exercises, ex);
  return upsertWorkout({
    id: existing?.id,
    date: input.date,
    type: 'strength',
    notes: input.note,
    exercises,
    startedAt: existing?.startedAt ?? input.startedAt,
    endedAt: input.endedAt,
    durationMin: existing?.durationMin && existing.startedAt ? Math.max(existing.durationMin, minutes) : minutes,
    perceivedEffort: input.effort ?? existing?.perceivedEffort,
  });
}

/** The band saw a gym session and he confirms what he did: one entry, with the band's times and heart rate. */
export async function logSeenSession(seen: WorkoutEntry, note: string, exercises: WorkoutExercise[]): Promise<WorkoutEntry> {
  const r = seen.recorded;
  const saved = await saveLiftSession({ date: seen.date, note, exercises, startedAt: r?.startAt ?? seen.startedAt ?? seen.createdAt, endedAt: r?.endAt ?? seen.endedAt ?? seen.createdAt });
  const next = { ...saved, ...(r ? { recorded: r } : {}) };
  await db.transaction('rw', db.workouts, async () => {
    await db.workouts.put(next);
    await db.workouts.delete(seen.id);
  });
  return next;
}
