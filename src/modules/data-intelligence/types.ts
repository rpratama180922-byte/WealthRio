import type { DataCenterSubmoduleId } from '../../lib/dataGovernance/types.ts';

export interface SubmoduleDef {
  id: DataCenterSubmoduleId;
  code: string;
  label: string;
  shortDesc: string;
}

export const DATA_CENTER_SUBMODULES: SubmoduleDef[] = [
  { id: 'overview', code: '01', label: 'Data Operations Overview', shortDesc: 'Executive telemetry, pipeline status & governed dataset registry' },
  { id: 'sources', code: '02', label: 'Data Source Registry', shortDesc: 'Authoritative feed catalog, auth mode, coverage & licensing' },
  { id: 'providers', code: '03', label: 'Market Data Provider Management', shortDesc: 'Provider prioritization, fallback routing & health control' },
  { id: 'financial-statements', code: '04', label: 'Financial Statement Repository', shortDesc: '3-statement repository, publication dates & restatements' },
  { id: 'historical-ohlcv', code: '05', label: 'Historical OHLCV Repository', shortDesc: 'Raw vs corporate-action-adjusted daily OHLCV bars' },
  { id: 'intraday', code: '06', label: 'Intraday Data Repository', shortDesc: 'Session bars, interval feeds & timestamp coverage' },
  { id: 'corporate-actions', code: '07', label: 'Corporate Action Adjustment Engine', shortDesc: 'Splits, reverse splits, dividends, bonus & TERP rights' },
  { id: 'normalization', code: '08', label: 'Data Normalization Engine', shortDesc: 'Ticker, currency, decimal & schema normalization tester' },
  { id: 'quality', code: '09', label: 'Data Quality & Validation', shortDesc: 'Configurable rules & quarantine gate blocking bad records' },
  { id: 'reconciliation', code: '10', label: 'Data Reconciliation Center', shortDesc: 'Cross-source reconciliation & deviation diagnostics' },
  { id: 'point-in-time', code: '11', label: 'Point-in-Time Data Management', shortDesc: 'As-of historical query engine preventing look-ahead bias' },
  { id: 'lineage', code: '12', label: 'Data Lineage & Provenance', shortDesc: 'Source-to-module provenance DAG & SHA-256 hashes' },
  { id: 'freshness', code: '13', label: 'Data Freshness Monitoring', shortDesc: 'Real-time / Delayed / Stale status & SLA thresholds' },
  { id: 'revisions', code: '14', label: 'Data Revision History', shortDesc: 'Immutable field-level audit trail for restatements & edits' },
  { id: 'import-export', code: '15', label: 'Data Import & Export', shortDesc: 'Quarantine-gated JSON/CSV import & sanitized export' },
  { id: 'backup-recovery', code: '16', label: 'Data Backup & Recovery', shortDesc: 'Logical snapshots, SHA-256 checksum & restore testing' },
  { id: 'access-governance', code: '17', label: 'Data Access Governance', shortDesc: 'Role & workspace dataset policies + PII masking rules' },
];

export interface DataCenterDashboardSnapshot {
  kpis: {
    totalDatasets: number;
    totalRecords: number;
    activeSourcesCount: number;
    totalSourcesCount: number;
    qualityScorePct: number;
    openQuarantinedCount: number;
    failedJobs24h: number;
    pitRecordsCount: number;
    revisionsCount: number;
    storageBackend: 'POSTGRESQL' | 'MOCK_MEMORY';
    engineLabel: string;
  };
  sources: Array<{
    id: string;
    sourceCode: string;
    providerName: string;
    category: string;
    integrationType: string;
    endpointConfig: Record<string, unknown>;
    authMethod: string;
    coverageScope: string;
    historicalFromDate: string | null;
    updateFrequency: string;
    reliabilityScore: string;
    priorityOrder: number;
    fallbackSourceCode: string | null;
    lastSyncAt: string | null;
    connectionStatus: string;
    errorHistoryJson: Array<Record<string, unknown>>;
    licenseRestrictions: string;
    isEnabled: boolean;
  }>;
  datasets: Array<{
    id: string;
    datasetCode: string;
    name: string;
    category: string;
    canonicalTable: string;
    primarySourceCode: string;
    currentVersion: number;
    qualityStatus: string;
    freshnessStatus: string;
    computedFreshnessStatus: string;
    freshnessThresholdMinutes: number;
    ageMinutes: number;
    isWithinSla: boolean;
    recordCount: number;
    quarantinedCount: number;
    pitEnabled: boolean;
    consumingModulesJson: string[];
    lastUpdatedAt: string;
  }>;
  versions: Array<{
    id: string;
    datasetCode: string;
    versionNumber: number;
    versionTag: string;
    schemaHash: string;
    dataHash: string;
    recordCount: number;
    qualityScore: string;
    createdBy: string;
    notes: string | null;
    createdAt: string;
  }>;
  jobs: Array<{
    id: string;
    jobCode: string;
    sourceCode: string;
    datasetCode: string;
    jobMode: string;
    status: string;
    recordsTotal: number;
    recordsValid: number;
    recordsWarning: number;
    recordsQuarantined: number;
    recordsRejected: number;
    durationMs: number;
    startedAt: string;
  }>;
  rules: Array<{
    id: string;
    ruleCode: string;
    name: string;
    category: string;
    severity: string;
    actionOnFail: string;
    thresholdConfigJson: Record<string, unknown>;
    description: string;
    isEnabled: boolean;
  }>;
  qualityResults: Array<{
    id: string;
    ruleCode: string;
    datasetCode: string;
    entityKey: string;
    recordDate: string | null;
    status: string;
    severity: string;
    details: string;
    resolutionStatus: string;
    resolvedBy: string | null;
    detectedAt: string;
  }>;
  reconciliationRuns: Array<{
    id: string;
    runCode: string;
    datasetCode: string;
    sourceA: string;
    sourceB: string;
    totalCompared: number;
    matchedCount: number;
    discrepancyCount: number;
    maxDeviationPct: string;
    status: string;
    discrepanciesJson: Array<Record<string, unknown>>;
    executedBy: string;
    createdAt: string;
  }>;
  pitVersions: Array<{
    id: string;
    datasetCode: string;
    entityKey: string;
    periodKey: string;
    metricScope: string;
    effectiveDate: string;
    publicationDate: string;
    availableAt: string;
    version: number;
    isLatestRevision: boolean;
    isRestated: boolean;
    sourceCode: string;
    lineageId: string;
    payloadJson: Record<string, unknown>;
  }>;
  revisions: Array<{
    id: string;
    datasetCode: string;
    entityKey: string;
    periodKey: string;
    fieldName: string;
    previousValue: string | null;
    newValue: string | null;
    revisionType: string;
    revisionReason: string;
    version: number;
    changedBy: string;
    createdAt: string;
  }>;
  lineage: Array<{
    id: string;
    lineageCode: string;
    datasetCode: string;
    entityKey: string;
    sourceCode: string;
    ingestionJobId: string | null;
    normalizationStage: string;
    validationStatus: string;
    adjustmentVersion: string;
    canonicalTarget: string;
    consumingModulesJson: string[];
    dataHash: string;
    lineageChainJson: Array<Record<string, unknown>>;
    createdAt: string;
  }>;
  corporateActionAdjustments: Array<{
    id: string;
    symbol: string;
    actionType: string;
    effectiveDate: string;
    exDate: string | null;
    ratioFactor: string;
    adjustmentFactor: string;
    cumulativeFactor: string;
    rawReferencePrice: string | null;
    adjustedReferencePrice: string | null;
    status: string;
    formulaNotes: string;
  }>;
  policies: Array<{
    id: string;
    policyCode: string;
    roleName: string;
    datasetCode: string;
    allowedScopesJson: string[];
    piiMaskingEnabled: boolean;
    requireStrictAudit: boolean;
    isActive: boolean;
    updatedBy: string;
    updatedAt: string;
  }>;
  universeSymbols: Array<{ symbol: string; name: string; currency: string }>;
  intradayPreview: Array<{
    id: string;
    interval: string;
    timestampUtc: string;
    open: string;
    high: string;
    low: string;
    close: string;
    volume: string;
    sourceProvider: string;
  }>;
  indicesCount: number;
  latestIndexDate: string | null;
}

export function statusTextColor(status: string): string {
  switch (status) {
    case 'VALID':
    case 'ACTIVE':
    case 'COMPLETED':
    case 'MATCHED':
    case 'PASSED':
    case 'VERIFIED':
    case 'REAL_TIME':
    case 'RECENTLY_UPDATED':
    case 'APPLIED':
      return 'text-[#166534] dark:text-[#22C55E]';
    case 'WARNING':
    case 'DELAYED':
    case 'PARTIAL':
    case 'STANDBY':
    case 'DEGRADED':
    case 'DISCREPANCIES_FOUND':
      return 'text-[#92400E] dark:text-[#F59E0B]';
    case 'QUARANTINED':
    case 'INVALID':
    case 'STALE':
    case 'FAILED':
    case 'UNAVAILABLE':
    case 'DISCONNECTED':
      return 'text-[#B91C1C] dark:text-[#F87171]';
    default:
      return 'text-[var(--wt-muted)]';
  }
}
