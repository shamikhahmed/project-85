/**
 * One body, one timeline. Several apps often describe the same walk, night or match; this file
 * decides what really happened so nothing is counted twice.
 *
 * - Steps, distance, energy: hour by hour, one source per hour. The band leads; another app fills
 *   only the hours the band has nothing for (for example while it was charging).
 * - Sleep: one source per night, overlapping pieces joined.
 * - Workouts: anything covering the same time is the same workout, whatever each app called it.
 *
 * Pure functions, no storage.
 */
import { localCalendarDay } from '../lib/dates';
import type { WorkoutType } from '../domain/types';
import type { HealthMetricRecord } from './types';

/* ── Sources ──────────────────────────────────────────────── */

export type SourceKind = 'manual' | 'band' | 'watch' | 'strap' | 'app' | 'phone' | 'estimate';

/** Lower is trusted first. The owner wears a Fitbit Air day and night, so the band leads. */
const RANK: Record<SourceKind, number> = { manual: 0, band: 1, watch: 2, strap: 3, app: 4, phone: 5, estimate: 6 };

export function sourceKind(r: Pick<HealthMetricRecord, 'provider' | 'sourceApp' | 'deviceName'>): SourceKind {
  if (r.provider === 'manual') return 'manual';
  if (r.provider === 'project85_estimate') return 'estimate';
  const s = `${r.sourceApp ?? ''} ${r.deviceName ?? ''}`.toLowerCase();
  if (r.provider === 'google_health' || /fitbit|google health|pixel watch/.test(s)) return 'band';
  if (/apple watch|\bwatch\b/.test(s)) return 'watch';
  if (/whoop|oura|garmin|polar|zepp|amazfit/.test(s)) return 'strap';
  if (/iphone|phone/.test(s)) return 'phone';
  return 'app';
}

export const sourceRank = (r: Pick<HealthMetricRecord, 'provider' | 'sourceApp' | 'deviceName'>): number => RANK[sourceKind(r)];

export const sourceKey = (r: Pick<HealthMetricRecord, 'provider' | 'sourceApp'>): string =>
  `${r.provider}|${(r.sourceApp ?? '').trim().toLowerCase()}`;

/** Name shown to the owner. */
export function sourceLabel(r: Pick<HealthMetricRecord, 'provider' | 'sourceApp' | 'deviceName'>): string {
  const kind = sourceKind(r);
  if (kind === 'manual') return 'You';
  if (kind === 'band') return 'Fitbit Air';
  if (kind === 'phone') return 'iPhone';
  if (kind === 'estimate') return 'Estimate';
  if (r.provider === 'strava') return 'Strava';
  return r.sourceApp?.trim() || (r.provider === 'apple_health' ? 'Apple Health' : 'Other app');
}

/* ── Steps, distance, energy ──────────────────────────────── */

const HOUR = 3_600_000;
const ms = (iso: string) => Date.parse(iso);

export function isWholeDay(r: HealthMetricRecord): boolean {
  const s = ms(r.startAt);
  const e = ms(r.endAt ?? r.startAt);
  return Number.isFinite(s) && Number.isFinite(e) && e - s >= 20 * HOUR;
}

/** Within one source, drop a sample that sits inside another one (some apps write both). */
function withoutNested(rows: HealthMetricRecord[]): HealthMetricRecord[] {
  const sorted = [...rows].sort((a, b) => ms(a.startAt) - ms(b.startAt) || ms(b.endAt ?? b.startAt) - ms(a.endAt ?? a.startAt));
  const out: HealthMetricRecord[] = [];
  let end = -Infinity;
  for (const r of sorted) {
    const s = ms(r.startAt);
    const e = ms(r.endAt ?? r.startAt);
    if (e > s && e <= end && s < end) continue;
    out.push(r);
    end = Math.max(end, e);
  }
  return out;
}

export interface DayTotal {
  value: number;
  /** The source that supplied most of it */
  main: HealthMetricRecord;
  /** Every source that supplied some of it */
  sources: string[];
}

/** True total for a day from any number of overlapping sources. */
export function dayTotal(rows: HealthMetricRecord[], metricId: string, day: string): DayTotal | null {
  const own = rows.filter((r) => r.metricId === metricId && !r.deletedAt && localCalendarDay(r.startAt) === day);
  if (!own.length) return null;

  const manual = own.filter((r) => r.provider === 'manual').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (manual) return { value: manual.value, main: manual, sources: [sourceLabel(manual)] };

  // Whole-day totals: newest per source, best source first.
  const wholes = new Map<string, HealthMetricRecord>();
  for (const r of own.filter(isWholeDay)) {
    const k = sourceKey(r);
    const prev = wholes.get(k);
    if (!prev || r.updatedAt > prev.updatedAt) wholes.set(k, r);
  }
  const wholeList = [...wholes.values()].sort((a, b) => sourceRank(a) - sourceRank(b));
  const most = [...wholeList].sort((a, b) => b.value - a.value)[0];
  // The trusted source leads unless it plainly missed much of the day (flat battery, left at home).
  const whole = wholeList[0] && most.value > wholeList[0].value * 1.5 && most.value - wholeList[0].value > (metricId === 'steps' ? 1500 : 0) ? most : (wholeList[0] ?? null);

  // Short samples: one source per hour.
  const bySource = new Map<string, HealthMetricRecord[]>();
  for (const r of own.filter((x) => !isWholeDay(x))) bySource.set(sourceKey(r), [...(bySource.get(sourceKey(r)) ?? []), r]);
  const hours = new Map<number, { rank: number; value: number; row: HealthMetricRecord }>();
  const perSource = [...bySource.values()].map(withoutNested);
  for (const list of perSource) {
    const mine = new Map<number, number>();
    for (const r of list) {
      // Spread a sample over the hours it covers, so an hour is never half one app and half another.
      const s = ms(r.startAt);
      const e = Math.max(s + 1, ms(r.endAt ?? r.startAt));
      for (let h = Math.floor(s / HOUR); h * HOUR < e; h++) {
        const part = (Math.min(e, (h + 1) * HOUR) - Math.max(s, h * HOUR)) / (e - s);
        mine.set(h, (mine.get(h) ?? 0) + r.value * part);
      }
    }
    const rank = sourceRank(list[0]);
    for (const [h, value] of mine) {
      if (value <= 0) continue;
      const cur = hours.get(h);
      if (!cur || rank < cur.rank || (rank === cur.rank && value > cur.value)) hours.set(h, { rank, value, row: list[0] });
    }
  }
  const pieces = [...hours.values()];
  const fused = pieces.reduce((t, p) => t + p.value, 0);
  const share = new Map<string, { value: number; row: HealthMetricRecord }>();
  for (const p of pieces) {
    const k = sourceKey(p.row);
    share.set(k, { value: (share.get(k)?.value ?? 0) + p.value, row: p.row });
  }
  const ranked = [...share.values()].sort((a, b) => b.value - a.value);

  if (whole) {
    // A band's own day total is the best number, unless it clearly missed part of the day.
    const missed = ranked[0] && fused > whole.value * 1.5 && fused - whole.value > (metricId === 'steps' ? 1500 : 0) && sourceRank(ranked[0].row) >= sourceRank(whole);
    if (!missed) return { value: whole.value, main: whole, sources: [sourceLabel(whole)] };
  }
  if (!ranked.length) return null;
  return { value: Math.round(fused), main: ranked[0].row, sources: [...new Set(ranked.map((s) => sourceLabel(s.row)))] };
}

/* ── Sleep ────────────────────────────────────────────────── */

export interface SleepStages {
  deep: number;
  rem: number;
  light: number;
  awake: number;
}

export interface Night {
  wakeDay: string;
  bedtime: string;
  wake: string;
  asleepMinutes: number;
  /** Null when the source only says "asleep" */
  stages: SleepStages | null;
  /** In order, for the chart */
  segments: { stage: keyof SleepStages | 'asleep'; startAt: string; endAt: string }[];
  source: string;
}

export type SleepRow = Pick<HealthMetricRecord, 'provider' | 'sourceApp' | 'deviceName' | 'metricId' | 'startAt' | 'endAt'> & { stage?: string | null };

const SPLIT_MIN = 90;

function unionMinutes(spans: { s: number; e: number }[]): number {
  let total = 0;
  let end = -Infinity;
  for (const { s, e } of [...spans].sort((a, b) => a.s - b.s)) {
    if (e <= end) continue;
    total += e - Math.max(s, end);
    end = e;
  }
  return Math.round(total / 60000);
}

function stageOf(r: SleepRow): Night['segments'][number]['stage'] {
  if (r.metricId === 'sleep_awake' || r.stage === 'awake') return 'awake';
  if (r.stage === 'deep' || r.stage === 'rem' || r.stage === 'light') return r.stage;
  return 'asleep';
}

/** The main night for each wake-up day, from whichever single source saw it best. */
export function nights(rows: SleepRow[]): Night[] {
  const use = rows.filter((r) => (r.metricId === 'sleep_asleep' || r.metricId === 'sleep_awake') && r.endAt && ms(r.endAt) > ms(r.startAt));
  const bySource = new Map<string, SleepRow[]>();
  for (const r of use) bySource.set(sourceKey(r), [...(bySource.get(sourceKey(r)) ?? []), r]);

  const found: { night: Night; rank: number }[] = [];
  for (const list of bySource.values()) {
    const sorted = [...list].sort((a, b) => ms(a.startAt) - ms(b.startAt));
    let group: SleepRow[] = [];
    let end = -Infinity;
    const flush = () => {
      if (!group.length) return;
      const staged = group.some((g) => ['deep', 'rem', 'light'].includes(stageOf(g)));
      // An app that writes stages and one long "asleep" block: keep the stages only.
      const kept = staged ? group.filter((g) => stageOf(g) !== 'asleep') : group;
      const mins = (k: string) => unionMinutes(kept.filter((g) => stageOf(g) === k).map((g) => ({ s: ms(g.startAt), e: ms(g.endAt!) })));
      const asleep = unionMinutes(kept.filter((g) => stageOf(g) !== 'awake').map((g) => ({ s: ms(g.startAt), e: ms(g.endAt!) })));
      const wake = kept.reduce((w, g) => (ms(g.endAt!) > ms(w) ? g.endAt! : w), kept[0].endAt!);
      if (asleep > 0) {
        found.push({
          rank: sourceRank(group[0]),
          night: {
            wakeDay: localCalendarDay(wake),
            bedtime: kept[0].startAt,
            wake,
            asleepMinutes: asleep,
            stages: staged ? { deep: mins('deep'), rem: mins('rem'), light: mins('light'), awake: mins('awake') } : null,
            segments: kept.map((g) => ({ stage: stageOf(g), startAt: g.startAt, endAt: g.endAt! })),
            source: sourceLabel(group[0]),
          },
        });
      }
      group = [];
    };
    for (const r of sorted) {
      if (group.length && ms(r.startAt) - end > SPLIT_MIN * 60000) {
        flush();
        end = -Infinity;
      }
      group.push(r);
      end = Math.max(end, ms(r.endAt!));
    }
    flush();
  }

  const byDay = new Map<string, { night: Night; rank: number }[]>();
  for (const f of found) byDay.set(f.night.wakeDay, [...(byDay.get(f.night.wakeDay) ?? []), f]);
  return [...byDay.values()]
    .map((list) => {
      const longest = Math.max(...list.map((l) => l.night.asleepMinutes));
      // The band wins unless it only caught part of the night.
      const good = list.filter((l) => l.night.asleepMinutes >= longest * 0.7);
      return good.sort((a, b) => a.rank - b.rank || Number(!!b.night.stages) - Number(!!a.night.stages) || b.night.asleepMinutes - a.night.asleepMinutes)[0].night;
    })
    .sort((a, b) => a.wakeDay.localeCompare(b.wakeDay));
}

/* ── Workouts ─────────────────────────────────────────────── */

export interface Activity {
  id: string;
  type: WorkoutType;
  /** What the source called it */
  name: string;
  startAt: string;
  endAt: string;
  provider: HealthMetricRecord['provider'];
  sourceApp: string | null;
  deviceName?: string | null;
  distanceM?: number | null;
  kcal?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
}

export interface MergedActivity {
  type: WorkoutType;
  name: string;
  startAt: string;
  endAt: string;
  minutes: number;
  distanceM: number | null;
  kcal: number | null;
  avgHr: number | null;
  maxHr: number | null;
  /** e.g. ["Fitbit Air", "Strava"] */
  sources: string[];
  ids: string[];
}

export function activityType(raw: string | null | undefined): WorkoutType {
  const s = (raw ?? '').toLowerCase().replace(/[_-]+/g, ' ');
  if (/squash|racquet|racket/.test(s)) return 'squash';
  if (/strength|weight|lifting|crossfit|functional|resistance|core training/.test(s)) return 'strength';
  if (/swim/.test(s)) return 'swimming';
  if (/walk|hik/.test(s)) return 'walking';
  if (/run|jog|treadmill/.test(s)) return 'running';
  if (/ride|cycl|bik|row|ellipt|stair|hiit|interval|cardio|aerobic|sport|tennis|padel|badminton|football|soccer|cricket|dance|jump/.test(s)) return 'cardio';
  return 'other';
}

/** How much a label tells us: "squash" beats "workout" beats an auto-detected "walk". */
const SAYS: Record<WorkoutType, number> = { squash: 6, swimming: 5, strength: 4, running: 3, cardio: 2, walking: 1, other: 0, rest: 0 };

const span = (a: { startAt: string; endAt: string }) => ({ s: ms(a.startAt), e: Math.max(ms(a.startAt) + 60000, ms(a.endAt)) });

/** Two recordings are one workout when they share at least half of the shorter one. */
export function sameActivity(a: { startAt: string; endAt: string }, b: { startAt: string; endAt: string }): boolean {
  const x = span(a);
  const y = span(b);
  const both = Math.min(x.e, y.e) - Math.max(x.s, y.s);
  return both > 0 && both >= 0.5 * Math.min(x.e - x.s, y.e - y.s);
}

export function mergeActivities(list: Activity[]): MergedActivity[] {
  // Longest first: a short auto-detected walk joins the match around it, never the other way round.
  const order = [...list].sort((a, b) => span(b).e - span(b).s - (span(a).e - span(a).s) || a.id.localeCompare(b.id));
  const groups: Activity[][] = [];
  for (const a of order) {
    const home = groups.find((g) => sameActivity(g[0], a));
    if (home) home.push(a);
    else groups.push([a]);
  }
  return groups
    .map((g) => {
      const trusted = [...g].sort((a, b) => sourceRank(row(a)) - sourceRank(row(b)));
      const named = [...g].sort((a, b) => SAYS[b.type] - SAYS[a.type] || sourceRank(row(a)) - sourceRank(row(b)))[0];
      // Times come from the most trusted recording that covers most of the workout.
      const longest = span(g[0]).e - span(g[0]).s;
      const clock = trusted.find((a) => span(a).e - span(a).s >= longest * 0.7) ?? g[0];
      const first = <K extends 'kcal' | 'avgHr' | 'maxHr'>(k: K) => trusted.find((a) => a[k] != null && a[k]! > 0)?.[k] ?? null;
      // Distance: GPS from Strava first.
      const gps = g.find((a) => a.provider === 'strava' && a.distanceM) ?? trusted.find((a) => a.distanceM);
      return {
        type: named.type,
        name: named.name,
        startAt: clock.startAt,
        endAt: clock.endAt,
        minutes: Math.max(1, Math.round((span(clock).e - span(clock).s) / 60000)),
        distanceM: gps?.distanceM ?? null,
        kcal: first('kcal'),
        avgHr: first('avgHr'),
        maxHr: first('maxHr'),
        sources: [...new Set(trusted.map((a) => sourceLabel(row(a))))],
        ids: g.map((a) => a.id).sort(),
      };
    })
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

const row = (a: Activity) => ({ provider: a.provider, sourceApp: a.sourceApp, deviceName: a.deviceName ?? null });

/** Could a workout logged by hand (often without a clock time) be this recording? */
export function couldMatch(
  logged: { type: WorkoutType; durationMin?: number; startedAt?: string; endedAt?: string },
  rec: MergedActivity,
): boolean {
  if (logged.startedAt && logged.endedAt) return sameActivity({ startAt: logged.startedAt, endAt: logged.endedAt }, rec);
  if (logged.type === rec.type) return true;
  // The band often calls lifting or squash just "workout" or "cardio". A walk stays a walk.
  if (rec.type === 'other' || rec.type === 'cardio') return logged.type !== 'walking' && logged.type !== 'rest' && rec.minutes >= 15;
  return false;
}
