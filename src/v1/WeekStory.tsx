import { loadText } from '../domain/gym';
import { useEffect, useState } from 'react';
import * as repo from '../data/repository';
import { asleepMinutesFromSleep } from '../health/recomputeScores';
import { addLocalCalendarDays } from '../lib/dates';
import { reportWeek } from '../lib/weeklyReport';
import { useAppStore } from '../store/useAppStore';
import { isNewBest } from '../lib/trainingLog';
import { hardCount, volume } from './live';
import { drawShare, sendShare } from './share';
import { Story } from './Story';
import { weekCards, type StoryCard } from './story';
import { useOverview } from './quick';

/** The last full Monday to Sunday. */
export function useWeekStory(today: string): StoryCard[] {
  const settings = useAppStore((s) => s.settings);
  const o = useOverview((s) => s.data);
  const [cards, setCards] = useState<StoryCard[]>([]);
  useEffect(() => {
    if (!settings || !o) return;
    let off = false;
    void (async () => {
      const { weekStart: from, weekEnd: to } = reportWeek(today);
      const before = addLocalCalendarDays(from, -7);
      const [all, w, s] = await Promise.all([repo.getWorkoutsInRange(addLocalCalendarDays(from, -200), to), repo.getAllWeights(), repo.getStepsInRange(from, to)]);
      const nights = await Promise.all(Array.from({ length: 7 }, (_, i) => repo.getSleepByDate(addLocalCalendarDays(from, i))));
      const bests = all.filter((x) => x.date >= from).flatMap((x) => (x.exercises ?? []).filter((e) => (!e.setLogs || hardCount([e]) > 0) && isNewBest(all, e.name, x.date, e.weightKg, e.reps)).map((e) => ({ name: e.name, value: `${loadText(e.name, e.weightKg!)} × ${e.reps}` })));
      if (off) return;
      setCards(weekCards({
        from, workouts: all.filter((x) => x.date >= before), targetKg: settings.targetWeightKg, bests: [...new Map(bests.map((b) => [b.name, b])).values()],
        weights: w.filter((x) => x.isPrimaryMorning).map((x) => ({ date: x.date, kg: x.weightKg })),
        steps: s.map((x) => ({ date: x.date, n: x.totalSteps })),
        asleep: nights.flatMap((n) => (n ? [{ date: n.date, min: asleepMinutesFromSleep(n) }] : [])),
      }));
    })();
    return () => {
      off = true;
    };
  }, [settings, o, today]);
  return cards;
}

export function WeekStory({ cards, today, onClose }: { cards: StoryCard[]; today: string; onClose: () => void }) {
  const refresh = useAppStore((s) => s.refreshSettings);
  const [file, setFile] = useState<File | null>(null);
  const { weekStart, weekEnd } = reportWeek(today);
  useEffect(() => {
    let off = false;
    // Drawn ahead of the tap: the iPhone only opens its share sheet straight from one.
    void (async () => {
      const done = (await repo.getWorkoutsInRange(weekStart, weekEnd)).filter((w) => w.type !== 'rest' && w.type !== 'walking');
      const ex = done.flatMap((w) => w.exercises ?? []);
      const kg = volume(ex);
      const f = await drawShare({
        title: 'My week', still: done.some((w) => w.type === 'strength') ? 'inclinePress' : 'squash', sub: `${weekStart.split('-').reverse().slice(0, 2).join('/')} to ${weekEnd.split('-').reverse().slice(0, 2).join('/')}`,
        stats: [{ value: String(done.length), label: done.length === 1 ? 'workout' : 'workouts' }, ...(hardCount(ex) ? [{ value: String(hardCount(ex)), label: 'hard sets' }] : []), ...(kg ? [{ value: kg.toLocaleString('en'), label: 'kg lifted' }] : [])],
        rows: cards.find((c) => c.id === 'lift')?.rows ?? [],
      });
      if (!off) setFile(f);
    })();
    return () => {
      off = true;
    };
  }, [weekStart, weekEnd, cards]);
  const close = () => {
    void repo.updateSettings({ weeklyReportSeen: weekEnd }).then(() => refresh());
    onClose();
  };
  return (
    <Story label="Your week" cards={cards} onClose={close} end={
      <>
        <button type="button" className="v-btn main wide" disabled={!file} onClick={() => file && void sendShare(file)}>Share my week</button>
        <button type="button" className="v-btn wide" onClick={close}>Done</button>
      </>
    } />
  );
}
