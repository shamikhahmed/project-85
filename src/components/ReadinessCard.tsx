import { useCallback, useEffect, useState } from 'react';
import * as repo from '../data/repository';
import { sessionFor } from '../domain/plan';
import { assessReadiness, type Readiness } from '../domain/readiness';
import type { DailyNotes, ISODate } from '../domain/types';
import { previousISODate, sleepDurationHours } from '../lib/dates';
import { useOverview } from '../v1/quick';
import { useAppStore } from '../store/useAppStore';

const SORE: [1 | 2 | 3 | 4, string][] = [
  [1, 'Fresh'],
  [2, 'Stiff'],
  [3, 'Sore'],
  [4, 'Very sore'],
];
const ENERGY: [1 | 2 | 3 | 4, string][] = [
  [1, 'Drained'],
  [2, 'Low'],
  [3, 'Good'],
  [4, 'Great'],
];
const LEVEL_LABEL: Record<Readiness['level'], string> = { good: 'Ready', ok: 'Steady', low: 'Take it easier', unknown: 'Not enough yet' };

/** Morning check-in (soreness, energy) and the readiness estimate built from it. */
export function ReadinessCard({ date }: { date: ISODate }) {
  const routines = useAppStore((s) => s.settings?.routines);
  const sleepTick = useAppStore((s) => s.todayAgg?.sleepHours);
  const [notes, setNotes] = useState<DailyNotes | undefined>();
  const [r, setR] = useState<Readiness | null>(null);
  const [editing, setEditing] = useState(false);
  // With a real recovery score this card only asks how he feels: two different scores would argue.
  const recovery = useOverview((s) => s.data?.score?.recovery ?? null);

  const load = useCallback(async () => {
    const y = previousISODate(date);
    const [n, sleep, yWorkouts] = await Promise.all([repo.getNotesByDate(date), repo.getSleepByDate(y), repo.getWorkoutsByDate(y)]);
    const kind = sessionFor(date, routines).kind;
    setNotes(n);
    setR(
      assessReadiness({
        sleepHours: sleep ? sleepDurationHours(sleep.bedtime, sleep.wakeTime) : null,
        notes: n,
        yesterday: yWorkouts,
        todayKind: kind === 'lift' || kind === 'squash' ? kind : 'rest',
      }),
    );
  }, [date, routines]);

  useEffect(() => {
    void load();
  }, [load, sleepTick]);

  const answer = async (patch: Pick<DailyNotes, 'soreness'> | Pick<DailyNotes, 'energyLevel'>) => {
    await repo.upsertNotes(date, patch);
    await load();
  };

  if (!r) return null;
  const asked = !!notes?.soreness && !!notes?.energyLevel;
  const showQuestions = !asked || editing;

  return (
    <section className={`panel ready-card ${r.level}`} aria-labelledby="ready-title">
      <div className="section-head">
        <h2 id="ready-title" className="t-section">
          {recovery == null ? 'Readiness' : 'How do you feel?'}
        </h2>
        <span className="dim" style={{ fontSize: 'var(--text-caption)' }}>
          {recovery == null ? `Estimate, ${r.inputs} of 4 inputs` : `Recovery ${recovery}`}
        </span>
      </div>

      {r.score != null && recovery == null && (
        <div className="ready-main">
          <span className="ready-score">{r.score}</span>
          <div>
            <strong className="ready-level">{LEVEL_LABEL[r.level]}</strong>
            <p className="muted ready-advice">{r.advice}</p>
          </div>
        </div>
      )}
      {r.reasons.length > 0 && <p className="dim ready-why">{r.reasons.join(' · ')}</p>}

      {showQuestions ? (
        <div className="ready-q">
          <Question label="Muscles" options={SORE} value={notes?.soreness} onPick={(v) => void answer({ soreness: v })} />
          <Question label="Energy" options={ENERGY} value={notes?.energyLevel} onPick={(v) => void answer({ energyLevel: v })} />
          {asked && (
            <button type="button" className="link-btn" onClick={() => setEditing(false)}>
              Done
            </button>
          )}
          {r.score == null && <p className="dim" style={{ margin: 0, fontSize: 'var(--text-footnote)' }}>{r.advice}</p>}
        </div>
      ) : (
        <button type="button" className="link-btn" onClick={() => setEditing(true)}>
          Change check-in
        </button>
      )}
    </section>
  );
}

function Question({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: [1 | 2 | 3 | 4, string][];
  value: number | undefined;
  onPick: (v: 1 | 2 | 3 | 4) => void;
}) {
  return (
    <div className="ready-row" role="group" aria-label={label}>
      <span className="label" style={{ margin: 0 }}>
        {label}
      </span>
      <div className="ready-opts">
        {options.map(([v, t]) => (
          <button key={v} type="button" className={`ql-chip${value === v ? ' active' : ''}`} aria-pressed={value === v} onClick={() => onPick(v)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
