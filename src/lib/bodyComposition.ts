/**
 * Optional formula-based body composition estimates.
 * NEVER label these as direct measurements or DXA equivalents.
 */

export interface NavyBodyFatInput {
  sex: 'male' | 'female';
  heightCm: number;
  neckCm: number;
  /** Men: at the navel. Women: the narrowest point. The formula was fitted to those sites */
  waistCm: number;
  /** Required for female Navy formula */
  hipCm?: number;
}

/**
 * US Navy circumference method (Hodgdon & Beckett 1984), body-density form.
 * These constants take centimetres. The better-known inch version (86.010, 70.041, 36.76)
 * uses different constants, so never convert the inputs here.
 * Returns percent body fat estimate or null if inputs incomplete/implausible.
 */
export function estimateNavyBodyFatPct(input: NavyBodyFatInput): number | null {
  const { sex, heightCm, neckCm, waistCm, hipCm } = input;
  if (heightCm < 120 || neckCm < 20 || waistCm < 40) return null;

  let density: number;
  if (sex === 'male') {
    if (waistCm - neckCm <= 0) return null;
    density = 1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm);
  } else {
    if (hipCm == null || hipCm < 40) return null;
    if (waistCm + hipCm - neckCm <= 0) return null;
    density =
      1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm);
  }

  if (!Number.isFinite(density) || density <= 0) return null;
  const bf = 495 / density - 450;
  if (!Number.isFinite(bf) || bf < 2 || bf > 60) return null;
  return Math.round(bf * 10) / 10;
}

export function estimateLeanMassKg(
  weightKg: number,
  bodyFatPct: number,
): number | null {
  if (weightKg < 30 || bodyFatPct < 2 || bodyFatPct > 60) return null;
  return Math.round(weightKg * (1 - bodyFatPct / 100) * 10) / 10;
}
