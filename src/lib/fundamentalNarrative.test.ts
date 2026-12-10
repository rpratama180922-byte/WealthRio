import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFundamentalNarrativeReport,
  exportFundamentalNarrativeAsMarkdown,
} from './fundamentalNarrative.ts';
import { calculateDCF, calculateDDM } from './finance.ts';
import { calculateAPVValuation, calculateTwoStageDDM } from './quantModels.ts';
import type { PortfolioRecord, StockSummary } from '../context/TerminalContext.tsx';

function makeStock(symbol: string, sectorName: string, beta = 1.0): StockSummary {
  return {
    id: symbol,
    symbol,
    yahooSymbol: `${symbol}.JK`,
    name: `${symbol} Tbk`,
    board: 'Main',
    listingDate: '2002-01-01',
    listingStatus: 'ACTIVE',
    isSyariah: sectorName !== 'Keuangan',
    indicesMembership: ['IDX30', 'LQ45'],
    sectorCode: sectorName === 'Keuangan' ? 'FIN' : 'CONS',
    sectorName,
    industryName: sectorName,
    sharesOutstanding: 10_000_000_000,
    close: 4000,
    prevClose: 3960,
    changePct: 1.0,
    volume: 12_000_000,
    tradingValue: 48_000_000_000,
    marketCap: 40_000_000_000_000,
    priceDate: '2026-11-30',
    sourceProvider: 'MOCK',
    high52w: 4600,
    low52w: 3500,
    beta1y: beta,
    ratios: {
      asOfDate: '2025-12-31',
      per: 10.5,
      pbv: 1.8,
      peg: null,
      evEbitda: null,
      roePct: 19.5,
      roaPct: 11.2,
      roicPct: 16.5,
      der: 0.35,
      currentRatio: 2.2,
      grossMarginPct: 44.0,
      operatingMarginPct: 24.0,
      netMarginPct: 18.0,
      revenueGrowthPct: 12.5,
      netIncomeGrowthPct: 15.0,
      epsGrowthPct: 15.0,
      dividendYieldPct: 4.5,
      payoutRatioPct: 50.0,
      eps: 380,
      bvps: 2200,
      freeCashFlow: 4_500_000_000_000,
    },
    technicals: {
      rsi14: 55,
      sma20: 3980,
      sma50: 3920,
      sma200: 3850,
      macd: 12,
      macdSignal: 8,
      goldenCross: true,
      deathCross: false,
      volumeBreakout: false,
      momentum20dPct: 2.5,
    },
  };
}

const samplePortfolio: PortfolioRecord = {
  id: 'port-1',
  name: 'Core Dividend & Compounders',
  description: null,
  strategyType: 'CORE',
  baseCurrency: 'IDR',
  costBasisMethod: 'AVG_COST',
  benchmarkSymbol: '^JKSE',
  isDefault: true,
  notes: null,
  accounts: [],
  targets: [],
  transactions: [],
  summary: {
    costBasisMethod: 'AVG_COST',
    cashBalance: 25_000_000,
    netExternalCashflow: 95_000_000,
    investedCostBasis: 70_000_000,
    equityValue: 75_000_000,
    totalValue: 100_000_000,
    realizedPnl: 0,
    unrealizedPnl: 5_000_000,
    dividendIncome: 2_000_000,
    interestIncome: 0,
    totalFeesAndTaxes: 0,
    totalReturnAmount: 7_000_000,
    totalReturnPct: 7.4,
    hasMissingPrices: false,
    holdings: [
      {
        symbol: 'ICBP',
        assetName: 'ICBP Tbk',
        sectorName: 'Barang Konsumen Primer',
        units: 4000,
        lots: 40,
        avgCost: 9000,
        costBasisTotal: 36_000_000,
        marketPrice: 10000,
        marketValue: 40_000_000,
        unrealizedPnl: 4_000_000,
        unrealizedPnlPct: 11.1,
        realizedPnl: 0,
        dividendReceived: 0,
        yieldOnCostPct: 0,
        weightPct: 40,
        fifoLots: [],
      },
      {
        symbol: 'BBCA',
        assetName: 'BBCA Tbk',
        sectorName: 'Keuangan',
        units: 3500,
        lots: 35,
        avgCost: 9700,
        costBasisTotal: 33_950_000,
        marketPrice: 10000,
        marketValue: 35_000_000,
        unrealizedPnl: 1_050_000,
        unrealizedPnlPct: 3.1,
        realizedPnl: 0,
        dividendReceived: 0,
        yieldOnCostPct: 0,
        weightPct: 35,
        fifoLots: [],
      },
    ],
  },
};

describe('Fundamental & Valuation Narrative Analysis Engine', () => {
  const universe = [
    makeStock('ICBP', 'Barang Konsumen Primer', 0.8),
    makeStock('BBCA', 'Keuangan', 0.92),
    makeStock('OVER', 'Energi', 1.35),
  ];

  it('produces BUY / STRONG_BUY recommendation with all 4 stages and portfolio impact for undervalued compounder', () => {
    const currentPrice = 4000;
    const fcf = 5_200_000_000_000;
    const shares = 10_000_000_000;
    const dcf = calculateDCF({
      freeCashFlow: fcf,
      sharesOutstanding: shares,
      netDebt: -4_000_000_000_000,
      growthRate5Y: 0.1,
      terminalGrowthRate: 0.04,
      wacc: 0.1,
      currentPrice,
    });
    const ddm = calculateDDM(240, 0.06, 0.11, currentPrice);
    const twoStageDdm = calculateTwoStageDDM({
      dps0: 240,
      highGrowthRatePct: 10,
      highGrowthYears: 5,
      stableGrowthRatePct: 5,
      costOfEquityPct: 11,
      currentPrice,
    });

    const report = buildFundamentalNarrativeReport({
      symbol: 'ICBP',
      companyName: 'Indofood CBP Sukses Makmur Tbk',
      sectorName: 'Barang Konsumen Primer',
      currentPrice,
      sharesOutstanding: shares,
      stock: universe[0],
      stocksUniverse: universe,
      activePortfolio: samplePortfolio,
      statements: [
        {
          statementType: 'INCOME',
          fiscalYear: 2024,
          items: [
            { lineCode: 'REVENUE', amount: 65_000_000_000_000 },
            { lineCode: 'GROSS_PROFIT', amount: 26_000_000_000_000 },
            { lineCode: 'OPERATING_PROFIT', amount: 14_000_000_000_000 },
            { lineCode: 'NET_INCOME', amount: 8_200_000_000_000 },
          ],
        },
        {
          statementType: 'INCOME',
          fiscalYear: 2025,
          items: [
            { lineCode: 'REVENUE', amount: 73_000_000_000_000 },
            { lineCode: 'GROSS_PROFIT', amount: 31_500_000_000_000 },
            { lineCode: 'OPERATING_PROFIT', amount: 17_200_000_000_000 },
            { lineCode: 'NET_INCOME', amount: 9_800_000_000_000 },
          ],
        },
        {
          statementType: 'BALANCE',
          fiscalYear: 2025,
          items: [
            { lineCode: 'CASH', amount: 18_000_000_000_000 },
            { lineCode: 'TOTAL_ASSETS', amount: 120_000_000_000_000 },
            { lineCode: 'TOTAL_DEBT', amount: 14_000_000_000_000 },
            { lineCode: 'TOTAL_LIABILITIES', amount: 52_000_000_000_000 },
            { lineCode: 'TOTAL_EQUITY', amount: 68_000_000_000_000 },
          ],
        },
        {
          statementType: 'CASHFLOW',
          fiscalYear: 2025,
          items: [
            { lineCode: 'CFO', amount: 11_200_000_000_000 },
            { lineCode: 'CAPEX', amount: -3_100_000_000_000 },
            { lineCode: 'FCF', amount: 8_100_000_000_000 },
          ],
        },
      ],
      ratios: [
        {
          fiscalYear: 2025,
          per: 9.5,
          pbv: 1.6,
          roePct: 20.5,
          roaPct: 11.2,
          roicPct: 17.5,
          der: 0.32,
          currentRatio: 2.3,
          grossMarginPct: 43.1,
          operatingMarginPct: 23.5,
          netMarginPct: 13.4,
          revenueGrowthPct: 12.3,
          netIncomeGrowthPct: 19.5,
          dividendYieldPct: 6.0,
          payoutRatioPct: 50,
          eps: 420,
          bvps: 2500,
          freeCashFlow: fcf,
        },
      ],
      dividends: [{ dps: 240, fiscalYear: 2025 }],
      dcf,
      ddm,
      twoStageDdm,
    });

    assert.ok(report.verdict === 'STRONG_BUY' || report.verdict === 'BUY');
    assert.equal(report.recommendedOptionId, 'BUY_ACCUMULATE');
    assert.equal(report.stages.length, 4);
    assert.deepEqual(
      report.stages.map((s) => s.id),
      ['descriptive', 'diagnostic', 'predictive', 'prescriptive']
    );
    assert.equal(report.pillars.length, 4);
    assert.equal(report.options.length, 4);

    const buyOpt = report.options.find((o) => o.id === 'BUY_ACCUMULATE')!;
    assert.ok(buyOpt.impact.assetWeightAfterPct > buyOpt.impact.assetWeightBeforePct);
    assert.ok(buyOpt.impact.cashWeightAfterPct < buyOpt.impact.cashWeightBeforePct);
    assert.ok(report.companyFinancialImpact.bullets.length >= 3);
    assert.ok(report.companyBusinessImpact.bullets.length >= 3);

    const md = exportFundamentalNarrativeAsMarkdown(report, buyOpt);
    assert.ok(md.includes('Dampak Terhadap Keuangan Perusahaan'));
    assert.ok(md.includes('Dampak Terhadap Bisnis & Daya Saing Perusahaan'));
    assert.ok(md.includes('ICBP'));
  });

  it('produces SELL / TRIM_SELL verdict when company is overvalued with weak cash flow & high debt', () => {
    const overStock: StockSummary = {
      ...makeStock('OVER', 'Energi', 1.4),
      close: 5000,
      ratios: {
        asOfDate: '2025-12-31',
        per: 42,
        pbv: 4.5,
        peg: null,
        evEbitda: null,
        roePct: 5.5,
        roaPct: 1.5,
        roicPct: 4.2,
        der: 2.6,
        currentRatio: 0.85,
        grossMarginPct: 14,
        operatingMarginPct: 5,
        netMarginPct: 2.5,
        revenueGrowthPct: -8,
        netIncomeGrowthPct: -22,
        epsGrowthPct: -22,
        dividendYieldPct: 0.5,
        payoutRatioPct: 20,
        eps: 119,
        bvps: 1110,
        freeCashFlow: -900_000_000_000,
      },
    };

    const dcf = calculateDCF({
      freeCashFlow: -900_000_000_000,
      sharesOutstanding: 10_000_000_000,
      netDebt: 25_000_000_000_000,
      growthRate5Y: 0.05,
      terminalGrowthRate: 0.03,
      wacc: 0.12,
      currentPrice: 5000,
    });
    const ddm = calculateDDM(25, 0.02, 0.12, 5000);
    const apv = calculateAPVValuation({
      freeCashFlow: -900_000_000_000,
      sharesOutstanding: 10_000_000_000,
      totalDebt: 28_000_000_000_000,
      cash: 3_000_000_000_000,
      unleveredKePct: 12,
      growth5yPct: 5,
      terminalGrowthPct: 3,
      taxRatePct: 22,
      distressProbPct: 15,
      distressCostPctOfEv: 25,
      currentPrice: 5000,
    });

    const report = buildFundamentalNarrativeReport({
      symbol: 'OVER',
      companyName: 'Overvalued Leveraged Tbk',
      sectorName: 'Energi',
      currentPrice: 5000,
      sharesOutstanding: 10_000_000_000,
      stock: overStock,
      stocksUniverse: [overStock],
      activePortfolio: null,
      statements: [
        {
          statementType: 'INCOME',
          fiscalYear: 2025,
          items: [
            { lineCode: 'REVENUE', amount: 18_000_000_000_000 },
            { lineCode: 'NET_INCOME', amount: 450_000_000_000 },
          ],
        },
        {
          statementType: 'BALANCE',
          fiscalYear: 2025,
          items: [
            { lineCode: 'CASH', amount: 3_000_000_000_000 },
            { lineCode: 'TOTAL_DEBT', amount: 28_000_000_000_000 },
            { lineCode: 'TOTAL_EQUITY', amount: 10_800_000_000_000 },
          ],
        },
        {
          statementType: 'CASHFLOW',
          fiscalYear: 2025,
          items: [
            { lineCode: 'CFO', amount: 200_000_000_000 },
            { lineCode: 'CAPEX', amount: -1_100_000_000_000 },
            { lineCode: 'FCF', amount: -900_000_000_000 },
          ],
        },
      ],
      ratios: [
        {
          fiscalYear: 2025,
          per: 42,
          pbv: 4.5,
          roePct: 5.5,
          roaPct: 1.5,
          der: 2.6,
          currentRatio: 0.85,
          grossMarginPct: 14,
          netMarginPct: 2.5,
          revenueGrowthPct: -8,
          netIncomeGrowthPct: -22,
          dividendYieldPct: 0.5,
          freeCashFlow: -900_000_000_000,
        },
      ],
      dividends: [{ dps: 25, fiscalYear: 2025 }],
      dcf,
      ddm,
      apvVal: apv,
    });

    assert.ok(report.verdict === 'SELL' || report.verdict === 'TRIM_SELL');
    assert.equal(report.recommendedOptionId, 'TRIM_EXIT_TO_CASH');
    assert.equal(report.hasPortfolioContext, false);
    const trimOpt = report.options.find((o) => o.id === 'TRIM_EXIT_TO_CASH')!;
    assert.ok(trimOpt.impact.cashWeightAfterPct > trimOpt.impact.cashWeightBeforePct);
  });

  it('handles banking sector (Keuangan) DER semantics appropriately', () => {
    const bankStock = makeStock('BBCA', 'Keuangan', 0.92);
    const dcf = calculateDCF({
      freeCashFlow: 40_000_000_000_000,
      sharesOutstanding: 123_275_000_000,
      netDebt: -10_000_000_000_000,
      growthRate5Y: 0.08,
      terminalGrowthRate: 0.04,
      wacc: 0.105,
      currentPrice: 9800,
    });
    const ddm = calculateDDM(295, 0.06, 0.105, 9800);

    const report = buildFundamentalNarrativeReport({
      symbol: 'BBCA',
      companyName: 'Bank Central Asia Tbk',
      sectorName: 'Keuangan',
      currentPrice: 9800,
      sharesOutstanding: 123_275_000_000,
      stock: bankStock,
      stocksUniverse: universe,
      activePortfolio: samplePortfolio,
      statements: [
        {
          statementType: 'BALANCE',
          fiscalYear: 2025,
          items: [
            { lineCode: 'CASH', amount: 150_000_000_000_000 },
            { lineCode: 'TOTAL_DEBT', amount: 140_000_000_000_000 },
            { lineCode: 'TOTAL_EQUITY', amount: 260_000_000_000_000 },
            { lineCode: 'TOTAL_ASSETS', amount: 1_450_000_000_000_000 },
          ],
        },
      ],
      ratios: [
        {
          fiscalYear: 2025,
          per: 22.0,
          pbv: 4.5,
          roePct: 22.5,
          roaPct: 3.4,
          der: 4.5,
          netMarginPct: 48,
          revenueGrowthPct: 9.5,
          netIncomeGrowthPct: 11.0,
          dividendYieldPct: 3.0,
          freeCashFlow: 40_000_000_000_000,
        },
      ],
      dividends: [{ dps: 295, fiscalYear: 2025 }],
      dcf,
      ddm,
    });

    assert.equal(report.isFinancialSector, true);
    const balPillar = report.pillars.find((p) => p.id === 'BALANCE')!;
    assert.ok(balPillar.interpretation.includes('DPK'));
  });
});
