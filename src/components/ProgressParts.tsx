/**
 * Progress, Precision OS: summary header, whole-plan consistency calendar and milestones.
 */
import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { buildMilestones, type Milestone } from '../domain/milestones';
import { sessionFor } from '../domain/plan';
import type { AppSettings, DayAggregate, ISODate } from '../domain/types';
import { addLocalCalendarDays, calendarDaysRemaining, eachISODate, parseLocalDate } from '../lib/dates';
import { loggedAnything } from '../lib/logged';

export function ProgressHeader({
  settings,
  weights,
  today,
}: {
  settings: AppSettings;
  weights: { date: ISODate; weightKg: number }[];
  today: ISODate;
}) {
  const latest = weights.filter((w) => w.date <= today).at(-1) ?? null;
  const lost = latest ? Math.round((settings.startingWeightKg - latest.weightKg) * 10) / 10 : null;
  const daysLeft = calendarDaysRemaining(settings.deadline, today);
  const d = (iso: ISODate) => format(parseLocalDate(iso), 'd MMM');
  return (
    <section className="panel" aria-label="Where you stand">
      <dl className="p-head">
        <div>
          <dt>Start</dt>
          <dd>{settings.startingWeightKg} kg</dd>
          <dd className="p-note">{d(settings.startDate)}</dd>
        </div>
        <div>
          <dt>Latest</dt>
          <dd>{latest ? `${latest.weightKg} kg` : '—'}</dd>
          <dd className="p-note">{latest ? d(latest.date) : 'No weigh-in'}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{settings.targetWeightKg} kg</dd>
          <dd className="p-note">{lost != null ? `${Math.abs(lost)} kg ${lost >= 0 ? 'lost' : 'up'}` : ' '}</dd>
        </div>
        <div>
          <dt>Deadline</dt>
          <dd>{d(settings.deadline)}</dd>
          <dd className="p-note">{daysLeft > 0 ? `${daysLeft} days left` : 'Reached'}</dd>
        </div>
      </dl>
    </section>
  );
}

/** Loads every day of the plan once; both the calendar and milestones read from it. */
export function usePlanDays(settings: AppSettings | null, today: ISODate) {
  const [days, setDays] = useState<DayAggregate[] | null>(null);
  useEffect(() => {
    if (!settings) return;
    let off = false;
    void repo.loadAggregatesInRange(settings.startDate, today).then((d) => {
      if (!off) setDays(d);
    });
    return () => {
      off = true;
    };
  }, [settings, today]);
  return days;
}

export function ConsistencyCalendar({ settings, days, today }: { settings: AppSettings; days: DayAggregate[]; today: ISODate }) {
  const by = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  // Monday-start weeks covering the plan.
  const start = settings.startDate;
  const end = settings.deadline;
  const dow = (parseLocalDate(start).getDay() + 6) % 7;
  const first = addLocalCalendarDays(start, -dow);
  const all = eachISODate(first, end);
  const weeks: ISODate[][] = [];
  for (let i = 0; i < all.length; i += 7) weeks.push(all.slice(i, i + 7));
  const inPlan = (d: ISODate) => d >= start && d <= end;
  const past = all.filter((d) => inPlan(d) && d <= today);
  const logged = past.filter((d) => loggedAnything(by.get(d))).length;
  const trained = past.filter((d) => (by.get(d)?.workoutTypes.length ?? 0) > 0).length;

  return (
    <section className="panel" aria-labelledby="cal-title">
      <div className="section-head">
        <h2 id="cal-title" className="t-section">
          Consistency
        </h2>
        <span className="muted" style={{ fontSize: 'var(--text-footnote)' }}>
          {logged}/{past.length} days logged · {trained} trained
        </span>
      </div>
      <div className="cal" role="grid" aria-label="Plan calendar">
        <div className="cal-row cal-headrow" role="row" aria-hidden>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
            <span key={i} className="cal-dow">
              {l}
            </span>
          ))}
        </div>
        {weeks.map((wk) => (
          <div key={wk[0]} className="cal-row" role="row">
            {wk.map((d) => {
              if (!inPlan(d)) return <span key={d} className="cal-cell out" aria-hidden />;
              const a = by.get(d);
              const future = d > today;
              const didLog = loggedAnything(a);
              const did = (a?.workoutTypes.length ?? 0) > 0;
              const kind = sessionFor(d, settings.routines).kind;
              const planned = kind === 'lift' || kind === 'squash';
              const missed = !future && planned && !did && d < today;
              const label = `${format(parseLocalDate(d), 'EEE d MMM')}: ${future ? 'ahead' : `${didLog ? 'logged' : 'not logged'}${did ? ', trained' : missed ? ', planned session not logged' : ''}`}`;
              return (
                <span
                  key={d}
                  role="gridcell"
                  aria-label={label}
                  title={label}
                  className={`cal-cell${future ? ' future' : ''}${didLog ? ' logged' : ''}${did ? ' trained' : ''}${missed ? ' missed' : ''}${d === today ? ' today' : ''}`}
                >
                  {did ? '✓' : ''}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="dim strip-key">
        Filled = logged · ✓ = trained · dashed = planned session not logged. Gaps don’t erase anything.
      </p>
    </section>
  );
}

const KIND_LABEL: Record<Milestone['kind'], string> = { weight: 'Weight', training: 'Training', consistency: 'Consistency' };

export function MilestonesCard({
  settings,
  weights,
  days,
}: {
  settings: AppSettings;
  weights: { date: ISODate; weightKg: number }[];
  days: DayAggregate[];
}) {
  const list = useMemo(
    () =>
      buildMilestones({
        startKg: settings.startingWeightKg,
        targetKg: settings.targetWeightKg,
        weights,
        trainingDates: days.filter((d) => d.workoutTypes.length > 0).map((d) => d.date),
        loggedDates: days.filter((d) => loggedAnything(d)).map((d) => d.date),
      }),
    [settings, weights, days],
  );
  const earned = list.filter((m) => m.reached).length;
  return (
    <section className="panel" aria-labelledby="milestones-title">
      <div className="section-head">
        <h2 id="milestones-title" className="t-section">
          Milestones
        </h2>
        <span className="muted" style={{ fontSize: 'var(--text-footnote)' }}>
          {earned} earned
        </span>
      </div>
      <ul className="ms-list">
        {list.map((m) => (
          <li key={m.id} className={m.reached ? 'done' : 'next'}>
            <span className="ms-mark" aria-hidden>
              {m.reached ? '✓' : ''}
            </span>
            <span className="ms-body">
              <span className="ms-title">{m.title}</span>
              <span className="dim ms-meta">
                {KIND_LABEL[m.kind]} · {m.reached ? format(parseLocalDate(m.reached), 'd MMM') : 'Next'}
              </span>
              {!m.reached && m.progress != null && (
                <span className="meter-bar" role="img" aria-label={`${Math.round(m.progress * 100)}% of the way`}>
                  <span style={{ transform: `scaleX(${m.progress})` }} />
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="dim strip-key">Weight milestones use the 7-day average, so one light morning can’t unlock them.</p>
    </section>
  );
}
