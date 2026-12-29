import { fromUnit, loadText, toUnit, unitOf } from '../domain/gym';
import { focusKey } from '../coach/app';
import { focusById } from '../coach/plan';
import { useNavigate } from 'react-router-dom';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import plan from '../domain/trainingPlan.json';
import { useAppStore } from '../store/useAppStore';
import * as repo from '../data/repository';
import { RestTimer, type RestState } from '../components/RestTimer';
import { ExerciseMove } from '../components/ExerciseMove';
import { SwapPanel } from '../components/SwapPanel';
import { WarmupList } from '../components/WarmupList';
import { WorkoutPlayer } from '../components/WorkoutPlayer';
import { ReadinessCard } from '../components/ReadinessCard';
import { PageReveal } from '../components/PageReveal';
import { demoUrl } from '../domain/exerciseMedia';
import type { PlayerExercise } from '../domain/workoutPlayer';
import { parseRestSeconds } from '../domain/restTimer';
import { carryOver, skipOptions, type SkipChoice } from '../domain/skipDay';
import { MuscleRecoveryGrid } from '../components/MuscleRecoveryGrid';
import { WorkoutBuilder } from '../components/WorkoutBuilder';
import { useWorkoutBuilder } from '../components/useWorkoutBuilder';
import { ExerciseLibrary } from '../components/ExerciseLibrary';
import { addExercise } from '../domain/builderState';
import { EXERCISE_BY_ID, fitsSetting, kitNeeded, muscleLabel } from '../domain/exerciseLibrary';
import { MAX_COUNT, SHOULDER_RISK } from '../domain/workoutBuilder';
import { shouldForceBasic } from '../health/scores';
import {
  PLAN_END,
  PLAN_START,
  macrosFor,
  missionFor,
  planPhase,
  sessionFor,
  sundayCheckpoints,
  type PlanPhase,
  type SessionKey,
} from '../domain/plan';
import {
  fallbackFor,
  orderedAlternatives,
  reasonLabel,
  resolveDisplayName,
  swapKey,
  type ActiveSwapMap,
  type SwapReason,
} from '../domain/exerciseSwap';
import type { AppSettings, WorkoutEntry, WorkoutExercise } from '../domain/types';
import { buildCheckin } from '../lib/checkin';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import { sleepDurationHours } from '../lib/dates';
import {
  PLAN_NOTE_PREFIX,
  isNewBest,
  lastLogsByName,
  loggedSetRow,
  progressionHint,
  type LastLog,
} from '../lib/trainingLog';
import {
  DEFAULT_WEEK,
  LEG_SESSIONS,
  ROUTINE_KEYS,
  ROUTINE_LABEL,
  WEEKDAYS,
  WEEK_ORDER,
  weekOn,
  withWeek,
  type RoutineKey,
  type RoutineWeek,
} from '../domain/routine';
import { gymSession, SESSION_CARDIO, lightenLegs, squashBefore, type PlanExercise } from '../domain/sessions';
import { RoutineEditor } from '../components/RoutineEditor';
import { SquashPanel } from '../components/SquashPanel';
import { QuickWorkouts } from '../components/QuickWorkouts';
import './TrainingPage.css';

type DayKey = RoutineKey | 'core' | 'pump';

const StrengthPanel = lazy(() => import('../components/StrengthPanel').then((m) => ({ default: m.StrengthPanel })));

/** Everything outside the current week, behind "More". */
const OTHER_DAYS: { key: DayKey; label: string }[] = [
  ...ROUTINE_KEYS.filter((k) => k !== 'rest').map((k) => ({ key: k as DayKey, label: ROUTINE_LABEL[k] })),
  { key: 'core', label: 'Cardio + Core' },
];
const SESSION_NAME = (key: DayKey): string =>
  key === 'core' ? 'Cardio + Core' : key === 'pump' ? 'Birthday pump' : ROUTINE_LABEL[key];

/** This week's sessions, Monday first; a session on two days is one chip ("Tue, Thu · Squash"). */
function weekDays(week: RoutineWeek): { key: DayKey; label: string }[] {
  const seen = new Map<RoutineKey, string[]>();
  for (const d of WEEK_ORDER) seen.set(week[d], [...(seen.get(week[d]) ?? []), WEEKDAYS[d]]);
  return [...seen].map(([key, on]) => ({ key, label: `${on.join(', ')} · ${ROUTINE_LABEL[key]}` }));
}

const DOCS: [string, string, string][] = [
  ['0_Start_Here.pdf', 'Start Here', 'Why, letter, starting point'],
  ['1_Daily_System.pdf', 'Daily System', 'Weigh-in, Fitbit, non-negotiables'],
  ['2_Weekly_Missions.pdf', 'Weekly Missions', 'Targets and missions, weeks 1-10'],
  ['3_Food_Playbook.pdf', 'Food Playbook', 'Hand rules, groceries, meal prep'],
  ['4_Survival_Cards.pdf', 'Survival Cards', 'Weddings, restaurants, plateaus'],
  ['5_Birthday_Week.pdf', 'Birthday Week', '11-15 January'],
];

const pdfUrl = (file: string) => `${import.meta.env.BASE_URL}plan/${file}`;
const fmtDay = (iso: string) => format(parseLocalDate(iso), 'd MMM');

function defaultDay(today: string, routines: unknown): DayKey {
  if (today === PLAN_END) return 'pump';
  const s = sessionFor(today < PLAN_START ? PLAN_START : today, routines);
  if (s.key === 'saturday') return 'arms';
  return s.key;
}

const sessionName = (k: SessionKey) => (k === 'saturday' ? ROUTINE_LABEL.arms : ROUTINE_LABEL[k]);

function routinesSkipped(skipped: AppSettings['skippedSessions'], date: string): boolean {
  return skipped?.[date]?.session === 'squash';
}

function PlanTraining({ onQuick }: { onQuick?: () => void }) {
  const settings = useAppStore((s) => s.settings);
  const setToast = useAppStore((s) => s.setToast);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const refreshSettings = useAppStore((s) => s.refreshSettings);
  const [skipOpen, setSkipOpen] = useState(false);
  const today = toLocalISODate();
  const [day, setDay] = useState<DayKey>(() => defaultDay(today, settings?.routines));
  // The chosen day's chip is often off-screen (Friday is fourth); bring it into view without moving the page.
  const daysRef = useRef<HTMLElement>(null);
  const loaded = settings != null;
  useEffect(() => {
    const nav = daysRef.current;
    const chip = nav?.querySelector<HTMLElement>('button.active');
    if (nav && chip) nav.scrollLeft = chip.offsetLeft - nav.offsetLeft - (nav.clientWidth - chip.clientWidth) / 2;
  }, [day, loaded]);
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const [checkin, setCheckin] = useState<string | null>(null);
  const [history, setHistory] = useState<WorkoutEntry[]>([]);
  const [rest, setRest] = useState<RestState>(null);
  const [swaps, setSwaps] = useState<ActiveSwapMap>({});
  const go = useNavigate();
  const [playing, setPlaying] = useState(() => {
    const q = new URLSearchParams(window.location.hash.split('?')[1] ?? window.location.search);
    return q.get('play') === '1' && sessionFor(toLocalISODate(), settings?.routines).kind === 'lift';
  });
  // Drop ?play so a reload or Back doesn't reopen the player.
  useEffect(() => {
    if (!/[?&]play=/.test(window.location.href)) return;
    const url = window.location.href.replace(/[?&]play=1/, '').replace(/\?$/, '');
    window.history.replaceState(window.history.state, '', url);
  }, []);
  /** Brief set-complete flash — never awaited; clears itself. */
  const [justLogged, setJustLogged] = useState<string | null>(null);
  const [lastNightSleepH, setLastNightSleepH] = useState<number | null>(null);
  const [todayRecovery, setTodayRecovery] = useState<number | null>(null);
  const [todayStrain, setTodayStrain] = useState<number | null>(null);
  const ref = today < PLAN_START ? PLAN_START : today;
  const phase = planPhase(ref);
  const routines = settings?.routines;
  const session = sessionFor(today, routines);
  const week = weekOn(today, routines) ?? DEFAULT_WEEK;
  const mission = missionFor(ref);
  const todayKey = defaultDay(today, routines);
  const checkpoints = useMemo(() => (settings ? sundayCheckpoints(settings) : []), [settings]);
  const days = useMemo(() => {
    const list = weekDays(week);
    if (today >= '2027-01-11' && today <= PLAN_END) list.push({ key: 'pump', label: 'Birthday pump' });
    return list;
  }, [week, today]);
  const others = OTHER_DAYS.filter((d) => !days.some((x) => x.key === d.key));
  const showOthers = more || others.some((d) => d.key === day);
  const forceBasic = useMemo(() => {
    const sleepH = lastNightSleepH ?? 8;
    return shouldForceBasic(todayRecovery ?? 70, todayStrain ?? 0, sleepH);
  }, [lastNightSleepH, todayRecovery, todayStrain]);

  const effectivePhase = useMemo((): PlanPhase => {
    if (forceBasic && phase.advanced) {
      return { ...phase, advanced: false, mode: phase.blockB ? 'Block B · Basic' : 'Basic' };
    }
    return phase;
  }, [phase, forceBasic]);

  const historyFrom = format(addDays(parseLocalDate(today), -120), 'yyyy-MM-dd');
  const loadHistory = useCallback(async () => {
    setHistory(await repo.getWorkoutsInRange(historyFrom, today));
  }, [historyFrom, today]);

  useEffect(() => {
    let cancelled = false;
    void repo.getWorkoutsInRange(historyFrom, today).then((rows) => {
      if (!cancelled) setHistory(rows);
    });
    void repo.getActiveSwaps(today).then((map) => {
      if (!cancelled) setSwaps(map);
    });
    const yday = format(addDays(parseLocalDate(today), -1), 'yyyy-MM-dd');
    void repo.getSleepByDate(yday).then((sl) => {
      if (cancelled || !sl) return;
      setLastNightSleepH(sleepDurationHours(sl.bedtime, sl.wakeTime));
    });
    void repo.getDailyScore(today).then((row) => {
      if (cancelled) return;
      setTodayRecovery(row?.recovery ?? null);
      setTodayStrain(row?.strain ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [historyFrom, today]);

  const isLower = LEG_SESSIONS.includes(day as RoutineKey);
  /** Leg day the day after squash: judged from yesterday's log when it is today's session. */
  const legCheck = useMemo(() => {
    if (!isLower) return null;
    const yday = format(addDays(parseLocalDate(today), -1), 'yyyy-MM-dd');
    if (day === todayKey) {
      return squashBefore(
        history.filter((w) => w.date === yday),
        sessionFor(yday, routines).key === 'squash',
        routinesSkipped(settings?.skippedSessions, yday),
      );
    }
    const on = week.indexOf(day as RoutineKey);
    return squashBefore([], on >= 0 && week[(on + 6) % 7] === 'squash', false);
  }, [isLower, day, todayKey, today, history, routines, week, settings?.skippedSessions]);
  const exercises = useMemo(() => {
    const list = gymSession(day);
    return legCheck?.light ? lightenLegs(list) : list;
  }, [day, legCheck]);
  const displayName = useCallback(
    (ex: PlanExercise) =>
      resolveDisplayName(ex, { day, swaps, useBlockB: effectivePhase.blockB }),
    [day, swaps, effectivePhase.blockB],
  );
  const lastLogs = useMemo(
    () => lastLogsByName(history, exercises.map(displayName), today),
    [history, exercises, displayName, today],
  );
  const sessionLabel = SESSION_NAME(day);
  const todaySession = history.find(
    (w) => w.date === today && w.notes === `${PLAN_NOTE_PREFIX}${sessionLabel}`,
  );

  const playerExercises = useMemo<PlayerExercise[]>(
    () =>
      exercises.map((ex) => {
        const n = displayName(ex);
        return { name: n, media: null, muscle: ex.muscle, sets: ex.sets, rest: ex.rest, cue: n === ex.name ? (ex.cues[0] ?? null) : null };
      }),
    [exercises, displayName],
  );
  const lastKg = useMemo(
    () => Object.fromEntries(Object.entries(lastLogs).map(([k, v]) => [k, v?.weightKg])),
    [lastLogs],
  );

  if (!settings) return null;
  const macros = macrosFor(settings, today);
  const cardio = SESSION_CARDIO[day];
  const pdf = (plan.pdf as Record<string, string>)[day];

  const saveSet = async (name: string, weightKg: number | undefined, reps: number | undefined) => {
    const ex: WorkoutExercise = { name, weightKg, reps, sets: 1, notes: 'top set' };
    const best = isNewBest(history, name, today, weightKg, reps);
    const already = new Set(
      (todaySession?.exercises ?? []).map((e) => e.name.toLowerCase()),
    );
    const wasNew = !already.has(name.toLowerCase());
    await repo.logPlanExercise(today, sessionLabel, ex);
    // Flash immediately — do not wait for animation before rest / next log
    setJustLogged(name);
    window.setTimeout(() => setJustLogged((n) => (n === name ? null : n)), 560);
    await Promise.all([loadHistory(), refreshDay()]);
    const newlyLogged = wasNew ? already.size + 1 : already.size;
    const sessionDone = wasNew && newlyLogged >= exercises.length && exercises.length > 0;
    if (sessionDone) {
      setToast(
        best
          ? `Session complete · 🏆 ${name}`
          : `Session complete · ${sessionLabel}`,
      );
    } else {
      setToast(best ? `🏆 New best on ${name}: ${weightKg != null ? loadText(name, weightKg) : ''}${reps != null ? ` × ${reps}` : ''}` : `${name} logged`);
    }
  };

  const makeCheckin = async () => {
    const end = today;
    const start = format(addDays(parseLocalDate(end), -6), 'yyyy-MM-dd');
    const prevStart = format(addDays(parseLocalDate(end), -13), 'yyyy-MM-dd');
    const prevEnd = format(addDays(parseLocalDate(end), -7), 'yyyy-MM-dd');
    const [week, prev] = await Promise.all([
      repo.loadAggregatesInRange(start, end),
      repo.loadAggregatesInRange(prevStart, prevEnd),
    ]);
    const pk = prev.map((d) => d.primaryWeightKg).filter((v): v is number => v != null);
    const text = buildCheckin(
      settings,
      week,
      today,
      pk.length ? pk.reduce((a, b) => a + b, 0) / pk.length : null,
    );
    setCheckin(text);
    try {
      await navigator.clipboard.writeText(text);
      setToast('Check-in copied. Paste it into Claude');
    } catch {
      setToast('Select the text below and copy it');
    }
  };

  const loggedCount = todaySession?.exercises?.length ?? 0;

  const skipChoices = skipOptions(today, routines);
  const skipToday = settings.skippedSessions?.[today];
  const carry = carryOver(today, settings.skippedSessions);
  const saveSkip = async (choice: SkipChoice | null) => {
    const next = { ...settings.skippedSessions };
    if (choice == null) delete next[today];
    else next[today] = { session: session.key, choice };
    await repo.updateSettings({ skippedSessions: next });
    await refreshSettings();
    setSkipOpen(false);
    setToast(choice == null ? 'Skip undone' : 'Plan adjusted. See you tomorrow');
  };

  const saveWeek = async (next: RoutineWeek) => {
    const before = settings.routines;
    const apply = async (value: typeof before) => {
      await repo.updateSettings({ routines: value });
      await refreshSettings();
      setDay(defaultDay(today, value));
    };
    await apply(withWeek(before, today, next));
    setEditing(false);
    setToast('Week saved', () => apply(before));
  };

  const startRest = (ex: PlanExercise, label: string) => {
    const secs = parseRestSeconds(ex.rest);
    if (secs == null) return;
    setRest({ endsAt: Date.now() + secs * 1000, total: secs, label });
  };

  return (
    <div className="stack">
      <RestTimer rest={rest} onChange={setRest} />
      <header className="panel page-header stack">
        <div>
          <p className="briefing-kicker">
            {today < PLAN_START ? 'Plan starts Tue 3 Nov' : today > PLAN_END ? 'Your routine' : `Week ${phase.week} · ${phase.phase}`}
          </p>
          <h1>Train</h1>
          <p className="muted" style={{ margin: 0 }}>
            Today: <strong>{session.label}</strong>
            {session.note ? ` · ${session.note}` : ''} · {macros.calories} kcal · {macros.proteinG} g
            protein
          </p>
        </div>
        <div className="train-banner">
          {today <= PLAN_END && session.kind !== 'squash' && session.kind !== 'rest' && (
            <>
              <strong>Mode: {effectivePhase.mode}.</strong> <ModeText phase={effectivePhase} />
              <br />
            </>
          )}
          {today > PLAN_END ? 'The birthday plan is finished. Your weekly routine carries on.' : <><strong>Week {mission.week} mission:</strong> {mission.text}</>}
        </div>
        {carry && (
          <div className="train-banner" role="status">
            <strong>Carried over from yesterday:</strong>{' '}
            {carry.choice === 'tomorrow'
              ? `do ${sessionName(carry.session)} today instead of the scheduled session.`
              : `start with ${carry.lifts.join(' and ')} (top set only), then today's session.`}
            {carry.choice === 'tomorrow' && carry.session !== day && (
              <>
                {' '}
                <button type="button" className="btn btn-ghost" onClick={() => setDay(carry.session === 'saturday' ? 'arms' : carry.session)}>
                  Open {sessionName(carry.session)}
                </button>
              </>
            )}
          </div>
        )}
        {skipToday ? (
          <div className="train-banner skip-done" role="status">
            Skipped today: <strong>{skipToday.choice === 'drop' ? 'dropped' : skipToday.choice === 'merge' ? 'merging into tomorrow' : 'moved to tomorrow'}</strong>.{' '}
            <button type="button" className="btn btn-ghost" onClick={() => void saveSkip(null)}>
              Undo
            </button>
          </div>
        ) : (
          skipChoices &&
          loggedCount === 0 && (
            <div className="skip-coach">
              <button
                type="button"
                className="btn btn-ghost"
                aria-expanded={skipOpen}
                onClick={() => setSkipOpen((o) => !o)}
              >
                Can't train today?
              </button>
              {skipOpen && (
                <div className="skip-options">
                  {skipChoices.map((o) => (
                    <button
                      key={o.choice}
                      type="button"
                      className={`skip-option${o.recommended ? ' recommended' : ''}`}
                      onClick={() => void saveSkip(o.choice)}
                    >
                      <span className="skip-title">
                        {o.title}
                        {o.recommended && <span className="skip-badge">Coach pick</span>}
                      </span>
                      <span className="skip-detail">{o.detail}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        )}
        {forceBasic && (
          <div className="train-banner warn" role="status">
            {lastNightSleepH != null && lastNightSleepH < 6.5
              ? `Slept ${Math.floor(lastNightSleepH)}h ${Math.round((lastNightSleepH % 1) * 60)}m last night, `
              : todayRecovery != null && todayRecovery <= 33
                ? 'Low recovery today, '
                : ''}
            using <strong>Basic</strong> today (readiness + sleep).
          </div>
        )}
      </header>

      <div className="week-head">
        <h2>This week</h2>
        {!editing && (
          <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
            Edit week
          </button>
        )}
      </div>
      <nav className="train-days" aria-label="Training day" ref={daysRef}>
        {days.map((d) => (
          <button
            key={d.key}
            type="button"
            className={`${day === d.key ? 'active' : ''} ${todayKey === d.key ? 'today' : ''}`}
            aria-pressed={day === d.key}
            onClick={() => setDay(d.key)}
          >
            {d.label}
          </button>
        ))}
        {showOthers &&
          others.map((d) => (
            <button key={d.key} type="button" className={day === d.key ? 'active' : ''} aria-pressed={day === d.key} onClick={() => setDay(d.key)}>
              {d.label}
            </button>
          ))}
        {!showOthers && (
          <button type="button" className="more" onClick={() => setMore(true)}>
            More sessions
          </button>
        )}
      </nav>

      {editing && (
        <RoutineEditor week={week} onSave={saveWeek} onCancel={() => setEditing(false)} />
      )}

      {day === 'squash' && (
        <SquashPanel
          onChange={async () => {
            await Promise.all([loadHistory(), refreshDay()]);
          }}
        />
      )}

      <MuscleRecoveryGrid workouts={history} />

      {day === 'rest' && (
        <>
          {defaultDay(today, settings.routines) === 'rest' && <ReadinessCard date={today} />}
          <section className="panel stack" aria-labelledby="rest-title">
            <h2 id="rest-title" className="t-section">
              Recovery day
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Muscle is built between sessions. Keep moving gently, eat your protein, sleep.
            </p>
            <ul className="train-list">
              <li><span>Easy walk</span><span>30–40 min</span></li>
              <li><span>Protein</span><span>{macros.proteinG} g, same as training days</span></li>
              <li><span>Sunday</span><span>Weigh-in average + waist</span></li>
              <li><span>Every 2nd Sunday</span><span>Progress photos</span></li>
            </ul>
            {onQuick && (
              <button type="button" className="btn btn-primary" onClick={onQuick}>
                Mobility, 10 min
              </button>
            )}
            <a className="btn" href={pdfUrl(plan.pdf.rest)} target="_blank" rel="noopener">
              Open Sunday PDF
            </a>
          </section>
        </>
      )}

      {day === 'core' && (
        <section className="panel stack">
          <h2 style={{ fontSize: 'var(--text-lg)' }}>{plan.satOption2.title}</h2>
          <p className="muted" style={{ margin: 0 }}>
            Pick this Saturday if you're sore, slept badly, or the scale is slow.
          </p>
          <ul className="train-list">
            {plan.satOption2.blocks.map(([t, d]) => (
              <li key={t} style={{ flexDirection: 'column', gap: 4 }}>
                <strong>{t}</strong>
                <span style={{ textAlign: 'left' }}>{d}</span>
              </li>
            ))}
          </ul>
          <a className="btn" href={pdfUrl(plan.pdf.core)} target="_blank" rel="noopener">
            Open Saturday option 2 PDF
          </a>
        </section>
      )}

      {day === 'pump' && (
        <section className="panel stack">
          <h2 style={{ fontSize: 'var(--text-lg)' }}>{plan.birthdayPump.title}</h2>
          <p className="muted" style={{ margin: 0 }}>{plan.birthdayPump.when}</p>
          <ul className="train-list">
            {plan.birthdayPump.moves.map(([n, d]) => (
              <li key={n}><span>{n}</span><span>{d}</span></li>
            ))}
          </ul>
          <p className="muted" style={{ margin: 0 }}>{plan.birthdayPump.after}</p>
          <a className="btn" href={pdfUrl(plan.pdf.pump)} target="_blank" rel="noopener">
            Open Birthday Week PDF
          </a>
        </section>
      )}

      {exercises.length > 0 && (
        <>
          {legCheck?.light && (
            <div className="train-banner" role="status">
              <strong>After squash.</strong>{' '}
              {legCheck.reason === 'logged' ? "Yesterday's match was a hard one" : 'Squash is planned the day before'}, so the first
              three leg lifts have one set less. Start about 10% lighter and add weight only if it moves well.
            </div>
          )}
          {legCheck?.reason === 'easy' && (
            <div className="train-banner" role="status">
              <strong>Full session.</strong> Yesterday's squash was light enough to leave your legs alone.
            </div>
          )}
          <section className="panel stack">
            <div className="section-head">
              <h2 style={{ fontSize: 'var(--text-lg)' }}>Warm-up · 8-10 min</h2>
              {pdf && (
                <a className="btn btn-ghost" href={pdfUrl(pdf)} target="_blank" rel="noopener">
                  PDF
                </a>
              )}
            </div>
            <WarmupList rows={[...plan.warmupBase, ...(isLower ? plan.warmupLower : plan.warmupUpper)]} />
            {!isLower && (
              <p className="dim" style={{ margin: 0, fontSize: 'var(--text-caption)' }}>
                No band "dislocates" over the head. That end position is how a shoulder comes out.
              </p>
            )}
          </section>

          <button type="button" className="btn btn-primary train-play" onClick={() => (focusById(focusKey(day)) ? go(`/train?play=1&do=${focusKey(day)}`) : setPlaying(true))}>
            ▶ Start workout
            <span>
              {exercises.length} · {sessionLabel}
            </span>
          </button>
          {playing && (
            <WorkoutPlayer
              title={sessionLabel}
              exercises={playerExercises}
              lastKg={lastKg}
              doneNames={(todaySession?.exercises ?? []).map((e) => e.name)}
              onLog={saveSet}
              onClose={() => setPlaying(false)}
            />
          )}

          <p className="muted" style={{ margin: '0 4px' }}>
            {loggedCount > 0
              ? `${loggedCount} of ${exercises.length} exercises logged today.`
              : 'Log your top set on each card. Next time the app shows it and tells you whether to add weight.'}
          </p>

          <section className="stack" aria-label="Exercises">
            {exercises.map((ex, i) => {
              const name = displayName(ex);
              const key = swapKey(day, ex.code);
              const swap = swaps[key];
              const todayEx = todaySession?.exercises?.find(
                (e) => e.name.toLowerCase() === name.toLowerCase(),
              );
              return (
                <ExerciseCard
                  key={ex.code + ex.name}
                  ex={ex}
                  name={name}
                  planName={ex.name}
                  phase={effectivePhase}
                  sessionNote={session.key !== 'rest' ? session.note : null}
                  last={lastLogs[name]}
                  todayLog={todayEx}
                  justLogged={justLogged === name}
                  defaultOpen={i === 0}
                  swap={swap}
                  shoulderCaution={settings.shoulderCaution}
                  onSave={saveSet}
                  onStartRest={() => startRest(ex, name)}
                  onSwap={async (swappedName, reason) => {
                    const map = await repo.setExerciseSwap({
                      date: today,
                      dayKey: day,
                      code: ex.code,
                      planName: ex.name,
                      swappedName,
                      reason,
                    });
                    setSwaps(map);
                  }}
                  onUndoSwap={async () => {
                    const map = await repo.clearExerciseSwap(today, day, ex.code);
                    setSwaps(map);
                  }}
                />
              );
            })}
          </section>

          {cardio && (
            <section className="panel stack">
              <h2 style={{ fontSize: 'var(--text-lg)' }}>Cardio · {cardio.title}</h2>
              <ul className="ex-cues">
                {cardio.how.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel stack">
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Cooldown · 5 min</h2>
            <WarmupList rows={isLower ? plan.cooldownLower : plan.cooldownUpper} />
          </section>
        </>
      )}

      <section className="panel stack">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Sunday checkpoints</h2>
        <p className="muted" style={{ margin: 0 }}>
          Target 7-day average for each Sunday on the line to {settings.targetWeightKg} kg.
        </p>
        <table className="cp-table">
          <thead>
            <tr>
              <th>Week</th>
              <th>Sunday</th>
              <th>Target avg</th>
            </tr>
          </thead>
          <tbody>
            {checkpoints.map((c) => {
              const now =
                today <= c.sunday &&
                today > format(addDays(parseLocalDate(c.sunday), -7), 'yyyy-MM-dd');
              return (
                <tr key={c.sunday} className={now ? 'now' : ''}>
                  <td>{c.week}</td>
                  <td>{fmtDay(c.sunday)}</td>
                  <td>{c.targetKg.toFixed(1)} kg</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="dim" style={{ margin: 0, fontSize: 'var(--text-caption)' }}>
          Behind 0.5-1 kg: +2,000 steps a day. Over 1 kg: +2,000 steps and drop breakfast carbs.
          Never under 240 g protein.
        </p>
      </section>

      <section className="panel stack">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Sunday check-in for Claude</h2>
        <p className="muted" style={{ margin: 0 }}>
          Copies your last 7 days of real logs. Paste it into Claude and fill in the notes.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => void makeCheckin()}>
          Copy check-in
        </button>
        {checkin && (
          <textarea
            className="checkin"
            readOnly
            value={checkin}
            aria-label="Check-in text"
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
      </section>

      <section className="panel stack">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Plan library</h2>
        <p className="muted" style={{ margin: 0 }}>
          Written for the first six weeks, when the week was Push, Pull, Legs, Upper, Lower.
        </p>
        <div className="pdf-links">
          {DOCS.map(([f, t, d]) => (
            <a key={f} href={pdfUrl(f)} target="_blank" rel="noopener">
              <span>
                {t}
                <small>{d}</small>
              </span>
              <span aria-hidden>›</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

type TrainTab = 'plan' | 'quick' | 'build' | 'library' | 'strength';
const TAB_KEY = 'p85-train-tab';
const TABS: { id: TrainTab; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'quick', label: 'Quick' },
  { id: 'build', label: 'Build' },
  { id: 'library', label: 'Library' },
  { id: 'strength', label: 'Strength' },
];

function readTab(): TrainTab {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return TABS.find((x) => x.id === t)?.id ?? 'plan';
  } catch {
    return 'plan';
  }
}

/** Train: the weekly plan, quick sessions, the muscle builder, the exercise library and strength progress. */
export function TrainingPage() {
  const settings = useAppStore((s) => s.settings);
  const setToast = useAppStore((s) => s.setToast);
  // ?play=1 (from Today) opens today's plan straight into the player.
  const [tab, setTabState] = useState<TrainTab>(() => TABS.find((t) => t.id === new URLSearchParams(window.location.hash.split('?')[1] ?? window.location.search).get('tab'))?.id ?? (new URLSearchParams(window.location.hash.split('?')[1] ?? window.location.search).get('play') ? 'plan' : readTab()));
  const builder = useWorkoutBuilder(settings?.shoulderCaution ?? true);

  const setTab = (t: TrainTab) => {
    setTabState(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      /* private mode */
    }
    window.scrollTo({ top: 0 });
  };

  const addToBuild = (id: string) => {
    const e = EXERCISE_BY_ID.get(id);
    if (!e) return;
    const { state, result, liveReadiness, today, shoulderCaution } = builder;
    const r = addExercise(state, result?.exercises ?? [], id, shoulderCaution, liveReadiness, today);
    if (r.ok) {
      builder.setState(r.state);
      setTab('build');
      setToast(`${e.name} added to ${muscleLabel(r.muscle)}`);
      return;
    }
    const where = fitsSetting(e, 'home') ? 'Home' : fitsSetting(e, 'dumbbells') ? 'Dumbbells' : 'Gym';
    setToast(
      r.reason === 'setting'
        ? SHOULDER_RISK.has(id) && shoulderCaution
          ? 'Left out while shoulder caution is on (Settings)'
          : `${e.name} needs ${kitNeeded(e)}. Set Build to ${where} first`
        : r.reason === 'already'
          ? `${e.name} is already in your workout`
          : r.reason === 'full'
            ? 'Six muscles is the most. Take one out in Build first'
            : r.reason === 'max'
              ? `${muscleLabel(r.muscle!)} already has ${MAX_COUNT} exercises`
              : 'Could not add that one',
    );
  };

  return (
    <PageReveal className="stack page">
      <div className="seg-control train-tabs" role="tablist" aria-label="Train">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`train-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`train-panel-${t.id}`}
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`train-panel-${tab}`} aria-labelledby={`train-tab-${tab}`}>
        {tab === 'plan' && <PlanTraining onQuick={() => setTab('quick')} />}
        {tab === 'quick' && <QuickWorkouts />}
        {tab === 'strength' && (
          <Suspense fallback={<p className="muted">Loading your lifts…</p>}>
            <StrengthPanel />
          </Suspense>
        )}
        {tab === 'build' && <WorkoutBuilder api={builder} onOpenLibrary={() => setTab('library')} />}
        {tab === 'library' && <ExerciseLibrary onAdd={addToBuild} shoulderCaution={builder.shoulderCaution} />}
      </div>
    </PageReveal>
  );
}

function ModeText({ phase }: { phase: PlanPhase }) {
  switch (phase.mode) {
    case 'Basic':
      return <>Sets as written. Machines and cables: last set to true failure. Barbell lifts: 1 rep short.</>;
    case 'Advanced':
      return <>Add the purple technique on the last set of each exercise.</>;
    case 'Deload':
      return <>Same exercises at about 60% of your logged weights, half the sets. Food stays the same.</>;
    case 'Block B · Basic':
      return <>Block B exercises (blue). Recalibrate: start lighter, the weights on the cards were for Block A.</>;
    case 'Block B · Advanced':
      return <>Block B exercises plus the purple technique on the last set.</>;
    case 'Reveal':
      return <>Birthday week: lighter, no crash diet, no water cutting.</>;
    case '—':
      return <>The 10-week plan is done. Your weekly routine carries on.</>;
    default:
      return <>Weeks 1-2 are Basic: learn your weights and log them.</>;
  }
}

function ExerciseCard({
  ex,
  name,
  planName,
  phase,
  sessionNote,
  last,
  todayLog,
  justLogged = false,
  defaultOpen,
  swap,
  shoulderCaution,
  onSave,
  onStartRest,
  onSwap,
  onUndoSwap,
}: {
  ex: PlanExercise;
  name: string;
  planName: string;
  phase: PlanPhase;
  sessionNote: string | null;
  last: LastLog | undefined;
  todayLog: WorkoutExercise | undefined;
  justLogged?: boolean;
  defaultOpen: boolean;
  swap?: { name: string; reason: SwapReason };
  shoulderCaution: boolean;
  onSave: (name: string, weightKg: number | undefined, reps: number | undefined) => Promise<void>;
  onStartRest: () => void;
  onSwap: (swappedName: string, reason: SwapReason) => Promise<void>;
  onUndoSwap: () => Promise<void>;
}) {
  const row = loggedSetRow(ex.sets);
  const repRange = row?.[1] ?? '';
  const fallback = fallbackFor(ex.muscle, shoulderCaution);
  const [reason, setReason] = useState<SwapReason>(swap?.reason ?? 'busy');
  const alts = orderedAlternatives(ex.alts, fallback, reason);
  // Inputs show today's log, else last time's weight — cleared on fresh swap.
  const derivedKg = todayLog?.weightKg ?? (swap ? undefined : last?.weightKg);
  const [kgEdit, setKgEdit] = useState<string | null>(null);
  const [repsEdit, setRepsEdit] = useState<string | null>(null);
  const [freshSwap, setFreshSwap] = useState(false);
  const kg = kgEdit ?? (derivedKg != null ? String(toUnit(name, derivedKg)) : '');
  const reps = repsEdit ?? (todayLog?.reps != null ? String(todayLog.reps) : '');
  const [busy, setBusy] = useState(false);
  const usingBlockB = !swap && phase.blockB && ex.blockB != null;
  const kgId = `kg-${ex.code}-${ex.name}`.replace(/[^a-zA-Z0-9-]/g, '');
  const repsId = `reps-${ex.code}-${ex.name}`.replace(/[^a-zA-Z0-9-]/g, '');

  const save = async () => {
    const k = kg.trim() === '' ? undefined : fromUnit(name, Number(kg));
    const r = reps.trim() === '' ? undefined : Number(reps);
    if ((k != null && (!Number.isFinite(k) || k < 0 || k > 500)) || (r != null && (!Number.isInteger(r) || r < 0 || r > 100))) {
      return;
    }
    if (k == null && r == null) return;
    setBusy(true);
    try {
      await onSave(name, k, r);
      onStartRest();
      setKgEdit(null);
      setRepsEdit(null);
      setFreshSwap(false);
    } finally {
      setBusy(false);
    }
  };

  const pickAlt = async (alt: string) => {
    setBusy(true);
    try {
      await onSwap(alt, reason);
      setKgEdit('');
      setRepsEdit('');
      setFreshSwap(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className={`ex${todayLog ? ' done' : ''}${justLogged ? ' just-logged' : ''}`} open={defaultOpen}>
      <summary>
        <span className="ex-code">{todayLog ? '✓' : ex.code}</span>
        <span>
          <span className="ex-name">{name}</span>
          <span className="ex-muscle">
            {ex.muscle}
            {ex.pair ? ` · ${ex.pair}` : ''}
          </span>
          {last?.weightKg != null && !todayLog && (
            <span className="ex-last">
              Last {loadText(name, last.weightKg)}{last.reps != null ? ` × ${last.reps}` : ''}
            </span>
          )}
          {swap && (
            <span className="ex-swap-badge">
              Swapped: {planName} → {swap.name} ({reasonLabel(swap.reason).toLowerCase()})
            </span>
          )}
        </span>
        <span className="ex-chev" aria-hidden>
          ›
        </span>
      </summary>
      <div className="ex-body">
        {usingBlockB && (
          <div className="ex-bb on">
            <strong>Block B</strong>Doing {ex.blockB} instead of {ex.name}. Same sets and reps; start
            lighter and recalibrate the weight.
          </div>
        )}
        <ExerciseMove key={name} name={name} />
        <table className="ex-sets">
          <thead>
            <tr>
              <th>Set</th>
              <th>Reps</th>
              <th>{usingBlockB ? 'Block A weight (guide)' : 'Weight'}</th>
            </tr>
          </thead>
          <tbody>
            {ex.sets.map(([s, r, w], j) => (
              <tr key={j}>
                <td>{s}</td>
                <td>{r}</td>
                <td>{w}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <SwapPanel
          planName={planName}
          muscle={ex.muscle}
          alts={alts}
          reason={reason}
          onReason={setReason}
          current={swap?.name ?? null}
          busy={busy}
          onPick={(alt) => void pickAlt(alt)}
          onUndo={() => void onUndoSwap()}
        />

        <div className="ex-log">
          <div className="ex-log-head">
            <strong>Log your {row?.[0]?.toLowerCase().startsWith('top') ? 'top set' : 'hardest set'}</strong>
            <span>
              {last?.weightKg != null
                ? `Last: ${loadText(name, last.weightKg)}${last.reps != null ? ` × ${last.reps}` : ''} (${fmtDay(last.date)})`
                : 'No log yet'}
            </span>
          </div>
          <p className="ex-hint">
            {freshSwap || (swap && !todayLog)
              ? 'New exercise: pick a weight you can do for the top of the rep range with 1–2 reps left'
              : progressionHint(last, repRange)}
          </p>
          <div className="ex-log-row">
            <label htmlFor={kgId}>
              {unitOf(name)}
              <input
                id={kgId}
                inputMode="decimal"
                type="number"
                step="0.5"
                min="0"
                value={kg}
                onChange={(e) => setKgEdit(e.target.value)}
              />
            </label>
            <label htmlFor={repsId}>
              reps
              <input
                id={repsId}
                inputMode="numeric"
                type="number"
                step="1"
                min="0"
                placeholder={repRange.split(',')[0]}
                value={reps}
                onChange={(e) => setRepsEdit(e.target.value)}
              />
            </label>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              {todayLog ? 'Update' : 'Save'}
            </button>
          </div>
        </div>

        <div className="ex-meta">
          <strong>Rest:</strong> {ex.rest} {ex.warmupSet ? '· Warm-up set first (new exercise)' : ''}
          {parseRestSeconds(ex.rest) != null && (
            <button type="button" className="btn btn-ghost ex-rest-btn" onClick={onStartRest}>
              Start rest timer
            </button>
          )}
          {sessionNote ? ` · ${sessionNote}` : ''}
        </div>
        <ul className="ex-cues">
          {ex.cues.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="ex-why">
          <strong>Why this, why here</strong>
          {ex.why}
        </div>
        {ex.advanced && (
          <div className={`ex-adv${phase.advanced ? ' on' : ''}`}>
            <strong>Advanced (weeks 3-4, 8-10){phase.advanced ? ' · use it now' : ''}</strong>
            {ex.advanced}
          </div>
        )}
        {ex.blockB && !phase.blockB && !swap && (
          <div className="ex-bb">
            <strong>Block B (from 7 Dec)</strong>
            {ex.blockB}
          </div>
        )}
        {ex.note && (
          <div className="dim" style={{ fontSize: 'var(--text-caption)' }}>
            {ex.note}
          </div>
        )}
        <a className="btn" href={swap || usingBlockB ? demoUrl(name) : ex.demo} target="_blank" rel="noopener">
          Watch demo
        </a>
      </div>
    </details>
  );
}
