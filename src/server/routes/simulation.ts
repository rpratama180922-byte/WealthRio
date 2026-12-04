import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  assets,
  auditLogs,
  cashMovements,
  dividends,
  financialRatios,
  indexPrices,
  industries,
  investmentAccounts,
  investmentTheses,
  marketIndices,
  marketPrices,
  portfolioAlertRules,
  portfolios,
  portfolioTargets,
  sectors,
  transactions,
  watchlists,
  watchlistItems,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureMarketMasterSeeded } from '../../services/marketData/syncService.ts';
import {
  INDUSTRY_SIMULATION_PRESETS,
  INDUSTRY_TAXONOMY,
  MACRO_SCENARIO_PRESETS,
  runMultiIndustrySimulation,
  type MarketAssetSnapshot,
  type MultiIndustrySimulationRequest,
} from '../../lib/industryPortfolioSimulator.ts';

export const simulationRouter = Router();

async function loadSimulationMarketBundle(): Promise<{
  universe: MarketAssetSnapshot[];
  ihsgBars: Array<{ date: string; close: number }>;
  assetIdBySymbol: Map<string, string>;
}> {
  await ensureMarketMasterSeeded();

  const [assetRows, sectorRows, industryRows, priceRows, ratioRows, dividendRows, idxRows] =
    await Promise.all([
      db.select().from(assets),
      db.select().from(sectors),
      db.select().from(industries),
      db.select().from(marketPrices).orderBy(asc(marketPrices.priceDate)),
      db.select().from(financialRatios).orderBy(desc(financialRatios.asOfDate)),
      db.select().from(dividends).orderBy(asc(dividends.exDate)),
      db.select().from(marketIndices).where(eq(marketIndices.symbol, '^JKSE')).limit(1),
    ]);

  const sectorById = new Map(sectorRows.map((s) => [s.id, s]));
  const industryById = new Map(industryRows.map((i) => [i.id, i]));
  const assetIdBySymbol = new Map<string, string>();

  const barsByAsset = new Map<string, Array<{ date: string; close: number }>>();
  for (const row of priceRows) {
    const close = Number(row.close);
    if (!Number.isFinite(close) || close <= 0) continue;
    const arr = barsByAsset.get(row.assetId) ?? [];
    arr.push({ date: String(row.priceDate), close });
    barsByAsset.set(row.assetId, arr);
  }

  const latestRatioByAsset = new Map<string, (typeof ratioRows)[number]>();
  for (const r of ratioRows) {
    if (!latestRatioByAsset.has(r.assetId)) {
      latestRatioByAsset.set(r.assetId, r);
    }
  }

  const divsByAsset = new Map<string, MarketAssetSnapshot['dividends']>();
  for (const d of dividendRows) {
    const arr = divsByAsset.get(d.assetId) ?? [];
    arr.push({
      fiscalYear: d.fiscalYear,
      dividendType: d.dividendType,
      dps: Number(d.dps),
      exDate: String(d.exDate),
      paymentDate: d.paymentDate ? String(d.paymentDate) : null,
    });
    divsByAsset.set(d.assetId, arr);
  }

  const universe: MarketAssetSnapshot[] = [];
  for (const a of assetRows) {
    if (a.listingStatus !== 'ACTIVE') continue;
    assetIdBySymbol.set(a.symbol, a.id);
    const sec = a.sectorId ? sectorById.get(a.sectorId) : undefined;
    const ind = a.industryId ? industryById.get(a.industryId) : undefined;
    const bars = barsByAsset.get(a.id) ?? [];
    const latestPrice = bars.length > 0 ? bars[bars.length - 1].close : 0;
    if (latestPrice <= 0) continue;

    const ratio = latestRatioByAsset.get(a.id);
    universe.push({
      symbol: a.symbol,
      name: a.name,
      sectorCode: sec?.code ?? 'IDXFIN',
      sectorName: sec?.nameId ?? 'Lainnya',
      industryCode: ind?.code ?? 'BANK',
      industryName: ind?.nameId ?? 'Umum',
      isSyariah: a.isSyariah,
      latestPrice,
      per: ratio?.per !== null && ratio?.per !== undefined ? Number(ratio.per) : null,
      pbv: ratio?.pbv !== null && ratio?.pbv !== undefined ? Number(ratio.pbv) : null,
      roePct: ratio?.roePct !== null && ratio?.roePct !== undefined ? Number(ratio.roePct) : null,
      dividendYieldPct:
        ratio?.dividendYieldPct !== null && ratio?.dividendYieldPct !== undefined
          ? Number(ratio.dividendYieldPct)
          : null,
      bars,
      dividends: divsByAsset.get(a.id) ?? [],
    });
  }

  let ihsgBars: Array<{ date: string; close: number }> = [];
  if (idxRows[0]) {
    const idxPx = await db
      .select()
      .from(indexPrices)
      .where(eq(indexPrices.indexId, idxRows[0].id))
      .orderBy(asc(indexPrices.priceDate));
    ihsgBars = idxPx
      .map((r) => ({ date: String(r.priceDate), close: Number(r.close) }))
      .filter((b) => Number.isFinite(b.close) && b.close > 0);
  }

  return { universe, ihsgBars, assetIdBySymbol };
}

const simulationRequestSchema = z.object({
  presetId: z.string().trim().min(2).max(80).default('ALL_WEATHER_11_SEKTOR'),
  portfolioName: z.string().trim().max(80).optional(),
  industryWeights: z.record(z.string(), z.number().min(0).max(100)).default({}),
  initialCapital: z.number().min(5_000_000).max(100_000_000_000).default(250_000_000),
  monthlyContribution: z.number().min(0).max(10_000_000_000).default(5_000_000),
  horizonMonths: z
    .union([z.literal(3), z.literal(6), z.literal(12), z.literal(18), z.literal(24)])
    .default(12),
  costBasisMethod: z.enum(['AVG_COST', 'FIFO']).default('AVG_COST'),
  rebalanceCadence: z.enum(['NONE', 'QUARTERLY', 'SEMIANNUAL']).default('QUARTERLY'),
  scenarioId: z
    .enum([
      'HISTORICAL_REAL',
      'RATE_CUT_EXPANSION',
      'COMMODITY_BOOM',
      'DEFENSIVE_ROTATION',
      'RATE_HIKE_TIGHTENING',
      'MARKET_CRASH_20PCT',
    ])
    .default('HISTORICAL_REAL'),
  includeDividends: z.boolean().default(true),
  onlySyariah: z.boolean().default(false),
  buyFeePct: z.number().min(0).max(0.02).optional(),
  sellFeePct: z.number().min(0).max(0.02).optional(),
  dividendTaxPct: z.number().min(0).max(0.25).optional(),
  customSectorShockPct: z.record(z.string(), z.number().min(-60).max(80)).optional(),
});

const applySimulationSchema = simulationRequestSchema.extend({
  seedWatchlist: z.boolean().default(true),
  seedTheses: z.boolean().default(true),
  seedAlerts: z.boolean().default(true),
});

simulationRouter.get('/portfolio-simulation/presets', async (_req, res) => {
  try {
    const { universe } = await loadSimulationMarketBundle();
    res.json({
      presets: INDUSTRY_SIMULATION_PRESETS,
      taxonomy: INDUSTRY_TAXONOMY,
      scenarios: MACRO_SCENARIO_PRESETS,
      universeSummary: universe.map((u) => ({
        symbol: u.symbol,
        name: u.name,
        sectorCode: u.sectorCode,
        sectorName: u.sectorName,
        industryCode: u.industryCode,
        industryName: u.industryName,
        isSyariah: u.isSyariah,
        latestPrice: u.latestPrice,
        per: u.per,
        pbv: u.pbv,
        roePct: u.roePct,
        dividendYieldPct: u.dividendYieldPct,
      })),
    });
  } catch (error) {
    console.error('Error in GET /api/portfolio-simulation/presets:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat katalog simulasi multi-industri.' });
  }
});

simulationRouter.post('/portfolio-simulation/run', async (req, res) => {
  try {
    const parsed = simulationRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Parameter simulasi tidak valid.',
      });
    }

    const { universe, ihsgBars } = await loadSimulationMarketBundle();
    const d = parsed.data;
    const presetDefault = INDUSTRY_SIMULATION_PRESETS.find((p) => p.id === d.presetId);
    const weights =
      Object.keys(d.industryWeights).length > 0
        ? d.industryWeights
        : (presetDefault?.industryWeights ?? INDUSTRY_SIMULATION_PRESETS[0].industryWeights);

    const requestPayload: MultiIndustrySimulationRequest = {
      presetId: d.presetId,
      portfolioName: d.portfolioName,
      industryWeights: weights,
      initialCapital: d.initialCapital,
      monthlyContribution: d.monthlyContribution,
      horizonMonths: d.horizonMonths,
      costBasisMethod: d.costBasisMethod,
      rebalanceCadence: d.rebalanceCadence,
      scenarioId: d.scenarioId,
      includeDividends: d.includeDividends,
      onlySyariah: d.onlySyariah,
      buyFeePct: d.buyFeePct,
      sellFeePct: d.sellFeePct,
      dividendTaxPct: d.dividendTaxPct,
      customSectorShockPct: d.customSectorShockPct,
    };

    const simulation = runMultiIndustrySimulation(requestPayload, universe, ihsgBars);
    res.json({ simulation });
  } catch (error) {
    console.error('Error in POST /api/portfolio-simulation/run:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan simulasi portofolio multi-industri.' });
  }
});

simulationRouter.post('/portfolio-simulation/apply', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = applySimulationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Konfigurasi penerapan portofolio simulasi tidak valid.',
      });
    }

    const userId = req.dbUser!.id;
    const { universe, ihsgBars, assetIdBySymbol } = await loadSimulationMarketBundle();
    const d = parsed.data;
    const presetMeta =
      INDUSTRY_SIMULATION_PRESETS.find((p) => p.id === d.presetId) ?? INDUSTRY_SIMULATION_PRESETS[0];
    const weights =
      Object.keys(d.industryWeights).length > 0 ? d.industryWeights : presetMeta.industryWeights;

    // Materialize transactions using actual historical market prices (HISTORICAL_REAL)
    // so live DB quotes reconcile cleanly in /portfolio, /holdings, and /transactions
    const simulation = runMultiIndustrySimulation(
      {
        presetId: d.presetId,
        portfolioName: d.portfolioName,
        industryWeights: weights,
        initialCapital: d.initialCapital,
        monthlyContribution: d.monthlyContribution,
        horizonMonths: d.horizonMonths,
        costBasisMethod: d.costBasisMethod,
        rebalanceCadence: d.rebalanceCadence,
        scenarioId: 'HISTORICAL_REAL',
        includeDividends: d.includeDividends,
        onlySyariah: d.onlySyariah,
        buyFeePct: d.buyFeePct,
        sellFeePct: d.sellFeePct,
        dividendTaxPct: d.dividendTaxPct,
      },
      universe,
      ihsgBars
    );

    const existingPorts = await db
      .select({ name: portfolios.name })
      .from(portfolios)
      .where(eq(portfolios.userId, userId));
    const existingNames = new Set(existingPorts.map((p) => p.name));

    const baseTitle = (d.portfolioName?.trim() || presetMeta.name).slice(0, 68);
    let finalName = baseTitle;
    let suffix = 2;
    while (existingNames.has(finalName)) {
      finalName = `${baseTitle} #${suffix++}`.slice(0, 80);
    }

    const [createdPort] = await db
      .insert(portfolios)
      .values({
        userId,
        name: finalName,
        description: `Portofolio simulasi multi-industri (${simulation.summary.activeSectorsCount} sektor, ${simulation.summary.activeIndustriesCount} sub-industri BEI).`,
        strategyType: presetMeta.strategyType,
        baseCurrency: 'IDR',
        costBasisMethod: d.costBasisMethod,
        benchmarkSymbol: '^JKSE',
        isDefault: false,
        notes: `Dibuat oleh Simulasi Multi-Industri (${simulation.startDate} s.d. ${simulation.endDate}, Rebalance: ${d.rebalanceCadence}, Basis: ${d.costBasisMethod}).`,
      })
      .returning();

    const shortCode = userId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || 'SIM1';
    const [createdAcc] = await db
      .insert(investmentAccounts)
      .values({
        userId,
        portfolioId: createdPort.id,
        brokerName: presetMeta.brokerName,
        accountCode: `SIM-${shortCode}-${Math.floor(100 + Math.random() * 899)}`,
        rdnBank: presetMeta.rdnBank,
        buyFeePct: (d.buyFeePct ?? 0.0015).toFixed(6),
        sellFeePct: (d.sellFeePct ?? 0.0025).toFixed(6),
        isSyariah: d.onlySyariah,
      })
      .returning();

    let insertedTxCount = 0;
    for (const tx of simulation.transactions) {
      const assetId = tx.symbol ? (assetIdBySymbol.get(tx.symbol) ?? null) : null;
      if (tx.symbol && !assetId) continue;
      const txDateObj = new Date(tx.txDate);
      const gross = tx.txType === 'DEPOSIT' ? tx.price * tx.units : tx.units * tx.price;
      const net =
        tx.txType === 'BUY'
          ? gross + tx.feeAmount + tx.taxAmount
          : tx.txType === 'SELL' || tx.txType === 'DEPOSIT' || tx.txType === 'DIVIDEND'
            ? gross - tx.feeAmount - tx.taxAmount
            : gross;

      const [insertedTx] = await db
        .insert(transactions)
        .values({
          userId,
          portfolioId: createdPort.id,
          accountId: createdAcc.id,
          assetId,
          txType: tx.txType,
          txDate: txDateObj,
          units: String(tx.units),
          price: tx.price.toFixed(4),
          grossAmount: gross.toFixed(4),
          feeAmount: tx.feeAmount.toFixed(4),
          taxAmount: tx.taxAmount.toFixed(4),
          netAmount: net.toFixed(4),
          notes: tx.notes ?? null,
        })
        .returning();

      insertedTxCount++;

      if (tx.txType === 'DEPOSIT' || tx.txType === 'DIVIDEND') {
        await db.insert(cashMovements).values({
          portfolioId: createdPort.id,
          accountId: createdAcc.id,
          transactionId: insertedTx.id,
          movementType: 'CREDIT',
          amount: net.toFixed(4),
          movementDate: txDateObj,
          description: tx.notes ?? `${tx.txType} simulasi multi-industri`,
        });
      }
    }

    // Save target weights across all active holdings
    const activeHoldings = simulation.holdings.filter((h) => h.units > 0);
    for (const h of activeHoldings) {
      const assetId = assetIdBySymbol.get(h.symbol);
      if (!assetId) continue;
      await db
        .insert(portfolioTargets)
        .values({
          portfolioId: createdPort.id,
          assetId,
          targetWeightPct: h.targetWeightPct.toFixed(4),
        })
        .onConflictDoNothing();
    }

    // Optional starter investment theses across top sector holdings
    if (d.seedTheses && activeHoldings.length > 0) {
      const topHoldings = [...activeHoldings]
        .sort((a, b) => b.marketValue - a.marketValue)
        .slice(0, 3);
      for (const h of topHoldings) {
        const assetId = assetIdBySymbol.get(h.symbol);
        if (!assetId) continue;
        await db.insert(investmentTheses).values({
          userId,
          assetId,
          portfolioId: createdPort.id,
          title: `Tesis Inti ${h.symbol} (${h.industryName}) — ${finalName.slice(0, 35)}`,
          conviction: h.actualWeightPct >= 10 ? 'HIGH' : 'MEDIUM',
          horizon: '1-3 Tahun',
          targetPrice: Math.round(h.marketPrice * 1.18).toFixed(4),
          entryRationale: `Eksposur strategis sektor ${h.sectorName} (${h.industryName}) dengan bobot target ${h.targetWeightPct.toFixed(1)}% dan ROE ${h.roePct !== null ? `${h.roePct.toFixed(1)}%` : 'solid'}.`,
          exitRationale: `Rebalance atau kurangi bobot jika valuasi PBV melampaui rata-rata historis atau bobot drift > +4%.`,
          riskFactors: `Sensitivitas suku bunga, rotasi arus modal asing, dan dinamika industri ${h.industryName}.`,
          catalysts: `Pertumbuhan laba kuartalan, pembagian dividen tunai, dan ekspansi margin industri.`,
        });
      }
    }

    // Optional watchlist & alert rules
    if (d.seedWatchlist && activeHoldings.length > 0) {
      const [wl] = await db
        .insert(watchlists)
        .values({
          userId,
          name: `Pantauan ${finalName.slice(0, 42)}`,
          description: `Daftar pantauan lintas ${simulation.summary.activeIndustriesCount} industri BEI dari simulasi.`,
        })
        .returning();

      for (const h of activeHoldings.slice(0, 10)) {
        const assetId = assetIdBySymbol.get(h.symbol);
        if (!assetId) continue;
        await db
          .insert(watchlistItems)
          .values({
            watchlistId: wl.id,
            assetId,
            targetBuyPrice: Math.round(h.marketPrice * 0.92).toFixed(4),
            targetSellPrice: Math.round(h.marketPrice * 1.18).toFixed(4),
            note: `${h.sectorName} · ${h.industryName}`,
          })
          .onConflictDoNothing();
      }
    }

    if (d.seedAlerts && activeHoldings.length > 0) {
      for (const h of activeHoldings.slice(0, 3)) {
        const assetId = assetIdBySymbol.get(h.symbol);
        if (!assetId) continue;
        await db.insert(portfolioAlertRules).values({
          userId,
          portfolioId: createdPort.id,
          assetId,
          direction: 'DROP_BELOW',
          metric: 'PNL_PCT',
          thresholdValue: '-12.0000',
          cooldownMinutes: 180,
          isActive: true,
          note: `Batas stop-evaluasi ${h.symbol} (${h.industryName})`,
        });
      }
    }

    try {
      await db.insert(auditLogs).values({
        userId,
        action: 'APPLY_MULTI_INDUSTRY_SIMULATION',
        entityType: 'portfolio',
        entityId: createdPort.id,
        metadata: {
          presetId: d.presetId,
          sectorsCount: simulation.summary.activeSectorsCount,
          industriesCount: simulation.summary.activeIndustriesCount,
          holdingsCount: activeHoldings.length,
          transactionCount: insertedTxCount,
        },
      });
    } catch {
      // non-fatal audit failure
    }

    res.status(201).json({
      portfolioId: createdPort.id,
      portfolioName: createdPort.name,
      transactionCount: insertedTxCount,
      holdingsCount: activeHoldings.length,
      industriesCount: simulation.summary.activeIndustriesCount,
      sectorsCount: simulation.summary.activeSectorsCount,
      totalValue: simulation.summary.totalValue,
    });
  } catch (error) {
    console.error('Error in POST /api/portfolio-simulation/apply:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menerapkan portofolio dummy multi-industri ke workspace.' });
  }
});
