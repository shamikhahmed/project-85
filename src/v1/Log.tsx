import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import { SupplementsCard } from '../components/SupplementsCard';
import { FOOD_RULES, toggleRule } from '../domain/foodRules';
import { addLocalCalendarDays, parseLocalDate, toLocalISODate } from '../lib/dates';
import { haptic } from '../lib/haptic';
import { useAppStore } from '../store/useAppStore';
import { Head, Icon } from './parts';
import { useQuick } from './quick';

/** A day in taps. Typing lives one step further in, for the rare time he wants it. */
export function Log() {
  const settings = useAppStore((s) => s.settings);
  const agg = useAppStore((s) => s.todayAgg);
  const date = useAppStore((s) => s.selectedDate);
  const setDate = useAppStore((s) => s.setDate);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const refreshSettings = useAppStore((s) => s.refreshSettings);
  const setToast = useAppStore((s) => s.setToast);
  const show = useQuick((s) => s.show);
  const today = toLocalISODate();
  const [kg, setKg] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ id: string; kg: number } | null>(null);
  const [last, setLast] = useState<{ date: string; kg: number } | null>(null);

  useEffect(() => {
    let on = true;
    void repo.getAllWeights().then((all) => {
      if (!on) return;
      const mine = all.filter((w) => w.isPrimaryMorning && w.date <= date).sort((a, b) => a.date.localeCompare(b.date));
      const here = mine.find((w) => w.date === date);
      const before = mine.filter((w) => w.date < date).at(-1);
      setSaved(here ? { id: here.id, kg: here.weightKg } : null);
      setLast(before ? { date: before.date, kg: before.weightKg } : null);
      setKg(here?.weightKg ?? before?.weightKg ?? settings?.startingWeightKg ?? null);
    });
    return () => {
      on = false;
    };
  }, [date, agg?.primaryWeightKg, settings?.startingWeightKg]);
  if (!settings || !agg) return null;

  const move = (d: number) => void setDate(addLocalCalendarDays(date, d));
  const name = date === today ? 'Today' : date === addLocalCalendarDays(today, -1) ? 'Yesterday' : format(parseLocalDate(date), 'EEE d MMM');
  const nudge = (d: number) => {
    haptic();
    setKg((k) => (k == null ? k : Math.min(250, Math.max(35, Math.round((k + d) * 10) / 10))));
  };
  const saveWeight = async () => {
    if (kg == null) return;
    await repo.upsertPrimaryWeight({ id: saved?.id, date, weightKg: kg, isEstimate: false, enteredLate: date !== today });
    await refreshDay();
    setToast(`${kg.toFixed(1)} kg saved`);
  };
  const water = async (ml: number) => {
    haptic();
    const row = await repo.addWater(date, ml);
    await refreshDay();
    setToast(`${ml} ml added`, () => repo.deleteWater(row.id));
  };
  const rules = settings.foodRules?.[date] ?? [];
  const rule = async (id: (typeof FOOD_RULES)[number]['id']) => {
    haptic();
    const now = await repo.getSettings();
    await repo.updateSettings({ foodRules: toggleRule(now.foodRules, date, id) });
    await refreshSettings();
  };
  const dirty = kg != null && saved?.kg !== kg;
  const glasses = Math.max(1, Math.round(settings.waterTargetMl / 500));

  return (
    <div className="v-page v-rise">
      <Head title="Log" />
      <div className="v-dayswitch">
        <button type="button" className="v-round" aria-label="Day before" disabled={date <= settings.startDate} onClick={() => move(-1)}><Icon n="back" /></button>
        <b aria-live="polite">{name}</b>
        <button type="button" className="v-round" aria-label="Day after" disabled={date >= today} onClick={() => move(1)}><Icon n="next" /></button>
      </div>

      <section className="v-card v-weigh" aria-label="Weight">
        <button type="button" className="v-round" aria-label="0.1 kg less" onClick={() => nudge(-0.1)}>−</button>
        <span>
          <span className="v-num">{kg?.toFixed(1) ?? '–'}<small>kg</small></span>
          <span className="v-sub">{saved ? (dirty ? `Saved as ${saved.kg.toFixed(1)}` : 'Saved') : last ? `Last was ${last.kg.toFixed(1)}, ${format(parseLocalDate(last.date), 'd MMM')}` : 'Not weighed yet'}</span>
        </span>
        <button type="button" className="v-round" aria-label="0.1 kg more" onClick={() => nudge(0.1)}>+</button>
        {(dirty || !saved) && <button type="button" className="v-btn main wide" disabled={kg == null} onClick={() => void saveWeight()}>Save weight</button>}
      </section>

      <section aria-label="Food rules">
        <div className="v-row v-sect"><h2>Food today</h2><span className="v-num">{rules.length}<small>of 4</small></span></div>
        <div className="v-rules">
          {FOOD_RULES.map((r) => {
            const on = rules.includes(r.id);
            return (
              <button key={r.id} type="button" aria-pressed={on} onClick={() => void rule(r.id)}>
                <span className={`v-tickbox${on ? ' on' : ''}`} aria-hidden>{on && <Icon n="check" />}</span>
                <b>{r.title}</b>
                <span className="v-sub">{r.sub}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="v-card" aria-label="Water">
        <div className="v-row"><h2>Water</h2><span className="v-num" style={{ fontSize: '2rem' }}>{agg.waterMl ? (agg.waterMl / 1000).toFixed(1) : '–'}<small>of {(settings.waterTargetMl / 1000).toFixed(1)} L</small></span></div>
        <div className="v-glasses" aria-hidden>{Array.from({ length: glasses }, (_, i) => <i key={i} style={{ '--k': Math.min(1, Math.max(0, agg.waterMl / 500 - i)) } as CSSProperties} />)}</div>
        <div className="v-two"><button type="button" className="v-btn" onClick={() => void water(250)}>+ 250 ml</button><button type="button" className="v-btn" onClick={() => void water(500)}>+ 500 ml</button></div>
      </section>

      {!!settings.supplements?.length && <SupplementsCard date={date} />}

      <div className="v-list v-card" style={{ paddingBlock: 6 }}>
        {([['meal', 'A meal', agg.foodEntryCount ? `${agg.foodEntryCount} logged` : 'From your usual ones, or say it'], ['sleep', 'Sleep', 'Only if the band missed it'], ['steps', 'Steps', agg.steps != null ? agg.steps.toLocaleString('en') : 'Only if the band missed it'], ['smoke', 'Cigarette', 'One tap each']] as const).map(([m, l, sub]) => (
          <button key={m} type="button" onClick={() => show(m)}><span><b>{l}</b><span className="v-sub" style={{ textAlign: 'left' }}>{sub}</span></span><Icon n="plus" /></button>
        ))}
        <Link to="/log?tab=food"><span><b>Type the details</b><span className="v-sub" style={{ textAlign: 'left' }}>Exact food, workouts, notes, fix a mistake</span></span><Icon n="next" /></Link>
      </div>
    </div>
  );
}
