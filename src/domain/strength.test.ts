import { describe, expect, it } from 'vitest';
import { e1rm, strengthProgress } from './strength';
import type { WorkoutEntry } from './types';

type Set3 = [date: string, kg: number | undefined, reps: number | undefined];
const logs = (name: string, sets: Set3[]): WorkoutEntry[] =>
  sets.map(([date, weightKg, reps]) => ({
    id: date + name, date, type: 'strength', exercises: [{ name, weightKg, reps }], createdAt: '', updatedAt: '',
  }));
const one = (sets: Set3[], today = '2027-01-10') => strengthProgress(logs('Bench', sets), today)[0];

describe('estimated 1-rep max', () => {
  it('uses Epley up to 10 reps and refuses anything above', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(60, 10)).toBe(80);
    expect(e1rm(60, 11)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
    expect(e1rm(60, undefined)).toBeNull();
  });
});

describe('lift trend', () => {
  it('needs three sessions before judging', () => {
    expect(one([['2026-12-14', 50, 8], ['2026-12-21', 40, 8]]).status).toBe('new');
  });

  it('sees a lift going up', () => {
    expect(one([['2026-12-14', 50, 6], ['2026-12-21', 50, 7], ['2026-12-28', 50, 8]]).status).toBe('up');
  });

  it('flags a stall only after 3 sessions and 14 days without a best', () => {
    const flat: Set3[] = [['2026-12-14', 50, 8], ['2026-12-18', 50, 8], ['2026-12-21', 50, 7], ['2026-12-24', 50, 8]];
    expect(one(flat, '2026-12-24').status).toBe('steady');
    expect(one(flat, '2026-12-28').status).toBe('stalled');
  });

  it('flags two sessions more than 5% down', () => {
    expect(one([['2026-12-14', 60, 8], ['2026-12-21', 50, 8], ['2026-12-28', 50, 8]]).status).toBe('slipping');
  });

  it('does not read the deload week as lost strength', () => {
    const l = one([['2026-11-16', 60, 6], ['2026-11-23', 60, 7], ['2026-11-30', 36, 8], ['2026-12-02', 36, 8], ['2026-12-08', 60, 8]], '2026-12-09');
    expect(l.status).toBe('up');
    expect(l.points.filter((p) => p.deload)).toHaveLength(2);
  });

  it('tracks high-rep lifts by weight and counts extra reps as progress', () => {
    const l = one([['2026-12-14', 10, 12], ['2026-12-21', 10, 13], ['2026-12-28', 10, 15]]);
    expect(l.metric).toBe('weight');
    expect(l.status).toBe('up');
  });

  it('tracks bodyweight lifts by reps and ignores empty logs', () => {
    expect(one([['2026-12-14', undefined, 8], ['2026-12-21', undefined, 12]])).toMatchObject({ metric: 'reps', best: { value: 12 } });
    expect(strengthProgress(logs('Bench', [['2026-12-14', undefined, undefined]]), '2026-12-20')).toEqual([]);
  });

  it('puts lifts that need attention first and merges names by case', () => {
    const all = [
      ...logs('Row', [['2026-12-14', 50, 6], ['2026-12-21', 50, 8]]),
      ...logs('Press', [['2026-12-14', 60, 8], ['2026-12-21', 50, 8], ['2026-12-28', 50, 8]]),
      ...logs('press', [['2027-01-02', 50, 8]]),
    ];
    const r = strengthProgress(all, '2027-01-03');
    expect(r.map((l) => l.name)).toEqual(['Press', 'Row']);
    expect(r[0].points).toHaveLength(4);
  });
});
