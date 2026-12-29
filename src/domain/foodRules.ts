/** Four rules that work on a messy day. One tap each, no food diary. Kept in settings, so backups carry them. */
export const FOOD_RULES = [
  { id: 'protein', title: 'Protein first', sub: 'Two palms, or a shake' },
  { id: 'carb', title: 'One fist of rice', sub: 'Or one roti, no seconds' },
  { id: 'drink', title: 'Nothing sweet to drink', sub: 'Water, diet, plain chai' },
  { id: 'grill', title: 'Grilled if ordered', sub: 'Or cooked at home' },
] as const;
export type FoodRuleId = (typeof FOOD_RULES)[number]['id'];

export function toggleRule(log: Record<string, string[]> | undefined, date: string, id: FoodRuleId): Record<string, string[]> {
  const day = log?.[date] ?? [];
  return { ...log, [date]: day.includes(id) ? day.filter((x) => x !== id) : [...day, id] };
}
