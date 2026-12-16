import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { useAppStore } from '../store/useAppStore';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import {
  DRILLS_MINUTES,
  DRILLS_TITLE,
  SQUASH_COOLDOWN,
  SQUASH_DRILLS,
  SQUASH_RULES,
  SQUASH_WARMUP,
  gamesWon,
  isStandardGame,
  matchResult,
  parseGames,
  squashStats,
} from '../domain/squash';
import type { PlayerExercise } from '../domain/workoutPlayer';
import type { WorkoutEntry } from '../domain/types';
import { WarmupList } from './WarmupList';
import { WorkoutPlayer } from './WorkoutPlayer';

const EFFORTS = [
  { v: 4, label: 'Easy' },
  { v: 6, label: 'Steady' },
  { v: 8, label: 'Hard' },
  { v: 10, label: 'All out' },
];
const RESULT = { won: 'Won', lost: 'Lost', drawn: 'Drawn', unscored: 'No score' } as const;
const blank = () => [{ me: '', them: '' }];

const DRILL_PLAYER: PlayerExercise[] = SQUASH_DRILLS.map((d) => ({
  name: d.name,
  media: null,
  muscle: 'On court, alone',
  sets: Array.from({ length: d.sets }, (_, i) => [`Set ${i + 1}`, d.dose, '']),
  rest: d.rest,
  cue: d.cue,
  logs: false,
}));

/** Squash day: log the match, see the record, warm up, or run solo drills. */
export function SquashPanel({ onChange }: { onChange: () => Promise<void> }) {
  const setToast = useAppStore((s) => s.setToast);
  const today = toLocalISODate();
  const [rows, setRows] = useState<WorkoutEntry[]>([]);
  const [date, setDate] = useState(today);
  const [opponent, setOpponent] = useState('');
  const [games, setGames] = useState(blank);
  const [minutes, setMinutes] = useState('50');
  const [effort, setEffort] = useState(8);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drilling, setDrilling] = useState<number | null>(null);

  const load = useCallback(async () => {
    const all = await repo.getWorkoutsInRange('2000-01-01', today);
    setRows(all.filter((w) => w.type === 'squash'));
  }, [today]);
  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => squashStats(rows, today), [rows, today]);
  const scored = stats.won + stats.lost + stats.drawn;
  const parsed = parseGames(games);
  const odd = parsed.games.some((g) => !isStandardGame(g));

  const changed = async () => {
    await Promise.all([load(), onChange()]);
  };

  const save = async () => {
    const mins = Number(minutes);
    if (parsed.error) return setError(parsed.error);
    if (!Number.isInteger(mins) || mins < 5 || mins > 240) return setError('Minutes must be a whole number from 5 to 240.');
    if (!date || date > today) return setError('Pick today or an earlier day.');
    setError(null);
    setBusy(true);
    try {
      const name = opponent.trim();
      const entry = await repo.upsertWorkout({
        date,
        type: 'squash',
        durationMin: mins,
        perceivedEffort: effort,
        squash: { kind: 'match', games: parsed.games, ...(name ? { opponent: name } : {}) },
      });
      await changed();
      setGames(blank());
      setDate(today);
      const r = matchResult(entry.squash!);
      setToast(r === 'won' ? 'Win logged' : 'Squash logged', async () => {
        await repo.deleteWorkout(entry.id);
        await changed();
      });
    } catch {
      setError('Could not save the match. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (w: WorkoutEntry) => {
    await repo.deleteWorkout(w.id);
    await changed();
    setToast('Squash session deleted', async () => {
      await repo.restoreWorkout(w);
      await changed();
    });
  };

  const finishDrills = async () => {
    const took = drilling == null ? DRILLS_MINUTES : Math.round((Date.now() - drilling) / 60000);
    const entry = await repo.upsertWorkout({
      date: today,
      type: 'squash',
      durationMin: Math.min(180, Math.max(1, took)),
      perceivedEffort: 6,
      squash: { kind: 'drills', games: [] },
    });
    await changed();
    setToast('Solo drills logged', async () => {
      await repo.deleteWorkout(entry.id);
      await changed();
    });
  };

  return (
    <>
      <section className="panel stack" aria-labelledby="sq-log">
        <h2 id="sq-log" style={{ fontSize: 'var(--text-lg)' }}>
          Log a match
        </h2>
        <div className="sq-two">
          <label>
            <span className="label">Opponent</span>
            <input
              className="input"
              list="sq-opponents"
              autoComplete="off"
              maxLength={40}
              placeholder="Optional"
              value={opponent}
              onChange={(e) => setOpponent(e.target.value)}
            />
            <datalist id="sq-opponents">
              {stats.opponents.map((o) => (
                <option key={o.name} value={o.name} />
              ))}
            </datalist>
          </label>
          <label>
            <span className="label">Day</span>
            <input className="input" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <fieldset className="sq-games">
          <legend className="label">Games, leave empty if nobody kept score</legend>
          <div className="sq-head" aria-hidden>
            <span />
            <span>You</span>
            <span />
            <span>Them</span>
          </div>
          {games.map((g, i) => (
            <div key={i} className="sq-game">
              <span className="dim">{i + 1}</span>
              {(['me', 'them'] as const).map((side, j) => (
                <input
                  key={side}
                  className="input"
                  style={{ gridColumn: j === 0 ? 2 : 4 }}
                  inputMode="numeric"
                  maxLength={2}
                  aria-label={`Game ${i + 1}, ${side === 'me' ? 'your score' : 'their score'}`}
                  value={g[side]}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '');
                    setError(null);
                    setGames(games.map((x, k) => (k === i ? { ...x, [side]: v } : x)));
                  }}
                />
              ))}
              <span className="sq-dash" aria-hidden>
                –
              </span>
            </div>
          ))}
          <div className="sq-row">
            {games.length < 9 && (
              <button type="button" className="btn btn-ghost" onClick={() => setGames([...games, { me: '', them: '' }])}>
                Add game
              </button>
            )}
            {games.length > 1 && (
              <button type="button" className="btn btn-ghost" onClick={() => setGames(games.slice(0, -1))}>
                Remove last
              </button>
            )}
          </div>
          {odd && <p className="dim sq-hint">Not a usual PAR-11 score. Saved as you typed it.</p>}
        </fieldset>
        <label>
          <span className="label">Minutes on court</span>
          <input className="input" inputMode="numeric" maxLength={3} value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} />
        </label>
        <div>
          <span className="label" id="sq-effort">
            How hard?
          </span>
          <div className="seg-control sq-effort" role="group" aria-labelledby="sq-effort">
            {EFFORTS.map((e) => (
              <button key={e.v} type="button" className={effort === e.v ? 'active' : ''} aria-pressed={effort === e.v} onClick={() => setEffort(e.v)}>
                {e.label}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p className="rt-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          Save match
        </button>
      </section>

      {stats.sessions.length > 0 && (
        <section className="panel stack" aria-labelledby="sq-record">
          <h2 id="sq-record" style={{ fontSize: 'var(--text-lg)' }}>
            Record
          </h2>
          <dl className="stat-row">
            <div>
              <dt>Won–lost</dt>
              <dd>{scored ? `${stats.won}–${stats.lost}${stats.drawn ? `–${stats.drawn}` : ''}` : '—'}</dd>
            </div>
            <div>
              <dt>Games won</dt>
              <dd>{stats.gamesPlayed ? `${Math.round((stats.gamesWon / stats.gamesPlayed) * 100)}%` : '—'}</dd>
            </div>
            <div>
              <dt>Last 7 days</dt>
              <dd>{stats.weekMinutes} min</dd>
            </div>
          </dl>
          {stats.streak && stats.streak.n >= 2 && (
            <p className="muted" style={{ margin: 0 }}>
              {stats.streak.n} {stats.streak.result === 'won' ? 'wins' : 'losses'} in a row.
            </p>
          )}
          {stats.opponents.length > 0 && (
            <ul className="train-list" aria-label="Against each opponent">
              {stats.opponents.slice(0, 5).map((o) => (
                <li key={o.name}>
                  <span className="sq-name">{o.name}</span>
                  <span className="mono">
                    {o.won}–{o.lost}
                    {o.drawn ? `–${o.drawn}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ul className="sq-list" aria-label="Recent sessions">
            {stats.sessions.slice(0, 8).map((w) => {
              const s = w.squash;
              const r = s ? matchResult(s) : 'unscored';
              const g = s ? gamesWon(s.games) : null;
              const what = s?.kind === 'drills' ? 'Solo drills' : r === 'unscored' ? 'Squash' : `${RESULT[r]} ${g!.me}–${g!.them}`;
              return (
                <li key={w.id}>
                  <div>
                    <strong>
                      {what}
                      {s?.opponent ? ` v ${s.opponent}` : ''}
                    </strong>
                    <span className="dim">
                      {format(parseLocalDate(w.date), 'EEE d MMM')} · {w.durationMin ?? '—'} min
                      {s?.games.length ? ` · ${s.games.map((x) => `${x.me}-${x.them}`).join(', ')}` : ''}
                    </span>
                  </div>
                  <button type="button" className="btn btn-ghost" aria-label={`Delete ${what}, ${w.date}`} onClick={() => void remove(w)}>
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="panel stack">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Warm-up, 8 min</h2>
        <WarmupList rows={SQUASH_WARMUP} />
      </section>

      <section className="panel stack">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>No partner? Solo drills, {DRILLS_MINUTES} min</h2>
        <ul className="train-list">
          {SQUASH_DRILLS.map((d) => (
            <li key={d.name}>
              <span>{d.name}</span>
              <span>{d.sets > 1 ? `${d.sets} x ${d.dose}` : d.dose}</span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-primary" onClick={() => setDrilling(Date.now())}>
          Start drills
        </button>
        {drilling != null && (
          <WorkoutPlayer
            title={DRILLS_TITLE}
            exercises={DRILL_PLAYER}
            lastKg={{}}
            doneNames={[]}
            onLog={async () => {}}
            onFinish={() => void finishDrills()}
            onClose={() => setDrilling(null)}
          />
        )}
      </section>

      <section className="panel stack">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Cool-down, 5 min</h2>
        <WarmupList rows={SQUASH_COOLDOWN} />
        <ul className="ex-cues">
          {SQUASH_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
