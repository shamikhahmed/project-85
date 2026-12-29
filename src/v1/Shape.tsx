import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as repo from '../data/repository';
import { addLocalCalendarDays } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';
import { CARDIO_WEEK, cardioWeek, groupSessions, LEVEL_NAME, levelOf, MUSCLE_NAME, SHAPE, WEEK_SETS, weekSets } from '../coach/plan';
import { RATIO_GOAL, shapeAdvice, type ShapeInput, weeksTo } from '../coach/shape';
import type { Group } from '../coach/kit';
import { stillOf } from '../move3d/names';
import { Bar, Head, Waiting } from './parts';
import { useCoach } from './quick';
import { Tape } from './Tape';
import { Tips } from './Tips';

const Body3D = lazy(() => import('../move3d/Body3D'));
const BODY_TIPS = ['body'] as const;
const GROUPS: [Group, string][] = [['push', 'Chest'], ['shoulders', 'Shoulders'], ['pull', 'Back'], ['arms', 'Biceps'], ['triceps', 'Triceps'], ['legs', 'Legs'], ['hinge', 'Hamstrings'], ['core', 'Abs']];

export function Shape() {
  const [params] = useSearchParams();
  const settings = useAppStore((s) => s.settings);
  const c = useCoach((s) => s.data);
  const load = useCoach((s) => s.load);
  const [body, setBody] = useState<Pick<ShapeInput, 'weights' | 'waists' | 'shouldersCm' | 'steps'> | null>(null);
  useEffect(() => {
    if (!c) return void load();
    void (async () => {
      const [w, m, s] = await Promise.all([repo.getAllWeights(), repo.getAllBodyMeasurements(), repo.getStepsInRange(addLocalCalendarDays(c.today, -7), addLocalCalendarDays(c.today, -1))]);
      setBody({
        weights: w.filter((x) => x.isPrimaryMorning).map((x) => ({ date: x.date, kg: x.weightKg })),
        waists: m.filter((x) => x.type === 'waist_navel' || x.type === 'waist_natural').map((x) => ({ date: x.date, cm: x.valueCm })),
        shouldersCm: m.filter((x) => x.type === 'shoulders').sort((a, b) => b.date.localeCompare(a.date))[0]?.valueCm ?? null,
        steps: s.length >= 3 ? s.reduce((t, x) => t + x.totalSteps, 0) / s.length : null,
      });
    })();
  }, [c, load]);

  const sets = useMemo(() => (c ? weekSets(c.history, c.today) : null), [c]);
  /** The body lights up as each muscle gets its sets for the week. */
  const lit = useMemo(() => (sets ? Object.fromEntries(Object.entries(sets).map(([m, n]) => [m, n > 0 ? 0.2 + 0.8 * Math.min(1, n / WEEK_SETS[m as keyof typeof WEEK_SETS]) : 0])) : {}), [sets]);
  if (!c || !sets || !settings || !body) return <Waiting title="My shape" failed={false} retry={() => void load()} />;

  const now = [...body.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg ?? null;
  const last = settings.finalWeightKg;
  // Past the first target the next one takes over.
  const goalKg = last && now != null && now <= settings.targetWeightKg ? last : settings.targetWeightKg;
  const road = last && now != null && now > last ? weeksTo(now, last) : null;
  const advice = shapeAdvice({ ...body, heightCm: settings.heightCm, bodyFatPct: null, strengthChange: null, goalKg, today: c.today });
  const days = groupSessions(c.history);
  const cardio = cardioWeek(c.history, c.today);
  const waist = [...body.waists].sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <div className="v-page v-rise">
      <Head title="My shape" back="/train" />
      <div className="v-stage tall">
        <Suspense fallback={<div className="b3"><img src={stillOf('stand')} alt="" /></div>}><Body3D id="stand" label="Your week, muscle by muscle" on={lit} spin /></Suspense>
      </div>
      <p className="v-sub" style={{ textAlign: 'center' }}>Each muscle lights up as it gets its sets for the week. Drag to turn.</p>

      <Tape start={params.get('tape') ? true : undefined} />
      <Tips areas={BODY_TIPS} max={2} />

      <div className={`v-card v-verdict ${advice.tone}`}>
        <h2>{advice.head}</h2>
        <p className="v-sub">{advice.text}</p>
      </div>
      {road && <div className="v-card"><h2>The road to {last} kg</h2><p className="v-sub">{Math.round((now! - last!) * 10) / 10} kg to go. At a speed that keeps your muscle, that is about {road[0]} to {road[1]} weeks. Below 85 kg, let the mirror and your lifts decide how far to go.</p></div>}
      <div className="v-rings">
        {[[advice.rate == null ? '–' : `${advice.rate > 0 ? '+' : ''}${advice.rate}%`, 'Weight a week'], [waist ? String(waist.cm) : '–', 'Waist, cm'], [advice.ratio?.toFixed(2) ?? '–', `Shoulders to waist, goal ${RATIO_GOAL}`]].map(([v, l]) => (
          <div key={l} className="v-card" style={{ padding: '14px 12px' }}><span className="v-num" style={{ fontSize: '2rem', display: 'block', marginBottom: 4 }}>{v}</span><span className="v-sub">{l}</span></div>
        ))}
      </div>
      <Link to="/physique" className="v-btn">Photos and every measurement</Link>

      <div className="v-card">
        <div className="v-row"><h2>This week</h2><span className="v-sub">Hard sets</span></div>
        <div className="v-sets" style={{ marginTop: 12 }}>
          {SHAPE.map((m) => <div key={m}><div className="v-row"><span>{MUSCLE_NAME[m]}</span><span className="v-num" style={{ fontSize: '1.15rem' }}>{Math.round(sets[m])}<small>/ {WEEK_SETS[m]}</small></span></div><Bar value={sets[m]} of={WEEK_SETS[m]} lime /></div>)}
        </div>
        <div style={{ marginTop: 16 }}><div className="v-row"><span>Cardio, hard minutes count double</span><span className="v-num" style={{ fontSize: '1.15rem' }}>{Math.round(cardio)}<small>/ {CARDIO_WEEK} min</small></span></div><Bar value={cardio} of={CARDIO_WEEK} lime /></div>
      </div>

      <div className="v-card">
        <h2>Your level</h2>
        <p className="v-sub">Exercises get harder as you move up.</p>
        <ul className="v-list">
          {GROUPS.map(([g, l]) => {
            const lvl = levelOf(c.model, g, days.get(g) ?? 0);
            return <li key={g}><b>{l}</b><span className="v-level" aria-label={LEVEL_NAME[lvl]}><span className="v-sub">{LEVEL_NAME[lvl]}</span>{[0, 1, 2, 3].map((i) => <i key={i} className={i <= lvl ? 'on' : ''} />)}</span></li>;
          })}
        </ul>
      </div>
      <details className="v-fold v-card">
        <summary>What gets you there</summary>
        <ul className="v-list">
          <li><span><b>Wide on top</b><span className="v-sub" style={{ textAlign: 'left' }}>Side shoulders and lats get the most sets. They make the waist look smaller.</span></span></li>
          <li><span><b>Lean in the middle</b><span className="v-sub" style={{ textAlign: 'left' }}>Belly and love handles go as body fat drops everywhere. Food, steps and squash do most of that. Ab work builds what shows afterwards.</span></span></li>
          <li><span><b>Not bulky</b><span className="v-sub" style={{ textAlign: 'left' }}>Moderate weights, 6 to 20 reps, legs kept strong but not oversized.</span></span></li>
        </ul>
      </details>
    </div>
  );
}
