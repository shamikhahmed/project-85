export interface Env {
  STORE: KVNamespace;
  OAUTH_KV: KVNamespace;
  APP_ORIGIN: string;
  TIME_ZONE: string;
  /** Long random key the owner puts into Project 85 once */
  APP_KEY: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** Optional: needs a paid Strava subscription */
  STRAVA_CLIENT_ID?: string;
  STRAVA_CLIENT_SECRET?: string;
}

export type { AppSummary, DayDoc, SleepDoc, SourceDay, SourceStatus, Stage, WorkoutDoc } from './shapes';
