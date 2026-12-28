import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { stillOf } from '../move3d/names';
import { Hypnogram, WeightChart } from './charts';
import { Icon, Ring } from './parts';
import type { StoryCard } from './story';

/** Full-screen cards. Tap the right side to go on, the left side to go back, swipe down to leave. Nothing moves on by itself. */
export function Story({ label, cards, onClose, end }: { label: string; cards: StoryCard[]; onClose: () => void; end?: ReactNode }) {
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const leave = useRef(onClose);
  useEffect(() => {
    leave.current = onClose;
  });
  const step = useCallback((by: number) => setAt((n) => (n + by >= cards.length ? n : Math.max(0, n + by))), [cards.length]);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave.current();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'Tab' && box.current) {
        const all = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
        const i = all.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = scroll;
      document.removeEventListener('keydown', key);
      was?.focus?.();
    };
  }, [step]);
  const c = cards[at];
  const last = at === cards.length - 1;
  return createPortal(
    <div
      className={`v-story ${c.tone}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      ref={box}
      onPointerDown={(e) => (drag.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d && e.clientY - d.y > 90 && Math.abs(e.clientX - d.x) < 80) onClose();
      }}
    >
      <div className="v-story-bars" aria-hidden>{cards.map((x, i) => <i key={x.id} className={i <= at ? 'on' : ''} />)}</div>
      <button type="button" className="v-story-side left" aria-label="Back" disabled={at === 0} onClick={() => step(-1)} />
      <button type="button" className="v-story-side right" aria-label="Next" disabled={last} onClick={() => step(1)} />
      <div className="v-story-top">
        <span>{c.kicker}</span>
        <button type="button" className="v-round" aria-label="Close" onClick={onClose}><Icon n="close" /></button>
      </div>
      <div className={`v-story-body${c.still || c.ring != null ? '' : ' plain'}`} key={c.id} aria-live="polite">
        {c.still && <img className="v-story-still" src={stillOf(c.still as never)} alt="" />}
        {c.ring != null ? (
          <div className="v-ring v-story-ring"><Ring value={c.ring} color="currentColor" width={7}>{c.big}</Ring></div>
        ) : (
          <p className={`v-story-big${/^[\d:.,+-]+$/.test(c.big) ? ' v-num' : ''}`}>{c.big}{c.unit && <small>{c.unit}</small>}</p>
        )}
        {!!c.night?.length && <div className="v-story-line"><Hypnogram segments={c.night} /></div>}
        {!!c.bars?.length && <Bars rows={c.bars} />}
        {!!c.line && c.line.length > 1 && <div className="v-story-line"><WeightChart weights={c.line} target={c.target ?? 0} height={190} /></div>}
        {c.title && <h2>{c.title}</h2>}
        <p className="v-story-text">{c.text}</p>
        {!!c.rows?.length && <ul>{c.rows.map((r) => <li key={r.name}><span>{r.name}</span><b className="v-num">{r.value}</b></li>)}</ul>}
        {last && <div className="v-story-end">{end ?? <button type="button" className="v-btn wide" onClick={onClose}>Start the day</button>}</div>}
      </div>
    </div>,
    document.body,
  );
}

function Bars({ rows }: { rows: { label: string; value: number | null }[] }) {
  const top = Math.max(...rows.map((r) => r.value ?? 0), 1);
  return (
    <div className="v-story-bars7" aria-hidden>
      {rows.map((r, i) => <span key={i}><i style={{ height: `${r.value ? Math.max(6, (r.value / top) * 100) : 0}%` }} />{r.label}</span>)}
    </div>
  );
}
