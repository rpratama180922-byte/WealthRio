// Institutional Research Workbench — Shared Contracts & Types

export type ResearchSubmoduleKey =
  | 'overview'
  | 'workspace'
  | 'profile'
  | 'business-model'
  | 'segments'
  | 'industry-peers'
  | 'governance'
  | 'financials'
  | 'earnings-quality'
  | 'fundamental-score'
  | 'forecasting'
  | 'valuation'
  | 'scenarios'
  | 'thesis'
  | 'debate'
  | 'evidence'
  | 'catalysts-risks'
  | 'versions'
  | 'report'
  | 'archive';

export interface ResearchSubmoduleMeta {
  code: string;
  key: ResearchSubmoduleKey;
  label: string;
  shortLabel: string;
  category: 'Overview & Company' | 'Financials & Quality' | 'Forecast & Valuation' | 'Thesis, Debate & Reports';
  description: string;
}

export const RESEARCH_WORKBENCH_SUBMODULES: ResearchSubmoduleMeta[] = [
  { code: '01', key: 'overview', label: '01 Research Overview', shortLabel: 'Overview', category: 'Overview & Company', description: 'Universe emiten riset, status cakupan, target harga & prioritas investigasi.' },
  { code: '02', key: 'workspace', label: '02 Company Research Workspace', shortLabel: 'Workspace', category: 'Overview & Company', description: 'Pusat komando terintegrasi per emiten: harga, segmen, valuasi, tesis & peringatan.' },
  { code: '03', key: 'profile', label: '03 Company Profile & Corporate Intelligence', shortLabel: 'Profile', category: 'Overview & Company', description: 'Identitas emiten, papan pencatatan, syariah, indeks, auditor & rekam korporasi.' },
  { code: '04', key: 'business-model', label: '04 Business Model Intelligence', shortLabel: 'Business Model', category: 'Overview & Company', description: 'Produk, model pendapatan, struktur biaya, kanal distribusi, pemasok & siklus.' },
  { code: '05', key: 'segments', label: '05 Segment & Geographic Revenue Analysis', shortLabel: 'Segments', category: 'Overview & Company', description: 'Pendapatan per segmen bisnis & geografi, margin, YoY growth & alokasi modal.' },
  { code: '06', key: 'industry-peers', label: '06 Industry & Competitor Intelligence', shortLabel: 'Industry & Peers', category: 'Overview & Company', description: 'Posisi kompetitif, Porter Five Forces, pangsa pasar & perbandingan peer sektor.' },
  { code: '07', key: 'governance', label: '07 Management & Corporate Governance', shortLabel: 'Governance', category: 'Overview & Company', description: 'Pemegang saham pengendali, struktur manajemen, insider/free-float & catatan tata kelola.' },
  { code: '08', key: 'financials', label: '08 Financial Statement Analyzer', shortLabel: 'Financials', category: 'Financials & Quality', description: 'Laba rugi, neraca, arus kas, common-size vertikal/horizontal & rekonsiliasi A=L+E.' },
  { code: '09', key: 'earnings-quality', label: '09 Earnings Quality & Red Flags', shortLabel: 'Earnings Quality', category: 'Financials & Quality', description: 'Beneish M-Score, Sloan Accrual, DuPont 5-faktor, CCC & deteksi red flag.' },
  { code: '10', key: 'fundamental-score', label: '10 Fundamental Quality Scoring', shortLabel: 'Quality Score', category: 'Financials & Quality', description: 'Skor transparan 8 dimensi dengan bobot dapat dikonfigurasi & peringatan data hilang.' },
  { code: '11', key: 'forecasting', label: '11 Financial Forecasting', shortLabel: 'Forecasting', category: 'Forecast & Valuation', description: 'Model proyeksi 3-statement terintegrasi berbasis driver pendapatan, margin, capex & NWC.' },
  { code: '12', key: 'valuation', label: '12 Valuation Modeling', shortLabel: 'Valuation', category: 'Forecast & Valuation', description: 'DCF, DDM, Two-Stage DDM, APV, Reverse DCF, Residual Income, Peer & Football Field.' },
  { code: '13', key: 'scenarios', label: '13 Scenario & Sensitivity Analysis', shortLabel: 'Scenarios', category: 'Forecast & Valuation', description: 'Bull/Base/Bear skenario makro & matriks sensitivitas 2D WACC vs Terminal Growth.' },
  { code: '14', key: 'thesis', label: '14 Investment Thesis Builder', shortLabel: 'Thesis Builder', category: 'Thesis, Debate & Reports', description: 'Tesis inti terstruktur, pilar nilai, invalidation triggers & monitoring metrics.' },
  { code: '15', key: 'debate', label: '15 Bull/Bear Debate', shortLabel: 'Bull/Bear', category: 'Thesis, Debate & Reports', description: 'Argumen Bull vs Bear & Independent Adjudicator yang menandai klaim tanpa bukti.' },
  { code: '16', key: 'evidence', label: '16 Research Evidence Manager', shortLabel: 'Evidence', category: 'Thesis, Debate & Reports', description: 'Registri bukti klaim dengan kategori epistemik, sumber, halaman & status verifikasi.' },
  { code: '17', key: 'catalysts-risks', label: '17 Catalyst & Risk Monitor', shortLabel: 'Catalysts & Risks', category: 'Thesis, Debate & Reports', description: 'Katalis utama berjangka waktu & matriks risiko probabilitas/dampak.' },
  { code: '18', key: 'versions', label: '18 Research Version Control', shortLabel: 'Versions', category: 'Thesis, Debate & Reports', description: 'Snapshot riset immutable, diff asumsi/valuasi/tesis & persetujuan ke Decision Hub.' },
  { code: '19', key: 'report', label: '19 Analyst Report Generator', shortLabel: 'Report', category: 'Thesis, Debate & Reports', description: 'Laporan analis institusional lengkap dengan ekspor PDF, XLSX, CSV, JSON & HTML.' },
  { code: '20', key: 'archive', label: '20 Research History & Archive', shortLabel: 'Archive', category: 'Thesis, Debate & Reports', description: 'Arsip snapshot historis, riwayat laporan & audit trail lintas revisi.' },
];

export type EvidenceCategory =
  | 'VERIFIED_FACT'
  | 'CALCULATED_METRIC'
  | 'ANALYST_ASSUMPTION'
  | 'AI_INTERPRETATION';

export type ResearchStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'UNDER_REVIEW' | 'APPROVED' | 'ARCHIVED';
export type ResearchRating = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'UNDERPERFORM' | 'SELL';
export type VerificationStatus = 'VERIFIED' | 'PENDING' | 'DISPUTED' | 'STALE';

export interface FundamentalDimensionWeight {
  profitability: number;
  growth: number;
  balanceSheet: number;
  cashFlow: number;
  earningsQuality: number;
  capitalEfficiency: number;
  competitiveStrength: number;
  governance: number;
}

export const DEFAULT_FUNDAMENTAL_WEIGHTS: FundamentalDimensionWeight = {
  profitability: 18,
  growth: 14,
  balanceSheet: 14,
  cashFlow: 14,
  earningsQuality: 12,
  capitalEfficiency: 12,
  competitiveStrength: 10,
  governance: 6,
};

export interface FundamentalDimensionDetail {
  key: keyof FundamentalDimensionWeight;
  label: string;
  weightPct: number;
  rawScore: number | null; // 0..100
  weightedContribution: number;
  status: 'MEASURED' | 'PARTIAL' | 'MISSING_DATA';
  explanation: string;
  inputsUsed: Array<{ metric: string; value: string; source: string }>;
  missingFields: string[];
}

export interface TransparentFundamentalScoreResult {
  symbol: string;
  totalScore: number; // 0..100 normalized across measured weights
  ratingLabel: 'ELITE' | 'STRONG' | 'AVERAGE' | 'WEAK';
  measuredWeightPct: number;
  weights: FundamentalDimensionWeight;
  dimensions: FundamentalDimensionDetail[];
  piotroskiFScore: number | null;
  altmanZScore: number | null;
  altmanZone: string;
  beneishMScore: number | null;
  beneishVerdict: string;
  sloanAccrual: number | null;
  sloanVerdict: string;
  missingDataWarnings: string[];
}

export interface BusinessModelProfileOutput {
  symbol: string;
  productsServices: string[];
  revenueModel: string;
  costStructure: string;
  customerSegments: string[];
  geographicExposure: Array<{ region: string; sharePct: number; note: string }>;
  distributionChannels: string[];
  supplierDependencies: string;
  competitivePositioning: string;
  businessCycle: 'DEFENSIVE_STABLE' | 'SECULAR_GROWTH' | 'CYCLICAL_RATE_SENSITIVE' | 'COMMODITY_CYCLICAL';
  revenueConcentrationNote: string;
  narrativeSummary: string;
  evidenceCategory: EvidenceCategory;
  dataWarnings: string[];
}

export interface SegmentLineInput {
  segmentType: 'BUSINESS' | 'GEOGRAPHIC';
  segmentName: string;
  fiscalYear: number;
  revenueAmount: number | null;
  revenueSharePct: number;
  yoyGrowthPct: number | null;
  operatingMarginPct: number | null;
  capitalAllocationAmount: number | null;
  forecastGrowthPct: number | null;
  sourceRef: string;
  dataStatus: 'REPORTED' | 'ANALYST_ESTIMATE' | 'MISSING';
}

export interface SegmentSummaryMetrics {
  totalSegments: number;
  latestFiscalYear: number | null;
  businessSegments: SegmentLineInput[];
  geographicSegments: SegmentLineInput[];
  herfindahlConcentrationIndex: number | null;
  fastestGrowingSegment: string | null;
  highestMarginSegment: string | null;
  shareSumPct: number;
  warnings: string[];
}

export interface FootballFieldRange {
  modelKey: string;
  modelName: string;
  category: 'INTRINSIC' | 'DIVIDEND' | 'RELATIVE' | 'ASSET_FLOOR' | 'MARKET';
  status: 'VALID' | 'INSUFFICIENT_DATA';
  lowValue: number | null;
  midValue: number | null;
  highValue: number | null;
  upsideMidPct: number | null;
  weightInCompositePct: number;
  formulaSummary: string;
  unit: string;
  sourceRef: string;
  reasonIfUnavailable?: string;
}

export interface ValuationSensitivityGrid {
  waccValuesPct: number[];
  terminalGrowthValuesPct: number[];
  matrix: Array<Array<{ waccPct: number; tgPct: number; fairValue: number | null; upsidePct: number | null }>>;
}

export interface UnifiedValuationAssumptions {
  revenueGrowth5yPct: number;
  ebitMarginPct: number;
  terminalGrowthPct: number;
  waccOverridePct: number | null;
  riskFreeRatePct: number;
  equityRiskPremiumPct: number;
  beta: number;
  costOfDebtPct: number;
  taxRatePct: number;
  dividendGrowthPct: number;
  twoStageHighGrowthPct: number;
  twoStageYears: number;
  targetPeMultiple: number | null;
  targetPbvMultiple: number | null;
  targetEvEbitdaMultiple: number | null;
  distressProbPct: number;
}

export interface UnifiedValuationSuiteResult {
  symbol: string;
  currentPrice: number;
  asOfDate: string;
  assumptionsUsed: UnifiedValuationAssumptions;
  capmWacc: {
    costOfEquityPct: number;
    afterTaxCostOfDebtPct: number;
    waccPct: number;
    effectiveWaccPct: number;
    equityWeightPct: number;
    debtWeightPct: number;
  };
  dcf: {
    status: string;
    fairValue: number | null;
    upsidePct: number | null;
    enterpriseValue: number | null;
    equityValue: number | null;
    pvCashflows: number | null;
    pvTerminalValue: number | null;
    projectedFcf: number[];
    reason?: string;
  };
  bullDcfFairValue: number | null;
  bearDcfFairValue: number | null;
  ddm: { status: string; fairValue: number | null; upsidePct: number | null; reason?: string };
  twoStageDdm: { status: string; fairValue: number | null; upsidePct: number | null; reason?: string };
  apv: { status: string; fairValue: number | null; pvTaxShield: number | null; expectedDistressCost: number | null; reason?: string };
  reverseDcf: {
    status: string;
    impliedGrowth5yPct: number | null;
    historicalGrowthPct: number | null;
    expectationGapPct: number | null;
    assessment: string;
  };
  residualIncome: { status: string; fairValue: number | null; bvps: number | null; upsidePct: number | null; reason?: string };
  ownerEarnings: { status: string; fairValue: number | null; upsidePct: number | null; reason?: string };
  grahamFloor: { status: string; grahamNumber: number | null; netCashPerShare: number | null; bankingCaveat: string | null };
  relativeValuation: {
    peerMedianPer: number | null;
    peerMedianPbv: number | null;
    peerMedianEvEbitda: number | null;
    impliedPerPrice: number | null;
    impliedPbvPrice: number | null;
    impliedCompositeRelativePrice: number | null;
    peerCount: number;
  };
  threeStatementSummary: {
    forecastYears: Array<{
      year: number;
      revenue: number;
      ebit: number;
      netIncome: number;
      freeCashFlow: number;
      totalAssets: number;
      totalEquity: number;
    }>;
    impliedIntrinsicPrice: number | null;
  };
  footballField: FootballFieldRange[];
  sensitivityGrid: ValuationSensitivityGrid;
  weightedCompositeFairValue: number | null;
  weightedUpsidePct: number | null;
  impliedRating: ResearchRating;
  provenance: {
    calculatedAt: string;
    engineModules: string[];
    sourceProvider: string;
    unit: 'IDR_PER_SHARE';
    warnings: string[];
  };
}

export interface DebateArgumentPoint {
  point: string;
  evidenceCategory: EvidenceCategory;
  metricRef: string;
  hasVerifiedEvidence: boolean;
}

export interface BullBearDebateResult {
  symbol: string;
  bullCase: {
    headline: string;
    targetUpsidePct: number | null;
    pillars: DebateArgumentPoint[];
    keyCatalysts: string[];
  };
  bearCase: {
    headline: string;
    downsideRiskNote: string;
    pillars: DebateArgumentPoint[];
    keyRisks: string[];
  };
  adjudicatorVerdict: {
    verdictLabel: string;
    consensusConviction: 'HIGH' | 'MEDIUM' | 'LOW';
    evidenceCoveragePct: number;
    summary: string;
    recommendedAction: string;
  };
  unsupportedClaims: string[];
  unresolvedDisagreements: string[];
  invalidationTriggers: string[];
}
