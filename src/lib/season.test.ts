import { describe, expect, it } from 'vitest';
import { isHotSeason } from './season';

describe('isHotSeason', () => {
  it('is hot in June and not in December', () => {
    expect(isHotSeason('2026-06-15')).toBe(true);
    expect(isHotSeason('2026-12-24')).toBe(false);
  });
});
