import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { QuickLogSheet, type QuickLogMode } from '../components/QuickLogSheet';
import { cloudBackup, cloudSync, hasSyncKey, shareSummary, loadHistory } from '../health/cloudSync';
import { calorieTargetFor, sessionFor } from '../domain/plan';
import * as repo from '../data/repository';
import { addLocalCalendarDays } from '../lib/dates';
import { figureFrom } from '../lib/figure';
import { setFigure } from '../move3d/figure';
import { haptic } from '../lib/haptic';
import { useAppStore } from '../store/useAppStore';
import { Icon } from './parts';
import { useCoach, useOverview, useQuick } from './quick';
import { sessionDone } from './sessionInfo';

const TABS = [
  { to: '/', label: 'Today', icon: 'today', also: ['/day', '/more', '/data', '/settings', '/log', '/health'] },
  { to: '/train', label: 'Train', icon: 'train', also: ['/train/plan', '/squash', '/shape'] },
  { to: '/recovery', label: 'Recovery', icon: 'heart', also: ['/sleep', '/body-age'] },
  { to: '/progress', label: 'Progress', icon: 'progress', also: ['/progress/all', '/physique', '/body', '/history', '/timeline', '/discipline', '/motivation'] },
] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  const show = useQuick((s) => s.show);
  const tab = (t: (typeof TABS)[number]) => {
    const on = pathname === t.to || (t.also as readonly string[]).includes(pathname);
    return <NavLink key={t.to} to={t.to} end onClick={() => haptic()} className={() => `bottom-item${on ? ' active' : ''}`} aria-current={on ? 'page' : undefined}><span className="bottom-icon"><Icon n={t.icon} size={22} /></span><span>{t.label}</span></NavLink>;
  };
  return (
    <nav className="bottom-nav v-nav" aria-label="Main">
      {TABS.slice(0, 2).map(tab)}
      <button type="button" className="plus" aria-label="Add food, water, weight or sleep" onClick={() => { haptic(); show('meal'); }}><Icon n="plus" size={24} /></button>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}

const MODES = ['voice', 'meal', 'water', 'steps', 'weight', 'sleep', 'smoke'];

/** Quick log from any screen, fresh figures after every change, and the background sync. */
export function LiveData() {
  const { open, mode, hide, show } = useQuick();
  const ready = useAppStore((s) => s.ready);
  const agg = useAppStore((s) => s.todayAgg);
  const settings = useAppStore((s) => s.settings);
  const load = useOverview((s) => s.load);
  const data = useOverview((s) => s.data);
  const { pathname } = useLocation();

  // Home-screen shortcuts: #/?log=water
  useEffect(() => {
    const m = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('log') ?? new URLSearchParams(window.location.search).get('log');
    if (!m || !MODES.includes(m)) return;
    show(m as QuickLogMode);
    window.history.replaceState(window.history.state, '', window.location.href.replace(/[?&]log=[a-z]+/, ''));
  }, [show, pathname]);

  useEffect(() => {
    if (ready && agg) void load().then(() => useCoach.getState().load());
  }, [ready, agg, load]);

  useEffect(() => {
    if (!ready) return;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      void cloudSync()
        .then(async (r) => {
          if (!r) return;
          await useAppStore.getState().refreshDay();
          if (await loadHistory()) {
            await useAppStore.getState().refreshDay();
            await load();
            await useCoach.getState().load();
          }
          await cloudBackup();
        })
        .catch(() => undefined); // The reason shows on Your data; old numbers stay.
    };
    run();
    document.addEventListener('visibilitychange', run);
    const t = window.setInterval(run, 10 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', run);
      window.clearInterval(t);
    };
  }, [ready, load]);

  // The 3D body everywhere takes the shape of his newest measurements and weight.
  useEffect(() => {
    if (!ready || !settings) return;
    void Promise.all([repo.getAllBodyMeasurements(), repo.getAllWeights()]).then(([m, w]) => setFigure(figureFrom(m, settings.heightCm, w)));
  }, [ready, settings, agg]);

  // The widget and Claude show the same figures as the app.
  useEffect(() => {
    if (!data || !agg || !settings?.syncUrl || !hasSyncKey() || agg.date !== data.today) return;
    const t = window.setTimeout(() => {
      void (async () => {
        const w = (await repo.getAllWeights()).filter((x) => x.isPrimaryMorning).sort((a, b) => a.date.localeCompare(b.date));
        const week = w.filter((x) => x.date > addLocalCalendarDays(data.today, -7));
        const s = sessionFor(data.today, settings.routines);
        const food = agg.foodEntryCount > 0;
        await shareSummary({
          date: data.today,
          weightKg: w.at(-1)?.weightKg ?? null,
          weightAvg7: week.length ? Math.round((week.reduce((t2, x) => t2 + x.weightKg, 0) / week.length) * 10) / 10 : null,
          startKg: settings.startingWeightKg,
          targetKg: settings.targetWeightKg,
          recovery: data.score?.recovery ?? null,
          sleepScore: data.score?.sleepPerf ?? null,
          load: data.score?.strain ?? null,
          bodyAge: data.bodyAge?.bodyAge ?? null,
          age: data.bodyAge?.age ?? null,
          steps: agg.steps,
          stepsTarget: settings.stepsTarget,
          calories: food ? Math.round(agg.calories) : null,
          caloriesTarget: calorieTargetFor(settings, data.today),
          proteinG: food ? Math.round(agg.proteinG) : null,
          proteinTarget: settings.proteinTargetG,
          session: s.label,
          sessionDone: sessionDone(s, data.workouts, data.today),
        });
      })().catch(() => undefined);
    }, 2500);
    return () => window.clearTimeout(t);
  }, [data, agg, settings]);

  return <QuickLogSheet open={open} initialMode={mode} onClose={hide} />;
}
