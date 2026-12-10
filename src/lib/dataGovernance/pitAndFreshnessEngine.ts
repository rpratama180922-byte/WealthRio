import type {
  FreshnessStatus,
  PointInTimeVersionRecord,
  ReconciliationDiscrepancy,
  ReconciliationSeriesPoint,
  ReconciliationSummaryResult,
} from './types.ts';

/**
 * Enforces strict Point-in-Time (PiT) retrieval:
 * No record with availableAt > asOfIso (or publicationDate > asOfDate) may ever be returned.
 * Among eligible versions for each (entityKey, periodKey), selects the highest version known at or before asOfIso.
 */
export function filterPointInTimeRecords<TPayload>(
  records: Array<PointInTimeVersionRecord<TPayload>>,
  asOfIso: string
): {
  visibleRecords: Array<PointInTimeVersionRecord<TPayload>>;
  excludedFutureCount: number;
  restatedCount: number;
  asOfTimestamp: string;
} {
  const parsedAsOf = new Date(asOfIso);
  const asOfMs = Number.isNaN(parsedAsOf.getTime()) ? Date.now() : parsedAsOf.getTime();
  const normalizedAsOfIso = new Date(asOfMs).toISOString();

  let excludedFutureCount = 0;
  const bestByKey = new Map<string, PointInTimeVersionRecord<TPayload>>();

  for (const rec of records) {
    const availMs = new Date(rec.availableAt).getTime();
    if (!Number.isFinite(availMs) || availMs > asOfMs) {
      excludedFutureCount++;
      continue;
    }

    const compositeKey = `${rec.datasetCode}::${rec.entityKey}::${rec.periodKey}`;
    const current = bestByKey.get(compositeKey);
    if (!current || rec.version > current.version) {
      bestByKey.set(compositeKey, rec);
    }
  }

  const visibleRecords = [...bestByKey.values()].sort((a, b) =>
    `${a.entityKey}:${a.periodKey}`.localeCompare(`${b.entityKey}:${b.periodKey}`)
  );

  return {
    visibleRecords,
    excludedFutureCount,
    restatedCount: visibleRecords.filter((r) => r.isRestated || r.version > 1).length,
    asOfTimestamp: normalizedAsOfIso,
  };
}

/**
 * Classifies dataset freshness based on elapsed minutes since last valid update and threshold configuration.
 */
export function classifyDataFreshness(
  lastUpdatedAt: string | Date | null | undefined,
  thresholdMinutes = 1440,
  referenceNow = new Date()
): { status: FreshnessStatus; ageMinutes: number; isWithinSla: boolean } {
  if (!lastUpdatedAt) {
    return { status: 'UNAVAILABLE', ageMinutes: Number.MAX_SAFE_INTEGER, isWithinSla: false };
  }
  const dt = lastUpdatedAt instanceof Date ? lastUpdatedAt : new Date(lastUpdatedAt);
  if (Number.isNaN(dt.getTime())) {
    return { status: 'UNAVAILABLE', ageMinutes: Number.MAX_SAFE_INTEGER, isWithinSla: false };
  }
  const ageMinutes = Math.max(0, Math.round((referenceNow.getTime() - dt.getTime()) / 60_000));
  if (ageMinutes <= 5) {
    return { status: 'REAL_TIME', ageMinutes, isWithinSla: true };
  }
  if (ageMinutes <= 60) {
    return { status: 'DELAYED', ageMinutes, isWithinSla: true };
  }
  if (ageMinutes <= thresholdMinutes) {
    return { status: 'RECENTLY_UPDATED', ageMinutes, isWithinSla: true };
  }
  return { status: 'STALE', ageMinutes, isWithinSla: false };
}

/**
 * Reconciles two time series (e.g., canonical market_prices vs market_bars or primary vs fallback feed).
 */
export function reconcileSeriesData(
  seriesA: ReconciliationSeriesPoint[],
  seriesB: ReconciliationSeriesPoint[],
  tolerancePct = 0.5
): ReconciliationSummaryResult {
  const mapA = new Map<string, ReconciliationSeriesPoint>();
  const mapB = new Map<string, ReconciliationSeriesPoint>();

  for (const pt of seriesA) {
    mapA.set(`${pt.entityKey.toUpperCase()}::${pt.recordDate}`, pt);
  }
  for (const pt of seriesB) {
    mapB.set(`${pt.entityKey.toUpperCase()}::${pt.recordDate}`, pt);
  }

  const allKeys = new Set([...mapA.keys(), ...mapB.keys()]);
  const discrepancies: ReconciliationDiscrepancy[] = [];
  let matchedCount = 0;
  let maxDeviationPct = 0;

  for (const key of [...allKeys].sort()) {
    const a = mapA.get(key);
    const b = mapB.get(key);
    const [entityKey, recordDate] = key.split('::');

    if (a && !b) {
      discrepancies.push({
        entityKey,
        recordDate,
        valueA: a.close,
        valueB: null,
        deviationPct: 100,
        reason: 'MISSING_IN_B',
      });
      maxDeviationPct = Math.max(maxDeviationPct, 100);
      continue;
    }
    if (!a && b) {
      discrepancies.push({
        entityKey,
        recordDate,
        valueA: null,
        valueB: b.close,
        deviationPct: 100,
        reason: 'MISSING_IN_A',
      });
      maxDeviationPct = Math.max(maxDeviationPct, 100);
      continue;
    }
    if (!a || !b) continue;

    const denom = Math.max(1e-8, Math.abs(a.close));
    const devPct = Number(((Math.abs(a.close - b.close) / denom) * 100).toFixed(4));
    maxDeviationPct = Math.max(maxDeviationPct, devPct);

    if (devPct > tolerancePct) {
      discrepancies.push({
        entityKey,
        recordDate,
        valueA: a.close,
        valueB: b.close,
        deviationPct: devPct,
        reason: 'PRICE_MISMATCH',
      });
    } else {
      matchedCount++;
    }
  }

  return {
    totalCompared: allKeys.size,
    matchedCount,
    discrepancyCount: discrepancies.length,
    maxDeviationPct: Number(maxDeviationPct.toFixed(4)),
    status: discrepancies.length === 0 ? 'MATCHED' : 'DISCREPANCIES_FOUND',
    discrepancies,
  };
}

/**
 * Neutralizes spreadsheet CSV formula injection characters when exporting governed datasets.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
