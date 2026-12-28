/**
 * Today, Precision OS: weight hero, today's mission, activity meters, meal ideas,
 * a 7-day consistency strip and six quick actions. Every number comes from logged data;
 * an empty value reads "Not logged", never zero.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { missionFor, planPhase, PLAN_END, PLAN_START, sessionFor } from '../domain/plan';
import { mealIdeas } from '../domain/quickLog';
import type { AppSettings, DayAggregate, FoodLibraryItem, ISODate } from '../domain/types';
import { addLocalCalendarDays, eachISODate, parseLocalDate } from '../lib/dates';
import type { QuickLogMode } from './QuickLogSheet';
import { loggedAnything } from '../lib/logged';

type Mode = Exclude<QuickLogMode, null>;

/* ── Weight hero ───────────────────────────────────────────── */

export function WeightHero({
  settings,
  series,
  today,
  onLog,
}: {
  settings: AppSettings;
  series: { date: ISODate; weightKg: number }[];
  today: ISODate;
  onLog: () => void;
}) {
  const past = series.filter((w) => w.date <= today);
  const latest = past.at(-1) ?? null;
  const last7 = past.filter((w) => w.date > addLocalCalendarDays(today, -7));
  const avg7 = last7.length >= 3 ? last7.reduce((s, w) => s + w.weightKg, 0) / last7.length : null;
  const lost = latest ? Math.round((settings.startingWeightKg - latest.weightKg) * 10) / 10 : null;
  const toGo = latest ? Math.max(0, Math.round((latest.weightKg - settings.targetWeightKg) * 10) / 10) : null;

  return (
    <section className="panel w-hero" aria-labelledby="w-hero-label">
      <p className="w-kicker" id="w-hero-label">
        {latest ? (latest.date === today ? 'This morning' : `Last weigh-in · ${format(parseLocalDate(latest.date), 'EEE d MMM')}`) : 'Current weight'}
      </p>
      <div className="w-main">
        <p className="w-number" aria-label={latest ? `${latest.weightKg} kilograms` : 'No weight logged'}>
          {latest ? latest.weightKg.toFixed(1) : '—'}
          <span className="w-unit">kg</span>
        </p>
        {past.length >= 2 && <Sparkline points={past.slice(-21).map((w) => w.weightKg)} />}
      </div>
      <dl className="w-stats">
        <div>
          <dt>Start</dt>
          <dd>{settings.startingWeightKg}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{settings.targetWeightKg}</dd>
        </div>
        <div>
          <dt>{lost != null && lost < 0 ? 'Up' : 'Lost'}</dt>
          <dd>{lost == null ? '—' : Math.abs(lost)}</dd>
        </div>
        <div>
          <dt>To go</dt>
          <dd>{toGo ?? '—'}</dd>
        </div>
      </dl>
      {latest ? (
        <p className="w-foot">
          {avg7 != null ? `7-day average ${avg7.toFixed(1)} kg from ${last7.length} weigh-ins.` : 'The 7-day average appears after 3 weigh-ins this week.'}
          {latest.date !== today && (
            <>
              {' '}
              <button type="button" className="link-btn" onClick={onLog}>
                Weigh in today
              </button>
            </>
          )}
        </p>
      ) : (
        <>
          <p className="w-foot">Your trend starts with the first honest morning weigh-in.</p>
          <button type="button" className="btn btn-primary" onClick={onLog}>
            Log first weigh-in
          </button>
        </>
      )}
    </section>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const w = 112;
  const h = 44;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (w - 6) + 3, h - 4 - ((p - min) / span) * (h - 8)] as const);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const [lx, ly] = xy[xy.length - 1];
  const dir = points[points.length - 1] < points[0] ? 'down' : points[points.length - 1] > points[0] ? 'up' : 'flat';
  return (
    <svg className="w-spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Last ${points.length} weigh-ins, trending ${dir}`}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="3.5" fill="currentColor" />
    </svg>
  );
}

/* ── Today's mission ───────────────────────────────────────── */

export function TodayMission({ date, routines, trained }: { date: ISODate; routines: AppSettings['routines']; trained: boolean }) {
  const navigate = useNavigate();
  const before = date < PLAN_START;
  const after = date > PLAN_END;
  const session = sessionFor(before ? PLAN_START : date, routines);
  const phase = planPhase(date);
  const mission = missionFor(before ? PLAN_START : date);
  const rest = session.kind === 'rest' || session.kind === 'saturday';
  const cta = trained
    ? { label: 'Open Train', to: '/train' }
    : session.kind === 'lift'
      ? { label: 'Start today’s session', to: '/train?play=1' }
      : session.kind === 'squash'
        ? { label: 'Score a match', to: '/squash' }
        : { label: 'Review recovery', to: '/recovery' };
  return (
    <section className={`panel t-mission ${rest ? 'rest' : session.kind}`} aria-labelledby="t-mission-title">
      <p className="w-kicker">
        {before ? 'Starts Tue 3 Nov' : after ? 'Today' : `Today · Week ${phase.week} · ${phase.mode}`}
        {trained && <span className="t-done"> · Done ✓</span>}
      </p>
      <h2 id="t-mission-title" className="t-mission-title">
        {before ? 'First session: Push' : rest ? 'Recovery' : session.label}
      </h2>
      <p className="muted t-mission-sub">
        {rest
          ? 'Easy walk, water, sleep. Rest is part of the plan.'
          : session.kind === 'squash'
            ? 'Warm up 8 min, then log the match with the score.'
            : session.note ?? (after ? 'Beat last time by one rep or a small plate.' : `Week ${mission.week}: ${mission.text}`)}
      </p>
      <button type="button" className="btn btn-primary" onClick={() => void navigate(cta.to)}>
        {cta.label}
      </button>
    </section>
  );
}

/* ── Activity meters ───────────────────────────────────────── */

export function ActivityMeters({
  agg,
  settings,
  calorieTarget,
  onOpen,
}: {
  agg: DayAggregate;
  settings: AppSettings;
  calorieTarget: number;
  onOpen: (m: Mode) => void;
}) {
  const food = agg.foodEntryCount > 0;
  const rows: { id: string; label: string; mode: Mode; now: number | null; target: number; unit: string }[] = [
    { id: 'kcal', label: 'Calories', mode: 'meal', now: food ? Math.round(agg.calories) : null, target: calorieTarget, unit: 'kcal' },
    { id: 'protein', label: 'Protein', mode: 'meal', now: food ? Math.round(agg.proteinG) : null, target: settings.proteinTargetG, unit: 'g' },
    { id: 'steps', label: 'Steps', mode: 'steps', now: agg.steps, target: settings.stepsTarget, unit: '' },
    { id: 'water', label: 'Water', mode: 'water', now: agg.waterMl > 0 ? agg.waterMl : null, target: settings.waterTargetMl, unit: 'ml' },
  ];
  return (
    <section className="panel" aria-labelledby="meters-title">
      <h2 id="meters-title" className="sr-only">
        Today so far
      </h2>
      <ul className="meters">
        {rows.map((r) => {
          const pct = r.now == null ? 0 : Math.min(1, r.now / r.target);
          const over = r.id === 'kcal' && r.now != null && r.now > r.target;
          return (
            <li key={r.id}>
              <button type="button" className="meter" onClick={() => onOpen(r.mode)} aria-label={`${r.label}: ${r.now == null ? 'not logged' : `${r.now} of ${r.target} ${r.unit}`}. Log ${r.label.toLowerCase()}`}>
                <span className="meter-label">{r.label}</span>
                <span className="meter-value">
                  {r.now == null ? <span className="meter-empty">Not logged</span> : r.now.toLocaleString()}
                  <span className="meter-target"> / {r.target.toLocaleString()}{r.unit ? ` ${r.unit}` : ''}</span>
                </span>
                <span className={`meter-bar${over ? ' over' : ''}`} aria-hidden>
                  <span style={{ transform: `scaleX(${pct})` }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ── Meal ideas ────────────────────────────────────────────── */

export function MealIdeasCard({
  library,
  caloriesLeft,
  proteinLeft,
  avoidChai,
  onLog,
}: {
  library: FoodLibraryItem[];
  caloriesLeft: number | null;
  proteinLeft: number | null;
  avoidChai: boolean;
  onLog: () => void;
}) {
  const ideas = useMemo(() => mealIdeas(library, caloriesLeft, proteinLeft, { avoidChai }), [library, caloriesLeft, proteinLeft, avoidChai]);
  if (!ideas.length || caloriesLeft == null) return null;
  return (
    <section className="panel" aria-labelledby="ideas-title">
      <div className="section-head">
        <h2 id="ideas-title" className="t-section">
          Fits what’s left
        </h2>
        <span className="muted" style={{ fontSize: 'var(--text-footnote)' }}>
          {caloriesLeft} kcal{proteinLeft != null && proteinLeft > 0 ? ` · ${proteinLeft} g protein` : ''} left
        </span>
      </div>
      <ul className="ideas">
        {ideas.map(({ item, why }) => (
          <li key={item.id}>
            <span className="idea-name">{item.name}</span>
            <span className="dim idea-why">{why}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn" onClick={onLog}>
        Log a meal
      </button>
    </section>
  );
}

/* ── Consistency strip ─────────────────────────────────────── */

export function ConsistencyStrip({ today, routines, refreshKey }: { today: ISODate; routines: AppSettings['routines']; refreshKey: unknown }) {
  const [days, setDays] = useState<DayAggregate[] | null>(null);
  useEffect(() => {
    let off = false;
    void repo.loadAggregatesInRange(addLocalCalendarDays(today, -6), today).then((d) => {
      if (!off) setDays(d);
    });
    return () => {
      off = true;
    };
  }, [today, refreshKey]);
  if (!days) return null;
  const by = new Map(days.map((d) => [d.date, d]));
  const dates = eachISODate(addLocalCalendarDays(today, -6), today);
  const logged = dates.filter((d) => loggedAnything(by.get(d))).length;
  const planned = dates.filter((d) => ['lift', 'squash'].includes(sessionFor(d, routines).kind));
  const trainedPlanned = planned.filter((d) => (by.get(d)?.workoutTypes.length ?? 0) > 0).length;
  return (
    <section className="panel" aria-labelledby="streak-title">
      <div className="section-head">
        <h2 id="streak-title" className="t-section">
          Last 7 days
        </h2>
        <span className="muted" style={{ fontSize: 'var(--text-footnote)' }}>
          {logged}/7 logged · {trainedPlanned}/{planned.length} sessions
        </span>
      </div>
      <ol className="strip">
        {dates.map((d) => {
          const a = by.get(d);
          const kind = sessionFor(d, routines).kind;
          const trainDay = kind === 'lift' || kind === 'squash';
          const trained = (a?.workoutTypes.length ?? 0) > 0;
          const didLog = loggedAnything(a);
          const label = `${format(parseLocalDate(d), 'EEEE')}: ${didLog ? 'logged' : 'not logged'}${trainDay ? (trained ? ', trained' : ', session not logged') : trained ? ', extra workout' : ', rest day'}`;
          return (
            <li key={d} className={d === today ? 'today' : undefined} aria-label={label}>
              <span className="strip-day" aria-hidden>
                {format(parseLocalDate(d), 'EEEEE')}
              </span>
              <span className={`strip-cell${didLog ? ' logged' : ''}${trained ? ' trained' : ''}${trainDay && !trained && d < today ? ' missed' : ''}`} aria-hidden>
                {trained ? '✓' : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="dim strip-key">Filled = logged · ✓ = trained · outline = planned session not logged</p>
    </section>
  );
}

/* ── Quick actions ─────────────────────────────────────────── */

const ACTIONS: { mode: Mode; label: string; icon: string }[] = [
  { mode: 'weight', label: 'Weight', icon: 'M5 16h10M10 4a5 5 0 015 5H5a5 5 0 015-5zM10 9l2-2' },
  { mode: 'meal', label: 'Meal', icon: 'M6 3v6a2 2 0 004 0V3M8 9v8M14 3c-1.5 1-2 3-2 5s.5 3 2 3v6' },
  { mode: 'water', label: 'Water', icon: 'M10 3s5 5.5 5 9a5 5 0 01-10 0c0-3.5 5-9 5-9z' },
  { mode: 'steps', label: 'Steps', icon: 'M7 14c-1.5 0-2.5-1-2.5-3S5.5 6 7 6s2 1.5 2 3.5S8.5 14 7 14zM13 10c-1.5 0-2.5-1-2.5-3S11.5 2 13 2s2 1.5 2 3.5S14.5 10 13 10zM6 16.5h2M12 12.5h2' },
  { mode: 'sleep', label: 'Sleep', icon: 'M15 12.5A6 6 0 117.5 5a5 5 0 007.5 7.5z' },
  { mode: 'smoke', label: 'Smoking', icon: 'M3 13h11v3H3zM16 13v3M14.5 10c0-1.5 1.5-1.5 1.5-3s-1-2-1-2' },
];

export function QuickActions({ onOpen }: { onOpen: (m: Mode) => void }) {
  return (
    <section className="panel" aria-labelledby="qa-title">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h2 id="qa-title" className="t-section">
          Log
        </h2>
        <button type="button" className="link-btn qa-voice" onClick={() => onOpen('voice')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2" />
            <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Say it
        </button>
      </div>
      <div className="qa-grid">
        {ACTIONS.map((a) => (
          <button key={a.mode} type="button" className="qa" onClick={() => onOpen(a.mode)}>
            <svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path d={a.icon} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{a.label}</span>
          </button>
        ))}
      </div>
      <div className="qa-more">
        <Link to="/log?tab=workout">Workout</Link>
        <Link to="/log">Full log</Link>
      </div>
    </section>
  );
}
