import type { RoutineKey, RoutineVersion } from './routine';

/** Local calendar date as YYYY-MM-DD */
export type ISODate = string;

export type MealCategory =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snacks'
  | 'pre_workout'
  | 'post_workout'
  | 'drinks'
  | 'other';

export type NutritionConfidence = 'verified' | 'estimated' | 'range';

export type WorkoutType =
  | 'strength'
  | 'swimming'
  | 'squash'
  | 'walking'
  | 'running'
  | 'cardio'
  | 'rest'
  | 'other';

export type DayStatus =
  | 'ON_TRACK'
  | 'NEEDS_ATTENTION'
  | 'DAY_COMPLETED'
  | 'INCOMPLETE_LOG';

export type GoalOutcome =
  | 'achieved'
  | 'missed_honest'
  | 'not_entered'
  | 'not_applicable';

export type ThemeMode = 'dark' | 'light' | 'system';

export type BiologicalSex = 'male' | 'female' | 'unspecified';

export type LengthUnit = 'cm' | 'in';

export type MotivationalTone = 'calm' | 'firm' | 'celebratory';

export type BodyView = 'front' | 'side' | 'back';

export type PhotoPose = 'front' | 'side' | 'back';

/** Stable catalogue keys — left/right and relaxed/flexed are never merged. */
export type BodyMeasurementType =
  | 'height'
  | 'neck'
  | 'shoulders'
  | 'chest'
  | 'upper_chest'
  | 'waist_natural'
  | 'waist_navel'
  | 'abdomen'
  | 'hips'
  | 'bicep_left_relaxed'
  | 'bicep_left_flexed'
  | 'bicep_right_relaxed'
  | 'bicep_right_flexed'
  | 'forearm_left'
  | 'forearm_right'
  | 'wrist_left'
  | 'wrist_right'
  | 'thigh_left'
  | 'thigh_right'
  | 'calf_left'
  | 'calf_right'
  | 'ankle_left'
  | 'ankle_right'
  | 'custom';

export type MeasurementCondition =
  | 'morning_fasted'
  | 'evening'
  | 'post_workout'
  | 'other'
  | 'unspecified';

export interface BodyMeasurement {
  id: string;
  type: BodyMeasurementType;
  /** Display label for custom types */
  customLabel?: string;
  /** Always stored in centimetres for length; weight uses WeightEntry */
  valueCm: number;
  date: ISODate;
  /** ISO datetime of capture */
  measuredAt: string;
  note?: string;
  condition: MeasurementCondition;
  bodyView?: BodyView;
  createdAt: string;
  updatedAt: string;
}

export type MotivationKind =
  | 'reason'
  | 'aspiration'
  | 'value'
  | 'reminder'
  | 'milestone'
  | 'suggested';

export interface MotivationItem {
  id: string;
  kind: MotivationKind;
  /** User-authored unless kind === 'suggested' */
  source: 'user' | 'suggested';
  title: string;
  body: string;
  pinned: boolean;
  hidden: boolean;
  showOnDashboard: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalLetter {
  id: string;
  title: string;
  body: string;
  /** Local date when letter may be opened */
  openOn: ISODate;
  openedAt: string | null;
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntry {
  id: string;
  date: ISODate;
  prompt?: string;
  body: string;
  /** true when body came from speech recognition */
  fromVoice: boolean;
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProgressPhoto {
  id: string;
  date: ISODate;
  pose: PhotoPose;
  note?: string;
  /** data: URL — local only; never auto-uploaded */
  dataUrl: string;
  mimeType: string;
  /** Explicit consent before any future AI/external analysis */
  consentExternalAnalysis: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A muscle-builder session kept as a template: the setup plus the exact exercises. */
/** One squash session: a scored match (games may be empty when nobody kept score) or solo drills. */
export interface SquashSession {
  kind: 'match' | 'drills';
  opponent?: string;
  games: { me: number; them: number }[];
  /** Who won each rally, one string per game ("mmtm"), when scored live */
  rallies?: string[];
}

export interface SavedWorkout {
  id: string;
  name: string;
  createdAt: string;
  setting: 'gym' | 'dumbbells' | 'home';
  sets: number;
  supersets: boolean;
  picks: { muscle: string; count: number; focus: string }[];
  /** Exercise ids per muscle; `kept` = chosen by the builder, not added by hand */
  slots: { id: string; muscle: string; kept?: boolean }[];
}

export interface AppSettings {
  id: 'settings';
  startDate: ISODate;
  deadline: ISODate;
  startingWeightKg: number;
  targetWeightKg: number;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number | null;
  fatTargetG: number | null;
  fibreTargetG: number;
  waterTargetMl: number;
  stepsTarget: number;
  sleepTargetHours: number;
  cigaretteTarget: number;
  theme: ThemeMode;
  units: 'metric';
  /** Length display preference for body measurements */
  lengthUnit: LengthUnit;
  /** Profile for BMR/BMI — optional until set */
  heightCm: number | null;
  biologicalSex: BiologicalSex;
  birthYear: number | null;
  motivationalTone: MotivationalTone;
  showDailyEncouragement: boolean;
  measurementRemindersEnabled: boolean;
  remindersEnabled: boolean;
  reminderTimes: string[];
  accountabilityEnabled: boolean;
  rewardsEnabled: boolean;
  scoreWeights: ScoreWeights;
  personalRewards: string[];
  /** Concise three-priority dashboard */
  focusMode: boolean;
  /** Profile: recurrent shoulder issues — coaching must not prescribe unsafe presses */
  shoulderCaution: boolean;
  /** Profile: chai triggers GI discomfort */
  avoidChai: boolean;
  /** Saturday −50 kcal, rest days −400 kcal (carbs carry the difference). Default on. */
  dayTypeCalories?: boolean;
  /** Plan migrations applied (2 = Project New Me, 3 Nov 2026). */
  planVersion?: number;
  /** Native shell: auto-pull HealthKit / Health Connect (default on). */
  autoSyncHealth?: boolean;
  /** Steps target follows the plan week (8k → 10k → 12k). Undefined = true. */
  stepsTargetFollowsPlan?: boolean;
  /** Skip-day coach decisions by date (see domain/skipDay). */
  skippedSessions?: Record<string, { session: RoutineKey | 'saturday'; choice: 'tomorrow' | 'merge' | 'drop' }>;
  /** Supplements the user takes, with timing. */
  supplements?: { name: string; timing: 'morning' | 'pre' | 'post' | 'evening' }[];
  /** Supplements ticked per date. */
  supplementLog?: Record<string, string[]>;
  /** What he said today is, over whatever the week plans. */
  dayPick?: { date: string; id: string };
  /** Food rules ticked per date (see domain/foodRules.ts). */
  foodRules?: Record<string, string[]>;
  /** Sunday of the last weekly report the user dismissed. */
  weeklyReportSeen?: string;
  /** My gym: his corrections to what the gym has (see domain/gym.ts). */
  gymKit?: Record<string, boolean>;
  /** First-open app tour finished. */
  tourDone?: boolean;
  /** Workouts saved from the muscle builder (Train → Build). */
  customWorkouts?: SavedWorkout[];
  /** Weekly routine, as dated versions (see domain/routine.ts). Missing = the default squash week. */
  routines?: RoutineVersion[];
  /** ISO timestamp of last successful auto-sync attempt window. */
  lastAutoSyncAt?: string | null;
  /** Offer writing manual weight back to Apple Health (default off). */
  offerHealthWriteBack?: boolean;
  /** Manual override for Tanaka HRmax (bpm). Null = 208 − 0.7×age. */
  hrMaxOverrideBpm?: number | null;
  /** Goal after the birthday plan: keep cutting, hold, or build. */
  nextGoal?: 'cut' | 'hold' | 'build';
  /** Where the weight should end up after the first target. */
  finalWeightKg?: number;
  /** Hard sets per muscle per week. Default 20. */
  weeklySetGoal?: number;
  /** Private sync server address. The sign-in key is kept apart and never goes into backups. */
  syncUrl?: string;
  /** Baseline sleep need hours (WHOOP-style need calc). Default 8. */
  sleepNeedBaselineHours?: number;
  /**
   * Active exercise swaps for a single calendar day.
   * Reset automatically when `date` ≠ today.
   */
  todayExerciseSwaps?: {
    date: ISODate;
    map: Record<string, { name: string; reason: 'busy' | 'broken' | 'not_available' | 'pain' }>;
  };
  createdAt: string;
  updatedAt: string;
}

/** Historical machine-swap log (survives day rollover for History insights). */
/** WHOOP-style daily yes/no journal tags (stored keys when enabled). */
export const JOURNAL_TAG_KEYS = [
  'late_meal',
  'chai_after_4pm',
  'alcohol',
  'screens_in_bed',
  'stress',
  'sick',
] as const;

export type JournalTagKey = (typeof JOURNAL_TAG_KEYS)[number];

export interface LabPanel {
  id: string;
  date: ISODate;
  albumin_gL: number;
  creatinine_umolL: number;
  glucose_mmolL: number;
  crp_mgDl: number;
  lymphocytePct: number;
  mcv: number;
  rdw: number;
  alp: number;
  wbc: number;
  chronologicalAgeAtTest: number;
  phenoAgeYears: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyScoreRow {
  id: string;
  date: ISODate;
  recovery: number | null;
  strain: number | null;
  sleepPerf: number | null;
  inputsJson: string;
  formulaVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalTagRow {
  id: string;
  date: ISODate;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ExerciseSwapLog {
  id: string;
  date: ISODate;
  dayKey: string;
  code: string;
  planName: string;
  swappedName: string;
  reason: 'busy' | 'broken' | 'not_available' | 'pain';
  createdAt: string;
}

export interface ScoreWeights {
  steps: number;
  nutritionLogging: number;
  calories: number;
  protein: number;
  hydration: number;
  training: number;
  sleep: number;
  smoking: number;
  reflection: number;
}

export interface WeightEntry {
  id: string;
  date: ISODate;
  weightKg: number;
  waistCm?: number;
  notes?: string;
  isEstimate: boolean;
  isPrimaryMorning: boolean;
  source?: MetricSource;
  createdAt: string;
  updatedAt: string;
  enteredLate?: boolean;
}

export interface FoodEntry {
  id: string;
  date: ISODate;
  category: MealCategory;
  name: string;
  portion?: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG?: number;
  confidence: NutritionConfidence;
  calorieRangeMin?: number;
  calorieRangeMax?: number;
  notes?: string;
  timeConsumed?: string;
  libraryItemId?: string;
  createdAt: string;
  updatedAt: string;
  enteredLate?: boolean;
}

export interface FoodLibraryItem {
  id: string;
  name: string;
  defaultPortion?: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG?: number;
  confidence: NutritionConfidence;
  category: MealCategory;
  useCount: number;
  /** Starred in Quick Log; shown first */
  favourite?: boolean;
  updatedAt: string;
}

export type MetricSource = 'manual' | 'apple_health' | 'google_health' | 'health_future';

export interface StepEntry {
  id: string;
  date: ISODate;
  /** Documented rule: each update REPLACES the day's total (not cumulative add). */
  totalSteps: number;
  source: MetricSource;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WaterEntry {
  id: string;
  date: ISODate;
  amountMl: number;
  /** Untagged / missing = manual (never overwritten by health sync). */
  source?: MetricSource;
  createdAt: string;
}

export type SetKind = 'warmup' | 'work' | 'drop' | 'failure';

/** One set as done. Weight is what was on the bar or stack; missing = bodyweight. */
export interface SetLog {
  /** What the coach asked for, to tell "did as asked" from "all he had" */
  plan?: { kg?: number; reps?: number };
  kind: SetKind;
  kg?: number;
  reps?: number;
  /** Effort 6–10; 10 = nothing left */
  rpe?: number;
}

/** What a band or another app measured for a workout. Never typed by hand. */
export interface RecordedInfo {
  startAt: string;
  endAt: string;
  minutes: number;
  kcal: number | null;
  avgHr: number | null;
  maxHr: number | null;
  distanceM: number | null;
  sources: string[];
}

export interface WorkoutExercise {
  name: string;
  sets?: number;
  reps?: number;
  weightKg?: number;
  notes?: string;
  /** Every set, in order. The fields above keep the best one, so older screens still work. */
  setLogs?: SetLog[];
}

export interface WorkoutEntry {
  id: string;
  date: ISODate;
  type: WorkoutType;
  durationMin?: number;
  perceivedEffort?: number;
  squash?: SquashSession;
  exercises?: WorkoutExercise[];
  /** Clock times, when the app timed the session */
  startedAt?: string;
  endedAt?: string;
  recorded?: RecordedInfo;
  /** True when nobody typed it: it came from the band or another app */
  imported?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SleepEntry {
  id: string;
  date: ISODate;
  /** ISO datetime bedtime */
  bedtime: string;
  /** ISO datetime wake */
  wakeTime: string;
  quality?: 1 | 2 | 3 | 4 | 5;
  /** Minutes really asleep, when a device measured it */
  asleepMin?: number;
  stages?: { deep: number; rem: number; light: number; awake: number };
  segments?: { stage: string; startAt: string; endAt: string }[];
  notes?: string;
  source?: MetricSource;
  createdAt: string;
  updatedAt: string;
}

export interface CigaretteEntry {
  id: string;
  date: ISODate;
  count: number;
  timestamp?: string;
  cravingNote?: string;
  substance: 'tobacco' | 'cannabis' | 'mixed' | 'other';
  createdAt: string;
}

export interface DailyNotes {
  id: string;
  date: ISODate;
  mood?: string;
  hunger?: string;
  energy?: string;
  stress?: string;
  workoutQuality?: string;
  cravings?: string;
  wentWell?: string;
  improveTomorrow?: string;
  eveningReview?: string;
  nextDayIntention?: string;
  honestyChecklist?: HonestyChecklist;
  loggedEverythingHonestly?: boolean | null;
  dailyReviewCompleted?: boolean;
  nightlyTruthCompleted?: boolean;
  /** Morning check-in: 1 fresh … 4 very sore */
  soreness?: 1 | 2 | 3 | 4;
  /** Morning check-in: 1 drained … 4 great */
  energyLevel?: 1 | 2 | 3 | 4;
  createdAt: string;
  updatedAt: string;
}

export interface HonestyChecklist {
  cookingOilGhee: boolean;
  saucesChutneys: boolean;
  snacksBites: boolean;
  sugaryDrinks: boolean;
  restaurantPortions: boolean;
  unplannedMeals: boolean;
}

export interface DayScoreBreakdown {
  steps: GoalOutcome;
  nutritionLogging: GoalOutcome;
  calories: GoalOutcome;
  protein: GoalOutcome;
  hydration: GoalOutcome;
  training: GoalOutcome;
  sleep: GoalOutcome;
  smoking: GoalOutcome;
  reflection: GoalOutcome;
}

export interface DayScore {
  id: string;
  date: ISODate;
  total: number;
  breakdown: DayScoreBreakdown;
  points: Record<keyof DayScoreBreakdown, number>;
  status: DayStatus;
  xpEarned: number;
  consequenceIds: string[];
  computedAt: string;
}

export interface XpEvent {
  id: string;
  date: ISODate;
  reason: string;
  amount: number;
  createdAt: string;
}

export interface Achievement {
  id: string;
  key: string;
  title: string;
  description: string;
  unlockedAt: string;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  weights: WeightEntry[];
  foods: FoodEntry[];
  foodLibrary: FoodLibraryItem[];
  steps: StepEntry[];
  water: WaterEntry[];
  workouts: WorkoutEntry[];
  sleep: SleepEntry[];
  cigarettes: CigaretteEntry[];
  notes: DailyNotes[];
  scores: DayScore[];
  xp: XpEvent[];
  achievements: Achievement[];
  bodyMeasurements?: BodyMeasurement[];
  motivationItems?: MotivationItem[];
  personalLetters?: PersonalLetter[];
  journalEntries?: JournalEntry[];
  progressPhotos?: ProgressPhoto[];
  /** Canonical imported/calculated health rows (v0.9+) */
  healthRecords?: import('../health/types').HealthMetricRecord[];
  healthConnections?: import('../health/types').HealthConnectionState[];
  exerciseSwaps?: ExerciseSwapLog[];
  labPanels?: LabPanel[];
  dailyScores?: DailyScoreRow[];
  journalTags?: JournalTagRow[];
}

export interface DayAggregate {
  date: ISODate;
  primaryWeightKg: number | null;
  waistCm: number | null;
  steps: number | null;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  waterMl: number;
  foodEntryCount: number;
  hasEstimatedFood: boolean;
  workoutTypes: WorkoutType[];
  sleepHours: number | null;
  /** Sum of logged cigarette entries; meaningful only when cigarettesLogged */
  cigaretteCount: number;
  cigarettesLogged: boolean;
  honestyAnswered: boolean;
  reviewCompleted: boolean;
  score: number | null;
  status: DayStatus | null;
  loggingCompleteness: number;
}
