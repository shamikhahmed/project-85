import type { BodyMeasurement, BodyMeasurementType, WeightEntry } from '../domain/types';
import type { Figure, Place } from '../move3d/shape';

export const PLACE_OF: Partial<Record<BodyMeasurementType, Place>> = {
  neck: 'neck', shoulders: 'shoulders', chest: 'chest', waist_natural: 'waist', waist_navel: 'navel', abdomen: 'abdomen', hips: 'hips',
  bicep_left_relaxed: 'armL', bicep_right_relaxed: 'armR', forearm_left: 'forearmL', forearm_right: 'forearmR', wrist_left: 'wristL', wrist_right: 'wristR',
  thigh_left: 'thighL', thigh_right: 'thighR', calf_left: 'calfL', calf_right: 'calfR', ankle_left: 'ankleL', ankle_right: 'ankleR',
};
/** The newest number for each place he has measured */
export function figureFrom(rows: BodyMeasurement[], heightCm: number | null, weights: WeightEntry[] = []): Figure {
  const cm: Figure['cm'] = {};
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.measuredAt.localeCompare(b.measuredAt))) {
    const p = PLACE_OF[r.type];
    if (p) cm[p] = r.valueCm;
  }
  // Newest weigh-in, to the half kilo
  const w = weights.filter((x) => !x.isEstimate).sort((a, b) => a.date.localeCompare(b.date) || +a.isPrimaryMorning - +b.isPrimaryMorning).at(-1);
  return { heightCm, kg: w ? Math.round(w.weightKg * 2) / 2 : null, cm };
}
