import { localCalendarDay } from '../lib/dates';
import { dayTotal, sourceRank } from './consolidate';
import type { HealthMetricRecord } from './types';

/**
 * Deduplication / conflict rules:
 * 1. Same sourceRecordId + provider → keep newer updatedAt (correction).
 * 2. Same metricId + overlapping time from different apps → keep both originals; day totals
 *    come from consolidate.ts, which uses one source per hour and never adds them up.
 * 3. Calculated/estimated never overwrite imported/manual originals.
 */

export function sameSourceKey(a: HealthMetricRecord, b: HealthMetricRecord): boolean {
  if (!a.sourceRecordId || !b.sourceRecordId) return false;
  return a.provider === b.provider && a.sourceRecordId === b.sourceRecordId;
}

/** Merge incoming into existing set without summing day totals. */
export function mergeHealthRecords(
  existing: HealthMetricRecord[],
  incoming: HealthMetricRecord[],
): HealthMetricRecord[] {
  const byId = new Map(existing.map((r) => [r.id, r]));
  const bySource = new Map<string, HealthMetricRecord>();
  for (const r of existing) {
    if (r.sourceRecordId) bySource.set(`${r.provider}:${r.sourceRecordId}`, r);
  }

  for (const row of incoming) {
    // Calculated rows never overwrite imported/manual originals by id.
    if (row.kind === 'calculated') {
      if (!byId.has(row.id)) byId.set(row.id, row);
      continue;
    }
    // Estimated (e.g. manual estimate weigh-ins) still update by id / sourceRecordId
    // so corrections do not leave stale kg in healthRecords.
    if (row.sourceRecordId) {
      const key = `${row.provider}:${row.sourceRecordId}`;
      const prev = bySource.get(key);
      if (prev) {
        if (row.updatedAt >= prev.updatedAt) {
          byId.delete(prev.id);
          byId.set(row.id, row);
          bySource.set(key, row);
        }
        continue;
      }
      bySource.set(key, row);
    }
    const prevById = byId.get(row.id);
    if (prevById && row.updatedAt < prevById.updatedAt) continue;
    byId.set(row.id, row);
  }

  return [...byId.values()].filter((r) => !r.deletedAt);
}

/** Metrics that add up over a day. They are fused hour by hour in consolidate.ts. */
const CUMULATIVE_DAY_METRICS = new Set(['steps', 'active_energy', 'basal_energy', 'hydration', 'distance']);

/** One day value for a metric. Never adds two apps that saw the same thing. */
export function pickDayTotal(
  rows: HealthMetricRecord[],
  metricId: string,
  dayIso: string,
): HealthMetricRecord | null {
  if (CUMULATIVE_DAY_METRICS.has(metricId)) {
    const t = dayTotal(rows, metricId, dayIso);
    return t && { ...t.main, value: t.value, originalValue: t.value };
  }
  const dayRows = rows.filter((r) => r.metricId === metricId && !r.deletedAt && localCalendarDay(r.startAt) === dayIso);
  return (
    dayRows.sort((a, b) => sourceRank(a) - sourceRank(b) || b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
  );
}
