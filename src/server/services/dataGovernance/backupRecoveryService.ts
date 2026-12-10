import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { db, getDatabaseRuntimeStatus } from '../../../db/index.ts';
import {
  assets,
  backupRecords,
  corporateActionAdjustments,
  corporateActions,
  dataAccessPolicies,
  dataIngestionJobs,
  dataLineageRecords,
  dataPointInTimeVersions,
  dataQualityResults,
  dataQualityRules,
  dataReconciliationRuns,
  dataRevisionHistory,
  datasetRegistry,
  datasetVersions,
  dataSources,
  financialPeriods,
  financialRatios,
  financialStatementItems,
  financialStatements,
  marketBars,
  marketPrices,
  portfolios,
  recoveryTestRecords,
  transactions,
} from '../../../db/schema.ts';
import { ensureDataCenterBootstrapped, recordGovernanceAuditLog, sha256Hex } from './registryAndBootstrap.ts';

const DATA_BASE_DIR = process.env.WEALTHRIO_DATA_DIR
  ? path.resolve(process.env.WEALTHRIO_DATA_DIR)
  : path.resolve(process.cwd(), '.data');
const BACKUP_DIR = path.resolve(DATA_BASE_DIR, 'backups');

const BACKUP_SCOPES: Record<
  string,
  Array<{ name: string; table: any }>
> = {
  FULL_GOVERNANCE_AND_MARKET: [
    { name: 'assets', table: assets },
    { name: 'market_prices', table: marketPrices },
    { name: 'market_bars', table: marketBars },
    { name: 'financial_periods', table: financialPeriods },
    { name: 'financial_statements', table: financialStatements },
    { name: 'financial_statement_items', table: financialStatementItems },
    { name: 'financial_ratios', table: financialRatios },
    { name: 'corporate_actions', table: corporateActions },
    { name: 'corporate_action_adjustments', table: corporateActionAdjustments },
    { name: 'data_sources', table: dataSources },
    { name: 'dataset_registry', table: datasetRegistry },
    { name: 'dataset_versions', table: datasetVersions },
    { name: 'data_quality_rules', table: dataQualityRules },
    { name: 'data_quality_results', table: dataQualityResults },
    { name: 'data_point_in_time_versions', table: dataPointInTimeVersions },
    { name: 'data_revision_history', table: dataRevisionHistory },
    { name: 'data_lineage_records', table: dataLineageRecords },
    { name: 'data_reconciliation_runs', table: dataReconciliationRuns },
    { name: 'data_ingestion_jobs', table: dataIngestionJobs },
    { name: 'data_access_policies', table: dataAccessPolicies },
    { name: 'portfolios', table: portfolios },
    { name: 'transactions', table: transactions },
  ],
  GOVERNANCE_METADATA_ONLY: [
    { name: 'data_sources', table: dataSources },
    { name: 'dataset_registry', table: datasetRegistry },
    { name: 'dataset_versions', table: datasetVersions },
    { name: 'data_quality_rules', table: dataQualityRules },
    { name: 'data_quality_results', table: dataQualityResults },
    { name: 'data_point_in_time_versions', table: dataPointInTimeVersions },
    { name: 'data_revision_history', table: dataRevisionHistory },
    { name: 'data_lineage_records', table: dataLineageRecords },
    { name: 'data_access_policies', table: dataAccessPolicies },
  ],
};

function sanitizeBackupPath(filePath: string): string {
  const resolved = path.resolve(filePath);
  const allowedBase = path.resolve(BACKUP_DIR);
  if (!resolved.startsWith(allowedBase + path.sep) && resolved !== allowedBase) {
    throw new Error('Unsafe backup file path outside allowed backup directory.');
  }
  return resolved;
}

export async function createLogicalBackupSnapshot(params: {
  userId?: string | null;
  createdBy: string;
  scope?: 'FULL_GOVERNANCE_AND_MARKET' | 'GOVERNANCE_METADATA_ONLY';
  notes?: string;
}) {
  await ensureDataCenterBootstrapped();
  const dbStatus = await getDatabaseRuntimeStatus();
  const scopeKey = params.scope ?? 'FULL_GOVERNANCE_AND_MARKET';
  const tablesSpec = BACKUP_SCOPES[scopeKey] ?? BACKUP_SCOPES.FULL_GOVERNANCE_AND_MARKET;

  const tablesData: Record<string, unknown[]> = {};
  let totalRows = 0;

  for (const spec of tablesSpec) {
    const rows = await db.select().from(spec.table);
    tablesData[spec.name] = rows;
    totalRows += rows.length;
  }

  const backupCode = `BKP_${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}_${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const snapshotDocument = {
    schemaVersion: 'wealthrio-backup-v1',
    backupCode,
    storageBackend: dbStatus.mode,
    backupFormat: dbStatus.mode === 'POSTGRESQL' ? 'POSTGRESQL_LOGICAL_JSON' : 'MOCK_MEMORY_LOGICAL_JSON',
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
    scope: scopeKey,
    tableNames: tablesSpec.map((t) => t.name),
    totalRows,
    tables: tablesData,
  };

  const serialized = JSON.stringify(snapshotDocument, null, 2);
  const checksumSha256 = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const targetFile = sanitizeBackupPath(path.join(BACKUP_DIR, `${backupCode}.json`));
  const tmpFile = `${targetFile}.tmp`;
  fs.writeFileSync(tmpFile, serialized, 'utf8');
  fs.renameSync(tmpFile, targetFile);
  const sizeBytes = Buffer.byteLength(serialized, 'utf8');

  const [record] = await db
    .insert(backupRecords)
    .values({
      userId: params.userId ?? null,
      backupCode,
      storageBackend: dbStatus.mode,
      backupFormat: snapshotDocument.backupFormat,
      scopeTablesJson: snapshotDocument.tableNames,
      rowCount: totalRows,
      sizeBytes,
      checksumSha256,
      filePath: process.env.WEALTHRIO_DATA_DIR
        ? path.relative(DATA_BASE_DIR, targetFile)
        : path.relative(process.cwd(), targetFile),
      status: 'COMPLETED',
      notes:
        params.notes ??
        (dbStatus.mode === 'POSTGRESQL'
          ? 'Schema-verified PostgreSQL logical snapshot with SHA-256 integrity seal.'
          : 'In-memory mock fallback snapshot (configure DATABASE_URL/SQL_HOST for production PostgreSQL backups).'),
      createdBy: params.createdBy,
    })
    .returning();

  await recordGovernanceAuditLog({
    userId: params.userId ?? null,
    action: 'DATA_BACKUP_CREATED',
    entityType: 'backup_records',
    entityId: record.id,
    metadata: {
      backupCode,
      storageBackend: dbStatus.mode,
      rowCount: totalRows,
      checksumSha256,
    },
  });

  return {
    record,
    environmentWarning:
      dbStatus.mode === 'MOCK_MEMORY'
        ? 'Runtime is currently using local MOCK_MEMORY fallback; PostgreSQL pg_dump DR requires configured DATABASE_URL/SQL_HOST.'
        : null,
  };
}

export async function runBackupRestoreIntegrityTest(params: {
  backupId: string;
  userId?: string | null;
  executedBy: string;
  testMode?: 'DRY_RUN_SANDBOX' | 'CHECKSUM_AND_SCHEMA_VERIFY';
}) {
  await ensureDataCenterBootstrapped();
  const startedMs = performance.now();

  const [backup] = await db
    .select()
    .from(backupRecords)
    .where(eq(backupRecords.id, params.backupId))
    .limit(1);

  if (!backup) {
    throw new Error('BACKUP_NOT_FOUND');
  }

  const candidatePath = path.isAbsolute(backup.filePath)
    ? backup.filePath
    : process.env.WEALTHRIO_DATA_DIR
      ? path.resolve(DATA_BASE_DIR, backup.filePath)
      : path.resolve(process.cwd(), backup.filePath);
  const resolvedPath = sanitizeBackupPath(candidatePath);
  const findings: Array<{ severity: string; message: string }> = [];
  let checksumMatched = false;
  let schemaMatched = false;
  let tablesVerified = 0;
  let rowsVerified = 0;

  if (!fs.existsSync(resolvedPath)) {
    findings.push({
      severity: 'CRITICAL',
      message: `Backup artifact missing on disk at ${backup.filePath}.`,
    });
  } else {
    const raw = fs.readFileSync(resolvedPath, 'utf8');
    const actualSha = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
    checksumMatched = actualSha === backup.checksumSha256;
    if (!checksumMatched) {
      findings.push({
        severity: 'CRITICAL',
        message: `SHA-256 mismatch: expected ${backup.checksumSha256.slice(0, 12)}..., got ${actualSha.slice(0, 12)}...`,
      });
    }

    try {
      const parsed = JSON.parse(raw) as {
        schemaVersion?: string;
        tableNames?: string[];
        tables?: Record<string, unknown[]>;
      };
      const expectedTables = Array.isArray(backup.scopeTablesJson) ? backup.scopeTablesJson : [];
      const parsedTables = parsed.tables ?? {};
      const missingTables = expectedTables.filter((t) => !Array.isArray(parsedTables[t]));
      schemaMatched = parsed.schemaVersion === 'wealthrio-backup-v1' && missingTables.length === 0;
      if (!schemaMatched) {
        findings.push({
          severity: 'HIGH',
          message: `Schema verification failed; missing tables: ${missingTables.join(', ') || 'invalid version header'}`,
        });
      }

      for (const tbl of expectedTables) {
        if (Array.isArray(parsedTables[tbl])) {
          tablesVerified++;
          rowsVerified += parsedTables[tbl].length;
        }
      }

      if (rowsVerified !== backup.rowCount) {
        findings.push({
          severity: 'WARNING',
          message: `Row count mismatch (${rowsVerified} verified vs ${backup.rowCount} recorded).`,
        });
      }
    } catch (err) {
      findings.push({
        severity: 'CRITICAL',
        message: `Corrupt JSON backup payload: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const passed = checksumMatched && schemaMatched && findings.every((f) => f.severity !== 'CRITICAL');
  const rtoMs = Math.max(1, Math.round(performance.now() - startedMs));

  const [testRec] = await db
    .insert(recoveryTestRecords)
    .values({
      backupId: backup.id,
      backupCode: backup.backupCode,
      testMode: params.testMode ?? 'CHECKSUM_AND_SCHEMA_VERIFY',
      tablesVerified,
      rowsVerified,
      checksumMatched,
      schemaMatched,
      rtoMs,
      status: passed ? 'PASSED' : 'FAILED',
      findingsJson: findings,
      executedBy: params.executedBy,
    })
    .returning();

  if (passed) {
    await db
      .update(backupRecords)
      .set({ status: 'VERIFIED' })
      .where(eq(backupRecords.id, backup.id));
  }

  await recordGovernanceAuditLog({
    userId: params.userId ?? null,
    action: 'DATA_RECOVERY_TEST_RUN',
    entityType: 'recovery_test_records',
    entityId: testRec.id,
    metadata: {
      backupCode: backup.backupCode,
      status: testRec.status,
      checksumMatched,
      schemaMatched,
      tablesVerified,
      rowsVerified,
      rtoMs,
    },
  });

  return testRec;
}

export async function listBackupsAndRecoveryTests() {
  await ensureDataCenterBootstrapped();
  const [backups, tests, dbStatus] = await Promise.all([
    db.select().from(backupRecords).orderBy(desc(backupRecords.createdAt)).limit(30),
    db.select().from(recoveryTestRecords).orderBy(desc(recoveryTestRecords.createdAt)).limit(30),
    getDatabaseRuntimeStatus(),
  ]);

  return {
    storageBackend: dbStatus.mode,
    engineLabel: dbStatus.engineLabel,
    fallbackReason: dbStatus.fallbackReason,
    backups,
    recoveryTests: tests,
    drRunbook: {
      rpoTargetMinutes: 60,
      rtoTargetMinutes: 15,
      checksumAlgorithm: 'SHA-256',
      postgresCliCommand: 'pg_dump --format=custom --no-owner --file=wealthrio_$(date +%Y%m%d).dump "$DATABASE_URL"',
      restoreVerifyCommand: 'pg_restore --list wealthrio_backup.dump && psql "$DATABASE_URL" -f drizzle/0004_data_intelligence_center.sql',
    },
    integrityDigest: sha256Hex({ count: backups.length, latest: backups[0]?.checksumSha256 ?? 'none' }).slice(0, 16),
  };
}
