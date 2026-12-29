/** The body file, unpacked, and its smooth surface. The coarse body is what gets shaped; this rounds it off. */
import rest from './rest.json';
import type { Joints } from './rig';

export interface Change {
  name: string;
  at: Uint16Array;
  /** Metres moved, x y z per point */
  by: Float32Array;
  J: Joints;
}
export interface BodyMesh {
  /** The average body, never changed */
  base: Float32Array;
  joints: Uint8Array;
  weights: Uint8Array;
  index: Uint16Array;
  /** Ways a body can change: fatter, leaner, wider here or there */
  changes: Change[];
}
export interface BodyFile {
  mesh: BodyMesh;
  quads: Uint16Array;
  masks: Uint8Array;
  shorts: Uint8Array;
  hollow: Uint8Array;
}

export function unpack(buf: ArrayBuffer): BodyFile {
  const n = rest.n;
  let o = 0;
  const take = (len: number) => new Uint8Array(buf, (o += len) - len, len);
  const q = new Int16Array(buf, 0, n * 3);
  o = Math.ceil((n * 6) / 4) * 4;
  const joints = take(n * 4);
  const weights = take(n * 4);
  const masks = take(n * rest.muscles.length);
  const shorts = take(n);
  const hollow = take(n);
  if (o % 2) o++;
  const quads = new Uint16Array(buf, o, rest.quads * 4);
  o += rest.quads * 8;
  const changes = rest.shapes.map((s) => {
    const at = new Uint16Array(buf, o, s.n);
    o += s.n * 2;
    const by = Float32Array.from(new Int8Array(buf, o, s.n * 3), (x) => (x / 127) * s.max);
    o += s.n * 3;
    if (o % 2) o++;
    return { name: s.name, at, by, J: s.J as unknown as Joints };
  });
  const index = new Uint16Array(rest.quads * 6);
  for (let i = 0; i < rest.quads; i++) {
    const [a, b, c, d] = quads.subarray(i * 4, i * 4 + 4);
    index.set([a, b, c, a, c, d], i * 6);
  }
  return { mesh: { base: Float32Array.from(q, (x) => x / 16000), joints, weights, index, changes }, quads, masks, shorts, hollow };
}

/** One round of Catmull-Clark: four times the faces, no corners in the outline. */
export function smoother(quads: Uint16Array, n: number) {
  const f = quads.length / 4;
  const seen = new Map<number, number>();
  const ends: number[] = [];
  const sides: number[] = [];
  const edgeOf = new Uint32Array(f * 4);
  for (let i = 0; i < f; i++) for (let k = 0; k < 4; k++) {
    const a = quads[i * 4 + k];
    const b = quads[i * 4 + ((k + 1) % 4)];
    const key = a < b ? a * 65536 + b : b * 65536 + a;
    let e = seen.get(key);
    if (e == null) {
      e = ends.length / 2;
      seen.set(key, e);
      ends.push(a, b);
      sides.push(i, -1);
    } else sides[e * 2 + 1] = i;
    edgeOf[i * 4 + k] = e;
  }
  const m = ends.length / 2;
  const total = n + m + f;
  const index = new (total > 65535 ? Uint32Array : Uint16Array)(f * 24);
  for (let i = 0; i < f; i++) for (let k = 0; k < 4; k++) {
    const v = quads[i * 4 + k];
    const e = n + edgeOf[i * 4 + k];
    const c = n + m + i;
    const p = n + edgeOf[i * 4 + ((k + 3) % 4)];
    index.set([v, e, c, v, c, p], (i * 4 + k) * 6);
  }
  /** In-between values, `size` numbers a point */
  const spread = (from: ArrayLike<number>, size: number): Float32Array => {
    const out = new Float32Array(total * size);
    for (let i = 0; i < n * size; i++) out[i] = from[i];
    for (let e = 0; e < m; e++) for (let s = 0; s < size; s++) out[(n + e) * size + s] = (from[ends[e * 2] * size + s] + from[ends[e * 2 + 1] * size + s]) / 2;
    for (let i = 0; i < f; i++) for (let s = 0; s < size; s++) {
      let t = 0;
      for (let k = 0; k < 4; k++) t += from[quads[i * 4 + k] * size + s];
      out[(n + m + i) * size + s] = t / 4;
    }
    return out;
  };
  const surface = (p: Float32Array): Float32Array => {
    const out = spread(p, 3);
    const face = new Float32Array(n * 3);
    const mid = new Float32Array(n * 3);
    const cnt = new Uint16Array(n);
    const rim = new Float32Array(n * 3);
    const rims = new Uint8Array(n);
    for (let i = 0; i < f; i++) for (let k = 0; k < 4; k++) {
      const v = quads[i * 4 + k];
      cnt[v]++;
      for (let s = 0; s < 3; s++) face[v * 3 + s] += out[(n + m + i) * 3 + s];
    }
    const mids = out.slice(n * 3, (n + m) * 3);
    for (let e = 0; e < m; e++) {
      const [a, b] = [ends[e * 2], ends[e * 2 + 1]];
      const open = sides[e * 2 + 1] < 0;
      for (const v of [a, b]) {
        if (open) rims[v]++;
        for (let s = 0; s < 3; s++) {
          mid[v * 3 + s] += mids[e * 3 + s];
          if (open) rim[v * 3 + s] += mids[e * 3 + s];
        }
      }
      if (!open) for (let s = 0; s < 3; s++) out[(n + e) * 3 + s] = (mids[e * 3 + s] * 2 + out[(n + m + sides[e * 2]) * 3 + s] + out[(n + m + sides[e * 2 + 1]) * 3 + s]) / 4;
    }
    for (let v = 0; v < n; v++) for (let s = 0; s < 3; s++) {
      const i = v * 3 + s;
      const c = cnt[v];
      if (rims[v] === 2) out[i] = p[i] / 2 + rim[i] / 4;
      else if (!rims[v] && c > 2) out[i] = (face[i] / c + (2 * mid[i]) / c + (c - 3) * p[i]) / c;
    }
    return out;
  };
  return { total, index, spread, surface };
}

/** Bone weights in between: blend both ends, keep the four strongest */
export function spreadBones(joints: Uint8Array, weights: Uint8Array, n: number, bones: number, s: ReturnType<typeof smoother>): { joints: Uint8Array; weights: Uint8Array } {
  const all = new Float32Array(n * bones);
  for (let i = 0; i < n * 4; i++) all[(i >> 2) * bones + joints[i]] += weights[i];
  const wide = s.spread(all, bones);
  const j = new Uint8Array(s.total * 4);
  const w = new Uint8Array(s.total * 4);
  for (let v = 0; v < s.total; v++) {
    let sum = 0;
    const got: number[] = [];
    for (let k = 0; k < 4; k++) {
      let best = 0;
      for (let b = 1; b < bones; b++) if (wide[v * bones + b] > wide[v * bones + best]) best = b;
      const x = wide[v * bones + best];
      wide[v * bones + best] = 0;
      j[v * 4 + k] = best;
      got.push(x);
      sum += x;
    }
    let left = 255;
    for (let k = 3; k > 0; k--) left -= w[v * 4 + k] = Math.round((got[k] / sum) * 255);
    w[v * 4] = left;
  }
  return { joints: j, weights: w };
}
