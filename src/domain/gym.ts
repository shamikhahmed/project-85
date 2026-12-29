/**
 * What his gym has: Jahangir Khan Sports Club (JKSC), Kashmir Road, Karachi. Read from the club's own
 * gym tour video (23 Dec 2026) and gym photos (5 Dec 2026), checked by him on 29 Dec 2026, and what his own Hevy log shows he used. Nothing outside this list is ever suggested.
 * He can correct any line on the My gym page; his answer always wins.
 */
import { LIBRARY, type LibExercise } from './exerciseLibrary';

/** seen: clearly in the pictures. check: probably that machine, he should confirm. no: not in any picture. */
export type Proof = 'seen' | 'check' | 'no';
export interface GymItem {
  id: string;
  name: string;
  sub: string;
  proof: Proof;
  area: 'Free weights' | 'Cables' | 'Machines' | 'Legs' | 'Body weight and core';
}
const g = (id: string, name: string, sub: string, proof: Proof, area: GymItem['area']): GymItem => ({ id, name, sub, proof, area });
export const GYM_ITEMS: GymItem[] = [
  g('dumbbells', 'Dumbbells', '2.5 to 50 kg in 2.5 kg steps, small ones below', 'seen', 'Free weights'),
  g('bars', 'Bars, racks and benches', 'Squat racks, flat bench, adjustable benches, plates', 'seen', 'Free weights'),
  g('fixedBars', 'Fixed bars', 'Straight and EZ, 10 to 50 kg, and an EZ bar that takes plates', 'seen', 'Free weights'),
  g('decline', 'Decline bench', 'With leg rollers and a bar', 'seen', 'Free weights'),
  g('smith', 'Smith machine', 'The bar on rails', 'seen', 'Free weights'),
  g('preacher', 'Preacher bench for a bar', 'The curl machine is separate', 'no', 'Free weights'),
  g('tbar', 'T-bar row', 'Foot plates and a loaded arm, by the dumbbells', 'seen', 'Free weights'),
  g('kettlebell', 'Kettlebells', '', 'no', 'Free weights'),
  g('bands', 'Bands', '', 'no', 'Free weights'),

  g('cables', 'Cable station', 'Two pulley columns, lat pulldown, low rows, rope and bars', 'seen', 'Cables'),

  g('chestM', 'Chest press machine', '', 'seen', 'Machines'),
  g('shoulderM', 'Shoulder press machine', '', 'seen', 'Machines'),
  g('pecdeck', 'Pec deck', 'Turn round for rear shoulders', 'seen', 'Machines'),
  g('curlM', 'Curl machine with pad', 'The "no gymtimidation" one', 'seen', 'Machines'),
  g('assist', 'Assisted pull-up and dip', 'The tall tower at the back wall', 'seen', 'Machines'),
  g('rowM', 'Row machine', 'With a chest pad. In your Hevy log on 29 December', 'check', 'Machines'),
  g('inclineM', 'Incline press machine', '', 'no', 'Machines'),
  g('lateralM', 'Lateral raise machine', '', 'no', 'Machines'),
  g('tricepsM', 'Triceps machine', '', 'no', 'Machines'),
  g('shrugM', 'Shrug machine', '', 'no', 'Machines'),

  g('legPress', 'Leg press', 'The 45 degree one and the seated one', 'seen', 'Legs'),
  g('hipM', 'Hip machines', 'Knees out and knees in', 'seen', 'Legs'),
  g('legExt', 'Leg extension', 'By the blue floor', 'seen', 'Legs'),
  g('legCurl', 'Seated leg curl', 'Next to the leg extension', 'seen', 'Legs'),
  g('lyingCurl', 'Lying leg curl', '', 'no', 'Legs'),
  g('hack', 'Hack squat', '', 'no', 'Legs'),
  g('calfM', 'Standing calf machine', '', 'no', 'Legs'),
  g('seatedCalfM', 'Seated calf machine', '', 'no', 'Legs'),
  g('gluteM', 'Glute kickback machine', '', 'no', 'Legs'),
  g('hipThrustM', 'Hip thrust machine', '', 'no', 'Legs'),

  g('pullupBar', 'Pull-up bars', 'On the cable station', 'seen', 'Body weight and core'),
  g('tower', "Captain's chair", 'For knee raises and dips', 'seen', 'Body weight and core'),
  g('ball', 'Gym and medicine balls', '', 'seen', 'Body weight and core'),
  g('crunchM', 'Crunch machine', '', 'no', 'Body weight and core'),
  g('backExt', 'Back extension bench', 'In your Hevy log on 29 December', 'seen', 'Body weight and core'),
  g('abWheel', 'Ab wheel', '', 'no', 'Body weight and core'),
  g('ghd', 'Nordic or glute-ham bench', '', 'no', 'Body weight and core'),
  g('odd', 'Wrist roller, towel or straps', '', 'no', 'Body weight and core'),
];
/** On these the stack takes weight off him, so more weight is easier. */
export const isAssisted = (name: string): boolean => /assisted? (pull|chin|dip)/i.test(name);

const DEFAULT = new Map(GYM_ITEMS.map((i) => [i.id, i.proof !== 'no']));

let mine: Record<string, boolean> = {};
/** His own corrections, from settings. */
export const setGym = (x: Record<string, boolean> | undefined): void => {
  mine = x ?? {};
};
export const hasKit = (id: string): boolean => mine[id] ?? DEFAULT.get(id) ?? true;

/** First match wins. Null: only a floor, a bench or his own body. */
const NEED: [RegExp, string | null][] = [
  [/\bband(ed)?\b|clam/, 'bands'],
  [/kettlebell/, 'kettlebell'],
  [/landmine|t-bar row/, 'tbar'],
  [/ab wheel/, 'abWheel'],
  [/wrist roller|towel|trx/, 'odd'],
  [/nordic|glute-ham/, 'ghd'],
  [/stability ball/, 'ball'],
  [/hack squat/, 'hack'],
  [/smith/, 'smith'],
  [/lateral raise machine|machine lateral/, 'lateralM'],
  [/incline.*machine|machine.*incline|incline pec deck/, 'inclineM'],
  [/chest press machine|machine chest press/, 'chestM'],
  [/shoulder press machine|machine shoulder press/, 'shoulderM'],
  [/pec deck|rear delt fly machine|fly machine/, 'pecdeck'],
  [/pull-up or assisted/, 'pullupBar'],
  [/assisted (pull|chin|dip)/, 'assist'],
  [/machine row|row machine/, 'rowM'],
  [/triceps extension machine|machine triceps|machine dip/, 'tricepsM'],
  [/machine curl/, 'curlM'],
  [/preacher/, 'preacher'],
  [/crunch machine|machine crunch/, 'crunchM'],
  [/machine shrug/, 'shrugM'],
  [/leg press/, 'legPress'],
  [/calf press/, 'legPress'],
  [/leg extension/, 'legExt'],
  [/lying leg curl/, 'lyingCurl'],
  [/leg curl/, 'legCurl'],
  [/hip thrust machine/, 'hipThrustM'],
  [/glute kickback machine/, 'gluteM'],
  [/hip (ab|ad)duct(or|ion) machine/, 'hipM'],
  [/dumbbell|\bdb\b/, 'dumbbells'],
  [/standing calf raise/, 'calfM'],
  [/seated calf raise/, 'seatedCalfM'],
  [/back extension/, 'backExt'],
  [/captain|chest dip|triceps dip/, 'tower'],
  [/hanging|pull-up|chin-up|dead hang/, 'pullupBar'],
  [/decline (crunch|barbell|bench)/, 'decline'],
  [/cable|pulldown|pushdown|face pull|rope|woodchop|pallof/, 'cables'],
];
export function kitFor(name: string): string | null {
  const n = name.toLowerCase();
  return NEED.find(([re]) => re.test(n))?.[1] ?? null;
}
/** Can he do this at his gym? */
export function atGym(name: string): boolean {
  const k = kitFor(name);
  return k == null || hasKit(k);
}
export const gymLibrary = (): LibExercise[] => LIBRARY.filter((e) => atGym(e.name));

/** Same muscle and same job, for the moves in ready-made workouts that need kit his gym does not have. */
const INSTEAD: [RegExp, string[]][] = [
  [/band pull-apart/i, ['Cable reverse fly', 'Incline rear delt fly']],
  [/band external rotation/i, ['Cable external rotation']],
  [/band face pull/i, ['Face pull']],
  [/lateral raise machine/i, ['Dumbbell lateral raise']],
  [/standing calf|seated calf/i, ['Leg press calf raise', 'Smith machine calf raise', 'Single-leg dumbbell calf raise']],
  [/row machine|machine row|t-bar/i, ['Seated cable row', 'Chest-supported dumbbell row']],
  [/incline.*machine/i, ['Incline dumbbell press']],
  [/hack squat/i, ['Smith machine squat', 'Goblet squat']],
  [/lying leg curl/i, ['Seated leg curl', 'Dumbbell Romanian deadlift']],
  [/back extension/i, ['Cable pull-through']],
  [/leg extension/i, ['Bulgarian split squat']],
  [/leg curl/i, ['Dumbbell Romanian deadlift']],
];
/** The name itself when his gym has it, otherwise the first stand-in that it has. */
export function forGym(name: string, alts: string[] = []): string {
  if (atGym(name)) return name;
  const own = INSTEAD.find(([re]) => re.test(name))?.[1] ?? [];
  return [...alts, ...own].find(atGym) ?? name;
}

/** At JKSC every weight stack is numbered in pounds; bars, plates and dumbbells are in kilos (Shamikh, 29 Dec 2026). */
const POUNDS = new Set(['cables', 'chestM', 'shoulderM', 'pecdeck', 'assist', 'legExt', 'legCurl', 'lyingCurl', 'hipM', 'rowM', 'inclineM', 'lateralM', 'tricepsM', 'shrugM', 'crunchM', 'gluteM', 'calfM']);
const LB = 2.20462;
export type Unit = 'kg' | 'lb';
export function unitOf(name: string): Unit {
  const k = kitFor(name) ?? '';
  return POUNDS.has(k) || (k === 'curlM' && /machine/i.test(name)) ? 'lb' : 'kg';
}
/** Everything is stored in kg. These two turn it into the number printed on the kit, and back, without drifting. */
export const toUnit = (name: string, kg: number): number => (unitOf(name) === 'lb' ? Math.round(kg * LB * 2) / 2 : Math.round(kg * 100) / 100);
export const fromUnit = (name: string, n: number): number => (unitOf(name) === 'lb' ? Math.round((n / LB) * 1000) / 1000 : n);
export const lbToKg = (lb: number): number => Math.round((lb / LB) * 1000) / 1000;
/** "145 lb" or "30 kg" */
export const loadText = (name: string, kg: number): string => `${toUnit(name, kg)} ${unitOf(name)}`;
