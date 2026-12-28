/** How far back to go, and when to stop. No Cloudflare code here, so it can be tested. */
import { addDays } from './time';

/** Days per piece: small enough for the free plan's limit on requests in one run */
export const PIECE = 14;
/** Stop after a year and a half with nothing, so a long break from wearing a band does not end it early */
const GIVE_UP = Math.ceil(548 / PIECE);
const OLDEST = '2009-01-01';
/** Free Cloudflare storage takes 1,000 saves a day. Leave room for the normal sync. */
const SAVES_A_DAY = 600;

export interface HistoryState {
  /** Last day of the next piece */
  next: string;
  /** Oldest day with a reading so far */
  first: string | null;
  empty: number;
  days: number;
  done: boolean;
  problem: string | null;
  fails: number;
  wait: number;
  today: string;
  writes: number;
}

export function nextStep(h: HistoryState, got: { days: number; any: boolean; first: string | null; error: string | null }, now: number): HistoryState {
  if (got.error) {
    const fails = h.fails + 1;
    // Try the same piece again, a little later each time.
    return { ...h, fails, done: fails >= 30, problem: fails >= 30 ? got.error : null, wait: now + Math.min(60, 2 ** fails) * 60_000 };
  }
  const day = new Date(now).toISOString().slice(0, 10);
  const writes = (h.today === day ? h.writes : 0) + got.days + 2;
  const next = addDays(h.next, -PIECE);
  const empty = got.any ? 0 : h.empty + 1;
  const full = writes >= SAVES_A_DAY;
  return {
    next, empty, writes, today: day, fails: 0, problem: null,
    first: got.first ?? h.first,
    days: h.days + got.days,
    done: empty >= GIVE_UP || next < OLDEST,
    wait: full ? Date.parse(`${day}T00:00:00Z`) + 86_400_000 + 5 * 60_000 : 0,
  };
}
