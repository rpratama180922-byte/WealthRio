import {
  RESEARCH_WORKBENCH_SUBMODULES,
  type BusinessModelProfileOutput,
  type EvidenceCategory,
  type FootballFieldRange,
  type FundamentalDimensionWeight,
  type ResearchRating,
  type ResearchStatus,
  type ResearchSubmoduleKey,
  type ResearchSubmoduleMeta,
  type SegmentLineInput,
  type SegmentSummaryMetrics,
  type TransparentFundamentalScoreResult,
  type UnifiedValuationAssumptions,
  type UnifiedValuationSuiteResult,
  type VerificationStatus,
} from '../../lib/researchWorkbench/types.ts';

export { RESEARCH_WORKBENCH_SUBMODULES, type ResearchSubmoduleKey, type ResearchSubmoduleMeta };

export interface CoverageUniverseRow {
  symbol: string;
  companyName: string;
  sectorName: string;
  board: string;
  lastPrice: number;
  changePct: number;
  priceDate: string | null;
  workspaceId: string | null;
  researchStatus: ResearchStatus;
  conviction: string;
  rating: string;
  targetPrice: number | null;
  impliedUpsidePct: number | null;
  activeVersion: number;
  dataQualityStatus: string;
  evidenceCount: number;
  upcomingCatalysts: number;
  activeRisks: number;
  lastRunAt: string | null;
}

export interface ResearchOverviewResponse {
  asOfDate: string;
  summary: {
    totalUniverse: number;
    activeWorkspaces: number;
    approvedCount: number;
    inReviewCount: number;
    totalVerifiedEvidence: number;
    upcomingCatalystsCount: number;
  };
  coverageUniverse: CoverageUniverseRow[];
}

export interface ThesisEvidenceRow {
  id: string;
  symbol: string;
  claim: string;
  source: string;
  publicationDate: string;
  dataPeriod: string;
  referencePage: string;
  evidenceCategory: EvidenceCategory;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  verificationStatus: VerificationStatus;
  linkedSectionKey: string;
  notes: string | null;
  createdAt: string;
}

export interface ThesisRiskRow {
  id: string;
  riskTitle: string;
  riskCategory: string;
  probability: 'HIGH' | 'MEDIUM' | 'LOW';
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  earlyWarningIndicator: string;
  mitigationPlan: string;
  status: string;
  createdAt: string;
}

export interface CatalystRecordRow {
  id: string;
  title: string;
  catalystType: string;
  expectedWindow: string;
  direction: 'POSITIVE' | 'NEGATIVE' | 'BINARY';
  probabilityPct: number;
  expectedImpactSummary: string;
  status: string;
  sourceRef: string;
  createdAt: string;
}

export interface ResearchDebateRow {
  id: string;
  symbol: string;
  bullCaseJson: {
    headline: string;
    targetUpsidePct: number | null;
    pillars: Array<{ point: string; evidenceCategory: EvidenceCategory; metricRef: string; hasVerifiedEvidence: boolean }>;
    keyCatalysts: string[];
  };
  bearCaseJson: {
    headline: string;
    downsideRiskNote: string;
    pillars: Array<{ point: string; evidenceCategory: EvidenceCategory; metricRef: string; hasVerifiedEvidence: boolean }>;
    keyRisks: string[];
  };
  adjudicatorVerdictJson: {
    verdictLabel: string;
    consensusConviction: 'HIGH' | 'MEDIUM' | 'LOW';
    evidenceCoveragePct: number;
    summary: string;
    recommendedAction: string;
  };
  unsupportedClaimsJson: string[];
  unresolvedDisagreementsJson: string[];
  invalidationTriggersJson: string[];
  consensusConviction: string;
  createdAt: string;
}

export interface ResearchVersionRow {
  id: string;
  versionNumber: number;
  versionTag: string;
  researchStatus: ResearchStatus;
  snapshotHash: string;
  thesisSummary: string;
  valuationFairValue: string | null;
  assumptionsDiffJson: Array<{ field: string; previous: string; current: string }>;
  valuationChangeJson: { previousFairValue: number | null; newFairValue: number | null; deltaPct: number | null };
  thesisChangeJson: { changed: boolean; summary: string };
  approvalStatus: string;
  approvedAt: string | null;
  handoffDecisionId: string | null;
  createdAt: string;
}

export interface AnalystReportRow {
  id: string;
  reportTitle: string;
  versionNumber: number;
  format: string;
  reportPayloadJson: Record<string, unknown>;
  warningsJson: string[];
  markdownContent: string;
  createdAt: string;
}

export interface ResearchSnapshotRow {
  id: string;
  snapshotCode: string;
  asOfDate: string;
  marketCapIdr: string | null;
  lastPrice: string;
  changePct: string;
  workflowStepsJson: Array<{ step: number; title: string; engine: string; status: string; detail: string }>;
  summaryJson: Record<string, unknown>;
  missingDataWarningsJson: string[];
  createdAt: string;
}

export interface ResearchWorkspacePayload {
  submodulesDirectory: ResearchSubmoduleMeta[];
  workspace: {
    id: string;
    symbol: string;
    companyName: string;
    exchangeCode: string;
    sectorName: string;
    researchStatus: ResearchStatus;
    conviction: string;
    rating: ResearchRating;
    targetPrice: string | null;
    lastPrice: string | null;
    dataQualityStatus: string;
    dataFreshnessLabel: string;
    activeVersion: number;
    lastRunAt: string | null;
  };
  companyHeader: {
    symbol: string;
    companyName: string;
    exchangeCode: string;
    sectorName: string;
    board: string;
    isSyariah: boolean;
    indicesMembership: string[];
    listingDate: string | null;
    marketCapIdr: number | null;
    lastPrice: number;
    prevClose: number;
    changePct: number;
    sharesOutstanding: number | null;
    researchStatus: ResearchStatus;
    conviction: string;
    rating: ResearchRating;
    targetPrice: number | null;
    lastFinancialUpdate: string;
    dataQualityStatus: string;
    dataFreshnessStatus: string;
    auditor: string | null;
    overview: string | null;
  };
  priceSeries: Array<{ date: string; close: number; rawClose: number; volume: number }>;
  governedMetadata: {
    ohlcv: {
      datasetCode: string;
      sourceId: string;
      qualityStatus: string;
      freshnessStatus: string;
      recordCount: number;
    };
    financials: {
      sourceId: string;
      qualityStatus: string;
      pitEffectiveDate: string;
    } | null;
    excludedFutureCount: number;
    revisionsCount: number;
  };
  businessModel: BusinessModelProfileOutput;
  segments: SegmentLineInput[];
  segmentSummary: SegmentSummaryMetrics;
  peers: Array<{
    symbol: string;
    name: string;
    close: number;
    changePct: number;
    marketCap: number | null;
    per: number | null;
    pbv: number | null;
    roePct: number | null;
    der: number | null;
    netMarginPct: number | null;
    dividendYieldPct: number | null;
  }>;
  moatAndFiveForces: {
    totalMoatScore: number;
    moatRating: string;
    businessSummary: string;
    moatDimensions: Array<{ id: string; dimension: string; score: number; maxScore: number; strength: string; evidence: string }>;
    porterFiveForces: Array<{ force: string; intensity: string; rationale: string }>;
  };
  governance: {
    shareholders: Array<{ holderName: string; holderType: string; shares: number; ownershipPct: number; asOfDate: string }>;
    management: Array<{ name: string; role: string; tenureYears?: number }>;
    auditor: string | null;
    board: string;
    isSyariah: boolean;
  };
  statements: Array<{
    fiscalYear: number;
    statementType: string;
    publicationDate?: string;
    sourceProvider?: string;
    items: Array<{ lineCode: string; lineName: string; amount: number }>;
  }>;
  ratiosHistory: Array<{
    fiscalYear: number;
    per: number | null;
    pbv: number | null;
    evEbitda?: number | null;
    roePct: number | null;
    roaPct?: number | null;
    roicPct?: number | null;
    der: number | null;
    currentRatio?: number | null;
    grossMarginPct?: number | null;
    operatingMarginPct?: number | null;
    netMarginPct?: number | null;
    revenueGrowthPct?: number | null;
    epsGrowthPct?: number | null;
    netIncomeGrowthPct?: number | null;
    dividendYieldPct?: number | null;
    freeCashFlow?: number | null;
  }>;
  statementDiagnostics: {
    completenessPct: number;
    validationChecks: Array<{ check: string; status: string; detail: string }>;
    anomalies: string[];
  };
  earningsQuality: {
    beneishMScore: {
      score: number | null;
      verdict: string;
      components: Array<{ code: string; name: string; value: number | null; benchmark: string }>;
      explanation: string;
    };
    sloanAccrual: { accrualRatioPct: number | null; cashConversionRatio: number | null; verdict: string; explanation: string };
    workingCapital: { dsoDays: number | null; dioDays: number | null; dpoDays: number | null; cccDays: number | null };
    dupont5Factor: {
      status: string;
      taxBurden: number | null;
      interestBurden: number | null;
      ebitMarginPct: number | null;
      assetTurnover: number | null;
      equityMultiplier: number | null;
      computedRoePct: number | null;
    };
    dataProvenance: { sourceProvider: string; methodologyVersion: string; limitations: string[] };
  };
  scorecard: TransparentFundamentalScoreResult;
  valuation: UnifiedValuationSuiteResult;
  valuationRunsHistory: Array<{
    id: string;
    runCode: string;
    weightedFairValue: string | null;
    upsidePct: string | null;
    createdAt: string;
  }>;
  macroRegime: {
    regimeLabel: string;
    narrative: string;
    scenarios: Array<{ id: string; label: string; equityMultipleImpactPct: number; waccShiftBps: number; description: string }>;
  };
  thesis: {
    id: string;
    title: string;
    conviction: 'HIGH' | 'MEDIUM' | 'LOW';
    horizon: string;
    targetPrice: string;
    entryRationale: string;
    exitRationale: string;
    riskFactors: string;
    catalysts: string | null;
    status: 'ACTIVE' | 'CLOSED' | 'WATCHING';
    updatedAt: string;
  } | null;
  evidence: ThesisEvidenceRow[];
  risks: ThesisRiskRow[];
  catalysts: CatalystRecordRow[];
  latestDebate: ResearchDebateRow | null;
  debatesHistory: ResearchDebateRow[];
  sections: Array<{ sectionKey: string; title: string; status: string; evidenceCount: number; updatedAt: string }>;
  snapshots: ResearchSnapshotRow[];
  versions: ResearchVersionRow[];
  reports: AnalystReportRow[];
  linkedDecisions: Array<{
    id: string;
    decisionType: string;
    status: string;
    entryPrice: string;
    targetPrice: string | null;
    expectedReturnPct: string | null;
    approvalStatus: string;
    createdAt: string;
  }>;
}

export type {
  FundamentalDimensionWeight,
  FootballFieldRange,
  SegmentLineInput,
  UnifiedValuationAssumptions,
};
