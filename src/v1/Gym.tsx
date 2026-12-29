import { useState } from 'react';
import * as repo from '../data/repository';
import { GYM_ITEMS, gymLibrary, hasKit, setGym } from '../domain/gym';
import { haptic } from '../lib/haptic';
import { useAppStore } from '../store/useAppStore';
import { Head, Icon } from './parts';
import { useCoach } from './quick';

const AREAS = [...new Set(GYM_ITEMS.map((i) => i.area))];

/** What JKSC has. One tap corrects a line, and every plan, swap and list follows. */
export function Gym() {
  const settings = useAppStore((s) => s.settings);
  const refresh = useAppStore((s) => s.refreshSettings);
  const reload = useCoach((s) => s.load);
  const [mine, setMine] = useState<Record<string, boolean>>(settings?.gymKit ?? {});
  const flip = async (id: string) => {
    haptic();
    const next = { ...mine, [id]: !hasKit(id) };
    setGym(next);
    setMine(next);
    await repo.updateSettings({ gymKit: next });
    await refresh();
    await reload();
  };
  const setToast = useAppStore((s) => s.setToast);
  const changed = GYM_ITEMS.filter((i) => mine[i.id] != null && mine[i.id] !== (i.proof !== 'no'));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`My gym has: ${GYM_ITEMS.filter((i) => hasKit(i.id)).map((i) => i.name).join(', ')}. My gym does not have: ${GYM_ITEMS.filter((i) => !hasKit(i.id)).map((i) => i.name).join(', ')}.`);
      setToast('Copied. Paste it anywhere');
    } catch {
      setToast('This page may not copy. A screenshot works too');
    }
  };
  const toCheck = GYM_ITEMS.filter((i) => i.proof === 'check' && mine[i.id] == null);
  return (
    <div className="v-page v-rise">
      <Head title="My gym" />
      <section className="v-card">
        <h2>JKSC, Kashmir Road</h2>
        <p className="v-sub">{gymLibrary().length} exercises you can do there. The app only shows and plans these.</p>
        <p className="v-sub">From the club's own gym tour and photos, December 2026. Something wrong? Tap it.</p>
        <div className="v-row" style={{ marginTop: 12 }}><span className="v-sub">{changed.length ? `You changed ${changed.length}: ${changed.map((i) => i.name.toLowerCase()).join(', ')}` : 'No changes from you yet'}</span><button type="button" className="v-btn" onClick={() => void copy()}>Copy my list</button></div>
      </section>
      {toCheck.length > 0 && (
        <p className="v-note"><b>Please check {toCheck.length}: </b>{toCheck.map((i) => i.name.toLowerCase()).join(', ')}. The video shows them from behind.</p>
      )}
      {AREAS.map((a) => (
        <section key={a}>
          <h2 style={{ marginBottom: 8 }}>{a}</h2>
          <div className="v-list v-card v-kit">
            {GYM_ITEMS.filter((i) => i.area === a).map((i) => {
              const on = hasKit(i.id);
              const ask = i.proof === 'check' && mine[i.id] == null;
              return (
                <button key={i.id} type="button" role="switch" aria-checked={on} onClick={() => void flip(i.id)}>
                  <span><b>{i.name}</b>{(i.sub || ask) && <span className="v-sub" style={{ textAlign: 'left' }}>{ask ? `Not sure. ${i.sub}` : i.sub}</span>}</span>
                  <span className={`v-tickbox${on ? ' on' : ''}`} aria-hidden>{on && <Icon n="check" />}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
