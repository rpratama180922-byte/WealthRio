import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { StockSummary } from '../context/TerminalContext.tsx';
import {
  calculateAPVValuation,
  calculateTwoStageDDM,
  choleskyDecompose,
  computeACFPACFAndLjungBox,
  computeADFStationarityTest,
  computeBlackLittermanPosterior,
  computeDescriptiveAndJarqueBera,
  computeEntropyAndHurst,
  computeEulerAndMultiMethodVaR,
  computeExtendedRiskMetrics,
  computePCAEigenDecomposition,
  computeUniverseFundamentalScores,
  createSeededRng,
  estimateBayesianReturnModel,
  estimateGARCH11,
  fitMarkovSwitching2State,
  runMultivariatePortfolioMonteCarlo,
  runOLSRegressionWithDiagnostics,
  simulateStochasticProcess,
} from './quantModels.ts';

function makeStock(overrides: Partial<StockSummary> = {}): StockSummary {
  return {
    id: 'id-1',
    symbol: 'ASII',
    yahooSymbol: 'ASII.JK',
    name: 'Astra International Tbk',
    board: 'UTAMA',
    listingDate: '1990-04-04',
    listingStatus: 'ACTIVE',
    isSyariah: true,
    indicesMembership: ['IDX30', 'LQ45'],
    sectorCode: 'IND',
    sectorName: 'Perindustrian',
    industryName: 'Konglomerasi Otomotif',
    sharesOutstanding: 40_483_553_140,
    close: 5200,
    prevClose: 5150,
    changePct: 0.97,
    volume: 45_000_000,
    tradingValue: 234_000_000_000,
    marketCap: 210_514_476_328_000,
    priceDate: '2026-11-28',
    sourceProvider: 'YAHOO',
    high52w: 5600,
    low52w: 4400,
    beta1y: 0.95,
    ratios: {
      asOfDate: '2025-12-31',
      per: 7.2,
      pbv: 1.05,
      peg: 0.85,
      evEbitda: 5.4,
      roePct: 16.5,
      roaPct: 8.2,
      roicPct: 14.0,
      der: 0.82,
      currentRatio: 1.45,
      grossMarginPct: 22.8,
      operatingMarginPct: 13.5,
      netMarginPct: 10.2,
      revenueGrowthPct: 6.4,
      epsGrowthPct: 8.1,
      netIncomeGrowthPct: 8.1,
      dividendYieldPct: 7.2,
      payoutRatioPct: 52,
      eps: 722,
      bvps: 4950,
      freeCashFlow: 24_000_000_000_000,
    },
    technicals: {
      rsi14: 54,
      sma20: 5120,
      sma50: 5050,
      sma200: 4900,
      macd: 35,
      macdSignal: 22,
      goldenCross: true,
      deathCross: false,
      volumeBreakout: false,
      momentum20dPct: 4.5,
    },
    ...overrides,
  };
}

function makeGaussianReturns(n: number, mean = 0.0004, std = 0.012, seed = 777): number[] {
  const rng = createSeededRng(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    out.push(mean + std * z);
  }
  return out;
}

describe('quantModels — Fundamental Scores & Valuation Extensions', () => {
  it('computes Piotroski F-Score 0..9, Altman Z-Score for non-banks, and marks Keuangan banks NOT_APPLICABLE_BANK', () => {
    const nonBank = makeStock({ symbol: 'ASII', sectorName: 'Perindustrian' });
    const bank = makeStock({
      symbol: 'BBCA',
      sectorName: 'Keuangan',
      ratios: { ...nonBank.ratios!, der: 6.1, per: 21.5, pbv: 4.5, roePct: 21.2 },
    });

    const scores = computeUniverseFundamentalScores([nonBank, bank]);
    assert.ok(scores.ASII.piotroskiFScore !== null && scores.ASII.piotroskiFScore >= 8);
    assert.ok(scores.ASII.altmanZScore !== null && scores.ASII.altmanZScore > 1.8);
    assert.equal(scores.BBCA.altmanZone, 'NOT_APPLICABLE_BANK');
    assert.equal(scores.BBCA.altmanZScore, null);
    assert.ok(scores.ASII.magicFormulaScore !== null && scores.BBCA.magicFormulaScore !== null);
  });

  it('computes Two-Stage DDM and APV valuation deterministically and rejects invalid discount rates', () => {
    const ddm = calculateTwoStageDDM({
      dps0: 250,
      highGrowthRatePct: 10,
      highGrowthYears: 5,
      stableGrowthRatePct: 5,
      costOfEquityPct: 11,
      currentPrice: 4500,
    });
    assert.equal(ddm.status, 'VALID');
    assert.ok((ddm.fairValuePerShare ?? 0) > 4000);
    assert.ok(Math.abs((ddm.fairValuePerShare ?? 0) - ((ddm.pvStage1 ?? 0) + (ddm.pvTerminal ?? 0))) < 0.05);

    const invalidDdm = calculateTwoStageDDM({
      dps0: 250,
      highGrowthRatePct: 10,
      highGrowthYears: 5,
      stableGrowthRatePct: 12,
      costOfEquityPct: 10,
      currentPrice: 4500,
    });
    assert.equal(invalidDdm.status, 'INSUFFICIENT_DATA');

    const apv = calculateAPVValuation({
      freeCashFlow: 10_000_000_000_000,
      sharesOutstanding: 20_000_000_000,
      totalDebt: 15_000_000_000_000,
      cash: 8_000_000_000_000,
      unleveredKePct: 10,
      growth5yPct: 8,
      terminalGrowthPct: 4,
      taxRatePct: 22,
      distressProbPct: 2,
      distressCostPctOfEv: 20,
      currentPrice: 6500,
    });
    assert.equal(apv.status, 'VALID');
    assert.ok((apv.pvTaxShield ?? 0) > 0 && (apv.fairValuePerShare ?? 0) > 0);
  });
});

describe('quantModels — Black-Litterman, Euler VaR & Extended Risk', () => {
  it('shifts Black-Litterman posterior return toward investor view when confidence is high', () => {
    const rA = makeGaussianReturns(90, 0.0003, 0.012, 11);
    const rB = makeGaussianReturns(90, 0.0005, 0.016, 22);
    const bl = computeBlackLittermanPosterior({
      symbols: ['BBCA', 'TLKM'],
      marketCapWeightsPct: [60, 40],
      dailyReturnsBySymbol: { BBCA: rA, TLKM: rB },
      views: [{ symbol: 'TLKM', expectedAnnualReturnPct: 22, confidencePct: 85 }],
    });
    assert.equal(bl.available, true);
    assert.ok(bl.posteriorReturnsPct.TLKM > bl.priorImpliedReturnsPct.TLKM);
    const weightSum = bl.posteriorWeightsPct.BBCA + bl.posteriorWeightsPct.TLKM;
    assert.ok(Math.abs(weightSum - 100) <= 0.3);
  });

  it('maintains Euler Component VaR 100% risk-contribution additivity', () => {
    const rA = makeGaussianReturns(100, 0.0004, 0.014, 101);
    const rB = makeGaussianReturns(100, 0.0002, 0.020, 202);
    const portR = rA.map((a, i) => 0.6 * a + 0.4 * rB[i]);
    const res = computeEulerAndMultiMethodVaR({
      symbols: ['BBCA', 'BMRI'],
      weightsPct: [60, 40],
      symReturnsMap: { BBCA: rA, BMRI: rB },
      portfolioReturns: portR,
      confidencePct: 95,
    });

    const contribSum = res.eulerBreakdown.reduce((s, r) => s + r.riskContributionPct, 0);
    assert.ok(Math.abs(contribSum - 100) <= 0.3);
    assert.ok(res.historicalCvarPct <= res.historicalVarPct + 0.01);

    const ext = computeExtendedRiskMetrics(portR, rA, [-1.2, -2.5, -0.8, 0, -1.9, -3.1, -0.5, 0, -1.0, -0.4], 6.0);
    assert.ok(ext.ulcerIndexPct !== null && ext.ulcerIndexPct > 0);
    assert.ok(ext.omegaRatio !== null && ext.omegaRatio > 0);
  });
});

describe('quantModels — Econometrics, Stochastic, Experimental & Multivariate MC', () => {
  it('verifies Jarque-Bera, ADF stationarity, ACF/Ljung-Box, OLS, PCA variance sum=100%, and GARCH persistence<1', () => {
    const r1 = makeGaussianReturns(120, 0.0005, 0.011, 301);
    const r2 = r1.map((x, i) => 0.7 * x + 0.3 * makeGaussianReturns(120, 0.0002, 0.015, 302)[i]);
    const jb = computeDescriptiveAndJarqueBera(r1);
    assert.ok(jb !== null && jb.histogramBins.length === 16 && jb.qqPoints.length > 10);

    const adfNoise = computeADFStationarityTest(r1, 'WhiteNoise');
    assert.ok(adfNoise !== null && adfNoise.isStationary5Pct === true);

    const acf = computeACFPACFAndLjungBox(r1, 10);
    assert.ok(acf !== null && acf.lags.length === 10);

    const ols = runOLSRegressionWithDiagnostics(r2, r1);
    assert.ok(ols !== null && ols.beta > 0.3 && ols.rSquared > 0.2);

    const pca = computePCAEigenDecomposition(['A', 'B'], { A: r1, B: r2 });
    assert.ok(pca !== null);
    const varSum = pca.components.reduce((s, c) => s + c.varianceExplainedPct, 0);
    assert.ok(Math.abs(varSum - 100) <= 0.3);

    const garch = estimateGARCH11(r1);
    assert.ok(garch !== null && garch.persistence < 1 && garch.persistence > 0);
  });

  it('produces deterministic seeded stochastic paths and ordered P5 <= P50 <= P95 quantiles', () => {
    const s1 = simulateStochasticProcess({
      process: 'GBM',
      s0: 1000,
      muAnnualPct: 10,
      sigmaAnnualPct: 20,
      horizonYears: 1,
      steps: 50,
      numPaths: 150,
      seed: 99,
    });
    const s2 = simulateStochasticProcess({
      process: 'GBM',
      s0: 1000,
      muAnnualPct: 10,
      sigmaAnnualPct: 20,
      horizonYears: 1,
      steps: 50,
      numPaths: 150,
      seed: 99,
    });
    assert.deepEqual(s1.p50Path, s2.p50Path);
    const last = s1.p50Path.length - 1;
    assert.ok(s1.p5Path[last] <= s1.p50Path[last] && s1.p50Path[last] <= s1.p95Path[last]);
  });

  it('computes Bayesian conjugate updating, Markov 2-state regimes, Hurst bounds, Cholesky & Multivariate MC', () => {
    const rA = makeGaussianReturns(80, 0.0005, 0.012, 401);
    const rB = makeGaussianReturns(80, 0.0003, 0.015, 402);

    const bayes = estimateBayesianReturnModel({ dailyReturns: rA, priorMeanAnnualPct: 10, priorStdAnnualPct: 6 });
    assert.ok(bayes !== null && bayes.credibleInterval95Pct[0] < bayes.credibleInterval95Pct[1]);

    const markov = fitMarkovSwitching2State(rA);
    assert.ok(markov !== null && markov.highVolState.volAnnualPct >= markov.lowVolState.volAnnualPct);

    const eh = computeEntropyAndHurst(rA, rB);
    assert.ok(eh !== null && eh.hurstExponent > 0.05 && eh.hurstExponent < 0.95);
    assert.ok(Math.abs(eh.fractalDimension - (2 - eh.hurstExponent)) < 0.01);

    const L = choleskyDecompose([
      [1, 0.5],
      [0.5, 1],
    ]);
    assert.ok(L !== null && Math.abs(L[0][0] - 1) < 1e-6);

    const mc = runMultivariatePortfolioMonteCarlo({
      symbols: ['A', 'B'],
      weightsPct: [50, 50],
      dailyReturnsBySymbol: { A: rA, B: rB },
      initialCapital: 100_000_000,
      monthlyContribution: 2_000_000,
      horizonYears: 5,
      numSimulations: 100,
      method: 'CHOLESKY_PARAMETRIC',
      targetWealthGoal: 250_000_000,
      ruinDrawdownThresholdPct: 25,
      annualInflationPct: 3,
      seed: 123,
    });
    assert.equal(mc.provenanceLabel, 'SIMULATED');
    assert.ok(mc.p10Nominal[5] <= mc.p50Nominal[5] && mc.p50Nominal[5] <= mc.p90Nominal[5]);
    assert.ok(mc.p50Real[5] < mc.p50Nominal[5]);
  });
});
