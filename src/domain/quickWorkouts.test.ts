import { describe, expect, it } from 'vitest';
import { QUICK_WORKOUTS, quickPlayerExercises } from './quickWorkouts';
import { SHOULDER_RISK } from './workoutBuilder';
import { EXERCISE_BY_ID } from './exerciseLibrary';
import { buildPlayerSteps, holdSeconds, stepAnnouncement } from './workoutPlayer';
import { parseRestSeconds } from './restTimer';

/** Rough running time: timed moves as written, about 3.5 s per rep (both sides), plus the rests. */
function estimate(id: string): number {
  const steps = buildPlayerSteps(quickPlayerExercises(QUICK_WORKOUTS.find((w) => w.id === id)!));
  const sec = steps.reduce((s, x) => {
    const sides = /each/.test(x.reps) ? 2 : 1;
    const work = holdSeconds(x.reps) ?? Number(x.reps.match(/\d+/)![0]) * 3.5;
    return s + work * sides + x.restSec + 8; // 8 s to get into position
  }, 0);
  return sec / 60;
}

describe('quick workouts', () => {
  it('have unique ids and rests the player can read', () => {
    expect(new Set(QUICK_WORKOUTS.map((w) => w.id)).size).toBe(QUICK_WORKOUTS.length);
    for (const w of QUICK_WORKOUTS) for (const e of quickPlayerExercises(w)) expect(parseRestSeconds(e.rest), w.id).toBe(w.restSec);
  });

  it('take roughly the time on the label', () => {
    for (const w of QUICK_WORKOUTS) {
      const t = estimate(w.id);
      expect(t, `${w.id}: ${t.toFixed(1)} min`).toBeGreaterThan(w.minutes * 0.8);
      expect(t, `${w.id}: ${t.toFixed(1)} min`).toBeLessThan(w.minutes * 1.2);
    }
  });

  it('alternate in circuits and stay together in straight sets', () => {
    const names = (id: string) => buildPlayerSteps(quickPlayerExercises(QUICK_WORKOUTS.find((w) => w.id === id)!)).map((s) => s.name);
    expect(new Set(names('core').slice(0, 4)).size).toBe(4);
    expect(new Set(names('dumbbells').slice(0, 3)).size).toBe(1);
  });

  it('keep risky shoulder moves out', () => {
    const risky = new Set([...SHOULDER_RISK].map((id) => EXERCISE_BY_ID.get(id)?.name.toLowerCase()));
    for (const w of QUICK_WORKOUTS) for (const m of w.moves) expect(risky.has(m.name.toLowerCase()), m.name).toBe(false);
  });

  it('are announced properly', () => {
    const [first] = buildPlayerSteps(quickPlayerExercises(QUICK_WORKOUTS[0]));
    expect(stepAnnouncement(first)).toBe('Bodyweight squat. Round 1 of 3. 12 reps.');
    expect(stepAnnouncement({ ...first, reps: '30 sec' })).toBe('Bodyweight squat. Round 1 of 3. 30 sec.');
    expect(stepAnnouncement({ ...first, setLabel: 'Set 1', setNo: 1, setCount: 3, reps: '8-12' })).toBe('Bodyweight squat. Set 1, 1 of 3. 8 to 12 reps.');
  });

  it('reads timed doses', () => {
    expect([holdSeconds('30 sec'), holdSeconds('25 sec each'), holdSeconds('3 min'), holdSeconds('12'), holdSeconds('10 each side')]).toEqual([30, 25, 180, null, null]);
  });
});
