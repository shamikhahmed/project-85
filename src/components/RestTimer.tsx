import { haptic } from '../lib/haptic';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { formatClock, secondsLeft } from '../domain/restTimer';
import { restTimerMotion } from '../lib/motion';

export type RestState = { endsAt: number; total: number; label: string } | null;

/** Short double beep + vibration when rest ends (vibration is ignored where unsupported). */
function signalDone() {
  try {
    haptic([200, 100, 200]);
  } catch {
    // ignore
  }
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.25].forEach((at) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.2);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // ignore
  }
}

/**
 * Floating rest hero above the tab bar. Enter/exit animate; done state is a
 * handoff cue ("next set") — never blocks logging or dismiss.
 */
export function RestTimer({
  rest,
  onChange,
}: {
  rest: RestState;
  onChange: (next: RestState) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const signalled = useRef<number | null>(null);
  const reduce = useReducedMotion();
  const motionProps = restTimerMotion(reduce);

  useEffect(() => {
    if (!rest) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [rest]);

  const left = rest ? secondsLeft(rest.endsAt, now) : 0;

  useEffect(() => {
    if (rest && left === 0 && signalled.current !== rest.endsAt) {
      signalled.current = rest.endsAt;
      signalDone();
    }
  }, [rest, left]);

  const done = Boolean(rest && left === 0);
  const pct = rest && rest.total > 0 ? Math.min(100, ((rest.total - left) / rest.total) * 100) : 100;
  // Final 3s: subtle urgency ring (CSS); reduced motion collapses via tokens.
  const closing = Boolean(rest && !done && left > 0 && left <= 3);

  return (
    <AnimatePresence>
      {rest && (
        <m.div
          key={rest.endsAt}
          className={`rest-timer${done ? ' done' : ''}${closing ? ' closing' : ''}`}
          role="timer"
          aria-live="polite"
          initial={motionProps.initial}
          animate={motionProps.animate}
          exit={motionProps.exit}
          transition={motionProps.transition}
        >
          <div className="rest-timer-bar" style={{ width: `${pct}%` }} aria-hidden />
          <div className="rest-timer-ring" aria-hidden />
          <div className="rest-timer-body">
            <div className="rest-timer-text">
              <span className="rest-timer-label">
                {done ? 'Rest done · next set' : `Rest · ${rest.label}`}
              </span>
              <span className="rest-timer-clock mono">{formatClock(left)}</span>
              {done && <span className="rest-timer-handoff">Ready when you are</span>}
            </div>
            {!done && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onChange({ ...rest, endsAt: rest.endsAt + 30_000, total: rest.total + 30 })}
              >
                +30s
              </button>
            )}
            <button type="button" className={`btn${done ? ' btn-primary' : ''}`} onClick={() => onChange(null)}>
              {done ? 'Next' : 'Skip'}
            </button>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
