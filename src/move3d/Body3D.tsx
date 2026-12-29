import { useEffect, useRef, useState } from 'react';
import type { Stage } from './scene';
import type { Move3DId, Muscle } from './poses';
import { stillOf } from './names';
import { figure, onFigure } from './figure';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (x: number) => x * x * x * (x * (6 * x - 15) + 10);
/** One rep: lift, squeeze, a slower way back, short pause. */
export function repAt(p: number, even: boolean): number {
  if (even) return 0.5 - 0.5 * Math.cos(p * 2 * Math.PI);
  return p < 0.34 ? ease(p / 0.34) : p < 0.46 ? 1 : p < 0.92 ? ease(1 - (p - 0.46) / 0.46) : 0;
}

/** The moving body. A still picture shows at once and stays if 3D is not available. */
export default function Body3D({ id, label, on, spin }: { id: Move3DId; label: string; /** Light these muscles instead of the movement's own */ on?: Partial<Record<Muscle, number>>; /** Turn slowly by itself; a number stops after that many seconds, to save battery */ spin?: boolean | number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [ready, setReady] = useState(false);
  const now = useRef({ id, on });
  const dirty = useRef(true);

  useEffect(() => {
    now.current = { id, on };
    stage.current?.setMove(id, on);
    dirty.current = true;
  }, [id, on]);

  useEffect(() => {
    const el = box.current!;
    const cv = canvas.current!;
    let gone = false;
    let raf = 0;
    let seen = true;
    let made: Stage | null = null;
    let last: [number, number] | null = null;
    const light = () => document.documentElement.dataset.theme === 'light' && !el.closest('.v-stage, .ex-move');
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    const ro = new ResizeObserver(() => {
      made?.resize(el.clientWidth, el.clientHeight, Math.min(2.5, window.devicePixelRatio || 1));
      dirty.current = true;
    });
    void import('./scene').then(async ({ createStage, LOOKS }) => {
      if (gone) return;
      const s = await createStage(cv, LOOKS[light() ? 'light' : 'dark']);
      if (gone) return s.dispose();
      const { MOVES3D } = await import('./poses');
      made = stage.current = s;
      s.setFigure(figure());
      s.setMove(now.current.id, now.current.on);
      s.resize(el.clientWidth, el.clientHeight, Math.min(2.5, window.devicePixelRatio || 1));
      ro.observe(el);
      io.observe(el);
      const t0 = performance.now();
      let shown = false;
      let was = t0;
      const still = reduced();
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick);
        if (!seen || document.hidden || (still && !dirty.current)) return;
        const rest = typeof spin === 'number' && t - t0 > spin * 1000;
        if (rest && !dirty.current) return;
        const m = MOVES3D[now.current.id] as { secs?: number; even?: boolean };
        const p = ((t - t0) / ((m.secs ?? 2.8) * 1000)) % 1;
        const k = still ? 1 : repAt(p, !!m.even);
        if (spin && !still && !last && !rest) s.turn(-0.033 * Math.min(40, t - was), 0);
        was = t;
        s.draw(k);
        dirty.current = false;
        if (!shown) {
          shown = true;
          setReady(true);
        }
      };
      raf = requestAnimationFrame(tick);
    }).catch(() => undefined); // The still picture stays.

    const off = onFigure(() => {
      made?.setFigure(figure());
      dirty.current = true;
    });
    // iOS may drop the picture while the app is in the background: draw it again on return.
    const back = () => (dirty.current = true);
    document.addEventListener('visibilitychange', back);
    // Turn him with a sideways drag; up and down still scrolls the page.
    const down = (e: PointerEvent) => {
      last = [e.clientX, e.clientY];
      cv.setPointerCapture(e.pointerId);
    };
    const drag = (e: PointerEvent) => {
      if (!last) return;
      made?.turn(e.clientX - last[0], e.pointerType === 'mouse' ? e.clientY - last[1] : 0);
      last = [e.clientX, e.clientY];
      dirty.current = true;
    };
    const up = () => (last = null);
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', drag);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      off();
      document.removeEventListener('visibilitychange', back);
      io.disconnect();
      ro.disconnect();
      made?.dispose();
      stage.current = null;
    };
  }, [spin]);

  return (
    <div className="b3" ref={box} role="img" aria-label={`${label}, shown by a moving 3D body`}>
      {!ready && <img src={stillOf(id)} alt="" />}
      <canvas ref={canvas} style={{ opacity: ready ? 1 : 0 }} />
    </div>
  );
}
