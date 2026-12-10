import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  alerts,
  assets,
  brokerFlowRecords,
  catalystNewsEntries,
  indexPrices,
  marketIndices,
  marketPrices,
  orderFlowSnapshots,
  sectors,
  smartMoneyReports,
} from '../../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureMarketMasterSeeded } from '../../services/marketData/syncService.ts';
import { execPythonJsonScript } from '../services/pythonQuantRunner.ts';
import { fetchLiveIndonesianMacroNews } from './quant.ts';
import {
  generateSmartMoneyResearchReport,
  sanitizeUntrustedPromptText,
} from '../services/smartMoneyResearch.ts';

export const smartMoneyRouter = Router();

function runSmartMoneyPython(action: string, payload: unknown, timeoutMs = 45_000): Promise<Record<string, unknown>> {
  return execPythonJsonScript({
    scriptRelativePath: 'python/quant_cli.py',
    stdinPayload: { action, payload },
    timeoutMs,
    label: `smart_money:${action}`,
  });
}

function normalizeSymbol(sym: string): string {
  return String(sym || '').toUpperCase().replace(/\.JK$/i, '').trim();
}

async function loadSmartMoneyContext(params: {
  symbol?: string;
  userId?: string;
  includeLiveNews?: boolean;
}) {
  await ensureMarketMasterSeeded();

  const [assetRows, sectorRows, priceRows, idxRows] = await Promise.all([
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
        adjClose: marketPrices.adjClose,
        volume: marketPrices.volume,
      })
      .from(marketPrices)
      .orderBy(asc(marketPrices.priceDate)),
    db.select().from(marketIndices).where(eq(marketIndices.symbol, '^JKSE')).limit(1),
  ]);

  const secMap = new Map(sectorRows.map((s) => [s.id, s.nameId]));
  const pricesByAsset = new Map<string, Array<{ date: string; open: number; high: number; low: number; close: number; volume: number }>>();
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

  const ihsg = idxRows[0];
  const benchRows = ihsg
    ? await db.select().from(indexPrices).where(eq(indexPrices.indexId, ihsg.id)).orderBy(asc(indexPrices.priceDate))
    : [];

  // Load user-imported broker flow & L2 order flow (never fabricated)
  const brokerBySymbol: Record<string, Array<Record<string, unknown>>> = {};
  const orderBySymbol: Record<string, Array<Record<string, unknown>>> = {};
  const savedNews: Array<Record<string, unknown>> = [];

  if (params.userId) {
    const [brkRows, ordRows, userNewsRows] = await Promise.all([
      db.select().from(brokerFlowRecords).where(eq(brokerFlowRecords.userId, params.userId)),
      db.select().from(orderFlowSnapshots).where(eq(orderFlowSnapshots.userId, params.userId)),
      db.select().from(catalystNewsEntries).where(eq(catalystNewsEntries.userId, params.userId)),
    ]);

    for (const r of brkRows) {
      const sym = normalizeSymbol(r.symbol);
      if (params.symbol && sym !== normalizeSymbol(params.symbol)) continue;
      const arr = brokerBySymbol[sym] ?? [];
      arr.push({
        date: r.tradeDate,
        brokerCode: r.brokerCode,
        buyValue: Number(r.buyValue),
        sellValue: Number(r.sellValue),
        buyVolume: Number(r.buyVolume),
        sellVolume: Number(r.sellVolume),
      });
      brokerBySymbol[sym] = arr;
    }

    for (const r of ordRows) {
      const sym = normalizeSymbol(r.symbol);
      if (params.symbol && sym !== normalizeSymbol(params.symbol)) continue;
      const arr = orderBySymbol[sym] ?? [];
      arr.push({
        snapshotAt: r.snapshotAt instanceof Date ? r.snapshotAt.toISOString() : String(r.snapshotAt),
        bidVolume: Number(r.bidVolume),
        askVolume: Number(r.askVolume),
        buyInitiatedVolume: Number(r.buyInitiatedVolume),
        sellInitiatedVolume: Number(r.sellInitiatedVolume),
        bidPrice: Number(r.bidPrice),
        askPrice: Number(r.askPrice),
      });
      orderBySymbol[sym] = arr;
    }

    userNewsRows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    for (const n of userNewsRows.slice(0, 20)) {
      savedNews.push({
        title: n.title,
        url: n.url ?? '',
        sourceName: n.sourceName,
        publishedAt: n.publishedAt ?? (n.createdAt instanceof Date ? n.createdAt.toISOString() : null),
        snippet: (n.analysisJson as { snippet?: string } | null)?.snippet ?? '',
        symbols: n.matchedSymbols ?? [],
      });
    }
  }

  let liveNews: Array<Record<string, unknown>> = [];
  if (params.includeLiveNews !== false) {
    try {
      const rss = await fetchLiveIndonesianMacroNews();
      liveNews = rss.map((item) => ({
        title: item.title,
        url: item.url,
        sourceName: item.sourceName,
        publishedAt: item.publishedAt,
        snippet: item.snippet ?? '',
      }));
    } catch {
      liveNews = [];
    }
  }

  const newsItems = [...savedNews, ...liveNews];
  const mappedAssets = assetRows.map((a) => ({
    id: a.id,
    symbol: a.symbol,
    name: a.name,
    sector: a.sectorId ? secMap.get(a.sectorId) ?? 'Lainnya' : 'Lainnya',
    listingStatus: a.listingStatus ?? 'ACTIVE',
    sharesOutstanding: a.sharesOutstanding ? Number(a.sharesOutstanding) : null,
    prices: pricesByAsset.get(a.id) ?? [],
  }));

  return {
    assets: mappedAssets,
    benchmarkPrices: benchRows.map((b) => ({
      date: b.priceDate,
      open: Number(b.open),
      high: Number(b.high),
      low: Number(b.low),
      close: Number(b.close),
      volume: Number(b.volume),
    })),
    brokerBySymbol,
    orderBySymbol,
    newsItems,
  };
}

// ============================================================================
// 1. UNIVERSE OVERVIEW, RANKINGS, MARKET REGIME & SECTOR INTELLIGENCE
// ============================================================================

smartMoneyRouter.get('/overview', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const mode = String(req.query.mode || 'COMPOSITE').toUpperCase();
    const validModes = new Set([
      'COMPOSITE',
      'ACCUMULATION_PROXY',
      'VOLUME_ANOMALY',
      'NEWS_CATALYST',
      'RELATIVE_STRENGTH',
      'RISK_ADJUSTED',
    ]);
    const selectedMode = validModes.has(mode) ? mode : 'COMPOSITE';

    const ctx = await loadSmartMoneyContext({
      userId: req.dbUser?.id,
      includeLiveNews: req.query.skipLiveNews !== '1',
    });

    const output = await runSmartMoneyPython('smart_money_universe', {
      mode: selectedMode,
      assets: ctx.assets,
      benchmarkPrices: ctx.benchmarkPrices,
      brokerFlowBySymbol: ctx.brokerBySymbol,
      orderFlowBySymbol: ctx.orderBySymbol,
      newsItems: ctx.newsItems,
    });

    res.json(output);
  } catch (err) {
    console.error('GET /api/smart-money/overview error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan pemindai Smart Money & Catalyst Lab.' });
  }
});

// ============================================================================
// 2. SINGLE-STOCK 360° INTELLIGENCE
// ============================================================================

smartMoneyRouter.get('/stocks/:symbol', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    if (!symbol) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Simbol emiten tidak valid.' });
    }

    const ctx = await loadSmartMoneyContext({
      symbol,
      userId: req.dbUser?.id,
      includeLiveNews: req.query.skipLiveNews !== '1',
    });

    const targetAsset = ctx.assets.find((a) => a.symbol === symbol);
    if (!targetAsset) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan di katalog BEI.` });
    }

    const sectorBySymbol: Record<string, string> = {};
    for (const a of ctx.assets) sectorBySymbol[a.symbol] = a.sector;

    const output = await runSmartMoneyPython('smart_money_stock', {
      asset: targetAsset,
      benchmarkPrices: ctx.benchmarkPrices,
      brokerFlowRows: ctx.brokerBySymbol[symbol] ?? [],
      orderFlowRows: ctx.orderBySymbol[symbol] ?? [],
      newsItems: ctx.newsItems,
      universeSymbols: ctx.assets.map((a) => a.symbol),
      sectorBySymbol,
    });

    res.json(output);
  } catch (err) {
    console.error('GET /api/smart-money/stocks/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat analisis 360° Smart Money emiten.' });
  }
});

// ============================================================================
// 3. REAL BROKER FLOW CSV / JSON IMPORT (HONEST — NEVER FABRICATED)
// ============================================================================

const brokerRowSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  brokerCode: z.string().min(1).max(12),
  buyValue: z.number().min(0),
  sellValue: z.number().min(0),
  buyVolume: z.number().min(0).default(0),
  sellVolume: z.number().min(0).default(0),
});

const brokerImportSchema = z.object({
  symbol: z.string().min(2).max(12),
  sourceName: z.string().max(60).optional().default('CSV_USER_IMPORT'),
  rows: z.array(brokerRowSchema).optional(),
  csv: z.string().optional(),
});

function parseBrokerCsvText(csv: string): Array<z.infer<typeof brokerRowSchema>> {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstLower = lines[0].toLowerCase();
  const hasHeader = firstLower.includes('broker') || firstLower.includes('date') || firstLower.includes('buy');
  const startIdx = hasHeader ? 1 : 0;

  let colMap = { date: 0, brokerCode: 1, buyValue: 2, sellValue: 3, buyVolume: 4, sellVolume: 5 };
  if (hasHeader) {
    const hdr = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const findIdx = (keys: string[], fallback: number) => {
      const idx = hdr.findIndex((h) => keys.some((k) => h.includes(k)));
      return idx >= 0 ? idx : fallback;
    };
    colMap = {
      date: findIdx(['date', 'tanggal'], 0),
      brokerCode: findIdx(['broker', 'kode'], 1),
      buyValue: findIdx(['buy_val', 'buyval', 'buy_value', 'beli_rp'], 2),
      sellValue: findIdx(['sell_val', 'sellval', 'sell_value', 'jual_rp'], 3),
      buyVolume: findIdx(['buy_vol', 'buyvol', 'buy_volume', 'beli_vol'], 4),
      sellVolume: findIdx(['sell_vol', 'sellvol', 'sell_volume', 'jual_vol'], 5),
    };
  }

  const out: Array<z.infer<typeof brokerRowSchema>> = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 4) continue;
    const rawDate = (cols[colMap.date] || '').slice(0, 10);
    const code = (cols[colMap.brokerCode] || '').toUpperCase().trim();
    const bVal = Number(cols[colMap.buyValue] ?? 0);
    const sVal = Number(cols[colMap.sellValue] ?? 0);
    const bVol = Number(cols[colMap.buyVolume] ?? 0);
    const sVol = Number(cols[colMap.sellVolume] ?? 0);
    const validated = brokerRowSchema.safeParse({
      date: rawDate,
      brokerCode: code,
      buyValue: Number.isFinite(bVal) ? bVal : -1,
      sellValue: Number.isFinite(sVal) ? sVal : -1,
      buyVolume: Number.isFinite(bVol) ? bVol : 0,
      sellVolume: Number.isFinite(sVol) ? sVol : 0,
    });
    if (validated.success) {
      out.push(validated.data);
    }
  }
  return out;
}

smartMoneyRouter.get('/broker-flow/:symbol', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const rows = req.dbUser
      ? await db.select().from(brokerFlowRecords).where(eq(brokerFlowRecords.userId, req.dbUser.id))
      : [];
    const matched = rows
      .filter((r) => normalizeSymbol(r.symbol) === symbol)
      .map((r) => ({
        date: r.tradeDate,
        brokerCode: r.brokerCode,
        buyValue: Number(r.buyValue),
        sellValue: Number(r.sellValue),
        buyVolume: Number(r.buyVolume),
        sellVolume: Number(r.sellVolume),
      }));

    res.json({
      symbol,
      status: matched.length > 0 ? 'AVAILABLE' : 'DATA NOT AVAILABLE',
      rowsCount: matched.length,
      rows: matched,
    });
  } catch (err) {
    console.error('GET /api/smart-money/broker-flow/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memeriksa data Broker Flow.' });
  }
});

smartMoneyRouter.post('/broker-flow/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = brokerImportSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Format impor Broker Flow tidak valid.',
      });
    }
    const symbol = normalizeSymbol(parsed.data.symbol);
    const rows = parsed.data.rows?.length
      ? parsed.data.rows
      : parsed.data.csv
        ? parseBrokerCsvText(parsed.data.csv)
        : [];

    if (rows.length === 0) {
      return res.status(400).json({
        error: 'EMPTY_BROKER_IMPORT',
        message: 'Tidak ada baris Broker Summary valid (wajib kolom date YYYY-MM-DD, brokerCode, buyValue, sellValue).',
      });
    }

    const userId = req.dbUser!.id;
    for (const r of rows) {
      await db
        .insert(brokerFlowRecords)
        .values({
          userId,
          symbol,
          tradeDate: r.date,
          brokerCode: r.brokerCode.toUpperCase(),
          buyValue: r.buyValue.toFixed(2),
          sellValue: r.sellValue.toFixed(2),
          buyVolume: r.buyVolume.toFixed(2),
          sellVolume: r.sellVolume.toFixed(2),
          sourceName: parsed.data.sourceName,
        })
        .onConflictDoUpdate({
          target: [brokerFlowRecords.userId, brokerFlowRecords.symbol, brokerFlowRecords.tradeDate, brokerFlowRecords.brokerCode],
          set: {
            buyValue: r.buyValue.toFixed(2),
            sellValue: r.sellValue.toFixed(2),
            buyVolume: r.buyVolume.toFixed(2),
            sellVolume: r.sellVolume.toFixed(2),
            sourceName: parsed.data.sourceName,
          },
        });
    }

    res.status(201).json({
      symbol,
      importedRows: rows.length,
      status: 'AVAILABLE',
      message: `${rows.length} baris Broker Summary riil untuk ${symbol} berhasil diimpor.`,
    });
  } catch (err) {
    console.error('POST /api/smart-money/broker-flow/import error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan data impor Broker Flow.' });
  }
});

smartMoneyRouter.delete('/broker-flow/:symbol', requireAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const existing = await db.select().from(brokerFlowRecords).where(eq(brokerFlowRecords.userId, req.dbUser!.id));
    let removed = 0;
    for (const r of existing) {
      if (normalizeSymbol(r.symbol) === symbol) {
        await db.delete(brokerFlowRecords).where(eq(brokerFlowRecords.id, r.id));
        removed++;
      }
    }
    res.json({
      symbol,
      deletedRows: removed,
      status: 'DATA NOT AVAILABLE',
    });
  } catch (err) {
    console.error('DELETE /api/smart-money/broker-flow/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghapus data Broker Flow.' });
  }
});

// ============================================================================
// 4. REAL ORDER BOOK L2 IMPORT (HONEST — NEVER FABRICATED)
// ============================================================================

const orderFlowRowSchema = z.object({
  snapshotAt: z.string().optional(),
  bidVolume: z.number().min(0),
  askVolume: z.number().min(0),
  buyInitiatedVolume: z.number().min(0).default(0),
  sellInitiatedVolume: z.number().min(0).default(0),
  bidPrice: z.number().min(0).default(0),
  askPrice: z.number().min(0).default(0),
});

const orderFlowImportSchema = z.object({
  symbol: z.string().min(2).max(12),
  sourceName: z.string().max(60).optional().default('CSV_USER_IMPORT'),
  rows: z.array(orderFlowRowSchema).optional(),
  csv: z.string().optional(),
});

function parseOrderFlowCsv(csv: string): Array<z.infer<typeof orderFlowRowSchema>> {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const hasHeader = lines[0].toLowerCase().includes('bid');
  const startIdx = hasHeader ? 1 : 0;
  const out: Array<z.infer<typeof orderFlowRowSchema>> = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 2) continue;
    const bidVol = Number(cols[0]);
    const askVol = Number(cols[1]);
    const buyInit = Number(cols[2] ?? 0);
    const sellInit = Number(cols[3] ?? 0);
    const bidPx = Number(cols[4] ?? 0);
    const askPx = Number(cols[5] ?? 0);
    const v = orderFlowRowSchema.safeParse({
      bidVolume: Number.isFinite(bidVol) ? bidVol : -1,
      askVolume: Number.isFinite(askVol) ? askVol : -1,
      buyInitiatedVolume: Number.isFinite(buyInit) ? buyInit : 0,
      sellInitiatedVolume: Number.isFinite(sellInit) ? sellInit : 0,
      bidPrice: Number.isFinite(bidPx) ? bidPx : 0,
      askPrice: Number.isFinite(askPx) ? askPx : 0,
    });
    if (v.success) out.push(v.data);
  }
  return out;
}

smartMoneyRouter.post('/order-flow/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = orderFlowImportSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Format impor Order Book L2 tidak valid.' });
    }
    const symbol = normalizeSymbol(parsed.data.symbol);
    const rows = parsed.data.rows?.length
      ? parsed.data.rows
      : parsed.data.csv
        ? parseOrderFlowCsv(parsed.data.csv)
        : [];
    if (rows.length === 0) {
      return res.status(400).json({
        error: 'EMPTY_L2_IMPORT',
        message: 'Tidak ada baris Order Book L2 valid (kolom minimum: bidVolume, askVolume).',
      });
    }

    const userId = req.dbUser!.id;
    for (const r of rows) {
      await db.insert(orderFlowSnapshots).values({
        userId,
        symbol,
        snapshotAt: r.snapshotAt ? new Date(r.snapshotAt) : new Date(),
        bidVolume: r.bidVolume.toFixed(2),
        askVolume: r.askVolume.toFixed(2),
        buyInitiatedVolume: r.buyInitiatedVolume.toFixed(2),
        sellInitiatedVolume: r.sellInitiatedVolume.toFixed(2),
        bidPrice: r.bidPrice.toFixed(4),
        askPrice: r.askPrice.toFixed(4),
        sourceName: parsed.data.sourceName,
      });
    }

    res.status(201).json({
      symbol,
      importedRows: rows.length,
      status: 'AVAILABLE',
      message: `${rows.length} snapshot Order Book L2 untuk ${symbol} berhasil diimpor.`,
    });
  } catch (err) {
    console.error('POST /api/smart-money/order-flow/import error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan snapshot Order Book L2.' });
  }
});

smartMoneyRouter.delete('/order-flow/:symbol', requireAuth, async (req: AuthRequest, res) => {
  try {
    const symbol = normalizeSymbol(String(req.params.symbol || ''));
    const existing = await db.select().from(orderFlowSnapshots).where(eq(orderFlowSnapshots.userId, req.dbUser!.id));
    let removed = 0;
    for (const r of existing) {
      if (normalizeSymbol(r.symbol) === symbol) {
        await db.delete(orderFlowSnapshots).where(eq(orderFlowSnapshots.id, r.id));
        removed++;
      }
    }
    res.json({ symbol, deletedRows: removed, status: 'DATA NOT AVAILABLE' });
  } catch (err) {
    console.error('DELETE /api/smart-money/order-flow/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghapus snapshot Order Book L2.' });
  }
});

// ============================================================================
// 5. NEWS & CATALYST INTELLIGENCE + EVENT STUDY
// ============================================================================

smartMoneyRouter.get('/news', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const symbolFilter = req.query.symbol ? normalizeSymbol(String(req.query.symbol)) : '';
    const ctx = await loadSmartMoneyContext({
      userId: req.dbUser?.id,
      includeLiveNews: req.query.skipLiveNews !== '1',
    });

    const sectorBySymbol: Record<string, string> = {};
    for (const a of ctx.assets) sectorBySymbol[a.symbol] = a.sector;

    const analyzed = await runSmartMoneyPython('analyze_news', {
      newsItems: ctx.newsItems,
      universeSymbols: ctx.assets.map((a) => a.symbol),
      sectorBySymbol,
    });

    const items = Array.isArray(analyzed.items) ? (analyzed.items as Array<Record<string, unknown>>) : [];
    const filtered = symbolFilter
      ? items.filter((n) => {
          const syms = Array.isArray(n.matchedSymbols) ? (n.matchedSymbols as string[]) : [];
          return syms.includes(symbolFilter) || syms.length === 0;
        })
      : items;

    res.json({
      count: filtered.length,
      items: filtered,
    });
  } catch (err) {
    console.error('GET /api/smart-money/news error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menganalisis umpan berita & katalis.' });
  }
});

const analyzeNewsSchema = z.object({
  title: z.string().min(4).max(300),
  snippet: z.string().max(1200).optional().default(''),
  sourceName: z.string().max(120).optional().default('Manual Catalyst Input'),
  url: z.string().max(400).optional().default(''),
  symbols: z.array(z.string()).optional(),
  persist: z.boolean().optional().default(true),
  eventStudySymbol: z.string().optional(),
});

smartMoneyRouter.post('/news/analyze', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = analyzeNewsSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Judul katalis minimal 4 karakter.' });
    }

    await ensureMarketMasterSeeded();
    const assetRows = await db.select().from(assets);
    const sectorRows = await db.select().from(sectors);
    const secMap = new Map(sectorRows.map((s) => [s.id, s.nameId]));
    const sectorBySymbol: Record<string, string> = {};
    for (const a of assetRows) sectorBySymbol[a.symbol] = a.sectorId ? secMap.get(a.sectorId) ?? 'Lainnya' : 'Lainnya';

    const analysis = await runSmartMoneyPython('analyze_news', {
      title: parsed.data.title,
      snippet: parsed.data.snippet,
      sourceName: parsed.data.sourceName,
      url: parsed.data.url,
      symbols: parsed.data.symbols,
      publishedAt: new Date().toISOString(),
      universeSymbols: assetRows.map((a) => a.symbol),
      sectorBySymbol,
    });

    if (parsed.data.persist && req.dbUser) {
      await db.insert(catalystNewsEntries).values({
        userId: req.dbUser.id,
        title: String(analysis.title || parsed.data.title),
        url: parsed.data.url || null,
        sourceName: String(analysis.sourceName || parsed.data.sourceName),
        publishedAt: String(analysis.publishedAt || new Date().toISOString()),
        category: String(analysis.category || 'MARKET_SENTIMENT'),
        subCategory: String(analysis.subCategory || 'GENERAL_MARKET'),
        matchedSymbols: Array.isArray(analysis.matchedSymbols) ? (analysis.matchedSymbols as string[]) : [],
        affectedSectors: Array.isArray(analysis.affectedSectors) ? (analysis.affectedSectors as string[]) : [],
        impactScore: Number(analysis.impactScore || 0).toFixed(2),
        polarity: String(analysis.polarity || 'NEUTRAL'),
        isRumor: Boolean(analysis.isRumor),
        analysisJson: { ...analysis, snippet: String(analysis.snippet || '') },
      });
    }

    let eventStudy: Record<string, unknown> | null = null;
    const targetSym = normalizeSymbol(
      parsed.data.eventStudySymbol ||
        (Array.isArray(analysis.matchedSymbols) && analysis.matchedSymbols.length > 0
          ? String(analysis.matchedSymbols[0])
          : '')
    );
    if (targetSym) {
      const ctx = await loadSmartMoneyContext({ symbol: targetSym, userId: req.dbUser?.id, includeLiveNews: false });
      const targetAsset = ctx.assets.find((a) => a.symbol === targetSym);
      if (targetAsset) {
        eventStudy = await runSmartMoneyPython('event_study', {
          bars: targetAsset.prices,
          benchmarkPrices: ctx.benchmarkPrices,
          polarity: String(analysis.polarity || 'POSITIVE'),
        });
      }
    }

    res.status(201).json({
      analysis,
      eventStudy,
    });
  } catch (err) {
    console.error('POST /api/smart-money/news/analyze error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menganalisis berita katalis.' });
  }
});

// ============================================================================
// 6. AI RESEARCH REPORT (5-LEVEL / 22-SECTION / OPTION A-E) & ALERTS
// ============================================================================

const researchReportSchema = z.object({
  symbol: z.string().min(2).max(12),
  userFocus: z.string().max(400).optional(),
  persist: z.boolean().optional().default(true),
});

smartMoneyRouter.post('/research-report', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = researchReportSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Simbol emiten tidak valid.' });
    }
    const symbol = normalizeSymbol(parsed.data.symbol);
    const ctx = await loadSmartMoneyContext({
      symbol,
      userId: req.dbUser?.id,
      includeLiveNews: req.body?.skipLiveNews !== true,
    });
    const targetAsset = ctx.assets.find((a) => a.symbol === symbol);
    if (!targetAsset) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    }

    const sectorBySymbol: Record<string, string> = {};
    for (const a of ctx.assets) sectorBySymbol[a.symbol] = a.sector;

    const stockAnalysis = await runSmartMoneyPython('smart_money_stock', {
      asset: targetAsset,
      benchmarkPrices: ctx.benchmarkPrices,
      brokerFlowRows: ctx.brokerBySymbol[symbol] ?? [],
      orderFlowRows: ctx.orderBySymbol[symbol] ?? [],
      newsItems: ctx.newsItems,
      universeSymbols: ctx.assets.map((a) => a.symbol),
      sectorBySymbol,
    });

    const report = await generateSmartMoneyResearchReport({
      stockAnalysis,
      userFocus: sanitizeUntrustedPromptText(parsed.data.userFocus, 300),
    });

    let reportId: string | null = null;
    if (parsed.data.persist && req.dbUser) {
      const [inserted] = await db
        .insert(smartMoneyReports)
        .values({
          userId: req.dbUser.id,
          symbol,
          reportMode: 'FULL_5_LEVEL',
          summaryHeadline: report.executiveHeadline,
          reportJson: report as unknown as Record<string, unknown>,
          markdownContent: report.markdownContent,
          modelUsed: report.modelUsed,
        })
        .returning();
      reportId = inserted?.id ?? null;
    }

    res.json({
      id: reportId,
      report,
    });
  } catch (err) {
    console.error('POST /api/smart-money/research-report error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyusun laporan riset 5-Level Smart Money.' });
  }
});

smartMoneyRouter.get('/reports', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.json({ reports: [] });
    }
    const rows = await db.select().from(smartMoneyReports).where(eq(smartMoneyReports.userId, req.dbUser.id));
    rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({
      reports: rows.slice(0, 20).map((r) => ({
        id: r.id,
        symbol: r.symbol,
        reportMode: r.reportMode,
        summaryHeadline: r.summaryHeadline,
        modelUsed: r.modelUsed,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        report: r.reportJson,
      })),
    });
  } catch (err) {
    console.error('GET /api/smart-money/reports error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat riwayat laporan Smart Money.' });
  }
});

const smartMoneyAlertSchema = z.object({
  symbol: z.string().min(2).max(12),
  conditionType: z.enum(['PRICE_ABOVE', 'PRICE_BELOW', 'RVOL_ABOVE', 'PROXY_ACCUM_SCORE']).default('PRICE_ABOVE'),
  thresholdValue: z.number().finite(),
});

smartMoneyRouter.post('/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = smartMoneyAlertSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter alert tidak valid.' });
    }
    const symbol = normalizeSymbol(parsed.data.symbol);
    const [asset] = await db.select().from(assets).where(eq(assets.symbol, symbol)).limit(1);
    if (!asset) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${symbol} tidak ditemukan.` });
    }

    const [created] = await db
      .insert(alerts)
      .values({
        userId: req.dbUser!.id,
        assetId: asset.id,
        conditionType: parsed.data.conditionType,
        thresholdValue: String(parsed.data.thresholdValue),
        isTriggered: false,
        isActive: true,
      })
      .returning();

    res.status(201).json({
      alert: created,
      symbol,
      message: `Alert ${parsed.data.conditionType} untuk ${symbol} berhasil diaktifkan.`,
    });
  } catch (err) {
    console.error('POST /api/smart-money/alerts error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal membuat aturan alert Smart Money.' });
  }
});
