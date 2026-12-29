import { toUnit, unitOf } from '../domain/gym';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { sessionFor } from '../domain/plan';
import { WEEKDAYS } from '../domain/routine';
import type { WorkoutEntry } from '../domain/types';
import { addLocalCalendarDays, parseLocalDate } from '../lib/dates';
import { demoUrl } from '../domain/exerciseMedia';
import { useAppStore } from '../store/useAppStore';
import { move3dFor, stillOf } from '../move3d/names';
import { coachLive, focusKey, loadCoach, sessionOf, targetFor, type CoachData } from '../coach/app';
import { FOCUS, focusById, LEVEL_NAME, levelOf, groupSessions, type CoachRow, type Session } from '../coach/plan';
import { liftOf } from '../coach/kit';
import { Demo } from './Logger';
import type { TipArea } from '../coach/tips';
import { hardCount, lastSets, readLive, toExercises, volume, type LiveSession } from './live';
import { Head, Icon, Sheet, Waiting } from './parts';
import { chooseDay, COVER, DayChoice, nameOf } from './DayChoice';
import { didWhat } from './sessionInfo';
import { Tips } from './Tips';
import { useCoach, useOverview } from './quick';

const Logger = lazy(() => import('./Logger').then((m) => ({ default: m.Logger })));
const setText = (name: string, s: { kg?: number; reps?: number }) => `${s.kg == null ? '' : `${toUnit(name, s.kg)} × `}${s.reps ?? '–'}`;
const TRAIN_TIPS = ['train', 'recovery'] as const satisfies readonly TipArea[];
const ARROW = { up: '↑', down: '↓', same: '', find: '' } as const;

export function TrainHome() {
  const settings = useAppStore((s) => s.settings);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const setToast = useAppStore((s) => s.setToast);
  const c = useCoach((s) => s.data);
  const load = useCoach((s) => s.load);
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const [pick, setPick] = useState<string | null>(params.get('do'));
  const [live, setLive] = useState<{ s: LiveSession; c: CoachData } | null>(null);
  const [open, setOpen] = useState<CoachRow | null>(null);
  const [choose, setChoose] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!c) void load();
  }, [c, load]);

  const routines = settings?.routines;
  const week = useMemo(() => {
    if (!c) return [];
    const wd = (parseLocalDate(c.today).getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => {
      const d = addLocalCalendarDays(c.today, i - wd);
      const done = c.history.filter((w) => w.date === d && w.type !== 'rest' && w.type !== 'walking');
      const plan = focusKey(sessionFor(d, routines).key);
      const id = d === c.today && c.picked ? c.best.id : plan;
      // Done days say what he did, the others what is planned.
      const words = done.length ? didWhat(done) : id === 'squash' && !(d === c.today && c.picked) ? ['Squash', 'or lift'] : nameOf(id).replace(' day', '').split(' + ').map((x) => (x === 'Leg' ? 'Legs' : x));
      return { date: d, words, label: sessionFor(d, routines).label, rest: sessionFor(d, routines).kind === 'rest', key: focusKey(sessionFor(d, routines).key), done };
    });
  }, [c, routines]);

  const id = pick ?? c?.best.id ?? 'rest';
  const session = useMemo<Session | null>(() => (c ? sessionOf(c, id) : null), [c, id]);
  const start = useCallback((full: Session, data: CoachData, short = false) => {
    const s = short ? { ...full, rows: full.rows.filter((r) => r.must) } : full;
    const kept = readLive();
    setLive({ s: kept ?? coachLive(data, s), c: data });
  }, []);

  // Opened by Start on Today, a shortcut or the widget.
  const wants = params.get('play') === '1';
  useEffect(() => {
    if (!wants || !c) return;
    const t = window.setTimeout(() => {
      setParams({}, { replace: true });
      const s = session ?? (c.next ? sessionOf(c, c.next.id) : null);
      if (readLive() && s) start(s, c);
      else if (id === 'squash') go('/squash');
      else if (s) start(s, c);
    }, 0);
    return () => window.clearTimeout(t);
  }, [wants, c, session, id, go, setParams, start]);

  if (!settings || !c) return <Waiting title="Train" failed={false} retry={() => void load()} />;
  const kept = readLive();
  const doneToday = c.history.filter((w) => w.date === c.today && w.type !== 'rest' && w.type !== 'walking');
  // He can do both: a lift chosen after squash, or squash after a lift.
  const stillToDo = c.picked && c.best.id !== 'rest' && !doneToday.some((w) => (c.best.id === 'squash' ? w.type === 'squash' : w.type === 'strength'));
  const why = pick ? focusById(pick)?.line : c.best.why;

  /** The band saw him train: save what the coach had asked for that day, in one tap. */
  const confirmSeen = async (seen: WorkoutEntry, what: string) => {
    const day = await loadCoach(seen.date);
    const s = sessionOf(day, what);
    if (!s) return;
    const l = coachLive(day, s);
    for (const e of l.exercises) for (const x of e.sets) x.done = x.kind !== 'warmup' && !!x.reps;
    await repo.logSeenSession(seen, l.note, toExercises(l));
    await refreshDay();
    await load();
    setToast(`${s.focus.title} saved with the weights it asked for`);
  };

  /** Fill in a past session by hand, on the day it happened. */
  const enterSeen = async (seen: WorkoutEntry) => {
    const day = await loadCoach(seen.date);
    const planned = focusKey(sessionFor(seen.date, routines).key);
    const s = sessionOf(day, focusById(planned) ? planned : (day.next?.id ?? 'chestBi'));
    if (s) setLive({ s: readLive() ?? { ...coachLive(day, s), seen, startedAt: seen.recorded?.startAt ?? seen.createdAt }, c: day });
  };

  return (
    <div className="v-page v-rise" ref={top}>
      <Head title="Train" back={null} right={<Link to="/shape" className="v-btn">My shape</Link>} />
      <div className="v-week" role="group" aria-label="This week">
        {week.map((d) => (
          <button key={d.date} type="button" aria-pressed={pick ? d.key === pick : d.date === c.today} aria-label={`${format(parseLocalDate(d.date), 'EEEE')}, ${d.words.join(' ')}${d.done.length ? ', done' : ''}`} onClick={() => setPick(d.date === c.today ? null : d.key === 'rest' ? null : d.key)}>
            <b>{WEEKDAYS[parseLocalDate(d.date).getDay()]}</b>
            <span aria-hidden>{d.words.map((w) => <span key={w}>{w}</span>)}</span>
            <span className={`tick${d.done.length ? ' done' : ''}`} />
          </button>
        ))}
      </div>

      {c.unlogged && (
        <div className="v-card v-seen">
          <h2>You trained {c.unlogged.date === c.today ? 'today' : format(parseLocalDate(c.unlogged.date), 'EEEE')}</h2>
          <p className="v-sub">Your band saw {c.unlogged.recorded?.minutes ?? c.unlogged.durationMin} minutes of lifting. What was it? One tap saves it with the weights planned for you.</p>
          <div className="v-chips" style={{ marginTop: 12 }}>
            {FOCUS.filter((f) => f.kind === 'day').map((f) => (
              <button key={f.id} type="button" className={`v-btn${f.id === focusKey(sessionFor(c.unlogged!.date, routines).key) ? ' main' : ''}`} onClick={() => void confirmSeen(c.unlogged!, f.id)}>{f.title}</button>
            ))}
            <button type="button" className="v-btn" onClick={() => void enterSeen(c.unlogged!)}>I'll enter the sets</button>
          </div>
        </div>
      )}

      {doneToday.map((w) => <Done key={w.id} w={w} />)}

      {!pick && !kept && doneToday.length === 0 && !c.ask && <DayChoice c={c} />}
      {!pick && !kept && doneToday.length === 0 && c.ask ? <><h2 style={{ fontSize: '1.5rem' }}>What are you doing today?</h2><DayChoice c={c} big /></> : doneToday.length > 0 && !pick && !kept && !stillToDo ? null : id === 'squash' || (id === 'rest' && !session) ? (
        <>
          <section className="v-hero">
            <img src={stillOf(id === 'squash' ? 'squash' : 'stand')} alt="" />
            <div><h2>{id === 'squash' ? 'Squash' : 'Rest day'}</h2><p>{id === 'squash' ? 'Tap a half of the screen for each point' : c.best.why}</p></div>
            {id === 'squash' && <Link to="/squash" className="v-btn main">Start</Link>}
          </section>
          {c.next && (
            <button type="button" className="v-card v-row" style={{ border: 0, textAlign: 'left' }} onClick={() => void chooseDay(c.next!.id, c.today)}>
              <span><h2>{id === 'squash' ? `Lift as well? ${focusById(c.next.id)!.title}` : `Feel like training? ${focusById(c.next.id)!.title}`}</h2><span className="v-sub">{id === 'squash' ? `The must-dos take about ${sessionOf(c, c.next.id)!.shortMinutes} minutes. Or do it instead, if there is no game` : c.next.why}</span></span>
              <Icon n="next" />
            </button>
          )}
        </>
      ) : session ? (
        <>
          <section className="v-hero">
            <img src={stillOf((COVER[session.focus.id] ?? 'benchPress') as never)} alt="" />
            <div>
              <h2>{kept ? kept.title : session.focus.title}</h2>
              <p>{kept ? 'Workout still open' : `${session.rows.length} exercises, about ${session.minutes} min`}</p>
            </div>
            <button type="button" className="v-btn main" onClick={() => start(session, c)}>{kept ? 'Resume' : 'Start'}</button>
          </section>
          <p className="v-sub">{why?.replace(/\.$/, '')}.{session.easy ? ' Easy week: lighter weights and fewer sets, so you come back stronger.' : ''}{c.recovery != null && c.recovery < 34 ? ` Recovery is ${c.recovery}, so it is lighter and shorter today.` : ''}</p>
          {!kept && session.rows.some((r) => !r.must) && <button type="button" className="v-btn wide" onClick={() => start(session, c, true)}>Only the must-dos, {session.shortMinutes} min</button>}
          {([[true, 'Must do'], [false, 'Skip if short on time']] as const).map(([must, label]) => session.rows.some((r) => r.must === must) && (<div key={label} className="v-musts">
          {session.rows.some((r) => !r.must) && <h3>{label}</h3>}
          <div className="v-list v-card" style={{ paddingBlock: 6 }}>
            {session.rows.filter((r) => r.must === must).map((r) => {
              const t = targetFor(c, r.name, r.range);
              const m = move3dFor(r.name);
              return (
                <button key={r.slot} type="button" onClick={() => setOpen(r)}>
                  <span className="v-ex" style={{ gridTemplateColumns: '60px minmax(0,1fr)', flex: 1 }}>
                    <span className="v-thumb">{m && <img className="still" src={stillOf(m)} alt="" loading="lazy" width={60} height={60} />}</span>
                    <span><b>{r.name}</b><span className="v-sub" style={{ textAlign: 'left' }}>{r.sets} sets{r.extra ? ', added: behind this week' : r.note ? ', new for you' : ''}</span></span>
                  </span>
                  <span className={`v-num v-want ${t.move}`}>{!t.sure && <small>try </small>}{t.kg != null && <>{toUnit(r.name, t.kg)}<small>{unitOf(r.name)}</small></>}<em>{t.kg != null ? '× ' : ''}{t.reps}{t.timed ? ' s' : ''} {ARROW[t.move]}</em></span>
                </button>
              );
            })}
          </div>
          </div>))}
          {session.cardio && <div className="v-card v-row"><span><h2>Then {session.cardio.minutes} min cardio</h2><span className="v-sub">{session.cardio.text}</span></span><img src={stillOf('walk')} alt="" width={48} height={48} style={{ objectFit: 'contain' }} /></div>}
        </>
      ) : null}

      <button type="button" className="v-btn wide" onClick={() => setChoose(true)}>Train something else</button>

      <Tips areas={TRAIN_TIPS} max={1} title="Tip for training" />

      <div>
        <h2>Routines for your shape</h2>
        <p className="v-sub">Each one is filled in with your weights.</p>
      </div>
      <div className="v-shelf">
        {FOCUS.filter((f) => f.kind !== 'day').map((f) => (
          <button key={f.id} type="button" onClick={() => { setPick(f.id); window.scrollTo(0, 0); }}>
            <img src={stillOf(COVER[f.id] as never)} alt="" loading="lazy" />
            <b>{f.title}</b>
            <span className="v-sub">{f.line}</span>
          </button>
        ))}
      </div>
      <div className="v-tiles">
        <Link to="/gym" className="v-tile">My gym<span className="v-sub">What JKSC has</span></Link>
        <Link to="/squash" className="v-tile">Squash<span className="v-sub">Live score and record</span></Link>
        <Link to="/train/plan?tab=library" className="v-tile">Exercise library<span className="v-sub">How to do each one</span></Link>
        <Link to="/train/plan?tab=build" className="v-tile">Build your own<span className="v-sub">Pick muscles and time</span></Link>
        <Link to="/train/plan" className="v-tile">Change my week<span className="v-sub">Days, warm-ups, plan</span></Link>
      </div>

      {open && <ExerciseInfo r={open} c={c} onClose={() => setOpen(null)} />}
      {choose && (
        <Sheet title="Train something else" onClose={() => setChoose(false)}>
          <div className="v-list">
            {FOCUS.filter((f) => f.id !== id || doneToday.length > 0).map((f) => (
              <button key={f.id} type="button" onClick={() => { setPick(null); setChoose(false); void chooseDay(f.id, c.today); }}>
                <span className="v-ex" style={{ gridTemplateColumns: '56px 1fr' }}><span className="v-thumb"><img className="still" src={stillOf(COVER[f.id] as never)} alt="" /></span><span><b>{f.title}</b><span className="v-sub" style={{ textAlign: 'left' }}>{f.line}</span></span></span>
                <Icon n="next" />
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {live && (
        <Suspense fallback={null}>
          <Logger start={live.s} dayKey={id} history={live.c.history} coach={live.c} onClose={() => { setLive(null); void load(); }} onSaved={async () => { await refreshDay(); await useOverview.getState().load(); await load(); }} />
        </Suspense>
      )}
    </div>
  );
}

function Done({ w }: { w: WorkoutEntry }) {
  return (
    <div className="v-card">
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
  );
}

function ExerciseInfo({ r, c, onClose }: { r: CoachRow; c: CoachData; onClose: () => void }) {
  const t = targetFor(c, r.name, r.range);
  const key = r.name.toLowerCase();
  const rows = c.history.filter((w) => w.exercises?.some((e) => e.name.toLowerCase() === key)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const g = liftOf(r.name).group;
  const lvl = levelOf(c.model, g, groupSessions(c.history).get(g) ?? 0);
  const est = c.model.estimate(r.name);
  return (
    <Sheet title={r.name} onClose={onClose}>
      <div className="v-stage"><Demo name={r.name} /></div>
      <div className="v-row">
        <span><h2>Today</h2><span className="v-sub">{r.note ?? t.why}</span></span>
        <span className="v-num" style={{ fontSize: '2rem', whiteSpace: 'nowrap' }}>{t.kg != null && <>{toUnit(r.name, t.kg)}<small>{unitOf(r.name)}</small> × </>}{t.reps}{t.timed && <small>s</small>}</span>
      </div>
      {r.cues.length > 0 && <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>{r.cues.map((x) => <li key={x}>{x}</li>)}</ul>}
      <ul className="v-list">
        <li><b>Your level here</b><span className="v-sub">{LEVEL_NAME[lvl]}</span></li>
        {est.sessions > 0 && est.oneRep > 5 && <li><b>Your one-rep strength</b><span className="v-sub">about {Math.round(toUnit(r.name, est.oneRep))} {unitOf(r.name)}, give or take {Math.max(1, Math.round(toUnit(r.name, est.oneRep * est.sd)))}</span></li>}
        {rows.map((w) => {
          const e = w.exercises!.find((x) => x.name.toLowerCase() === key)!;
          return <li key={w.id}><b>{format(parseLocalDate(w.date), 'd MMM')}</b><span className="v-sub">{(e.setLogs?.filter((s) => s.kind !== 'warmup') ?? [{ kg: e.weightKg, reps: e.reps }]).map((x) => setText(r.name, x)).join(', ')}</span></li>;
        })}
      </ul>
      {!rows.length && lastSets(c.history, r.name, '9999').length === 0 && <p className="v-sub">Nothing logged yet.</p>}
      <a className="v-btn" href={demoUrl(r.name)} target="_blank" rel="noopener">Watch a video</a>
    </Sheet>
  );
}
