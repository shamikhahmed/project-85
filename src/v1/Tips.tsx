import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as repo from '../data/repository';
import { tipsFor, type TipArea } from '../coach/tips';
import { addLocalCalendarDays, toLocalISODate } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';
import { Icon } from './parts';
import { useCoach, useOverview } from './quick';

/** Advice for his body, on the page where it helps. Hidden when there is nothing real to say. */
export function Tips({ areas, max = 2, title = 'For your body' }: { areas?: readonly TipArea[]; max?: number; title?: string }) {
  const settings = useAppStore((s) => s.settings);
  const agg = useAppStore((s) => s.todayAgg);
  const o = useOverview((s) => s.data);
  const c = useCoach((s) => s.data);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState<{ steps: number | null; waists: { date: string; cm: number }[]; shoulders: number | null; weighs: number } | null>(null);
  const today = toLocalISODate();
  useEffect(() => {
    let on = true;
    void Promise.all([repo.getStepsInRange(addLocalCalendarDays(today, -7), addLocalCalendarDays(today, -1)), repo.getAllBodyMeasurements(), repo.getAllWeights()]).then(([s, m, w]) => {
      if (!on) return;
      const last = (t: (x: string) => boolean) => m.filter((x) => t(x.type)).sort((a, b) => b.date.localeCompare(a.date));
      setMore({
        steps: s.length >= 3 ? s.reduce((t, x) => t + x.totalSteps, 0) / s.length : null,
        waists: last((t) => t === 'waist_navel').map((x) => ({ date: x.date, cm: x.valueCm })),
        shoulders: last((t) => t === 'shoulders')[0]?.valueCm ?? null,
        weighs: w.filter((x) => x.date > addLocalCalendarDays(today, -7)).length,
      });
    });
    return () => {
      on = false;
    };
  }, [today, agg, o]);
  const list = useMemo(() => {
    if (!settings || !o || !c || !more) return [];
    const top = [...(o.bodyAge?.bodyAge != null ? o.bodyAge.parts : [])].filter((p) => p.next).sort((a, b) => b.years - a.years)[0];
    return tipsFor({
      today, history: c.history, recovery: c.recovery, sleepHours: c.sleepHours, rhythm: o.rhythm, bedBy: o.bedBy, steps: more.steps, stepsTarget: settings.stepsTarget, heightCm: settings.heightCm, inches: settings.lengthUnit === 'in',
      waist: more.waists[0] ?? null, waistBefore: more.waists.find((w) => more.waists[0] && Date.parse(more.waists[0].date) - Date.parse(w.date) >= 13 * 86_400_000) ?? null, shouldersCm: more.shoulders, weighIns7: more.weighs,
      age: top ? { label: top.label, next: top.next!, years: top.years } : null,
    }).filter((t) => !areas || areas.includes(t.area));
  }, [settings, o, c, more, areas, today]);
  if (!list.length) return null;
  return (
    <section className="v-tips" aria-label={title}>
      <h2>{title}</h2>
      {(all ? list : list.slice(0, max)).map((t) => {
        const body = <><span><b>{t.title}</b><span className="v-sub">{t.text}</span></span>{t.to && <Icon n="next" />}</>;
        return t.to ? <Link key={t.id} to={t.to} className="v-tip">{body}</Link> : <div key={t.id} className="v-tip">{body}</div>;
      })}
      {!all && list.length > max && <button type="button" className="v-btn quiet" onClick={() => setAll(true)}>{list.length - max} more</button>}
    </section>
  );
}
