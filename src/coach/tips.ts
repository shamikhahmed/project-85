/** Short advice for his body, only from what is really logged. A tip with nothing behind it is never made. */
import type { Muscle } from '../move3d/poses';
import type { WorkoutEntry } from '../domain/types';
import { MUSCLE_NAME, SHAPE, WEEK_SETS, weekSets } from './plan';

export type TipArea = 'body' | 'sleep' | 'recovery' | 'train';
export interface Tip {
  id: string;
  area: TipArea;
  title: string;
  text: string;
  to?: string;
  /** Higher comes first */
  weight: number;
}
export interface TipInput {
  today: string;
  history: WorkoutEntry[];
  recovery: number | null;
  sleepHours: number | null;
  /** Minutes his bed and wake times move */
  rhythm: number | null;
  bedBy: string | null;
  /** Average of the last full days */
  steps: number | null;
  stepsTarget: number;
  waist: { date: string; cm: number } | null;
  waistBefore: { date: string; cm: number } | null;
  shouldersCm: number | null;
  heightCm: number | null;
  inches: boolean;
  weighIns7: number;
  /** What would lower body age most */
  age: { label: string; next: string; years: number } | null;
}
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** What to do about a muscle that is behind */
const FIX: Partial<Record<Muscle, string>> = {
  sideDelt: 'Three sets of lateral raises take eight minutes and do the most for a V shape.', lats: 'Pulldowns first, while you are fresh. Wide lats make the waist look smaller.', chest: 'Start with an incline press. The upper part gives the square look.',
  abs: 'Cable crunches at the end of any session. Three sets are enough.', biceps: 'Add one curl to your next pull or chest day.', triceps: 'Rope pushdowns at the end of any press day.', rearDelt: 'Reverse pec deck, three sets. It pulls the shoulders back.',
  midBack: 'One seated row, chest tall, pause at the belly.', quads: 'Leg press twice this week, or one good leg day.', hamstrings: 'Seated leg curls after legs. Squash uses them hard.', glutes: 'Hip thrusts or lunges on your next leg day.', calves: 'Calf raises between sets of anything else.',
};

export function tipsFor(i: TipInput): Tip[] {
  const out: Tip[] = [];
  const len = (cm: number) => (i.inches ? `${(cm / 2.54).toFixed(1)} inches` : `${Math.round(cm * 10) / 10} cm`);
  const add = (t: Tip) => out.push(t);
  const weekday = (new Date(`${i.today}T12:00:00`).getDay() + 6) % 7;

  if (i.waist && i.heightCm) {
    const half = i.heightCm / 2;
    if (i.waist.cm > half) add({ id: 'waist', area: 'body', weight: 6, to: '/shape', title: `Get the waist under ${len(half)}`, text: `It is ${len(i.waist.cm)}. Under half your height is the healthy line. Love handles are the last to go, so watch the tape and not the mirror.` });
    else add({ id: 'waist', area: 'body', weight: 2, to: '/shape', title: 'Your waist is under half your height', text: 'That is the healthy side of the line. Now build the shoulders and back above it.' });
  }
  if (i.waist && i.waistBefore) {
    const d = Math.round((i.waist.cm - i.waistBefore.cm) * 10) / 10;
    if (d <= -1) add({ id: 'waistDown', area: 'body', weight: 7, title: `Waist down ${len(Math.abs(d))}`, text: `Since ${i.waistBefore.date.split('-').reverse().slice(0, 2).join('/')}. That is fat going. Change nothing.` });
  }
  if (!i.waist || days(i.waist.date, i.today) >= 14) add({ id: 'measure', area: 'body', weight: 8, to: '/shape?tape=1', title: i.waist ? 'Time for the tape again' : 'Measure your waist tomorrow morning', text: 'Before food, at the navel, belly relaxed. It shows fat loss before the scale does, and your 3D body takes the same shape.' });
  if (i.shouldersCm && i.waist) {
    const r = i.shouldersCm / i.waist.cm;
    if (r < 1.55) add({ id: 'ratio', area: 'body', weight: 5, to: '/shape', title: 'Shoulders wide, waist small', text: `Your shoulders are ${r.toFixed(2)} times your waist. 1.6 is the V look. Side shoulders and back add to one side, food takes from the other.` });
  }
  if (i.steps != null && i.steps < i.stepsTarget - 1500) add({ id: 'steps', area: 'body', weight: 5, title: 'Walk after dinner', text: `You average ${(Math.round(i.steps / 100) * 100).toLocaleString('en')} steps. Fifteen minutes is about 1,500 more, and it is the easiest fat loss there is.` });
  if (i.weighIns7 < 3) add({ id: 'weigh', area: 'body', weight: 3, title: 'Weigh in most mornings', text: 'One number jumps around with salt and water. The average of a week tells the truth.' });

  if (i.sleepHours != null && i.sleepHours < 6.5) {
    add({ id: 'short', area: 'sleep', weight: 9, title: `Only ${Math.floor(i.sleepHours)} h ${String(Math.round((i.sleepHours % 1) * 60)).padStart(2, '0')} of sleep`, text: `Short nights make you hungrier and cost muscle while you lose weight.${i.bedBy ? ` Asleep by ${i.bedBy} tonight fixes it.` : ' Go to bed earlier tonight.'}` });
  }
  if (i.rhythm != null && i.rhythm > 60) add({ id: 'rhythm', area: 'sleep', weight: 5, title: 'Fix one thing: when you wake', text: `Your times move by about ${i.rhythm} minutes. The same wake time every day pulls bedtime into place by itself.` });
  if (i.recovery != null) {
    if (i.recovery < 34) add({ id: 'low', area: 'recovery', weight: 9, title: 'Take today easier', text: 'Your body is still catching up. Do the must-dos only, or walk, drink and sleep early.' });
    else if (i.recovery >= 67) add({ id: 'high', area: 'recovery', weight: 4, title: 'A good day to push', text: 'You are recovered. Try for one more rep than last time on the first lift.' });
  }
  if (i.age && i.age.years > 0.2) add({ id: 'age', area: 'recovery', weight: 4, to: '/body-age', title: `Body age: ${i.age.label.toLowerCase()}`, text: i.age.next });

  // From Wednesday on, name the most important muscle that has had nothing.
  const sets = weekSets(i.history, i.today);
  const trained = i.history.some((w) => w.type === 'strength' && w.exercises?.length);
  if (trained && weekday >= 1) {
    const behind = SHAPE.find((m) => sets[m] < WEEK_SETS[m] * 0.15 && FIX[m]);
    if (behind) add({ id: 'behind', area: 'train', weight: 3 + weekday * 0.6, to: '/shape', title: `${MUSCLE_NAME[behind]}: nothing yet this week`, text: FIX[behind]! });
  }
  const squash = i.history.filter((w) => w.type === 'squash' && days(w.date, i.today) < 7 && days(w.date, i.today) >= 0).length;
  if (squash >= 3) add({ id: 'squash', area: 'train', weight: 4, title: `${squash} squash days this week`, text: 'Great for fat loss, hard on knees and calves. Lift before the game, and keep one day without a racket.' });
  return out.sort((a, b) => b.weight - a.weight);
}
