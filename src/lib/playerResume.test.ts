import { describe, expect, it } from 'vitest';
import { validSpot, workoutSig } from './playerResume';

const NOW = 1_000 * 3_600_000;
const sig = workoutSig('Push', ['Bench press', 'Dips']);

describe('workout resume', () => {
  it('returns to the saved set of the same workout', () => {
    expect(validSpot({ sig, idx: 5, at: NOW - 60_000 }, sig, 20, NOW)).toBe(5);
  });
  it('ignores another workout, an old one, and bad data', () => {
    expect(validSpot({ sig: workoutSig('Push', ['Dips']), idx: 5, at: NOW }, sig, 20, NOW)).toBeNull();
    expect(validSpot({ sig, idx: 5, at: NOW - 5 * 3_600_000 }, sig, 20, NOW)).toBeNull();
    expect(validSpot({ sig, idx: 20, at: NOW }, sig, 20, NOW)).toBeNull();
    expect(validSpot({ sig, idx: 1.5, at: NOW }, sig, 20, NOW)).toBeNull();
    expect(validSpot(null, sig, 20, NOW)).toBeNull();
    expect(validSpot('x', sig, 20, NOW)).toBeNull();
  });
});
