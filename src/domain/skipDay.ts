/**
 * Skip-day coach: can't train today? Decide like a trainer — move the session to a
 * free day tomorrow, or merge its key lifts into tomorrow's session, or drop it.
 */
import { addDays, format } from 'date-fns';
import { sessionFor, type SessionKey } from './plan';
import { LEG_SESSIONS, type RoutineKey } from './routine';
import { SESSIONS } from './sessions';
import type { ISODate } from './types';
import { parseLocalDate } from '../lib/dates';

export type SkipChoice = 'tomorrow' | 'merge' | 'drop';

export interface SkipRecord {
  session: SessionKey;
  choice: SkipChoice;
}

export interface SkipOption {
  choice: SkipChoice;
  title: string;
  detail: string;
  recommended: boolean;
}

export function nextDate(date: ISODate): ISODate {
  return format(addDays(parseLocalDate(date), 1), 'yyyy-MM-dd');
}

export function previousDate(date: ISODate): ISODate {
  return format(addDays(parseLocalDate(date), -1), 'yyyy-MM-dd');
}

/** First `n` exercise names of a lifting session (the heavy compounds go first in this plan). */
export function keyLifts(session: SessionKey, n = 2): string[] {
  return (SESSIONS[session] ?? []).slice(0, n).map((e) => e.name);
}

const FREE_DAYS: SessionKey[] = ['rest', 'saturday'];

/** Options for skipping `date`'s session; null when today is already a rest day. */
export function skipOptions(date: ISODate, routines?: unknown): SkipOption[] | null {
  const today = sessionFor(date, routines);
  if (FREE_DAYS.includes(today.key)) return null;
  const tomorrow = sessionFor(nextDate(date), routines);
  const tomorrowFree = FREE_DAYS.includes(tomorrow.key);
  const drop: SkipOption = {
    choice: 'drop',
    title: 'Drop it',
    detail: 'Move on. Hit steps, protein and sleep today — that keeps fat loss on track.',
    recommended: false,
  };
  const moved: SkipOption = {
    choice: 'tomorrow',
    title: `Do ${today.label} tomorrow`,
    detail: tomorrowFree
      ? `Tomorrow is ${tomorrow.key === 'rest' ? 'a rest day' : 'the optional Saturday'}, so the week stays intact.`
      : `${tomorrow.label} is dropped this week instead; every other day stays the same.`,
    recommended: tomorrowFree,
  };

  if (today.key === 'squash') {
    // Nothing to merge: a missed match just leaves the legs fresher.
    return [
      moved,
      {
        ...drop,
        title: 'No squash today',
        detail: 'Fine. Walk your steps; tomorrow goes ahead as planned. No court? Quick has a 20-minute court-legs session.',
        recommended: !tomorrowFree,
      },
    ];
  }

  const legsThenSquash = tomorrow.key === 'squash' && LEG_SESSIONS.includes(today.key as RoutineKey);
  const lifts = keyLifts(today.key);
  return [
    { ...moved, recommended: tomorrowFree || legsThenSquash },
    {
      choice: 'merge',
      title: `Merge into tomorrow's ${tomorrowFree ? 'session' : tomorrow.label}`,
      detail:
        tomorrow.key === 'squash'
          ? `${lifts.join(' and ')} (top set only) tomorrow, then squash.${legsThenSquash ? ' Not ideal: tired legs on court.' : ' Leave a few hours between if you can.'}`
          : `Start tomorrow with ${lifts.join(' and ')} (top set only), then the normal session.`,
      recommended: !tomorrowFree && !legsThenSquash,
    },
    drop,
  ];
}

/** Banner for `date` from a skip recorded the day before. */
export function carryOver(
  date: ISODate,
  skipped: Record<ISODate, SkipRecord> | undefined,
): { session: SessionKey; choice: Exclude<SkipChoice, 'drop'>; lifts: string[] } | null {
  const rec = skipped?.[previousDate(date)];
  if (!rec || rec.choice === 'drop') return null;
  return { session: rec.session, choice: rec.choice, lifts: keyLifts(rec.session) };
}
