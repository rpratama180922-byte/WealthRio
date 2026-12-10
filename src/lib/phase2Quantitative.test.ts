import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  IDX_MARKET_RULES,
  resolveIdxFraksiHarga,
  roundToIdxTick,
  computeSpearmanRankCorrelation,
  computeCrossSectionalFactorResearch,
  generateQuantSignalMonitor,
  computeBacktestOverfittingMetrics,
  aggregateMultiStrategyPortfolios,
  evaluatePortfolioRiskLimits,
  computeCorrelatedStressAndMacroTransmission,
  build12PartRiskIntelligenceReport,
  type FactorResearchInputStock,
} from './phase2Quantitative.ts';
import { computePortfolioOptimization } from './quantExpansion.ts';
import { build20SectionResearchReport } from './quantResearchReport.ts';
import type { ReconciledHolding } from './finance.ts';
import type { StockSummary } from '../context/TerminalContext.tsx';
import type { BacktestResultV2 } from '../context/QuantLabContext.tsx';

function makeTradingDates(n: number): string[] {
  const out: string[] = [];
  const d = new Date('2025-01-02T00:00:00Z');
  while (out.length < n) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      out.push(d.toISOString().slice(0, 10));
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

describe('Phase 2 Quantitative & Risk Intelligence Engines', () => {
  it('resolves IDX fraksi harga & rounds ticks across all 5 price tiers', () => {
    assert.equal(IDX_MARKET_RULES.lotSize, 100);
    assert.equal(resolveIdxFraksiHarga(150), 1);
    assert.equal(resolveIdxFraksiHarga(200), 2);
    assert.equal(resolveIdxFraksiHarga(498), 2);
    assert.equal(resolveIdxFraksiHarga(500), 5);
    assert.equal(resolveIdxFraksiHarga(1995), 5);
    assert.equal(resolveIdxFraksiHarga(2000), 10);
    assert.equal(resolveIdxFraksiHarga(4990), 10);
    assert.equal(resolveIdxFraksiHarga(5000), 25);

    assert.equal(roundToIdxTick(5012, 'UP'), 5025);
    assert.equal(roundToIdxTick(5012, 'DOWN'), 5000);
    assert.equal(roundToIdxTick(2014, 'NEAREST'), 2010);
  });

  it('computes cross-sectional factor research with monotonic quintiles & strict PIT guard', () => {
    assert.equal(computeSpearmanRankCorrelation([1, 2, 3, 4, 5], [10, 20, 30, 40, 50]), 1);
    assert.equal(computeSpearmanRankCorrelation([1, 2, 3, 4, 5], [50, 40, 30, 20, 10]), -1);

    const dates = makeTradingDates(140);
    const stocks: FactorResearchInputStock[] = Array.from({ length: 10 }, (_, idx) => {
      const roe = 4 + idx * 3; // 4%..31%
      const dailyDrift = (idx - 4) * 0.0012;
      let price = 1000 + idx * 100;
      const bars = dates.map((dt) => {
        price = price * (1 + dailyDrift);
        return { date: dt, close: Number(price.toFixed(2)), volume: 1_000_000 };
      });
      return {
        symbol: `IDX${idx + 1}`,
        name: `Emiten ${idx + 1}`,
        sectorName: 'Keuangan',
        close: bars[bars.length - 1].close,
        bars,
        fundamentals: {
          per: 25 - idx * 1.5,
          pbv: 3.5 - idx * 0.25,
          roePct: roe,
          netMarginPct: 12 + idx,
          der: 1.5,
          dividendYieldPct: 2 + idx * 0.4,
          publicationDate: '2024-12-31',
        },
      };
    });

    // Add one future-dated PIT entry that must be filtered out on earlier bar dates
    stocks.push({
      symbol: 'FUTURE_PIT',
      name: 'Future Publication Emiten',
      sectorName: 'Energi',
      close: 2000,
      bars: dates.map((dt) => ({ date: dt, close: 2000, volume: 500_000 })),
      fundamentals: {
        per: 5,
        pbv: 0.5,
        roePct: 99,
        netMarginPct: 40,
        der: 0.1,
        dividendYieldPct: 10,
        publicationDate: '2099-01-01',
      },
    });

    const res = computeCrossSectionalFactorResearch({
      stocks,
      factorId: 'QUALITY',
      horizonDays: 21,
      lookbackDays: 60,
    });

    assert.equal(res.sampleSize, 10, 'FUTURE_PIT must be excluded by PIT publicationDate guard');
    assert.ok(res.meanRankIC > 0.5, `Expected strong positive Rank IC, got ${res.meanRankIC}`);
    assert.ok(res.longShortSpreadPct > 0, `Expected Q5-Q1 spread > 0, got ${res.longShortSpreadPct}`);
    assert.equal(res.quintiles.length, 5);
  });

  it('generates rule-based quant signal catalog with trigger, expiration & invalidation', () => {
    const dates = makeTradingDates(80);
    const uptrendBars = dates.map((dt, i) => {
      const c = 1000 * Math.pow(1.0045, i);
      return { date: dt, high: c * 1.01, low: c * 0.99, close: Number(c.toFixed(2)), volume: 2_000_000 };
    });
    const downtrendBars = dates.map((dt, i) => {
      const c = 2000 * Math.pow(0.995, i);
      return { date: dt, high: c * 1.01, low: c * 0.99, close: Number(c.toFixed(2)), volume: 2_000_000 };
    });

    const summary = generateQuantSignalMonitor({
      stocks: [
        { symbol: 'BULL', name: 'Bullish Tbk', sectorName: 'Keuangan', bars: uptrendBars, roePct: 18, per: 12, der: 1.0 },
        { symbol: 'BEAR', name: 'Bearish Tbk', sectorName: 'Teknologi', bars: downtrendBars, roePct: -2, per: null, der: 3.2 },
      ],
    });

    assert.equal(summary.universeCount, 2);
    assert.ok(summary.disclaimer.includes('BUKAN probabilitas'));
    for (const sig of summary.signals) {
      assert.ok(sig.strength >= 0 && sig.strength <= 100);
      assert.ok(sig.invalidationCondition.length > 5);
      assert.ok(sig.expirationRule.length > 5);
      assert.ok(sig.triggerCondition.length > 5);
    }
  });

  it('penalizes Deflated Sharpe Ratio as multiple-testing trials grow and handles insufficient samples', () => {
    const shortAudit = computeBacktestOverfittingMetrics({ dailyReturns: [0.01, -0.005, 0.004], trialsCount: 10 });
    assert.equal(shortAudit.sampleAdequacy, 'INSUFFICIENT');
    assert.equal(shortAudit.overfitVerdict, 'INSUFFICIENT_DATA');
    assert.equal(shortAudit.probabilisticSharpeRatioPct, null);

    // 180 daily returns with mild positive edge
    const rets = Array.from({ length: 180 }, (_, i) => (i % 3 === 0 ? -0.004 : 0.0035));
    const singleTrial = computeBacktestOverfittingMetrics({ dailyReturns: rets, trialsCount: 1, numTrades: 40 });
    const manyTrials = computeBacktestOverfittingMetrics({
      dailyReturns: rets,
      trialsCount: 150,
      numTrades: 40,
      candidateSharpes: Array.from({ length: 20 }, (_, i) => 0.4 + i * 0.08),
    });

    assert.ok((singleTrial.probabilisticSharpeRatioPct ?? 0) > 75);
    assert.ok(
      (manyTrials.deflatedSharpeRatioPct ?? 100) < (singleTrial.deflatedSharpeRatioPct ?? 0),
      'DSR with 150 trials must be strictly lower than DSR with 1 trial'
    );
  });

  it('aggregates multi-strategy portfolios without capital double-counting and captures diversification benefit', () => {
    const dates = makeTradingDates(60);
    // Two complementary return streams (alternating up/down phases)
    const curveA: Array<{ date: string; portfolioValue: number }> = [];
    const curveB: Array<{ date: string; portfolioValue: number }> = [];
    let navA = 100_000_000;
    let navB = 250_000_000; // Deliberately different starting capital!
    for (let i = 0; i < dates.length; i++) {
      const rA = i === 0 ? 0 : i % 2 === 0 ? 0.015 : -0.008;
      const rB = i === 0 ? 0 : i % 2 === 0 ? -0.007 : 0.014;
      navA *= 1 + rA;
      navB *= 1 + rB;
      curveA.push({ date: dates[i], portfolioValue: navA });
      curveB.push({ date: dates[i], portfolioValue: navB });
    }

    const blended = aggregateMultiStrategyPortfolios({
      strategies: [
        { runId: 'r1', name: 'Trend A', weightPct: 50, equityCurve: curveA },
        { runId: 'r2', name: 'MeanRev B', weightPct: 50, equityCurve: curveB },
      ],
      totalCapitalIdr: 100_000_000,
    });

    assert.equal(blended.blendedEquityCurve[0].blendedValueIdr, 100_000_000);
    assert.equal(blended.strategyCorrelations.matrix[0][0], 1);
    assert.ok(blended.diversificationBenefitPct > 10, `Expected strong diversification benefit, got ${blended.diversificationBenefitPct}%`);
    assert.ok(blended.strategyCorrelations.matrix[0][1] < 0);
  });

  it('computes 10 MV/Risk portfolio allocators with valid weight sums, caps, and diversification ratios', () => {
    const symbols = ['BBCA', 'BBRI', 'TLKM', 'ASII'];
    const rets: Record<string, number[]> = {
      BBCA: Array.from({ length: 120 }, (_, i) => 0.0008 + Math.sin(i * 0.4) * 0.011),
      BBRI: Array.from({ length: 120 }, (_, i) => 0.0009 + Math.cos(i * 0.35) * 0.016),
      TLKM: Array.from({ length: 120 }, (_, i) => 0.0005 + Math.sin(i * 0.7) * 0.013),
      ASII: Array.from({ length: 120 }, (_, i) => 0.0006 + Math.cos(i * 0.9) * 0.018),
    };

    const opt = computePortfolioOptimization({
      symbols,
      currentWeightsPct: [40, 30, 20, 10],
      dailyReturnsBySymbol: rets,
      riskFreeRateAnnual: 0.06,
      maxSingleWeightCapPct: 35,
    });

    assert.equal(opt.available, true);
    assert.equal(opt.strategies.length, 10);
    for (const st of opt.strategies) {
      const sumW = Object.values(st.weightsPct).reduce((s, w) => s + w, 0);
      assert.ok(Math.abs(sumW - 100) < 1.2, `Weights sum for ${st.id} must be ~100, got ${sumW}`);
      assert.ok(st.diversificationRatio >= 0.99);
      assert.ok(st.effectiveBets >= 1);
    }
    const capped = opt.strategies.find((s) => s.id === 'CAPPED_MAX_SHARPE');
    assert.ok(capped);
    for (const sym of symbols) {
      assert.ok((capped.weightsPct[sym] ?? 0) <= 35.5, `Capped strategy violated 35% cap on ${sym}`);
    }
  });

  it('evaluates 6-rule risk limits (OK/WATCH/WARNING/CRITICAL), correlated macro stress & 12/20-part reports', () => {
    const holdings: ReconciledHolding[] = [
      {
        symbol: 'BBCA',
        assetName: 'Bank Central Asia',
        sectorName: 'Keuangan',
        units: 10000,
        lots: 100,
        avgCost: 9000,
        costBasisTotal: 90_000_000,
        marketPrice: 10000,
        marketValue: 100_000_000,
        unrealizedPnl: 10_000_000,
        unrealizedPnlPct: 11.1,
        realizedPnl: 0,
        dividendReceived: 0,
        yieldOnCostPct: 0,
        weightPct: 50,
        fifoLots: [],
      },
      {
        symbol: 'ADRO',
        assetName: 'Alamtri Resources',
        sectorName: 'Energi',
        units: 25000,
        lots: 250,
        avgCost: 3500,
        costBasisTotal: 87_500_000,
        marketPrice: 4000,
        marketValue: 100_000_000,
        unrealizedPnl: 12_500_000,
        unrealizedPnlPct: 14.3,
        realizedPnl: 0,
        dividendReceived: 0,
        yieldOnCostPct: 0,
        weightPct: 50,
        fifoLots: [],
      },
    ];
    const mkStock = (
      id: string,
      symbol: string,
      name: string,
      sectorName: string,
      close: number,
      volume: number,
      tradingValue: number,
      isSyariah: boolean,
      beta1y: number,
      per: number,
      pbv: number,
      roePct: number,
      der: number,
      dividendYieldPct: number
    ): StockSummary => ({
      id,
      symbol,
      yahooSymbol: `${symbol}.JK`,
      name,
      board: 'MAIN',
      listingDate: '2000-01-01',
      listingStatus: 'ACTIVE',
      isSyariah,
      indicesMembership: ['LQ45'],
      sectorCode: sectorName.toUpperCase(),
      sectorName,
      industryName: sectorName,
      sharesOutstanding: 1_000_000_000,
      close,
      prevClose: close,
      changePct: 0,
      volume,
      tradingValue,
      marketCap: 1_000_000_000 * close,
      priceDate: '2026-12-01',
      sourceProvider: 'TEST',
      high52w: close * 1.1,
      low52w: close * 0.9,
      beta1y,
      ratios: {
        asOfDate: '2026-12-01',
        per,
        pbv,
        peg: null,
        evEbitda: null,
        roePct,
        roaPct: null,
        roicPct: null,
        der,
        currentRatio: null,
        grossMarginPct: null,
        operatingMarginPct: null,
        netMarginPct: null,
        revenueGrowthPct: null,
        epsGrowthPct: null,
        netIncomeGrowthPct: null,
        dividendYieldPct,
        payoutRatioPct: null,
        eps: null,
        bvps: null,
        freeCashFlow: null,
      },
      technicals: {
        rsi14: 50,
        sma20: close,
        sma50: close,
        sma200: close,
        macd: 0,
        macdSignal: 0,
        goldenCross: false,
        deathCross: false,
        volumeBreakout: false,
        momentum20dPct: 0,
      },
    });
    const stocks: StockSummary[] = [
      mkStock('1', 'BBCA', 'BCA', 'Keuangan', 10000, 1e7, 20_000_000_000, false, 1.0, 20, 4, 21, 5, 2.5),
      mkStock('2', 'ADRO', 'Adaro', 'Energi', 4000, 2e5, 800_000_000, true, 1.1, 7, 1.2, 18, 0.4, 8),
    ];

    const limits = evaluatePortfolioRiskLimits({
      policy: {
        maxVolatilityPct: 20,
        maxSingleStockPct: 25,
        maxSectorPct: 45,
        maxDrawdownPct: 20,
        maxVar95Pct: 3.0,
        maxDaysToLiquidate: 2.0,
        watchTriggerRatio: 0.85,
      },
      holdings,
      stocks,
      annualizedVolatilityPct: 18, // 90% of 20 -> WATCH
      maxDrawdownPct: -21, // >= 100% of 20 -> WARNING
      var95Pct: -2.0, // OK
    });

    assert.equal(limits.items.find((i) => i.limitId === 'LIMIT_VOL')?.severity, 'WATCH');
    assert.equal(limits.items.find((i) => i.limitId === 'LIMIT_SINGLE_STOCK')?.severity, 'CRITICAL');
    assert.equal(limits.items.find((i) => i.limitId === 'LIMIT_MAX_DD')?.severity, 'WARNING');
    assert.equal(limits.items.find((i) => i.limitId === 'LIMIT_VAR95')?.severity, 'OK');
    assert.equal(limits.overallStatus, 'CRITICAL');

    const stressBase = computeCorrelatedStressAndMacroTransmission({
      holdings,
      stocks,
      portfolioBeta: 1.0,
      shock: { ihsgShockPct: -10, usdIdrShockPct: 5, biRateShiftBps: 50, advHaircutPct: 40, crisisCorrelationMultiplier: 1.0 },
    });
    const stressAmplified = computeCorrelatedStressAndMacroTransmission({
      holdings,
      stocks,
      portfolioBeta: 1.0,
      shock: { ihsgShockPct: -10, usdIdrShockPct: 5, biRateShiftBps: 50, advHaircutPct: 40, crisisCorrelationMultiplier: 1.4 },
    });
    assert.ok(stressAmplified.portfolioImpactPct < stressBase.portfolioImpactPct);

    const r12 = build12PartRiskIntelligenceReport({
      portfolioName: 'Core BEI',
      annualizedVolPct: 18,
      beta: 1.0,
      maxDrawdownPct: -21,
      var95Pct: -2.0,
      cvar95Pct: -2.9,
      hhi: 0.5,
      topStockSymbol: 'BBCA',
      topStockWeightPct: 50,
      topSectorName: 'Keuangan',
      topSectorWeightPct: 50,
      limitEval: limits,
      observations: 150,
    });
    assert.equal(r12.sections.length, 12);

    const fakeBt = {
      id: 'bt-1',
      name: 'Momentum Test',
      mode: 'MULTI_ASSET',
      strategyType: 'MOMENTUM',
      universe: 'LQ45',
      timeframe: '1D',
      startDate: '2025-01-02',
      endDate: '2026-01-02',
      initialCapital: 100_000_000,
      executionTiming: 'NEXT_BAR_OPEN',
      metrics: {
        totalReturnPct: 18,
        cagrPct: 18,
        benchmarkReturnPct: 8,
        excessReturnPct: 10,
        volatilityPct: 14,
        sharpeRatio: 1.1,
        sortinoRatio: 1.4,
        maxDrawdownPct: -9.5,
        calmarRatio: 1.89,
        winRatePct: 58,
        profitFactor: 1.65,
        payoffRatio: 1.4,
        numTrades: 32,
        numExecutions: 64,
        turnoverPct: 120,
        alphaAnnualPct: 7,
        beta: 0.85,
        totalFeesPaid: 350_000,
        totalDividendsNet: 900_000,
        expectancyIdr: 550_000,
        avgHoldingDays: 14,
        maxWinStreak: 4,
        maxLossStreak: 2,
        exposureTimePct: 72,
        recoveryFactor: 1.89,
        finalValue: 118_000_000,
        totalContributed: 100_000_000,
      },
      equityCurve: makeTradingDates(150).map((dt, i) => ({
        date: dt,
        portfolioValue: 100_000_000 * (1 + i * 0.0012 + (i % 5 === 0 ? -0.003 : 0.001)),
        benchmarkValue: 100_000_000 * (1 + i * 0.0005),
        drawdownPct: -1,
      })),
      pairedTrades: [],
      monthlyReturns: [],
      annualReturns: [],
      rollingMetrics: [],
      sectorContribution: [],
      assetAttribution: [],
      finalPositions: [],
      reconciliation: {
        initialCapital: 100_000_000,
        totalContributed: 100_000_000,
        realizedGrossPnl: 12_000_000,
        unrealizedPnl: 6_000_000,
        netDividends: 900_000,
        totalFeesPaid: 350_000,
        finalCash: 25_000_000,
        finalMarketValue: 93_000_000,
        finalEquity: 118_000_000,
        reconciliationDiff: 0,
        reconciled: true,
      },
    } as unknown as BacktestResultV2;

    const r20 = build20SectionResearchReport(fakeBt);
    assert.equal(r20.length, 20);
    assert.equal(r20[18].number, 19);
    assert.equal(r20[19].number, 20);
  });
});
