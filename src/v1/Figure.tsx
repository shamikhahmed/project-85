import { useEffect, useRef, useState } from 'react';
import { MOVES, moveFor, pose, type Drawn, type Move, type MoveId, type P, type Worked } from './figure';

const line = (...p: P[]) => 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
const between = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Where the working muscle sits on the body. */
function spot(w: Worked, d: Drawn, m: Move): { d: string; w: number } | null {
  const { hip, shoulder, elbow, hand, knee, foot } = d;
  // Unit step from the back towards the chest
  const tx = hip[0] - shoulder[0];
  const ty = hip[1] - shoulder[1];
  const len = Math.hypot(tx, ty) || 1;
  const nx = (ty / len) * 5;
  const ny = (-tx / len) * 5;
  const off = (p: P, s: number): P => [p[0] + nx * s, p[1] + ny * s];
  const at = (k: number) => between(shoulder, hip, k);
  switch (w) {
    case 'chest':
      return m.view === 'front' ? { d: line([shoulder[0] - 9, shoulder[1] + 13], [shoulder[0] + 9, shoulder[1] + 13]), w: 12 } : { d: line(off(at(0.12), 1), off(at(0.4), 1)), w: 11 };
    case 'back':
    case 'traps':
      return { d: line(off(at(w === 'traps' ? -0.05 : 0.15), -1), off(at(w === 'traps' ? 0.2 : 0.6), -1)), w: 11 };
    case 'abs':
      return { d: line(off(at(0.5), 0.8), off(at(0.92), 0.8)), w: 11 };
    case 'glutes':
      return { d: line(off(hip, -1), between(hip, knee, 0.18)), w: 15 };
    case 'quads':
    case 'hamstrings':
      return { d: line(between(hip, knee, 0.18), between(hip, knee, 0.88)), w: 9 };
    case 'calves':
      return { d: line(between(knee, foot, 0.15), between(knee, foot, 0.6)), w: 8 };
    case 'biceps':
    case 'triceps': {
      const from = m.view === 'front' ? ([shoulder[0] + 17, shoulder[1] + 3] as P) : shoulder;
      return { d: line(between(from, elbow, 0.25), between(from, elbow, 0.85)), w: 7 };
    }
    case 'forearms':
      return { d: line(between(elbow, hand, 0.1), between(elbow, hand, 0.7)), w: 7 };
    case 'shoulders':
      return null; // drawn as caps on the joint
  }
}

export function Body({ move, k, works }: { move: Move; k: number; works: Worked }) {
  const d = pose(move, k);
  const front = move.view === 'front';
  const s = spot(works, d, move);
  const mirror = (p: P): P => [2 * d.shoulder[0] - p[0], p[1]];
  const sh: P = front ? [d.shoulder[0] + 17, d.shoulder[1] + 3] : d.shoulder;
  const arm = line(sh, d.elbow, d.hand);
  const arms = front ? [arm, line(mirror(sh), mirror(d.elbow), mirror(d.hand))] : [arm];
  const glow = 0.55 + 0.45 * k;
  const toe: P = [d.foot[0] + 12, Math.min(186, d.foot[1] + (d.foot[1] > 160 ? 3 : 0))];
  const hands = front ? [d.hand, mirror(d.hand)] : [d.hand];
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {move.frame?.map(([a, b], i) => <path key={i} d={line(a, b)} stroke="var(--fig-gear)" strokeWidth="7" />)}
      {move.sled && <path d={line([d.foot[0] + 6, d.foot[1] - 30], [d.foot[0] + 20, d.foot[1] + 26])} stroke="var(--fig-gear)" strokeWidth="8" />}
      {move.pulley && !front && <path d={line(move.pulley, d.hand)} stroke="var(--fig-gear)" strokeWidth="2.5" />}
      {front ? (
        <>
          <path d={line([d.hip[0] - 7, d.hip[1]], [d.hip[0] - 13, 182])} stroke="var(--fig-far)" strokeWidth="13" />
          <path d={line([d.hip[0] + 7, d.hip[1]], [d.hip[0] + 13, 182])} stroke="var(--fig-far)" strokeWidth="13" />
          <path d={line([d.shoulder[0] - 10, d.shoulder[1] + 8], [d.hip[0] - 5, d.hip[1] - 4], [d.hip[0] + 5, d.hip[1] - 4], [d.shoulder[0] + 10, d.shoulder[1] + 8], [d.shoulder[0] - 10, d.shoulder[1] + 8])} fill="var(--fig-body)" stroke="var(--fig-body)" strokeWidth="16" />
        </>
      ) : (
        <>
          <path d={line(d.hip, d.knee, d.foot)} stroke="var(--fig-far)" strokeWidth="13" />
          <path d={line(d.foot, toe)} stroke="var(--fig-far)" strokeWidth="8" />
          <path d={line(d.hip, d.shoulder)} stroke="var(--fig-body)" strokeWidth="21" />
        </>
      )}
      {s && <path d={s.d} stroke="var(--fig-hot)" strokeWidth={s.w} opacity={glow} />}
      <circle cx={d.head[0]} cy={d.head[1]} r="11.5" fill="var(--fig-body)" />
      {move.gear === 'backbar' && <circle cx={d.shoulder[0] - 8} cy={d.shoulder[1] - 5} r="13" fill="var(--fig-steel)" />}
      {arms.map((a, i) => (
        <g key={i}>
          <path d={a} stroke="var(--fig-ground)" strokeWidth="15" />
          <path d={a} stroke="var(--fig-near)" strokeWidth="10" />
        </g>
      ))}
      {(works === 'biceps' || works === 'triceps' || works === 'forearms') && s && <path d={s.d} stroke="var(--fig-hot)" strokeWidth={s.w} opacity={glow} />}
      {works === 'shoulders' && (front ? [sh, mirror(sh)] : [sh]).map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="7.5" fill="var(--fig-hot)" opacity={glow} />)}
      {hands.map((h, i) =>
        move.gear === 'dumbbell' ? (
          <g key={i}>
            <circle cx={h[0]} cy={h[1]} r="9.5" fill="var(--fig-steel)" />
            <circle cx={h[0]} cy={h[1]} r="3" fill="var(--fig-ground)" />
          </g>
        ) : move.gear === 'barbell' ? (
          <g key={i}>
            <circle cx={h[0]} cy={h[1]} r="15" fill="var(--fig-steel)" />
            <circle cx={h[0]} cy={h[1]} r="4" fill="var(--fig-ground)" />
          </g>
        ) : move.gear === 'handle' ? (
          <circle key={i} cx={h[0]} cy={h[1]} r="6" fill="var(--fig-steel)" />
        ) : null,
      )}
      {move.gear === 'racket' && <Racket d={d} />}
    </g>
  );
}

function Racket({ d }: { d: Drawn }) {
  const dx = d.hand[0] - d.elbow[0];
  const dy = d.hand[1] - d.elbow[1];
  const n = Math.hypot(dx, dy) || 1;
  const u: P = [dx / n, dy / n];
  const neck: P = [d.hand[0] + u[0] * 14, d.hand[1] + u[1] * 14];
  const c: P = [d.hand[0] + u[0] * 25, d.hand[1] + u[1] * 25];
  return (
    <>
      <path d={line(d.hand, neck)} stroke="var(--fig-steel)" strokeWidth="4" />
      <ellipse cx={c[0]} cy={c[1]} rx="11.5" ry="8" transform={`rotate(${(Math.atan2(u[1], u[0]) * 180) / Math.PI} ${c[0]} ${c[1]})`} stroke="var(--fig-steel)" strokeWidth="3" />
    </>
  );
}

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moving figure for an exercise. Holds still for Reduce Motion, off screen, or when `still`. */
export function Figure({ name, move: given, works, still = false, label }: { name: string; move?: MoveId; works?: Worked; still?: boolean; label?: string }) {
  const id = given ?? moveFor(name);
  const [k, setK] = useState(0.75);
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!id || still || reduced()) return;
    let raf = 0;
    let last = 0;
    let seen = true;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    if (ref.current) io.observe(ref.current);
    const t0 = performance.now();
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (!seen || t - last < 32) return;
      last = t;
      // Quicker up than down, with a short hold at each end: how a good rep looks.
      const p = ((t - t0) % 2900) / 2900;
      const ease = (x: number) => x * x * (3 - 2 * x);
      setK(p < 0.06 ? 0 : p < 0.38 ? ease((p - 0.06) / 0.32) : p < 0.48 ? 1 : ease(1 - (p - 0.48) / 0.52));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [id, still]);
  if (!id) return null;
  const m: Move = MOVES[id];
  return (
    <svg ref={ref} className="v-figure" viewBox="4 -2 192 194" role="img" aria-label={label ?? `How ${name} moves`}>
      <Body move={m} k={k} works={works ?? m.works} />
    </svg>
  );
}
