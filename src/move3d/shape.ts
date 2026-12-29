/**
 * His own body from his own tape. The mesh is cut where the tape goes, measured like a tape (the shortest loop
 * around it), and reshaped until every number he gave is met. Places he has not measured stay average.
 */
import { Matrix4, Vector3 } from 'three';
import rest from './rest.json';
import { MOVES3D } from './poses';
import { moment, setShoulders } from './rig';

export const PLACES = ['neck', 'shoulders', 'chest', 'waist', 'navel', 'abdomen', 'hips', 'armL', 'armR', 'forearmL', 'forearmR', 'wristL', 'wristR', 'thighL', 'thighR', 'calfL', 'calfR', 'ankleL', 'ankleR'] as const;
export type Place = (typeof PLACES)[number];
/** Centimetres around, and how tall he is */
export interface Figure {
  heightCm: number | null;
  cm: Partial<Record<Place, number>>;
}
export interface BodyMesh {
  /** The average body, never changed */
  base: Float32Array;
  joints: Uint8Array;
  weights: Uint8Array;
  index: Uint16Array;
}
const TALL = 1.847;
const L = rest.L as unknown as Record<string, [number, number, number]>;
const BONES = rest.bones;
const kindOf = (b: number) => BONES[b].split('.')[0];
const TORSO = new Set(['pelvis', 'spineA', 'spineB', 'chest', 'clav', 'neck', 'head', 'thigh']);
const ARM = new Set(['uarm', 'farm', 'ftwist', 'hand', 'fA', 'fB', 'fC', 'tA', 'tB']);
/** Height of the tape on the average body, metres */
export const LEVEL = { hips: 0.945, abdomen: 1.03, navel: 1.095, waist: 1.17, chest: 1.36, neck: 1.61 } as const;
type Level = keyof typeof LEVEL;
const ORDER: Level[] = ['hips', 'abdomen', 'navel', 'waist', 'chest', 'neck'];
const SHOULDER_Y = 1.47;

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
function cut(pos: Float32Array, index: Uint16Array, keep: (v: number) => boolean, at: Vector3, axis: Vector3): P2[] {
  const u = new Vector3(0, 0, 1).cross(axis);
  if (u.lengthSq() < 0.01) u.set(1, 0, 0);
  u.normalize();
  const w = new Vector3().crossVectors(axis, u);
  const d = (v: number) => (pos[v * 3] - at.x) * axis.x + (pos[v * 3 + 1] - at.y) * axis.y + (pos[v * 3 + 2] - at.z) * axis.z;
  const out: P2[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    if (!tri.every(keep)) continue;
    const far = tri.map(d);
    for (let e = 0; e < 3; e++) {
      const f = (e + 1) % 3;
      if (far[e] * far[f] >= 0) continue;
      const k = far[e] / (far[e] - far[f]);
      const q = new Vector3().fromArray(pos, tri[e] * 3).lerp(new Vector3().fromArray(pos, tri[f] * 3), k).sub(at);
      out.push([q.dot(u), q.dot(w)]);
    }
  }
  return out;
}

const UP = new Vector3(0, 1, 0);
const torsoCut = (m: BodyMesh, pos: Float32Array, y: number) => {
  const d = mainBone(m);
  return cut(pos, m.index, (v) => TORSO.has(kindOf(d[v])), new Vector3(0, y, 0), UP);
};
type Limb = { from: string; to: string; bones: string[] };
const LIMB: Record<'arm' | 'forearm' | 'thigh' | 'calf', Limb> = {
  arm: { from: 'sh', to: 'el', bones: ['uarm', 'clav', 'farm'] },
  forearm: { from: 'el', to: 'wr', bones: ['uarm', 'farm', 'ftwist', 'hand'] },
  thigh: { from: 'hip', to: 'knee', bones: ['thigh', 'shin'] },
  calf: { from: 'knee', to: 'ank', bones: ['thigh', 'shin', 'foot'] },
};
/** Where along the limb the tape goes: 0 at the near joint, 1 at the far one */
const SPOT = { arm: 0.55, forearm: 0.2, wrist: 0.94, thigh: 0.5, calf: 0.27, ankle: 0.86 } as const;
const side = (n: string, s: number) => new Vector3(L[n][0] * s, L[n][1], L[n][2]);
function limbCut(m: BodyMesh, pos: Float32Array, limb: Limb, t: number, s: number, shift = 0): P2[] {
  const a = side(limb.from, s);
  const b = side(limb.to, s);
  a.x += shift * s;
  b.x += shift * s;
  const d = mainBone(m);
  const end = s > 0 ? '.L' : '.R';
  return cut(pos, m.index, (v) => limb.bones.includes(kindOf(d[v])) && BONES[d[v]].endsWith(end), a.clone().lerp(b, t), b.clone().sub(a).normalize());
}
/** The body as it stands on the screen, arms down: the shoulder tape goes over the arms */
function standing(m: BodyMesh, pos: Float32Array): number {
  const bones: Matrix4[] = moment(MOVES3D.stand, 0).s.bones;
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
  const d = mainBone(m);
  // Over the widest part of the shoulder muscle
  return tape(cut(out, m.index, (v) => TORSO.has(kindOf(d[v])) || kindOf(d[v]) === 'uarm', new Vector3(0, 1.415, 0), UP));
}

/** What a tape would read on this body, in cm, for someone this tall */
export function measure(m: BodyMesh, pos: Float32Array, heightCm: number, shift = 0): Record<Place, number> {
  const k = heightCm / TALL;
  const out = { shoulders: standing(m, pos) * k } as Record<Place, number>;
  for (const l of ORDER) out[l] = tape(torsoCut(m, pos, LEVEL[l])) * k;
  for (const [e, s] of [['L', 1], ['R', -1]] as const) {
    const g = (limb: keyof typeof LIMB, t: number) => tape(limbCut(m, pos, LIMB[limb], t, s, limb === 'arm' || limb === 'forearm' ? shift : 0)) * k;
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
  /** Shoulder joints moved out by this much, metres */
  shift: number;
  /** 0 = as cut as the average body, 1 = soft: muscle lines fade as the waist grows */
  soft: number;
}

let kept: { key: string; mesh: Float32Array; r: Shaped } | null = null;
/** The average body, bent to his numbers. Worked out once; every screen then shares it. */
export function shapeBody(m: BodyMesh, f: Figure): Shaped {
  const key = JSON.stringify(f);
  if (kept?.key === key && kept.mesh.length === m.base.length) {
    setShoulders(kept.r.shift);
    return kept.r;
  }
  const r = work(m, f);
  kept = { key, mesh: m.base, r };
  return r;
}

function work(m: BodyMesh, f: Figure): Shaped {
  const { base } = m;
  setShoulders(0);
  const has = Object.values(f.cm).some((x) => x);
  if (!has || !f.heightCm) return { pos: base.slice(), shift: 0, soft: 0 };
  const unit = TALL / f.heightCm;

  // Neighbours pull on each other a little, so it measures itself and corrects, a few rounds.
  const fix = {} as Record<Place, number>;
  let shift = 0;
  let pos = base;
  for (let round = 0; round < 4; round++) {
    const got = round ? measure(m, pos, f.heightCm, shift) : null;
    if (got) {
      let off = 0;
      for (const p of PLACES) if (f.cm[p]) {
        off = Math.max(off, Math.abs(got[p] - f.cm[p]!));
        fix[p] = (fix[p] ?? 1) * (f.cm[p]! / got[p]);
      }
      if (off < 0.4) break;
    }
    ({ pos, shift } = bend(m, f, unit, fix, shift));
  }
  const middle = f.cm.navel ?? f.cm.waist ?? f.cm.abdomen;
  return { pos, shift, soft: middle ? clamp((middle / f.heightCm - 0.46) / 0.12, 0, 1) : 0 };
}

function bend(m: BodyMesh, f: Figure, unit: number, fix: Partial<Record<Place, number>>, from: number): { pos: Float32Array; shift: number } {
  const { base } = m;
  const n = base.length / 3;
  const want = (p: Place) => (f.cm[p] ? f.cm[p]! * unit * (p === 'shoulders' ? 1 : (fix[p] ?? 1)) : null);

  // ---- trunk: at every tape, how much wider, and how much deeper in front and behind
  const wide: [number, number][] = [[0.8, 1]];
  const front: [number, number][] = [[0.8, 1]];
  const behind: [number, number][] = [[0.8, 1]];
  const mid: [number, number][] = [];
  for (const l of ORDER) {
    const y = LEVEL[l];
    const pts = torsoCut(m, base, y);
    const zs = pts.map((p) => p[1]);
    // The cut's second axis runs along z, forwards or back
    const flip = new Vector3().crossVectors(UP, new Vector3(0, 0, 1).cross(UP).normalize()).z;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    mid.push([y, cz * flip]);
    const goal = want(l);
    let a = 1;
    let b = 1;
    let c = 1;
    if (goal) {
      const r = clamp(goal / tape(pts), 0.6, 1.9);
      // A growing middle goes mostly to the front, some to the sides, least to the back
      const belly = r > 1 && (l === 'waist' || l === 'navel' || l === 'abdomen');
      a = belly ? 1 + (r - 1) * 0.8 : r;
      c = belly ? 1 + (r - 1) * 0.55 : r;
      const at = (k: number) => tape(pts.map(([x, z]) => [x * a, cz + (z - cz) * ((z - cz) * flip > 0 ? k : c)]));
      let lo = 0.3;
      let hi = 4;
      for (let i = 0; i < 40; i++) {
        b = (lo + hi) / 2;
        if (at(b) < tape(pts) * r) lo = b;
        else hi = b;
      }
    }
    // The middle flows from one measured place to the next; an unmeasured one never pinches it.
    const between = l === 'waist' || l === 'abdomen' || (l === 'navel' && (f.cm.waist || f.cm.abdomen));
    if (!goal && between) continue;
    wide.push([y, a]);
    front.push([y, b]);
    behind.push([y, c]);
  }

  // The head keeps its size
  for (const l of [wide, front, behind]) l.push([1.665, 1]);

  // ---- arms and legs: thicker or thinner around the bone
  const limb = (s: number, e: 'L' | 'R') => {
    const other = e === 'L' ? 'R' : 'L';
    // One side measured stands for both
    const r = (p: 'arm' | 'forearm' | 'wrist' | 'thigh' | 'calf' | 'ankle', on: Limb, t: number) => {
      const g = want(`${p}${e}`) ?? want(`${p}${other}`);
      return g ? clamp(g / tape(limbCut(m, base, on, t, s)), 0.6, 1.8) : 1;
    };
    const arm = r('arm', LIMB.arm, SPOT.arm);
    const fore = r('forearm', LIMB.forearm, SPOT.forearm);
    const wrist = r('wrist', LIMB.forearm, SPOT.wrist);
    const thigh = r('thigh', LIMB.thigh, SPOT.thigh);
    const calf = r('calf', LIMB.calf, SPOT.calf);
    const ankle = r('ankle', LIMB.calf, SPOT.ankle);
    return {
      arm: [[0, 1 + (arm - 1) * 0.6], [SPOT.arm, arm], [1, (arm + fore) / 2]] as [number, number][],
      forearm: [[0, (arm + fore) / 2], [SPOT.forearm, fore], [SPOT.wrist, wrist], [1.1, 1]] as [number, number][],
      thigh: [[0, 1 + (thigh - 1) * 0.5], [SPOT.thigh, thigh], [1, (thigh + calf) / 2]] as [number, number][],
      calf: [[0, (thigh + calf) / 2], [SPOT.calf, calf], [SPOT.ankle, ankle], [1.1, 1]] as [number, number][],
    };
  };
  const limbs = { 1: limb(1, 'L'), [-1]: limb(-1, 'R') } as Record<number, ReturnType<typeof limb>>;

  const pos = new Float32Array(base.length);
  const build = (shift: number) => {
    const w2: [number, number][] = [...wide];
    w2.push([SHOULDER_Y, 1 + shift / L.sh[0]]);
    w2.sort((a, b) => a[0] - b[0]);
    const p = new Vector3();
    const go = new Vector3();
    const axis = new Vector3();
    const foot = new Vector3();
    for (let i = 0; i < n; i++) {
      p.fromArray(base, i * 3);
      go.set(0, 0, 0);
      const s = p.x >= 0 ? 1 : -1;
      let armW = 0;
      let foreW = 0;
      let thighW = 0;
      let shinW = 0;
      let trunkW = 0;
      for (let k = 0; k < 4; k++) {
        const w = m.weights[i * 4 + k] / 255;
        if (!w) continue;
        const b = kindOf(m.joints[i * 4 + k]);
        if (b === 'uarm') armW += w;
        else if (b === 'farm' || b === 'ftwist') foreW += w;
        else if (b === 'thigh') thighW += w;
        else if (b === 'shin') shinW += w;
        if (ARM.has(b)) go.x += w * shift * s;
        else if (b !== 'shin' && b !== 'foot' && b !== 'toe') trunkW += w;
      }
      const cz = along(mid, p.y);
      go.x += trunkW * p.x * (along(w2, p.y) - 1);
      go.z += trunkW * (p.z - cz) * (along(p.z > cz ? front : behind, p.y) - 1);
      const swell = (on: Limb, spots: [number, number][], w: number) => {
        if (w < 0.004) return;
        const a = side(on.from, s);
        axis.copy(side(on.to, s)).sub(a);
        const len = axis.length();
        axis.divideScalar(len);
        const t = foot.copy(p).sub(a).dot(axis);
        foot.copy(a).addScaledVector(axis, clamp(t, 0, len * 1.1));
        go.addScaledVector(foot.negate().add(p), w * (along(spots, t / len) - 1));
      };
      const g = limbs[s];
      swell(LIMB.arm, g.arm, armW);
      swell(LIMB.forearm, g.forearm, foreW);
      swell(LIMB.thigh, g.thigh, thighW);
      swell(LIMB.calf, g.calf, shinW);
      pos[i * 3] = p.x + go.x;
      pos[i * 3 + 1] = p.y + go.y;
      pos[i * 3 + 2] = p.z + go.z;
    }
    setShoulders(shift);
  };

  // ---- shoulders: move the joints until the tape over both arms agrees
  let shift = from;
  build(shift);
  const goal = want('shoulders');
  if (goal) {
    let lo = -0.09;
    let hi = 0.09;
    let is = standing(m, pos);
    for (let i = 0; i < 5 && Math.abs(is - goal) > 0.003; i++) {
      if (is < goal) lo = shift;
      else hi = shift;
      // Moving both shoulders out by x makes the tape about 4x longer
      const guess = shift + (goal - is) / 4;
      shift = guess > lo && guess < hi ? guess : (lo + hi) / 2;
      build(shift);
      is = standing(m, pos);
    }
  }
  return { pos, shift };
}
