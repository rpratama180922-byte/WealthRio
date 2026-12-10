import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  analystReportVersions,
  assets,
  auditLogs,
  businessModelAssessments,
  catalystRecords,
  investmentTheses,
  researchDebates,
  researchVersions,
  researchWorkspaces,
  sectors,
  segmentAnalysis,
  thesisEvidence,
  thesisRisks,
  valuationModelRuns,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureMarketMasterSeeded, getLatestPricesMap } from '../../services/marketData/syncService.ts';
import {
  buildAnalystReportOutputs,
  runBullBearAdjudicatorDebate,
  runUnifiedValuationOrchestrator,
} from '../../lib/researchWorkbench/valuationAndDebateEngine.ts';
import {
  buildVersionDiff,
  executeCoordinatedResearchWorkflow,
  getFullResearchWorkspacePayload,
  handoffResearchToDecisionHub,
  loadGovernedCompanyInputs,
  shaHash,
} from '../services/researchWorkbench/workbenchService.ts';

export const researchWorkbenchRouter = Router();

// All Research Workbench routes enforce authentication & user workspace isolation
researchWorkbenchRouter.use(requireAuth);

// 1. Submodule 01 — Research Overview (all covered BEI issuers + user research statuses)
researchWorkbenchRouter.get('/overview', async (req: AuthRequest, res) => {
  try {
    await ensureMarketMasterSeeded();
    const userId = req.dbUser!.id;
    const [{ prices, latestDate }, assetRows, sectorRows, wsRows, evRows, catRows, riskRows] = await Promise.all([
      getLatestPricesMap(),
      db.select().from(assets).orderBy(asc(assets.symbol)),
      db.select().from(sectors),
      db.select().from(researchWorkspaces).where(eq(researchWorkspaces.userId, userId)).orderBy(desc(researchWorkspaces.updatedAt)),
      db.select().from(thesisEvidence).where(eq(thesisEvidence.userId, userId)),
      db.select().from(catalystRecords).where(eq(catalystRecords.userId, userId)),
      db.select().from(thesisRisks).where(eq(thesisRisks.userId, userId)),
    ]);

    const secMap = new Map(sectorRows.map((s) => [s.id, s.nameId]));
    const wsBySym = new Map(wsRows.map((w) => [w.symbol, w]));

    const coverageUniverse = assetRows.map((a) => {
      const p = prices[a.symbol];
      const close = p?.close ?? 0;
      const prev = p?.prevClose ?? close;
      const changePct = prev > 0 ? Number((((close - prev) / prev) * 100).toFixed(2)) : 0;
      const ws = wsBySym.get(a.symbol);
      const targetPrice = ws?.targetPrice ? Number(ws.targetPrice) : null;
      const impliedUpsidePct =
        targetPrice !== null && close > 0 ? Number((((targetPrice - close) / close) * 100).toFixed(2)) : null;

      return {
        symbol: a.symbol,
        companyName: a.name,
        sectorName: a.sectorId ? secMap.get(a.sectorId) ?? 'Lainnya' : 'Lainnya',
        board: a.board,
        lastPrice: close,
        changePct,
        priceDate: p?.priceDate ?? latestDate,
        workspaceId: ws?.id ?? null,
        researchStatus: ws?.researchStatus ?? 'NOT_STARTED',
        conviction: ws?.conviction ?? '—',
        rating: ws?.rating ?? 'UNRATED',
        targetPrice,
        impliedUpsidePct,
        activeVersion: ws?.activeVersion ?? 0,
        dataQualityStatus: ws?.dataQualityStatus ?? 'VALID',
        evidenceCount: evRows.filter((e) => e.symbol === a.symbol).length,
        upcomingCatalysts: catRows.filter((c) => c.symbol === a.symbol && c.status === 'UPCOMING').length,
        activeRisks: riskRows.filter((r) => r.symbol === a.symbol && r.status === 'ACTIVE').length,
        lastRunAt: ws?.lastRunAt ?? null,
      };
    });

    res.json({
      asOfDate: latestDate,
      summary: {
        totalUniverse: coverageUniverse.length,
        activeWorkspaces: wsRows.length,
        approvedCount: wsRows.filter((w) => w.researchStatus === 'APPROVED').length,
        inReviewCount: wsRows.filter((w) => w.researchStatus === 'UNDER_REVIEW').length,
        totalVerifiedEvidence: evRows.filter((e) => e.verificationStatus === 'VERIFIED').length,
        upcomingCatalystsCount: catRows.filter((c) => c.status === 'UPCOMING').length,
      },
      coverageUniverse,
      activeWorkspacesList: wsRows,
    });
  } catch (error) {
    console.error('Error in GET /api/v1/research-workbench/overview:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat ringkasan Research Workbench.' });
  }
});

// 2. Submodules 02..20 — Load full company research workspace
researchWorkbenchRouter.get('/workspace/:symbol', async (req: AuthRequest, res) => {
  try {
    const asOfDate = typeof req.query.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.asOfDate)
      ? req.query.asOfDate
      : undefined;
    const payload = await getFullResearchWorkspacePayload({
      userId: req.dbUser!.id,
      symbol: req.params.symbol,
      asOfDate,
    });
    res.json(payload);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal memuat workspace riset.';
    if (msg.startsWith('ASSET_NOT_FOUND:')) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${msg.split(':')[1]} tidak ditemukan.` });
    }
    console.error('Error in GET /api/v1/research-workbench/workspace/:symbol:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memuat workspace riset emiten.' });
  }
});

// 3. Coordinated 12-Step Pipeline execution
const runWorkflowSchema = z.object({
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  customWeights: z.record(z.string(), z.number().min(0).max(100)).optional(),
});

researchWorkbenchRouter.post('/workspace/:symbol/run-workflow', async (req: AuthRequest, res) => {
  try {
    const parsed = runWorkflowSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter workflow tidak valid.' });
    }
    const result = await executeCoordinatedResearchWorkflow({
      userId: req.dbUser!.id,
      symbol: req.params.symbol,
      asOfDate: parsed.data.asOfDate,
      customWeights: parsed.data.customWeights,
    });
    const payload = await getFullResearchWorkspacePayload({
      userId: req.dbUser!.id,
      symbol: req.params.symbol,
      asOfDate: parsed.data.asOfDate,
    });
    res.status(201).json({
      snapshotCode: result.snapshotCode,
      workflowSteps: result.workflowSteps,
      workspacePayload: payload,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menjalankan pipeline riset.';
    if (msg.startsWith('ASSET_NOT_FOUND:')) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Emiten ${msg.split(':')[1]} tidak ditemukan.` });
    }
    console.error('Error in POST /workspace/:symbol/run-workflow:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal mengeksekusi pipeline riset terkoordinasi.' });
  }
});

// 4. Business Model Update (Submodule 04)
const businessModelSchema = z.object({
  productsServices: z.array(z.string().trim().min(1).max(200)).min(1),
  revenueModel: z.string().trim().min(5).max(1000),
  costStructure: z.string().trim().min(5).max(1000),
  customerSegments: z.array(z.string().trim().min(1).max(200)).default([]),
  distributionChannels: z.array(z.string().trim().min(1).max(200)).default([]),
  supplierDependencies: z.string().trim().min(3).max(800),
  competitivePositioning: z.string().trim().min(3).max(1000),
  businessCycle: z.enum(['DEFENSIVE_STABLE', 'SECULAR_GROWTH', 'CYCLICAL_RATE_SENSITIVE', 'COMMODITY_CYCLICAL']).default('SECULAR_GROWTH'),
  revenueConcentrationNote: z.string().trim().min(3).max(800),
  narrativeSummary: z.string().trim().min(10).max(2500),
  evidenceCategory: z.enum(['VERIFIED_FACT', 'CALCULATED_METRIC', 'ANALYST_ASSUMPTION', 'AI_INTERPRETATION']).default('ANALYST_ASSUMPTION'),
});

researchWorkbenchRouter.put('/workspace/:symbol/business-model', async (req: AuthRequest, res) => {
  try {
    const parsed = businessModelSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Input model bisnis tidak valid.' });
    }
    const sym = req.params.symbol.trim().toUpperCase();
    const userId = req.dbUser!.id;
    const [ws] = await db.select().from(researchWorkspaces).where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym))).limit(1);
    if (!ws) return res.status(404).json({ error: 'NOT_FOUND', message: 'Workspace riset belum diinisialisasi.' });

    const d = parsed.data;
    const [saved] = await db
      .insert(businessModelAssessments)
      .values({
        workspaceId: ws.id,
        userId,
        symbol: sym,
        productsServicesJson: d.productsServices,
        revenueModel: d.revenueModel,
        costStructure: d.costStructure,
        customerSegmentsJson: d.customerSegments,
        geographicExposureJson: [],
        distributionChannelsJson: d.distributionChannels,
        supplierDependencies: d.supplierDependencies,
        competitivePositioning: d.competitivePositioning,
        businessCycle: d.businessCycle,
        revenueConcentrationNote: d.revenueConcentrationNote,
        narrativeSummary: d.narrativeSummary,
        evidenceCategory: d.evidenceCategory,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [businessModelAssessments.workspaceId],
        set: {
          productsServicesJson: d.productsServices,
          revenueModel: d.revenueModel,
          costStructure: d.costStructure,
          customerSegmentsJson: d.customerSegments,
          distributionChannelsJson: d.distributionChannels,
          supplierDependencies: d.supplierDependencies,
          competitivePositioning: d.competitivePositioning,
          businessCycle: d.businessCycle,
          revenueConcentrationNote: d.revenueConcentrationNote,
          narrativeSummary: d.narrativeSummary,
          evidenceCategory: d.evidenceCategory,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ businessModel: saved });
  } catch (error) {
    console.error('Error in PUT /workspace/:symbol/business-model:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan analisis model bisnis.' });
  }
});

// 5. Segment & Geographic Revenue Analysis (Submodule 05)
const segmentSchema = z.object({
  segmentType: z.enum(['BUSINESS', 'GEOGRAPHIC']).default('BUSINESS'),
  segmentName: z.string().trim().min(2).max(120),
  fiscalYear: z.number().int().min(2015).max(2035).default(2025),
  revenueAmount: z.number().nonnegative().nullable().optional(),
  revenueSharePct: z.number().min(0).max(100),
  yoyGrowthPct: z.number().min(-99).max(500).nullable().optional(),
  operatingMarginPct: z.number().min(-100).max(100).nullable().optional(),
  capitalAllocationAmount: z.number().nonnegative().nullable().optional(),
  forecastGrowthPct: z.number().min(-50).max(200).nullable().optional(),
  sourceRef: z.string().trim().min(2).max(120).default('IDX_ANNUAL_REPORT'),
  dataStatus: z.enum(['REPORTED', 'ANALYST_ESTIMATE', 'MISSING']).default('REPORTED'),
});

researchWorkbenchRouter.post('/workspace/:symbol/segments', async (req: AuthRequest, res) => {
  try {
    const parsed = segmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Data segmen tidak valid.' });
    }
    const sym = req.params.symbol.trim().toUpperCase();
    const userId = req.dbUser!.id;
    const [ws] = await db.select().from(researchWorkspaces).where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym))).limit(1);
    if (!ws) return res.status(404).json({ error: 'NOT_FOUND', message: 'Workspace riset belum diinisialisasi.' });

    const d = parsed.data;
    const [created] = await db
      .insert(segmentAnalysis)
      .values({
        workspaceId: ws.id,
        userId,
        symbol: sym,
        segmentType: d.segmentType,
        segmentName: d.segmentName,
        fiscalYear: d.fiscalYear,
        revenueAmount: d.revenueAmount !== undefined && d.revenueAmount !== null ? d.revenueAmount.toFixed(2) : null,
        revenueSharePct: d.revenueSharePct.toFixed(2),
        yoyGrowthPct: d.yoyGrowthPct !== undefined && d.yoyGrowthPct !== null ? d.yoyGrowthPct.toFixed(2) : null,
        operatingMarginPct: d.operatingMarginPct !== undefined && d.operatingMarginPct !== null ? d.operatingMarginPct.toFixed(2) : null,
        capitalAllocationAmount: d.capitalAllocationAmount !== undefined && d.capitalAllocationAmount !== null ? d.capitalAllocationAmount.toFixed(2) : null,
        forecastGrowthPct: d.forecastGrowthPct !== undefined && d.forecastGrowthPct !== null ? d.forecastGrowthPct.toFixed(2) : null,
        sourceRef: d.sourceRef,
        dataStatus: d.dataStatus,
      })
      .returning();

    res.status(201).json({ segment: created });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/segments:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menambahkan segmen pendapatan.' });
  }
});

// 6. Configurable Fundamental Quality Score (Submodule 10)
const scoreWeightsSchema = z.object({
  weights: z.object({
    profitability: z.number().min(0).max(100),
    growth: z.number().min(0).max(100),
    balanceSheet: z.number().min(0).max(100),
    cashFlow: z.number().min(0).max(100),
    earningsQuality: z.number().min(0).max(100),
    capitalEfficiency: z.number().min(0).max(100),
    competitiveStrength: z.number().min(0).max(100),
    governance: z.number().min(0).max(100),
  }),
});

researchWorkbenchRouter.post('/workspace/:symbol/fundamental-score', async (req: AuthRequest, res) => {
  try {
    const parsed = scoreWeightsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Bobot skor fundamental tidak valid.' });
    }
    const result = await executeCoordinatedResearchWorkflow({
      userId: req.dbUser!.id,
      symbol: req.params.symbol,
      customWeights: parsed.data.weights,
    });
    const payload = await getFullResearchWorkspacePayload({
      userId: req.dbUser!.id,
      symbol: req.params.symbol,
    });
    res.json({ scorecard: payload.scorecard, snapshotCode: result.snapshotCode });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/fundamental-score:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menghitung ulang Fundamental Quality Scorecard.' });
  }
});

// 7. Reproducible Valuation Run (Submodules 11, 12, 13)
const valuationRunSchema = z.object({
  revenueGrowth5yPct: z.number().min(-20).max(50).default(9),
  ebitMarginPct: z.number().min(1).max(75).default(24),
  terminalGrowthPct: z.number().min(0).max(8).default(4),
  waccOverridePct: z.number().min(5).max(25).nullable().optional(),
  riskFreeRatePct: z.number().min(2).max(15).default(6.85),
  equityRiskPremiumPct: z.number().min(2).max(15).default(5.8),
  beta: z.number().min(0.2).max(3).default(1.0),
  costOfDebtPct: z.number().min(2).max(20).default(7.5),
  taxRatePct: z.number().min(0).max(40).default(22),
  dividendGrowthPct: z.number().min(0).max(15).default(5.5),
  twoStageHighGrowthPct: z.number().min(0).max(35).default(10.5),
  twoStageYears: z.number().int().min(1).max(10).default(5),
  targetPeMultiple: z.number().positive().max(100).nullable().optional(),
  targetPbvMultiple: z.number().positive().max(30).nullable().optional(),
  targetEvEbitdaMultiple: z.number().positive().max(60).nullable().optional(),
  distressProbPct: z.number().min(0).max(50).default(3),
});

researchWorkbenchRouter.post('/workspace/:symbol/valuation/run', async (req: AuthRequest, res) => {
  try {
    const parsed = valuationRunSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Asumsi valuasi tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const sym = req.params.symbol.trim().toUpperCase();
    const [ws] = await db.select().from(researchWorkspaces).where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym))).limit(1);
    if (!ws) return res.status(404).json({ error: 'NOT_FOUND', message: 'Workspace riset belum ditemukan.' });

    const ctx = await loadGovernedCompanyInputs(sym);
    const valuation = runUnifiedValuationOrchestrator({
      symbol: sym,
      companyName: ctx.asset.name,
      sectorName: ctx.sectorName,
      currentPrice: ctx.currentPrice,
      sharesOutstanding: ctx.sharesOutstanding,
      asOfDate: ctx.lastUpdatedDate,
      sourceProvider: ctx.sourceProvider,
      statements: ctx.statements,
      ratiosHistory: ctx.ratiosHistory,
      latestDps: ctx.dividendsList[0] ? Number(ctx.dividendsList[0].dps) : null,
      peerMetrics: ctx.peerMetrics,
      assumptions: parsed.data,
    });

    const runCode = `VAL_${sym}_${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}`;
    const [savedRun] = await db
      .insert(valuationModelRuns)
      .values({
        workspaceId: ws.id,
        userId,
        symbol: sym,
        runCode,
        modelFamily: 'MULTI_MODEL_SUITE',
        assumptionsJson: valuation.assumptionsUsed as unknown as Record<string, unknown>,
        footballFieldJson: valuation.footballField as unknown as Array<Record<string, unknown>>,
        modelsOutputJson: {
          dcf: valuation.dcf,
          bullDcfFairValue: valuation.bullDcfFairValue,
          bearDcfFairValue: valuation.bearDcfFairValue,
          ddm: valuation.ddm,
          twoStageDdm: valuation.twoStageDdm,
          apv: valuation.apv,
          reverseDcf: valuation.reverseDcf,
          residualIncome: valuation.residualIncome,
          ownerEarnings: valuation.ownerEarnings,
          grahamFloor: valuation.grahamFloor,
          relativeValuation: valuation.relativeValuation,
          capmWacc: valuation.capmWacc,
          threeStatementSummary: valuation.threeStatementSummary,
        },
        sensitivityMatrixJson: valuation.sensitivityGrid as unknown as Record<string, unknown>,
        weightedFairValue: valuation.weightedCompositeFairValue !== null ? valuation.weightedCompositeFairValue.toFixed(4) : null,
        upsidePct: valuation.weightedUpsidePct !== null ? valuation.weightedUpsidePct.toFixed(2) : null,
        dataSourceMetaJson: valuation.provenance as unknown as Record<string, unknown>,
        createdBy: userId,
      })
      .returning();

    await db
      .update(researchWorkspaces)
      .set({
        rating: valuation.impliedRating,
        targetPrice: valuation.weightedCompositeFairValue !== null ? valuation.weightedCompositeFairValue.toFixed(4) : ws.targetPrice,
        updatedAt: new Date(),
      })
      .where(eq(researchWorkspaces.id, ws.id));

    res.status(201).json({ run: savedRun, valuation });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/valuation/run:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan model valuasi.' });
  }
});

// 8. Investment Thesis Builder (Submodule 14)
const thesisUpdateSchema = z.object({
  title: z.string().trim().min(4).max(180),
  conviction: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  rating: z.enum(['STRONG_BUY', 'BUY', 'HOLD', 'UNDERPERFORM', 'SELL']),
  horizon: z.string().trim().min(2).max(60).default('1-3 Tahun'),
  targetPrice: z.number().positive(),
  entryRationale: z.string().trim().min(10).max(3000),
  exitRationale: z.string().trim().min(5).max(1500),
  riskFactors: z.string().trim().min(5).max(1500),
  catalysts: z.string().trim().min(3).max(1500).optional(),
  status: z.enum(['ACTIVE', 'CLOSED', 'WATCHING']).default('ACTIVE'),
});

researchWorkbenchRouter.put('/workspace/:symbol/thesis', async (req: AuthRequest, res) => {
  try {
    const parsed = thesisUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Tesis investasi tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const sym = req.params.symbol.trim().toUpperCase();
    const [ws] = await db.select().from(researchWorkspaces).where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym))).limit(1);
    if (!ws) return res.status(404).json({ error: 'NOT_FOUND', message: 'Workspace riset belum ditemukan.' });

    const existing = ws.assetId
      ? await db.select().from(investmentTheses).where(and(eq(investmentTheses.userId, userId), eq(investmentTheses.assetId, ws.assetId))).limit(1)
      : [];

    const d = parsed.data;
    let savedThesis;
    if (existing[0]) {
      const [upd] = await db
        .update(investmentTheses)
        .set({
          title: d.title,
          conviction: d.conviction,
          horizon: d.horizon,
          targetPrice: d.targetPrice.toFixed(4),
          entryRationale: d.entryRationale,
          exitRationale: d.exitRationale,
          riskFactors: d.riskFactors,
          catalysts: d.catalysts ?? existing[0].catalysts,
          status: d.status,
          updatedAt: new Date(),
        })
        .where(eq(investmentTheses.id, existing[0].id))
        .returning();
      savedThesis = upd;
    } else {
      const [ins] = await db
        .insert(investmentTheses)
        .values({
          userId,
          assetId: ws.assetId,
          title: d.title,
          conviction: d.conviction,
          horizon: d.horizon,
          targetPrice: d.targetPrice.toFixed(4),
          entryRationale: d.entryRationale,
          exitRationale: d.exitRationale,
          riskFactors: d.riskFactors,
          catalysts: d.catalysts ?? null,
          status: d.status,
        })
        .returning();
      savedThesis = ins;
    }

    await db
      .update(researchWorkspaces)
      .set({
        conviction: d.conviction,
        rating: d.rating,
        targetPrice: d.targetPrice.toFixed(4),
        updatedAt: new Date(),
      })
      .where(eq(researchWorkspaces.id, ws.id));

    res.json({ thesis: savedThesis });
  } catch (error) {
    console.error('Error in PUT /workspace/:symbol/thesis:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memperbarui tesis investasi.' });
  }
});

// 9. Bull/Bear + Independent Adjudicator Debate (Submodule 15)
researchWorkbenchRouter.post('/workspace/:symbol/debate/run', async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const payload = await getFullResearchWorkspacePayload({ userId, symbol: req.params.symbol });
    const debate = runBullBearAdjudicatorDebate({
      symbol: payload.companyHeader.symbol,
      companyName: payload.companyHeader.companyName,
      scorecard: payload.scorecard,
      valuation: payload.valuation,
      evidenceList: payload.evidence.map((e) => ({
        claim: e.claim,
        evidenceCategory: e.evidenceCategory,
        verificationStatus: e.verificationStatus,
      })),
      risks: payload.risks.map((r) => ({ riskTitle: r.riskTitle, impact: r.impact, probability: r.probability })),
      catalysts: payload.catalysts.map((c) => ({ title: c.title, direction: c.direction })),
      macroRegimeLabel: payload.macroRegime.regimeLabel,
      analystThesisBull: typeof req.body?.analystBullNote === 'string' ? req.body.analystBullNote : payload.thesis?.entryRationale ?? null,
      analystThesisBear: typeof req.body?.analystBearNote === 'string' ? req.body.analystBearNote : payload.thesis?.riskFactors ?? null,
    });

    const [saved] = await db
      .insert(researchDebates)
      .values({
        workspaceId: payload.workspace.id,
        userId,
        symbol: payload.companyHeader.symbol,
        bullCaseJson: debate.bullCase as unknown as Record<string, unknown>,
        bearCaseJson: debate.bearCase as unknown as Record<string, unknown>,
        adjudicatorVerdictJson: debate.adjudicatorVerdict as unknown as Record<string, unknown>,
        unsupportedClaimsJson: debate.unsupportedClaims,
        unresolvedDisagreementsJson: debate.unresolvedDisagreements,
        invalidationTriggersJson: debate.invalidationTriggers,
        consensusConviction: debate.adjudicatorVerdict.consensusConviction,
      })
      .returning();

    res.status(201).json({ debateRecord: saved, debate });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/debate/run:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menjalankan sesi Bull/Bear Adjudicator.' });
  }
});

// 10. Research Evidence Manager (Submodule 16)
const evidenceCreateSchema = z.object({
  claim: z.string().trim().min(5).max(1000),
  source: z.string().trim().min(2).max(200),
  publicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dataPeriod: z.string().trim().min(2).max(60),
  referencePage: z.string().trim().max(60).default('—'),
  evidenceCategory: z.enum(['VERIFIED_FACT', 'CALCULATED_METRIC', 'ANALYST_ASSUMPTION', 'AI_INTERPRETATION']).default('VERIFIED_FACT'),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('HIGH'),
  verificationStatus: z.enum(['VERIFIED', 'PENDING', 'DISPUTED', 'STALE']).default('VERIFIED'),
  linkedSectionKey: z.string().trim().max(40).default('thesis'),
  notes: z.string().max(600).optional(),
});

researchWorkbenchRouter.post('/workspace/:symbol/evidence', async (req: AuthRequest, res) => {
  try {
    const parsed = evidenceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Bukti riset tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const sym = req.params.symbol.trim().toUpperCase();
    const [ws] = await db.select().from(researchWorkspaces).where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym))).limit(1);
    if (!ws) return res.status(404).json({ error: 'NOT_FOUND', message: 'Workspace riset belum ditemukan.' });

    const d = parsed.data;
    const [created] = await db
      .insert(thesisEvidence)
      .values({
        workspaceId: ws.id,
        userId,
        symbol: sym,
        claim: d.claim,
        source: d.source,
        publicationDate: d.publicationDate,
        dataPeriod: d.dataPeriod,
        referencePage: d.referencePage,
        evidenceCategory: d.evidenceCategory,
        confidence: d.confidence,
        verificationStatus: d.verificationStatus,
        linkedSectionKey: d.linkedSectionKey,
        notes: d.notes ?? null,
      })
      .returning();

    res.status(201).json({ evidence: created });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/evidence:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan bukti riset.' });
  }
});

const evidencePatchSchema = z.object({
  verificationStatus: z.enum(['VERIFIED', 'PENDING', 'DISPUTED', 'STALE']),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
});

researchWorkbenchRouter.patch('/workspace/:symbol/evidence/:id', async (req: AuthRequest, res) => {
  try {
    const parsed = evidencePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Status verifikasi bukti tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const [updated] = await db
      .update(thesisEvidence)
      .set({
        verificationStatus: parsed.data.verificationStatus,
        ...(parsed.data.confidence ? { confidence: parsed.data.confidence } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(thesisEvidence.id, req.params.id), eq(thesisEvidence.userId, userId)))
      .returning();

    if (!updated) return res.status(404).json({ error: 'NOT_FOUND', message: 'Item bukti tidak ditemukan.' });
    res.json({ evidence: updated });
  } catch (error) {
    console.error('Error in PATCH /workspace/:symbol/evidence/:id:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal memperbarui status bukti.' });
  }
});

// 11. Catalysts & Risks Monitor (Submodule 17)
const catalystOrRiskSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('CATALYST'),
    title: z.string().trim().min(3).max(200),
    catalystType: z.enum(['EARNINGS', 'REGULATORY', 'CAPEX_EXPANSION', 'CORPORATE_ACTION', 'MACRO', 'PRODUCT_LAUNCH']).default('EARNINGS'),
    expectedWindow: z.string().trim().min(2).max(80),
    direction: z.enum(['POSITIVE', 'NEGATIVE', 'BINARY']).default('POSITIVE'),
    probabilityPct: z.number().int().min(1).max(100).default(65),
    expectedImpactSummary: z.string().trim().min(5).max(500),
    sourceRef: z.string().trim().max(120).default('IDX_DISCLOSURE'),
  }),
  z.object({
    kind: z.literal('RISK'),
    riskTitle: z.string().trim().min(3).max(200),
    riskCategory: z.enum(['MACRO', 'COMPETITIVE', 'REGULATORY', 'EXECUTION', 'BALANCE_SHEET', 'ACCOUNTING', 'VALUATION']).default('COMPETITIVE'),
    probability: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('MEDIUM'),
    impact: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('HIGH'),
    earlyWarningIndicator: z.string().trim().min(3).max(400),
    mitigationPlan: z.string().trim().min(3).max(400),
  }),
]);

researchWorkbenchRouter.post('/workspace/:symbol/catalysts-risks', async (req: AuthRequest, res) => {
  try {
    const parsed = catalystOrRiskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Input katalis/risiko tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const sym = req.params.symbol.trim().toUpperCase();
    const [ws] = await db.select().from(researchWorkspaces).where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym))).limit(1);
    if (!ws) return res.status(404).json({ error: 'NOT_FOUND', message: 'Workspace riset belum ditemukan.' });

    const d = parsed.data;
    if (d.kind === 'CATALYST') {
      const [created] = await db
        .insert(catalystRecords)
        .values({
          workspaceId: ws.id,
          userId,
          symbol: sym,
          title: d.title,
          catalystType: d.catalystType,
          expectedWindow: d.expectedWindow,
          direction: d.direction,
          probabilityPct: d.probabilityPct,
          expectedImpactSummary: d.expectedImpactSummary,
          status: 'UPCOMING',
          sourceRef: d.sourceRef,
        })
        .returning();
      return res.status(201).json({ catalyst: created });
    }

    const [createdRisk] = await db
      .insert(thesisRisks)
      .values({
        workspaceId: ws.id,
        userId,
        symbol: sym,
        riskTitle: d.riskTitle,
        riskCategory: d.riskCategory,
        probability: d.probability,
        impact: d.impact,
        earlyWarningIndicator: d.earlyWarningIndicator,
        mitigationPlan: d.mitigationPlan,
        status: 'ACTIVE',
      })
      .returning();
    res.status(201).json({ risk: createdRisk });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/catalysts-risks:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan katalis atau risiko.' });
  }
});

// 12. Immutable Research Version Control (Submodule 18)
const createVersionSchema = z.object({
  versionTag: z.string().trim().min(2).max(40).optional(),
  researchStatus: z.enum(['IN_PROGRESS', 'UNDER_REVIEW', 'APPROVED', 'ARCHIVED']).default('UNDER_REVIEW'),
  approveImmediately: z.boolean().default(false),
});

researchWorkbenchRouter.post('/workspace/:symbol/versions', async (req: AuthRequest, res) => {
  try {
    const parsed = createVersionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter versi riset tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const payload = await getFullResearchWorkspacePayload({ userId, symbol: req.params.symbol });
    const prevVersions = payload.versions;
    const nextNum = (prevVersions[0]?.versionNumber ?? 0) + 1;
    const versionTag = parsed.data.versionTag || `v${nextNum}.0-${payload.companyHeader.lastFinancialUpdate}`;
    const thesisSummary = payload.thesis?.entryRationale || payload.businessModel.narrativeSummary;
    const currentFv = payload.valuation.weightedCompositeFairValue;

    const prevSnap = prevVersions[0]?.fullSnapshotJson ?? null;
    const diff = buildVersionDiff(
      prevSnap,
      payload.valuation.assumptionsUsed as unknown as Record<string, unknown>,
      currentFv,
      thesisSummary
    );

    const fullSnapshotJson = {
      capturedAt: new Date().toISOString(),
      symbol: payload.companyHeader.symbol,
      rating: payload.companyHeader.rating,
      conviction: payload.companyHeader.conviction,
      lastPrice: payload.companyHeader.lastPrice,
      weightedFairValue: currentFv,
      totalFundamentalScore: payload.scorecard.totalScore,
      assumptions: payload.valuation.assumptionsUsed,
      thesisSummary,
      evidenceCount: payload.evidence.length,
      verifiedEvidenceCount: payload.evidence.filter((e) => e.verificationStatus === 'VERIFIED').length,
      risksCount: payload.risks.length,
      catalystsCount: payload.catalysts.length,
    };

    const snapshotHash = shaHash(fullSnapshotJson);
    const approvalStatus = parsed.data.approveImmediately ? 'APPROVED' : parsed.data.researchStatus === 'APPROVED' ? 'APPROVED' : 'UNDER_REVIEW';

    const [createdVer] = await db
      .insert(researchVersions)
      .values({
        workspaceId: payload.workspace.id,
        userId,
        symbol: payload.companyHeader.symbol,
        versionNumber: nextNum,
        versionTag,
        researchStatus: parsed.data.approveImmediately ? 'APPROVED' : parsed.data.researchStatus,
        snapshotHash,
        thesisSummary,
        valuationFairValue: currentFv !== null ? currentFv.toFixed(4) : null,
        assumptionsDiffJson: diff.assumptionsDiff,
        valuationChangeJson: diff.valuationChange,
        thesisChangeJson: diff.thesisChange,
        fullSnapshotJson,
        approvalStatus,
        approvedBy: approvalStatus === 'APPROVED' ? userId : null,
        approvedAt: approvalStatus === 'APPROVED' ? new Date() : null,
        createdBy: userId,
      })
      .returning();

    await db
      .update(researchWorkspaces)
      .set({
        activeVersion: nextNum,
        researchStatus: approvalStatus === 'APPROVED' ? 'APPROVED' : parsed.data.researchStatus,
        updatedAt: new Date(),
      })
      .where(eq(researchWorkspaces.id, payload.workspace.id));

    await db.insert(auditLogs).values({
      userId,
      action: 'RESEARCH_VERSION_SNAPSHOT_CREATED',
      entityType: 'research_versions',
      entityId: createdVer.id,
      metadata: { symbol: payload.companyHeader.symbol, versionNumber: nextNum, approvalStatus, snapshotHash },
    });

    res.status(201).json({ version: createdVer, diff });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/versions:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan snapshot versi riset.' });
  }
});

researchWorkbenchRouter.patch('/workspace/:symbol/versions/:versionId/approve', async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const sym = req.params.symbol.trim().toUpperCase();
    const [ver] = await db
      .select()
      .from(researchVersions)
      .where(and(eq(researchVersions.id, req.params.versionId), eq(researchVersions.userId, userId)))
      .limit(1);
    if (!ver) return res.status(404).json({ error: 'NOT_FOUND', message: 'Versi riset tidak ditemukan.' });

    const [updated] = await db
      .update(researchVersions)
      .set({
        approvalStatus: 'APPROVED',
        researchStatus: 'APPROVED',
        approvedBy: userId,
        approvedAt: new Date(),
      })
      .where(eq(researchVersions.id, ver.id))
      .returning();

    await db
      .update(researchWorkspaces)
      .set({ researchStatus: 'APPROVED', updatedAt: new Date() })
      .where(and(eq(researchWorkspaces.userId, userId), eq(researchWorkspaces.symbol, sym)));

    res.json({ version: updated });
  } catch (error) {
    console.error('Error in PATCH /workspace/:symbol/versions/:versionId/approve:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyetujui versi riset.' });
  }
});

// 13. Analyst Report Generator & Safe Multi-Format Export (Submodules 19 & 20)
const reportGenSchema = z.object({
  reportTitle: z.string().trim().min(4).max(180).optional(),
  format: z.enum(['JSON', 'PDF', 'XLSX', 'CSV', 'HTML']).default('JSON'),
});

researchWorkbenchRouter.post('/workspace/:symbol/report', async (req: AuthRequest, res) => {
  try {
    const parsed = reportGenSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter laporan analis tidak valid.' });
    }
    const userId = req.dbUser!.id;
    const payload = await getFullResearchWorkspacePayload({ userId, symbol: req.params.symbol });
    const reportTitle =
      parsed.data.reportTitle ||
      `Equity Research Report — ${payload.companyHeader.symbol} (${payload.companyHeader.companyName})`;
    const versionTag = payload.versions[0]?.versionTag ?? `v${payload.workspace.activeVersion}.0`;

    const debate = payload.latestDebate
      ? {
          symbol: payload.companyHeader.symbol,
          bullCase: payload.latestDebate.bullCaseJson as any,
          bearCase: payload.latestDebate.bearCaseJson as any,
          adjudicatorVerdict: payload.latestDebate.adjudicatorVerdictJson as any,
          unsupportedClaims: payload.latestDebate.unsupportedClaimsJson,
          unresolvedDisagreements: payload.latestDebate.unresolvedDisagreementsJson,
          invalidationTriggers: payload.latestDebate.invalidationTriggersJson,
        }
      : null;

    const warnings = [...payload.scorecard.missingDataWarnings, ...payload.valuation.provenance.warnings];
    const generated = buildAnalystReportOutputs({
      symbol: payload.companyHeader.symbol,
      companyName: payload.companyHeader.companyName,
      sectorName: payload.companyHeader.sectorName,
      reportTitle,
      versionTag,
      currentPrice: payload.companyHeader.lastPrice,
      weightedFairValue: payload.valuation.weightedCompositeFairValue,
      rating: payload.companyHeader.rating as any,
      conviction: payload.companyHeader.conviction,
      scorecard: payload.scorecard,
      valuation: payload.valuation,
      debate,
      thesisSummary: payload.thesis?.entryRationale || payload.businessModel.narrativeSummary,
      evidenceRows: payload.evidence.map((e) => ({
        claim: e.claim,
        source: e.source,
        evidenceCategory: e.evidenceCategory,
        verificationStatus: e.verificationStatus,
      })),
      risks: payload.risks.map((r) => ({
        riskTitle: r.riskTitle,
        probability: r.probability,
        impact: r.impact,
        earlyWarningIndicator: r.earlyWarningIndicator,
      })),
      catalysts: payload.catalysts.map((c) => ({
        title: c.title,
        expectedWindow: c.expectedWindow,
        direction: c.direction,
      })),
      warnings,
    });

    const nextReportVer = payload.reports.length + 1;
    const reportPayloadJson = {
      title: reportTitle,
      symbol: payload.companyHeader.symbol,
      versionTag,
      generatedAt: new Date().toISOString(),
      rating: payload.companyHeader.rating,
      conviction: payload.companyHeader.conviction,
      currentPrice: payload.companyHeader.lastPrice,
      weightedFairValue: payload.valuation.weightedCompositeFairValue,
      totalScore: payload.scorecard.totalScore,
      footballField: payload.valuation.footballField,
      csvContent: generated.csvContent,
      htmlContent: generated.htmlContent,
    };

    const [savedReport] = await db
      .insert(analystReportVersions)
      .values({
        workspaceId: payload.workspace.id,
        userId,
        symbol: payload.companyHeader.symbol,
        reportTitle,
        versionNumber: nextReportVer,
        format: parsed.data.format,
        reportPayloadJson,
        warningsJson: warnings,
        markdownContent: generated.markdownContent,
        createdBy: userId,
      })
      .returning();

    res.status(201).json({
      report: savedReport,
      exports: {
        markdown: generated.markdownContent,
        csv: generated.csvContent,
        html: generated.htmlContent,
      },
    });
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/report:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal menyusun laporan analis.' });
  }
});

// 14. Step 12 — Handoff Approved Research Findings to Decision Hub
const handoffSchema = z.object({
  decisionType: z.enum(['BUY', 'SELL', 'HOLD', 'TRIM', 'REBALANCE', 'WATCH']).default('BUY'),
  alternativeChosen: z.enum([
    'PROCEED', 'CONDUCT_MORE_RESEARCH', 'WAIT_FOR_CATALYST', 'REASSESS_VALUATION',
    'REDUCE_EXPOSURE', 'INCREASE_MONITORING', 'REJECT', 'PLACE_UNDER_REVIEW',
  ]).default('PROCEED'),
  horizon: z.enum(['1W', '1M', '3M', '6M', '12M', 'CUSTOM']).default('6M'),
  versionId: z.string().uuid().optional(),
  notes: z.string().max(500).optional(),
});

researchWorkbenchRouter.post('/workspace/:symbol/handoff-decision-hub', async (req: AuthRequest, res) => {
  try {
    const parsed = handoffSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Parameter handoff Decision Hub tidak valid.' });
    }
    const result = await handoffResearchToDecisionHub({
      userId: req.dbUser!.id,
      symbol: req.params.symbol,
      decisionType: parsed.data.decisionType,
      alternativeChosen: parsed.data.alternativeChosen,
      horizon: parsed.data.horizon,
      versionId: parsed.data.versionId,
      notes: parsed.data.notes,
    });
    res.status(201).json(result);
  } catch (error) {
    console.error('Error in POST /workspace/:symbol/handoff-decision-hub:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Gagal mengirim temuan riset ke Decision Hub.' });
  }
});
