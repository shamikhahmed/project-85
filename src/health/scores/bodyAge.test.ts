import { describe, expect, it } from 'vitest';
import { bodyAge, BODY_AGE_SOURCES, RISK, type BodyAgeInput } from './bodyAge';

const average: BodyAgeInput = { age: 30, sex: 'male', vo2: 51.4, restingHr: 62, steps: 7000, cardioMin: 40, strengthMin: 20, sleepHours: 7, rhythmMin: 60, waistToHeight: 0.5, cigarettes: 0 };

describe('bodyAge', () => {
  it('gives your real age when every input sits at its reference', () => {
    const r = bodyAge(average);
    expect(r.bodyAge).toBeCloseTo(30, 0);
    expect(r.parts.every((p) => Math.abs(p.years) <= 0.1)).toBe(true);
  });
  it('good habits take years off, poor ones add them, within sane limits', () => {
    const good = bodyAge({ ...average, vo2: 58, restingHr: 50, steps: 11000, cardioMin: 100, strengthMin: 180, sleepHours: 7.8, rhythmMin: 25, waistToHeight: 0.46 });
    const poor = bodyAge({ ...average, vo2: 36, restingHr: 84, steps: 3000, cardioMin: 0, strengthMin: 0, sleepHours: 5.2, rhythmMin: 120, waistToHeight: 0.62, cigarettes: 15 });
    expect(good.bodyAge!).toBeLessThan(27);
    expect(good.bodyAge!).toBeGreaterThanOrEqual(22);
    expect(poor.bodyAge!).toBeGreaterThan(40);
    expect(poor.bodyAge!).toBeLessThanOrEqual(45);
  });
  it('matches the published ratio: 10 bpm is 9% risk, about 0.6 years after the overlap cut', () => {
    expect(RISK.rhr(72, average) - RISK.rhr(62, average)).toBeCloseTo(Math.log(1.09), 6);
    expect(bodyAge({ ...average, restingHr: 72 }).parts.find((p) => p.key === 'rhr')!.years).toBeCloseTo(0.6, 1);
  });
  it('never invents a number from too little data, and says what is missing', () => {
    const none = { ...average, vo2: null, restingHr: null };
    expect(bodyAge(none)).toMatchObject({ status: 'needs_data', bodyAge: null });
    expect(bodyAge({ ...none, restingHr: 60, steps: null, cardioMin: null, sleepHours: null, rhythmMin: null, waistToHeight: null, strengthMin: null }).status).toBe('needs_data');
    expect(bodyAge({ ...average, vo2: null }).missing.map((m) => m.key)).toEqual(['vo2']);
  });
  it('is less sure when inputs are missing', () => {
    expect(bodyAge({ ...average, vo2: null, waistToHeight: null }).range).toBeGreaterThan(bodyAge(average).range);
  });
  it('each input only moves the way the research says', () => {
    for (const [key, worse, better] of [['rhr', 80, 50], ['vo2', 35, 55], ['steps', 3000, 10000], ['cardio', 0, 90], ['strength', 0, 60], ['sleep', 5, 7.5], ['rhythm', 110, 20], ['waist', 0.6, 0.45], ['smoking', 10, 0]] as const)
      expect(RISK[key](worse, average), key).toBeGreaterThan(RISK[key](better, average));
    expect(Object.values(BODY_AGE_SOURCES).every((s) => /\d{4}/.test(s))).toBe(true);
  });
});
