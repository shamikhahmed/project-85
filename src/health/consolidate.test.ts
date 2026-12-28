import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../data/db';
import * as repo from '../data/repository';
import { activityType, dayTotal, mergeActivities, nights, type Activity, type SleepRow } from './consolidate';
import { projectHealthRecordsIntoApp } from './projectHealthIntoApp';
import type { HealthMetricRecord } from './types';

const DAY = '2026-12-28';
const at = (hhmm: string, day = DAY) => `${day}T${hhmm}:00`;
let n = 0;
const rec = (app: string, metricId: string, value: number, from: string, to: string, over: Partial<HealthMetricRecord> = {}): HealthMetricRecord => ({
  id: `r${++n}`, metricId, category: 'activity', value, unit: 'x', originalValue: value, originalUnit: 'x', startAt: from, endAt: to,
  timeZone: null, ingestedAt: at('23:00'), provider: 'apple_health', deviceName: null, sourceApp: app, sourceRecordId: `s${n}`, kind: 'imported',
  quality: 'high', deletedAt: null, createdAt: at('23:00'), updatedAt: at('23:00'), ...over,
});

describe('steps from several apps', () => {
  it('counts one walk once when the phone and the band both saw it', () => {
    const t = dayTotal([rec('iPhone', 'steps', 6000, at('08:00'), at('09:00')), rec('Google Health', 'steps', 6200, at('08:00'), at('09:00'))], 'steps', DAY);
    expect(t?.value).toBe(6200);
    expect(t?.sources).toEqual(['Fitbit Air']);
  });

  it('fills only the hours the band missed', () => {
    const t = dayTotal(
      [
        rec('Google Health', 'steps', 3000, at('08:00'), at('09:00')),
        rec('iPhone', 'steps', 2900, at('08:00'), at('09:00')),
        rec('iPhone', 'steps', 1500, at('18:00'), at('19:00')), // band on its charger
      ],
      'steps',
      DAY,
    );
    expect(t?.value).toBe(4500);
    expect(t?.sources).toEqual(['Fitbit Air', 'iPhone']);
  });

  it('shares a long sample out over the hours it covers', () => {
    const t = dayTotal([rec('iPhone', 'steps', 2000, at('08:30'), at('09:30')), rec('Google Health', 'steps', 900, at('09:00'), at('10:00'))], 'steps', DAY);
    expect(t?.value).toBe(1900); // half an hour of phone, then the band
  });

  it('keeps the band day total when the phone counted a little more', () => {
    const t = dayTotal([rec('Google Health', 'steps', 9000, at('00:00'), at('23:59')), rec('iPhone', 'steps', 9900, at('00:00'), at('23:59'))], 'steps', DAY);
    expect(t?.value).toBe(9000);
  });

  it('what was typed always wins', () => {
    const t = dayTotal([rec('Google Health', 'steps', 9000, at('00:00'), at('23:59')), rec('p85', 'steps', 9500, at('00:00'), at('23:59'), { provider: 'manual' })], 'steps', DAY);
    expect(t).toMatchObject({ value: 9500, sources: ['You'] });
  });
});

describe('sleep from several apps', () => {
  const s = (app: string, stage: string | null, from: string, to: string): SleepRow => ({ provider: 'apple_health', sourceApp: app, deviceName: null, metricId: stage === 'awake' ? 'sleep_awake' : 'sleep_asleep', startAt: from, endAt: to, stage });

  it('one night, not two', () => {
    const out = nights([s('Google Health', null, at('02:00'), at('10:00')), s('Bevel', null, at('02:05'), at('09:55'))]);
    expect(out).toHaveLength(1);
    expect(out[0].asleepMinutes).toBe(480);
    expect(out[0].source).toBe('Fitbit Air');
  });

  it('leaves awake time out and reports stages', () => {
    const [nt] = nights([
      s('Google Health', 'light', at('02:00'), at('04:00')),
      s('Google Health', 'deep', at('04:00'), at('05:30')),
      s('Google Health', 'awake', at('05:30'), at('06:00')),
      s('Google Health', 'rem', at('06:00'), at('08:00')),
    ]);
    expect(nt.asleepMinutes).toBe(330);
    expect(nt.stages).toEqual({ light: 120, deep: 90, rem: 120, awake: 30 });
  });

  it('uses another app when the band only caught part of the night', () => {
    const [nt] = nights([s('Google Health', null, at('07:00'), at('10:00')), s('iPhone', null, at('02:00'), at('10:00'))]);
    expect(nt.source).toBe('iPhone');
  });

  it('an afternoon nap does not replace the night', () => {
    const out = nights([s('Google Health', null, at('02:00'), at('09:00')), s('Google Health', null, at('15:00'), at('16:00'))]);
    expect(out.map((x) => x.asleepMinutes)).toEqual([420]);
  });
});

describe('workouts from several apps', () => {
  const a = (provider: Activity['provider'], app: string, name: string, from: string, to: string, over: Partial<Activity> = {}): Activity => ({
    id: `${app}-${from}`, provider, sourceApp: app, name, type: activityType(name), startAt: from, endAt: to, ...over,
  });

  it('squash on the band, Strava and Bevel is one match', () => {
    const out = mergeActivities([
      a('apple_health', 'Google Health', 'Workout', at('19:02'), at('19:58'), { avgHr: 152, kcal: 610 }),
      a('strava', 'Strava', 'Squash', at('19:00'), at('20:00'), { kcal: 700 }),
      a('apple_health', 'Bevel', 'Cardio', at('19:01'), at('19:59'), { avgHr: 149 }),
      a('apple_health', 'Google Health', 'Walk', at('19:20'), at('19:32')),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ type: 'squash', avgHr: 152, kcal: 610, minutes: 56 });
    expect(out[0].sources).toEqual(['Fitbit Air', 'Strava', 'Bevel']);
  });

  it('takes distance from GPS and keeps separate workouts apart', () => {
    const out = mergeActivities([
      a('apple_health', 'Google Health', 'Walking', at('07:00'), at('07:40'), { distanceM: 2900 }),
      a('strava', 'Strava', 'Walk', at('07:00'), at('07:41'), { distanceM: 3150 }),
      a('apple_health', 'Google Health', 'Strength training', at('18:00'), at('19:00')),
    ]);
    expect(out.map((o) => o.type)).toEqual(['walking', 'strength']);
    expect(out[0].distanceM).toBe(3150);
  });

  it('two workouts that only touch stay two', () => {
    const out = mergeActivities([a('strava', 'Strava', 'Run', at('07:00'), at('07:30')), a('strava', 'Strava', 'Weight training', at('07:25'), at('08:25'))]);
    expect(out).toHaveLength(2);
  });
});

describe('saved on the right day, once', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });
  const wk = (app: string, activity: string, from: string, to: string, provider: HealthMetricRecord['provider'] = 'apple_health') =>
    rec(app, 'workout', 60, from, to, { provider, provenanceJson: JSON.stringify({ activity, avgHr: app === 'Google Health' ? 150 : null }) });

  it('a recording joins the match logged here and never adds a second one, however often it syncs', async () => {
    await repo.upsertWorkout({ date: DAY, type: 'squash', durationMin: 45, perceivedEffort: 8, squash: { kind: 'match', opponent: 'Ali', games: [{ me: 11, them: 7 }] } });
    const rows = [wk('Google Health', 'Workout', at('19:00'), at('19:50'))];
    await projectHealthRecordsIntoApp(rows);
    await projectHealthRecordsIntoApp([...rows, wk('Strava', 'Squash', at('19:01'), at('19:52'), 'strava')]);
    const all = await repo.getWorkoutsByDate(DAY);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ durationMin: 45, perceivedEffort: 8, recorded: { avgHr: 150, sources: ['Fitbit Air', 'Strava'] } });
  });

  it('an unlogged workout appears by itself, keeps the effort added to it, and folds into a later log', async () => {
    const rows = [wk('Google Health', 'Strength training', at('18:00'), at('19:00'))];
    await projectHealthRecordsIntoApp(rows);
    const [auto] = await repo.getWorkoutsByDate(DAY);
    expect(auto).toMatchObject({ type: 'strength', imported: true, durationMin: 60 });
    await repo.upsertWorkout({ ...auto, perceivedEffort: 9 });
    await projectHealthRecordsIntoApp(rows);
    expect((await repo.getWorkoutsByDate(DAY)).map((w) => [w.id, w.perceivedEffort])).toEqual([[auto.id, 9]]);
    await repo.saveLiftSession({ date: DAY, note: 'Plan: Back', exercises: [{ name: 'Row', weightKg: 50, reps: 8 }], startedAt: at('18:03'), endedAt: at('18:58') });
    await projectHealthRecordsIntoApp(rows);
    const all = await repo.getWorkoutsByDate(DAY);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ notes: 'Plan: Back', recorded: { avgHr: 150 } });
  });

  it('files last night under yesterday evening, where the app looks for it', async () => {
    await projectHealthRecordsIntoApp([
      rec('Google Health', 'sleep_asleep', 420, at('02:00'), at('09:00'), { stage: 'light' }),
      rec('Google Health', 'sleep_awake', 20, at('09:00'), at('09:20')),
    ]);
    expect(await repo.getSleepByDate('2026-12-27')).toMatchObject({ asleepMin: 420, stages: { awake: 20 } });
  });
});
