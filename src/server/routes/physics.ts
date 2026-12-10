import crypto from 'node:crypto';
import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  assets,
  intradayPrices,
  marketPrices,
  orderFlowSnapshots,
  physicsModelRuns,
  physicsSignalJournal,
  sectors,
} from '../../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureMarketMasterSeeded } from '../../services/marketData/syncService.ts';
import { checkPythonQuantHealth, execPythonJsonScript } from '../services/pythonQuantRunner.ts';

export const physicsRouter = Router();

const backtestJobs = new Map<
  string,
  { jobId: string; status: 'RUNNING' | 'COMPLETED' | 'FAILED'; result?: Record<string, unknown>; error?: string }
>();

function normalizeSymbol(sym: string): string {
  return String(sym || '')
    .toUpperCase()
    .replace(/\.JK$/i, '')
    .trim();
}

function runPhysicsPython(
  action: string,
  payload: unknown,
  timeoutMs = 45_000
): Promise<Record<string, unknown>> {
  return execPythonJsonScript({
    scriptRelativePath: 'python/quant_cli.py',
    stdinPayload: { action, payload },
    timeoutMs,
    label: `physics:${action}`,
  });
}

async function loadPhysicsContext(params: { symbol?: string; userId?: string }) {
  await ensureMarketMasterSeeded();

  const [assetRows, sectorRows, priceRows, intradayRows] = await Promise.all([
    db.select().from(assets),
    db.select().from(sectors),
    db
      .select({
        assetId: marketPrices.assetId,
        priceDate: marketPrices.priceDate,
        open: marketPrices.open,
        high: marketPrices.high,
        low: marketPrices.low,
        close: marketPrices.close,
        volume: marketPrices.volume,
      })
      .from(marketPrices)
      .orderBy(asc(marketPrices.priceDate)),
    db
      .select({
        assetId: intradayPrices.assetId,
        timestampUtc: intradayPrices.timestampUtc,
        interval: intradayPrices.interval,
        open: intradayPrices.open,
        high: intradayPrices.high,
        low: intradayPrices.low,
        close: intradayPrices.close,
        volume: intradayPrices.volume,
      })
      .from(intradayPrices)
      .orderBy(asc(intradayPrices.timestampUtc)),
  ]);

  const secMap = new Map(sectorRows.map((s) => [s.id, s.nameId]));
  const assetById = new Map(assetRows.map((a) => [a.id, a]));

  const pricesByAsset = new Map<
    string,
    Array<{ date: string; open: number; high: number; low: number; close: number; volume: number }>
  >();
  for (const pr of priceRows) {
    const arr = pricesByAsset.get(pr.assetId) ?? [];
    arr.push({
      date: pr.priceDate,
      open: Number(pr.open),
      high: Number(pr.high),
      low: Number(pr.low),
      close: Number(pr.close),
      volume: Number(pr.volume),
    });
    pricesByAsset.set(pr.assetId, arr);
  }

  const intradayBySymbol: Record<
    string,
    Array<{ date: string; interval: string; open: number; high: number; low: number; close: number; volume: number }>
  > = {};
  for (const ir of intradayRows) {
    const asset = assetById.get(ir.assetId);
    if (!asset) continue;
    const sym = normalizeSymbol(asset.symbol);
    if (params.symbol && sym !== normalizeSymbol(params.symbol)) continue;
    const arr = intradayBySymbol[sym] ?? [];
    arr.push({
      date: ir.timestampUtc instanceof Date ? ir.timestampUtc.toISOString() : String(ir.timestampUtc),
      interval: ir.interval,
      open: Number(ir.open),
      high: Number(ir.high),
      low: Number(ir.low),
      close: Number(ir.close),
      volume: Number(ir.volume),
    });
    intradayBySymbol[sym] = arr;
  }

  const orderFlowBySymbol: Record<string, Array<Record<string, unknown>>> = {};
  if (params.userId) {
    const ordRows = await db
      .select()
      .from(orderFlowSnapshots)
      .where(eq(orderFlowSnapshots.userId, params.userId));
    for (const r of ordRows) {
      const sym = normalizeSymbol(r.symbol);
      if (params.symbol && sym !== normalizeSymbol(params.symbol)) continue;
      const arr = orderFlowBySymbol[sym] ?? [];
      arr.push({
        snapshotAt: r.snapshotAt instanceof Date ? r.snapshotAt.toISOString() : String(r.snapshotAt),
        bidVolume: Number(r.bidVolume),
        askVolume: Number(r.askVolume),
        buyInitiatedVolume: Number(r.buyInitiatedVolume),
        sellInitiatedVolume: Number(r.sellInitiatedVolume),
        bidPrice: Number(r.bidPrice),
        askPrice: Number(r.askPrice),
      });
      orderFlowBySymbol[sym] = arr;
    }
  }

  const mappedAssets = assetRows.map((a) => ({
    id: a.id,
    symbol: a.symbol,
    name: a.name,
    sector: a.sectorId ? (secMap.get(a.sectorId) ?? 'Lainnya') : 'Lainnya',
    listingStatus: a.listingStatus ?? 'ACTIVE',
    prices: pricesByAsset.get(a.id) ?? [],
  }));

  return {
    assets: mappedAssets,
    intradayBySymbol,
    orderFlowBySymbol,
  };
}

async function computeSingleStockPhysics(symbol: string, userId?: string) {
  const ctx = await loadPhysicsContext({ symbol, userId });
  const target = ctx.assets.find((a) => normalizeSymbol(a.symbol) === symbol);
  if (!target) {
    return null;
  }
  return runPhysicsPython('physics_stock', {
    symbol,
    asset: target,
    intradayBars: ctx.intradayBySymbol[symbol] ?? [],
    orderFlowSnapshots: ctx.orderFlowBySymbol[symbol] ?? [],
    tradeEvents: [],
  });
}

// ============================================================================
// 1. HEALTH & UNIVERSE
// ============================================================================

physicsRouter.get('/health', async (req, res) => {
  const force = req.query.refresh === '1' || req.query.refresh === 'true';
  try {
    const [pyHealth, ctx] = await Promise.all([checkPythonQuantHealth(force), loadPhysicsContext({})]);
    const ok = pyHealth.available && pyHealth.physicsReady;
    const totalAssets = ctx.assets.length;
    const tier1Ready = ctx.assets.filter((a) => a.prices.length >= 30).length;
    const tier2Ready = Object.values(ctx.intradayBySymbol).filter((bars) => bars.length >= 30).length;
    const tier34Ready = Object.keys(ctx.orderFlowBySymbol).length;

    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'unavailable',
      engineVersion: '2.1.0-physics-surge',
      checkedAt: new Date().toISOString(),
      python: {
        connected: ok,
        configuredBin: pyHealth.configuredBin,
        executable: pyHealth.executable,
        version: pyHealth.version,
        latencyMs: pyHealth.latencyMs,
        physicsReady: pyHealth.physicsReady,
        error: pyHealth.error,
      },
      dataTiers: {
        universeTotal: totalAssets,
        tier1OhlcvReady: tier1Ready,
        tier2IntradayReady: tier2Ready,
        tier34OrderFlowReady: tier34Ready,
        mode: tier2Ready > 0 ? 'HYBRID_INTRADAY_DAILY' : 'HISTORICAL_DAILY_OHLCV_RESEARCH',
      },
    });
  } catch (err) {
    res.status(500).json({
      error: 'PHYSICS_HEALTH_ERROR',
      message: err instanceof Error ? err.message : 'Gagal memeriksa kesehatan Physics Surge Engine.',
    });
  }
});

physicsRouter.get('/universe', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await loadPhysicsContext({ userId: req.dbUser?.id });
    const items = ctx.assets.map((a) => {
      const sym = normalizeSymbol(a.symbol);
      const last = a.prices[a.prices.length - 1];
      const prev = a.prices[a.prices.length - 2];
      return {
        symbol: sym,
        name: a.name,
        sector: a.sector,
        lastClose: last?.close ?? null,
        lastDate: last?.date ?? null,
        changePct: last && prev && prev.close > 0 ? Number((((last.close / prev.close) - 1) * 100).toFixed(2)) : 0,
        tier1Bars: a.prices.length,
        tier2IntradayBars: (ctx.intradayBySymbol[sym] ?? []).length,
        tier34Snapshots: (ctx.orderFlowBySymbol[sym] ?? []).length,
      };
    });
    res.json({ count: items.length, items });
  } catch (err) {
    console.error('GET /api/physics/universe error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat universe Physics Engine.' });
  }
});

// ============================================================================
// 2. IDX SURGE SCANNER & MARKET PHYSICS OVERVIEW
// ============================================================================

physicsRouter.get('/scanner', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const horizon = String(req.query.horizon || '120m');
    const targetPct = Number(req.query.targetPct || 2);
    const minProb = Number(req.query.minProb || 0);
    const minMci = Number(req.query.minMci || 0);
    const minMspi = Number(req.query.minMspi || 0);
    const regime = String(req.query.regime || '').trim();
    const signalState = String(req.query.signalState || '').trim();
    const sector = String(req.query.sector || '').trim();

    const ctx = await loadPhysicsContext({ userId: req.dbUser?.id });
    const out = await runPhysicsPython('physics_scanner', {
      assets: ctx.assets,
      intradayBySymbol: ctx.intradayBySymbol,
      orderFlowBySymbol: ctx.orderFlowBySymbol,
      filters: {
        horizon,
        targetPct: Number.isFinite(targetPct) ? targetPct : 2,
        minProb: Number.isFinite(minProb) ? minProb : 0,
        minMci: Number.isFinite(minMci) ? minMci : 0,
        minMspi: Number.isFinite(minMspi) ? minMspi : 0,
        regime,
        signalState,
        sector,
      },
    });
    res.json(out);
  } catch (err) {
    console.error('GET /api/physics/scanner error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan Physics IDX Surge Scanner.' });
  }
});

// ============================================================================
// 3. SINGLE STOCK DEEP ANALYSIS & MODULAR ENDPOINTS
// ============================================================================

physicsRouter.get('/stock/:symbol', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    if (!symbol) return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Simbol tidak valid.' });
    const analysis = await computeSingleStockPhysics(symbol, req.dbUser?.id);
    if (!analysis) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan di katalog BEI.` });
    }
    res.json(analysis);
  } catch (err) {
    console.error('GET /api/physics/stock/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menganalisis dinamika fisika emiten.' });
  }
});

physicsRouter.get('/stock/:symbol/features', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const analysis = await computeSingleStockPhysics(symbol, req.dbUser?.id);
    if (!analysis) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    res.json({
      symbol: analysis.symbol,
      mci: analysis.mci,
      mspi: analysis.mspi,
      dataAvailability: analysis.dataAvailability,
      pillars: analysis.pillars,
      chartSeries: analysis.chartSeries,
    });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat fitur fisika saham.' });
  }
});

physicsRouter.get('/stock/:symbol/prediction', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const analysis = await computeSingleStockPhysics(symbol, req.dbUser?.id);
    if (!analysis) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    res.json({
      symbol: analysis.symbol,
      mci: analysis.mci,
      mspi: analysis.mspi,
      dataAvailability: analysis.dataAvailability,
      prediction: analysis.prediction,
      signal: analysis.signal,
    });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat matriks probabilitas surge.' });
  }
});

physicsRouter.get('/stock/:symbol/regime', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const analysis = await computeSingleStockPhysics(symbol, req.dbUser?.id);
    if (!analysis) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    res.json({ symbol: analysis.symbol, regime: analysis.regime });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat analisis rejim fisika.' });
  }
});

physicsRouter.get('/stock/:symbol/insights', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const analysis = await computeSingleStockPhysics(symbol, req.dbUser?.id);
    if (!analysis) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    res.json({
      symbol: analysis.symbol,
      insights: analysis.insights,
      signal: analysis.signal,
      regime: analysis.regime,
    });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat kesimpulan analitis.' });
  }
});

physicsRouter.get('/stock/:symbol/strategies', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const analysis = await computeSingleStockPhysics(symbol, req.dbUser?.id);
    if (!analysis) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    res.json({
      symbol: analysis.symbol,
      signal: analysis.signal,
      strategies: analysis.strategies,
    });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat evaluasi 12 strategi fisika.' });
  }
});

// ============================================================================
// 4. MODEL DIAGNOSTICS, RETRAIN & VERSION ROLLBACK
// ============================================================================

physicsRouter.get('/models/diagnostics', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const horizonBars = Number(req.query.horizonBars || 3);
    const targetPct = Number(req.query.targetPct || 2);
    const ctx = await loadPhysicsContext({ userId: req.dbUser?.id });
    const diag = await runPhysicsPython('physics_diagnostics', {
      assets: ctx.assets,
      horizonBars: Number.isFinite(horizonBars) ? horizonBars : 3,
      targetPct: Number.isFinite(targetPct) ? targetPct : 2,
    });

    let savedVersions: Array<Record<string, unknown>> = [];
    if (req.dbUser?.id) {
      const rows = await db
        .select()
        .from(physicsModelRuns)
        .where(eq(physicsModelRuns.userId, req.dbUser.id))
        .orderBy(desc(physicsModelRuns.createdAt))
        .limit(12);
      savedVersions = rows.map((r) => ({
        id: r.id,
        modelVersionId: r.modelVersionId,
        engineVersion: r.engineVersion,
        horizonBars: r.horizonBars,
        targetPct: Number(r.targetPct),
        totalSamples: r.totalSamples,
        validationGatePassed: r.validationGatePassed,
        isActive: r.isActive,
        brierScore: Number(r.brierScore),
        precisionScore: Number(r.precisionScore),
        createdAt: r.createdAt,
      }));
    }

    res.json({ ...diag, savedVersions });
  } catch (err) {
    console.error('GET /api/physics/models/diagnostics error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan diagnostik model E1-E6.' });
  }
});

const retrainSchema = z.object({
  horizonBars: z.number().int().min(1).max(20).optional().default(3),
  targetPct: z.number().min(0.5).max(10).optional().default(2.0),
});

physicsRouter.post('/models/retrain', requireAuth, async (req: AuthRequest, res) => {
  const parsed = retrainSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter retrain tidak valid.' });
  }
  try {
    const ctx = await loadPhysicsContext({ userId: req.dbUser!.id });
    const diag = await runPhysicsPython('physics_diagnostics', {
      assets: ctx.assets,
      horizonBars: parsed.data.horizonBars,
      targetPct: parsed.data.targetPct,
    });

    const ablation = Array.isArray(diag.ablationComparison) ? (diag.ablationComparison as Array<Record<string, unknown>>) : [];
    const e6 = ablation[ablation.length - 1] ?? {};
    const passed = Boolean(diag.validationGatePassed);

    if (passed) {
      await db
        .update(physicsModelRuns)
        .set({ isActive: false })
        .where(eq(physicsModelRuns.userId, req.dbUser!.id));
    }

    const [inserted] = await db
      .insert(physicsModelRuns)
      .values({
        userId: req.dbUser!.id,
        modelVersionId: String(diag.modelVersionId || `phys-${Date.now()}`),
        engineVersion: String(diag.engineVersion || '2.1.0'),
        horizonBars: parsed.data.horizonBars,
        targetPct: String(parsed.data.targetPct.toFixed(2)),
        totalSamples: Number(diag.totalSamples || 0),
        validationGatePassed: passed,
        isActive: passed,
        brierScore: String(Number(e6.brierScore ?? 0.25).toFixed(4)),
        precisionScore: String(Number(e6.precision ?? 0).toFixed(4)),
        diagnosticsJson: diag,
      })
      .returning();

    res.status(201).json({
      retrained: true,
      activated: passed,
      runId: inserted?.id,
      diagnostics: diag,
    });
  } catch (err) {
    console.error('POST /api/physics/models/retrain error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal melatih ulang model walk-forward.' });
  }
});

physicsRouter.post('/models/rollback', requireAuth, async (req: AuthRequest, res) => {
  const runId = String(req.body?.runId || '').trim();
  if (!runId) return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'runId wajib diisi.' });
  try {
    const existing = await db
      .select()
      .from(physicsModelRuns)
      .where(eq(physicsModelRuns.id, runId))
      .limit(1);
    if (!existing[0] || existing[0].userId !== req.dbUser!.id) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Versi model tidak ditemukan.' });
    }
    await db
      .update(physicsModelRuns)
      .set({ isActive: false })
      .where(eq(physicsModelRuns.userId, req.dbUser!.id));
    await db
      .update(physicsModelRuns)
      .set({ isActive: true })
      .where(eq(physicsModelRuns.id, runId));
    res.json({ rolledBack: true, activeRunId: runId, modelVersionId: existing[0].modelVersionId });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal melakukan rollback versi model.' });
  }
});

// ============================================================================
// 5. SIGNAL JOURNAL (REAL PERSISTED PREDICTIONS & EVALUATION)
// ============================================================================

physicsRouter.get('/signals/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(physicsSignalJournal)
      .where(eq(physicsSignalJournal.userId, req.dbUser!.id))
      .orderBy(desc(physicsSignalJournal.createdAt))
      .limit(100);

    const items = rows.map((r) => ({
      id: r.id,
      symbol: r.symbol,
      horizonKey: r.horizonKey,
      targetPct: Number(r.targetPct),
      signalState: r.signalState,
      regime: r.regime,
      mci: Number(r.mci),
      mspi: Number(r.mspi),
      calibratedProbPct: Number(r.calibratedProbPct),
      expectedNetReturnPct: Number(r.expectedNetReturnPct),
      entryPrice: Number(r.entryPrice),
      stopLoss: Number(r.stopLoss),
      takeProfit1: Number(r.takeProfit1),
      takeProfit2: Number(r.takeProfit2),
      recommendedStyle: r.recommendedStyle,
      dataBasis: r.dataBasis,
      researchOnly: r.researchOnly,
      outcomeStatus: r.outcomeStatus,
      realizedReturnPct: r.realizedReturnPct !== null ? Number(r.realizedReturnPct) : null,
      notes: r.notes,
      createdAt: r.createdAt,
      evaluatedAt: r.evaluatedAt,
    }));

    const evaluated = items.filter((it) => it.outcomeStatus !== 'OPEN');
    const hits = evaluated.filter((it) => it.outcomeStatus === 'HIT_TARGET').length;

    res.json({
      count: items.length,
      summary: {
        totalRecorded: items.length,
        openCount: items.filter((it) => it.outcomeStatus === 'OPEN').length,
        evaluatedCount: evaluated.length,
        hitRatePct: evaluated.length > 0 ? Number(((hits / evaluated.length) * 100).toFixed(1)) : null,
      },
      items,
    });
  } catch (err) {
    console.error('GET /api/physics/signals/history error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat riwayat Signal Journal.' });
  }
});

const recordSignalSchema = z.object({
  symbol: z.string().min(1).max(16),
  horizonKey: z.string().optional().default('120m'),
  targetPct: z.number().optional().default(2.0),
  signalState: z.string().min(1),
  regime: z.string().min(1),
  mci: z.number(),
  mspi: z.number(),
  calibratedProbPct: z.number(),
  expectedNetReturnPct: z.number(),
  entryPrice: z.number().positive(),
  stopLoss: z.number().positive(),
  takeProfit1: z.number().positive(),
  takeProfit2: z.number().positive(),
  recommendedStyle: z.string().optional().default('BALANCED'),
  dataBasis: z.string().optional().default('HISTORICAL_DAILY_OHLCV'),
  researchOnly: z.boolean().optional().default(true),
  notes: z.string().max(600).optional(),
});

physicsRouter.post('/signals/record', requireAuth, async (req: AuthRequest, res) => {
  const parsed = recordSignalSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Payload sinyal tidak valid.' });
  }
  const d = parsed.data;
  try {
    const [created] = await db
      .insert(physicsSignalJournal)
      .values({
        userId: req.dbUser!.id,
        symbol: normalizeSymbol(d.symbol),
        horizonKey: d.horizonKey,
        targetPct: d.targetPct.toFixed(2),
        signalState: d.signalState,
        regime: d.regime,
        mci: d.mci.toFixed(2),
        mspi: d.mspi.toFixed(2),
        calibratedProbPct: d.calibratedProbPct.toFixed(2),
        expectedNetReturnPct: d.expectedNetReturnPct.toFixed(3),
        entryPrice: d.entryPrice.toFixed(4),
        stopLoss: d.stopLoss.toFixed(4),
        takeProfit1: d.takeProfit1.toFixed(4),
        takeProfit2: d.takeProfit2.toFixed(4),
        recommendedStyle: d.recommendedStyle,
        dataBasis: d.dataBasis,
        researchOnly: d.researchOnly,
        outcomeStatus: 'OPEN',
        notes: d.notes ?? null,
      })
      .returning();
    res.status(201).json({ recorded: true, item: created });
  } catch (err) {
    console.error('POST /api/physics/signals/record error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan sinyal ke Signal Journal.' });
  }
});

physicsRouter.post('/signals/evaluate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [openSignals, ctx] = await Promise.all([
      db.select().from(physicsSignalJournal).where(eq(physicsSignalJournal.userId, req.dbUser!.id)),
      loadPhysicsContext({ userId: req.dbUser!.id }),
    ]);

    const priceMap = new Map(
      ctx.assets.map((a) => {
        const last = a.prices[a.prices.length - 1];
        return [normalizeSymbol(a.symbol), last?.close ?? null];
      })
    );

    let updatedCount = 0;
    for (const sig of openSignals) {
      if (sig.outcomeStatus !== 'OPEN') continue;
      const curPx = priceMap.get(normalizeSymbol(sig.symbol));
      if (!curPx || curPx <= 0) continue;
      const entry = Number(sig.entryPrice);
      const tp1 = Number(sig.takeProfit1);
      const sl = Number(sig.stopLoss);
      const retPct = ((curPx / entry) - 1) * 100 - 0.4;

      let nextStatus = 'OPEN';
      if (curPx >= tp1) nextStatus = 'HIT_TARGET';
      else if (curPx <= sl) nextStatus = 'STOPPED_OUT';

      if (nextStatus !== 'OPEN') {
        await db
          .update(physicsSignalJournal)
          .set({
            outcomeStatus: nextStatus,
            realizedReturnPct: retPct.toFixed(3),
            evaluatedAt: new Date(),
          })
          .where(eq(physicsSignalJournal.id, sig.id));
        updatedCount += 1;
      }
    }

    res.json({ evaluated: true, updatedCount });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal mengevaluasi sinyal terhadap harga terbaru.' });
  }
});

// ============================================================================
// 6. TIER-2 INTRADAY (5M) & TIER-3/4 ORDER FLOW DATA IMPORT
// ============================================================================

const importDataSchema = z.object({
  symbol: z.string().min(1).max(16),
  tier: z.enum(['INTRADAY_5M', 'ORDER_FLOW_L2']),
  csvText: z.string().min(5),
  interval: z.string().optional().default('5m'),
});

physicsRouter.post('/data/import', requireAuth, async (req: AuthRequest, res) => {
  const parsed = importDataSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Format impor data tidak valid.' });
  }
  const symbol = normalizeSymbol(parsed.data.symbol);
  const lines = parsed.data.csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'CSV minimal berisi header dan 1 baris data.' });
  }

  try {
    await ensureMarketMasterSeeded();
    const assetRows = await db.select().from(assets);
    const asset = assetRows.find((a) => normalizeSymbol(a.symbol) === symbol);
    if (!asset) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    }

    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    let accepted = 0;

    if (parsed.data.tier === 'INTRADAY_5M') {
      const idxTs = header.findIndex((h) => h.includes('time') || h.includes('date'));
      const idxO = header.indexOf('open');
      const idxH = header.indexOf('high');
      const idxL = header.indexOf('low');
      const idxC = header.indexOf('close');
      const idxV = header.indexOf('volume');
      if (idxTs < 0 || idxO < 0 || idxH < 0 || idxL < 0 || idxC < 0) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Header CSV intraday wajib memiliki kolom: timestamp,open,high,low,close,volume',
        });
      }
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        const tsDate = new Date(cols[idxTs]);
        const o = Number(cols[idxO]);
        const h = Number(cols[idxH]);
        const l = Number(cols[idxL]);
        const c = Number(cols[idxC]);
        const v = idxV >= 0 ? Math.max(0, Number(cols[idxV]) || 0) : 0;
        if (Number.isNaN(tsDate.getTime()) || o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
        await db
          .insert(intradayPrices)
          .values({
            assetId: asset.id,
            timestampUtc: tsDate,
            interval: parsed.data.interval,
            open: o.toFixed(4),
            high: h.toFixed(4),
            low: l.toFixed(4),
            close: c.toFixed(4),
            volume: Math.round(v).toString(),
            sourceProvider: 'CSV_INTRADAY_IMPORT',
          })
          .onConflictDoNothing();
        accepted += 1;
      }
      return res.status(201).json({ imported: true, tier: 'INTRADAY_5M', symbol, accepted });
    }

    // ORDER_FLOW_L2 import
    const idxBidV = header.findIndex((h) => h.includes('bid_vol') || h.includes('bidvol'));
    const idxAskV = header.findIndex((h) => h.includes('ask_vol') || h.includes('askvol'));
    const idxBuyV = header.findIndex((h) => h.includes('buy_vol') || h.includes('buy_init'));
    const idxSellV = header.findIndex((h) => h.includes('sell_vol') || h.includes('sell_init'));
    const idxBidP = header.findIndex((h) => h.includes('bid_price'));
    const idxAskP = header.findIndex((h) => h.includes('ask_price'));

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const bidV = idxBidV >= 0 ? Number(cols[idxBidV]) || 0 : 0;
      const askV = idxAskV >= 0 ? Number(cols[idxAskV]) || 0 : 0;
      const buyV = idxBuyV >= 0 ? Number(cols[idxBuyV]) || 0 : 0;
      const sellV = idxSellV >= 0 ? Number(cols[idxSellV]) || 0 : 0;
      const bidP = idxBidP >= 0 ? Number(cols[idxBidP]) || 0 : 0;
      const askP = idxAskP >= 0 ? Number(cols[idxAskP]) || 0 : 0;
      if (bidV + askV + buyV + sellV <= 0) continue;

      await db.insert(orderFlowSnapshots).values({
        userId: req.dbUser!.id,
        symbol,
        bidVolume: bidV.toFixed(2),
        askVolume: askV.toFixed(2),
        buyInitiatedVolume: buyV.toFixed(2),
        sellInitiatedVolume: sellV.toFixed(2),
        bidPrice: bidP.toFixed(4),
        askPrice: askP.toFixed(4),
        sourceName: 'PHYSICS_CSV_IMPORT',
      });
      accepted += 1;
    }

    return res.status(201).json({ imported: true, tier: 'ORDER_FLOW_L2', symbol, accepted });
  } catch (err) {
    console.error('POST /api/physics/data/import error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal mengimpor data Tier-2/3/4.' });
  }
});

// ============================================================================
// 7. BACKTEST & E1-E6 ABLATION RUNNER (WITH ASYNC SUPPORT)
// ============================================================================

const backtestReqSchema = z.object({
  symbol: z.string().min(1).max(16).optional().default('BBCA'),
  holdingBars: z.number().int().min(1).max(15).optional().default(3),
  minMspi: z.number().min(30).max(95).optional().default(60),
  initialCapital: z.number().min(1_000_000).optional().default(100_000_000),
  async: z.boolean().optional().default(false),
});

physicsRouter.post('/backtest/run', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = backtestReqSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter backtest tidak valid.' });
  }
  const symbol = normalizeSymbol(parsed.data.symbol);
  try {
    const ctx = await loadPhysicsContext({ userId: req.dbUser?.id });
    const runTask = () =>
      runPhysicsPython('physics_backtest', {
        symbol,
        assets: ctx.assets,
        holdingBars: parsed.data.holdingBars,
        minMspi: parsed.data.minMspi,
        initialCapital: parsed.data.initialCapital,
      });

    if (parsed.data.async) {
      const jobId = crypto.randomUUID();
      backtestJobs.set(jobId, { jobId, status: 'RUNNING' });
      void runTask()
        .then((result) => backtestJobs.set(jobId, { jobId, status: 'COMPLETED', result }))
        .catch((err) =>
          backtestJobs.set(jobId, {
            jobId,
            status: 'FAILED',
            error: err instanceof Error ? err.message : 'Backtest failed',
          })
        );
      return res.status(202).json({ jobId, status: 'RUNNING' });
    }

    const result = await runTask();
    res.json(result);
  } catch (err) {
    console.error('POST /api/physics/backtest/run error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan backtest Physics Surge Engine.' });
  }
});

physicsRouter.get('/backtest/:jobId', (_req, res) => {
  const job = backtestJobs.get(String(_req.params.jobId || ''));
  if (!job) return res.status(404).json({ error: 'NOT_FOUND', message: 'Job backtest tidak ditemukan.' });
  res.json(job);
});
