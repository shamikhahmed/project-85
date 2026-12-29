import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import * as repo from '../data/repository';
import { learnAll } from '../coach/strength';
import { prescribe } from '../coach/prescribe';
import { unitOf, toUnit, atGym } from '../domain/gym';
import { muscleRecovery } from '../domain/muscleRecovery';
import { EXERCISE_BY_ID, LIBRARY_MUSCLE_INDEX } from '../domain/exerciseLibrary';
import { hevyName, readHevy } from './hevy';
import { readFile, saveIncoming } from './bringIn';

const H = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"\n';
const row = (t: string, ex: string, i: number, kg: number, reps: number, kind = 'normal') => `"Evening, workout ""x""","14 Dec 2026, ${t}","14 Dec 2026, 20:32","","${ex}",,"",${i},"${kind}",${kg},${reps},,,\n`;
const FILE = H + row('20:11', 'Preacher Curl (Machine)', 0, 38.56, 12) + row('20:11', 'Preacher Curl (Machine)', 1, 52.16, 6) + row('19:31', 'Bench Press (Barbell)', 0, 20, 15, 'warmup') + row('19:31', 'Bench Press (Barbell)', 1, 50, 6) + row('19:33', 'Chest Press (Machine)', 0, 45.36, 6);

describe('Hevy file', () => {
  it('makes one gym visit of an evening, in order, with real units', () => {
    const [d, ...rest] = readHevy(FILE);
    expect(rest).toEqual([]);
    expect(d.date).toBe('2026-12-14');
    expect(d.exercises.map((e) => e.name)).toEqual(['Barbell bench press', 'Machine chest press', 'Machine curl']);
    expect(d.exercises[0]).toMatchObject({ sets: 1, weightKg: 50, reps: 6 });
    expect([unitOf('Machine curl'), toUnit('Machine curl', 52.16)]).toEqual(['lb', 115]);
  });
  it('knows what he did on 29 December, and the app has it all at his gym', () => {
    const got = ['Lat Pulldown (Cable)', 'Seal Row (Dumbbell)', 'Seated Cable Row - V Grip (Cable)', 'Triceps Pushdown', 'Reverse Grip Triceps Pushdown', 'Overhead Triceps Extension (Cable)', 'Back Extension (Weighted Hyperextension)'].map(hevyName);
    const known = new Set([...EXERCISE_BY_ID.values()].map((e) => e.name));
    for (const n of got) expect([n, known.has(n), atGym(n)]).toEqual([n, true, true]);
    expect([unitOf('Machine row'), toUnit('Machine row', 63.5), unitOf('Back extension')]).toEqual(['lb', 140, 'kg']);
  });
  it('curls count for biceps recovery', () => {
    const day = readHevy(H + row('20:11', 'EZ Bar Biceps Curl', 0, 30, 12))[0];
    const r = muscleRecovery([{ id: 'x', type: 'strength', createdAt: day.startedAt, updatedAt: day.startedAt, ...day }], new Date(2026, 11, 15, 20, 32), LIBRARY_MUSCLE_INDEX);
    expect(r.find((m) => m.id === 'biceps')).toMatchObject({ pct: 50, lastDate: '2026-12-14' });
  });
  it('names it does not know still read well, and a wrong file says so', () => {
    expect(hevyName('Landmine Thing (Barbell)')).toBe('Barbell landmine thing');
    expect(hevyName('Bicep Curl (Cable)')).toBe('Cable curl');
    expect(() => readHevy('a,b\n1,2')).toThrow(/not a Hevy/);
  });
  it('sets the weights the coach asks for', () => {
    const d = readHevy(FILE)[0];
    const m = learnAll([{ id: 'x', type: 'strength', createdAt: d.startedAt, updatedAt: d.startedAt, date: d.date, exercises: d.exercises }], 93);
    const t = prescribe(m, 'Barbell bench press', [6, 10], { recovery: 70, sleepHours: 8 }, { kg: 50, reps: 6 });
    expect(t.kg!).toBeGreaterThanOrEqual(45);
    expect(t.kg!).toBeLessThanOrEqual(52.5);
  });
  it('adds once, never twice, and keeps what he typed', async () => {
    await repo.saveLiftSession({ date: '2026-12-14', note: 'Plan: Mine', exercises: [{ name: 'Barbell bench press', weightKg: 55, reps: 5 }], startedAt: '2026-12-14T14:00:00Z', endedAt: '2026-12-14T15:00:00Z' });
    const x = readFile(JSON.stringify({ p90: 'profile', heightCm: 180, finalWeightKg: 80, supplements: [{ name: 'Creatine', timing: 'post' }], week: ['rest', 'squash', 'squash', 'squash', 'backTri', 'squash', 'rest'], hevy: FILE }));
    expect(await saveIncoming(x, '2026-12-15')).toEqual({ added: 1, already: 0 });
    expect(await saveIncoming(x, '2026-12-15')).toEqual({ added: 0, already: 1 });
    const all = (await repo.getWorkoutsByDate('2026-12-14')).flatMap((w) => w.exercises!);
    expect(all.filter((e) => e.name === 'Barbell bench press').map((e) => e.weightKg)).toEqual([55]);
    const s = await repo.getSettings();
    expect([s.heightCm, s.finalWeightKg, s.supplements!.length, s.routines!.at(-1)!.days[4]]).toEqual([180, 80, 1, 'backTri']);
  });
  it('does not add a day twice when an older version named an exercise differently', async () => {
    await repo.saveLiftSession({ date: '2026-12-11', note: 'From Hevy', exercises: [{ name: 'Dumbbell seal row', weightKg: 45.36, reps: 15 }], startedAt: '2026-12-11T14:00:00Z', endedAt: '2026-12-11T15:00:00Z' });
    expect(await saveIncoming(readFile((H + row('19:52', 'Seal Row (Dumbbell)', 0, 45.36, 15)).replaceAll('14 Dec', '11 Dec')), '2026-12-12')).toEqual({ added: 0, already: 1 });
  });
  it('the new JKSC exercises can be done there', () => {
    for (const id of ['decline-bb', 'assisted-pull-up', 'assisted-dip', 'seated-leg-press', 'hip-adduction', 'bayesian-curl', 'one-arm-cable-row', 'cable-twist']) expect(atGym(EXERCISE_BY_ID.get(id)!.name), id).toBe(true);
  });
  it('asks for less help, not more, on the assisted machines', () => {
    const m = learnAll([], 93);
    const n = 'Assisted pull-up machine';
    const t = prescribe(m, n, [6, 10], { recovery: 70, sleepHours: 8 }, { kg: 36.287, reps: 10 });
    expect(t.kg!).toBeLessThan(36.2);
  });
});
