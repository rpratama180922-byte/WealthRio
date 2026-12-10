export type DataQualityStatus = 'VALID' | 'WARNING' | 'INVALID' | 'STALE' | 'QUARANTINED';

export type FreshnessStatus = 'REAL_TIME' | 'DELAYED' | 'RECENTLY_UPDATED' | 'STALE' | 'UNAVAILABLE';

export type QualityRuleSeverity = 'CRITICAL' | 'HIGH' | 'WARNING' | 'INFO';

export type QualityRuleAction = 'QUARANTINE' | 'FLAG_WARNING' | 'REJECT';

export interface GovernanceMetadata {
  datasetId: string;
  datasetCode: string;
  version: number;
  sourceId: string;
  qualityStatus: DataQualityStatus;
  freshnessStatus: FreshnessStatus;
  availableAt: string;
  retrievedAt: string;
  lineageId: string;
  storageBackend?: 'POSTGRESQL' | 'MOCK_MEMORY';
}

export interface DataQualityRuleConfig {
  ruleCode: string;
  name: string;
  category: 'OHLCV' | 'FINANCIALS' | 'CORPORATE_ACTIONS' | 'FRESHNESS' | 'RECONCILIATION';
  severity: QualityRuleSeverity;
  actionOnFail: QualityRuleAction;
  isEnabled: boolean;
  thresholdConfig: Record<string, number | string | boolean>;
  description: string;
}

export interface OhlcvCandidateBar {
  symbol: string;
  priceDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose?: number;
  volume: number;
  currency?: string;
  sourceCode?: string;
}

export interface QualityViolationFinding {
  ruleCode: string;
  entityKey: string;
  recordDate: string | null;
  status: DataQualityStatus;
  severity: QualityRuleSeverity;
  details: string;
  rawPayload: Record<string, unknown>;
}

export interface OhlcvValidationBatchResult {
  trustedBars: OhlcvCandidateBar[];
  warningBars: OhlcvCandidateBar[];
  quarantinedRecords: QualityViolationFinding[];
  allFindings: QualityViolationFinding[];
  overallStatus: DataQualityStatus;
  summary: {
    total: number;
    valid: number;
    warning: number;
    quarantined: number;
    rejected: number;
  };
}

export interface FinancialStatementValidationInput {
  symbol: string;
  periodKey: string;
  publicationDate: string | null;
  currency: string;
  expectedCurrency?: string;
  totalAssets?: number;
  totalLiabilities?: number;
  totalEquity?: number;
  revenue?: number;
  netIncome?: number;
  cfo?: number;
}

export type CorporateActionKind =
  | 'STOCK_SPLIT'
  | 'REVERSE_SPLIT'
  | 'CASH_DIVIDEND'
  | 'STOCK_DIVIDEND'
  | 'RIGHTS_ISSUE'
  | 'BONUS_SHARES';

export interface CorporateActionEventInput {
  symbol: string;
  actionType: CorporateActionKind;
  effectiveDate: string;
  exDate?: string;
  ratioNumerator?: number;
  ratioDenominator?: number;
  cashAmountPerShare?: number;
  exercisePrice?: number;
  referenceClosePrice?: number;
}

export interface AdjustedOhlcvBar {
  symbol: string;
  priceDate: string;
  rawOpen: number;
  rawHigh: number;
  rawLow: number;
  rawClose: number;
  rawVolume: number;
  adjustedOpen: number;
  adjustedHigh: number;
  adjustedLow: number;
  adjustedClose: number;
  adjustedVolume: number;
  cumulativeFactor: number;
  appliedEvents: string[];
}

export interface PointInTimeVersionRecord<TPayload = Record<string, unknown>> {
  id: string;
  datasetCode: string;
  entityKey: string;
  periodKey: string;
  metricScope: string;
  effectiveDate: string;
  publicationDate: string;
  availableAt: string;
  ingestionTimestamp: string;
  revisionTimestamp: string;
  version: number;
  isLatestRevision: boolean;
  isRestated: boolean;
  sourceCode: string;
  lineageId: string;
  payload: TPayload;
}

export interface ReconciliationSeriesPoint {
  entityKey: string;
  recordDate: string;
  close: number;
  volume?: number;
}

export interface ReconciliationDiscrepancy {
  entityKey: string;
  recordDate: string;
  valueA: number | null;
  valueB: number | null;
  deviationPct: number;
  reason: 'PRICE_MISMATCH' | 'MISSING_IN_A' | 'MISSING_IN_B' | 'VOLUME_MISMATCH';
}

export interface ReconciliationSummaryResult {
  totalCompared: number;
  matchedCount: number;
  discrepancyCount: number;
  maxDeviationPct: number;
  status: 'MATCHED' | 'DISCREPANCIES_FOUND';
  discrepancies: ReconciliationDiscrepancy[];
}

export type DataCenterSubmoduleId =
  | 'overview'
  | 'sources'
  | 'providers'
  | 'financial-statements'
  | 'historical-ohlcv'
  | 'intraday'
  | 'corporate-actions'
  | 'normalization'
  | 'quality'
  | 'reconciliation'
  | 'point-in-time'
  | 'lineage'
  | 'freshness'
  | 'revisions'
  | 'import-export'
  | 'backup-recovery'
  | 'access-governance';
