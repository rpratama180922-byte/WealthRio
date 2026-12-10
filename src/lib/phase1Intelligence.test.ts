import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStatementDiagnostics,
  evaluateCompanyMoatAndFiveForces,
  computeCapmWacc,
  buildIntegratedThreeStatementModel,
  evaluateMacroRegimeAndScenarios,
  classifyUnifiedEvents,
} from './phase1Intelligence.ts';
import { calculateReverseDCF } from './quantExpansion.ts';
import { calculateDCF } from './finance.ts';

test('Module 02 Statement Diagnostics: enforces Point-in-Time cutoff, Common-Size, Balance Sheet reconciliation, and Solvency', () => {
  const statements = [
    {
      fiscalYear: 2024,
      statementType: 'INCOME',
      publicationDate: '2025-03-10',
      items: [
        { lineCode: 'REVENUE', amount: 10_000_000_000_000 },
        { lineCode: 'GROSS_PROFIT', amount: 4_500_000_000_000 },
        { lineCode: 'EBIT', amount: 2_800_000_000_000 },
        { lineCode: 'NET_INCOME', amount: 2_100_000_000_000 },
      ],
    },
    {
      fiscalYear: 2024,
      statementType: 'BALANCE',
      publicationDate: '2025-03-10',
      items: [
        { lineCode: 'TOTAL_ASSETS', amount: 25_000_000_000_000 },
        { lineCode: 'TOTAL_LIABILITIES', amount: 10_000_000_000_000 },
        { lineCode: 'TOTAL_EQUITY', amount: 15_000_000_000_000 },
        { lineCode: 'CASH', amount: 4_000_000_000_000 },
        { lineCode: 'CURRENT_ASSETS', amount: 12_000_000_000_000 },
        { lineCode: 'CURRENT_LIABILITIES', amount: 5_000_000_000_000 },
        { lineCode: 'INVENTORY', amount: 1_500_000_000_000 },
        { lineCode: 'TOTAL_DEBT', amount: 3_000_000_000_000 },
      ],
    },
    {
      fiscalYear: 2025,
      statementType: 'INCOME',
      publicationDate: '2026-03-15', // Future relative to asOfDate 2025-12-31
      items: [
        { lineCode: 'REVENUE', amount: 12_500_000_000_000 },
        { lineCode: 'EBIT', amount: 3_500_000_000_000 },
        { lineCode: 'NET_INCOME', amount: 2_700_000_000_000 },
      ],
    },
  ];

  // PIT Check: asOfDate = 2025-12-31 MUST exclude FY2025 published on 2026-03-15
  const pitRes = computeStatementDiagnostics({
    symbol: 'TEST',
    sectorName: 'Barang Konsumen Primer',
    statements,
    asOfDate: '2025-12-31',
  });
  assert.equal(pitRes.latestFiscalYear, 2024);
  assert.equal(pitRes.reconciliation.balanced, true);
  assert.equal(pitRes.reconciliation.discrepancyAmount, 0);
  assert.ok(pitRes.solvencyAndLiquidity.quickRatio !== null && pitRes.solvencyAndLiquidity.quickRatio > 1.5);
  assert.ok(pitRes.solvencyAndLiquidity.interestCoverage !== null && pitRes.solvencyAndLiquidity.interestCoverage > 5);

  const fullRes = computeStatementDiagnostics({
    symbol: 'TEST',
    sectorName: 'Barang Konsumen Primer',
    statements,
  });
  assert.equal(fullRes.latestFiscalYear, 2025);
  const revRow = fullRes.commonSizeTable.find((r) => r.lineCode === 'REVENUE');
  assert.equal(revRow?.yoyChangePct, 25);
});

test('Module 01 Moat & Porter 5 Forces: scores wide-moat issuer accurately from financial history', () => {
  const moat = evaluateCompanyMoatAndFiveForces({
    symbol: 'BBCA',
    companyName: 'Bank Central Asia Tbk',
    sectorName: 'Keuangan',
    marketCapIdr: 1_100_000_000_000_000,
    ratiosHistory: [
      { fiscalYear: 2023, per: 22, pbv: 4.5, roePct: 21, der: 4.2, netMarginPct: 48, revenueGrowthPct: 12, freeCashFlow: 40_000_000_000_000 },
      { fiscalYear: 2024, per: 21, pbv: 4.3, roePct: 22, der: 4.1, netMarginPct: 49, revenueGrowthPct: 11, freeCashFlow: 45_000_000_000_000 },
    ],
  });
  assert.equal(moat.moatDimensions.length, 5);
  assert.equal(moat.porterFiveForces.length, 5);
  assert.equal(moat.moatRating, 'WIDE_MOAT');
  assert.ok(moat.totalMoatScore >= 76);
});

test('Module 03 CAPM WACC, Integrated 3-Statement 5Y Model (A == L+E invariant) & Reverse DCF round-trip', () => {
  const capm = computeCapmWacc({
    riskFreeRatePct: 6.8,
    beta: 1.0,
    equityRiskPremiumPct: 6.0,
    costOfDebtPreTaxPct: 8.5,
    taxRatePct: 22,
    debtWeightPct: 20,
  });
  assert.equal(capm.costOfEquityPct, 12.8);
  assert.ok(capm.waccPct > 10 && capm.waccPct < 13);

  const model = buildIntegratedThreeStatementModel({
    baseYear: 2025,
    baseRevenue: 100_000_000_000_000,
    baseCash: 15_000_000_000_000,
    baseDebt: 20_000_000_000_000,
    baseNetPpe: 35_000_000_000_000,
    baseWorkingCapital: 10_000_000_000_000,
    baseEquity: 40_000_000_000_000,
    sharesOutstanding: 10_000_000_000,
    currentPrice: 12_000,
    revenueGrowthPct: 9.0,
    ebitMarginPct: 25.0,
    daPctOfRev: 4.0,
    capexPctOfRev: 5.0,
    nwcPctOfRev: 10.0,
    taxRatePct: 22.0,
    interestRateOnDebtPct: 8.0,
    payoutRatioPct: 45.0,
    waccPct: 10.5,
    terminalGrowthPct: 4.0,
  });

  assert.equal(model.status, 'VALID');
  assert.equal(model.forecastYears.length, 5);
  assert.equal(model.allYearsBalanced, true);
  assert.equal(model.maxDiscrepancyIdr, 0);
  for (const col of model.forecastYears) {
    assert.equal(col.balanceSheetDiscrepancy, 0);
  }
  assert.ok((model.impliedValuation.intrinsicValuePerShare ?? 0) > 0);

  // Reverse DCF round-trip verification
  const revDcf = calculateReverseDCF({
    freeCashFlow: 20_000_000_000_000,
    sharesOutstanding: 10_000_000_000,
    netDebt: 5_000_000_000_000,
    wacc: 0.105,
    terminalGrowthRate: 0.04,
    currentPrice: 35_000,
    historicalGrowthPct: 9.0,
  });
  assert.equal(revDcf.status, 'VALID');
  assert.ok(revDcf.impliedGrowth5yPct !== null);
  const checkDcf = calculateDCF({
    freeCashFlow: 20_000_000_000_000,
    sharesOutstanding: 10_000_000_000,
    netDebt: 5_000_000_000_000,
    growthRate5Y: (revDcf.impliedGrowth5yPct ?? 0) / 100,
    terminalGrowthRate: 0.04,
    wacc: 0.105,
    currentPrice: 35_000,
  });
  assert.ok(Math.abs((checkDcf.intrinsicValuePerShare ?? 0) - 35_000) < 250);
});

test('Module 08 Macro Regime Classifier & Module 09 Unified Event Intelligence Scanner', () => {
  const tightRegime = evaluateMacroRegimeAndScenarios({
    usdIdr: 16500,
    usdIdrChangePct: 1.1,
    biRatePct: 6.5,
    inflationPct: 4.2,
    sbn10yPct: 7.2,
    sbn2yPct: 6.9,
    brentPrice: 88,
    brentChangePct: 2.1,
    goldPrice: 2700,
    ihsgChangePct: -0.9,
    observationDate: '2026-12-07',
  });
  assert.equal(tightRegime.regimeCode, 'INFLATION_TIGHTENING');
  assert.equal(tightRegime.sectorTransmissionMatrix.length, 11);
  assert.equal(tightRegime.scenarios.length, 5);

  const evCenter = classifyUnifiedEvents({
    dividends: [
      {
        id: 'd1',
        symbol: 'BBRI',
        companyName: 'Bank Rakyat Indonesia Tbk',
        fiscalYear: 2025,
        dividendType: 'FINAL',
        dps: 320,
        exDate: '2026-04-12',
        yieldPct: 6.8,
      },
    ],
    corporateActions: [],
    economicEvents: [
      {
        id: 'e1',
        date: '2026-12-18',
        title: 'RDG Bank Indonesia',
        category: 'MONETARY',
        impactLevel: 'HIGH',
        consensusEstimate: '6.00%',
        affectedSectors: ['Keuangan'],
      },
    ],
    stocksSnapshot: [
      { symbol: 'ANTM', name: 'Aneka Tambang Tbk', close: 1850, prevClose: 1700, volume: 90_000_000, turnover: 166_500_000_000 },
    ],
    latestMarketDate: '2026-12-07',
    portfolioSymbols: ['BBRI', 'ANTM'],
  });
  assert.equal(evCenter.summary.corporateCount, 1);
  assert.equal(evCenter.summary.macroCount, 1);
  assert.equal(evCenter.summary.anomalyCount, 1);
  assert.equal(evCenter.summary.portfolioAffectedCount, 2);
});
