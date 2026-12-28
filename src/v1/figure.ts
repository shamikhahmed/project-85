/**
 * Our own exercise figures: a small jointed body, two poses per movement, and the limbs worked out
 * from where the hand and foot are. Nothing is downloaded, so they work with no signal.
 * Side view faces right. Drawing box 200 × 200, floor at 186.
 */
export type P = [number, number];
export type Worked = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'traps';

interface Pose {
  hip: P;
  shoulder: P;
  hand: P;
  foot: P;
  /** Head direction when it does not follow the back */
  head?: P;
}
export interface Move {
  view: 'side' | 'front';
  a: Pose;
  b: Pose;
  /** Which way the elbow points: down (default), up, back */
  elbow?: 'down' | 'up' | 'back' | 'front';
  knee?: 'front' | 'up';
  works: Worked;
  gear?: 'dumbbell' | 'barbell' | 'backbar' | 'handle' | 'racket' | 'none';
  /** Cable pulley */
  pulley?: P;
  /** A plate that moves with the feet */
  sled?: boolean;
  /** Bench, seat, bar: straight lines */
  frame?: [P, P][];
}

const ARM = 28;
const LEG = 39;
const stand = { hip: [98, 106] as P, shoulder: [98, 54] as P, foot: [98, 182] as P };
const sit = { hip: [96, 128] as P, shoulder: [94, 76] as P, foot: [134, 182] as P };
const SEAT: [P, P][] = [[[76, 141], [116, 141]], [[96, 141], [96, 186]]];
const FLAT: [P, P][] = [[[40, 145], [132, 145]], [[56, 145], [56, 186]], [[120, 145], [120, 186]]];

export const MOVES = {
  benchPress: { view: 'side', works: 'chest', gear: 'barbell', frame: FLAT, a: { hip: [120, 130], shoulder: [70, 130], hand: [84, 108], foot: [152, 182] }, b: { hip: [120, 130], shoulder: [70, 130], hand: [74, 75], foot: [152, 182] } },
  inclinePress: { view: 'side', works: 'chest', gear: 'dumbbell', frame: [[[54, 86], [100, 152]], [[96, 152], [150, 152]], [[106, 152], [106, 186]], [[142, 152], [142, 186]]], a: { hip: [112, 138], shoulder: [80, 97], hand: [104, 86], foot: [162, 182] }, b: { hip: [112, 138], shoulder: [80, 97], hand: [96, 44], foot: [162, 182] } },
  pushUp: { view: 'side', works: 'chest', gear: 'none', a: { hip: [112, 134], shoulder: [62, 120], hand: [64, 178], foot: [184, 168] }, b: { hip: [112, 151], shoulder: [62, 141], hand: [64, 178], foot: [184, 168] }, elbow: 'front' },
  overheadPress: { view: 'side', works: 'shoulders', gear: 'dumbbell', frame: SEAT, a: { ...sit, hand: [112, 72] }, b: { ...sit, hand: [98, 21] } },
  pulldown: { view: 'side', works: 'back', gear: 'handle', pulley: [116, 4], frame: SEAT, a: { ...sit, hand: [112, 24] }, b: { ...sit, shoulder: [90, 77], hand: [110, 74] } },
  pullUp: { view: 'side', works: 'back', gear: 'none', frame: [[[78, 14], [128, 14]]], a: { hip: [96, 122], shoulder: [98, 70], hand: [102, 14], foot: [84, 192] }, b: { hip: [92, 90], shoulder: [96, 38], hand: [102, 14], foot: [76, 160] } },
  row: { view: 'side', works: 'back', gear: 'handle', pulley: [196, 112], frame: [[[62, 154], [108, 154]], [[84, 154], [84, 186]]], a: { hip: [84, 141], shoulder: [92, 90], hand: [146, 104], foot: [150, 168] }, b: { hip: [84, 141], shoulder: [80, 89], hand: [102, 112], foot: [150, 168] }, elbow: 'back', knee: 'up' },
  bentRow: { view: 'side', works: 'back', gear: 'dumbbell', a: { hip: [82, 112], shoulder: [126, 84], hand: [126, 138], foot: [98, 182] }, b: { hip: [82, 112], shoulder: [126, 84], hand: [112, 108], foot: [98, 182] }, elbow: 'back' },
  straightArm: { view: 'side', works: 'back', gear: 'handle', pulley: [176, 6], a: { ...stand, shoulder: [104, 55], hand: [152, 32] }, b: { ...stand, shoulder: [102, 54], hand: [116, 107] } },
  facePull: { view: 'side', works: 'shoulders', gear: 'handle', pulley: [196, 46], a: { ...stand, hand: [152, 52] }, b: { ...stand, shoulder: [94, 54], hand: [114, 48] }, elbow: 'down' },
  curl: { view: 'side', works: 'biceps', gear: 'dumbbell', a: { ...stand, hand: [106, 108] }, b: { ...stand, hand: [117, 63] }, elbow: 'back' },
  pushdown: { view: 'side', works: 'triceps', gear: 'handle', pulley: [128, 4], a: { ...stand, hand: [120, 70] }, b: { ...stand, hand: [106, 108] }, elbow: 'back' },
  overheadExtension: { view: 'side', works: 'triceps', gear: 'dumbbell', frame: SEAT, a: { ...sit, hand: [74, 64] }, b: { ...sit, hand: [100, 21] }, elbow: 'up' },
  squat: { view: 'side', works: 'quads', gear: 'backbar', a: { ...stand, hand: [110, 58] }, b: { hip: [72, 146], shoulder: [100, 102], foot: [98, 182], hand: [112, 106] } },
  hinge: { view: 'side', works: 'hamstrings', gear: 'barbell', a: { ...stand, hand: [106, 109] }, b: { hip: [78, 110], shoulder: [122, 83], hand: [112, 137], foot: [98, 182] } },
  hipThrust: { view: 'side', works: 'glutes', gear: 'none', frame: [[[34, 136], [74, 136]], [[40, 136], [40, 186]], [[70, 136], [70, 186]]], a: { hip: [98, 154], shoulder: [58, 122], hand: [96, 140], foot: [144, 182] }, b: { hip: [108, 124], shoulder: [57, 120], hand: [100, 112], foot: [144, 182] }, knee: 'up' },
  lunge: { view: 'side', works: 'quads', gear: 'dumbbell', a: { ...stand, foot: [116, 182], hand: [100, 109] }, b: { hip: [94, 138], shoulder: [94, 86], foot: [126, 182], hand: [96, 141] } },
  legPress: { view: 'side', works: 'quads', gear: 'none', frame: [[[34, 100], [76, 162]], [[70, 162], [104, 162]]], sled: true, a: { hip: [86, 148], shoulder: [54, 107], hand: [92, 148], foot: [136, 112] }, b: { hip: [86, 148], shoulder: [54, 107], hand: [92, 148], foot: [158, 108] }, knee: 'up' },
  legExtension: { view: 'side', works: 'quads', gear: 'none', frame: SEAT, a: { ...sit, hip: [86, 128], shoulder: [76, 77], hand: [92, 130], foot: [128, 166] }, b: { ...sit, hip: [86, 128], shoulder: [76, 77], hand: [92, 130], foot: [162, 118] }, knee: 'up' },
  legCurl: { view: 'side', works: 'hamstrings', gear: 'none', frame: SEAT, a: { ...sit, hip: [86, 128], shoulder: [76, 77], hand: [92, 130], foot: [162, 128] }, b: { ...sit, hip: [86, 128], shoulder: [76, 77], hand: [92, 130], foot: [112, 164] }, knee: 'up' },
  calfRaise: { view: 'side', works: 'calves', gear: 'none', a: { ...stand, hand: [104, 108] }, b: { hip: [98, 95], shoulder: [98, 43], foot: [98, 171], hand: [104, 97] } },
  shrug: { view: 'side', works: 'traps', gear: 'dumbbell', a: { ...stand, hand: [102, 109] }, b: { ...stand, shoulder: [98, 46], head: [98, 31], hand: [102, 101] } },
  kneeRaise: { view: 'side', works: 'abs', gear: 'none', frame: [[[78, 10], [126, 10]]], a: { hip: [98, 114], shoulder: [100, 62], hand: [102, 10], foot: [96, 190] }, b: { hip: [100, 113], shoulder: [98, 62], hand: [102, 10], foot: [130, 126] }, knee: 'front' },
  crunch: { view: 'side', works: 'abs', gear: 'handle', pulley: [128, 4], a: { hip: [84, 142], shoulder: [100, 93], hand: [118, 78], foot: [58, 180] }, b: { hip: [84, 142], shoulder: [120, 116], hand: [134, 106], foot: [58, 180] }, knee: 'front' },
  plank: { view: 'side', works: 'abs', gear: 'none', a: { hip: [112, 143], shoulder: [62, 134], hand: [86, 172], foot: [184, 166] }, b: { hip: [112, 140], shoulder: [62, 133], hand: [86, 172], foot: [184, 166] } },
  walk: { view: 'side', works: 'calves', gear: 'none', a: { ...stand, foot: [122, 181], hand: [82, 105] }, b: { ...stand, foot: [78, 181], hand: [116, 104] }, elbow: 'back' },
  squash: { view: 'side', works: 'shoulders', gear: 'racket', a: { hip: [84, 122], shoulder: [92, 72], hand: [60, 50], foot: [128, 182] }, b: { hip: [96, 126], shoulder: [110, 77], hand: [160, 98], foot: [136, 182] }, elbow: 'back' },
  lateralRaise: { view: 'front', works: 'shoulders', gear: 'dumbbell', a: { ...stand, hip: [100, 106], shoulder: [100, 54], hand: [126, 108] }, b: { ...stand, hip: [100, 106], shoulder: [100, 54], hand: [170, 58] }, elbow: 'front' },
  fly: { view: 'front', works: 'chest', gear: 'handle', a: { ...stand, hip: [100, 106], shoulder: [100, 54], hand: [170, 64] }, b: { ...stand, hip: [100, 106], shoulder: [100, 54], hand: [106, 84] }, elbow: 'front' },
  reverseFly: { view: 'front', works: 'shoulders', gear: 'handle', a: { ...stand, hip: [100, 106], shoulder: [100, 54], hand: [108, 80] }, b: { ...stand, hip: [100, 106], shoulder: [100, 54], hand: [170, 60] }, elbow: 'front' },
} satisfies Record<string, Move>;

export type MoveId = keyof typeof MOVES;

/** Name → movement. First match wins, so the specific ones come first. */
const RULES: [RegExp, MoveId][] = [
  [/squash|ghosting|drives|volley|serve/, 'squash'],
  [/walk|treadmill|march/, 'walk'],
 
  [/calf|calves/, 'calfRaise'],
  [/leg extension|sissy/, 'legExtension'],
  [/leg curl|nordic|ham(string)? curl/, 'legCurl'],
  [/hip thrust|glute bridge|bridge/, 'hipThrust'],
  [/romanian|deadlift|good morning|pull.?through|back extension|hyperextension|swing/, 'hinge'],
  [/lunge|split squat|step.?up/, 'lunge'],
  [/squat/, 'squat'],
  [/face pull/, 'facePull'],
  [/rear delt|reverse (fly|pec)|pull.?apart/, 'reverseFly'],
  [/lateral raise|side raise/, 'lateralRaise'],
  [/shoulder press|overhead press|military|arnold/, 'overheadPress'],
  [/fly|crossover|pec deck/, 'fly'],
  [/overhead.*(tricep|extension)|french press|skull/, 'overheadExtension'],
  [/push.?down|tricep.*(extension|kickback)/, 'pushdown'],
  [/straight.?arm|pullover/, 'straightArm'],
  [/pull.?up|chin.?up/, 'pullUp'],
  [/pulldown/, 'pulldown'],
  [/(bent|dumbbell|barbell|one.?arm|kroc|pendlay|t.?bar).*row/, 'bentRow'],
  [/row/, 'row'],
  [/curl/, 'curl'],
  [/shrug/, 'shrug'],
  [/incline.*(press|bench|push)|smith incline|low.?to.?high/, 'inclinePress'],
  [/push.?up|dip/, 'pushUp'],
  [/bench|chest press|floor press|press/, 'benchPress'],
  [/plank|dead bug|hollow/, 'plank'],
  [/knee raise|leg raise/, 'kneeRaise'],
  [/crunch|sit.?up|rollout|woodchop/, 'crunch'],
];

export function moveFor(name: string): MoveId | null {
  const n = name.toLowerCase();
  // "Leg press calf raise" is a calf raise; "wrist curl" and friends are not arm curls.
  if (/wrist|finger|neck/.test(n)) return null;
  return RULES.find(([re]) => re.test(n))?.[1] ?? null;
}

const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Middle joint of a two-part limb with fixed lengths. */
export function joint(from: P, to: P, len: number, pick: (p: P, q: P) => P): P {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const d = Math.max(0.001, Math.hypot(dx, dy));
  const h = Math.sqrt(Math.max(0, len * len - (d / 2) ** 2));
  const mx = from[0] + dx / 2;
  const my = from[1] + dy / 2;
  return pick([mx - (dy / d) * h, my + (dx / d) * h], [mx + (dy / d) * h, my - (dx / d) * h]);
}

const PICK = {
  down: (p: P, q: P) => (p[1] >= q[1] ? p : q),
  up: (p: P, q: P) => (p[1] < q[1] ? p : q),
  back: (p: P, q: P) => (p[0] <= q[0] ? p : q),
  front: (p: P, q: P) => (p[0] >= q[0] ? p : q),
};

export interface Drawn {
  hip: P;
  shoulder: P;
  head: P;
  elbow: P;
  hand: P;
  knee: P;
  foot: P;
}

/** The body at a moment: k = 0 start, 1 finish. */
export function pose(m: Move, k: number): Drawn {
  const hip = mix(m.a.hip, m.b.hip, k);
  const shoulder = mix(m.a.shoulder, m.b.shoulder, k);
  const root = (s: P): P => (m.view === 'front' ? [s[0] + 17, s[1] + 3] : s);
  const sa = root(m.a.shoulder);
  const sb = root(m.b.shoulder);
  const from = root(shoulder);
  let hand = mix(m.a.hand, m.b.hand, k);
  // The hand travels round the shoulder, not through it.
  const ra = Math.hypot(m.a.hand[0] - sa[0], m.a.hand[1] - sa[1]);
  const rb = Math.hypot(m.b.hand[0] - sb[0], m.b.hand[1] - sb[1]);
  const at = Math.atan2(m.a.hand[1] - sa[1], m.a.hand[0] - sa[0]);
  const bt = Math.atan2(m.b.hand[1] - sb[1], m.b.hand[0] - sb[0]);
  let turn = bt - at;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  if (Math.abs(turn) > 0.5) {
    const r = Math.min(ARM * 2 - 0.5, ra + (rb - ra) * k);
    const t = at + turn * k;
    hand = [from[0] + Math.cos(t) * r, from[1] + Math.sin(t) * r];
  }
  const reach = Math.hypot(hand[0] - from[0], hand[1] - from[1]);
  if (reach > ARM * 2) hand = mix(from, hand, (ARM * 2 - 0.2) / reach);
  const foot = mix(m.a.foot, m.b.foot, k);
  const up: P = [(shoulder[0] - hip[0]) / 52, (shoulder[1] - hip[1]) / 52];
  const head: P = m.a.head && m.b.head ? mix(m.a.head, m.b.head, k) : [shoulder[0] + up[0] * 22 + (m.view === 'side' ? 2 : 0), shoulder[1] + up[1] * 22];
  return {
    hip,
    shoulder,
    head,
    hand,
    foot,
    elbow: joint(from, hand, ARM, PICK[m.elbow ?? 'down']),
    knee: joint(hip, foot, LEG, PICK[m.knee ?? 'front']),
  };
}
