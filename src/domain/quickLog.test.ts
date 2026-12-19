import { describe, expect, it } from 'vitest';
import type { FoodLibraryItem } from './types';
import { hoursBetween, mealIdeas, orderLibrary, scaleMeal } from './quickLog';

const item = (name: string, calories: number, proteinG: number, over: Partial<FoodLibraryItem> = {}): FoodLibraryItem => ({
  id: name, name, calories, proteinG, carbsG: 10, fatG: 5, confidence: 'estimated', category: 'lunch', useCount: 0, updatedAt: '',
  ...over,
});

describe('scaleMeal', () => {
  it('keeps the template portion at 1 serving', () => {
    expect(scaleMeal(item('Daal', 300, 15, { defaultPortion: '1 bowl' }), 1)).toMatchObject({ calories: 300, portion: '1 bowl' });
  });
  it('scales and labels other portions', () => {
    const s = scaleMeal(item('Chicken tikka', 350, 40, { defaultPortion: '1 plate' }), 1.5);
    expect(s).toMatchObject({ calories: 525, proteinG: 60, portion: '1½ × 1 plate' });
    expect(scaleMeal(item('Roti', 120, 4), 0.5).portion).toBe('½ × serving');
  });
});

describe('orderLibrary', () => {
  it('puts favourites first, then most used', () => {
    const out = orderLibrary([item('A', 1, 1, { useCount: 9 }), item('B', 1, 1, { favourite: true }), item('C', 1, 1, { useCount: 3 })]);
    expect(out.map((m) => m.name)).toEqual(['B', 'A', 'C']);
  });
});

describe('mealIdeas', () => {
  const lib = [item('Biryani', 750, 30), item('Chicken tikka', 350, 40), item('Daal + roti', 420, 18), item('Dahi', 120, 8), item('Chai', 90, 3)];
  it('gives nothing while calories left are unknown or nearly used', () => {
    expect(mealIdeas(lib, null, 80)).toEqual([]);
    expect(mealIdeas(lib, 100, 80)).toEqual([]);
  });
  it('only suggests meals that fit, protein-dense first', () => {
    const ideas = mealIdeas(lib, 500, 80, { avoidChai: true });
    expect(ideas.map((i) => i.item.name)[0]).toBe('Chicken tikka');
    expect(ideas.some((i) => i.item.name === 'Biryani')).toBe(false);
    expect(ideas.some((i) => i.item.name === 'Chai')).toBe(false);
    expect(ideas[0].why).toContain('high protein');
  });
});

describe('hoursBetween', () => {
  it('crosses midnight', () => {
    expect(hoursBetween('23:30', '07:00')).toBe(7.5);
    expect(hoursBetween('01:00', '08:15')).toBe(7.3);
    expect(hoursBetween('07:00', '07:00')).toBeNull();
    expect(hoursBetween('x', '07:00')).toBeNull();
  });
});
