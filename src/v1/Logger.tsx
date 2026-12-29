import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as repo from '../data/repository';
import { fallbackFor, orderedAlternatives, SWAP_REASONS, type SwapReason } from '../domain/exerciseSwap';
import { formatClock } from '../domain/restTimer';
import { fromUnit, loadText, toUnit, unitOf } from '../domain/gym';
import { haptic } from '../lib/haptic';
import { drawShare, sendShare } from './share';
import { isNewBest, progressionHint } from '../lib/trainingLog';
import { beep } from '../lib/voice';
import type { SetKind, WorkoutEntry } from '../domain/types';
import { useAppStore } from '../store/useAppStore';
import { isNear, move3dFor, stillOf } from '../move3d/names';
import { liveExercise, modelNow, targetFor, todayFor, type CoachData } from '../coach/app';
import { liftOf, step } from '../coach/kit';
import { nextSet, prescribe } from '../coach/prescribe';
import { hardCount, lastSets, matchLast, num, plates, problem, saveLive, toExercises, volume, warmupSteps, type LiveSession, type LiveSet } from './live';
import { Count, Icon, Sheet, useAwake } from './parts';

const KIND: Record<SetKind, { short: string; label: string; hint: string }> = {
  warmup: { short: 'W', label: 'Warm-up', hint: 'Not counted' },
  work: { short: '', label: 'Working set', hint: 'Counted' },
  drop: { short: 'D', label: 'Drop set', hint: 'Lighter, straight after' },
  failure: { short: 'F', label: 'To failure', hint: 'No reps left' },
};

const Body3D = lazy(() => import('../move3d/Body3D'));
export function Demo({ name, still }: { name: string; still?: boolean }) {
  const id = move3dFor(name);
  if (id && still) return <img className="still" src={stillOf(id)} alt="" loading="lazy" width={56} height={56} />;
  if (id) return <><Suspense fallback={<div className="b3"><img src={stillOf(id)} alt="" /></div>}><Body3D id={id} label={name} /></Suspense>{isNear(name) && <span className="near">Same movement, different equipment</span>}</>;
  return null;
}

function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [on]);
  return now;
}

export function Logger({ start, dayKey, history, coach, onClose, onSaved }: { start: LiveSession; dayKey: string; history: WorkoutEntry[]; coach?: CoachData | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const setToast = useAppStore((s) => s.setToast);
  const [live, setLive] = useState(start);
  const [rest, setRest] = useState<{ endsAt: number; secs: number } | null>(null);
  const [sheet, setSheet] = useState<null | { kind: 'set'; i: number } | { kind: 'swap' } | { kind: 'plates' } | { kind: 'leave' }>(null);
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  /** The set just done, so one tap can say how it felt */
  const [feel, setFeel] = useState<{ at: number; i: number; said: number | null } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const beeped = useRef(0);
  const top = useRef<HTMLDivElement>(null);
  const now = useNow(!ending);
  useAwake();

  useEffect(() => {
    saveLive(live);
  }, [live]);
  // The page behind must not scroll or take taps.
  useEffect(() => {
    const root = document.getElementById('root');
    const y = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    return () => {
      document.body.style.overflow = y;
      root?.removeAttribute('inert');
    };
  }, []);

  const ex = live.exercises[live.at];
  const edit = (fn: (s: LiveSession) => void) =>
    setLive((s) => {
      const next = structuredClone(s);
      fn(next);
      return next;
    });
  const setSet = (i: number, patch: Partial<LiveSet>) => {
    setError(null);
    edit((s) => Object.assign(s.exercises[s.at].sets[i], patch));
  };

  // The clock ticks twice a second, so a rest just started could read a second long.
  const left = rest ? Math.min(rest.secs, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  useEffect(() => {
    if (!rest || beeped.current === rest.endsAt) return;
    if (left <= 0) {
      beeped.current = rest.endsAt;
      beep(true);
      haptic([120, 60, 120]);
    }
  }, [left, rest]);
  const over = rest != null && left <= 0;
  useEffect(() => {
    if (!over) return;
    const t = window.setTimeout(() => setRest(null), 4000);
    return () => window.clearTimeout(t);
  }, [over]);

  const smart = !!(coach && live.coach);
  /** Numbers for the sets still to do on this exercise, from the ones already done. */
  const retune = (s: LiveSession) => {
    const e = s.exercises[s.at];
    if (!coach || !e.range) return;
    const done = toExercises({ ...s, exercises: [e] })[0]?.setLogs ?? [];
    const n = nextSet(coach.model, e.name, e.range, done, todayFor(coach, e.name));
    if (!n) return;
    for (const x of e.sets) {
      if (x.done || x.kind !== 'work' || x.own) continue;
      x.kg = n.kg == null ? '' : String(n.kg);
      x.reps = String(n.reps);
      x.plan = { ...(n.kg == null ? {} : { kg: n.kg }), reps: n.reps };
    }
    setTip(n.why || null);
  };
  const go = (at: number) => {
    setError(null);
    setFeel(null);
    setTip(null);
    edit((s) => {
      s.at = at;
      const e = s.exercises[at];
      // An exercise not started yet takes in what today has shown so far.
      if (!coach || !s.coach || !e.range || e.sets.some((x) => x.done || x.own)) return;
      const t = targetFor(coach, e.name, e.range, modelNow(coach, s));
      for (const x of e.sets) if (x.kind === 'work') {
        x.kg = t.kg == null ? '' : String(t.kg);
        x.reps = String(t.reps);
        x.plan = { ...(t.kg == null ? {} : { kg: t.kg }), reps: t.reps };
      }
      e.move = t.move;
      if (!e.why || !/outgrown|angle/.test(e.why)) {
        const was = targetFor(coach, e.name, e.range);
        e.why = was.kg != null && t.kg != null && was.kg !== t.kg ? `${t.kg > was.kg ? 'Up' : 'Down'} from ${loadText(e.name, was.kg)}, from what you lifted just now` : t.why;
      }
    });
    top.current?.scrollTo({ top: 0 });
  };

  const tick = (i: number) => {
    const s = ex.sets[i];
    if (s.done) return setSet(i, { done: false });
    const bad = problem(s);
    if (bad) return setError(bad);
    setSet(i, { done: true });
    haptic(15);
    setTip(null);
    setFeel(s.kind === 'warmup' ? null : { at: live.at, i, said: null });
    // The next unfinished set starts from what was just lifted, unless it has its own numbers.
    edit((l) => {
      const n = l.exercises[l.at].sets[i + 1];
      if (n && !n.done && !n.kg && s.kind !== 'warmup' && n.kind !== 'drop') n.kg = s.kg;
      if (smart && s.kind === 'work') retune(l);
    });
    const nextIsDrop = ex.sets[i + 1]?.kind === 'drop';
    const lastOne = live.exercises.every((e, a) => e.sets.every((x, b) => x.done || (a === live.at && b === i)));
    const secs = s.kind === 'warmup' ? Math.min(60, ex.restSec) : ex.restSec;
    if (!nextIsDrop && !lastOne && !live.seen) setRest({ endsAt: Date.now() + secs * 1000, secs });
    if (s.kind !== 'warmup' && isNewBest(history, ex.name, live.date, num(s.kg), num(s.reps))) setToast(`New best: ${loadText(ex.name, num(s.kg) ?? 0)} × ${s.reps}`);
  };

  const doneSets = live.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
  const totalSets = live.exercises.reduce((t, e) => t + e.sets.length, 0);
  const current = ex.sets.findIndex((s) => !s.done);
  const last = live.at === live.exercises.length - 1;
  const allDone = doneSets === totalSets;
  const kit = liftOf(ex.name).kit;
  const unit = unitOf(ex.name);
  /** Plus and minus change every set still to do, one step on his gym's rack at a time. */
  const nudge = (kg: 0 | 1 | -1, reps: number) => {
    haptic(8);
    edit((s) => {
      for (const x of s.exercises[s.at].sets) {
        if (x.done || x.kind !== 'work') continue;
        if (kg) x.kg = String(step(num(x.kg) ?? 0, kit, kg));
        if (reps) x.reps = String(Math.max(1, (num(x.reps) ?? 0) + reps));
        x.own = true;
      }
    });
  };
  const todo = ex.sets.find((s) => !s.done && s.kind === 'work');
  const say = (rpe: number) => {
    if (!feel) return;
    haptic(12);
    setFeel({ ...feel, said: rpe });
    edit((s) => {
      s.exercises[feel.at].sets[feel.i].rpe = rpe;
      if (smart && s.at === feel.at) retune(s);
    });
  };
  const all = () => {
    haptic([15, 40, 15]);
    edit((s) => s.exercises[s.at].sets.forEach((x) => { if (!problem(x)) x.done = true; }));
    setFeel(null);
    setRest(null);
  };

  if (ending)
    return createPortal(
      <Finish live={live} coach={coach ?? null} endedAt={ending} history={history} onBack={() => setEnding(null)} onSaved={async () => { saveLive(null); await onSaved(); onClose(); }} />,
      document.body,
    );

  const best = [...ex.last].filter((s) => s.kind !== 'warmup').sort((a, b) => (b.kg ?? 0) - (a.kg ?? 0))[0];
  const hint = best?.kg != null ? progressionHint({ weightKg: best.kg, reps: best.reps, date: '' }, ex.target) : 'First time here: pick a weight you could lift one or two more times.';
  let work = 0;
  return createPortal(
    <div className="v-live" ref={top} role="dialog" aria-modal="true" aria-label={`${live.title} workout`}>
      <div className="v-live-in">
        <div className="v-live-top">
          <div className="v-row">
            <button type="button" className="v-round" aria-label="Leave the workout" onClick={() => (doneSets ? setSheet({ kind: 'leave' }) : (saveLive(null), onClose()))}>
              <Icon n="close" />
            </button>
            <div className="mid">
              <strong>{live.title}</strong>
              <span className="v-sub">
                {live.seen ? live.date.split('-').reverse().slice(0, 2).join('/') : formatClock(Math.floor((now - Date.parse(live.startedAt)) / 1000))} · {doneSets} of {totalSets} sets
              </span>
            </div>
            <button type="button" className="v-btn" disabled={!doneSets} onClick={() => setEnding(new Date().toISOString())} style={{ padding: '0 16px' }}>
              Finish
            </button>
          </div>
          <div className="v-steps">
            {live.exercises.map((e, i) => {
              const d = e.sets.filter((s) => s.done).length;
              return (
                <button key={i} type="button" className={d === e.sets.length ? 'full' : d ? 'part' : ''} aria-current={i === live.at || undefined} aria-label={`Exercise ${i + 1}, ${e.name}, ${d} of ${e.sets.length} sets done`} onClick={() => go(i)}>
                  <i />
                </button>
              );
            })}
          </div>
        </div>

        <div className="v-stage"><Demo name={ex.name} /></div>
        <div className="v-row top">
          <div>
            <h2 style={{ fontSize: '1.375rem', letterSpacing: '-0.02em' }}>{ex.name}</h2>
            <p className="v-sub">{ex.muscle}{ex.extra ? '. Added because it is behind this week' : ''}</p>
          </div>
          <button type="button" className="v-round" aria-label="Machine busy? Swap this exercise" onClick={() => setSheet({ kind: 'swap' })}>
            <Icon n="swap" />
          </button>
        </div>
        {todo ? (
          <div className={`v-ask ${tip ? 'new' : ''}`}>
            <button type="button" className="v-round" aria-label="Lighter" disabled={!num(todo.kg)} onClick={() => nudge(-1, 0)}>−</button>
            <div aria-live="polite">
              <span className="v-num">{todo.kg ? <>{toUnit(ex.name, num(todo.kg) ?? 0)}<small>{unit}</small></> : ex.timed ? 'Hold' : 'Body'} <i>×</i> {todo.reps}{ex.timed && <small>s</small>}</span>
              <span className="v-sub">{tip ?? ex.why ?? hint}</span>
            </div>
            <button type="button" className="v-round" aria-label="Heavier" onClick={() => nudge(1, 0)}>+</button>
          </div>
        ) : (
          <p className="v-ask done"><Icon n="check" /> All sets done</p>
        )}

        <div>
          <div className="v-grid-head" aria-hidden>
            <span>Set</span>
            <span>Last time</span>
            <span>{unit}</span>
            <span>Reps</span>
            <span>RPE</span>
            <span />
          </div>
          {ex.sets.map((s, i) => {
            if (s.kind !== 'warmup' && s.kind !== 'drop') work++;
            const label = KIND[s.kind].short || String(work);
            const nth = ex.sets.slice(0, i).filter((x) => (x.kind === 'warmup') === (s.kind === 'warmup') && (s.kind !== 'drop' || x.kind === 'drop')).length;
            const prev = matchLast(ex.last, s.kind, nth);
            const own = ex.last.length > nth && prev;
            return (
              <div key={i} className={`v-set${s.done ? ' done' : ''}`} role="group" aria-label={`Set ${i + 1}, ${KIND[s.kind].label}`}>
                <button type="button" className={`kind ${s.kind}`} aria-label={`${KIND[s.kind].label}. Change type or remove`} onClick={() => setSheet({ kind: 'set', i })}>
                  {label}
                </button>
                <button type="button" className="prev" disabled={!own || s.done} aria-label={own ? `Last time ${prev.kg == null ? 'bodyweight' : loadText(ex.name, prev.kg)} for ${prev.reps} reps. Use it` : 'No earlier set'} onClick={() => prev && setSet(i, { kg: prev.kg == null ? '' : String(prev.kg), reps: String(prev.reps ?? '') })}>
                  {own ? `${prev.kg == null ? '' : `${toUnit(ex.name, prev.kg)} × `}${prev.reps ?? '–'}` : '–'}
                </button>
                <LoadInput name={ex.name} label={`Set ${i + 1} weight in ${unit === 'lb' ? 'pounds' : 'kg'}`} kg={s.kg} disabled={s.done} onKg={(kg) => setSet(i, { own: true, kg })} />
                <input inputMode="numeric" enterKeyHint="done" aria-label={`Set ${i + 1} reps`} value={s.reps} placeholder="–" maxLength={3} disabled={s.done} onFocus={(e) => e.target.select()} onChange={(e) => setSet(i, { own: true, reps: e.target.value.replace(/\D/g, '') })} />
                <button type="button" className="rpe" aria-label={s.rpe ? `Effort ${s.rpe} out of 10. Change` : 'Add effort out of 10'} onClick={() => setSheet({ kind: 'set', i })}>
                  {s.rpe ?? '–'}
                </button>
                <button type="button" className="v-check" aria-pressed={s.done} aria-label={s.done ? `Set ${i + 1} done. Undo` : `Set ${i + 1} done`} onClick={() => tick(i)}>
                  <Icon n="check" size={22} />
                </button>
              </div>
            );
          })}
        </div>
        {error && <p className="v-error" role="alert">{error}</p>}
        <div className="v-chips">
          {ex.sets.filter((x) => !x.done).length > 1 && <button type="button" className="v-btn" onClick={all}>Did them all</button>}
          <button type="button" className="v-btn" onClick={() => nudge(0, 1)} aria-label="One more rep on the sets left">+1 rep</button>
          <button type="button" className="v-btn" onClick={() => edit((s) => { const e = s.exercises[s.at]; const p = e.sets.at(-1); e.sets.push({ kind: 'work', kg: p?.kg ?? '', reps: p?.reps ?? '', rpe: null, done: false }); })}>
            Add set
          </button>
          {unit === 'kg' && kit !== 'dumbbell' && kit !== 'body' && <button type="button" className="v-btn" onClick={() => setSheet({ kind: 'plates' })}>Plates</button>}
        </div>
      </div>

      {rest && !over ? (
        <div className="v-dock rest">
          {feel && feel.at === live.at && (
            <div className="v-feel" role="radiogroup" aria-label="How was that set?">
              {([[6, 'Easy'], [8, 'Just right'], [10, 'All I had']] as const).map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={feel.said === v} onClick={() => say(v)}>{l}</button>)}
            </div>
          )}
          <span className="v-num clock" role="timer" aria-label={`Rest, ${left} seconds left`}><small>Rest</small>{formatClock(left)}</span>
          <button type="button" className="v-btn" onClick={() => setRest({ endsAt: rest.endsAt - 15_000, secs: rest.secs })} aria-label="15 seconds less">−15</button>
          <button type="button" className="v-btn" onClick={() => setRest({ endsAt: rest.endsAt + 15_000, secs: rest.secs + 15 })} aria-label="15 seconds more">+15</button>
          <button type="button" className="v-btn end" onClick={() => setRest(null)}>Skip</button>
          <i className="v-restbar" style={{ transform: `scaleX(${Math.max(0, left / rest.secs)})` }} />
        </div>
      ) : (
        <div className="v-dock">
          {live.at > 0 && (
            <button type="button" className="v-round" aria-label="Previous exercise" onClick={() => go(live.at - 1)}><Icon n="back" /></button>
          )}
          {allDone || (last && doneSets > 0) ? (
            <button type="button" className="v-btn main wide" onClick={() => setEnding(new Date().toISOString())}>Finish workout</button>
          ) : last ? (
            <button type="button" className="v-btn wide" disabled>Tick a set to finish</button>
          ) : (
            <button type="button" className={`v-btn wide${current < 0 ? ' main' : ''}`} onClick={() => go(live.at + 1)}>
              <span className="clip">Next: {live.exercises[live.at + 1].name}</span>
            </button>
          )}
        </div>
      )}

      {sheet?.kind === 'set' && ex.sets[sheet.i] && (
        <Sheet title={`Set ${sheet.i + 1}`} onClose={() => setSheet(null)}>
          <div className="v-chips" role="radiogroup" aria-label="Type of set">
            {(Object.keys(KIND) as SetKind[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={ex.sets[sheet.i].kind === k} className="v-btn" onClick={() => setSet(sheet.i, { kind: k })}>{KIND[k].label}</button>
            ))}
          </div>
          <p className="v-sub">{KIND[ex.sets[sheet.i].kind].hint}</p>
          <div>
            <h2>How hard was it?</h2>
            <p className="v-sub">10 is nothing left. 8 is two reps left.</p>
          </div>
          <div className="v-scale" role="radiogroup" aria-label="Effort out of 10">
            {[6, 7, 8, 9, 10].map((r) => (
              <button key={r} type="button" role="radio" aria-checked={ex.sets[sheet.i].rpe === r} onClick={() => { setSet(sheet.i, { rpe: ex.sets[sheet.i].rpe === r ? null : r }); setSheet(null); }}>{r}</button>
            ))}
          </div>
          {ex.sets.length > 1 && (
            <button type="button" className="v-btn quiet" onClick={() => { const i = sheet.i; setSheet(null); edit((s) => void s.exercises[s.at].sets.splice(i, 1)); }}>Remove this set</button>
          )}
        </Sheet>
      )}
      {sheet?.kind === 'swap' && (
        <SwapSheet
          name={ex.name}
          planName={ex.planName}
          options={(r) => (ex.range ? ex.alts : orderedAlternatives(ex.alts, fallbackFor(ex.muscle, true), r))}
          onClose={() => setSheet(null)}
          onPick={async (alt, reason) => {
            setSheet(null);
            const lastNew = lastSets(history, alt, live.date);
            edit((s) => {
              const e = s.exercises[s.at];
              if (coach && e.range) {
                // Work out the new lift's weight from everything he has shown so far, today included.
                const fresh = liveExercise(coach, { name: alt, muscle: e.muscle, sets: e.sets.filter((x) => x.kind === 'work').length, range: e.range, rest: e.restSec, cues: [], alts: e.alts, drop: false, note: null, extra: !!e.extra }, e.code, false, modelNow(coach, s));
                const kept = e.sets.filter((x) => x.done);
                s.exercises[s.at] = { ...fresh, planName: e.planName, sets: kept.length ? [...kept, ...fresh.sets.slice(kept.filter((x) => x.kind === 'work').length)] : fresh.sets };
                return;
              }
              e.name = alt;
              e.last = lastNew;
              e.sets.forEach((x, i) => {
                if (x.done) return;
                const p = matchLast(lastNew, x.kind, i);
                x.kg = p?.kg == null ? '' : String(p.kg);
              });
            });
            if (alt !== ex.planName) await repo.setExerciseSwap({ date: live.date, dayKey, code: ex.code, planName: ex.planName, swappedName: alt, reason });
          }}
        />
      )}
      {sheet?.kind === 'plates' && <PlateSheet kg={num(ex.sets[current < 0 ? ex.sets.length - 1 : current].kg) ?? 60} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'leave' && (
        <Sheet title="Leave the workout?" onClose={() => setSheet(null)}>
          <p className="v-sub">Your {doneSets} set{doneSets === 1 ? '' : 's'} stay here for 12 hours. You can also finish now and save them.</p>
          <button type="button" className="v-btn main wide" onClick={() => { setSheet(null); setEnding(new Date().toISOString()); }}>Finish and save</button>
          <button type="button" className="v-btn wide" onClick={onClose}>Leave it open</button>
          <button type="button" className="v-btn quiet" onClick={() => { saveLive(null); onClose(); }}>Discard these sets</button>
        </Sheet>
      )}
    </div>,
    document.body,
  );
}

function SwapSheet({ name, planName, options, onPick, onClose }: { name: string; planName: string; options: (r: SwapReason) => string[]; onPick: (alt: string, r: SwapReason) => void; onClose: () => void }) {
  const [reason, setReason] = useState<SwapReason>('busy');
  const list = [...(name !== planName ? [planName] : []), ...options(reason)].filter((x, i, a) => x !== name && a.indexOf(x) === i);
  return (
    <Sheet title="Swap this exercise" onClose={onClose}>
      <div className="v-chips" role="radiogroup" aria-label="Why">
        {SWAP_REASONS.map((r) => (
          <button key={r.id} type="button" role="radio" aria-checked={reason === r.id} className="v-btn" onClick={() => setReason(r.id)}>{r.label}</button>
        ))}
      </div>
      <div className="v-list">
        {list.map((alt) => (
          <button key={alt} type="button" onClick={() => onPick(alt, reason)}>
            <span className="v-ex" style={{ gridTemplateColumns: '56px 1fr' }}>
              <span className="v-thumb"><Demo name={alt} still /></span>
              <b>{alt}{alt === planName ? ' (planned)' : ''}</b>
            </span>
            <Icon n="next" />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** The weight as it is printed on the kit: pounds on the machines, kilos on free weights. Saved in kg. */
function LoadInput({ name, label, kg, disabled, onKg }: { name: string; label: string; kg: string; disabled: boolean; onKg: (kg: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const n = num(kg);
  return (
    <input inputMode="decimal" enterKeyHint="done" aria-label={label} value={typed ?? (n == null ? '' : String(toUnit(name, n)))} placeholder="–" maxLength={6} disabled={disabled}
      onFocus={(e) => e.target.select()} onBlur={() => setTyped(null)}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d.,]/g, '');
        const v = num(t);
        setTyped(t);
        onKg(v == null ? '' : String(fromUnit(name, v)));
      }} />
  );
}

function PlateSheet({ kg, onClose }: { kg: number; onClose: () => void }) {
  const [total, setTotal] = useState(String(kg));
  const [bar, setBar] = useState(20);
  const t = num(total) ?? 0;
  const p = plates(t, bar);
  return (
    <Sheet title="Plates and warm-up" onClose={onClose}>
      <label className="v-field">
        Total weight, kg
        <input inputMode="decimal" value={total} maxLength={6} onChange={(e) => setTotal(e.target.value.replace(/[^\d.,]/g, ''))} />
      </label>
      <div className="v-chips" role="radiogroup" aria-label="Bar weight">
        {[20, 15, 10, 0].map((b) => (
          <button key={b} type="button" role="radio" aria-checked={bar === b} className="v-btn" onClick={() => setBar(b)}>{b ? `${b} kg bar` : 'No bar'}</button>
        ))}
      </div>
      <div className="v-note">
        <b>Each side: </b>
        {t < bar ? 'lighter than the bar' : p.each.length ? p.each.join(' + ') : 'nothing, just the bar'}
        {p.left > 0 && t >= bar && `. ${p.left * 2} kg short of the total with normal plates.`}
      </div>
      {warmupSteps(t).length > 0 && (
        <ul className="v-list">
          {warmupSteps(t).map((w) => (
            <li key={w.kg}><b>Warm-up</b><span className="v-num" style={{ fontSize: '1.4rem' }}>{w.kg} kg × {w.reps}</span></li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

const EFFORT = ['', 'Very easy', 'Very easy', 'Easy', 'Easy', 'Steady', 'Steady', 'Hard', 'Hard', 'Very hard', 'All out'];

function Finish({ live, coach, endedAt, history, onBack, onSaved }: { live: LiveSession; coach: CoachData | null; endedAt: string; history: WorkoutEntry[]; onBack: () => void; onSaved: () => Promise<void> }) {
  const setToast = useAppStore((s) => s.setToast);
  const [effort, setEffort] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const list = useMemo(() => toExercises(live), [live]);
  const mins = live.seen ? (live.seen.recorded?.minutes ?? live.seen.durationMin) : Math.max(1, Math.round((Date.parse(endedAt) - Date.parse(live.startedAt)) / 60_000));
  const vol = volume(list);
  const before = useMemo(() => history.filter((w) => w.date < live.date && w.notes === live.note && w.exercises?.some((e) => e.setLogs)).sort((a, b) => b.date.localeCompare(a.date))[0], [history, live]);
  const was = before ? volume(before.exercises ?? []) : 0;
  const bests = list.filter((e) => hardCount([e]) > 0 && isNewBest(history, e.name, live.date, e.weightKg, e.reps));
  /** What the coach will ask for next time, now that it has seen today. */
  const after = useMemo(() => {
    if (!coach || !live.coach) return new Map<string, string>();
    const m = modelNow(coach, live);
    const clear = { recovery: 60, sleepHours: 8 };
    return new Map(list.flatMap((e) => {
      const x = live.exercises.find((q) => q.name === e.name);
      if (!x?.range) return [];
      const best = [...(e.setLogs ?? [])].filter((q) => q.kind === 'work').sort((a, b) => (b.kg ?? 0) - (a.kg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0))[0] ?? null;
      const t = prescribe(m, e.name, x.range, clear, best);
      return [[e.name, `${t.kg != null ? `${loadText(e.name, t.kg)} × ` : ''}${t.reps}${t.timed ? ' s' : ''}`] as const];
    }));
  }, [coach, live, list]);
  const [picture, setPicture] = useState<File | null>(null);
  const lead = move3dFor(list[0]?.name ?? '') ?? 'inclinePress';
  useEffect(() => {
    let off = false;
    // Drawn before the tap: the iPhone only opens its share sheet straight from one.
    void drawShare({
      title: live.title, still: lead, sub: `${live.date.split('-').reverse().join('/')}${bests.length ? `, ${bests.length} new best${bests.length > 1 ? 's' : ''}` : ''}`,
      stats: [{ value: String(mins), label: 'minutes' }, { value: String(hardCount(list)), label: 'hard sets' }, ...(vol ? [{ value: vol.toLocaleString('en'), label: 'kg lifted' }] : [])],
      rows: list.map((e) => ({ name: e.name, value: `${e.weightKg == null ? '' : `${loadText(e.name, e.weightKg)} × `}${e.reps ?? ''}` })),
    }).then((f) => !off && setPicture(f));
    if (bests.length) haptic([20, 60, 20]);
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      if (live.seen) await repo.logSeenSession(live.seen, live.note, list);
      else await repo.saveLiftSession({ date: live.date, note: live.note, exercises: list, startedAt: live.startedAt, endedAt, ...(effort ? { effort } : {}) });
      setToast('Workout saved');
      await onSaved();
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return (
    <div className="v-live" role="dialog" aria-modal="true" aria-label="Workout summary">
      <div className="v-live-in v-rise">
        <div className="v-row" style={{ minHeight: 44 }}>
          <button type="button" className="v-round" aria-label="Back to the workout" onClick={onBack}><Icon n="back" /></button>
        </div>
        {bests.length > 0 && (
          <section className="v-best">
            <img src={stillOf(move3dFor(bests[0].name) ?? 'inclinePress')} alt="" />
            <h2>New best</h2>
            <p className="v-num">{toUnit(bests[0].name, bests[0].weightKg!)}<small>{unitOf(bests[0].name)} × {bests[0].reps ?? 1}</small></p>
            <span>{bests[0].name}</span>
          </section>
        )}
        <div>
          <h1 style={{ fontSize: '2rem', letterSpacing: '-0.03em', margin: 0 }}>{live.title} done</h1>
          <p className="v-sub">{bests.length ? `${bests.length} new best${bests.length > 1 ? 's' : ''} today` : was && vol > was ? `${Math.round((vol / was - 1) * 100)}% more lifted than last time` : 'Every set is counted'}</p>
        </div>
        <div className="v-rings">
          {([[mins ?? 0, 'Minutes'], [hardCount(list), 'Hard sets'], [vol, 'kg lifted']] as const).map(([v, l]) => (
            <div key={l} className="v-card" style={{ padding: '14px 12px' }}>
              <span className="v-num" style={{ fontSize: '2.1rem', display: 'block', marginBottom: 4 }}><Count to={v} /></span>
              <span className="v-sub">{l}</span>
            </div>
          ))}
        </div>
        <ul className="v-list v-card" style={{ paddingBlock: 6 }}>
          {list.map((e) => (
            <li key={e.name}>
              <span><b>{e.name}</b>{after.has(e.name) && <span className="v-sub" style={{ textAlign: 'left', display: 'block' }}>Next time {after.get(e.name)}</span>}{bests.includes(e) && <span style={{ color: 'var(--accent)', fontSize: '0.8125rem', fontWeight: 600 }}>New best</span>}</span>
              <span className="v-num" style={{ fontSize: '1.3rem', whiteSpace: 'nowrap' }}>{e.weightKg == null ? '' : `${loadText(e.name, e.weightKg)} × `}{e.reps ?? '–'}</span>
            </li>
          ))}
        </ul>
        <div>
          <h2>How hard was the whole session?</h2>
          <p className="v-sub">{effort ? EFFORT[effort] : 'This makes your load score more exact.'}</p>
        </div>
        <div className="v-scale" role="radiogroup" aria-label="Session effort out of 10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((r) => (
            <button key={r} type="button" role="radio" aria-checked={effort === r} aria-label={`${r}, ${EFFORT[r]}`} onClick={() => setEffort(r)}>{r}</button>
          ))}
        </div>
        <button type="button" className="v-btn" disabled={!picture} onClick={() => picture && void sendShare(picture)}>Share as a picture</button>
        {error && <p className="v-error" role="alert">Could not save. Your sets are still here, so try again.</p>}
      </div>
      <div className="v-dock">
        <button type="button" className="v-btn main wide" disabled={busy} onClick={() => void save()}>Save workout</button>
      </div>
    </div>
  );
}
