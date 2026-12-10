import test from 'node:test';
import assert from 'node:assert/strict';
import type { StockSummary } from '../context/TerminalContext.tsx';
import {
  buildBusinessModelIntelligence,
  computeTransparentFundamentalScorecard,
  summarizeSegmentAnalysis,
} from './researchWorkbench/researchScoringAndBusinessEngine.ts';
import {
  buildAnalystReportOutputs,
  runBullBearAdjudicatorDebate,
  runUnifiedValuationOrchestrator,
} from './researchWorkbench/valuationAndDebateEngine.ts';
import { RESEARCH_WORKBENCH_SUBMODULES } from './researchWorkbench/types.ts';

function makeMockStock(overrides: Partial<StockSummary> = {}): StockSummary {
  return {
    id: 'asset-bbca',
    symbol: 'BBCA',
    yahooSymbol: 'BBCA.JK',
    name: 'Bank Central Asia Tbk',
    board: 'Utama',
    listingDate: '2000-05-31',
    listingStatus: 'ACTIVE',
    isSyariah: false,
    indicesMembership: ['IDX30', 'LQ45'],
    sectorCode: 'FIN',
    sectorName: 'Keuangan & Perbankan',
    industryName: 'Bank',
    sharesOutstanding: 123_275_000_000,
    close: 9800,
    prevClose: 9700,
    changePct: 1.03,
    volume: 55_000_000,
    tradingValue: 539_000_000_000,
    marketCap: 1_208_095_000_000_000,
    priceDate: '2026-12-08',
    sourceProvider: 'IDX_FEED',
    high52w: 10900,
    low52w: 8400,
    beta1y: 0.92,
    ratios: {
      asOfDate: '2026-12-08',
      per: 22.4,
      pbv: 4.5,
      peg: 1.8,
      evEbitda: null,
      roePct: 21.8,
      roaPct: 3.4,
      roicPct: 18.2,
      der: 4.1,
      currentRatio: null,
      grossMarginPct: null,
      operatingMarginPct: 48.0,
      netMarginPct: 38.5,
      revenueGrowthPct: 11.2,
      epsGrowthPct: 12.4,
      netIncomeGrowthPct: 12.6,
      dividendYieldPct: 2.9,
      payoutRatioPct: 50.0,
      freeCashFlow: 42_000_000_000_000,
      eps: 437.5,
      bvps: 2177.8,
    },
    technicals: {
      rsi14: 58,
      sma20: 9650,
      sma50: 9500,
      sma200: 9200,
      macd: 45,
      macdSignal: 30,
      goldenCross: true,
      deathCross: false,
      volumeBreakout: false,
      momentum20dPct: 3.2,
    },
    ...overrides,
  };
}

const SAMPLE_STATEMENTS = [
  {
    fiscalYear: 2023,
    statementType: 'INCOME',
    publicationDate: '2024-02-15',
    sourceProvider: 'IDX_FILING',
    items: [
      { lineCode: 'REVENUE', lineName: 'Pendapatan', amount: 95_000_000_000_000 },
      { lineCode: 'EBIT', lineName: 'Laba Usaha', amount: 48_000_000_000_000 },
      { lineCode: 'NET_INCOME', lineName: 'Laba Bersih', amount: 41_000_000_000_000 },
    ],
  },
  {
    fiscalYear: 2024,
    statementType: 'INCOME',
    publicationDate: '2025-02-15',
    sourceProvider: 'IDX_FILING',
    items: [
      { lineCode: 'REVENUE', lineName: 'Pendapatan', amount: 106_000_000_000_000 },
      { lineCode: 'EBIT', lineName: 'Laba Usaha', amount: 54_000_000_000_000 },
      { lineCode: 'NET_INCOME', lineName: 'Laba Bersih', amount: 46_000_000_000_000 },
    ],
  },
  {
    fiscalYear: 2024,
    statementType: 'BALANCE',
    publicationDate: '2025-02-15',
    sourceProvider: 'IDX_FILING',
    items: [
      { lineCode: 'CASH', lineName: 'Kas', amount: 80_000_000_000_000 },
      { lineCode: 'TOTAL_ASSETS', lineName: 'Total Aset', amount: 1_400_000_000_000_000 },
      { lineCode: 'TOTAL_LIABILITIES', lineName: 'Total Liabilitas', amount: 1_140_000_000_000_000 },
      { lineCode: 'TOTAL_EQUITY', lineName: 'Total Ekuitas', amount: 260_000_000_000_000 },
      { lineCode: 'TOTAL_DEBT', lineName: 'Total Utang', amount: 30_000_000_000_000 },
    ],
  },
  {
    fiscalYear: 2024,
    statementType: 'CASHFLOW',
    publicationDate: '2025-02-15',
    sourceProvider: 'IDX_FILING',
    items: [
      { lineCode: 'CFO', lineName: 'Arus Kas Operasi', amount: 48_000_000_000_000 },
      { lineCode: 'CAPEX', lineName: 'CapEx', amount: 6_000_000_000_000 },
    ],
  },
];

const SAMPLE_RATIOS = [
  {
    fiscalYear: 2023,
    per: 23.0,
    pbv: 4.3,
    evEbitda: null,
    roePct: 20.5,
    roaPct: 3.2,
    roicPct: 17.1,
    der: 4.2,
    currentRatio: null,
    grossMarginPct: null,
    operatingMarginPct: 46.5,
    netMarginPct: 37.2,
    revenueGrowthPct: 10.1,
    epsGrowthPct: 11.4,
    netIncomeGrowthPct: 11.4,
    dividendYieldPct: 2.7,
    freeCashFlow: 37_000_000_000_000,
  },
  {
    fiscalYear: 2024,
    per: 22.4,
    pbv: 4.5,
    evEbitda: null,
    roePct: 21.8,
    roaPct: 3.4,
    roicPct: 18.2,
    der: 4.1,
    currentRatio: null,
    grossMarginPct: null,
    operatingMarginPct: 48.0,
    netMarginPct: 38.5,
    revenueGrowthPct: 11.2,
    epsGrowthPct: 12.4,
    netIncomeGrowthPct: 12.6,
    dividendYieldPct: 2.9,
    freeCashFlow: 42_000_000_000_000,
  },
];

test('Submodule directory exposes all 20 institutional research workbench sections', () => {
  assert.equal(RESEARCH_WORKBENCH_SUBMODULES.length, 20);
  assert.equal(RESEARCH_WORKBENCH_SUBMODULES[0].key, 'overview');
  assert.equal(RESEARCH_WORKBENCH_SUBMODULES[19].key, 'archive');
});

test('Fundamental Quality Scorecard enforces weighted normalization and missing-data honesty', () => {
  const fullScore = computeTransparentFundamentalScorecard({
    stock: makeMockStock(),
    ratiosHistory: SAMPLE_RATIOS,
    statements: SAMPLE_STATEMENTS,
    shareholders: [
      { holderName: 'PT Dwimuria Investama', holderType: 'CONTROLLING', ownershipPct: 54.94 },
      { holderName: 'Masyarakat', holderType: 'PUBLIC', ownershipPct: 45.06 },
    ],
    auditor: 'KAP Tanudiredja (PwC Indonesia)',
    businessDescription: 'Bank swasta terbesar di Indonesia dengan franchise CASA.',
    marketCapIdr: 1_208_095_000_000_000,
  });

  assert.equal(fullScore.dimensions.length, 8);
  assert.ok(fullScore.totalScore > 65);
  assert.equal(fullScore.measuredWeightPct, 100);

  // Sparse issuer with missing ratios & statements must mark MISSING_DATA honestly
  const sparseStock = makeMockStock({
    symbol: 'SPARSE',
    ratios: null,
    sectorName: 'Teknologi',
  });
  const sparseScore = computeTransparentFundamentalScorecard({
    stock: sparseStock,
    ratiosHistory: [],
    statements: [],
    shareholders: [],
    auditor: null,
    businessDescription: null,
    marketCapIdr: null,
  });

  const missingDims = sparseScore.dimensions.filter((d) => d.status === 'MISSING_DATA');
  assert.ok(missingDims.length >= 5, 'Sparse stock must report MISSING_DATA dimensions honestly');
  assert.ok(sparseScore.measuredWeightPct < 50);
  assert.ok(sparseScore.missingDataWarnings.length >= 5);
});

test('Business Model Intelligence & Segment HHI concentration summarize accurately', () => {
  const bm = buildBusinessModelIntelligence({
    symbol: 'BBCA',
    companyName: 'Bank Central Asia Tbk',
    sectorName: 'Keuangan & Perbankan',
    overview: 'Bank ritel & korporasi terkemuka di Indonesia.',
    competitiveLandscape: 'Keunggulan CASA berbiaya rendah.',
    businessSegments: [
      { name: 'Perbankan Korporasi', revenueSharePct: 45 },
      { name: 'Perbankan Ritel & Konsumer', revenueSharePct: 35 },
      { name: 'Tresuri & Lainnya', revenueSharePct: 20 },
    ],
  });
  assert.equal(bm.businessCycle, 'CYCLICAL_RATE_SENSITIVE');
  assert.equal(bm.evidenceCategory, 'VERIFIED_FACT');

  const segSummary = summarizeSegmentAnalysis([
    { segmentType: 'BUSINESS', segmentName: 'Korporasi', fiscalYear: 2024, revenueAmount: 50e12, revenueSharePct: 50, yoyGrowthPct: 14, operatingMarginPct: 48, capitalAllocationAmount: null, forecastGrowthPct: 11, sourceRef: 'AR2024', dataStatus: 'REPORTED' },
    { segmentType: 'BUSINESS', segmentName: 'Ritel', fiscalYear: 2024, revenueAmount: 50e12, revenueSharePct: 50, yoyGrowthPct: 9, operatingMarginPct: 52, capitalAllocationAmount: null, forecastGrowthPct: 9, sourceRef: 'AR2024', dataStatus: 'REPORTED' },
  ]);
  assert.equal(segSummary.herfindahlConcentrationIndex, 5000);
  assert.equal(segSummary.fastestGrowingSegment, 'Korporasi');
  assert.equal(segSummary.highestMarginSegment, 'Ritel');
  assert.equal(segSummary.shareSumPct, 100);
});

test('Unified Valuation Orchestrator is deterministic, reproducible, and generates Football Field + 5x5 Sensitivity Grid', () => {
  const params = {
    symbol: 'BBCA',
    companyName: 'Bank Central Asia Tbk',
    sectorName: 'Keuangan & Perbankan',
    currentPrice: 9800,
    sharesOutstanding: 123_275_000_000,
    asOfDate: '2026-12-08',
    sourceProvider: 'IDX_GOVERNED',
    statements: SAMPLE_STATEMENTS,
    ratiosHistory: SAMPLE_RATIOS,
    latestDps: 270,
    peerMetrics: [
      { symbol: 'BMRI', per: 11.2, pbv: 2.1, evEbitda: null },
      { symbol: 'BBRI', per: 12.0, pbv: 2.3, evEbitda: null },
    ],
    assumptions: { revenueGrowth5yPct: 10, ebitMarginPct: 46, terminalGrowthPct: 4 },
  };
  const run1 = runUnifiedValuationOrchestrator(params);
  const run2 = runUnifiedValuationOrchestrator(params);

  assert.equal(run1.weightedCompositeFairValue, run2.weightedCompositeFairValue);
  assert.ok(run1.footballField.length >= 6);
  assert.equal(run1.sensitivityGrid.waccValuesPct.length, 5);
  assert.equal(run1.sensitivityGrid.terminalGrowthValuesPct.length, 5);
  assert.equal(run1.sensitivityGrid.matrix.length, 5);
  assert.ok(run1.provenance.engineModules.some((m) => m.includes('finance.ts')));
});

test('Bull/Bear Adjudicator flags unsupported claims and Analyst Report sanitizes CSV/HTML outputs', () => {
  const scorecard = computeTransparentFundamentalScorecard({
    stock: makeMockStock(),
    ratiosHistory: SAMPLE_RATIOS,
    statements: SAMPLE_STATEMENTS,
    shareholders: [{ holderName: 'PT Dwimuria', holderType: 'CONTROLLING', ownershipPct: 55 }],
    auditor: 'PwC',
    marketCapIdr: 1_208_095_000_000_000,
  });
  const valuation = runUnifiedValuationOrchestrator({
    symbol: 'BBCA',
    companyName: 'Bank Central Asia Tbk',
    sectorName: 'Keuangan',
    currentPrice: 9800,
    sharesOutstanding: 123_275_000_000,
    asOfDate: '2026-12-08',
    sourceProvider: 'IDX',
    statements: SAMPLE_STATEMENTS,
    ratiosHistory: SAMPLE_RATIOS,
    latestDps: 270,
    peerMetrics: [],
  });

  const debateNoEvidence = runBullBearAdjudicatorDebate({
    symbol: 'BBCA',
    companyName: 'Bank Central Asia Tbk',
    scorecard,
    valuation,
    evidenceList: [{ claim: 'Klaim usang', evidenceCategory: 'ANALYST_ASSUMPTION', verificationStatus: 'DISPUTED' }],
    risks: [{ riskTitle: 'Risiko Suku Bunga', impact: 'HIGH', probability: 'MEDIUM' }],
    catalysts: [{ title: 'Dividen Interim', direction: 'POSITIVE' }],
    macroRegimeLabel: 'NEUTRAL_TRANSITION',
  });
  assert.equal(debateNoEvidence.adjudicatorVerdict.evidenceCoveragePct, 0);
  assert.ok(debateNoEvidence.unsupportedClaims.length >= 2);

  const report = buildAnalystReportOutputs({
    symbol: 'BBCA',
    companyName: 'Bank Central Asia Tbk',
    sectorName: 'Keuangan',
    reportTitle: 'Laporan <script>alert(1)</script>',
    versionTag: 'v1.0',
    currentPrice: 9800,
    weightedFairValue: valuation.weightedCompositeFairValue,
    rating: valuation.impliedRating,
    conviction: 'HIGH',
    scorecard,
    valuation,
    debate: debateNoEvidence,
    thesisSummary: '=SUM(A1:A2) Tesis inti',
    evidenceRows: [{ claim: '=CMD|calc', source: 'IDX', evidenceCategory: 'VERIFIED_FACT', verificationStatus: 'VERIFIED' }],
    risks: [],
    catalysts: [],
    warnings: [],
  });

  assert.ok(!report.htmlContent.includes('<script>'), 'HTML output must escape script tags');
  assert.ok(report.htmlContent.includes('&lt;script&gt;'));
  assert.ok(report.csvContent.includes("'=CMD|calc"), 'CSV output must neutralize formula prefix');
});
