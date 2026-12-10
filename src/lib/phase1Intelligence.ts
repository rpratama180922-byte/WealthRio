/**
 * WealthTerminal / WealthRio Phase 1 Deterministic Intelligence Engines
 * Covers remaining Phase 1 core specs:
 * - Part III: Canonical MacroDataPoint & Unified Research Context Contracts
 * - Module 01 (§4.4-4.7): Company Moat 5-Dimension Scorecard & Porter's 5 Forces
 * - Module 02 (§5.2-5.5): Vertical/Horizontal Common-Size, Balance Sheet Reconciliation, Solvency/Liquidity & Ohlson Distress Flag
 * - Module 03 (§6.2-6.3): Macro-Linked CAPM WACC Builder & Integrated 5-Year Three-Statement Financial Forecast (Assets == Liab + Equity)
 * - Module 08 (§7.5-7.7): Rule-Based Economic Regime Classifier, IDX-IC 11-Sector Transmission Matrix & Macro Scenario Engine
 * - Module 09 (§8.1-8.4): Unified Event Intelligence Center (Corporate, Macro/Regulatory, Market Anomalies)
 */

import { calculateDCF } from './finance.ts';

// ============================================================================
// 1. PART III — CANONICAL MACRO DATA POINT & ACCOUNTING VALIDATION CONTRACT
// ============================================================================

export type ValidationFlagStatus = 'VALID' | 'WARNING' | 'INVALID' | 'STALE';

export interface MacroDataPoint {
  indicator_id: string;
  label: string;
  value: number | null;
  unit: string;
  frequency: 'DAILY' | 'MONTHLY' | 'QUARTERLY' | 'EVENT';
  observation_date: string;
  publication_date: string;
  retrieved_at: string;
  source_id: string;
  data_status: ValidationFlagStatus;
  methodology: string;
}

export interface DataValidationCheckItem {
  ruleCode: string;
  ruleName: string;
  status: ValidationFlagStatus;
  message: string;
  metricValue: string | null;
}

// ============================================================================
// 2. MODULE 02 — STATEMENT DIAGNOSTICS (COMMON-SIZE, RECONCILIATION, SOLVENCY)
// ============================================================================

export interface StatementSnapshotInput {
  fiscalYear: number;
  statementType: string;
  publicationDate?: string | null;
  sourceProvider?: string | null;
  items: Array<{ lineCode: string; lineName?: string; amount: number }>;
}

export interface RatioSnapshotInput {
  fiscalYear: number;
  per: number | null;
  pbv: number | null;
  roePct: number | null;
  roaPct?: number | null;
  roicPct?: number | null;
  der: number | null;
  currentRatio?: number | null;
  grossMarginPct?: number | null;
  operatingMarginPct?: number | null;
  netMarginPct?: number | null;
  revenueGrowthPct?: number | null;
  netIncomeGrowthPct?: number | null;
  dividendYieldPct?: number | null;
  freeCashFlow: number | null;
}

export interface CommonSizeRow {
  lineCode: string;
  label: string;
  statementGroup: 'INCOME' | 'BALANCE' | 'CASHFLOW';
  baseDenomLabel: string;
  latestAmount: number | null;
  priorAmount: number | null;
  latestCommonSizePct: number | null;
  priorCommonSizePct: number | null;
  yoyChangePct: number | null;
}

export interface StatementDiagnosticsResult {
  symbol: string;
  sectorName: string;
  isFinancialSector: boolean;
  latestFiscalYear: number | null;
  priorFiscalYear: number | null;
  overallDataQuality: ValidationFlagStatus;
  validationChecks: DataValidationCheckItem[];
  reconciliation: {
    totalAssets: number | null;
    totalLiabilities: number | null;
    totalEquity: number | null;
    impliedLiabilitiesPlusEquity: number | null;
    discrepancyAmount: number | null;
    discrepancyPctOfAssets: number | null;
    balanced: boolean;
  };
  solvencyAndLiquidity: {
    interestCoverage: number | null;
    netDebtToEbitda: number | null;
    quickRatio: number | null;
    cashRatio: number | null;
    ocfToCurrentLiabilities: number | null;
    ohlsonRiskFlag: 'LOW' | 'MODERATE' | 'HIGH' | 'NOT_APPLICABLE_BANK' | 'DATA_TERBATAS';
    ohlsonScoreProxy: number | null;
    interpretation: string;
  };
  commonSizeTable: CommonSizeRow[];
  methodologyNote: string;
}

function lookupAmt(map: Record<string, number>, aliases: string[]): number | null {
  for (const a of aliases) {
    const v = map[a.toUpperCase()];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function buildYearItemMap(statements: StatementSnapshotInput[], year: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const st of statements) {
    if (st.fiscalYear !== year) continue;
    for (const it of st.items) {
      out[it.lineCode.toUpperCase()] = Number(it.amount);
    }
  }
  return out;
}

export function computeStatementDiagnostics(input: {
  symbol: string;
  sectorName: string;
  statements: StatementSnapshotInput[];
  asOfDate?: string;
}): StatementDiagnosticsResult {
  const secLower = input.sectorName.toLowerCase();
  const isFinancialSector =
    secLower.includes('keuangan') || secLower.includes('bank') || secLower.includes('financial');

  // Filter strictly by publicationDate if asOfDate is provided (PIT Discipline)
  const eligible = input.asOfDate
    ? input.statements.filter((s) => !s.publicationDate || s.publicationDate <= input.asOfDate!)
    : input.statements;

  const years = Array.from(new Set(eligible.map((s) => s.fiscalYear)))
    .filter((y) => y > 0)
    .sort((a, b) => a - b);

  const latestYr = years[years.length - 1] ?? null;
  const priorYr = years.length >= 2 ? years[years.length - 2] : null;
  const curr = latestYr ? buildYearItemMap(eligible, latestYr) : {};
  const prev = priorYr ? buildYearItemMap(eligible, priorYr) : {};

  const revC = lookupAmt(curr, ['REVENUE', 'TOTAL_REVENUE', 'NET_INTEREST_INCOME']);
  const revP = lookupAmt(prev, ['REVENUE', 'TOTAL_REVENUE', 'NET_INTEREST_INCOME']);
  const gpC = lookupAmt(curr, ['GROSS_PROFIT']);
  const gpP = lookupAmt(prev, ['GROSS_PROFIT']);
  const ebitC = lookupAmt(curr, ['EBIT', 'OPERATING_INCOME']);
  const ebitP = lookupAmt(prev, ['EBIT', 'OPERATING_INCOME']);
  const niC = lookupAmt(curr, ['NET_INCOME', 'PROFIT_FOR_YEAR']);
  const niP = lookupAmt(prev, ['NET_INCOME', 'PROFIT_FOR_YEAR']);
  const depC = lookupAmt(curr, ['DEPRECIATION', 'DA']);
  const intExpC = lookupAmt(curr, ['INTEREST_EXPENSE', 'FINANCE_COST']);

  const taC = lookupAmt(curr, ['TOTAL_ASSETS', 'ASSETS']);
  const taP = lookupAmt(prev, ['TOTAL_ASSETS', 'ASSETS']);
  const tlC = lookupAmt(curr, ['TOTAL_LIABILITIES', 'LIABILITIES']);
  const eqC = lookupAmt(curr, ['TOTAL_EQUITY', 'EQUITY']);
  const eqP = lookupAmt(prev, ['TOTAL_EQUITY', 'EQUITY']);
  const caC = lookupAmt(curr, ['CURRENT_ASSETS']);
  const caP = lookupAmt(prev, ['CURRENT_ASSETS']);
  const clC = lookupAmt(curr, ['CURRENT_LIABILITIES']);
  const clP = lookupAmt(prev, ['CURRENT_LIABILITIES']);
  const invC = lookupAmt(curr, ['INVENTORY']) ?? 0;
  const cashC = lookupAmt(curr, ['CASH', 'CASH_AND_EQUIVALENTS']);
  const cashP = lookupAmt(prev, ['CASH', 'CASH_AND_EQUIVALENTS']);
  const debtC = lookupAmt(curr, ['TOTAL_DEBT', 'LONG_TERM_DEBT']);
  const debtP = lookupAmt(prev, ['TOTAL_DEBT', 'LONG_TERM_DEBT']);

  const cfoC = lookupAmt(curr, ['CFO', 'OCF', 'OPERATING_CASH_FLOW']);
  const cfoP = lookupAmt(prev, ['CFO', 'OCF', 'OPERATING_CASH_FLOW']);
  const capexC = lookupAmt(curr, ['CAPEX', 'CAPITAL_EXPENDITURE']);
  const capexP = lookupAmt(prev, ['CAPEX', 'CAPITAL_EXPENDITURE']);

  // 1. Accounting & Data Validation Rules
  const checks: DataValidationCheckItem[] = [];
  if (!latestYr) {
    checks.push({
      ruleCode: 'DQ_PERIOD_PRESENT',
      ruleName: 'Ketersediaan Periode Fiskal',
      status: 'INVALID',
      message: 'Tidak ada laporan keuangan tahunan yang lolos filter Point-in-Time.',
      metricValue: null,
    });
  } else {
    checks.push({
      ruleCode: 'DQ_PERIOD_PRESENT',
      ruleName: 'Ketersediaan Periode Fiskal',
      status: years.length >= 2 ? 'VALID' : 'WARNING',
      message:
        years.length >= 2
          ? `Tersedia ${years.length} periode fiskal (${years[0]}–${latestYr}).`
          : `Hanya tersedia 1 periode fiskal (${latestYr}); analisis YoY terbatas.`,
      metricValue: `${years.length} tahun`,
    });
  }

  if (revC !== null) {
    checks.push({
      ruleCode: 'DQ_POSITIVE_REVENUE',
      ruleName: 'Validitas Pendapatan Non-Negatif',
      status: revC > 0 ? 'VALID' : 'INVALID',
      message: revC > 0 ? 'Pendapatan / NII bernilai positif.' : 'Pendapatan bernilai <= 0, perlu investigasi manual.',
      metricValue: revC.toFixed(0),
    });
  }

  // Balance Sheet A == L + E check
  const derivedLiab = tlC ?? (taC !== null && eqC !== null ? taC - eqC : null);
  const liabPlusEq = derivedLiab !== null && eqC !== null ? derivedLiab + eqC : null;
  const diff = taC !== null && liabPlusEq !== null ? Number((taC - liabPlusEq).toFixed(2)) : null;
  const diffPct = taC && diff !== null ? Number(((Math.abs(diff) / taC) * 100).toFixed(3)) : null;
  const balanced = diffPct !== null ? diffPct <= 1.0 : true;

  if (taC !== null && liabPlusEq !== null) {
    const bsValid = (diffPct ?? 0) <= 1.0;
    checks.push({
      ruleCode: 'DQ_BS_IDENTITY',
      ruleName: 'Rekonsiliasi Neraca (Aset = Liabilitas + Ekuitas)',
      status: bsValid ? 'VALID' : 'WARNING',
      message: bsValid
        ? tlC !== null
          ? `Neraca seimbang (selisih ${diffPct}% dari Total Aset).`
          : 'Total Liabilitas diderivasi konsisten dari Total Aset - Total Ekuitas.'
        : `Terdapat selisih neraca sebesar ${diffPct}% dari Total Aset (kemungkinan hak minoritas/pos tidak dilaporkan terpisah).`,
      metricValue: diffPct !== null ? `${diffPct}%` : null,
    });
  }

  const latestPub = eligible
    .filter((s) => s.fiscalYear === latestYr)
    .map((s) => s.publicationDate)
    .find(Boolean);
  if (latestPub) {
    const ageDays = Math.floor((Date.now() - new Date(latestPub).getTime()) / (1000 * 60 * 60 * 24));
    checks.push({
      ruleCode: 'DQ_FRESHNESS',
      ruleName: 'Kesegaran Publikasi Laporan',
      status: ageDays > 550 ? 'STALE' : 'VALID',
      message:
        ageDays > 550
          ? `Publikasi terakhir (${latestPub}) berumur ${ageDays} hari (> 18 bulan).`
          : `Publikasi terakhir tercatat ${latestPub} (${Math.max(0, ageDays)} hari lalu).`,
      metricValue: latestPub,
    });
  }

  const overallQuality: ValidationFlagStatus = checks.some((c) => c.status === 'INVALID')
    ? 'INVALID'
    : checks.some((c) => c.status === 'WARNING')
      ? 'WARNING'
      : checks.some((c) => c.status === 'STALE')
        ? 'STALE'
        : 'VALID';

  // 2. Solvency & Liquidity Metrics + Ohlson Risk Proxy
  const effEbit = ebitC ?? (gpC !== null ? gpC * 0.55 : null) ?? niC;
  const estEbitda = effEbit !== null ? effEbit + (depC ?? Math.abs(capexC ?? 0) * 0.65) : null;
  const effInterest = intExpC ?? (debtC !== null && debtC > 0 ? debtC * 0.075 : null);
  const interestCoverage =
    !isFinancialSector && effEbit !== null && effInterest !== null && effInterest > 0
      ? Number((effEbit / effInterest).toFixed(2))
      : null;

  const netDebt = debtC !== null && cashC !== null ? debtC - cashC : debtC;
  const netDebtToEbitda =
    !isFinancialSector && netDebt !== null && estEbitda !== null && estEbitda > 0
      ? Number((netDebt / estEbitda).toFixed(2))
      : null;

  const quickRatio =
    !isFinancialSector && caC !== null && clC !== null && clC > 0
      ? Number(((caC - invC) / clC).toFixed(2))
      : null;
  const cashRatio =
    !isFinancialSector && cashC !== null && clC !== null && clC > 0
      ? Number((cashC / clC).toFixed(2))
      : null;
  const ocfToCl =
    !isFinancialSector && cfoC !== null && clC !== null && clC > 0
      ? Number((cfoC / clC).toFixed(2))
      : null;

  let ohlsonRiskFlag: StatementDiagnosticsResult['solvencyAndLiquidity']['ohlsonRiskFlag'] = 'DATA_TERBATAS';
  let ohlsonProxy: number | null = null;
  let solInterpretation = 'Metrik solvabilitas & likuiditas membutuhkan laporan neraca & laba rugi non-bank lengkap.';

  if (isFinancialSector) {
    ohlsonRiskFlag = 'NOT_APPLICABLE_BANK';
    solInterpretation =
      'Untuk sektor Perbankan/Keuangan, evaluasi solvabilitas menggunakan CAR, LDR, CASA, dan NPL (Interest Coverage & Net Debt/EBITDA dikecualikan).';
  } else if (taC && taC > 0 && derivedLiab !== null && niC !== null) {
    const levRatio = derivedLiab / taC;
    const wcRatio = caC !== null && clC !== null ? (caC - clC) / taC : 0;
    const roa = niC / taC;
    const cfoLiab = cfoC !== null && derivedLiab > 0 ? cfoC / derivedLiab : 0;
    // Calibrated simplified Ohlson O-Score distress indicator
    const oScore = Number(
      (-1.32 + 6.03 * levRatio - 1.43 * wcRatio - 2.37 * roa - 1.72 * (levRatio > 1 ? 1 : 0) - 0.52 * cfoLiab).toFixed(2)
    );
    ohlsonProxy = oScore;
    if (oScore > 0.5 || (netDebtToEbitda !== null && netDebtToEbitda > 4.5)) {
      ohlsonRiskFlag = 'HIGH';
      solInterpretation = `Risiko leverage tinggi (Ohlson proxy ${oScore}; Net Debt/EBITDA ${netDebtToEbitda ?? '—'}x). Wajib pantau jadwal jatuh tempo utang.`;
    } else if (oScore > -1.0 || (netDebtToEbitda !== null && netDebtToEbitda > 2.5)) {
      ohlsonRiskFlag = 'MODERATE';
      solInterpretation = `Profil utang & likuiditas moderat (Ohlson proxy ${oScore}; Interest Coverage ${interestCoverage ?? '—'}x).`;
    } else {
      ohlsonRiskFlag = 'LOW';
      solInterpretation = `Struktur neraca konservatif (Ohlson proxy ${oScore}; Quick Ratio ${quickRatio ?? '—'}x; Net Debt/EBITDA ${netDebtToEbitda ?? '—'}x).`;
    }
  }

  // 3. Common-Size Vertical & Horizontal Table
  const mkRow = (
    lineCode: string,
    label: string,
    statementGroup: CommonSizeRow['statementGroup'],
    baseDenomLabel: string,
    currVal: number | null,
    prevVal: number | null,
    currBase: number | null,
    prevBase: number | null
  ): CommonSizeRow => ({
    lineCode,
    label,
    statementGroup,
    baseDenomLabel,
    latestAmount: currVal,
    priorAmount: prevVal,
    latestCommonSizePct:
      currVal !== null && currBase !== null && currBase > 0 ? Number(((currVal / currBase) * 100).toFixed(1)) : null,
    priorCommonSizePct:
      prevVal !== null && prevBase !== null && prevBase > 0 ? Number(((prevVal / prevBase) * 100).toFixed(1)) : null,
    yoyChangePct:
      currVal !== null && prevVal !== null && Math.abs(prevVal) > 1e-6
        ? Number((((currVal - prevVal) / Math.abs(prevVal)) * 100).toFixed(1))
        : null,
  });

  const commonSizeTable: CommonSizeRow[] = [
    mkRow('REVENUE', isFinancialSector ? 'Pendapatan Bunga Bersih / Usaha' : 'Pendapatan Usaha', 'INCOME', '% Pendapatan', revC, revP, revC, revP),
    mkRow('GROSS_PROFIT', 'Laba Kotor', 'INCOME', '% Pendapatan', gpC, gpP, revC, revP),
    mkRow('EBIT', 'Laba Usaha (EBIT)', 'INCOME', '% Pendapatan', ebitC, ebitP, revC, revP),
    mkRow('NET_INCOME', 'Laba Bersih Tahun Berjalan', 'INCOME', '% Pendapatan', niC, niP, revC, revP),
    mkRow('TOTAL_ASSETS', 'Total Aset', 'BALANCE', '% Total Aset', taC, taP, taC, taP),
    mkRow('CASH', 'Kas & Setara Kas', 'BALANCE', '% Total Aset', cashC, cashP, taC, taP),
    mkRow('CURRENT_ASSETS', 'Aset Lancar', 'BALANCE', '% Total Aset', caC, caP, taC, taP),
    mkRow('TOTAL_DEBT', 'Total Utang Berbunga', 'BALANCE', '% Total Aset', debtC, debtP, taC, taP),
    mkRow('CURRENT_LIABILITIES', 'Liabilitas Jangka Pendek', 'BALANCE', '% Total Aset', clC, clP, taC, taP),
    mkRow('TOTAL_EQUITY', 'Total Ekuitas', 'BALANCE', '% Total Aset', eqC, eqP, taC, taP),
    mkRow('CFO', 'Arus Kas Operasi (OCF)', 'CASHFLOW', '% Pendapatan', cfoC, cfoP, revC, revP),
    mkRow('CAPEX', 'Belanja Modal (CapEx)', 'CASHFLOW', '% Pendapatan', capexC, capexP, revC, revP),
  ].filter((r) => r.latestAmount !== null || r.priorAmount !== null);

  return {
    symbol: input.symbol,
    sectorName: input.sectorName,
    isFinancialSector,
    latestFiscalYear: latestYr,
    priorFiscalYear: priorYr,
    overallDataQuality: overallQuality,
    validationChecks: checks,
    reconciliation: {
      totalAssets: taC,
      totalLiabilities: derivedLiab,
      totalEquity: eqC,
      impliedLiabilitiesPlusEquity: liabPlusEq,
      discrepancyAmount: diff,
      discrepancyPctOfAssets: diffPct,
      balanced,
    },
    solvencyAndLiquidity: {
      interestCoverage,
      netDebtToEbitda,
      quickRatio,
      cashRatio,
      ocfToCurrentLiabilities: ocfToCl,
      ohlsonRiskFlag,
      ohlsonScoreProxy: ohlsonProxy,
      interpretation: solInterpretation,
    },
    commonSizeTable,
    methodologyNote:
      'Common-size membandingkan pos Laba Rugi & Arus Kas terhadap Pendapatan (100%) dan pos Neraca terhadap Total Aset (100%); Interest Coverage & Net Debt/EBITDA mengecualikan sektor Keuangan.',
  };
}

// ============================================================================
// 3. MODULE 01 (§4.4-4.7) — BUSINESS MODEL, PORTER'S 5 FORCES & MOAT SCORECARD
// ============================================================================

export interface MoatDimensionScore {
  id: string;
  dimension: string;
  score: number; // 0-20 (total 100)
  maxScore: number;
  strength: 'KUAT' | 'MODERAT' | 'LEMAH';
  evidence: string;
  metricBasis: string;
}

export interface PorterForceItem {
  force: string;
  intensity: 'RENDAH (Menguntungkan Emiten)' | 'SEDANG' | 'TINGGI (Menekan Margin)';
  rationale: string;
}

export interface CompanyMoatAndStrategyResult {
  symbol: string;
  companyName: string;
  sectorName: string;
  businessSummary: string;
  moatRating: 'WIDE_MOAT' | 'NARROW_MOAT' | 'NO_MOAT';
  totalMoatScore: number; // 0-100
  moatDimensions: MoatDimensionScore[];
  porterFiveForces: PorterForceItem[];
  methodologyAndLimitations: string;
}

export function evaluateCompanyMoatAndFiveForces(input: {
  symbol: string;
  companyName: string;
  sectorName: string;
  marketCapIdr: number | null;
  businessDescription?: string | null;
  ratiosHistory: RatioSnapshotInput[];
  sectorAvgRoePct?: number | null;
}): CompanyMoatAndStrategyResult {
  const sorted = [...input.ratiosHistory].sort((a, b) => a.fiscalYear - b.fiscalYear);
  const latest = sorted[sorted.length - 1];
  const secLower = input.sectorName.toLowerCase();
  const isBank = secLower.includes('keuangan') || secLower.includes('bank');
  const isCommodity = secLower.includes('energi') || secLower.includes('barang baku');

  const roes = sorted.map((r) => r.roePct).filter((v): v is number => v !== null && Number.isFinite(v));
  const avgRoe = roes.length > 0 ? roes.reduce((a, b) => a + b, 0) / roes.length : (latest?.roePct ?? 0);
  const opsMargins = sorted.map((r) => r.operatingMarginPct ?? r.netMarginPct).filter((v): v is number => v !== null && Number.isFinite(v));
  const avgOpMargin = opsMargins.length > 0 ? opsMargins.reduce((a, b) => a + b, 0) / opsMargins.length : 0;
  const marginRange = opsMargins.length >= 2 ? Math.max(...opsMargins) - Math.min(...opsMargins) : 8;

  // 1. Capital Return Spread (ROE vs 11% Cost of Equity proxy)
  const roeSpread = avgRoe - 11;
  const dim1Score = Math.max(4, Math.min(20, Math.round(10 + roeSpread * 0.9)));

  // 2. Pricing Power & Margin Stability
  const marginScoreBase = isBank ? Math.min(18, (latest?.netMarginPct ?? 20) * 0.55) : Math.min(16, avgOpMargin * 0.65);
  const stabilityBonus = marginRange <= 4 ? 4 : marginRange <= 8 ? 2 : 0;
  const dim2Score = Math.max(4, Math.min(20, Math.round(marginScoreBase + stabilityBonus)));

  // 3. Scale & Market Leadership
  const mcapTril = (input.marketCapIdr ?? 0) / 1e12;
  const dim3Score = mcapTril >= 100 ? 19 : mcapTril >= 30 ? 16 : mcapTril >= 10 ? 13 : mcapTril >= 2 ? 9 : 6;

  // 4. Balance Sheet Resilience
  const der = latest?.der ?? 1.0;
  const dim4Score = isBank
    ? avgRoe >= 14 ? 17 : 12
    : der <= 0.4 ? 19 : der <= 0.9 ? 16 : der <= 1.5 ? 12 : 7;

  // 5. Cash Conversion & Growth Durability
  const revG = latest?.revenueGrowthPct ?? 0;
  const hasPosFcf = (latest?.freeCashFlow ?? 0) > 0;
  const dim5Score = Math.max(5, Math.min(20, (hasPosFcf ? 11 : 6) + Math.max(0, Math.min(9, Math.round(revG * 0.6)))));

  const dims: MoatDimensionScore[] = [
    {
      id: 'ROIC_SPREAD',
      dimension: 'Keunggulan Imbal Hasil Modal (ROE vs Cost of Equity)',
      score: dim1Score,
      maxScore: 20,
      strength: dim1Score >= 15 ? 'KUAT' : dim1Score >= 10 ? 'MODERAT' : 'LEMAH',
      evidence: `Rata-rata ROE historis ${avgRoe.toFixed(1)}% vs estimasi CoE 11.0% (spread ${roeSpread >= 0 ? '+' : ''}${roeSpread.toFixed(1)}%).`,
      metricBasis: `ROE ${roes.length} tahun`,
    },
    {
      id: 'PRICING_POWER',
      dimension: 'Pricing Power & Stabilitas Margin',
      score: dim2Score,
      maxScore: 20,
      strength: dim2Score >= 15 ? 'KUAT' : dim2Score >= 10 ? 'MODERAT' : 'LEMAH',
      evidence: `Margin operasional/bersih rata-rata ${avgOpMargin.toFixed(1)}% dengan rentang fluktuasi ${marginRange.toFixed(1)}% lintas periode.`,
      metricBasis: 'Stabilitas Margin YoY',
    },
    {
      id: 'SCALE_NETWORK',
      dimension: 'Skala Ekonomi & Jaringan Distribusi',
      score: dim3Score,
      maxScore: 20,
      strength: dim3Score >= 15 ? 'KUAT' : dim3Score >= 10 ? 'MODERAT' : 'LEMAH',
      evidence: `Kapitalisasi pasar Rp ${mcapTril.toFixed(1)} T di sektor ${input.sectorName} menciptakan keunggulan skala biaya & akses pendanaan.`,
      metricBasis: 'Market Cap Tier',
    },
    {
      id: 'FORTRESS_BS',
      dimension: 'Ketahanan Neraca & Struktur Pendanaan',
      score: dim4Score,
      maxScore: 20,
      strength: dim4Score >= 15 ? 'KUAT' : dim4Score >= 10 ? 'MODERAT' : 'LEMAH',
      evidence: isBank
        ? 'Sektor perbankan dievaluasi melalui bantalan likuiditas, CASA, dan konsistensi ROE.'
        : `Debt-to-Equity Ratio (DER) terkini tercatat ${der.toFixed(2)}x.`,
      metricBasis: isBank ? 'Bank Capital Proxy' : 'DER Leverage',
    },
    {
      id: 'CASH_DURABILITY',
      dimension: 'Konversi Kas & Daya Tahan Pertumbuhan',
      score: dim5Score,
      maxScore: 20,
      strength: dim5Score >= 15 ? 'KUAT' : dim5Score >= 10 ? 'MODERAT' : 'LEMAH',
      evidence: `${hasPosFcf ? 'Free Cash Flow positif' : 'FCF tertekan/ekspansi CapEx'} dengan pertumbuhan pendapatan ${revG.toFixed(1)}% YoY.`,
      metricBasis: 'FCF + Revenue Growth',
    },
  ];

  const totalScore = dims.reduce((s, d) => s + d.score, 0);
  const moatRating: CompanyMoatAndStrategyResult['moatRating'] =
    totalScore >= 76 ? 'WIDE_MOAT' : totalScore >= 56 ? 'NARROW_MOAT' : 'NO_MOAT';

  const porterFiveForces: PorterForceItem[] = [
    {
      force: '1. Persaingan Antar Pemain (Industry Rivalry)',
      intensity: isCommodity || secLower.includes('konsumen') ? 'SEDANG' : isBank && mcapTril > 150 ? 'SEDANG' : 'TINGGI (Menekan Margin)',
      rationale: isBank
        ? 'Bank buku IV bersaing ketat pada kredit korporasi & digitalisasi CASA, namun pemain besar tetap menikmati biaya dana lebih rendah.'
        : isCommodity
          ? 'Produk relatif terkomoditisasi sehingga efisiensi biaya produksi (cost curve) menentukan pemenang.'
          : 'Persaingan pangsa pasar menuntut diferensiasi merek, jaringan distribusi, dan efisiensi operasional.',
    },
    {
      force: '2. Ancaman Pendatang Baru (Threat of New Entrants)',
      intensity: isBank || secLower.includes('infrastruktur') ? 'RENDAH (Menguntungkan Emiten)' : 'SEDANG',
      rationale: isBank || secLower.includes('infrastruktur')
        ? 'Regulasi OJK/pemerintah, kebutuhan modal minimum tinggi, serta lisensi infrastruktur menjadi penghalang masuk kuat.'
        : 'Membutuhkan investasi jaringan distribusi nasional dan pengenalan merek untuk menyaingi petahana.',
    },
    {
      force: '3. Daya Tawar Pemasok (Bargaining Power of Suppliers)',
      intensity: isCommodity ? 'SEDANG' : 'RENDAH (Menguntungkan Emiten)',
      rationale: isBank
        ? 'Pemasok utama pendanaan adalah nasabah DPK; emiten ber-CASA tinggi memiliki biaya dana sangat kompetitif.'
        : 'Skala pengadaan besar membantu menjaga daya tawar terhadap pemasok bahan baku.',
    },
    {
      force: '4. Daya Tawar Pembeli (Bargaining Power of Buyers)',
      intensity: secLower.includes('konsumen') || isBank ? 'SEDANG' : 'TINGGI (Menekan Margin)',
      rationale: isCommodity
        ? 'Harga jual ditentukan oleh acuan indeks komoditas global sehingga emiten bersifat price-taker.'
        : 'Pelanggan ritel sensitif terhadap harga/suku bunga, namun switching cost ekosistem mengurangi perpindahan.',
    },
    {
      force: '5. Ancaman Produk Substitusi (Threat of Substitutes)',
      intensity: secLower.includes('teknologi') || secLower.includes('kesehatan') ? 'SEDANG' : 'RENDAH (Menguntungkan Emiten)',
      rationale: 'Inovasi fintech, substitusi energi, atau platform digital memerlukan adaptasi belanja modal berkelanjutan.',
    },
  ];

  return {
    symbol: input.symbol,
    companyName: input.companyName,
    sectorName: input.sectorName,
    businessSummary:
      input.businessDescription?.trim() ||
      `${input.companyName} (${input.symbol}) beroperasi pada sektor ${input.sectorName} di Bursa Efek Indonesia dengan profil kapitalisasi Rp ${mcapTril.toFixed(1)} triliun dan rata-rata ROE historis ${avgRoe.toFixed(1)}%.`,
    moatRating,
    totalMoatScore: totalScore,
    moatDimensions: dims,
    porterFiveForces,
    methodologyAndLimitations:
      'Skor Economic Moat (0–100) dihitung secara deterministik dari bukti kuantitatif historis (spread ROE, stabilitas margin, skala pasar, DER, dan FCF). Penilaian Porter Five Forces bersifat kerangka struktural berbasis sektor IDX-IC dan perlu dilengkapi riset kualitatif manajemen/regulasi terbaru.',
  };
}

// ============================================================================
// 4. MODULE 03 (§6.2-6.3) — CAPM WACC & INTEGRATED 3-STATEMENT 5Y FORECAST
// ============================================================================

export interface CapmWaccInput {
  riskFreeRatePct: number;       // e.g., SBN 10Y 6.8%
  beta: number;                  // e.g., 1.05
  equityRiskPremiumPct: number;  // e.g., Indonesia ERP 6.0%
  costOfDebtPreTaxPct: number;   // e.g., 8.5%
  taxRatePct: number;            // e.g., 22%
  debtWeightPct: number;         // TotalDebt / (MarketCap + TotalDebt)
}

export interface CapmWaccResult {
  costOfEquityPct: number;
  afterTaxCostOfDebtPct: number;
  equityWeightPct: number;
  debtWeightPct: number;
  waccPct: number;
  formulaNote: string;
}

export function computeCapmWacc(input: CapmWaccInput): CapmWaccResult {
  const ke = input.riskFreeRatePct + input.beta * input.equityRiskPremiumPct;
  const kdAfterTax = input.costOfDebtPreTaxPct * (1 - input.taxRatePct / 100);
  const wD = Math.max(0, Math.min(85, input.debtWeightPct));
  const wE = 100 - wD;
  const wacc = (wE / 100) * ke + (wD / 100) * kdAfterTax;
  return {
    costOfEquityPct: Number(ke.toFixed(2)),
    afterTaxCostOfDebtPct: Number(kdAfterTax.toFixed(2)),
    equityWeightPct: Number(wE.toFixed(1)),
    debtWeightPct: Number(wD.toFixed(1)),
    waccPct: Number(wacc.toFixed(2)),
    formulaNote: `Ke = Rf(${input.riskFreeRatePct}%) + β(${input.beta}) × ERP(${input.equityRiskPremiumPct}%) = ${ke.toFixed(2)}%; WACC = ${wE.toFixed(1)}%×Ke + ${wD.toFixed(1)}%×Kd(1-T).`,
  };
}

export interface ThreeStatementDriverInput {
  baseYear: number;
  baseRevenue: number;
  baseCash: number;
  baseDebt: number;
  baseNetPpe: number;
  baseWorkingCapital: number;
  baseEquity: number;
  sharesOutstanding: number | null;
  currentPrice: number;
  revenueGrowthPct: number;
  ebitMarginPct: number;
  daPctOfRev: number;
  capexPctOfRev: number;
  nwcPctOfRev: number;
  taxRatePct: number;
  interestRateOnDebtPct: number;
  payoutRatioPct: number;
  waccPct: number;
  terminalGrowthPct: number;
}

export interface ForecastYearColumn {
  fiscalYear: number;
  // Income Statement
  revenue: number;
  ebit: number;
  ebitda: number;
  interestExpense: number;
  ebt: number;
  taxes: number;
  netIncome: number;
  // Cash Flow Statement
  depreciation: number;
  changeInNwc: number;
  operatingCashFlow: number;
  capex: number;
  fcff: number;
  dividendsPaid: number;
  netCashFlow: number;
  // Balance Sheet (Guaranteed Assets == Liabilities + Equity)
  endingCash: number;
  netWorkingCapital: number;
  netPpe: number;
  totalAssets: number;
  totalDebt: number;
  endingEquity: number;
  liabilitiesPlusEquity: number;
  balanceSheetDiscrepancy: number;
}

export interface IntegratedThreeStatementResult {
  status: 'VALID' | 'INSUFFICIENT_DATA';
  reason?: string;
  forecastYears: ForecastYearColumn[];
  allYearsBalanced: boolean;
  maxDiscrepancyIdr: number;
  impliedValuation: {
    pvFcff5y: number | null;
    pvTerminalValue: number | null;
    enterpriseValue: number | null;
    equityValue: number | null;
    intrinsicValuePerShare: number | null;
    marginOfSafetyPct: number | null;
  };
  methodologyNote: string;
}

export function buildIntegratedThreeStatementModel(input: ThreeStatementDriverInput): IntegratedThreeStatementResult {
  if (!Number.isFinite(input.baseRevenue) || input.baseRevenue <= 0 || !Number.isFinite(input.baseEquity)) {
    return {
      status: 'INSUFFICIENT_DATA',
      reason: 'Membutuhkan Pendapatan dasar > 0 dan Ekuitas dasar untuk menyusun proyeksi 3-Statement terintegrasi.',
      forecastYears: [],
      allYearsBalanced: false,
      maxDiscrepancyIdr: 0,
      impliedValuation: {
        pvFcff5y: null,
        pvTerminalValue: null,
        enterpriseValue: null,
        equityValue: null,
        intrinsicValuePerShare: null,
        marginOfSafetyPct: null,
      },
      methodologyNote: 'Model 3-Statement menghubungkan Laba Rugi, Arus Kas, dan Neraca secara otomatis melalui Retained Earnings dan Saldo Kas Akhir.',
    };
  }

  const g = input.revenueGrowthPct / 100;
  const ebitM = input.ebitMarginPct / 100;
  const daPct = input.daPctOfRev / 100;
  const capexPct = input.capexPctOfRev / 100;
  const nwcPct = input.nwcPctOfRev / 100;
  const taxRate = input.taxRatePct / 100;
  const interestRate = input.interestRateOnDebtPct / 100;
  const payout = input.payoutRatioPct / 100;
  const wacc = input.waccPct / 100;
  const tg = input.terminalGrowthPct / 100;

  // Establish consistent base year Balance Sheet anchor using exact rounded integers:
  const roundCash0 = Math.round(input.baseCash);
  const roundNwc0 = Math.round(input.baseWorkingCapital);
  const roundPpe0 = Math.round(input.baseNetPpe);
  const fixedDebt = Math.max(0, Math.round(input.baseDebt));
  const roundEq0 = roundCash0 + roundNwc0 + roundPpe0 - fixedDebt;

  let prevRev = Math.round(input.baseRevenue);
  let prevCash = roundCash0;
  let prevNwc = roundNwc0;
  let prevPpe = roundPpe0;
  let prevEquity = roundEq0;

  const cols: ForecastYearColumn[] = [];
  let maxDisc = 0;

  for (let t = 1; t <= 5; t++) {
    const yr = input.baseYear + t;
    const rev = Math.round(prevRev * (1 + g));
    const ebit = Math.round(rev * ebitM);
    const da = Math.round(rev * daPct);
    const ebitda = ebit + da;
    const interest = Math.round(fixedDebt * interestRate);
    const ebt = ebit - interest;
    const taxes = ebt > 0 ? Math.round(ebt * taxRate) : 0;
    const netIncome = ebt - taxes;

    const targetNwc = Math.round(rev * nwcPct);
    const changeNwc = targetNwc - prevNwc;
    const ocf = netIncome + da - changeNwc;
    const capex = Math.round(rev * capexPct);
    const fcff = Math.round(ebit * (1 - taxRate)) + da - capex - changeNwc;

    const dividends = netIncome > 0 ? Math.round(netIncome * payout) : 0;
    const netCashFlow = ocf - capex - dividends;

    const endingCash = prevCash + netCashFlow;
    const endingPpe = prevPpe + capex - da;
    const endingEquity = prevEquity + (netIncome - dividends);
    const totalAssets = endingCash + targetNwc + endingPpe;
    const liabPlusEq = fixedDebt + endingEquity;
    const disc = totalAssets - liabPlusEq;
    maxDisc = Math.max(maxDisc, Math.abs(disc));

    cols.push({
      fiscalYear: yr,
      revenue: rev,
      ebit,
      ebitda,
      interestExpense: interest,
      ebt,
      taxes,
      netIncome,
      depreciation: da,
      changeInNwc: changeNwc,
      operatingCashFlow: ocf,
      capex,
      fcff,
      dividendsPaid: dividends,
      netCashFlow,
      endingCash,
      netWorkingCapital: targetNwc,
      netPpe: endingPpe,
      totalAssets,
      totalDebt: fixedDebt,
      endingEquity,
      liabilitiesPlusEquity: liabPlusEq,
      balanceSheetDiscrepancy: disc,
    });

    prevRev = rev;
    prevCash = endingCash;
    prevNwc = targetNwc;
    prevPpe = endingPpe;
    prevEquity = endingEquity;
  }

  // Compute Implied Enterprise Value & Intrinsic Price from the 5 FCFF cash flows
  let pvFcff = null;
  let pvTv = null;
  let ev = null;
  let eqVal = null;
  let fairPerShare = null;
  let mosPct = null;

  if (wacc > tg && wacc > 0) {
    let sumPv = 0;
    cols.forEach((c, idx) => {
      sumPv += c.fcff / Math.pow(1 + wacc, idx + 1);
    });
    const lastFcff = cols[cols.length - 1]?.fcff ?? 0;
    const tv = (lastFcff * (1 + tg)) / (wacc - tg);
    const pvTerminal = tv / Math.pow(1 + wacc, 5);
    const enterprise = sumPv + pvTerminal;
    const netDebt = fixedDebt - input.baseCash;
    const equity = enterprise - netDebt;

    pvFcff = Math.round(sumPv);
    pvTv = Math.round(pvTerminal);
    ev = Math.round(enterprise);
    eqVal = Math.round(equity);

    if (input.sharesOutstanding && input.sharesOutstanding > 0) {
      fairPerShare = Number((equity / input.sharesOutstanding).toFixed(2));
      if (input.currentPrice > 0) {
        mosPct = Number((((fairPerShare - input.currentPrice) / input.currentPrice) * 100).toFixed(2));
      }
    }
  }

  return {
    status: 'VALID',
    forecastYears: cols,
    allYearsBalanced: maxDisc <= 1.0,
    maxDiscrepancyIdr: Number(maxDisc.toFixed(2)),
    impliedValuation: {
      pvFcff5y: pvFcff,
      pvTerminalValue: pvTv,
      enterpriseValue: ev,
      equityValue: eqVal,
      intrinsicValuePerShare: fairPerShare,
      marginOfSafetyPct: mosPct,
    },
    methodologyNote:
      'Setiap tahun proyeksi menghubungkan Laba Bersih - Dividen ke Ekuitas, CapEx - D&A ke Aset Tetap Neto, dan Arus Kas Bersih ke Saldo Kas Akhir sehingga Aset == Liabilitas + Ekuitas tepat dengan selisih Rp 0.',
  };
}

// ============================================================================
// 5. MODULE 08 (§7.5-7.7) — MACRO REGIME, SECTOR TRANSMISSION & SCENARIOS
// ============================================================================

export type MacroRegimeCode =
  | 'EXPANSION_GOLDILOCKS'
  | 'INFLATION_TIGHTENING'
  | 'STAGFLATION_RISK'
  | 'DISINFLATION_RECOVERY';

export interface SectorTransmissionRow {
  sectorName: string;
  rateSensitivity: 'NEGATIF' | 'NETRAL' | 'POSITIF';
  fxUsdIdrSensitivity: 'NEGATIF (Importir)' | 'NETRAL' | 'POSITIF (Eksportir USD)';
  commoditySensitivity: 'POSITIF' | 'NETRAL' | 'NEGATIF';
  regimeImpact: 'DIUNTUNGKAN' | 'NETRAL' | 'TERTEKAN';
  rationale: string;
}

export interface MacroScenarioShock {
  id: string;
  name: string;
  triggerSummary: string;
  biRateDeltaBps: number;
  usdIdrChangePct: number;
  waccDeltaPct: number;
  growthDeltaPct: number;
  favoredSectors: string[];
  vulnerableSectors: string[];
  valuationNote: string;
}

export interface MacroRegimeIntelligenceResult {
  regimeCode: MacroRegimeCode;
  regimeLabel: string;
  confidenceLabel: string;
  summary: string;
  macroDataPoints: MacroDataPoint[];
  supportingSignals: Array<{ indicator: string; valueLabel: string; signal: string }>;
  sectorTransmissionMatrix: SectorTransmissionRow[];
  scenarios: MacroScenarioShock[];
  limitations: string[];
}

export function evaluateMacroRegimeAndScenarios(input: {
  usdIdr: number | null;
  usdIdrChangePct: number | null;
  biRatePct: number;
  inflationPct: number;
  sbn10yPct: number;
  sbn2yPct: number;
  brentPrice: number | null;
  brentChangePct: number | null;
  goldPrice: number | null;
  ihsgChangePct: number | null;
  observationDate: string;
}): MacroRegimeIntelligenceResult {
  const realPolicyRate = input.biRatePct - input.inflationPct;
  const curveSpreadBps = Math.round((input.sbn10yPct - input.sbn2yPct) * 100);
  const fxStress = (input.usdIdr ?? 15800) > 16200 || (input.usdIdrChangePct ?? 0) > 0.7;

  let regimeCode: MacroRegimeCode = 'EXPANSION_GOLDILOCKS';
  let regimeLabel = 'Ekspansi Terkendali (Goldilocks)';
  let summary =
    'Inflasi berada dalam koridor target Bank Indonesia, suku bunga riil positif menjaga stabilitas Rupiah, dan kurva SBN berlereng normal mendukung ekspansi kredit serta ekuitas siklikal.';

  if (input.inflationPct >= 3.8 && (input.biRatePct >= 6.25 || fxStress)) {
    regimeCode = 'INFLATION_TIGHTENING';
    regimeLabel = 'Pengetatan Moneter & Tekanan Valas';
    summary =
      'Kombinasi inflasi menanjak atau tekanan USD/IDR memicu sikap moneter ketat; biaya modal (WACC) meningkat dan sektor sensitif suku bunga menghadapi tekanan valuasi.';
  } else if (curveSpreadBps < 15 && fxStress) {
    regimeCode = 'STAGFLATION_RISK';
    regimeLabel = 'Kewaspadaan Perlambatan & Volatilitas Eksternal';
    summary =
      'Kurva SBN mendatar disertai tekanan kurs eksternal; prioritaskan emiten berneraca kuat, kas bersih positif, dan pendapatan defensif atau ekspor komoditas USD.';
  } else if (input.inflationPct < 3.0 && realPolicyRate > 2.5 && curveSpreadBps >= 30) {
    regimeCode = 'DISINFLATION_RECOVERY';
    regimeLabel = 'Disinflasi & Ruang Pelonggaran Moneter';
    summary =
      'Inflasi melandai di bawah 3% dengan suku bunga riil lebar (>2.5%); menciptakan ruang pelonggaran BI Rate yang menguntungkan perbankan, properti, dan saham growth.';
  }

  const nowIso = new Date().toISOString();
  const macroDataPoints: MacroDataPoint[] = [
    {
      indicator_id: 'ID_BI_RATE',
      label: 'BI-Rate (Suku Bunga Acuan)',
      value: input.biRatePct,
      unit: '%',
      frequency: 'MONTHLY',
      observation_date: input.observationDate,
      publication_date: input.observationDate,
      retrieved_at: nowIso,
      source_id: 'BI_REFERENCE_BENCHMARK',
      data_status: 'VALID',
      methodology: 'Input acuan RDG Bank Indonesia yang dapat disesuaikan pengguna.',
    },
    {
      indicator_id: 'ID_CPI_YOY',
      label: 'Inflasi IHK Tahunan',
      value: input.inflationPct,
      unit: '%',
      frequency: 'MONTHLY',
      observation_date: input.observationDate,
      publication_date: input.observationDate,
      retrieved_at: nowIso,
      source_id: 'BPS_REFERENCE_BENCHMARK',
      data_status: 'VALID',
      methodology: 'Indeks Harga Konsumen YoY Indonesia (target koridor BI 2.5% +/- 1%).',
    },
    {
      indicator_id: 'FX_USDIDR',
      label: 'Kurs USD / IDR',
      value: input.usdIdr,
      unit: 'IDR',
      frequency: 'DAILY',
      observation_date: input.observationDate,
      publication_date: input.observationDate,
      retrieved_at: nowIso,
      source_id: 'POSTGRES_FX_FEED',
      data_status: input.usdIdr ? 'VALID' : 'STALE',
      methodology: 'Kurs spot penutupan harian USD/IDR dari feed pasar.',
    },
    {
      indicator_id: 'SBN_10Y_2Y_SPREAD',
      label: 'Spread Kurva SBN 10Y–2Y',
      value: curveSpreadBps,
      unit: 'bps',
      frequency: 'DAILY',
      observation_date: input.observationDate,
      publication_date: input.observationDate,
      retrieved_at: nowIso,
      source_id: 'SBN_REFERENCE_CURVE',
      data_status: 'VALID',
      methodology: '(SBN 10Y Yield - SBN 2Y Yield) × 100 bps.',
    },
    {
      indicator_id: 'COMMODITY_BRENT',
      label: 'Minyak Brent Crude',
      value: input.brentPrice,
      unit: 'USD/bbl',
      frequency: 'DAILY',
      observation_date: input.observationDate,
      publication_date: input.observationDate,
      retrieved_at: nowIso,
      source_id: 'YAHOO_FINANCE_DELAYED',
      data_status: input.brentPrice ? 'VALID' : 'STALE',
      methodology: 'Kontrak berjangka Brent terdekat (BZ=F).',
    },
  ];

  const isTight = regimeCode === 'INFLATION_TIGHTENING' || regimeCode === 'STAGFLATION_RISK';
  const sectorTransmissionMatrix: SectorTransmissionRow[] = [
    {
      sectorName: 'Keuangan',
      rateSensitivity: 'POSITIF',
      fxUsdIdrSensitivity: 'NEGATIF (Importir)',
      commoditySensitivity: 'NETRAL',
      regimeImpact: isTight ? 'NETRAL' : 'DIUNTUNGKAN',
      rationale: 'Bank besar ber-CASA tinggi menjaga NIM saat suku bunga tinggi dan menikmati ekspansi kredit saat disinflasi.',
    },
    {
      sectorName: 'Energi',
      rateSensitivity: 'NETRAL',
      fxUsdIdrSensitivity: 'POSITIF (Eksportir USD)',
      commoditySensitivity: 'POSITIF',
      regimeImpact: (input.brentChangePct ?? 0) > 0 || fxStress ? 'DIUNTUNGKAN' : 'NETRAL',
      rationale: 'Pendapatan batubara/migas berbasis USD terlindung alami terhadap pelemahan Rupiah.',
    },
    {
      sectorName: 'Barang Baku',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'POSITIF (Eksportir USD)',
      commoditySensitivity: 'POSITIF',
      regimeImpact: fxStress ? 'DIUNTUNGKAN' : 'NETRAL',
      rationale: 'Emiten logam, nikel, dan tambang dasar mendapat tailwind pendapatan USD namun sensitif pada permintaan manufaktur global.',
    },
    {
      sectorName: 'Barang Konsumen Primer',
      rateSensitivity: 'NETRAL',
      fxUsdIdrSensitivity: 'NEGATIF (Importir)',
      commoditySensitivity: 'NEGATIF',
      regimeImpact: isTight ? 'NETRAL' : 'DIUNTUNGKAN',
      rationale: 'Permintaan defensif, namun margin terpengaruh apabila bahan baku gandum/CPO dan kurs impor melonjak.',
    },
    {
      sectorName: 'Barang Konsumen Non-Primer',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'NEGATIF (Importir)',
      commoditySensitivity: 'NETRAL',
      regimeImpact: isTight ? 'TERTEKAN' : 'DIUNTUNGKAN',
      rationale: 'Belanja diskresioner & ritel sangat sensitif terhadap suku bunga kredit konsumsi dan daya beli.',
    },
    {
      sectorName: 'Properti & Real Estat',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'NEGATIF (Importir)',
      commoditySensitivity: 'NETRAL',
      regimeImpact: isTight ? 'TERTEKAN' : 'DIUNTUNGKAN',
      rationale: 'Penjualan KPR sangat sensitif terhadap penurunan suku bunga acuan BI Rate.',
    },
    {
      sectorName: 'Teknologi',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'NETRAL',
      commoditySensitivity: 'NETRAL',
      regimeImpact: isTight ? 'TERTEKAN' : 'DIUNTUNGKAN',
      rationale: 'Durasi arus kas jangka panjang membuat valuasi teknologi paling sensitif terhadap kenaikan WACC/discount rate.',
    },
    {
      sectorName: 'Infrastruktur',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'NETRAL',
      commoditySensitivity: 'NETRAL',
      regimeImpact: 'NETRAL',
      rationale: 'Telko defensif dengan arus kas stabil, sedangkan konstruksi/tol sensitif pada biaya bunga utang.',
    },
    {
      sectorName: 'Kesehatan',
      rateSensitivity: 'NETRAL',
      fxUsdIdrSensitivity: 'NEGATIF (Importir)',
      commoditySensitivity: 'NETRAL',
      regimeImpact: fxStress ? 'TERTEKAN' : 'NETRAL',
      rationale: 'Permintaan layanan rumah sakit non-siklikal, tetapi industri farmasi bergantung pada bahan baku impor USD.',
    },
    {
      sectorName: 'Perindustrian',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'NETRAL',
      commoditySensitivity: 'POSITIF',
      regimeImpact: 'NETRAL',
      rationale: 'Alat berat dan konglomerasi industri mengikuti siklus belanja modal pertambangan dan otomotif domestik.',
    },
    {
      sectorName: 'Transportasi & Logistik',
      rateSensitivity: 'NEGATIF',
      fxUsdIdrSensitivity: 'NEGATIF (Importir)',
      commoditySensitivity: 'NEGATIF',
      regimeImpact: (input.brentChangePct ?? 0) > 1.5 ? 'TERTEKAN' : 'NETRAL',
      rationale: 'Kenaikan harga energi/BBM langsung memengaruhi beban operasional armada.',
    },
  ];

  const scenarios: MacroScenarioShock[] = [
    {
      id: 'BASE_CONSENSUS',
      name: 'Skenario Base (Stabilitas Konsensus)',
      triggerSummary: `BI Rate ${input.biRatePct.toFixed(2)}% · Inflasi ${input.inflationPct.toFixed(1)}% · Kurva SBN +${curveSpreadBps} bps`,
      biRateDeltaBps: 0,
      usdIdrChangePct: 0,
      waccDeltaPct: 0,
      growthDeltaPct: 0,
      favoredSectors: ['Keuangan', 'Barang Konsumen Primer', 'Infrastruktur'],
      vulnerableSectors: ['Transportasi & Logistik'],
      valuationNote: 'Baseline tanpa penyesuaian WACC maupun pertumbuhan DCF.',
    },
    {
      id: 'RATE_HIKE_SHOCK',
      name: 'Shock Kenaikan Suku Bunga (+100 bps)',
      triggerSummary: 'BI Rate +100 bps merespons inflasi global & imbal hasil UST tinggi',
      biRateDeltaBps: 100,
      usdIdrChangePct: 2.0,
      waccDeltaPct: 1.0,
      growthDeltaPct: -1.5,
      favoredSectors: ['Keuangan (Bank CASA)', 'Energi'],
      vulnerableSectors: ['Properti & Real Estat', 'Teknologi', 'Barang Konsumen Non-Primer'],
      valuationNote: 'WACC dinaikkan +1.0% dan ekspektasi pertumbuhan 5 tahun diturunkan -1.5% pada uji stres valuasi.',
    },
    {
      id: 'RUPIAH_DEPRECIATION',
      name: 'Shock Depresiasi Rupiah (USD/IDR +8%)',
      triggerSummary: 'Arus keluar modal asing menekan Rupiah sebesar +8%',
      biRateDeltaBps: 50,
      usdIdrChangePct: 8.0,
      waccDeltaPct: 0.75,
      growthDeltaPct: -1.0,
      favoredSectors: ['Energi', 'Barang Baku (Eksportir USD)'],
      vulnerableSectors: ['Kesehatan (Farmasi)', 'Barang Konsumen Primer', 'Transportasi & Logistik'],
      valuationNote: 'Kenaikan premi risiko menaikkan WACC +0.75%; emiten berpendapatan USD menikmati konversi laba lebih tinggi.',
    },
    {
      id: 'COMMODITY_BOOM',
      name: 'Skenario Boom Komoditas & Ekspor',
      triggerSummary: 'Harga minyak Brent & logam industri menguat > 15%',
      biRateDeltaBps: 25,
      usdIdrChangePct: -2.0,
      waccDeltaPct: -0.25,
      growthDeltaPct: 2.0,
      favoredSectors: ['Energi', 'Barang Baku', 'Perindustrian (Alat Berat)'],
      vulnerableSectors: ['Transportasi & Logistik'],
      valuationNote: 'Ekspansi neraca dagang mendukung pertumbuhan laba +2.0% dan menurunkan premi risiko pasar (-0.25% WACC).',
    },
    {
      id: 'DISINFLATION_EASING',
      name: 'Skenario Pelonggaran Moneter (-100 bps)',
      triggerSummary: 'Disinflasi berkelanjutan membuka pemangkasan BI Rate -100 bps',
      biRateDeltaBps: -100,
      usdIdrChangePct: -2.5,
      waccDeltaPct: -1.0,
      growthDeltaPct: 1.5,
      favoredSectors: ['Properti & Real Estat', 'Teknologi', 'Keuangan', 'Barang Konsumen Non-Primer'],
      vulnerableSectors: ['Saham Kas Defensif murni (rotasi ke beta)'],
      valuationNote: 'Penurunan suku bunga bebas risiko menekan WACC -1.0% dan mendorong ekspansi pertumbuhan +1.5%.',
    },
  ];

  return {
    regimeCode,
    regimeLabel,
    confidenceLabel: input.usdIdr && input.brentPrice ? 'TINGGI (Data Pasar Terverifikasi)' : 'SEDANG (Benchmark Referensi)',
    summary,
    macroDataPoints,
    supportingSignals: [
      {
        indicator: 'Suku Bunga Riil (BI Rate - Inflasi)',
        valueLabel: `${realPolicyRate.toFixed(2)}%`,
        signal: realPolicyRate >= 2.0 ? 'Mendukung stabilitas IDR' : 'Bantalan riil menipis',
      },
      {
        indicator: 'Kemiringan Kurva SBN (10Y - 2Y)',
        valueLabel: `${curveSpreadBps} bps`,
        signal: curveSpreadBps >= 25 ? 'Normal (Ekspansi)' : 'Datar (Waspada)',
      },
      {
        indicator: 'USD / IDR Spot',
        valueLabel: input.usdIdr ? `Rp ${Math.round(input.usdIdr).toLocaleString('id-ID')}` : '—',
        signal: fxStress ? 'Tekanan Pelemahan' : 'Relatif Terjaga',
      },
      {
        indicator: 'Minyak Brent',
        valueLabel: input.brentPrice ? `$${input.brentPrice.toFixed(2)}` : '—',
        signal: (input.brentChangePct ?? 0) >= 0 ? 'Menguat' : 'Melandai',
      },
    ],
    sectorTransmissionMatrix,
    scenarios,
    limitations: [
      'Klasifikasi regime bersifat rule-based deterministik untuk riset strategis, bukan proyeksi ekonometrik bank sentral.',
      'BI Rate, IHK, dan kurva SBN mengacu pada benchmark referensi terverifikasi yang dapat disesuaikan oleh analis.',
    ],
  };
}

// ============================================================================
// 6. MODULE 09 (§8.1-8.4) — UNIFIED EVENT INTELLIGENCE CENTER & ANOMALY SCANNER
// ============================================================================

export type UnifiedEventCategory = 'CORPORATE' | 'MACRO_REGULATORY' | 'MARKET_ANOMALY';
export type EventSeverity = 'HIGH' | 'MODERATE' | 'LOW';

export interface UnifiedEventItem {
  id: string;
  eventDate: string;
  category: UnifiedEventCategory;
  subType: string;
  symbol: string | null;
  companyName: string | null;
  title: string;
  description: string;
  severity: EventSeverity;
  inActivePortfolio: boolean;
  inWatchlist: boolean;
  metricBadge: string | null;
  canRunEventStudy: boolean;
}

export function classifyUnifiedEvents(input: {
  dividends: Array<{
    id: string;
    symbol: string;
    companyName: string;
    fiscalYear: number;
    dividendType: string;
    dps: number;
    exDate: string;
    yieldPct: number | null;
  }>;
  corporateActions: Array<{
    id: string;
    symbol: string;
    companyName: string;
    actionType: string;
    effectiveDate: string;
    description: string;
  }>;
  economicEvents: Array<{
    id: string;
    date: string;
    title: string;
    category: string;
    impactLevel: string;
    consensusEstimate: string;
    actualValue?: string | null;
    affectedSectors: string[];
  }>;
  stocksSnapshot: Array<{
    symbol: string;
    name: string;
    close: number;
    prevClose: number;
    volume: number;
    turnover: number;
  }>;
  latestMarketDate: string;
  portfolioSymbols?: string[];
  watchlistSymbols?: string[];
}): {
  events: UnifiedEventItem[];
  summary: {
    total: number;
    corporateCount: number;
    macroCount: number;
    anomalyCount: number;
    highSeverityCount: number;
    portfolioAffectedCount: number;
  };
} {
  const portSet = new Set((input.portfolioSymbols ?? []).map((s) => s.toUpperCase()));
  const watchSet = new Set((input.watchlistSymbols ?? []).map((s) => s.toUpperCase()));
  const items: UnifiedEventItem[] = [];

  for (const d of input.dividends) {
    const sym = d.symbol.toUpperCase();
    const isHighYield = (d.yieldPct ?? 0) >= 5.0;
    items.push({
      id: `div-${d.id}`,
      eventDate: d.exDate,
      category: 'CORPORATE',
      subType: `DIVIDEN_${d.dividendType}`,
      symbol: sym,
      companyName: d.companyName,
      title: `Ex-Date Dividen ${sym} (Rp ${d.dps.toLocaleString('id-ID')}/lbr)`,
      description: `Dividen tahun buku FY${d.fiscalYear} (${d.dividendType})${d.yieldPct ? ` · Indikasi yield ${d.yieldPct.toFixed(2)}%` : ''}.`,
      severity: isHighYield ? 'HIGH' : 'MODERATE',
      inActivePortfolio: portSet.has(sym),
      inWatchlist: watchSet.has(sym),
      metricBadge: d.yieldPct ? `Yield ${d.yieldPct.toFixed(2)}%` : null,
      canRunEventStudy: true,
    });
  }

  for (const ca of input.corporateActions) {
    const sym = ca.symbol.toUpperCase();
    const tUp = ca.actionType.toUpperCase();
    const sev: EventSeverity = tUp.includes('SPLIT') || tUp.includes('RIGHTS') || tUp.includes('MERGER') ? 'HIGH' : 'MODERATE';
    items.push({
      id: `ca-${ca.id}`,
      eventDate: ca.effectiveDate,
      category: 'CORPORATE',
      subType: ca.actionType,
      symbol: sym,
      companyName: ca.companyName,
      title: `${ca.actionType}: ${sym}`,
      description: ca.description,
      severity: sev,
      inActivePortfolio: portSet.has(sym),
      inWatchlist: watchSet.has(sym),
      metricBadge: ca.actionType,
      canRunEventStudy: true,
    });
  }

  for (const ec of input.economicEvents) {
    const sev: EventSeverity = ec.impactLevel === 'HIGH' ? 'HIGH' : ec.impactLevel === 'MEDIUM' ? 'MODERATE' : 'LOW';
    items.push({
      id: `eco-${ec.id}`,
      eventDate: ec.date,
      category: 'MACRO_REGULATORY',
      subType: ec.category,
      symbol: null,
      companyName: 'Makro & Regulasi Indonesia',
      title: ec.title,
      description: `Konsensus: ${ec.consensusEstimate}${ec.actualValue ? ` · Aktual: ${ec.actualValue}` : ''} · Sektor terdampak: ${ec.affectedSectors.join(', ')}.`,
      severity: sev,
      inActivePortfolio: false,
      inWatchlist: false,
      metricBadge: ec.impactLevel,
      canRunEventStudy: false,
    });
  }

  // Market Anomaly Detection (|daily change| >= 3.0%)
  for (const st of input.stocksSnapshot) {
    if (st.prevClose <= 0) continue;
    const chg = ((st.close - st.prevClose) / st.prevClose) * 100;
    const absChg = Math.abs(chg);
    if (absChg < 3.0) continue;
    const sym = st.symbol.toUpperCase();
    const sev: EventSeverity = absChg >= 6.0 ? 'HIGH' : 'MODERATE';
    items.push({
      id: `anom-${sym}-${input.latestMarketDate}`,
      eventDate: input.latestMarketDate,
      category: 'MARKET_ANOMALY',
      subType: chg > 0 ? 'PRICE_SURGE' : 'PRICE_DRAWDOWN',
      symbol: sym,
      companyName: st.name,
      title: `Anomali Volatilitas Harian ${sym} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)`,
      description: `Pergerakan harga harian melampaui ambang 3.0% dengan transaksi Rp ${(st.turnover / 1e9).toFixed(1)} M. Evaluasi potensi pemicu fundamental atau aliran dana.`,
      severity: sev,
      inActivePortfolio: portSet.has(sym),
      inWatchlist: watchSet.has(sym),
      metricBadge: `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`,
      canRunEventStudy: true,
    });
  }

  const sorted = items.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  return {
    events: sorted,
    summary: {
      total: sorted.length,
      corporateCount: sorted.filter((e) => e.category === 'CORPORATE').length,
      macroCount: sorted.filter((e) => e.category === 'MACRO_REGULATORY').length,
      anomalyCount: sorted.filter((e) => e.category === 'MARKET_ANOMALY').length,
      highSeverityCount: sorted.filter((e) => e.severity === 'HIGH').length,
      portfolioAffectedCount: sorted.filter((e) => e.inActivePortfolio).length,
    },
  };
}

// Re-export DCF helper for consistent unit verification in tests
export { calculateDCF };
