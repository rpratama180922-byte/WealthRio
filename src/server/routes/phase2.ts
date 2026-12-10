import { Router } from 'express';
import crypto from 'node:crypto';
import { eq, and, asc, desc, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  assets,
  sectors,
  marketPrices,
  marketIndices,
  indexPrices,
  financialPeriods,
  financialRatios,
  backtestRuns,
  backtestEquityCurves,
  researchExperiments,
  riskSnapshots,
  portfolios,
  transactions,
  userSettings,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureMarketMasterSeeded, getLatestPricesMap } from '../../services/marketData/syncService.ts';
import {
  reconcilePortfolioLedger,
  calculateRiskMetrics,
  type CostBasisMethod,
  type LedgerTransaction,
  type TxType,
} from '../../lib/finance.ts';
import {
  IDX_MARKET_RULES,
  computeCrossSectionalFactorResearch,
  generateQuantSignalMonitor,
  computeBacktestOverfittingMetrics,
  aggregateMultiStrategyPortfolios,
  evaluatePortfolioRiskLimits,
  computeCorrelatedStressAndMacroTransmission,
  build12PartRiskIntelligenceReport,
  type FactorId,
  type FactorResearchInputStock,
} from '../../lib/phase2Quantitative.ts';
import type { StockSummary } from '../../context/TerminalContext.tsx';

export const phase2Router = Router();
export const experimentsRouter = Router();

// ============================================================================
// SHARED DB LOADERS
// ============================================================================

async function loadMarketFactorUniverse(universe = 'ALL_IDX'): Promise<{
  factorStocks: FactorResearchInputStock[];
  signalStocks: Array<{
    symbol: string;
    name: string;
    sectorName: string;
    bars: Array<{ date: string; high: number; low: number; close: number; volume?: number }>;
    roePct: number | null;
    per: number | null;
    der: number | null;
    publicationDate?: string | null;
  }>;
  stockSummaries: StockSummary[];
}> {
  await ensureMarketMasterSeeded();
  const [assetRows, sectorRows, periodRows, ratioRows, { prices: latestPriceMap }] = await Promise.all([
    db.select().from(assets).orderBy(asc(assets.symbol)),
    db.select().from(sectors),
    db.select().from(financialPeriods).orderBy(asc(financialPeriods.fiscalYear), asc(financialPeriods.fiscalQuarter)),
    db.select().from(financialRatios),
    getLatestPricesMap(),
  ]);

  const secMap = new Map(sectorRows.map((s) => [s.id, s.nameId]));
  const periodMap = new Map(periodRows.map((p) => [p.id, p]));

  const filteredAssets = assetRows.filter((a) => {
    if (universe === 'ALL_IDX') return true;
    const idxList = a.indicesMembership ?? [];
    if (universe === 'LQ45' || universe === 'IDX30' || universe === 'IDX80') {
      return idxList.includes(universe);
    }
    return true;
  });

  const targetAssetIds = filteredAssets.map((a) => a.id);
  const priceRows =
    targetAssetIds.length > 0
      ? await db
          .select({
            assetId: marketPrices.assetId,
            priceDate: marketPrices.priceDate,
            high: marketPrices.high,
            low: marketPrices.low,
            close: marketPrices.close,
            volume: marketPrices.volume,
            tradingValue: marketPrices.tradingValue,
          })
          .from(marketPrices)
          .where(inArray(marketPrices.assetId, targetAssetIds))
          .orderBy(asc(marketPrices.priceDate))
      : [];

  const barsByAsset = new Map<
    string,
    Array<{ date: string; high: number; low: number; close: number; volume: number; tradingValue: number }>
  >();
  for (const r of priceRows) {
    const arr = barsByAsset.get(r.assetId) ?? [];
    arr.push({
      date: r.priceDate,
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      volume: Number(r.volume),
      tradingValue: Number(r.tradingValue),
    });
    barsByAsset.set(r.assetId, arr);
  }

  const latestRatioByAsset = new Map<
    string,
    {
      per: number | null;
      pbv: number | null;
      roePct: number | null;
      netMarginPct: number | null;
      der: number | null;
      dividendYieldPct: number | null;
      publicationDate: string | null;
    }
  >();

  for (const rr of ratioRows) {
    const p = periodMap.get(rr.periodId);
    const pubDate = String(rr.asOfDate || p?.periodEndDate || (p ? `${p.fiscalYear}-12-31` : '2024-12-31')).slice(
      0,
      10
    );
    const prev = latestRatioByAsset.get(rr.assetId);
    if (!prev || !prev.publicationDate || pubDate >= prev.publicationDate) {
      latestRatioByAsset.set(rr.assetId, {
        per: rr.per ? Number(rr.per) : null,
        pbv: rr.pbv ? Number(rr.pbv) : null,
        roePct: rr.roePct ? Number(rr.roePct) : null,
        netMarginPct: rr.netMarginPct ? Number(rr.netMarginPct) : null,
        der: rr.der ? Number(rr.der) : null,
        dividendYieldPct: rr.dividendYieldPct ? Number(rr.dividendYieldPct) : null,
        publicationDate: pubDate,
      });
    }
  }

  const factorStocks: FactorResearchInputStock[] = [];
  const signalStocks: Array<{
    symbol: string;
    name: string;
    sectorName: string;
    bars: Array<{ date: string; high: number; low: number; close: number; volume?: number }>;
    roePct: number | null;
    per: number | null;
    der: number | null;
    publicationDate?: string | null;
  }> = [];
  const stockSummaries: StockSummary[] = [];

  for (const a of filteredAssets) {
    const bars = (barsByAsset.get(a.id) ?? []).slice(-260);
    const sectorName = a.sectorId ? secMap.get(a.sectorId) ?? 'Lainnya' : 'Lainnya';
    const ratio = latestRatioByAsset.get(a.id) ?? {
      per: null,
      pbv: null,
      roePct: null,
      netMarginPct: null,
      der: null,
      dividendYieldPct: null,
      publicationDate: null,
    };
    const lp = latestPriceMap[a.symbol];
    const lastBar = bars[bars.length - 1];
    const prevBar = bars[bars.length - 2];
    const closePrice = lp?.close ?? lastBar?.close ?? 0;

    if (bars.length > 0) {
      factorStocks.push({
        symbol: a.symbol,
        name: a.name,
        sectorName,
        close: closePrice,
        bars: bars.map((b) => ({ date: b.date, close: b.close, volume: b.volume })),
        fundamentals: ratio,
      });

      signalStocks.push({
        symbol: a.symbol,
        name: a.name,
        sectorName,
        bars: bars.map((b) => ({ date: b.date, high: b.high, low: b.low, close: b.close, volume: b.volume })),
        roePct: ratio.roePct,
        per: ratio.per,
        der: ratio.der,
        publicationDate: ratio.publicationDate,
      });
    }

    const prevClose = lp?.prevClose ?? prevBar?.close ?? closePrice;
    const chgPct = prevClose > 0 ? ((closePrice - prevClose) / prevClose) * 100 : 0;
    const secObj = a.sectorId ? sectorRows.find((s) => s.id === a.sectorId) : undefined;
    const vol = lp?.volume ?? lastBar?.volume ?? 0;

    stockSummaries.push({
      id: a.id,
      symbol: a.symbol,
      yahooSymbol: a.yahooSymbol,
      name: a.name,
      board: a.board,
      listingDate: a.listingDate ?? null,
      listingStatus: a.listingStatus ?? 'ACTIVE',
      isSyariah: a.isSyariah,
      indicesMembership: a.indicesMembership ?? [],
      sectorCode: secObj?.code ?? 'MISC',
      sectorName,
      industryName: sectorName,
      sharesOutstanding: Number(a.sharesOutstanding ?? 0),
      close: closePrice,
      prevClose,
      changePct: chgPct,
      volume: vol,
      tradingValue: lastBar?.tradingValue ?? vol * closePrice,
      marketCap: a.sharesOutstanding ? Number(a.sharesOutstanding) * closePrice : null,
      priceDate: lp?.priceDate ?? lastBar?.date ?? null,
      sourceProvider: lp?.sourceProvider ?? 'DB',
      high52w: null,
      low52w: null,
      beta1y: null,
      ratios: {
        asOfDate: ratio.publicationDate ?? '',
        per: ratio.per,
        pbv: ratio.pbv,
        peg: null,
        evEbitda: null,
        roePct: ratio.roePct,
        roaPct: null,
        roicPct: null,
        der: ratio.der,
        currentRatio: null,
        grossMarginPct: null,
        operatingMarginPct: null,
        netMarginPct: ratio.netMarginPct,
        revenueGrowthPct: null,
        epsGrowthPct: null,
        netIncomeGrowthPct: null,
        dividendYieldPct: ratio.dividendYieldPct,
        payoutRatioPct: null,
        eps: null,
        bvps: null,
        freeCashFlow: null,
      },
      technicals: {
        rsi14: null,
        sma20: null,
        sma50: null,
        sma200: null,
        macd: null,
        macdSignal: null,
        goldenCross: false,
        deathCross: false,
        volumeBreakout: false,
        momentum20dPct: null,
      },
    });
  }

  return { factorStocks, signalStocks, stockSummaries };
}

async function computeUserPortfolioContext(userId: string, portfolioId?: string) {
  await ensureMarketMasterSeeded();
  const userPorts = await db
    .select()
    .from(portfolios)
    .where(eq(portfolios.userId, userId))
    .orderBy(desc(portfolios.isDefault), asc(portfolios.createdAt));

  const targetPort = portfolioId ? userPorts.find((p) => p.id === portfolioId) : userPorts[0];
  if (!targetPort) return null;

  const [txRows, secRows, settingsRows, { prices }, assetRows, { stockSummaries }] = await Promise.all([
    db
      .select({
        tx: transactions,
        symbol: assets.symbol,
        assetName: assets.name,
        sectorId: assets.sectorId,
      })
      .from(transactions)
      .leftJoin(assets, eq(transactions.assetId, assets.id))
      .where(and(eq(transactions.userId, userId), eq(transactions.portfolioId, targetPort.id)))
      .orderBy(asc(transactions.txDate), asc(transactions.createdAt)),
    db.select().from(sectors),
    db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1),
    getLatestPricesMap(),
    db.select().from(assets),
    loadMarketFactorUniverse('ALL_IDX'),
  ]);

  const secMap = new Map(secRows.map((s) => [s.id, s.nameId]));
  const priceMap: Record<string, number> = {};
  for (const [sym, info] of Object.entries(prices)) priceMap[sym] = info.close;

  const ledgerTxs: LedgerTransaction[] = txRows.map((r) => ({
    id: r.tx.id,
    symbol: r.symbol,
    assetName: r.assetName,
    sectorName: r.sectorId ? secMap.get(r.sectorId) ?? 'Lainnya' : 'Lainnya',
    txType: r.tx.txType as TxType,
    txDate: r.tx.txDate.toISOString(),
    units: Number(r.tx.units),
    price: Number(r.tx.price),
    feeAmount: Number(r.tx.feeAmount),
    taxAmount: Number(r.tx.taxAmount),
    splitRatio: r.tx.splitRatio ? Number(r.tx.splitRatio) : null,
    notes: r.tx.notes,
  }));

  const allowShort = settingsRows[0]?.allowShortPositions ?? false;
  const summary = reconcilePortfolioLedger(
    ledgerTxs,
    priceMap,
    (targetPort.costBasisMethod as CostBasisMethod) || 'AVG_COST',
    allowShort
  );

  // Build aligned portfolio vs IHSG returns for metrics
  const activeHoldings = summary.holdings.filter((h) => h.units > 0 && (h.weightPct ?? 0) > 0);
  const assetBySym = new Map(assetRows.map((a) => [a.symbol, a]));
  const heldAssetIds = activeHoldings
    .map((h) => assetBySym.get(h.symbol)?.id)
    .filter((id): id is string => Boolean(id));

  const [ihsg] = await db.select().from(marketIndices).where(eq(marketIndices.symbol, '^JKSE')).limit(1);
  const [ihsgRows, heldPriceRows] = await Promise.all([
    ihsg
      ? db.select().from(indexPrices).where(eq(indexPrices.indexId, ihsg.id)).orderBy(asc(indexPrices.priceDate))
      : Promise.resolve([]),
    heldAssetIds.length > 0
      ? db
          .select({
            assetId: marketPrices.assetId,
            priceDate: marketPrices.priceDate,
            close: marketPrices.close,
          })
          .from(marketPrices)
          .where(inArray(marketPrices.assetId, heldAssetIds))
          .orderBy(asc(marketPrices.priceDate))
      : Promise.resolve([]),
  ]);

  const priceBySymDate = new Map<string, Map<string, number>>();
  const symByAssetId = new Map(assetRows.map((a) => [a.id, a.symbol]));
  for (const r of heldPriceRows) {
    const sym = symByAssetId.get(r.assetId);
    if (!sym) continue;
    const m = priceBySymDate.get(sym) ?? new Map<string, number>();
    m.set(r.priceDate, Number(r.close));
    priceBySymDate.set(sym, m);
  }

  const totalW = activeHoldings.reduce((s, h) => s + (h.weightPct ?? 0), 0) || 100;
  const portRets: number[] = [];
  const benchRets: number[] = [];
  for (let i = 1; i < ihsgRows.length; i++) {
    const d0 = ihsgRows[i - 1].priceDate;
    const d1 = ihsgRows[i].priceDate;
    const b0 = Number(ihsgRows[i - 1].close);
    const b1 = Number(ihsgRows[i].close);
    const bRet = b0 > 0 ? b1 / b0 - 1 : 0;
    let pRet = 0;
    for (const h of activeHoldings) {
      const w = (h.weightPct ?? 0) / totalW;
      const mp = priceBySymDate.get(h.symbol);
      const p0 = mp?.get(d0);
      const p1 = mp?.get(d1);
      if (p0 && p1 && p0 > 0) pRet += w * (p1 / p0 - 1);
    }
    portRets.push(pRet);
    benchRets.push(bRet);
  }

  const risk = calculateRiskMetrics(portRets, benchRets, 0.06);
  const settingsRow = settingsRows[0];

  return {
    portfolio: targetPort,
    summary,
    activeHoldings,
    risk,
    observations: portRets.length,
    stockSummaries,
    settingsPolicy: {
      maxVolatilityPct: settingsRow ? Number(settingsRow.riskMaxVolatilityPct) : 25,
      maxSingleStockPct: settingsRow ? Number(settingsRow.riskMaxSingleStockPct) : 25,
      maxSectorPct: settingsRow ? Number(settingsRow.riskMaxSectorPct) : 40,
      maxDrawdownPct: settingsRow ? Number(settingsRow.riskMaxDrawdownPct) : 20,
    },
  };
}

// ============================================================================
// 1. MODULE 04: CROSS-SECTIONAL FACTOR RESEARCH & QUANT SIGNAL MONITOR
// ============================================================================

const factorResearchSchema = z.object({
  factorId: z
    .enum(['VALUE', 'QUALITY', 'MOMENTUM', 'LOW_VOLATILITY', 'DIVIDEND_YIELD', 'MULTI_FACTOR_COMPOSITE'])
    .default('VALUE'),
  horizonDays: z.number().int().min(5).max(126).default(21),
  lookbackDays: z.number().int().min(15).max(252).default(60),
  universe: z.enum(['ALL_IDX', 'LQ45', 'IDX30', 'IDX80']).default('ALL_IDX'),
});

phase2Router.get('/factor-research', async (req, res) => {
  try {
    const parsed = factorResearchSchema.safeParse({
      factorId: req.query.factorId || 'VALUE',
      horizonDays: req.query.horizonDays ? Number(req.query.horizonDays) : 21,
      lookbackDays: req.query.lookbackDays ? Number(req.query.lookbackDays) : 60,
      universe: req.query.universe || 'ALL_IDX',
    });
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter faktor tidak valid.' });
    }
    const { factorStocks } = await loadMarketFactorUniverse(parsed.data.universe);
    const result = computeCrossSectionalFactorResearch({
      stocks: factorStocks,
      factorId: parsed.data.factorId as FactorId,
      horizonDays: parsed.data.horizonDays,
      lookbackDays: parsed.data.lookbackDays,
    });
    res.json({ universe: parsed.data.universe, idxRules: IDX_MARKET_RULES, ...result });
  } catch (error) {
    console.error('Error in GET /api/v1/phase2/factor-research:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan Factor Research Engine.' });
  }
});

phase2Router.post('/factor-research', async (req, res) => {
  try {
    const parsed = factorResearchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Payload faktor tidak valid.' });
    }
    const { factorStocks } = await loadMarketFactorUniverse(parsed.data.universe);
    const result = computeCrossSectionalFactorResearch({
      stocks: factorStocks,
      factorId: parsed.data.factorId as FactorId,
      horizonDays: parsed.data.horizonDays,
      lookbackDays: parsed.data.lookbackDays,
    });
    res.json({ universe: parsed.data.universe, idxRules: IDX_MARKET_RULES, ...result });
  } catch (error) {
    console.error('Error in POST /api/v1/phase2/factor-research:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan Factor Research Engine.' });
  }
});

phase2Router.get('/signals', async (req, res) => {
  try {
    const universe = typeof req.query.universe === 'string' ? req.query.universe.toUpperCase() : 'ALL_IDX';
    const { signalStocks } = await loadMarketFactorUniverse(universe);
    const summary = generateQuantSignalMonitor({ stocks: signalStocks });
    res.json({ universe, idxRules: IDX_MARKET_RULES, ...summary });
  } catch (error) {
    console.error('Error in GET /api/v1/phase2/signals:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyusun Quantitative Signal Monitor.' });
  }
});

// ============================================================================
// 2. MODULE 05: OVERFITTING AUDIT (PSR / DSR / PBO) & MARKET RULES
// ============================================================================

const overfittingSchema = z.object({
  dailyReturns: z.array(z.number()).min(1).max(5000),
  trialsCount: z.number().int().min(1).max(10_000).default(1),
  numTrades: z.number().int().min(0).max(50_000).default(0),
  inSampleSharpe: z.number().nullable().optional(),
  outOfSampleSharpe: z.number().nullable().optional(),
  foldIsScores: z.array(z.number()).optional(),
  foldOosScores: z.array(z.number()).optional(),
  candidateSharpes: z.array(z.number()).optional(),
  benchmarkAnnualSharpe: z.number().default(0),
});

phase2Router.post('/overfitting-audit', async (req, res) => {
  try {
    const parsed = overfittingSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Payload audit overfitting tidak valid.' });
    }
    const audit = computeBacktestOverfittingMetrics(parsed.data);
    res.json(audit);
  } catch (error) {
    console.error('Error in POST /api/v1/phase2/overfitting-audit:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghitung audit overfitting statistik.' });
  }
});

phase2Router.get('/idx-rules', (_req, res) => {
  res.json(IDX_MARKET_RULES);
});

// ============================================================================
// 3. MODULE 06: MULTI-STRATEGY PORTFOLIO AGGREGATOR
// ============================================================================

const multiStrategySchema = z.object({
  runIds: z.array(z.string().uuid()).min(2).max(8),
  weightsPct: z.record(z.string(), z.number().min(0).max(100)).optional(),
  totalCapitalIdr: z.number().min(1_000_000).max(1_000_000_000_000).default(100_000_000),
  riskFreeAnnual: z.number().min(0).max(0.25).default(0.06),
});

phase2Router.post('/portfolio/multi-strategy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = multiStrategySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Pilih minimal 2 ID simulasi backtest yang valid.' });
    }

    const { runIds, weightsPct = {}, totalCapitalIdr, riskFreeAnnual } = parsed.data;
    const ownedRuns = await db
      .select()
      .from(backtestRuns)
      .where(and(inArray(backtestRuns.id, runIds), eq(backtestRuns.userId, req.dbUser!.id)));

    if (ownedRuns.length < 2) {
      return res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Minimal 2 simulasi backtest milik akun Anda harus tersedia di PostgreSQL untuk agregasi multi-strategi.',
      });
    }

    const curves = await db
      .select()
      .from(backtestEquityCurves)
      .where(inArray(backtestEquityCurves.runId, ownedRuns.map((r) => r.id)))
      .orderBy(asc(backtestEquityCurves.curveDate));

    const curveByRun = new Map<string, Array<{ date: string; portfolioValue: number }>>();
    for (const c of curves) {
      const arr = curveByRun.get(c.runId) ?? [];
      arr.push({ date: c.curveDate, portfolioValue: Number(c.portfolioValue) });
      curveByRun.set(c.runId, arr);
    }

    const components = ownedRuns.map((r) => ({
      runId: r.id,
      name: r.name,
      weightPct: weightsPct[r.id] !== undefined && weightsPct[r.id] > 0 ? weightsPct[r.id] : 100 / ownedRuns.length,
      equityCurve: curveByRun.get(r.id) ?? [],
    }));

    const result = aggregateMultiStrategyPortfolios({
      strategies: components,
      totalCapitalIdr,
      riskFreeAnnual,
    });
    res.json(result);
  } catch (error) {
    console.error('Error in POST /api/v1/phase2/portfolio/multi-strategy:', error);
    const msg = error instanceof Error ? error.message : 'Gagal menggabungkan kurva ekuitas multi-strategi.';
    res.status(400).json({ error: 'AGGREGATION_ERROR', message: msg });
  }
});

// ============================================================================
// 4. MODULE 07: RISK LIMITS ENGINE, CORRELATED STRESS & RISK SNAPSHOTS
// ============================================================================

const limitsEvalSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  maxVar95Pct: z.number().min(0.5).max(20).default(3.5),
  maxDaysToLiquidate: z.number().min(0.5).max(30).default(5),
  watchTriggerRatio: z.number().min(0.5).max(0.99).default(0.85),
});

phase2Router.post('/risk/limits-evaluation', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = limitsEvalSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter limit risiko tidak valid.' });
    }
    const ctx = await computeUserPortfolioContext(req.dbUser!.id, parsed.data.portfolioId);
    if (!ctx) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Portofolio tidak ditemukan.' });
    }

    const limitEval = evaluatePortfolioRiskLimits({
      policy: {
        ...ctx.settingsPolicy,
        maxVar95Pct: parsed.data.maxVar95Pct,
        maxDaysToLiquidate: parsed.data.maxDaysToLiquidate,
        watchTriggerRatio: parsed.data.watchTriggerRatio,
      },
      holdings: ctx.activeHoldings,
      stocks: ctx.stockSummaries,
      annualizedVolatilityPct: ctx.risk.annualizedVolatilityPct ?? 0,
      maxDrawdownPct: ctx.risk.maxDrawdownPct ?? 0,
      var95Pct: ctx.risk.historicalVar95Pct ?? 0,
    });

    const sortedH = [...ctx.activeHoldings].sort((a, b) => (b.weightPct ?? 0) - (a.weightPct ?? 0));
    const secTotals = new Map<string, number>();
    let hhi = 0;
    for (const h of ctx.activeHoldings) {
      const w = (h.weightPct ?? 0) / 100;
      hhi += w * w;
      secTotals.set(h.sectorName, (secTotals.get(h.sectorName) ?? 0) + (h.weightPct ?? 0));
    }
    const topSec = Array.from(secTotals.entries()).sort((a, b) => b[1] - a[1])[0];

    const report12 = build12PartRiskIntelligenceReport({
      portfolioName: ctx.portfolio.name,
      annualizedVolPct: ctx.risk.annualizedVolatilityPct ?? 0,
      beta: ctx.risk.beta,
      maxDrawdownPct: ctx.risk.maxDrawdownPct ?? 0,
      var95Pct: ctx.risk.historicalVar95Pct ?? 0,
      cvar95Pct: ctx.risk.cvar95Pct ?? 0,
      hhi,
      topStockSymbol: sortedH[0]?.symbol ?? '—',
      topStockWeightPct: sortedH[0]?.weightPct ?? 0,
      topSectorName: topSec?.[0] ?? '—',
      topSectorWeightPct: topSec?.[1] ?? 0,
      limitEval,
      observations: ctx.observations,
    });

    res.json({
      portfolioId: ctx.portfolio.id,
      portfolioName: ctx.portfolio.name,
      hhi: Number(hhi.toFixed(4)),
      observations: ctx.observations,
      limitEval,
      report12,
    });
  } catch (error) {
    console.error('Error in POST /api/v1/phase2/risk/limits-evaluation:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal mengevaluasi sistem batas risiko.' });
  }
});

const correlatedStressSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  ihsgShockPct: z.number().min(-60).max(40).default(-12),
  usdIdrShockPct: z.number().min(-25).max(40).default(7.5),
  biRateShiftBps: z.number().min(-300).max(400).default(100),
  advHaircutPct: z.number().min(0).max(85).default(45),
  crisisCorrelationMultiplier: z.number().min(1).max(2).default(1.25),
});

phase2Router.post('/risk/correlated-stress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = correlatedStressSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter stress shock tidak valid.' });
    }
    const ctx = await computeUserPortfolioContext(req.dbUser!.id, parsed.data.portfolioId);
    if (!ctx) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Portofolio tidak ditemukan.' });
    }

    const stressResult = computeCorrelatedStressAndMacroTransmission({
      holdings: ctx.activeHoldings,
      stocks: ctx.stockSummaries,
      portfolioBeta: ctx.risk.beta ?? 1.0,
      shock: {
        ihsgShockPct: parsed.data.ihsgShockPct,
        usdIdrShockPct: parsed.data.usdIdrShockPct,
        biRateShiftBps: parsed.data.biRateShiftBps,
        advHaircutPct: parsed.data.advHaircutPct,
        crisisCorrelationMultiplier: parsed.data.crisisCorrelationMultiplier,
      },
    });

    res.json({
      portfolioId: ctx.portfolio.id,
      portfolioName: ctx.portfolio.name,
      ...stressResult,
    });
  } catch (error) {
    console.error('Error in POST /api/v1/phase2/risk/correlated-stress:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghitung simulasi stress multi-shock terkorelasi.' });
  }
});

phase2Router.get('/risk/snapshots', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(riskSnapshots)
      .where(eq(riskSnapshots.userId, req.dbUser!.id))
      .orderBy(desc(riskSnapshots.snapshotAt))
      .limit(30);

    res.json({
      snapshots: rows.map((r) => ({
        id: r.id,
        portfolioId: r.portfolioId,
        backtestRunId: r.backtestRunId,
        scope: r.scope,
        snapshotAt: r.snapshotAt instanceof Date ? r.snapshotAt.toISOString() : String(r.snapshotAt),
        var95Pct: r.var95Pct ? Number(r.var95Pct) : null,
        var99Pct: r.var99Pct ? Number(r.var99Pct) : null,
        cvar95Pct: r.cvar95Pct ? Number(r.cvar95Pct) : null,
        maxDrawdownPct: r.maxDrawdownPct ? Number(r.maxDrawdownPct) : null,
        annualizedVolPct: r.annualizedVolPct ? Number(r.annualizedVolPct) : null,
        sharpeRatio: r.sharpeRatio ? Number(r.sharpeRatio) : null,
        beta: r.beta ? Number(r.beta) : null,
        hhiConcentration: r.hhiConcentration ? Number(r.hhiConcentration) : null,
        stressSummary: r.stressSummary ?? {},
      })),
    });
  } catch (error) {
    console.error('Error in GET /api/v1/phase2/risk/snapshots:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat riwayat snapshot risiko.' });
  }
});

const createRiskSnapshotSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  scope: z.enum(['PORTFOLIO', 'BACKTEST', 'STRATEGY']).default('PORTFOLIO'),
  var95Pct: z.number().optional().nullable(),
  var99Pct: z.number().optional().nullable(),
  cvar95Pct: z.number().optional().nullable(),
  maxDrawdownPct: z.number().optional().nullable(),
  annualizedVolPct: z.number().optional().nullable(),
  sharpeRatio: z.number().optional().nullable(),
  beta: z.number().optional().nullable(),
  hhiConcentration: z.number().optional().nullable(),
  stressSummary: z.record(z.string(), z.unknown()).optional(),
});

phase2Router.post('/risk/snapshots', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createRiskSnapshotSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Data snapshot risiko tidak valid.' });
    }

    const ctx = await computeUserPortfolioContext(req.dbUser!.id, parsed.data.portfolioId);
    let hhi = 0;
    if (ctx) {
      for (const h of ctx.activeHoldings) {
        const w = (h.weightPct ?? 0) / 100;
        hhi += w * w;
      }
    }

    const [created] = await db
      .insert(riskSnapshots)
      .values({
        userId: req.dbUser!.id,
        portfolioId: ctx?.portfolio.id ?? parsed.data.portfolioId ?? null,
        backtestRunId: null,
        scope: parsed.data.scope,
        var95Pct: (parsed.data.var95Pct ?? ctx?.risk.historicalVar95Pct ?? 0).toFixed(4),
        var99Pct: (parsed.data.var99Pct ?? ctx?.risk.historicalVar99Pct ?? 0).toFixed(4),
        cvar95Pct: (parsed.data.cvar95Pct ?? ctx?.risk.cvar95Pct ?? 0).toFixed(4),
        maxDrawdownPct: (parsed.data.maxDrawdownPct ?? ctx?.risk.maxDrawdownPct ?? 0).toFixed(4),
        annualizedVolPct: (parsed.data.annualizedVolPct ?? ctx?.risk.annualizedVolatilityPct ?? 0).toFixed(4),
        sharpeRatio: (parsed.data.sharpeRatio ?? ctx?.risk.sharpeRatio ?? 0).toFixed(4),
        beta: (parsed.data.beta ?? ctx?.risk.beta ?? 1).toFixed(4),
        hhiConcentration: (parsed.data.hhiConcentration ?? hhi).toFixed(4),
        stressSummary: parsed.data.stressSummary ?? {
          portfolioName: ctx?.portfolio.name ?? 'Portofolio Aktif',
          positionsCount: ctx?.activeHoldings.length ?? 0,
        },
      })
      .returning();

    res.status(201).json({
      id: created.id,
      portfolioId: created.portfolioId,
      scope: created.scope,
      snapshotAt: created.snapshotAt instanceof Date ? created.snapshotAt.toISOString() : String(created.snapshotAt),
      var95Pct: created.var95Pct ? Number(created.var95Pct) : null,
      var99Pct: created.var99Pct ? Number(created.var99Pct) : null,
      cvar95Pct: created.cvar95Pct ? Number(created.cvar95Pct) : null,
      maxDrawdownPct: created.maxDrawdownPct ? Number(created.maxDrawdownPct) : null,
      annualizedVolPct: created.annualizedVolPct ? Number(created.annualizedVolPct) : null,
      sharpeRatio: created.sharpeRatio ? Number(created.sharpeRatio) : null,
      beta: created.beta ? Number(created.beta) : null,
      hhiConcentration: created.hhiConcentration ? Number(created.hhiConcentration) : null,
      stressSummary: created.stressSummary ?? {},
    });
  } catch (error) {
    console.error('Error in POST /api/v1/phase2/risk/snapshots:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan snapshot risiko ke PostgreSQL.' });
  }
});

// ============================================================================
// 5. MODULE 04/05: RESEARCH EXPERIMENTS REGISTRY (/api/v1/experiments)
// ============================================================================

const createExperimentSchema = z.object({
  title: z.string().trim().min(3, 'Judul eksperimen minimal 3 karakter.').max(140),
  hypothesis: z.string().trim().min(5, 'Hipotesis eksperimen minimal 5 karakter.').max(1500),
  universe: z.string().trim().min(2).max(40).default('LQ45'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2024-06-03'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-11-24'),
  seed: z.number().int().default(42),
  backtestRunId: z.string().uuid().optional().nullable(),
  quantStrategyId: z.string().uuid().optional().nullable(),
  configSnapshot: z.record(z.string(), z.unknown()).default({}),
  metricsSnapshot: z.record(z.string(), z.unknown()).default({}),
  conclusion: z.string().trim().max(1500).optional().nullable(),
  status: z.enum(['REGISTERED', 'RUNNING', 'COMPLETED', 'ARCHIVED']).default('REGISTERED'),
});

experimentsRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(researchExperiments)
      .where(eq(researchExperiments.userId, req.dbUser!.id))
      .orderBy(desc(researchExperiments.createdAt))
      .limit(50);

    res.json({ experiments: rows });
  } catch (error) {
    console.error('Error in GET /api/v1/experiments:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat registri eksperimen riset.' });
  }
});

experimentsRouter.post('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createExperimentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Data eksperimen tidak valid.' });
    }
    const d = parsed.data;
    const dataHash = crypto
      .createHash('sha256')
      .update(`${d.title}|${d.universe}|${d.startDate}|${d.endDate}|${d.seed}|${JSON.stringify(d.configSnapshot)}`)
      .digest('hex')
      .slice(0, 16);

    const [created] = await db
      .insert(researchExperiments)
      .values({
        userId: req.dbUser!.id,
        quantStrategyId: d.quantStrategyId ?? null,
        strategyVersionId: null,
        backtestRunId: d.backtestRunId ?? null,
        title: d.title,
        hypothesis: d.hypothesis,
        universe: d.universe,
        startDate: d.startDate,
        endDate: d.endDate,
        seed: d.seed,
        dataHash,
        configSnapshot: d.configSnapshot,
        metricsSnapshot: d.metricsSnapshot,
        conclusion: d.conclusion ?? null,
        status: d.status,
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    console.error('Error in POST /api/v1/experiments:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal mendaftarkan eksperimen riset.' });
  }
});

experimentsRouter.post('/:id/duplicate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const expId = req.params.id;
    if (!z.string().uuid().safeParse(expId).success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'ID eksperimen tidak valid.' });
    }
    const [existing] = await db
      .select()
      .from(researchExperiments)
      .where(and(eq(researchExperiments.id, expId), eq(researchExperiments.userId, req.dbUser!.id)))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Eksperimen tidak ditemukan.' });
    }

    const [cloned] = await db
      .insert(researchExperiments)
      .values({
        userId: req.dbUser!.id,
        quantStrategyId: existing.quantStrategyId,
        strategyVersionId: existing.strategyVersionId,
        backtestRunId: existing.backtestRunId,
        title: `${existing.title} (Salinan)`,
        hypothesis: existing.hypothesis,
        universe: existing.universe,
        startDate: existing.startDate,
        endDate: existing.endDate,
        seed: existing.seed,
        dataHash: existing.dataHash,
        configSnapshot: existing.configSnapshot,
        metricsSnapshot: existing.metricsSnapshot,
        conclusion: existing.conclusion,
        status: 'REGISTERED',
      })
      .returning();

    res.status(201).json(cloned);
  } catch (error) {
    console.error('Error in POST /api/v1/experiments/:id/duplicate:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menduplikasi eksperimen riset.' });
  }
});

const patchExperimentSchema = z.object({
  status: z.enum(['REGISTERED', 'RUNNING', 'COMPLETED', 'ARCHIVED']).optional(),
  conclusion: z.string().trim().max(1500).optional().nullable(),
  title: z.string().trim().min(3).max(140).optional(),
});

experimentsRouter.patch('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const expId = req.params.id;
    if (!z.string().uuid().safeParse(expId).success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'ID eksperimen tidak valid.' });
    }
    const parsed = patchExperimentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Pembaruan eksperimen tidak valid.' });
    }
    const [existing] = await db
      .select()
      .from(researchExperiments)
      .where(and(eq(researchExperiments.id, expId), eq(researchExperiments.userId, req.dbUser!.id)))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Eksperimen tidak ditemukan.' });
    }

    const [updated] = await db
      .update(researchExperiments)
      .set({
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.conclusion !== undefined ? { conclusion: parsed.data.conclusion } : {}),
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(researchExperiments.id, expId), eq(researchExperiments.userId, req.dbUser!.id)))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error in PATCH /api/v1/experiments/:id:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memperbarui eksperimen riset.' });
  }
});

experimentsRouter.delete('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const expId = req.params.id;
    if (!z.string().uuid().safeParse(expId).success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'ID eksperimen tidak valid.' });
    }
    const [existing] = await db
      .select()
      .from(researchExperiments)
      .where(and(eq(researchExperiments.id, expId), eq(researchExperiments.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Eksperimen tidak ditemukan.' });
    }
    await db
      .delete(researchExperiments)
      .where(and(eq(researchExperiments.id, expId), eq(researchExperiments.userId, req.dbUser!.id)));
    res.json({ deleted: true, id: expId });
  } catch (error) {
    console.error('Error in DELETE /api/v1/experiments/:id:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghapus eksperimen riset.' });
  }
});
