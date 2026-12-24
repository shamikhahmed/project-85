import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Opens the app afresh: setup runs once per launch, so each launch needs its own modules. */
async function launch(wipe: boolean) {
  vi.resetModules();
  const { db } = await import('./db');
  if (wipe) {
    await db.open();
    await Promise.all(db.tables.map((table) => table.clear()));
  }
  const repo = await import('./repository');
  await repo.getSettings();
  return { db, repo };
}

/** A backup made on the old phone, then a new phone that has only its default settings. */
async function backupThenNewPhone() {
  const old = await launch(true);
  await old.repo.updateSettings({ heightCm: 150, birthYear: 1975 });
  await old.repo.upsertPrimaryWeight({ date: '2026-12-01', weightKg: 80, isEstimate: false });
  const backup: unknown = JSON.parse(JSON.stringify(await old.repo.createBackup()));
  old.db.close();
  await new Promise((done) => setTimeout(done, 5));
  return { backup, ...(await launch(true)) };
}

describe('restore on a new phone (merge, the default)', () => {
  beforeEach(() => vi.resetModules());

  it('brings back the profile, not only the entries', async () => {
    const { backup, db, repo } = await backupThenNewPhone();
    expect((await repo.getSettings()).heightCm).not.toBe(150);
    await repo.restoreBackup(backup);
    const settings = await repo.getSettings();
    expect(settings.heightCm).toBe(150);
    expect(settings.birthYear).toBe(1975);
    expect(await db.weights.count()).toBe(1);
  });

  it('keeps newer settings on a phone already in use', async () => {
    const { backup, db, repo } = await backupThenNewPhone();
    await repo.updateSettings({ heightCm: 172 });
    await repo.upsertPrimaryWeight({ date: '2026-12-02', weightKg: 79, isEstimate: false });
    await repo.restoreBackup(backup);
    expect((await repo.getSettings()).heightCm).toBe(172);
    expect(await db.weights.count()).toBe(2);
  });

  it('gives the same rows when the same backup is restored twice', async () => {
    const { backup, db, repo } = await backupThenNewPhone();
    await repo.restoreBackup(backup);
    await repo.restoreBackup(backup);
    expect(await db.weights.count()).toBe(1);
  });
});
