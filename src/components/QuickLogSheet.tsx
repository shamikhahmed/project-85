import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { WATER_QUICK_ADDS } from '../domain/defaults';
import type { FoodEntry, FoodLibraryItem, MealCategory } from '../domain/types';
import { CATEGORY_LABEL, hoursBetween, orderLibrary, PORTION_LABEL, PORTIONS, scaleMeal, type Portion } from '../domain/quickLog';
import * as repo from '../data/repository';
import { overnightWakeDate, previousISODate, readableDate, toLocalISODate } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';
import { weighInReaction } from '../domain/plan';
import { describeAction as describeVoice, type VoiceAction } from '../domain/voiceLog';
import { VoiceLogPanel } from './VoiceLogPanel';

export type QuickLogMode = 'voice' | 'meal' | 'water' | 'steps' | 'weight' | 'sleep' | 'smoke' | null;

interface Props {
  open: boolean;
  initialMode?: QuickLogMode;
  onClose: () => void;
}

/**
 * Fast path for common logs. Target: saved meal in ≤4 interactions after open.
 * Meal list → tap item → logged (2 taps). Water: pick amount (1). Steps/weight: value + save.
 */
export function QuickLogSheet({ open, initialMode = 'meal', onClose }: Props) {
  const library = useAppStore((s) => s.foodLibrary);
  const selectedDate = useAppStore((s) => s.selectedDate);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const setToast = useAppStore((s) => s.setToast);
  const settings = useAppStore((s) => s.settings);
  const agg = useAppStore((s) => s.todayAgg);

  const [mode, setMode] = useState<Exclude<QuickLogMode, null>>('meal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState('');
  const [weight, setWeight] = useState('');
  const [alsoWriteHealth, setAlsoWriteHealth] = useState(false);
  const [query, setQuery] = useState('');
  const [recentFoods, setRecentFoods] = useState<FoodEntry[]>([]);
  const [portion, setPortion] = useState<Portion>(1);
  const [category, setCategory] = useState<MealCategory | 'all'>('all');
  const [bed, setBed] = useState('23:30');
  const [wake, setWake] = useState('07:00');
  const savingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode && initialMode !== null ? initialMode : 'meal');
    setError(null);
    setQuery('');
    setSteps(agg?.steps != null ? String(agg.steps) : '');
    setWeight(agg?.primaryWeightKg != null ? String(agg.primaryWeightKg) : '');
    setAlsoWriteHealth(false);
    setPortion(1);
    setCategory('all');
  }, [open, initialMode, agg?.steps, agg?.primaryWeightKg]);

  // Sleep: last night belongs to yesterday's date. Start from the times used last time.
  const sleepNight = previousISODate(selectedDate);
  useEffect(() => {
    if (!open || mode !== 'sleep') return;
    void (async () => {
      const last = (await repo.getSleepByDate(sleepNight)) ?? (await repo.getSleepByDate(previousISODate(sleepNight)));
      if (last) {
        setBed(last.bedtime.slice(11, 16));
        setWake(last.wakeTime.slice(11, 16));
      }
    })();
  }, [open, mode, sleepNight]);

  useEffect(() => {
    if (!open || mode !== 'meal') return;
    void (async () => {
      const y = previousISODate(selectedDate);
      const y2 = previousISODate(y);
      const [a, b] = await Promise.all([repo.getFoodsByDate(y), repo.getFoodsByDate(y2)]);
      const seen = new Set<string>();
      const merged: FoodEntry[] = [];
      for (const f of [...a, ...b]) {
        const key = `${f.name}|${f.portion ?? ''}|${f.calories}|${f.proteinG}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(f);
        if (merged.length >= 8) break;
      }
      setRecentFoods(merged);
    })();
  }, [open, mode, selectedDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  const meals = useMemo(() => {
    const q = query.trim().toLowerCase();
    let sorted = orderLibrary(library);
    if (category !== 'all') sorted = sorted.filter((m) => m.category === category);
    if (settings?.avoidChai) {
      sorted = sorted.filter((m) => !/\bchai\b/i.test(m.name));
    }
    if (!q) return sorted.slice(0, 16);
    return sorted.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 16);
  }, [library, query, settings?.avoidChai, category]);
  const categories = useMemo(
    () => [...new Set(library.map((m) => m.category))].filter((c) => c in CATEGORY_LABEL),
    [library],
  );

  const run = async (fn: () => Promise<void | (() => Promise<void>)>, okMsg: string) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const undo = await fn();
      await refreshDay();
      setToast(okMsg, undo || undefined);
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not save. Try again';
      setError(msg);
      setToast(msg);
    } finally {
      setBusy(false);
      savingRef.current = false;
    }
  };

  const toggleFavourite = async (item: FoodLibraryItem) => {
    await repo.setFoodFavourite(item.id, !item.favourite);
    await refreshDay();
  };

  const logMeal = (item: FoodLibraryItem) =>
    void run(async () => {
      const scaled = scaleMeal(item, portion);
      const row = await repo.addFood({
        date: selectedDate,
        category: item.category,
        name: item.name,
        ...scaled,
        confidence: item.confidence,
        libraryItemId: item.id,
        enteredLate: selectedDate !== toLocalISODate(),
      });
      return () => repo.deleteFood(row.id);
    }, `Logged ${portion === 1 ? '' : `${PORTION_LABEL[portion]} × `}${item.name}`);

  const logRecent = (entry: FoodEntry) =>
    void run(async () => {
      const row = await repo.addFood({
        date: selectedDate,
        category: entry.category,
        name: entry.name,
        portion: entry.portion,
        calories: entry.calories,
        proteinG: entry.proteinG,
        carbsG: entry.carbsG,
        fatG: entry.fatG,
        fibreG: entry.fibreG,
        confidence: entry.confidence,
        libraryItemId: entry.libraryItemId,
        calorieRangeMin: entry.calorieRangeMin,
        calorieRangeMax: entry.calorieRangeMax,
        enteredLate: selectedDate !== toLocalISODate(),
      });
      return () => repo.deleteFood(row.id);
    }, `Logged ${entry.name} again`);

  const addWater = (ml: number) =>
    void run(async () => {
      const row = await repo.addWater(selectedDate, ml);
      return () => repo.deleteWater(row.id);
    }, `+${ml} ml water`);

  const saveVoice = (actions: VoiceAction[]) =>
    void run(async () => {
      const late = selectedDate !== toLocalISODate();
      const undo: (() => Promise<void>)[] = [];
      let undoable = true;
      for (const a of actions) {
        if (a.kind === 'water') {
          const row = await repo.addWater(selectedDate, a.ml);
          undo.push(() => repo.deleteWater(row.id));
        } else if (a.kind === 'cigarettes') {
          const row = await repo.addCigarette({ date: selectedDate, count: a.count, substance: 'tobacco', timestamp: new Date().toISOString() });
          undo.push(() => repo.deleteCigarette(row.id));
        } else if (a.kind === 'meal') {
          const row = await repo.addFood({
            date: selectedDate,
            category: a.item.category,
            name: a.item.name,
            ...scaleMeal(a.item, a.portion as Portion),
            confidence: a.item.confidence,
            libraryItemId: a.item.id,
            enteredLate: late,
          });
          undo.push(() => repo.deleteFood(row.id));
        } else if (a.kind === 'weight') {
          await repo.upsertPrimaryWeight({ date: selectedDate, weightKg: a.kg, isEstimate: false, enteredLate: late, source: 'manual' });
          undoable = false;
        } else if (a.kind === 'steps') {
          await repo.setStepsForDate(selectedDate, a.steps);
          undoable = false;
        }
      }
      // Weight and steps replace the day's value, so undo is offered only when every item was an addition.
      if (undoable) return async () => { for (const u of undo) await u(); };
    }, actions.length === 1 ? `Saved: ${describeVoice(actions[0])}` : `Saved ${actions.length} items`);

  const sleepHours = hoursBetween(bed, wake);
  const saveSleep = () => {
    if (sleepHours == null || sleepHours < 1 || sleepHours > 16) {
      setError('Check the times: sleep should be between 1 and 16 hours');
      return;
    }
    void run(async () => {
      await repo.upsertSleep({
        date: sleepNight,
        bedtime: `${sleepNight}T${bed}:00`,
        wakeTime: `${overnightWakeDate(sleepNight, bed, wake)}T${wake}:00`,
      });
    }, `Sleep saved · ${sleepHours} h`);
  };

  const addSmoke = () =>
    void run(async () => {
      const row = await repo.addCigarette({
        date: selectedDate,
        count: 1,
        substance: 'tobacco',
        timestamp: new Date().toISOString(),
      });
      return () => repo.deleteCigarette(row.id);
    }, 'Cigarette logged');

  const noSmoke = () =>
    void run(async () => {
      await repo.logZeroCigarettes(selectedDate);
    }, 'Smoke-free so far today');

  const saveSteps = () => {
    const n = Math.round(Number(steps));
    if (!Number.isFinite(n) || n < 0 || n > 200000) {
      setError('Enter a realistic step total (0–200000)');
      return;
    }
    void run(async () => {
      await repo.setStepsForDate(selectedDate, n);
    }, 'Steps saved (replaced day’s total)');
  };

  const saveWeight = () => {
    const n = Number(weight);
    if (!Number.isFinite(n) || n < 40 || n > 300) {
      setError('Enter a realistic weight in kg');
      return;
    }
    void run(async () => {
      await repo.upsertPrimaryWeight({
        date: selectedDate,
        weightKg: n,
        isEstimate: false,
        enteredLate: selectedDate !== toLocalISODate(),
        source: 'manual',
      });
      if (alsoWriteHealth && settings?.offerHealthWriteBack) {
        const { writeWeightToHealth } = await import('../native/healthKitBridge');
        const wr = await writeWeightToHealth(n);
        if (!wr.ok) setToast(wr.detail);
      }
    }, [
      alsoWriteHealth ? 'Weight saved (+ Health write attempted)' : 'Weight saved',
      settings ? weighInReaction(settings, selectedDate, n) : null,
    ]
      .filter(Boolean)
      .join(' · '));
  };

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="ql-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ql-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onClose();
          }}
        >
          <m.div
            className="ql-sheet panel"
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
          >
            <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h2 id="ql-title" style={{ fontSize: '1.15rem' }}>
                  Quick Log
                </h2>
                <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                  {selectedDate === toLocalISODate() ? 'Today' : readableDate(selectedDate)}
                </p>
              </div>
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
                Close
              </button>
            </div>

            <div className="ql-modes" role="tablist" aria-label="Quick log type">
              {(
                [
                  ['voice', 'Say it'],
                  ['meal', 'Meal'],
                  ['water', 'Water'],
                  ['steps', 'Steps'],
                  ['weight', 'Weight'],
                  ['sleep', 'Sleep'],
                  ['smoke', 'Smoking'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  className={`ql-mode${mode === id ? ' active' : ''}`}
                  onClick={() => {
                    setMode(id);
                    setError(null);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {error && (
              <p className="badge badge-warn" role="alert">
                {error}
              </p>
            )}

            {mode === 'voice' && <VoiceLogPanel library={library} busy={busy} onConfirm={saveVoice} />}

            {mode === 'meal' && (
              <div className="stack" style={{ gap: 10 }}>
                <label>
                  <span className="sr-only">Search meals</span>
                  <input
                    className="input"
                    placeholder="Search your food memory (tikka, chapati…)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    autoComplete="off"
                  />
                </label>
                <div className="ql-chips" role="group" aria-label="Portion">
                  <span className="label" style={{ margin: 0 }}>Portion</span>
                  {PORTIONS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`ql-chip${portion === p ? ' active' : ''}`}
                      aria-pressed={portion === p}
                      onClick={() => setPortion(p)}
                    >
                      {PORTION_LABEL[p]}×
                    </button>
                  ))}
                </div>
                {categories.length > 1 && !query.trim() && (
                  <div className="ql-chips scroll" role="group" aria-label="Meal type">
                    {(['all', ...categories] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`ql-chip${category === c ? ' active' : ''}`}
                        aria-pressed={category === c}
                        onClick={() => setCategory(c)}
                      >
                        {c === 'all' ? 'All' : CATEGORY_LABEL[c]}
                      </button>
                    ))}
                  </div>
                )}
                <p className="dim" style={{ margin: 0, fontSize: 'var(--text-footnote)' }}>
                  One tap logs it. ☆ keeps a meal at the top. Estimates stay labelled.
                </p>
                {!query.trim() && recentFoods.length > 0 && (
                  <>
                    <p className="briefing-kicker" style={{ marginTop: 4 }}>
                      Recent (re-log)
                    </p>
                    <div className="ql-meal-list">
                      {recentFoods.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="ql-meal"
                          disabled={busy}
                          onClick={() => logRecent(entry)}
                        >
                          <span className="ql-meal-name">{entry.name}</span>
                          <span className="dim" style={{ fontSize: 'var(--text-caption)' }}>
                            {entry.calories} kcal · P{entry.proteinG} · {entry.confidence} · from{' '}
                            {entry.date}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {!query.trim() && meals.some((m) => m.favourite || m.useCount > 0) && (
                  <p className="briefing-kicker" style={{ marginTop: 4 }}>
                    Favourites and frequent
                  </p>
                )}
                <div className="ql-meal-list">
                  {meals.length === 0 && recentFoods.length === 0 && (
                    <p className="muted">
                      No matching meals. Add templates in Settings → Food library.
                    </p>
                  )}
                  {meals.map((item) => {
                    const sc = scaleMeal(item, portion);
                    return (
                      <div key={item.id} className="ql-meal-row">
                        <button
                          type="button"
                          className="ql-meal"
                          disabled={busy}
                          onClick={() => logMeal(item)}
                        >
                          <span className="ql-meal-name">{item.name}</span>
                          <span className="dim" style={{ fontSize: 'var(--text-caption)' }}>
                            {sc.calories} kcal · {sc.proteinG} g protein · {item.confidence}
                            {sc.portion ? ` · ${sc.portion}` : ''}
                          </span>
                        </button>
                        <button
                          type="button"
                          className={`ql-star${item.favourite ? ' on' : ''}`}
                          aria-label={item.favourite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
                          aria-pressed={!!item.favourite}
                          onClick={() => void toggleFavourite(item)}
                        >
                          {item.favourite ? '★' : '☆'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === 'water' && (
              <div className="stack">
                <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                  {selectedDate}: {agg?.waterMl ?? 0} / {settings?.waterTargetMl ?? 3000} ml
                </p>
                <div className="quick-grid">
                  {WATER_QUICK_ADDS.map((ml) => (
                    <button
                      key={ml}
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => addWater(ml)}
                    >
                      +{ml} ml
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'steps' && (
              <div className="stack">
                <p className="dim" style={{ margin: 0, fontSize: '0.85rem' }}>
                  Enter the day’s total for {selectedDate}. This replaces the saved number (does
                  not add).
                </p>
                <label>
                  <span className="label">Steps</span>
                  <input
                    className="input"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={steps}
                    onChange={(e) => setSteps(e.target.value.replace(/[^\d]/g, ''))}
                  />
                </label>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={saveSteps}>
                  Save steps
                </button>
              </div>
            )}

            {mode === 'sleep' && (
              <div className="stack">
                <p className="dim" style={{ margin: 0, fontSize: '0.85rem' }}>
                  Last night (from {sleepNight}). Times start from your last entry.
                </p>
                <div className="grid-2">
                  <label>
                    <span className="label">Bedtime</span>
                    <input className="input" type="time" value={bed} onChange={(e) => setBed(e.target.value)} />
                  </label>
                  <label>
                    <span className="label">Woke up</span>
                    <input className="input" type="time" value={wake} onChange={(e) => setWake(e.target.value)} />
                  </label>
                </div>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={saveSleep}>
                  Save {sleepHours != null ? `${sleepHours} h` : 'sleep'}
                </button>
              </div>
            )}

            {mode === 'smoke' && (
              <div className="stack">
                <p className="dim" style={{ margin: 0, fontSize: '0.85rem' }}>
                  {agg?.cigarettesLogged ? `${agg.cigaretteCount} logged today.` : 'Nothing logged today yet.'} Honest
                  counts help more than perfect days.
                </p>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={addSmoke}>
                  +1 cigarette
                </button>
                {!(agg?.cigaretteCount && agg.cigaretteCount > 0) && (
                  <button type="button" className="btn" disabled={busy} onClick={noSmoke}>
                    None today
                  </button>
                )}
              </div>
            )}

            {mode === 'weight' && (
              <div className="stack">
                <p className="dim" style={{ margin: 0, fontSize: '0.85rem' }}>
                  One measurement doesn’t tell the whole story. Trends use your rolling average.
                </p>
                <label>
                  <span className="label">Weight (kg)</span>
                  <input
                    className="input"
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                  />
                </label>
                {settings?.offerHealthWriteBack && (
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={alsoWriteHealth}
                      onChange={(e) => setAlsoWriteHealth(e.target.checked)}
                    />
                    Also save to Apple Health
                  </label>
                )}
                <button type="button" className="btn btn-primary" disabled={busy} onClick={saveWeight}>
                  Save weight
                </button>
              </div>
            )}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
