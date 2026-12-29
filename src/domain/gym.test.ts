import { afterEach, describe, expect, it } from 'vitest';
import { FOCUS, rowFor, SLOTS } from '../coach/plan';
import { learnAll } from '../coach/strength';
import plan from './trainingPlan.json';
import { liftOf, step, type Group } from '../coach/kit';
import { prescribe } from '../coach/prescribe';
import { atGym, forGym, fromUnit, GYM_ITEMS, gymLibrary, kitFor, lbToKg, loadText, setGym, toUnit, unitOf } from './gym';
import { quickForGym } from './quickWorkouts';
import { gymSession, SESSIONS } from './sessions';
import { SQUASH_COOLDOWN, SQUASH_WARMUP } from './squash';
import { candidatesFor } from './workoutBuilder';
import { orderedAlternatives } from './exerciseSwap';
import { LIBRARY, MUSCLES } from './exerciseLibrary';

afterEach(() => setGym(undefined));

const everything = () => {
  const out: string[] = [];
  for (const kg of [0.6, 1, 1.25, 1.6])
    for (const n of [0, 6, 12, 30]) {
      const model = learnAll([], 90);
      model.groupLevel = () => kg;
      const sessions = new Map<Group, number>((['push', 'shoulders', 'pull', 'arms', 'triceps', 'legs', 'hinge', 'core', 'calves'] as Group[]).map((g) => [g, n]));
      for (const s of Object.keys(SLOTS) as (keyof typeof SLOTS)[]) {
        const r = rowFor(s, { model, sessions, easy: false });
        out.push(r.name, ...r.alts);
      }
    }
  for (const k of Object.keys(SESSIONS)) for (const e of gymSession(k)) out.push(e.name, ...(e.blockB ? [e.blockB] : []), ...orderedAlternatives(e.alts, '', 'busy'));
  for (const w of quickForGym()) out.push(...w.moves.map((m) => m.name));
  for (const k of ['warmupBase', 'warmupUpper', 'warmupLower', 'cooldownUpper', 'cooldownLower'] as const) out.push(...(plan as unknown as Record<string, string[][]>)[k].map((r) => forGym(r[0])));
  out.push(...[...SQUASH_WARMUP, ...SQUASH_COOLDOWN].map((r) => forGym(r[0])));
  for (const m of MUSCLES) out.push(...candidatesFor(m.id, 'gym').map((e) => e.name));
  return [...new Set(out)];
};

describe('only what JKSC has', () => {
  it('never plans, swaps or lists anything else', () => {
    expect(everything().filter((n) => !atGym(n))).toEqual([]);
  });
  it('still holds when he says the two unsure leg machines are not there', () => {
    setGym({ legExt: false, legCurl: false, assist: false });
    expect(everything().filter((n) => !atGym(n))).toEqual([]);
    expect(everything()).not.toContain('Seated leg curl');
  });
  it('brings a machine back when he says it is there', () => {
    expect(atGym('Hack squat')).toBe(false);
    setGym({ hack: true });
    expect(atGym('Hack squat')).toBe(true);
    expect(gymLibrary().some((e) => e.name === 'Hack squat')).toBe(true);
  });
  it('names a real item for every exercise', () => {
    const ids = new Set(GYM_ITEMS.map((i) => i.id));
    for (const e of LIBRARY) {
      const k = kitFor(e.name);
      if (k) expect(ids.has(k), e.name).toBe(true);
      if (e.equip === 'machine' || e.equip === 'cable' || e.equip === 'smith' || (e.equip === 'band' && e.id !== 'pallof-press')) expect(k, e.name).not.toBeNull();
    }
  });
  it('keeps every muscle trainable, and no session has the same exercise twice', () => {
    for (const m of MUSCLES) expect(gymLibrary().filter((e) => e.primary === m.id).length, m.id).toBeGreaterThanOrEqual(3);
    const model = learnAll([], 90);
    for (const n of [0, 3, 10, 30]) for (const f of FOCUS) {
      const names = f.slots.map((s) => rowFor(s, { model, sessions: new Map([['shoulders', n], ['pull', n], ['push', n], ['arms', n], ['triceps', n], ['legs', n], ['hinge', n], ['core', n], ['calves', n]] as [Group, number][]), easy: false }).name);
      expect(new Set(names).size, `${f.id} ${n} ${names}`).toBe(names.length);
    }
  });
  it('shows machines in pounds and free weights in kilos, without drifting', () => {
    for (const n of ['Lat pulldown', 'Machine chest press', 'Rope pushdown', 'Leg extension', 'Hip abduction machine', 'Assisted chin-up machine', 'Cable lateral raise']) expect(unitOf(n), n).toBe('lb');
    for (const n of ['Incline dumbbell press', 'EZ-bar curl', 'Smith incline press', 'Leg press', 'Barbell back squat', 'Pull-up']) expect(unitOf(n), n).toBe('kg');
    for (let lb = 5; lb <= 600; lb += 5) expect(toUnit('Lat pulldown', fromUnit('Lat pulldown', lb))).toBe(lb);
    expect(loadText('Lat pulldown', lbToKg(145))).toBe('145 lb');
    expect(loadText('EZ-bar curl', 27.5)).toBe('27.5 kg');
  });
  it('asks only for weights that exist on a pound stack', () => {
    const model = learnAll([], 90);
    for (const n of ['Lat pulldown', 'Pec deck', 'Seated leg curl', 'Cable curl']) {
      const t = prescribe(model, n, [8, 12], { recovery: 70, sleepHours: 8, deload: false }, null);
      expect(toUnit(n, t.kg!) % 5, n).toBe(0);
      const old = prescribe(model, n, [8, 12], { recovery: 70, sleepHours: 8, deload: false }, { kg: 60, reps: 9 });
      expect(toUnit(n, old.kg!) % 5, `${n} from kilos`).toBe(0);
      const up = step(t.kg!, liftOf(n).kit, 1);
      expect(toUnit(n, up) - toUnit(n, t.kg!)).toBe(5);
    }
  });
});
