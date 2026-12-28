/** Shapes shared by the server and the app. No server-only types here. */
export type Stage = 'deep' | 'rem' | 'light' | 'awake' | 'asleep';

export interface SleepDoc {
  id: string;
  start: string;
  end: string;
  nap: boolean;
  asleepMin: number;
  stages: { stage: Stage; start: string; end: string }[];
}

export interface WorkoutDoc {
  id: string;
  name: string;
  start: string;
  end: string;
  kcal: number | null;
  avgHr: number | null;
  maxHr: number | null;
  distanceM: number | null;
}

/** Everything one source knows about one local day. Replaced whole on every pull, so reruns never add up. */
export interface SourceDay {
  steps?: number;
  distanceM?: number;
  activeKcal?: number;
  restingHr?: number;
  hrvMs?: number;
  vo2Max?: number;
  breathing?: number;
  spo2?: number;
  weights?: { at: string; kg: number }[];
  bodyFat?: { at: string; pct: number }[];
  /** Filed under the day you woke up */
  sleep?: SleepDoc[];
  workouts?: WorkoutDoc[];
  /** [minutes since local midnight, average bpm] */
  hr?: [number, number][];
}

export interface DayDoc {
  date: string;
  google?: SourceDay;
  strava?: SourceDay;
  apple?: SourceDay;
  updatedAt: string;
}

/** What the app worked out itself and shares, so the widget and Claude show the same numbers. */
export interface AppSummary {
  date: string;
  updatedAt: string;
  weightKg?: number | null;
  weightAvg7?: number | null;
  startKg?: number | null;
  targetKg?: number | null;
  recovery?: number | null;
  sleepScore?: number | null;
  load?: number | null;
  bodyAge?: number | null;
  age?: number | null;
  steps?: number | null;
  stepsTarget?: number | null;
  calories?: number | null;
  caloriesTarget?: number | null;
  proteinG?: number | null;
  proteinTarget?: number | null;
  session?: string | null;
  sessionDone?: boolean;
}

/** How far the server got with old readings */
export interface History {
  first: string | null;
  reached: string;
  days: number;
  done: boolean;
  problem: string | null;
}

export interface SourceStatus {
  connected: boolean;
  lastOkAt: string | null;
  lastError: string | null;
  /** Newest real reading received. Null = connected but nothing has arrived. */
  newestReadingAt: string | null;
}
