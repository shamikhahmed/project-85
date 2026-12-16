import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import * as repo from '../data/repository';
import { useAppStore } from '../store/useAppStore';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import { CUSTOM_NOTE_PREFIX, lastLogsByName } from '../lib/trainingLog';
import { QUICK_WORKOUTS, quickPlayerExercises, quickTitle, type QuickWorkout } from '../domain/quickWorkouts';
import type { WorkoutEntry } from '../domain/types';
import { WarmupList } from './WarmupList';
import { WorkoutPlayer } from './WorkoutPlayer';

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'short', label: '12 min or less', test: (w: QuickWorkout) => w.minutes <= 12 },
  { id: 'home', label: 'No gym', test: (w: QuickWorkout) => !/gym|cable/i.test(w.kit) },
  { id: 'recover', label: 'Recovery', test: (w: QuickWorkout) => w.type === 'other' },
] as const;

/** Ready-made short sessions, run in the workout player and logged when finished. */
export function QuickWorkouts() {
  const setToast = useAppStore((s) => s.setToast);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const today = toLocalISODate();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [history, setHistory] = useState<WorkoutEntry[]>([]);
  const [playing, setPlaying] = useState<{ w: QuickWorkout; from: number } | null>(null);

  const load = useCallback(async () => {
    const from = format(addDays(parseLocalDate(today), -120), 'yyyy-MM-dd');
    setHistory(await repo.getWorkoutsInRange(from, today));
  }, [today]);
  useEffect(() => {
    void load();
  }, [load]);

  const list = QUICK_WORKOUTS.filter(FILTERS.find((f) => f.id === filter)!.test);
  const players = useMemo(() => (playing ? quickPlayerExercises(playing.w) : []), [playing]);
  const lastKg = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(lastLogsByName(history, players.map((p) => p.name), today)).map(([k, v]) => [k, v.weightKg]),
      ),
    [history, players, today],
  );
  const doneToday = (w: QuickWorkout) =>
    history.some((h) => h.date === today && h.notes === `${CUSTOM_NOTE_PREFIX}${quickTitle(w)}` && h.durationMin != null);

  const finish = async ({ w, from }: { w: QuickWorkout; from: number }) => {
    const took = Math.min(180, Math.max(1, Math.round((Date.now() - from) / 60000)));
    try {
      await repo.finishCustomSession(today, quickTitle(w), w.type, took);
      await Promise.all([load(), refreshDay()]);
      setToast(`${w.title} logged, ${took} min`);
    } catch {
      setToast('Could not save the session. Log it under Log, Workout.');
    }
  };

  return (
    <div className="stack">
      <header className="panel page-header">
        <h1>Quick</h1>
        <p className="muted" style={{ margin: 0 }}>
          Ready sessions for a short day. They log when you finish the last move.
        </p>
      </header>
      <nav className="train-days" aria-label="Filter sessions">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={filter === f.id ? 'active' : ''} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </nav>
      <div className="stack">
        {list.map((w) => (
          <details key={w.id} className={`ex qk${doneToday(w) ? ' done' : ''}`}>
            <summary>
              <span className="qk-min">
                {doneToday(w) ? '✓' : w.minutes}
                {!doneToday(w) && <small>min</small>}
              </span>
              <span>
                <span className="ex-name">{w.title}</span>
                <span className="qk-when">{w.when}</span>
              </span>
              <span className="ex-chev" aria-hidden>
                ›
              </span>
            </summary>
            <div className="ex-body">
              <p className="muted" style={{ margin: 0 }}>
                {w.kit}. {w.rounds} {w.style === 'circuit' ? (w.rounds === 1 ? 'round' : 'rounds') : w.rounds === 1 ? 'set each' : 'sets each'}, {w.restSec} sec rest.
              </p>
              <button type="button" className="btn btn-primary" onClick={() => setPlaying({ w, from: Date.now() })}>
                Start
              </button>
              <WarmupList rows={w.moves.map((q) => [q.name, q.dose, q.cue])} />
            </div>
          </details>
        ))}
      </div>
      {playing && (
        <WorkoutPlayer
          title={quickTitle(playing.w)}
          exercises={players}
          lastKg={lastKg}
          doneNames={[]}
          onLog={async (name, weightKg, reps) => {
            await repo.logCustomExercise(today, quickTitle(playing.w), { name, weightKg, reps, sets: playing.w.rounds });
          }}
          onFinish={() => void finish(playing)}
          onClose={() => {
            setPlaying(null);
            void Promise.all([load(), refreshDay()]);
          }}
        />
      )}
    </div>
  );
}
