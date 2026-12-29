import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import type { BodyMeasurement, BodyMeasurementType } from '../domain/types';
import { figureFrom } from '../lib/figure';
import { fatOf } from '../move3d/fat';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import { MEASUREMENT_CATALOGUE } from '../lib/measurementCatalogue';
import { setFigure } from '../move3d/figure';
import { useAppStore } from '../store/useAppStore';
import { useOverview } from './quick';
import { Icon, Sheet } from './parts';

/** The ones that shape the figure most, in the order worth doing. Arms and legs: one side stands for both. */
const SPOTS: [BodyMeasurementType, string, string][] = [
  ['waist_navel', 'Waist', 'At the navel, belly relaxed'], ['shoulders', 'Shoulders', 'All the way round, over both arms, arms down'], ['chest', 'Chest', 'Fullest part, after breathing out'], ['hips', 'Hips', 'Fullest part, feet together'],
  ['bicep_right_relaxed', 'Upper arm', 'Halfway up, arm hanging'], ['forearm_right', 'Forearm', 'Thickest part'], ['thigh_right', 'Thigh', 'Halfway between hip and knee'], ['calf_right', 'Calf', 'Thickest part, standing'], ['neck', 'Neck', 'Below the Adam’s apple'],
];
/** For a closer match: the places between, and the left side on its own */
const MORE: [BodyMeasurementType, string, string][] = [
  ['waist_natural', 'Narrowest waist', 'Between ribs and navel'], ['abdomen', 'Lower belly', 'Halfway from navel to hips, belly relaxed'],
  ['bicep_left_relaxed', 'Left upper arm', 'Halfway up, arm hanging'], ['forearm_left', 'Left forearm', 'Thickest part'], ['wrist_right', 'Wrist', 'Just above the hand'],
  ['thigh_left', 'Left thigh', 'Halfway between hip and knee'], ['calf_left', 'Left calf', 'Thickest part, standing'], ['ankle_right', 'Ankle', 'Narrowest part, above the bone'],
];
const ALL = [...SPOTS, ...MORE];
const CM = 2.54;

/** Type a number, watch the body take that shape. */
export function Tape({ start }: { start?: boolean }) {
  const settings = useAppStore((s) => s.settings);
  const refreshSettings = useAppStore((s) => s.refreshSettings);
  const setToast = useAppStore((s) => s.setToast);
  const loadOverview = useOverview((s) => s.load);
  const [rows, setRows] = useState<BodyMeasurement[]>([]);
  const [open, setOpen] = useState<number | null>(start ? 0 : null);
  const [text, setText] = useState('');
  const [more, setMore] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const inch = settings?.lengthUnit === 'in';
  const load = useCallback(async () => {
    const all = await repo.getAllBodyMeasurements();
    setRows(all);
    setFigure(figureFrom(all, (await repo.getSettings()).heightCm, await repo.getAllWeights()));
  }, []);
  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);
  if (!settings) return null;
  const last = (t: BodyMeasurementType) => rows.filter((r) => r.type === t || (/_right/.test(t) && r.type === t.replace('_right', '_left'))).sort((a, b) => b.date.localeCompare(a.date) || b.measuredAt.localeCompare(a.measuredAt))[0];
  const show = (cm: number) => (inch ? cm / CM : cm).toFixed(1);
  const done = SPOTS.filter(([t]) => last(t)).length;
  const spot = open == null ? null : ALL[open];
  const fat = fatOf(figureFrom(rows, settings.heightCm));
  const save = async () => {
    if (!spot) return;
    const def = MEASUREMENT_CATALOGUE.find((d) => d.type === spot[0])!;
    const n = Number(text.replace(',', '.'));
    const cm = Math.round(n * (inch ? CM : 1) * 10) / 10;
    if (!n || cm < def.minCm || cm > def.maxCm) return setBad(`That should be between ${show(def.minCm)} and ${show(def.maxCm)} ${inch ? 'inches' : 'cm'}.`);
    await repo.addBodyMeasurement({ type: spot[0], valueCm: cm, date: toLocalISODate() });
    await load();
    void loadOverview();
    setText('');
    setBad(null);
    setToast(`${spot[1]} saved. Your body took the new shape`);
    const next = SPOTS.findIndex(([t], i) => i > open! && !last(t));
    setOpen(next < 0 || start === undefined ? null : next);
  };
  return (
    <div className="v-card">
      <div className="v-row">
        <span><h2>Your measurements</h2><span className="v-sub">{!settings.heightCm ? 'Add your height in Settings first' : done === 0 ? 'The body above goes by your height and weight until you measure' : done < SPOTS.length ? `${done} of ${SPOTS.length}. The rest of the body is still average` : 'The body above is shaped like yours'}</span></span>
        <button type="button" className="v-btn" aria-label={`Change to ${inch ? 'centimetres' : 'inches'}`} onClick={async () => { await repo.updateSettings({ lengthUnit: inch ? 'cm' : 'in' }); await refreshSettings(); }}>{inch ? 'inches' : 'cm'}</button>
      </div>
      <div className="v-list" style={{ marginTop: 6 }}>
        {(more ? ALL : SPOTS).map(([t, l], i) => {
          const r = last(t);
          return (
            <button key={t} type="button" onClick={() => { setText(r ? show(r.valueCm) : ''); setBad(null); setOpen(i); }}>
              <span><b>{l}</b>{r && <span className="v-sub" style={{ textAlign: 'left' }}>{format(parseLocalDate(r.date), 'd MMM')}</span>}</span>
              {r ? <span className="v-num" style={{ fontSize: '1.6rem' }}>{show(r.valueCm)}<small>{inch ? 'in' : 'cm'}</small></span> : <Icon n="plus" />}
            </button>
          );
        })}
      </div>
      <button type="button" className="v-btn wide" style={{ marginTop: 10 }} aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show fewer' : 'More places, for a closer match'}</button>
      {fat != null && fat > 4 && fat < 50 && <p className="v-sub" style={{ marginTop: 10 }}>About {Math.round(fat)}% body fat, worked out from your {last('neck') ? 'waist, neck and height' : 'waist and height'}. An estimate: it sets how sharp the muscles look above.</p>}
      {spot && (
        <Sheet title={spot[1]} onClose={() => setOpen(null)}>
          <p className="v-sub">{spot[2]}. Snug, not tight, before food.</p>
          <form style={{ display: 'grid', gap: 12 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <label className="v-field">{inch ? 'Inches' : 'Centimetres'}<input inputMode="decimal" autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); setBad(null); }} /></label>
            {bad && <p className="v-error" role="alert">{bad}</p>}
            <button type="submit" className="v-btn main wide" disabled={!text}>Save</button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
