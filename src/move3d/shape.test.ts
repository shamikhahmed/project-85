// @ts-expect-error node types are not part of the app
import process from 'node:process';
// @ts-expect-error node types are not part of the app
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { JOINTS, setJoints } from './rig';
import { measure, mix, PLACES, shapeBody, type Figure } from './shape';
import { smoother, unpack } from './skin';
import rest from './rest.json';

const f = readFileSync('public/body.bin');
const file = unpack(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength));
const mesh = file.mesh;
afterAll(() => setJoints(JOINTS));

describe('his own body', () => {
  it('stays the average one until he measures something', () => {
    expect(shapeBody(mesh, { heightCm: 185, cm: {} }).pos).toEqual(mesh.base);
  });
  const bodies: [string, Figure][] = [
    ['softer', { heightCm: 185, cm: { neck: 41, shoulders: 124, chest: 108, waist: 98, navel: 104, abdomen: 106, hips: 106, armL: 35, armR: 36, forearmL: 29, forearmR: 30, thighL: 59, thighR: 60, calfL: 39, calfR: 39 } }],
    ['v shape', { heightCm: 185, cm: { neck: 40, shoulders: 130, chest: 112, waist: 80, navel: 83, hips: 97, armL: 40, armR: 40, thighL: 58, thighR: 58 } }],
    ['one number', { heightCm: 170, cm: { navel: 95 } }],
  ];
  it.each(bodies)('%s: a tape around the figure reads what he typed', (_, fig) => {
    const r = shapeBody(mesh, fig);
    const got = measure(mesh, r.pos, fig.heightCm!, r.J);
    for (const p of PLACES) if (fig.cm[p]) expect(Math.abs(got[p] - fig.cm[p]!), `${p}: ${got[p].toFixed(1)} for ${fig.cm[p]}`).toBeLessThan(1);
    expect(r.pos.every(Number.isFinite)).toBe(true);
  });
  it('weight alone makes the figure heavier or lighter', () => {
    const at = (kg: number) => {
      const r = shapeBody(mesh, { heightCm: 185, kg, cm: {} });
      return measure(mesh, r.pos, 185, r.J);
    };
    const [a, b] = [at(80), at(95)];
    expect(a.kg).toBeCloseTo(80, -0.5);
    expect(b.kg).toBeCloseTo(95, -0.5);
    expect(b.navel).toBeGreaterThan(a.navel + 4);
  });
  it('the smooth surface keeps the size', () => {
    const s = smoother(file.quads, rest.n);
    const p = s.surface(mesh.base);
    expect(p.every(Number.isFinite)).toBe(true);
    expect(p.length).toBe(s.total * 3);
  });
  // Run with TABLE=1 after the body file changes
  it.runIf(process.env.TABLE)('writes how much each change adds to each tape', () => {
    const none = rest.shapes.map(() => 0);
    const zero = measure(mesh, mesh.base, 185);
    const per: Record<string, number[]> = Object.fromEntries(Object.keys(zero).map((k) => [k, []]));
    rest.shapes.forEach((_, i) => {
      const b = mix(mesh, none.map((_, j) => (j === i ? 0.5 : 0)));
      const got = measure(mesh, b.pos, 185, b.J);
      for (const k of Object.keys(per)) per[k].push(Math.round((got[k as 'kg'] - zero[k as 'kg']) * 200) / 100);
    });
    writeFileSync('src/move3d/shapes.json', JSON.stringify({ zero, per }));
  });
});
