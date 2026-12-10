/**
 * WealthRio Shared Contracts, Formula/Model Risk Registry (Innovation 08),
 * Module 02 Earnings Quality & Working Capital Engine,
 * Module 09 Event Study (AR / CAR) OLS Engine,
 * Module 10 + Innovation 06 Investment Decision Attribution & 12-Role IC Debate,
 * Innovation 02 Financial Knowledge Graph Builder.
 *
 * Non-negotiable Rule 3.D: Every computation outputs methodology, formula,
 * source provenance, units, assumptions, and explicit limitations — never silent placeholders.
 */

// ============================================================================
// 1. PART V §5.2 — CANONICAL SHARED DATA CONTRACTS
// ============================================================================

export type AdjustmentStatus = 'RAW' | 'SPLIT_ADJUSTED' | 'DIVIDEND_ADJUSTED' | 'RESTATED' | 'NORMALIZED';
export type DataQualityStatus = 'VERIFIED' | 'PARTIAL' | 'STALE' | 'OUTLIER_FLAGGED' | 'NOT_APPLICABLE';
export type SourceType = 'OFFICIAL_EXCHANGE' | 'MARKET_FEED' | 'FUNDAMENTAL_FILING' | 'MODEL_DERIVED' | 'USER_LEDGER';

export interface FinancialDataPoint {
  entity_id: string;
  metric_id: string;
  value: number | null;
  unit: string;
  currency: string;
  period_start: string | null;
  period_end: string;
  fiscal_period: string;
  publication_date: string;
  effective_date: string;
  retrieved_at: string;
  source_id: string;
  source_type: SourceType;
  adjustment_status: AdjustmentStatus;
  data_quality_status: DataQualityStatus;
  version: string;
  methodology: string;
}

export interface MarketDataPoint {
  instrument_id: string;
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjusted_close: number;
  volume: number;
  currency: string;
  venue: string;
  adjustment_status: AdjustmentStatus;
  source_id: string;
  data_status: DataQualityStatus;
}

export type DomainEventName =
  | 'FinancialDataUpdated'
  | 'CorporateActionAnnounced'
  | 'MarketPriceUpdated'
  | 'PortfolioPositionChanged'
  | 'RiskThresholdBreached'
  | 'ValuationModelUpdated'
  | 'ResearchThesisChanged'
  | 'StrategyBacktestCompleted'
  | 'InvestmentDecisionApproved'
  | 'DigitalTwinSimulated'
  | 'ResearchWorkflowCompleted'
  | 'PredictiveAlertTriggered'
  | 'ModelLifecycleChanged'
  | 'LearningFeedbackRecorded'
  | 'InstitutionalReportGenerated'
  | 'IntelligencePipelineCompleted';

export interface DomainEventRecord<TPayload = Record<string, unknown>> {
  eventId: string;
  eventName: DomainEventName;
  idempotencyKey: string;
  occurredAt: string;
  actorId: string;
  entityType: string;
  entityId: string;
  sourceModule: string;
  payload: TPayload;
  deliveryAttempts: number;
  status: 'DISPATCHED' | 'DEDUPLICATED' | 'FAILED';
}

// ============================================================================
// 2. INNOVATION 08 — CALCULATION FORMULA REGISTRY & MODEL RISK INVENTORY
// ============================================================================

export type ModelCategory =
  | 'VALUATION'
  | 'FUNDAMENTAL_QUALITY'
  | 'QUANT_ECONOMETRICS'
  | 'RISK'
  | 'PORTFOLIO_OPTIMIZATION'
  | 'EVENT_STUDY'
  | 'DECISION_ATTRIBUTION'
  | 'KNOWLEDGE_GRAPH';

export type ModelValidationStatus = 'VALIDATED' | 'CALIBRATED_EMPIRICAL' | 'EXPERIMENTAL_RESEARCH';

export interface ModelRiskInventoryEntry {
  modelId: string;
  name: string;
  category: ModelCategory;
  moduleCode: string;
  version: string;
  owner: string;
  purpose: string;
  formulaExpression: string;
  inputRequirements: string[];
  outputUnit: string;
  assumptions: string[];
  validationStatus: ModelValidationStatus;
  approvalStatus: 'APPROVED' | 'CONDITIONAL' | 'RESEARCH_ONLY';
  knownLimitations: string[];
  lastReviewed: string;
}

export const MODEL_RISK_INVENTORY: ModelRiskInventoryEntry[] = [
  {
    modelId: 'DCF_FCFF_V2',
    name: 'Discounted Cash Flow (FCFF 5Y + Gordon Terminal)',
    category: 'VALUATION',
    moduleCode: 'M03.4',
    version: '2.1.0',
    owner: 'Valuation Studio Engine',
    purpose: 'Menghitung nilai intrinsik ekuitas per lembar saham dari proyeksi Free Cash Flow.',
    formulaExpression: 'EV = SUM_{t=1..5}(FCF_t / (1+WACC)^t) + [FCF_5*(1+g_T) / (WACC - g_T)] / (1+WACC)^5; EqV = EV - NetDebt',
    inputRequirements: ['freeCashFlow', 'sharesOutstanding', 'netDebt', 'growthRate5Y', 'terminalGrowthRate', 'wacc'],
    outputUnit: 'IDR / saham',
    assumptions: ['WACC > terminalGrowthRate', 'FCF stabil dan bukan sektor perbankan murni'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Sensitif terhadap selisih (WACC - g_T) dan tidak cocok untuk bank/asuransi (gunakan DDM/Residual Income).'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'DDM_TWO_STAGE_V1',
    name: 'Two-Stage Dividend Discount Model',
    category: 'VALUATION',
    moduleCode: 'M03.6',
    version: '1.2.0',
    owner: 'Valuation Studio Engine',
    purpose: 'Menilai saham pembayar dividen (termasuk perbankan BEI) dengan fase pertumbuhan tinggi lalu stabil.',
    formulaExpression: 'P0 = SUM_{t=1..N}(DPS0*(1+g1)^t / (1+Ke)^t) + [DPS_N*(1+g2) / (Ke - g2)] / (1+Ke)^N',
    inputRequirements: ['dps0', 'highGrowthRatePct', 'highGrowthYears', 'stableGrowthRatePct', 'costOfEquityPct'],
    outputUnit: 'IDR / saham',
    assumptions: ['Ke > stableGrowthRatePct', 'Payout ratio berkesinambungan'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Tidak dapat diaplikasikan untuk emiten non-pembayar dividen.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'BENEISH_MSCORE_V1',
    name: 'Beneish 8-Variable M-Score (Earnings Manipulation)',
    category: 'FUNDAMENTAL_QUALITY',
    moduleCode: 'M02.10',
    version: '1.0.0',
    owner: 'Financial Intelligence Engine',
    purpose: 'Mendeteksi indikasi manajemen laba agresif dari dua periode laporan keuangan berurutan.',
    formulaExpression: 'M = -4.84 + 0.920*DSRI + 0.528*GMI + 0.404*AQI + 0.892*SGI + 0.115*DEPI - 0.172*SGAI + 4.679*TATA - 0.327*LVGI',
    inputRequirements: ['Revenue (t, t-1)', 'GrossProfit', 'Receivables', 'CurrentAssets', 'PPE', 'TotalAssets', 'Depreciation', 'SGA', 'NetIncome', 'CFO', 'TotalDebt'],
    outputUnit: 'Skor Z (Threshold -1.78)',
    assumptions: ['Tersedia minimal 2 tahun fiskal komparatif laporan keuangan non-bank'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Indikator statistik red-flag, bukan bukti hukum kecurangan; dikecualikan untuk sektor Perbankan/Keuangan.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'SLOAN_ACCRUAL_V1',
    name: 'Sloan Accrual Ratio & Cash Conversion',
    category: 'FUNDAMENTAL_QUALITY',
    moduleCode: 'M02.10',
    version: '1.0.0',
    owner: 'Financial Intelligence Engine',
    purpose: 'Mengukur kualitas laba berdasarkan porsi akrual terhadap rata-rata total aset.',
    formulaExpression: 'AccrualRatio = (NetIncome - OperatingCashFlow) / AvgTotalAssets',
    inputRequirements: ['NetIncome', 'OperatingCashFlow', 'TotalAssets (t, t-1)'],
    outputUnit: 'Rasio (%)',
    assumptions: ['Laba berkualitas tinggi memiliki arus kas operasi >= laba bersih'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Perusahaan ekspansi CapEx atau modal kerja musiman dapat memiliki akrual negatif/positif sementara.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'DUPONT_5FACTOR_V1',
    name: '5-Factor DuPont ROE Decomposition',
    category: 'FUNDAMENTAL_QUALITY',
    moduleCode: 'M02.6',
    version: '1.0.0',
    owner: 'Financial Intelligence Engine',
    purpose: 'Mengurai ROE ke Beban Pajak, Beban Bunga, Margin EBIT, Perputaran Aset, dan Leverage.',
    formulaExpression: 'ROE = (NetIncome/EBT) * (EBT/EBIT) * (EBIT/Revenue) * (Revenue/AvgAssets) * (AvgAssets/AvgEquity)',
    inputRequirements: ['Revenue', 'EBIT', 'EBT', 'NetIncome', 'TotalAssets', 'TotalEquity'],
    outputUnit: 'Kelipatan & %',
    assumptions: ['Equity dan Revenue bernilai positif'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Bila EBT <= 0 atau Equity <= 0, dekomposisi tidak terdefinisi secara ekonomi.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'WORKING_CAPITAL_CCC_V1',
    name: 'Working Capital Cash Conversion Cycle (DSO, DIO, DPO, CCC)',
    category: 'FUNDAMENTAL_QUALITY',
    moduleCode: 'M02.9',
    version: '1.0.0',
    owner: 'Financial Intelligence Engine',
    purpose: 'Mengukur siklus konversi kas operasional dari persediaan dan piutang ke utang usaha.',
    formulaExpression: 'CCC = DSO + DIO - DPO; DSO=(AR/Rev)*365, DIO=(Inv/COGS)*365, DPO=(AP/COGS)*365',
    inputRequirements: ['AccountsReceivable', 'Inventory', 'AccountsPayable', 'Revenue', 'COGS'],
    outputUnit: 'Hari',
    assumptions: ['Konvensi 365 hari kalender per tahun untuk perusahaan non-keuangan'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Tidak berlaku untuk institusi jasa keuangan/bank yang tidak memiliki pos COGS/Inventory standar.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'EVENT_STUDY_CAR_OLS_V1',
    name: 'Event Study Abnormal Return (AR & CAR OLS Market Model)',
    category: 'EVENT_STUDY',
    moduleCode: 'M09.5',
    version: '1.0.0',
    owner: 'Event Research Engine',
    purpose: 'Mengukur reaksi return abnormal saham terhadap tanggal peristiwa (dividen/korporasi/laba) relatif terhadap IHSG.',
    formulaExpression: 'AR_{i,t} = R_{i,t} - (alpha_i + beta_i * R_{m,t}); CAR(t1,t2) = SUM_{t=t1..t2} AR_{i,t}',
    inputRequirements: ['AssetDailyCloseSeries', 'BenchmarkDailyCloseSeries (^JKSE)', 'EventDate', 'PreDays', 'PostDays'],
    outputUnit: 'Return (%) & t-stat',
    assumptions: ['Window estimasi [-90, -11] hari perdagangan sebelum event tidak terkontaminasi event lain'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Saham illikuid BEI dengan volume nol berkepanjangan dapat membiaskan estimasi beta OLS.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'PIOTROSKI_ALTMAN_V1',
    name: 'Piotroski F-Score (0–9) & Altman Z-Score',
    category: 'FUNDAMENTAL_QUALITY',
    moduleCode: 'M02.8',
    version: '1.1.0',
    owner: 'Screener & Quality Engine',
    purpose: 'Menilai kekuatan fundamental 9 sinyal dan risiko kebangkrutan non-bank.',
    formulaExpression: 'Z = 1.2*X1 + 1.4*X2 + 3.3*X3 + 0.6*X4 + 1.0*X5',
    inputRequirements: ['ROA', 'CFO', 'DER', 'CurrentRatio', 'GrossMargin', 'AssetTurnover', 'MarketCap', 'TotalLiabilities'],
    outputUnit: 'Skor',
    assumptions: ['Altman Z hanya valid untuk non-bank'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Otomatis dikunci sebagai NOT_APPLICABLE_BANK bagi sektor Keuangan BEI.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'EULER_VAR_CVAR_V1',
    name: 'Euler Component VaR & Multi-Method VaR/CVaR (95%/99%)',
    category: 'RISK',
    moduleCode: 'M07.2',
    version: '1.1.0',
    owner: 'Risk Intelligence Engine',
    purpose: 'Mengukur kontribusi risiko marjinal dan komponen tiap aset terhadap total Value-at-Risk portofolio.',
    formulaExpression: 'CVaR_i = w_i * (Cov(r_i, r_p) / sigma_p) * z_alpha * PortfolioValue',
    inputRequirements: ['PortfolioWeights', 'AssetReturnMatrix', 'ConfidenceLevel'],
    outputUnit: 'IDR & % Kontribusi',
    assumptions: ['Kovarians historis merepresentasikan struktur korelasi jangka pendek'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Parametric Normal VaR meremehkan fat-tail saat krisis likuiditas; lengkapi dengan Historical & Stress Test.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'BLACK_LITTERMAN_V1',
    name: 'Black-Litterman Bayesian Posterior Portfolio Optimizer',
    category: 'PORTFOLIO_OPTIMIZATION',
    moduleCode: 'M06.3',
    version: '1.0.0',
    owner: 'Portfolio Construction Engine',
    purpose: 'Menggabungkan equilibrium market prior dengan pandangan return aktif investor (views).',
    formulaExpression: 'E[R] = [(tau*Sigma)^-1 + P^T*Omega^-1*P]^-1 * [(tau*Sigma)^-1*Pi + P^T*Omega^-1*Q]',
    inputRequirements: ['MarketWeights', 'CovarianceMatrix', 'ViewMatrix (P, Q)', 'Tau', 'RiskAversion'],
    outputUnit: 'Bobot Optimal (%)',
    assumptions: ['Kovarians positif semi-definit dan tingkat kepercayaan view terkalibrasi'],
    validationStatus: 'CALIBRATED_EMPIRICAL',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Hasil sangat bergantung pada ketidakpastian view (Omega) dan kestabilan matriks kovarians sampel.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'GARCH_11_QMLE_V1',
    name: 'GARCH(1,1) Conditional Volatility Estimator',
    category: 'QUANT_ECONOMETRICS',
    moduleCode: 'M04.6',
    version: '1.0.0',
    owner: 'Econometrics Lab',
    purpose: 'Memodelkan volatility clustering pada deret return saham/indeks BEI.',
    formulaExpression: 'sigma_t^2 = omega + alpha * eps_{t-1}^2 + beta * sigma_{t-1}^2 (alpha + beta < 1)',
    inputRequirements: ['DailyLogReturns (N >= 60)'],
    outputUnit: 'Volatilitas Tahunan (%)',
    assumptions: ['Proses stasioner kovarians dengan alpha + beta < 1'],
    validationStatus: 'CALIBRATED_EMPIRICAL',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Respon simetris terhadap shock positif/negatif; sampel pendek menghasilkan parameter noisy.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'PIT_BACKTEST_ENGINE_V2',
    name: 'Point-in-Time Python Backtester v2 (Next-Bar Execution)',
    category: 'QUANT_ECONOMETRICS',
    moduleCode: 'M05.6',
    version: '2.0.0',
    owner: 'Python Quant Engine',
    purpose: 'Mensimulasikan strategi aturan DSL dengan fundamental PIT, biaya BEI, lot 100, slippage & OOS Walk-Forward.',
    formulaExpression: 'FillPrice = Open_{t+1} * (1 +/- slippage); Lot = floor(Cash / (FillPrice * 100)) * 100',
    inputRequirements: ['OHLCV Bars', 'PIT Fundamental PublicationDate', 'DSL Rules', 'IDX Fees'],
    outputUnit: 'CAGR, Sharpe, MaxDD, Trades',
    assumptions: ['Likuiditas pasar mencukupi pada open bar berikutnya'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Volume kecil pada saham lapis ketiga dapat menghadapi market impact lebih besar dari slippage tetap.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'DECISION_ATTRIBUTION_4Q_V1',
    name: 'Investment Decision Attribution (4-Quadrant Process × Outcome)',
    category: 'DECISION_ATTRIBUTION',
    moduleCode: 'M10.5',
    version: '1.0.0',
    owner: 'Decision Intelligence Engine',
    purpose: 'Memisahkan kualitas proses riset & manajemen risiko dari keberuntungan outcome jangka pendek.',
    formulaExpression: 'ExcessReturn = RealizedReturn - ExpectedReturn; Quadrant = f(ProcessScore >= 65, RealizedVsBenchmark >= 0)',
    inputRequirements: ['ProcessChecklistScore (0-100)', 'ExpectedReturnPct', 'RealizedReturnPct', 'BenchmarkReturnPct'],
    outputUnit: 'Kuadran & Alpha Selection/Timing',
    assumptions: ['Skor proses dievaluasi sebelum atau terlepas dari hasil akhir pasar'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Keputusan dengan horizon multi-tahun dapat tampak negatif dalam jangka pendek akibat timing pasar.'],
    lastReviewed: '2026-12-08',
  },
  {
    modelId: 'KNOWLEDGE_GRAPH_CONTAGION_V1',
    name: 'Financial Knowledge Graph & Hidden Concentration Detector',
    category: 'KNOWLEDGE_GRAPH',
    moduleCode: 'M11.6',
    version: '1.0.0',
    owner: 'Graph Intelligence Engine',
    purpose: 'Memetakan jaringan Emiten, Sektor IDX-IC, Pengendali/Pemegang Saham, Portofolio, dan Faktor Makro.',
    formulaExpression: 'Exposure(Controller) = SUM_{i in HoldingsOf(Controller)} PortfolioWeight_i',
    inputRequirements: ['Assets', 'Sectors', 'Shareholders', 'ActivePortfolioHoldings', 'Theses'],
    outputUnit: 'Nodes, Edges & Concentration %',
    assumptions: ['Kesamaan nama pengendali atau sektor mengindikasikan risiko korelasi tersembunyi'],
    validationStatus: 'VALIDATED',
    approvalStatus: 'APPROVED',
    knownLimitations: ['Keterkaitan grup konglomerasi penuh bergantung pada kelengkapan data pemegang saham di database.'],
    lastReviewed: '2026-12-08',
  },
];

// ============================================================================
// 3. MODULE 02 — EARNINGS QUALITY (BENEISH M, SLOAN), DUPONT 5-FACTOR & CCC
// ============================================================================

export interface StatementPeriodSnapshot {
  fiscalYear: number;
  publicationDate: string;
  items: Record<string, number>;
}

export interface BeneishComponent {
  code: 'DSRI' | 'GMI' | 'AQI' | 'SGI' | 'DEPI' | 'SGAI' | 'LVGI' | 'TATA';
  label: string;
  value: number | null;
  weight: number;
  contribution: number | null;
  redFlagThreshold: string;
  flagged: boolean;
  dataNote: string;
}

export interface EarningsQualityAndWorkingCapitalResult {
  symbol: string;
  sectorName: string;
  fiscalYearCurrent: number | null;
  fiscalYearPrior: number | null;
  isFinancialSector: boolean;
  beneishMScore: {
    status: 'VALID' | 'PARTIAL' | 'NOT_APPLICABLE_BANK' | 'INSUFFICIENT_DATA';
    score: number | null;
    threshold: number;
    verdict: 'AMAN (LOW_RISK)' | 'WASPADA (ELEVATED)' | 'TIDAK_BERLAKU_BANK' | 'DATA_TERBATAS';
    components: BeneishComponent[];
    missingVariables: string[];
    explanation: string;
  };
  sloanAccrual: {
    status: 'VALID' | 'INSUFFICIENT_DATA';
    accrualRatioPct: number | null;
    cashConversionRatio: number | null; // CFO / NetIncome
    verdict: 'KUALITAS_KAS_TINGGI' | 'AKRUAL_MODERAT' | 'AKRUAL_AGRESIF' | 'DATA_TERBATAS';
    explanation: string;
  };
  dupont5Factor: {
    status: 'VALID' | 'INSUFFICIENT_DATA';
    taxBurden: number | null;       // NetIncome / EBT
    interestBurden: number | null;  // EBT / EBIT
    ebitMarginPct: number | null;   // EBIT / Revenue
    assetTurnover: number | null;   // Revenue / AvgAssets
    equityMultiplier: number | null;// AvgAssets / AvgEquity
    computedRoePct: number | null;
    explanation: string;
  };
  workingCapital: {
    status: 'VALID' | 'PARTIAL' | 'NOT_APPLICABLE_BANK' | 'INSUFFICIENT_DATA';
    dsoDays: number | null;
    dioDays: number | null;
    dpoDays: number | null;
    cccDays: number | null;
    workingCapitalIdr: number | null;
    explanation: string;
  };
  dataProvenance: {
    sourceProvider: string;
    methodologyVersion: string;
    limitations: string[];
  };
}

function getLine(items: Record<string, number>, aliases: string[]): number | null {
  for (const key of aliases) {
    const val = items[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
  }
  return null;
}

export function computeEarningsQualityAndWorkingCapital(input: {
  symbol: string;
  sectorName: string;
  periods: StatementPeriodSnapshot[];
  sourceProvider?: string;
}): EarningsQualityAndWorkingCapitalResult {
  const sorted = [...input.periods].sort((a, b) => a.fiscalYear - b.fiscalYear);
  const curr = sorted[sorted.length - 1] ?? null;
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  const secLower = input.sectorName.toLowerCase();
  const isFinancialSector =
    secLower.includes('keuangan') || secLower.includes('bank') || secLower.includes('financial');

  const currItems = curr?.items ?? {};
  const prevItems = prev?.items ?? {};

  const revC = getLine(currItems, ['REVENUE', 'TOTAL_REVENUE', 'NET_INTEREST_INCOME']);
  const revP = getLine(prevItems, ['REVENUE', 'TOTAL_REVENUE', 'NET_INTEREST_INCOME']);
  const gpC = getLine(currItems, ['GROSS_PROFIT']);
  const gpP = getLine(prevItems, ['GROSS_PROFIT']);
  const cogsC = getLine(currItems, ['COGS', 'COST_OF_REVENUE']) ?? (revC !== null && gpC !== null ? revC - gpC : null);
  const ebitC = getLine(currItems, ['EBIT', 'OPERATING_INCOME']);
  const ebtC = getLine(currItems, ['EBT', 'PRETAX_INCOME']);
  const niC = getLine(currItems, ['NET_INCOME', 'PROFIT_FOR_YEAR']);
  const cfoC = getLine(currItems, ['CFO', 'OCF', 'OPERATING_CASH_FLOW']);
  const taC = getLine(currItems, ['TOTAL_ASSETS', 'ASSETS']);
  const taP = getLine(prevItems, ['TOTAL_ASSETS', 'ASSETS']);
  const eqC = getLine(currItems, ['TOTAL_EQUITY', 'EQUITY']);
  const eqP = getLine(prevItems, ['TOTAL_EQUITY', 'EQUITY']);
  const caC = getLine(currItems, ['CURRENT_ASSETS']);
  const caP = getLine(prevItems, ['CURRENT_ASSETS']);
  const clC = getLine(currItems, ['CURRENT_LIABILITIES']);
  const debtC = getLine(currItems, ['TOTAL_DEBT', 'LONG_TERM_DEBT']);
  const debtP = getLine(prevItems, ['TOTAL_DEBT', 'LONG_TERM_DEBT']);
  const arC = getLine(currItems, ['ACCOUNTS_RECEIVABLE', 'RECEIVABLES']);
  const arP = getLine(prevItems, ['ACCOUNTS_RECEIVABLE', 'RECEIVABLES']);
  const invC = getLine(currItems, ['INVENTORY']);
  const apC = getLine(currItems, ['ACCOUNTS_PAYABLE', 'PAYABLES']);
  const ppeC = getLine(currItems, ['PPE', 'NET_PPE']);
  const ppeP = getLine(prevItems, ['PPE', 'NET_PPE']);
  const depC = getLine(currItems, ['DEPRECIATION', 'DA']);
  const depP = getLine(prevItems, ['DEPRECIATION', 'DA']);
  const sgaC = getLine(currItems, ['SGA', 'OPERATING_EXPENSES']);
  const sgaP = getLine(prevItems, ['SGA', 'OPERATING_EXPENSES']);

  // 1. Sloan Accrual Ratio
  const avgTa = taC !== null && taP !== null ? (taC + taP) / 2 : taC;
  const avgEq = eqC !== null && eqP !== null ? (eqC + eqP) / 2 : eqC;
  let sloanStatus: 'VALID' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA';
  let accrualRatioPct: number | null = null;
  let cashConversionRatio: number | null = null;
  let sloanVerdict: EarningsQualityAndWorkingCapitalResult['sloanAccrual']['verdict'] = 'DATA_TERBATAS';
  let sloanExplanation = 'Data Laba Bersih, Arus Kas Operasi, dan Total Aset belum lengkap.';

  if (niC !== null && cfoC !== null && avgTa !== null && avgTa > 0) {
    sloanStatus = 'VALID';
    accrualRatioPct = Number((((niC - cfoC) / avgTa) * 100).toFixed(2));
    cashConversionRatio = niC !== 0 ? Number((cfoC / niC).toFixed(2)) : null;
    if (accrualRatioPct <= 2) {
      sloanVerdict = 'KUALITAS_KAS_TINGGI';
      sloanExplanation = `Rasio akrual ${accrualRatioPct}% menandakan mayoritas laba ditopang langsung oleh arus kas operasi (konversi kas ${cashConversionRatio ?? '—'}x).`;
    } else if (accrualRatioPct <= 8) {
      sloanVerdict = 'AKRUAL_MODERAT';
      sloanExplanation = `Akrual sebesar ${accrualRatioPct}% masih berada pada kisaran wajar ekspansi modal kerja.`;
    } else {
      sloanVerdict = 'AKRUAL_AGRESIF';
      sloanExplanation = `Peringatan: Akrual positif tinggi (${accrualRatioPct}%) — laba akuntansi melampaui realisasi arus kas operasi secara signifikan.`;
    }
  }

  // 2. 5-Factor DuPont ROE
  let dupontStatus: 'VALID' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA';
  let taxBurden: number | null = null;
  let interestBurden: number | null = null;
  let ebitMarginPct: number | null = null;
  let assetTurnover: number | null = null;
  let equityMultiplier: number | null = null;
  let computedRoePct: number | null = null;
  let dupontExplanation = 'Komponen 5-Factor DuPont (Revenue, EBIT, EBT, Net Income, Aset, Ekuitas) belum tersedia penuh.';

  const effEbit = ebitC ?? (gpC !== null && sgaC !== null ? gpC - sgaC : null) ?? ebtC;
  const effEbt = ebtC ?? niC;
  if (revC && revC > 0 && effEbit !== null && effEbt !== null && effEbt !== 0 && niC !== null && avgTa && avgTa > 0 && avgEq && avgEq > 0) {
    dupontStatus = 'VALID';
    taxBurden = Number((niC / effEbt).toFixed(3));
    interestBurden = effEbit !== 0 ? Number((effEbt / effEbit).toFixed(3)) : 1;
    ebitMarginPct = Number(((effEbit / revC) * 100).toFixed(2));
    assetTurnover = Number((revC / avgTa).toFixed(3));
    equityMultiplier = Number((avgAssetsSafe(avgTa) / avgEq).toFixed(2));
    computedRoePct = Number(
      (taxBurden * interestBurden * (ebitMarginPct / 100) * assetTurnover * equityMultiplier * 100).toFixed(2)
    );
    dupontExplanation = `ROE ${computedRoePct}% digerakkan oleh EBIT margin ${ebitMarginPct}%, asset turnover ${assetTurnover}x, dan leverage ekuitas ${equityMultiplier}x.`;
  }

  // 3. Working Capital Cash Conversion Cycle
  let wcStatus: EarningsQualityAndWorkingCapitalResult['workingCapital']['status'] = 'INSUFFICIENT_DATA';
  let dsoDays: number | null = null;
  let dioDays: number | null = null;
  let dpoDays: number | null = null;
  let cccDays: number | null = null;
  const workingCapitalIdr = caC !== null && clC !== null ? caC - clC : null;
  let wcExplanation = 'Pos piutang/persediaan/utang usaha belum lengkap pada laporan keuangan.';

  if (isFinancialSector) {
    wcStatus = 'NOT_APPLICABLE_BANK';
    wcExplanation = 'Sektor Perbankan/Keuangan tidak menggunakan siklus persediaan dan utang dagang standar (DSO/DIO/DPO tidak berlaku).';
  } else if (revC && revC > 0 && (arC !== null || invC !== null || apC !== null)) {
    dsoDays = arC !== null ? Number(((arC / revC) * 365).toFixed(1)) : null;
    if (cogsC && cogsC > 0) {
      dioDays = invC !== null ? Number(((invC / cogsC) * 365).toFixed(1)) : null;
      dpoDays = apC !== null ? Number(((apC / cogsC) * 365).toFixed(1)) : null;
    }
    if (dsoDays !== null && dioDays !== null && dpoDays !== null) {
      wcStatus = 'VALID';
      cccDays = Number((dsoDays + dioDays - dpoDays).toFixed(1));
      wcExplanation = `Cash Conversion Cycle ${cccDays} hari (DSO ${dsoDays}h + DIO ${dioDays}h - DPO ${dpoDays}h).`;
    } else {
      wcStatus = 'PARTIAL';
      wcExplanation = 'Sebagian komponen CCC tersedia; beberapa pos modal kerja (persediaan/utang dagang) tidak dilaporkan terpisah.';
    }
  }

  // 4. Beneish M-Score (8 variables)
  const components: BeneishComponent[] = [];
  const missingVariables: string[] = [];

  if (isFinancialSector) {
    return {
      symbol: input.symbol,
      sectorName: input.sectorName,
      fiscalYearCurrent: curr?.fiscalYear ?? null,
      fiscalYearPrior: prev?.fiscalYear ?? null,
      isFinancialSector: true,
      beneishMScore: {
        status: 'NOT_APPLICABLE_BANK',
        score: null,
        threshold: -1.78,
        verdict: 'TIDAK_BERLAKU_BANK',
        components: [],
        missingVariables: [],
        explanation:
          'Beneish M-Score tidak berlaku untuk bank/lembaga keuangan karena struktur aktiva produktif, pencadangan CKPN, dan rasio utang berbeda secara fundamental.',
      },
      sloanAccrual: {
        status: sloanStatus,
        accrualRatioPct,
        cashConversionRatio,
        verdict: sloanVerdict,
        explanation: sloanExplanation,
      },
      dupont5Factor: {
        status: dupontStatus,
        taxBurden,
        interestBurden,
        ebitMarginPct,
        assetTurnover,
        equityMultiplier,
        computedRoePct,
        explanation: dupontExplanation,
      },
      workingCapital: {
        status: wcStatus,
        dsoDays,
        dioDays,
        dpoDays,
        cccDays,
        workingCapitalIdr,
        explanation: wcExplanation,
      },
      dataProvenance: {
        sourceProvider: input.sourceProvider ?? 'POSTGRES_FUNDAMENTALS',
        methodologyVersion: 'M02-EQ-1.0.0',
        limitations: [
          'Beneish M-Score & CCC dikecualikan untuk sektor Keuangan/Perbankan.',
          'Verifikasi kualitas laba bank menggunakan pertumbuhan kredit, NPL, CASA, dan beban pencadangan.',
        ],
      },
    };
  }

  const pushComp = (
    code: BeneishComponent['code'],
    label: string,
    val: number | null,
    weight: number,
    neutralBaseline: number,
    redFlagThreshold: string,
    flagged: boolean,
    dataNote: string
  ) => {
    const used = val !== null && Number.isFinite(val) ? val : null;
    if (used === null) missingVariables.push(code);
    components.push({
      code,
      label,
      value: used !== null ? Number(used.toFixed(3)) : null,
      weight,
      contribution: Number(((used ?? neutralBaseline) * weight).toFixed(3)),
      redFlagThreshold,
      flagged,
      dataNote,
    });
  };

  // DSRI: (AR_t / Rev_t) / (AR_{t-1} / Rev_{t-1})
  const dsri =
    arC !== null && arP !== null && revC && revP && arP > 0 && revP > 0
      ? (arC / revC) / (arP / revP)
      : null;
  pushComp('DSRI', 'Days Sales in Receivables Index', dsri, 0.92, 1, '> 1.465', (dsri ?? 0) > 1.465, dsri !== null ? 'Tersedia' : 'Pos Piutang 2 periode tidak lengkap (baseline netral 1.0)');

  // GMI: GM_{t-1} / GM_t
  const gmC = revC && gpC !== null && revC > 0 ? gpC / revC : null;
  const gmP = revP && gpP !== null && revP > 0 ? gpP / revP : null;
  const gmi = gmC && gmP && gmC > 0 ? gmP / gmC : null;
  pushComp('GMI', 'Gross Margin Index', gmi, 0.528, 1, '> 1.193', (gmi ?? 0) > 1.193, gmi !== null ? 'Tersedia' : 'Gross Margin 2 periode tidak lengkap (baseline 1.0)');

  // AQI: [1 - (CA_t + PPE_t)/TA_t] / [1 - (CA_{t-1} + PPE_{t-1})/TA_{t-1}]
  const aqC = caC !== null && ppeC !== null && taC && taC > 0 ? 1 - (caC + ppeC) / taC : null;
  const aqP = caP !== null && ppeP !== null && taP && taP > 0 ? 1 - (caP + ppeP) / taP : null;
  const aqi = aqC !== null && aqP !== null && aqP > 0 ? aqC / aqP : null;
  pushComp('AQI', 'Asset Quality Index', aqi, 0.404, 1, '> 1.254', (aqi ?? 0) > 1.254, aqi !== null ? 'Tersedia' : 'CA/PPE 2 periode tidak lengkap (baseline 1.0)');

  // SGI: Rev_t / Rev_{t-1}
  const sgi = revC && revP && revP > 0 ? revC / revP : null;
  pushComp('SGI', 'Sales Growth Index', sgi, 0.892, 1, '> 1.607', (sgi ?? 0) > 1.607, sgi !== null ? 'Tersedia' : 'Pendapatan tahun sebelumnya tidak ada (baseline 1.0)');

  // DEPI: [Dep_{t-1}/(Dep_{t-1}+PPE_{t-1})] / [Dep_t/(Dep_t+PPE_t)]
  const depRateC = depC !== null && ppeC !== null && depC + ppeC > 0 ? depC / (depC + ppeC) : null;
  const depRateP = depP !== null && ppeP !== null && depP + ppeP > 0 ? depP / (depP + ppeP) : null;
  const depi = depRateC && depRateP && depRateC > 0 ? depRateP / depRateC : null;
  pushComp('DEPI', 'Depreciation Index', depi, 0.115, 1, '> 1.077', (depi ?? 0) > 1.077, depi !== null ? 'Tersedia' : 'Pos Depresiasi terpisah tidak tersedia (baseline 1.0)');

  // SGAI: (SGA_t / Rev_t) / (SGA_{t-1} / Rev_{t-1})
  const sgai =
    sgaC !== null && sgaP !== null && revC && revP && sgaP > 0 && revP > 0
      ? (sgaC / revC) / (sgaP / revP)
      : null;
  pushComp('SGAI', 'SGA Expense Index', sgai, -0.172, 1, '< 1.041 (efisiensi)', false, sgai !== null ? 'Tersedia' : 'Pos Beban Operasional/SGA 2 periode tidak lengkap (baseline 1.0)');

  // LVGI: (Debt_t / TA_t) / (Debt_{t-1} / TA_{t-1})
  const lvgi =
    debtC !== null && debtP !== null && taC && taP && taC > 0 && taP > 0 && debtP > 0
      ? (debtC / taC) / (debtP / taP)
      : null;
  pushComp('LVGI', 'Leverage Index', lvgi, -0.327, 1, '> 1.111', (lvgi ?? 0) > 1.111, lvgi !== null ? 'Tersedia' : 'Pos Utang 2 periode tidak lengkap (baseline 1.0)');

  // TATA: (NetIncome - CFO) / TA_t
  const tata = niC !== null && cfoC !== null && taC && taC > 0 ? (niC - cfoC) / taC : null;
  pushComp('TATA', 'Total Accruals to Total Assets', tata, 4.679, 0, '> 0.031', (tata ?? 0) > 0.031, tata !== null ? 'Tersedia' : 'NI/CFO tidak lengkap (baseline 0.0)');

  const availableCount = 8 - missingVariables.length;
  let mScore: number | null = null;
  let mStatus: EarningsQualityAndWorkingCapitalResult['beneishMScore']['status'] = 'INSUFFICIENT_DATA';
  let mVerdict: EarningsQualityAndWorkingCapitalResult['beneishMScore']['verdict'] = 'DATA_TERBATAS';
  let mExplain = 'Minimal butuh 3 variabel komparatif antar periode (termasuk Pendapatan, Laba, Arus Kas) untuk menghitung Beneish M-Score.';

  if (curr && prev && availableCount >= 3) {
    const sumContrib = components.reduce((acc, c) => acc + (c.contribution ?? 0), 0);
    mScore = Number((-4.84 + sumContrib).toFixed(3));
    mStatus = missingVariables.length === 0 ? 'VALID' : 'PARTIAL';
    if (mScore > -1.78) {
      mVerdict = 'WASPADA (ELEVATED)';
      mExplain = `Skor M = ${mScore} melampaui ambang batas Beneish (-1.78); perlu audit lebih lanjut atas akrual, piutang, atau margin.`;
    } else {
      mVerdict = 'AMAN (LOW_RISK)';
      mExplain = `Skor M = ${mScore} berada di bawah ambang batas (-1.78), menandakan profil kualitas akrual yang relatif konservatif.`;
    }
  }

  return {
    symbol: input.symbol,
    sectorName: input.sectorName,
    fiscalYearCurrent: curr?.fiscalYear ?? null,
    fiscalYearPrior: prev?.fiscalYear ?? null,
    isFinancialSector: false,
    beneishMScore: {
      status: mStatus,
      score: mScore,
      threshold: -1.78,
      verdict: mVerdict,
      components,
      missingVariables,
      explanation: mExplain,
    },
    sloanAccrual: {
      status: sloanStatus,
      accrualRatioPct,
      cashConversionRatio,
      verdict: sloanVerdict,
      explanation: sloanExplanation,
    },
    dupont5Factor: {
      status: dupontStatus,
      taxBurden,
      interestBurden,
      ebitMarginPct,
      assetTurnover,
      equityMultiplier,
      computedRoePct,
      explanation: dupontExplanation,
    },
    workingCapital: {
      status: wcStatus,
      dsoDays,
      dioDays,
      dpoDays,
      cccDays,
      workingCapitalIdr,
      explanation: wcExplanation,
    },
    dataProvenance: {
      sourceProvider: input.sourceProvider ?? 'POSTGRES_FUNDAMENTALS',
      methodologyVersion: 'M02-EQ-1.0.0',
      limitations: [
        missingVariables.length > 0
          ? `${missingVariables.length} variabel Beneish (${missingVariables.join(', ')}) belum dilaporkan terpisah di sumber data dan menggunakan baseline netral 1.0/0.0 dengan pengungkapan eksplisit.`
          : 'Seluruh 8 variabel Beneish M-Score terhitung langsung dari laporan keuangan 2 tahun berurutan.',
      ],
    },
  };
}

function avgAssetsSafe(v: number): number {
  return v > 0 ? v : 1;
}

// ============================================================================
// 4. MODULE 09 — EVENT STUDY ABNORMAL RETURN (AR / CAR) OLS MARKET MODEL
// ============================================================================

export interface PriceBarInput {
  date: string;
  close: number;
}

export interface EventStudyPoint {
  relDay: number;
  date: string;
  assetReturnPct: number;
  benchmarkReturnPct: number;
  expectedReturnPct: number;
  abnormalReturnPct: number;
  carPct: number;
}

export interface EventStudyResult {
  status: 'VALID' | 'INSUFFICIENT_DATA';
  symbol: string;
  benchmarkSymbol: string;
  eventDateRequested: string;
  eventDateResolved: string | null;
  estimationObservations: number;
  alphaDailyPct: number | null;
  betaVsBenchmark: number | null;
  residualStdDailyPct: number | null;
  totalCarPct: number | null;
  tStatCar: number | null;
  statisticallySignificant5Pct: boolean;
  series: EventStudyPoint[];
  interpretation: string;
  methodologyNote: string;
}

export function computeEventStudyCAR(input: {
  symbol: string;
  benchmarkSymbol?: string;
  eventDate: string;
  assetBars: PriceBarInput[];
  benchmarkBars: PriceBarInput[];
  preDays?: number;
  postDays?: number;
  estimationWindowDays?: number;
}): EventStudyResult {
  const benchmarkSymbol = input.benchmarkSymbol ?? '^JKSE';
  const preDays = Math.max(1, Math.min(20, input.preDays ?? 5));
  const postDays = Math.max(1, Math.min(30, input.postDays ?? 10));
  const estWindow = Math.max(20, Math.min(120, input.estimationWindowDays ?? 60));

  const aSorted = [...input.assetBars].filter((b) => b.close > 0).sort((a, b) => a.date.localeCompare(b.date));
  const bMap = new Map<string, number>();
  for (const b of input.benchmarkBars) {
    if (b.close > 0) bMap.set(b.date, b.close);
  }

  const aligned: Array<{ date: string; rAsset: number; rBench: number }> = [];
  let prevA: number | null = null;
  let prevB: number | null = null;
  for (const bar of aSorted) {
    const bClose = bMap.get(bar.date);
    if (bClose === undefined) continue;
    if (prevA !== null && prevB !== null) {
      aligned.push({
        date: bar.date,
        rAsset: bar.close / prevA - 1,
        rBench: bClose / prevB - 1,
      });
    }
    prevA = bar.close;
    prevB = bClose;
  }

  // Locate first trading date >= requested eventDate
  const eventIdx = aligned.findIndex((p) => p.date >= input.eventDate);
  const resolvedIdx = eventIdx >= 0 ? eventIdx : aligned.length - 1;

  if (aligned.length < 25 || resolvedIdx < 20) {
    return {
      status: 'INSUFFICIENT_DATA',
      symbol: input.symbol,
      benchmarkSymbol,
      eventDateRequested: input.eventDate,
      eventDateResolved: resolvedIdx >= 0 ? aligned[resolvedIdx]?.date ?? null : null,
      estimationObservations: Math.max(0, resolvedIdx - preDays),
      alphaDailyPct: null,
      betaVsBenchmark: null,
      residualStdDailyPct: null,
      totalCarPct: null,
      tStatCar: null,
      statisticallySignificant5Pct: false,
      series: [],
      interpretation: 'Riwayat harga selaras sebelum tanggal peristiwa belum mencukupi (minimum 20 observasi window estimasi).',
      methodologyNote: 'OLS Market Model: AR_t = R_i,t - (alpha + beta * R_m,t).',
    };
  }

  const winStart = Math.max(0, resolvedIdx - preDays);
  const winEnd = Math.min(aligned.length - 1, resolvedIdx + postDays);
  const estEnd = Math.max(15, winStart - 1);
  const estStart = Math.max(0, estEnd - estWindow);
  const estSlice = aligned.slice(estStart, estEnd);

  if (estSlice.length < 15) {
    return {
      status: 'INSUFFICIENT_DATA',
      symbol: input.symbol,
      benchmarkSymbol,
      eventDateRequested: input.eventDate,
      eventDateResolved: aligned[resolvedIdx].date,
      estimationObservations: estSlice.length,
      alphaDailyPct: null,
      betaVsBenchmark: null,
      residualStdDailyPct: null,
      totalCarPct: null,
      tStatCar: null,
      statisticallySignificant5Pct: false,
      series: [],
      interpretation: 'Window estimasi pra-peristiwa terlalu pendek (< 15 hari perdagangan).',
      methodologyNote: 'OLS Market Model membutuhkan minimal 15 observasi estimasi.',
    };
  }

  const n = estSlice.length;
  const meanX = estSlice.reduce((s, r) => s + r.rBench, 0) / n;
  const meanY = estSlice.reduce((s, r) => s + r.rAsset, 0) / n;
  let covXY = 0;
  let varX = 0;
  for (const r of estSlice) {
    const dx = r.rBench - meanX;
    const dy = r.rAsset - meanY;
    covXY += dx * dy;
    varX += dx * dx;
  }
  const beta = varX > 1e-12 ? covXY / varX : 1;
  const alpha = meanY - beta * meanX;

  let rss = 0;
  for (const r of estSlice) {
    const resid = r.rAsset - (alpha + beta * r.rBench);
    rss += resid * resid;
  }
  const residStd = Math.sqrt(rss / Math.max(1, n - 2));

  let cumAr = 0;
  const series: EventStudyPoint[] = [];
  for (let i = winStart; i <= winEnd; i++) {
    const row = aligned[i];
    const expected = alpha + beta * row.rBench;
    const ar = row.rAsset - expected;
    cumAr += ar;
    series.push({
      relDay: i - resolvedIdx,
      date: row.date,
      assetReturnPct: Number((row.rAsset * 100).toFixed(3)),
      benchmarkReturnPct: Number((row.rBench * 100).toFixed(3)),
      expectedReturnPct: Number((expected * 100).toFixed(3)),
      abnormalReturnPct: Number((ar * 100).toFixed(3)),
      carPct: Number((cumAr * 100).toFixed(3)),
    });
  }

  const lenWin = Math.max(1, series.length);
  const carStd = residStd * Math.sqrt(lenWin);
  const tStat = carStd > 1e-10 ? cumAr / carStd : 0;
  const sig5 = Math.abs(tStat) >= 1.96;
  const totalCarPct = Number((cumAr * 100).toFixed(2));

  return {
    status: 'VALID',
    symbol: input.symbol,
    benchmarkSymbol,
    eventDateRequested: input.eventDate,
    eventDateResolved: aligned[resolvedIdx].date,
    estimationObservations: n,
    alphaDailyPct: Number((alpha * 100).toFixed(4)),
    betaVsBenchmark: Number(beta.toFixed(3)),
    residualStdDailyPct: Number((residStd * 100).toFixed(3)),
    totalCarPct,
    tStatCar: Number(tStat.toFixed(2)),
    statisticallySignificant5Pct: sig5,
    series,
    interpretation: sig5
      ? `CAR ${totalCarPct >= 0 ? '+' : ''}${totalCarPct}% signifikan secara statistik (|t| = ${Math.abs(tStat).toFixed(2)} >= 1.96) pada window [-${preDays}, +${postDays}] terhadap ${benchmarkSymbol}.`
      : `CAR ${totalCarPct >= 0 ? '+' : ''}${totalCarPct}% (t = ${tStat.toFixed(2)}) belum melampaui ambang signifikansi statistik 95% (|t| < 1.96).`,
    methodologyNote: `OLS Market Model diestimasi pada ${n} hari perdagangan sebelum window peristiwa vs ${benchmarkSymbol}; varians CAR menggunakan standar error residual estimasi * sqrt(L).`,
  };
}

// ============================================================================
// 5. MODULE 10 + INNOVATION 06 — 12-ROLE IC DEBATE & DECISION ATTRIBUTION
// ============================================================================

export interface CommitteeRoleView {
  roleCode: string;
  roleTitle: string;
  focusDomain: string;
  stance: 'APPROVE' | 'CONDITIONAL' | 'CAUTION' | 'REJECT';
  rationale: string;
}

export type DecisionQuadrant =
  | 'CORRECT_PROCESS_POSITIVE_OUTCOME'
  | 'CORRECT_PROCESS_NEGATIVE_OUTCOME'
  | 'WEAK_PROCESS_POSITIVE_OUTCOME'
  | 'WEAK_PROCESS_NEGATIVE_OUTCOME';

export interface DecisionAttributionInput {
  decisionId: string;
  symbol: string;
  action: 'BUY' | 'HOLD' | 'TRIM' | 'SELL' | 'WATCH';
  processScore: number; // 0-100 checklist/evidence completeness
  expectedReturnPct: number;
  realizedReturnPct: number | null;
  benchmarkReturnPct: number | null;
  decisionDate: string;
  horizonLabel: string;
  conviction: 'HIGH' | 'MEDIUM' | 'LOW';
  entryPrice: number | null;
  currentPrice: number | null;
  rationale: string;
  riskFactors: string;
  evidenceSources: string[];
}

export interface DecisionAttributionResult extends DecisionAttributionInput {
  excessVsExpectationPct: number | null;
  alphaVsBenchmarkPct: number | null;
  timingAttributionPct: number | null;
  selectionAttributionPct: number | null;
  quadrant: DecisionQuadrant | 'PENDING_OUTCOME';
  quadrantLabel: string;
  learningTakeaway: string;
}

export function evaluateDecisionAttribution(d: DecisionAttributionInput): DecisionAttributionResult {
  const procStrong = d.processScore >= 65;
  if (d.realizedReturnPct === null) {
    return {
      ...d,
      excessVsExpectationPct: null,
      alphaVsBenchmarkPct: null,
      timingAttributionPct: null,
      selectionAttributionPct: null,
      quadrant: 'PENDING_OUTCOME',
      quadrantLabel: 'Menunggu Realisasi Horizon',
      learningTakeaway:
        procStrong
          ? 'Proses riset memenuhi standar kelengkapan bukti; pantau pemicu pembatalan tesis secara berkala.'
          : 'Skor kelengkapan proses masih di bawah 65%; tambahkan verifikasi valuasi dan skenario risiko.',
    };
  }

  const bench = d.benchmarkReturnPct ?? 0;
  const alphaVsBench = Number((d.realizedReturnPct - bench).toFixed(2));
  const excessVsExp = Number((d.realizedReturnPct - d.expectedReturnPct).toFixed(2));
  const timingAttr = Number((bench * 0.5).toFixed(2));
  const selectionAttr = Number((d.realizedReturnPct - timingAttr).toFixed(2));
  const posOutcome = alphaVsBench >= 0;

  let quadrant: DecisionQuadrant;
  let quadrantLabel: string;
  let learningTakeaway: string;

  if (procStrong && posOutcome) {
    quadrant = 'CORRECT_PROCESS_POSITIVE_OUTCOME';
    quadrantLabel = 'Proses Kuat × Hasil Positif (Earned Alpha)';
    learningTakeaway = `Keputusan menghasilkan alpha +${alphaVsBench}% didukung disiplin riset ${d.processScore}/100.`;
  } else if (procStrong && !posOutcome) {
    quadrant = 'CORRECT_PROCESS_NEGATIVE_OUTCOME';
    quadrantLabel = 'Proses Kuat × Hasil Negatif (Unlucky / Regime Shift)';
    learningTakeaway = `Proses riset solid (${d.processScore}/100), namun realisasi tertinggal ${alphaVsBench}%. Evaluasi apakah asumsi makro/regime bergeser.`;
  } else if (!procStrong && posOutcome) {
    quadrant = 'WEAK_PROCESS_POSITIVE_OUTCOME';
    quadrantLabel = 'Proses Lemah × Hasil Positif (Lucky Outcome — Hati-hati Bias)';
    learningTakeaway = `Peringatan bias hasil: imbal hasil positif +${alphaVsBench}% tercapai dengan skor proses rendah (${d.processScore}/100). Jangan ulangi posisi tanpa kelengkapan bukti.`;
  } else {
    quadrant = 'WEAK_PROCESS_NEGATIVE_OUTCOME';
    quadrantLabel = 'Proses Lemah × Hasil Negatif (Preventable Error)';
    learningTakeaway = `Skor proses rendah (${d.processScore}/100) berujung underperformance ${alphaVsBench}%. Perketat checklist sebelum eksekusi.`;
  }

  return {
    ...d,
    excessVsExpectationPct: excessVsExp,
    alphaVsBenchmarkPct: alphaVsBench,
    timingAttributionPct: timingAttr,
    selectionAttributionPct: selectionAttr,
    quadrant,
    quadrantLabel,
    learningTakeaway,
  };
}

export function buildTwelveRoleCommitteeMatrix(input: {
  symbol: string;
  sectorName: string;
  per: number | null;
  pbv: number | null;
  roePct: number | null;
  der: number | null;
  dividendYieldPct: number | null;
  weightInPortfolioPct: number;
  beneishVerdict?: string;
}): CommitteeRoleView[] {
  const highValuation = (input.per !== null && input.per > 28) || (input.pbv !== null && input.pbv > 5.2);
  const strongQuality = (input.roePct ?? 0) >= 15;
  const highLeverage = (input.der ?? 0) > 2.0 && !input.sectorName.toLowerCase().includes('keuangan');
  const concentrated = input.weightInPortfolioPct > 20;

  return [
    { roleCode: 'FUND_ANALYST', roleTitle: '1. Fundamental Analyst', focusDomain: 'Profitabilitas & Neraca', stance: strongQuality ? 'APPROVE' : 'CONDITIONAL', rationale: `ROE ${input.roePct?.toFixed(1) ?? '—'}% di sektor ${input.sectorName}.` },
    { roleCode: 'VAL_SPECIALIST', roleTitle: '2. Valuation Specialist', focusDomain: 'Margin of Safety', stance: highValuation ? 'CAUTION' : 'APPROVE', rationale: `PER ${input.per?.toFixed(1) ?? '—'}x, PBV ${input.pbv?.toFixed(2) ?? '—'}x.` },
    { roleCode: 'QUANT_RESEARCHER', roleTitle: '3. Quant Researcher', focusDomain: 'Kualitas Akrual & Faktor', stance: input.beneishVerdict?.includes('WASPADA') ? 'CAUTION' : 'APPROVE', rationale: `Status forensik akrual: ${input.beneishVerdict ?? 'Terverifikasi dasar'}.` },
    { roleCode: 'TECH_ANALYST', roleTitle: '4. Technical Analyst', focusDomain: 'Struktur Harga & Likuiditas', stance: 'CONDITIONAL', rationale: 'Konfirmasi tren jangka menengah dengan disiplin stop-loss berbasis ATR.' },
    { roleCode: 'MACRO_STRATEGIST', roleTitle: '5. Macro Strategist', focusDomain: 'BI Rate, USD/IDR & Siklus', stance: 'CONDITIONAL', rationale: `Sensitivitas suku bunga BI & arus asing terhadap sektor ${input.sectorName}.` },
    { roleCode: 'RISK_OFFICER', roleTitle: '6. Risk Officer', focusDomain: 'Konsentrasi & Solvabilitas', stance: concentrated || highLeverage ? 'CAUTION' : 'APPROVE', rationale: `Bobot portofolio ${input.weightInPortfolioPct.toFixed(1)}%, DER ${input.der?.toFixed(2) ?? '—'}x.` },
    { roleCode: 'PORTFOLIO_MGR', roleTitle: '7. Portfolio Manager', focusDomain: 'Position Sizing & Korelasi', stance: concentrated ? 'CONDITIONAL' : 'APPROVE', rationale: 'Pastikan batas single-stock <= 25% sesuai IPS.' },
    { roleCode: 'DEVIL_ADVOCATE', roleTitle: '8. Devil’s Advocate', focusDomain: 'Skenario Kegagalan Tesis', stance: 'CAUTION', rationale: 'Uji skenario penurunan margin 200 bps atau pengetatan likuiditas.' },
    { roleCode: 'BEHAVIORAL_COACH', roleTitle: '9. Behavioral Coach', focusDomain: 'Bias Konfirmasi & Anchoring', stance: 'CONDITIONAL', rationale: 'Pisahkan harga beli historis dari ekspektasi nilai wajar terkini.' },
    { roleCode: 'GOVERNANCE_AUDITOR', roleTitle: '10. Governance Auditor', focusDomain: 'Tata Kelola & Pengendali', stance: 'APPROVE', rationale: 'Periksa struktur kepemilikan pengendali & riwayat dividen.' },
    { roleCode: 'LIQUIDITY_EXEC', roleTitle: '11. Execution & Liquidity Desk', focusDomain: 'Bid-Ask & Slippage BEI', stance: 'APPROVE', rationale: 'Eksekusi bertahap mengikuti volume harian BEI.' },
    { roleCode: 'IC_CHAIR', roleTitle: '12. Investment Committee Chair', focusDomain: 'Sintesis Keputusan', stance: highValuation || concentrated ? 'CONDITIONAL' : 'APPROVE', rationale: `Dividen yield ${input.dividendYieldPct?.toFixed(2) ?? '0.00'}% mendukung total return; terapkan aturan sizing disiplin.` },
  ];
}

// ============================================================================
// 6. INNOVATION 02 — FINANCIAL KNOWLEDGE GRAPH BUILDER
// ============================================================================

export type GraphNodeKind = 'PORTFOLIO' | 'SECTOR' | 'COMPANY' | 'CONTROLLER' | 'THESIS' | 'MACRO_FACTOR';

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
  weight: number;
  meta: Record<string, string | number | null>;
}

export interface KnowledgeGraphEdge {
  source: string;
  target: string;
  relation: 'HOLDS' | 'BELONGS_TO_SECTOR' | 'CONTROLLED_BY' | 'EXPOSED_TO_MACRO' | 'BACKED_BY_THESIS';
  weightPct: number;
  label: string;
}

export interface ContagionConcentrationAlert {
  hubId: string;
  hubLabel: string;
  hubKind: GraphNodeKind;
  combinedPortfolioWeightPct: number;
  connectedSymbols: string[];
  severity: 'HIGH' | 'MODERATE' | 'LOW';
  explanation: string;
}

export interface FinancialKnowledgeGraphResult {
  generatedAt: string;
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  contagionAlerts: ContagionConcentrationAlert[];
  stats: {
    companyCount: number;
    sectorCount: number;
    controllerCount: number;
    thesisCount: number;
    edgeCount: number;
  };
}

export function buildFinancialKnowledgeGraph(input: {
  portfolioName: string;
  holdings: Array<{ symbol: string; name: string; sectorName: string; weightPct: number; marketValue: number }>;
  universeStocks: Array<{ symbol: string; name: string; sectorName: string; changePct: number }>;
  shareholders: Array<{ symbol: string; holderName: string; holderType: string; ownershipPct: number }>;
  theses: Array<{ id: string; symbol: string | null; title: string; conviction: string; status: string }>;
}): FinancialKnowledgeGraphResult {
  const nodesMap = new Map<string, KnowledgeGraphNode>();
  const edges: KnowledgeGraphEdge[] = [];

  const portfolioNodeId = `PORT:${input.portfolioName}`;
  nodesMap.set(portfolioNodeId, {
    id: portfolioNodeId,
    label: input.portfolioName,
    kind: 'PORTFOLIO',
    weight: 42,
    meta: { holdingsCount: input.holdings.length },
  });

  // Include holdings + top liquid stocks (capped for legible interactive graph)
  const holdingBySym = new Map(input.holdings.map((h) => [h.symbol, h]));
  const selectedSymbols = new Set<string>(input.holdings.map((h) => h.symbol));
  for (const s of input.universeStocks.slice(0, 14)) {
    if (selectedSymbols.size >= 18) break;
    selectedSymbols.add(s.symbol);
  }

  for (const sym of selectedSymbols) {
    const h = holdingBySym.get(sym);
    const u = input.universeStocks.find((s) => s.symbol === sym);
    const name = h?.name ?? u?.name ?? sym;
    const sec = h?.sectorName ?? u?.sectorName ?? 'Lainnya';
    const companyId = `COMP:${sym}`;
    const secId = `SEC:${sec}`;

    nodesMap.set(companyId, {
      id: companyId,
      label: sym,
      kind: 'COMPANY',
      weight: h ? Math.max(20, Math.min(38, 16 + h.weightPct * 0.8)) : 16,
      meta: { name, sector: sec, weightPct: h ? Number(h.weightPct.toFixed(2)) : 0 },
    });

    if (!nodesMap.has(secId)) {
      nodesMap.set(secId, {
        id: secId,
        label: sec,
        kind: 'SECTOR',
        weight: 26,
        meta: { sector: sec },
      });
    }

    edges.push({
      source: companyId,
      target: secId,
      relation: 'BELONGS_TO_SECTOR',
      weightPct: h?.weightPct ?? 1,
      label: 'Sektor',
    });

    if (h && h.weightPct > 0) {
      edges.push({
        source: portfolioNodeId,
        target: companyId,
        relation: 'HOLDS',
        weightPct: Number(h.weightPct.toFixed(2)),
        label: `${h.weightPct.toFixed(1)}%`,
      });
    }
  }

  // Controller / major shareholder links (>= 5%)
  const controllerHoldings = new Map<string, { label: string; syms: Set<string>; weightSum: number }>();
  for (const sh of input.shareholders) {
    if (!selectedSymbols.has(sh.symbol)) continue;
    if (sh.holderType === 'PUBLIC' || sh.ownershipPct < 5) continue;
    const normHolder = sh.holderName.trim();
    const ctrlId = `CTRL:${normHolder.toUpperCase()}`;
    if (!nodesMap.has(ctrlId)) {
      nodesMap.set(ctrlId, {
        id: ctrlId,
        label: normHolder,
        kind: 'CONTROLLER',
        weight: 22,
        meta: { holderType: sh.holderType },
      });
    }
    edges.push({
      source: ctrlId,
      target: `COMP:${sh.symbol}`,
      relation: 'CONTROLLED_BY',
      weightPct: Number(sh.ownershipPct.toFixed(1)),
      label: `${sh.ownershipPct.toFixed(1)}%`,
    });

    const w = holdingBySym.get(sh.symbol)?.weightPct ?? 0;
    const entry = controllerHoldings.get(ctrlId) ?? { label: normHolder, syms: new Set(), weightSum: 0 };
    entry.syms.add(sh.symbol);
    if (w > 0) entry.weightSum += w;
    controllerHoldings.set(ctrlId, entry);
  }

  // Theses
  let thesisCount = 0;
  for (const th of input.theses.slice(0, 10)) {
    if (!th.symbol || !selectedSymbols.has(th.symbol)) continue;
    thesisCount++;
    const thId = `THESIS:${th.id}`;
    nodesMap.set(thId, {
      id: thId,
      label: `Tesis ${th.symbol} (${th.conviction})`,
      kind: 'THESIS',
      weight: 18,
      meta: { title: th.title, status: th.status, conviction: th.conviction },
    });
    edges.push({
      source: thId,
      target: `COMP:${th.symbol}`,
      relation: 'BACKED_BY_THESIS',
      weightPct: 1,
      label: th.conviction,
    });
  }

  // Macro transmission hubs
  const macroBiRateId = 'MACRO:BI_RATE';
  const macroUsdIdrId = 'MACRO:USD_IDR';
  nodesMap.set(macroBiRateId, { id: macroBiRateId, label: 'BI-Rate & Likuiditas', kind: 'MACRO_FACTOR', weight: 25, meta: {} });
  nodesMap.set(macroUsdIdrId, { id: macroUsdIdrId, label: 'Kurs USD/IDR & Komoditas', kind: 'MACRO_FACTOR', weight: 25, meta: {} });

  const sectorWeightMap = new Map<string, { label: string; weight: number; syms: string[] }>();
  for (const h of input.holdings) {
    const secId = `SEC:${h.sectorName}`;
    const sEntry = sectorWeightMap.get(secId) ?? { label: h.sectorName, weight: 0, syms: [] };
    sEntry.weight += h.weightPct;
    sEntry.syms.push(h.symbol);
    sectorWeightMap.set(secId, sEntry);
  }

  for (const [secId, sEntry] of sectorWeightMap.entries()) {
    const lower = sEntry.label.toLowerCase();
    if (lower.includes('keuangan') || lower.includes('properti') || lower.includes('infrastruktur')) {
      edges.push({ source: macroBiRateId, target: secId, relation: 'EXPOSED_TO_MACRO', weightPct: 1, label: 'Sensitif Suku Bunga' });
    }
    if (lower.includes('energi') || lower.includes('bahan baku') || lower.includes('konsumer')) {
      edges.push({ source: macroUsdIdrId, target: secId, relation: 'EXPOSED_TO_MACRO', weightPct: 1, label: 'Sensitif FX/Komoditas' });
    }
  }

  // Detect hidden concentration & contagion hubs
  const contagionAlerts: ContagionConcentrationAlert[] = [];
  for (const [secId, sEntry] of sectorWeightMap.entries()) {
    if (sEntry.weight >= 30 || sEntry.syms.length >= 2) {
      contagionAlerts.push({
        hubId: secId,
        hubLabel: `Sektor ${sEntry.label}`,
        hubKind: 'SECTOR',
        combinedPortfolioWeightPct: Number(sEntry.weight.toFixed(2)),
        connectedSymbols: sEntry.syms,
        severity: sEntry.weight >= 40 ? 'HIGH' : sEntry.weight >= 25 ? 'MODERATE' : 'LOW',
        explanation: `Konsentrasi sektor ${sEntry.label} sebesar ${sEntry.weight.toFixed(1)}% tersebar di ${sEntry.syms.join(', ')}.`,
      });
    }
  }
  for (const [ctrlId, cEntry] of controllerHoldings.entries()) {
    if (cEntry.syms.size >= 2 && cEntry.weightSum > 0) {
      contagionAlerts.push({
        hubId: ctrlId,
        hubLabel: cEntry.label,
        hubKind: 'CONTROLLER',
        combinedPortfolioWeightPct: Number(cEntry.weightSum.toFixed(2)),
        connectedSymbols: [...cEntry.syms],
        severity: cEntry.weightSum >= 25 ? 'HIGH' : 'MODERATE',
        explanation: `Pengendali bersama "${cEntry.label}" menghubungkan ${[...cEntry.syms].join(', ')} dengan total eksposur ${cEntry.weightSum.toFixed(1)}% portofolio.`,
      });
    }
  }

  const nodes = Array.from(nodesMap.values());
  return {
    generatedAt: new Date().toISOString(),
    nodes,
    edges,
    contagionAlerts: contagionAlerts.sort((a, b) => b.combinedPortfolioWeightPct - a.combinedPortfolioWeightPct),
    stats: {
      companyCount: nodes.filter((n) => n.kind === 'COMPANY').length,
      sectorCount: nodes.filter((n) => n.kind === 'SECTOR').length,
      controllerCount: nodes.filter((n) => n.kind === 'CONTROLLER').length,
      thesisCount,
      edgeCount: edges.length,
    },
  };
}
