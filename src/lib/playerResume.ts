/** Remembers the exact set in a workout, so a closed or killed app picks up where it stopped. */
const KEY = 'p85-player-spot';
const MAX_AGE = 4 * 3_600_000;

export interface PlayerSpot {
  /** Title plus exercise names: a changed workout never resumes at the wrong set. */
  sig: string;
  idx: number;
  at: number;
}

export const workoutSig = (title: string, names: string[]) => [title, ...names].join('|');

export function validSpot(raw: unknown, sig: string, steps: number, now: number): number | null {
  const s = raw as Partial<PlayerSpot> | null;
  if (!s || s.sig !== sig || typeof s.at !== 'number' || now - s.at > MAX_AGE || now < s.at) return null;
  return Number.isInteger(s.idx) && s.idx! > 0 && s.idx! < steps ? s.idx! : null;
}

export function readSpot(sig: string, steps: number): number | null {
  try {
    return validSpot(JSON.parse(localStorage.getItem(KEY) ?? 'null'), sig, steps, Date.now());
  } catch {
    return null;
  }
}

export function saveSpot(sig: string, idx: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ sig, idx, at: Date.now() } satisfies PlayerSpot));
  } catch {
    /* private mode */
  }
}

export function clearSpot() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}
