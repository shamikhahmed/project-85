import type { Figure } from './shape';

/** Body fat in percent from the tape: US Navy with waist and neck, Relative Fat Mass with the waist alone. Men's versions. */
export function fatOf(f: Figure): number | null {
  const { navel, neck } = f.cm;
  if (!f.heightCm || !navel) return null;
  if (neck && navel > neck + 10) return 495 / (1.0324 - 0.19077 * Math.log10(navel - neck) + 0.15456 * Math.log10(f.heightCm)) - 450;
  return 64 - (20 * f.heightCm) / navel;
}
