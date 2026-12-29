import { loadText } from '../domain/gym';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import * as repo from '../data/repository';
import { calorieTargetFor, sessionFor } from '../domain/plan';
import { addLocalCalendarDays, calendarDaysRemaining, toLocalISODate } from '../lib/dates';
import { projectWeightAtDeadline } from '../lib/weightProgress';
import { assessComeback, type ComebackState } from '../lib/comeback';
import { SupplementsCard } from '../components/SupplementsCard';
import { BackupReminder } from '../components/BackupReminder';
import { reportDue } from '../lib/weeklyReport';
import { useAppStore } from '../store/useAppStore';
import { sessionOf } from '../coach/app';
import { focusById } from '../coach/plan';
import { stillOf } from '../move3d/names';
import { useCoach, useOverview, useQuick } from './quick';
import { Bar, Count, Icon, Ring } from './parts';
import { DayLine } from './DayLine';
import { Story } from './Story';
import { morningCards } from './story';
import { useWeekStory, WeekStory } from './WeekStory';
import { targetFor } from '../coach/app';
import { asleepMinutesFromSleep } from '../health/recomputeScores';
import { WeightChart } from './charts';
import { sessionDone, sessionSummary } from './sessionInfo';
import { readLive } from './live';

export function advice(o: { recovery: number | null; load: number | null; target: [number, number] | null; bedBy: string | null; done: boolean; rest: boolean }): { bold: string; rest: string } {
  if (o.recovery == null)
    return { bold: 'No recovery score yet.', rest: o.bedBy ? `Aim to be asleep by ${o.bedBy}.` : 'It needs a week of heart and sleep readings.' };
  const word = o.recovery >= 67 ? 'You have more to give today.' : o.recovery >= 34 ? 'A normal day.' : 'Take it easier today.';
  if (o.done) return { bold: 'Training done.', rest: o.bedBy ? `Asleep by ${o.bedBy} sets up tomorrow.` : 'Food and sleep do the rest.' };
  if (o.rest) return { bold: word, rest: 'It is a rest day, so walk and sleep early.' };
  return { bold: word, rest: o.target ? `Aim for a load of ${o.target[0]} to ${o.target[1]}.` : '' };
}

const SEEN = 'p90-morning-seen';
const coverOf = (id: string) => (id === 'squash' ? 'squash' : id === 'backTri' ? 'pulldown' : id === 'legDay' ? 'squat' : id === 'shoulders' ? 'lateralRaise' : id === 'rest' ? 'walk' : 'inclinePress');

export function Today() {
  const settings = useAppStore((s) => s.settings);
  const agg = useAppStore((s) => s.todayAgg);
  const o = useOverview((s) => s.data);
  const show = useQuick((s) => s.show);
  const setNightlyOpen = useAppStore((s) => s.setNightlyOpen);
  const today = toLocalISODate();
  const [weights, setWeights] = useState<{ date: string; weightKg: number }[]>([]);
  const [comeback, setComeback] = useState<ComebackState | null>(null);

  useEffect(() => {
    const { selectedDate, setDate } = useAppStore.getState();
    if (selectedDate !== today) void setDate(today);
  }, [today]);
  useEffect(() => {
    void repo.getAllWeights().then((all) => setWeights(all.filter((w) => w.isPrimaryMorning).map((w) => ({ date: w.date, weightKg: w.weightKg })).sort((a, b) => a.date.localeCompare(b.date))));
  }, [agg?.primaryWeightKg]);
  useEffect(() => {
    if (!settings) return;
    void repo.loadAggregatesInRange(settings.startDate, today).then((d) => setComeback(assessComeback(d, today)));
  }, [settings, today, agg?.loggingCompleteness]);

  const coach = useCoach((s) => s.data);
  const [story, setStory] = useState<'morning' | 'week' | null>(null);
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN);
    } catch {
      return null;
    }
  });
  const [steps, setSteps] = useState<number | null>(null);
  useEffect(() => {
    void repo.getStepsInRange(addLocalCalendarDays(today, -7), addLocalCalendarDays(today, -1)).then((s) => setSteps(s.length >= 3 ? s.reduce((t, x) => t + x.totalSteps, 0) / s.length : null));
  }, [today, agg?.loggingCompleteness]);
  const week = useWeekStory(today);
  const session = sessionFor(today, settings?.routines);
  const info = useMemo(() => sessionSummary(session, today), [session, today]);
  if (!settings || !agg) return null;

  const score = o?.score;
  const pickId = coach?.best.id ?? session.key;
  const chosen = coach && focusById(pickId) ? sessionOf(coach, pickId) : null;
  const done = sessionDone(session, o?.workouts ?? [], today);
  const live = readLive();
  const daysLeft = calendarDaysRemaining(settings.deadline, today);
  const birthday = today === settings.deadline;
  const say = advice({ recovery: score?.recovery ?? null, load: score?.strain ?? null, target: o?.loadTarget ?? null, bedBy: o?.bedBy ?? null, done, rest: session.kind === 'rest' });
  const cal = calorieTargetFor(settings, today);
  const fuel = [
    { mode: 'meal' as const, label: 'Calories', now: agg.calories, of: cal, logged: agg.foodEntryCount > 0 },
    { mode: 'meal' as const, label: 'Protein', now: agg.proteinG, of: settings.proteinTargetG, logged: agg.foodEntryCount > 0, unit: 'g' },
    { mode: 'water' as const, label: 'Water', now: agg.waterMl / 1000, of: settings.waterTargetMl / 1000, logged: agg.waterMl > 0, unit: 'L', dp: 1 },
    { mode: 'steps' as const, label: 'Steps', now: agg.steps ?? 0, of: settings.stepsTarget, logged: agg.steps != null },
  ];
  const latest = weights.at(-1);
  const p = projectWeightAtDeadline({ weights, deadline: settings.deadline, startDate: settings.startDate, targetWeightKg: settings.targetWeightKg });
  const age = o?.bodyAge;
  const weekDue = reportDue(today, settings);
  const asleepMin = asleepMinutesFromSleep(o?.lastNight);
  const morning = o && coach
    ? morningCards({
        o, asleepMin, needMin: Math.round((settings.sleepNeedBaselineHours ?? 8) * 60), daysLeft,
        train: {
          title: chosen?.focus.title ?? (pickId === 'squash' ? 'Squash' : 'Rest day'), minutes: chosen?.minutes ?? 0, why: `${coach.best.why.replace(/\.$/, '')}.`, still: coverOf(pickId), easy: !!chosen?.easy,
          rows: (chosen?.rows ?? []).slice(0, 4).map((r) => {
            const t = targetFor(coach, r.name, r.range);
            return { name: r.name, value: `${t.sure ? '' : 'try '}${t.kg != null ? `${loadText(r.name, t.kg)} × ` : ''}${t.reps}${t.timed ? ' s' : ''}` };
          }),
        },
        weighedToday: agg.primaryWeightKg != null, steps, stepsTarget: settings.stepsTarget,
      })
    : [];
  // Only once there is something about last night to tell.
  const fresh = morning.length >= 3 && seen !== today && new Date().getHours() < 15 && !done;
  const closeMorning = () => {
    setStory(null);
    setSeen(today);
    try {
      localStorage.setItem(SEEN, today);
    } catch {
      /* it offers itself again, that is all */
    }
  };

  return (
    <div className="v-page v-rise">
      <header className="v-row">
        <div>
          <h1>{format(parseISO(today), 'EEEE d MMM')}</h1>
          <p className="v-sub">
            {birthday ? 'Happy birthday, Shamikh.' : daysLeft > 0 ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} to 15 January` : 'The birthday plan is finished. Your routine carries on.'}
          </p>
        </div>
        <Link to="/more" className="v-round" aria-label="More: settings, history, backup">
          <Icon n="more" />
        </Link>
      </header>

      <div className="v-rings">
        <Link to="/recovery" className="v-ring" aria-label={score?.recovery == null ? 'Recovery, no score yet' : `Recovery ${score.recovery} out of 100`}>
          <Ring value={score?.recovery ?? null} color="var(--accent)">{score?.recovery == null ? '–' : <Count to={score.recovery} />}</Ring>
          Recovery
        </Link>
        <Link to="/sleep" className="v-ring" aria-label={score?.sleepPerf == null ? 'Sleep, not logged' : `Sleep ${Math.round(score.sleepPerf)} out of 100`}>
          <Ring value={score?.sleepPerf ?? null} color="var(--v-sleep)">{score?.sleepPerf == null ? '–' : <Count to={Math.round(score.sleepPerf)} />}</Ring>
          Sleep
        </Link>
        <Link to="/train" className="v-ring" aria-label={!score?.strain ? 'Load, nothing yet' : `Load ${score.strain} out of 21`}>
          <Ring value={score?.strain || null} of={21} color="var(--v-load)">{!score?.strain ? '–' : <Count to={score.strain} dp={1} />}</Ring>
          {score?.strain && o?.loadFromSteps ? 'Load, from steps' : 'Load'}
        </Link>
      </div>
      {o?.needsBirthYear && (
        <Link to="/settings" className="v-card v-row"><span><h2>Add your birth year</h2><span className="v-sub">Load and Body age stay empty without it. P90 will not guess.</span></span><Icon n="next" /></Link>
      )}
      {fresh ? (
        <button type="button" className="v-morning" onClick={() => setStory('morning')}>
          <span className="dots" aria-hidden>{morning.map((c) => <i key={c.id} className={c.tone} />)}</span>
          <span><h2>Your morning is ready</h2><span className="v-sub">Sleep, recovery and today, in {morning.length} cards</span></span>
          <Icon n="play" />
        </button>
      ) : (
        <p className="v-advice">
          <strong>{say.bold}</strong> {say.rest}
        </p>
      )}

      {daysLeft <= 0 && !settings.nextGoal && (
        <Link to="/progress" className="v-card v-row"><span><h2>What next?</h2><span className="v-sub">Keep losing, hold, or build muscle</span></span><Icon n="next" /></Link>
      )}
      {coach?.unlogged && !done && (
        <Link to="/train" className="v-card v-row v-seen"><span><h2>Your band saw you train</h2><span className="v-sub">One tap saves it with your planned weights</span></span><Icon n="next" /></Link>
      )}
      {comeback && comeback.missedDays >= 2 && (
        <div className="v-note">
          <strong>Good to see you back.</strong> One weigh-in or one meal is enough to restart.
        </div>
      )}

      {live ? (
        <Link to="/train?play=1" className="v-go">
          <span style={{ flex: 1 }}>
            <h2>{live.title}</h2>
            <p>Workout still open. Your sets are saved.</p>
          </span>
          <span className="v-btn">Resume</span>
        </Link>
      ) : done ? (
        <Link to="/train" className="v-card v-row">
          <span>
            <h2>{session.label} done</h2>
            <span className="v-sub">See what you lifted</span>
          </span>
          <span style={{ color: 'var(--accent)' }}><Icon n="check" size={26} /></span>
        </Link>
      ) : session.kind === 'rest' && pickId === 'rest' ? (
        <Link to="/train" className="v-card v-row">
          <span>
            <h2>Rest day</h2>
            <span className="v-sub">{session.note ?? 'Walk, stretch, sleep early'}</span>
          </span>
          <Icon n="next" />
        </Link>
      ) : (
        <Link to={pickId === 'squash' ? '/squash' : '/train?play=1'} className="v-hero go">
          <img src={stillOf(coverOf(pickId) as never)} alt="" />
          <span><h2>{pickId === 'squash' ? 'Squash' : (chosen?.focus.title ?? session.label)}</h2><p>{chosen ? `${chosen.rows.length} exercises, about ${chosen.minutes} min` : info}</p></span>
          <span className="v-btn">Start</span>
        </Link>
      )}

      {!!o?.heart.length && <DayLine heart={o.heart} sleep={o.lastNight ?? null} workouts={o.workouts.filter((w) => w.date === today)} day={today} />}

      <Link to="/progress" className="v-card">
        <div className="v-row top">
          <span>
            <span className="v-sub">Weight</span>
            <span className="v-num" style={{ fontSize: '2.75rem', display: 'block', marginTop: 4 }}>
              {latest ? <Count to={latest.weightKg} dp={1} /> : '–'}
              <small>kg</small>
            </span>
          </span>
          <span className="v-sub" style={{ textAlign: 'right' }}>
            {latest ? (latest.weightKg <= settings.targetWeightKg ? 'Goal reached' : `${(latest.weightKg - settings.targetWeightKg).toFixed(1)} kg to go`) : 'Not logged yet'}
            {p.confidence === 'estimate' && daysLeft > 0 && (
              <>
                <br />
                On this pace, {p.projectedKg} kg on 15 Jan
              </>
            )}
          </span>
        </div>
        <WeightChart weights={weights} target={settings.targetWeightKg} height={70} />
        {latest && settings.startingWeightKg > settings.targetWeightKg && (
          <Road from={settings.startingWeightKg} now={latest.weightKg} to={settings.targetWeightKg} />
        )}
      </Link>

      <div className="v-fuel">
        {fuel.map((f) => (
          <button key={f.label} type="button" onClick={() => show(f.mode)} aria-label={`${f.label}: ${f.logged ? `${f.now.toFixed(f.dp ?? 0)} of ${f.of.toFixed(f.dp ?? 0)}` : 'not logged'}. Add`}>
            {f.label}
            <span className="v-num">
              {f.logged ? (f.dp ? f.now.toFixed(f.dp) : Math.round(f.now).toLocaleString('en')) : '–'}
              {f.unit && f.logged && <small>{f.unit}</small>}
            </span>
            <Bar value={f.logged ? f.now : 0} of={f.of} lime />
          </button>
        ))}
      </div>

      <Link to="/body-age" className="v-card v-row">
        <span>
          <h2>Body age</h2>
          <span className="v-sub">
            {!age
              ? 'Add your birth year to see it'
              : age.bodyAge == null
                ? 'Needs a few more readings'
                : age.bodyAge < age.age - 0.4
                  ? `${(age.age - age.bodyAge).toFixed(1)} years younger than you are`
                  : age.bodyAge > age.age + 0.4
                    ? `${(age.bodyAge - age.age).toFixed(1)} years older than you are`
                    : 'About the same as your real age'}
          </span>
        </span>
        <span className="v-num" style={{ fontSize: '2.25rem' }}>{age?.bodyAge?.toFixed(1) ?? '–'}</span>
      </Link>

      {!!settings.supplements?.length && <SupplementsCard date={today} />}
      {weekDue && (
        week.length >= 2
          ? <button type="button" className="v-morning quiet" onClick={() => setStory('week')}><span className="dots" aria-hidden>{week.map((c) => <i key={c.id} className={c.tone} />)}</span><span><h2>Your week, as a story</h2><span className="v-sub">With a picture you can share</span></span><Icon n="play" /></button>
          : <Link to="/progress/all" className="v-card v-row"><span><h2>Last week in numbers</h2><span className="v-sub">Weight, steps, food and training</span></span><Icon n="next" /></Link>
      )}
      {new Date().getHours() >= 20 && !agg.reviewCompleted && (
        <button type="button" className="v-card v-row" style={{ border: 0, textAlign: 'left' }} onClick={() => setNightlyOpen(true)}>
          <span><h2>Close the day</h2><span className="v-sub">A few honest questions, one minute</span></span>
          <Icon n="next" />
        </button>
      )}
      <BackupReminder />
      <Link to="/day" className="v-btn quiet">Everything about today</Link>
      {story === 'morning' && <Story label="Your morning" cards={morning} onClose={closeMorning} />}
      {story === 'week' && <WeekStory cards={week} today={today} onClose={() => setStory(null)} />}
    </div>
  );
}

/** How far along the way from the start to the goal. */
function Road({ from, now, to }: { from: number; now: number; to: number }) {
  const k = Math.min(1, Math.max(0, (from - now) / (from - to)));
  return (
    <div className="v-road" role="img" aria-label={`${Math.round(k * 100)}% of the way from ${from} to ${to} kg`}>
      <span className="v-num">{from}</span>
      <span className="track"><i className="v-grow" style={{ width: `${k * 100}%` }} /></span>
      <span className="v-num">{to}</span>
    </div>
  );
}
