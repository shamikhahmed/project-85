/** Tanaka et al. 2001 HRmax estimate; Edwards TRIMP zone weights; P90 strain scale 0–21. */
/** 160 keeps room at the top: an easy day is about 4, an hour of hard squash 14–17, a huge day 20. */
export const STRAIN_K = 160;
export const STRAIN_CITATION =
  'HRmax: Tanaka H et al. J Am Coll Cardiol 2001. TRIMP zones: Edwards S. High performance training and racing. 1993. Strain mapping: P90 (not medical).';

export type HrSample = { at: string; bpm: number };

export type StrainInputs = {
  /** Null when he has not given a birth year: heart zones cannot be worked out without it */
  age: number | null;
  hrMaxOverride?: number | null;
  hrSamples?: HrSample[];
  steps?: number | null;
  /** Logged workouts, used when there is no heart rate: effort 1–10 × minutes */
  sessionLoad?: number | null;
};

export type ZoneMinutes = {
  z1: number;
  z2: number;
  z3: number;
  z4: number;
  z5: number;
};

export type StrainResult = {
  trimp: number;
  /** Null when there is nothing real to work it out from */
  strain: number | null;
  zoneMinutes: ZoneMinutes;
  hrMax: number | null;
  estimatedFromSteps: boolean;
};

export function hrMaxFromAge(age: number, override?: number | null): number {
  if (override != null && override > 0) return override;
  return 208 - 0.7 * age;
}

function zoneIndex(pctHrMax: number): 0 | 1 | 2 | 3 | 4 | -1 {
  if (pctHrMax < 50) return -1;
  if (pctHrMax < 60) return 0;
  if (pctHrMax < 70) return 1;
  if (pctHrMax < 80) return 2;
  if (pctHrMax < 90) return 3;
  return 4;
}

const ZONE_WEIGHTS = [1, 2, 3, 4, 5] as const;

/** Minutes between consecutive HR samples (last segment omitted). */
function sampleDurations(samples: HrSample[]): number[] {
  if (samples.length < 2) return samples.length === 1 ? [1] : [];
  const sorted = [...samples].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
  const durations: number[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const dt =
      (new Date(sorted[i + 1]!.at).getTime() - new Date(sorted[i]!.at).getTime()) / 60000;
    durations.push(Math.min(5, Math.max(0.5, dt)));
  }
  durations.push(durations[durations.length - 1] ?? 1);
  return durations;
}

export function edwardsTrimp(hrSamples: HrSample[], hrMax: number): { trimp: number; zoneMinutes: ZoneMinutes } {
  const sorted = [...hrSamples].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
  const durations = sampleDurations(sorted);
  const zoneMinutes: ZoneMinutes = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };
  let trimp = 0;

  sorted.forEach((s, i) => {
    const pct = (s.bpm / hrMax) * 100;
    const zi = zoneIndex(pct);
    if (zi < 0) return;
    const mins = durations[i] ?? 1;
    const keys = ['z1', 'z2', 'z3', 'z4', 'z5'] as const;
    const ziKey = keys[zi as 0 | 1 | 2 | 3 | 4];
    zoneMinutes[ziKey] += mins;
    trimp += mins * ZONE_WEIGHTS[zi as 0 | 1 | 2 | 3 | 4];
  });

  return { trimp, zoneMinutes };
}

/** No heart rate: about 1 point per 110 steps, the same as an easy walking minute in zone 1. */
export function trimpFromSteps(steps: number): number {
  if (steps <= 0) return 0;
  return steps / 110;
}

/** Session effort × minutes on the heart-rate scale: an hour at 8/10 is about 180. */
export const trimpFromSession = (load: number): number => Math.max(0, load) * 0.375;

export function strainFromTrimp(trimp: number, k: number = STRAIN_K): number {
  const strain = 21 * (1 - Math.exp(-trimp / k));
  return Math.min(21, Math.max(0, Math.round(strain * 10) / 10));
}

export function computeStrain(input: StrainInputs): StrainResult {
  const known = input.hrMaxOverride != null && input.hrMaxOverride > 0;
  const hrMax = input.age == null && !known ? null : hrMaxFromAge(input.age ?? 0, input.hrMaxOverride);
  const samples = input.hrSamples ?? [];
  const none = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };

  if (samples.length > 0) {
    if (hrMax == null) return { trimp: 0, strain: null, zoneMinutes: none, hrMax, estimatedFromSteps: false };
    const { trimp, zoneMinutes } = edwardsTrimp(samples, hrMax);
    return {
      trimp,
      strain: strainFromTrimp(trimp),
      zoneMinutes,
      hrMax,
      estimatedFromSteps: false,
    };
  }

  if (input.steps == null && input.sessionLoad == null) return { trimp: 0, strain: null, zoneMinutes: none, hrMax, estimatedFromSteps: false };
  const steps = input.steps ?? 0;
  const trimp = trimpFromSteps(steps) + trimpFromSession(input.sessionLoad ?? 0);
  return {
    trimp,
    strain: strainFromTrimp(trimp),
    zoneMinutes: { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 },
    hrMax,
    estimatedFromSteps: trimp > 0,
  };
}
