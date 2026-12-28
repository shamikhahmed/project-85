import { describe, expect, it } from 'vitest';
import type { WorkoutEntry } from '../domain/types';
import { MUSCLE_GROUPS } from '../domain/muscleRecovery';
import { EXERCISE_BY_ID } from '../domain/exerciseLibrary';
import { move3dFor } from '../move3d/names';
import { learnAll, StrengthModel } from './strength';
import { buildSession, easyWeek, FOCUS, focusById, pickToday, rowFor, SLOTS, stuck, weekSets } from './plan';

const w = (date: string, names: string[], kg = 20, reps = 10, type: WorkoutEntry['type'] = 'strength'): WorkoutEntry => ({ id: date + names[0], date, type, createdAt: date, updatedAt: date, durationMin: 45, exercises: names.map((name) => ({ name, weightKg: kg, reps, setLogs: Array.from({ length: 4 }, () => ({ kind: 'work' as const, kg, reps, rpe: 8 })) })) });
const fresh = MUSCLE_GROUPS.map((g) => ({ id: g.id, label: g.label, pct: 100, lastDate: null }));
const ctx = (history: WorkoutEntry[], today: string, recovery: number | null = 70) => ({ model: learnAll(history, 90), history, today, recovery, muscles: fresh, hrMax: 190 });

describe('planner', () => {
  it('uses only real exercises that have a 3D movement', () => {
    for (const [k, s] of Object.entries(SLOTS)) for (const id of [...s.ladder, s.alt]) {
      expect(EXERCISE_BY_ID.get(id), `${k} ${id}`).toBeTruthy();
      expect(move3dFor(EXERCISE_BY_ID.get(id)!.name), id).toBeTruthy();
    }
  });
  it('adds shoulders and abs to a chest day when they are behind', () => {
    const s = buildSession(focusById('chestBi')!, ctx([], '2026-12-28'));
    expect(s.added).toEqual(['sideDelt', 'abs']);
    expect(s.rows.filter((r) => r.extra)).toHaveLength(2);
    expect(s.cardio?.minutes).toBe(20);
  });
  it('does not add them again once they are done, or on a bad day', () => {
    const h = [w('2026-12-28', ['Dumbbell lateral raise', 'Cable lateral raise', 'Machine lateral raise', 'Kneeling cable crunch', 'Hanging knee raise', 'Machine crunch', 'Reverse pec deck', 'Face pull', 'Standing calf raise'])];
    expect(buildSession(focusById('backTri')!, ctx(h, '2026-12-29')).added).not.toContain('sideDelt');
    expect(buildSession(focusById('chestBi')!, ctx([], '2026-12-28', 20)).added).toEqual([]);
  });
  it('moves him to harder exercises as he gets stronger, and says so', () => {
    const start = rowFor('flatPress', { model: new StrengthModel(90), sessions: new Map(), easy: false });
    expect(start.name).toBe('Machine chest press');
    const h = Array.from({ length: 10 }, (_, i) => w(new Date(Date.UTC(2026, 9, 1 + i * 4)).toISOString().slice(0, 10), ['Dumbbell bench press'], 34 + i * 0.5, 10));
    const r = rowFor('flatPress', { model: learnAll(h, 90), sessions: new Map([['push', 10]]), easy: false });
    expect(r.name).toBe('Barbell bench press');
    expect(r.note).toMatch(/next step up/);
  });
  it('changes a lift that has been stuck for weeks', () => {
    const h = Array.from({ length: 10 }, (_, i) => w(new Date(Date.UTC(2026, 9, 1 + i * 6)).toISOString().slice(0, 10), ['Lat pulldown'], 55, 10));
    const m = learnAll(h, 90);
    expect(stuck(m, 'Lat pulldown')).toBe(true);
    expect(rowFor('vertical', { model: m, sessions: new Map([['pull', 8]]), easy: false }).name).toBe('Close-grip pulldown');
  });
  it('swaps squash and back day around when he does', () => {
    const h = [w('2026-12-28', ['Incline dumbbell press', 'Dumbbell curl', 'Dumbbell bench press', 'Cable curl'])];
    const tired = fresh.map((m) => (m.id === 'chest' || m.id === 'biceps' ? { ...m, pct: 30 } : m));
    const tue = pickToday({ planned: 'squash', history: h, today: '2026-12-29', muscles: tired });
    expect(tue.best.id).toBe('squash');
    expect(tue.next!.id).not.toBe('chestBi');
    const wed = pickToday({ planned: 'chestBi', history: h, today: '2026-12-29', muscles: tired });
    expect(wed.best.id).not.toBe('chestBi');
  });
  it('offers shoulders on a day off when they were skipped', () => {
    const h = [w('2026-12-28', ['Incline dumbbell press', 'Dumbbell bench press', 'Pec deck', 'EZ-bar curl', 'Incline dumbbell curl', 'Hammer curl']), w('2026-12-30', ['Lat pulldown', 'Seated cable row', 'Straight-arm pulldown', 'Machine row', 'Rope pushdown', 'Overhead cable extension', 'Skull crusher']), w('2027-01-01', ['Leg press', 'Leg extension', 'Romanian deadlift', 'Seated leg curl', 'Hack squat'])];
    const sat = pickToday({ planned: 'rest', history: h, today: '2027-01-02', muscles: fresh });
    expect(sat.next?.id).toBe('shoulders');
  });
  it('plans an easy week after six hard ones', () => {
    const h = Array.from({ length: 6 }, (_, k) => [0, 2, 4].map((d) => w(new Date(Date.UTC(2026, 10, 2 + k * 7 + d)).toISOString().slice(0, 10), ['Leg press'], 100))).flat();
    expect(easyWeek(h, '2026-12-14')).toBe(true);
    expect(easyWeek(h.slice(3), '2026-12-14')).toBe(false);
  });
  it('counts helpers for half and warm-ups for nothing', () => {
    const s = weekSets([w('2026-12-28', ['Incline dumbbell press'])], '2026-12-28');
    expect(s.chest).toBe(4);
    expect(s.triceps).toBe(2);
  });
  it('every routine builds', () => {
    for (const f of FOCUS) {
      const b = buildSession(f, ctx([], '2026-12-30'));
      expect(b.rows.length).toBeGreaterThanOrEqual(3);
      expect(new Set(b.rows.map((r) => r.name)).size, f.id).toBe(b.rows.length);
      expect(b.minutes).toBeLessThanOrEqual(95);
    }
  });
});

describe('swapping days', () => {
  it('offers the neighbour day when squash is off', () => {
    const { best, next } = pickToday({ planned: 'squash', near: ['chestBi', 'backTri'], history: [], today: '2026-12-29', muscles: [{ id: 'chest', pct: 30 }, { id: 'biceps', pct: 40 }] as never });
    expect(best.id).toBe('squash');
    expect(next?.id).toBe('backTri');
  });
});
