import { describe, expect, it } from 'vitest';
import type { WorkoutEntry } from './types';
import { assessReadiness, dayLoad, sleepFactor } from './readiness';

const sq = (durationMin: number, perceivedEffort: number): WorkoutEntry => ({
  id: 'x', date: '2026-12-17', type: 'squash', durationMin, perceivedEffort, createdAt: '', updatedAt: '',
});

describe('readiness', () => {
  it('needs at least two inputs', () => {
    const r = assessReadiness({ sleepHours: 8, notes: undefined, yesterday: null, todayKind: 'lift' });
    expect(r.level).toBe('unknown');
    expect(r.score).toBeNull();
  });

  it('fresh, rested and no load reads good', () => {
    const r = assessReadiness({ sleepHours: 8, notes: { soreness: 1, energyLevel: 4 }, yesterday: [], todayKind: 'lift' });
    expect(r).toMatchObject({ level: 'good', score: 100, inputs: 4, advice: 'Train as planned.' });
  });

  it('short sleep, sore and drained after hard squash reads low with reasons', () => {
    const r = assessReadiness({ sleepHours: 5, notes: { soreness: 4, energyLevel: 1 }, yesterday: [sq(60, 9)], todayKind: 'lift' });
    expect(r.level).toBe('low');
    expect(r.reasons).toEqual(['Short sleep (5 h)', 'Very sore', 'Low energy', 'Hard session yesterday']);
    expect(r.advice).toMatch(/10% lighter/);
  });

  it('missing inputs do not drag the score down', () => {
    const full = assessReadiness({ sleepHours: 8, notes: { soreness: 1, energyLevel: 4 }, yesterday: null, todayKind: 'lift' });
    expect(full.score).toBe(100);
    expect(full.inputs).toBe(3);
  });

  it('sleep factor and load are monotonic', () => {
    expect(sleepFactor(5)).toBeLessThan(sleepFactor(6));
    expect(sleepFactor(9)).toBe(1);
    expect(dayLoad([sq(50, 8)])).toBe(400);
  });
});
