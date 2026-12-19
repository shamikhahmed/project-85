import type { DayAggregate } from '../domain/types';

/** A day counts as logged when anything at all was recorded for it. */
export function loggedAnything(a: DayAggregate | undefined): boolean {
  if (!a) return false;
  return (
    a.primaryWeightKg != null ||
    a.foodEntryCount > 0 ||
    a.steps != null ||
    a.waterMl > 0 ||
    a.workoutTypes.length > 0 ||
    a.sleepHours != null ||
    a.cigarettesLogged
  );
}
