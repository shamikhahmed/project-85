import { useId } from 'react';
import { parseLocalDate } from '../lib/dates';

const dayNo = (d: string) => Math.round(parseLocalDate(d).getTime() / 86_400_000);

/** Seven-day average line over faint weigh-in dots, with the goal and an optional dashed path ahead. */
export function WeightChart({ weights, target, height = 120, days = 56, ahead }: { weights: { date: string; weightKg: number }[]; target: number; height?: number; days?: number; ahead?: { date: string; kg: number } | null }) {
  const id = useId();
  if (weights.length < 2) return <p className="v-sub" style={{ marginTop: 10 }}>Two morning weigh-ins draw the line.</p>;
  const last = dayNo(weights.at(-1)!.date);
  const rows = weights.map((w) => ({ x: dayNo(w.date), kg: w.weightKg })).filter((r) => r.x >= last - days);
  const avg = rows.map((r) => {
    const near = rows.filter((q) => q.x <= r.x && q.x > r.x - 7);
    return { x: r.x, kg: near.reduce((s, q) => s + q.kg, 0) / near.length };
  });
  const x0 = rows[0].x;
  const x1 = Math.max(last, ahead ? dayNo(ahead.date) : last);
  const all = [...rows.map((r) => r.kg), ...(ahead ? [ahead.kg, target] : [])];
  const lo = Math.min(...all) - 0.4;
  const hi = Math.max(...all) + 0.4;
  const W = 340;
  const X = (x: number) => 4 + ((x - x0) / Math.max(1, x1 - x0)) * (W - 8);
  const Y = (kg: number) => 6 + ((hi - kg) / (hi - lo)) * (height - 12);
  const path = avg.map((r, i) => `${i ? 'L' : 'M'}${X(r.x).toFixed(1)} ${Y(r.kg).toFixed(1)}`).join('');
  const end = avg.at(-1)!;
  return (
    <svg className="v-chart" viewBox={`0 0 ${W} ${height}`} style={{ marginTop: 10 }} role="img" aria-label={`Weight from ${rows[0].kg} to ${rows.at(-1)!.kg} kg over ${last - x0} days`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path}L${X(end.x).toFixed(1)} ${height}L${X(x0).toFixed(1)} ${height}Z`} fill={`url(#${id})`} />
      {target >= lo && target <= hi && <path d={`M4 ${Y(target)}H${W - 4}`} stroke="var(--text-dim)" strokeWidth="1.5" strokeDasharray="2 5" />}
      {rows.map((r) => <circle key={r.x} cx={X(r.x)} cy={Y(r.kg)} r="1.7" fill="var(--text-dim)" />)}
      <path className="v-line-draw" pathLength={1} d={path} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {ahead && <path d={`M${X(end.x)} ${Y(end.kg)}L${X(dayNo(ahead.date))} ${Y(ahead.kg)}`} stroke="var(--accent)" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />}
      <circle cx={X(end.x)} cy={Y(end.kg)} r="5" fill="var(--accent)" stroke="var(--v-card)" strokeWidth="2.5" />
    </svg>
  );
}

const STAGE_Y: Record<string, number> = { awake: 0, rem: 1, light: 2, asleep: 2, deep: 3 };
const STAGE_FILL: Record<string, string> = { awake: 'var(--v-warn)', rem: 'var(--v-sleep-rem)', light: 'var(--v-sleep)', asleep: 'var(--v-sleep)', deep: 'var(--v-sleep-deep)' };
/** The night as steps: awake on top, deep at the bottom. */
export function Hypnogram({ segments }: { segments: { stage: string; startAt: string; endAt: string }[] }) {
  if (!segments.length) return null;
  const a = Date.parse(segments[0].startAt);
  const z = Date.parse(segments.at(-1)!.endAt);
  const X = (t: string) => ((Date.parse(t) - a) / (z - a)) * 340;
  const H = 26;
  return (
    <svg className="v-chart" viewBox="0 0 340 118" role="img" aria-label="Sleep stages through the night">
      {segments.slice(1).map((s, i) => (
        <path key={i} d={`M${X(s.startAt)} ${STAGE_Y[segments[i].stage] * 30 + H / 2}V${STAGE_Y[s.stage] * 30 + H / 2}`} stroke="var(--v-track)" strokeWidth="2" />
      ))}
      {segments.map((s, i) => (
        <rect key={i} x={X(s.startAt)} y={STAGE_Y[s.stage] * 30} width={Math.max(2.5, X(s.endAt) - X(s.startAt))} height={H} rx="4" fill={STAGE_FILL[s.stage]} />
      ))}
    </svg>
  );
}
