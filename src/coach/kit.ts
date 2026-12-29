/** What can be loaded, and roughly how strong a man of a given weight is before he has logged anything. */
import { LIBRARY, type LibExercise } from '../domain/exerciseLibrary';
import { isAssisted, lbToKg, unitOf } from '../domain/gym';
import { move3dFor } from '../move3d/names';
import { MOVES3D, type Move3DId, type Muscle } from '../move3d/poses';

export type Group = 'push' | 'shoulders' | 'pull' | 'arms' | 'triceps' | 'legs' | 'hinge' | 'core' | 'calves';
export type Kit = 'dumbbell' | 'barbell' | 'ez' | 'stack' | 'pounds' | 'body';

const byName = new Map(LIBRARY.map((e) => [e.name.toLowerCase(), e]));
export const libOf = (name: string): LibExercise | undefined => byName.get(name.trim().toLowerCase());

const GROUP: Partial<Record<Move3DId, Group>> = {
  flyUp: 'push', flyDown: 'push', shoulderMachine: 'shoulders', arnold: 'shoulders', cableFront: 'shoulders', tbarRow: 'pull', cableShrug: 'pull', highCurl: 'arms', barWrist: 'arms', barWristUp: 'arms',
  barPushdown: 'triceps', underPushdown: 'triceps', backExtension: 'hinge', lyingExtension: 'triceps', cableKick: 'triceps', benchDip: 'triceps', goodMorning: 'hinge', oneLegHinge: 'hinge', pullThrough: 'hinge', pressCalf: 'calves',
  benchPress: 'push', dumbbellPress: 'push', inclinePress: 'push', chestMachine: 'push', inclineBar: 'push', smithBench: 'push', smithIncline: 'push', declinePress: 'push', pushUp: 'push', dip: 'push', fly: 'push', pecDeck: 'push',
  overheadPress: 'shoulders', lateralRaise: 'shoulders', cableLateral: 'shoulders', frontRaise: 'shoulders', reverseFly: 'shoulders', facePull: 'shoulders', smithPress: 'shoulders', barPress: 'shoulders',
  pulldown: 'pull', pullUp: 'pull', row: 'pull', chestRow: 'pull', bentRow: 'pull', straightArm: 'pull', shrug: 'pull', barShrug: 'pull', smithShrug: 'pull', rowOne: 'pull', closePulldown: 'pull', underPulldown: 'pull', assistPullUp: 'pull',
  curl: 'arms', barbellCurl: 'arms', inclineCurl: 'arms', hammerCurl: 'arms', cableCurl: 'arms', preacher: 'arms', preacherDb: 'arms', curlMachine: 'arms', bayesian: 'arms',
  pushdown: 'triceps', overheadExtension: 'triceps', skullCrusher: 'triceps', assistDip: 'triceps',
  squat: 'legs', lunge: 'legs', legPress: 'legs', legExtension: 'legs', hinge: 'hinge', legCurl: 'hinge', hipThrust: 'hinge', calfRaise: 'calves', smithCalf: 'calves', smithSquat: 'legs', seatedLegPress: 'legs', splitSquat: 'legs',
  kneeRaise: 'core', crunch: 'core', floorCrunch: 'core', legRaise: 'core', twist: 'core', plank: 'core', declineCrunch: 'core', hangingLegs: 'core',
  wristCurl: 'arms', wristUp: 'arms', tricepsKick: 'triceps', pullover: 'pull', invertedRow: 'pull', pullApart: 'shoulders', rotateOut: 'shoulders', wallPush: 'push',
  hipOut: 'legs', hipIn: 'legs', gluteKick: 'hinge', bridge: 'hinge', seatedCalf: 'calves', hackSquat: 'legs', gobletSquat: 'legs', airSquat: 'legs', cossack: 'legs', stepUp: 'legs', carry: 'pull',
};

/** One-rep strength as a share of bodyweight for someone with a few months of training. Dumbbells: each hand. */
const SHARE: Partial<Record<Move3DId, number>> = {
  flyUp: 0.17, flyDown: 0.22, shoulderMachine: 0.5, arnold: 0.19, cableFront: 0.24, tbarRow: 0.62, cableShrug: 0.8, highCurl: 0.15, barWrist: 0.24, barWristUp: 0.16, barPushdown: 0.42, underPushdown: 0.3, backExtension: 0.12, lyingExtension: 0.12, cableKick: 0.1, goodMorning: 0.45, oneLegHinge: 0.22, pullThrough: 0.5, pressCalf: 1.6,
  inclineBar: 0.64, smithBench: 0.8, smithIncline: 0.66, declinePress: 0.8, smithPress: 0.52, barPress: 0.5, barShrug: 1.1, smithShrug: 1.1, rowOne: 0.4, closePulldown: 0.8, underPulldown: 0.78, preacher: 0.36, preacherDb: 0.14, curlMachine: 0.42, bayesian: 0.17, smithCalf: 1.0, smithSquat: 1.0, seatedLegPress: 1.5, splitSquat: 0.24,
  benchPress: 0.78, dumbbellPress: 0.3, inclinePress: 0.26, chestMachine: 0.72, dip: 1.1, fly: 0.2, pecDeck: 0.6,
  overheadPress: 0.21, lateralRaise: 0.115, cableLateral: 0.095, frontRaise: 0.12, reverseFly: 0.105, facePull: 0.36,
  pulldown: 0.78, pullUp: 1.0, row: 0.78, chestRow: 0.7, bentRow: 0.68, straightArm: 0.36, shrug: 0.42,
  curl: 0.165, barbellCurl: 0.4, inclineCurl: 0.14, hammerCurl: 0.185, cableCurl: 0.38, pushdown: 0.4, overheadExtension: 0.3, skullCrusher: 0.34,
  squat: 1.0, lunge: 0.26, legPress: 2.1, legExtension: 0.68, hinge: 1.05, legCurl: 0.55, hipThrust: 1.35, calfRaise: 1.0, crunch: 0.6, twist: 0.25,
  wristCurl: 0.13, wristUp: 0.09, tricepsKick: 0.1, pullover: 0.3, pullApart: 0.1, rotateOut: 0.07, hipOut: 0.6, hipIn: 0.6, gluteKick: 0.3, seatedCalf: 0.7, hackSquat: 1.25,
  gobletSquat: 0.4, stepUp: 0.22, carry: 0.45, pallof: 0.18, crunchMachine: 0.6, sideBend: 0.3, russianTwist: 0.12,
};
/** Where the kit differs from the picture's usual one. */
const BY_ID: Record<string, number> = {
  'incline-bb': 0.64, 'smith-incline': 0.66, 'machine-incline': 0.6, 'smith-bench': 0.8, 'pec-deck': 0.6, 'db-fly': 0.17, 'incline-db-fly': 0.16,
  ohp: 0.5, 'machine-shoulder-press': 0.5, 'smith-shoulder-press': 0.52, 'machine-lateral': 0.36, 'reverse-pec-deck': 0.42, 'cable-rear-fly': 0.1,
  'db-row': 0.34, 'incline-db-row': 0.28, 'tbar-row': 0.62, 'preacher-curl': 0.36, 'db-preacher': 0.14, 'machine-curl': 0.42, 'rope-hammer-curl': 0.38,
  'close-grip-bench': 0.68, 'machine-dip': 0.85, 'db-overhead-ext': 0.27, 'db-lying-ext': 0.12, 'machine-ext': 0.5,
  'goblet-squat': 0.45, 'db-squat': 0.32, 'hack-squat': 1.25, 'smith-squat': 1.0, 'front-squat': 0.8, 'walking-lunge': 0.2, bss: 0.24, 'db-rdl': 0.36, 'sl-rdl': 0.22,
  'bb-rev-wrist-curl': 0.16, 'bb-wrist-curl': 0.24, 'seated-calf': 0.7, 'leg-press-calf': 1.6, 'db-calf': 0.35, 'machine-crunch': 0.6, 'db-pullover': 0.3, 'bb-shrug': 1.1, hyperextension: 0.25,
};

export interface Lift {
  key: string;
  move: Move3DId | null;
  group: Group;
  kit: Kit;
  /** Starting guess, share of bodyweight, one rep */
  share: number;
  /** Share of his own weight he lifts as well (pull-ups, dips) */
  own: number;
  /** The stack helps him: less weight is harder */
  assist: boolean;
  /** Seconds, not reps */
  timed: boolean;
}

export function liftOf(name: string): Lift {
  const e = libOf(name);
  const move = move3dFor(name);
  const n = name.toLowerCase();
  const own = isAssisted(n) ? 0 : /pull.?up|chin.?up/.test(n) ? 0.95 : /dip/.test(n) && !/machine|bench/.test(n) ? 0.95 : 0;
  const plain: Kit = own
    ? 'body'
    : e
      ? e.equip === 'dumbbell' || e.equip === 'kettlebell' ? 'dumbbell' : e.equip === 'barbell' || e.equip === 'smith' ? (/ez|curl|skull/.test(n) ? 'ez' : 'barbell') : e.equip === 'bodyweight' || e.equip === 'band' ? 'body' : 'stack'
      : /dumbbell|\bdb\b|lateral|hammer curl/.test(n) && !/cable|machine/.test(n) ? 'dumbbell' : /ez|skull|preacher/.test(n) ? 'ez' : /barbell|smith|squat|deadlift|bench/.test(n) ? 'barbell' : /push.?up|plank|hang|crunch|raise|bug/.test(n) && !/cable|machine|calf|lateral|front|rear/.test(n) ? 'body' : 'stack';
  const kit: Kit = plain === 'stack' && unitOf(name) === 'lb' ? 'pounds' : plain;
  let share = (e && BY_ID[e.id]) || (move && SHARE[move]) || 0.4;
  // Names outside the library: "Smith flat bench press" is a bar, the picture for incline is dumbbells.
  if (!e && kit === 'barbell' && move === 'inclinePress') share = 0.66;
  if (!e && kit !== 'dumbbell' && move === 'overheadPress') share = 0.5;
  if (!e && kit === 'dumbbell' && move === 'bentRow') share = 0.34;
  return { key: n.trim(), move, group: (move && GROUP[move]) || 'core', kit, share, own, assist: isAssisted(n), timed: move === 'plank' || /plank|hold/.test(n) };
}

const range = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => Math.round((from + i * by) * 100) / 100);
/** JKSC: small dumbbells in 1 kg steps, then 2.5 kg steps to 50. The EZ bar takes plates. Machines are in pounds. */
const RACK: Record<Kit, number[]> = {
  dumbbell: [...new Set([...range(1, 10, 1), ...range(2.5, 50, 2.5)])].sort((a, b) => a - b),
  barbell: range(20, 300, 2.5),
  ez: range(10, 100, 2.5),
  stack: range(2.5, 400, 2.5),
  // Stacks go up in pounds, with a dial for the small steps in between.
  pounds: range(5, 600, 5).map(lbToKg),
  body: range(0, 80, 2.5),
};
/** The nearest weight he can really load. `up` false never goes over. */
export function loadable(kg: number, kit: Kit, up = true): number {
  const r = RACK[kit];
  let best = r[0];
  for (const w of r) {
    if (w > kg && !up) break;
    if (Math.abs(w - kg) <= Math.abs(best - kg)) best = w;
  }
  return best;
}
export function step(kg: number, kit: Kit, dir: 1 | -1): number {
  const r = RACK[kit];
  return dir > 0 ? (r.find((w) => w > kg + 1e-6) ?? kg) : ([...r].reverse().find((w) => w < kg - 1e-6) ?? kg);
}

/** Muscles an exercise works, 0–1, from the 3D movement. */
export function musclesOf(name: string): Partial<Record<Muscle, number>> {
  const e = libOf(name);
  const id = move3dFor(name);
  const on: Partial<Record<Muscle, number>> = { ...(id ? MOVES3D[id].on : {}) };
  if (e?.primary === 'abs' && e.facets.obliques) on.obliques = Math.max(on.obliques ?? 0, 0.8);
  return on;
}
