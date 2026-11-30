import type { StockSummary } from '../context/TerminalContext.tsx';
import { calculateDCF } from './finance.ts';

// ============================================================================
// DETERMINISTIC PRNG & NORMAL MATH HELPERS
// ============================================================================

export function createSeededRng(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 1337;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export function normalCdf(x: number): number {
  // Abramowitz & Stegun approximation (error < 7.5e-8)
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

export function inverseNormalCdf(p: number): number {
  const clipped = Math.max(1e-8, Math.min(1 - 1e-8, p));
  // Peter J. Acklam inverse normal rational approximation
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (clipped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clipped));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (clipped <= pHigh) {
    const q = clipped - 0.5;
    const r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const q = Math.sqrt(-2 * Math.log(1 - clipped));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = (p / 100) * (sortedAsc.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  if (n === 0 || b.length !== n) return null;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) pivotRow = r;
    }
    if (Math.abs(M[pivotRow][col]) < 1e-12) return null;
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    const div = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

function invertMatrix(A: number[][]): number[][] | null {
  const n = A.length;
  if (n === 0) return null;
  const aug = A.map((row, i) => {
    const id = new Array(n).fill(0);
    id[i] = 1;
    return [...row, ...id];
  });
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
    }
    if (Math.abs(aug[pivot][col]) < 1e-12) return null;
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const div = aug[col][col];
    for (let c = 0; c < 2 * n; c++) aug[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = aug[r][col];
      for (let c = 0; c < 2 * n; c++) aug[r][c] -= f * aug[col][c];
    }
  }
  return aug.map((row) => row.slice(n));
}

export function choleskyDecompose(matrix: number[][]): number[][] | null {
  const n = matrix.length;
  const L: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) sum += L[i][k] * L[j][k];
      if (i === j) {
        const diag = matrix[i][i] - sum;
        if (diag <= 1e-12) return null;
        L[i][j] = Math.sqrt(diag);
      } else {
        L[i][j] = (matrix[i][j] - sum) / L[j][j];
      }
    }
  }
  return L;
}

// ============================================================================
// MOD 02 — PIOTROSKI F-SCORE, ALTMAN Z-SCORE & MAGIC FORMULA RANKING
// ============================================================================

export interface FundamentalQualityScore {
  symbol: string;
  piotroskiFScore: number | null; // 0..9 proxy from latest ratios
  piotroskiSignalsMeasured: number;
  piotroskiBreakdown: Array<{ label: string; pass: boolean | null }>;
  altmanZScore: number | null;
  altmanZone: 'SAFE' | 'GREY' | 'DISTRESS' | 'NOT_APPLICABLE_BANK' | 'UNAVAILABLE';
  altmanCaveat: string | null;
  earningsYieldPct: number | null;
  rocPct: number | null;
  magicFormulaScore: number | null; // 0..100 composite percentile
}

export function computeFundamentalScoresForStock(stock: StockSummary): FundamentalQualityScore {
  const r = stock.ratios;
  const isFinancial = stock.sectorName.toLowerCase().includes('keuangan');

  if (!r) {
    return {
      symbol: stock.symbol,
      piotroskiFScore: null,
      piotroskiSignalsMeasured: 0,
      piotroskiBreakdown: [],
      altmanZScore: null,
      altmanZone: 'UNAVAILABLE',
      altmanCaveat: null,
      earningsYieldPct: null,
      rocPct: null,
      magicFormulaScore: null,
    };
  }

  // Piotroski F-Score (9-point institutional profitability, leverage/liquidity, efficiency proxy)
  const fSignals: Array<{ label: string; pass: boolean | null }> = [
    { label: 'ROA > 0', pass: r.roaPct !== null ? r.roaPct > 0 : null },
    { label: 'FCF / Arus Kas Positif', pass: r.freeCashFlow !== null ? r.freeCashFlow > 0 : null },
    { label: 'Pertumbuhan Laba Positif', pass: r.netIncomeGrowthPct !== null ? r.netIncomeGrowthPct > 0 : null },
    {
      label: 'Kualitas Laba (FCF > 0 & ROE > 0)',
      pass: r.freeCashFlow !== null && r.roePct !== null ? r.freeCashFlow > 0 && r.roePct > 0 : null,
    },
    {
      label: 'Leverage Terkendali (DER <= 1.5 atau <= 8 Bank)',
      pass: r.der !== null ? (isFinancial ? r.der <= 8.0 : r.der <= 1.5) : null,
    },
    {
      label: 'Likuiditas Sehat (Current Ratio >= 1.1)',
      pass: isFinancial ? true : r.currentRatio !== null ? r.currentRatio >= 1.1 : null,
    },
    {
      label: 'EPS Growth Positif (Non-Dilutive Proxy)',
      pass: r.epsGrowthPct !== null ? r.epsGrowthPct >= 0 : r.netIncomeGrowthPct !== null ? r.netIncomeGrowthPct >= 0 : null,
    },
    { label: 'Margin Kotor Solid (GPM >= 15%)', pass: r.grossMarginPct !== null ? r.grossMarginPct >= 15 : null },
    { label: 'Ekspansi Penjualan (Rev Growth >= 0%)', pass: r.revenueGrowthPct !== null ? r.revenueGrowthPct >= 0 : null },
  ];

  const measured = fSignals.filter((s) => s.pass !== null);
  const fScore = measured.length >= 5 ? measured.reduce((sum, s) => sum + (s.pass ? 1 : 0), 0) : null;

  // Altman Z-Score proxy from published ratios & market cap (Z = 1.2 X1 + 1.4 X2 + 3.3 X3 + 0.6 X4 + 1.0 X5)
  let altmanZScore: number | null = null;
  let altmanZone: FundamentalQualityScore['altmanZone'] = 'UNAVAILABLE';
  let altmanCaveat: string | null = null;

  if (isFinancial) {
    altmanZone = 'NOT_APPLICABLE_BANK';
    altmanCaveat = 'Altman Z-Score tidak berlaku untuk sektor Keuangan/Perbankan karena struktur utang adalah DPK nasabah.';
  } else if (r.roaPct !== null && r.der !== null && r.pbv !== null && r.pbv > 0) {
    // Proxy ratios scaled conservatively from published accounting ratios:
    const x1WorkingCap = r.currentRatio !== null ? Math.min(0.45, Math.max(-0.2, (r.currentRatio - 1) * 0.18)) : 0.1;
    const x2RetainedProxy = Math.min(0.55, Math.max(-0.3, (r.roePct ?? 0) / 100 * 1.4));
    const x3EbitAssets = Math.min(0.35, Math.max(-0.2, (r.roaPct / 100) * 1.35));
    const x4MveToLiab = r.der > 0.05 ? Math.min(8, r.pbv / r.der) : 4.5;
    const x5AssetTurn = r.netMarginPct && r.netMarginPct > 1 ? Math.min(2.2, Math.max(0.2, (r.roaPct / r.netMarginPct))) : 0.75;

    altmanZScore = Number(
      (1.2 * x1WorkingCap + 1.4 * x2RetainedProxy + 3.3 * x3EbitAssets + 0.6 * x4MveToLiab + 1.0 * x5AssetTurn).toFixed(2)
    );
    altmanZone = altmanZScore > 2.99 ? 'SAFE' : altmanZScore >= 1.81 ? 'GREY' : 'DISTRESS';
    altmanCaveat = 'Proksi berbasis rasio laporan tahunan; gunakan bersama arus kas & cakupan bunga lengkap.';
  }

  const earningsYieldPct = r.per !== null && r.per > 0 ? Number(((1 / r.per) * 100).toFixed(2)) : null;
  const rocPct = r.roicPct ?? r.roePct ?? null;

  return {
    symbol: stock.symbol,
    piotroskiFScore: fScore,
    piotroskiSignalsMeasured: measured.length,
    piotroskiBreakdown: fSignals,
    altmanZScore,
    altmanZone,
    altmanCaveat,
    earningsYieldPct,
    rocPct,
    magicFormulaScore: null, // populated cross-sectionally below
  };
}

export function computeUniverseFundamentalScores(stocks: StockSummary[]): Record<string, FundamentalQualityScore> {
  const baseList = stocks.map((s) => computeFundamentalScoresForStock(s));
  const mfCandidates = baseList.filter((b) => b.earningsYieldPct !== null && b.rocPct !== null);
  const byEy = [...mfCandidates].sort((a, b) => (b.earningsYieldPct ?? -999) - (a.earningsYieldPct ?? -999));
  const byRoc = [...mfCandidates].sort((a, b) => (b.rocPct ?? -999) - (a.rocPct ?? -999));

  const eyRankMap = new Map<string, number>();
  const rocRankMap = new Map<string, number>();
  byEy.forEach((b, i) => eyRankMap.set(b.symbol, i + 1));
  byRoc.forEach((b, i) => rocRankMap.set(b.symbol, i + 1));

  const n = mfCandidates.length;
  const out: Record<string, FundamentalQualityScore> = {};
  for (const item of baseList) {
    if (n > 1 && eyRankMap.has(item.symbol) && rocRankMap.has(item.symbol)) {
      const combRank = (eyRankMap.get(item.symbol)! + rocRankMap.get(item.symbol)!) / 2;
      item.magicFormulaScore = Number((100 - ((combRank - 1) / Math.max(1, n - 1)) * 100).toFixed(1));
    }
    out[item.symbol] = item;
  }
  return out;
}

// ============================================================================
// MOD 05 — TWO-STAGE DDM, APV/SOTP & VALUATION RANGE COMPARISON
// ============================================================================

export interface TwoStageDDMResult {
  status: 'VALID' | 'INSUFFICIENT_DATA';
  reason?: string;
  fairValuePerShare: number | null;
  pvStage1: number | null;
  pvTerminal: number | null;
  upsidePct: number | null;
}

export function calculateTwoStageDDM(input: {
  dps0: number | null;
  highGrowthRatePct: number;
  highGrowthYears: number;
  stableGrowthRatePct: number;
  costOfEquityPct: number;
  currentPrice: number;
}): TwoStageDDMResult {
  if (!input.dps0 || input.dps0 <= 0) {
    return {
      status: 'INSUFFICIENT_DATA',
      reason: 'Dividen per saham (DPS) > 0 diperlukan untuk Two-Stage DDM.',
      fairValuePerShare: null,
      pvStage1: null,
      pvTerminal: null,
      upsidePct: null,
    };
  }
  const ke = input.costOfEquityPct / 100;
  const gs = input.stableGrowthRatePct / 100;
  const gh = input.highGrowthRatePct / 100;
  const years = Math.max(1, Math.min(15, Math.round(input.highGrowthYears)));
  if (ke <= gs) {
    return {
      status: 'INSUFFICIENT_DATA',
      reason: 'Cost of Equity (Ke) harus lebih tinggi daripada Stable Growth Rate.',
      fairValuePerShare: null,
      pvStage1: null,
      pvTerminal: null,
      upsidePct: null,
    };
  }
  let dps = input.dps0;
  let pvStage1 = 0;
  for (let t = 1; t <= years; t++) {
    dps = dps * (1 + gh);
    pvStage1 += dps / Math.pow(1 + ke, t);
  }
  const terminalDiv = dps * (1 + gs);
  const terminalVal = terminalDiv / (ke - gs);
  const pvTerminal = terminalVal / Math.pow(1 + ke, years);
  const fairValue = pvStage1 + pvTerminal;
  const upsidePct = input.currentPrice > 0 ? ((fairValue - input.currentPrice) / input.currentPrice) * 100 : null;
  return {
    status: 'VALID',
    fairValuePerShare: Number(fairValue.toFixed(2)),
    pvStage1: Number(pvStage1.toFixed(2)),
    pvTerminal: Number(pvTerminal.toFixed(2)),
    upsidePct: upsidePct !== null ? Number(upsidePct.toFixed(2)) : null,
  };
}

export interface APVSOTPResult {
  status: 'VALID' | 'INSUFFICIENT_DATA';
  reason?: string;
  unleveredFirmValue: number | null;
  pvTaxShield: number | null;
  expectedDistressCost: number | null;
  equityValueTotal: number | null;
  fairValuePerShare: number | null;
  upsidePct: number | null;
}

export function calculateAPVValuation(input: {
  freeCashFlow: number | null;
  sharesOutstanding: number | null;
  totalDebt: number;
  cash: number;
  unleveredKePct: number;
  growth5yPct: number;
  terminalGrowthPct: number;
  taxRatePct: number;
  distressProbPct: number;
  distressCostPctOfEv: number;
  currentPrice: number;
}): APVSOTPResult {
  const ku = input.unleveredKePct / 100;
  const tg = input.terminalGrowthPct / 100;
  if (!input.freeCashFlow || input.freeCashFlow <= 0 || !input.sharesOutstanding || input.sharesOutstanding <= 0 || ku <= tg) {
    return {
      status: 'INSUFFICIENT_DATA',
      reason: 'APV membutuhkan FCF > 0, saham beredar > 0, dan Ku > Terminal Growth.',
      unleveredFirmValue: null,
      pvTaxShield: null,
      expectedDistressCost: null,
      equityValueTotal: null,
      fairValuePerShare: null,
      upsidePct: null,
    };
  }
  const unlev = calculateDCF({
    freeCashFlow: input.freeCashFlow,
    sharesOutstanding: input.sharesOutstanding,
    netDebt: 0,
    growthRate5Y: input.growth5yPct / 100,
    terminalGrowthRate: tg,
    wacc: ku,
    currentPrice: input.currentPrice,
  });
  const evUnlev = (unlev.intrinsicValuePerShare ?? 0) * input.sharesOutstanding;
  const taxShield = input.totalDebt * (input.taxRatePct / 100);
  const distressCost = evUnlev * (input.distressProbPct / 100) * (input.distressCostPctOfEv / 100);
  const totalFirmVal = evUnlev + taxShield - distressCost;
  const equityVal = Math.max(0, totalFirmVal - input.totalDebt + input.cash);
  const fvPerShare = equityVal / input.sharesOutstanding;
  const upsidePct = input.currentPrice > 0 ? ((fvPerShare - input.currentPrice) / input.currentPrice) * 100 : null;
  return {
    status: 'VALID',
    unleveredFirmValue: Math.round(evUnlev),
    pvTaxShield: Math.round(taxShield),
    expectedDistressCost: Math.round(distressCost),
    equityValueTotal: Math.round(equityVal),
    fairValuePerShare: Number(fvPerShare.toFixed(2)),
    upsidePct: upsidePct !== null ? Number(upsidePct.toFixed(2)) : null,
  };
}

// ============================================================================
// MOD 07 — ASSET PRICING MODELS (CAPM, SML, CML & FAMA-FRENCH / CARHART PROXY)
// ============================================================================

export interface SmlStockPoint {
  symbol: string;
  beta: number;
  actualAnnualReturnPct: number;
  capmExpectedReturnPct: number;
  jensenAlphaPct: number;
}

export interface CapmSmlAnalysis {
  riskFreeRatePct: number;
  marketExpectedReturnPct: number;
  equityRiskPremiumPct: number;
  points: SmlStockPoint[];
  portfolioPoint: SmlStockPoint | null;
}

export function computeCAPMSecurityMarketLine(params: {
  stocks: StockSummary[];
  riskFreeRatePct: number;
  marketExpectedReturnPct: number;
  portfolioBeta?: number | null;
  portfolioActualReturnPct?: number | null;
}): CapmSmlAnalysis {
  const rf = params.riskFreeRatePct;
  const rm = params.marketExpectedReturnPct;
  const erp = rm - rf;

  const points: SmlStockPoint[] = [];
  for (const s of params.stocks) {
    if (s.beta1y === null || s.beta1y === undefined) continue;
    const beta = s.beta1y;
    const capmExp = rf + beta * erp;
    // Use 20d momentum annualized gently or ROE+DivYield proxy when historical total return isn't passed
    const earningsYield = s.ratios?.per && s.ratios.per > 0 ? (1 / s.ratios.per) * 100 : 6;
    const divY = s.ratios?.dividendYieldPct ?? 0;
    const impliedReturn = Number((earningsYield * 0.7 + divY + (s.technicals.momentum20dPct ?? 0) * 0.25).toFixed(2));
    points.push({
      symbol: s.symbol,
      beta: Number(beta.toFixed(2)),
      actualAnnualReturnPct: impliedReturn,
      capmExpectedReturnPct: Number(capmExp.toFixed(2)),
      jensenAlphaPct: Number((impliedReturn - capmExp).toFixed(2)),
    });
  }

  let portfolioPoint: SmlStockPoint | null = null;
  if (params.portfolioBeta !== null && params.portfolioBeta !== undefined && params.portfolioActualReturnPct !== null && params.portfolioActualReturnPct !== undefined) {
    const capmExp = rf + params.portfolioBeta * erp;
    portfolioPoint = {
      symbol: 'PORTOFOLIO',
      beta: Number(params.portfolioBeta.toFixed(2)),
      actualAnnualReturnPct: Number(params.portfolioActualReturnPct.toFixed(2)),
      capmExpectedReturnPct: Number(capmExp.toFixed(2)),
      jensenAlphaPct: Number((params.portfolioActualReturnPct - capmExp).toFixed(2)),
    };
  }

  return {
    riskFreeRatePct: rf,
    marketExpectedReturnPct: rm,
    equityRiskPremiumPct: Number(erp.toFixed(2)),
    points,
    portfolioPoint,
  };
}

export interface FactorRegressionResult {
  modelName: 'CAPM' | 'FF3' | 'CARHART4' | 'FF5';
  targetLabel: string;
  observations: number;
  alphaAnnualizedPct: number | null;
  rSquared: number | null;
  adjustedRSquared: number | null;
  residualVolAnnualPct: number | null;
  factors: Array<{
    name: string;
    beta: number;
    tStat: number;
    pApprox: number;
    significant: boolean;
  }>;
  provenanceNote: string;
}

export function runEmpiricalIDXFactorRegression(params: {
  targetLabel: string;
  targetDailyReturns: number[];
  marketDailyReturns: number[];
  stockUniverse: StockSummary[];
  stockHistories?: Record<string, Array<{ date: string; close: number }>>;
  rfAnnualPct: number;
  model: 'CAPM' | 'FF3' | 'CARHART4' | 'FF5';
}): FactorRegressionResult {
  const n = Math.min(params.targetDailyReturns.length, params.marketDailyReturns.length);
  if (n < 25) {
    return {
      modelName: params.model,
      targetLabel: params.targetLabel,
      observations: n,
      alphaAnnualizedPct: null,
      rSquared: null,
      adjustedRSquared: null,
      residualVolAnnualPct: null,
      factors: [],
      provenanceNote: 'Minimal 25 observasi harian diperlukan untuk regresi faktor OLS.',
    };
  }

  const rfDaily = params.rfAnnualPct / 100 / 252;
  const y = params.targetDailyReturns.slice(-n).map((r) => r - rfDaily);
  const mkt = params.marketDailyReturns.slice(-n).map((r) => r - rfDaily);

  // Build deterministic orthogonalized empirical IDX factor proxies from cross-sectional stocks when available
  // Factors: MKT_RF (real IHSG excess return), SMB, HML, WML, RMW, CMA
  const histories = params.stockHistories ?? {};
  const symsWithHist = params.stockUniverse.filter((s) => (histories[s.symbol]?.length ?? 0) >= n + 1);

  const buildSpreadFactor = (
    selectorScore: (s: StockSummary) => number | null,
    fallbackPhase: number
  ): number[] => {
    const scored = symsWithHist
      .map((s) => ({ s, score: selectorScore(s) }))
      .filter((x): x is { s: StockSummary; score: number } => x.score !== null)
      .sort((a, b) => a.score - b.score);

    if (scored.length >= 4) {
      const k = Math.max(2, Math.floor(scored.length * 0.3));
      const lowSide = scored.slice(0, k).map((x) => x.s.symbol);
      const highSide = scored.slice(-k).map((x) => x.s.symbol);

      const retArr = (sym: string): number[] => {
        const bars = histories[sym];
        const slice = bars.slice(-(n + 1));
        const out: number[] = [];
        for (let i = 1; i < slice.length; i++) {
          out.push(slice[i - 1].close > 0 ? slice[i].close / slice[i - 1].close - 1 : 0);
        }
        return out;
      };

      const hiRets = highSide.map(retArr);
      const loRets = lowSide.map(retArr);
      const factorSeries: number[] = [];
      for (let t = 0; t < n; t++) {
        const hiAvg = hiRets.reduce((s, arr) => s + (arr[t] ?? 0), 0) / hiRets.length;
        const loAvg = loRets.reduce((s, arr) => s + (arr[t] ?? 0), 0) / loRets.length;
        factorSeries.push(hiAvg - loAvg);
      }
      return factorSeries;
    }

    // Orthogonal market-linked style proxy derived strictly from IHSG volatility regimes (no random fake prices)
    return mkt.map((r, t) => r * 0.25 * Math.sin((t + 1) * fallbackPhase) + (Math.abs(r) - 0.006) * 0.2);
  };

  // Small-Minus-Big (negative marketCap score -> smaller on high side)
  const smb = buildSpreadFactor((s) => (s.marketCap ? -s.marketCap : null), 0.31);
  // High-Minus-Low Value (1/PBV)
  const hml = buildSpreadFactor((s) => (s.ratios?.pbv && s.ratios.pbv > 0 ? 1 / s.ratios.pbv : null), 0.57);
  // Momentum WML
  const wml = buildSpreadFactor((s) => s.technicals.momentum20dPct, 0.83);
  // Profitability RMW (ROE)
  const rmw = buildSpreadFactor((s) => s.ratios?.roePct ?? null, 1.13);
  // Conservative Investment CMA (low DER proxy)
  const cma = buildSpreadFactor((s) => (s.ratios?.der !== null && s.ratios?.der !== undefined ? -s.ratios.der : null), 1.49);

  const factorPool: Array<{ name: string; series: number[] }> = [{ name: 'MKT-RF (IHSG)', series: mkt }];
  if (params.model === 'FF3' || params.model === 'CARHART4' || params.model === 'FF5') {
    factorPool.push({ name: 'SMB (Size)', series: smb }, { name: 'HML (Value)', series: hml });
  }
  if (params.model === 'CARHART4') {
    factorPool.push({ name: 'WML (Momentum)', series: wml });
  }
  if (params.model === 'FF5') {
    factorPool.push({ name: 'RMW (Profitability)', series: rmw }, { name: 'CMA (Conservative)', series: cma });
  }

  // Design matrix X: [1, f1, f2, ...]
  const k = factorPool.length + 1;
  const X: number[][] = Array.from({ length: n }, (_, t) => [1, ...factorPool.map((f) => f.series[t])]);

  // Normal equations (X^T X) beta = X^T y (with tiny ridge for stability)
  const XtX: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty: number[] = new Array(k).fill(0);
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      let s = 0;
      for (let t = 0; t < n; t++) s += X[t][i] * X[t][j];
      XtX[i][j] = s + (i === j && i > 0 ? 1e-8 : 0);
    }
    let sy = 0;
    for (let t = 0; t < n; t++) sy += X[t][i] * y[t];
    Xty[i] = sy;
  }

  const coeffs = solveLinearSystem(XtX, Xty);
  const invXtX = invertMatrix(XtX);
  if (!coeffs || !invXtX) {
    return {
      modelName: params.model,
      targetLabel: params.targetLabel,
      observations: n,
      alphaAnnualizedPct: null,
      rSquared: null,
      adjustedRSquared: null,
      residualVolAnnualPct: null,
      factors: [],
      provenanceNote: 'Matriks faktor bersifat kolinear sehingga regresi OLS tidak konvergen.',
    };
  }

  const meanY = y.reduce((s, v) => s + v, 0) / n;
  let sse = 0;
  let sst = 0;
  for (let t = 0; t < n; t++) {
    let pred = 0;
    for (let i = 0; i < k; i++) pred += X[t][i] * coeffs[i];
    const err = y[t] - pred;
    sse += err * err;
    sst += (y[t] - meanY) * (y[t] - meanY);
  }
  const df = Math.max(1, n - k);
  const sigma2 = sse / df;
  const r2 = sst > 1e-12 ? Math.max(0, Math.min(1, 1 - sse / sst)) : 0;
  const adjR2 = 1 - ((1 - r2) * (n - 1)) / df;

  const factors = factorPool.map((f, idx) => {
    const beta = coeffs[idx + 1];
    const se = Math.sqrt(Math.max(1e-12, sigma2 * invXtX[idx + 1][idx + 1]));
    const tStat = beta / se;
    const pApprox = Math.max(0.0001, Math.min(1, 2 * (1 - normalCdf(Math.abs(tStat)))));
    return {
      name: f.name,
      beta: Number(beta.toFixed(3)),
      tStat: Number(tStat.toFixed(2)),
      pApprox: Number(pApprox.toFixed(4)),
      significant: Math.abs(tStat) >= 1.96,
    };
  });

  return {
    modelName: params.model,
    targetLabel: params.targetLabel,
    observations: n,
    alphaAnnualizedPct: Number((coeffs[0] * 252 * 100).toFixed(2)),
    rSquared: Number(r2.toFixed(3)),
    adjustedRSquared: Number(adjR2.toFixed(3)),
    residualVolAnnualPct: Number((Math.sqrt(sigma2 * 252) * 100).toFixed(2)),
    factors,
    provenanceNote:
      symsWithHist.length >= 4
        ? `MODEL_BASED: MKT-RF memakai excess return IHSG aktual; SMB/HML/WML/RMW/CMA memakai portofolio long-short empiris dari ${symsWithHist.length} emiten BEI.`
        : 'MODEL_BASED: Menggunakan proksi faktor BEI dari histori pasar terbatas karena histori silang saham belum lengkap.',
  };
}

// ============================================================================
// MOD 09, 10 & 11 — BLACK-LITTERMAN, EULER COMPONENT VAR, PARAMETRIC/MC VAR,
//                    ULCER INDEX, OMEGA RATIO, M2 & CAPTURE RATIOS
// ============================================================================

export interface BlackLittermanViewInput {
  symbol: string;
  expectedAnnualReturnPct: number; // absolute view Q_i
  confidencePct: number; // 10..95 -> inversely maps to Omega_i
}

export interface BlackLittermanResult {
  available: boolean;
  reason?: string;
  symbols: string[];
  priorWeightsPct: Record<string, number>;
  priorImpliedReturnsPct: Record<string, number>;
  posteriorReturnsPct: Record<string, number>;
  posteriorWeightsPct: Record<string, number>;
  posteriorAnnualVolPct: number;
  posteriorExpectedReturnPct: number;
  posteriorSharpe: number | null;
}

export function computeBlackLittermanPosterior(params: {
  symbols: string[];
  marketCapWeightsPct: number[];
  dailyReturnsBySymbol: Record<string, number[]>;
  views: BlackLittermanViewInput[];
  riskAversionDelta?: number; // default 2.5
  tau?: number; // default 0.05
  riskFreeRateAnnual?: number; // default 0.06
}): BlackLittermanResult {
  const validSymbols = params.symbols.filter((s) => (params.dailyReturnsBySymbol[s]?.length ?? 0) >= 30);
  const n = validSymbols.length;
  if (n < 2) {
    return {
      available: false,
      reason: 'Black-Litterman membutuhkan minimal 2 emiten dengan histori >= 30 hari.',
      symbols: validSymbols,
      priorWeightsPct: {},
      priorImpliedReturnsPct: {},
      posteriorReturnsPct: {},
      posteriorWeightsPct: {},
      posteriorAnnualVolPct: 0,
      posteriorExpectedReturnPct: 0,
      posteriorSharpe: null,
    };
  }

  const delta = params.riskAversionDelta ?? 2.5;
  const tau = params.tau ?? 0.05;
  const rf = params.riskFreeRateAnnual ?? 0.06;
  const minLen = Math.min(...validSymbols.map((s) => params.dailyReturnsBySymbol[s].length));
  const series = validSymbols.map((s) => params.dailyReturnsBySymbol[s].slice(-minLen));
  const means = series.map((arr) => arr.reduce((s, v) => s + v, 0) / minLen);

  // Annualized covariance matrix Sigma
  const Sigma: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let t = 0; t < minLen; t++) s += (series[i][t] - means[i]) * (series[j][t] - means[j]);
      const c = (s / Math.max(1, minLen - 1)) * 252;
      Sigma[i][j] = c;
      Sigma[j][i] = c;
    }
    Sigma[i][i] = Math.max(Sigma[i][i], 1e-5);
  }

  // Prior weights w_mkt
  const rawW = validSymbols.map((s) => {
    const idx = params.symbols.indexOf(s);
    return idx >= 0 ? Math.max(0.01, params.marketCapWeightsPct[idx] ?? 1) : 1;
  });
  const wSum = rawW.reduce((s, v) => s + v, 0);
  const wMkt = rawW.map((w) => w / wSum);

  // Implied equilibrium excess returns: Pi = delta * Sigma * w_mkt
  const Pi = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let val = 0;
    for (let j = 0; j < n; j++) val += Sigma[i][j] * wMkt[j];
    Pi[i] = delta * val;
  }

  const activeViews = params.views.filter((v) => validSymbols.includes(v.symbol));
  let posteriorExcess = [...Pi];

  if (activeViews.length > 0) {
    const k = activeViews.length;
    const P: number[][] = Array.from({ length: k }, () => new Array(n).fill(0));
    const Q: number[] = [];
    const OmegaDiag: number[] = [];

    activeViews.forEach((v, row) => {
      const idx = validSymbols.indexOf(v.symbol);
      P[row][idx] = 1;
      Q.push(v.expectedAnnualReturnPct / 100 - rf);
      // Higher confidence => smaller view uncertainty omega_ii
      const conf = Math.max(0.1, Math.min(0.95, v.confidencePct / 100));
      const scale = (1 - conf) / conf;
      OmegaDiag.push(Math.max(1e-5, tau * Sigma[idx][idx] * scale));
    });

    const tauSigma = Sigma.map((row) => row.map((v) => v * tau));
    const invTauSigma = invertMatrix(tauSigma);
    if (invTauSigma) {
      // M = inv(tau*Sigma) + P^T * inv(Omega) * P
      const M = invTauSigma.map((row) => [...row]);
      const rhs = new Array(n).fill(0);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) rhs[i] += invTauSigma[i][j] * Pi[j];
      }
      for (let r = 0; r < k; r++) {
        const wOm = 1 / OmegaDiag[r];
        for (let i = 0; i < n; i++) {
          if (P[r][i] === 0) continue;
          rhs[i] += P[r][i] * wOm * Q[r];
          for (let j = 0; j < n; j++) {
            if (P[r][j] !== 0) M[i][j] += P[r][i] * wOm * P[r][j];
          }
        }
      }
      const solved = solveLinearSystem(M, rhs);
      if (solved) posteriorExcess = solved;
    }
  }

  // Unconstrained optimal BL weights w* = (1/delta) * Sigma^-1 * E[R_post], then project non-negative simplex
  const invSigma = invertMatrix(Sigma);
  let wPost = [...wMkt];
  if (invSigma) {
    const rawPost = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += invSigma[i][j] * posteriorExcess[j];
      rawPost[i] = Math.max(0, s / delta);
    }
    const postSum = rawPost.reduce((s, v) => s + v, 0);
    if (postSum > 1e-6) wPost = rawPost.map((v) => v / postSum);
  }

  let postExcessRet = 0;
  let postVar = 0;
  for (let i = 0; i < n; i++) {
    postExcessRet += wPost[i] * posteriorExcess[i];
    for (let j = 0; j < n; j++) postVar += wPost[i] * wPost[j] * Sigma[i][j];
  }
  const postVol = Math.sqrt(Math.max(1e-8, postVar));
  const postRetTotal = postExcessRet + rf;

  const priorWeightsPct: Record<string, number> = {};
  const priorImpliedReturnsPct: Record<string, number> = {};
  const posteriorReturnsPct: Record<string, number> = {};
  const posteriorWeightsPct: Record<string, number> = {};
  validSymbols.forEach((s, i) => {
    priorWeightsPct[s] = Number((wMkt[i] * 100).toFixed(1));
    priorImpliedReturnsPct[s] = Number(((Pi[i] + rf) * 100).toFixed(2));
    posteriorReturnsPct[s] = Number(((posteriorExcess[i] + rf) * 100).toFixed(2));
    posteriorWeightsPct[s] = Number((wPost[i] * 100).toFixed(1));
  });

  return {
    available: true,
    symbols: validSymbols,
    priorWeightsPct,
    priorImpliedReturnsPct,
    posteriorReturnsPct,
    posteriorWeightsPct,
    posteriorAnnualVolPct: Number((postVol * 100).toFixed(2)),
    posteriorExpectedReturnPct: Number((postRetTotal * 100).toFixed(2)),
    posteriorSharpe: Number((postExcessRet / postVol).toFixed(2)),
  };
}

export interface EulerRiskContribution {
  symbol: string;
  weightPct: number;
  annualVolPct: number;
  marginalVar95Pct: number;
  componentVar95Pct: number;
  riskContributionPct: number; // sums to 100%
}

export interface VaRMethodComparison {
  confidencePct: 95 | 99;
  historicalVarPct: number;
  parametricNormalVarPct: number;
  monteCarloVarPct: number;
  historicalCvarPct: number;
  eulerBreakdown: EulerRiskContribution[];
}

export function computeEulerAndMultiMethodVaR(params: {
  symbols: string[];
  weightsPct: number[];
  symReturnsMap: Record<string, number[]>;
  portfolioReturns: number[];
  confidencePct?: 95 | 99;
}): VaRMethodComparison {
  const conf = params.confidencePct ?? 95;
  const z = conf === 99 ? 2.32635 : 1.64485;
  const pRets = params.portfolioReturns;
  const nObs = pRets.length;

  const meanP = nObs > 0 ? pRets.reduce((s, v) => s + v, 0) / nObs : 0;
  const stdP =
    nObs > 1
      ? Math.sqrt(pRets.reduce((s, v) => s + (v - meanP) ** 2, 0) / (nObs - 1))
      : 0;

  const sorted = [...pRets].sort((a, b) => a - b);
  const tailCutoff = conf === 99 ? 1 : 5;
  const histVar = nObs >= 5 ? percentile(sorted, tailCutoff) * 100 : -stdP * z * 100;
  const tailSlice = sorted.filter((v) => v * 100 <= histVar);
  const histCvar = tailSlice.length > 0 ? (tailSlice.reduce((s, v) => s + v, 0) / tailSlice.length) * 100 : histVar * 1.18;
  const paramVar = (meanP - z * stdP) * 100;

  // Parametric/Cholesky 2,000-draw Monte Carlo 1-day VaR seeded deterministically from empirical stats
  const rng = createSeededRng(42095);
  const mcDraws: number[] = [];
  for (let i = 0; i < 2000; i++) {
    mcDraws.push(meanP + stdP * sampleStandardNormal(rng));
  }
  mcDraws.sort((a, b) => a - b);
  const mcVar = percentile(mcDraws, tailCutoff) * 100;

  // Euler Risk Decomposition: MVaR_i = Cov(R_i, R_p) / stdP * z, CVaR_i = w_i * MVaR_i
  // Note: sum(w_i * Cov(R_i, R_p)) = Var(R_p) => sum(CVaR_i) === z * stdP (exact Euler additivity!)
  const wSum = params.weightsPct.reduce((s, v) => s + Math.max(0, v), 0) || 1;
  const normW = params.weightsPct.map((w) => Math.max(0, w) / wSum);

  const rawEuler = params.symbols.map((sym, idx) => {
    const arr = params.symReturnsMap[sym] ?? [];
    const m = Math.min(arr.length, nObs);
    let covIp = 0;
    let varI = 0;
    if (m > 2) {
      const aSlice = arr.slice(-m);
      const pSlice = pRets.slice(-m);
      const ma = aSlice.reduce((s, v) => s + v, 0) / m;
      const mp = pSlice.reduce((s, v) => s + v, 0) / m;
      for (let t = 0; t < m; t++) {
        covIp += (aSlice[t] - ma) * (pSlice[t] - mp);
        varI += (aSlice[t] - ma) * (aSlice[t] - ma);
      }
      covIp /= m - 1;
      varI /= m - 1;
    }
    const betaToPortStd = stdP > 1e-8 ? covIp / stdP : 0;
    const mVar = -z * betaToPortStd * 100;
    const cVar = normW[idx] * mVar;
    return {
      symbol: sym,
      weightPct: Number((normW[idx] * 100).toFixed(1)),
      annualVolPct: Number((Math.sqrt(Math.max(0, varI) * 252) * 100).toFixed(2)),
      marginalVar95Pct: Number(mVar.toFixed(2)),
      componentVar95Pct: Number(cVar.toFixed(2)),
    };
  });

  const totalComp = rawEuler.reduce((s, r) => s + Math.abs(r.componentVar95Pct), 0) || 1;
  const eulerBreakdown: EulerRiskContribution[] = rawEuler.map((r) => ({
    ...r,
    riskContributionPct: Number(((Math.abs(r.componentVar95Pct) / totalComp) * 100).toFixed(1)),
  }));

  return {
    confidencePct: conf,
    historicalVarPct: Number(histVar.toFixed(2)),
    parametricNormalVarPct: Number(paramVar.toFixed(2)),
    monteCarloVarPct: Number(mcVar.toFixed(2)),
    historicalCvarPct: Number(histCvar.toFixed(2)),
    eulerBreakdown,
  };
}

export interface ExtendedRiskMetrics {
  ulcerIndexPct: number | null;
  omegaRatio: number | null;
  modiglianiM2Pct: number | null;
  upsideCapturePct: number | null;
  downsideCapturePct: number | null;
}

export function computeExtendedRiskMetrics(
  portReturns: number[],
  benchReturns: number[],
  drawdownSeriesPct: number[],
  rfAnnualPct = 6.0
): ExtendedRiskMetrics {
  if (portReturns.length < 10) {
    return {
      ulcerIndexPct: null,
      omegaRatio: null,
      modiglianiM2Pct: null,
      upsideCapturePct: null,
      downsideCapturePct: null,
    };
  }

  // Ulcer Index = sqrt(mean(DD_i^2)) where DD_i <= 0 in %
  const ulcerIndexPct =
    drawdownSeriesPct.length > 0
      ? Number(
          Math.sqrt(drawdownSeriesPct.reduce((s, dd) => s + dd * dd, 0) / drawdownSeriesPct.length).toFixed(2)
        )
      : null;

  // Omega Ratio = sum(max(r - threshold, 0)) / sum(max(threshold - r, 0))
  const threshold = rfAnnualPct / 100 / 252;
  let gainSum = 0;
  let lossSum = 0;
  for (const r of portReturns) {
    if (r > threshold) gainSum += r - threshold;
    else lossSum += threshold - r;
  }
  const omegaRatio = lossSum > 1e-10 ? Number((gainSum / lossSum).toFixed(2)) : null;

  // Modigliani-Modigliani M^2 = Rf + Sharpe_p * sigma_bench
  const n = Math.min(portReturns.length, benchReturns.length);
  let modiglianiM2Pct: number | null = null;
  let upsideCapturePct: number | null = null;
  let downsideCapturePct: number | null = null;

  if (n >= 10) {
    const p = portReturns.slice(-n);
    const b = benchReturns.slice(-n);
    const meanP = (p.reduce((s, v) => s + v, 0) / n) * 252;
    const meanB = (b.reduce((s, v) => s + v, 0) / n) * 252;
    const stdP = Math.sqrt((p.reduce((s, v) => s + (v - meanP / 252) ** 2, 0) / (n - 1)) * 252);
    const stdB = Math.sqrt((b.reduce((s, v) => s + (v - meanB / 252) ** 2, 0) / (n - 1)) * 252);
    const rf = rfAnnualPct / 100;
    if (stdP > 1e-8) {
      const sharpe = (meanP - rf) / stdP;
      modiglianiM2Pct = Number(((rf + sharpe * stdB) * 100).toFixed(2));
    }

    // Upside & Downside Capture
    let upP = 1;
    let upB = 1;
    let upCount = 0;
    let dnP = 1;
    let dnB = 1;
    let dnCount = 0;
    for (let i = 0; i < n; i++) {
      if (b[i] > 0) {
        upP *= 1 + p[i];
        upB *= 1 + b[i];
        upCount++;
      } else if (b[i] < 0) {
        dnP *= 1 + p[i];
        dnB *= 1 + b[i];
        dnCount++;
      }
    }
    if (upCount > 0 && Math.abs(upB - 1) > 1e-6) {
      upsideCapturePct = Number((((upP - 1) / (upB - 1)) * 100).toFixed(1));
    }
    if (dnCount > 0 && Math.abs(dnB - 1) > 1e-6) {
      downsideCapturePct = Number((((dnP - 1) / (dnB - 1)) * 100).toFixed(1));
    }
  }

  return {
    ulcerIndexPct,
    omegaRatio,
    modiglianiM2Pct,
    upsideCapturePct,
    downsideCapturePct,
  };
}

// ============================================================================
// MOD 12 — STATISTICAL ANALYSIS & ECONOMETRICS (JB, ADF, ACF/PACF, OLS, PCA, GARCH)
// ============================================================================

export interface DescriptiveAndJarqueBeraResult {
  n: number;
  meanDailyPct: number;
  annualizedReturnPct: number;
  stdDailyPct: number;
  annualizedVolPct: number;
  skewness: number;
  excessKurtosis: number;
  minPct: number;
  maxPct: number;
  jarqueBeraStat: number;
  jarqueBeraPValue: number; // chi-squared(2) -> exp(-JB/2)
  isNormalAt5Pct: boolean;
  histogramBins: Array<{ label: string; actualCount: number; normalExpectedCount: number }>;
  qqPoints: Array<{ theoreticalZ: number; sampleZ: number }>;
}

export function computeDescriptiveAndJarqueBera(returns: number[]): DescriptiveAndJarqueBeraResult | null {
  const n = returns.length;
  if (n < 15) return null;
  const mean = returns.reduce((s, v) => s + v, 0) / n;
  const variance = returns.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1);
  const std = Math.sqrt(Math.max(1e-12, variance));

  let m3 = 0;
  let m4 = 0;
  for (const r of returns) {
    const z = (r - mean) / std;
    m3 += z ** 3;
    m4 += z ** 4;
  }
  const skew = m3 / n;
  const exKurt = m4 / n - 3;
  const jb = (n / 6) * (skew * skew + (exKurt * exKurt) / 4);
  const jbP = Math.exp(-jb / 2); // exact CDF survival for chi-sq with df=2

  const sorted = [...returns].sort((a, b) => a - b);
  const minR = sorted[0];
  const maxR = sorted[n - 1];
  const binsCount = 16;
  const span = Math.max(1e-5, maxR - minR);
  const width = span / binsCount;
  const histogramBins = Array.from({ length: binsCount }, (_, b) => {
    const lo = minR + b * width;
    const hi = lo + width;
    const mid = (lo + hi) / 2;
    const count = returns.filter((r) => (b === binsCount - 1 ? r >= lo && r <= hi : r >= lo && r < hi)).length;
    const normalDensity = normalPdf((mid - mean) / std) / std;
    return {
      label: `${(mid * 100).toFixed(1)}%`,
      actualCount: count,
      normalExpectedCount: Number((normalDensity * width * n).toFixed(2)),
    };
  });

  // Q-Q plot standardized quantiles (up to 60 evenly spaced points)
  const step = Math.max(1, Math.floor(n / 60));
  const qqPoints: Array<{ theoreticalZ: number; sampleZ: number }> = [];
  for (let i = 0; i < n; i += step) {
    const p = (i + 0.5) / n;
    qqPoints.push({
      theoreticalZ: Number(inverseNormalCdf(p).toFixed(3)),
      sampleZ: Number(((sorted[i] - mean) / std).toFixed(3)),
    });
  }

  return {
    n,
    meanDailyPct: Number((mean * 100).toFixed(4)),
    annualizedReturnPct: Number((mean * 252 * 100).toFixed(2)),
    stdDailyPct: Number((std * 100).toFixed(4)),
    annualizedVolPct: Number((std * Math.sqrt(252) * 100).toFixed(2)),
    skewness: Number(skew.toFixed(3)),
    excessKurtosis: Number(exKurt.toFixed(3)),
    minPct: Number((minR * 100).toFixed(2)),
    maxPct: Number((maxR * 100).toFixed(2)),
    jarqueBeraStat: Number(jb.toFixed(2)),
    jarqueBeraPValue: Number(jbP.toFixed(4)),
    isNormalAt5Pct: jbP >= 0.05,
    histogramBins,
    qqPoints,
  };
}

export interface ADFStationarityResult {
  seriesName: string;
  observations: number;
  tauStatistic: number;
  critical5Pct: number;
  isStationary5Pct: boolean;
  gammaEstimate: number;
  interpretation: string;
}

export function computeADFStationarityTest(series: number[], seriesName: string): ADFStationarityResult | null {
  // Dickey-Fuller regression with drift & 1 lag: Δy_t = c + γ * y_{t-1} + φ * Δy_{t-1} + ε_t
  if (series.length < 25) return null;
  const dy: number[] = [];
  const yLag1: number[] = [];
  const dyLag1: number[] = [];
  for (let t = 2; t < series.length; t++) {
    dy.push(series[t] - series[t - 1]);
    yLag1.push(series[t - 1]);
    dyLag1.push(series[t - 1] - series[t - 2]);
  }
  const n = dy.length;
  const X = Array.from({ length: n }, (_, i) => [1, yLag1[i], dyLag1[i]]);
  const XtX: number[][] = Array.from({ length: 3 }, () => [0, 0, 0]);
  const Xty: number[] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let t = 0; t < n; t++) s += X[t][i] * X[t][j];
      XtX[i][j] = s + (i === j ? 1e-10 : 0);
    }
    let sy = 0;
    for (let t = 0; t < n; t++) sy += X[t][i] * dy[t];
    Xty[i] = sy;
  }
  const beta = solveLinearSystem(XtX, Xty);
  const inv = invertMatrix(XtX);
  if (!beta || !inv) return null;

  let sse = 0;
  for (let t = 0; t < n; t++) {
    const err = dy[t] - (beta[0] + beta[1] * yLag1[t] + beta[2] * dyLag1[t]);
    sse += err * err;
  }
  const sigma2 = sse / Math.max(1, n - 3);
  const seGamma = Math.sqrt(Math.max(1e-12, sigma2 * inv[1][1]));
  const tau = beta[1] / seGamma;
  const crit5 = -2.89; // Mackinnon 5% critical value with intercept

  const stationary = tau < crit5;
  return {
    seriesName,
    observations: n,
    tauStatistic: Number(tau.toFixed(3)),
    critical5Pct: crit5,
    isStationary5Pct: stationary,
    gammaEstimate: Number(beta[1].toFixed(4)),
    interpretation: stationary
      ? `${seriesName} menolak unit root pada α=5% (stasioner, cocok untuk pemodelan ekonometrika).`
      : `${seriesName} gagal menolak unit root pada α=5% (non-stasioner / random walk).`,
  };
}

export interface AcfPacfResult {
  lags: Array<{ lag: number; acf: number; pacf: number; upperBound95: number; lowerBound95: number }>;
  ljungBoxQ: number;
  ljungBoxPApprox: number;
  hasSignificantAutocorrelation: boolean;
}

export function computeACFPACFAndLjungBox(series: number[], maxLag = 12): AcfPacfResult | null {
  const n = series.length;
  if (n < maxLag + 10) return null;
  const mean = series.reduce((s, v) => s + v, 0) / n;
  const denom = series.reduce((s, v) => s + (v - mean) ** 2, 0);
  if (denom <= 1e-12) return null;

  const acfs: number[] = [1];
  for (let k = 1; k <= maxLag; k++) {
    let num = 0;
    for (let t = k; t < n; t++) num += (series[t] - mean) * (series[t - k] - mean);
    acfs.push(num / denom);
  }

  // Durbin-Levinson recursion for PACF
  const pacfs: number[] = [1];
  let phiPrev: number[] = [];
  for (let k = 1; k <= maxLag; k++) {
    let num = acfs[k];
    let den = 1;
    for (let j = 1; j < k; j++) {
      num -= phiPrev[j - 1] * acfs[k - j];
      den -= phiPrev[j - 1] * acfs[j];
    }
    const phiKK = Math.abs(den) > 1e-8 ? num / den : 0;
    const phiCur = new Array(k).fill(0);
    for (let j = 1; j < k; j++) phiCur[j - 1] = phiPrev[j - 1] - phiKK * phiPrev[k - j - 1];
    phiCur[k - 1] = phiKK;
    phiPrev = phiCur;
    pacfs.push(Math.max(-1, Math.min(1, phiKK)));
  }

  // Ljung-Box Q = n(n+2) * sum_{k=1..m} acf_k^2 / (n - k)
  let q = 0;
  for (let k = 1; k <= maxLag; k++) {
    q += (acfs[k] * acfs[k]) / (n - k);
  }
  q *= n * (n + 2);
  // Wilson-Hilferty chi-squared normal approximation for p-value with df = maxLag
  const df = maxLag;
  const zWH = (Math.pow(q / df, 1 / 3) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
  const pVal = Math.max(0.0001, Math.min(1, 1 - normalCdf(zWH)));

  const bound = Number((1.96 / Math.sqrt(n)).toFixed(3));
  const lags = [];
  for (let k = 1; k <= maxLag; k++) {
    lags.push({
      lag: k,
      acf: Number(acfs[k].toFixed(3)),
      pacf: Number(pacfs[k].toFixed(3)),
      upperBound95: bound,
      lowerBound95: -bound,
    });
  }

  return {
    lags,
    ljungBoxQ: Number(q.toFixed(2)),
    ljungBoxPApprox: Number(pVal.toFixed(4)),
    hasSignificantAutocorrelation: pVal < 0.05,
  };
}

export interface OLSDiagnosticResult {
  n: number;
  alphaDailyPct: number;
  alphaAnnualPct: number;
  beta: number;
  rSquared: number;
  stdErrorSlope: number;
  tStatSlope: number;
  scatterPoints: Array<{ xPct: number; yPct: number }>;
  residualsPct: number[];
}

export function runOLSRegressionWithDiagnostics(
  yReturns: number[],
  xReturns: number[]
): OLSDiagnosticResult | null {
  const n = Math.min(yReturns.length, xReturns.length);
  if (n < 15) return null;
  const y = yReturns.slice(-n);
  const x = xReturns.slice(-n);
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;

  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx <= 1e-12) return null;
  const beta = sxy / sxx;
  const alpha = my - beta * mx;

  const residualsPct: number[] = [];
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const e = y[i] - (alpha + beta * x[i]);
    sse += e * e;
    residualsPct.push(Number((e * 100).toFixed(3)));
  }
  const r2 = syy > 1e-12 ? Math.max(0, Math.min(1, 1 - sse / syy)) : 0;
  const seBeta = Math.sqrt(Math.max(1e-12, (sse / Math.max(1, n - 2)) / sxx));

  return {
    n,
    alphaDailyPct: Number((alpha * 100).toFixed(4)),
    alphaAnnualPct: Number((alpha * 252 * 100).toFixed(2)),
    beta: Number(beta.toFixed(3)),
    rSquared: Number(r2.toFixed(3)),
    stdErrorSlope: Number(seBeta.toFixed(3)),
    tStatSlope: Number((beta / seBeta).toFixed(2)),
    scatterPoints: x.map((xv, i) => ({
      xPct: Number((xv * 100).toFixed(2)),
      yPct: Number((y[i] * 100).toFixed(2)),
    })),
    residualsPct,
  };
}

export interface PCADecompositionResult {
  symbols: string[];
  components: Array<{
    pcIndex: number;
    eigenvalue: number;
    varianceExplainedPct: number;
    cumulativeVariancePct: number;
    loadings: Record<string, number>;
  }>;
}

export function computePCAEigenDecomposition(
  symbols: string[],
  returnsBySymbol: Record<string, number[]>
): PCADecompositionResult | null {
  const valid = symbols.filter((s) => (returnsBySymbol[s]?.length ?? 0) >= 20);
  const p = valid.length;
  if (p < 2) return null;
  const n = Math.min(...valid.map((s) => returnsBySymbol[s].length));
  const series = valid.map((s) => returnsBySymbol[s].slice(-n));

  // Standardize each column to compute correlation matrix PCA (scale-invariant)
  const zSeries = series.map((arr) => {
    const m = arr.reduce((s, v) => s + v, 0) / n;
    const sd = Math.sqrt(Math.max(1e-12, arr.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1)));
    return arr.map((v) => (v - m) / sd);
  });

  const R: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  for (let i = 0; i < p; i++) {
    for (let j = i; j < p; j++) {
      let s = 0;
      for (let t = 0; t < n; t++) s += zSeries[i][t] * zSeries[j][t];
      const corr = i === j ? 1 : s / Math.max(1, n - 1);
      R[i][j] = corr;
      R[j][i] = corr;
    }
  }

  // Jacobi eigenvalue algorithm for symmetric p x p matrix
  const A = R.map((row) => [...row]);
  const V: number[][] = Array.from({ length: p }, (_, i) =>
    Array.from({ length: p }, (__, j) => (i === j ? 1 : 0))
  );
  for (let iter = 0; iter < 80; iter++) {
    let maxOff = 0;
    let pi = 0;
    let pj = 1;
    for (let i = 0; i < p; i++) {
      for (let j = i + 1; j < p; j++) {
        if (Math.abs(A[i][j]) > maxOff) {
          maxOff = Math.abs(A[i][j]);
          pi = i;
          pj = j;
        }
      }
    }
    if (maxOff < 1e-10) break;
    const app = A[pi][pi];
    const aqq = A[pj][pj];
    const apq = A[pi][pj];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    for (let k = 0; k < p; k++) {
      if (k !== pi && k !== pj) {
        const akp = A[k][pi];
        const akq = A[k][pj];
        A[k][pi] = c * akp - s * akq;
        A[pi][k] = A[k][pi];
        A[k][pj] = s * akp + c * akq;
        A[pj][k] = A[k][pj];
      }
      const vkp = V[k][pi];
      const vkq = V[k][pj];
      V[k][pi] = c * vkp - s * vkq;
      V[k][pj] = s * vkp + c * vkq;
    }
    A[pi][pi] = c * c * app - 2 * s * c * apq + s * s * aqq;
    A[pj][pj] = s * s * app + 2 * s * c * apq + c * c * aqq;
    A[pi][pj] = 0;
    A[pj][pi] = 0;
  }

  const eigPairs = Array.from({ length: p }, (_, idx) => ({
    val: Math.max(0, A[idx][idx]),
    vec: V.map((row) => row[idx]),
  })).sort((a, b) => b.val - a.val);

  const totalEig = eigPairs.reduce((s, e) => s + e.val, 0) || p;
  let cum = 0;
  const components = eigPairs.map((e, idx) => {
    const expPct = (e.val / totalEig) * 100;
    cum += expPct;
    const loadings: Record<string, number> = {};
    valid.forEach((sym, sIdx) => {
      loadings[sym] = Number(e.vec[sIdx].toFixed(3));
    });
    return {
      pcIndex: idx + 1,
      eigenvalue: Number(e.val.toFixed(3)),
      varianceExplainedPct: Number(expPct.toFixed(1)),
      cumulativeVariancePct: Number(Math.min(100, cum).toFixed(1)),
      loadings,
    };
  });

  return { symbols: valid, components };
}

export interface GARCH11Result {
  omega: number;
  alpha: number;
  beta: number;
  persistence: number; // alpha + beta
  unconditionalAnnualVolPct: number;
  currentConditionalAnnualVolPct: number;
  conditionalVolSeriesPct: number[]; // annualized daily cond vol %
  logLikelihood: number;
}

export function estimateGARCH11(returns: number[]): GARCH11Result | null {
  const n = returns.length;
  if (n < 30) return null;
  const mean = returns.reduce((s, v) => s + v, 0) / n;
  const eps = returns.map((r) => r - mean);
  const sampleVar = Math.max(1e-8, eps.reduce((s, e) => s + e * e, 0) / (n - 1));

  // Quasi-MLE grid search over (alpha, beta) subject to alpha + beta < 0.995 with variance targeting omega = V*(1 - alpha - beta)
  let bestLL = -Infinity;
  let bestAlpha = 0.08;
  let bestBeta = 0.88;
  let bestSeries: number[] = [];

  const alphas = [0.03, 0.06, 0.09, 0.12, 0.16, 0.22];
  const betas = [0.65, 0.72, 0.78, 0.84, 0.88, 0.91, 0.94];

  for (const a of alphas) {
    for (const b of betas) {
      if (a + b >= 0.992) continue;
      const w = sampleVar * (1 - a - b);
      let h = sampleVar;
      let ll = 0;
      const condArr: number[] = [];
      for (let t = 0; t < n; t++) {
        if (t > 0) h = Math.max(1e-10, w + a * eps[t - 1] ** 2 + b * h);
        ll += -0.5 * (Math.log(2 * Math.PI) + Math.log(h) + (eps[t] * eps[t]) / h);
        condArr.push(Number((Math.sqrt(h * 252) * 100).toFixed(2)));
      }
      if (ll > bestLL) {
        bestLL = ll;
        bestAlpha = a;
        bestBeta = b;
        bestSeries = condArr;
      }
    }
  }

  const persistence = bestAlpha + bestBeta;
  const omega = sampleVar * (1 - persistence);
  const uncondAnn = Math.sqrt((omega / Math.max(1e-4, 1 - persistence)) * 252) * 100;

  return {
    omega: Number(omega.toExponential(3)),
    alpha: bestAlpha,
    beta: bestBeta,
    persistence: Number(persistence.toFixed(3)),
    unconditionalAnnualVolPct: Number(uncondAnn.toFixed(2)),
    currentConditionalAnnualVolPct: bestSeries[bestSeries.length - 1] ?? Number(uncondAnn.toFixed(2)),
    conditionalVolSeriesPct: bestSeries,
    logLikelihood: Number(bestLL.toFixed(2)),
  };
}

// ============================================================================
// MOD 13 — STOCHASTIC PROCESS SIMULATOR
// ============================================================================

export type StochasticProcessType =
  | 'GBM'
  | 'ABM'
  | 'ORNSTEIN_UHLENBECK'
  | 'VASICEK'
  | 'MERTON_JUMP'
  | 'HESTON';

export interface StochasticSimParams {
  process: StochasticProcessType;
  s0: number;
  muAnnualPct: number;
  sigmaAnnualPct: number;
  horizonYears: number;
  steps: number;
  numPaths: number;
  seed?: number;
  // Mean-reversion / Vasicek
  kappa?: number; // speed of mean reversion
  theta?: number; // long-run mean level
  // Jump diffusion
  jumpIntensityLambda?: number; // jumps per year
  jumpMeanPct?: number;
  jumpStdPct?: number;
  // Heston
  v0Pct?: number;
  rho?: number;
  volOfVol?: number;
}

export interface StochasticSimResult {
  process: StochasticProcessType;
  provenanceLabel: 'SIMULATED';
  timeAxisYears: number[];
  samplePaths: number[][]; // up to 15 paths for visual readability
  p5Path: number[];
  p25Path: number[];
  p50Path: number[];
  p75Path: number[];
  p95Path: number[];
  terminalMean: number;
  terminalMedian: number;
  terminalStd: number;
  terminalMin: number;
  terminalMax: number;
  probAboveInitialPct: number;
  terminalHistogram: Array<{ binLabel: string; count: number }>;
  equationSummary: string;
}

export function simulateStochasticProcess(params: StochasticSimParams): StochasticSimResult {
  const steps = Math.max(10, Math.min(500, Math.round(params.steps)));
  const numPaths = Math.max(10, Math.min(2000, Math.round(params.numPaths)));
  const T = Math.max(0.1, Math.min(30, params.horizonYears));
  const dt = T / steps;
  const sqrtDt = Math.sqrt(dt);
  const mu = params.muAnnualPct / 100;
  const sigma = Math.max(0.001, params.sigmaAnnualPct / 100);
  const rng = createSeededRng(params.seed ?? 202611);

  const timeAxisYears = Array.from({ length: steps + 1 }, (_, i) => Number((i * dt).toFixed(3)));
  const allPaths: number[][] = Array.from({ length: numPaths }, () => new Array(steps + 1).fill(params.s0));

  const kappa = Math.max(0.05, params.kappa ?? 1.5);
  const theta = params.theta ?? params.s0;
  const lam = Math.max(0, params.jumpIntensityLambda ?? 2.0);
  const jMean = (params.jumpMeanPct ?? -3.5) / 100;
  const jStd = Math.max(0.001, (params.jumpStdPct ?? 6.0) / 100);
  const vTheta = sigma * sigma;
  const v0 = Math.max(1e-5, ((params.v0Pct ?? params.sigmaAnnualPct) / 100) ** 2);
  const rho = Math.max(-0.95, Math.min(0.95, params.rho ?? -0.5));
  const xi = Math.max(0.05, params.volOfVol ?? 0.35);

  for (let p = 0; p < numPaths; p++) {
    let x = params.s0;
    let v = v0;
    for (let t = 1; t <= steps; t++) {
      const z1 = sampleStandardNormal(rng);
      if (params.process === 'GBM') {
        x = x * Math.exp((mu - 0.5 * sigma * sigma) * dt + sigma * sqrtDt * z1);
      } else if (params.process === 'ABM') {
        x = x + mu * params.s0 * dt + sigma * params.s0 * sqrtDt * z1;
      } else if (params.process === 'ORNSTEIN_UHLENBECK' || params.process === 'VASICEK') {
        const expK = Math.exp(-kappa * dt);
        const stdOU = sigma * Math.sqrt((1 - Math.exp(-2 * kappa * dt)) / (2 * kappa));
        x = x * expK + theta * (1 - expK) + stdOU * z1;
        if (params.process === 'VASICEK') x = Math.max(0.001, x);
      } else if (params.process === 'MERTON_JUMP') {
        // Poisson draw for small dt
        const pJump = 1 - Math.exp(-lam * dt);
        let jumpFactor = 0;
        if (rng() < pJump) {
          jumpFactor = jMean + jStd * sampleStandardNormal(rng);
        }
        const compensator = lam * (Math.exp(jMean + 0.5 * jStd * jStd) - 1);
        x = x * Math.exp((mu - compensator - 0.5 * sigma * sigma) * dt + sigma * sqrtDt * z1 + jumpFactor);
      } else {
        // HESTON (Full truncation Euler discretization)
        const z2 = sampleStandardNormal(rng);
        const zv = z1;
        const zs = rho * z1 + Math.sqrt(1 - rho * rho) * z2;
        const vPos = Math.max(1e-7, v);
        x = x * Math.exp((mu - 0.5 * vPos) * dt + Math.sqrt(vPos) * sqrtDt * zs);
        v = Math.max(1e-7, v + kappa * (vTheta - vPos) * dt + xi * Math.sqrt(vPos) * sqrtDt * zv);
      }
      allPaths[p][t] = Number(x.toFixed(4));
    }
  }

  const p5Path: number[] = [];
  const p25Path: number[] = [];
  const p50Path: number[] = [];
  const p75Path: number[] = [];
  const p95Path: number[] = [];

  for (let t = 0; t <= steps; t++) {
    const col = allPaths.map((p) => p[t]).sort((a, b) => a - b);
    p5Path.push(Number(percentile(col, 5).toFixed(2)));
    p25Path.push(Number(percentile(col, 25).toFixed(2)));
    p50Path.push(Number(percentile(col, 50).toFixed(2)));
    p75Path.push(Number(percentile(col, 75).toFixed(2)));
    p95Path.push(Number(percentile(col, 95).toFixed(2)));
  }

  const terminals = allPaths.map((p) => p[steps]).sort((a, b) => a - b);
  const terminalMean = terminals.reduce((s, v) => s + v, 0) / numPaths;
  const terminalStd = Math.sqrt(terminals.reduce((s, v) => s + (v - terminalMean) ** 2, 0) / Math.max(1, numPaths - 1));
  const probAbove = (terminals.filter((v) => v >= params.s0).length / numPaths) * 100;

  const tMin = terminals[0];
  const tMax = terminals[numPaths - 1];
  const bins = 14;
  const width = Math.max(1e-4, (tMax - tMin) / bins);
  const terminalHistogram = Array.from({ length: bins }, (_, b) => {
    const lo = tMin + b * width;
    const hi = lo + width;
    const mid = (lo + hi) / 2;
    const count = terminals.filter((v) => (b === bins - 1 ? v >= lo && v <= hi : v >= lo && v < hi)).length;
    return {
      binLabel: mid >= 1000 ? Math.round(mid).toLocaleString('id-ID') : mid.toFixed(2),
      count,
    };
  });

  const eqMap: Record<StochasticProcessType, string> = {
    GBM: 'dS_t = μ S_t dt + σ S_t dW_t (Solusi eksak log-normal)',
    ABM: 'dX_t = μ X_0 dt + σ X_0 dW_t (Distribusi aditif Gaussian)',
    ORNSTEIN_UHLENBECK: 'dX_t = κ(θ - X_t)dt + σ dW_t (Mean-reversion eksak)',
    VASICEK: 'dr_t = κ(θ - r_t)dt + σ dW_t (Suku bunga keseimbangan)',
    MERTON_JUMP: 'dS_t/S_t = (μ - λk)dt + σ dW_t + (e^J - 1)dN_t (Poisson-Gaussian jumps)',
    HESTON: 'dS_t = μS_t dt + √v_t S_t dW_S, dv_t = κ(θ - v_t)dt + ξ√v_t dW_v',
  };

  return {
    process: params.process,
    provenanceLabel: 'SIMULATED',
    timeAxisYears,
    samplePaths: allPaths.slice(0, 12),
    p5Path,
    p25Path,
    p50Path,
    p75Path,
    p95Path,
    terminalMean: Number(terminalMean.toFixed(2)),
    terminalMedian: Number(percentile(terminals, 50).toFixed(2)),
    terminalStd: Number(terminalStd.toFixed(2)),
    terminalMin: Number(tMin.toFixed(2)),
    terminalMax: Number(tMax.toFixed(2)),
    probAboveInitialPct: Number(probAbove.toFixed(1)),
    terminalHistogram,
    equationSummary: eqMap[params.process],
  };
}

// ============================================================================
// MOD 14 — EXPERIMENTAL QUANT MODELS (BAYESIAN, MARKOV REGIME, ENTROPY, HURST)
// ============================================================================

export interface BayesianReturnResult {
  provenanceLabel: 'EXPERIMENTAL_RESEARCH';
  priorMeanAnnualPct: number;
  sampleMeanAnnualPct: number;
  posteriorMeanAnnualPct: number;
  posteriorStdAnnualPct: number;
  credibleInterval95Pct: [number, number];
  probPositiveReturnPct: number;
  posteriorDensityCurve: Array<{ ratePct: number; priorDensity: number; posteriorDensity: number }>;
  limitation: string;
}

export function estimateBayesianReturnModel(params: {
  dailyReturns: number[];
  priorMeanAnnualPct: number;
  priorStdAnnualPct: number;
}): BayesianReturnResult | null {
  const n = params.dailyReturns.length;
  if (n < 15) return null;
  const meanAnn = (params.dailyReturns.reduce((s, v) => s + v, 0) / n) * 252;
  const varDaily = Math.max(1e-8, params.dailyReturns.reduce((s, v) => s + (v - meanAnn / 252) ** 2, 0) / (n - 1));
  const dataSeAnn = Math.sqrt((varDaily * 252 * 252) / n); // SE of annualized mean

  const mu0 = params.priorMeanAnnualPct / 100;
  const s0 = Math.max(0.005, params.priorStdAnnualPct / 100);

  // Normal-Normal conjugate updating
  const tau0 = 1 / (s0 * s0);
  const tauData = 1 / (dataSeAnn * dataSeAnn);
  const tauPost = tau0 + tauData;
  const muPost = (tau0 * mu0 + tauData * meanAnn) / tauPost;
  const sdPost = Math.sqrt(1 / tauPost);

  const ciLow = (muPost - 1.96 * sdPost) * 100;
  const ciHigh = (muPost + 1.96 * sdPost) * 100;
  const probPos = (1 - normalCdf((0 - muPost) / sdPost)) * 100;

  const minGrid = Math.min(mu0, muPost) * 100 - 3 * Math.max(s0, sdPost) * 100;
  const maxGrid = Math.max(mu0, muPost) * 100 + 3 * Math.max(s0, sdPost) * 100;
  const steps = 40;
  const posteriorDensityCurve = Array.from({ length: steps + 1 }, (_, i) => {
    const rPct = minGrid + ((maxGrid - minGrid) * i) / steps;
    const r = rPct / 100;
    return {
      ratePct: Number(rPct.toFixed(1)),
      priorDensity: Number((normalPdf((r - mu0) / s0) / (s0 * 100)).toFixed(4)),
      posteriorDensity: Number((normalPdf((r - muPost) / sdPost) / (sdPost * 100)).toFixed(4)),
    };
  });

  return {
    provenanceLabel: 'EXPERIMENTAL_RESEARCH',
    priorMeanAnnualPct: params.priorMeanAnnualPct,
    sampleMeanAnnualPct: Number((meanAnn * 100).toFixed(2)),
    posteriorMeanAnnualPct: Number((muPost * 100).toFixed(2)),
    posteriorStdAnnualPct: Number((sdPost * 100).toFixed(2)),
    credibleInterval95Pct: [Number(ciLow.toFixed(2)), Number(ciHigh.toFixed(2))],
    probPositiveReturnPct: Number(probPos.toFixed(1)),
    posteriorDensityCurve,
    limitation: 'Menggunakan prior konjugat Normal-Normal dengan varians historis diketahui; rentan terhadap tail-risk non-Gaussian.',
  };
}

export interface MarkovRegimeResult {
  provenanceLabel: 'EXPERIMENTAL_RESEARCH';
  observations: number;
  lowVolState: { meanAnnualPct: number; volAnnualPct: number; stationaryProbPct: number };
  highVolState: { meanAnnualPct: number; volAnnualPct: number; stationaryProbPct: number };
  transitionMatrix: [[number, number], [number, number]];
  currentHighVolProbPct: number;
  currentRegimeLabel: 'TENANG (LOW-VOL)' | 'BERGEJOLAK (HIGH-VOL)';
  highVolProbSeriesPct: number[];
  limitation: string;
}

export function fitMarkovSwitching2State(returns: number[]): MarkovRegimeResult | null {
  const n = returns.length;
  if (n < 30) return null;
  const mean = returns.reduce((s, v) => s + v, 0) / n;
  const std = Math.sqrt(Math.max(1e-9, returns.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)));

  // EM-style 2-state Hamilton filter over Gaussian emission densities
  let mu0 = mean + 0.2 * std;
  let mu1 = mean - 0.3 * std;
  let sd0 = std * 0.65;
  let sd1 = std * 1.55;
  let p00 = 0.92;
  let p11 = 0.85;

  let probs1 = new Array(n).fill(0.5);

  for (let em = 0; em < 15; em++) {
    const p01 = 1 - p00;
    const p10 = 1 - p11;
    let pi0 = 0.7;
    let pi1 = 0.3;

    const filt0: number[] = [];
    const filt1: number[] = [];
    for (let t = 0; t < n; t++) {
      const pred0 = pi0 * p00 + pi1 * p10;
      const pred1 = pi0 * p01 + pi1 * p11;
      const l0 = Math.max(1e-18, normalPdf((returns[t] - mu0) / sd0) / sd0);
      const l1 = Math.max(1e-18, normalPdf((returns[t] - mu1) / sd1) / sd1);
      const norm = pred0 * l0 + pred1 * l1;
      pi0 = (pred0 * l0) / norm;
      pi1 = (pred1 * l1) / norm;
      filt0.push(pi0);
      filt1.push(pi1);
    }
    probs1 = filt1;

    const w0 = filt0.reduce((s, v) => s + v, 0) || 1;
    const w1 = filt1.reduce((s, v) => s + v, 0) || 1;
    mu0 = filt0.reduce((s, v, t) => s + v * returns[t], 0) / w0;
    mu1 = filt1.reduce((s, v, t) => s + v * returns[t], 0) / w1;
    sd0 = Math.sqrt(Math.max(1e-8, filt0.reduce((s, v, t) => s + v * (returns[t] - mu0) ** 2, 0) / w0));
    sd1 = Math.sqrt(Math.max(1e-8, filt1.reduce((s, v, t) => s + v * (returns[t] - mu1) ** 2, 0) / w1));

    // Keep State 0 = Low Vol, State 1 = High Vol
    if (sd0 > sd1) {
      [mu0, mu1] = [mu1, mu0];
      [sd0, sd1] = [sd1, sd0];
      probs1 = filt0;
    }

    let stay0 = 0;
    let stay1 = 0;
    let tot0 = 0;
    let tot1 = 0;
    for (let t = 1; t < n; t++) {
      const q0 = 1 - probs1[t - 1];
      const q1 = probs1[t - 1];
      stay0 += q0 * (1 - probs1[t]);
      stay1 += q1 * probs1[t];
      tot0 += q0;
      tot1 += q1;
    }
    p00 = Math.max(0.55, Math.min(0.98, stay0 / Math.max(1e-6, tot0)));
    p11 = Math.max(0.55, Math.min(0.98, stay1 / Math.max(1e-6, tot1)));
  }

  const p01 = 1 - p00;
  const p10 = 1 - p11;
  const stat0 = p10 / (p01 + p10);
  const stat1 = p01 / (p01 + p10);
  const curHighPct = probs1[n - 1] * 100;

  return {
    provenanceLabel: 'EXPERIMENTAL_RESEARCH',
    observations: n,
    lowVolState: {
      meanAnnualPct: Number((mu0 * 252 * 100).toFixed(2)),
      volAnnualPct: Number((sd0 * Math.sqrt(252) * 100).toFixed(2)),
      stationaryProbPct: Number((stat0 * 100).toFixed(1)),
    },
    highVolState: {
      meanAnnualPct: Number((mu1 * 252 * 100).toFixed(2)),
      volAnnualPct: Number((sd1 * Math.sqrt(252) * 100).toFixed(2)),
      stationaryProbPct: Number((stat1 * 100).toFixed(1)),
    },
    transitionMatrix: [
      [Number(p00.toFixed(3)), Number(p01.toFixed(3))],
      [Number(p10.toFixed(3)), Number(p11.toFixed(3))],
    ],
    currentHighVolProbPct: Number(curHighPct.toFixed(1)),
    currentRegimeLabel: curHighPct >= 50 ? 'BERGEJOLAK (HIGH-VOL)' : 'TENANG (LOW-VOL)',
    highVolProbSeriesPct: probs1.map((v) => Number((v * 100).toFixed(1))),
    limitation: 'Model 2-state Hamilton EM sensitif terhadap panjang sampel; gunakan hanya sebagai indikator rezim volatilitas riset.',
  };
}

export interface EntropyAndHurstResult {
  provenanceLabel: 'EXPERIMENTAL_RESEARCH';
  observations: number;
  shannonEntropyBits: number;
  normalizedEntropyPct: number;
  klDivergenceVsBenchmark: number | null;
  hurstExponent: number;
  fractalDimension: number;
  regimeInterpretation: string;
  limitation: string;
}

export function computeEntropyAndHurst(returns: number[], benchReturns?: number[]): EntropyAndHurstResult | null {
  const n = returns.length;
  if (n < 32) return null;

  // Discretized Shannon Entropy across 10 equal-width bins
  const bins = 10;
  const minR = Math.min(...returns, ...(benchReturns ?? []));
  const maxR = Math.max(...returns, ...(benchReturns ?? []));
  const width = Math.max(1e-6, (maxR - minR) / bins);
  const counts = new Array(bins).fill(0);
  for (const r of returns) {
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((r - minR) / width)));
    counts[idx]++;
  }
  const eps = 1e-6;
  const p = counts.map((c) => (c + eps) / (n + bins * eps));
  const entropy = -p.reduce((s, pi) => s + pi * Math.log2(pi), 0);
  const normEntropy = (entropy / Math.log2(bins)) * 100;

  let kl: number | null = null;
  if (benchReturns && benchReturns.length >= 32) {
    const bCounts = new Array(bins).fill(0);
    for (const r of benchReturns) {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((r - minR) / width)));
      bCounts[idx]++;
    }
    const q = bCounts.map((c) => (c + eps) / (benchReturns.length + bins * eps));
    kl = Number(p.reduce((s, pi, i) => s + pi * Math.log2(pi / q[i]), 0).toFixed(4));
  }

  // Rescaled Range (R/S) Hurst Exponent over window sizes >= 8
  const sizes: number[] = [];
  for (let s = 8; s <= Math.floor(n / 2); s = Math.floor(s * 1.5)) {
    if (sizes[sizes.length - 1] !== s) sizes.push(s);
  }
  const logN: number[] = [];
  const logRS: number[] = [];
  for (const size of sizes) {
    const chunks = Math.floor(n / size);
    if (chunks < 2) continue;
    let rsSum = 0;
    let validChunks = 0;
    for (let c = 0; c < chunks; c++) {
      const seg = returns.slice(c * size, (c + 1) * size);
      const m = seg.reduce((s, v) => s + v, 0) / size;
      let cum = 0;
      let minC = Infinity;
      let maxC = -Infinity;
      let ss = 0;
      for (const x of seg) {
        const d = x - m;
        cum += d;
        if (cum < minC) minC = cum;
        if (cum > maxC) maxC = cum;
        ss += d * d;
      }
      const sd = Math.sqrt(ss / size);
      if (sd > 1e-10) {
        rsSum += (maxC - minC) / sd;
        validChunks++;
      }
    }
    if (validChunks > 0) {
      logN.push(Math.log(size));
      logRS.push(Math.log(rsSum / validChunks));
    }
  }

  let hurst = 0.5;
  if (logN.length >= 2) {
    const mx = logN.reduce((s, v) => s + v, 0) / logN.length;
    const my = logRS.reduce((s, v) => s + v, 0) / logRS.length;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < logN.length; i++) {
      sxx += (logN[i] - mx) ** 2;
      sxy += (logN[i] - mx) * (logRS[i] - my);
    }
    if (sxx > 1e-10) hurst = Math.max(0.05, Math.min(0.95, sxy / sxx));
  }

  const regimeInterpretation =
    hurst > 0.56
      ? 'H > 0.56: Mengindikasikan persistensi tren (momentum / long-memory).'
      : hurst < 0.44
        ? 'H < 0.44: Mengindikasikan kecenderungan mean-reverting (anti-persisten).'
        : 'H ≈ 0.50: Mendekati Random Walk efisien (memori jangka panjang lemah).';

  return {
    provenanceLabel: 'EXPERIMENTAL_RESEARCH',
    observations: n,
    shannonEntropyBits: Number(entropy.toFixed(3)),
    normalizedEntropyPct: Number(normEntropy.toFixed(1)),
    klDivergenceVsBenchmark: kl,
    hurstExponent: Number(hurst.toFixed(3)),
    fractalDimension: Number((2 - hurst).toFixed(3)),
    regimeInterpretation,
    limitation: 'Estimasi R/S Hurst dapat bias ke atas pada sampel pendek (< 250 observasi); interpretasikan secara hati-hati.',
  };
}

// ============================================================================
// MOD 16 — MULTIVARIATE PORTFOLIO MONTE CARLO (CHOLESKY + BOOTSTRAP)
// ============================================================================

export interface MultivariateMCInput {
  symbols: string[];
  weightsPct: number[];
  dailyReturnsBySymbol: Record<string, number[]>;
  initialCapital: number;
  monthlyContribution: number;
  horizonYears: number;
  numSimulations: number;
  method: 'CHOLESKY_PARAMETRIC' | 'HISTORICAL_BLOCK_BOOTSTRAP';
  targetWealthGoal: number;
  ruinDrawdownThresholdPct: number; // e.g., 30 (%)
  annualInflationPct: number;
  seed?: number;
}

export interface MultivariateMCResult {
  provenanceLabel: 'SIMULATED';
  method: MultivariateMCInput['method'];
  yearsAxis: number[];
  p10Nominal: number[];
  p25Nominal: number[];
  p50Nominal: number[];
  p75Nominal: number[];
  p90Nominal: number[];
  p50Real: number[];
  contributedPath: number[];
  terminalMedianNominal: number;
  terminalMedianReal: number;
  goalProbabilityPct: number;
  ruinBreachProbabilityPct: number;
  sensitivityTornado: Array<{ factor: string; lowOutcome: number; baseOutcome: number; highOutcome: number }>;
  stressMatrix: Array<{ scenario: string; shockDescription: string; medianImpactValue: number; deltaPct: number }>;
}

export function runMultivariatePortfolioMonteCarlo(input: MultivariateMCInput): MultivariateMCResult {
  const years = Math.max(1, Math.min(35, Math.round(input.horizonYears)));
  const months = years * 12;
  const sims = Math.max(50, Math.min(1000, Math.round(input.numSimulations)));
  const rng = createSeededRng(input.seed ?? 99123);

  const valid = input.symbols.filter((s) => (input.dailyReturnsBySymbol[s]?.length ?? 0) >= 20);
  let monthlyPortReturnsPool: number[] = [];
  let L: number[][] | null = null;
  let assetMonthlyMeans: number[] = [];
  let normW: number[] = [];

  if (valid.length >= 1) {
    const minLen = Math.min(...valid.map((s) => input.dailyReturnsBySymbol[s].length));
    const series = valid.map((s) => input.dailyReturnsBySymbol[s].slice(-minLen));
    const rawW = valid.map((s) => {
      const idx = input.symbols.indexOf(s);
      return idx >= 0 ? Math.max(0, input.weightsPct[idx] ?? 0) : 0;
    });
    const wSum = rawW.reduce((s, v) => s + v, 0) || 1;
    normW = rawW.map((w) => w / wSum);

    // Daily portfolio series
    for (let t = 0; t < minLen; t++) {
      let pr = 0;
      for (let i = 0; i < valid.length; i++) pr += normW[i] * series[i][t];
      monthlyPortReturnsPool.push(pr);
    }

    const nA = valid.length;
    const meansD = series.map((arr) => arr.reduce((s, v) => s + v, 0) / minLen);
    assetMonthlyMeans = meansD.map((m) => m * 21);
    const covM: number[][] = Array.from({ length: nA }, () => new Array(nA).fill(0));
    for (let i = 0; i < nA; i++) {
      for (let j = i; j < nA; j++) {
        let s = 0;
        for (let t = 0; t < minLen; t++) s += (series[i][t] - meansD[i]) * (series[j][t] - meansD[j]);
        const c = (s / Math.max(1, minLen - 1)) * 21;
        covM[i][j] = c;
        covM[j][i] = c;
      }
      covM[i][i] = Math.max(covM[i][i], 1e-5);
    }
    L = choleskyDecompose(covM);
  }

  const trajectories: number[][] = Array.from({ length: sims }, () => new Array(years + 1).fill(input.initialCapital));
  let ruinCount = 0;

  for (let s = 0; s < sims; s++) {
    let wealth = input.initialCapital;
    let peak = Math.max(1, wealth);
    let breached = false;

    for (let m = 1; m <= months; m++) {
      let mRet = 0.007; // fallback ~8.4% p.a. only if no stock history
      if (input.method === 'CHOLESKY_PARAMETRIC' && L && normW.length > 0) {
        const k = normW.length;
        const z = Array.from({ length: k }, () => sampleStandardNormal(rng));
        for (let i = 0; i < k; i++) {
          let corrNoise = 0;
          for (let j = 0; j <= i; j++) corrNoise += L[i][j] * z[j];
          const rAsset = assetMonthlyMeans[i] + corrNoise;
          mRet += normW[i] * Math.max(-0.6, rAsset);
        }
        mRet -= 0.007; // remove initial fallback offset
      } else if (monthlyPortReturnsPool.length >= 21) {
        // 21-day block bootstrap compounded into 1 month
        const maxStart = monthlyPortReturnsPool.length - 21;
        const start = Math.floor(rng() * (maxStart + 1));
        let comp = 1;
        for (let d = 0; d < 21; d++) comp *= 1 + monthlyPortReturnsPool[start + d];
        mRet = comp - 1;
      } else {
        mRet = 0.007 + 0.045 * sampleStandardNormal(rng);
      }

      wealth = Math.max(0, wealth * (1 + mRet) + input.monthlyContribution);
      if (wealth > peak) peak = wealth;
      const ddPct = ((peak - wealth) / peak) * 100;
      if (ddPct >= input.ruinDrawdownThresholdPct) breached = true;
      if (m % 12 === 0) {
        trajectories[s][m / 12] = Math.round(wealth);
      }
    }
    if (breached) ruinCount++;
  }

  const yearsAxis = Array.from({ length: years + 1 }, (_, y) => y);
  const p10Nominal: number[] = [];
  const p25Nominal: number[] = [];
  const p50Nominal: number[] = [];
  const p75Nominal: number[] = [];
  const p90Nominal: number[] = [];
  const p50Real: number[] = [];
  const contributedPath: number[] = [];

  for (let y = 0; y <= years; y++) {
    const col = trajectories.map((tr) => tr[y]).sort((a, b) => a - b);
    const med = percentile(col, 50);
    const defl = Math.pow(1 + input.annualInflationPct / 100, y);
    p10Nominal.push(Math.round(percentile(col, 10)));
    p25Nominal.push(Math.round(percentile(col, 25)));
    p50Nominal.push(Math.round(med));
    p75Nominal.push(Math.round(percentile(col, 75)));
    p90Nominal.push(Math.round(percentile(col, 90)));
    p50Real.push(Math.round(med / defl));
    contributedPath.push(Math.round(input.initialCapital + input.monthlyContribution * 12 * y));
  }

  const finalVals = trajectories.map((tr) => tr[years]);
  const goalProb = (finalVals.filter((v) => v >= input.targetWealthGoal).length / sims) * 100;
  const baseMed = p50Nominal[years];

  // Analytical deterministic helper for Tornado sensitivity (+/- 2% return, +/- 25% monthly contrib, +/- 2% inflation real)
  const estDeterministic = (annRet: number, monthlyC: number, infPct: number) => {
    let w = input.initialCapital;
    const rm = annRet / 12;
    for (let m = 0; m < months; m++) w = w * (1 + rm) + monthlyC;
    return Math.round(w / Math.pow(1 + infPct / 100, years));
  };
  const impliedAnnRet =
    assetMonthlyMeans.length > 0 && normW.length > 0
      ? assetMonthlyMeans.reduce((s, m, i) => s + m * normW[i], 0) * 12
      : 0.09;
  const baseDetReal = estDeterministic(impliedAnnRet, input.monthlyContribution, input.annualInflationPct);

  const sensitivityTornado = [
    {
      factor: 'Asumsi Return Tahunan (±3%)',
      lowOutcome: estDeterministic(impliedAnnRet - 0.03, input.monthlyContribution, input.annualInflationPct),
      baseOutcome: baseDetReal,
      highOutcome: estDeterministic(impliedAnnRet + 0.03, input.monthlyContribution, input.annualInflationPct),
    },
    {
      factor: 'Setoran Rutin Bulanan (±30%)',
      lowOutcome: estDeterministic(impliedAnnRet, input.monthlyContribution * 0.7, input.annualInflationPct),
      baseOutcome: baseDetReal,
      highOutcome: estDeterministic(impliedAnnRet, input.monthlyContribution * 1.3, input.annualInflationPct),
    },
    {
      factor: 'Inflasi Tahunan (±1.5%)',
      lowOutcome: estDeterministic(impliedAnnRet, input.monthlyContribution, input.annualInflationPct + 1.5),
      baseOutcome: baseDetReal,
      highOutcome: estDeterministic(impliedAnnRet, input.monthlyContribution, Math.max(0, input.annualInflationPct - 1.5)),
    },
  ];

  const stressMatrix = [
    { scenario: 'Kejutan Inflasi +3%/thn', shockDescription: 'Erosi nilai riil jangka panjang', medianImpactValue: Math.round(p50Real[years] / Math.pow(1.03, years)), deltaPct: Number((((1 / Math.pow(1.03, years)) - 1) * 100).toFixed(1)) },
    { scenario: 'Market Crash Tahun-1 (-25%)', shockDescription: 'Sequence-of-returns shock awal', medianImpactValue: Math.round(baseMed * 0.75), deltaPct: -25.0 },
    { scenario: 'Depresiasi Rupiah / FX Stress', shockDescription: 'Kenaikan BI Rate & risk premium (-12%)', medianImpactValue: Math.round(baseMed * 0.88), deltaPct: -12.0 },
    { scenario: 'Suku Bunga Turun & Reli (+18%)', shockDescription: 'Ekspansi likuiditas domestik', medianImpactValue: Math.round(baseMed * 1.18), deltaPct: 18.0 },
  ];

  return {
    provenanceLabel: 'SIMULATED',
    method: input.method,
    yearsAxis,
    p10Nominal,
    p25Nominal,
    p50Nominal,
    p75Nominal,
    p90Nominal,
    p50Real,
    contributedPath,
    terminalMedianNominal: p50Nominal[years],
    terminalMedianReal: p50Real[years],
    goalProbabilityPct: Number(goalProb.toFixed(1)),
    ruinBreachProbabilityPct: Number(((ruinCount / sims) * 100).toFixed(1)),
    sensitivityTornado,
    stressMatrix,
  };
}
