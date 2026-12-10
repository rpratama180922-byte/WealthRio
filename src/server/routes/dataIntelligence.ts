import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  assets,
  corporateActionAdjustments,
  dataAccessPolicies,
  dataLineageRecords,
  dataPointInTimeVersions,
  dataQualityResults,
  dataQualityRules,
  dataReconciliationRuns,
  dataRevisionHistory,
  datasetRegistry,
  datasetVersions,
  dataSources,
  intradayPrices,
  marketPrices,
} from '../../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { applyCorporateActionAdjustments } from '../../lib/dataGovernance/corporateActionEngine.ts';
import {
  classifyDataFreshness,
  filterPointInTimeRecords,
  sanitizeCsvCell,
} from '../../lib/dataGovernance/pitAndFreshnessEngine.ts';
import { evaluateOhlcvQualityBatch } from '../../lib/dataGovernance/qualityEngine.ts';
import type { OhlcvCandidateBar, PointInTimeVersionRecord } from '../../lib/dataGovernance/types.ts';
import {
  checkAccessPolicyScope,
  getDataCenterDashboardSnapshot,
  getDatasetGovernanceMeta,
  getGovernedFinancialStatements,
  getGovernedStockBars,
  ingestFinancialStatementRevision,
  ingestGovernedOhlcvBatch,
  resolveQuarantinedResult,
  runCrossSourceReconciliation,
} from '../services/dataGovernance/governedDataService.ts';
import {
  createLogicalBackupSnapshot,
  listBackupsAndRecoveryTests,
  runBackupRestoreIntegrityTest,
} from '../services/dataGovernance/backupRecoveryService.ts';
import {
  ensureDataCenterBootstrapped,
  recordDataRevision,
  recordGovernanceAuditLog,
} from '../services/dataGovernance/registryAndBootstrap.ts';

export const dataIntelligenceRouter = Router();

function actorLabel(req: AuthRequest): string {
  return req.dbUser?.email || req.dbUser?.uid || 'workspace-user';
}

function getRoleHeader(req: AuthRequest): string {
  const role = String(req.headers['x-data-role'] || '').trim().toUpperCase();
  if (['INSTITUTIONAL_ADMIN', 'QUANT_RESEARCHER', 'PORTFOLIO_ANALYST', 'VIEWER'].includes(role)) {
    return role;
  }
  return 'INSTITUTIONAL_ADMIN';
}

// 01. Data Operations Overview
dataIntelligenceRouter.get('/overview', optionalAuth, async (_req, res) => {
  try {
    const snapshot = await getDataCenterDashboardSnapshot();
    res.json(snapshot);
  } catch (err) {
    console.error('GET /api/v1/data-center/overview error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load Institutional Data Intelligence Center overview.' });
  }
});

// 02 & 03. Data Source Registry & Provider Management
dataIntelligenceRouter.get('/sources', optionalAuth, async (_req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const sources = await db.select().from(dataSources).orderBy(asc(dataSources.priorityOrder));
    res.json({ sources });
  } catch (err) {
    console.error('GET /api/v1/data-center/sources error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch data sources.' });
  }
});

const createSourceSchema = z.object({
  sourceCode: z.string().min(2).max(40),
  providerName: z.string().min(2).max(120),
  category: z.string().min(2).max(50),
  integrationType: z.enum(['REST_API', 'WEB_FEED', 'FILE_IMPORT', 'INTERNAL_DB']),
  endpointConfig: z.record(z.string(), z.unknown()).optional(),
  authMethod: z.enum(['NONE', 'API_KEY_SERVER_ENV', 'BEARER_TOKEN', 'SERVICE_ACCOUNT']).default('NONE'),
  coverageScope: z.string().min(2).max(200).default('IDX Equities'),
  historicalFromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2020-01-01'),
  updateFrequency: z.string().min(2).max(40).default('DAILY_EOD'),
  priorityOrder: z.number().int().min(1).max(100).default(5),
  fallbackSourceCode: z.string().max(40).nullable().optional(),
  licenseRestrictions: z.string().max(240).default('Internal Use Only'),
});

dataIntelligenceRouter.post('/sources', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const parsed = createSourceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid data source payload.', issues: parsed.error.issues });
    }
    const cleanCode = parsed.data.sourceCode.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const [created] = await db
      .insert(dataSources)
      .values({
        sourceCode: cleanCode,
        providerName: parsed.data.providerName,
        category: parsed.data.category,
        integrationType: parsed.data.integrationType,
        endpointConfig: parsed.data.endpointConfig ?? {},
        authMethod: parsed.data.authMethod,
        coverageScope: parsed.data.coverageScope,
        historicalFromDate: parsed.data.historicalFromDate,
        updateFrequency: parsed.data.updateFrequency,
        priorityOrder: parsed.data.priorityOrder,
        fallbackSourceCode: parsed.data.fallbackSourceCode ?? null,
        licenseRestrictions: parsed.data.licenseRestrictions,
        connectionStatus: 'ACTIVE',
        lastSyncAt: new Date(),
      })
      .onConflictDoUpdate({
        target: dataSources.sourceCode,
        set: {
          providerName: parsed.data.providerName,
          category: parsed.data.category,
          priorityOrder: parsed.data.priorityOrder,
          fallbackSourceCode: parsed.data.fallbackSourceCode ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    await recordGovernanceAuditLog({
      userId: req.dbUser?.id,
      action: 'DATA_SOURCE_UPSERTED',
      entityType: 'data_sources',
      entityId: created.id,
      metadata: { sourceCode: cleanCode, actor: actorLabel(req) },
    });

    res.status(201).json({ source: created });
  } catch (err) {
    console.error('POST /api/v1/data-center/sources error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to save data source.' });
  }
});

const patchSourceSchema = z.object({
  priorityOrder: z.number().int().min(1).max(100).optional(),
  fallbackSourceCode: z.string().max(40).nullable().optional(),
  isEnabled: z.boolean().optional(),
  connectionStatus: z.enum(['ACTIVE', 'DEGRADED', 'STANDBY', 'DISCONNECTED']).optional(),
});

dataIntelligenceRouter.patch('/sources/:sourceCode', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const parsed = patchSourceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid source update payload.' });
    }
    const code = String(req.params.sourceCode).trim().toUpperCase();
    const [existing] = await db.select().from(dataSources).where(eq(dataSources.sourceCode, code)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Source ${code} not found.` });
    }

    const [updated] = await db
      .update(dataSources)
      .set({
        ...(parsed.data.priorityOrder !== undefined ? { priorityOrder: parsed.data.priorityOrder } : {}),
        ...(parsed.data.fallbackSourceCode !== undefined ? { fallbackSourceCode: parsed.data.fallbackSourceCode } : {}),
        ...(parsed.data.isEnabled !== undefined ? { isEnabled: parsed.data.isEnabled } : {}),
        ...(parsed.data.connectionStatus !== undefined ? { connectionStatus: parsed.data.connectionStatus } : {}),
        updatedAt: new Date(),
      })
      .where(eq(dataSources.id, existing.id))
      .returning();

    await recordGovernanceAuditLog({
      userId: req.dbUser?.id,
      action: 'DATA_SOURCE_UPDATED',
      entityType: 'data_sources',
      entityId: existing.id,
      metadata: { sourceCode: code, patch: parsed.data },
    });

    res.json({ source: updated });
  } catch (err) {
    console.error('PATCH /api/v1/data-center/sources/:sourceCode error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update source.' });
  }
});

// Datasets Catalog & Versions
dataIntelligenceRouter.get('/datasets', optionalAuth, async (_req, res) => {
  try {
    await ensureDataCenterBootstrapped(true);
    const [datasets, versions] = await Promise.all([
      db.select().from(datasetRegistry).orderBy(asc(datasetRegistry.datasetCode)),
      db.select().from(datasetVersions).orderBy(desc(datasetVersions.createdAt)).limit(60),
    ]);
    res.json({ datasets, versions });
  } catch (err) {
    console.error('GET /api/v1/data-center/datasets error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch dataset registry.' });
  }
});

// 04. Financial Statement Repository (PiT-aware)
dataIntelligenceRouter.get('/financial-statements/:symbol', optionalAuth, async (req, res) => {
  try {
    const asOf = req.query.asOf ? String(req.query.asOf) : undefined;
    const result = await getGovernedFinancialStatements({ symbol: String(req.params.symbol), asOf });
    if (!result) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Issuer not found.' });
    }
    res.json(result);
  } catch (err) {
    console.error('GET /api/v1/data-center/financial-statements/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load financial statements.' });
  }
});

const revisionSchema = z.object({
  symbol: z.string().min(2).max(16),
  periodKey: z.string().min(2).max(40),
  metricScope: z.string().max(60).optional(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  publicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  availableAt: z.string().optional(),
  currency: z.string().max(8).default('IDR'),
  sourceCode: z.string().max(40).default('IDX_REFERENCE'),
  revisionReason: z.string().min(3).max(240),
  payload: z.record(z.string(), z.unknown()),
});

dataIntelligenceRouter.post('/financial-statements/revision', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = revisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid statement revision payload.', issues: parsed.error.issues });
    }
    const result = await ingestFinancialStatementRevision({
      ...parsed.data,
      userId: req.dbUser?.id,
      actor: actorLabel(req),
    });
    if (!result.accepted) {
      return res.status(422).json({
        error: 'QUARANTINED',
        message: 'Financial statement failed quality gate and was quarantined.',
        findings: result.findings,
      });
    }
    res.status(201).json(result);
  } catch (err) {
    console.error('POST /api/v1/data-center/financial-statements/revision error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to store financial statement revision.' });
  }
});

// 05. Historical OHLCV Repository (raw + corporate-action-adjusted)
dataIntelligenceRouter.get('/ohlcv/:symbol', optionalAuth, async (req, res) => {
  try {
    const adjusted = req.query.adjusted !== 'false';
    const asOf = req.query.asOf ? String(req.query.asOf) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const data = await getGovernedStockBars({
      symbol: String(req.params.symbol),
      adjusted,
      asOf,
      limit,
    });
    if (!data) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Symbol not found in governed universe.' });
    }
    res.json(data);
  } catch (err) {
    console.error('GET /api/v1/data-center/ohlcv/:symbol error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load OHLCV series.' });
  }
});

// 06. Intraday Data Repository
dataIntelligenceRouter.get('/intraday', optionalAuth, async (req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const symbolFilter = req.query.symbol ? String(req.query.symbol).trim().toUpperCase() : null;
    const [assetRows, intraRows, gov] = await Promise.all([
      db.select().from(assets),
      db.select().from(intradayPrices).orderBy(desc(intradayPrices.timestampUtc)).limit(150),
      getDatasetGovernanceMeta('DS_INTRADAY_OHLCV'),
    ]);
    const idToSym = new Map(assetRows.map((a) => [a.id, a.symbol]));
    const rows = intraRows
      .map((r) => ({
        id: r.id,
        symbol: idToSym.get(r.assetId) ?? 'UNKNOWN',
        timestampUtc: r.timestampUtc,
        interval: r.interval,
        open: Number(r.open),
        high: Number(r.high),
        low: Number(r.low),
        close: Number(r.close),
        volume: Number(r.volume),
        sourceProvider: r.sourceProvider,
      }))
      .filter((r) => !symbolFilter || r.symbol === symbolFilter);

    res.json({ rows, governance: gov });
  } catch (err) {
    console.error('GET /api/v1/data-center/intraday error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch intraday repository.' });
  }
});

// 07. Corporate Action Adjustment Engine
const corpActionSchema = z.object({
  symbol: z.string().min(2).max(16),
  actionType: z.enum(['STOCK_SPLIT', 'REVERSE_SPLIT', 'CASH_DIVIDEND', 'STOCK_DIVIDEND', 'RIGHTS_ISSUE', 'BONUS_SHARES']),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  exDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ratioNumerator: z.number().positive().optional(),
  ratioDenominator: z.number().positive().optional(),
  cashAmountPerShare: z.number().nonnegative().optional(),
  exercisePrice: z.number().nonnegative().optional(),
  apply: z.boolean().default(false),
});

dataIntelligenceRouter.post('/corporate-actions/adjust', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const parsed = corpActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid corporate action payload.', issues: parsed.error.issues });
    }
    const cleanSymbol = parsed.data.symbol.trim().toUpperCase().replace(/\.JK$/i, '');
    const [asset] = await db.select().from(assets).where(eq(assets.symbol, cleanSymbol)).limit(1);
    if (!asset) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Symbol ${cleanSymbol} not found.` });
    }

    const rawPriceRows = await db
      .select()
      .from(marketPrices)
      .where(eq(marketPrices.assetId, asset.id))
      .orderBy(asc(marketPrices.priceDate));

    const rawBars = rawPriceRows.map((r) => ({
      symbol: cleanSymbol,
      priceDate: r.priceDate,
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      volume: Number(r.volume),
    }));

    const { adjustedBars, computedSteps } = applyCorporateActionAdjustments(rawBars, [
      {
        symbol: cleanSymbol,
        actionType: parsed.data.actionType,
        effectiveDate: parsed.data.effectiveDate,
        exDate: parsed.data.exDate ?? parsed.data.effectiveDate,
        ratioNumerator: parsed.data.ratioNumerator,
        ratioDenominator: parsed.data.ratioDenominator,
        cashAmountPerShare: parsed.data.cashAmountPerShare,
        exercisePrice: parsed.data.exercisePrice,
      },
    ]);

    const step = computedSteps[0];
    let savedAdjustment = null;

    if (parsed.data.apply && step) {
      const priorBar = rawBars.filter((b) => b.priceDate < step.exDate).slice(-1)[0];
      const [inserted] = await db
        .insert(corporateActionAdjustments)
        .values({
          assetId: asset.id,
          symbol: cleanSymbol,
          actionType: step.actionType,
          effectiveDate: step.effectiveDate,
          exDate: step.exDate,
          ratioFactor: step.ratioFactor.toFixed(8),
          adjustmentFactor: step.singleEventFactor.toFixed(8),
          cumulativeFactor: step.singleEventFactor.toFixed(8),
          rawReferencePrice: priorBar ? priorBar.close.toFixed(4) : null,
          adjustedReferencePrice: priorBar ? (priorBar.close * step.singleEventFactor).toFixed(4) : null,
          version: 1,
          status: 'APPLIED',
          formulaNotes: step.formulaNotes,
        })
        .returning();
      savedAdjustment = inserted;

      // Persist adjClose back onto historical bars strictly before exDate
      for (const row of rawPriceRows) {
        if (row.priceDate < step.exDate) {
          const adjVal = (Number(row.close) * step.singleEventFactor).toFixed(4);
          await db.update(marketPrices).set({ adjClose: adjVal }).where(eq(marketPrices.id, row.id));
        }
      }

      await recordDataRevision({
        datasetCode: 'DS_DAILY_OHLCV',
        entityKey: cleanSymbol,
        periodKey: step.effectiveDate,
        fieldName: 'adj_close_factor',
        previousValue: '1.000000',
        newValue: step.singleEventFactor.toFixed(6),
        revisionType: 'CORP_ACTION_ADJUST',
        revisionReason: step.formulaNotes,
        version: 1,
        changedBy: actorLabel(req),
      });

      await recordGovernanceAuditLog({
        userId: req.dbUser?.id,
        action: 'CORPORATE_ACTION_ADJUSTMENT_APPLIED',
        entityType: 'corporate_action_adjustments',
        entityId: inserted.id,
        metadata: { symbol: cleanSymbol, actionType: step.actionType, factor: step.singleEventFactor },
      });
    }

    res.json({
      symbol: cleanSymbol,
      step,
      applied: Boolean(savedAdjustment),
      savedAdjustment,
      previewBars: adjustedBars.slice(-40),
    });
  } catch (err) {
    console.error('POST /api/v1/data-center/corporate-actions/adjust error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to compute corporate action adjustment.' });
  }
});

// 08. Data Normalization Preview Engine
const normalizeSchema = z.object({
  rows: z.array(
    z.object({
      ticker: z.string().min(1),
      date: z.string().min(4),
      open: z.union([z.number(), z.string()]),
      high: z.union([z.number(), z.string()]),
      low: z.union([z.number(), z.string()]),
      close: z.union([z.number(), z.string()]),
      volume: z.union([z.number(), z.string()]).optional(),
      currency: z.string().optional(),
    })
  ).max(500),
});

dataIntelligenceRouter.post('/normalize/preview', optionalAuth, (req, res) => {
  const parsed = normalizeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid normalization payload.' });
  }
  const normalized: OhlcvCandidateBar[] = parsed.data.rows.map((r) => ({
    symbol: r.ticker.trim().toUpperCase().replace(/\.JK$/i, ''),
    priceDate: String(r.date).trim().slice(0, 10),
    open: Number(r.open),
    high: Number(r.high),
    low: Number(r.low),
    close: Number(r.close),
    volume: Number(r.volume ?? 0),
    currency: (r.currency || 'IDR').trim().toUpperCase(),
    sourceCode: 'NORMALIZATION_PREVIEW',
  }));
  const validation = evaluateOhlcvQualityBatch(normalized);
  res.json({ normalized, validation });
});

// 09. Data Quality & Validation Rules + Quarantine Queue
dataIntelligenceRouter.get('/quality', optionalAuth, async (_req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const [rules, results] = await Promise.all([
      db.select().from(dataQualityRules).orderBy(asc(dataQualityRules.ruleCode)),
      db.select().from(dataQualityResults).orderBy(desc(dataQualityResults.detectedAt)).limit(100),
    ]);
    res.json({ rules, results });
  } catch (err) {
    console.error('GET /api/v1/data-center/quality error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load data quality rules.' });
  }
});

const patchRuleSchema = z.object({
  isEnabled: z.boolean().optional(),
  severity: z.enum(['CRITICAL', 'HIGH', 'WARNING', 'INFO']).optional(),
  actionOnFail: z.enum(['QUARANTINE', 'FLAG_WARNING', 'REJECT']).optional(),
  thresholdConfig: z.record(z.string(), z.unknown()).optional(),
});

dataIntelligenceRouter.patch('/quality/rules/:ruleCode', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const parsed = patchRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid quality rule patch.' });
    }
    const ruleCode = String(req.params.ruleCode).trim().toUpperCase();
    const [existing] = await db.select().from(dataQualityRules).where(eq(dataQualityRules.ruleCode, ruleCode)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Rule ${ruleCode} not found.` });
    }
    const [updated] = await db
      .update(dataQualityRules)
      .set({
        ...(parsed.data.isEnabled !== undefined ? { isEnabled: parsed.data.isEnabled } : {}),
        ...(parsed.data.severity !== undefined ? { severity: parsed.data.severity } : {}),
        ...(parsed.data.actionOnFail !== undefined ? { actionOnFail: parsed.data.actionOnFail } : {}),
        ...(parsed.data.thresholdConfig !== undefined ? { thresholdConfigJson: parsed.data.thresholdConfig } : {}),
        updatedAt: new Date(),
      })
      .where(eq(dataQualityRules.id, existing.id))
      .returning();

    await recordGovernanceAuditLog({
      userId: req.dbUser?.id,
      action: 'DATA_QUALITY_RULE_UPDATED',
      entityType: 'data_quality_rules',
      entityId: existing.id,
      metadata: { ruleCode, patch: parsed.data },
    });

    res.json({ rule: updated });
  } catch (err) {
    console.error('PATCH /api/v1/data-center/quality/rules/:ruleCode error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update rule.' });
  }
});

const resolveQuarantineSchema = z.object({
  resolutionStatus: z.enum(['APPROVED_OVERRIDE', 'CORRECTED', 'DISMISSED']),
  reason: z.string().min(3).max(240),
});

dataIntelligenceRouter.patch('/quality/results/:id/resolve', requireAuth, async (req: AuthRequest, res) => {
  try {
    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode: 'DS_DAILY_OHLCV',
      requiredScope: 'QUARANTINE_RESOLVE',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }
    const parsed = resolveQuarantineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid quarantine resolution payload.' });
    }
    const updated = await resolveQuarantinedResult({
      resultId: String(req.params.id),
      resolutionStatus: parsed.data.resolutionStatus,
      resolvedBy: actorLabel(req),
      reason: parsed.data.reason,
      userId: req.dbUser?.id,
    });
    if (!updated) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Quality finding not found.' });
    }
    res.json({ result: updated });
  } catch (err) {
    console.error('PATCH /api/v1/data-center/quality/results/:id/resolve error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to resolve quarantined item.' });
  }
});

// 10. Data Reconciliation Center
dataIntelligenceRouter.get('/reconciliation', optionalAuth, async (_req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const runs = await db.select().from(dataReconciliationRuns).orderBy(desc(dataReconciliationRuns.createdAt)).limit(30);
    res.json({ runs });
  } catch (err) {
    console.error('GET /api/v1/data-center/reconciliation error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch reconciliation history.' });
  }
});

const reconSchema = z.object({
  symbol: z.string().max(16).optional(),
  tolerancePct: z.number().min(0).max(25).default(0.5),
});

dataIntelligenceRouter.post('/reconciliation/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = reconSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid reconciliation parameters.' });
    }
    const run = await runCrossSourceReconciliation({
      symbol: parsed.data.symbol,
      tolerancePct: parsed.data.tolerancePct,
      executedBy: actorLabel(req),
      userId: req.dbUser?.id,
    });
    res.status(201).json({ run });
  } catch (err) {
    console.error('POST /api/v1/data-center/reconciliation/run error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Reconciliation run failed.' });
  }
});

// 11. Point-in-Time Data Management
dataIntelligenceRouter.get('/point-in-time/query', optionalAuth, async (req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const datasetCode = req.query.datasetCode ? String(req.query.datasetCode) : 'DS_FINANCIAL_STATEMENTS';
    const symbol = req.query.symbol ? String(req.query.symbol).trim().toUpperCase().replace(/\.JK$/i, '') : null;
    const asOfIso = req.query.asOf ? String(req.query.asOf) : new Date().toISOString();

    const rows = await db
      .select()
      .from(dataPointInTimeVersions)
      .where(eq(dataPointInTimeVersions.datasetCode, datasetCode));

    const filteredRows = symbol ? rows.filter((r) => r.entityKey === symbol) : rows;
    const mapped: PointInTimeVersionRecord[] = filteredRows.map((row) => ({
      id: row.id,
      datasetCode: row.datasetCode,
      entityKey: row.entityKey,
      periodKey: row.periodKey,
      metricScope: row.metricScope,
      effectiveDate: row.effectiveDate,
      publicationDate: row.publicationDate,
      availableAt: row.availableAt instanceof Date ? row.availableAt.toISOString() : String(row.availableAt),
      ingestionTimestamp:
        row.ingestionTimestamp instanceof Date ? row.ingestionTimestamp.toISOString() : String(row.ingestionTimestamp),
      revisionTimestamp:
        row.revisionTimestamp instanceof Date ? row.revisionTimestamp.toISOString() : String(row.revisionTimestamp),
      version: row.version,
      isLatestRevision: row.isLatestRevision,
      isRestated: row.isRestated,
      sourceCode: row.sourceCode,
      lineageId: row.lineageId,
      payload: row.payloadJson,
    }));

    const pit = filterPointInTimeRecords(mapped, asOfIso);
    res.json({
      datasetCode,
      symbol,
      ...pit,
      totalStoredVersions: mapped.length,
    });
  } catch (err) {
    console.error('GET /api/v1/data-center/point-in-time/query error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to execute Point-in-Time query.' });
  }
});

// 12. Data Lineage & Provenance
dataIntelligenceRouter.get('/lineage', optionalAuth, async (req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const datasetFilter = req.query.datasetCode ? String(req.query.datasetCode) : null;
    const rows = await db.select().from(dataLineageRecords).orderBy(desc(dataLineageRecords.createdAt)).limit(60);
    const filtered = datasetFilter ? rows.filter((r) => r.datasetCode === datasetFilter) : rows;
    res.json({ lineage: filtered });
  } catch (err) {
    console.error('GET /api/v1/data-center/lineage error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch data lineage.' });
  }
});

// 13. Data Freshness Monitoring
dataIntelligenceRouter.get('/freshness', optionalAuth, async (_req, res) => {
  try {
    await ensureDataCenterBootstrapped(true);
    const datasets = await db.select().from(datasetRegistry).orderBy(asc(datasetRegistry.datasetCode));
    const monitored = datasets.map((d) => {
      const f = classifyDataFreshness(d.lastUpdatedAt, d.freshnessThresholdMinutes);
      return {
        ...d,
        computedFreshnessStatus: d.recordCount === 0 ? 'UNAVAILABLE' : f.status,
        ageMinutes: f.ageMinutes,
        isWithinSla: d.recordCount > 0 && f.isWithinSla,
      };
    });
    res.json({ datasets: monitored });
  } catch (err) {
    console.error('GET /api/v1/data-center/freshness error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load freshness telemetry.' });
  }
});

const patchFreshnessSchema = z.object({
  freshnessThresholdMinutes: z.number().int().min(1).max(525600),
});

dataIntelligenceRouter.patch('/freshness/:datasetCode', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const parsed = patchFreshnessSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid threshold minutes.' });
    }
    const dsCode = String(req.params.datasetCode).trim().toUpperCase();
    const [existing] = await db.select().from(datasetRegistry).where(eq(datasetRegistry.datasetCode, dsCode)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Dataset ${dsCode} not found.` });
    }
    const [updated] = await db
      .update(datasetRegistry)
      .set({ freshnessThresholdMinutes: parsed.data.freshnessThresholdMinutes })
      .where(eq(datasetRegistry.id, existing.id))
      .returning();
    res.json({ dataset: updated });
  } catch (err) {
    console.error('PATCH /api/v1/data-center/freshness/:datasetCode error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update freshness SLA threshold.' });
  }
});

// 14. Data Revision History
dataIntelligenceRouter.get('/revisions', optionalAuth, async (req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const symbolFilter = req.query.symbol ? String(req.query.symbol).trim().toUpperCase() : null;
    const rows = await db.select().from(dataRevisionHistory).orderBy(desc(dataRevisionHistory.createdAt)).limit(100);
    const filtered = symbolFilter ? rows.filter((r) => r.entityKey === symbolFilter) : rows;
    res.json({ revisions: filtered });
  } catch (err) {
    console.error('GET /api/v1/data-center/revisions error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch revision history.' });
  }
});

// 15. Data Import & Export (Governed & Sanitized)
const ingestOhlcvSchema = z.object({
  sourceCode: z.string().max(40).default('CSV_USER_IMPORT'),
  datasetCode: z.string().max(40).default('DS_DAILY_OHLCV'),
  jobMode: z.enum(['SYNC', 'IMPORT_CSV', 'IMPORT_JSON', 'BACKFILL']).default('IMPORT_JSON'),
  bars: z.array(
    z.object({
      symbol: z.string().min(1).max(16),
      priceDate: z.string(),
      open: z.number(),
      high: z.number(),
      low: z.number(),
      close: z.number(),
      adjClose: z.number().optional(),
      volume: z.number(),
      currency: z.string().optional(),
    })
  ).min(1).max(500),
});

dataIntelligenceRouter.post('/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode: String(req.body?.datasetCode || 'DS_DAILY_OHLCV'),
      requiredScope: 'INGEST',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }
    const parsed = ingestOhlcvSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid OHLCV import payload.', issues: parsed.error.issues });
    }
    const outcome = await ingestGovernedOhlcvBatch({
      bars: parsed.data.bars,
      sourceCode: parsed.data.sourceCode,
      datasetCode: parsed.data.datasetCode,
      jobMode: parsed.data.jobMode,
      userId: req.dbUser?.id,
      actor: actorLabel(req),
    });
    res.status(outcome.writtenCount > 0 ? 201 : 422).json(outcome);
  } catch (err) {
    console.error('POST /api/v1/data-center/import error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Data import failed.' });
  }
});

dataIntelligenceRouter.get('/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const datasetCode = String(req.query.datasetCode || 'DS_DAILY_OHLCV');
    const symbol = String(req.query.symbol || 'BBCA').trim().toUpperCase();
    const format = String(req.query.format || 'json').toLowerCase();

    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode,
      requiredScope: 'EXPORT',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }

    const data = await getGovernedStockBars({ symbol, adjusted: true, limit: 250 });
    if (!data) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Symbol ${symbol} not found.` });
    }

    await recordGovernanceAuditLog({
      userId: req.dbUser?.id,
      action: 'GOVERNED_DATASET_EXPORTED',
      entityType: 'dataset_registry',
      entityId: datasetCode,
      metadata: { symbol, format, count: data.bars.length, actor: actorLabel(req) },
    });

    if (format === 'csv') {
      const header = ['symbol', 'priceDate', 'rawOpen', 'rawHigh', 'rawLow', 'rawClose', 'adjustedClose', 'volume', 'cumulativeFactor'].join(',');
      const lines = data.bars.map((b) =>
        [
          b.symbol,
          b.priceDate,
          b.rawOpen,
          b.rawHigh,
          b.rawLow,
          b.rawClose,
          b.adjustedClose,
          b.rawVolume,
          b.cumulativeFactor,
        ]
          .map(sanitizeCsvCell)
          .join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${symbol}_governed_ohlcv.csv"`);
      return res.send([header, ...lines].join('\n'));
    }

    res.json(data);
  } catch (err) {
    console.error('GET /api/v1/data-center/export error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to export governed dataset.' });
  }
});

// 16. Data Backup & Recovery
dataIntelligenceRouter.get('/backups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode: '*',
      requiredScope: 'BACKUP_RESTORE',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }
    const data = await listBackupsAndRecoveryTests();
    res.json(data);
  } catch (err) {
    console.error('GET /api/v1/data-center/backups error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list backup & DR history.' });
  }
});

const backupSchema = z.object({
  scope: z.enum(['FULL_GOVERNANCE_AND_MARKET', 'GOVERNANCE_METADATA_ONLY']).default('FULL_GOVERNANCE_AND_MARKET'),
  notes: z.string().max(240).optional(),
});

dataIntelligenceRouter.post('/backups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode: '*',
      requiredScope: 'BACKUP_RESTORE',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }
    const parsed = backupSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid backup request.' });
    }
    const result = await createLogicalBackupSnapshot({
      userId: req.dbUser?.id,
      createdBy: actorLabel(req),
      scope: parsed.data.scope,
      notes: parsed.data.notes,
    });
    res.status(201).json(result);
  } catch (err) {
    console.error('POST /api/v1/data-center/backups error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create backup snapshot.' });
  }
});

dataIntelligenceRouter.post('/backups/:id/restore-test', requireAuth, async (req: AuthRequest, res) => {
  try {
    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode: '*',
      requiredScope: 'BACKUP_RESTORE',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }
    const testRecord = await runBackupRestoreIntegrityTest({
      backupId: String(req.params.id),
      userId: req.dbUser?.id,
      executedBy: actorLabel(req),
      testMode: 'CHECKSUM_AND_SCHEMA_VERIFY',
    });
    res.status(201).json({ testRecord });
  } catch (err) {
    if (err instanceof Error && err.message === 'BACKUP_NOT_FOUND') {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Backup record not found.' });
    }
    console.error('POST /api/v1/data-center/backups/:id/restore-test error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Restore verification test failed.' });
  }
});

// 17. Data Access Governance
dataIntelligenceRouter.get('/access-policies', requireAuth, async (_req, res) => {
  try {
    await ensureDataCenterBootstrapped();
    const policies = await db.select().from(dataAccessPolicies).orderBy(asc(dataAccessPolicies.policyCode));
    res.json({ policies });
  } catch (err) {
    console.error('GET /api/v1/data-center/access-policies error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch access policies.' });
  }
});

const upsertPolicySchema = z.object({
  roleName: z.enum(['INSTITUTIONAL_ADMIN', 'QUANT_RESEARCHER', 'PORTFOLIO_ANALYST', 'VIEWER']),
  datasetCode: z.string().min(1).max(60),
  allowedScopes: z.array(z.string().min(1)).min(1),
  piiMaskingEnabled: z.boolean().default(true),
  requireStrictAudit: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

dataIntelligenceRouter.put('/access-policies/:policyCode', requireAuth, async (req: AuthRequest, res) => {
  try {
    const policy = await checkAccessPolicyScope({
      roleName: getRoleHeader(req),
      datasetCode: '*',
      requiredScope: 'POLICY_ADMIN',
    });
    if (!policy.allowed) {
      return res.status(403).json({ error: 'POLICY_DENIED', message: policy.reason });
    }
    const parsed = upsertPolicySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid access policy payload.' });
    }
    const policyCode = String(req.params.policyCode).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const [saved] = await db
      .insert(dataAccessPolicies)
      .values({
        policyCode,
        userId: req.dbUser?.id ?? null,
        roleName: parsed.data.roleName,
        datasetCode: parsed.data.datasetCode,
        allowedScopesJson: parsed.data.allowedScopes,
        piiMaskingEnabled: parsed.data.piiMaskingEnabled,
        requireStrictAudit: parsed.data.requireStrictAudit,
        isActive: parsed.data.isActive,
        updatedBy: actorLabel(req),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: dataAccessPolicies.policyCode,
        set: {
          roleName: parsed.data.roleName,
          datasetCode: parsed.data.datasetCode,
          allowedScopesJson: parsed.data.allowedScopes,
          piiMaskingEnabled: parsed.data.piiMaskingEnabled,
          requireStrictAudit: parsed.data.requireStrictAudit,
          isActive: parsed.data.isActive,
          updatedBy: actorLabel(req),
          updatedAt: new Date(),
        },
      })
      .returning();

    await recordGovernanceAuditLog({
      userId: req.dbUser?.id,
      action: 'DATA_ACCESS_POLICY_UPDATED',
      entityType: 'data_access_policies',
      entityId: saved.id,
      metadata: { policyCode, roleName: parsed.data.roleName, scopes: parsed.data.allowedScopes },
    });

    res.json({ policy: saved });
  } catch (err) {
    console.error('PUT /api/v1/data-center/access-policies/:policyCode error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update access policy.' });
  }
});
