/** Turns strength into "this weight, this many reps", and changes its mind after every set. */
import { loadText } from '../domain/gym';
import type { SetLog } from '../domain/types';
import { liftOf, loadable, step } from './kit';
import { readSet, StrengthModel } from './strength';

export interface Today {
  /** 0–100, null when unknown */
  recovery: number | null;
  sleepHours: number | null;
  /** Load multiplier for this muscle: tired legs after squash and so on */
  muscle?: number;
  /** An easy week */
  deload?: boolean;
  /** Reps to leave: 2 normally, 1 when it is time to push */
  rir?: number;
}
export interface Target {
  kg: number | null;
  reps: number;
  /** Seconds for holds */
  timed: boolean;
  why: string;
  /** What changed since last time */
  move: 'up' | 'same' | 'down' | 'find';
  sure: boolean;
  /** Suggested number of working sets to drop or add */
  setsDelta: number;
}

const REPS = (one: number, kg: number) => 30 * (one / kg - 1);

export function dayFactor(t: Today): { k: number; why: string | null } {
  if (t.deload) return { k: 0.87, why: 'Easy week, so everything is lighter' };
  let k = t.muscle ?? 1;
  let why = k < 0.97 ? 'This muscle is still tired, so a little lighter' : null;
  if (t.recovery != null && t.recovery < 34) {
    k *= 0.94;
    why = `Recovery is ${t.recovery}, so a little lighter today`;
  } else if (t.sleepHours != null && t.sleepHours < 5.5) {
    k *= 0.96;
    why = 'Short night, so a little lighter today';
  }
  return { k, why };
}

/** Last time on this lift: the best working set. */
export type Last = { kg?: number; reps?: number; rpe?: number } | null;

export function prescribe(model: StrengthModel, name: string, range: [number, number], today: Today, last: Last): Target {
  const l = liftOf(name);
  const [lo, hi] = range;
  const setsDelta = today.deload ? -1 : today.recovery != null && today.recovery < 34 ? -1 : 0;
  if (l.timed) {
    const s = Math.min(90, (last?.reps ?? 25) + (last ? 5 : 5));
    return { kg: null, reps: s, timed: true, why: last ? 'Five seconds longer than last time' : 'Stop when your hips drop', move: last ? 'up' : 'find', sure: true, setsDelta };
  }
  if (l.assist) {
    const [kg, reps] = last?.kg == null ? [loadable(model.bodyKg * 0.36, l.kit), lo] : (last.reps ?? 0) >= hi ? [step(last.kg, l.kit, -1), lo] : [last.kg, Math.max(lo, (last.reps ?? lo) + 1)];
    return { kg, reps, timed: false, why: last?.kg == null ? 'This weight helps you up. More weight is easier' : kg < last.kg ? 'Less help this time, so it is harder' : 'Same help, one more rep', move: last ? 'up' : 'find', sure: !!last, setsDelta };
  }
  // Logged in kilos before the machines switched to pounds: read it as the nearest plate on the stack.
  if (l.kit === 'pounds' && last?.kg != null) last = { ...last, kg: loadable(last.kg, 'pounds') };
  const est = model.estimate(name);
  const { k, why: dayWhy } = dayFactor(today);
  const rir = today.rir ?? 2;
  if (l.kit === 'body' && !l.own) {
    const r = last?.reps ? Math.min(hi + 5, last.reps + (last.rpe != null && last.rpe >= 9.5 ? 0 : 1)) : lo;
    return { kg: null, reps: r, timed: false, why: last ? (r > last.reps! ? 'One more rep than last time' : 'Same again, cleaner') : 'Slow and controlled', move: last ? 'up' : 'find', sure: true, setsDelta };
  }
  const sure = est.sessions > 0;
  // First time on a lift: start a little under the guess, more so when the guess is loose.
  const one = Math.max(1, est.oneRep) * k * (sure ? 1 : 1 - Math.min(0.16, est.sd * 0.55));
  const ownKg = l.own * model.bodyKg;
  const forReps = (r: number) => (one + ownKg) / (1 + (r + rir) / 30) - ownKg;
  const repsAt = (w: number) => Math.floor(REPS(one + ownKg, w + ownKg) - rir + 0.35);
  if (l.own && forReps(lo) < 0) {
    const r = Math.max(1, repsAt(0));
    return { kg: null, reps: Math.min(hi, r), timed: false, why: r < lo ? 'As many clean ones as you can. A band is fine.' : 'Your own weight is enough today', move: last ? 'same' : 'find', sure, setsDelta };
  }

  let kg = loadable(forReps((lo + hi) / 2), l.kit);
  /** The next bar on the rack is far heavier: earn it with more reps first */
  let wait = false;
  if (last?.kg != null && sure) {
    // Stay on last time's weight until he owns it, then go up one step at a time, unless he proved more.
    const lastR = repsAt(last.kg);
    if (lastR >= hi + 1 && k >= 0.97) {
      const next = step(last.kg, l.kit, 1);
      kg = Math.max(next, loadable(forReps(hi), l.kit, false));
      // One jump is 12% at most, 25% when he called it easy
      const cap = last.rpe != null && last.rpe <= 6 ? 1.25 : 1.12;
      if (kg > last.kg * cap) kg = Math.max(next, loadable(last.kg * cap, l.kit, false));
      if (kg > last.kg * 1.25 && repsAt(kg) < Math.min(lo, 6) && (last.reps ?? 0) < hi + 6) {
        kg = last.kg;
        wait = true;
      }
    } else if (lastR >= lo - 1 && k >= 0.97) kg = last.kg;
    else if (kg >= last.kg && k < 0.97) kg = step(last.kg, l.kit, -1);
  }
  const fair = Math.min(hi, Math.max(Math.min(lo, 5), repsAt(kg)));
  let reps = wait ? Math.min(hi + 6, Math.max(hi, (last?.reps ?? hi) + 1)) : fair;
  let move: Target['move'] = 'same';
  let why: string;
  if (!sure) {
    move = 'find';
    why = est.sd < 0.17 ? 'Worked out from your other lifts. Tell me how it feels.' : 'A first guess from your bodyweight. Tell me how it feels.';
  } else if (last?.kg != null && kg > last.kg) {
    move = 'up';
    why = `You had more in you at ${loadText(name, last.kg)}. Go up.`;
  } else if (last?.kg != null && kg < last.kg) {
    move = 'down';
    why = dayWhy ?? `${loadText(name, last.kg)} was too heavy for ${lo} reps. Build back up.`;
  } else if (wait) {
    move = 'up';
    why = `The next bar is ${loadText(name, step(kg, l.kit, 1))}, a big jump. Add reps first.`;
  } else {
    // Same weight: ask for one more rep than last time, as long as it is realistic.
    if (last?.reps && k >= 0.97) reps = Math.min(hi, Math.max(lo, Math.min(last.reps + 1, fair + 1)));
    move = last?.reps && reps > last.reps ? 'up' : 'same';
    why = dayWhy ?? (last?.reps && reps > last.reps ? 'Same weight, one more rep' : last?.reps ? 'Same as last time. Make it cleaner.' : 'Right in the middle of your range');
  }
  return { kg, reps, timed: false, why, move, sure, setsDelta };
}

/** After a set: what the next one should be, from what he just did. */
export function nextSet(model: StrengthModel, name: string, range: [number, number], done: SetLog[], today: Today): { kg: number | null; reps: number; why: string } | null {
  const l = liftOf(name);
  const work = done.filter((s) => s.kind !== 'warmup');
  const s = work.at(-1);
  if (!s?.reps) return null;
  if (l.timed || (l.kit === 'body' && !l.own)) return { kg: s.kg ?? null, reps: Math.max(1, s.reps - (s.rpe != null && s.rpe >= 9.5 ? 2 : 0)), why: '' };
  if (l.assist) {
    const kg = s.kg ?? 0;
    if (s.reps < range[0]) return { kg: step(kg, l.kit, 1), reps: range[0], why: 'Add some help and keep it clean.' };
    return s.reps >= range[1] && s.rpe != null && s.rpe <= 7 ? { kg: step(kg, l.kit, -1), reps: range[0], why: 'That was easy. Take some help off.' } : { kg, reps: s.reps, why: '' };
  }
  const seen = readSet(l, s, model.bodyKg);
  if (!seen) return null;
  const ownKg = l.own * model.bodyKg;
  const rir = today.rir ?? 2;
  // What he can do right now, a touch less for the next set because this one tired him.
  const one = Math.exp(seen.y) * (s.rpe != null && s.rpe >= 9.5 ? 0.965 : 0.985);
  const [lo, hi] = range;
  const at = (w: number) => Math.floor(REPS(one, w + ownKg) - rir + 0.35);
  let kg = s.kg ?? 0;
  let why = '';
  if (s.rpe != null && s.rpe <= 7 && at(kg) >= hi) {
    const up = step(kg, l.kit, 1);
    if (up > kg * 1.25 && at(up) < Math.min(lo, 6) && s.reps < hi + 6) return { kg, reps: Math.min(hi + 6, s.reps + 1), why: 'Easy, but the next bar is a big jump. Add a rep.' };
    const fit = loadable(one / (1 + (hi + rir) / 30) - ownKg, l.kit, false);
    kg = Math.max(up, Math.min(fit, loadable(kg * (s.rpe <= 6 ? 1.3 : 1.12) || up, l.kit, false)));
    why = 'That was easy. Go heavier.';
  } else if (at(kg) < lo - 1) {
    const fit = loadable(one / (1 + (lo + rir) / 30) - ownKg, l.kit, false);
    if (fit < kg) {
      kg = Math.max(0, fit);
      why = 'Take some off and keep the reps clean.';
    }
  }
  return { kg: l.own && kg <= 0 ? null : kg, reps: Math.min(hi, Math.max(Math.min(lo, 4), at(kg))), why };
}
