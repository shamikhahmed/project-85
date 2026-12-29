// @ts-expect-error node types are not part of the app
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import rest from './rest.json';
import { setShoulders } from './rig';
import { measure, PLACES, shapeBody, type BodyMesh, type Figure } from './shape';

const f = readFileSync('public/body.bin');
const buf = f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength);
const n = rest.n;
let o = Math.ceil((n * 6) / 4) * 4;
const joints = new Uint8Array(buf, o, n * 4);
const weights = new Uint8Array(buf, (o += n * 4), n * 4);
o += n * 4 + n * rest.muscles.length + n * 2;
if (o % 2) o++;
const mesh: BodyMesh = { base: Float32Array.from(new Int16Array(buf, 0, n * 3), (x) => x / 16000), joints, weights, index: new Uint16Array(buf, o, rest.tris * 3) };
afterAll(() => setShoulders(0));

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
    const got = measure(mesh, r.pos, fig.heightCm!, r.shift);
    for (const p of PLACES) if (fig.cm[p]) expect(Math.abs(got[p] - fig.cm[p]!), `${p}: ${got[p].toFixed(1)} for ${fig.cm[p]}`).toBeLessThan(1);
    expect(r.pos.every(Number.isFinite)).toBe(true);
  });
  it('knows its own average size', () => {
    setShoulders(0);
    const m = measure(mesh, mesh.base, 185);
    writeFileSync('/tmp/avg.txt', Object.entries(m).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
    expect(m.waist).toBeGreaterThan(60);
  });
});
