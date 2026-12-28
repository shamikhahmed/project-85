import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../domain/exerciseLibrary';
import { SESSIONS } from '../domain/sessions';
import { MOVES, moveFor, pose, type Move, type P } from './figure';

const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('exercise figures', () => {
  it('limbs keep their length and stay in the picture through every movement', () => {
    for (const [id, m] of Object.entries(MOVES) as [string, Move][])
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        const d = pose(m, k);
        expect(dist(d.elbow, d.hand), `${id} forearm at ${k}`).toBeLessThan(31);
        expect(dist(d.hip, d.knee), `${id} thigh at ${k}`).toBeLessThan(47);
        for (const p of [d.head, d.hand, d.elbow, d.knee, d.foot]) {
          expect(p[0], `${id} x`).toBeGreaterThan(8);
          expect(p[0], `${id} x`).toBeLessThan(194);
          expect(p[1], `${id} y`).toBeGreaterThan(-2);
          expect(p[1], `${id} y`).toBeLessThan(196);
        }
      }
  });
  it('covers every exercise in the plan and most of the library', () => {
    const plan = [...new Set(Object.values(SESSIONS).flat().map((e) => e.name))];
    // These four keep the photo-style animation: our side view cannot show them.
    expect(plan.filter((n) => !moveFor(n)).sort()).toEqual(['Farmer carry', 'Hip abductor machine', 'Hip adductor machine', 'Wrist curl and reverse curl']);
    const got = LIBRARY.filter((e) => moveFor(e.name)).length;
    expect(got / LIBRARY.length).toBeGreaterThan(0.8);
  });
  it('picks the right movement', () => {
    expect(moveFor('Smith incline press')).toBe('inclinePress');
    expect(moveFor('Leg press calf raise')).toBe('calfRaise');
    expect(moveFor('Rope hammer curl')).toBe('curl');
    expect(moveFor('Seated leg curl')).toBe('legCurl');
    expect(moveFor('Wrist curl')).toBeNull();
  });
});
