import { useEffect, useState } from 'react';
import { db } from '../data/db';
import * as repo from '../data/repository';
import { currentNudge, downloadFile, markBackedUp, snoozeBackup, type BackupNudge } from '../lib/backupReminder';
import { useAppStore } from '../store/useAppStore';

/** Today card: one tap saves a backup file. Shows only when one is due. */
export function BackupReminder() {
  const setToast = useAppStore((s) => s.setToast);
  const [nudge, setNudge] = useState<BackupNudge | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([db.foods.count(), db.weights.count(), db.workouts.count(), db.steps.count()])
      .then((n) => {
        if (!cancelled) setNudge(currentNudge(n.reduce((a, b) => a + b, 0)));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!nudge) return null;

  const save = async () => {
    setBusy(true);
    try {
      const backup = await repo.createBackup();
      downloadFile(`project85-backup-${backup.exportedAt.slice(0, 10)}.json`, JSON.stringify(backup, null, 2), 'application/json');
      markBackedUp();
      setNudge(null);
      setToast('JSON backup downloaded — keep this file safe');
    } catch {
      setToast('Backup failed — try again from Settings');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel stack" aria-labelledby="backup-title">
      <h2 id="backup-title" style={{ fontSize: 'var(--text-lg)' }}>
        Back up your data
      </h2>
      <p className="muted" style={{ margin: 0 }}>
        {nudge.days == null ? 'No backup on record yet.' : `Last backup was ${nudge.days} days ago.`} Your logs live only on
        this device — a lost phone or cleared browser deletes them.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          Save backup
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            snoozeBackup();
            setNudge(null);
          }}
        >
          Later
        </button>
      </div>
    </section>
  );
}
