import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { planPhase, sessionFor } from '../domain/plan';
import { ROUTINE_KEYS, ROUTINE_LABEL, WEEKDAYS } from '../domain/routine';
import { resolveDisplayName, type ActiveSwapMap } from '../domain/exerciseSwap';
import { squashBefore } from '../domain/sessions';
import { carryOver } from '../domain/skipDay';
import type { WorkoutEntry } from '../domain/types';
import { liftAdvice, strengthProgress } from '../domain/strength';
import { addLocalCalendarDays, parseLocalDate, toLocalISODate } from '../lib/dates';
import { PLAN_NOTE_PREFIX } from '../lib/trainingLog';
import { demoUrl, mediaFor } from '../domain/exerciseMedia';
import { mediaSources } from '../components/ExerciseGif';
import { move3dFor } from '../move3d/names';
import { useAppStore } from '../store/useAppStore';
import { Demo, Logger } from './Logger';
import { buildLive, hardCount, lastSets, readLive, volume, type LiveSession } from './live';
import { Head, Icon, Sheet } from './parts';
import { dayKeyOf, exercisesFor, minutesFor } from './sessionInfo';
import { useOverview } from './quick';

const setText = (s: { kg?: number; reps?: number }) => `${s.kg == null ? '' : `${s.kg} × `}${s.reps ?? '–'}`;

export function TrainHome() {
  const settings = useAppStore((s) => s.settings);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = toLocalISODate();
  const [date, setDate] = useState(today);
  const [pick, setPick] = useState<string | null>(null);
  const [history, setHistory] = useState<WorkoutEntry[] | null>(null);
  const [swaps, setSwaps] = useState<ActiveSwapMap>({});
  const [live, setLive] = useState<{ s: LiveSession; key: string } | null>(null);
  const [open, setOpen] = useState<{ name: string; i: number } | null>(null);
  const [choose, setChoose] = useState(false);

  const load = useCallback(async () => {
    const [h, s] = await Promise.all([repo.getWorkoutsInRange(addLocalCalendarDays(today, -400), today), repo.getActiveSwaps(today)]);
    setHistory(h);
    setSwaps(s);
  }, [today]);
  useEffect(() => {
    let off = false;
    void Promise.all([repo.getWorkoutsInRange(addLocalCalendarDays(today, -400), today), repo.getActiveSwaps(today)]).then(([h, s]) => {
      if (off) return;
      setHistory(h);
      setSwaps(s);
    });
    return () => {
      off = true;
    };
  }, [today]);

  const routines = settings?.routines;
  const week = useMemo(() => {
    const wd = (parseLocalDate(today).getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => {
      const d = addLocalCalendarDays(today, i - wd);
      return { date: d, s: sessionFor(d, routines), done: (history ?? []).filter((w) => w.date === d && w.type !== 'rest') };
    });
  }, [today, routines, history]);

  // Fetch this week's few GIFs ahead, so the gym basement does not matter.
  useEffect(() => {
    const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!navigator.onLine || c?.saveData || !('caches' in window)) return;
    const t = window.setTimeout(() => {
      const names = new Set(week.flatMap((d) => exercisesFor(dayKeyOf(d.s, d.date))).flatMap((e) => [e.name, e.blockB ?? '']));
      for (const n of names) {
        const url = n && !move3dFor(n) ? mediaSources(mediaFor(n), 'gif')[0] : null;
        if (url) void fetch(url, { mode: 'no-cors' }).catch(() => undefined);
      }
    }, 3000);
    return () => window.clearTimeout(t);
  }, [week]);

  const planned = sessionFor(date, routines);
  const key = pick ?? dayKeyOf(planned, date);
  const label = pick ? ROUTINE_LABEL[pick as keyof typeof ROUTINE_LABEL] ?? planned.label : planned.label;
  const yday = addLocalCalendarDays(date, -1);
  const legs = squashBefore((history ?? []).filter((w) => w.date === yday), sessionFor(yday, routines).key === 'squash', settings?.skippedSessions?.[yday]?.session === 'squash');
  const light = legs.light && ['legDay', 'legs', 'lower'].includes(key);
  const list = exercisesFor(key, light);
  const blockB = planPhase(date).blockB;
  const nameOf = (e: (typeof list)[number]) => resolveDisplayName(e, { day: key, swaps: date === today ? swaps : {}, useBlockB: blockB });
  const doneToday = (history ?? []).filter((w) => w.date === date && w.type !== 'rest');
  const lifts = useMemo(() => strengthProgress(history ?? [], today).slice(0, 4), [history, today]);
  const carry = date === today && !pick ? carryOver(today, settings?.skippedSessions) : null;

  const start = () => {
    if (!history || !list.length) return;
    const kept = readLive();
    if (kept) return setLive({ s: kept, key });
    setLive({
      key,
      s: buildLive({
        date: today,
        title: label,
        note: `${PLAN_NOTE_PREFIX}${key === 'pump' ? 'Birthday pump' : key === 'core' ? 'Cardio + Core' : ROUTINE_LABEL[key as keyof typeof ROUTINE_LABEL] ?? label}`,
        rows: list.map((e) => ({ name: nameOf(e), planName: e.name, code: e.code, muscle: e.muscle, sets: e.sets, rest: e.rest, cues: e.cues, alts: e.alts, warmupSet: e.warmupSet })),
        history,
      }),
    });
  };
  // Opened by Start on Today, a shortcut or the widget.
  const wants = params.get('play') === '1';
  useEffect(() => {
    if (!wants || !history || !settings) return;
    const t = window.setTimeout(() => {
      setParams({}, { replace: true });
      if (list.length || readLive()) start();
      else if (key === 'squash') go('/squash');
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants, history, settings]);

  if (!settings) return null;
  const kept = readLive();

  return (
    <div className="v-page v-rise">
      <Head title="Train" back={null} right={<Link to="/train/plan" className="v-btn">Full plan</Link>} />
      <div className="v-week" role="group" aria-label="This week">
        {week.map((d) => (
          <button key={d.date} type="button" aria-pressed={d.date === date && !pick} aria-label={`${format(parseLocalDate(d.date), 'EEEE')}, ${d.s.label}${d.done.length ? ', done' : ''}`} onClick={() => { setDate(d.date); setPick(null); }}>
            <b>{WEEKDAYS[parseLocalDate(d.date).getDay()]}</b>
            <span aria-hidden>{d.s.kind === 'rest' ? 'Rest' : d.s.label.split(/\s|\+/)[0].replace(/^Leg$/, 'Legs')}</span>
            <span className={`tick${d.done.length ? ' done' : ''}`} />
          </button>
        ))}
      </div>

      {carry && (
        <div className="v-note">
          {carry.choice === 'tomorrow' ? (
            <>You moved {ROUTINE_LABEL[(carry.session === 'saturday' ? 'arms' : carry.session)]} to today. <button type="button" className="v-link" onClick={() => setPick(carry.session === 'saturday' ? 'arms' : carry.session)}>Open it</button></>
          ) : (
            <>Start with {carry.lifts.join(' and ')}, then today's session.</>
          )}
        </div>
      )}

      {doneToday.map((w) => (
        <div key={w.id} className="v-card">
          <div className="v-row">
            <h2>{w.type === 'strength' ? w.notes?.replace(/^(Plan|Custom): /, '') || 'Lifting' : w.type[0].toUpperCase() + w.type.slice(1)}</h2>
            <span style={{ color: 'var(--accent)' }}><Icon n="check" /></span>
          </div>
          <p className="v-sub">
            {[
              w.recorded || w.durationMin ? `${w.recorded?.minutes ?? w.durationMin} min` : null,
              w.exercises?.length ? `${hardCount(w.exercises) || w.exercises.length} sets` : null,
              w.exercises && volume(w.exercises) ? `${volume(w.exercises).toLocaleString('en')} kg lifted` : null,
              w.recorded?.avgHr ? `average heart rate ${w.recorded.avgHr}` : null,
              w.recorded?.kcal ? `${Math.round(w.recorded.kcal)} kcal` : null,
            ].filter(Boolean).join(', ') || 'Logged'}
          </p>
          {w.recorded?.sources.length ? <p className="v-sub">Seen by {w.recorded.sources.join(' and ')}, counted once</p> : null}
        </div>
      ))}

      {key === 'squash' ? (
        <>
          <Link to="/squash" className="v-go">
            <span style={{ flex: 1 }}><h2>Squash</h2><p>Tap a half of the screen for each point</p></span>
            <span className="v-btn">Start</span>
          </Link>
          <Link to="/train/plan" className="v-card v-row"><span><h2>Warm-up and solo drills</h2><span className="v-sub">Also log a match you already played</span></span><Icon n="next" /></Link>
        </>
      ) : list.length ? (
        <>
          <div className="v-go">
            <span style={{ flex: 1, minWidth: 0 }}>
              <h2>{kept ? kept.title : label}</h2>
              <p>{kept ? 'Workout still open' : `${list.length} exercises, about ${minutesFor(list)} min`}</p>
            </span>
            <button type="button" className="v-btn" onClick={start} disabled={!history}>{kept ? 'Resume' : date === today ? 'Start' : 'Do it today'}</button>
          </div>
          {light && <p className="v-sub">Squash was yesterday, so the leg weights are lighter and there are fewer sets.</p>}
          {planned.note && !pick && <p className="v-sub">{planned.note}</p>}
          <div className="v-list v-card" style={{ paddingBlock: 6 }}>
            {list.map((e, i) => {
              const n = nameOf(e);
              const prev = history ? lastSets(history, n, date === today ? today : '9999').filter((s) => s.kind !== 'warmup') : [];
              const best = [...prev].sort((a, b) => (b.kg ?? 0) - (a.kg ?? 0))[0];
              return (
                <button key={e.code} type="button" onClick={() => setOpen({ name: n, i })}>
                  <span className="v-ex" style={{ gridTemplateColumns: '56px minmax(0,1fr)', flex: 1 }}>
                    <span className="v-thumb"><Demo name={n} still /></span>
                    <span><b>{n}</b><span className="v-sub" style={{ textAlign: 'left' }}>{e.sets.length} sets, {e.muscle}</span></span>
                  </span>
                  <span className="v-sub" style={{ whiteSpace: 'nowrap' }}>{best ? setText(best) : 'New'}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="v-card"><h2>Rest day</h2><p className="v-sub">{planned.note ?? 'Muscle grows today. Walk, stretch and sleep early.'}</p></div>
      )}

      <button type="button" className="v-btn wide" onClick={() => setChoose(true)}>Train something else</button>

      {lifts.length > 0 && (
        <div className="v-card">
          <h2>Your lifts</h2>
          <ul className="v-list">
            {lifts.map((l) => (
              <li key={l.name}><span><b>{l.name}</b><span className="v-sub" style={{ textAlign: 'left' }}>{liftAdvice(l)}</span></span></li>
            ))}
          </ul>
          <Link to="/train/plan?tab=strength" className="v-link">All lifts</Link>
        </div>
      )}
      <div className="v-tiles">
        <Link to="/train/plan?tab=build" className="v-tile">Build a workout<span className="v-sub">Pick muscles and time</span></Link>
        <Link to="/train/plan?tab=library" className="v-tile">Exercise library<span className="v-sub">How to do each one</span></Link>
        <Link to="/train/plan" className="v-tile">Can't train today?<span className="v-sub">Move, merge or drop it</span></Link>
        <Link to="/log?tab=workout" className="v-tile">Log a run or swim<span className="v-sub">If your band missed it</span></Link>
      </div>

      {open && <ExerciseInfo name={open.name} ex={list[open.i]} history={history ?? []} onClose={() => setOpen(null)} />}
      {choose && (
        <Sheet title="Train something else" onClose={() => setChoose(false)}>
          <p className="v-sub">A changed day is still a training day.</p>
          <div className="v-chips">
            {[...ROUTINE_KEYS.filter((k) => k !== 'rest' && k !== key), 'core' as const].map((k) => (
              <button key={k} type="button" className="v-btn" onClick={() => { setPick(k); setDate(today); setChoose(false); }}>{k === 'core' ? 'Cardio + Core' : ROUTINE_LABEL[k]}</button>
            ))}
          </div>
        </Sheet>
      )}
      {live && (
        <Logger start={live.s} dayKey={live.key} history={history ?? []} onClose={() => { setLive(null); void load(); }} onSaved={async () => { await Promise.all([load(), refreshDay()]); await useOverview.getState().load(); }} />
      )}
    </div>
  );
}

function ExerciseInfo({ name, ex, history, onClose }: { name: string; ex: ReturnType<typeof exercisesFor>[number]; history: WorkoutEntry[]; onClose: () => void }) {
  const key = name.toLowerCase();
  const rows = history.filter((w) => w.exercises?.some((e) => e.name.toLowerCase() === key && (e.weightKg != null || e.reps != null))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const own = name === ex.name;
  return (
    <Sheet title={name} onClose={onClose}>
      <div className="v-stage"><Demo name={name} /></div>
      {own && ex.cues.length > 0 && <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>{ex.cues.map((c) => <li key={c}>{c}</li>)}</ul>}
      {own && ex.why && <p className="v-sub">{ex.why}</p>}
      <div>
        <h2>History</h2>
        {rows.length ? (
          <ul className="v-list">
            {rows.map((w) => {
              const e = w.exercises!.find((x) => x.name.toLowerCase() === key)!;
              return <li key={w.id}><b>{format(parseLocalDate(w.date), 'd MMM')}</b><span className="v-sub">{(e.setLogs?.filter((s) => s.kind !== 'warmup') ?? [{ kg: e.weightKg, reps: e.reps }]).map(setText).join(', ')}</span></li>;
            })}
          </ul>
        ) : <p className="v-sub">Nothing logged yet.</p>}
      </div>
      <a className="v-btn" href={demoUrl(name)} target="_blank" rel="noopener">Watch a video</a>
    </Sheet>
  );
}
