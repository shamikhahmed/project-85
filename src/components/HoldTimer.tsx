import { useEffect, useState } from 'react';
import { formatClock } from '../domain/restTimer';
import { beep } from '../lib/voice';

/** Countdown for a timed move in the player. Optional: Done works without it. Mount with a key per step. */
export function HoldTimer({ seconds }: { seconds: number }) {
  const [end, setEnd] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (end == null) return;
    const id = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        beep();
        setEnd(null);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [end]);

  const running = end != null;
  return (
    <button
      type="button"
      className={`player-hold${running ? ' running' : ''}`}
      onClick={() => {
        beep(); // unlocks audio on iPhone
        setLeft(seconds);
        setEnd(running ? null : Date.now() + seconds * 1000);
      }}
    >
      {running ? (
        <>
          <strong>{formatClock(left)}</strong> Stop
        </>
      ) : left === 0 ? (
        'Time. Run it again?'
      ) : (
        `Start ${formatClock(seconds)} timer`
      )}
    </button>
  );
}
