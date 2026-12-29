import { useState } from 'react';
import * as repo from '../data/repository';
import { focusById, FOCUS } from '../coach/plan';
import type { CoachData } from '../coach/app';
import { haptic } from '../lib/haptic';
import { stillOf } from '../move3d/names';
import { useAppStore } from '../store/useAppStore';
import { Icon, Sheet } from './parts';
import { useCoach } from './quick';

export const COVER: Record<string, string> = { chestBi: 'inclinePress', backTri: 'pulldown', legDay: 'squat', shoulders: 'lateralRaise', vtaper: 'pullUp', arms: 'barbellCurl', waist: 'kneeRaise', upperChest: 'fly', fullBody: 'benchPress', short: 'cableLateral', squash: 'squash', rest: 'stand' };
export const nameOf = (id: string) => (id === 'squash' ? 'Squash' : id === 'rest' ? 'Rest day' : (focusById(id)?.title ?? id));

/** His word on what today is. It stands until midnight, on every screen. */
export async function chooseDay(id: string, today: string): Promise<void> {
  haptic();
  await repo.updateSettings({ dayPick: { date: today, id } });
  await useAppStore.getState().refreshSettings();
  await useCoach.getState().load();
}

/** Squash, the workout that fits today, or anything else. `big` asks the question; otherwise it is a row to change his mind. */
export function DayChoice({ c, big }: { c: CoachData; big?: boolean }) {
  const [open, setOpen] = useState(false);
  const lift = c.best.id !== 'squash' && c.best.id !== 'rest' ? c.best.id : (c.next?.id ?? 'chestBi');
  const main = [...new Set([lift, 'squash'])];
  const pick = (id: string) => {
    setOpen(false);
    void chooseDay(id, c.today);
  };
  return (
    <>
      {big ? (
        <div className="v-pick">
          {main.map((id) => (
            <button key={id} type="button" onClick={() => pick(id)}>
              <img src={stillOf(COVER[id] as never)} alt="" />
              <b>{nameOf(id)}</b>
            </button>
          ))}
          <button type="button" className="v-btn wide" onClick={() => setOpen(true)}>Something else</button>
        </div>
      ) : (
        <div className="v-swap" role="group" aria-label="What are you doing today?">
          {main.map((id) => <button key={id} type="button" aria-pressed={c.best.id === id} onClick={() => pick(id)}>{nameOf(id)}</button>)}
          <button type="button" onClick={() => setOpen(true)}>Other</button>
        </div>
      )}
      {open && (
        <Sheet title="What are you doing today?" onClose={() => setOpen(false)}>
          <div className="v-list">
            {['squash', ...FOCUS.map((f) => f.id), 'rest'].map((id) => (
              <button key={id} type="button" onClick={() => pick(id)}>
                <span className="v-ex" style={{ gridTemplateColumns: '56px 1fr' }}><span className="v-thumb"><img className="still" src={stillOf(COVER[id] as never)} alt="" /></span><span><b>{nameOf(id)}</b><span className="v-sub" style={{ textAlign: 'left' }}>{id === 'squash' ? 'Live score and record' : id === 'rest' ? 'Walk, stretch, sleep early' : focusById(id)!.line}</span></span></span>
                {c.best.id === id && c.picked ? <span style={{ color: 'var(--accent)' }}><Icon n="check" /></span> : <Icon n="next" />}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
