import { describe, expect, it } from 'vitest';
import type { FoodLibraryItem } from './types';
import { describeAction, matchMeal, parseVoiceLog } from './voiceLog';

const food = (id: string, name: string, extra: Partial<FoodLibraryItem> = {}): FoodLibraryItem => ({
  id, name, calories: 300, proteinG: 20, carbsG: 20, fatG: 10, confidence: 'estimated', category: 'lunch', useCount: 0, updatedAt: '', ...extra,
});
const LIB = [
  food('1', 'Chicken tikka (6 pcs)'),
  food('2', 'Roti'),
  food('3', 'Dal'),
  food('4', 'Chicken karahi'),
  food('5', 'Greek yogurt bowl'),
];

describe('parseVoiceLog', () => {
  it('reads the blueprint examples', () => {
    expect(parseVoiceLog('Log 500 ml water', LIB).actions).toEqual([{ kind: 'water', ml: 500 }]);
    expect(parseVoiceLog('Weight is 95.8', LIB).actions).toEqual([{ kind: 'weight', kg: 95.8 }]);
  });

  it('handles several things in one sentence', () => {
    const r = parseVoiceLog('2 glasses of water, 8,000 steps and half chicken tikka', LIB);
    expect(r.actions.map(describeAction)).toEqual(['Water +500 ml', 'Steps 8,000 (replaces today’s total)', '0.5 × Chicken tikka (6 pcs)']);
    expect(r.unknown).toEqual([]);
  });

  it('understands litres, kilos, cigarettes and plurals', () => {
    const r = parseVoiceLog('1.5 litres. weighed 96 kilos. smoked two. 2 rotis', LIB);
    expect(r.actions).toEqual([
      { kind: 'water', ml: 1500 },
      { kind: 'weight', kg: 96 },
      { kind: 'cigarettes', count: 2 },
      { kind: 'meal', item: LIB[1], portion: 2 },
    ]);
  });

  it('lists what it did not understand instead of guessing', () => {
    const r = parseVoiceLog('pizza and 9 kg', LIB);
    expect(r.actions).toEqual([]);
    expect(r.unknown).toEqual(['pizza', '9 kg']);
  });

  it('rejects unrealistic values', () => {
    expect(parseVoiceLog('weight 12', LIB).actions).toEqual([]);
    expect(parseVoiceLog('9000 ml water', LIB).actions).toEqual([]);
  });
});

describe('matchMeal', () => {
  it('prefers the most specific name', () => {
    expect(matchMeal('chicken karahi', LIB)?.id).toBe('4');
    expect(matchMeal('chicken', LIB)).not.toBeNull();
    expect(matchMeal('yogurt', LIB)?.id).toBe('5');
    expect(matchMeal('xy', LIB)).toBeNull();
  });
});
