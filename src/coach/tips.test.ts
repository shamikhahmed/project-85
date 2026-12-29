import { describe, expect, it } from 'vitest';
import { tipsFor, type TipInput } from './tips';

const base: TipInput = { today: '2026-12-31', history: [], recovery: null, sleepHours: null, rhythm: null, bedBy: null, steps: null, stepsTarget: 10000, waist: null, waistBefore: null, shouldersCm: null, heightCm: 185, inches: false, weighIns7: 5, age: null };
describe('tips', () => {
  it('says nothing it cannot back up', () => {
    expect(tipsFor(base).map((t) => t.id)).toEqual(['measure']);
  });
  it('uses his numbers and his unit', () => {
    const t = tipsFor({ ...base, inches: true, waist: { date: '2026-12-30', cm: 101.6 }, sleepHours: 5.5, bedBy: '00:30', steps: 6200 });
    expect(t[0].id).toBe('short');
    expect(t.find((x) => x.id === 'waist')!.text).toContain('40.0 inches');
    expect(t.find((x) => x.id === 'steps')!.text).toContain('6,200');
    expect(t.some((x) => x.id === 'measure')).toBe(false);
  });
  it('names the most important muscle left out', () => {
    const w = { id: 'a', date: '2026-12-28', type: 'strength' as const, createdAt: '', updatedAt: '', exercises: [{ name: 'Barbell bench press', sets: 4, reps: 8, weightKg: 50 }] };
    expect(tipsFor({ ...base, history: [w] }).find((x) => x.id === 'behind')!.title).toMatch(/^Side shoulders/);
  });
});
