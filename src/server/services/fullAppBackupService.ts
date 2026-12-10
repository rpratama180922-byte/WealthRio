import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import { db, getDatabaseRuntimeStatus } from '../../db/index.ts';
import { flushMockDbSnapshotNow } from '../../db/mockDb.ts';
import {
  assets,
  userSettings,
  userPreferences,
  portfolios,
  investmentAccounts,
  transactions,
  cashMovements,
  portfolioTargets,
  watchlists,
  watchlistItems,
  alerts,
  portfolioAlertRules,
  portfolioNotifications,
  customScreeners,
  investmentTheses,
  researchNotes,
  quantStrategies,
  strategyParameters,
  strategyRules,
  backtestConfigs,
  backtestRuns,
  backtestMetrics,
  optimizationRuns,
  walkForwardRuns,
  monteCarloRuns,
  researchExperiments,
  physicsSignalJournal,
  physicsModelRuns,
  digitalTwins,
  digitalTwinSnapshots,
  digitalTwinScenarios,
  knowledgeNodes,
  knowledgeEdges,
  researchWorkflows,
  researchExecutions,
  investmentDecisions,
  decisionRevisions,
  surveillanceThresholds,
  surveillanceAlerts,
  modelRegistryEntries,
  institutionalReportRuns,
  learningFeedbackItems,
  researchWorkspaces,
  researchSections,
  companyResearchSnapshots,
  businessModelAssessments,
  segmentAnalysis,
  fundamentalScores,
  valuationModelRuns,
  thesisEvidence,
  thesisRisks,
  catalystRecords,
  researchDebates,
  researchVersions,
  analystReportVersions,
  auditLogs,
} from '../../db/schema.ts';

export interface FullAppUserInfo {
  id: string;
  uid: string;
  email: string;
  displayName: string | null;
}

function serializeDates<T>(val: T): T {
  if (val instanceof Date) return val.toISOString() as unknown as T;
  if (Array.isArray(val)) return val.map((item) => serializeDates(item)) as unknown as T;
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeDates(v);
    }
    return out as unknown as T;
  }
  return val;
}

function sha256(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function getBackupDir(): string {
  const base = process.env.WEALTHRIO_DATA_DIR
    ? path.resolve(process.env.WEALTHRIO_DATA_DIR)
    : path.resolve(process.cwd(), '.data');
  const dir = path.join(base, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function buildFullAppBackupBundle(user: FullAppUserInfo) {
  const [
    dbStatus,
    assetRows,
    settingsRows,
    prefRows,
    portRows,
    accRows,
    txRows,
    targetRows,
    wlRows,
    alertRows,
    ruleRows,
    notifRows,
    screenerRows,
    thesesRows,
    notesRows,
    qStratRows,
    qConfigRows,
    btRunRows,
    optRows,
    wfRows,
    mcRows,
    expRows,
    physJournalRows,
    physRunRows,
    twinRows,
    twinSnapRows,
    twinScenRows,
    kNodeRows,
    kEdgeRows,
    wfWorkflowRows,
    wfExecRows,
    decisionRows,
    decRevRows,
    survThreshRows,
    survAlertRows,
    modelRegRows,
    instReportRows,
    feedbackRows,
    rwWorkspaceRows,
    rwSectionRows,
    rwSnapRows,
    rwBizRows,
    rwSegRows,
    rwScoreRows,
    rwValRows,
    rwEvRows,
    rwRiskRows,
    rwCatRows,
    rwDebateRows,
    rwVerRows,
    rwReportRows,
  ] = await Promise.all([
    getDatabaseRuntimeStatus(),
    db.select({ id: assets.id, symbol: assets.symbol }).from(assets),
    db.select().from(userSettings).where(eq(userSettings.userId, user.id)),
    db.select().from(userPreferences).where(eq(userPreferences.userId, user.id)),
    db.select().from(portfolios).where(eq(portfolios.userId, user.id)),
    db.select().from(investmentAccounts).where(eq(investmentAccounts.userId, user.id)),
    db.select().from(transactions).where(eq(transactions.userId, user.id)),
    db.select().from(portfolioTargets),
    db.select().from(watchlists).where(eq(watchlists.userId, user.id)),
    db.select().from(alerts).where(eq(alerts.userId, user.id)),
    db.select().from(portfolioAlertRules).where(eq(portfolioAlertRules.userId, user.id)),
    db.select().from(portfolioNotifications).where(eq(portfolioNotifications.userId, user.id)),
    db.select().from(customScreeners).where(eq(customScreeners.userId, user.id)),
    db.select().from(investmentTheses).where(eq(investmentTheses.userId, user.id)),
    db.select().from(researchNotes).where(eq(researchNotes.userId, user.id)),
    db.select().from(quantStrategies).where(eq(quantStrategies.userId, user.id)),
    db.select().from(backtestConfigs).where(eq(backtestConfigs.userId, user.id)),
    db.select().from(backtestRuns).where(eq(backtestRuns.userId, user.id)),
    db.select().from(optimizationRuns).where(eq(optimizationRuns.userId, user.id)),
    db.select().from(walkForwardRuns).where(eq(walkForwardRuns.userId, user.id)),
    db.select().from(monteCarloRuns).where(eq(monteCarloRuns.userId, user.id)),
    db.select().from(researchExperiments).where(eq(researchExperiments.userId, user.id)),
    db.select().from(physicsSignalJournal).where(eq(physicsSignalJournal.userId, user.id)),
    db.select().from(physicsModelRuns).where(eq(physicsModelRuns.userId, user.id)),
    db.select().from(digitalTwins).where(eq(digitalTwins.userId, user.id)),
    db.select().from(digitalTwinSnapshots).where(eq(digitalTwinSnapshots.userId, user.id)),
    db.select().from(digitalTwinScenarios).where(eq(digitalTwinScenarios.userId, user.id)),
    db.select().from(knowledgeNodes).where(eq(knowledgeNodes.userId, user.id)),
    db.select().from(knowledgeEdges).where(eq(knowledgeEdges.userId, user.id)),
    db.select().from(researchWorkflows).where(eq(researchWorkflows.userId, user.id)),
    db.select().from(researchExecutions).where(eq(researchExecutions.userId, user.id)),
    db.select().from(investmentDecisions).where(eq(investmentDecisions.userId, user.id)),
    db.select().from(decisionRevisions).where(eq(decisionRevisions.userId, user.id)),
    db.select().from(surveillanceThresholds).where(eq(surveillanceThresholds.userId, user.id)),
    db.select().from(surveillanceAlerts).where(eq(surveillanceAlerts.userId, user.id)),
    db.select().from(modelRegistryEntries).where(eq(modelRegistryEntries.userId, user.id)),
    db.select().from(institutionalReportRuns).where(eq(institutionalReportRuns.userId, user.id)),
    db.select().from(learningFeedbackItems).where(eq(learningFeedbackItems.userId, user.id)),
    db.select().from(researchWorkspaces).where(eq(researchWorkspaces.userId, user.id)),
    db.select().from(researchSections).where(eq(researchSections.userId, user.id)),
    db.select().from(companyResearchSnapshots).where(eq(companyResearchSnapshots.userId, user.id)),
    db.select().from(businessModelAssessments).where(eq(businessModelAssessments.userId, user.id)),
    db.select().from(segmentAnalysis).where(eq(segmentAnalysis.userId, user.id)),
    db.select().from(fundamentalScores).where(eq(fundamentalScores.userId, user.id)),
    db.select().from(valuationModelRuns).where(eq(valuationModelRuns.userId, user.id)),
    db.select().from(thesisEvidence).where(eq(thesisEvidence.userId, user.id)),
    db.select().from(thesisRisks).where(eq(thesisRisks.userId, user.id)),
    db.select().from(catalystRecords).where(eq(catalystRecords.userId, user.id)),
    db.select().from(researchDebates).where(eq(researchDebates.userId, user.id)),
    db.select().from(researchVersions).where(eq(researchVersions.userId, user.id)),
    db.select().from(analystReportVersions).where(eq(analystReportVersions.userId, user.id)),
  ]);

  const assetSymbolById = new Map(assetRows.map((a) => [a.id, a.symbol]));
  const userPortfolioIds = portRows.map((p) => p.id);
  const userWatchlistIds = wlRows.map((w) => w.id);
  const userQuantStrategyIds = qStratRows.map((q) => q.id);
  const userBtRunIds = btRunRows.map((b) => b.id);

  const [cashRows, wlItemRows, qParamRows, qRuleRows, btMetricRows] = await Promise.all([
    userPortfolioIds.length > 0
      ? db.select().from(cashMovements).where(inArray(cashMovements.portfolioId, userPortfolioIds))
      : Promise.resolve([]),
    userWatchlistIds.length > 0
      ? db.select().from(watchlistItems).where(inArray(watchlistItems.watchlistId, userWatchlistIds))
      : Promise.resolve([]),
    userQuantStrategyIds.length > 0
      ? db.select().from(strategyParameters).where(inArray(strategyParameters.quantStrategyId, userQuantStrategyIds))
      : Promise.resolve([]),
    userQuantStrategyIds.length > 0
      ? db.select().from(strategyRules).where(inArray(strategyRules.quantStrategyId, userQuantStrategyIds))
      : Promise.resolve([]),
    userBtRunIds.length > 0
      ? db.select().from(backtestMetrics).where(inArray(backtestMetrics.runId, userBtRunIds))
      : Promise.resolve([]),
  ]);

  const portIdSet = new Set(userPortfolioIds);
  const filteredTargets = targetRows.filter((t) => portIdSet.has(t.portfolioId));

  const userData = serializeDates({
    userSettings: settingsRows,
    userPreferences: prefRows,
    portfolios: portRows,
    investmentAccounts: accRows,
    transactions: txRows.map((t) => ({
      ...t,
      assetSymbol: t.assetId ? assetSymbolById.get(t.assetId) ?? null : null,
    })),
    cashMovements: cashRows,
    portfolioTargets: filteredTargets.map((t) => ({
      ...t,
      assetSymbol: assetSymbolById.get(t.assetId) ?? null,
    })),
    watchlists: wlRows,
    watchlistItems: wlItemRows.map((w) => ({
      ...w,
      assetSymbol: assetSymbolById.get(w.assetId) ?? null,
    })),
    alerts: alertRows.map((a) => ({
      ...a,
      assetSymbol: assetSymbolById.get(a.assetId) ?? null,
    })),
    portfolioAlertRules: ruleRows.map((r) => ({
      ...r,
      assetSymbol: assetSymbolById.get(r.assetId) ?? null,
    })),
    portfolioNotifications: notifRows.map((n) => ({
      ...n,
      assetSymbol: assetSymbolById.get(n.assetId) ?? n.symbol ?? null,
    })),
    customScreeners: screenerRows,
    investmentTheses: thesesRows.map((t) => ({
      ...t,
      assetSymbol: t.assetId ? assetSymbolById.get(t.assetId) ?? null : null,
    })),
    researchNotes: notesRows.map((n) => ({
      ...n,
      assetSymbol: n.assetId ? assetSymbolById.get(n.assetId) ?? null : null,
    })),
    quantStrategies: qStratRows,
    strategyParameters: qParamRows,
    strategyRules: qRuleRows,
    backtestConfigs: qConfigRows,
    backtestRuns: btRunRows,
    backtestMetrics: btMetricRows,
    optimizationRuns: optRows,
    walkForwardRuns: wfRows,
    monteCarloRuns: mcRows,
    researchExperiments: expRows,
    physicsSignalJournal: physJournalRows,
    physicsModelRuns: physRunRows,
    digitalTwins: twinRows,
    digitalTwinSnapshots: twinSnapRows,
    digitalTwinScenarios: twinScenRows,
    knowledgeNodes: kNodeRows,
    knowledgeEdges: kEdgeRows,
    researchWorkflows: wfWorkflowRows,
    researchExecutions: wfExecRows,
    investmentDecisions: decisionRows,
    decisionRevisions: decRevRows,
    surveillanceThresholds: survThreshRows,
    surveillanceAlerts: survAlertRows,
    modelRegistryEntries: modelRegRows,
    institutionalReportRuns: instReportRows,
    learningFeedbackItems: feedbackRows,
    researchWorkspaces: rwWorkspaceRows,
    researchSections: rwSectionRows,
    companyResearchSnapshots: rwSnapRows,
    businessModelAssessments: rwBizRows,
    segmentAnalysis: rwSegRows,
    fundamentalScores: rwScoreRows,
    valuationModelRuns: rwValRows,
    thesisEvidence: rwEvRows,
    thesisRisks: rwRiskRows,
    catalystRecords: rwCatRows,
    researchDebates: rwDebateRows,
    researchVersions: rwVerRows,
    analystReportVersions: rwReportRows,
  });

  const tableCounts: Record<string, number> = {};
  let totalRecords = 0;
  for (const [key, list] of Object.entries(userData)) {
    const cnt = Array.isArray(list) ? list.length : 0;
    tableCounts[key] = cnt;
    totalRecords += cnt;
  }

  const exportedAt = new Date().toISOString();
  const checksumSha256 = sha256(userData);

  return {
    schemaVersion: 'wealthrio-full-backup-v2',
    appName: 'WealthRio Terminal',
    exportedAt,
    storageMode: dbStatus.mode,
    user: {
      id: user.id,
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
    },
    summary: {
      totalRecords,
      tableCounts,
      portfoliosCount: portRows.length,
      transactionsCount: txRows.length,
      watchlistsCount: wlRows.length,
      thesesCount: thesesRows.length,
      notesCount: notesRows.length,
      quantStrategiesCount: qStratRows.length,
      researchWorkspacesCount: rwWorkspaceRows.length,
    },
    checksumSha256,
    userData,
  };
}

export async function saveLocalAppState(
  user: FullAppUserInfo,
  clientState?: Record<string, unknown>
) {
  const bundle = await buildFullAppBackupBundle(user);
  const fullDocument = {
    ...bundle,
    ...(clientState ? { clientState } : {}),
  };
  const flushedMockSnapshot = flushMockDbSnapshotNow();

  const backupDir = getBackupDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `WealthRio_LocalSave_${stamp}.json`;
  const targetPath = path.join(backupDir, fileName);
  fs.writeFileSync(targetPath, JSON.stringify(fullDocument, null, 2), 'utf8');

  try {
    await db.insert(auditLogs).values({
      userId: user.id,
      action: 'SAVE_APP_DATA_LOCAL',
      entityType: 'app_backup',
      entityId: user.id,
      metadata: {
        fileName,
        totalRecords: bundle.summary.totalRecords,
        checksumSha256: bundle.checksumSha256,
        flushedMockSnapshot,
      },
    });
  } catch {
    // non-fatal audit log
  }

  return {
    ok: true,
    savedAt: bundle.exportedAt,
    storageMode: bundle.storageMode,
    flushedMockSnapshot,
    fileName,
    checksumSha256: bundle.checksumSha256,
    summary: bundle.summary,
  };
}

function asDate(v: unknown, fallback = new Date()): Date {
  if (v instanceof Date) return v;
  if (typeof v === 'string' || typeof v === 'number') {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return fallback;
}

function asOptionalDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return v;
  if (typeof v === 'string' || typeof v === 'number') {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

function asDateStr(v: unknown, fallback = new Date().toISOString().slice(0, 10)): string {
  if (typeof v === 'string' && v.trim()) {
    return v.slice(0, 10);
  }
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  return fallback;
}

export async function restoreFullAppBackup(user: FullAppUserInfo, rawPayload: Record<string, unknown>) {
  const isV2 =
    rawPayload.schemaVersion === 'wealthrio-full-backup-v2' &&
    rawPayload.userData &&
    typeof rawPayload.userData === 'object';
  const isLegacyV1 = Array.isArray(rawPayload.portfolios) && !isV2;

  if (!isV2 && !isLegacyV1) {
    throw new Error('Format file cadangan tidak dikenali. Gunakan file backup JSON resmi WealthRio.');
  }

  const assetRows = await db.select({ id: assets.id, symbol: assets.symbol }).from(assets);
  const assetIdBySymbol = new Map(assetRows.map((a) => [a.symbol.toUpperCase(), a.id]));
  const assetIdSet = new Set(assetRows.map((a) => a.id));

  const resolveAssetId = (rawAssetId: unknown, rawSymbol: unknown): string | null => {
    if (typeof rawSymbol === 'string' && rawSymbol.trim()) {
      const bySym = assetIdBySymbol.get(rawSymbol.trim().toUpperCase());
      if (bySym) return bySym;
    }
    if (typeof rawAssetId === 'string' && assetIdSet.has(rawAssetId)) {
      return rawAssetId;
    }
    return null;
  };

  const dataObj = isV2
    ? (rawPayload.userData as Record<string, unknown[]>)
    : {
        portfolios: (rawPayload.portfolios as unknown[]) ?? [],
        investmentTheses: (rawPayload.theses as unknown[]) ?? [],
        researchNotes: (rawPayload.notes as unknown[]) ?? [],
        watchlists: (rawPayload.watchlists as unknown[]) ?? [],
      };

  const getArr = (key: string): Record<string, unknown>[] =>
    Array.isArray(dataObj[key])
      ? (dataObj[key].filter((x) => x && typeof x === 'object') as Record<string, unknown>[])
      : [];

  const restoredCounts: Record<string, number> = {};

  await db.transaction(async (tx) => {
    // Clear current user's workspace records cleanly before restoring snapshot
    await tx.delete(researchWorkspaces).where(eq(researchWorkspaces.userId, user.id));
    await tx.delete(digitalTwins).where(eq(digitalTwins.userId, user.id));
    await tx.delete(knowledgeEdges).where(eq(knowledgeEdges.userId, user.id));
    await tx.delete(knowledgeNodes).where(eq(knowledgeNodes.userId, user.id));
    await tx.delete(researchExecutions).where(eq(researchExecutions.userId, user.id));
    await tx.delete(researchWorkflows).where(eq(researchWorkflows.userId, user.id));
    await tx.delete(decisionRevisions).where(eq(decisionRevisions.userId, user.id));
    await tx.delete(investmentDecisions).where(eq(investmentDecisions.userId, user.id));
    await tx.delete(surveillanceAlerts).where(eq(surveillanceAlerts.userId, user.id));
    await tx.delete(surveillanceThresholds).where(eq(surveillanceThresholds.userId, user.id));
    await tx.delete(modelRegistryEntries).where(eq(modelRegistryEntries.userId, user.id));
    await tx.delete(institutionalReportRuns).where(eq(institutionalReportRuns.userId, user.id));
    await tx.delete(learningFeedbackItems).where(eq(learningFeedbackItems.userId, user.id));
    await tx.delete(physicsSignalJournal).where(eq(physicsSignalJournal.userId, user.id));
    await tx.delete(physicsModelRuns).where(eq(physicsModelRuns.userId, user.id));
    await tx.delete(researchExperiments).where(eq(researchExperiments.userId, user.id));
    await tx.delete(optimizationRuns).where(eq(optimizationRuns.userId, user.id));
    await tx.delete(walkForwardRuns).where(eq(walkForwardRuns.userId, user.id));
    await tx.delete(monteCarloRuns).where(eq(monteCarloRuns.userId, user.id));
    await tx.delete(backtestRuns).where(eq(backtestRuns.userId, user.id));
    await tx.delete(backtestConfigs).where(eq(backtestConfigs.userId, user.id));
    await tx.delete(quantStrategies).where(eq(quantStrategies.userId, user.id));
    await tx.delete(portfolioNotifications).where(eq(portfolioNotifications.userId, user.id));
    await tx.delete(portfolioAlertRules).where(eq(portfolioAlertRules.userId, user.id));
    await tx.delete(alerts).where(eq(alerts.userId, user.id));
    await tx.delete(customScreeners).where(eq(customScreeners.userId, user.id));
    await tx.delete(researchNotes).where(eq(researchNotes.userId, user.id));
    await tx.delete(investmentTheses).where(eq(investmentTheses.userId, user.id));
    await tx.delete(watchlists).where(eq(watchlists.userId, user.id));
    await tx.delete(portfolios).where(eq(portfolios.userId, user.id));

    // 1. User settings
    const settingsArr = getArr('userSettings');
    if (settingsArr.length > 0) {
      const s = settingsArr[0];
      await tx.delete(userSettings).where(eq(userSettings.userId, user.id));
      await tx.insert(userSettings).values({
        userId: user.id,
        baseCurrency: String(s.baseCurrency ?? 'IDR'),
        costBasisMethod: String(s.costBasisMethod ?? 'AVG_COST'),
        allowShortPositions: Boolean(s.allowShortPositions ?? false),
        defaultBuyFeePct: String(s.defaultBuyFeePct ?? '0.001500'),
        defaultSellFeePct: String(s.defaultSellFeePct ?? '0.002500'),
        dividendTaxPct: String(s.dividendTaxPct ?? '0.100000'),
        riskMaxVolatilityPct: String(s.riskMaxVolatilityPct ?? '25.0000'),
        riskMaxSingleStockPct: String(s.riskMaxSingleStockPct ?? '25.0000'),
        riskMaxSectorPct: String(s.riskMaxSectorPct ?? '40.0000'),
        riskMaxDrawdownPct: String(s.riskMaxDrawdownPct ?? '20.0000'),
      });
      restoredCounts.userSettings = 1;
    }

    // 2. User preferences
    const prefsArr = getArr('userPreferences');
    if (prefsArr.length > 0) {
      const p = prefsArr[0];
      await tx.delete(userPreferences).where(eq(userPreferences.userId, user.id));
      await tx.insert(userPreferences).values({
        userId: user.id,
        theme: String(p.theme ?? 'dark'),
        language: String(p.language ?? 'id'),
        dashboardLayout: (p.dashboardLayout as Record<string, unknown>) ?? {},
        technicalConfigs: (p.technicalConfigs as Record<string, unknown>) ?? {},
      });
      restoredCounts.userPreferences = 1;
    }

    // 3. Portfolios & nested legacy items
    const portfolioIdMap = new Map<string, string>();
    const accountIdMap = new Map<string, string>();
    const txIdMap = new Map<string, string>();
    const portsArr = getArr('portfolios');
    let portCount = 0;
    let legacyTxCount = 0;
    let legacyAccCount = 0;
    let legacyTargetCount = 0;

    for (const rawPort of portsArr) {
      const oldId = typeof rawPort.id === 'string' ? rawPort.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      portfolioIdMap.set(oldId, newId);

      await tx.insert(portfolios).values({
        id: newId,
        userId: user.id,
        name: String(rawPort.name ?? 'Portofolio Utama'),
        description: typeof rawPort.description === 'string' ? rawPort.description : null,
        strategyType: String(rawPort.strategyType ?? 'CORE_VALUE'),
        baseCurrency: String(rawPort.baseCurrency ?? 'IDR'),
        costBasisMethod: String(rawPort.costBasisMethod ?? 'AVG_COST'),
        benchmarkSymbol: String(rawPort.benchmarkSymbol ?? '^JKSE'),
        isDefault: Boolean(rawPort.isDefault),
        notes: typeof rawPort.notes === 'string' ? rawPort.notes : null,
        createdAt: asDate(rawPort.createdAt),
        updatedAt: asDate(rawPort.updatedAt),
      });
      portCount++;

      if (isLegacyV1) {
        if (Array.isArray(rawPort.accounts)) {
          for (const a of rawPort.accounts as Record<string, unknown>[]) {
            const newAccId = crypto.randomUUID();
            if (typeof a.id === 'string') accountIdMap.set(a.id, newAccId);
            await tx.insert(investmentAccounts).values({
              id: newAccId,
              userId: user.id,
              portfolioId: newId,
              brokerName: String(a.brokerName ?? 'Sekuritas'),
              accountCode: typeof a.accountCode === 'string' ? a.accountCode : null,
              rdnBank: typeof a.rdnBank === 'string' ? a.rdnBank : null,
              buyFeePct: String(a.buyFeePct ?? '0.001500'),
              sellFeePct: String(a.sellFeePct ?? '0.002500'),
            });
            legacyAccCount++;
          }
        }
        if (Array.isArray(rawPort.targets)) {
          for (const t of rawPort.targets as Record<string, unknown>[]) {
            const assetId = resolveAssetId(t.assetId, t.symbol);
            if (!assetId) continue;
            await tx.insert(portfolioTargets).values({
              portfolioId: newId,
              assetId,
              targetWeightPct: String(t.targetWeightPct ?? 0),
            });
            legacyTargetCount++;
          }
        }
        if (Array.isArray(rawPort.transactions)) {
          for (const t of rawPort.transactions as Record<string, unknown>[]) {
            const assetId = resolveAssetId(t.assetId, t.symbol);
            const units = Number(t.units ?? 0);
            const price = Number(t.price ?? 0);
            const fee = Number(t.feeAmount ?? 0);
            const tax = Number(t.taxAmount ?? 0);
            const gross = units * price;
            await tx.insert(transactions).values({
              userId: user.id,
              portfolioId: newId,
              assetId,
              txType: String(t.txType ?? 'BUY'),
              txDate: asDate(t.txDate),
              units: units.toFixed(4),
              price: price.toFixed(4),
              grossAmount: gross.toFixed(4),
              feeAmount: fee.toFixed(4),
              taxAmount: tax.toFixed(4),
              netAmount: (gross + fee + tax).toFixed(4),
              splitRatio: t.splitRatio ? String(t.splitRatio) : null,
              notes: typeof t.notes === 'string' ? t.notes : null,
            });
            legacyTxCount++;
          }
        }
      }
    }
    restoredCounts.portfolios = portCount;

    if (isV2) {
      let accCount = 0;
      for (const a of getArr('investmentAccounts')) {
        const mappedPortId = typeof a.portfolioId === 'string' ? portfolioIdMap.get(a.portfolioId) : undefined;
        if (!mappedPortId) continue;
        const oldAccId = typeof a.id === 'string' ? a.id : crypto.randomUUID();
        const newAccId = crypto.randomUUID();
        accountIdMap.set(oldAccId, newAccId);
        await tx.insert(investmentAccounts).values({
          id: newAccId,
          userId: user.id,
          portfolioId: mappedPortId,
          brokerName: String(a.brokerName ?? 'Sekuritas'),
          accountCode: typeof a.accountCode === 'string' ? a.accountCode : null,
          rdnBank: typeof a.rdnBank === 'string' ? a.rdnBank : null,
          buyFeePct: String(a.buyFeePct ?? '0.001500'),
          sellFeePct: String(a.sellFeePct ?? '0.002500'),
          isSyariah: Boolean(a.isSyariah),
          createdAt: asDate(a.createdAt),
        });
        accCount++;
      }
      restoredCounts.investmentAccounts = accCount;

      let txCount = 0;
      for (const t of getArr('transactions')) {
        const mappedPortId = typeof t.portfolioId === 'string' ? portfolioIdMap.get(t.portfolioId) : undefined;
        if (!mappedPortId) continue;
        const oldTxId = typeof t.id === 'string' ? t.id : crypto.randomUUID();
        const newTxId = crypto.randomUUID();
        txIdMap.set(oldTxId, newTxId);
        const assetId = resolveAssetId(t.assetId, t.assetSymbol);
        await tx.insert(transactions).values({
          id: newTxId,
          userId: user.id,
          portfolioId: mappedPortId,
          accountId: typeof t.accountId === 'string' ? accountIdMap.get(t.accountId) ?? null : null,
          assetId,
          txType: String(t.txType ?? 'BUY'),
          txDate: asDate(t.txDate),
          units: String(t.units ?? '0'),
          price: String(t.price ?? '0'),
          grossAmount: String(t.grossAmount ?? '0'),
          feeAmount: String(t.feeAmount ?? '0'),
          taxAmount: String(t.taxAmount ?? '0'),
          netAmount: String(t.netAmount ?? '0'),
          currency: String(t.currency ?? 'IDR'),
          splitRatio: t.splitRatio != null ? String(t.splitRatio) : null,
          referenceCode: typeof t.referenceCode === 'string' ? t.referenceCode : null,
          notes: typeof t.notes === 'string' ? t.notes : null,
          createdAt: asDate(t.createdAt),
        });
        txCount++;
      }
      restoredCounts.transactions = txCount;

      let cashCount = 0;
      for (const c of getArr('cashMovements')) {
        const mappedPortId = typeof c.portfolioId === 'string' ? portfolioIdMap.get(c.portfolioId) : undefined;
        if (!mappedPortId) continue;
        await tx.insert(cashMovements).values({
          portfolioId: mappedPortId,
          accountId: typeof c.accountId === 'string' ? accountIdMap.get(c.accountId) ?? null : null,
          transactionId: typeof c.transactionId === 'string' ? txIdMap.get(c.transactionId) ?? null : null,
          movementType: String(c.movementType ?? 'CREDIT'),
          amount: String(c.amount ?? '0'),
          currency: String(c.currency ?? 'IDR'),
          movementDate: asDate(c.movementDate),
          description: typeof c.description === 'string' ? c.description : null,
        });
        cashCount++;
      }
      restoredCounts.cashMovements = cashCount;

      let targetCount = 0;
      const targetSeen = new Set<string>();
      for (const t of getArr('portfolioTargets')) {
        const mappedPortId = typeof t.portfolioId === 'string' ? portfolioIdMap.get(t.portfolioId) : undefined;
        const assetId = resolveAssetId(t.assetId, t.assetSymbol);
        if (!mappedPortId || !assetId) continue;
        const pairKey = `${mappedPortId}:${assetId}`;
        if (targetSeen.has(pairKey)) continue;
        targetSeen.add(pairKey);
        await tx.insert(portfolioTargets).values({
          portfolioId: mappedPortId,
          assetId,
          targetWeightPct: String(t.targetWeightPct ?? '0'),
          updatedAt: asDate(t.updatedAt),
        });
        targetCount++;
      }
      restoredCounts.portfolioTargets = targetCount;
    } else {
      restoredCounts.investmentAccounts = legacyAccCount;
      restoredCounts.transactions = legacyTxCount;
      restoredCounts.portfolioTargets = legacyTargetCount;
    }

    // 4. Watchlists & items
    const wlIdMap = new Map<string, string>();
    let wlCount = 0;
    let wlItemCount = 0;
    for (const w of getArr('watchlists')) {
      const oldWlId = typeof w.id === 'string' ? w.id : crypto.randomUUID();
      const newWlId = crypto.randomUUID();
      wlIdMap.set(oldWlId, newWlId);
      await tx.insert(watchlists).values({
        id: newWlId,
        userId: user.id,
        name: String(w.name ?? 'Watchlist Utama'),
        description: typeof w.description === 'string' ? w.description : null,
        createdAt: asDate(w.createdAt),
      });
      wlCount++;
    }
    const wlItemSeen = new Set<string>();
    for (const item of getArr('watchlistItems')) {
      const mappedWlId = typeof item.watchlistId === 'string' ? wlIdMap.get(item.watchlistId) : undefined;
      const assetId = resolveAssetId(item.assetId, item.assetSymbol);
      if (!mappedWlId || !assetId) continue;
      const pairKey = `${mappedWlId}:${assetId}`;
      if (wlItemSeen.has(pairKey)) continue;
      wlItemSeen.add(pairKey);
      await tx.insert(watchlistItems).values({
        watchlistId: mappedWlId,
        assetId,
        targetBuyPrice: item.targetBuyPrice != null ? String(item.targetBuyPrice) : null,
        targetSellPrice: item.targetSellPrice != null ? String(item.targetSellPrice) : null,
        note: typeof item.note === 'string' ? item.note : null,
        addedAt: asDate(item.addedAt),
      });
      wlItemCount++;
    }
    restoredCounts.watchlists = wlCount;
    restoredCounts.watchlistItems = wlItemCount;

    // 5. Alerts & Portfolio Alert Rules & Notifications
    let alertCount = 0;
    for (const a of getArr('alerts')) {
      const assetId = resolveAssetId(a.assetId, a.assetSymbol);
      if (!assetId) continue;
      await tx.insert(alerts).values({
        userId: user.id,
        assetId,
        conditionType: String(a.conditionType ?? 'PRICE_ABOVE'),
        thresholdValue: String(a.thresholdValue ?? '0'),
        isTriggered: Boolean(a.isTriggered),
        triggeredAt: asOptionalDate(a.triggeredAt),
        isActive: a.isActive !== false,
        createdAt: asDate(a.createdAt),
      });
      alertCount++;
    }
    restoredCounts.alerts = alertCount;

    const ruleIdMap = new Map<string, string>();
    let ruleCount = 0;
    for (const r of getArr('portfolioAlertRules')) {
      const mappedPortId = typeof r.portfolioId === 'string' ? portfolioIdMap.get(r.portfolioId) : undefined;
      const assetId = resolveAssetId(r.assetId, r.assetSymbol ?? r.symbol);
      if (!mappedPortId || !assetId) continue;
      const oldId = typeof r.id === 'string' ? r.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      ruleIdMap.set(oldId, newId);
      await tx.insert(portfolioAlertRules).values({
        id: newId,
        userId: user.id,
        portfolioId: mappedPortId,
        assetId,
        direction: String(r.direction ?? 'DROP_BELOW'),
        metric: String(r.metric ?? 'PRICE'),
        thresholdValue: String(r.thresholdValue ?? '0'),
        cooldownMinutes: Number(r.cooldownMinutes ?? 60),
        isActive: r.isActive !== false,
        lastTriggeredAt: asOptionalDate(r.lastTriggeredAt),
        lastEvaluatedAt: asOptionalDate(r.lastEvaluatedAt),
        note: typeof r.note === 'string' ? r.note : null,
        createdAt: asDate(r.createdAt),
        updatedAt: asDate(r.updatedAt),
      });
      ruleCount++;
    }
    restoredCounts.portfolioAlertRules = ruleCount;

    let notifCount = 0;
    for (const n of getArr('portfolioNotifications')) {
      const mappedPortId = typeof n.portfolioId === 'string' ? portfolioIdMap.get(n.portfolioId) : undefined;
      const mappedRuleId = typeof n.ruleId === 'string' ? ruleIdMap.get(n.ruleId) : undefined;
      const assetId = resolveAssetId(n.assetId, n.assetSymbol ?? n.symbol);
      if (!mappedPortId || !mappedRuleId || !assetId) continue;
      await tx.insert(portfolioNotifications).values({
        userId: user.id,
        portfolioId: mappedPortId,
        ruleId: mappedRuleId,
        assetId,
        symbol: String(n.symbol ?? n.assetSymbol ?? 'IDX'),
        direction: String(n.direction ?? 'DROP_BELOW'),
        metric: String(n.metric ?? 'PRICE'),
        thresholdValue: String(n.thresholdValue ?? '0'),
        observedPrice: String(n.observedPrice ?? '0'),
        observedPnlPct: n.observedPnlPct != null ? String(n.observedPnlPct) : null,
        severity: String(n.severity ?? 'warning'),
        title: String(n.title ?? 'Notifikasi Portofolio'),
        message: String(n.message ?? ''),
        isRead: Boolean(n.isRead),
        readAt: asOptionalDate(n.readAt),
        triggeredAt: asDate(n.triggeredAt),
      });
      notifCount++;
    }
    restoredCounts.portfolioNotifications = notifCount;

    // 6. Custom screeners
    let screenerCount = 0;
    for (const sc of getArr('customScreeners')) {
      await tx.insert(customScreeners).values({
        userId: user.id,
        name: String(sc.name ?? 'Screener Tersimpan'),
        description: typeof sc.description === 'string' ? sc.description : null,
        logicOperator: String(sc.logicOperator ?? 'AND'),
        conditions: Array.isArray(sc.conditions) ? (sc.conditions as Record<string, unknown>[]) : [],
        customFormula: typeof sc.customFormula === 'string' ? sc.customFormula : null,
        createdAt: asDate(sc.createdAt),
      });
      screenerCount++;
    }
    restoredCounts.customScreeners = screenerCount;

    // 7. Theses & Research notes
    const thesisIdMap = new Map<string, string>();
    let thesesCount = 0;
    for (const th of getArr('investmentTheses')) {
      const oldId = typeof th.id === 'string' ? th.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      thesisIdMap.set(oldId, newId);
      await tx.insert(investmentTheses).values({
        id: newId,
        userId: user.id,
        assetId: resolveAssetId(th.assetId, th.assetSymbol),
        portfolioId: typeof th.portfolioId === 'string' ? portfolioIdMap.get(th.portfolioId) ?? null : null,
        title: String(th.title ?? 'Tesis Investasi'),
        conviction: String(th.conviction ?? 'MEDIUM'),
        horizon: String(th.horizon ?? '1-3 Tahun'),
        targetPrice: th.targetPrice != null ? String(th.targetPrice) : null,
        entryRationale: String(th.entryRationale ?? ''),
        exitRationale: typeof th.exitRationale === 'string' ? th.exitRationale : null,
        riskFactors: String(th.riskFactors ?? ''),
        catalysts: typeof th.catalysts === 'string' ? th.catalysts : null,
        status: String(th.status ?? 'ACTIVE'),
        createdAt: asDate(th.createdAt),
        updatedAt: asDate(th.updatedAt),
      });
      thesesCount++;
    }
    restoredCounts.investmentTheses = thesesCount;

    let notesCount = 0;
    for (const n of getArr('researchNotes')) {
      await tx.insert(researchNotes).values({
        userId: user.id,
        thesisId: typeof n.thesisId === 'string' ? thesisIdMap.get(n.thesisId) ?? null : null,
        assetId: resolveAssetId(n.assetId, n.assetSymbol),
        portfolioId: typeof n.portfolioId === 'string' ? portfolioIdMap.get(n.portfolioId) ?? null : null,
        transactionId: typeof n.transactionId === 'string' ? txIdMap.get(n.transactionId) ?? null : null,
        title: String(n.title ?? 'Catatan Riset'),
        category: String(n.category ?? 'RESEARCH'),
        content: String(n.content ?? ''),
        tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
        createdAt: asDate(n.createdAt),
        updatedAt: asDate(n.updatedAt),
      });
      notesCount++;
    }
    restoredCounts.researchNotes = notesCount;

    // 8. Quant strategies, parameters, rules, configs, backtests, optimization, WF, MC, experiments
    const qStratIdMap = new Map<string, string>();
    const slugSeen = new Set<string>();
    let qStratCount = 0;
    for (const qs of getArr('quantStrategies')) {
      const oldId = typeof qs.id === 'string' ? qs.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      let slug = String(qs.slug ?? `strategy-${newId.slice(0, 8)}`);
      if (slugSeen.has(slug)) slug = `${slug}-${newId.slice(0, 6)}`;
      slugSeen.add(slug);
      qStratIdMap.set(oldId, newId);
      await tx.insert(quantStrategies).values({
        id: newId,
        userId: user.id,
        legacyStrategyId: null,
        name: String(qs.name ?? 'Strategi Kuantitatif'),
        slug,
        category: String(qs.category ?? 'MOMENTUM'),
        universeDefault: String(qs.universeDefault ?? qs.universe ?? 'LQ45'),
        description: typeof qs.description === 'string' ? qs.description : null,
        entryRules: Array.isArray(qs.entryRules) ? (qs.entryRules as Record<string, unknown>[]) : [],
        exitRules: Array.isArray(qs.exitRules) ? (qs.exitRules as Record<string, unknown>[]) : [],
        riskRules: (qs.riskRules as Record<string, unknown>) ?? {},
        activeVersion: Number(qs.activeVersion ?? qs.version ?? 1),
        isTemplate: Boolean(qs.isTemplate),
        createdAt: asDate(qs.createdAt),
        updatedAt: asDate(qs.updatedAt),
      });
      qStratCount++;
    }
    restoredCounts.quantStrategies = qStratCount;

    const paramSeen = new Set<string>();
    for (const sp of getArr('strategyParameters')) {
      const mappedStratId = typeof sp.quantStrategyId === 'string' ? qStratIdMap.get(sp.quantStrategyId) : undefined;
      if (!mappedStratId) continue;
      const paramKey = String(sp.paramKey ?? 'param');
      const uniq = `${mappedStratId}:${paramKey}`;
      if (paramSeen.has(uniq)) continue;
      paramSeen.add(uniq);
      await tx.insert(strategyParameters).values({
        quantStrategyId: mappedStratId,
        strategyVersionId: null,
        paramKey,
        paramLabel: String(sp.paramLabel ?? paramKey),
        paramType: String(sp.paramType ?? 'NUMBER'),
        defaultValue: String(sp.defaultValue ?? '0'),
        minValue: sp.minValue != null ? String(sp.minValue) : null,
        maxValue: sp.maxValue != null ? String(sp.maxValue) : null,
        stepValue: sp.stepValue != null ? String(sp.stepValue) : null,
        enumValues: Array.isArray(sp.enumValues) ? sp.enumValues.map(String) : [],
        createdAt: asDate(sp.createdAt),
      });
    }

    for (const sr of getArr('strategyRules')) {
      const mappedStratId = typeof sr.quantStrategyId === 'string' ? qStratIdMap.get(sr.quantStrategyId) : undefined;
      if (!mappedStratId) continue;
      await tx.insert(strategyRules).values({
        quantStrategyId: mappedStratId,
        strategyVersionId: null,
        ruleGroup: String(sr.ruleGroup ?? 'ENTRY_LONG'),
        logicOperator: String(sr.logicOperator ?? 'AND'),
        dslVersion: String(sr.dslVersion ?? '1.0'),
        ruleJson: (sr.ruleJson as Record<string, unknown>) ?? {},
        isActive: sr.isActive !== false,
        sortOrder: Number(sr.sortOrder ?? 0),
        createdAt: asDate(sr.createdAt),
      });
    }

    for (const bc of getArr('backtestConfigs')) {
      await tx.insert(backtestConfigs).values({
        userId: user.id,
        quantStrategyId: typeof bc.quantStrategyId === 'string' ? qStratIdMap.get(bc.quantStrategyId) ?? null : null,
        name: String(bc.name ?? 'Konfigurasi Backtest'),
        mode: String(bc.mode ?? 'SINGLE_ASSET'),
        timeframe: String(bc.timeframe ?? '1D'),
        executionTiming: String(bc.executionTiming ?? 'NEXT_BAR_OPEN'),
        positionSizingMode: String(bc.positionSizingMode ?? 'PERCENT_EQUITY'),
        costModel: (bc.costModel as Record<string, unknown>) ?? {},
        riskModel: (bc.riskModel as Record<string, unknown>) ?? {},
        createdAt: asDate(bc.createdAt),
        updatedAt: asDate(bc.updatedAt),
      });
    }

    const btRunIdMap = new Map<string, string>();
    let btRunCount = 0;
    for (const br of getArr('backtestRuns')) {
      const oldId = typeof br.id === 'string' ? br.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      btRunIdMap.set(oldId, newId);
      await tx.insert(backtestRuns).values({
        id: newId,
        userId: user.id,
        strategyId: null,
        strategyVersionId: null,
        quantStrategyId: typeof br.quantStrategyId === 'string' ? qStratIdMap.get(br.quantStrategyId) ?? null : null,
        name: String(br.name ?? 'Backtest Run'),
        mode: String(br.mode ?? 'SINGLE_ASSET'),
        strategyType: String(br.strategyType ?? 'MOMENTUM'),
        universe: String(br.universe ?? 'LQ45'),
        timeframe: String(br.timeframe ?? '1D'),
        startDate: asDateStr(br.startDate),
        endDate: asDateStr(br.endDate),
        initialCapital: String(br.initialCapital ?? '100000000'),
        engineVersion: String(br.engineVersion ?? 'py-quant-2.0.0'),
        dataSnapshotId: typeof br.dataSnapshotId === 'string' ? br.dataSnapshotId : null,
        parameters: (br.parameters as Record<string, unknown>) ?? {},
        dataReferences: (br.dataReferences as Record<string, unknown>) ?? {},
        status: String(br.status ?? 'COMPLETED'),
        createdAt: asDate(br.createdAt),
      });
      btRunCount++;
    }
    restoredCounts.backtestRuns = btRunCount;

    for (const bm of getArr('backtestMetrics')) {
      const mappedRunId = typeof bm.runId === 'string' ? btRunIdMap.get(bm.runId) : undefined;
      if (!mappedRunId) continue;
      await tx.insert(backtestMetrics).values({
        runId: mappedRunId,
        totalReturnPct: String(bm.totalReturnPct ?? '0'),
        cagrPct: String(bm.cagrPct ?? '0'),
        annualReturnPct: String(bm.annualReturnPct ?? '0'),
        benchmarkReturnPct: String(bm.benchmarkReturnPct ?? '0'),
        excessReturnPct: String(bm.excessReturnPct ?? '0'),
        volatilityPct: String(bm.volatilityPct ?? '0'),
        sharpeRatio: String(bm.sharpeRatio ?? '0'),
        sortinoRatio: String(bm.sortinoRatio ?? '0'),
        maxDrawdownPct: String(bm.maxDrawdownPct ?? '0'),
        calmarRatio: String(bm.calmarRatio ?? '0'),
        winRatePct: String(bm.winRatePct ?? '0'),
        profitFactor: String(bm.profitFactor ?? '0'),
        numTrades: Number(bm.numTrades ?? 0),
        turnoverPct: String(bm.turnoverPct ?? '0'),
        extendedAnalytics: (bm.extendedAnalytics as Record<string, unknown>) ?? {},
      });
    }

    for (const opt of getArr('optimizationRuns')) {
      await tx.insert(optimizationRuns).values({
        userId: user.id,
        quantStrategyId: typeof opt.quantStrategyId === 'string' ? qStratIdMap.get(opt.quantStrategyId) ?? null : null,
        strategyVersionId: null,
        name: String(opt.name ?? 'Optimasi'),
        method: String(opt.method ?? 'GRID'),
        universe: String(opt.universe ?? 'LQ45'),
        startDate: asDateStr(opt.startDate),
        endDate: asDateStr(opt.endDate),
        objectiveMetric: String(opt.objectiveMetric ?? 'SHARPE_RATIO'),
        paramGrid: (opt.paramGrid as Record<string, unknown>) ?? {},
        bestParams: (opt.bestParams as Record<string, unknown>) ?? {},
        bestScore: opt.bestScore != null ? String(opt.bestScore) : null,
        candidatesEvaluated: Number(opt.candidatesEvaluated ?? 0),
        resultsSummary: Array.isArray(opt.resultsSummary) ? (opt.resultsSummary as Record<string, unknown>[]) : [],
        status: String(opt.status ?? 'COMPLETED'),
        createdAt: asDate(opt.createdAt),
        completedAt: asOptionalDate(opt.completedAt),
      });
    }

    for (const wf of getArr('walkForwardRuns')) {
      await tx.insert(walkForwardRuns).values({
        userId: user.id,
        quantStrategyId: typeof wf.quantStrategyId === 'string' ? qStratIdMap.get(wf.quantStrategyId) ?? null : null,
        name: String(wf.name ?? 'Walk-Forward'),
        windowMode: String(wf.windowMode ?? 'ROLLING'),
        foldsCount: Number(wf.foldsCount ?? 4),
        inSamplePct: String(wf.inSamplePct ?? '60'),
        validationPct: String(wf.validationPct ?? '20'),
        outOfSamplePct: String(wf.outOfSamplePct ?? '20'),
        objectiveMetric: String(wf.objectiveMetric ?? 'SHARPE_RATIO'),
        overfittingRisk: String(wf.overfittingRisk ?? 'LOW'),
        summary: (wf.summary as Record<string, unknown>) ?? {},
        foldsResult: Array.isArray(wf.foldsResult) ? (wf.foldsResult as Record<string, unknown>[]) : [],
        status: String(wf.status ?? 'COMPLETED'),
        createdAt: asDate(wf.createdAt),
      });
    }

    for (const mc of getArr('monteCarloRuns')) {
      await tx.insert(monteCarloRuns).values({
        userId: user.id,
        backtestRunId: typeof mc.backtestRunId === 'string' ? btRunIdMap.get(mc.backtestRunId) ?? null : null,
        method: String(mc.method ?? 'TRADE_BOOTSTRAP'),
        iterations: Number(mc.iterations ?? 1000),
        seed: Number(mc.seed ?? 42),
        ruinThresholdPct: String(mc.ruinThresholdPct ?? '30'),
        riskOfRuinPct: String(mc.riskOfRuinPct ?? '0'),
        percentiles: (mc.percentiles as Record<string, unknown>) ?? {},
        distribution: (mc.distribution as Record<string, unknown>) ?? {},
        createdAt: asDate(mc.createdAt),
      });
    }

    for (const exp of getArr('researchExperiments')) {
      await tx.insert(researchExperiments).values({
        userId: user.id,
        quantStrategyId: typeof exp.quantStrategyId === 'string' ? qStratIdMap.get(exp.quantStrategyId) ?? null : null,
        strategyVersionId: null,
        backtestRunId: typeof exp.backtestRunId === 'string' ? btRunIdMap.get(exp.backtestRunId) ?? null : null,
        title: String(exp.title ?? 'Eksperimen Riset'),
        hypothesis: String(exp.hypothesis ?? ''),
        universe: String(exp.universe ?? 'LQ45'),
        startDate: asDateStr(exp.startDate),
        endDate: asDateStr(exp.endDate),
        seed: Number(exp.seed ?? 42),
        dataHash: String(exp.dataHash ?? 'restored'),
        configSnapshot: (exp.configSnapshot as Record<string, unknown>) ?? {},
        metricsSnapshot: (exp.metricsSnapshot as Record<string, unknown>) ?? {},
        conclusion: typeof exp.conclusion === 'string' ? exp.conclusion : null,
        status: String(exp.status ?? 'REGISTERED'),
        createdAt: asDate(exp.createdAt),
        updatedAt: asDate(exp.updatedAt),
      });
    }

    // 9. Physics signal journal & model runs
    let physJournalCount = 0;
    for (const pj of getArr('physicsSignalJournal')) {
      await tx.insert(physicsSignalJournal).values({
        userId: user.id,
        symbol: String(pj.symbol ?? 'BBCA'),
        horizonKey: String(pj.horizonKey ?? '120m'),
        targetPct: String(pj.targetPct ?? '2.00'),
        signalState: String(pj.signalState ?? 'WATCH'),
        regime: String(pj.regime ?? 'TRENDING'),
        mci: String(pj.mci ?? '0'),
        mspi: String(pj.mspi ?? '0'),
        calibratedProbPct: String(pj.calibratedProbPct ?? '50'),
        expectedNetReturnPct: String(pj.expectedNetReturnPct ?? '0'),
        entryPrice: String(pj.entryPrice ?? '0'),
        stopLoss: String(pj.stopLoss ?? '0'),
        takeProfit1: String(pj.takeProfit1 ?? '0'),
        takeProfit2: String(pj.takeProfit2 ?? '0'),
        recommendedStyle: String(pj.recommendedStyle ?? 'BALANCED'),
        dataBasis: String(pj.dataBasis ?? 'HISTORICAL_DAILY_OHLCV'),
        researchOnly: pj.researchOnly !== false,
        outcomeStatus: String(pj.outcomeStatus ?? 'OPEN'),
        realizedReturnPct: pj.realizedReturnPct != null ? String(pj.realizedReturnPct) : null,
        notes: typeof pj.notes === 'string' ? pj.notes : null,
        snapshotJson: (pj.snapshotJson as Record<string, unknown>) ?? {},
        createdAt: asDate(pj.createdAt),
        evaluatedAt: asOptionalDate(pj.evaluatedAt),
      });
      physJournalCount++;
    }
    restoredCounts.physicsSignalJournal = physJournalCount;

    for (const pm of getArr('physicsModelRuns')) {
      await tx.insert(physicsModelRuns).values({
        userId: user.id,
        modelVersionId: String(pm.modelVersionId ?? 'v1'),
        engineVersion: String(pm.engineVersion ?? 'physics-v1'),
        horizonBars: Number(pm.horizonBars ?? 3),
        targetPct: String(pm.targetPct ?? '2.00'),
        totalSamples: Number(pm.totalSamples ?? 0),
        validationGatePassed: Boolean(pm.validationGatePassed),
        isActive: pm.isActive !== false,
        brierScore: String(pm.brierScore ?? '0.2500'),
        precisionScore: String(pm.precisionScore ?? '0.0000'),
        diagnosticsJson: (pm.diagnosticsJson as Record<string, unknown>) ?? {},
        createdAt: asDate(pm.createdAt),
      });
    }

    // 10. Digital Twins, Knowledge Graph, Workflows
    const twinIdMap = new Map<string, string>();
    const twinSeen = new Set<string>();
    for (const dt of getArr('digitalTwins')) {
      const entityType = String(dt.entityType ?? 'COMPANY');
      const entityId = String(dt.entityId ?? crypto.randomUUID());
      const key = `${entityType}:${entityId}`;
      if (twinSeen.has(key)) continue;
      twinSeen.add(key);
      const oldId = typeof dt.id === 'string' ? dt.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      twinIdMap.set(oldId, newId);
      await tx.insert(digitalTwins).values({
        id: newId,
        userId: user.id,
        entityType,
        entityId,
        name: String(dt.name ?? entityId),
        currentVersion: Number(dt.currentVersion ?? 1),
        validationStatus: String(dt.validationStatus ?? 'VERIFIED'),
        sourceRefsJson: Array.isArray(dt.sourceRefsJson) ? dt.sourceRefsJson.map(String) : [],
        assumptionsJson: (dt.assumptionsJson as Record<string, unknown>) ?? {},
        modelRefsJson: Array.isArray(dt.modelRefsJson) ? dt.modelRefsJson.map(String) : [],
        stateJson: (dt.stateJson as Record<string, unknown>) ?? {},
        lastSyncedAt: asDate(dt.lastSyncedAt),
        createdAt: asDate(dt.createdAt),
        updatedAt: asDate(dt.updatedAt),
      });
    }

    const twinSnapSeen = new Set<string>();
    for (const dts of getArr('digitalTwinSnapshots')) {
      const mappedTwinId = typeof dts.twinId === 'string' ? twinIdMap.get(dts.twinId) : undefined;
      if (!mappedTwinId) continue;
      const version = Number(dts.version ?? 1);
      const key = `${mappedTwinId}:${version}`;
      if (twinSnapSeen.has(key)) continue;
      twinSnapSeen.add(key);
      await tx.insert(digitalTwinSnapshots).values({
        twinId: mappedTwinId,
        userId: user.id,
        version,
        dataHash: String(dts.dataHash ?? 'restored'),
        stateJson: (dts.stateJson as Record<string, unknown>) ?? {},
        assumptionsJson: (dts.assumptionsJson as Record<string, unknown>) ?? {},
        sourceRefsJson: Array.isArray(dts.sourceRefsJson) ? dts.sourceRefsJson.map(String) : [],
        createdBy: String(dts.createdBy ?? 'system'),
        createdAt: asDate(dts.createdAt),
      });
    }

    for (const sc of getArr('digitalTwinScenarios')) {
      const mappedTwinId = typeof sc.twinId === 'string' ? twinIdMap.get(sc.twinId) : undefined;
      if (!mappedTwinId) continue;
      await tx.insert(digitalTwinScenarios).values({
        twinId: mappedTwinId,
        userId: user.id,
        scenarioType: String(sc.scenarioType ?? 'COMPANY'),
        caseKind: String(sc.caseKind ?? 'USER_DEFINED'),
        name: String(sc.name ?? 'Scenario'),
        estimationMode: String(sc.estimationMode ?? 'DETERMINISTIC'),
        version: String(sc.version ?? 'dt-sim-3.0.0'),
        shocksJson: (sc.shocksJson as Record<string, unknown>) ?? {},
        outputsJson: (sc.outputsJson as Record<string, unknown>) ?? {},
        validationMetaJson: (sc.validationMetaJson as Record<string, unknown>) ?? {},
        createdAt: asDate(sc.createdAt),
      });
    }

    const kNodeSeen = new Set<string>();
    for (const kn of getArr('knowledgeNodes')) {
      const nodeKey = String(kn.nodeKey ?? crypto.randomUUID());
      if (kNodeSeen.has(nodeKey)) continue;
      kNodeSeen.add(nodeKey);
      await tx.insert(knowledgeNodes).values({
        userId: user.id,
        nodeKey,
        nodeType: String(kn.nodeType ?? 'COMPANY'),
        label: String(kn.label ?? nodeKey),
        entityId: typeof kn.entityId === 'string' ? kn.entityId : null,
        metadataJson: (kn.metadataJson as Record<string, unknown>) ?? {},
        createdAt: asDate(kn.createdAt),
      });
    }

    const kEdgeSeen = new Set<string>();
    for (const ke of getArr('knowledgeEdges')) {
      const edgeKey = String(ke.edgeKey ?? crypto.randomUUID());
      if (kEdgeSeen.has(edgeKey)) continue;
      kEdgeSeen.add(edgeKey);
      await tx.insert(knowledgeEdges).values({
        userId: user.id,
        edgeKey,
        sourceNodeKey: String(ke.sourceNodeKey ?? ''),
        targetNodeKey: String(ke.targetNodeKey ?? ''),
        relationType: String(ke.relationType ?? 'RELATED_TO'),
        weight: String(ke.weight ?? '1.0000'),
        confidence: String(ke.confidence ?? '0.8500'),
        sourceRef: String(ke.sourceRef ?? 'restored'),
        evidence: String(ke.evidence ?? ''),
        validFrom: asDateStr(ke.validFrom, '2020-01-01'),
        validTo: ke.validTo ? asDateStr(ke.validTo) : null,
        status: String(ke.status ?? 'ACTIVE'),
        verificationStatus: String(ke.verificationStatus ?? 'VERIFIED'),
        createdAt: asDate(ke.createdAt),
      });
    }

    const wfIdMap = new Map<string, string>();
    for (const rw of getArr('researchWorkflows')) {
      const oldId = typeof rw.id === 'string' ? rw.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      wfIdMap.set(oldId, newId);
      await tx.insert(researchWorkflows).values({
        id: newId,
        userId: user.id,
        name: String(rw.name ?? 'Workflow Riset'),
        objective: String(rw.objective ?? ''),
        templateCode: typeof rw.templateCode === 'string' ? rw.templateCode : null,
        inputEntitiesJson: Array.isArray(rw.inputEntitiesJson) ? rw.inputEntitiesJson.map(String) : [],
        agentSequenceJson: Array.isArray(rw.agentSequenceJson) ? rw.agentSequenceJson.map(String) : [],
        toolsJson: Array.isArray(rw.toolsJson) ? rw.toolsJson.map(String) : [],
        outputFormat: String(rw.outputFormat ?? 'INSTITUTIONAL_MEMO_ID'),
        approvalRequired: rw.approvalRequired !== false,
        isTemplate: Boolean(rw.isTemplate),
        createdAt: asDate(rw.createdAt),
      });
    }

    for (const re of getArr('researchExecutions')) {
      await tx.insert(researchExecutions).values({
        userId: user.id,
        workflowId: typeof re.workflowId === 'string' ? wfIdMap.get(re.workflowId) ?? null : null,
        symbol: String(re.symbol ?? 'BBCA'),
        objective: String(re.objective ?? ''),
        provider: String(re.provider ?? 'GROUNDED_DETERMINISTIC'),
        modelId: String(re.modelId ?? 'wealthrio-quant-ai'),
        promptVersion: String(re.promptVersion ?? 'research-v3.0'),
        toolsCalledJson: Array.isArray(re.toolsCalledJson) ? (re.toolsCalledJson as Record<string, unknown>[]) : [],
        sourcesJson: Array.isArray(re.sourcesJson) ? (re.sourcesJson as Record<string, unknown>[]) : [],
        calculationsJson: (re.calculationsJson as Record<string, unknown>) ?? {},
        outputMarkdown: String(re.outputMarkdown ?? ''),
        sectionsJson: Array.isArray(re.sectionsJson) ? (re.sectionsJson as Record<string, unknown>[]) : [],
        validationJson: (re.validationJson as Record<string, unknown>) ?? {},
        confidenceLabel: String(re.confidenceLabel ?? 'SEDANG'),
        confidenceBasisJson: (re.confidenceBasisJson as Record<string, unknown>) ?? {},
        auditMetaJson: (re.auditMetaJson as Record<string, unknown>) ?? {},
        status: String(re.status ?? 'COMPLETED'),
        createdAt: asDate(re.createdAt),
      });
    }

    // 11. Investment decisions & revisions
    const decIdMap = new Map<string, string>();
    let decCount = 0;
    for (const d of getArr('investmentDecisions')) {
      const oldId = typeof d.id === 'string' ? d.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      decIdMap.set(oldId, newId);
      await tx.insert(investmentDecisions).values({
        id: newId,
        userId: user.id,
        portfolioId: typeof d.portfolioId === 'string' ? portfolioIdMap.get(d.portfolioId) ?? null : null,
        symbol: String(d.symbol ?? 'BBCA'),
        decisionType: String(d.decisionType ?? 'BUY'),
        alternativeChosen: String(d.alternativeChosen ?? 'PROCEED'),
        status: String(d.status ?? 'ACTIVE'),
        horizon: String(d.horizon ?? '3M'),
        reviewDate: d.reviewDate ? asDateStr(d.reviewDate) : null,
        entryPrice: d.entryPrice != null ? String(d.entryPrice) : null,
        targetPrice: d.targetPrice != null ? String(d.targetPrice) : null,
        expectedReturnPct: String(d.expectedReturnPct ?? '15.0000'),
        expectedDownsidePct: String(d.expectedDownsidePct ?? '-10.0000'),
        confidenceLevel: String(d.confidenceLevel ?? 'MEDIUM'),
        confidencePct: Number(d.confidencePct ?? 70),
        thesisStatement: String(d.thesisStatement ?? d.rationale ?? ''),
        evidenceFrameworkJson: (d.evidenceFrameworkJson as Record<string, unknown>) ?? {},
        assumptionsJson: (d.assumptionsJson as Record<string, unknown>) ?? {},
        initialSnapshotJson: (d.initialSnapshotJson as Record<string, unknown>) ?? {},
        attributionJson: (d.attributionJson as Record<string, unknown>) ?? {},
        scorecardJson: (d.scorecardJson as Record<string, unknown>) ?? {},
        outcomeJson: (d.outcomeJson as Record<string, unknown>) ?? {},
        approvalStatus: String(d.approvalStatus ?? 'PENDING'),
        decidedAt: asDate(d.decidedAt),
        createdAt: asDate(d.createdAt),
        updatedAt: asDate(d.updatedAt),
      });
      decCount++;
    }
    restoredCounts.investmentDecisions = decCount;

    for (const dr of getArr('decisionRevisions')) {
      const mappedDecId = typeof dr.decisionId === 'string' ? decIdMap.get(dr.decisionId) : undefined;
      if (!mappedDecId) continue;
      await tx.insert(decisionRevisions).values({
        decisionId: mappedDecId,
        userId: user.id,
        revisionType: String(dr.revisionType ?? 'CREATED'),
        fromStatus: typeof dr.fromStatus === 'string' ? dr.fromStatus : null,
        toStatus: typeof dr.toStatus === 'string' ? dr.toStatus : null,
        payloadJson: (dr.payloadJson as Record<string, unknown>) ?? {},
        note: String(dr.note ?? ''),
        createdAt: asDate(dr.createdAt),
      });
    }

    // 12. Surveillance, Model Registry, Institutional Reports, Learning Feedback
    const threshSeen = new Set<string>();
    for (const st of getArr('surveillanceThresholds')) {
      const metricCode = String(st.metricCode ?? crypto.randomUUID());
      if (threshSeen.has(metricCode)) continue;
      threshSeen.add(metricCode);
      await tx.insert(surveillanceThresholds).values({
        userId: user.id,
        category: String(st.category ?? 'PORTFOLIO'),
        metricCode,
        metricLabel: String(st.metricLabel ?? metricCode),
        moderateThreshold: String(st.moderateThreshold ?? '0'),
        highThreshold: String(st.highThreshold ?? '0'),
        criticalThreshold: String(st.criticalThreshold ?? '0'),
        enabled: st.enabled !== false,
        notes: typeof st.notes === 'string' ? st.notes : null,
        updatedAt: asDate(st.updatedAt),
      });
    }

    for (const sa of getArr('surveillanceAlerts')) {
      await tx.insert(surveillanceAlerts).values({
        userId: user.id,
        category: String(sa.category ?? 'PORTFOLIO'),
        entitySymbol: String(sa.entitySymbol ?? 'BBCA'),
        metricCode: String(sa.metricCode ?? 'RISK'),
        currentValue: String(sa.currentValue ?? '0'),
        baselineValue: sa.baselineValue != null ? String(sa.baselineValue) : null,
        thresholdValue: String(sa.thresholdValue ?? '0'),
        severity: String(sa.severity ?? 'MODERATE'),
        detectionMethod: String(sa.detectionMethod ?? 'THRESHOLD'),
        sourceRef: String(sa.sourceRef ?? 'restored'),
        modelVersion: String(sa.modelVersion ?? 'surv-v3.0'),
        explanation: String(sa.explanation ?? ''),
        recommendedInvestigation: String(sa.recommendedInvestigation ?? ''),
        status: String(sa.status ?? 'OPEN'),
        assignedTo: typeof sa.assignedTo === 'string' ? sa.assignedTo : null,
        falsePositive: Boolean(sa.falsePositive),
        notesHistoryJson: Array.isArray(sa.notesHistoryJson) ? (sa.notesHistoryJson as Record<string, unknown>[]) : [],
        acknowledgedAt: asOptionalDate(sa.acknowledgedAt),
        resolvedAt: asOptionalDate(sa.resolvedAt),
        createdAt: asDate(sa.createdAt),
        updatedAt: asDate(sa.updatedAt),
      });
    }

    const modelSeen = new Set<string>();
    for (const mr of getArr('modelRegistryEntries')) {
      const modelId = String(mr.modelId ?? crypto.randomUUID());
      if (modelSeen.has(modelId)) continue;
      modelSeen.add(modelId);
      await tx.insert(modelRegistryEntries).values({
        userId: user.id,
        modelId,
        name: String(mr.name ?? modelId),
        category: String(mr.category ?? 'QUANTITATIVE'),
        owner: String(mr.owner ?? 'analyst'),
        purpose: String(mr.purpose ?? ''),
        methodology: String(mr.methodology ?? ''),
        version: String(mr.version ?? '1.0.0'),
        codeRef: String(mr.codeRef ?? 'src/'),
        lifecycleStatus: String(mr.lifecycleStatus ?? 'PRODUCTION'),
        riskClass: String(mr.riskClass ?? 'TIER_2_MODERATE'),
        validationStatus: String(mr.validationStatus ?? 'VALIDATED'),
        approvalStatus: String(mr.approvalStatus ?? 'APPROVED'),
        modelCardJson: (mr.modelCardJson as Record<string, unknown>) ?? {},
        validationHistoryJson: Array.isArray(mr.validationHistoryJson) ? (mr.validationHistoryJson as Record<string, unknown>[]) : [],
        monitoringJson: (mr.monitoringJson as Record<string, unknown>) ?? {},
        changeLogJson: Array.isArray(mr.changeLogJson) ? (mr.changeLogJson as Record<string, unknown>[]) : [],
        lastReviewDate: mr.lastReviewDate ? asDateStr(mr.lastReviewDate) : null,
        nextReviewDate: mr.nextReviewDate ? asDateStr(mr.nextReviewDate) : null,
        updatedAt: asDate(mr.updatedAt),
      });
    }

    for (const ir of getArr('institutionalReportRuns')) {
      await tx.insert(institutionalReportRuns).values({
        userId: user.id,
        reportType: String(ir.reportType ?? 'PORTFOLIO'),
        title: String(ir.title ?? 'Laporan Institusional'),
        symbol: typeof ir.symbol === 'string' ? ir.symbol : null,
        portfolioId: typeof ir.portfolioId === 'string' ? portfolioIdMap.get(ir.portfolioId) ?? null : null,
        format: String(ir.format ?? 'JSON'),
        configJson: (ir.configJson as Record<string, unknown>) ?? {},
        reportPayloadJson: (ir.reportPayloadJson as Record<string, unknown>) ?? {},
        warningsJson: Array.isArray(ir.warningsJson) ? ir.warningsJson.map(String) : [],
        sourceSnapshotJson: (ir.sourceSnapshotJson as Record<string, unknown>) ?? {},
        createdAt: asDate(ir.createdAt),
      });
    }

    for (const lf of getArr('learningFeedbackItems')) {
      await tx.insert(learningFeedbackItems).values({
        userId: user.id,
        sourceType: String(lf.sourceType ?? 'DECISION_OUTCOME'),
        decisionId: typeof lf.decisionId === 'string' ? decIdMap.get(lf.decisionId) ?? null : null,
        modelId: typeof lf.modelId === 'string' ? lf.modelId : null,
        entitySymbol: String(lf.entitySymbol ?? 'BBCA'),
        errorCategory: String(lf.errorCategory ?? 'FORECAST_ERROR'),
        forecastSummary: String(lf.forecastSummary ?? ''),
        actualSummary: String(lf.actualSummary ?? ''),
        rootCauseNote: String(lf.rootCauseNote ?? ''),
        recommendedAction: String(lf.recommendedAction ?? ''),
        targetArea: String(lf.targetArea ?? 'RESEARCH_CHECKLIST'),
        approvalStatus: String(lf.approvalStatus ?? 'PENDING_REVIEW'),
        approvedBy: typeof lf.approvedBy === 'string' ? lf.approvedBy : null,
        approvedAt: asOptionalDate(lf.approvedAt),
        createdAt: asDate(lf.createdAt),
      });
    }

    // 13. Research workspaces & all child tables
    const rwIdMap = new Map<string, string>();
    const rwSymbolSeen = new Set<string>();
    let rwCount = 0;
    for (const rw of getArr('researchWorkspaces')) {
      const symbol = String(rw.symbol ?? 'BBCA').toUpperCase();
      if (rwSymbolSeen.has(symbol)) continue;
      rwSymbolSeen.add(symbol);
      const oldId = typeof rw.id === 'string' ? rw.id : crypto.randomUUID();
      const newId = crypto.randomUUID();
      rwIdMap.set(oldId, newId);
      await tx.insert(researchWorkspaces).values({
        id: newId,
        userId: user.id,
        symbol,
        companyName: String(rw.companyName ?? 'Emiten BEI'),
        exchangeCode: String(rw.exchangeCode ?? 'IDX'),
        sectorName: String(rw.sectorName ?? 'Keuangan'),
        researchStatus: String(rw.researchStatus ?? rw.status ?? 'IN_PROGRESS'),
        conviction: String(rw.conviction ?? 'MEDIUM'),
        rating: String(rw.rating ?? 'HOLD'),
        targetPrice: rw.targetPrice != null ? String(rw.targetPrice) : null,
        lastPrice: rw.lastPrice != null ? String(rw.lastPrice) : null,
        dataQualityStatus: String(rw.dataQualityStatus ?? 'VALID'),
        dataFreshnessLabel: String(rw.dataFreshnessLabel ?? 'RECENTLY_UPDATED'),
        activeVersion: Number(rw.activeVersion ?? 1),
        lastRunAt: asDate(rw.lastRunAt),
        metadataJson: (rw.metadataJson as Record<string, unknown>) ?? {},
        createdAt: asDate(rw.createdAt),
        updatedAt: asDate(rw.updatedAt),
      });
      rwCount++;
    }
    restoredCounts.researchWorkspaces = rwCount;

    const rwSecSeen = new Set<string>();
    for (const rs of getArr('researchSections')) {
      const mappedWsId = typeof rs.workspaceId === 'string' ? rwIdMap.get(rs.workspaceId) : undefined;
      if (!mappedWsId) continue;
      const sectionKey = String(rs.sectionKey ?? 'thesis');
      const key = `${mappedWsId}:${sectionKey}`;
      if (rwSecSeen.has(key)) continue;
      rwSecSeen.add(key);
      await tx.insert(researchSections).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(rs.symbol ?? 'BBCA'),
        sectionKey,
        title: String(rs.title ?? sectionKey),
        status: String(rs.status ?? 'DRAFT'),
        summary: String(rs.summary ?? ''),
        contentJson: (rs.contentJson as Record<string, unknown>) ?? {},
        evidenceCount: Number(rs.evidenceCount ?? 0),
        updatedAt: asDate(rs.updatedAt),
      });
    }

    for (const snap of getArr('companyResearchSnapshots')) {
      const mappedWsId = typeof snap.workspaceId === 'string' ? rwIdMap.get(snap.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(companyResearchSnapshots).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(snap.symbol ?? 'BBCA'),
        snapshotCode: String(snap.snapshotCode ?? `SNAP-${Date.now()}`),
        asOfDate: asDateStr(snap.asOfDate),
        marketCapIdr: snap.marketCapIdr != null ? String(snap.marketCapIdr) : null,
        lastPrice: snap.lastPrice != null ? String(snap.lastPrice) : null,
        changePct: snap.changePct != null ? String(snap.changePct) : null,
        workflowStepsJson: Array.isArray(snap.workflowStepsJson) ? (snap.workflowStepsJson as Record<string, unknown>[]) : [],
        governedMetaJson: (snap.governedMetaJson as Record<string, unknown>) ?? {},
        summaryJson: (snap.summaryJson as Record<string, unknown>) ?? {},
        missingDataWarningsJson: Array.isArray(snap.missingDataWarningsJson) ? snap.missingDataWarningsJson.map(String) : [],
        createdAt: asDate(snap.createdAt),
      });
    }

    const bizSeen = new Set<string>();
    for (const bm of getArr('businessModelAssessments')) {
      const mappedWsId = typeof bm.workspaceId === 'string' ? rwIdMap.get(bm.workspaceId) : undefined;
      if (!mappedWsId || bizSeen.has(mappedWsId)) continue;
      bizSeen.add(mappedWsId);
      await tx.insert(businessModelAssessments).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(bm.symbol ?? 'BBCA'),
        productsServicesJson: Array.isArray(bm.productsServicesJson) ? bm.productsServicesJson.map(String) : [],
        revenueModel: String(bm.revenueModel ?? ''),
        costStructure: String(bm.costStructure ?? ''),
        customerSegmentsJson: Array.isArray(bm.customerSegmentsJson) ? bm.customerSegmentsJson.map(String) : [],
        geographicExposureJson: Array.isArray(bm.geographicExposureJson) ? (bm.geographicExposureJson as Record<string, unknown>[]) : [],
        distributionChannelsJson: Array.isArray(bm.distributionChannelsJson) ? bm.distributionChannelsJson.map(String) : [],
        supplierDependencies: String(bm.supplierDependencies ?? ''),
        competitivePositioning: String(bm.competitivePositioning ?? ''),
        businessCycle: String(bm.businessCycle ?? 'SECULAR_GROWTH'),
        revenueConcentrationNote: String(bm.revenueConcentrationNote ?? ''),
        narrativeSummary: String(bm.narrativeSummary ?? ''),
        evidenceCategory: String(bm.evidenceCategory ?? 'ANALYST_ASSUMPTION'),
        updatedAt: asDate(bm.updatedAt),
      });
    }

    for (const seg of getArr('segmentAnalysis')) {
      const mappedWsId = typeof seg.workspaceId === 'string' ? rwIdMap.get(seg.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(segmentAnalysis).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(seg.symbol ?? 'BBCA'),
        segmentType: String(seg.segmentType ?? 'BUSINESS'),
        segmentName: String(seg.segmentName ?? 'Segmen'),
        fiscalYear: Number(seg.fiscalYear ?? new Date().getFullYear()),
        revenueAmount: seg.revenueAmount != null ? String(seg.revenueAmount) : null,
        revenueSharePct: String(seg.revenueSharePct ?? '0'),
        yoyGrowthPct: seg.yoyGrowthPct != null ? String(seg.yoyGrowthPct) : null,
        operatingMarginPct: seg.operatingMarginPct != null ? String(seg.operatingMarginPct) : null,
        capitalAllocationAmount: seg.capitalAllocationAmount != null ? String(seg.capitalAllocationAmount) : null,
        forecastGrowthPct: seg.forecastGrowthPct != null ? String(seg.forecastGrowthPct) : null,
        sourceRef: String(seg.sourceRef ?? 'IDX_ANNUAL_REPORT'),
        dataStatus: String(seg.dataStatus ?? 'REPORTED'),
        updatedAt: asDate(seg.updatedAt),
      });
    }

    for (const fsRow of getArr('fundamentalScores')) {
      const mappedWsId = typeof fsRow.workspaceId === 'string' ? rwIdMap.get(fsRow.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(fundamentalScores).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(fsRow.symbol ?? 'BBCA'),
        totalScore: String(fsRow.totalScore ?? '0'),
        ratingLabel: String(fsRow.ratingLabel ?? 'AVERAGE'),
        weightsJson: (fsRow.weightsJson as Record<string, number>) ?? {},
        dimensionsJson: Array.isArray(fsRow.dimensionsJson) ? (fsRow.dimensionsJson as Record<string, unknown>[]) : [],
        piotroskiFScore: fsRow.piotroskiFScore != null ? Number(fsRow.piotroskiFScore) : null,
        altmanZScore: fsRow.altmanZScore != null ? String(fsRow.altmanZScore) : null,
        beneishMScore: fsRow.beneishMScore != null ? String(fsRow.beneishMScore) : null,
        sloanAccrual: fsRow.sloanAccrual != null ? String(fsRow.sloanAccrual) : null,
        missingDataWarningsJson: Array.isArray(fsRow.missingDataWarningsJson) ? fsRow.missingDataWarningsJson.map(String) : [],
        calculatedAt: asDate(fsRow.calculatedAt),
      });
    }

    for (const vm of getArr('valuationModelRuns')) {
      const mappedWsId = typeof vm.workspaceId === 'string' ? rwIdMap.get(vm.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(valuationModelRuns).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(vm.symbol ?? 'BBCA'),
        runCode: String(vm.runCode ?? `VAL-${Date.now()}`),
        modelFamily: String(vm.modelFamily ?? 'MULTI_MODEL_SUITE'),
        assumptionsJson: (vm.assumptionsJson as Record<string, unknown>) ?? {},
        footballFieldJson: Array.isArray(vm.footballFieldJson) ? (vm.footballFieldJson as Record<string, unknown>[]) : [],
        modelsOutputJson: (vm.modelsOutputJson as Record<string, unknown>) ?? {},
        sensitivityMatrixJson: (vm.sensitivityMatrixJson as Record<string, unknown>) ?? {},
        weightedFairValue: vm.weightedFairValue != null ? String(vm.weightedFairValue) : null,
        upsidePct: vm.upsidePct != null ? String(vm.upsidePct) : null,
        dataSourceMetaJson: (vm.dataSourceMetaJson as Record<string, unknown>) ?? {},
        createdBy: String(vm.createdBy ?? 'analyst'),
        createdAt: asDate(vm.createdAt),
      });
    }

    for (const te of getArr('thesisEvidence')) {
      const mappedWsId = typeof te.workspaceId === 'string' ? rwIdMap.get(te.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(thesisEvidence).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(te.symbol ?? 'BBCA'),
        claim: String(te.claim ?? ''),
        source: String(te.source ?? 'IDX'),
        publicationDate: asDateStr(te.publicationDate),
        dataPeriod: String(te.dataPeriod ?? 'FY'),
        referencePage: String(te.referencePage ?? '—'),
        evidenceCategory: String(te.evidenceCategory ?? 'VERIFIED_FACT'),
        confidence: String(te.confidence ?? 'HIGH'),
        verificationStatus: String(te.verificationStatus ?? 'VERIFIED'),
        linkedSectionKey: String(te.linkedSectionKey ?? 'thesis'),
        notes: typeof te.notes === 'string' ? te.notes : null,
        createdAt: asDate(te.createdAt),
        updatedAt: asDate(te.updatedAt),
      });
    }

    for (const tr of getArr('thesisRisks')) {
      const mappedWsId = typeof tr.workspaceId === 'string' ? rwIdMap.get(tr.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(thesisRisks).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(tr.symbol ?? 'BBCA'),
        riskTitle: String(tr.riskTitle ?? 'Risiko'),
        riskCategory: String(tr.riskCategory ?? 'COMPETITIVE'),
        probability: String(tr.probability ?? 'MEDIUM'),
        impact: String(tr.impact ?? 'HIGH'),
        earlyWarningIndicator: String(tr.earlyWarningIndicator ?? ''),
        mitigationPlan: String(tr.mitigationPlan ?? ''),
        status: String(tr.status ?? 'ACTIVE'),
        createdAt: asDate(tr.createdAt),
        updatedAt: asDate(tr.updatedAt),
      });
    }

    for (const cr of getArr('catalystRecords')) {
      const mappedWsId = typeof cr.workspaceId === 'string' ? rwIdMap.get(cr.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(catalystRecords).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(cr.symbol ?? 'BBCA'),
        title: String(cr.title ?? 'Katalis'),
        catalystType: String(cr.catalystType ?? 'EARNINGS'),
        expectedWindow: String(cr.expectedWindow ?? 'Q1'),
        direction: String(cr.direction ?? 'POSITIVE'),
        probabilityPct: Number(cr.probabilityPct ?? 60),
        expectedImpactSummary: String(cr.expectedImpactSummary ?? ''),
        status: String(cr.status ?? 'UPCOMING'),
        sourceRef: String(cr.sourceRef ?? 'IDX_DISCLOSURE'),
        createdAt: asDate(cr.createdAt),
        updatedAt: asDate(cr.updatedAt),
      });
    }

    for (const dbItem of getArr('researchDebates')) {
      const mappedWsId = typeof dbItem.workspaceId === 'string' ? rwIdMap.get(dbItem.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(researchDebates).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(dbItem.symbol ?? 'BBCA'),
        bullCaseJson: (dbItem.bullCaseJson as Record<string, unknown>) ?? {},
        bearCaseJson: (dbItem.bearCaseJson as Record<string, unknown>) ?? {},
        adjudicatorVerdictJson: (dbItem.adjudicatorVerdictJson as Record<string, unknown>) ?? {},
        unsupportedClaimsJson: Array.isArray(dbItem.unsupportedClaimsJson) ? dbItem.unsupportedClaimsJson.map(String) : [],
        unresolvedDisagreementsJson: Array.isArray(dbItem.unresolvedDisagreementsJson) ? dbItem.unresolvedDisagreementsJson.map(String) : [],
        invalidationTriggersJson: Array.isArray(dbItem.invalidationTriggersJson) ? dbItem.invalidationTriggersJson.map(String) : [],
        consensusConviction: String(dbItem.consensusConviction ?? 'MEDIUM'),
        createdAt: asDate(dbItem.createdAt),
      });
    }

    const rwVerSeen = new Set<string>();
    for (const rv of getArr('researchVersions')) {
      const mappedWsId = typeof rv.workspaceId === 'string' ? rwIdMap.get(rv.workspaceId) : undefined;
      if (!mappedWsId) continue;
      const verNum = Number(rv.versionNumber ?? 1);
      const key = `${mappedWsId}:${verNum}`;
      if (rwVerSeen.has(key)) continue;
      rwVerSeen.add(key);
      await tx.insert(researchVersions).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(rv.symbol ?? 'BBCA'),
        versionNumber: verNum,
        versionTag: String(rv.versionTag ?? `v${verNum}`),
        researchStatus: String(rv.researchStatus ?? 'UNDER_REVIEW'),
        snapshotHash: String(rv.snapshotHash ?? 'restored'),
        thesisSummary: String(rv.thesisSummary ?? ''),
        valuationFairValue: rv.valuationFairValue != null ? String(rv.valuationFairValue) : null,
        assumptionsDiffJson: Array.isArray(rv.assumptionsDiffJson) ? (rv.assumptionsDiffJson as Record<string, unknown>[]) : [],
        valuationChangeJson: (rv.valuationChangeJson as Record<string, unknown>) ?? {},
        thesisChangeJson: (rv.thesisChangeJson as Record<string, unknown>) ?? {},
        fullSnapshotJson: (rv.fullSnapshotJson as Record<string, unknown>) ?? {},
        approvalStatus: String(rv.approvalStatus ?? 'DRAFT'),
        approvedBy: typeof rv.approvedBy === 'string' ? rv.approvedBy : null,
        approvedAt: asOptionalDate(rv.approvedAt),
        handoffDecisionId: typeof rv.handoffDecisionId === 'string' ? decIdMap.get(rv.handoffDecisionId) ?? null : null,
        createdBy: String(rv.createdBy ?? 'analyst'),
        createdAt: asDate(rv.createdAt),
      });
    }

    for (const ar of getArr('analystReportVersions')) {
      const mappedWsId = typeof ar.workspaceId === 'string' ? rwIdMap.get(ar.workspaceId) : undefined;
      if (!mappedWsId) continue;
      await tx.insert(analystReportVersions).values({
        workspaceId: mappedWsId,
        userId: user.id,
        symbol: String(ar.symbol ?? 'BBCA'),
        reportTitle: String(ar.reportTitle ?? 'Laporan Analis'),
        versionNumber: Number(ar.versionNumber ?? 1),
        format: String(ar.format ?? 'JSON'),
        reportPayloadJson: (ar.reportPayloadJson as Record<string, unknown>) ?? {},
        warningsJson: Array.isArray(ar.warningsJson) ? ar.warningsJson.map(String) : [],
        markdownContent: String(ar.markdownContent ?? ''),
        createdBy: String(ar.createdBy ?? 'analyst'),
        createdAt: asDate(ar.createdAt),
      });
    }

    // Audit log
    await tx.insert(auditLogs).values({
      userId: user.id,
      action: 'RESTORE_FULL_APP_BACKUP',
      entityType: 'app_backup',
      entityId: user.id,
      metadata: {
        schemaVersion: String(rawPayload.schemaVersion ?? 'wealthrio-backup-v1'),
        restoredCounts,
      },
    });
  });

  flushMockDbSnapshotNow();

  return {
    ok: true,
    restoredAt: new Date().toISOString(),
    restoredCounts,
  };
}
