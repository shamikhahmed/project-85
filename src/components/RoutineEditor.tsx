import { useState } from 'react';
import {
  DEFAULT_WEEK,
  ROUTINE_KEYS,
  ROUTINE_LABEL,
  WEEKDAYS,
  WEEK_ORDER,
  weekNotes,
  weeklyHits,
  type RoutineKey,
  type RoutineWeek,
} from '../domain/routine';

const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Pick a session for each weekday. Saving applies from today; earlier days keep their old plan. */
export function RoutineEditor({
  week,
  onSave,
  onCancel,
}: {
  week: RoutineWeek;
  onSave: (week: RoutineWeek) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<RoutineWeek>(() => [...week]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notes = weekNotes(draft);
  const same = (a: RoutineWeek, b: RoutineWeek) => a.every((k, i) => k === b[i]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(draft);
    } catch {
      setError('Could not save the week. Try again.');
      setBusy(false);
    }
  };

  return (
    <section className="panel stack" aria-labelledby="routine-title">
      <div>
        <h2 id="routine-title" style={{ fontSize: 'var(--text-lg)' }}>
          Your week
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          Applies from today. Past days keep the plan you followed then.
        </p>
      </div>
      <div className="rt-days">
        {WEEK_ORDER.map((d) => (
          <label key={d} className="rt-day">
            <span aria-hidden>{WEEKDAYS[d]}</span>
            <select
              className="select"
              aria-label={DAY_NAME[d]}
              value={draft[d]}
              onChange={(e) => setDraft(draft.map((k, i) => (i === d ? (e.target.value as RoutineKey) : k)))}
            >
              {ROUTINE_KEYS.map((k) => (
                <option key={k} value={k}>
                  {ROUTINE_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <dl className="rt-hits" aria-label="Lifting days per muscle group">
        {weeklyHits(draft).map((h) => (
          <div key={h.group} className={h.days === 0 ? 'none' : ''}>
            <dt>{h.group}</dt>
            <dd>{h.days}x</dd>
          </div>
        ))}
      </dl>
      {notes.length > 0 && (
        <ul className="train-banner warn rt-notes" role="status">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {error && (
        <p className="rt-error" role="alert">
          {error}
        </p>
      )}
      <div className="rt-actions">
        <button type="button" className="btn btn-primary" disabled={busy || same(draft, week)} onClick={() => void save()}>
          Save week
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {!same(draft, DEFAULT_WEEK) && (
        <button type="button" className="btn btn-ghost" onClick={() => setDraft([...DEFAULT_WEEK])}>
          Back to the squash week
        </button>
      )}
    </section>
  );
}
