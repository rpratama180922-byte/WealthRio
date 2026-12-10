import { Router } from 'express';
import crypto from 'node:crypto';
import { eq, and, asc, desc } from 'drizzle-orm';
import { z } from 'zod';
import { execPythonJsonScript } from '../services/pythonQuantRunner.ts';
import { db } from '../../db/index.ts';
import {
  assets,
  sectors,
  assetMetadata,
  marketPrices,
  marketIndices,
  indexPrices,
  financialPeriods,
  financialRatios,
  dividends,
  stockSplits,
  quantStrategies,
  strategyVersions,
  strategyRules,
  backtestRuns,
  backtestMetrics,
  backtestEquityCurves,
  backtestTrades,
  backtestPositions,
  backtestLogs,
  optimizationRuns,
  walkForwardRuns,
  monteCarloRuns,
  portfolioAllocations,
  marketDataImports,
  marketInstruments,
  marketBars,
  brokerFlowRecords,
  orderFlowSnapshots,
} from '../../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureMarketMasterSeeded } from '../../services/marketData/syncService.ts';
import { STRATEGY_LIBRARY_TEMPLATES } from '../../lib/strategyTemplates.ts';
import { compileNaturalHypothesis, deterministicCompileHypothesis } from '../services/hypothesisCompiler.ts';
import { domainEventBus } from '../services/domainEventBus.ts';
import { getDatasetGovernanceMeta } from '../services/dataGovernance/governedDataService.ts';

export const quantV1Router = Router();

interface AsyncBacktestJob {
  runId: string;
  userId?: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
  completedAt?: string;
  error?: string;
  result?: Record<string, unknown>;
}

const asyncJobs = new Map<string, AsyncBacktestJob>();

function runPythonQuantCli(action: string, payload: unknown, timeoutMs = 45_000): Promise<Record<string, unknown>> {
  return execPythonJsonScript({
    scriptRelativePath: 'python/quant_cli.py',
    stdinPayload: { action, payload },
    timeoutMs,
    label: `quant_cli:${action}`,
  });
}

async function loadBacktestDatasetFromDb(params: {
  universe?: string;
  customSymbols?: string[];
  sectorCode?: string;
}) {
  await ensureMarketMasterSeeded();
  const assetRows = await db.select().from(assets);
  const sectorRows = await db.select().from(sectors);
  const secMap = new Map(sectorRows.map((s) => [s.id, s]));
  const metaRows = await db.select().from(assetMetadata);
  const metaMap = new Map(metaRows.map((m) => [m.assetId, m]));

  const periods = await db
    .select()
    .from(financialPeriods)
    .orderBy(asc(financialPeriods.fiscalYear), asc(financialPeriods.fiscalQuarter));
  const periodMap = new Map(periods.map((p) => [p.id, p]));
  const ratioRows = await db.select().from(financialRatios);

  type PitRow = {
    publicationDate: string;
    fiscalYear: number;
    per: number | null;
    pbv: number | null;
    roePct: number | null;
    dividendYieldPct: number | null;
    netMarginPct: number | null;
    der: number | null;
  };
  const fundHistMap = new Map<string, PitRow[]>();
  for (const r of ratioRows) {
    const p = periodMap.get(r.periodId);
    const pubDate = String(r.asOfDate || p?.periodEndDate || (p ? `${p.fiscalYear}-12-31` : '1900-01-01')).slice(0, 10);
    const arr = fundHistMap.get(r.assetId) ?? [];
    arr.push({
      publicationDate: pubDate,
      fiscalYear: p?.fiscalYear ?? 0,
      per: r.per ? Number(r.per) : null,
      pbv: r.pbv ? Number(r.pbv) : null,
      roePct: r.roePct ? Number(r.roePct) : null,
      dividendYieldPct: r.dividendYieldPct ? Number(r.dividendYieldPct) : null,
      netMarginPct: r.netMarginPct ? Number(r.netMarginPct) : null,
      der: r.der ? Number(r.der) : null,
    });
    fundHistMap.set(r.assetId, arr);
  }
  for (const arr of fundHistMap.values()) {
    arr.sort((a, b) => a.publicationDate.localeCompare(b.publicationDate));
  }

  const divRows = await db.select().from(dividends);
  const divMap = new Map<string, Array<{ exDate: string; dps: number }>>();
  for (const d of divRows) {
    const arr = divMap.get(d.assetId) ?? [];
    arr.push({ exDate: d.exDate, dps: Number(d.dps) });
    divMap.set(d.assetId, arr);
  }

  const splitRows = await db.select().from(stockSplits);
  const splitMap = new Map<string, Array<{ effectiveDate: string; ratio: number }>>();
  for (const sp of splitRows) {
    const arr = splitMap.get(sp.assetId) ?? [];
    const ratio = Number(sp.oldShares) > 0 ? Number(sp.newShares) / Number(sp.oldShares) : 1;
    arr.push({ effectiveDate: sp.effectiveDate, ratio });
    splitMap.set(sp.assetId, arr);
  }

  const priceRows = await db
    .select({
      assetId: marketPrices.assetId,
      priceDate: marketPrices.priceDate,
      open: marketPrices.open,
      high: marketPrices.high,
      low: marketPrices.low,
      close: marketPrices.close,
      adjClose: marketPrices.adjClose,
      volume: marketPrices.volume,
    })
    .from(marketPrices)
    .orderBy(asc(marketPrices.priceDate));

  const pricesMap = new Map<
    string,
    Array<{ date: string; open: number; high: number; low: number; close: number; adjClose: number; volume: number }>
  >();
  for (const pr of priceRows) {
    const arr = pricesMap.get(pr.assetId) ?? [];
    arr.push({
      date: pr.priceDate,
      open: Number(pr.open),
      high: Number(pr.high),
      low: Number(pr.low),
      close: Number(pr.close),
      adjClose: Number(pr.adjClose),
      volume: Number(pr.volume),
    });
    pricesMap.set(pr.assetId, arr);
  }

  let filtered = assetRows;
  if (params.customSymbols && params.customSymbols.length > 0) {
    const set = new Set(params.customSymbols.map((s) => s.toUpperCase().replace(/\.JK$/i, '')));
    filtered = assetRows.filter((a) => set.has(a.symbol));
  } else if (params.universe === 'SECTOR' && params.sectorCode) {
    filtered = assetRows.filter((a) => secMap.get(a.sectorId || '')?.code === params.sectorCode);
  }

  const pythonAssets = filtered.map((a) => {
    const pit = fundHistMap.get(a.id) ?? [];
    const latest = pit[pit.length - 1];
    const meta = metaMap.get(a.id);
    const histIdx =
      (meta?.extra as { historicalIndices?: Array<{ index: string; from: string; to: string | null }> } | null)
        ?.historicalIndices ?? [];
    return {
      symbol: a.symbol,
      sector: secMap.get(a.sectorId || '')?.nameId ?? 'Lainnya',
      listingDate: a.listingDate,
      delistingDate: a.delistingDate,
      indicesMembership: a.indicesMembership ?? [],
      historicalIndices: histIdx,
      fundamentals: latest
        ? {
            per: latest.per,
            pbv: latest.pbv,
            roePct: latest.roePct,
            dividendYieldPct: latest.dividendYieldPct,
            netMarginPct: latest.netMarginPct,
            der: latest.der,
          }
        : {},
      fundamentalHistory: pit,
      dividends: divMap.get(a.id) ?? [],
      splits: splitMap.get(a.id) ?? [],
      prices: pricesMap.get(a.id) ?? [],
    };
  });

  const [ihsg] = await db.select().from(marketIndices).where(eq(marketIndices.symbol, '^JKSE')).limit(1);
  const benchRows = ihsg
    ? await db.select().from(indexPrices).where(eq(indexPrices.indexId, ihsg.id)).orderBy(asc(indexPrices.priceDate))
    : [];

  return {
    pythonAssets,
    benchmarkPrices: benchRows.map((b) => ({
      date: b.priceDate,
      open: Number(b.open),
      high: Number(b.high),
      low: Number(b.low),
      close: Number(b.close),
      volume: Number(b.volume),
    })),
  };
}

// ============================================================================
// 1. MARKET DATA & CSV IMPORT
// ============================================================================

quantV1Router.get('/market-data/catalog', async (_req, res) => {
  try {
    await ensureMarketMasterSeeded();
    const assetRows = await db.select().from(assets).orderBy(asc(assets.symbol));
    const sectorRows = await db.select().from(sectors);
    const secMap = new Map(sectorRows.map((s) => [s.id, s.nameId]));
    const governance = await getDatasetGovernanceMeta('DS_DAILY_OHLCV').catch(() => null);
    res.json({
      timeframes: ['1D', '1W', '1M'],
      symbols: assetRows.map((a) => ({
        symbol: a.symbol,
        name: a.name,
        sector: a.sectorId ? secMap.get(a.sectorId) ?? 'Lainnya' : 'Lainnya',
        indices: a.indicesMembership ?? [],
        listingDate: a.listingDate,
      })),
      ...(governance ? { governance } : {}),
    });
  } catch (err) {
    console.error('GET /api/v1/market-data/catalog error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat katalog market data.' });
  }
});

quantV1Router.get('/market-data/dataset', async (req, res) => {
  try {
    const universe = req.query.universe ? String(req.query.universe).toUpperCase() : 'LQ45';
    const customRaw = req.query.symbols ? String(req.query.symbols) : '';
    const customSymbols = customRaw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const sectorCode = req.query.sectorCode ? String(req.query.sectorCode) : undefined;
    const [dataset, governance] = await Promise.all([
      loadBacktestDatasetFromDb({
        universe,
        customSymbols: customSymbols.length > 0 ? customSymbols : undefined,
        sectorCode,
      }),
      getDatasetGovernanceMeta('DS_DAILY_OHLCV').catch(() => null),
    ]);
    res.json({
      ...dataset,
      ...(governance ? { governance } : {}),
    });
  } catch (err) {
    console.error('GET /api/v1/market-data/dataset error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat dataset market data.' });
  }
});

quantV1Router.get('/market-data/:symbol', async (req, res) => {
  try {
    await ensureMarketMasterSeeded();
    const rawSym = decodeURIComponent(req.params.symbol).toUpperCase().replace(/\.JK$/i, '');
    const timeframe = String(req.query.timeframe || '1D').toUpperCase();
    const startDate = req.query.startDate ? String(req.query.startDate).slice(0, 10) : '1900-01-01';
    const endDate = req.query.endDate ? String(req.query.endDate).slice(0, 10) : '2999-12-31';

    let rawBars: Array<{ date: string; open: number; high: number; low: number; close: number; adjClose: number; volume: number }> = [];
    if (rawSym.startsWith('^')) {
      const [idx] = await db.select().from(marketIndices).where(eq(marketIndices.symbol, rawSym)).limit(1);
      if (!idx) return res.status(404).json({ error: 'NOT_FOUND', message: `Indeks ${rawSym} tidak ditemukan.` });
      const rows = await db.select().from(indexPrices).where(eq(indexPrices.indexId, idx.id)).orderBy(asc(indexPrices.priceDate));
      rawBars = rows
        .filter((r) => r.priceDate >= startDate && r.priceDate <= endDate)
        .map((r) => ({
          date: r.priceDate,
          open: Number(r.open),
          high: Number(r.high),
          low: Number(r.low),
          close: Number(r.close),
          adjClose: Number(r.close),
          volume: Number(r.volume),
        }));
    } else {
      const [asset] = await db.select().from(assets).where(eq(assets.symbol, rawSym)).limit(1);
      if (!asset) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${rawSym} tidak ditemukan.` });
      const rows = await db
        .select()
        .from(marketPrices)
        .where(eq(marketPrices.assetId, asset.id))
        .orderBy(asc(marketPrices.priceDate));
      rawBars = rows
        .filter((r) => r.priceDate >= startDate && r.priceDate <= endDate)
        .map((r) => ({
          date: r.priceDate,
          open: Number(r.open),
          high: Number(r.high),
          low: Number(r.low),
          close: Number(r.close),
          adjClose: Number(r.adjClose),
          volume: Number(r.volume),
        }));
    }

    const out = await runPythonQuantCli('compute_indicators', {
      symbol: rawSym,
      timeframe,
      bars: rawBars,
      indicators: [{ code: 'SMA', params: { period: 20 } }],
    });

    res.json({
      symbol: rawSym,
      timeframe,
      bars: out.bars,
      qualityReport: out.qualityReport,
    });
  } catch (err) {
    console.error('GET /api/v1/market-data/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat data OHLCV.' });
  }
});

const importCsvSchema = z.object({
  symbol: z.string().min(1).max(20),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  fileName: z.string().max(120).optional(),
  csv: z.string().min(10).max(500_000),
});

quantV1Router.post('/market-data/import', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureMarketMasterSeeded();
    const parsed = importCsvSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Payload CSV tidak valid.' });
    }
    const sym = parsed.data.symbol.toUpperCase().replace(/\.JK$/i, '');
    const parsedOut = await runPythonQuantCli('parse_csv', {
      symbol: sym,
      timeframe: parsed.data.timeframe,
      csv: parsed.data.csv,
    });

    const bars = (parsedOut.bars as Array<{ date: string; open: number; high: number; low: number; close: number; adjClose: number; volume: number }>) ?? [];
    const qReport = (parsedOut.qualityReport ?? {}) as Record<string, unknown>;

    // Persist import audit + bars when instrument exists
    const [asset] = await db.select().from(assets).where(eq(assets.symbol, sym)).limit(1);
    let instId: string | null = null;
    if (asset) {
      const [existingInst] = await db.select().from(marketInstruments).where(eq(marketInstruments.assetId, asset.id)).limit(1);
      if (existingInst) {
        instId = existingInst.id;
      } else {
        const [createdInst] = await db
          .insert(marketInstruments)
          .values({
            assetId: asset.id,
            symbol: `${sym}.JK`,
            baseTicker: sym,
            name: asset.name,
            instrumentType: 'EQUITY',
          })
          .returning();
        instId = createdInst.id;
      }
    }

    const [imp] = await db
      .insert(marketDataImports)
      .values({
        userId: req.dbUser?.id ?? null,
        instrumentId: instId,
        symbol: sym,
        timeframe: parsed.data.timeframe,
        fileName: parsed.data.fileName ?? `${sym}_import.csv`,
        rowsTotal: Number(qReport.totalInput ?? bars.length),
        rowsAccepted: bars.length,
        rowsRejected: Number(qReport.ohlcIssuesFixedOrRejected ?? 0),
        status: bars.length > 0 ? 'COMPLETED' : 'FAILED',
        validationSummary: qReport,
      })
      .returning();

    if (instId && bars.length > 0) {
      for (const b of bars.slice(0, 1000)) {
        await db
          .insert(marketBars)
          .values({
            instrumentId: instId,
            importId: imp.id,
            timeframe: parsed.data.timeframe.toLowerCase(),
            barTimestamp: new Date(`${b.date}T09:00:00+07:00`),
            barDate: b.date,
            open: b.open.toFixed(4),
            high: b.high.toFixed(4),
            low: b.low.toFixed(4),
            close: b.close.toFixed(4),
            adjClose: (b.adjClose ?? b.close).toFixed(4),
            volume: Math.round(b.volume ?? 0).toString(),
            dataSource: 'CSV_IMPORT',
            dataQualityStatus: 'IMPORTED',
          })
          .onConflictDoNothing();
      }
    }

    res.json({
      importId: imp.id,
      symbol: sym,
      timeframe: parsed.data.timeframe,
      bars,
      qualityReport: qReport,
    });
  } catch (err) {
    console.error('POST /api/v1/market-data/import error:', err);
    res.status(400).json({ error: 'CSV_IMPORT_ERROR', message: err instanceof Error ? err.message : 'Gagal memproses impor CSV.' });
  }
});

// ============================================================================
// 2. TECHNICAL INDICATORS
// ============================================================================

quantV1Router.get('/indicators/catalog', async (_req, res) => {
  try {
    const out = await runPythonQuantCli('indicators_catalog', {});
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: err instanceof Error ? err.message : 'Gagal memuat katalog indikator.' });
  }
});

quantV1Router.get('/indicators/:symbol', async (req, res) => {
  try {
    await ensureMarketMasterSeeded();
    const sym = decodeURIComponent(req.params.symbol).toUpperCase().replace(/\.JK$/i, '');
    const timeframe = String(req.query.timeframe || '1D').toUpperCase();
    const codesRaw = String(req.query.indicators || 'SMA:20,RSI:14,MACD:12:26:9');
    const parsedReqs = codesRaw.split(',').map((token) => {
      const parts = token.trim().split(':');
      const code = parts[0].toUpperCase();
      const params: Record<string, number> = {};
      if (code === 'MACD' && parts.length >= 4) {
        params.fast = Number(parts[1]);
        params.slow = Number(parts[2]);
        params.signal = Number(parts[3]);
      } else if (code === 'BOLLINGER' && parts.length >= 3) {
        params.period = Number(parts[1]);
        params.stdDev = Number(parts[2]);
      } else if (code === 'SUPERTREND' && parts.length >= 3) {
        params.period = Number(parts[1]);
        params.multiplier = Number(parts[2]);
      } else if (code === 'KELTNER' && parts.length >= 3) {
        params.period = Number(parts[1]);
        params.multiplier = Number(parts[2]);
      } else if (code === 'ICHIMOKU' && parts.length >= 4) {
        params.tenkan = Number(parts[1]);
        params.kijun = Number(parts[2]);
        params.senkou_b = Number(parts[3]);
      } else if (code === 'PSAR' && parts.length >= 3) {
        params.step = Number(parts[1]);
        params.max_step = Number(parts[2]);
      } else if (code === 'STOCHASTIC' && parts.length >= 3) {
        params.kPeriod = Number(parts[1]);
        params.dPeriod = Number(parts[2]);
      } else if (parts.length >= 2 && Number.isFinite(Number(parts[1]))) {
        params.period = Number(parts[1]);
      }
      return { code, params };
    });

    const [asset] = await db.select().from(assets).where(eq(assets.symbol, sym)).limit(1);
    if (!asset) return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${sym} tidak ditemukan.` });
    const rows = await db
      .select()
      .from(marketPrices)
      .where(eq(marketPrices.assetId, asset.id))
      .orderBy(asc(marketPrices.priceDate));

    const out = await runPythonQuantCli('compute_indicators', {
      symbol: sym,
      timeframe,
      bars: rows.map((r) => ({
        date: r.priceDate,
        open: Number(r.open),
        high: Number(r.high),
        low: Number(r.low),
        close: Number(r.close),
        adjClose: Number(r.adjClose),
        volume: Number(r.volume),
      })),
      indicators: parsedReqs,
    });
    res.json(out);
  } catch (err) {
    console.error('GET /api/v1/indicators/:symbol error:', err);
    res.status(400).json({ error: 'INDICATOR_ERROR', message: err instanceof Error ? err.message : 'Gagal menghitung indikator.' });
  }
});

// ============================================================================
// 3. STRATEGIES CRUD, CLONE, VERSIONING & DSL VALIDATION
// ============================================================================

const strategyPayloadSchema = z.object({
  name: z.string().min(2).max(120),
  category: z.string().default('MOMENTUM'),
  universeDefault: z.string().default('LQ45'),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  description: z.string().max(1000).optional().default(''),
  entryRules: z.array(z.record(z.string(), z.unknown())).min(1),
  exitRules: z.array(z.record(z.string(), z.unknown())).default([]),
  riskRules: z.record(z.string(), z.unknown()).default({}),
  defaultParams: z.array(z.record(z.string(), z.unknown())).optional().default([]),
});

quantV1Router.post('/strategies/validate', async (req, res) => {
  try {
    const out = await runPythonQuantCli('validate_dsl', req.body ?? {});
    res.json(out);
  } catch (err) {
    res.status(400).json({ valid: false, errors: [err instanceof Error ? err.message : 'Validasi DSL gagal.'], warnings: [] });
  }
});

quantV1Router.get('/strategies', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser?.id;
    const saved = userId
      ? await db.select().from(quantStrategies).where(eq(quantStrategies.userId, userId)).orderBy(desc(quantStrategies.updatedAt))
      : [];

    res.json({
      templates: STRATEGY_LIBRARY_TEMPLATES,
      userStrategies: saved.map((s) => ({
        id: s.id,
        slug: s.slug,
        name: s.name,
        category: s.category,
        universeDefault: s.universeDefault,
        description: s.description ?? '',
        entryRules: s.entryRules,
        exitRules: s.exitRules,
        riskRules: s.riskRules,
        version: s.activeVersion,
        isTemplate: false,
        updatedAt: s.updatedAt,
      })),
    });
  } catch (err) {
    console.error('GET /api/v1/strategies error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat daftar strategi.' });
  }
});

quantV1Router.post('/strategies', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = strategyPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Konfigurasi strategi tidak valid.' });
    }
    const dslCheck = await runPythonQuantCli('validate_dsl', parsed.data);
    if (!dslCheck.valid) {
      return res.status(400).json({
        error: 'DSL_VALIDATION_ERROR',
        message: ((dslCheck.errors as string[]) ?? []).join('; '),
        validation: dslCheck,
      });
    }

    const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36)}`;
    const [created] = await db
      .insert(quantStrategies)
      .values({
        userId: req.dbUser!.id,
        name: parsed.data.name,
        slug,
        category: parsed.data.category,
        universeDefault: parsed.data.universeDefault,
        description: parsed.data.description,
        entryRules: parsed.data.entryRules,
        exitRules: parsed.data.exitRules,
        riskRules: parsed.data.riskRules,
        activeVersion: 1,
        isTemplate: false,
      })
      .returning();

    for (let i = 0; i < parsed.data.entryRules.length; i++) {
      const grp = parsed.data.entryRules[i];
      await db.insert(strategyRules).values({
        quantStrategyId: created.id,
        ruleGroup: 'ENTRY_LONG',
        logicOperator: String(grp.logic ?? 'AND'),
        ruleJson: grp,
        sortOrder: i,
      });
    }
    for (let i = 0; i < parsed.data.exitRules.length; i++) {
      const grp = parsed.data.exitRules[i];
      await db.insert(strategyRules).values({
        quantStrategyId: created.id,
        ruleGroup: 'EXIT_LONG',
        logicOperator: String(grp.logic ?? 'OR'),
        ruleJson: grp,
        sortOrder: 100 + i,
      });
    }

    res.status(201).json({ strategy: created, validation: dslCheck });
  } catch (err) {
    console.error('POST /api/v1/strategies error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan strategi.' });
  }
});

quantV1Router.put('/strategies/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [existing] = await db
      .select()
      .from(quantStrategies)
      .where(and(eq(quantStrategies.id, req.params.id), eq(quantStrategies.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'NOT_FOUND', message: 'Strategi tidak ditemukan.' });

    const parsed = strategyPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Konfigurasi strategi tidak valid.' });
    }
    const dslCheck = await runPythonQuantCli('validate_dsl', parsed.data);
    if (!dslCheck.valid) {
      return res.status(400).json({
        error: 'DSL_VALIDATION_ERROR',
        message: ((dslCheck.errors as string[]) ?? []).join('; '),
        validation: dslCheck,
      });
    }

    const nextVer = (existing.activeVersion ?? 1) + 1;
    const [updated] = await db
      .update(quantStrategies)
      .set({
        name: parsed.data.name,
        category: parsed.data.category,
        universeDefault: parsed.data.universeDefault,
        description: parsed.data.description,
        entryRules: parsed.data.entryRules,
        exitRules: parsed.data.exitRules,
        riskRules: parsed.data.riskRules,
        activeVersion: nextVer,
        updatedAt: new Date(),
      })
      .where(eq(quantStrategies.id, existing.id))
      .returning();

    res.json({ strategy: updated, validation: dslCheck });
  } catch (err) {
    console.error('PUT /api/v1/strategies/:id error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memperbarui strategi.' });
  }
});

quantV1Router.post('/strategies/:id/clone', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawId = req.params.id;
    const tpl = STRATEGY_LIBRARY_TEMPLATES.find((t) => t.slug === rawId);
    let source: {
      name: string;
      category: string;
      universeDefault: string;
      description: string | null;
      entryRules: Array<Record<string, unknown>>;
      exitRules: Array<Record<string, unknown>>;
      riskRules: Record<string, unknown>;
    } | null = null;

    if (tpl) {
      source = {
        name: `${tpl.name} (Salinan)`,
        category: tpl.category,
        universeDefault: tpl.universeDefault,
        description: tpl.description,
        entryRules: tpl.entryRules as unknown as Array<Record<string, unknown>>,
        exitRules: tpl.exitRules as unknown as Array<Record<string, unknown>>,
        riskRules: tpl.riskRules as unknown as Record<string, unknown>,
      };
    } else {
      const [row] = await db
        .select()
        .from(quantStrategies)
        .where(and(eq(quantStrategies.id, rawId), eq(quantStrategies.userId, req.dbUser!.id)))
        .limit(1);
      if (row) {
        source = {
          name: `${row.name} (Salinan)`,
          category: row.category,
          universeDefault: row.universeDefault,
          description: row.description,
          entryRules: row.entryRules,
          exitRules: row.exitRules,
          riskRules: row.riskRules,
        };
      }
    }

    if (!source) return res.status(404).json({ error: 'NOT_FOUND', message: 'Template atau strategi sumber tidak ditemukan.' });

    const [cloned] = await db
      .insert(quantStrategies)
      .values({
        userId: req.dbUser!.id,
        name: source.name,
        slug: `clone-${Date.now().toString(36)}`,
        category: source.category,
        universeDefault: source.universeDefault,
        description: source.description,
        entryRules: source.entryRules,
        exitRules: source.exitRules,
        riskRules: source.riskRules,
        activeVersion: 1,
        isTemplate: false,
      })
      .returning();

    res.status(201).json({ strategy: cloned });
  } catch (err) {
    console.error('POST /api/v1/strategies/:id/clone error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menggandakan strategi.' });
  }
});

quantV1Router.delete('/strategies/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [existing] = await db
      .select()
      .from(quantStrategies)
      .where(and(eq(quantStrategies.id, req.params.id), eq(quantStrategies.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'NOT_FOUND', message: 'Strategi tidak ditemukan.' });
    await db.delete(quantStrategies).where(eq(quantStrategies.id, existing.id));
    res.json({ deleted: true, id: existing.id });
  } catch (err) {
    console.error('DELETE /api/v1/strategies/:id error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghapus strategi.' });
  }
});

// ============================================================================
// 4. BACKTESTING ENGINE v2 (SYNC & ASYNC + PERSISTENCE)
// ============================================================================

const backtestV1Schema = z.object({
  name: z.string().min(2).max(120).default('Simulasi Strategi Kuantitatif'),
  mode: z.enum(['SINGLE_ASSET', 'MULTI_ASSET', 'PORTFOLIO', 'BENCHMARK_COMPARE']).default('MULTI_ASSET'),
  strategyType: z.string().default('MOMENTUM'),
  strategyDsl: z.record(z.string(), z.unknown()).optional(),
  quantStrategyId: z.string().optional(),
  universe: z.enum(['ALL_IDX', 'LQ45', 'IDX30', 'IDX80', 'BLUE_CHIP', 'SECTOR', 'CUSTOM']).default('LQ45'),
  sectorCode: z.string().optional(),
  customSymbols: z.array(z.string()).optional(),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2024-06-03'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-11-24'),
  initialCapital: z.number().min(1_000_000).max(100_000_000_000).default(100_000_000),
  monthlyContribution: z.number().min(0).max(1_000_000_000).default(0),
  rebalancingFrequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL', 'NONE']).default('MONTHLY'),
  executionTiming: z.enum(['NEXT_BAR_OPEN', 'SAME_BAR_CLOSE']).default('NEXT_BAR_OPEN'),
  orderType: z.enum(['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT']).default('MARKET'),
  limitOffsetPct: z.number().min(0).max(0.15).default(0.005),
  maxPositions: z.number().int().min(1).max(30).default(5),
  positionSizing: z
    .enum(['FIXED_AMOUNT', 'PERCENT_EQUITY', 'EQUAL_WEIGHT', 'RISK_BASED', 'ATR_BASED', 'KELLY', 'INV_VOL', 'SCORE_WEIGHTED'])
    .default('PERCENT_EQUITY'),
  fixedOrderAmount: z.number().min(100_000).optional(),
  percentEquity: z.number().min(2).max(100).default(20),
  riskPerTradePct: z.number().min(0.2).max(10).default(1.5),
  allocationMethod: z.enum(['EQUAL_WEIGHT', 'RISK_PARITY', 'FIXED_ALLOCATION', 'VOLATILITY_TARGETING']).default('EQUAL_WEIGHT'),
  targetVolatilityPct: z.number().min(3).max(60).default(15),
  portfolioWeights: z.record(z.string(), z.number()).optional(),
  lotSize: z.number().int().min(1).max(1000).default(100),
  maxVolumeParticipationPct: z.number().min(1).max(100).default(15),
  buyFeePct: z.number().min(0).max(0.05).default(0.0015),
  sellFeePct: z.number().min(0).max(0.05).default(0.0025),
  levyPct: z.number().min(0).max(0.02).default(0),
  slippagePct: z.number().min(0).max(0.05).default(0.001),
  spreadPct: z.number().min(0).max(0.05).default(0),
  dividendTaxPct: z.number().min(0).max(0.35).default(0.1),
  dividendReinvestment: z.boolean().default(true),
  riskControls: z.record(z.string(), z.unknown()).optional(),
  strategyParams: z.record(z.string(), z.unknown()).optional(),
  customWeights: z.record(z.string(), z.number()).optional(),
  walkForwardSplit: z.number().min(0.4).max(0.9).default(0.7),
  monteCarloRuns: z.number().int().min(50).max(1000).default(300),
  seed: z.number().int().default(42),
  async: z.boolean().optional().default(false),
});

async function executeAndPersistBacktest(
  params: z.infer<typeof backtestV1Schema>,
  userId?: string,
  existingRunId?: string
): Promise<Record<string, unknown>> {
  const deps = (params.strategyDsl as { dataDependencies?: { requiresRealBrokerFlow?: boolean; requiresOrderBookL2?: boolean; fallbackProxySlug?: string } } | undefined)
    ?.dataDependencies;
  if (deps?.requiresRealBrokerFlow) {
    const brkRows = userId ? await db.select().from(brokerFlowRecords).where(eq(brokerFlowRecords.userId, userId)) : [];
    if (brkRows.length === 0) {
      const err = new Error(
        'Strategi ini membutuhkan data Broker Summary riil KSEI (saat ini DATA NOT AVAILABLE). Impor CSV Broker Flow di Smart Money Lab atau gunakan template OHLCV Proxy.'
      ) as Error & { code?: string; statusCode?: number };
      err.code = 'MISSING_DATA_DEPENDENCY';
      err.statusCode = 422;
      throw err;
    }
  }
  if (deps?.requiresOrderBookL2) {
    const l2Rows = userId ? await db.select().from(orderFlowSnapshots).where(eq(orderFlowSnapshots.userId, userId)) : [];
    if (l2Rows.length === 0) {
      const err = new Error(
        'Strategi ini membutuhkan data Level-2 Order Book (saat ini DATA NOT AVAILABLE). Impor snapshot L2 di Smart Money Lab atau gunakan template Volume Breakout.'
      ) as Error & { code?: string; statusCode?: number };
      err.code = 'MISSING_DATA_DEPENDENCY';
      err.statusCode = 422;
      throw err;
    }
  }

  const { pythonAssets, benchmarkPrices } = await loadBacktestDatasetFromDb({
    universe: params.universe,
    customSymbols: params.customSymbols,
    sectorCode: params.sectorCode,
  });

  const dataSnapshotId = crypto
    .createHash('sha256')
    .update(`${params.universe}|${params.startDate}|${params.endDate}|${pythonAssets.length}`)
    .digest('hex')
    .slice(0, 16);

  const result = await runPythonQuantCli('backtest_v2', {
    ...params,
    assets: pythonAssets,
    benchmarkPrices,
  });

  let persistedId: string | null = existingRunId ?? null;
  if (userId) {
    const m = result.metrics as Record<string, number>;
    let run: { id: string } | undefined;
    if (existingRunId) {
      const [updated] = await db
        .update(backtestRuns)
        .set({
          engineVersion: String(result.engineVersion || 'py-quant-2.0.0'),
          dataSnapshotId,
          dataReferences: {
            benchmark: '^JKSE',
            assetCount: pythonAssets.length,
            dataSnapshotId,
          },
          status: 'COMPLETED',
        })
        .where(and(eq(backtestRuns.id, existingRunId), eq(backtestRuns.userId, userId)))
        .returning();
      run = updated;
    } else {
      const [inserted] = await db
        .insert(backtestRuns)
        .values({
          userId,
          quantStrategyId: params.quantStrategyId ?? null,
          name: params.name,
          mode: params.mode,
          strategyType: params.strategyType,
          universe: params.universe,
          timeframe: params.timeframe,
          startDate: params.startDate,
          endDate: params.endDate,
          initialCapital: params.initialCapital.toFixed(2),
          engineVersion: String(result.engineVersion || 'py-quant-2.0.0'),
          dataSnapshotId,
          parameters: params as unknown as Record<string, unknown>,
          dataReferences: {
            benchmark: '^JKSE',
            assetCount: pythonAssets.length,
            dataSnapshotId,
          },
          status: 'COMPLETED',
        })
        .returning();
      run = inserted;
    }

    if (!run) {
      throw new Error('Gagal menyimpan record backtest run.');
    }

    persistedId = run.id;

    await db.insert(backtestMetrics).values({
      runId: run.id,
      totalReturnPct: Number(m.totalReturnPct ?? 0).toFixed(4),
      cagrPct: Number(m.cagrPct ?? 0).toFixed(4),
      annualReturnPct: Number(m.annualReturnPct ?? 0).toFixed(4),
      benchmarkReturnPct: Number(m.benchmarkReturnPct ?? 0).toFixed(4),
      excessReturnPct: Number(m.excessReturnPct ?? 0).toFixed(4),
      volatilityPct: Number(m.volatilityPct ?? 0).toFixed(4),
      sharpeRatio: Number(m.sharpeRatio ?? 0).toFixed(4),
      sortinoRatio: Number(m.sortinoRatio ?? 0).toFixed(4),
      maxDrawdownPct: Number(m.maxDrawdownPct ?? 0).toFixed(4),
      calmarRatio: Number(m.calmarRatio ?? 0).toFixed(4),
      winRatePct: Number(m.winRatePct ?? 0).toFixed(4),
      profitFactor: Number(m.profitFactor ?? 1).toFixed(4),
      numTrades: Math.round(Number(m.numTrades ?? 0)),
      turnoverPct: Number(m.turnoverPct ?? 0).toFixed(4),
      extendedAnalytics: {
        metricsV2: result.metrics,
        reconciliation: result.reconciliation,
        monthlyReturns: result.monthlyReturns,
        annualReturns: result.annualReturns,
        rollingMetrics: result.rollingMetrics,
        sectorContribution: result.sectorContribution,
        assetAttribution: result.assetAttribution,
        correlationMatrix: result.correlationMatrix,
        walkForward: result.walkForward,
        monteCarlo: result.monteCarlo,
        regimeAnalysis: result.regimeAnalysis,
        regimeBreakdown: result.regimeBreakdown,
        decisionIntelligence: result.decisionIntelligence,
        insightEngine: result.insightEngine,
      },
    });

    const curve = (result.equityCurve as Array<{ date: string; portfolioValue: number; benchmarkValue: number; drawdownPct: number }>) ?? [];
    if (curve.length) {
      await db.insert(backtestEquityCurves).values(
        curve.map((c) => ({
          runId: run.id,
          curveDate: c.date,
          portfolioValue: c.portfolioValue.toFixed(2),
          benchmarkValue: c.benchmarkValue.toFixed(2),
          drawdownPct: c.drawdownPct.toFixed(4),
        }))
      );
    }

    const pairedTrades = (result.pairedTrades as Array<Record<string, unknown>>) ?? [];
    if (pairedTrades.length) {
      const tradeRows = pairedTrades.map((t) => ({
        runId: run.id,
        tradeCode: String(t.tradeId ?? ''),
        strategyName: String(t.strategyName ?? params.name),
        tradeDate: String(t.exitDate ?? t.entryDate ?? params.endDate),
        entryDate: String(t.entryDate ?? params.startDate),
        exitDate: String(t.exitDate ?? params.endDate),
        symbol: String(t.symbol ?? ''),
        side: String(t.side ?? 'LONG'),
        units: Number(t.shares ?? 0).toFixed(4),
        price: Number(t.exitPrice ?? 0).toFixed(4),
        entryPrice: Number(t.entryPrice ?? 0).toFixed(4),
        exitPrice: Number(t.exitPrice ?? 0).toFixed(4),
        fee: Number(t.fees ?? 0).toFixed(4),
        pnl: Number(t.netPnl ?? 0).toFixed(4),
        grossPnl: Number(t.grossPnl ?? 0).toFixed(4),
        netPnl: Number(t.netPnl ?? 0).toFixed(4),
        returnPct: Number(t.returnPct ?? 0).toFixed(4),
        holdingDays: Number(t.holdingDays ?? 0),
        exitReason: String(t.exitReason ?? 'SIGNAL_EXIT'),
        rMultiple: Number(t.rMultiple ?? 0).toFixed(4),
      }));
      for (let i = 0; i < tradeRows.length; i += 500) {
        await db.insert(backtestTrades).values(tradeRows.slice(i, i + 500));
      }
    }

    const posList = (result.finalPositions as Array<{ symbol: string; sector?: string; units: number; marketValue: number; weightPct: number }>) ?? [];
    if (posList.length) {
      await db.insert(backtestPositions).values(
        posList.map((p) => ({
          runId: run.id,
          symbol: p.symbol,
          units: p.units.toFixed(4),
          marketValue: p.marketValue.toFixed(2),
          weightPct: p.weightPct.toFixed(4),
        }))
      );
      await db.insert(portfolioAllocations).values(
        posList.map((p) => ({
          backtestRunId: run.id,
          symbol: p.symbol,
          sector: p.sector ?? 'Lainnya',
          allocationMethod: params.allocationMethod,
          targetWeightPct: p.weightPct.toFixed(4),
          actualWeightPct: p.weightPct.toFixed(4),
          contributionReturnPct: '0',
        }))
      );
    }

    const logsList = (result.logs as Array<{ level: string; message: string }>) ?? [];
    if (logsList.length) {
      await db.insert(backtestLogs).values(logsList.map((l) => ({ runId: run.id, logLevel: l.level, message: l.message })));
    }
  }

  const runIdentifier = persistedId ?? `v2-preview-${Date.now()}`;
  const metricsSummary = (result.metrics as Record<string, unknown>) ?? {};
  domainEventBus
    .publish({
      eventName: 'StrategyBacktestCompleted',
      idempotencyKey: `bt-v2:${runIdentifier}:${dataSnapshotId}`,
      actorId: userId ?? 'anonymous',
      entityType: 'backtest_run',
      entityId: runIdentifier,
      sourceModule: 'M05_QUANT_ENGINE_V2',
      payload: {
        name: params.name,
        strategyType: params.strategyType,
        universe: params.universe,
        cagrPct: metricsSummary.cagrPct ?? null,
        sharpeRatio: metricsSummary.sharpeRatio ?? null,
      },
    })
    .catch(() => {});

  return {
    id: runIdentifier,
    persisted: Boolean(persistedId),
    dataSnapshotId,
    name: params.name,
    strategyType: params.strategyType,
    universe: params.universe,
    startDate: params.startDate,
    endDate: params.endDate,
    initialCapital: params.initialCapital,
    parameters: params,
    ...result,
  };
}

quantV1Router.post('/backtest/run', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = backtestV1Schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Konfigurasi backtest tidak valid.',
      });
    }
    const params = parsed.data;

    if (params.async) {
      let runId: string = crypto.randomUUID();
      if (req.dbUser?.id) {
        const [queuedRun] = await db
          .insert(backtestRuns)
          .values({
            userId: req.dbUser.id,
            quantStrategyId: params.quantStrategyId ?? null,
            name: params.name,
            mode: params.mode,
            strategyType: params.strategyType,
            universe: params.universe,
            timeframe: params.timeframe,
            startDate: params.startDate,
            endDate: params.endDate,
            initialCapital: params.initialCapital.toFixed(2),
            engineVersion: 'py-quant-2.0.0',
            parameters: params as unknown as Record<string, unknown>,
            dataReferences: { benchmark: '^JKSE' },
            status: 'QUEUED',
          })
          .returning();
        if (queuedRun?.id) {
          runId = queuedRun.id;
        }
      }

      asyncJobs.set(runId, {
        runId,
        userId: req.dbUser?.id,
        status: 'QUEUED',
        createdAt: new Date().toISOString(),
      });
      setImmediate(async () => {
        const job = asyncJobs.get(runId);
        if (job) job.status = 'RUNNING';
        if (req.dbUser?.id) {
          try {
            await db
              .update(backtestRuns)
              .set({ status: 'RUNNING' })
              .where(and(eq(backtestRuns.id, runId), eq(backtestRuns.userId, req.dbUser.id)));
          } catch {
            // non-fatal status transition failure
          }
        }
        try {
          const result = await executeAndPersistBacktest(params, req.dbUser?.id, req.dbUser?.id ? runId : undefined);
          if (job) {
            job.status = 'COMPLETED';
            job.completedAt = new Date().toISOString();
            job.result = result;
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Backtest gagal dijalankan.';
          if (job) {
            job.status = 'FAILED';
            job.completedAt = new Date().toISOString();
            job.error = errMsg;
          }
          if (req.dbUser?.id) {
            try {
              await db
                .update(backtestRuns)
                .set({ status: 'FAILED' })
                .where(and(eq(backtestRuns.id, runId), eq(backtestRuns.userId, req.dbUser.id)));
              await db.insert(backtestLogs).values({ runId, logLevel: 'ERROR', message: errMsg });
            } catch {
              // non-fatal error logging failure
            }
          }
        }
      });
      return res.status(202).json({ runId, status: 'QUEUED' });
    }

    const out = await executeAndPersistBacktest(params, req.dbUser?.id);
    res.json(out);
  } catch (err) {
    const typed = err as Error & { code?: string; statusCode?: number };
    console.error('POST /api/v1/backtest/run error:', err);
    res.status(typed?.statusCode || 400).json({
      error: typed?.code || 'BACKTEST_ERROR',
      status: typed?.code === 'MISSING_DATA_DEPENDENCY' ? 'DATA NOT AVAILABLE' : undefined,
      message: err instanceof Error ? err.message : 'Gagal menjalankan mesin backtesting v2.',
    });
  }
});

quantV1Router.get('/backtests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const runs = await db
      .select()
      .from(backtestRuns)
      .where(eq(backtestRuns.userId, req.dbUser!.id))
      .orderBy(desc(backtestRuns.createdAt));

    const metricsRows = await db.select().from(backtestMetrics);
    const metricMap = new Map(metricsRows.map((m) => [m.runId, m]));

    res.json({
      runs: runs.map((r) => ({
        ...r,
        initialCapital: Number(r.initialCapital),
        metrics: metricMap.get(r.id) ?? null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat riwayat backtest.' });
  }
});

quantV1Router.get('/backtest/:run_id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const runId = req.params.run_id;
    const job = asyncJobs.get(runId);
    if (job) {
      if (job.userId && (!req.dbUser || job.userId !== req.dbUser.id)) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Akses ditolak.' });
      }
      return res.json(job);
    }

    if (!req.dbUser) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Job atau hasil backtest tidak ditemukan.' });
    }

    const [run] = await db
      .select()
      .from(backtestRuns)
      .where(and(eq(backtestRuns.id, runId), eq(backtestRuns.userId, req.dbUser.id)))
      .limit(1);
    if (!run) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Hasil backtest tidak ditemukan.' });
    }

    if (run.status === 'QUEUED' || run.status === 'RUNNING') {
      return res.json({ runId: run.id, status: run.status });
    }
    if (run.status === 'FAILED') {
      const logs = await db.select().from(backtestLogs).where(eq(backtestLogs.runId, run.id));
      const errLog = logs.find((l) => l.logLevel === 'ERROR')?.message ?? 'Backtest gagal dijalankan.';
      return res.json({ runId: run.id, status: 'FAILED', error: errLog });
    }

    const [metric] = await db.select().from(backtestMetrics).where(eq(backtestMetrics.runId, run.id)).limit(1);
    const curve = await db
      .select()
      .from(backtestEquityCurves)
      .where(eq(backtestEquityCurves.runId, run.id))
      .orderBy(asc(backtestEquityCurves.curveDate));
    const trades = await db.select().from(backtestTrades).where(eq(backtestTrades.runId, run.id));
    const positions = await db.select().from(backtestPositions).where(eq(backtestPositions.runId, run.id));
    const logs = await db.select().from(backtestLogs).where(eq(backtestLogs.runId, run.id));
    const ext = (metric?.extendedAnalytics ?? {}) as Record<string, unknown>;

    res.json({
      runId: run.id,
      status: run.status,
      result: {
        id: run.id,
        persisted: true,
        name: run.name,
        mode: run.mode,
        strategyType: run.strategyType,
        universe: run.universe,
        timeframe: run.timeframe,
        startDate: run.startDate,
        endDate: run.endDate,
        initialCapital: Number(run.initialCapital),
        engineVersion: run.engineVersion,
        dataSnapshotId: run.dataSnapshotId,
        parameters: run.parameters,
        metrics: ext.metricsV2 ?? metric,
        reconciliation: ext.reconciliation ?? null,
        equityCurve: curve.map((c) => ({
          date: c.curveDate,
          portfolioValue: Number(c.portfolioValue),
          benchmarkValue: Number(c.benchmarkValue),
          drawdownPct: Number(c.drawdownPct),
        })),
        pairedTrades: trades.map((t) => ({
          tradeId: t.tradeCode ?? t.id,
          strategyName: t.strategyName ?? run.name,
          symbol: t.symbol,
          side: t.side,
          entryDate: t.entryDate ?? t.tradeDate,
          exitDate: t.exitDate ?? t.tradeDate,
          entryPrice: Number(t.entryPrice ?? t.price),
          exitPrice: Number(t.exitPrice ?? t.price),
          shares: Number(t.units),
          fees: Number(t.fee),
          grossPnl: Number(t.grossPnl ?? t.pnl ?? 0),
          netPnl: Number(t.netPnl ?? t.pnl ?? 0),
          returnPct: Number(t.returnPct ?? 0),
          holdingDays: t.holdingDays ?? 0,
          exitReason: t.exitReason ?? 'SIGNAL',
          rMultiple: Number(t.rMultiple ?? 0),
        })),
        finalPositions: positions.map((p) => ({
          symbol: p.symbol,
          units: Number(p.units),
          marketValue: Number(p.marketValue),
          weightPct: Number(p.weightPct),
        })),
        logs: logs.map((l) => ({ level: l.logLevel, message: l.message })),
        monthlyReturns: ext.monthlyReturns ?? [],
        annualReturns: ext.annualReturns ?? [],
        rollingMetrics: ext.rollingMetrics ?? [],
        sectorContribution: ext.sectorContribution ?? [],
        assetAttribution: ext.assetAttribution ?? [],
        correlationMatrix: ext.correlationMatrix ?? null,
        walkForward: ext.walkForward ?? null,
        monteCarlo: ext.monteCarlo ?? null,
        regimeAnalysis: ext.regimeAnalysis ?? null,
        regimeBreakdown: ext.regimeBreakdown ?? [],
        decisionIntelligence: ext.decisionIntelligence ?? null,
        insightEngine: ext.insightEngine ?? null,
      },
    });
  } catch (err) {
    console.error('GET /api/v1/backtest/:run_id error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat status backtest.' });
  }
});

// ============================================================================
// 5. OPTIMIZATION, WALK-FORWARD & MONTE CARLO
// ============================================================================

const optimizeSchema = z.object({
  name: z.string().default('Optimasi Parameter Strategi'),
  method: z.enum(['GRID', 'RANDOM', 'BAYESIAN', 'GENETIC']).default('GRID'),
  objectiveMetric: z.enum(['SHARPE_RATIO', 'CAGR', 'CALMAR_RATIO', 'SORTINO_RATIO', 'PROFIT_FACTOR', 'MULTI_OBJECTIVE']).default('SHARPE_RATIO'),
  maxCombinations: z.number().int().min(4).max(200).default(48),
  paramGrid: z.record(z.string(), z.unknown()),
  universe: z.string().default('LQ45'),
  customSymbols: z.array(z.string()).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2024-06-03'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-11-24'),
  strategyType: z.string().default('MA_CROSSOVER'),
  strategyDsl: z.record(z.string(), z.unknown()).optional(),
  initialCapital: z.number().min(1_000_000).default(100_000_000),
  executionTiming: z.enum(['NEXT_BAR_OPEN', 'SAME_BAR_CLOSE']).default('NEXT_BAR_OPEN'),
  seed: z.number().int().default(42),
});

quantV1Router.post('/optimization/run', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = optimizeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter optimasi tidak valid.' });
    }
    const p = parsed.data;
    const { pythonAssets, benchmarkPrices } = await loadBacktestDatasetFromDb({
      universe: p.universe,
      customSymbols: p.customSymbols,
    });

    const out = await runPythonQuantCli(
      'optimize',
      {
        method: p.method,
        objectiveMetric: p.objectiveMetric,
        maxCombinations: p.maxCombinations,
        paramGrid: p.paramGrid,
        seed: p.seed,
        backtestPayload: {
          name: p.name,
          strategyType: p.strategyType,
          strategyDsl: p.strategyDsl,
          universe: p.universe,
          customSymbols: p.customSymbols,
          startDate: p.startDate,
          endDate: p.endDate,
          initialCapital: p.initialCapital,
          executionTiming: p.executionTiming,
          assets: pythonAssets,
          benchmarkPrices,
        },
      },
      60_000
    );

    if (req.dbUser) {
      const best = (out.best as Record<string, unknown> | null) ?? null;
      await db.insert(optimizationRuns).values({
        userId: req.dbUser.id,
        name: p.name,
        method: p.method,
        universe: p.universe,
        startDate: p.startDate,
        endDate: p.endDate,
        objectiveMetric: p.objectiveMetric,
        paramGrid: p.paramGrid,
        bestParams: (best?.params as Record<string, unknown>) ?? {},
        bestScore: best?.score !== undefined ? Number(best.score).toFixed(6) : null,
        candidatesEvaluated: Number(out.candidatesEvaluated ?? 0),
        resultsSummary: ((out.results as Array<Record<string, unknown>>) ?? []).slice(0, 50),
        status: 'COMPLETED',
        completedAt: new Date(),
      });
    }

    res.json(out);
  } catch (err) {
    console.error('POST /api/v1/optimization/run error:', err);
    res.status(400).json({ error: 'OPTIMIZATION_ERROR', message: err instanceof Error ? err.message : 'Optimasi strategi gagal.' });
  }
});

quantV1Router.get('/optimization/runs', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db
    .select()
    .from(optimizationRuns)
    .where(eq(optimizationRuns.userId, req.dbUser!.id))
    .orderBy(desc(optimizationRuns.createdAt))
    .limit(20);
  res.json({ runs: rows });
});

const walkForwardSchema = z.object({
  name: z.string().default('Analisis Walk-Forward'),
  windowMode: z.enum(['ROLLING', 'EXPANDING']).default('ROLLING'),
  foldsCount: z.number().int().min(2).max(8).default(4),
  objectiveMetric: z.enum(['SHARPE_RATIO', 'CAGR', 'CALMAR_RATIO', 'SORTINO_RATIO']).default('SHARPE_RATIO'),
  paramGrid: z.record(z.string(), z.unknown()),
  universe: z.string().default('LQ45'),
  customSymbols: z.array(z.string()).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2024-06-03'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-11-24'),
  strategyType: z.string().default('MA_CROSSOVER'),
  strategyDsl: z.record(z.string(), z.unknown()).optional(),
  initialCapital: z.number().min(1_000_000).default(100_000_000),
});

quantV1Router.post('/walk-forward/run', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = walkForwardSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter Walk-Forward tidak valid.' });
    }
    const p = parsed.data;
    const { pythonAssets, benchmarkPrices } = await loadBacktestDatasetFromDb({
      universe: p.universe,
      customSymbols: p.customSymbols,
    });

    const out = await runPythonQuantCli(
      'walk_forward',
      {
        windowMode: p.windowMode,
        foldsCount: p.foldsCount,
        objectiveMetric: p.objectiveMetric,
        paramGrid: p.paramGrid,
        backtestPayload: {
          name: p.name,
          strategyType: p.strategyType,
          strategyDsl: p.strategyDsl,
          universe: p.universe,
          customSymbols: p.customSymbols,
          startDate: p.startDate,
          endDate: p.endDate,
          initialCapital: p.initialCapital,
          assets: pythonAssets,
          benchmarkPrices,
        },
      },
      60_000
    );

    if (req.dbUser) {
      const sum = (out.summary ?? {}) as Record<string, unknown>;
      await db.insert(walkForwardRuns).values({
        userId: req.dbUser.id,
        name: p.name,
        windowMode: p.windowMode,
        foldsCount: p.foldsCount,
        objectiveMetric: p.objectiveMetric,
        overfittingRisk: String(sum.overfittingRisk ?? 'LOW'),
        summary: sum,
        foldsResult: (out.folds as Array<Record<string, unknown>>) ?? [],
        status: 'COMPLETED',
      });
    }

    res.json(out);
  } catch (err) {
    console.error('POST /api/v1/walk-forward/run error:', err);
    res.status(400).json({ error: 'WALK_FORWARD_ERROR', message: err instanceof Error ? err.message : 'Walk-Forward analysis gagal.' });
  }
});

quantV1Router.get('/walk-forward/runs', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db
    .select()
    .from(walkForwardRuns)
    .where(eq(walkForwardRuns.userId, req.dbUser!.id))
    .orderBy(desc(walkForwardRuns.createdAt))
    .limit(20);
  res.json({ runs: rows });
});

const monteCarloSchema = z.object({
  backtestRunId: z.string().optional(),
  method: z.enum(['TRADE_BOOTSTRAP', 'RETURN_BOOTSTRAP', 'SEQUENCE_SHUFFLE']).default('TRADE_BOOTSTRAP'),
  iterations: z.number().int().min(100).max(10_000).default(1000),
  initialCapital: z.number().min(1_000_000).default(100_000_000),
  ruinThresholdPct: z.number().min(5).max(95).default(30),
  horizonSteps: z.number().int().min(5).max(1000).optional(),
  extraCostBps: z.number().min(0).max(500).optional().default(0),
  positionSizeMultiplier: z.number().min(0.2).max(2).optional().default(1),
  seed: z.number().int().default(42),
  tradeReturnsPct: z.array(z.number()).optional(),
  dailyReturns: z.array(z.number()).optional(),
});

quantV1Router.post('/monte-carlo/run', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = monteCarloSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter Monte Carlo tidak valid.' });
    }
    const p = parsed.data;
    const out = await runPythonQuantCli('monte_carlo', p);

    if (req.dbUser) {
      await db.insert(monteCarloRuns).values({
        userId: req.dbUser.id,
        backtestRunId: p.backtestRunId ?? null,
        method: String(out.method ?? p.method),
        iterations: Number(out.iterations ?? p.iterations),
        seed: p.seed,
        ruinThresholdPct: p.ruinThresholdPct.toFixed(2),
        riskOfRuinPct: Number(out.riskOfRuinPct ?? 0).toFixed(4),
        percentiles: (out.percentiles as Record<string, unknown>) ?? {},
        distribution: (out.drawdownStats as Record<string, unknown>) ?? {},
      });
    }

    res.json(out);
  } catch (err) {
    console.error('POST /api/v1/monte-carlo/run error:', err);
    res.status(400).json({ error: 'MONTE_CARLO_ERROR', message: err instanceof Error ? err.message : 'Simulasi Monte Carlo gagal.' });
  }
});

quantV1Router.get('/monte-carlo/runs', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db
    .select()
    .from(monteCarloRuns)
    .where(eq(monteCarloRuns.userId, req.dbUser!.id))
    .orderBy(desc(monteCarloRuns.createdAt))
    .limit(20);
  res.json({ runs: rows });
});

// ============================================================================
// 6. STRATEGY COMPARISON, 8-SCENARIO STRESS TESTING, MARKET REGIME & MODE G
// ============================================================================

const compareStrategiesSchema = z.object({
  universe: z.enum(['ALL_IDX', 'LQ45', 'IDX30', 'IDX80', 'BLUE_CHIP', 'SECTOR', 'CUSTOM']).default('LQ45'),
  customSymbols: z.array(z.string()).optional(),
  sectorCode: z.string().optional(),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2024-06-03'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-11-24'),
  initialCapital: z.number().min(1_000_000).default(100_000_000),
  executionTiming: z.enum(['NEXT_BAR_OPEN', 'SAME_BAR_CLOSE']).default('NEXT_BAR_OPEN'),
  buyFeePct: z.number().min(0).max(0.05).default(0.0015),
  sellFeePct: z.number().min(0).max(0.05).default(0.0025),
  slippagePct: z.number().min(0).max(0.05).default(0.001),
  strategies: z
    .array(
      z.object({
        name: z.string().min(2),
        approach: z.string().optional(),
        strategyType: z.string().default('MOMENTUM'),
        strategyDsl: z.record(z.string(), z.unknown()).optional(),
        strategyParams: z.record(z.string(), z.unknown()).optional(),
        riskControls: z.record(z.string(), z.unknown()).optional(),
        maxPositions: z.number().int().min(1).max(30).default(5),
        positionSizing: z.string().default('PERCENT_EQUITY'),
      })
    )
    .min(2)
    .max(5),
});

quantV1Router.post('/experiments/compare', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = compareStrategiesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Konfigurasi perbandingan strategi tidak valid.' });
    }
    const p = parsed.data;
    const { pythonAssets, benchmarkPrices } = await loadBacktestDatasetFromDb({
      universe: p.universe,
      customSymbols: p.customSymbols,
      sectorCode: p.sectorCode,
    });
    const out = await runPythonQuantCli(
      'compare_strategies',
      {
        ...p,
        assets: pythonAssets,
        benchmarkPrices,
      },
      75_000
    );
    res.json(out);
  } catch (err) {
    console.error('POST /api/v1/experiments/compare error:', err);
    res.status(400).json({ error: 'COMPARISON_ERROR', message: err instanceof Error ? err.message : 'Gagal menjalankan perbandingan strategi.' });
  }
});

quantV1Router.post('/backtest/stress-test', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = backtestV1Schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Konfigurasi stress test tidak valid.' });
    }
    const p = parsed.data;
    const { pythonAssets, benchmarkPrices } = await loadBacktestDatasetFromDb({
      universe: p.universe,
      customSymbols: p.customSymbols,
      sectorCode: p.sectorCode,
    });
    const out = await runPythonQuantCli(
      'stress_test',
      {
        backtestPayload: {
          ...p,
          assets: pythonAssets,
          benchmarkPrices,
        },
      },
      75_000
    );
    res.json(out);
  } catch (err) {
    console.error('POST /api/v1/backtest/stress-test error:', err);
    res.status(400).json({ error: 'STRESS_TEST_ERROR', message: err instanceof Error ? err.message : 'Gagal menjalankan stress testing.' });
  }
});

const marketRegimeSchema = z.object({
  symbol: z.string().default('^JKSE'),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2024-06-03'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-11-24'),
});

quantV1Router.post('/market-regime', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = marketRegimeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter market regime tidak valid.' });
    }
    const p = parsed.data;
    const cleanSym = p.symbol.toUpperCase();
    const { pythonAssets, benchmarkPrices } = await loadBacktestDatasetFromDb({
      universe: cleanSym === '^JKSE' || cleanSym === 'BENCHMARK' ? 'LQ45' : 'CUSTOM',
      customSymbols: cleanSym === '^JKSE' || cleanSym === 'BENCHMARK' ? undefined : [cleanSym],
    });
    const out = await runPythonQuantCli('market_regime', {
      ...p,
      symbol: cleanSym,
      assets: pythonAssets,
      benchmarkPrices,
    });
    res.json(out);
  } catch (err) {
    console.error('POST /api/v1/market-regime error:', err);
    res.status(400).json({ error: 'REGIME_ERROR', message: err instanceof Error ? err.message : 'Gagal mendeteksi regime pasar.' });
  }
});

const hypothesisSchema = z.object({
  hypothesis: z.string().min(8, 'Tuliskan hipotesis strategi minimal 8 karakter.'),
  universe: z.string().default('LQ45'),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  initialCapital: z.number().min(1_000_000).default(100_000_000),
});

quantV1Router.post('/strategies/from-hypothesis', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = hypothesisSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Hipotesis tidak valid.' });
    }
    let compiled = await compileNaturalHypothesis(parsed.data);
    // Always verify compiled DSL on Python validator before returning for user confirmation
    let validation = (await runPythonQuantCli('validate_dsl', compiled.strategyDsl)) as { valid?: boolean; errors?: string[] };
    if (compiled.source === 'GEMINI' && !validation?.valid) {
      compiled = deterministicCompileHypothesis(parsed.data);
      validation = (await runPythonQuantCli('validate_dsl', compiled.strategyDsl)) as { valid?: boolean; errors?: string[] };
    }
    res.json({
      ...compiled,
      validation,
    });
  } catch (err) {
    console.error('POST /api/v1/strategies/from-hypothesis error:', err);
    res.status(400).json({ error: 'HYPOTHESIS_ERROR', message: err instanceof Error ? err.message : 'Gagal mengonversi hipotesis menjadi strategi.' });
  }
});

