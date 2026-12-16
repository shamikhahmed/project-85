import { describe, expect, it } from 'vitest';
import { backupNudge } from './backupReminder';

const DAY = 86_400_000;
const NOW = 100 * DAY;

describe('backup reminder', () => {
  it('waits for real data when there was never a backup', () => {
    expect(backupNudge(NOW, null, null, 5)).toBeNull();
    expect(backupNudge(NOW, null, null, 20)).toEqual({ days: null });
  });
  it('comes back two weeks after the last backup', () => {
    expect(backupNudge(NOW, NOW - 13 * DAY, null, 99)).toBeNull();
    expect(backupNudge(NOW, NOW - 14 * DAY, null, 99)).toEqual({ days: 14 });
  });
  it('stays quiet while snoozed', () => {
    expect(backupNudge(NOW, null, NOW + DAY, 99)).toBeNull();
    expect(backupNudge(NOW, null, NOW - DAY, 99)).toEqual({ days: null });
  });
});
