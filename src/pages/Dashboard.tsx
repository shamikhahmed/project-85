import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QuickLogSheet, type QuickLogMode } from '../components/QuickLogSheet';
import { WeeklyReviewCard } from '../components/WeeklyReviewCard';
import { ActivityMeters, ConsistencyStrip, MealIdeasCard, QuickActions, TodayMission, WeightHero } from '../components/TodayCards';
import { ReadinessCard } from '../components/ReadinessCard';
import { SupplementsCard } from '../components/SupplementsCard';
import { WeeklyReportCard } from '../components/WeeklyReportCard';
import { BackupReminder } from '../components/BackupReminder';
import { PageReveal } from '../components/PageReveal';
import * as repo from '../data/repository';
import { buildDailyBriefing, type QuickActionKind } from '../lib/briefing';
import { assessComeback, type ComebackState } from '../lib/comeback';
import {
  calendarDaysElapsed,
  calendarDaysRemaining,
  previousISODate,
  sleepDurationHours,
  toLocalISODate,
} from '../lib/dates';
import { buildRecoveryPlan } from '../lib/recovery';
import { assessWeightTrend } from '../lib/weightTrend';
import { useAppStore, useWeightProgress } from '../store/useAppStore';
import { calorieTargetFor } from '../domain/plan';
import { format, parseISO } from 'date-fns';

import { coachLine } from '../health/scores';

const STATUS_CLASS: Record<string, string> = {
  ON_TRACK: 'badge-ok',
  NEEDS_ATTENTION: 'badge-warn',
  DAY_COMPLETED: 'badge-accent',
  INCOMPLETE_LOG: 'badge-info',
};

const STATUS_FRIENDLY: Record<string, string> = {
  ON_TRACK: 'On track',
  NEEDS_ATTENTION: 'Needs a nudge',
  DAY_COMPLETED: 'Day locked in',
  INCOMPLETE_LOG: 'Still filling in',
};

function mapQuick(kind: QuickActionKind): Exclude<QuickLogMode, null> | 'nightly' | 'workout' {
  if (kind === 'shake') return 'meal';
  if (kind === 'nightly') return 'nightly';
  if (kind === 'workout') return 'workout';
  return kind;
}

function focusPriorities(
  settings: NonNullable<ReturnType<typeof useAppStore.getState>['settings']>,
  agg: NonNullable<ReturnType<typeof useAppStore.getState>['todayAgg']>,
  primary: string,
): string[] {
  const items: string[] = [primary];
  if (agg.foodEntryCount === 0) items.push('Log a meal via Quick Log');
  else if (!agg.honestyAnswered) items.push('Finish the honesty checklist tonight');
  if (agg.steps == null || agg.steps < settings.stepsTarget) {
    items.push(
      `Move toward ${settings.stepsTarget.toLocaleString()} steps when it fits — don’t sacrifice sleep`,
    );
  }
  if (agg.proteinG < settings.proteinTargetG * 0.85 && agg.foodEntryCount > 0) {
    items.push('Hit protein with tikka, boti, daal, or whey');
  }
  if (settings.shoulderCaution && agg.workoutTypes.includes('strength')) {
    items.push('Protect the shoulder — skip painful presses');
  }
  return [...new Set(items)].slice(0, 3);
}

export function Dashboard() {
  const settings = useAppStore((s) => s.settings);
  const ready = useAppStore((s) => s.ready);
  const foodLibrary = useAppStore((s) => s.foodLibrary);
  const agg = useAppStore((s) => s.todayAgg);
  const score = useAppStore((s) => s.todayScore);
  const setNightlyOpen = useAppStore((s) => s.setNightlyOpen);
  const progress = useWeightProgress();
  const navigate = useNavigate();
  const today = toLocalISODate();
  // Today always means today, even after browsing an older day in Log.
  useEffect(() => {
    const { selectedDate, setDate } = useAppStore.getState();
    if (selectedDate !== today) void setDate(today);
  }, [today]);

  const [weightSeries, setWeightSeries] = useState<{ date: string; weightKg: number }[]>([]);
  const [yesterdaySleepHours, setYesterdaySleepHours] = useState<number | null>(null);
  const [comeback, setComeback] = useState<ComebackState | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickMode, setQuickMode] = useState<QuickLogMode>('meal');
  const [readinessCoach, setReadinessCoach] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const all = await repo.getAllWeights();
      setWeightSeries(
        all.filter((w) => w.isPrimaryMorning).map((w) => ({ date: w.date, weightKg: w.weightKg })),
      );
    })();
  }, [agg?.primaryWeightKg]);

  useEffect(() => {
    void (async () => {
      const y = previousISODate(today);
      const sleep = await repo.getSleepByDate(y);
      if (!sleep) {
        setYesterdaySleepHours(null);
        return;
      }
      setYesterdaySleepHours(sleepDurationHours(sleep.bedtime, sleep.wakeTime));
    })();
  }, [today, agg?.sleepHours]);

  useEffect(() => {
    if (!settings) return;
    void (async () => {
      const start = settings.startDate;
      const days = await repo.loadAggregatesInRange(start, today);
      setComeback(assessComeback(days, today));
    })();
  }, [settings, today, agg?.loggingCompleteness, agg?.foodEntryCount, agg?.steps]);

  useEffect(() => {
    void repo.getDailyScore(today).then((row) => {
      if (row?.recovery != null && row.strain != null) {
        setReadinessCoach(coachLine(row.recovery, row.strain));
      } else {
        setReadinessCoach(null);
      }
    });
  }, [today, agg?.sleepHours, agg?.steps]);

  const trend = useMemo(() => assessWeightTrend(weightSeries), [weightSeries]);
  const previousWeightKg = useMemo(() => {
    const prior = weightSeries.filter((w) => w.date < today);
    return prior.at(-1)?.weightKg ?? null;
  }, [weightSeries, today]);
  const briefing = useMemo(() => {
    if (!settings || !agg) return null;
    return buildDailyBriefing({
      settings,
      agg,
      score,
      weightTrend: trend,
      yesterdaySleepHours,
      previousWeightKg,
    });
  }, [settings, agg, score, trend, yesterdaySleepHours, previousWeightKg]);
  const recovery = useMemo(() => {
    if (!settings || !score) return [];
    return buildRecoveryPlan(score.breakdown, settings);
  }, [settings, score]);

  // Home-screen shortcuts open straight into a log: #/?log=voice|water|weight|meal
  useEffect(() => {
    const m =
      new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('log') ??
      new URLSearchParams(window.location.search).get('log');
    const allowed: Exclude<QuickLogMode, null>[] = ['voice', 'meal', 'water', 'steps', 'weight', 'sleep', 'smoke'];
    if (m && (allowed as string[]).includes(m)) {
      setQuickMode(m as Exclude<QuickLogMode, null>);
      setQuickOpen(true);
      window.history.replaceState(null, '', window.location.href.replace(/[?&]log=[a-z]+/, ''));
    }
  }, []);

  if (!ready || !settings || !agg || !progress || !briefing) {
    return (
      <div className="empty-state boot">
        <h2>
          PROJECT <span className="hero-brand-num">85</span>
        </h2>
        <p className="muted">Loading your private mission data on this device.</p>
      </div>
    );
  }

  const daysLeft = calendarDaysRemaining(settings.deadline, today);
  const daysIn = calendarDaysElapsed(settings.startDate, today);
  const status = score?.status ?? 'INCOMPLETE_LOG';
  const showRecovery =
    !comeback &&
    (score?.status === 'NEEDS_ATTENTION' || score?.status === 'INCOMPLETE_LOG');
  const focus = settings.focusMode;
  const priorities = focusPriorities(settings, agg, briefing.primaryAction);

  const openQuick = (mode: Exclude<QuickLogMode, null>) => {
    setQuickMode(mode);
    setQuickOpen(true);
  };


  const doPrimary = () => {
    const mapped = mapQuick(briefing.quickAction);
    if (mapped === 'nightly') {
      setNightlyOpen(true);
      return;
    }
    if (mapped === 'workout') {
      void navigate('/log?tab=workout');
      return;
    }
    openQuick(mapped);
  };

  return (
    <PageReveal className="stack page page-cols">
      <p className="greeting">
        <strong>{format(parseISO(today), 'EEEE d MMMM')}</strong>{' · '}
        {today < settings.startDate
          ? `Starts in ${calendarDaysElapsed(today, settings.startDate)} days · ${daysLeft} days to the birthday`
          : `Day ${daysIn + 1} · ${daysLeft} days left`}
      </p>
      {readinessCoach && (
        <p className="panel-inset muted" style={{ margin: 0 }}>
          <strong>Coach:</strong> {readinessCoach}
        </p>
      )}

      {comeback && comeback.missedDays >= 2 && (
        <section className="panel comeback-panel stack" aria-labelledby="comeback-title">
          <h2 id="comeback-title" style={{ fontSize: 'var(--text-lg)' }}>
            {comeback.message}
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            {comeback.missedDays} days since your last log
            {comeback.lastLoggedDate ? ` (${comeback.lastLoggedDate})` : ''}. {comeback.nextStep}
          </p>
          <div className="quick-primary" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={() => openQuick('meal')}>
              Log a meal
            </button>
            <button type="button" className="btn" onClick={() => openQuick('weight')}>
              Log weight
            </button>
            <button type="button" className="btn" onClick={doPrimary}>
              Suggested step
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => openQuick('water')}>
              + Water
            </button>
          </div>
        </section>
      )}

      <WeightHero settings={settings} series={weightSeries} today={today} onLog={() => openQuick('weight')} />

      <TodayMission date={today} routines={settings.routines} trained={agg.workoutTypes.length > 0} />

      <ReadinessCard date={today} />

      <section className="panel next-card" aria-labelledby="command-title">
        <p className="w-kicker">Next · {briefing.dayKindLabel}</p>
        <h2 id="command-title" className="t-section">
          {briefing.missionTitle}
        </h2>
        <p className="muted" style={{ margin: '6px 0 0' }}>{briefing.narrative}</p>
        {briefing.trendTruth && (
          <p className="proof-win" style={{ marginTop: 10, fontSize: 'var(--text-sm)' }}>
            {briefing.trendTruth}
          </p>
        )}
        <button type="button" className="btn" style={{ marginTop: 12 }} onClick={doPrimary}>
          Do this now
        </button>
      </section>

      <ActivityMeters agg={agg} settings={settings} calorieTarget={calorieTargetFor(settings, agg.date)} onOpen={openQuick} />

      <QuickActions onOpen={openQuick} />

      <MealIdeasCard
        library={foodLibrary}
        caloriesLeft={agg.foodEntryCount > 0 ? briefing.caloriesRemaining : null}
        proteinLeft={agg.foodEntryCount > 0 ? briefing.proteinRemaining : null}
        avoidChai={settings.avoidChai}
        onLog={() => openQuick('meal')}
      />

      <ConsistencyStrip today={today} routines={settings.routines} refreshKey={agg.loggingCompleteness + agg.workoutTypes.length} />

      {focus && (
        <section className="panel stack" aria-labelledby="focus-title">
          <div className="section-head">
            <div>
              <p className="briefing-kicker">Focus Mode</p>
              <h2 id="focus-title" className="briefing-title">
                Today’s three priorities
              </h2>
            </div>
            <span className={`badge ${STATUS_CLASS[status]}`}>{STATUS_FRIENDLY[status]}</span>
          </div>
          <ol className="focus-list">
            {priorities.map((p, i) => (
              <li key={p}>
                <span className="focus-num">{i + 1}</span>
                <span>{p}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <WeeklyReportCard mode="today" />
      <BackupReminder />

      {showRecovery && recovery.length > 0 && (
        <section className="panel">
          <div className="section-head">
            <h2>Gentle recovery</h2>
            <p className="muted">Information, not a verdict</p>
          </div>
          <div className="stack">
            {recovery.slice(0, 2).map((r) => (
              <div key={r.id} className="metric">
                <strong>{r.title}</strong>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 'var(--text-sm)' }}>
                  {r.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <SupplementsCard date={today} />

      <WeeklyReviewCard compact />

      <QuickLogSheet
        open={quickOpen}
        initialMode={quickMode}
        onClose={() => setQuickOpen(false)}
      />
    </PageReveal>
  );
}
