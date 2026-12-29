/** Is the body going where he wants it, and what to change. Lean, small waist, wide shoulders. */
export interface ShapeInput {
  weights: { date: string; kg: number }[];
  waists: { date: string; cm: number }[];
  shouldersCm: number | null;
  heightCm: number | null;
  bodyFatPct: number | null;
  /** Average steps, last 7 full days */
  steps: number | null;
  /** Share change of strength over a month, null when unknown */
  strengthChange: number | null;
  goalKg: number;
  today: string;
}
export interface ShapeAdvice {
  /** % of bodyweight a week, minus is losing */
  rate: number | null;
  waistChange: number | null;
  ratio: number | null;
  head: string;
  text: string;
  tone: 'good' | 'change' | 'wait';
}
export const RATIO_GOAL = 1.6;

const dayNo = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86_400_000;
function slope(p: { x: number; y: number }[]): number | null {
  if (p.length < 5 || p.at(-1)!.x - p[0].x < 10) return null;
  const mx = p.reduce((t, q) => t + q.x, 0) / p.length;
  const my = p.reduce((t, q) => t + q.y, 0) / p.length;
  const d = p.reduce((t, q) => t + (q.x - mx) ** 2, 0);
  return d ? p.reduce((t, q) => t + (q.x - mx) * (q.y - my), 0) / d : null;
}

/** Weeks from one weight to a lower one, losing 0.7% to 0.4% of bodyweight a week. */
export function weeksTo(from: number, to: number): [number, number] {
  const n = (r: number) => Math.ceil(Math.log(to / from) / Math.log(1 - r));
  return [n(0.007), n(0.004)];
}

export function shapeAdvice(i: ShapeInput): ShapeAdvice {
  const now = dayNo(i.today);
  const recent = i.weights.filter((w) => now - dayNo(w.date) <= 21).sort((a, b) => a.date.localeCompare(b.date)).map((w) => ({ x: dayNo(w.date), y: w.kg }));
  const s = slope(recent);
  const kg = recent.at(-1)?.y ?? null;
  const rate = s != null && kg ? Math.round(((s * 7) / kg) * 1000) / 10 : null;
  const w = [...i.waists].sort((a, b) => a.date.localeCompare(b.date));
  const last = w.at(-1);
  const old = last && [...w].reverse().find((x) => dayNo(last.date) - dayNo(x.date) >= 13);
  const waistChange = last && old ? Math.round((last.cm - old.cm) * 10) / 10 : null;
  const ratio = i.shouldersCm && last ? Math.round((i.shouldersCm / last.cm) * 100) / 100 : null;
  const base = { rate, waistChange, ratio };
  const weaker = i.strengthChange != null && i.strengthChange < -0.03;
  if (rate == null) return { ...base, tone: 'wait', head: 'Step on the scale most mornings', text: 'Two weeks of weigh-ins show whether fat is coming off at the right speed.' };
  if (kg! <= i.goalKg && rate > -0.25) return { ...base, tone: 'good', head: 'You are at your goal weight', text: 'Hold here and let the shoulders, back and chest grow. Eat about 200 kcal more on lifting days.' };
  if (rate < -1.1 || (rate < -0.7 && weaker)) return { ...base, tone: 'change', head: weaker ? 'Too fast, and your lifts are dropping' : 'A little too fast', text: 'Losing this quickly costs muscle. Eat about 200 to 250 kcal more, mostly carbs around training, and keep protein high.' };
  if (rate <= -0.4) return { ...base, tone: 'good', head: 'Right on track', text: `Losing ${Math.abs(rate)}% a week takes off fat and keeps muscle.${waistChange != null && waistChange < 0 ? ` Waist is down ${Math.abs(waistChange)} cm.` : ''} Change nothing.` };
  if (waistChange != null && waistChange <= -1) return { ...base, tone: 'good', head: 'Weight is slow, but your waist is shrinking', text: 'That is fat going and muscle coming. Keep going as you are.' };
  return {
    ...base, tone: 'change', head: rate > 0.1 ? 'Weight is going up' : 'Fat loss has slowed down',
    text: i.steps != null && i.steps < 9000 ? `Add about ${Math.ceil((10000 - i.steps) / 500) * 500} steps a day first. If nothing moves in two weeks, eat 200 kcal less.` : 'Steps are good, so eat about 200 kcal less a day, from rice, bread or oil, not protein.',
  };
}
