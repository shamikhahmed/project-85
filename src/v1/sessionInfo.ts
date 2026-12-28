import type { PlannedSession } from '../domain/plan';
import { SESSIONS, lightenLegs, type PlanExercise } from '../domain/sessions';
import type { WorkoutEntry } from '../domain/types';
import { parseRestSeconds } from '../domain/restTimer';
import { LEG_SESSIONS, type RoutineKey } from '../domain/routine';

/** The list of exercises behind a planned day. */
export const dayKeyOf = (s: PlannedSession, date: string): string => (date === '2027-01-15' ? 'pump' : s.key === 'saturday' ? 'arms' : s.key);
export const exercisesFor = (key: string, light = false): PlanExercise[] => {
  const list = SESSIONS[key] ?? [];
  return light && LEG_SESSIONS.includes(key as RoutineKey) ? lightenLegs(list) : list;
};

/** 40 seconds a set plus the rest after it, rounded to 5 minutes. */
export function minutesFor(list: PlanExercise[]): number {
  const s = list.reduce((t, e) => t + e.sets.length * (40 + (parseRestSeconds(e.rest) ?? 60)), 0);
  return Math.max(5, Math.round(s / 300) * 5);
}

export function sessionSummary(s: PlannedSession, date: string): string {
  if (s.kind === 'squash') return s.note ?? 'Score it live, point by point';
  const list = exercisesFor(dayKeyOf(s, date));
  if (!list.length) return s.note ?? '';
  return `${list.length} exercises, about ${minutesFor(list)} min${s.note ? `. ${s.note}` : ''}`;
}

/** The plan can change on the day, so any lifting or squash session today counts. */
export const sessionDone = (s: PlannedSession, workouts: WorkoutEntry[], date: string): boolean =>
  s.kind !== 'rest' && workouts.some((w) => w.date === date && w.type === (s.kind === 'squash' ? 'squash' : 'strength'));
