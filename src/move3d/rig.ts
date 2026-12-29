/**
 * The body's joints and how a pose becomes bone positions. No drawing here.
 * Metres; x is his left, y is up, z is where he faces. The mesh is MakeHuman's CC0 base body.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import rest from './rest.json';

export type V3 = [number, number, number];
export interface ArmPose {
  /** Where the middle of the grip is. Use this for presses and pulls… */
  hand?: V3;
  /** …with the way the elbow points */
  pole?: V3;
  /** Or give both directions, for curls and raises that swing around a joint */
  upper?: V3;
  fore?: V3;
  /** The bar's direction through the hand, little finger to index */
  grip?: V3;
  /** Open hand lying flat: the way the fingers point */
  flat?: V3;
  /** Where the open palm faces. Down unless given */
  face?: V3;
  /** How far the open fingers bend, 0 to 1 */
  curl?: number;
  /** Wrist bent towards the palm, degrees */
  wrist?: number;
}
export interface LegPose {
  /** Ankle */
  foot?: V3;
  pole?: V3;
  thigh?: V3;
  shin?: V3;
  /** Toes down, degrees */
  toe?: number;
  out?: number;
}
export interface Pose {
  hip: V3;
  /** Lean of the pelvis, degrees. Forward is plus. */
  lean?: number;
  turn?: number;
  /** Tipped onto the right side, degrees */
  roll?: number;
  /** Spine bent to the right, degrees */
  side?: number;
  /** Ear to the right shoulder, degrees */
  tilt?: number;
  /** Head turned to the left, degrees */
  look?: number;
  /** Extra rounding of the spine from pelvis to neck, degrees */
  bend?: number;
  twist?: number;
  head?: number;
  /** Shoulders up / together, degrees */
  shrug?: number;
  squeeze?: number;
  arm: ArmPose;
  armR?: ArmPose;
  leg: LegPose;
  legR?: LegPose;
}

const v = (a: number[]) => new Vector3(a[0], a[1], a[2]);
const R = { ...rest } as unknown as Record<string, V3> & { L: Record<string, V3>; bones: string[] };
export interface Joints {
  pelvis: V3;
  spineA: V3;
  spineB: V3;
  chest: V3;
  neck: V3;
  head: V3;
  /** The left side; the right mirrors it */
  L: Record<string, V3>;
}
const pick = (r: Joints): Joints => ({ pelvis: r.pelvis, spineA: r.spineA, spineB: r.spineB, chest: r.chest, neck: r.neck, head: r.head, L: r.L });
/** Joints of the average body */
export const JOINTS: Joints = pick(rest as unknown as Joints);
/** A wider or narrower body has its joints elsewhere. */
export function setJoints(j: Joints): void {
  Object.assign(R, pick(j));
}
const mir = (a: V3, s: number): V3 => [a[0] * s, a[1], a[2]];
const DEG = Math.PI / 180;

/** Rotation taking one pair of directions onto another. */
function align(a1: Vector3, n1: Vector3, a2: Vector3, n2: Vector3): Quaternion {
  const f = (a: Vector3, n: Vector3) => {
    const x = a.clone().normalize();
    const z = n.clone().addScaledVector(x, -n.dot(x)).normalize();
    return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z);
  };
  return new Quaternion().setFromRotationMatrix(f(a2, n2).multiply(f(a1, n1).transpose()));
}

export interface Solved {
  /** World matrix per bone, in the order of rest.bones */
  bones: Matrix4[];
  grips: { p: Vector3; dir: Vector3; palm: Vector3 }[];
  chest: Vector3;
  chestQ: Quaternion;
  head: Vector3;
  feet: Vector3[];
  shins: Vector3[];
  neck: Vector3;
}

export function solve(p: Pose): Solved {
  const M: Record<string, Matrix4> = {};
  const put = (bone: string, at: Vector3, q: Quaternion, from: V3) => {
    M[bone] = new Matrix4().compose(at, q, new Vector3(1, 1, 1)).multiply(new Matrix4().makeTranslation(-from[0], -from[1], -from[2]));
  };
  const via = (bone: string, pt: V3) => v(pt).applyMatrix4(M[bone]);
  const X = new Vector3(1, 0, 0);
  const Y = new Vector3(0, 1, 0);
  const Z = new Vector3(0, 0, 1);
  const rot = (ax: Vector3, d: number) => new Quaternion().setFromAxisAngle(ax, d * DEG);

  const pq = rot(Y, p.turn ?? 0).multiply(rot(Z, p.roll ?? 0)).multiply(rot(X, p.lean ?? 0));
  put('pelvis', v(p.hip), pq, R.pelvis);
  let q = pq.clone();
  let last = 'pelvis';
  for (const [b, k] of [['spineA', 0.35], ['spineB', 0.35], ['chest', 0.3]] as const) {
    q = q.clone().multiply(rot(Y, (p.twist ?? 0) * k)).multiply(rot(X, (p.bend ?? 0) * k)).multiply(rot(Z, (p.side ?? 0) * k));
    put(b, via(last, R[b]), q, R[b]);
    last = b;
  }
  const cq = q;
  for (const b of ['neck', 'head']) {
    q = q.clone().multiply(rot(Y, (p.look ?? 0) / 2)).multiply(rot(Z, (p.tilt ?? 0) / 2)).multiply(rot(X, (p.head ?? 0) / 2));
    put(b, via(last, R[b]), q, R[b]);
    last = b;
  }

  const grips: Solved['grips'] = [];
  const feet: Vector3[] = [];
  const shins: Vector3[] = [];
  for (const [side, s] of [['.L', 1], ['.R', -1]] as const) {
    const r = (k: string): V3 => mir(R.L[k], s);
    const arm = side === '.R' && p.armR ? p.armR : p.arm;
    const flip = (a: V3) => (side === '.R' && p.armR ? a : mir(a, s));
    // ---- shoulder: the collarbone gives a third of the way when the arm goes up
    const aim = arm.hand ? v(flip(arm.hand)).sub(via('chest', r('sh'))) : v(flip(arm.upper!));
    const up = aim.clone().normalize().dot(Y.clone().applyQuaternion(cq));
    const lift = Math.max(0, up + 0.15) * 26 + (p.shrug ?? 0);
    const clq = cq.clone().multiply(rot(Y, s * (p.squeeze ?? 0))).multiply(rot(Z, s * lift));
    put('clav' + side, via('chest', r('clav')), clq, r('clav'));
    const S = via('clav' + side, r('sh'));

    const u0 = v(r('el')).sub(v(r('sh')));
    const l0 = v(r('wr')).sub(v(r('el')));
    const L1 = u0.length();
    const L2 = l0.length();
    const n0 = new Vector3().crossVectors(u0, l0).normalize();
    // Hand frame at rest: along the palm, and across the knuckles towards the index finger
    const h0 = v(r('kn3')).sub(v(r('wr'))).normalize();
    const g0 = v(r('kn2')).sub(v(r('kn5')));
    g0.addScaledVector(h0, -g0.dot(h0)).normalize();
    const palm0 = new Vector3().crossVectors(h0, g0).multiplyScalar(s).normalize();
    const handLen = v(r('kn3')).distanceTo(v(r('wr'))) * 0.93;
    const palmOff = 0.027;

    let E = new Vector3();
    let Wr = new Vector3();
    let hq = new Quaternion();
    const gripDir = arm.grip ? v(flip(arm.grip)).normalize() : null;
    const flat = arm.flat ? v(flip(arm.flat)).normalize() : null;
    const handQ = (l: Vector3) => {
      if (flat) return align(h0, palm0, flat, arm.face ? v(flip(arm.face)) : new Vector3(0, -1, 0));
      const g = gripDir ?? g0.clone().applyQuaternion(align(l0, n0, l, new Vector3().crossVectors(E.clone().sub(S), l)));
      const h = l.clone().addScaledVector(g, -l.dot(g));
      if (h.lengthSq() < 1e-4) h.copy(Y);
      if (arm.wrist) h.normalize().applyQuaternion(new Quaternion().setFromAxisAngle(g, -s * arm.wrist * DEG));
      return align(h0, g0, h, g);
    };
    if (arm.hand) {
      const target = v(flip(arm.hand));
      const pole = v(flip(arm.pole ?? [0.6, -0.6, -0.4])).normalize();
      let l = target.clone().sub(S).normalize();
      for (let i = 0; i < 6; i++) {
        hq = handQ(l);
        const off = h0.clone().multiplyScalar(handLen).addScaledVector(palm0, flat ? 0.02 : palmOff).applyQuaternion(hq);
        Wr = target.clone().sub(off);
        const d = Wr.clone().sub(S);
        const len = Math.min(d.length(), (L1 + L2) * 0.992);
        d.normalize();
        Wr = S.clone().addScaledVector(d, len);
        const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len);
        const h = Math.sqrt(Math.max(1e-5, L1 * L1 - a * a));
        const side2 = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
        E = S.clone().addScaledVector(d, a).addScaledVector(side2, h);
        l = Wr.clone().sub(E).normalize();
      }
      hq = handQ(l);
    } else {
      E = S.clone().addScaledVector(v(flip(arm.upper!)).normalize(), L1);
      Wr = E.clone().addScaledVector(v(flip(arm.fore!)).normalize(), L2);
      hq = handQ(Wr.clone().sub(E).normalize());
    }
    const u = E.clone().sub(S);
    const l = Wr.clone().sub(E);
    let n = new Vector3().crossVectors(u, l);
    if (n.lengthSq() < 1e-7) n = n0.clone().applyQuaternion(clq);
    n.normalize();
    const uq = align(u0, n0, u, n);
    const fq = align(l0, n0, l, n);
    put('uarm' + side, S, uq, r('sh'));
    put('farm' + side, E, fq, r('el'));
    // The far half of the forearm turns with the hand
    const lq = align(l0, g0, l, g0.clone().applyQuaternion(hq));
    put('ftwist' + side, via('farm' + side, r('ftw')), fq.clone().slerp(lq, 0.6), r('ftw'));
    put('hand' + side, Wr, hq, r('wr'));
    // Fingers close around the bar, or lie open
    const loose = arm.curl ?? 0;
    const curl = flat ? [6 + 34 * loose, 6 + 44 * loose, 4 + 26 * loose] : [58, 80, 56];
    const ax = g0.clone().multiplyScalar(-s);
    for (const f of ['f2', 'f3', 'f4', 'f5']) {
      let fq = hq.clone();
      ['A', 'B', 'C'].forEach((c, i) => {
        fq = fq.clone().multiply(rot(ax, curl[i]));
        put(f + c + side, via(i ? f + 'AB'[i - 1] + side : 'hand' + side, r(f + c)), fq, r(f + c));
      });
    }
    // The thumb folds over the front of the bar, onto the fingers
    const mixd = (h: number, q2: number, g: number) => h0.clone().multiplyScalar(h).addScaledVector(palm0, q2).addScaledVector(g0, g).normalize();
    const th0 = v(r('t2')).sub(v(r('t1'))).normalize();
    const fold = (to: Vector3) => hq.clone().multiply(new Quaternion().setFromUnitVectors(th0, to));
    put('tA' + side, via('hand' + side, r('t1')), flat ? hq : fold(mixd(0.5, 0.8, 0.3)), r('t1'));
    put('tB' + side, via('tA' + side, r('t2')), flat ? hq : fold(mixd(0.62, 0.32, -0.72)), r('t2'));
    grips.push({ p: Wr.clone().add(h0.clone().multiplyScalar(handLen).addScaledVector(palm0, palmOff).applyQuaternion(hq)), dir: g0.clone().applyQuaternion(hq), palm: palm0.clone().applyQuaternion(hq) });

    // ---- leg
    const leg = side === '.R' && p.legR ? p.legR : p.leg;
    const lf = (a: V3) => (side === '.R' && p.legR ? a : mir(a, s));
    const Hp = via('pelvis', r('hip'));
    const t0 = v(r('knee')).sub(v(r('hip')));
    const s0 = v(r('ank')).sub(v(r('knee')));
    const T1 = t0.length();
    const T2 = s0.length();
    let K: Vector3;
    let A: Vector3;
    if (leg.foot) {
      A = v(lf(leg.foot));
      const d = A.clone().sub(Hp);
      const len = Math.min(d.length(), (T1 + T2) * 0.998);
      d.normalize();
      A = Hp.clone().addScaledVector(d, len);
      const a = (T1 * T1 - T2 * T2 + len * len) / (2 * len);
      const h = Math.sqrt(Math.max(1e-5, T1 * T1 - a * a));
      const pole = v(lf(leg.pole ?? [0.25, 0, 1])).normalize();
      K = Hp.clone().addScaledVector(d, a).addScaledVector(pole.addScaledVector(d, -pole.dot(d)).normalize(), h);
    } else {
      K = Hp.clone().addScaledVector(v(lf(leg.thigh!)).normalize(), T1);
      A = K.clone().addScaledVector(v(lf(leg.shin!)).normalize(), T2);
    }
    const t = K.clone().sub(Hp);
    const sn = A.clone().sub(K);
    // Knees fold one way: the hinge is the body's own left-right line
    let hinge = new Vector3().crossVectors(sn, t);
    const own = X.clone().applyQuaternion(pq);
    if (hinge.length() < 0.012) hinge = own;
    else hinge.normalize();
    if (hinge.dot(own) < -0.2) hinge.negate();
    put('thigh' + side, Hp, align(t0, X, t, hinge), r('hip'));
    const shq = align(s0, X, sn, hinge);
    put('shin' + side, K, shq, r('knee'));
    const out = (leg.out ?? 8) * s;
    const footQ = rot(Y, p.turn ?? 0).multiply(rot(Z, p.roll ?? 0)).multiply(rot(Y, out)).multiply(rot(X, leg.toe ?? 0));
    put('foot' + side, A, footQ, r('ank'));
    const bendToe = Math.max(0, Math.min(50, (leg.toe ?? 0)));
    put('toe' + side, via('foot' + side, r('toe')), footQ.clone().multiply(rot(X, (leg.toe ?? 0) > 60 ? 0 : -bendToe)), r('toe'));
    feet.push(A);
    shins.push(K);
  }
  return { bones: R.bones.map((b) => M[b]), grips, chest: via('chest', R.chest), chestQ: cq, head: via('head', R.head), neck: via('neck', R.neck), feet, shins };
}

/** Blend two poses. Directions swing round, everything else slides. */
export function blend(a: Pose, b: Pose, k: number): Pose {
  const n = (x = 0, y = 0) => x + (y - x) * k;
  const pt = (x?: V3, y?: V3): V3 | undefined => (x && y ? [n(x[0], y[0]), n(x[1], y[1]), n(x[2], y[2])] : (x ?? y));
  const swing = (x?: V3, y?: V3): V3 | undefined => {
    if (!x || !y) return x ?? y;
    const p = v(x).normalize();
    const q = v(y).normalize();
    const w = Math.acos(Math.min(1, Math.max(-1, p.dot(q))));
    if (w < 1e-3) return x;
    const o = p.multiplyScalar(Math.sin((1 - k) * w)).addScaledVector(q, Math.sin(k * w));
    return [o.x, o.y, o.z];
  };
  const arm = (x: ArmPose, y: ArmPose): ArmPose => ({ hand: pt(x.hand, y.hand), pole: swing(x.pole, y.pole), upper: swing(x.upper, y.upper), fore: swing(x.fore, y.fore), grip: swing(x.grip, y.grip), flat: swing(x.flat, y.flat), face: swing(x.face, y.face), ...(x.curl != null || y.curl != null ? { curl: n(x.curl, y.curl) } : {}), ...(x.wrist != null || y.wrist != null ? { wrist: n(x.wrist, y.wrist) } : {}) });
  const leg = (x: LegPose, y: LegPose): LegPose => ({ foot: pt(x.foot, y.foot), pole: swing(x.pole, y.pole), thigh: swing(x.thigh, y.thigh), shin: swing(x.shin, y.shin), toe: n(x.toe, y.toe), out: n(x.out ?? 8, y.out ?? 8) });
  return {
    hip: pt(a.hip, b.hip)!, lean: n(a.lean, b.lean), turn: n(a.turn, b.turn), roll: n(a.roll, b.roll), side: n(a.side, b.side), tilt: n(a.tilt, b.tilt), look: n(a.look, b.look), bend: n(a.bend, b.bend), twist: n(a.twist, b.twist), head: n(a.head, b.head), shrug: n(a.shrug, b.shrug), squeeze: n(a.squeeze, b.squeeze),
    arm: arm(a.arm, b.arm), ...(a.armR && b.armR ? { armR: arm(a.armR, b.armR) } : {}), leg: leg(a.leg, b.leg), ...(a.legR && b.legR ? { legR: leg(a.legR, b.legR) } : {}),
  };
}

/** Where a barbell sits across the upper back. */
export const backBar = (s: Solved) => s.neck.clone().add(new Vector3(0, -0.045, -0.105).applyQuaternion(s.chestQ));

/** The body at one moment of a rep. With a bar on the back, the hands go to the bar. */
export function moment(m: { a: Pose; b: Pose; back?: boolean }, k: number): { pose: Pose; s: Solved } {
  const pose = blend(m.a, m.b, k);
  if (m.back) {
    const at = backBar(solve(pose));
    pose.arm = { ...pose.arm, hand: [0.47, at.y, at.z] };
  }
  return { pose, s: solve(pose) };
}
