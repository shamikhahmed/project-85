import { describe, expect, it } from 'vitest';
import { rolledDate } from './dayRollover';

describe('day rollover', () => {
  it('moves to the new day when the app was left on today', () => {
    expect(rolledDate('2026-12-15', '2026-12-15', '2026-12-16')).toBe('2026-12-16');
  });
  it('stays put on the same day, or when another date was picked', () => {
    expect(rolledDate('2026-12-15', '2026-12-15', '2026-12-15')).toBeNull();
    expect(rolledDate('2026-12-10', '2026-12-15', '2026-12-16')).toBeNull();
  });
});
