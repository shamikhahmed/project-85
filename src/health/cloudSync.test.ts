import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayDoc } from '../../server/src/shapes';
import { db } from '../data/db';
import * as repo from '../data/repository';
import { hardSets, loadOverview, loadTarget, rhythmOf } from '../lib/overview';
import { applyDays, cleanUrl, recordsFromDays } from './cloudSync';

const at = (h: number, m = 0, d = 28) => new Date(2026, 11, d, h, m).toISOString();
const day: DayDoc = {
  date: '2026-12-28',
  updatedAt: at(20),
  google: {
    steps: 9000, restingHr: 57, hrvMs: 48,
    sleep: [{ id: 's', start: at(23, 40, 27), end: at(7, 10), nap: false, asleepMin: 420, stages: [{ stage: 'light', start: at(23, 40, 27), end: at(4) }, { stage: 'deep', start: at(4), end: at(6) }, { stage: 'awake', start: at(6), end: at(6, 20) }, { stage: 'rem', start: at(6, 20), end: at(7, 10) }] }],
    workouts: [{ id: 'g1', name: 'SQUASH', start: at(18), end: at(18, 50), kcal: 610, avgHr: 152, maxHr: 181, distanceM: null }],
  },
  strava: { workouts: [{ id: 'st1', name: 'Squash', start: at(18, 2), end: at(18, 52), kcal: null, avgHr: null, maxHr: null, distanceM: 1800 }] },
  apple: {
    steps: 8700,
    sleep: [{ id: 'a', start: at(23, 30, 27), end: at(7, 15), nap: false, asleepMin: 465, stages: [] }],
    workouts: [{ id: 'a1', name: 'Squash', start: at(18, 1), end: at(18, 49), kcal: 580, avgHr: 150, maxHr: null, distanceM: null }],
  },
};

const empty = () => Promise.all(db.tables.filter((t) => t.name !== 'settings').map((t) => t.clear()));

describe('what the server sends', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 21) });
    await repo.ensureInitialized();
    await empty();
  });

  it('turns three apps into one day, and a second sync changes nothing', async () => {
    for (let i = 0; i < 2; i++) {
      await applyDays([day]);
      expect((await repo.getStepsByDate('2026-12-28'))?.totalSteps).toBe(9000);
      const sq = await repo.getWorkoutsByDate('2026-12-28');
      expect(sq).toHaveLength(1);
      expect(sq[0]).toMatchObject({ type: 'squash', imported: true, recorded: { avgHr: 152, distanceM: 1800 } });
      expect(sq[0].recorded!.sources).toHaveLength(3);
      // Filed under the evening it began, the way typed nights are
      expect((await repo.getSleepByDate('2026-12-27'))?.asleepMin).toBe(430);
    }
  });

  it('joins a match he scored in the app instead of adding a second one', async () => {
    await repo.upsertWorkout({ date: '2026-12-28', type: 'squash', durationMin: 50, startedAt: at(18), endedAt: at(18, 50), squash: { kind: 'match', opponent: 'Ali', games: [{ me: 11, them: 7 }] } });
    await applyDays([day]);
    const sq = await repo.getWorkoutsByDate('2026-12-28');
    expect(sq).toHaveLength(1);
    expect(sq[0]).toMatchObject({ squash: { opponent: 'Ali' }, recorded: { avgHr: 152 } });
    expect(sq[0].imported).toBeFalsy();
  });

  it('drops a workout that was deleted at the source', async () => {
    await applyDays([day]);
    await applyDays([{ ...day, google: { ...day.google!, workouts: [] }, strava: {}, apple: {} }]);
    expect(await repo.getWorkoutsByDate('2026-12-28')).toHaveLength(0);
  });

  it('keeps what he typed', async () => {
    await repo.setStepsForDate('2026-12-28', 11000);
    await applyDays([day]);
    expect((await repo.getStepsByDate('2026-12-28'))?.totalSteps).toBe(11000);
  });

  it('carries every set, rally and stage through a backup and back', async () => {
    await applyDays([day]);
    await repo.saveLiftSession({ date: '2026-12-28', note: 'Plan: Leg day', startedAt: at(8), endedAt: at(9), effort: 8, exercises: [{ name: 'Leg press', sets: 1, weightKg: 140, reps: 10, setLogs: [{ kind: 'warmup', kg: 70, reps: 12 }, { kind: 'work', kg: 140, reps: 10, rpe: 9 }] }] });
    await repo.updateSettings({ syncUrl: 'https://p85.example', nextGoal: 'build' });
    const file = JSON.parse(JSON.stringify(await repo.createBackup()));
    expect(JSON.stringify(file)).not.toContain('p85-sync-key');
    await empty();
    await repo.restoreBackup(file, { mode: 'replace' });
    const lift = (await repo.getWorkoutsByDate('2026-12-28')).find((w) => w.type === 'strength')!;
    expect(lift.exercises![0].setLogs).toHaveLength(2);
    expect((await repo.getSleepByDate('2026-12-27'))?.stages?.deep).toBe(120);
    expect((await repo.getSettings()).nextGoal).toBe('build');
  });

  it('gives the screens blanks, not zeros, when there is nothing', async () => {
    const o = await loadOverview('2026-12-28');
    expect(o.score?.recovery ?? null).toBeNull();
    expect(o.lastNight).toBeUndefined();
    expect(o.bedBy).toBeNull();
    expect(o.ranges).toEqual([]);
  });

  it('shows last night and the newest reading per source', async () => {
    await applyDays([day]);
    const o = await loadOverview('2026-12-28');
    expect(o.lastNight?.asleepMin).toBe(430);
    expect(o.ranges.map((r) => r.key)).toEqual(['hrv', 'rhr', 'sleep']);
    expect(o.newest.find((n) => n.metric === 'steps')).toBeTruthy();
  });
});

describe('small rules', () => {
  it('accepts only a safe address', () => {
    expect(cleanUrl('p85-sync.me.workers.dev/')).toBe('https://p85-sync.me.workers.dev');
    expect(cleanUrl('http://p85.example')).toBeNull();
    expect(cleanUrl('not an address')).toBeNull();
  });
  it('gives the same ids every time', () => {
    expect(recordsFromDays([day]).map((r) => r.id)).toEqual(recordsFromDays([day]).map((r) => r.id));
    const ids = recordsFromDays([day]).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('counts hard sets without warm-ups, half for helpers', () => {
    const c = hardSets([{ id: 'a', date: 'd', type: 'strength', createdAt: '', updatedAt: '', exercises: [{ name: 'Smith incline press', setLogs: [{ kind: 'warmup', reps: 12 }, { kind: 'work', reps: 8 }, { kind: 'drop', reps: 12 }] }] }]);
    expect(c.get('chest')).toBe(2);
  });
  it('sees midnight as close to midnight', () => {
    const n = (h: number, m: number) => ({ bedtime: new Date(2026, 1, 1, h, m).toISOString(), wakeTime: new Date(2026, 1, 1, 7, 0).toISOString() });
    expect(rhythmOf([n(23, 50), n(0, 10), n(23, 50), n(0, 10)])).toBeLessThan(10);
    expect(rhythmOf([n(23, 50)])).toBeNull();
  });
  it('asks for less when he is worn out', () => {
    expect(loadTarget(null)).toBeNull();
    expect(loadTarget(20)![1]).toBeLessThan(loadTarget(80)![0]);
  });
});
