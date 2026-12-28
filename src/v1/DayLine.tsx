import { useId, useMemo, useRef, useState } from 'react';
import type { WorkoutEntry } from '../domain/types';

const W = 340;
const H = 96;
const X = (min: number) => (min / 1440) * W;
const at = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;

/** The whole day as one heart line: asleep, training, now. Slide a finger along it to read any moment. */
export function DayLine({ heart, sleep, workouts, day }: { heart: [number, number][]; sleep: { bedtime: string; wakeTime: string } | null; workouts: WorkoutEntry[]; day: string }) {
  const id = useId();
  const box = useRef<SVGSVGElement>(null);
  const [touch, setTouch] = useState<number | null>(null);
  const pts = useMemo(() => {
    const bins = new Map<number, number[]>();
    for (const [m, bpm] of heart) {
      const k = Math.floor(m / 5) * 5;
      (bins.get(k) ?? bins.set(k, []).get(k)!).push(bpm);
    }
    return [...bins].sort((a, b) => a[0] - b[0]).map(([m, v]) => ({ m: m + 2.5, bpm: Math.round(v.reduce((a, b) => a + b, 0) / v.length) }));
  }, [heart]);
  if (pts.length < 12) return null;
  const lo = Math.min(...pts.map((p) => p.bpm)) - 6;
  const hi = Math.max(...pts.map((p) => p.bpm), lo + 60) + 6;
  const Y = (bpm: number) => 6 + ((hi - bpm) / (hi - lo)) * (H - 12);
  // A gap of 20 minutes or more means the band was off: leave a hole, never a made-up line.
  const line = pts.map((p, i) => `${i && p.m - pts[i - 1].m < 20 ? 'L' : 'M'}${X(p.m).toFixed(1)} ${Y(p.bpm).toFixed(1)}`).join('');
  const start = new Date(`${day}T00:00:00`).getTime();
  const min = (iso: string) => Math.min(1440, Math.max(0, (Date.parse(iso) - start) / 60_000));
  const last = pts.at(-1)!;
  const shown = touch == null ? last : pts.reduce((a, b) => (Math.abs(b.m - touch) < Math.abs(a.m - touch) ? b : a));
  const move = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setTouch(((e.clientX - r.left) / r.width) * 1440);
  };
  const bed = sleep ? [min(sleep.bedtime), min(sleep.wakeTime)] : null;
  const asleep = bed && shown.m >= bed[0] && shown.m <= bed[1];
  const during = workouts.find((w) => w.recorded && shown.m >= min(w.recorded.startAt) && shown.m <= min(w.recorded.endAt));
  return (
    <section className="v-card v-day">
      <div className="v-row">
        <span><h2>Your day</h2><span className="v-sub">{touch == null ? `Latest at ${at(shown.m)}` : at(shown.m)}{during ? ', training' : asleep ? ', asleep' : ''}</span></span>
        <span className="v-num" style={{ fontSize: '2.1rem' }}>{shown.bpm}<small>bpm</small></span>
      </div>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Heart rate today, from ${Math.min(...pts.map((p) => p.bpm))} to ${Math.max(...pts.map((p) => p.bpm))}, latest ${last.bpm}`} onPointerDown={move} onPointerMove={(e) => (touch != null || e.pointerType === 'mouse') && move(e)} onPointerUp={() => setTouch(null)} onPointerLeave={() => setTouch(null)} onPointerCancel={() => setTouch(null)}>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
            <stop offset="0.05" stopColor="var(--v-load)" />
            <stop offset="0.5" stopColor="var(--accent)" />
            <stop offset="0.95" stopColor="var(--v-sleep)" />
          </linearGradient>
        </defs>
        {bed && bed[1] > bed[0] && <rect x={X(bed[0])} width={X(bed[1] - bed[0])} y="0" height={H} rx="8" fill="var(--v-sleep)" opacity="0.13" />}
        {workouts.filter((w) => w.recorded && w.recorded.endAt).map((w) => <rect key={w.id} x={X(min(w.recorded!.startAt))} width={Math.max(3, X(min(w.recorded!.endAt) - min(w.recorded!.startAt)))} y="0" height={H} rx="8" fill="var(--v-load)" opacity="0.16" />)}
        <path className="v-line-draw" pathLength={1} d={line} fill="none" stroke={`url(#${id})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        {touch != null && <path d={`M${X(shown.m)} 0V${H}`} stroke="var(--text-dim)" strokeWidth="1" />}
        <circle cx={X(shown.m)} cy={Y(shown.bpm)} r="4.5" fill="var(--text)" stroke="var(--v-card)" strokeWidth="2.5" />
      </svg>
      <div className="v-row v-hours" aria-hidden><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
    </section>
  );
}
