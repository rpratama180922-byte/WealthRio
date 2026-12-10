import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODEL_RISK_INVENTORY,
  computeEarningsQualityAndWorkingCapital,
  computeEventStudyCAR,
  evaluateDecisionAttribution,
  buildFinancialKnowledgeGraph,
  buildTwelveRoleCommitteeMatrix,
} from './sharedContracts.ts';
import { domainEventBus } from '../server/services/domainEventBus.ts';

test('MODEL_RISK_INVENTORY contains complete metadata and zero unvalidated orphans', () => {
  assert.ok(MODEL_RISK_INVENTORY.length >= 12);
  for (const m of MODEL_RISK_INVENTORY) {
    assert.ok(m.modelId.length > 2);
    assert.ok(m.formulaExpression.length > 5);
    assert.ok(m.inputRequirements.length >= 1);
    assert.ok(m.knownLimitations.length >= 1);
  }
});

test('computeEarningsQualityAndWorkingCapital computes Beneish M-Score, Sloan Accrual, 5-Factor DuPont and CCC accurately', () => {
  const healthy = computeEarningsQualityAndWorkingCapital({
    symbol: 'TLKM',
    sectorName: 'Infrastruktur',
    periods: [
      {
        fiscalYear: 2024,
        publicationDate: '2025-03-31',
        items: {
          REVENUE: 140_000,
          GROSS_PROFIT: 80_000,
          COGS: 60_000,
          EBIT: 42_000,
          EBT: 38_000,
          NET_INCOME: 24_000,
          CFO: 36_000,
          TOTAL_ASSETS: 280_000,
          TOTAL_EQUITY: 130_000,
          CURRENT_ASSETS: 55_000,
          CURRENT_LIABILITIES: 45_000,
          TOTAL_DEBT: 65_000,
          ACCOUNTS_RECEIVABLE: 12_000,
          INVENTORY: 2_000,
          ACCOUNTS_PAYABLE: 15_000,
          PPE: 165_000,
          DEPRECIATION: 22_000,
          SGA: 18_000,
        },
      },
      {
        fiscalYear: 2025,
        publicationDate: '2026-03-31',
        items: {
          REVENUE: 150_000,
          GROSS_PROFIT: 88_000,
          COGS: 62_000,
          EBIT: 46_000,
          EBT: 41_500,
          NET_INCOME: 26_500,
          CFO: 40_000,
          TOTAL_ASSETS: 292_000,
          TOTAL_EQUITY: 140_000,
          CURRENT_ASSETS: 60_000,
          CURRENT_LIABILITIES: 46_000,
          TOTAL_DEBT: 62_000,
          ACCOUNTS_RECEIVABLE: 12_500,
          INVENTORY: 2_100,
          ACCOUNTS_PAYABLE: 16_000,
          PPE: 170_000,
          DEPRECIATION: 23_000,
          SGA: 18_500,
        },
      },
    ],
  });

  assert.equal(healthy.beneishMScore.status, 'VALID');
  assert.ok(healthy.beneishMScore.score !== null && healthy.beneishMScore.score < -1.78);
  assert.equal(healthy.beneishMScore.verdict, 'AMAN (LOW_RISK)');
  assert.equal(healthy.sloanAccrual.status, 'VALID');
  assert.equal(healthy.sloanAccrual.verdict, 'KUALITAS_KAS_TINGGI');
  assert.equal(healthy.dupont5Factor.status, 'VALID');
  assert.ok((healthy.dupont5Factor.computedRoePct ?? 0) > 15);
  assert.equal(healthy.workingCapital.status, 'VALID');
  assert.ok(healthy.workingCapital.cccDays !== null);

  // Manipulated aggressive accruals scenario
  const aggressive = computeEarningsQualityAndWorkingCapital({
    symbol: 'TEST',
    sectorName: 'Barang Konsumen',
    periods: [
      {
        fiscalYear: 2024,
        publicationDate: '2025-03-31',
        items: {
          REVENUE: 100,
          GROSS_PROFIT: 40,
          EBIT: 15,
          EBT: 14,
          NET_INCOME: 10,
          CFO: 12,
          TOTAL_ASSETS: 100,
          TOTAL_EQUITY: 50,
          CURRENT_ASSETS: 40,
          TOTAL_DEBT: 20,
          ACCOUNTS_RECEIVABLE: 10,
          PPE: 40,
          DEPRECIATION: 5,
          SGA: 15,
        },
      },
      {
        fiscalYear: 2025,
        publicationDate: '2026-03-31',
        items: {
          REVENUE: 190,
          GROSS_PROFIT: 52,
          EBIT: 35,
          EBT: 34,
          NET_INCOME: 30,
          CFO: -20, // huge negative CFO vs +30 Net Income
          TOTAL_ASSETS: 220,
          TOTAL_EQUITY: 80,
          CURRENT_ASSETS: 65,
          TOTAL_DEBT: 90,
          ACCOUNTS_RECEIVABLE: 55, // receivables ballooning
          PPE: 42,
          DEPRECIATION: 3,
          SGA: 20,
        },
      },
    ],
  });
  assert.ok((aggressive.beneishMScore.score ?? -99) > -1.78);
  assert.equal(aggressive.beneishMScore.verdict, 'WASPADA (ELEVATED)');
  assert.equal(aggressive.sloanAccrual.verdict, 'AKRUAL_AGRESIF');

  // Bank safeguard
  const bank = computeEarningsQualityAndWorkingCapital({
    symbol: 'BBCA',
    sectorName: 'Keuangan',
    periods: [
      { fiscalYear: 2024, publicationDate: '2025-02-01', items: { REVENUE: 100, NET_INCOME: 50, CFO: 55, TOTAL_ASSETS: 1400, TOTAL_EQUITY: 250 } },
    ],
  });
  assert.equal(bank.beneishMScore.status, 'NOT_APPLICABLE_BANK');
  assert.equal(bank.workingCapital.status, 'NOT_APPLICABLE_BANK');
});

test('computeEventStudyCAR detects statistically significant positive shock on event date', () => {
  const dates: string[] = [];
  const assetBars: Array<{ date: string; close: number }> = [];
  const benchBars: Array<{ date: string; close: number }> = [];

  let pAsset = 1000;
  let pBench = 7000;
  for (let i = 0; i < 95; i++) {
    const dt = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    dates.push(dt);
    const rM = i % 2 === 0 ? 0.002 : -0.001;
    let rA = rM * 1.1;
    if (i === 75) rA += 0.14; // +14% earnings surprise shock at index 75
    pBench *= 1 + rM;
    pAsset *= 1 + rA;
    benchBars.push({ date: dt, close: Number(pBench.toFixed(2)) });
    assetBars.push({ date: dt, close: Number(pAsset.toFixed(2)) });
  }

  const res = computeEventStudyCAR({
    symbol: 'ASII',
    eventDate: dates[75],
    assetBars,
    benchmarkBars: benchBars,
    preDays: 3,
    postDays: 5,
    estimationWindowDays: 50,
  });

  assert.equal(res.status, 'VALID');
  assert.ok((res.totalCarPct ?? 0) > 10);
  assert.equal(res.statisticallySignificant5Pct, true);
  assert.ok(res.series.some((pt) => pt.relDay === 0 && pt.abnormalReturnPct > 10));
});

test('evaluateDecisionAttribution separates strong process from lucky/weak outcomes across 4 quadrants', () => {
  const earned = evaluateDecisionAttribution({
    decisionId: '1',
    symbol: 'BBCA',
    action: 'BUY',
    processScore: 85,
    expectedReturnPct: 12,
    realizedReturnPct: 18,
    benchmarkReturnPct: 5,
    decisionDate: '2026-01-10',
    horizonLabel: '1Y',
    conviction: 'HIGH',
    entryPrice: 9000,
    currentPrice: 10620,
    rationale: 'CASA > 80%',
    riskFactors: 'Foreign outflow',
    evidenceSources: ['FS', 'DCF'],
  });
  assert.equal(earned.quadrant, 'CORRECT_PROCESS_POSITIVE_OUTCOME');

  const lucky = evaluateDecisionAttribution({
    decisionId: '2',
    symbol: 'ADRO',
    action: 'BUY',
    processScore: 40,
    expectedReturnPct: 10,
    realizedReturnPct: 14,
    benchmarkReturnPct: 4,
    decisionDate: '2026-01-10',
    horizonLabel: '1Y',
    conviction: 'LOW',
    entryPrice: 2000,
    currentPrice: 2280,
    rationale: 'FOMO',
    riskFactors: 'None checked',
    evidenceSources: [],
  });
  assert.equal(lucky.quadrant, 'WEAK_PROCESS_POSITIVE_OUTCOME');
  assert.ok(buildTwelveRoleCommitteeMatrix({
    symbol: 'BBCA',
    sectorName: 'Keuangan',
    per: 20,
    pbv: 4.1,
    roePct: 21,
    der: 4.5,
    dividendYieldPct: 3.1,
    weightInPortfolioPct: 18,
  }).length === 12);
});

test('buildFinancialKnowledgeGraph connects controllers, sectors, portfolios & contagion hubs', () => {
  const graph = buildFinancialKnowledgeGraph({
    portfolioName: 'Core BEI',
    holdings: [
      { symbol: 'BBCA', name: 'Bank Central Asia', sectorName: 'Keuangan', weightPct: 30, marketValue: 30_000_000 },
      { symbol: 'BMRI', name: 'Bank Mandiri', sectorName: 'Keuangan', weightPct: 20, marketValue: 20_000_000 },
    ],
    universeStocks: [
      { symbol: 'BBCA', name: 'Bank Central Asia', sectorName: 'Keuangan', changePct: 1.2 },
      { symbol: 'BMRI', name: 'Bank Mandiri', sectorName: 'Keuangan', changePct: 0.8 },
    ],
    shareholders: [
      { symbol: 'BBCA', holderName: 'PT Dwimuria Investama', holderType: 'CONTROLLING', ownershipPct: 54.9 },
    ],
    theses: [{ id: 't1', symbol: 'BBCA', title: 'Core Bank', conviction: 'HIGH', status: 'ACTIVE' }],
  });

  assert.ok(graph.nodes.length >= 6);
  assert.ok(graph.edges.length >= 4);
  assert.ok(graph.contagionAlerts.some((a) => a.hubKind === 'SECTOR' && a.combinedPortfolioWeightPct === 50 && a.severity === 'HIGH'));
});

test('domainEventBus enforces idempotency deduplication and delivers events to subscribers', async () => {
  domainEventBus.clearForTests();
  let deliveredCount = 0;
  const unsub = domainEventBus.subscribe('PortfolioPositionChanged', () => {
    deliveredCount++;
  });

  const ev1 = await domainEventBus.publish({
    eventName: 'PortfolioPositionChanged',
    idempotencyKey: 'tx-unit-test-123',
    entityType: 'transaction',
    entityId: 'tx-1',
    sourceModule: 'TEST',
    payload: { symbol: 'BBCA', units: 100 },
    persistAudit: false,
  });
  const ev2 = await domainEventBus.publish({
    eventName: 'PortfolioPositionChanged',
    idempotencyKey: 'tx-unit-test-123',
    entityType: 'transaction',
    entityId: 'tx-1',
    sourceModule: 'TEST',
    payload: { symbol: 'BBCA', units: 100 },
    persistAudit: false,
  });
  unsub();

  assert.equal(ev1.status, 'DISPATCHED');
  assert.equal(ev2.status, 'DEDUPLICATED');
  assert.equal(deliveredCount, 1);
});
