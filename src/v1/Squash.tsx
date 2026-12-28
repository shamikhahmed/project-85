import { haptic } from '../lib/haptic';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { gamesWon as savedGamesWon, matchResult, squashStats } from '../domain/squash';
import { formatClock } from '../domain/restTimer';
import type { WorkoutEntry } from '../domain/types';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';
import { useOverview } from './quick';
import { gameOver, gamesWon, matchStats, newMatch, point, scores, serving, tally, undo, winner, worm, type MatchState, type Side } from './rally';
import { Head, Icon, Sheet, useAwake } from './parts';

interface Running {
  v: 1;
  startedAt: number;
  opponent: string;
  m: MatchState;
}
const KEY = 'p85-live-match';
const read = (): Running | null => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Running | null;
    return r?.v === 1 && Array.isArray(r.m?.games) && Date.now() - r.startedAt < 6 * 3_600_000 ? r : null;
  } catch {
    return null;
  }
};
const keep = (r: Running | null) => {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
};

export function Squash() {
  const today = toLocalISODate();
  const refreshDay = useAppStore((s) => s.refreshDay);
  const [rows, setRows] = useState<WorkoutEntry[] | null>(null);
  const [run, setRun] = useState<Running | null>(null);
  const [opponent, setOpponent] = useState('');
  const [first, setFirst] = useState<Side>('me');
  const [bestOf, setBestOf] = useState<3 | 5>(5);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    void repo.getWorkoutsInRange('2000-01-01', today).then((all) => setRows(all.filter((w) => w.type === 'squash')));
  }, [today, turn]);
  const stats = useMemo(() => squashStats(rows ?? [], today), [rows, today]);
  const open = read();
  const start = (r: Running) => {
    keep(r);
    setRun(r);
  };
  const scored = stats.won + stats.lost + stats.drawn;

  return (
    <div className="v-page v-rise">
      <Head title="Squash" back="/train" />
      {open && !run ? (
        <button type="button" className="v-go" style={{ border: 0, textAlign: 'left' }} onClick={() => setRun(open)}>
          <span style={{ flex: 1 }}><h2>Match still open</h2><p>{scores(open.m).map((g) => `${g.me}-${g.them}`).join(', ') || 'No points yet'}</p></span>
          <span className="v-btn">Resume</span>
        </button>
      ) : (
        <div className="v-card" style={{ display: 'grid', gap: 14 }}>
          <label className="v-field">
            Who are you playing?
            <input list="v-opponents" autoComplete="off" maxLength={40} placeholder="Optional" value={opponent} onChange={(e) => setOpponent(e.target.value)} />
            <datalist id="v-opponents">{stats.opponents.map((o) => <option key={o.name} value={o.name} />)}</datalist>
          </label>
          <div className="v-row">
            <span>First serve</span>
            <div className="v-chips" role="radiogroup" aria-label="First serve">
              {(['me', 'them'] as const).map((s) => <button key={s} type="button" role="radio" aria-checked={first === s} className="v-btn" onClick={() => setFirst(s)}>{s === 'me' ? 'Me' : 'Them'}</button>)}
            </div>
          </div>
          <div className="v-row">
            <span>Best of</span>
            <div className="v-chips" role="radiogroup" aria-label="Best of">
              {([3, 5] as const).map((n) => <button key={n} type="button" role="radio" aria-checked={bestOf === n} className="v-btn" onClick={() => setBestOf(n)}>{n}</button>)}
            </div>
          </div>
          <button type="button" className="v-btn main wide" onClick={() => start({ v: 1, startedAt: Date.now(), opponent: opponent.trim(), m: newMatch(first, bestOf) })}>Start match</button>
          <p className="v-sub">Games to 11, two clear. The screen stays on.</p>
        </div>
      )}
      {scored > 0 && (
        <div className="v-rings">
          {[[`${stats.won}–${stats.lost}`, 'Won and lost'], [stats.gamesPlayed ? `${Math.round((stats.gamesWon / stats.gamesPlayed) * 100)}%` : '–', 'Games won'], [String(stats.weekMinutes), 'Minutes this week']].map(([v, l]) => (
            <div key={l} className="v-card" style={{ padding: '14px 12px' }}><span className="v-num" style={{ fontSize: '2.1rem', display: 'block', marginBottom: 4 }}>{v}</span><span className="v-sub">{l}</span></div>
          ))}
        </div>
      )}
      {stats.opponents.length > 0 && (
        <div className="v-card">
          <h2>Against each player</h2>
          <ul className="v-list">{stats.opponents.slice(0, 5).map((o) => <li key={o.name}><b>{o.name}</b><span className="v-num" style={{ fontSize: '1.4rem' }}>{o.won}–{o.lost}</span></li>)}</ul>
        </div>
      )}
      {stats.sessions.length > 0 && (
        <div className="v-card">
          <h2>Recent</h2>
          <ul className="v-list">
            {stats.sessions.slice(0, 6).map((w) => {
              const r = w.squash ? matchResult(w.squash) : 'unscored';
              const g = w.squash ? savedGamesWon(w.squash.games) : null;
              return (
                <li key={w.id}>
                  <span><b>{w.squash?.kind === 'drills' ? 'Solo drills' : r === 'won' ? `Won ${g!.me}–${g!.them}` : r === 'lost' ? `Lost ${g!.me}–${g!.them}` : 'Squash'}{w.squash?.opponent ? ` v ${w.squash.opponent}` : ''}</b><span className="v-sub" style={{ textAlign: 'left' }}>{w.squash?.games.map((x) => `${x.me}-${x.them}`).join(', ') || `${w.recorded?.minutes ?? w.durationMin ?? '–'} min`}</span></span>
                  <span className="v-sub">{format(parseLocalDate(w.date), 'EEE d MMM')}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <Link to="/train/plan?tab=plan" className="v-btn">Log an old match, or solo drills</Link>
      {run && <Court start={run} onClose={() => setRun(null)} onSaved={async () => { setTurn((t) => t + 1); await refreshDay(); await useOverview.getState().load(); }} />}
    </div>
  );
}

function Court({ start, onClose, onSaved }: { start: Running; onClose: () => void; onSaved: () => Promise<void> }) {
  const [run, setRun] = useState(start);
  const [now, setNow] = useState(() => Date.now());
  const [menu, setMenu] = useState(false);
  const [end, setEnd] = useState<number | null>(null);
  useAwake();
  useEffect(() => {
    if (end) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [end]);
  useEffect(() => keep(run), [run]);
  useEffect(() => {
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    return () => root?.removeAttribute('inert');
  }, []);
  const m = run.m;
  const cur = m.games[m.games.length - 1];
  const t = tally(cur);
  const won = gamesWon(m);
  const s = serving(m);
  const over = gameOver(cur);
  const champ = winner(m);
  const hit = (by: Side) => {
    if (champ) return;
    haptic(20);
    const next = point(m, by);
    setRun({ ...run, m: next });
    if (winner(next)) setEnd(Date.now());
  };
  const them = run.opponent || 'Them';
  const half = (by: Side) => (
    <button type="button" className={`v-half${s.by === by ? ' serve' : ''}`} onClick={() => hit(by)} aria-label={`Point to ${by === 'me' ? 'you' : them}. ${by === 'me' ? 'You have' : `${them} has`} ${t[by]}`}>
      <span className="v-row" style={{ minHeight: 0 }}><span className="who">{by === 'me' ? 'You' : them}</span><span className="games">{won[by]} game{won[by] === 1 ? '' : 's'}</span></span>
      <span className="v-num" key={t[by]}>{t[by]}</span>
      <span className="box">{over ? (over === by ? 'Won this game. Tap for the next one' : '') : s.by === by ? `Serving from the ${s.box === 'R' ? 'right' : 'left'}` : ''}</span>
    </button>
  );
  if (end) return createPortal(<MatchEnd run={run} endedAt={end} onBack={() => { setRun({ ...run, m: undo(m) }); setEnd(null); }} onSaved={async () => { keep(null); await onSaved(); onClose(); }} />, document.body);
  return createPortal(
    <div className="v-court" role="dialog" aria-modal="true" aria-label="Live squash score">
      <div className="v-row">
        <button type="button" className="v-round" aria-label="Leave or finish the match" onClick={() => setMenu(true)}><Icon n="close" /></button>
        <span aria-live="polite" style={{ textAlign: 'center' }}>
          <strong>Game {m.games.length}</strong>
          <span className="v-sub" style={{ display: 'block' }}>{formatClock(Math.floor((now - run.startedAt) / 1000))}{scores(m).length > 1 ? `, ${scores(m).slice(0, -1).map((g) => `${g.me}-${g.them}`).join(', ')}` : ''}</span>
        </span>
        <button type="button" className="v-round" aria-label="Undo the last point" disabled={!m.games.flat().length} onClick={() => setRun({ ...run, m: undo(m) })}><Icon n="undo" /></button>
      </div>
      {half('them')}
      {half('me')}
      <p className="v-sub" style={{ textAlign: 'center' }}>Tap whoever won the rally</p>
      {menu && (
        <Sheet title="Stop the match?" onClose={() => setMenu(false)}>
          <button type="button" className="v-btn main wide" disabled={!m.games.flat().length} onClick={() => { setMenu(false); setEnd(Date.now()); }}>Finish and save</button>
          <button type="button" className="v-btn wide" onClick={onClose}>Leave it open</button>
          <button type="button" className="v-btn quiet" onClick={() => { keep(null); onClose(); }}>Discard this match</button>
        </Sheet>
      )}
    </div>,
    document.body,
  );
}

const FEEL = [[4, 'Easy'], [6, 'Steady'], [8, 'Hard'], [10, 'All out']] as const;
function MatchEnd({ run, endedAt, onBack, onSaved }: { run: Running; endedAt: number; onBack: () => void; onSaved: () => Promise<void> }) {
  const setToast = useAppStore((s) => s.setToast);
  const go = useNavigate();
  const [effort, setEffort] = useState(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const w = gamesWon(run.m);
  const champ = winner(run.m);
  const st = matchStats(run.m, run.startedAt, endedAt);
  const games = run.m.games.filter((g) => g.length);
  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      await repo.upsertWorkout({
        date: toLocalISODate(new Date(run.startedAt)), type: 'squash', durationMin: Math.min(240, st.minutes), perceivedEffort: effort,
        startedAt: new Date(run.startedAt).toISOString(), endedAt: new Date(endedAt).toISOString(),
        squash: { kind: 'match', games: scores(run.m), rallies: games.map((g) => g.map((p) => p.by[0]).join('')), ...(run.opponent ? { opponent: run.opponent } : {}) },
      });
      setToast(champ === 'me' ? 'Win saved' : 'Match saved');
      await onSaved();
      go('/squash', { replace: true });
    } catch {
      setBusy(false);
      setError(true);
    }
  };
  return (
    <div className="v-live" role="dialog" aria-modal="true" aria-label="Match summary">
      <div className="v-live-in v-rise">
        <div className="v-row"><button type="button" className="v-btn quiet" onClick={onBack}><Icon n="undo" /> Undo the last point</button></div>
        <div>
          <h1 style={{ fontSize: '2rem', letterSpacing: '-0.03em', margin: 0 }}>{champ === 'me' ? 'You won' : champ ? `${run.opponent || 'They'} won` : 'Match stopped'}</h1>
          <span className="v-num" style={{ fontSize: '5.5rem', display: 'block', color: champ === 'me' ? 'var(--accent)' : undefined }}>{w.me}–{w.them}</span>
        </div>
        {games.map((g, i) => {
          const line = worm(g);
          const top = Math.max(11, line.at(-1)!.me, line.at(-1)!.them);
          const X = (k: number) => 4 + (k / Math.max(1, line.length - 1)) * 212;
          const Y = (v: number) => 50 - (v / top) * 44;
          const path = (side: Side) => line.map((p, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(p[side]).toFixed(1)}`).join('');
          return (
            <div key={i} className="v-card v-row">
              <span><span className="v-sub">Game {i + 1}</span><span className="v-num" style={{ fontSize: '1.75rem', display: 'block' }}>{line.at(-1)!.me}–{line.at(-1)!.them}</span></span>
              <svg viewBox="0 0 220 54" width="220" style={{ maxWidth: '65%' }} role="img" aria-label={`How game ${i + 1} went, point by point`}>
                <path d={path('them')} fill="none" stroke="var(--text-dim)" strokeWidth="2.5" strokeLinejoin="round" />
                <path d={path('me')} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" />
              </svg>
            </div>
          );
        })}
        <ul className="v-list v-card" style={{ paddingBlock: 6 }}>
          <li><b>Time on court</b><span className="v-num" style={{ fontSize: '1.4rem' }}>{st.minutes} min</span></li>
          <li><b>Rallies</b><span className="v-num" style={{ fontSize: '1.4rem' }}>{st.rallies}</span></li>
          <li><b>Best run of points</b><span className="v-num" style={{ fontSize: '1.4rem' }}>{st.bestRun}</span></li>
          {st.servePct != null && <li><b>Points won on your serve</b><span className="v-num" style={{ fontSize: '1.4rem' }}>{st.servePct}%</span></li>}
        </ul>
        <h2>How hard was it?</h2>
        <div className="v-chips" role="radiogroup" aria-label="Effort">
          {FEEL.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={effort === v} className="v-btn" onClick={() => setEffort(v)}>{l}</button>)}
        </div>
        {error && <p className="v-error" role="alert">Could not save. The match is still here, so try again.</p>}
      </div>
      <div className="v-dock"><button type="button" className="v-btn main wide" disabled={busy} onClick={() => void save()}>Save match</button></div>
    </div>
  );
}
