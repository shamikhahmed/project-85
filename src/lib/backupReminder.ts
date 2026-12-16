/** Nudge to save a backup file: all data lives on this device only. */
const LAST_KEY = 'p85-last-backup';
const SNOOZE_KEY = 'p85-backup-snooze';
const DAY = 86_400_000;

export const BACKUP_EVERY_DAYS = 14;
export const SNOOZE_DAYS = 3;
/** Never backed up: wait until there is something worth losing. */
export const MIN_ENTRIES = 20;

export interface BackupNudge {
  /** Whole days since the last backup, or null when there never was one. */
  days: number | null;
}

export function backupNudge(now: number, last: number | null, snoozedUntil: number | null, entries: number): BackupNudge | null {
  if (snoozedUntil != null && now < snoozedUntil) return null;
  if (last == null) return entries >= MIN_ENTRIES ? { days: null } : null;
  const days = Math.floor((now - last) / DAY);
  return days >= BACKUP_EVERY_DAYS ? { days } : null;
}

function read(key: string): number | null {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function write(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* private mode */
  }
}

export const currentNudge = (entries: number) => backupNudge(Date.now(), read(LAST_KEY), read(SNOOZE_KEY), entries);
export const markBackedUp = () => write(LAST_KEY, Date.now());
export const snoozeBackup = () => write(SNOOZE_KEY, Date.now() + SNOOZE_DAYS * DAY);

export function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // Safari can cancel the download when the URL is revoked straight away.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Ask the browser not to evict our data when the device runs low on space. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.();
  } catch {
    /* unsupported */
  }
}
