import { describe, expect, it } from 'vitest';
import type { WorkoutEntry } from '../domain/types';
import { buildLive, hardCount, lastSets, plates, problem, toExercises, volume, warmupSteps } from './live';
import { gameOver, gamesWon, matchStats, newMatch, point, scores, serving, undo, winner, type MatchState, type Side } from './rally';

const w = (date: string, ex: WorkoutEntry['exercises']): WorkoutEntry => ({ id: date, date, type: 'strength', exercises: ex, createdAt: date, updatedAt: date });
const row = { name: 'Smith incline press', planName: 'Smith incline press', code: '1', muscle: 'Chest', rest: '2 min.', cues: [], alts: [], sets: [['Warm-up', '12', ''], ['Set 1', '8-10', ''], ['Top set', '6-8', '']] };

describe('live workout', () => {
  it('fills each set from the same set last time', () => {
    const history = [w('2026-12-21', [{ name: 'Smith Incline Press', weightKg: 60, reps: 7, setLogs: [{ kind: 'warmup', kg: 30, reps: 12 }, { kind: 'work', kg: 55, reps: 9 }, { kind: 'work', kg: 60, reps: 7 }] }])];
    const s = buildLive({ date: '2026-12-28', title: 'Chest', note: 'Plan: Chest', rows: [row], history });
    expect(s.exercises[0].sets.map((x) => [x.kind, x.kg, x.reps])).toEqual([['warmup', '30', '12'], ['work', '55', '9'], ['work', '60', '7']]);
    expect(s.exercises[0].restSec).toBe(120);
  });
  it('uses old single-set logs, and never invents a warm-up weight from them', () => {
    const history = [w('2026-12-21', [{ name: 'Smith incline press', weightKg: 60, reps: 7, sets: 1 }])];
    expect(lastSets(history, 'smith incline press', '2026-12-28')).toEqual([{ kind: 'work', kg: 60, reps: 7 }]);
    const s = buildLive({ date: '2026-12-28', title: 'C', note: 'n', rows: [row], history });
    expect(s.exercises[0].sets.map((x) => x.kg)).toEqual(['', '60', '60']);
  });
  it('saves only finished sets, keeps the best one in the old fields, leaves warm-ups out of the totals', () => {
    const s = buildLive({ date: '2026-12-28', title: 'C', note: 'n', rows: [row], history: [] });
    s.exercises[0].sets = [
      { kind: 'warmup', kg: '30', reps: '12', rpe: null, done: true },
      { kind: 'work', kg: '57,5', reps: '9', rpe: 8, done: true },
      { kind: 'work', kg: '60', reps: '5', rpe: null, done: true },
      { kind: 'drop', kg: '40', reps: '12', rpe: null, done: false },
    ];
    const ex = toExercises(s);
    expect(ex[0]).toMatchObject({ sets: 2, weightKg: 57.5, reps: 9 });
    expect(ex[0].setLogs).toHaveLength(3);
    expect(volume(ex)).toBe(Math.round(57.5 * 9 + 300));
    expect(hardCount(ex)).toBe(2);
  });
  it('allows bodyweight, refuses a set with no reps', () => {
    const base = { kind: 'work' as const, rpe: null, done: false };
    expect(problem({ ...base, kg: '', reps: '12' })).toBeNull();
    expect(problem({ ...base, kg: '60', reps: '' })).toMatch(/reps/);
    expect(problem({ ...base, kg: '900', reps: '5' })).toMatch(/too high/);
  });
  it('works out plates and warm-ups', () => {
    expect(plates(100)).toEqual({ each: [25, 15], left: 0 });
    expect(plates(61)).toEqual({ each: [20], left: 1 });
    expect(warmupSteps(60)).toEqual([{ kg: 25, reps: 10 }, { kg: 35, reps: 6 }, { kg: 47.5, reps: 3 }]);
  });
});

const play = (s: string, m = newMatch()): MatchState => [...s].reduce((x, c, i) => point(x, (c === 'm' ? 'me' : 'them') as Side, i * 10_000), m);

describe('squash scoring', () => {
  it('ends at 11 with two clear, and plays on from 10-all', () => {
    expect(gameOver(play('m'.repeat(11)).games[0])).toBe('me');
    const ten = play('mt'.repeat(10));
    expect(gameOver(ten.games[0])).toBeNull();
    expect(gameOver(play('m', ten).games[0])).toBeNull();
    expect(scores(play('mm', ten))).toEqual([{ me: 12, them: 10 }]);
    expect(gameOver(play('mm', ten).games[0])).toBe('me');
  });
  it('starts the next game by itself and stops after three', () => {
    let m = play('m'.repeat(11) + 't'.repeat(11) + 'm'.repeat(11));
    expect(gamesWon(m)).toEqual({ me: 2, them: 1 });
    m = play('m'.repeat(11), m);
    expect(winner(m)).toBe('me');
    expect(point(m, 'them')).toBe(m);
  });
  it('gives the serve to whoever won the rally, swapping boxes', () => {
    expect(serving(newMatch())).toEqual({ by: 'me', box: 'R' });
    expect(serving(play('m'))).toEqual({ by: 'me', box: 'L' });
    expect(serving(play('mm'))).toEqual({ by: 'me', box: 'R' });
    expect(serving(play('mt'))).toEqual({ by: 'them', box: 'R' });
    expect(serving(play('mtt'))).toEqual({ by: 'them', box: 'L' });
    expect(serving(play('mttm'))).toEqual({ by: 'me', box: 'R' });
  });
  it('undoes across the start of a game', () => {
    const m = play('m'.repeat(11) + 't');
    expect(scores(undo(m))).toEqual([{ me: 11, them: 0 }]);
    expect(scores(undo(undo(m)))).toEqual([{ me: 10, them: 0 }]);
    expect(scores(undo(newMatch()))).toEqual([]);
  });
  it('counts runs and points won on serve', () => {
    expect(matchStats(play('mmtmm'), 0, 40 * 60_000)).toEqual({ minutes: 40, rallies: 5, bestRun: 2, servePct: 75 });
  });
});
