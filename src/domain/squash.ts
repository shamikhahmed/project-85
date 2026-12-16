/** Squash: match results, record and load. Matches live in the normal workouts table. */
import { addDays, format } from 'date-fns';
import { parseLocalDate } from '../lib/dates';
import type { ISODate, SquashSession, WorkoutEntry } from './types';

export type SquashGame = SquashSession['games'][number];
export type MatchResult = 'won' | 'lost' | 'drawn' | 'unscored';

/** Standard PAR-11 game: first to 11, two clear. Other scores can still be saved. */
export function isStandardGame({ me, them }: SquashGame): boolean {
  const hi = Math.max(me, them);
  const lo = Math.min(me, them);
  return (hi === 11 && lo <= 9) || (hi > 11 && hi - lo === 2);
}

/** Typed rows → games. Blank rows are ignored; a half-filled, tied or out-of-range row is an error. */
export function parseGames(rows: { me: string; them: string }[]): { games: SquashGame[]; error: string | null } {
  const games: SquashGame[] = [];
  for (const [i, r] of rows.entries()) {
    const a = r.me.trim();
    const b = r.them.trim();
    if (!a && !b) continue;
    if (!/^\d{1,2}$/.test(a) || !/^\d{1,2}$/.test(b)) return { games: [], error: `Game ${i + 1}: enter both scores as whole numbers.` };
    const g = { me: Number(a), them: Number(b) };
    if (g.me === g.them) return { games: [], error: `Game ${i + 1}: a game cannot end level.` };
    games.push(g);
  }
  return { games, error: null };
}

export function gamesWon(games: SquashGame[]): { me: number; them: number } {
  const me = games.filter((g) => g.me > g.them).length;
  return { me, them: games.length - me };
}

export function matchResult(s: SquashSession): MatchResult {
  if (s.kind !== 'match' || s.games.length === 0) return 'unscored';
  const { me, them } = gamesWon(s.games);
  return me > them ? 'won' : me < them ? 'lost' : 'drawn';
}

export interface OpponentRecord {
  name: string;
  won: number;
  lost: number;
  drawn: number;
}

export interface SquashStats {
  /** Every squash workout, newest first */
  sessions: WorkoutEntry[];
  won: number;
  lost: number;
  drawn: number;
  gamesWon: number;
  gamesPlayed: number;
  /** Current run of scored matches, e.g. { result: 'won', n: 3 } */
  streak: { result: 'won' | 'lost'; n: number } | null;
  /** Last 7 days including today */
  weekMinutes: number;
  weekSessions: number;
  opponents: OpponentRecord[];
}

export function squashStats(workouts: WorkoutEntry[], today: ISODate): SquashStats {
  const sessions = workouts
    .filter((w) => w.type === 'squash')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const weekFrom = format(addDays(parseLocalDate(today), -6), 'yyyy-MM-dd');
  const week = sessions.filter((w) => w.date >= weekFrom && w.date <= today);
  const tally = { won: 0, lost: 0, drawn: 0 };
  const opponents = new Map<string, OpponentRecord>();
  let won = 0;
  let played = 0;
  let streak = null as SquashStats['streak'];
  let streakOpen = true;
  for (const w of sessions) {
    if (!w.squash) continue;
    const r = matchResult(w.squash);
    if (r === 'unscored') continue;
    tally[r] += 1;
    won += gamesWon(w.squash.games).me;
    played += w.squash.games.length;
    if (streakOpen) {
      if (r === 'drawn' || (streak && streak.result !== r)) streakOpen = false;
      else streak = { result: r, n: (streak?.n ?? 0) + 1 };
    }
    const name = w.squash.opponent?.trim();
    if (name) {
      const key = name.toLowerCase();
      const rec = opponents.get(key) ?? { name, won: 0, lost: 0, drawn: 0 };
      rec[r] += 1;
      opponents.set(key, rec);
    }
  }
  const total = (o: OpponentRecord) => o.won + o.lost + o.drawn;
  return {
    sessions,
    ...tally,
    gamesWon: won,
    gamesPlayed: played,
    streak,
    weekMinutes: week.reduce((s, w) => s + (w.durationMin ?? 0), 0),
    weekSessions: week.length,
    opponents: [...opponents.values()].sort((a, b) => total(b) - total(a) || a.name.localeCompare(b.name)),
  };
}

/** Raise the pulse, loosen hips and ankles, then move like a rally. */
export const SQUASH_WARMUP: [string, string, string][] = [
  ['Jumping jacks', '60 sec', 'Easy pace. Just get warm.'],
  ['Ankle circles', '10 each way', 'Both feet. The court asks a lot of them.'],
  ["World's greatest stretch", '4 each side', 'Long lunge, elbow down, then rotate up.'],
  ['Forward lunge', '8 each leg', 'Step out, push back. Heel stays down.'],
  ['Band external rotation', '12 each arm', 'Elbow pinned. Wakes up the racket shoulder.'],
  ['Skater hops', '8 each side', 'Land soft and hold for a beat.'],
  ['Court ghosting', '2 x 30 sec', 'Half speed to all four corners, then rally the ball warm.'],
];

export const SQUASH_COOLDOWN: [string, string, string][] = [
  ['Slow walk', '3 min', 'Until you can talk normally.'],
  ['Calf stretch on a wall', '30 sec each', 'Back knee straight, then bent.'],
  ['Kneeling hip flexor stretch', '30 sec each', 'Squeeze the back glute.'],
  ['Figure-4 glute stretch', '30 sec each', 'Breathe out into it.'],
];

/** Solo court session: name, dose, cue. Runs in the workout player. */
export const SQUASH_DRILLS: { name: string; dose: string; sets: number; rest: string; cue: string }[] = [
  { name: 'Straight drives, forehand', dose: '3 min', sets: 2, rest: '30 sec.', cue: 'Tight to the side wall, landing past the service box.' },
  { name: 'Straight drives, backhand', dose: '3 min', sets: 2, rest: '30 sec.', cue: 'Turn the shoulders early. Contact in front of the lead foot.' },
  { name: 'Figure-of-eight volleys', dose: '90 sec', sets: 2, rest: '45 sec.', cue: 'Racket up. Corner to corner, short swing.' },
  { name: 'Drop from a self-feed', dose: '2 min', sets: 2, rest: '30 sec.', cue: 'Two minutes a side. Soft hands, aim for the nick.' },
  { name: 'Serve and return to the T', dose: '10 each side', sets: 1, rest: '45 sec.', cue: 'High on the front wall, dying in the back corner.' },
  { name: 'Court ghosting', dose: '30 sec', sets: 6, rest: '45 sec.', cue: 'No ball. T to a corner and back, split-step every time.' },
];
export const DRILLS_MINUTES = 35;
export const DRILLS_TITLE = 'Squash drills';

export const SQUASH_RULES: string[] = [
  'Eat carbs and drink water 2-3 hours before. Bring a bottle on court.',
  'Wear non-marking court shoes and eye protection.',
  'Elite players average about 92% of max heart rate in a match, so treat it as your hard cardio. No extra intervals.',
  'Chest pain, dizziness or odd breathlessness: stop at once and get help.',
];
