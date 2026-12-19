/**
 * Turns a short spoken or typed sentence into log actions, for preview before saving.
 * Nothing is saved from here: the sheet shows what was understood and the user confirms.
 * Anything not understood is listed back, never guessed.
 */
import type { FoodLibraryItem } from './types';

export type VoiceAction =
  | { kind: 'water'; ml: number }
  | { kind: 'weight'; kg: number }
  | { kind: 'steps'; steps: number }
  | { kind: 'cigarettes'; count: number }
  | { kind: 'meal'; item: FoodLibraryItem; portion: number };

export interface VoiceParse {
  actions: VoiceAction[];
  /** Pieces that could not be understood */
  unknown: string[];
}

const WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, couple: 2,
};

/** "1,000" → 1000, "1.5k" → 1500, "two" → 2 */
function num(raw: string): number | null {
  const t = raw.trim().toLowerCase().replace(/,(?=\d{3}\b)/g, '');
  if (t in WORDS) return WORDS[t];
  const k = /^(\d+(?:\.\d+)?)k$/.exec(t);
  if (k) return Number(k[1]) * 1000;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const N = String.raw`(\d[\d,]*(?:\.\d+)?k?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|couple)`;

/** Split "500 ml water and weight 95.8, then 8000 steps" into clauses. */
export function clauses(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/\s*(?:,(?!\d{3}\b)|;|\band then\b|\bthen\b|\band\b|\bplus\b|\balso\b|\.(?!\d))\s*/)
    .map((s) => s.replace(/^(log|add|had|i had|ate|i ate|drank|i drank|record|put)\s+/, '').trim())
    .filter(Boolean);
}

function parseClause(c: string, library: FoodLibraryItem[]): VoiceAction | null {
  let m: RegExpExecArray | null;

  // Weight: "weight is 95.8", "95.8 kg", "weighed 96 kilos"
  if ((m = new RegExp(String.raw`(?:weight|weighed|weigh)\D*?(\d{2,3}(?:\.\d+)?)`).exec(c)) || (m = /\b(\d{2,3}(?:\.\d+)?)\s*(?:kg|kgs|kilos?|kilograms?)\b/.exec(c))) {
    const kg = Number(m[1]);
    return kg >= 40 && kg <= 300 ? { kind: 'weight', kg } : null;
  }

  // Water: "500 ml water", "2 glasses of water", "1.5 litres"
  if (/\bwater\b|\bml\b|\blit(?:re|er)s?\b|\bglass(?:es)?\b|\bbottles?\b/.test(c) && !/\bsteps?\b/.test(c)) {
    if ((m = new RegExp(String.raw`${N}\s*(?:ml|millilit(?:re|er)s?)\b`).exec(c))) return water(num(m[1]));
    if ((m = new RegExp(String.raw`${N}\s*(?:l|lit(?:re|er)s?)\b`).exec(c))) return water(mul(num(m[1]), 1000));
    if ((m = new RegExp(String.raw`${N}\s*glass(?:es)?\b`).exec(c))) return water(mul(num(m[1]), 250));
    if ((m = new RegExp(String.raw`${N}\s*bottles?\b`).exec(c))) return water(mul(num(m[1]), 500));
    if (/\b(a\s+)?glass of water\b/.test(c) || /^water$/.test(c)) return water(250);
    return null;
  }

  // Steps: "8000 steps", "walked 6,500 steps"
  if ((m = new RegExp(String.raw`${N}\s*steps?\b`).exec(c))) {
    const n = num(m[1]);
    return n != null && n >= 0 && n <= 200000 ? { kind: 'steps', steps: Math.round(n) } : null;
  }

  // Cigarettes: "1 cigarette", "smoked two"
  if (/\bcig(?:arette)?s?\b|\bsmoked?\b|\bsmokes\b/.test(c)) {
    m = new RegExp(String.raw`${N}`).exec(c.replace(/\bsmoked?\b/, ''));
    const n = m ? num(m[1]) : 1;
    return n != null && n >= 1 && n <= 40 ? { kind: 'cigarettes', count: Math.round(n) } : null;
  }

  // Meals by library name, with an optional portion: "half chicken tikka", "2 rotis", "1.5 dal"
  let portion = 1;
  let rest = c;
  if ((m = new RegExp(String.raw`^${N}\s*(?:x|times|portions?|plates?|servings?|of)?\s+`).exec(c))) {
    const n = num(m[1]);
    if (n != null && n > 0 && n <= 4) {
      portion = n;
      rest = c.slice(m[0].length);
    }
  }
  const item = matchMeal(rest, library);
  if (item) return { kind: 'meal', item, portion: snapPortion(portion) };
  return null;
}

const water = (ml: number | null): VoiceAction | null => (ml != null && ml > 0 && ml <= 3000 ? { kind: 'water', ml: Math.round(ml) } : null);
const mul = (a: number | null, b: number) => (a == null ? null : a * b);
const snapPortion = (p: number) => [0.5, 1, 1.5, 2].reduce((best, x) => (Math.abs(x - p) < Math.abs(best - p) ? x : best), 1);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(\w{3,})s\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Best library item whose words are all in the phrase (or the phrase's words all in the name); longest name wins. */
export function matchMeal(phrase: string, library: FoodLibraryItem[]): FoodLibraryItem | null {
  const p = norm(phrase);
  if (p.length < 3) return null;
  const pw = new Set(p.split(' '));
  let best: { item: FoodLibraryItem; score: number } | null = null;
  for (const item of library) {
    const n = norm(item.name);
    const nw = n.split(' ').filter((w) => w.length > 1);
    if (!nw.length) continue;
    const allNameInPhrase = nw.every((w) => pw.has(w));
    const allPhraseInName = [...pw].every((w) => nw.includes(w));
    if (!allNameInPhrase && !allPhraseInName) continue;
    const score = (allNameInPhrase ? 100 : 50) + nw.length * 2 + (item.favourite ? 1 : 0) + Math.min(item.useCount ?? 0, 20) / 100;
    if (!best || score > best.score) best = { item, score };
  }
  return best?.item ?? null;
}

export function parseVoiceLog(text: string, library: FoodLibraryItem[]): VoiceParse {
  const actions: VoiceAction[] = [];
  const unknown: string[] = [];
  for (const c of clauses(text)) {
    const a = parseClause(c, library);
    if (a) actions.push(a);
    else unknown.push(c);
  }
  return { actions, unknown };
}

export function describeAction(a: VoiceAction): string {
  switch (a.kind) {
    case 'water':
      return `Water +${a.ml} ml`;
    case 'weight':
      return `Weight ${a.kg} kg`;
    case 'steps':
      return `Steps ${a.steps.toLocaleString('en-GB')} (replaces today’s total)`;
    case 'cigarettes':
      return `${a.count} cigarette${a.count === 1 ? '' : 's'}`;
    case 'meal':
      return `${a.portion === 1 ? '' : `${a.portion} × `}${a.item.name}`;
  }
}
