import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateOhlcvQualityBatch,
  validateFinancialStatementRecord,
} from './dataGovernance/qualityEngine.ts';
import {
  applyCorporateActionAdjustments,
  computeCorporateActionFactor,
} from './dataGovernance/corporateActionEngine.ts';
import {
  classifyDataFreshness,
  filterPointInTimeRecords,
  reconcileSeriesData,
  sanitizeCsvCell,
} from './dataGovernance/pitAndFreshnessEngine.ts';

test('evaluateOhlcvQualityBatch quarantines corrupted prices, envelope violations, duplicates, negative volume & future dates while flagging >36% IDX jumps', () => {
  const refNow = new Date('2026-12-09T12:00:00.000Z');
  const result = evaluateOhlcvQualityBatch(
    [
      { symbol: 'bbca.jk', priceDate: '2026-12-01', open: 10000, high: 10200, low: 9900, close: 10100, volume: 20_000_000 },
      // Extreme >36% jump warning (still valid price structure)
      { symbol: 'BBCA', priceDate: '2026-12-02', open: 10100, high: 14500, low: 10100, close: 14200, volume: 55_000_000 },
      // Duplicate of 2026-12-01
      { symbol: 'BBCA', priceDate: '2026-12-01', open: 10000, high: 10200, low: 9900, close: 10100, volume: 20_000_000 },
      // Negative price
      { symbol: 'BBRI', priceDate: '2026-12-01', open: -100, high: 4500, low: 4400, close: 4450, volume: 10_000_000 },
      // Broken OHLC envelope (High < Low)
      { symbol: 'BMRI', priceDate: '2026-12-01', open: 6000, high: 5800, low: 6100, close: 5900, volume: 12_000_000 },
      // Negative volume
      { symbol: 'TLKM', priceDate: '2026-12-01', open: 3000, high: 3050, low: 2980, close: 3020, volume: -50 },
      // Future timestamp beyond referenceNow + 1 day
      { symbol: 'ASII', priceDate: '2099-01-15', open: 5000, high: 5100, low: 4950, close: 5050, volume: 9_000_000 },
    ],
    undefined,
    refNow
  );

  assert.equal(result.trustedBars.length, 2);
  assert.equal(result.warningBars.length, 1);
  assert.equal(result.summary.valid, 1);
  assert.equal(result.summary.warning, 1);
  assert.equal(result.summary.quarantined, 5);
  assert.equal(result.trustedBars[0].symbol, 'BBCA');

  const ruleCodes = new Set(result.quarantinedRecords.map((r) => r.ruleCode));
  assert.ok(ruleCodes.has('DQ_OHLCV_DUPLICATE_DATE'));
  assert.ok(ruleCodes.has('DQ_OHLCV_POSITIVE_PRICE'));
  assert.ok(ruleCodes.has('DQ_OHLCV_HIGH_LOW_ENVELOPE'));
  assert.ok(ruleCodes.has('DQ_OHLCV_VOLUME_NON_NEGATIVE'));
  assert.ok(ruleCodes.has('DQ_OHLCV_FUTURE_DATE'));
});

test('validateFinancialStatementRecord catches missing publicationDate & Balance Sheet Assets != L + E identity failure', () => {
  const missingPub = validateFinancialStatementRecord({
    symbol: 'BBCA',
    periodKey: 'FY 2025',
    publicationDate: null,
    currency: 'IDR',
    totalAssets: 1000,
    totalLiabilities: 700,
    totalEquity: 300,
  });
  assert.equal(missingPub.status, 'QUARANTINED');
  assert.ok(missingPub.findings.some((f) => f.ruleCode === 'DQ_FIN_PUBLICATION_DATE'));

  const brokenIdentity = validateFinancialStatementRecord({
    symbol: 'BBCA',
    periodKey: 'FY 2025',
    publicationDate: '2026-03-10',
    currency: 'USD',
    expectedCurrency: 'IDR',
    totalAssets: 1000,
    totalLiabilities: 700,
    totalEquity: 100, // 20% off
  });
  assert.equal(brokenIdentity.status, 'QUARANTINED');
  assert.ok(brokenIdentity.findings.some((f) => f.ruleCode === 'DQ_FIN_BS_IDENTITY'));
  assert.ok(brokenIdentity.findings.some((f) => f.ruleCode === 'DQ_CURRENCY_MATCH'));
});

test('Corporate Action Adjustment Engine handles splits, reverse splits, cash/stock dividends, bonus shares & TERP rights while preserving raw bars', () => {
  const split = computeCorporateActionFactor({
    symbol: 'BBCA',
    actionType: 'STOCK_SPLIT',
    effectiveDate: '2021-10-13',
    ratioNumerator: 5,
    ratioDenominator: 1,
  });
  assert.equal(split.singleEventFactor, 0.2);

  const reverseSplit = computeCorporateActionFactor({
    symbol: 'FREN',
    actionType: 'REVERSE_SPLIT',
    effectiveDate: '2024-04-17',
    ratioNumerator: 1,
    ratioDenominator: 10,
  });
  assert.equal(reverseSplit.singleEventFactor, 10);

  const stockDiv = computeCorporateActionFactor({
    symbol: 'ITMG',
    actionType: 'STOCK_DIVIDEND',
    effectiveDate: '2024-05-02',
    ratioNumerator: 1,
    ratioDenominator: 4,
  });
  assert.equal(stockDiv.singleEventFactor, 0.8);

  const bonus = computeCorporateActionFactor({
    symbol: 'UNVR',
    actionType: 'BONUS_SHARES',
    effectiveDate: '2024-06-01',
    ratioNumerator: 1,
    ratioDenominator: 1,
  });
  assert.equal(bonus.singleEventFactor, 0.5);

  const cashDiv = computeCorporateActionFactor({
    symbol: 'BBCA',
    actionType: 'CASH_DIVIDEND',
    effectiveDate: '2025-03-20',
    cashAmountPerShare: 250,
    referenceClosePrice: 10000,
  });
  assert.equal(cashDiv.singleEventFactor, 0.975);

  // TERP: 4 old shares @ 10000 + 1 rights @ 5000 = 45000 / 5 = 9000 -> factor = 0.9
  const rights = computeCorporateActionFactor({
    symbol: 'BBRI',
    actionType: 'RIGHTS_ISSUE',
    effectiveDate: '2024-09-10',
    ratioNumerator: 1,
    ratioDenominator: 4,
    exercisePrice: 5000,
    referenceClosePrice: 10000,
  });
  assert.equal(rights.singleEventFactor, 0.9);

  const applied = applyCorporateActionAdjustments(
    [
      { symbol: 'BBCA', priceDate: '2021-10-12', open: 35000, high: 36000, low: 34500, close: 35500, volume: 1_000_000 },
      { symbol: 'BBCA', priceDate: '2021-10-13', open: 7100, high: 7250, low: 7050, close: 7200, volume: 5_000_000 },
    ],
    [
      {
        symbol: 'BBCA',
        actionType: 'STOCK_SPLIT',
        effectiveDate: '2021-10-13',
        ratioNumerator: 5,
        ratioDenominator: 1,
      },
    ]
  );

  // Raw pre-split close untouched, adjusted pre-split close multiplied by 0.2, volume multiplied by 5
  assert.equal(applied.adjustedBars[0].rawClose, 35500);
  assert.equal(applied.adjustedBars[0].adjustedClose, 7100);
  assert.equal(applied.adjustedBars[0].adjustedVolume, 5_000_000);
  // Post-split bar untouched (cumulative factor 1)
  assert.equal(applied.adjustedBars[1].rawClose, 7200);
  assert.equal(applied.adjustedBars[1].adjustedClose, 7200);
  assert.equal(applied.adjustedBars[1].cumulativeFactor, 1);
});

test('filterPointInTimeRecords enforces anti-lookahead availableAt <= asOf and resolves latest eligible restatement', () => {
  const records = [
    {
      id: 'v1',
      datasetCode: 'DS_FINANCIAL_STATEMENTS',
      entityKey: 'BBCA',
      periodKey: 'FY 2024',
      metricScope: 'ALL_STATEMENTS',
      effectiveDate: '2024-12-31',
      publicationDate: '2025-02-15',
      availableAt: '2025-02-15T08:00:00.000Z',
      ingestionTimestamp: '2025-02-15T08:05:00.000Z',
      revisionTimestamp: '2025-02-15T08:05:00.000Z',
      version: 1,
      isLatestRevision: false,
      isRestated: false,
      sourceCode: 'IDX_REFERENCE',
      lineageId: 'LIN_1',
      payload: { netIncome: 54000 },
    },
    {
      id: 'v2',
      datasetCode: 'DS_FINANCIAL_STATEMENTS',
      entityKey: 'BBCA',
      periodKey: 'FY 2024',
      metricScope: 'ALL_STATEMENTS',
      effectiveDate: '2024-12-31',
      publicationDate: '2025-04-01',
      availableAt: '2025-04-01T09:00:00.000Z',
      ingestionTimestamp: '2025-04-01T09:05:00.000Z',
      revisionTimestamp: '2025-04-01T09:05:00.000Z',
      version: 2,
      isLatestRevision: true,
      isRestated: true,
      sourceCode: 'IDX_REFERENCE',
      lineageId: 'LIN_2',
      payload: { netIncome: 54800 },
    },
  ];

  // Query BEFORE initial publication -> zero visible, both excluded
  const beforePub = filterPointInTimeRecords(records, '2025-02-01T00:00:00.000Z');
  assert.equal(beforePub.visibleRecords.length, 0);
  assert.equal(beforePub.excludedFutureCount, 2);

  // Query between v1 and v2 -> sees only v1, restatement v2 strictly blocked
  const beforeRestate = filterPointInTimeRecords(records, '2025-03-10T00:00:00.000Z');
  assert.equal(beforeRestate.visibleRecords.length, 1);
  assert.equal(beforeRestate.visibleRecords[0].version, 1);
  assert.equal(beforeRestate.visibleRecords[0].payload.netIncome, 54000);
  assert.equal(beforeRestate.excludedFutureCount, 1);

  // Query after restatement -> sees v2 restated
  const afterRestate = filterPointInTimeRecords(records, '2025-05-01T00:00:00.000Z');
  assert.equal(afterRestate.visibleRecords.length, 1);
  assert.equal(afterRestate.visibleRecords[0].version, 2);
  assert.equal(afterRestate.visibleRecords[0].payload.netIncome, 54800);
  assert.equal(afterRestate.restatedCount, 1);
});

test('Freshness SLA classification, cross-source reconciliation & CSV formula injection neutralization work deterministically', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');
  assert.equal(classifyDataFreshness('2026-12-09T11:57:00.000Z', 60, now).status, 'REAL_TIME');
  assert.equal(classifyDataFreshness('2026-12-09T11:30:00.000Z', 60, now).status, 'DELAYED');
  assert.equal(classifyDataFreshness('2026-12-09T06:00:00.000Z', 1440, now).status, 'RECENTLY_UPDATED');
  assert.equal(classifyDataFreshness('2026-12-01T00:00:00.000Z', 1440, now).status, 'STALE');
  assert.equal(classifyDataFreshness(null, 1440, now).status, 'UNAVAILABLE');

  const recon = reconcileSeriesData(
    [
      { entityKey: 'BBCA', recordDate: '2026-12-01', close: 10000 },
      { entityKey: 'BBRI', recordDate: '2026-12-01', close: 4500 },
    ],
    [
      { entityKey: 'BBCA', recordDate: '2026-12-01', close: 10020 }, // 0.2% within 0.5% tol
      { entityKey: 'BBRI', recordDate: '2026-12-01', close: 4700 }, // 4.44% exceeds tol
    ],
    0.5
  );
  assert.equal(recon.status, 'DISCREPANCIES_FOUND');
  assert.equal(recon.matchedCount, 1);
  assert.equal(recon.discrepancyCount, 1);
  assert.equal(recon.discrepancies[0].entityKey, 'BBRI');

  assert.equal(sanitizeCsvCell('=cmd|"/C calc"!A0'), "'=cmd|\"/C calc\"!A0".includes('"') ? `"'=cmd|""/C calc""!A0"` : "'=cmd|\"/C calc\"!A0");
  assert.ok(sanitizeCsvCell('=1+1').startsWith("'=1+1"));
  assert.ok(sanitizeCsvCell('+SUM(A1)').startsWith("'+SUM(A1)"));
  assert.ok(sanitizeCsvCell('@HYPERLINK()').startsWith("'@HYPERLINK()"));
});
