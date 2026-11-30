import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuantNarrativeReport, exportNarrativeAsMarkdown } from './quantNarrative.ts';
import {
  computeACFPACFAndLjungBox,
  computeADFStationarityTest,
  computeDescriptiveAndJarqueBera,
  computeEntropyAndHurst,
  computePCAEigenDecomposition,
  estimateBayesianReturnModel,
  estimateGARCH11,
  fitMarkovSwitching2State,
  runMultivariatePortfolioMonteCarlo,
  runOLSRegressionWithDiagnostics,
  simulateStochasticProcess,
} from './quantModels.ts';
import type { PortfolioRecord, StockSummary } from '../context/TerminalContext.tsx';

function makeDeterministicReturns(length: number, drift = 0.0006, vol = 0.015, phase = 0): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    const wave = Math.sin((i + 1) * 0.43 + phase) * 0.7 + Math.cos((i + 1) * 0.19 + phase) * 0.3;
    out.push(drift + wave * vol);
  }
  return out;
}

function makeMockStock(symbol: string, beta = 1.05): StockSummary {
  return {
    id: symbol,
    symbol,
    yahooSymbol: `${symbol}.JK`,
    name: `${symbol} Tbk`,
    board: 'Main',
    listingDate: '2000-01-01',
    listingStatus: 'ACTIVE',
    isSyariah: false,
    indicesMembership: ['IDX30', 'LQ45'],
    sectorCode: 'FIN',
    sectorName: 'Financials',
    industryName: 'Banking',
    sharesOutstanding: 1_000_000_000,
    close: 9500,
    prevClose: 9450,
    changePct: 0.53,
    volume: 10_000_000,
    tradingValue: 95_000_000_000,
    marketCap: 950_000_000_000_000,
    priceDate: '2026-11-28',
    sourceProvider: 'MOCK',
    high52w: 10500,
    low52w: 8200,
    beta1y: beta,
    ratios: null,
    technicals: {
      rsi14: 54,
      sma20: 9400,
      sma50: 9200,
      sma200: 9000,
      macd: 25,
      macdSignal: 20,
      goldenCross: true,
      deathCross: false,
      volumeBreakout: false,
      momentum20dPct: 3.1,
    },
  };
}

describe('Quant Narrative Analysis Engine', () => {
  const bbcaRet = makeDeterministicReturns(140, 0.0008, 0.012, 0.2);
  const bmriRet = makeDeterministicReturns(140, 0.0007, 0.014, 1.1);
  const tlkmRet = makeDeterministicReturns(140, 0.0003, 0.011, 2.3);
  const ihsgRet = makeDeterministicReturns(140, 0.0004, 0.009, 0.0);

  const returnsBySymbol: Record<string, number[]> = {
    BBCA: bbcaRet,
    BMRI: bmriRet,
    TLKM: tlkmRet,
  };

  const logPrices = bbcaRet.reduce<number[]>((acc, r) => {
    const prev = acc.length > 0 ? acc[acc.length - 1] : Math.log(9500);
    acc.push(prev + r);
    return acc;
  }, []);

  const stocksUniverse = [makeMockStock('BBCA', 0.92), makeMockStock('BMRI', 1.15), makeMockStock('TLKM', 0.85)];

  const activePortfolio: PortfolioRecord = {
    id: 'p1',
    name: 'Core Growth IDX',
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
      cashBalance: 15_000_000,
      netExternalCashflow: 93_000_000,
      investedCostBasis: 77_980_000,
      equityValue: 85_000_000,
      totalValue: 100_000_000,
      realizedPnl: 0,
      unrealizedPnl: 7_020_000,
      dividendIncome: 0,
      interestIncome: 0,
      totalFeesAndTaxes: 0,
      totalReturnAmount: 7_020_000,
      totalReturnPct: 8.97,
      hasMissingPrices: false,
      holdings: [
        {
          symbol: 'BBCA',
          assetName: 'BBCA Tbk',
          sectorName: 'Financials',
          units: 3500,
          lots: 35,
          avgCost: 9000,
          costBasisTotal: 31_500_000,
          marketPrice: 10000,
          marketValue: 35_000_000,
          unrealizedPnl: 3_500_000,
          unrealizedPnlPct: 11.1,
          realizedPnl: 0,
          dividendReceived: 0,
          yieldOnCostPct: 0,
          weightPct: 35,
          fifoLots: [],
        },
        {
          symbol: 'BMRI',
          assetName: 'BMRI Tbk',
          sectorName: 'Financials',
          units: 5000,
          lots: 50,
          avgCost: 5600,
          costBasisTotal: 28_000_000,
          marketPrice: 6000,
          marketValue: 30_000_000,
          unrealizedPnl: 2_000_000,
          unrealizedPnlPct: 7.14,
          realizedPnl: 0,
          dividendReceived: 0,
          yieldOnCostPct: 0,
          weightPct: 30,
          fifoLots: [],
        },
        {
          symbol: 'TLKM',
          assetName: 'TLKM Tbk',
          sectorName: 'Infrastructure',
          units: 6600,
          lots: 66,
          avgCost: 2800,
          costBasisTotal: 18_480_000,
          marketPrice: 3030,
          marketValue: 20_000_000,
          unrealizedPnl: 1_520_000,
          unrealizedPnlPct: 8.2,
          realizedPnl: 0,
          dividendReceived: 0,
          yieldOnCostPct: 0,
          weightPct: 20,
          fifoLots: [],
        },
      ],
    },
  };

  it('produces all 4 analytical stages and 4 options with valid portfolio impact deltas', () => {
    const jbStats = computeDescriptiveAndJarqueBera(bbcaRet);
    const adfLogPrice = computeADFStationarityTest(logPrices, 'ln(Harga BBCA)');
    const adfReturns = computeADFStationarityTest(bbcaRet, 'Return BBCA');
    const acfPacf = computeACFPACFAndLjungBox(bbcaRet, 12);
    const olsResult = runOLSRegressionWithDiagnostics(bbcaRet, ihsgRet);
    const garchResult = estimateGARCH11(bbcaRet);
    const pcaResult = computePCAEigenDecomposition(['BBCA', 'BMRI', 'TLKM'], returnsBySymbol);
    const stochSim = simulateStochasticProcess({
      process: 'GBM',
      s0: 9500,
      muAnnualPct: 11,
      sigmaAnnualPct: 20,
      horizonYears: 1,
      steps: 60,
      numPaths: 100,
      seed: 42,
    });
    const bayesResult = estimateBayesianReturnModel({
      dailyReturns: bbcaRet,
      priorMeanAnnualPct: 10,
      priorStdAnnualPct: 8,
    });
    const markovResult = fitMarkovSwitching2State(bbcaRet);
    const entropyHurstResult = computeEntropyAndHurst(bbcaRet, ihsgRet);
    const mcResult = runMultivariatePortfolioMonteCarlo({
      symbols: ['BBCA', 'BMRI', 'TLKM'],
      weightsPct: [35, 30, 20],
      dailyReturnsBySymbol: returnsBySymbol,
      initialCapital: 100_000_000,
      monthlyContribution: 2_500_000,
      horizonYears: 5,
      numSimulations: 120,
      method: 'CHOLESKY_PARAMETRIC',
      targetWealthGoal: 250_000_000,
      ruinDrawdownThresholdPct: 25,
      annualInflationPct: 3.2,
    });

    const report = buildQuantNarrativeReport({
      symbol: 'BBCA',
      stock: stocksUniverse[0],
      activePortfolio,
      stocksUniverse,
      basketHoldings: [
        { symbol: 'BBCA', weightPct: 35 },
        { symbol: 'BMRI', weightPct: 30 },
        { symbol: 'TLKM', weightPct: 20 },
      ],
      returnsBySymbol,
      jbStats,
      adfLogPrice,
      adfReturns,
      acfPacf,
      olsResult,
      garchResult,
      pcaResult,
      stochSim,
      bayesResult,
      markovResult,
      entropyHurstResult,
      mcResult,
    });

    assert.equal(report.symbol, 'BBCA');
    assert.equal(report.hasPortfolioContext, true);
    assert.equal(report.currentHoldingWeightPct, 35);
    assert.equal(report.stages.length, 4);
    assert.deepEqual(
      report.stages.map((s) => s.id),
      ['descriptive', 'diagnostic', 'predictive', 'prescriptive']
    );

    assert.equal(report.options.length, 4);
    assert.equal(report.options[0].id, report.recommendedOptionId);

    for (const opt of report.options) {
      assert.ok(opt.rationale.length > 20);
      assert.ok(opt.executionPlan.length > 10);
      assert.ok(Number.isFinite(opt.impact.portfolioVolBeforePct));
      assert.ok(Number.isFinite(opt.impact.portfolioVolAfterPct));
      assert.ok(opt.impact.cashWeightAfterPct >= 0 && opt.impact.cashWeightAfterPct <= 100);
      assert.ok(opt.impact.goalProbAfterPct >= 1 && opt.impact.goalProbAfterPct <= 99);
    }

    const md = exportNarrativeAsMarkdown(report, report.options[1]);
    assert.ok(md.includes('# Narrative Quant Analysis — BBCA'));
    assert.ok(md.includes('## 01. Descriptive Analysis'));
    assert.ok(md.includes('## 04. Prescriptive Analysis'));
  });

  it('triggers DEFENSIVE_TRIM under high-volatility regime with large existing position', () => {
    const highVolRet = makeDeterministicReturns(100, -0.0005, 0.045, 0.5);
    // Inject recent volatility shock at tail to force high conditional GARCH vol & high-vol Markov state
    for (let i = highVolRet.length - 12; i < highVolRet.length; i++) {
      highVolRet[i] = (i % 2 === 0 ? 1 : -1) * 0.065;
    }

    const jbStats = computeDescriptiveAndJarqueBera(highVolRet);
    const garchResult = estimateGARCH11(highVolRet);
    const markovResult = fitMarkovSwitching2State(highVolRet);
    const stochSim = simulateStochasticProcess({
      process: 'GBM',
      s0: 9500,
      muAnnualPct: 5,
      sigmaAnnualPct: 45,
      horizonYears: 1,
      steps: 40,
      numPaths: 60,
      seed: 9,
    });
    const mcResult = runMultivariatePortfolioMonteCarlo({
      symbols: ['BBCA'],
      weightsPct: [80],
      dailyReturnsBySymbol: { BBCA: highVolRet },
      initialCapital: 100_000_000,
      monthlyContribution: 0,
      horizonYears: 5,
      numSimulations: 80,
      method: 'CHOLESKY_PARAMETRIC',
      targetWealthGoal: 300_000_000,
      ruinDrawdownThresholdPct: 20,
      annualInflationPct: 3.5,
    });

    const report = buildQuantNarrativeReport({
      symbol: 'BBCA',
      stock: stocksUniverse[0],
      activePortfolio,
      stocksUniverse,
      basketHoldings: [{ symbol: 'BBCA', weightPct: 35 }],
      returnsBySymbol: { BBCA: highVolRet },
      jbStats,
      adfLogPrice: null,
      adfReturns: null,
      acfPacf: null,
      olsResult: null,
      garchResult,
      pcaResult: null,
      stochSim,
      bayesResult: null,
      markovResult,
      entropyHurstResult: null,
      mcResult,
    });

    assert.equal(report.overallPosture, 'DEFENSIVE_TRIM');
    assert.equal(report.recommendedOptionId, 'TRIM_TAKE_PROFIT');
  });

  it('handles sparse/missing analytics gracefully without NaN or throwing', () => {
    const stochSim = simulateStochasticProcess({
      process: 'GBM',
      s0: 1000,
      muAnnualPct: 8,
      sigmaAnnualPct: 20,
      horizonYears: 1,
      steps: 20,
      numPaths: 30,
      seed: 7,
    });
    const mcResult = runMultivariatePortfolioMonteCarlo({
      symbols: [],
      weightsPct: [],
      dailyReturnsBySymbol: {},
      initialCapital: 100_000_000,
      monthlyContribution: 1_000_000,
      horizonYears: 3,
      numSimulations: 40,
      method: 'CHOLESKY_PARAMETRIC',
      targetWealthGoal: 200_000_000,
      ruinDrawdownThresholdPct: 25,
      annualInflationPct: 3,
    });

    const report = buildQuantNarrativeReport({
      symbol: 'ASII',
      stock: null,
      activePortfolio: null,
      stocksUniverse,
      basketHoldings: [],
      returnsBySymbol: {},
      jbStats: null,
      adfLogPrice: null,
      adfReturns: null,
      acfPacf: null,
      olsResult: null,
      garchResult: null,
      pcaResult: null,
      stochSim,
      bayesResult: null,
      markovResult: null,
      entropyHurstResult: null,
      mcResult,
    });

    assert.equal(report.hasPortfolioContext, false);
    assert.equal(report.stages.length, 4);
    assert.equal(report.options.length, 4);
    assert.ok(report.executiveSummary.includes('ASII'));
  });
});
