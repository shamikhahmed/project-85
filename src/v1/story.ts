/** What the stories say. Plain functions over figures the app already has, so every line can be tested. A card with no data is left out. */
import type { Overview } from '../lib/overview';
import type { WorkoutEntry } from '../domain/types';
import { matchResult } from '../domain/squash';
import { addLocalCalendarDays } from '../lib/dates';
import { hardCount, volume } from './live';

export type Tone = 'dark' | 'sleep' | 'good' | 'fair' | 'low' | 'train' | 'lime';
export interface StoryCard {
  id: string;
  tone: Tone;
  kicker: string;
  /** The big thing: a number or a few words */
  big: string;
  unit?: string;
  title?: string;
  text: string;
  still?: string;
  rows?: { name: string; value: string }[];
  ring?: number;
  /** Seven days as bars, null where nothing was logged */
  bars?: { label: string; value: number | null }[];
  line?: { date: string; weightKg: number }[];
  target?: number;
  night?: { stage: string; startAt: string; endAt: string }[];
}

const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);

export interface MorningInput {
  o: Overview;
  asleepMin: number;
  needMin: number;
  daysLeft: number;
  train: { title: string; minutes: number; why: string; still: string; rows: { name: string; value: string }[]; easy: boolean } | null;
  weighedToday: boolean;
  /** Average of the last 7 full days */
  steps: number | null;
  stepsTarget: number;
}

/** The reading furthest from normal, said in words. HRV up is good, the others up are not. */
export function reason(o: Pick<Overview, 'ranges'>): string {
  const off = o.ranges.filter((r) => r.at != null && Math.abs(r.at - 50) >= 20).sort((a, b) => Math.abs(b.at! - 50) - Math.abs(a.at! - 50))[0];
  if (!off) return 'Everything sits in your normal range.';
  const high = off.at! > 50;
  const good = off.key === 'hrv' || off.key === 'sleep' ? high : !high;
  const what = { hrv: 'Heart rate variability', rhr: 'Resting heart rate', sleep: 'Sleep', breathing: 'Breathing rate' }[off.key];
  return `${what} is ${high ? 'higher' : 'lower'} than your normal, at ${off.value}. ${good ? 'A good sign.' : 'That holds the score back.'}`;
}

export function morningCards(i: MorningInput): StoryCard[] {
  const { o } = i;
  const out: StoryCard[] = [];
  if (i.asleepMin > 0) {
    const short = i.needMin - i.asleepMin;
    out.push({
      id: 'sleep', tone: 'sleep', kicker: 'Last night', big: hm(i.asleepMin), unit: 'asleep', night: o.lastNight?.segments ?? [],
      text: short <= 15 ? 'You got the sleep you need.' : `${hm(short)} short of the ${hm(i.needMin)} you need.${o.bedBy ? ` Aim to be asleep by ${o.bedBy} tonight.` : ''}`,
    });
  }
  const r = o.score?.recovery;
  if (r != null) out.push({ id: 'recovery', tone: r >= 67 ? 'good' : r >= 34 ? 'fair' : 'low', kicker: 'Recovery', big: String(r), ring: r, title: r >= 67 ? 'Ready for a hard day' : r >= 34 ? 'A normal day' : 'Take it easier', text: reason(o) });
  if (i.train) out.push({ id: 'train', tone: 'train', kicker: i.train.easy ? 'Today, easy week' : 'Today', big: i.train.title, still: i.train.still, text: i.train.why, rows: i.train.rows, unit: i.train.minutes ? `about ${i.train.minutes} min` : undefined });
  out.push(focusCard(i));
  return out;
}

/** One thing worth doing today. The first that applies. */
export function focusCard(i: Pick<MorningInput, 'o' | 'asleepMin' | 'needMin' | 'weighedToday' | 'steps' | 'stepsTarget' | 'daysLeft'>): StoryCard {
  const base = { id: 'focus', tone: 'lime' as const, kicker: i.daysLeft > 0 ? `${i.daysLeft} day${i.daysLeft === 1 ? '' : 's'} to 15 January` : 'Today' };
  if (!i.weighedToday) return { ...base, big: 'Step on the scale', text: 'Before you eat or drink. Ten seconds, and your trend stays true.' };
  if (i.asleepMin > 0 && i.needMin - i.asleepMin > 60 && i.o.bedBy) return { ...base, big: `Asleep by ${i.o.bedBy}`, text: 'Last night was short, so sleep comes first today.' };
  if (i.steps != null && i.steps < i.stepsTarget * 0.9) return { ...base, big: `Walk ${Math.ceil((i.stepsTarget - i.steps) / 1000)},000 more steps`, text: `You average ${Math.round(i.steps / 100) / 10}k a day this week. Your goal is ${i.stepsTarget / 1000}k.` };
  return { ...base, big: 'Keep going', text: 'Weight, sleep and steps are all on track. Do today like yesterday.' };
}

export interface WeekInput {
  /** Monday */
  from: string;
  workouts: WorkoutEntry[];
  weights: { date: string; kg: number }[];
  steps: { date: string; n: number }[];
  asleep: { date: string; min: number }[];
  targetKg: number;
  bests: { name: string; value: string }[];
}

export function weekCards(w: WeekInput): StoryCard[] {
  const to = addLocalCalendarDays(w.from, 6);
  const before = addLocalCalendarDays(w.from, -7);
  const inWeek = (d: string) => d >= w.from && d <= to;
  const inBefore = (d: string) => d >= before && d < w.from;
  const out: StoryCard[] = [];
  const kgNow = mean(w.weights.filter((x) => inWeek(x.date)).map((x) => x.kg));
  const kgWas = mean(w.weights.filter((x) => inBefore(x.date)).map((x) => x.kg));
  if (kgNow != null) {
    const d = kgWas == null ? null : Math.round((kgNow - kgWas) * 10) / 10;
    const left = Math.round((kgNow - w.targetKg) * 10) / 10;
    out.push({
      id: 'weight', tone: d != null && d < 0 ? 'good' : 'dark', kicker: 'Weight, week average', big: d == null ? kgNow.toFixed(1) : `${d > 0 ? '+' : ''}${d.toFixed(1)}`, unit: 'kg',
      line: w.weights.filter((x) => x.date <= to && x.date >= addLocalCalendarDays(w.from, -21)).map((x) => ({ date: x.date, weightKg: x.kg })).sort((a, b) => a.date.localeCompare(b.date)), target: w.targetKg,
      title: d == null ? 'Your first full week' : d < 0 ? 'Down on the week before' : d > 0 ? 'Up on the week before' : 'Same as the week before',
      text: `${kgNow.toFixed(1)} kg on average. ${left > 0 ? `${left} kg to your goal.` : 'Your goal is reached.'}`,
    });
  }
  const done = w.workouts.filter((x) => inWeek(x.date));
  const lifts = done.filter((x) => x.type === 'strength');
  const kg = lifts.reduce((t, x) => t + volume(x.exercises ?? []), 0);
  if (lifts.length) {
    const kgBefore = w.workouts.filter((x) => inBefore(x.date) && x.type === 'strength').reduce((t, x) => t + volume(x.exercises ?? []), 0);
    out.push({
      id: 'lift', tone: 'train', kicker: 'In the gym', big: kg ? kg.toLocaleString('en') : String(lifts.length), unit: kg ? 'kg lifted' : lifts.length === 1 ? 'session' : 'sessions', still: 'inclinePress',
      text: `${lifts.length} session${lifts.length === 1 ? '' : 's'}, ${lifts.reduce((t, x) => t + hardCount(x.exercises ?? []), 0)} hard sets.${kgBefore && kg > kgBefore ? ` ${Math.round((kg / kgBefore - 1) * 100)}% more than the week before.` : ''}`,
      rows: w.bests.slice(0, 3),
    });
  }
  const court = done.filter((x) => x.type === 'squash');
  if (court.length) {
    const res = court.flatMap((x) => (x.squash ? [matchResult(x.squash)] : []));
    const won = res.filter((r) => r === 'won').length;
    const lost = res.filter((r) => r === 'lost').length;
    out.push({ id: 'squash', tone: 'fair', kicker: 'On court', big: won + lost ? `${won}-${lost}` : String(court.length), title: won + lost ? 'won and lost' : court.length === 1 ? 'session' : 'sessions', still: 'squash', text: `${court.reduce((t, x) => t + (x.recorded?.minutes ?? x.durationMin ?? 0), 0)} minutes of squash.` });
  }
  const slept = mean(w.asleep.filter((x) => inWeek(x.date) && x.min > 0).map((x) => x.min));
  const walked = mean(w.steps.filter((x) => inWeek(x.date)).map((x) => x.n));
  const days = Array.from({ length: 7 }, (_, i) => addLocalCalendarDays(w.from, i));
  const bars = days.map((d, i) => ({ label: 'MTWTFSS'[i], value: (slept != null ? w.asleep.find((x) => x.date === d)?.min : w.steps.find((x) => x.date === d)?.n) ?? null }));
  if (slept != null || walked != null)
    out.push({ id: 'days', bars, tone: 'sleep', kicker: 'Every day', big: slept != null ? hm(slept) : Math.round(walked!).toLocaleString('en'), unit: slept != null ? 'asleep a night' : 'steps a day', text: slept != null && walked != null ? `And ${Math.round(walked).toLocaleString('en')} steps a day.` : 'On average.' });
  return out;
}
