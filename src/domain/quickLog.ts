/**
 * Pure helpers behind two-tap logging: portion scaling, favourites-first ordering,
 * and meal ideas that fit what is left today. Nothing here saves anything.
 */
import type { FoodLibraryItem, MealCategory } from './types';

export const PORTIONS = [0.5, 1, 1.5, 2] as const;
export type Portion = (typeof PORTIONS)[number];

export const PORTION_LABEL: Record<Portion, string> = { 0.5: '½', 1: '1', 1.5: '1½', 2: '2' };

export interface ScaledMeal {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG?: number;
  portion?: string;
}

const r = (x: number) => Math.round(x);

/** Macros for `factor` servings. The template itself is never changed. */
export function scaleMeal(item: Pick<FoodLibraryItem, 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fibreG' | 'defaultPortion'>, factor: Portion): ScaledMeal {
  const base = item.defaultPortion?.trim();
  const portion =
    factor === 1 ? base : `${PORTION_LABEL[factor]} × ${base || 'serving'}`;
  return {
    calories: r(item.calories * factor),
    proteinG: r(item.proteinG * factor),
    carbsG: r(item.carbsG * factor),
    fatG: r(item.fatG * factor),
    fibreG: item.fibreG == null ? undefined : r(item.fibreG * factor),
    portion,
  };
}

/** Favourites first, then most used, then A–Z. */
export function orderLibrary(items: FoodLibraryItem[]): FoodLibraryItem[] {
  return [...items].sort(
    (a, b) =>
      Number(!!b.favourite) - Number(!!a.favourite) || b.useCount - a.useCount || a.name.localeCompare(b.name),
  );
}

export const CATEGORY_LABEL: Record<MealCategory, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
  pre_workout: 'Pre-workout',
  post_workout: 'Post-workout',
  drinks: 'Drinks',
  other: 'Other',
};

export interface MealIdea {
  item: FoodLibraryItem;
  /** Short reason shown under the name */
  why: string;
}

/**
 * Up to `n` library meals that fit the calories left, best protein per calorie first.
 * Returns nothing when food isn't logged yet today: an idea built on an unknown total would be a guess.
 */
export function mealIdeas(
  library: FoodLibraryItem[],
  caloriesLeft: number | null,
  proteinLeft: number | null,
  opts: { avoidChai?: boolean; n?: number } = {},
): MealIdea[] {
  if (caloriesLeft == null || caloriesLeft < 120) return [];
  const n = opts.n ?? 3;
  const fits = library.filter(
    (m) =>
      m.calories >= 60 &&
      m.calories <= caloriesLeft + 40 &&
      !(opts.avoidChai && /\bchai\b/i.test(m.name)),
  );
  const needProtein = proteinLeft != null && proteinLeft > 15;
  const score = (m: FoodLibraryItem) =>
    (needProtein ? (m.proteinG / m.calories) * 100 : 0) + (m.favourite ? 1.5 : 0) + Math.min(m.useCount, 10) * 0.15;
  return fits
    .sort((a, b) => score(b) - score(a) || a.calories - b.calories)
    .slice(0, n)
    .map((item) => ({
      item,
      why: `${item.calories} kcal · ${item.proteinG} g protein${
        needProtein && item.proteinG >= 25 ? ' · high protein' : ''
      }`,
    }));
}

/** Hours between two HH:MM times, crossing midnight when wake is earlier than bed. */
export function hoursBetween(bed: string, wake: string): number | null {
  const m = (t: string) => {
    const [h, mm] = t.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(mm) ? h * 60 + mm : NaN;
  };
  const a = m(bed);
  const b = m(wake);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  const mins = (b - a + 1440) % 1440;
  return mins === 0 ? null : Math.round((mins / 60) * 10) / 10;
}
