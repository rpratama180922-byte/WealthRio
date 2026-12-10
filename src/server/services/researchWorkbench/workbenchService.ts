import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import {
  analystReportVersions,
  assets,
  auditLogs,
  businessModelAssessments,
  catalystRecords,
  companyProfiles,
  companyResearchSnapshots,
  corporateActions,
  decisionRevisions,
  dividends,
  financialPeriods,
  financialRatios,
  financialStatements,
  fundamentalScores,
  fxRates,
  investmentDecisions,
  investmentTheses,
  marketStatistics,
  researchDebates,
  researchSections,
  researchVersions,
  researchWorkspaces,
  sectors,
  segmentAnalysis,
  shareholders,
  thesisEvidence,
  thesisRisks,
  valuationModelRuns,
} from '../../../db/schema.ts';
import type { StockSummary } from '../../../context/TerminalContext.tsx';
import { ensureMarketMasterSeeded, getLatestPricesMap } from '../../../services/marketData/syncService.ts';
import {
  classifyUnifiedEvents,
  computeStatementDiagnostics,
  evaluateCompanyMoatAndFiveForces,
  evaluateMacroRegimeAndScenarios,
  type RatioSnapshotInput,
  type StatementSnapshotInput,
} from '../../../lib/phase1Intelligence.ts';
import {
  computeEarningsQualityAndWorkingCapital,
  type StatementPeriodSnapshot,
} from '../../../lib/sharedContracts.ts';
import {
  computeTransparentFundamentalScorecard,
  buildBusinessModelIntelligence,
  summarizeSegmentAnalysis,
} from '../../../lib/researchWorkbench/researchScoringAndBusinessEngine.ts';
import {
  runUnifiedValuationOrchestrator,
  runBullBearAdjudicatorDebate,
} from '../../../lib/researchWorkbench/valuationAndDebateEngine.ts';
import {
  RESEARCH_WORKBENCH_SUBMODULES,
  type FundamentalDimensionWeight,
  type SegmentLineInput,
  type UnifiedValuationAssumptions,
} from '../../../lib/researchWorkbench/types.ts';
import {
  computeImmutableSnapshotHash,
  computeWeightedDecisionScorecard,
  evaluateDecisionFiveDimensions,
  type ImmutableDecisionSnapshot,
  type StructuredEvidenceFramework,
} from '../../../lib/phase3/decisionAttributionEngine.ts';
import {
  getDatasetGovernanceMeta,
  getGovernedFinancialStatements,
  getGovernedStockBars,
} from '../dataGovernance/governedDataService.ts';
import { domainEventBus } from '../domainEventBus.ts';

function shaHash(val: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(val)).digest('hex').slice(0, 16);
}

export interface LoadedCompanyInputs {
  asset: typeof assets.$inferSelect;
  sectorName: string;
  sectorCode: string;
  currentPrice: number;
  prevClose: number;
  changePct: number;
  marketCapIdr: number | null;
  sharesOutstanding: number | null;
  lastUpdatedDate: string;
  sourceProvider: string;
  profile: typeof companyProfiles.$inferSelect | null;
  shareholdersList: Array<typeof shareholders.$inferSelect>;
  statements: StatementSnapshotInput[];
  ratiosHistory: RatioSnapshotInput[];
  peerStocks: StockSummary[];
  peerMetrics: Array<{ symbol: string; per: number | null; pbv: number | null; evEbitda: number | null }>;
  dividendsList: Array<typeof dividends.$inferSelect>;
  corporateActionsList: Array<typeof corporateActions.$inferSelect>;
  governedBars: Awaited<ReturnType<typeof getGovernedStockBars>>;
  governedFinancials: Awaited<ReturnType<typeof getGovernedFinancialStatements>>;
  governedPriceMeta: Awaited<ReturnType<typeof getDatasetGovernanceMeta>>;
  usdIdr: number | null;
  stockSummary: StockSummary;
}

export async function loadGovernedCompanyInputs(symbolInput: string, asOfDate?: string): Promise<LoadedCompanyInputs> {
  await ensureMarketMasterSeeded();
  const symbol = symbolInput.trim().toUpperCase().replace(/\.JK$/i, '');

  const [asset] = await db.select().from(assets).where(eq(assets.symbol, symbol)).limit(1);
  if (!asset) {
    throw new Error(`ASSET_NOT_FOUND:${symbol}`);
  }

  const [
    { prices, latestDate },
    allAssets,
    sectorRows,
    profileRows,
    shRows,
    divRows,
    caRows,
    statsRows,
    fxRows,
    allRatiosRows,
    allPeriods,
    governedBars,
    governedFinancials,
    governedPriceMeta,
  ] = await Promise.all([
    getLatestPricesMap(),
    db.select().from(assets),
    db.select().from(sectors),
    db.select().from(companyProfiles).where(eq(companyProfiles.assetId, asset.id)).limit(1),
    db.select().from(shareholders).where(eq(shareholders.assetId, asset.id)),
    db.select().from(dividends).where(eq(dividends.assetId, asset.id)).orderBy(desc(dividends.exDate)).limit(12),
    db.select().from(corporateActions).where(eq(corporateActions.assetId, asset.id)).orderBy(desc(corporateActions.effectiveDate)).limit(12),
    db.select().from(marketStatistics).where(eq(marketStatistics.assetId, asset.id)).orderBy(desc(marketStatistics.statDate)).limit(1),
    db.select().from(fxRates).where(eq(fxRates.baseCurrency, 'USD')).orderBy(desc(fxRates.rateDate)).limit(2),
    db.select().from(financialRatios),
    db.select().from(financialPeriods),
    getGovernedStockBars({ symbol, adjusted: true, asOf: asOfDate, limit: 120 }),
    getGovernedFinancialStatements({ symbol, asOf: asOfDate }),
    getDatasetGovernanceMeta('DS_DAILY_OHLCV'),
  ]);

  const secMap = new Map(sectorRows.map((s) => [s.id, s]));
  const secRow = asset.sectorId ? secMap.get(asset.sectorId) : undefined;
  const sectorName = secRow?.nameId ?? 'Lainnya';
  const sectorCode = secRow?.code ?? 'MISC';
  const periodMap = new Map(allPeriods.map((p) => [p.id, p]));

  const priceInfo = prices[symbol];
  const latestGovBar = governedBars?.bars?.[governedBars.bars.length - 1];
  const currentPrice = latestGovBar?.adjustedClose ?? priceInfo?.close ?? 0;
  const prevClose = priceInfo?.prevClose ?? currentPrice;
  const changePct = prevClose > 0 ? ((currentPrice - prevClose) / prevClose) * 100 : 0;
  const shares = asset.sharesOutstanding ? Number(asset.sharesOutstanding) : null;
  const marketCapIdr = shares && currentPrice > 0 ? shares * currentPrice : statsRows[0]?.marketCap ? Number(statsRows[0].marketCap) : null;

  const statements: StatementSnapshotInput[] = (governedFinancials?.statements ?? [])
    .filter((s) => s.fiscalYear !== null)
    .map((s) => ({
      fiscalYear: s.fiscalYear as number,
      statementType: s.statementType,
      publicationDate: s.publicationDate,
      sourceProvider: s.sourceProvider,
      items: s.items.map((it) => ({ lineCode: it.lineCode, lineName: it.lineName, amount: it.amount })),
    }));

  const assetRatios = allRatiosRows.filter((r) => r.assetId === asset.id);
  const ratiosHistory: RatioSnapshotInput[] = assetRatios
    .map((r) => {
      const p = periodMap.get(r.periodId);
      if (!p) return null;
      if (asOfDate && String(r.asOfDate) > asOfDate) return null;
      return {
        fiscalYear: p.fiscalYear,
        per: r.per ? Number(r.per) : null,
        pbv: r.pbv ? Number(r.pbv) : null,
        evEbitda: r.evEbitda ? Number(r.evEbitda) : null,
        roePct: r.roePct ? Number(r.roePct) : null,
        roaPct: r.roaPct ? Number(r.roaPct) : null,
        roicPct: r.roicPct ? Number(r.roicPct) : null,
        der: r.der ? Number(r.der) : null,
        currentRatio: r.currentRatio ? Number(r.currentRatio) : null,
        grossMarginPct: r.grossMarginPct ? Number(r.grossMarginPct) : null,
        operatingMarginPct: r.operatingMarginPct ? Number(r.operatingMarginPct) : null,
        netMarginPct: r.netMarginPct ? Number(r.netMarginPct) : null,
        revenueGrowthPct: r.revenueGrowthPct ? Number(r.revenueGrowthPct) : null,
        epsGrowthPct: r.epsGrowthPct ? Number(r.epsGrowthPct) : null,
        netIncomeGrowthPct: r.netIncomeGrowthPct ? Number(r.netIncomeGrowthPct) : null,
        dividendYieldPct: r.dividendYieldPct ? Number(r.dividendYieldPct) : null,
        freeCashFlow: r.freeCashFlow ? Number(r.freeCashFlow) : null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.fiscalYear - b.fiscalYear);

  const latestRatio = ratiosHistory[ratiosHistory.length - 1];

  const makeStockSummary = (a: typeof assets.$inferSelect): StockSummary => {
    const p = prices[a.symbol];
    const c = p?.close ?? 0;
    const prev = p?.prevClose ?? c;
    const vol = p?.volume ?? 0;
    const aRatios = allRatiosRows.filter((r) => r.assetId === a.id);
    const lr = aRatios[aRatios.length - 1];
    const sInfo = a.sectorId ? secMap.get(a.sectorId) : undefined;
    return {
      id: a.id,
      symbol: a.symbol,
      yahooSymbol: a.yahooSymbol,
      name: a.name,
      board: a.board,
      listingDate: a.listingDate ?? null,
      listingStatus: a.listingStatus ?? 'ACTIVE',
      isSyariah: a.isSyariah,
      indicesMembership: a.indicesMembership ?? [],
      sectorCode: sInfo?.code ?? 'MISC',
      sectorName: sInfo?.nameId ?? 'Lainnya',
      industryName: sInfo?.nameId ?? 'Lainnya',
      sharesOutstanding: Number(a.sharesOutstanding ?? 0),
      close: c,
      prevClose: prev,
      changePct: prev > 0 ? ((c - prev) / prev) * 100 : 0,
      volume: vol,
      tradingValue: c * vol,
      marketCap: a.sharesOutstanding ? Number(a.sharesOutstanding) * c : null,
      priceDate: p?.priceDate ?? null,
      sourceProvider: p?.sourceProvider ?? 'DB',
      high52w: statsRows[0]?.high52w ? Number(statsRows[0].high52w) : null,
      low52w: statsRows[0]?.low52w ? Number(statsRows[0].low52w) : null,
      beta1y: statsRows[0]?.beta1y ? Number(statsRows[0].beta1y) : null,
      ratios: lr
        ? {
            asOfDate: lr.asOfDate ? String(lr.asOfDate) : latestDate ?? new Date().toISOString().slice(0, 10),
            per: lr.per ? Number(lr.per) : null,
            pbv: lr.pbv ? Number(lr.pbv) : null,
            peg: null,
            evEbitda: lr.evEbitda ? Number(lr.evEbitda) : null,
            roePct: lr.roePct ? Number(lr.roePct) : null,
            roaPct: lr.roaPct ? Number(lr.roaPct) : null,
            roicPct: lr.roicPct ? Number(lr.roicPct) : null,
            der: lr.der ? Number(lr.der) : null,
            currentRatio: lr.currentRatio ? Number(lr.currentRatio) : null,
            grossMarginPct: lr.grossMarginPct ? Number(lr.grossMarginPct) : null,
            operatingMarginPct: lr.operatingMarginPct ? Number(lr.operatingMarginPct) : null,
            netMarginPct: lr.netMarginPct ? Number(lr.netMarginPct) : null,
            revenueGrowthPct: lr.revenueGrowthPct ? Number(lr.revenueGrowthPct) : null,
            epsGrowthPct: lr.epsGrowthPct ? Number(lr.epsGrowthPct) : null,
            netIncomeGrowthPct: lr.netIncomeGrowthPct ? Number(lr.netIncomeGrowthPct) : null,
            dividendYieldPct: lr.dividendYieldPct ? Number(lr.dividendYieldPct) : null,
            payoutRatioPct: lr.payoutRatioPct ? Number(lr.payoutRatioPct) : null,
            freeCashFlow: lr.freeCashFlow ? Number(lr.freeCashFlow) : null,
            eps: lr.eps ? Number(lr.eps) : null,
            bvps: lr.bvps ? Number(lr.bvps) : null,
          }
        : null,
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
    };
  };

  const peerAssets = allAssets.filter((a) => a.sectorId === asset.sectorId && a.symbol !== symbol).slice(0, 8);
  const peerStocks = peerAssets.map(makeStockSummary);
  const peerMetrics = peerStocks.map((ps) => ({
    symbol: ps.symbol,
    per: ps.ratios?.per ?? null,
    pbv: ps.ratios?.pbv ?? null,
    evEbitda: ps.ratios?.evEbitda ?? null,
  }));

  const usdIdr = fxRows[0] ? Number(fxRows[0].rate) : null;
  const stockSummary = makeStockSummary(asset);
  if (latestRatio && stockSummary.ratios) {
    stockSummary.ratios.per = latestRatio.per ?? stockSummary.ratios.per;
  }

  return {
    asset,
    sectorName,
    sectorCode,
    currentPrice,
    prevClose,
    changePct: Number(changePct.toFixed(2)),
    marketCapIdr,
    sharesOutstanding: shares,
    lastUpdatedDate: asOfDate || latestDate || new Date().toISOString().slice(0, 10),
    sourceProvider: governedFinancials?.governance.sourceId || priceInfo?.sourceProvider || 'POSTGRES_GOVERNED',
    profile: profileRows[0] ?? null,
    shareholdersList: shRows,
    statements,
    ratiosHistory,
    peerStocks,
    peerMetrics,
    dividendsList: divRows,
    corporateActionsList: caRows,
    governedBars,
    governedFinancials,
    governedPriceMeta,
    usdIdr,
    stockSummary,
  };
}

/**
 * Executes the 12-step coordinated institutional equity research pipeline for a company,
 * persisting governed workspace state, sections, segments, fundamental scorecard, valuation run, and debate.
 */
export async function executeCoordinatedResearchWorkflow(params: {
  userId: string;
  symbol: string;
  asOfDate?: string;
  customWeights?: Partial<FundamentalDimensionWeight>;
  customValuationAssumptions?: Partial<UnifiedValuationAssumptions>;
}) {
  const ctx = await loadGovernedCompanyInputs(params.symbol, params.asOfDate);
  const sym = ctx.asset.symbol;
  const workflowSteps: Array<{ step: number; title: string; engine: string; status: string; detail: string }> = [];

  // Step 1: Retrieve governed market, company & financial statement data
  workflowSteps.push({
    step: 1,
    title: 'Retrieve Governed Company & Market Data',
    engine: 'governedDataService (DS_DAILY_OHLCV + DS_FINANCIAL_STATEMENTS)',
    status: 'COMPLETED',
    detail: `Memuat ${ctx.governedBars?.bars.length ?? 0} bar OHLCV ter-adjust & ${ctx.statements.length} laporan keuangan PiT (quality: ${ctx.governedPriceMeta.qualityStatus}).`,
  });

  // Upsert research workspace
  const existingWsList = await db
    .select()
    .from(researchWorkspaces)
    .where(and(eq(researchWorkspaces.userId, params.userId), eq(researchWorkspaces.symbol, sym)))
    .limit(1);
  let workspace = existingWsList[0];

  if (!workspace) {
    const [inserted] = await db
      .insert(researchWorkspaces)
      .values({
        userId: params.userId,
        assetId: ctx.asset.id,
        symbol: sym,
        companyName: ctx.asset.name,
        exchangeCode: 'IDX',
        sectorName: ctx.sectorName,
        researchStatus: 'IN_PROGRESS',
        conviction: 'MEDIUM',
        rating: 'HOLD',
        lastPrice: ctx.currentPrice.toFixed(4),
        dataQualityStatus: ctx.governedPriceMeta.qualityStatus,
        dataFreshnessLabel: ctx.governedPriceMeta.freshnessStatus,
        activeVersion: 1,
      })
      .returning();
    workspace = inserted;
  }

  // Step 2: Populate Company Profile & Business Model Intelligence
  const [existingBm] = await db
    .select()
    .from(businessModelAssessments)
    .where(eq(businessModelAssessments.workspaceId, workspace.id))
    .limit(1);

  const bmResult = buildBusinessModelIntelligence({
    symbol: sym,
    companyName: ctx.asset.name,
    sectorName: ctx.sectorName,
    overview: ctx.profile?.overview ?? null,
    competitiveLandscape: ctx.profile?.competitiveLandscape ?? null,
    businessSegments: ctx.profile?.businessSegments ?? [],
    existingOverride: existingBm
      ? {
          productsServices: existingBm.productsServicesJson,
          revenueModel: existingBm.revenueModel,
          costStructure: existingBm.costStructure,
          customerSegments: existingBm.customerSegmentsJson,
          distributionChannels: existingBm.distributionChannelsJson,
          supplierDependencies: existingBm.supplierDependencies,
          competitivePositioning: existingBm.competitivePositioning,
          narrativeSummary: existingBm.narrativeSummary,
        }
      : null,
  });

  await db
    .insert(businessModelAssessments)
    .values({
      workspaceId: workspace.id,
      userId: params.userId,
      symbol: sym,
      productsServicesJson: bmResult.productsServices,
      revenueModel: bmResult.revenueModel,
      costStructure: bmResult.costStructure,
      customerSegmentsJson: bmResult.customerSegments,
      geographicExposureJson: bmResult.geographicExposure,
      distributionChannelsJson: bmResult.distributionChannels,
      supplierDependencies: bmResult.supplierDependencies,
      competitivePositioning: bmResult.competitivePositioning,
      businessCycle: bmResult.businessCycle,
      revenueConcentrationNote: bmResult.revenueConcentrationNote,
      narrativeSummary: bmResult.narrativeSummary,
      evidenceCategory: bmResult.evidenceCategory,
    })
    .onConflictDoUpdate({
      target: [businessModelAssessments.workspaceId],
      set: {
        revenueModel: bmResult.revenueModel,
        costStructure: bmResult.costStructure,
        narrativeSummary: bmResult.narrativeSummary,
        updatedAt: new Date(),
      },
    });

  // Seed segment_analysis if empty from company_profiles.businessSegments
  const existingSegs = await db.select().from(segmentAnalysis).where(eq(segmentAnalysis.workspaceId, workspace.id));
  if (existingSegs.length === 0 && (ctx.profile?.businessSegments?.length ?? 0) > 0) {
    const latestYr = ctx.ratiosHistory[ctx.ratiosHistory.length - 1]?.fiscalYear ?? 2024;
    const latestRevStmt = ctx.statements.find((s) => s.fiscalYear === latestYr && s.statementType === 'INCOME');
    const revTotal = latestRevStmt?.items.find((i) => i.lineCode === 'REVENUE' || i.lineCode === 'NET_INTEREST_INCOME')?.amount ?? null;
    for (const seg of ctx.profile!.businessSegments!) {
      await db.insert(segmentAnalysis).values({
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        segmentType: 'BUSINESS',
        segmentName: seg.name,
        fiscalYear: latestYr,
        revenueAmount: revTotal ? ((revTotal * seg.revenueSharePct) / 100).toFixed(2) : null,
        revenueSharePct: seg.revenueSharePct.toFixed(2),
        yoyGrowthPct: ctx.ratiosHistory[ctx.ratiosHistory.length - 1]?.revenueGrowthPct?.toFixed(2) ?? null,
        operatingMarginPct: ctx.ratiosHistory[ctx.ratiosHistory.length - 1]?.operatingMarginPct?.toFixed(2) ?? null,
        sourceRef: ctx.profile!.sourceProvider || 'company_profiles',
        dataStatus: 'REPORTED',
      });
    }
  }
  workflowSteps.push({
    step: 2,
    title: 'Profile, Business Model & Segments',
    engine: 'researchScoringAndBusinessEngine',
    status: 'COMPLETED',
    detail: `Model bisnis (${bmResult.businessCycle}) & segmen tersusun.`,
  });

  // Step 3: Load Financial Statements & Diagnostics
  const diagnostics = computeStatementDiagnostics({
    symbol: sym,
    sectorName: ctx.sectorName,
    statements: ctx.statements,
    asOfDate: params.asOfDate,
  });
  workflowSteps.push({
    step: 3,
    title: 'Financial Statement & Balance Sheet Verification',
    engine: 'phase1Intelligence:computeStatementDiagnostics',
    status: 'COMPLETED',
    detail: `${diagnostics.validationChecks.filter((c) => c.status === 'VALID').length}/${diagnostics.validationChecks.length} pemeriksaan akuntansi valid.`,
  });

  // Step 4: Analyze Industry & Competitors
  const moat = evaluateCompanyMoatAndFiveForces({
    symbol: sym,
    companyName: ctx.asset.name,
    sectorName: ctx.sectorName,
    marketCapIdr: ctx.marketCapIdr,
    businessDescription: ctx.profile?.overview ?? null,
    ratiosHistory: ctx.ratiosHistory,
  });
  workflowSteps.push({
    step: 4,
    title: 'Industry Moat & Peer Intelligence',
    engine: 'phase1Intelligence:evaluateCompanyMoatAndFiveForces',
    status: 'COMPLETED',
    detail: `Skor Moat ${moat.totalMoatScore}/100 (${moat.moatRating}) vs ${ctx.peerStocks.length} peer sektor ${ctx.sectorName}.`,
  });

  // Step 5: Compute Fundamental Quality Scorecard (8 Dimensions)
  const scorecard = computeTransparentFundamentalScorecard({
    stock: ctx.stockSummary,
    ratiosHistory: ctx.ratiosHistory,
    statements: ctx.statements,
    shareholders: ctx.shareholdersList.map((s) => ({
      holderName: s.holderName,
      holderType: s.holderType,
      ownershipPct: Number(s.ownershipPct),
    })),
    auditor: ctx.profile?.auditor ?? null,
    businessDescription: ctx.profile?.overview ?? null,
    marketCapIdr: ctx.marketCapIdr,
    customWeights: params.customWeights,
  });

  await db.insert(fundamentalScores).values({
    workspaceId: workspace.id,
    userId: params.userId,
    symbol: sym,
    totalScore: scorecard.totalScore.toFixed(2),
    ratingLabel: scorecard.ratingLabel,
    weightsJson: scorecard.weights as unknown as Record<string, number>,
    dimensionsJson: scorecard.dimensions as unknown as Array<Record<string, unknown>>,
    piotroskiFScore: scorecard.piotroskiFScore,
    altmanZScore: scorecard.altmanZScore !== null ? scorecard.altmanZScore.toFixed(2) : null,
    beneishMScore: scorecard.beneishMScore !== null ? scorecard.beneishMScore.toFixed(2) : null,
    sloanAccrual: scorecard.sloanAccrual !== null ? scorecard.sloanAccrual.toFixed(4) : null,
    missingDataWarningsJson: scorecard.missingDataWarnings,
  });
  workflowSteps.push({
    step: 5,
    title: 'Fundamental Quality Scoring (8-Dimension)',
    engine: 'quantModels + researchScoringAndBusinessEngine',
    status: 'COMPLETED',
    detail: `Skor Total ${scorecard.totalScore}/100 (${scorecard.ratingLabel}); cakupan bobot ${scorecard.measuredWeightPct}%.`,
  });

  // Step 6: Earnings Quality & Accounting Red Flags
  const eqByYr = new Map<number, StatementPeriodSnapshot>();
  for (const st of ctx.statements) {
    const existing = eqByYr.get(st.fiscalYear) ?? {
      fiscalYear: st.fiscalYear,
      publicationDate: st.publicationDate ?? `${st.fiscalYear}-12-31`,
      items: {},
    };
    for (const it of st.items) existing.items[it.lineCode] = it.amount;
    eqByYr.set(st.fiscalYear, existing);
  }
  const earningsQuality = computeEarningsQualityAndWorkingCapital({
    symbol: sym,
    sectorName: ctx.sectorName,
    periods: Array.from(eqByYr.values()),
    sourceProvider: ctx.sourceProvider,
  });
  workflowSteps.push({
    step: 6,
    title: 'Earnings Quality & Accounting Red Flags',
    engine: 'sharedContracts:computeEarningsQualityAndWorkingCapital',
    status: 'COMPLETED',
    detail: `Beneish: ${earningsQuality.beneishMScore.verdict} · Sloan: ${earningsQuality.sloanAccrual.verdict}.`,
  });

  // Step 7: Valuation Models & Football Field
  const latestDps = ctx.dividendsList[0] ? Number(ctx.dividendsList[0].dps) : null;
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
    latestDps,
    peerMetrics: ctx.peerMetrics,
    assumptions: params.customValuationAssumptions,
  });

  const valRunCode = `VAL_${sym}_${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}`;
  await db.insert(valuationModelRuns).values({
    workspaceId: workspace.id,
    userId: params.userId,
    symbol: sym,
    runCode: valRunCode,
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
    createdBy: params.userId,
  });
  workflowSteps.push({
    step: 7,
    title: 'Multi-Model Valuation & Football Field',
    engine: 'valuationAndDebateEngine (DCF, DDM, 2-Stage, APV, Reverse DCF, RI, Peers)',
    status: 'COMPLETED',
    detail: `Nilai Wajar Komposit Rp ${(valuation.weightedCompositeFairValue ?? 0).toLocaleString('id-ID')} (${valuation.impliedRating}).`,
  });

  // Step 8: Macro Regime & Catalysts / Risks Seed
  const macro = evaluateMacroRegimeAndScenarios({
    usdIdr: ctx.usdIdr,
    usdIdrChangePct: 0.3,
    biRatePct: 6.0,
    inflationPct: 2.6,
    sbn10yPct: 6.85,
    sbn2yPct: 6.45,
    brentPrice: null,
    brentChangePct: null,
    goldPrice: null,
    ihsgChangePct: null,
    observationDate: ctx.lastUpdatedDate,
  });

  const existingCatalysts = await db.select().from(catalystRecords).where(eq(catalystRecords.workspaceId, workspace.id));
  if (existingCatalysts.length === 0) {
    if (ctx.dividendsList[0]) {
      await db.insert(catalystRecords).values({
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        title: `RUPST & Pembagian Dividen Tahun Buku ${ctx.dividendsList[0].fiscalYear + 1}`,
        catalystType: 'CORPORATE_ACTION',
        expectedWindow: 'Q2–Q3 Mendatang',
        direction: 'POSITIVE',
        probabilityPct: 80,
        expectedImpactSummary: `DPS terakhir Rp ${Number(ctx.dividendsList[0].dps).toLocaleString('id-ID')} menopang imbal hasil tunai pemegang saham.`,
        status: 'UPCOMING',
        sourceRef: 'dividends',
      });
    }
    await db.insert(catalystRecords).values({
      workspaceId: workspace.id,
      userId: params.userId,
      symbol: sym,
      title: `Rilis Kinerja Keuangan Kuartalan & Sensitivitas ${macro.regimeLabel}`,
      catalystType: 'EARNINGS',
      expectedWindow: 'Kuartal Berikutnya',
      direction: 'BINARY',
      probabilityPct: 65,
      expectedImpactSummary: `Realisasi pertumbuhan pendapatan & margin operasional terhadap asumsi dasar ${valuation.assumptionsUsed.revenueGrowth5yPct}%.`,
      status: 'UPCOMING',
      sourceRef: 'IDX_FILING_CALENDAR',
    });
  }

  const existingRisks = await db.select().from(thesisRisks).where(eq(thesisRisks.workspaceId, workspace.id));
  if (existingRisks.length === 0) {
    await db.insert(thesisRisks).values([
      {
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        riskTitle: `Risiko Makro & Biaya Modal (${macro.regimeLabel})`,
        riskCategory: 'MACRO',
        probability: 'MEDIUM',
        impact: 'HIGH',
        earlyWarningIndicator: 'Kenaikan BI Rate > 50 bps atau pelemahan USD/IDR > 4%',
        mitigationPlan: 'Gunakan batas atas WACC +150 bps pada sensitivity matrix.',
        status: 'ACTIVE',
      },
      {
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        riskTitle: `Tekanan Margin Kompetitif Sektor ${ctx.sectorName}`,
        riskCategory: 'COMPETITIVE',
        probability: 'MEDIUM',
        impact: 'MEDIUM',
        earlyWarningIndicator: 'Penurunan operating margin > 200 bps dua kuartal beruntun',
        mitigationPlan: 'Pantau retensi segmen utama dan kekuatan harga tiap kuartal.',
        status: 'ACTIVE',
      },
    ]);
  }
  workflowSteps.push({
    step: 8,
    title: 'Macro Regime, Catalysts & Risk Matrix',
    engine: 'phase1Intelligence:macroRegime + catalyst/risk ledger',
    status: 'COMPLETED',
    detail: `Rezim ${macro.regimeLabel}; katalis & matriks risiko diinisialisasi.`,
  });

  // Step 9: Seed verified baseline evidence if empty, then run Bull/Bear + Independent Adjudicator
  let evRows = await db.select().from(thesisEvidence).where(eq(thesisEvidence.workspaceId, workspace.id));
  if (evRows.length === 0) {
    const latestRatio = ctx.ratiosHistory[ctx.ratiosHistory.length - 1];
    await db.insert(thesisEvidence).values([
      {
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        claim: `Harga pasar ${sym} Rp ${ctx.currentPrice.toLocaleString('id-ID')} per ${ctx.lastUpdatedDate} dengan PER ${latestRatio?.per?.toFixed(2) ?? 'N/A'}x & ROE ${latestRatio?.roePct?.toFixed(2) ?? 'N/A'}%.`,
        source: `IDX Market Feed & Governed Financial Statements (${ctx.sourceProvider})`,
        publicationDate: ctx.lastUpdatedDate,
        dataPeriod: `FY${latestRatio?.fiscalYear ?? 2024}`,
        referencePage: 'LK Konsolidasian',
        evidenceCategory: 'VERIFIED_FACT',
        confidence: 'HIGH',
        verificationStatus: 'VERIFIED',
        linkedSectionKey: 'financials',
      },
      {
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        claim: `Skor kualitas fundamental 8-dimensi ${scorecard.totalScore}/100 & estimasi nilai wajar komposit Rp ${(valuation.weightedCompositeFairValue ?? 0).toLocaleString('id-ID')}.`,
        source: `WealthRio Deterministic Engines (${valRunCode})`,
        publicationDate: ctx.lastUpdatedDate,
        dataPeriod: 'TTM / Latest',
        referencePage: 'Valuation Suite',
        evidenceCategory: 'CALCULATED_METRIC',
        confidence: 'HIGH',
        verificationStatus: 'VERIFIED',
        linkedSectionKey: 'valuation',
      },
    ]);
    evRows = await db.select().from(thesisEvidence).where(eq(thesisEvidence.workspaceId, workspace.id));
  }

  const [risksNow, catalystsNow, thesisRows] = await Promise.all([
    db.select().from(thesisRisks).where(eq(thesisRisks.workspaceId, workspace.id)),
    db.select().from(catalystRecords).where(eq(catalystRecords.workspaceId, workspace.id)),
    db
      .select()
      .from(investmentTheses)
      .where(and(eq(investmentTheses.userId, params.userId), eq(investmentTheses.assetId, ctx.asset.id)))
      .orderBy(desc(investmentTheses.updatedAt))
      .limit(1),
  ]);

  const debate = runBullBearAdjudicatorDebate({
    symbol: sym,
    companyName: ctx.asset.name,
    scorecard,
    valuation,
    evidenceList: evRows.map((e) => ({
      claim: e.claim,
      evidenceCategory: e.evidenceCategory,
      verificationStatus: e.verificationStatus,
    })),
    risks: risksNow.map((r) => ({ riskTitle: r.riskTitle, impact: r.impact, probability: r.probability })),
    catalysts: catalystsNow.map((c) => ({ title: c.title, direction: c.direction })),
    macroRegimeLabel: macro.regimeLabel,
    analystThesisBull: thesisRows[0]?.entryRationale ?? null,
    analystThesisBear: thesisRows[0]?.riskFactors ?? null,
  });

  await db.insert(researchDebates).values({
    workspaceId: workspace.id,
    userId: params.userId,
    symbol: sym,
    bullCaseJson: debate.bullCase as unknown as Record<string, unknown>,
    bearCaseJson: debate.bearCase as unknown as Record<string, unknown>,
    adjudicatorVerdictJson: debate.adjudicatorVerdict as unknown as Record<string, unknown>,
    unsupportedClaimsJson: debate.unsupportedClaims,
    unresolvedDisagreementsJson: debate.unresolvedDisagreements,
    invalidationTriggersJson: debate.invalidationTriggers,
    consensusConviction: debate.adjudicatorVerdict.consensusConviction,
  });
  workflowSteps.push({
    step: 9,
    title: 'Bull/Bear Adversarial Debate & Adjudicator',
    engine: 'valuationAndDebateEngine:runBullBearAdjudicatorDebate',
    status: 'COMPLETED',
    detail: `Verdict Adjudicator: ${debate.adjudicatorVerdict.verdictLabel} (${debate.unsupportedClaims.length} klaim butuh bukti tambahan).`,
  });

  // Step 10: Ensure structured thesis record exists/linked
  if (thesisRows.length === 0) {
    await db.insert(investmentTheses).values({
      userId: params.userId,
      assetId: ctx.asset.id,
      title: `Riset Institusional ${sym} — ${ctx.asset.name}`,
      conviction: debate.adjudicatorVerdict.consensusConviction,
      horizon: '1-3 Tahun',
      targetPrice: (valuation.weightedCompositeFairValue ?? ctx.currentPrice).toFixed(4),
      entryRationale: `${bmResult.narrativeSummary} Nilai wajar komposit model Rp ${(valuation.weightedCompositeFairValue ?? 0).toLocaleString('id-ID')} (${valuation.impliedRating}).`,
      exitRationale: debate.invalidationTriggers.join(' | '),
      riskFactors: risksNow.map((r) => r.riskTitle).join('; '),
      catalysts: catalystsNow.map((c) => c.title).join('; '),
      status: 'ACTIVE',
    });
  }
  workflowSteps.push({
    step: 10,
    title: 'Investment Thesis & Evidence Linking',
    engine: 'investment_theses + thesis_evidence',
    status: 'COMPLETED',
    detail: `Tesis aktif terhubung dengan ${evRows.length} bukti & ${risksNow.length} faktor risiko.`,
  });

  // Step 11: Update 20 Research Sections status & create snapshot
  const missingDataWarnings = [
    ...scorecard.missingDataWarnings,
    ...bmResult.dataWarnings,
    ...valuation.provenance.warnings,
  ];

  for (const sub of RESEARCH_WORKBENCH_SUBMODULES) {
    const secStatus =
      sub.key === 'evidence' && evRows.length === 0
        ? 'NEEDS_EVIDENCE'
        : sub.key === 'report' || sub.key === 'archive'
          ? 'DRAFT'
          : 'COMPLETE';
    await db
      .insert(researchSections)
      .values({
        workspaceId: workspace.id,
        userId: params.userId,
        symbol: sym,
        sectionKey: sub.key,
        title: sub.label,
        status: secStatus,
        summary: sub.description,
        contentJson: { updatedByWorkflow: true },
        evidenceCount: evRows.filter((e) => e.linkedSectionKey === sub.key).length,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [researchSections.workspaceId, researchSections.sectionKey],
        set: {
          status: secStatus,
          evidenceCount: evRows.filter((e) => e.linkedSectionKey === sub.key).length,
          updatedAt: new Date(),
        },
      });
  }

  const snapCode = `RSNAP_${sym}_${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}`;
  const [snapshotRow] = await db
    .insert(companyResearchSnapshots)
    .values({
      workspaceId: workspace.id,
      userId: params.userId,
      symbol: sym,
      snapshotCode: snapCode,
      asOfDate: ctx.lastUpdatedDate,
      marketCapIdr: ctx.marketCapIdr !== null ? ctx.marketCapIdr.toFixed(2) : null,
      lastPrice: ctx.currentPrice.toFixed(4),
      changePct: ctx.changePct.toFixed(4),
      workflowStepsJson: workflowSteps as unknown as Array<Record<string, unknown>>,
      governedMetaJson: {
        priceMeta: ctx.governedPriceMeta,
        financialMeta: ctx.governedFinancials?.governance ?? null,
        excludedFutureFilings: ctx.governedFinancials?.excludedFutureCount ?? 0,
      },
      summaryJson: {
        totalScore: scorecard.totalScore,
        rating: valuation.impliedRating,
        weightedFairValue: valuation.weightedCompositeFairValue,
        upsidePct: valuation.weightedUpsidePct,
        consensusConviction: debate.adjudicatorVerdict.consensusConviction,
      },
      missingDataWarningsJson: missingDataWarnings,
    })
    .returning();

  workflowSteps.push({
    step: 11,
    title: 'Research Snapshot & Versioned State Saved',
    engine: 'company_research_snapshots',
    status: 'COMPLETED',
    detail: `Snapshot ${snapCode} disimpan untuk audit & reproduktifitas.`,
  });

  // Update workspace header metrics
  const [updatedWs] = await db
    .update(researchWorkspaces)
    .set({
      rating: valuation.impliedRating,
      conviction: debate.adjudicatorVerdict.consensusConviction,
      targetPrice: valuation.weightedCompositeFairValue !== null ? valuation.weightedCompositeFairValue.toFixed(4) : workspace.targetPrice,
      lastPrice: ctx.currentPrice.toFixed(4),
      dataQualityStatus: ctx.governedPriceMeta.qualityStatus,
      dataFreshnessLabel: ctx.governedPriceMeta.freshnessStatus,
      lastRunAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(researchWorkspaces.id, workspace.id))
    .returning();

  workflowSteps.push({
    step: 12,
    title: 'Ready for Decision Hub Handoff',
    engine: 'investment_decisions + audit_logs',
    status: 'READY',
    detail: 'Temuan riset siap disetujui & dikirim ke Decision Hub saat analis mengkonfirmasi.',
  });

  // Update snapshot workflowSteps with final 12 steps
  await db
    .update(companyResearchSnapshots)
    .set({ workflowStepsJson: workflowSteps as unknown as Array<Record<string, unknown>> })
    .where(eq(companyResearchSnapshots.id, snapshotRow.id));

  await domainEventBus.publish({
    eventName: 'ResearchWorkflowCompleted',
    actorId: params.userId,
    entityType: 'research_workspace',
    entityId: workspace.id,
    sourceModule: 'INSTITUTIONAL_RESEARCH_WORKBENCH',
    payload: {
      symbol: sym,
      snapshotCode: snapCode,
      score: scorecard.totalScore,
      weightedFairValue: valuation.weightedCompositeFairValue,
    },
  });

  return {
    workspace: updatedWs,
    snapshotCode: snapCode,
    workflowSteps,
  };
}

/**
 * Loads full 20-submodule workspace payload for a symbol & user.
 * Auto-initializes the coordinated workflow once if the symbol has not been researched yet by this user.
 */
export async function getFullResearchWorkspacePayload(params: {
  userId: string;
  symbol: string;
  asOfDate?: string;
}) {
  const sym = params.symbol.trim().toUpperCase().replace(/\.JK$/i, '');
  let wsList = await db
    .select()
    .from(researchWorkspaces)
    .where(and(eq(researchWorkspaces.userId, params.userId), eq(researchWorkspaces.symbol, sym)))
    .limit(1);

  if (wsList.length === 0) {
    await executeCoordinatedResearchWorkflow({
      userId: params.userId,
      symbol: sym,
      asOfDate: params.asOfDate,
    });
    wsList = await db
      .select()
      .from(researchWorkspaces)
      .where(and(eq(researchWorkspaces.userId, params.userId), eq(researchWorkspaces.symbol, sym)))
      .limit(1);
  }

  const workspace = wsList[0];
  const ctx = await loadGovernedCompanyInputs(sym, params.asOfDate);

  const [
    sectionsRows,
    snapshotsRows,
    bmRows,
    segmentsRows,
    scoresRows,
    valRunsRows,
    evidenceRows,
    risksRows,
    catalystsRows,
    debatesRows,
    versionsRows,
    reportsRows,
    thesisRows,
    decisionsRows,
  ] = await Promise.all([
    db.select().from(researchSections).where(eq(researchSections.workspaceId, workspace.id)),
    db.select().from(companyResearchSnapshots).where(eq(companyResearchSnapshots.workspaceId, workspace.id)).orderBy(desc(companyResearchSnapshots.createdAt)).limit(10),
    db.select().from(businessModelAssessments).where(eq(businessModelAssessments.workspaceId, workspace.id)).limit(1),
    db.select().from(segmentAnalysis).where(eq(segmentAnalysis.workspaceId, workspace.id)).orderBy(desc(segmentAnalysis.fiscalYear)),
    db.select().from(fundamentalScores).where(eq(fundamentalScores.workspaceId, workspace.id)).orderBy(desc(fundamentalScores.calculatedAt)).limit(5),
    db.select().from(valuationModelRuns).where(eq(valuationModelRuns.workspaceId, workspace.id)).orderBy(desc(valuationModelRuns.createdAt)).limit(8),
    db.select().from(thesisEvidence).where(eq(thesisEvidence.workspaceId, workspace.id)).orderBy(desc(thesisEvidence.createdAt)),
    db.select().from(thesisRisks).where(eq(thesisRisks.workspaceId, workspace.id)).orderBy(desc(thesisRisks.createdAt)),
    db.select().from(catalystRecords).where(eq(catalystRecords.workspaceId, workspace.id)).orderBy(desc(catalystRecords.createdAt)),
    db.select().from(researchDebates).where(eq(researchDebates.workspaceId, workspace.id)).orderBy(desc(researchDebates.createdAt)).limit(5),
    db.select().from(researchVersions).where(eq(researchVersions.workspaceId, workspace.id)).orderBy(desc(researchVersions.versionNumber)),
    db.select().from(analystReportVersions).where(eq(analystReportVersions.workspaceId, workspace.id)).orderBy(desc(analystReportVersions.createdAt)).limit(12),
    db.select().from(investmentTheses).where(and(eq(investmentTheses.userId, params.userId), eq(investmentTheses.assetId, ctx.asset.id))).orderBy(desc(investmentTheses.updatedAt)).limit(3),
    db.select().from(investmentDecisions).where(and(eq(investmentDecisions.userId, params.userId), eq(investmentDecisions.symbol, sym))).orderBy(desc(investmentDecisions.createdAt)).limit(5),
  ]);

  // Compute live statement diagnostics, moat, earnings quality, macro regime reusing Phase 1/2 engines
  const diagnostics = computeStatementDiagnostics({
    symbol: sym,
    sectorName: ctx.sectorName,
    statements: ctx.statements,
    asOfDate: params.asOfDate,
  });

  const moat = evaluateCompanyMoatAndFiveForces({
    symbol: sym,
    companyName: ctx.asset.name,
    sectorName: ctx.sectorName,
    marketCapIdr: ctx.marketCapIdr,
    businessDescription: ctx.profile?.overview ?? null,
    ratiosHistory: ctx.ratiosHistory,
  });

  const eqByYr = new Map<number, StatementPeriodSnapshot>();
  for (const st of ctx.statements) {
    const existing = eqByYr.get(st.fiscalYear) ?? {
      fiscalYear: st.fiscalYear,
      publicationDate: st.publicationDate ?? `${st.fiscalYear}-12-31`,
      items: {},
    };
    for (const it of st.items) existing.items[it.lineCode] = it.amount;
    eqByYr.set(st.fiscalYear, existing);
  }
  const earningsQuality = computeEarningsQualityAndWorkingCapital({
    symbol: sym,
    sectorName: ctx.sectorName,
    periods: Array.from(eqByYr.values()),
    sourceProvider: ctx.sourceProvider,
  });

  const macroRegime = evaluateMacroRegimeAndScenarios({
    usdIdr: ctx.usdIdr,
    usdIdrChangePct: 0.3,
    biRatePct: 6.0,
    inflationPct: 2.6,
    sbn10yPct: 6.85,
    sbn2yPct: 6.45,
    brentPrice: null,
    brentChangePct: null,
    goldPrice: null,
    ihsgChangePct: null,
    observationDate: ctx.lastUpdatedDate,
  });

  const unifiedEvents = classifyUnifiedEvents({
    dividends: ctx.dividendsList.map((d) => ({
      id: d.id,
      symbol: sym,
      companyName: ctx.asset.name,
      fiscalYear: d.fiscalYear,
      dividendType: d.dividendType,
      dps: Number(d.dps),
      exDate: d.exDate,
      yieldPct: ctx.currentPrice > 0 ? (Number(d.dps) / ctx.currentPrice) * 100 : null,
    })),
    corporateActions: ctx.corporateActionsList.map((c) => ({
      id: c.id,
      symbol: sym,
      companyName: ctx.asset.name,
      actionType: c.actionType,
      effectiveDate: c.effectiveDate,
      description: c.description,
    })),
    economicEvents: [],
    stocksSnapshot: [
      {
        symbol: sym,
        name: ctx.asset.name,
        close: ctx.currentPrice,
        prevClose: ctx.prevClose,
        volume: ctx.stockSummary.volume,
        turnover: ctx.stockSummary.tradingValue,
      },
    ],
    latestMarketDate: ctx.lastUpdatedDate,
    portfolioSymbols: [],
    watchlistSymbols: [],
  });

  const mappedSegments: SegmentLineInput[] = segmentsRows.map((s) => ({
    segmentType: (s.segmentType as 'BUSINESS' | 'GEOGRAPHIC') || 'BUSINESS',
    segmentName: s.segmentName,
    fiscalYear: s.fiscalYear,
    revenueAmount: s.revenueAmount ? Number(s.revenueAmount) : null,
    revenueSharePct: Number(s.revenueSharePct),
    yoyGrowthPct: s.yoyGrowthPct ? Number(s.yoyGrowthPct) : null,
    operatingMarginPct: s.operatingMarginPct ? Number(s.operatingMarginPct) : null,
    capitalAllocationAmount: s.capitalAllocationAmount ? Number(s.capitalAllocationAmount) : null,
    forecastGrowthPct: s.forecastGrowthPct ? Number(s.forecastGrowthPct) : null,
    sourceRef: s.sourceRef,
    dataStatus: (s.dataStatus as SegmentLineInput['dataStatus']) || 'REPORTED',
  }));

  const segmentSummary = summarizeSegmentAnalysis(mappedSegments);

  // Latest stored scorecard + valuation or recompute live
  const latestScoreRow = scoresRows[0];
  const scorecard = computeTransparentFundamentalScorecard({
    stock: ctx.stockSummary,
    ratiosHistory: ctx.ratiosHistory,
    statements: ctx.statements,
    shareholders: ctx.shareholdersList.map((s) => ({
      holderName: s.holderName,
      holderType: s.holderType,
      ownershipPct: Number(s.ownershipPct),
    })),
    auditor: ctx.profile?.auditor ?? null,
    businessDescription: ctx.profile?.overview ?? null,
    marketCapIdr: ctx.marketCapIdr,
    customWeights: (latestScoreRow?.weightsJson as Partial<FundamentalDimensionWeight>) ?? undefined,
  });

  const latestValRow = valRunsRows[0];
  const liveValuation = runUnifiedValuationOrchestrator({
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
    assumptions: (latestValRow?.assumptionsJson as Partial<UnifiedValuationAssumptions>) ?? undefined,
  });

  const bmRow = bmRows[0];
  const businessModel = buildBusinessModelIntelligence({
    symbol: sym,
    companyName: ctx.asset.name,
    sectorName: ctx.sectorName,
    overview: ctx.profile?.overview ?? null,
    competitiveLandscape: ctx.profile?.competitiveLandscape ?? null,
    businessSegments: ctx.profile?.businessSegments ?? [],
    existingOverride: bmRow
      ? {
          productsServices: bmRow.productsServicesJson,
          revenueModel: bmRow.revenueModel,
          costStructure: bmRow.costStructure,
          customerSegments: bmRow.customerSegmentsJson,
          geographicExposure: bmRow.geographicExposureJson as Array<{ region: string; sharePct: number; note: string }>,
          distributionChannels: bmRow.distributionChannelsJson,
          supplierDependencies: bmRow.supplierDependencies,
          competitivePositioning: bmRow.competitivePositioning,
          businessCycle: bmRow.businessCycle as ReturnType<typeof buildBusinessModelIntelligence>['businessCycle'],
          revenueConcentrationNote: bmRow.revenueConcentrationNote,
          narrativeSummary: bmRow.narrativeSummary,
        }
      : null,
  });

  return {
    submodulesDirectory: RESEARCH_WORKBENCH_SUBMODULES,
    workspace,
    companyHeader: {
      symbol: sym,
      companyName: ctx.asset.name,
      exchangeCode: 'IDX',
      sectorName: ctx.sectorName,
      board: ctx.asset.board,
      isSyariah: ctx.asset.isSyariah,
      indicesMembership: ctx.asset.indicesMembership ?? [],
      listingDate: ctx.asset.listingDate,
      marketCapIdr: ctx.marketCapIdr,
      lastPrice: ctx.currentPrice,
      prevClose: ctx.prevClose,
      changePct: ctx.changePct,
      sharesOutstanding: ctx.sharesOutstanding,
      researchStatus: workspace.researchStatus,
      conviction: workspace.conviction,
      rating: workspace.rating,
      targetPrice: workspace.targetPrice ? Number(workspace.targetPrice) : liveValuation.weightedCompositeFairValue,
      lastFinancialUpdate: ctx.governedFinancials?.statements?.[0]?.publicationDate ?? ctx.lastUpdatedDate,
      dataQualityStatus: ctx.governedPriceMeta.qualityStatus,
      dataFreshnessStatus: ctx.governedPriceMeta.freshnessStatus,
      auditor: ctx.profile?.auditor ?? null,
      overview: ctx.profile?.overview ?? null,
    },
    priceSeries: (ctx.governedBars?.bars ?? []).map((b) => ({
      date: b.priceDate,
      close: b.adjustedClose,
      rawClose: b.rawClose,
      volume: b.adjustedVolume,
    })),
    governedMetadata: {
      ohlcv: ctx.governedPriceMeta,
      financials: ctx.governedFinancials?.governance ?? null,
      excludedFutureCount: ctx.governedFinancials?.excludedFutureCount ?? 0,
      revisionsCount: ctx.governedFinancials?.revisions?.length ?? 0,
    },
    businessModel,
    segments: mappedSegments,
    segmentSummary,
    peers: ctx.peerStocks.map((ps) => ({
      symbol: ps.symbol,
      name: ps.name,
      close: ps.close,
      changePct: ps.changePct,
      marketCap: ps.marketCap,
      per: ps.ratios?.per ?? null,
      pbv: ps.ratios?.pbv ?? null,
      roePct: ps.ratios?.roePct ?? null,
      der: ps.ratios?.der ?? null,
      netMarginPct: ps.ratios?.netMarginPct ?? null,
      dividendYieldPct: ps.ratios?.dividendYieldPct ?? null,
    })),
    moatAndFiveForces: moat,
    governance: {
      shareholders: ctx.shareholdersList.map((s) => ({
        holderName: s.holderName,
        holderType: s.holderType,
        shares: Number(s.shares),
        ownershipPct: Number(s.ownershipPct),
        asOfDate: s.asOfDate,
      })),
      management: ctx.profile?.management ?? [],
      auditor: ctx.profile?.auditor ?? null,
      board: ctx.asset.board,
      isSyariah: ctx.asset.isSyariah,
    },
    statements: ctx.statements,
    ratiosHistory: ctx.ratiosHistory,
    statementDiagnostics: diagnostics,
    earningsQuality,
    scorecard,
    valuation: liveValuation,
    valuationRunsHistory: valRunsRows,
    macroRegime,
    eventsIntelligence: unifiedEvents,
    thesis: thesisRows[0] ?? null,
    evidence: evidenceRows,
    risks: risksRows,
    catalysts: catalystsRows,
    latestDebate: debatesRows[0] ?? null,
    debatesHistory: debatesRows,
    sections: sectionsRows,
    snapshots: snapshotsRows,
    versions: versionsRows,
    reports: reportsRows,
    linkedDecisions: decisionsRows,
  };
}

/**
 * Step 12 Cross-Module Integration: Sends approved research findings into Phase 3 Decision Hub
 * (`investment_decisions` + `decision_revisions` + `audit_logs` + domain event bus).
 */
export async function handoffResearchToDecisionHub(params: {
  userId: string;
  symbol: string;
  decisionType: 'BUY' | 'SELL' | 'HOLD' | 'TRIM' | 'REBALANCE' | 'WATCH';
  alternativeChosen: 'PROCEED' | 'CONDUCT_MORE_RESEARCH' | 'WAIT_FOR_CATALYST' | 'REASSESS_VALUATION' | 'REDUCE_EXPOSURE' | 'INCREASE_MONITORING' | 'REJECT' | 'PLACE_UNDER_REVIEW';
  horizon: '1W' | '1M' | '3M' | '6M' | '12M' | 'CUSTOM';
  versionId?: string;
  notes?: string;
}) {
  const payload = await getFullResearchWorkspacePayload({ userId: params.userId, symbol: params.symbol });
  const sym = payload.companyHeader.symbol;
  const currentPrice = payload.companyHeader.lastPrice || 1000;
  const targetPrice = payload.companyHeader.targetPrice ?? payload.valuation.weightedCompositeFairValue ?? Math.round(currentPrice * 1.15);
  const expectedReturnPct = Number((((targetPrice - currentPrice) / Math.max(1, currentPrice)) * 100).toFixed(2));
  const bearFv = payload.valuation.bearDcfFairValue;
  const expectedDownsidePct = bearFv && currentPrice > 0 ? Number((((bearFv - currentPrice) / currentPrice) * 100).toFixed(2)) : -12;

  const thesisText =
    payload.thesis?.entryRationale ||
    `${payload.businessModel.narrativeSummary} Skor fundamental ${payload.scorecard.totalScore}/100 (${payload.scorecard.ratingLabel}).`;

  const verifiedEvidence = payload.evidence.filter((e) => e.verificationStatus === 'VERIFIED');
  const firstRisk = payload.risks[0]?.riskTitle || 'Risiko siklus makro & margin operasional';
  const firstCatalyst = payload.catalysts[0]?.title || 'Rilis kinerja kuartalan berikutnya';

  const baseSnap: Omit<ImmutableDecisionSnapshot, 'snapshotHash'> = {
    capturedAt: new Date().toISOString(),
    symbol: sym,
    marketPrice: currentPrice,
    intrinsicValuePerShare: targetPrice,
    marginOfSafetyPct: payload.valuation.weightedUpsidePct,
    per: payload.ratiosHistory[payload.ratiosHistory.length - 1]?.per ?? null,
    pbv: payload.ratiosHistory[payload.ratiosHistory.length - 1]?.pbv ?? null,
    roePct: payload.ratiosHistory[payload.ratiosHistory.length - 1]?.roePct ?? null,
    portfolioWeightPct: 0,
    macroRegimeLabel: payload.macroRegime.regimeLabel,
    quantSignalDirection: null,
    riskWarningsAtEntry: payload.scorecard.missingDataWarnings.slice(0, 3),
    modelVersionsUsed: payload.valuation.provenance.engineModules,
  };

  const immutableSnapshot: ImmutableDecisionSnapshot = {
    ...baseSnap,
    snapshotHash: computeImmutableSnapshotHash(baseSnap),
  };

  const evidenceFramework: StructuredEvidenceFramework = {
    whatHappened: `Riset Institusional ${sym} diselesaikan pada ${payload.companyHeader.lastFinancialUpdate} dengan rating ${payload.companyHeader.rating}.`,
    whyItHappened: thesisText.slice(0, 480),
    soWhat: `Nilai wajar komposit multi-model Rp ${Math.round(targetPrice).toLocaleString('id-ID')} (upside ${expectedReturnPct}%) & skor fundamental ${payload.scorecard.totalScore}/100.`,
    alternativeExplanation: payload.latestDebate
      ? `Debat Bear/Adjudicator: ${String((payload.latestDebate.adjudicatorVerdictJson as Record<string, unknown>)?.summary ?? 'Terdapat ketidakpastian margin makro.')}`
      : 'Skenario alternatif: pertumbuhan lebih lambat apabila suku bunga bertahan tinggi.',
    risk: firstRisk,
    evidence: `${verifiedEvidence.length} bukti terverifikasi (${verifiedEvidence.slice(0, 2).map((e) => e.claim).join('; ') || 'LK & IDX Feed'})`,
    confidenceExplanation: `Conviction ${payload.companyHeader.conviction} · Cakupan skor fundamental ${payload.scorecard.measuredWeightPct}%.`,
    nextStep: params.notes || `Pantau katalis: ${firstCatalyst}.`,
    epistemicSeparation: {
      verifiedFacts: verifiedEvidence.filter((e) => e.evidenceCategory === 'VERIFIED_FACT').map((e) => e.claim),
      calculatedMetrics: [`Skor Fundamental ${payload.scorecard.totalScore}/100`, `Piotroski ${payload.scorecard.piotroskiFScore ?? '—'}/9`],
      modelOutputs: [`Composite Fair Value Rp ${Math.round(targetPrice).toLocaleString('id-ID')}`],
      statisticalEstimates: [`CAPM WACC ${payload.valuation.capmWacc.effectiveWaccPct}%`],
      aiInterpretations: [],
      userAssumptions: [`Horizon ${params.horizon}`, `Target return ${expectedReturnPct}%`],
    },
  };

  const scorecardDecision = computeWeightedDecisionScorecard({
    evidenceFramework,
    snapshot: immutableSnapshot,
    realizedReturnPct: null,
    expectedReturnPct,
    alternativeChosen: params.alternativeChosen,
  });

  const fiveDim = evaluateDecisionFiveDimensions({
    snapshot: immutableSnapshot,
    currentPrice,
    expectedReturnPct,
    realizedReturnPct: null,
    benchmarkReturnPct: null,
    status: 'READY_FOR_REVIEW',
    thesisStatement: thesisText,
  });

  const [createdDecision] = await db
    .insert(investmentDecisions)
    .values({
      userId: params.userId,
      symbol: sym,
      decisionType: params.decisionType,
      alternativeChosen: params.alternativeChosen,
      status: 'READY_FOR_REVIEW',
      horizon: params.horizon,
      entryPrice: currentPrice.toFixed(4),
      targetPrice: targetPrice.toFixed(4),
      expectedReturnPct: expectedReturnPct.toFixed(4),
      expectedDownsidePct: expectedDownsidePct.toFixed(4),
      confidenceLevel: (payload.companyHeader.conviction as 'HIGH' | 'MEDIUM' | 'LOW') || 'MEDIUM',
      confidencePct: Math.min(95, Math.max(35, Math.round(payload.scorecard.totalScore))),
      thesisStatement: thesisText,
      evidenceFrameworkJson: evidenceFramework as unknown as Record<string, unknown>,
      assumptionsJson: { researchWorkspaceId: payload.workspace.id, valuationAssumptions: payload.valuation.assumptionsUsed },
      initialSnapshotJson: immutableSnapshot as unknown as Record<string, unknown>,
      attributionJson: fiveDim as unknown as Record<string, unknown>,
      scorecardJson: scorecardDecision as unknown as Record<string, unknown>,
      outcomeJson: {},
      approvalStatus: 'PENDING',
    })
    .returning();

  await db.insert(decisionRevisions).values({
    decisionId: createdDecision.id,
    userId: params.userId,
    revisionType: 'CREATED',
    fromStatus: null,
    toStatus: 'READY_FOR_REVIEW',
    payloadJson: {
      source: 'INSTITUTIONAL_RESEARCH_WORKBENCH',
      snapshotHash: immutableSnapshot.snapshotHash,
      evidenceCount: verifiedEvidence.length,
    },
    note: `Dikirim otomatis dari Institutional Research Workbench (${sym}, v${payload.workspace.activeVersion}).`,
  });

  if (params.versionId) {
    await db
      .update(researchVersions)
      .set({ handoffDecisionId: createdDecision.id })
      .where(and(eq(researchVersions.id, params.versionId), eq(researchVersions.userId, params.userId)));
  }

  await db.insert(auditLogs).values({
    userId: params.userId,
    action: 'RESEARCH_HANDOFF_TO_DECISION_HUB',
    entityType: 'investment_decision',
    entityId: createdDecision.id,
    metadata: {
      symbol: sym,
      researchWorkspaceId: payload.workspace.id,
      decisionType: params.decisionType,
      targetPrice,
    },
  });

  await domainEventBus.publish({
    eventName: 'InvestmentDecisionApproved',
    actorId: params.userId,
    entityType: 'investment_decision',
    entityId: createdDecision.id,
    sourceModule: 'INSTITUTIONAL_RESEARCH_WORKBENCH',
    payload: { symbol: sym, action: params.decisionType, handoff: true },
  });

  return {
    decision: createdDecision,
    snapshotHash: immutableSnapshot.snapshotHash,
    evidenceCount: verifiedEvidence.length,
  };
}

export function buildVersionDiff(prevSnapshot: Record<string, unknown> | null, currentAssumptions: Record<string, unknown>, currentFairValue: number | null, currentThesis: string) {
  if (!prevSnapshot) {
    return {
      assumptionsDiff: [] as Array<{ field: string; previous: string; current: string }>,
      valuationChange: { previousFairValue: null as number | null, newFairValue: currentFairValue, deltaPct: null as number | null },
      thesisChange: { changed: false, summary: 'Versi awal riset direkam.' },
    };
  }
  const prevAssump = (prevSnapshot.assumptions ?? {}) as Record<string, unknown>;
  const assumptionsDiff: Array<{ field: string; previous: string; current: string }> = [];
  for (const k of new Set([...Object.keys(prevAssump), ...Object.keys(currentAssumptions)])) {
    const pv = prevAssump[k] !== undefined ? String(prevAssump[k]) : '—';
    const cv = currentAssumptions[k] !== undefined ? String(currentAssumptions[k]) : '—';
    if (pv !== cv) {
      assumptionsDiff.push({ field: k, previous: pv, current: cv });
    }
  }
  const prevFv = typeof prevSnapshot.weightedFairValue === 'number' ? prevSnapshot.weightedFairValue : null;
  const deltaPct = prevFv && currentFairValue && prevFv > 0 ? Number((((currentFairValue - prevFv) / prevFv) * 100).toFixed(2)) : null;
  const prevThesis = String(prevSnapshot.thesisSummary ?? '');
  return {
    assumptionsDiff,
    valuationChange: { previousFairValue: prevFv, newFairValue: currentFairValue, deltaPct },
    thesisChange: {
      changed: prevThesis !== currentThesis,
      summary: prevThesis !== currentThesis ? 'Ringkasan tesis diperbarui dari versi sebelumnya.' : 'Tesis inti tetap konsisten.',
    },
  };
}

export { shaHash };
