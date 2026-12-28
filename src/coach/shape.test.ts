import { expect, it } from 'vitest';
import { shapeAdvice, type ShapeInput } from './shape';
const day = (i: number) => new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
const run = (perDay: number, more: Partial<ShapeInput> = {}) => shapeAdvice({ weights: Array.from({ length: 21 }, (_, i) => ({ date: day(i), kg: 90 + perDay * i + (i % 2 ? 0.3 : -0.3) })), waists: [], shouldersCm: 124, heightCm: 185, bodyFatPct: null, steps: 9500, strengthChange: 0, goalKg: 80, today: day(20), ...more });
it('reads the speed of fat loss and says what to change', () => {
  expect(run(-0.09)).toMatchObject({ tone: 'good', head: 'Right on track' });
  expect(run(-0.2).text).toMatch(/more/);
  expect(run(-0.12, { strengthChange: -0.06 }).head).toMatch(/lifts are dropping/);
  expect(run(0, { steps: 6000 }).text).toMatch(/4000 steps/);
  expect(run(0, { steps: 11000 }).text).toMatch(/200 kcal less/);
  expect(run(0, { waists: [{ date: day(0), cm: 96 }, { date: day(18), cm: 94 }] }).tone).toBe('good');
  expect(run(0, { weights: [] }).tone).toBe('wait');
  expect(run(-0.09, { waists: [{ date: day(18), cm: 93 }] }).ratio).toBe(1.33);
});
