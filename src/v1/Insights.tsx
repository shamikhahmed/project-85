import { MUSCLE_NAME, SHAPE, WEEK_SETS, weekSets } from '../coach/plan';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { projectWeightAtDeadline } from '../lib/weightProgress';
import { addLocalCalendarDays, calendarDaysRemaining, parseLocalDate, toLocalISODate } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';
import { strengthProgress } from '../domain/strength';
import { squashStats } from '../domain/squash';
import { Hypnogram, WeightChart } from './charts';
import { useCoach, useOverview, useQuick } from './quick';
import { Tips } from './Tips';
import { Bar, clock, Head, hm, Icon, Ring, Waiting } from './parts';

const RECOVERY_TIPS = ['recovery', 'sleep'] as const;
const SLEEP_TIPS = ['sleep'] as const;
const BODY_TIPS = ['body', 'train'] as const;
function Wait({ title }: { title: string }) {
  const { failed, load } = useOverview();
  return <Waiting title={title} failed={failed} retry={() => void load()} />;
}

/** Outside the normal range in the direction that matters. High variability and a low resting rate are good news. */
const worse = (key: string, at: number) => (key === 'hrv' || key === 'sleep' ? at < 30 : key === 'rhr' ? at > 70 : at < 30 || at > 70);

const BAND = (s: number) => (s >= 67 ? 'Ready for a hard day' : s >= 34 ? 'Ready for a normal day' : 'Take it easy today');

export function Recovery() {
  const o = useOverview((s) => s.data);
  if (!o) return <Wait title="Recovery" />;
  const score = o.score?.recovery ?? null;
  const r = o.recovery;
  const drag = r?.status === 'ready' ? r.drag : null;
  const days = o.recoveryDays.filter((d) => d.score != null).length;
  return (
    <div className="v-page v-rise">
      <Head title="Recovery" back={null} />
      <div className="v-row" style={{ gap: 20, justifyContent: 'flex-start' }}>
        <span className="v-ring" style={{ flex: 'none' }}><Ring value={score} color="var(--accent)" width={10}>{score ?? '–'}</Ring></span>
        <div>
          <h2 style={{ fontSize: '1.3rem', letterSpacing: '-0.02em' }}>{score == null ? 'No score yet' : BAND(score)}</h2>
          <p className="v-sub">
            {score == null
              ? r?.status === 'calibrating' ? `It needs ${r.needed} days of readings to learn what is normal for you. ${r.day} so far.` : 'It needs heart and sleep readings from last night. Connect your band in Your data.'
              : drag?.message ?? (o.loadTarget ? `A load of ${o.loadTarget[0]} to ${o.loadTarget[1]} suits today.` : 'Nothing is holding you back.')}
          </p>
        </div>
      </div>
      {score == null && <Link to="/data" className="v-btn main">Connect your band</Link>}
      <Tips areas={RECOVERY_TIPS} max={2} title="What helps now" />
      {o.ranges.length > 0 && (
        <div className="v-card">
          <h2>Last night, next to your normal</h2>
          {o.ranges.map((x) => (
            <div key={x.key} style={{ marginTop: 14 }}>
              <div className="v-row"><span>{x.label}</span><span className="v-num" style={{ fontSize: '1.5rem' }}>{x.value}</span></div>
              {x.at == null ? <p className="v-sub">Still learning your normal</p> : <div className="v-range" role="img" aria-label={x.at < 30 ? 'Below your normal range' : x.at > 70 ? 'Above your normal range' : 'In your normal range'}><i style={{ left: `${x.at}%`, background: worse(x.key, x.at) ? 'var(--v-load)' : undefined }} /></div>}
            </div>
          ))}
        </div>
      )}
      {days >= 2 && (
        <div className="v-card">
          <h2>Last 14 days</h2>
          <div className="v-days" style={{ height: 90, marginTop: 14 }} role="img" aria-label={`Recovery over the last 14 days, ${days} with a score`}>
            {o.recoveryDays.map((d) => <i key={d.date} className={d.score == null ? 'none' : d.date === o.today ? 'now' : d.score < 34 ? 'low' : ''} style={{ height: `${d.score ?? 6}%` }} />)}
          </div>
          <div className="v-row v-sub" style={{ marginTop: 6 }}><span>{format(parseLocalDate(o.recoveryDays[0].date), 'd MMM')}</span><span>Today</span></div>
        </div>
      )}
      <div className="v-card">
        <h2>Muscles</h2>
        <p className="v-sub" style={{ marginBottom: 10 }}>How recovered each one is</p>
        <div className="v-muscles">
          {o.muscles.map((m) => <div key={m.id} className={m.pct == null ? '' : m.pct < 50 ? 'low' : m.pct >= 90 ? 'good' : ''}>{m.label}<span className="v-num">{m.pct == null ? '–' : `${m.pct}%`}</span></div>)}
        </div>
      </div>
      <div className="v-tiles">
        <Link to="/sleep" className="v-tile">Sleep<span className="v-sub">{o.lastNight ? 'See last night' : 'Not logged'}</span></Link>
        <Link to="/body-age" className="v-tile">Body age<span className="v-sub">{o.bodyAge?.bodyAge?.toFixed(1) ?? 'Needs readings'}</span></Link>
      </div>
      <p className="v-sub">A guide from your own readings, not medical advice.</p>
    </div>
  );
}

const STAGES = [['deep', 'Deep', 'var(--v-sleep-deep)'], ['rem', 'REM', 'var(--v-sleep-rem)'], ['light', 'Light', 'var(--v-sleep)'], ['awake', 'Awake', 'var(--v-warn)']] as const;
export function Sleep() {
  const o = useOverview((s) => s.data);
  const show = useQuick((s) => s.show);
  const settings = useAppStore((s) => s.settings);
  if (!o || !settings) return <Wait title="Sleep" />;
  const n = o.lastNight;
  const asleep = n ? (n.asleepMin ?? (Date.parse(n.wakeTime) - Date.parse(n.bedtime)) / 60_000) : null;
  const need = (settings.sleepNeedBaselineHours ?? 8) * 60;
  const lo = Math.min(...o.sleepWeek.map((d) => d.bedMin)) - 30;
  const hi = Math.max(...o.sleepWeek.map((d) => d.wakeMin)) + 30;
  const segs = n?.segments ?? o.night?.segments ?? [];
  return (
    <div className="v-page v-rise">
      <Head title="Sleep" back="/recovery" right={<button type="button" className="v-btn" onClick={() => show('sleep')}>{n ? 'Edit' : 'Add'}</button>} />
      {asleep == null ? (
        <div className="v-empty">
          <svg viewBox="0 0 320 120" aria-hidden><path d="M0 34h40v44h36v-22h30v44h52v-66h34v22h42v44h40v-66h46" fill="none" stroke="var(--v-sleep)" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" opacity="0.35" /></svg>
          <h2>No sleep for last night</h2>
          <p className="v-sub">Your band fills this in by itself after it syncs.</p>
          <div className="v-two"><button type="button" className="v-btn" onClick={() => show('sleep')}>Add by hand</button><Link to="/data" className="v-btn">Check the band</Link></div>
        </div>
      ) : (
        <>
          <div>
            <span className="v-num" style={{ fontSize: '4.75rem', color: 'var(--v-sleep)' }}>{hm(asleep)}</span>
            <p className="v-sub">{n!.asleepMin != null ? 'asleep' : 'in bed, as you typed it'}, {clock(n!.bedtime)} to {clock(n!.wakeTime)}{o.score?.sleepPerf != null ? `. Score ${Math.round(o.score.sleepPerf)}.` : ''}</p>
          </div>
          {segs.some((s) => s.stage !== 'asleep') && <div className="v-card"><Hypnogram segments={segs} /><div className="v-row v-sub" style={{ marginTop: 4 }}><span>{clock(n!.bedtime)}</span><span>{clock(n!.wakeTime)}</span></div></div>}
          {n!.stages && (
            <div className="v-muscles" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
              {STAGES.map(([k, l, c]) => <div key={k}><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: c, marginRight: 5 }} />{l}<span className="v-num">{hm(n!.stages![k])}</span></div>)}
            </div>
          )}
          <div className="v-card">
            <div className="v-row"><span>Of your {hm(need)} goal</span><span className="v-num" style={{ fontSize: '1.4rem' }}>{Math.round((asleep / need) * 100)}%</span></div>
            <span className="v-bar" style={{ marginTop: 8 }}><i className="v-grow" style={{ width: `${Math.min(100, (asleep / need) * 100)}%`, background: 'var(--v-sleep)' }} /></span>
          </div>
        </>
      )}
      {o.bedBy && <div className="v-card v-row"><span><h2>Tonight</h2><span className="v-sub">To wake at your usual time</span></span><span className="v-num" style={{ fontSize: '2.25rem' }}>{o.bedBy}</span></div>}
      <Tips areas={SLEEP_TIPS} max={2} title="Sleep better" />
      {o.sleepWeek.length > 1 && (
        <div className="v-card">
          <h2>{o.rhythm == null ? 'This week' : o.rhythm <= 45 ? 'A steady rhythm' : 'Your times move around'}</h2>
          <p className="v-sub">{o.rhythm == null ? 'Bed and wake times' : `Bed and wake times move by about ${o.rhythm} minutes. Under 45 is good.`}</p>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${o.sleepWeek.length},1fr)`, gap: 8, height: 130, marginTop: 12 }}>
            {o.sleepWeek.map((d) => <span key={d.date} style={{ position: 'relative' }}><i style={{ position: 'absolute', left: '22%', right: '22%', borderRadius: 8, top: `${((d.bedMin - lo) / (hi - lo)) * 100}%`, bottom: `${100 - ((d.wakeMin - lo) / (hi - lo)) * 100}%`, background: 'var(--v-sleep)' }} /></span>)}
          </div>
          <div className="v-sub" style={{ display: 'grid', gridTemplateColumns: `repeat(${o.sleepWeek.length},1fr)`, textAlign: 'center', marginTop: 6 }}>{o.sleepWeek.map((d) => <span key={d.date}>{format(parseLocalDate(d.date), 'EEEEE')}</span>)}</div>
        </div>
      )}
    </div>
  );
}

export function BodyAge() {
  const o = useOverview((s) => s.data);
  const settings = useAppStore((s) => s.settings);
  const refreshSettings = useAppStore((s) => s.refreshSettings);
  const load = useOverview((s) => s.load);
  const [year, setYear] = useState('');
  const [bad, setBad] = useState(false);
  if (!o || !settings) return <Wait title="Body age" />;
  const a = o.bodyAge;
  if (!a)
    return (
      <div className="v-page">
        <Head title="Body age" />
        <div className="v-card" style={{ display: 'grid', gap: 14 }}>
          <label className="v-field">What year were you born?<input inputMode="numeric" maxLength={4} value={year} onChange={(e) => { setBad(false); setYear(e.target.value.replace(/\D/g, '')); }} /></label>
          {bad && <p className="v-error" role="alert">Use a year like 2000.</p>}
          <button type="button" className="v-btn main" onClick={async () => { const y = Number(year); if (y < 1930 || y > new Date().getFullYear() - 13) return setBad(true); await repo.updateSettings({ birthYear: y }); await refreshSettings(); await load(); }}>Save</button>
        </div>
      </div>
    );
  const diff = a.bodyAge == null ? null : a.bodyAge - a.age;
  const next = [...a.parts].filter((p) => p.next).sort((x, y) => y.years - x.years).slice(0, 2);
  const change = a.bodyAge != null && o.bodyAgeBefore != null ? a.bodyAge - o.bodyAgeBefore : null;
  return (
    <div className="v-page v-rise">
      <Head title="Body age" />
      <div>
        <span className="v-num" style={{ fontSize: '6.25rem', color: diff != null && diff < 0 ? 'var(--accent)' : diff != null && diff > 0.4 ? 'var(--v-load)' : undefined }}>{a.bodyAge?.toFixed(1) ?? '–'}</span>
        <p style={{ margin: '4px 0 0', fontSize: '1.0625rem' }}>
          {a.bodyAge == null ? 'Not enough readings yet.' : Math.abs(diff!) <= 0.4 ? `About the same as your real age, ${a.age}.` : `${Math.abs(diff!).toFixed(1)} years ${diff! < 0 ? 'younger' : 'older'} than your real age, ${a.age}.`}
        </p>
        <p className="v-sub">
          {a.bodyAge == null ? `It needs at least 4 of the 9 parts, and one of them from your heart. You have ${a.parts.length}.` : `Give or take ${a.range} years.${change != null && Math.abs(change) >= 0.1 ? ` ${change < 0 ? 'Down' : 'Up'} ${Math.abs(change).toFixed(1)} in 30 days.` : ''}`}
        </p>
      </div>
      {a.parts.length > 0 && (
        <div className="v-card v-age">
          <div className="v-row v-sub"><span>What moves it</span><span>younger / older, in years</span></div>
          {a.parts.map((p) => {
            const w = Math.min(50, (Math.abs(p.years) / 4) * 50);
            return (
              <div key={p.key} className="part">
                <span><b style={{ fontWeight: 600 }}>{p.label}</b><span className="v-sub" style={{ display: 'block', fontSize: '0.8125rem' }}>{p.value}</span></span>
                <span className="axis" aria-hidden><i style={{ width: `${w}%`, [p.years < 0 ? 'right' : 'left']: '50%', background: p.years < 0 ? 'var(--accent)' : 'var(--v-load)' }} /></span>
                <span className="v-num" style={{ fontSize: '1.35rem', textAlign: 'right' }}>{p.years > 0 ? '+' : p.years < 0 ? '−' : ''}{Math.abs(p.years).toFixed(1)}</span>
              </div>
            );
          })}
        </div>
      )}
      {next.length > 0 && <div className="v-card"><h2>What would lower it</h2><ul className="v-list">{next.map((p) => <li key={p.key}><span><b>{p.label}</b><span className="v-sub" style={{ textAlign: 'left' }}>{p.next}</span></span></li>)}</ul></div>}
      {a.missing.length > 0 && <div className="v-note"><b>Not counted yet: </b>{a.missing.map((m) => m.label.toLowerCase()).join(', ')}. <Link to="/data" className="v-link">Your data</Link></div>}
      <details className="v-fold v-card">
        <summary>How it is worked out</summary>
        <p className="v-sub">Each part is compared with a healthy reference. Large studies say how much it changes the risk of dying early, and that risk doubles about every 8 years of age, so it turns into years. Parts overlap, so every effect is cut by 40% and capped. It uses your last 30 days. It is an estimate, not a medical test.</p>
        <ul className="v-list">{a.parts.map((p) => <li key={p.key}><span><b>{p.label}</b><span className="v-sub" style={{ textAlign: 'left' }}>{p.source}</span></span></li>)}</ul>
      </details>
    </div>
  );
}

const GOALS = [['cut', 'Keep losing', 'Same targets, new date'], ['hold', 'Hold my weight', 'Eat at maintenance'], ['build', 'Build muscle', 'A small surplus']] as const;
export function ProgressHome() {
  const o = useOverview((s) => s.data);
  const settings = useAppStore((s) => s.settings);
  const refreshSettings = useAppStore((s) => s.refreshSettings);
  const agg = useAppStore((s) => s.todayAgg);
  const show = useQuick((s) => s.show);
  const today = toLocalISODate();
  const [weights, setWeights] = useState<{ date: string; weightKg: number }[]>([]);
  useEffect(() => {
    void repo.getAllWeights().then((all) => setWeights(all.filter((w) => w.isPrimaryMorning).map((w) => ({ date: w.date, weightKg: w.weightKg })).sort((a, b) => a.date.localeCompare(b.date))));
  }, [agg?.primaryWeightKg]);
  const history = useCoach((s) => s.data?.history);
  const lifts = useMemo(() => strengthProgress(history ?? [], today), [history, today]);
  if (!settings || !o) return <Wait title="Progress" />;
  const p = projectWeightAtDeadline({ weights, deadline: settings.deadline, startDate: settings.startDate, targetWeightKg: settings.targetWeightKg });
  const left = calendarDaysRemaining(settings.deadline, today);
  const last = weights.at(-1);
  const week = weights.filter((w) => w.date > addLocalCalendarDays(today, -7));
  const avg = week.length ? week.reduce((t, w) => t + w.weightKg, 0) / week.length : null;
  const sets = weekSets(o.workouts, today);
  const sq = squashStats(o.workouts, today);
  const up = lifts.filter((l) => l.status === 'up').length;
  return (
    <div className="v-page v-rise">
      <Head title="Progress" back={null} right={<button type="button" className="v-btn" onClick={() => show('weight')}>Add weight</button>} />
      <div className="v-card">
        <div className="v-row top">
          <span><span className="v-num" style={{ fontSize: '3.75rem' }}>{avg?.toFixed(1) ?? last?.weightKg.toFixed(1) ?? '–'}<small>kg</small></span><span className="v-sub" style={{ display: 'block', marginTop: 4 }}>{week.length > 1 ? '7-day average' : last ? `on ${format(parseLocalDate(last.date), 'd MMM')}` : 'Not logged yet'}</span></span>
          <span className="v-sub" style={{ textAlign: 'right' }}>{last ? `${Math.max(0, settings.startingWeightKg - last.weightKg).toFixed(1)} kg lost` : ''}{p.recentWeeklyRateKg != null && <><br />{Math.abs(p.recentWeeklyRateKg)} kg a week {p.recentWeeklyRateKg < 0 ? 'down' : 'up'}</>}</span>
        </div>
        <WeightChart weights={weights} target={settings.targetWeightKg} height={150} days={90} ahead={left > 0 && p.confidence === 'estimate' && p.projectedKg != null ? { date: settings.deadline, kg: p.projectedKg } : null} />
        {left > 0 && p.confidence === 'estimate' && <p className="v-sub" style={{ marginTop: 10 }}>On this pace: about <b style={{ color: 'var(--text)' }}>{p.projectedKg} kg</b> on 15 January{p.estimatedArrivalDate && p.projectedKg! > settings.targetWeightKg ? `, and ${settings.targetWeightKg} kg around ${format(parseLocalDate(p.estimatedArrivalDate), 'd MMMM')}` : ''}. An estimate.</p>}
      </div>
      {left <= 0 && (
        <div className="v-card">
          <h2>{left === 0 ? 'Birthday reached. What next?' : 'What are you working towards now?'}</h2>
          <div className="v-list" role="radiogroup" aria-label="Next goal">
            {GOALS.map(([id, l, sub]) => (
              <button key={id} type="button" role="radio" aria-checked={settings.nextGoal === id} onClick={async () => { await repo.updateSettings({ nextGoal: id }); await refreshSettings(); }}>
                <span><b>{l}</b><span className="v-sub" style={{ textAlign: 'left' }}>{sub}</span></span>{settings.nextGoal === id && <span style={{ color: 'var(--accent)' }}><Icon n="check" /></span>}
              </button>
            ))}
          </div>
          <p className="v-sub">Set your new calories and target weight in <Link to="/settings" className="v-link">Settings</Link>.</p>
        </div>
      )}
      <Tips areas={BODY_TIPS} max={2} />
      <div className="v-card">
        <div className="v-row"><h2>Hard sets this week</h2><Link to="/shape" className="v-link">My shape</Link></div>
        <div className="v-sets" style={{ marginTop: 12 }}>
          {SHAPE.map((m) => <div key={m}><div className="v-row"><span>{MUSCLE_NAME[m]}</span><span className="v-num" style={{ fontSize: '1.15rem' }}>{Math.round(sets[m])}<small>/ {WEEK_SETS[m]}</small></span></div><Bar value={sets[m]} of={WEEK_SETS[m]} lime /></div>)}
        </div>
      </div>
      <div className="v-tiles">
        <Link to="/train/plan?tab=strength" className="v-tile">Strength<span className="v-sub">{lifts.length ? `${up} of ${lifts.length} lifts going up` : 'No lifts yet'}</span></Link>
        <Link to="/squash" className="v-tile">Squash<span className="v-sub">{sq.won + sq.lost ? `Won ${sq.won}, lost ${sq.lost}` : 'No scored match yet'}</span></Link>
        <Link to="/shape" className="v-tile">My shape<span className="v-sub">V taper, waist, levels</span></Link>
        <Link to="/physique" className="v-tile">Measurements<span className="v-sub">Waist, chest, arms, photos</span></Link>
        <Link to="/body-age" className="v-tile">Body age<span className="v-sub">{o.bodyAge?.bodyAge?.toFixed(1) ?? 'Needs readings'}</span></Link>
        <Link to="/progress/all" className="v-tile">All charts<span className="v-sub">Waist, steps, food, streaks</span></Link>
        <Link to="/history" className="v-tile">Every day<span className="v-sub">Look back at any date</span></Link>
      </div>
    </div>
  );
}
