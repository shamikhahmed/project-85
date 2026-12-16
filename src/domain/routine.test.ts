import { describe, expect, it } from 'vitest';
import { DEFAULT_WEEK, ROUTINE_START, routineVersions, weekNotes, weekOn, weeklyHits, withWeek, type RoutineWeek } from './routine';
import { macrosFor, sessionFor } from './plan';
import { SESSIONS, SESSION_CARDIO, lightenLegs, squashBefore } from './sessions';
import { createDefaultSettings } from './defaults';
import { skipOptions } from './skipDay';
import { loggedSetRow } from '../lib/trainingLog';
import { parseRestSeconds } from './restTimer';
import type { WorkoutEntry } from './types';

const at = (from: string, n: number) => {
  const d = new Date(`${from}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const squash = (durationMin?: number, perceivedEffort?: number) =>
  ({ id: 'a', date: '2026-12-17', type: 'squash', durationMin, perceivedEffort, createdAt: '', updatedAt: '' }) as WorkoutEntry;

describe('weekly routine', () => {
  it('runs the squash week from Monday 14 Dec', () => {
    const keys = Array.from({ length: 7 }, (_, i) => sessionFor(at(ROUTINE_START, i)).key);
    expect(keys).toEqual(['chestBi', 'squash', 'backTri', 'squash', 'legDay', 'rest', 'rest']);
  });

  it('leaves every earlier day on the original split, whatever is saved', () => {
    const routines = [{ from: '2026-11-10', days: Array(7).fill('rest') }];
    expect(sessionFor('2026-12-09', routines).key).toBe('legs');
    expect(sessionFor('2026-12-12', routines).key).toBe('saturday');
  });

  it('a new week applies from its day on, and the old one still answers for the past', () => {
    const next: RoutineWeek = ['rest', 'push', 'pull', 'legs', 'rest', 'squash', 'rest'];
    const r = withWeek(undefined, '2026-12-23', next);
    expect(weekOn('2026-12-22', r)).toEqual(DEFAULT_WEEK);
    expect(sessionFor('2026-12-23', r).key).toBe('legs');
    // Saving twice on one day keeps one version.
    expect(withWeek(r, '2026-12-23', DEFAULT_WEEK)).toHaveLength(2);
  });

  it('ignores broken saved data', () => {
    for (const bad of [null, 'x', [{ from: 'soon', days: DEFAULT_WEEK }], [{ from: '2026-12-20', days: ['legs'] }], [{ from: '2026-12-20', days: Array(7).fill('yoga') }], [null]]) {
      expect(routineVersions(bad)).toEqual([{ from: ROUTINE_START, days: DEFAULT_WEEK }]);
    }
  });

  it('birthday week: lighter, rest on Thursday, pump on Friday', () => {
    expect(sessionFor('2027-01-11').note).toMatch(/70%/);
    expect(sessionFor('2027-01-14').key).toBe('rest');
    expect(sessionFor('2027-01-15').note).toMatch(/pump/);
  });

  it('squash days eat like training days, weekends like rest days', () => {
    const s = createDefaultSettings();
    expect(macrosFor(s, '2026-12-15')).toMatchObject({ kind: 'squash', calories: s.calorieTarget });
    expect(macrosFor(s, '2026-12-19').calories).toBe(s.calorieTarget - 400);
  });

  it('hits chest, back, shoulders and arms twice on the default week', () => {
    const hits = Object.fromEntries(weeklyHits(DEFAULT_WEEK).map((h) => [h.group, h.days]));
    expect(hits).toMatchObject({ Chest: 2, Back: 2, Shoulders: 2, Arms: 2, Legs: 1 });
    expect(weekNotes(DEFAULT_WEEK)).toEqual([]);
  });

  it('warns about legs before squash and weeks without rest', () => {
    const notes = weekNotes(['squash', 'chestBi', 'legDay', 'squash', 'backTri', 'squash', 'legDay']);
    expect(notes.join(' ')).toMatch(/Tue–Wed: squash on sore legs/);
    expect(notes.join(' ')).toMatch(/Sat–Sun: squash on sore legs/);
    expect(notes.join(' ')).toMatch(/No rest day/);
  });
});

describe('squash-week sessions', () => {
  it('have unique codes, real pairs, readable rests and cardio', () => {
    for (const key of ['chestBi', 'backTri', 'legDay']) {
      const list = SESSIONS[key];
      const codes = list.map((e) => e.code);
      expect(new Set(codes).size, key).toBe(codes.length);
      for (const e of list) {
        expect(parseRestSeconds(e.rest), e.name).not.toBeNull();
        const partner = e.pair?.match(/with (\d[AB])/)?.[1];
        if (partner) expect(codes, e.name).toContain(partner);
      }
      expect(SESSION_CARDIO[key]).toBeDefined();
    }
  });

  it('carry the agreed extras', () => {
    const muscles = (k: string) => SESSIONS[k].map((e) => e.muscle).join(' | ');
    expect(muscles('chestBi')).toMatch(/Side delts/);
    expect(muscles('backTri')).toMatch(/Rear delts/);
    expect(muscles('legDay')).toMatch(/chest/i);
    expect(muscles('legDay')).toMatch(/lats/i);
  });

  it('leg day after squash: three lifts lose one set, the logged set stays', () => {
    const full = SESSIONS.legDay;
    const light = lightenLegs(full);
    const total = (l: typeof full) => l.reduce((n, e) => n + e.sets.length, 0);
    expect(total(full) - total(light)).toBe(3);
    light.forEach((e, i) => expect(loggedSetRow(e.sets)).toEqual(loggedSetRow(full[i].sets)));
  });

  it('judges yesterday by the log first, the plan second', () => {
    expect(squashBefore([squash(50, 8)], true, false)).toEqual({ light: true, reason: 'logged' });
    expect(squashBefore([squash(30, 4)], true, false)).toEqual({ light: false, reason: 'easy' });
    expect(squashBefore([], true, false).light).toBe(true);
    expect(squashBefore([], true, true).light).toBe(false);
    expect(squashBefore([], false, false).light).toBe(false);
  });
});

describe('skipping in the squash week', () => {
  const pick = (d: string) => skipOptions(d)!.find((o) => o.recommended)!.choice;
  it('gives one clear pick per day', () => {
    for (let i = 0; i < 5; i++) expect(skipOptions(at(ROUTINE_START, i))!.filter((o) => o.recommended)).toHaveLength(1);
  });
  it('moves leg day to Saturday, merges chest before squash, and just drops a match', () => {
    expect(pick('2026-12-18')).toBe('tomorrow');
    expect(pick('2026-12-14')).toBe('merge');
    expect(pick('2026-12-17')).toBe('drop');
    expect(skipOptions('2026-12-17')!.some((o) => o.choice === 'merge')).toBe(false);
  });
});
