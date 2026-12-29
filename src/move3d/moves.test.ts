import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../domain/exerciseLibrary';
import { SESSIONS } from '../domain/sessions';
import plan from '../domain/trainingPlan.json';
import { QUICK_WORKOUTS } from '../domain/quickWorkouts';
import { SQUASH_COOLDOWN, SQUASH_DRILLS, SQUASH_WARMUP } from '../domain/squash';
import { move3dFor } from './names';
import { MOVES3D, type Move3D } from './poses';
import { moment } from './rig';

describe('3D movements', () => {
  it('has one for every exercise, warm-up, stretch and drill, and a still for each', () => {
    const names = [...new Set([...LIBRARY.map((e) => e.name), ...Object.values(SESSIONS).flat().flatMap((e) => [e.name, e.blockB ?? '']).filter(Boolean),
      ...(['warmupBase', 'warmupUpper', 'warmupLower', 'cooldownUpper', 'cooldownLower'] as const).flatMap((k) => (plan as unknown as Record<string, string[][]>)[k].map((r) => r[0])),
      ...QUICK_WORKOUTS.flatMap((w) => w.moves.map((m) => m.name)), ...[...SQUASH_WARMUP, ...SQUASH_COOLDOWN].map((r) => r[0]), ...SQUASH_DRILLS.map((d) => d.name)])];
    const none = names.filter((n) => !move3dFor(n));
    expect(none).toEqual([]);
    const stills = Object.keys(import.meta.glob('../../public/moves/*.webp')).map((p) => p.split('/').pop()!.replace('.webp', ''));
    expect(stills.sort()).toEqual(Object.keys(MOVES3D).sort());
  });
  it('never reads a word inside another word', () => {
    // "crunch" has "run" in it, and used to show a man walking
    expect(move3dFor('Crunch')).toBe('floorCrunch');
    expect(move3dFor('Cable crunch')).toBe('crunch');
    expect(move3dFor('Pallof press')).toBe('pallof');
    expect(move3dFor('Cable glute kickback')).toBe('gluteKick');
  });
  it.each(Object.entries(MOVES3D))('%s: hands stay on the bar and nothing breaks', (_, m0) => {
    const m = m0 as Move3D;
    let before: number[] | null = null;
    for (let i = 0; i <= 20; i++) {
      const { pose: p, s } = moment(m, i / 20);
      for (const b of s.bones) expect(b.elements.every(Number.isFinite)).toBe(true);
      if (p.arm.hand) {
        // Within a hand's width of where the grip should be, so arms never stretch or let go
        expect(Math.hypot(s.grips[0].p.x - p.arm.hand[0], s.grips[0].p.y - p.arm.hand[1], s.grips[0].p.z - p.arm.hand[2])).toBeLessThan(0.095);
      }
      // No jumps between frames
      const now = [...s.grips.flatMap((g) => g.p.toArray()), ...s.shins.flatMap((k) => k.toArray())];
      if (before) now.forEach((x, k) => expect(Math.abs(x - before![k])).toBeLessThan(0.22));
      before = now;
      expect(Math.min(s.feet[0].y, s.feet[1].y)).toBeGreaterThan(0.03);
    }
  });
});
