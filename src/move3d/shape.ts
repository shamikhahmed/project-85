/**
 * His own body from his own tape. The mesh is cut where the tape goes, measured like a tape (the shortest loop
 * around it), and reshaped until every number he gave is met. Places he has not measured stay average.
 */
import { Matrix4, Vector3 } from 'three';
import rest from './rest.json';
import { MOVES3D } from './poses';
import { fatOf } from './fat';
import { JOINTS, setJoints, solve, type Joints } from './rig';
import type { BodyMesh } from './skin';
import table from './shapes.json';

export const PLACES = ['neck', 'shoulders', 'chest', 'waist', 'navel', 'abdomen', 'hips', 'armL', 'armR', 'forearmL', 'forearmR', 'wristL', 'wristR', 'thighL', 'thighR', 'calfL', 'calfR', 'ankleL', 'ankleR'] as const;
export type Place = (typeof PLACES)[number];
/** Centimetres around, and how tall he is */
export interface Figure {
  heightCm: number | null;
  /** Body weight. Fills in what the tape has not measured. */
  kg?: number | null;
  cm: Partial<Record<Place, number>>;
}
export type { BodyMesh } from './skin';
/** Height of the figure as modelled, metres */
export const TALL = 1.85;
const BONES = rest.bones;
const TORSO = new Set(['pelvis', 'spineA', 'spineB', 'chest', 'clav', 'neck', 'head', 'thigh']);
const ARM = { has: (b: string) => /^(uarm|farm|ftwist|hand|f\d[ABC]|t[AB])$/.test(b) };
/** Height of the tape on the average body, metres */
export const LEVEL = { hips: 0.945, abdomen: 1.03, navel: 1.095, waist: 1.17, chest: 1.36, neck: 1.61 } as const;
type Level = keyof typeof LEVEL;
const ORDER: Level[] = ['hips', 'abdomen', 'navel', 'waist', 'chest', 'neck'];

type P2 = [number, number];
/** Length of a tape pulled tight around these points */
export function tape(pts: P2[]): number {
  if (pts.length < 3) return 0;
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const h: P2[] = [];
    for (const c of list) {
      while (h.length > 1) {
        const a = h[h.length - 2];
        const b = h[h.length - 1];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(c);
    }
    return h.slice(0, -1);
  };
  const h = [...half(p), ...half(p.reverse())];
  return h.reduce((t, a, i) => t + Math.hypot(a[0] - h[(i + 1) % h.length][0], a[1] - h[(i + 1) % h.length][1]), 0);
}

const main = new WeakMap<Uint8Array, Uint8Array>();
/** The bone each point follows most */
function mainBone(m: BodyMesh): Uint8Array {
  let d = main.get(m.joints);
  if (!d) {
    d = new Uint8Array(m.joints.length / 4);
    for (let i = 0; i < d.length; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (m.weights[i * 4 + k] > m.weights[i * 4 + best]) best = k;
      d[i] = m.joints[i * 4 + best];
    }
    main.set(m.joints, d);
  }
  return d;
}
/** Where a flat cut meets the surface */
function cut(pos: Float32Array, index: Uint16Array, keep: Uint8Array, at: Vector3, axis: Vector3): P2[] {
  const u = new Vector3(0, 0, 1).cross(axis);
  if (u.lengthSq() < 0.01) u.set(1, 0, 0);
  u.normalize();
  const w = new Vector3().crossVectors(axis, u);
  const far = new Float32Array(pos.length / 3);
  for (let v = 0; v < far.length; v++) far[v] = (pos[v * 3] - at.x) * axis.x + (pos[v * 3 + 1] - at.y) * axis.y + (pos[v * 3 + 2] - at.z) * axis.z;
  const out: P2[] = [];
  const q = new Vector3();
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t];
    const b = index[t + 1];
    const c = index[t + 2];
    const up = far[a] > 0;
    if ((far[b] > 0 === up && far[c] > 0 === up) || !keep[a] || !keep[b] || !keep[c]) continue;
    for (const [e, f] of [[a, b], [b, c], [c, a]]) {
      if (far[e] * far[f] >= 0) continue;
      const k = far[e] / (far[e] - far[f]);
      q.set(pos[e * 3] + (pos[f * 3] - pos[e * 3]) * k - at.x, pos[e * 3 + 1] + (pos[f * 3 + 1] - pos[e * 3 + 1]) * k - at.y, pos[e * 3 + 2] + (pos[f * 3 + 2] - pos[e * 3 + 2]) * k - at.z);
      out.push([q.dot(u), q.dot(w)]);
    }
  }
  return out;
}
const kept0 = new WeakMap<Uint8Array, Map<string, Uint8Array>>();
/** The points that belong to these bones */
function part(m: BodyMesh, name: string, ok: (bone: string) => boolean): Uint8Array {
  let all = kept0.get(m.joints);
  if (!all) kept0.set(m.joints, (all = new Map()));
  let r = all.get(name);
  if (!r) all.set(name, (r = Uint8Array.from(mainBone(m), (b) => +ok(BONES[b]))));
  return r;
}
const bare = (b: string) => b.split('.')[0];

const UP = new Vector3(0, 1, 0);
const torsoCut = (m: BodyMesh, pos: Float32Array, y: number) =>
  cut(pos, m.index, y === LEVEL.neck ? part(m, 'neck', (b) => b === 'neck' || b === 'chest' || b === 'head') : part(m, 'torso', (b) => TORSO.has(bare(b))), new Vector3(0, y, 0), UP);
type Limb = { from: string; to: string; bones: string[] };
const LIMB: Record<'arm' | 'forearm' | 'thigh' | 'calf', Limb> = {
  arm: { from: 'sh', to: 'el', bones: ['uarm', 'clav', 'farm'] },
  forearm: { from: 'el', to: 'wr', bones: ['uarm', 'farm', 'ftwist', 'hand'] },
  thigh: { from: 'hip', to: 'knee', bones: ['thigh', 'shin'] },
  calf: { from: 'knee', to: 'ank', bones: ['thigh', 'shin', 'foot'] },
};
/** Where along the limb the tape goes: 0 at the near joint, 1 at the far one */
const SPOT = { arm: 0.55, forearm: 0.2, wrist: 0.94, thigh: 0.5, calf: 0.27, ankle: 0.86 } as const;
const side = (J: Joints, n: string, s: number) => new Vector3(J.L[n][0] * s, J.L[n][1], J.L[n][2]);
function limbCut(m: BodyMesh, pos: Float32Array, limb: Limb, t: number, s: number, J: Joints): P2[] {
  const a = side(J, limb.from, s);
  const b = side(J, limb.to, s);
  const end = s > 0 ? '.L' : '.R';
  return cut(pos, m.index, part(m, limb.from + end, (k) => limb.bones.includes(bare(k)) && k.endsWith(end)), a.clone().lerp(b, t), b.clone().sub(a).normalize());
}
/** The body as it stands on the screen, arms down: the shoulder tape goes over the arms */
function standing(m: BodyMesh, pos: Float32Array): number {
  // Arms hanging straight against the sides, as when someone holds a tape round them
  const at = MOVES3D.stand.a;
  const bones: Matrix4[] = solve({ ...at, squeeze: 0, arm: { ...at.arm, upper: [0.06, -1, 0], fore: [0.04, -1, 0.1] } }).bones;
  const out = new Float32Array(pos.length);
  const p = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < pos.length / 3; i++) {
    q.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = m.weights[i * 4 + k] / 255;
      if (w) q.addScaledVector(p.fromArray(pos, i * 3).applyMatrix4(bones[m.joints[i * 4 + k]]), w);
    }
    q.toArray(out, i * 3);
  }
  // Over the widest part of the shoulder muscle
  return tape(cut(out, m.index, part(m, 'shoulders', (b) => TORSO.has(bare(b)) || bare(b) === 'uarm'), new Vector3(0, SHOULDER, 0), UP));
}
const SHOULDER = 1.415;

/** Cubic metres inside the surface */
function volume(pos: Float32Array, index: Uint16Array): number {
  let v = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  return Math.abs(v) / 6;
}

export type Read = Record<Place | 'kg', number>;
/** What a tape would read on this body, in cm, and what it would weigh, for someone this tall */
export function measure(m: BodyMesh, pos: Float32Array, heightCm: number, J: Joints = JOINTS): Read {
  const k = heightCm / 100 / TALL;
  const cm = k * 100;
  setJoints(J);
  const out = { shoulders: standing(m, pos) * cm, kg: volume(pos, m.index) * k ** 3 * 1010 } as Read;
  for (const l of ORDER) out[l] = tape(torsoCut(m, pos, LEVEL[l])) * cm;
  for (const [e, s] of [['L', 1], ['R', -1]] as const) {
    const g = (limb: keyof typeof LIMB, t: number) => tape(limbCut(m, pos, LIMB[limb], t, s, J)) * cm;
    out[`arm${e}`] = g('arm', SPOT.arm);
    out[`forearm${e}`] = g('forearm', SPOT.forearm);
    out[`wrist${e}`] = g('forearm', SPOT.wrist);
    out[`thigh${e}`] = g('thigh', SPOT.thigh);
    out[`calf${e}`] = g('calf', SPOT.calf);
    out[`ankle${e}`] = g('calf', SPOT.ankle);
  }
  return out;
}

/** Smooth steps between known values, flat outside them */
function along(at: [number, number][], x: number): number {
  if (x <= at[0][0]) return at[0][1];
  for (let i = 1; i < at.length; i++) {
    if (x > at[i][0]) continue;
    const t = (x - at[i - 1][0]) / (at[i][0] - at[i - 1][0]);
    return at[i - 1][1] + (at[i][1] - at[i - 1][1]) * t * t * (3 - 2 * t);
  }
  return at[at.length - 1][1];
}
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export interface Shaped {
  pos: Float32Array;
  J: Joints;
  /** 0 = muscle lines as on the average body, 1 = soft */
  soft: number;
}

let kept: { key: string; mesh: Float32Array; r: Shaped } | null = null;
/** The average body, changed to his numbers. Worked out once; every screen then shares it. */
export function shapeBody(m: BodyMesh, f: Figure): Shaped {
  const key = JSON.stringify(f);
  if (kept?.key !== key || kept.mesh.length !== m.base.length) kept = { key, mesh: m.base, r: work(m, f) };
  setJoints(kept.r.J);
  return kept.r;
}

type Amounts = number[];
const NAMES = rest.shapes.map((s) => s.name);
/** How readily each change is used, and how far it may go. Fat and muscle come first; single places finish the job. */
const COST: Record<string, [number, number]> = { fat: [0.35, 1.3], thin: [0.5, 0.9], muscle: [0.7, 0.9], slim: [1, 0.8], 'belly+': [0.8, 1], 'belly-': [1.2, 0.6], 'vee+': [1, 0.9], 'vee-': [1, 0.9], 'knee+': [5, 0.5], 'knee-': [5, 0.5], 'waist+': [1.2, 1], 'waist-': [1.2, 0.8] };
const costOf = (name: string): [number, number] => COST[name] ?? [1.8, 1.1];
/** Opposites: a body is never both fatter and thinner */
const PAIRS = NAMES.flatMap((n, i): [number, number | null][] => {
  if (n === 'melt' || n === 'thin' || n.endsWith('-')) return [];
  const j = NAMES.indexOf(n === 'fat' ? 'thin' : n.replace('+', '-'));
  return [[i, j === i || j < 0 ? null : j]];
});
/** Muscle lines: sharp when lean (below nothing), gone when soft (1). Without a waist it goes by how much fat the weight added. */
const softOf = (a: Amounts, f: Figure) => {
  const fat = fatOf(f);
  if (fat != null) return clamp((fat - 14) / 14, -0.35, 1);
  const at = (n: string) => a[NAMES.indexOf(n)];
  return clamp(at('fat') * 0.8 + at('slim') * 0.4 + at('belly+') * 0.3 - at('thin') * 0.3, -0.2, 1);
};

/** The average body with some of each change added */
export function mix(m: BodyMesh, a: Amounts): { pos: Float32Array; J: Joints } {
  const pos = m.base.slice();
  const J = JSON.parse(JSON.stringify(JOINTS)) as Joints;
  m.changes.forEach((c, i) => {
    const k = a[i];
    if (!k) return;
    for (let q = 0; q < c.at.length; q++) for (let s = 0; s < 3; s++) pos[c.at[q] * 3 + s] += c.by[q * 3 + s] * k;
    for (const j of ['pelvis', 'spineA', 'spineB', 'chest', 'neck', 'head'] as const) J[j] = J[j].map((x, s) => x + c.J[j][s] * k) as Joints['neck'];
    for (const j of Object.keys(J.L)) J.L[j] = J.L[j].map((x, s) => x + c.J.L[j][s] * k) as Joints['neck'];
  });
  return { pos, J };
}

function work(m: BodyMesh, f: Figure): Shaped {
  const none = NAMES.map(() => 0);
  const asked = PLACES.filter((p) => f.cm[p]);
  if (!f.heightCm || (!asked.length && !f.kg)) return { pos: m.base.slice(), J: JOINTS, soft: 0 };
  // Everything in the size the figure is modelled in
  const h = TALL * 100;
  const unit = h / f.heightCm;
  // One side measured stands for both
  const goal: Partial<Record<Place, number>> = {};
  for (const p of asked) {
    goal[p] = f.cm[p]! * unit;
    const twin = p.endsWith('L') ? `${p.slice(0, -1)}R` : p.endsWith('R') ? `${p.slice(0, -1)}L` : null;
    if (twin && !f.cm[twin as Place]) goal[twin as Place] = goal[p];
  }
  const want: [keyof Read, number, number][] = (Object.entries(goal) as [Place, number][]).map(([p, v]) => [p, v, /[LR]$/.test(p) ? 0.7 : 1]);
  // The tape decides; weight fills the gaps
  if (f.kg) want.push(['kg', f.kg * unit ** 3, asked.length ? 0.12 : 1]);

  // Between the places he measured the body runs on smoothly
  const { chest, navel, hips } = goal;
  if (navel && !goal.waist) want.push(['waist', 0.7 * navel + 0.25 * (chest ?? 0.6 * navel + 53) - 1, 0.25]);
  if (navel && !goal.abdomen) want.push(['abdomen', 0.5 * navel + 0.5 * (hips ?? 0.55 * navel + 51) + 1, 0.25]);

  let a = none;
  let b = mix(m, a);
  let got = measure(m, b.pos, h, b.J);
  const per = table.per as Record<string, number[]>;
  for (let round = 0; round < 8; round++) {
    // How far off, counted from no change at all, then the smallest set of changes that covers it
    const need = want.map(([p, v]) => v - got[p] + a.reduce((t, x, i) => (NAMES[i] === 'melt' ? t : t + x * per[p][i]), 0));
    a = fit(want.map(([p]) => per[p]), need, want.map((w) => w[2]));
    a[NAMES.indexOf('melt')] = softOf(a, f);
    b = mix(m, a);
    got = measure(m, b.pos, h, b.J);
    if (want.every(([p, v, w]) => w < 0.3 || Math.abs(got[p] - v) < 0.5)) break;
  }
  const r = finish(m, b.pos, b.J, goal, h);
  return { ...r, soft: clamp(softOf(a, f), 0, 1) };
}

/** Least change that meets the numbers. No change goes below nothing or past what looks human. */
function fit(per: number[][], need: number[], weight: number[]): Amounts {
  const a = NAMES.map(() => 0);
  const c = NAMES.map(costOf);
  const off = [...need];
  // Best amount of one change with everything else held, and how much that saves
  const best = (i: number): [number, number] => {
    let top = 0;
    let low = c[i][0];
    for (let r = 0; r < need.length; r++) {
      top += weight[r] * per[r][i] * off[r];
      low += weight[r] * per[r][i] ** 2;
    }
    const x = clamp(top / low, 0, c[i][1]);
    return [x, 2 * top * x - low * x * x];
  };
  const put = (i: number, x: number) => {
    if (x !== a[i]) for (let r = 0; r < need.length; r++) off[r] -= per[r][i] * (x - a[i]);
    a[i] = x;
  };
  for (let sweep = 0; sweep < 250; sweep++) for (const [i, j] of PAIRS) {
    put(i, 0);
    if (j != null) put(j, 0);
    const [x, saveX] = best(i);
    const [y, saveY] = j != null ? best(j) : [0, 0];
    if (saveX >= saveY) put(i, x);
    else put(j!, y);
  }
  return a;
}

/** The last centimetres: a gentle swell or squeeze around each tape that is still off */
function finish(m: BodyMesh, from: Float32Array, J: Joints, goal: Partial<Record<Place, number>>, h: number): { pos: Float32Array; J: Joints } {
  const grow = {} as Partial<Record<Place, number>>;
  let pos = from;
  let out = 0;
  let joints = J;
  for (let round = 0; round < 6; round++) {
    const got = measure(m, pos, h, joints);
    let worst = 0;
    for (const [p, v] of Object.entries(goal) as [Place, number][]) {
      worst = Math.max(worst, Math.abs(got[p] - v));
      if (p === 'shoulders') out = clamp(out + (v - got[p]) / 400, -0.05, 0.05);
      else grow[p] = (grow[p] ?? 1) * clamp(v / got[p], 0.8, 1.25);
    }
    if (worst < 0.4) break;
    ({ pos, J: joints } = swell(m, from, J, grow, out));
  }
  return { pos, J: joints };
}

function swell(m: BodyMesh, base: Float32Array, J0: Joints, grow: Partial<Record<Place, number>>, out: number): { pos: Float32Array; J: Joints } {
  const around: [number, number][] = [[0.8, 1], ...ORDER.filter((l) => grow[l]).map((l): [number, number] => [LEVEL[l], grow[l]!]), [1.7, 1]];
  // A tape with no number beside a tape that has one does not drag it far
  const mid = ORDER.map((l): [number, number] => {
    const z = torsoCut(m, base, LEVEL[l]).map((p) => -p[1]);
    return [LEVEL[l], (Math.min(...z) + Math.max(...z)) / 2];
  });
  const J: Joints = { ...J0, L: Object.fromEntries(Object.entries(J0.L).map(([k, p]) => [k, SHIFTED.has(k) ? [p[0] + out, p[1], p[2]] : p])) as Joints['L'] };
  const spots = (e: 'L' | 'R') => {
    const g = (p: string) => grow[(p + e) as Place] ?? 1;
    return {
      arm: [[0, 1 + (g('arm') - 1) * 0.6], [SPOT.arm, g('arm')], [1, (g('arm') + g('forearm')) / 2]],
      forearm: [[0, (g('arm') + g('forearm')) / 2], [SPOT.forearm, g('forearm')], [SPOT.wrist, g('wrist')], [1.1, 1]],
      thigh: [[0, 1 + (g('thigh') - 1) * 0.5], [SPOT.thigh, g('thigh')], [1, (g('thigh') + g('calf')) / 2]],
      calf: [[0, (g('thigh') + g('calf')) / 2], [SPOT.calf, g('calf')], [SPOT.ankle, g('ankle')], [1.1, 1]],
    } as Record<keyof typeof LIMB, [number, number][]>;
  };
  const both = [spots('R'), spots('L')];
  const kinds = BONES.map(bare);
  const pos = new Float32Array(base.length);
  const p = new Vector3();
  const go = new Vector3();
  const axis = new Vector3();
  const foot = new Vector3();
  const armed = kinds.map((k) => ARM.has(k));
  for (let i = 0; i < base.length / 3; i++) {
    p.fromArray(base, i * 3);
    go.set(0, 0, 0);
    const s = p.x >= 0 ? 1 : -1;
    const of = { arm: 0, forearm: 0, thigh: 0, calf: 0 };
    let trunk = 0;
    for (let k = 0; k < 4; k++) {
      const w = m.weights[i * 4 + k] / 255;
      if (!w) continue;
      const b = kinds[m.joints[i * 4 + k]];
      const onArm = armed[m.joints[i * 4 + k]];
      if (b === 'uarm') of.arm += w;
      else if (b === 'farm' || b === 'ftwist') of.forearm += w;
      else if (b === 'thigh') of.thigh += w;
      else if (b === 'shin') of.calf += w;
      if (onArm) go.x += w * out * s;
      else if (b === 'clav') go.x += w * out * s * 0.5;
      if (!onArm && b !== 'shin' && b !== 'foot' && b !== 'toe' && b !== 'head') trunk += w;
    }
    const r = trunk * (along(around, p.y) - 1);
    go.x += r * p.x;
    go.z += r * (p.z - along(mid, p.y));
    for (const l of ['arm', 'forearm', 'thigh', 'calf'] as const) {
      if (of[l] < 0.004) continue;
      const a = side(J0, LIMB[l].from, s);
      axis.copy(side(J0, LIMB[l].to, s)).sub(a);
      const len = axis.length();
      axis.divideScalar(len);
      const t = foot.copy(p).sub(a).dot(axis);
      foot.copy(a).addScaledVector(axis, clamp(t, 0, len * 1.1));
      go.addScaledVector(foot.negate().add(p), of[l] * (along(both[s > 0 ? 1 : 0][l], t / len) - 1));
    }
    p.add(go).toArray(pos, i * 3);
  }
  return { pos, J };
}
const SHIFTED = { has: (j: string) => /^(sh|el|ftw|wr|kn\d|f\d[ABC]|t\d)$/.test(j) };
