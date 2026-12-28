import { describe, expect, it } from 'vitest';
import { nextStep, PIECE, type HistoryState } from './history';
import { addDays } from './time';

const start: HistoryState = { next: '2026-12-28', first: null, empty: 0, days: 0, done: false, problem: null, fails: 0, wait: 0, today: '', writes: 0 };
const NOW = Date.parse('2026-12-28T19:00:00Z');
const ok = (days: number, first: string | null) => ({ days, any: first != null, first, error: null });

describe('going back to the first reading', () => {
  it('walks back piece by piece, keeps the oldest day, and stops after a long empty stretch', () => {
    let h = start;
    let runs = 0;
    while (!h.done && runs++ < 200) {
      const from = addDays(h.next, -(PIECE - 1));
      const has = h.next >= '2026-10-10'; // the band was new in October
      h = nextStep(h, has ? ok(PIECE, from < '2026-10-10' ? '2026-10-10' : from) : ok(0, null), NOW);
    }
    expect(h.done).toBe(true);
    expect(h.first).toBe('2026-10-10');
    expect(runs).toBeLessThan(50);
  });
  it('goes over a year without a band', () => {
    let h: HistoryState = { ...start, first: '2026-10-10', next: '2026-10-01' };
    for (let i = 0; i < 27; i++) h = nextStep(h, ok(0, null), NOW);
    expect(h.done).toBe(false);
    h = nextStep(h, ok(14, '2025-08-20'), NOW);
    expect(h).toMatchObject({ empty: 0, first: '2025-08-20' });
  });
  it('tries the same piece again after an error, and waits for tomorrow when storage is nearly full', () => {
    const bad = nextStep(start, { days: 0, any: false, first: null, error: '429 busy' }, NOW);
    expect(bad).toMatchObject({ next: start.next, done: false, fails: 1 });
    expect(bad.wait).toBeGreaterThan(NOW);
    const full = nextStep({ ...start, today: '2026-12-28', writes: 590 }, ok(14, '2025-01-01'), NOW);
    expect(full.wait).toBe(Date.parse('2026-12-29T00:05:00Z'));
  });
});
