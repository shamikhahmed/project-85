import { describe, expect, it } from 'vitest';
import { isStandardGame, matchResult, parseGames, squashStats } from './squash';
import { muscleRecovery } from './muscleRecovery';
import type { SquashSession, WorkoutEntry } from './types';

const w = (date: string, games: [number, number][], opponent?: string, kind: SquashSession['kind'] = 'match'): WorkoutEntry => ({
  id: date, date, type: 'squash', durationMin: 50, perceivedEffort: 8, createdAt: `${date}T18:00:00Z`, updatedAt: `${date}T18:00:00Z`,
  squash: { kind, opponent, games: games.map(([me, them]) => ({ me, them })) },
});

describe('squash scores', () => {
  it('knows a PAR-11 game', () => {
    expect(isStandardGame({ me: 11, them: 9 })).toBe(true);
    expect(isStandardGame({ me: 12, them: 14 })).toBe(true);
    expect(isStandardGame({ me: 11, them: 10 })).toBe(false);
    expect(isStandardGame({ me: 15, them: 8 })).toBe(false);
  });

  it('skips blank rows and refuses half-filled or level games', () => {
    expect(parseGames([{ me: '11', them: '4' }, { me: '', them: '' }])).toEqual({ games: [{ me: 11, them: 4 }], error: null });
    expect(parseGames([{ me: '11', them: '' }]).error).toMatch(/Game 1/);
    expect(parseGames([{ me: '11', them: '4' }, { me: '9', them: '9' }]).error).toMatch(/Game 2/);
  });

  it('counts a match by games, and an unscored one as neither', () => {
    expect(matchResult(w('2026-12-15', [[11, 4], [5, 11], [11, 9]]).squash!)).toBe('won');
    expect(matchResult(w('2026-12-15', [[11, 4], [5, 11]]).squash!)).toBe('drawn');
    expect(matchResult(w('2026-12-15', []).squash!)).toBe('unscored');
  });
});

describe('squash record', () => {
  const rows = [
    w('2026-12-01', [[4, 11]], 'Ali'),
    w('2026-12-10', [[11, 4]], 'ali '),
    w('2026-12-12', []),
    w('2026-12-13', [], undefined, 'drills'),
    w('2026-12-15', [[11, 4], [11, 8]], 'Sara'),
  ];
  const s = squashStats(rows, '2026-12-17');

  it('adds up wins, games, streak and opponents', () => {
    expect([s.won, s.lost, s.drawn]).toEqual([2, 1, 0]);
    expect([s.gamesWon, s.gamesPlayed]).toEqual([3, 4]);
    expect(s.streak).toEqual({ result: 'won', n: 2 });
    expect(s.opponents[0]).toMatchObject({ won: 1, lost: 1 });
    expect(s.opponents).toHaveLength(2);
  });

  it('counts the last 7 days and survives squash logged without a score', () => {
    expect(s.weekSessions).toBe(3); // 12, 13, 15 Dec (window starts on the 11th)
    const bare: WorkoutEntry = { ...rows[0], squash: undefined };
    expect(squashStats([bare], '2026-12-17').sessions).toHaveLength(1);
  });

  it('puts the legs, not the chest, into recovery', () => {
    const grid = muscleRecovery([rows[4]], new Date('2026-12-16T18:00:00Z'));
    expect(grid.find((g) => g.id === 'quads')!.pct).toBe(33);
    expect(grid.find((g) => g.id === 'chest')!.pct).toBeNull();
  });
});
