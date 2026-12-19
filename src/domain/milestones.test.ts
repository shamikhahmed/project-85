import { describe, expect, it } from 'vitest';
import { buildMilestones, longestRun, rollingAverages } from './milestones';

const days = (start: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });

describe('rollingAverages', () => {
  it('needs 3 weigh-ins inside 7 days', () => {
    const r = rollingAverages([
      { date: '2026-11-01', weightKg: 96 },
      { date: '2026-11-03', weightKg: 95 },
      { date: '2026-11-05', weightKg: 94 },
      { date: '2026-11-20', weightKg: 90 },
    ]);
    expect(r).toEqual([{ date: '2026-11-05', avg: 95 }]);
  });
});

describe('longestRun', () => {
  it('finds the longest streak and when each length was first reached', () => {
    const r = longestRun(['2026-11-01', '2026-11-02', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-05']);
    expect(r.length).toBe(3);
    expect(r.end).toBe('2026-11-06');
    expect(r.ends.get(2)).toBe('2026-11-02');
    expect(r.ends.get(3)).toBe('2026-11-06');
  });
});

describe('buildMilestones', () => {
  it('earns weight steps from the 7-day average only, then shows the next one with progress', () => {
    const weights = days('2026-11-01', 10).map((date, i) => ({ date, weightKg: 96 - i * 0.4 }));
    // one light morning must not unlock 90 kg
    weights.push({ date: '2026-11-11', weightKg: 89.5 });
    const m = buildMilestones({ startKg: 96, targetKg: 85, weights, trainingDates: [], loggedDates: [] }).filter((x) => x.kind === 'weight');
    expect(m.map((x) => [x.title, x.reached != null])).toEqual([
      ['94 kg average', true],
      ['92 kg average', false],
    ]);
    expect(m[1].progress).toBeGreaterThan(0.5);
    expect(m[1].progress).toBeLessThan(1);
  });

  it('counts sessions and runs, never taking one back', () => {
    const m = buildMilestones({
      startKg: 96,
      targetKg: 85,
      weights: [],
      trainingDates: days('2026-11-03', 12),
      loggedDates: [...days('2026-11-01', 8), '2026-11-20'],
    });
    const t = m.filter((x) => x.kind === 'training');
    expect(t.map((x) => x.title)).toEqual(['First session logged', '10 sessions', '25 sessions']);
    expect(t[1].reached).toBe('2026-11-12');
    const c = m.filter((x) => x.kind === 'consistency');
    expect(c.map((x) => [x.title, x.reached])).toEqual([
      ['3 days logged in a row', '2026-11-03'],
      ['7 days logged in a row', '2026-11-07'],
      ['14 days logged in a row', null],
    ]);
  });

  it('ends at the target weight', () => {
    const m = buildMilestones({ startKg: 88, targetKg: 85, weights: [], trainingDates: [], loggedDates: [] });
    expect(m.filter((x) => x.kind === 'weight').map((x) => x.title)).toEqual(['86 kg average']);
  });
});
