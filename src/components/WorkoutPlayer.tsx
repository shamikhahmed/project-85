import { fromUnit, toUnit, unitOf } from '../domain/gym';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SUPERSET_GAP_SEC,
  buildPlayerSteps,
  holdSeconds,
  stepAnnouncement,
  type PlayerExercise,
  type PlayerStep,
} from '../domain/workoutPlayer';
import { formatClock } from '../domain/restTimer';
import { beep, speak, stopSpeaking } from '../lib/voice';
import { playerViewMotion } from '../lib/motion';
import { clearSpot, readSpot, saveSpot, workoutSig } from '../lib/playerResume';
import { CelebrationBurst } from './CelebrationBurst';
import { ExerciseMove } from './ExerciseMove';
import { HoldTimer } from './HoldTimer';
import './WorkoutPlayer.css';

interface Props {
  title: string;
  exercises: PlayerExercise[];
  /** Last logged weight per exercise name, to prefill. */
  lastKg: Record<string, number | undefined>;
  /** Names already logged today. */
  doneNames: string[];
  onLog: (name: string, kg: number | undefined, reps: number | undefined) => Promise<void>;
  /** The last set was completed (not called when the player is closed early). */
  onFinish?: () => void;
  onClose: () => void;
}

const VOICE_KEY = 'p85-player-voice';
/** Brief rest→set handoff before auto-advance (ms). */
const HANDOFF_MS = 520;

/** The other exercise in this step's superset. */
function partnerName(steps: PlayerStep[], step: PlayerStep): string {
  return steps.find((s) => s.group === step.group && s.exIndex !== step.exIndex)?.name ?? 'its partner';
}

function readVoice(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** Full-screen guided workout: one set at a time, big animation, rest countdown with voice. */
export function WorkoutPlayer({ title, exercises, lastKg, doneNames, onLog, onFinish, onClose }: Props) {
  const lang = 'en' as const;
  const reduce = useReducedMotion();
  const viewMotion = playerViewMotion(reduce);
  const steps = useMemo(() => buildPlayerSteps(exercises), [exercises]);
  const sig = workoutSig(title, exercises.map((e) => e.name));
  const [resumed, setResumed] = useState(() => readSpot(sig, steps.length) != null);
  const [idx, setIdx] = useState(() => {
    const spot = readSpot(sig, steps.length);
    if (spot != null) return spot;
    const i = steps.findIndex((s) => !doneNames.some((d) => d.toLowerCase() === s.name.toLowerCase()));
    return i < 0 ? 0 : i;
  });
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [voice, setVoice] = useState(readVoice);
  const [finished, setFinished] = useState(false);
  const [opened, setOpened] = useState(false);
  const [kg, setKg] = useState('');
  const [reps, setReps] = useState('');
  const [busy, setBusy] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  /** Last set done per exercise this session, to prefill the next set. */
  const lastDone = useRef(new Map<string, { kg: string; reps: string }>());
  const [startBurst, setStartBurst] = useState(false);
  const [endBurst, setEndBurst] = useState(false);
  const [setFlash, setSetFlash] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const lastBeep = useRef<number | null>(null);
  const handoffTimer = useRef<number | null>(null);
  const flashTimer = useRef<number | null>(null);
  const step = steps[idx];
  const next = steps[idx + 1];
  const left = restEnd == null ? 0 : Math.max(0, Math.ceil((restEnd - now) / 1000));
  const resting = restEnd != null;
  const closing = resting && !handoff && left > 0 && left <= 3;

  // keep screen on
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let closed = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const keepAwake = () => {
      // The system drops the lock whenever the app is hidden, so take it again on return.
      if (document.visibilityState !== 'visible') return;
      void nav.wakeLock
        ?.request('screen')
        .then((l) => {
          if (closed) void l.release().catch(() => undefined);
          else lock = l;
        })
        .catch(() => undefined);
    };
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    document.body.style.overflow = 'hidden';
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release().catch(() => undefined);
      document.body.style.overflow = '';
      stopSpeaking();
      if (handoffTimer.current != null) window.clearTimeout(handoffTimer.current);
      if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    };
  }, []);

  // remember the spot: a set being rested from is already done
  useEffect(() => {
    if (!opened) return;
    if (finished) clearSpot();
    else saveSpot(sig, Math.min(idx + (resting ? 1 : 0), steps.length - 1));
  }, [opened, finished, idx, resting, sig, steps.length]);

  // prefill weight when the step changes
  useEffect(() => {
    if (!step) return;
    const done = lastDone.current.get(step.name);
    const k = lastKg[step.name];
    setKg(done ? done.kg : k != null ? String(toUnit(step.name, k)) : '');
    setReps(done ? done.reps : '');
    setLogError(null);
  }, [step, lastKg]);

  // announce each new set (after begin)
  useEffect(() => {
    if (!opened || !step || !voice || resting || finished) return;
    speak(stepAnnouncement(step), undefined, lang);
  }, [idx, voice, resting, finished, step, lang, opened]);

  // rest countdown: tick, 3-2-1 beeps, handoff then auto-advance
  useEffect(() => {
    if (restEnd == null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [restEnd]);

  useEffect(() => {
    if (restEnd == null || handoff) return;
    if (left <= 3 && left > 0 && lastBeep.current !== left) {
      lastBeep.current = left;
      beep();
    }
    if (left === 0) {
      lastBeep.current = null;
      beep(true);
      setHandoff(true);
    }
  }, [left, restEnd, handoff]);

  useEffect(() => {
    if (!handoff) return;
    const ms = reduce ? 0 : HANDOFF_MS;
    handoffTimer.current = window.setTimeout(() => {
      setHandoff(false);
      setRestEnd(null);
      setIdx((i) => Math.min(i + 1, steps.length - 1));
    }, ms);
    return () => {
      if (handoffTimer.current != null) window.clearTimeout(handoffTimer.current);
    };
  }, [handoff, reduce, steps.length]);

  if (!step) return null;

  const begin = () => {
    beep();
    setOpened(true);
    setStartBurst(true);
  };

  const toggleVoice = () => {
    const v = !voice;
    setVoice(v);
    if (!v) stopSpeaking();
    try {
      localStorage.setItem(VOICE_KEY, v ? 'on' : 'off');
    } catch {
      /* private mode */
    }
  };

  const flashSet = () => {
    setSetFlash(true);
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setSetFlash(false), reduce ? 0 : 420);
  };

  const advanceFromRest = () => {
    if (handoffTimer.current != null) window.clearTimeout(handoffTimer.current);
    setHandoff(false);
    setRestEnd(null);
    setIdx((i) => Math.min(i + 1, steps.length - 1));
  };

  const completeSet = async () => {
    beep(); // unlocks audio on iPhone (inside a tap)
    if (step.logs) {
      const k = kg.trim() === '' ? undefined : fromUnit(step.name, Number(kg));
      const r = reps.trim() === '' ? undefined : Number(reps);
      const valid = (k == null || (Number.isFinite(k) && k >= 0 && k <= 500)) && (r == null || (Number.isInteger(r) && r >= 0 && r <= 100));
      if (!valid) {
        setLogError('Not logged: check the weight, and reps must be a whole number up to 100.');
        return;
      }
      setLogError(null);
      flashSet();
      // Kept so going back to fix this set (Edit set) shows what was entered.
      lastDone.current.set(step.name, { kg, reps });
      if ((k != null || r != null)) {
        setBusy(true);
        try {
          await onLog(step.name, k, r);
        } catch {
          setLogError('Could not save this set. Tap Log set to try again.');
          return;
        } finally {
          setBusy(false);
        }
      }
    } else {
      flashSet();
    }
    if (!next) {
      setFinished(true);
      setEndBurst(true);
      onFinish?.();
      if (voice) speak('Workout complete. Well done!', 'ورزش مکمل۔ شاباش!', lang);
      return;
    }
    setNow(Date.now());
    setHandoff(false);
    setRestEnd(Date.now() + step.restSec * 1000);
    if (voice) speak(`Rest ${step.restSec} seconds. Next: ${next.name === step.name ? next.setLabel : next.name}.`, undefined, lang);
  };

  const go = (d: number) => {
    if (handoffTimer.current != null) window.clearTimeout(handoffTimer.current);
    setHandoff(false);
    setRestEnd(null);
    setIdx((i) => Math.max(0, Math.min(steps.length - 1, i + d)));
  };

  // A circuit lists each move once per round; count the moves, and show progress as steps.
  const exCount = new Set(exercises.map((e) => e.name)).size;
  const circuit = exCount !== exercises.length;
  const switching = !!step.group && next?.group === step.group && next.exIndex !== step.exIndex && step.restSec <= SUPERSET_GAP_SEC;
  const progress = (idx + (resting ? 1 : 0)) / steps.length;
  const viewKey = finished ? 'done' : resting ? (handoff ? 'handoff' : 'rest') : `set-${idx}`;

  return (
    <div
      className={`player${setFlash ? ' set-flash' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${'Start workout'}: ${title}`}
    >
      <CelebrationBurst active={startBurst} onDone={() => setStartBurst(false)} />
      <CelebrationBurst active={endBurst} dense onDone={() => setEndBurst(false)} />

      {!opened && (
        <div className="player-open">
          <p className="player-kicker">Session</p>
          <h2>{title}</h2>
          <p className="muted">
            {resumed ? `You stopped at ${step.name} · ${step.setLabel}` : `${exCount} exercises · log as you go`}
          </p>
          <button type="button" className="btn btn-primary player-cta" onClick={begin}>
            {resumed ? 'Resume' : 'Begin'}
          </button>
          {resumed && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                clearSpot();
                setResumed(false);
                setIdx(0);
              }}
            >
              Start over
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Exit
          </button>
        </div>
      )}

      <header className="player-top">
        <button type="button" className="player-icon" onClick={onClose} aria-label={'Exit'}>
          ✕
        </button>
        <div className="player-title">
          <strong>{title}</strong>
          <span>
            {circuit ? `${idx + 1} / ${steps.length}` : `${step.exIndex + 1} / ${exCount}`}
          </span>
        </div>
        <button type="button" className="player-icon" onClick={toggleVoice} aria-pressed={voice} aria-label={'Voice'}>
          {voice ? '🔊' : '🔇'}
        </button>
      </header>
      <div className="player-bar" aria-hidden>
        <span style={{ width: `${Math.round((finished ? 1 : progress) * 100)}%` }} />
      </div>

      <div className="player-stage">
        <AnimatePresence mode="wait" initial={false}>
          {finished ? (
            <m.section
              key="done"
              className="player-main player-done"
              initial={viewMotion.initial}
              animate={viewMotion.animate}
              exit={viewMotion.exit}
              transition={viewMotion.transition}
            >
              <div className="player-done-mark" aria-hidden>
                <span />
              </div>
              <h2>Session complete</h2>
              <p className="player-done-line">{title}</p>
              <button type="button" className="btn btn-primary player-cta" onClick={onClose}>
                Done
              </button>
            </m.section>
          ) : resting ? (
            <m.section
              key={viewKey}
              className={`player-main player-rest${handoff ? ' handoff' : ''}${closing ? ' closing' : ''}${switching ? ' switching' : ''}`}
              initial={viewMotion.initial}
              animate={viewMotion.animate}
              exit={viewMotion.exit}
              transition={viewMotion.transition}
            >
              <div className="player-rest-ring" aria-hidden />
              <span className="player-kicker">
                {handoff
                  ? 'Ready · next set'
                  : switching
                    ? `Superset ${step.group} · switch`
                    : 'Rest'}
              </span>
              <div className="player-clock" aria-live="polite">
                {handoff ? 'GO' : formatClock(left)}
              </div>
              {handoff && <p className="player-handoff-cue">Up next. Tap Go when ready</p>}
              <div className="player-next">
                <span className="player-kicker">Up next</span>
                <ExerciseMove name={next!.name} size="sm" />
                <strong>{next!.name}</strong>
                <span className="muted">
                  {next!.setLabel} · {next!.reps}
                </span>
              </div>
              <div className={`player-row${handoff ? ' go-only' : ''}`}>
                {!handoff && (
                  <button type="button" className="btn" onClick={() => setRestEnd((e) => (e ?? Date.now()) + 15000)}>
                    +15s
                  </button>
                )}
                {!handoff && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setRestEnd(null);
                      setHandoff(false);
                    }}
                  >
                    Edit set
                  </button>
                )}
                <button type="button" className={`btn btn-primary${handoff ? ' player-go' : ''}`} onClick={advanceFromRest}>
                  {handoff ? 'Go' : 'Skip rest'}
                </button>
              </div>
            </m.section>
          ) : (
            <m.section
              key={viewKey}
              className="player-main"
              initial={viewMotion.initial}
              animate={viewMotion.animate}
              exit={viewMotion.exit}
              transition={viewMotion.transition}
            >
              <ExerciseMove key={step.name} name={step.name} />
              <div className="player-head">
                <h2>{step.name}</h2>
                <span className="muted">{step.muscle}</span>
                {step.group && (
                  <span className="player-ss">
                    Superset {step.group} · alternate with {partnerName(steps, step)}
                  </span>
                )}
              </div>
              <div className="player-dots" aria-label={`Set ${step.setNo} of ${step.setCount}`}>
                {Array.from({ length: step.setCount }, (_, i) => (
                  <span key={i} className={i + 1 < step.setNo ? 'done' : i + 1 === step.setNo ? 'now' : ''} />
                ))}
              </div>
              <div className="player-set">
                <span className="player-kicker">{step.setLabel}</span>
                <div className="player-reps">{step.reps}</div>
                <span className="muted">{step.guide}</span>
              </div>
              {holdSeconds(step.reps) != null && <HoldTimer key={idx} seconds={holdSeconds(step.reps)!} />}
              {step.logs && (
                <div className="player-log">
                  <Stepper label={unitOf(step.name)} value={kg} onChange={setKg} step={unitOf(step.name) === 'lb' ? 5 : 2.5} decimal />
                  <Stepper
                    label="reps"
                    value={reps}
                    onChange={setReps}
                    step={1}
                    placeholder={step.reps.split(/[-,\s]/)[0]}
                  />
                </div>
              )}
              {logError && (
                <p className="player-error" role="alert">
                  {logError}
                </p>
              )}
              {step.cue && <p className="player-cue">{step.cue}</p>}
            </m.section>
          )}
        </AnimatePresence>
      </div>

      {opened && !finished && !resting && (
        <footer className="player-foot">
          <button type="button" className="player-icon" onClick={() => go(-1)} disabled={idx === 0} aria-label={'Previous'}>
            ‹
          </button>
          <button type="button" className="btn btn-primary player-cta" disabled={busy} onClick={() => void completeSet()}>
            {step.logs ? 'Log set' : 'Done'} ✓
          </button>
          <button type="button" className="player-icon" onClick={() => go(1)} disabled={!next} aria-label={'Next'}>
            ›
          </button>
        </footer>
      )}
    </div>
  );
}

/** Number field with large − and + buttons, for one-handed use between sets. */
function Stepper({
  label,
  value,
  onChange,
  step,
  decimal,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  decimal?: boolean;
  placeholder?: string;
}) {
  const bump = (d: number) => {
    const base = value.trim() === '' ? Number(placeholder ?? 0) || 0 : Number(value);
    if (!Number.isFinite(base)) return;
    const n = Math.max(0, Math.round((base + d) * 100) / 100);
    onChange(String(n));
  };
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-row">
        <button type="button" className="stepper-btn" aria-label={`${label} minus ${step}`} onClick={() => bump(-step)}>
          −
        </button>
        <input
          aria-label={label}
          inputMode={decimal ? 'decimal' : 'numeric'}
          type="number"
          step={decimal ? '0.5' : '1'}
          min="0"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="stepper-btn" aria-label={`${label} plus ${step}`} onClick={() => bump(step)}>
          +
        </button>
      </div>
    </div>
  );
}
