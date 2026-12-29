import { describe, expect, it } from 'vitest';
import type { Overview } from '../lib/overview';
import type { WorkoutEntry } from '../domain/types';
import { focusCard, morningCards, reason, weekCards } from './story';

const o = (x: Partial<Overview> = {}) => ({ ranges: [], bedBy: '23:10', score: undefined, lastNight: undefined, ...x }) as unknown as Overview;
const base = { asleepMin: 0, needMin: 480, daysLeft: 17, train: null, weighedToday: true, steps: 11000, stepsTarget: 10000 };

describe('morning', () => {
  it('leaves out what has no data', () => {
    expect(morningCards({ ...base, o: o() }).map((c) => c.id)).toEqual(['focus']);
  });
  it('says how short the night was', () => {
    const c = morningCards({ ...base, o: o(), asleepMin: 380 })[0];
    expect(c.big).toBe('6:20');
    expect(c.text).toContain('1:40 short of your 8:00 goal');
  });
  it('knows which way is good', () => {
    const r = (key: 'hrv' | 'rhr', at: number) => reason({ ranges: [{ key, label: '', value: '60', at }] });
    expect(r('hrv', 80)).toContain('A good sign');
    expect(r('rhr', 80)).toContain('holds the score back');
    expect(r('rhr', 20)).toContain('A good sign');
    expect(r('hrv', 55)).toContain('normal range');
  });
  it('picks one thing to do', () => {
    expect(focusCard({ ...base, o: o(), weighedToday: false }).big).toBe('Step on the scale');
    expect(focusCard({ ...base, o: o(), asleepMin: 300 }).big).toBe('Asleep by 23:10');
    expect(focusCard({ ...base, o: o(), steps: 7400 }).big).toBe('Walk 3,000 more steps');
    expect(focusCard({ ...base, o: o(), steps: null }).big).toBe('Keep going');
    expect(focusCard({ ...base, o: o(), daysLeft: 0 }).kicker).toBe('Today');
  });
});

describe('week', () => {
  const lift = (date: string, kg: number) => ({ id: date, date, type: 'strength', exercises: [{ name: 'Lat pulldown', setLogs: [{ kind: 'work', kg, reps: 10 }] }] }) as unknown as WorkoutEntry;
  const w = { from: '2026-12-21', workouts: [], weights: [], steps: [], asleep: [], targetKg: 90, bests: [] };
  it('is empty with no logs', () => expect(weekCards(w)).toEqual([]));
  it('compares averages of two weeks and ignores days outside', () => {
    const c = weekCards({ ...w, weights: [{ date: '2026-12-15', kg: 94 }, { date: '2026-12-22', kg: 93.2 }, { date: '2026-12-28', kg: 80 }] })[0];
    expect(c.big).toBe('-0.8');
    expect(c.text).toContain('3.2 kg to your goal');
  });
  it('adds up the lifting', () => {
    const c = weekCards({ ...w, workouts: [lift('2026-12-14', 50), lift('2026-12-22', 60)] })[0];
    expect(c.big).toBe('600');
    expect(c.text).toContain('20% more');
  });
});
