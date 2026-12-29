import { loadText, toUnit, unitOf } from '../domain/gym';
import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import * as repo from '../data/repository';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import {
  METRIC_LABEL,
  liftAdvice,
  strengthProgress,
  type LiftProgress,
  type StrengthPoint,
  type StrengthStatus,
} from '../domain/strength';
import type { WorkoutEntry } from '../domain/types';

const STATUS: Record<StrengthStatus, { label: string; icon: string }> = {
  up: { label: 'Going up', icon: '↑' },
  steady: { label: 'Steady', icon: '→' },
  stalled: { label: 'Stalled', icon: '!' },
  slipping: { label: 'Slipping', icon: '↓' },
  new: { label: 'New', icon: '·' },
};
const day = (iso: string) => format(parseLocalDate(iso), 'd MMM');

function setText(name: string, p: StrengthPoint): string {
  if (!p.weightKg) return `${p.reps} reps`;
  return `${loadText(name, p.weightKg)}${p.reps ? ` x ${p.reps}` : ''}`;
}

function headline(l: LiftProgress): { value: string; what: string } {
  if (l.metric === 'reps') return { value: String(l.best.value), what: 'best reps' };
  return { value: loadText(l.name, l.best.value), what: l.metric === 'e1rm' ? 'est. 1-rep max' : 'top weight' };
}

/** Progress per lift: chart, records and a nudge when one stops moving. */
export function StrengthPanel() {
  const today = toLocalISODate();
  const [rows, setRows] = useState<WorkoutEntry[] | null>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let off = false;
    void repo.getWorkoutsInRange('2000-01-01', today).then((r) => {
      if (!off) setRows(r);
    });
    return () => {
      off = true;
    };
  }, [today]);

  const lifts = useMemo(() => (rows ? strengthProgress(rows, today) : []), [rows, today]);
  const count = (...s: StrengthStatus[]) => lifts.filter((l) => s.includes(l.status)).length;
  const shown = lifts.filter((l) => l.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="stack">
      <header className="panel page-header stack">
        <div>
          <p className="muted" style={{ margin: 0 }}>
            From the best set of each session.
          </p>
        </div>
        {lifts.length > 0 && (
          <dl className="stat-row">
            <div>
              <dt>Going up</dt>
              <dd>{count('up')}</dd>
            </div>
            <div>
              <dt>Need a look</dt>
              <dd>{count('stalled', 'slipping')}</dd>
            </div>
            <div>
              <dt>Lifts logged</dt>
              <dd>{lifts.length}</dd>
            </div>
          </dl>
        )}
      </header>

      {rows && lifts.length === 0 && (
        <p className="panel muted" style={{ margin: 0 }}>
          Nothing logged yet. Save a top set in Plan and its chart starts here.
        </p>
      )}
      {lifts.length > 8 && (
        <input
          className="input"
          type="search"
          placeholder="Find a lift"
          aria-label="Find a lift"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {query && shown.length === 0 && <p className="muted" style={{ margin: 0 }}>No logged lift matches “{query}”.</p>}

      <div className="stack">
        {shown.map((l) => (
          <LiftCard key={l.name} lift={l} />
        ))}
      </div>

      {lifts.length > 0 && (
        <p className="dim" style={{ margin: 0, fontSize: 'var(--text-caption)' }}>
          The 1-rep max is an estimate (Epley) from sets of 10 reps or fewer; above that it is not reliable, so those lifts
          show the weight itself. Deload week is left out of the trend.
        </p>
      )}
    </div>
  );
}

function LiftCard({ lift: l }: { lift: LiftProgress }) {
  const [open, setOpen] = useState(false);
  const h = headline(l);
  // Deload weights are planned lows: they stay in the table, not in the line.
  const line = l.points.filter((p) => !p.deload).map((p) => (l.metric === 'reps' ? p : { ...p, value: toUnit(l.name, p.value) }));
  return (
    <details className="ex lift" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>
          <span className="ex-name">{l.name}</span>
          <span className={`lift-status ${l.status}`}>
            {STATUS[l.status].icon !== '·' && <span aria-hidden>{STATUS[l.status].icon} </span>}{STATUS[l.status].label}
          </span>
        </span>
        <span className="lift-best">
          <strong>{h.value}</strong>
          <small>{h.what}</small>
        </span>
        <span className="ex-chev" aria-hidden>
          ›
        </span>
      </summary>
      {open && (
        <div className="ex-body">
          <p className="muted" style={{ margin: 0 }}>
            {liftAdvice(l)}
          </p>
          {line.length > 1 && (
            <figure className="lift-chart">
              <figcaption>{METRIC_LABEL[l.metric]}{l.metric === 'reps' ? '' : ` (${unitOf(l.name)})`}</figcaption>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={line} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={day} stroke="var(--text-dim)" fontSize={11} tickLine={false} minTickGap={28} />
                  <YAxis
                    width={38}
                    domain={['auto', 'auto']}
                    allowDecimals={l.metric !== 'reps'}
                    stroke="var(--text-dim)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip cursor={{ stroke: 'var(--border)' }} content={<PointTip name={l.name} metric={METRIC_LABEL[l.metric]} />} />
                  <Line
                    type="linear"
                    dataKey="value"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    isAnimationActive={false}
                    dot={{ r: 4, fill: 'var(--accent)', stroke: 'var(--bg-elevated)', strokeWidth: 2 }}
                    activeDot={{ r: 6, stroke: 'var(--bg-elevated)', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </figure>
          )}
          <table className="ex-sets">
            <thead>
              <tr>
                <th>Day</th>
                <th>Top set</th>
                <th>{l.metric === 'e1rm' ? 'Est. max' : ''}</th>
              </tr>
            </thead>
            <tbody>
              {[...l.points]
                .reverse()
                .slice(0, 6)
                .map((p) => (
                  <tr key={p.date}>
                    <td>{day(p.date)}</td>
                    <td>{setText(l.name, p)}</td>
                    <td>
                      {l.metric === 'e1rm' ? `${loadText(l.name, p.value)} ` : ''}
                      {p.date === l.best.date ? 'Best' : p.deload ? 'Deload' : ''}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

function PointTip({ name, active, payload, metric }: { name: string; active?: boolean; payload?: { payload: StrengthPoint }[]; metric: string }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="lift-tip">
      <strong>{p.value}{metric === METRIC_LABEL.reps ? '' : ` ${unitOf(name)}`}</strong> {metric}
      <span>
        {day(p.date)} · {setText(name, p)}
      </span>
    </div>
  );
}
