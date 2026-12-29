import { lbToKg } from '../domain/gym';
import { describe, expect, it } from 'vitest';
import type { SetLog } from '../domain/types';
import { LIBRARY } from '../domain/exerciseLibrary';
import { liftOf, loadable, step } from './kit';
import { StrengthModel } from './strength';
import { nextSet, prescribe, type Last, type Today } from './prescribe';

const ok: Today = { recovery: 60, sleepHours: 7.5 };
const set = (kg: number, reps: number, rpe?: number): SetLog => ({ kind: 'work', kg, reps, ...(rpe ? { rpe } : {}) });
const day = (i: number) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);

/** A lifter with a real strength we know. He does what he is told, or all he can. */
function live(name: string, truth: (d: number) => number, sessions: number, range: [number, number], says = true, seed = 1) {
  const m = new StrengthModel(90);
  let last: Last = null;
  let r = seed;
  const noise = () => ((r = (r * 16807) % 2147483647) / 2147483647 - 0.5) * 0.05;
  const out: { kg: number; reps: number; asked: number; could: number }[] = [];
  for (let i = 0; i < sessions; i++) {
    const t = prescribe(m, name, range, ok, last);
    const one = truth(i * 4) * (1 + noise());
    const sets: SetLog[] = [];
    let ask = { kg: t.kg!, reps: t.reps };
    for (let k = 0; k < 3; k++) {
      const could = Math.max(1, Math.floor(30 * ((one * (1 - k * 0.02)) / ask.kg - 1)));
      const reps = Math.min(could, ask.reps);
      sets.push({ ...set(ask.kg, reps, says ? Math.max(5, 10 - (could - reps)) : undefined), plan: { ...ask } });
      out.push({ kg: ask.kg, reps, asked: ask.reps, could });
      const n = nextSet(m, name, range, sets, ok);
      if (n) ask = { kg: n.kg!, reps: n.reps };
    }
    m.learn(name, sets, day(i * 4));
    last = [...sets].sort((a, b) => b.kg! - a.kg! || b.reps! - a.reps!)[0];
  }
  return { m, out };
}

describe('weight coach', () => {
  it('finds a stronger or weaker man within a few sessions', () => {
    for (const [one, seed] of [[110, 3], [70, 5], [50, 9]] as const) {
      const { m, out } = live('Barbell bench press', () => one, 7, [6, 10], true, seed);
      expect(Math.abs(m.estimate('Barbell bench press').oneRep / one - 1)).toBeLessThan(0.08);
      const end = out.at(-1)!;
      expect(end.could).toBeGreaterThanOrEqual(5);
      expect(end.could).toBeLessThanOrEqual(14);
    }
  });
  it('keeps adding weight as he gets stronger, even if he never says how hard it was', () => {
    const { out } = live('Barbell bench press', (d) => 90 * (1 + d * 0.0022), 24, [6, 10], false);
    expect(out.at(-1)!.kg).toBeGreaterThan(out[12].kg);
    expect(out.slice(9).filter((s) => s.reps < 5).length).toBeLessThanOrEqual(4);
  });
  it('starts careful: the first ever weight is one he can do', () => {
    const m = new StrengthModel(90);
    for (const [n, lo, hi] of [['Barbell bench press', 28, 50], ['Dumbbell lateral raise', 3, 7.5], ['Lat pulldown', 35, 52.5], ['Leg press', 80, 140], ['Dumbbell curl', 6, 10]] as const) {
      const t = prescribe(m, n, [8, 12], ok, null);
      expect(t.kg!, n).toBeGreaterThanOrEqual(lo);
      expect(t.kg!, n).toBeLessThanOrEqual(hi);
      expect(t.move).toBe('find');
    }
  });
  it('lifting more than asked raises that lift most, its neighbours next, the rest a little', () => {
    const base = new StrengthModel(90);
    const m = new StrengthModel(90);
    const names = ['Incline dumbbell press', 'Dumbbell bench press', 'Seated dumbbell shoulder press', 'Leg press'];
    for (const x of [base, m]) for (let i = 0; i < 4; i++) for (const n of names) x.learn(n, [set(prescribe(x, n, [8, 12], ok, null).kg!, 10, 8)], day(i * 3));
    const before = names.map((n) => m.estimate(n).oneRep);
    const t = prescribe(m, names[0], [8, 12], ok, null).kg!;
    m.learn(names[0], [set(t * 1.2, 12, 8)], day(14));
    const gain = names.map((n, i) => m.estimate(n).oneRep / before[i] - 1);
    expect(gain[0]).toBeGreaterThan(0.05);
    expect(gain[0]).toBeGreaterThan(gain[1]);
    expect(gain[1]).toBeGreaterThan(gain[3]);
    expect(gain[3]).toBeGreaterThan(0);
  });
  it('one typing slip does not ruin the plan', () => {
    const { m } = live('Lat pulldown', () => 80, 8, [8, 12]);
    const before = m.estimate('Lat pulldown').oneRep;
    m.learn('Lat pulldown', [set(550, 10, 8)], day(40));
    expect(m.estimate('Lat pulldown').oneRep / before).toBeLessThan(1.25);
  });
  it('goes lighter after a bad night, in an easy week and on tired legs, and says why', () => {
    const { m } = live('Leg press', () => 200, 6, [8, 12]);
    const last = { kg: 145, reps: 10, rpe: 8 };
    const normal = prescribe(m, 'Leg press', [8, 12], ok, last);
    for (const t of [{ recovery: 22, sleepHours: 5 }, { recovery: 60, sleepHours: 7, deload: true }, { recovery: 60, sleepHours: 7, muscle: 0.9 }]) {
      const x = prescribe(m, 'Leg press', [8, 12], t, last);
      expect(x.kg!).toBeLessThan(normal.kg!);
      expect(x.why).toMatch(/lighter/);
    }
  });
  it('changes the next set from the one just done', () => {
    const { m } = live('Incline dumbbell press', () => 34, 6, [8, 12]);
    const easy = nextSet(m, 'Incline dumbbell press', [8, 12], [set(20, 12, 6)], ok)!;
    expect(easy.kg!).toBeGreaterThan(20);
    const hard = nextSet(m, 'Incline dumbbell press', [8, 12], [set(27.5, 4, 10)], ok)!;
    expect(hard.kg!).toBeLessThan(27.5);
    const right = nextSet(m, 'Incline dumbbell press', [8, 12], [set(22.5, 10, 8)], ok)!;
    expect(right.kg).toBe(22.5);
  });
  it('only asks for weights his gym has', () => {
    expect(loadable(11, 'dumbbell')).toBe(10);
    expect(step(7, 'dumbbell', 1)).toBe(7.5);
    expect(step(10, 'dumbbell', 1)).toBe(12.5);
    expect(step(60, 'barbell', 1)).toBe(62.5);
    expect(step(1, 'dumbbell', -1)).toBe(1);
  });
  it('earns a big first step on a light cable with reps first', () => {
    const m = new StrengthModel(90);
    const ten = lbToKg(10);
    for (let i = 0; i < 4; i++) m.learn('Cable reverse fly', [{ kind: 'work', kg: ten, reps: 14, rpe: 9 }], day(i * 3));
    const t = prescribe(m, 'Cable reverse fly', [8, 12], ok, { kg: ten, reps: 14, rpe: 9 });
    expect(t.kg).toBe(ten);
    expect(t.reps).toBe(15);
    expect(t.why).toContain('15 lb');
    for (let i = 4; i < 9; i++) m.learn('Cable reverse fly', [{ kind: 'work', kg: ten, reps: 18, rpe: 9 }], day(i * 3));
    expect(prescribe(m, 'Cable reverse fly', [8, 12], ok, { kg: ten, reps: 18, rpe: 9 }).kg).toBe(lbToKg(15));
  });
  it('handles pull-ups, holds and bodyweight moves', () => {
    const m = new StrengthModel(90);
    const p = prescribe(m, 'Pull-up', [5, 8], ok, null);
    expect(p.kg).toBeNull();
    expect(p.reps).toBeGreaterThanOrEqual(1);
    m.learn('Pull-up', [{ kind: 'work', reps: 12, rpe: 9 }], day(0));
    expect(prescribe(m, 'Pull-up', [5, 8], ok, { reps: 12, rpe: 9 }).kg!).toBeGreaterThan(0);
    expect(prescribe(m, 'Plank', [30, 60], ok, { reps: 40 })).toMatchObject({ timed: true, reps: 45 });
    expect(prescribe(m, 'Hanging knee raise', [8, 15], ok, { reps: 10 })).toMatchObject({ kg: null, reps: 11 });
  });
  it('knows something sensible about every exercise in the library', () => {
    const m = new StrengthModel(89);
    for (const e of LIBRARY) {
      const t = prescribe(m, e.name, [8, 12], ok, null);
      expect(Number.isFinite(t.reps), e.name).toBe(true);
      if (t.kg != null) expect(t.kg / 89, `${e.name} ${t.kg}`).toBeLessThan(liftOf(e.name).share);
    }
  });
});
