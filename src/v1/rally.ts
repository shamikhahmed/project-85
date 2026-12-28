/** Live squash scoring: point-a-rally to 11, two clear, best of five. Pure; every tap can be undone. */
export type Side = 'me' | 'them';
export interface RallyPoint {
  by: Side;
  at: number;
}
export interface MatchState {
  /** Points per game, in order. The last one is the game being played. */
  games: RallyPoint[][];
  firstServer: Side;
  bestOf: 3 | 5;
}

export const newMatch = (firstServer: Side = 'me', bestOf: 3 | 5 = 5): MatchState => ({ games: [[]], firstServer, bestOf });

export const tally = (g: RallyPoint[]) => ({ me: g.filter((p) => p.by === 'me').length, them: g.filter((p) => p.by === 'them').length });
export function gameOver(g: RallyPoint[]): Side | null {
  const { me, them } = tally(g);
  if (Math.max(me, them) < 11 || Math.abs(me - them) < 2) return null;
  return me > them ? 'me' : 'them';
}
export function gamesWon(m: MatchState): Record<Side, number> {
  const w = { me: 0, them: 0 };
  for (const g of m.games) {
    const by = gameOver(g);
    if (by) w[by]++;
  }
  return w;
}
export function winner(m: MatchState): Side | null {
  const w = gamesWon(m);
  const need = (m.bestOf + 1) / 2;
  return w.me >= need ? 'me' : w.them >= need ? 'them' : null;
}
export function point(m: MatchState, by: Side, at = Date.now()): MatchState {
  if (winner(m)) return m;
  const games = m.games.map((g) => [...g]);
  if (gameOver(games[games.length - 1])) games.push([]);
  games[games.length - 1].push({ by, at });
  return { ...m, games };
}
export function undo(m: MatchState): MatchState {
  const games = m.games.map((g) => [...g]);
  while (games.length > 1 && !games[games.length - 1].length) games.pop();
  games[games.length - 1].pop();
  return { ...m, games };
}

/** Who serves next and from which box. A winning server swaps boxes; a new server starts on the right. */
export function serving(m: MatchState): { by: Side; box: 'R' | 'L' } {
  const all = m.games.flat();
  const last = all.at(-1);
  if (!last) return { by: m.firstServer, box: 'R' };
  const g = m.games[m.games.length - 1];
  if (!g.length || gameOver(g)) return { by: last.by, box: 'R' };
  let run = 0;
  for (let i = g.length - 1; i >= 0 && g[i].by === last.by; i--) run++;
  // The first point of a run may have been won while receiving: then the first serve is from the right.
  const i = g.length - run;
  const wasServer = i > 0 ? g[i - 1].by === last.by : (m.games.length > 1 ? m.games[m.games.length - 2].at(-1)?.by : m.firstServer) === last.by;
  const serves = wasServer ? run : run - 1;
  return { by: last.by, box: serves % 2 ? 'L' : 'R' };
}

export interface MatchStats {
  minutes: number;
  rallies: number;
  bestRun: number;
  /** Biggest lead given up in a lost game */
  servePct: number | null;
}
export function matchStats(m: MatchState, startedAt: number, endedAt: number): MatchStats {
  const all = m.games.flat();
  let best = 0;
  let run = 0;
  for (const p of all) {
    run = p.by === 'me' ? run + 1 : 0;
    best = Math.max(best, run);
  }
  // Points won on my own serve
  let served = 0;
  let won = 0;
  let server: Side = m.firstServer;
  for (const p of all) {
    if (server === 'me') {
      served++;
      if (p.by === 'me') won++;
    }
    server = p.by;
  }
  return { minutes: Math.max(1, Math.round((endedAt - startedAt) / 60_000)), rallies: all.length, bestRun: best, servePct: served ? Math.round((won / served) * 100) : null };
}
export const scores = (m: MatchState) => m.games.filter((g) => g.length).map(tally);

/** Both players' running score, for the match chart. */
export function worm(g: RallyPoint[]): { me: number; them: number }[] {
  let me = 0;
  let them = 0;
  return [{ me, them }, ...g.map((p) => (p.by === 'me' ? { me: ++me, them } : { me, them: ++them }))];
}
