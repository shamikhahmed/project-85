/**
 * Checks against values worked out independently of the app's own code.
 * The body-fat numbers come from the separate inch-based Navy equations.
 */
import { describe, expect, it } from 'vitest';
import { computeRecovery, type RecoveryDayInput } from '../health/scores/recovery';
import { bedtimeWakeConsistency } from '../health/scores/sleepPerf';
import { estimateNavyBodyFatPct } from './bodyComposition';
import { averageRecentSteps, computeBmi, computeBmrMifflinStJeor, waistToHeightRatio } from './bodyMetrics';
import { projectWeightAtDeadline } from './weightProgress';

const inch = (cm: number) => cm / 2.54;
const navyInchMale = (h: number, n: number, w: number) =>
  86.01 * Math.log10(inch(w) - inch(n)) - 70.041 * Math.log10(inch(h)) + 36.76;
const navyInchFemale = (h: number, n: number, w: number, hip: number) =>
  163.205 * Math.log10(inch(w) + inch(hip) - inch(n)) - 97.684 * Math.log10(inch(h)) - 78.387;

describe('body fat agrees with the inch-based Navy equations', () => {
  it.each([
    [185.4, 40, 102],
    [180, 40, 100],
    [175, 38, 85],
  ])('man %d cm, neck %d, waist %d', (heightCm, neckCm, waistCm) => {
    const got = estimateNavyBodyFatPct({ sex: 'male', heightCm, neckCm, waistCm })!;
    expect(Math.abs(got - navyInchMale(heightCm, neckCm, waistCm))).toBeLessThan(0.5);
  });
  it.each([
    [165, 32, 75, 95],
    [160, 34, 90, 108],
  ])('woman %d cm, neck %d, waist %d, hips %d', (heightCm, neckCm, waistCm, hipCm) => {
    const got = estimateNavyBodyFatPct({ sex: 'female', heightCm, neckCm, waistCm, hipCm })!;
    expect(Math.abs(got - navyInchFemale(heightCm, neckCm, waistCm, hipCm))).toBeLessThan(0.5);
  });
});

describe('body numbers worked out by hand', () => {
  it('BMR: 10×96 + 6.25×185 − 5×35 + 5 = 1946', () => {
    expect(computeBmrMifflinStJeor({ weightKg: 96, heightCm: 185, ageYears: 35, biologicalSex: 'male' })!.bmr).toBe(1946);
  });
  it('BMI: 96 / 1.85² = 28.0', () => {
    expect(computeBmi(96, 185)).toBe(28);
  });
  it('waist-to-height keeps two decimals around the 0.5 cut-off', () => {
    expect(waistToHeightRatio(100, 185)).toBe(0.54);
    expect(waistToHeightRatio(91, 185)).toBe(0.49);
  });
  it('steps average leaves out today and days with nothing logged', () => {
    const rows = [
      { date: '2026-12-10', totalSteps: 50000 },
      { date: '2026-12-20', totalSteps: 8000 },
      { date: '2026-12-22', totalSteps: 12000 },
      { date: '2026-12-24', totalSteps: 300 },
    ];
    expect(averageRecentSteps(rows, '2026-12-24')).toBe(10000);
    expect(averageRecentSteps([], '2026-12-24')).toBeNull();
  });
});

describe('sleep and recovery', () => {
  it('bedtimes either side of midnight are minutes apart, not a day', () => {
    const night = (wakeDay: string, bedtime: string) => ({ wakeDay, bedtime, wake: `${wakeDay}T07:00:00` });
    const got = bedtimeWakeConsistency([
      night('2026-12-20', '2026-12-19T23:50:00'),
      night('2026-12-21', '2026-12-21T00:10:00'),
    ])!;
    expect(got).toBeCloseTo(Math.sqrt(200) / 2, 1); // bed spread 14.1 min, wake spread 0
  });
  it('says how far below normal in real percent', () => {
    const history: RecoveryDayInput[] = [48, 49, 50, 50, 50, 51, 52].map((v, i) => ({
      date: `2026-12-${10 + i}`,
      hrv: { value: v, kind: 'sdnn' },
      rhr: 60,
      sleepPerf: 90,
    }));
    const res = computeRecovery({ date: '2026-12-20', hrv: { value: 40, kind: 'sdnn' }, rhr: 60, sleepPerf: 90 }, history);
    expect(res.status === 'ready' && res.drag?.message).toBe('HRV 20% below your normal');
  });
});

describe('weight projection', () => {
  it('one heavy last day does not turn a steady loss into a gain', () => {
    const weights = Array.from({ length: 15 }, (_, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, '0')}`,
      weightKg: 95 - i * 0.1 + (i === 14 ? 1.8 : 0),
    }));
    const p = projectWeightAtDeadline({ weights, deadline: '2027-01-15', startDate: '2026-11-03', targetWeightKg: 85 });
    expect(p.recentWeeklyRateKg!).toBeLessThan(-0.2);
    expect(p.projectedKg!).toBeLessThan(94);
  });
  it('a perfect line is read exactly: 0.1 kg a day', () => {
    const weights = Array.from({ length: 15 }, (_, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, '0')}`,
      weightKg: 95 - i * 0.1,
    }));
    const p = projectWeightAtDeadline({ weights, deadline: '2026-12-25', startDate: '2026-11-03', targetWeightKg: 85 });
    expect(p.recentWeeklyRateKg).toBe(-0.7);
    expect(p.projectedKg).toBe(92.6);
  });
});
