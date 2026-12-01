import type { PortfolioRecord, StockSummary } from '../context/TerminalContext.tsx';
import { formatCompactIDR, formatIDR, type DCFResult } from './finance.ts';
import type { calculateExtendedValuationSuite } from './quantExpansion.ts';
import {
  computeFundamentalScoresForStock,
  type APVSOTPResult,
  type TwoStageDDMResult,
} from './quantModels.ts';

export type InvestmentVerdict = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'TRIM_SELL' | 'SELL';

export type FundamentalDecisionOptionId =
  | 'BUY_ACCUMULATE'
  | 'HOLD_DIVIDEND'
  | 'REBALANCE_TARGET'
  | 'TRIM_EXIT_TO_CASH';

export interface StatementItemLite {
  lineCode: string;
  lineName?: string;
  amount: number;
}

export interface StatementRecordLite {
  statementType: string;
  fiscalYear: number;
  periodLabel?: string;
  sourceProvider?: string;
  items: StatementItemLite[];
}

export interface RatioRecordLite {
  fiscalYear: number;
  periodLabel?: string;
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
  netIncomeGrowthPct?: number | null;
  epsGrowthPct?: number | null;
  dividendYieldPct?: number | null;
  payoutRatioPct?: number | null;
  eps?: number | null;
  bvps?: number | null;
  freeCashFlow?: number | null;
}

export interface FundamentalNarrativeStage {
  id: 'descriptive' | 'diagnostic' | 'predictive' | 'prescriptive';
  stepNumber: string;
  title: string;
  subtitle: string;
  headline: string;
  paragraphs: string[];
  evidenceMetrics: Array<{
    label: string;
    value: string;
    tone?: 'neutral' | 'positive' | 'negative' | 'warning';
  }>;
  persuasiveTakeaway: string;
}

export interface StatementPillarSummary {
  id: 'INCOME' | 'BALANCE' | 'CASHFLOW' | 'VALUATION';
  title: string;
  statusLabel: string;
  tone: 'positive' | 'warning' | 'negative' | 'neutral';
  headlineMetric: string;
  subMetrics: string;
  interpretation: string;
}

export interface CompanyImpactAnalysis {
  title: string;
  summary: string;
  bullets: string[];
  tone: 'positive' | 'warning' | 'negative';
}

export interface PortfolioFundamentalImpact {
  assetWeightBeforePct: number;
  assetWeightAfterPct: number;
  cashWeightBeforePct: number;
  cashWeightAfterPct: number;
  sectorWeightBeforePct: number;
  sectorWeightAfterPct: number;
  estimatedTradeValueIdr: number;
  tradeDirection: 'BUY' | 'SELL' | 'REBALANCE' | 'HOLD';
  portfolioBetaBefore: number;
  portfolioBetaAfter: number;
  portfolioDivYieldBeforePct: number;
  portfolioDivYieldAfterPct: number;
  portfolioWeightedRoeBeforePct: number;
  portfolioWeightedRoeAfterPct: number;
  portfolioUpsideBeforePct: number;
  portfolioUpsideAfterPct: number;
  concentrationRiskLabel: 'TERKONSENTRASI TINGGI' | 'PROPORSIONAL' | 'DIVERSIFIKASI BAIK';
}

export interface FundamentalDecisionOption {
  id: FundamentalDecisionOptionId;
  title: string;
  shortActionLabel: string;
  suitability: 'RECOMMENDED' | 'ALTERNATIVE' | 'CAUTIONARY';
  suitabilityLabel: string;
  rationale: string;
  executionPlan: string;
  riskTradeOff: string;
  impact: PortfolioFundamentalImpact;
}

export interface FundamentalNarrativeInput {
  symbol: string;
  companyName: string;
  sectorName: string;
  currentPrice: number;
  sharesOutstanding: number | null;
  stock: StockSummary | null;
  stocksUniverse: StockSummary[];
  activePortfolio: PortfolioRecord | null;
  statements: StatementRecordLite[];
  ratios: RatioRecordLite[];
  dividends: Array<{ dps: number; fiscalYear: number }>;
  dcf: DCFResult;
  bullDcf?: DCFResult;
  bearDcf?: DCFResult;
  ddm: {
    status: 'VALID' | 'INSUFFICIENT_DATA';
    reason?: string;
    fairValue: number | null;
    upsidePct: number | null;
  };
  twoStageDdm?: TwoStageDDMResult;
  apvVal?: APVSOTPResult;
  extendedSuite?: ReturnType<typeof calculateExtendedValuationSuite>;
  valuationAssumptions?: {
    waccPct: number;
    growth5yPct: number;
    terminalGrowthPct: number;
    costOfEquityPct: number;
    ddmGrowthPct: number;
  };
}

export interface FundamentalNarrativeReport {
  symbol: string;
  companyName: string;
  sectorName: string;
  isFinancialSector: boolean;
  generatedAtIso: string;
  verdict: InvestmentVerdict;
  verdictLabel: string;
  verdictShort: 'STRONG BUY' | 'BUY' | 'HOLD' | 'TRIM / SELL' | 'SELL';
  convictionScore: number;
  currentPrice: number;
  blendedFairValueIdr: number | null;
  blendedUpsidePct: number | null;
  dcfIntrinsicIdr: number | null;
  dcfMosPct: number | null;
  ddmFairValueIdr: number | null;
  ddmUpsidePct: number | null;
  executiveHeadline: string;
  executiveSummary: string;
  recommendedOptionId: FundamentalDecisionOptionId;
  hasPortfolioContext: boolean;
  portfolioName: string;
  portfolioTotalValueIdr: number;
  currentHoldingWeightPct: number;
  pillars: StatementPillarSummary[];
  companyFinancialImpact: CompanyImpactAnalysis;
  companyBusinessImpact: CompanyImpactAnalysis;
  stages: FundamentalNarrativeStage[];
  options: FundamentalDecisionOption[];
  provenanceDisclaimer: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

function matchesStmt(rawType: string, target: 'INCOME' | 'BALANCE' | 'CASHFLOW'): boolean {
  const norm = rawType.toUpperCase();
  if (target === 'INCOME') return norm === 'INCOME' || norm === 'INCOME_STATEMENT';
  if (target === 'BALANCE') return norm === 'BALANCE' || norm === 'BALANCE_SHEET';
  return norm === 'CASHFLOW' || norm === 'CASH_FLOW';
}

function findLineAmount(stmt: StatementRecordLite | undefined, codes: string[]): number | null {
  if (!stmt) return null;
  for (const code of codes) {
    const found = stmt.items.find((it) => it.lineCode.toUpperCase() === code.toUpperCase());
    if (found && Number.isFinite(found.amount)) return found.amount;
  }
  return null;
}

function pctChange(curr: number | null, prev: number | null): number | null {
  if (curr === null || prev === null || Math.abs(prev) < 1e-6) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function fmtSignedPct(val: number | null, digits = 1): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(digits)}%`;
}

function fmtRatio(val: number | null | undefined, suffix = 'x', digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toFixed(digits)}${suffix}`;
}

function computePortfolioSnapshotStats(
  weightsMap: Record<string, number>,
  stocksUniverse: StockSummary[],
  targetSymbol: string,
  targetUpsidePct: number | null,
  targetRoePct: number | null,
  targetDivYieldPct: number | null,
  targetBeta: number,
  targetSector: string
): {
  beta: number;
  divYieldPct: number;
  weightedRoePct: number;
  upsidePct: number;
  sectorWeightPct: number;
} {
  const stockMap = new Map(stocksUniverse.map((s) => [s.symbol, s]));
  const entries = Object.entries(weightsMap).filter(([sym, w]) => sym !== '__CASH__' && w > 0);
  const totalEq = entries.reduce((s, [, w]) => s + w, 0);
  const cashW = Math.max(0, 100 - totalEq) / 100;

  let beta = 0;
  let divYieldPct = cashW * 3.8; // RDN / deposit yield baseline ~3.8% p.a.
  let weightedRoePct = cashW * 5.0;
  let upsidePct = cashW * 4.0;
  let sectorWeightPct = 0;

  for (const [sym, wPct] of entries) {
    const w = wPct / 100;
    const st = stockMap.get(sym);
    const symBeta = sym === targetSymbol ? targetBeta : st?.beta1y ?? 1.0;
    const symDiv = sym === targetSymbol ? targetDivYieldPct ?? st?.ratios?.dividendYieldPct ?? 2.0 : st?.ratios?.dividendYieldPct ?? 2.2;
    const symRoe = sym === targetSymbol ? targetRoePct ?? st?.ratios?.roePct ?? 12.0 : st?.ratios?.roePct ?? 12.0;
    const symSec = sym === targetSymbol ? targetSector : st?.sectorName ?? 'Lainnya';

    let symUpside = 6.0;
    if (sym === targetSymbol && targetUpsidePct !== null) {
      symUpside = clamp(targetUpsidePct, -45, 70);
    } else if (st?.ratios?.roePct && st?.ratios?.per && st.ratios.per > 0) {
      const ey = (1 / st.ratios.per) * 100;
      symUpside = clamp((ey - 7.5) * 1.4 + (st.ratios.dividendYieldPct ?? 0), -15, 22);
    }

    beta += w * symBeta;
    divYieldPct += w * symDiv;
    weightedRoePct += w * symRoe;
    upsidePct += w * symUpside;

    if (symSec.toLowerCase() === targetSector.toLowerCase()) {
      sectorWeightPct += wPct;
    }
  }

  return {
    beta: round2(beta),
    divYieldPct: round2(divYieldPct),
    weightedRoePct: round1(weightedRoePct),
    upsidePct: round1(upsidePct),
    sectorWeightPct: round1(sectorWeightPct),
  };
}

export function buildFundamentalNarrativeReport(
  input: FundamentalNarrativeInput
): FundamentalNarrativeReport {
  const {
    symbol,
    companyName,
    sectorName,
    currentPrice,
    stock,
    stocksUniverse,
    activePortfolio,
    statements,
    ratios,
    dividends,
    dcf,
    bullDcf,
    bearDcf,
    ddm,
    twoStageDdm,
    apvVal,
    extendedSuite,
    valuationAssumptions,
  } = input;

  const isFinancialSector =
    sectorName.toLowerCase().includes('keuangan') ||
    sectorName.toLowerCase().includes('bank') ||
    sectorName.toLowerCase().includes('financial');

  // Sort historical statements and ratios chronologically
  const incomeStmts = statements
    .filter((s) => matchesStmt(s.statementType, 'INCOME'))
    .sort((a, b) => a.fiscalYear - b.fiscalYear);
  const balanceStmts = statements
    .filter((s) => matchesStmt(s.statementType, 'BALANCE'))
    .sort((a, b) => a.fiscalYear - b.fiscalYear);
  const cashflowStmts = statements
    .filter((s) => matchesStmt(s.statementType, 'CASHFLOW'))
    .sort((a, b) => a.fiscalYear - b.fiscalYear);
  const sortedRatios = [...ratios].sort((a, b) => a.fiscalYear - b.fiscalYear);

  const latestInc = incomeStmts[incomeStmts.length - 1];
  const prevInc = incomeStmts.length >= 2 ? incomeStmts[incomeStmts.length - 2] : undefined;
  const firstInc = incomeStmts[0];

  const latestBal = balanceStmts[balanceStmts.length - 1];
  const prevBal = balanceStmts.length >= 2 ? balanceStmts[balanceStmts.length - 2] : undefined;

  const latestCf = cashflowStmts[cashflowStmts.length - 1];
  const prevCf = cashflowStmts.length >= 2 ? cashflowStmts[cashflowStmts.length - 2] : undefined;

  const latestRatio = sortedRatios[sortedRatios.length - 1] ?? stock?.ratios ?? null;
  const prevRatio = sortedRatios.length >= 2 ? sortedRatios[sortedRatios.length - 2] : null;
  const latestFiscalYear =
    latestInc?.fiscalYear ?? latestBal?.fiscalYear ?? latestCf?.fiscalYear ?? latestRatio?.fiscalYear ?? new Date().getFullYear() - 1;

  // Extract Income Statement items
  const revLatest = findLineAmount(latestInc, ['REVENUE', 'TOTAL_REVENUE']);
  const revPrev = findLineAmount(prevInc, ['REVENUE', 'TOTAL_REVENUE']);
  const revFirst = findLineAmount(firstInc, ['REVENUE', 'TOTAL_REVENUE']);
  const gpLatest = findLineAmount(latestInc, ['GROSS_PROFIT']);
  const opLatest = findLineAmount(latestInc, ['OPERATING_PROFIT', 'OPERATING_INCOME', 'EBIT']);
  const niLatest = findLineAmount(latestInc, ['NET_INCOME', 'PROFIT_FOR_YEAR']);
  const niPrev = findLineAmount(prevInc, ['NET_INCOME', 'PROFIT_FOR_YEAR']);

  const revYoyPct = pctChange(revLatest, revPrev) ?? latestRatio?.revenueGrowthPct ?? null;
  const niYoyPct = pctChange(niLatest, niPrev) ?? latestRatio?.netIncomeGrowthPct ?? null;

  const revYearsSpan =
    latestInc && firstInc && latestInc.fiscalYear > firstInc.fiscalYear
      ? latestInc.fiscalYear - firstInc.fiscalYear
      : 0;
  const revCagrPct =
    revLatest && revFirst && revLatest > 0 && revFirst > 0 && revYearsSpan >= 1
      ? (Math.pow(revLatest / revFirst, 1 / revYearsSpan) - 1) * 100
      : null;

  const grossMarginPct =
    latestRatio?.grossMarginPct ??
    (revLatest && gpLatest && revLatest > 0 ? (gpLatest / revLatest) * 100 : null);
  const prevGrossMarginPct =
    prevRatio?.grossMarginPct ??
    (revPrev && findLineAmount(prevInc, ['GROSS_PROFIT']) && revPrev > 0
      ? ((findLineAmount(prevInc, ['GROSS_PROFIT']) ?? 0) / revPrev) * 100
      : null);
  const opMarginPct =
    latestRatio?.operatingMarginPct ??
    (revLatest && opLatest && revLatest > 0 ? (opLatest / revLatest) * 100 : null);
  const netMarginPct =
    latestRatio?.netMarginPct ??
    (revLatest && niLatest && revLatest > 0 ? (niLatest / revLatest) * 100 : null);

  // Extract Balance Sheet items
  const cashLatest = findLineAmount(latestBal, ['CASH', 'CASH_AND_EQUIVALENTS']);
  const assetsLatest = findLineAmount(latestBal, ['TOTAL_ASSETS']);
  const debtLatest = findLineAmount(latestBal, ['TOTAL_DEBT', 'SHORT_AND_LONG_DEBT']);
  const liabLatest = findLineAmount(latestBal, ['TOTAL_LIABILITIES']);
  const equityLatest = findLineAmount(latestBal, ['TOTAL_EQUITY', 'EQUITY']);
  const equityPrev = findLineAmount(prevBal, ['TOTAL_EQUITY', 'EQUITY']);

  const netDebt = (debtLatest ?? 0) - (cashLatest ?? 0);
  const equityGrowthPct = pctChange(equityLatest, equityPrev);
  const der =
    latestRatio?.der ??
    (debtLatest !== null && equityLatest && equityLatest > 0 ? debtLatest / equityLatest : null);
  const currentRatio = latestRatio?.currentRatio ?? null;
  const roePct = latestRatio?.roePct ?? null;
  const roaPct = latestRatio?.roaPct ?? null;
  const roicPct = latestRatio?.roicPct ?? null;

  // Extract Cash Flow items
  const cfoLatest = findLineAmount(latestCf, ['CFO', 'OCF', 'OPERATING_CASH_FLOW']);
  const cfoPrev = findLineAmount(prevCf, ['CFO', 'OCF', 'OPERATING_CASH_FLOW']);
  const capexLatestRaw = findLineAmount(latestCf, ['CAPEX', 'CAPITAL_EXPENDITURE']);
  const capexLatestAbs = capexLatestRaw !== null ? Math.abs(capexLatestRaw) : null;
  const fcfLatest =
    findLineAmount(latestCf, ['FCF', 'FREE_CASH_FLOW']) ??
    latestRatio?.freeCashFlow ??
    (cfoLatest !== null && capexLatestAbs !== null ? cfoLatest - capexLatestAbs : null);

  const cashConversionRatio =
    cfoLatest !== null && niLatest !== null && niLatest > 0 ? cfoLatest / niLatest : null;
  const capexIntensityPct =
    capexLatestAbs !== null && cfoLatest !== null && cfoLatest > 0
      ? (capexLatestAbs / cfoLatest) * 100
      : null;
  const cfoYoyPct = pctChange(cfoLatest, cfoPrev);

  // Institutional quality scores (Piotroski & Altman Z)
  const syntheticStock: StockSummary =
    stock ??
    {
      id: symbol,
      symbol,
      yahooSymbol: `${symbol}.JK`,
      name: companyName,
      board: 'Main',
      listingDate: null,
      listingStatus: 'ACTIVE',
      isSyariah: !isFinancialSector,
      sectorCode: isFinancialSector ? 'FIN' : 'NONFIN',
      sectorName,
      industryName: sectorName,
      sharesOutstanding: input.sharesOutstanding ?? 0,
      close: currentPrice,
      prevClose: currentPrice,
      changePct: 0,
      volume: 0,
      tradingValue: 0,
      marketCap: input.sharesOutstanding && currentPrice > 0 ? input.sharesOutstanding * currentPrice : null,
      priceDate: `${latestFiscalYear}-12-31`,
      sourceProvider: 'DATABASE',
      high52w: currentPrice > 0 ? currentPrice : null,
      low52w: currentPrice > 0 ? currentPrice : null,
      beta1y: 1.0,
      indicesMembership: [],
      ratios: latestRatio
        ? {
            asOfDate: `${latestFiscalYear}-12-31`,
            per: latestRatio.per,
            pbv: latestRatio.pbv,
            peg: null,
            evEbitda: latestRatio.evEbitda ?? null,
            roePct: latestRatio.roePct,
            roaPct: latestRatio.roaPct ?? null,
            roicPct: latestRatio.roicPct ?? null,
            der: latestRatio.der,
            currentRatio: latestRatio.currentRatio ?? null,
            grossMarginPct: latestRatio.grossMarginPct ?? null,
            operatingMarginPct: latestRatio.operatingMarginPct ?? null,
            netMarginPct: latestRatio.netMarginPct ?? null,
            revenueGrowthPct: latestRatio.revenueGrowthPct ?? null,
            netIncomeGrowthPct: latestRatio.netIncomeGrowthPct ?? null,
            epsGrowthPct: latestRatio.epsGrowthPct ?? null,
            dividendYieldPct: latestRatio.dividendYieldPct ?? null,
            payoutRatioPct: latestRatio.payoutRatioPct ?? null,
            eps: latestRatio.eps ?? null,
            bvps: latestRatio.bvps ?? null,
            freeCashFlow: fcfLatest,
          }
        : null,
      technicals: {
        rsi14: null,
        sma20: null,
        sma50: null,
        sma200: null,
        macd: null,
        macdSignal: null,
        goldenCross: false,
        deathCross: false,
        volumeBreakout: false,
        momentum20dPct: 0,
      },
    };

  const qualityScore = computeFundamentalScoresForStock(syntheticStock);

  // Valuation synthesis (DCF & DDM + multi-model anchor)
  const dcfIntrinsic = dcf.status === 'VALID' ? dcf.intrinsicValuePerShare : null;
  const dcfUpsidePct =
    dcfIntrinsic !== null && currentPrice > 0 ? ((dcfIntrinsic - currentPrice) / currentPrice) * 100 : null;
  const dcfMosPct = dcf.status === 'VALID' ? dcf.marginOfSafetyPct : null;
  const ddmFair = ddm.status === 'VALID' ? ddm.fairValue : null;
  const ddmUpside = ddm.status === 'VALID' ? ddm.upsidePct : null;
  const twoStageFair = twoStageDdm?.status === 'VALID' ? twoStageDdm.fairValuePerShare : null;
  const twoStageUpside = twoStageDdm?.status === 'VALID' ? twoStageDdm.upsidePct : null;
  const apvFair = apvVal?.status === 'VALID' ? apvVal.fairValuePerShare : null;
  const residualFair =
    extendedSuite?.residualIncome.status === 'VALID' ? extendedSuite.residualIncome.fairValuePerShare : null;
  const ownerFair =
    extendedSuite?.ownerEarnings.status === 'VALID' ? extendedSuite.ownerEarnings.fairValueYieldAdjusted : null;

  // Blended fair value: weight DCF (40% non-bank / 25% bank), DDM/2-Stage DDM (35% non-bank / 45% bank), Residual/APV/Owner (remaining)
  const valComponents: Array<{ value: number; weight: number }> = [];
  if (dcfIntrinsic && dcfIntrinsic > 0) {
    valComponents.push({ value: dcfIntrinsic, weight: isFinancialSector ? 0.25 : 0.42 });
  }
  if (twoStageFair && twoStageFair > 0) {
    valComponents.push({ value: twoStageFair, weight: isFinancialSector ? 0.28 : 0.22 });
  }
  if (ddmFair && ddmFair > 0) {
    valComponents.push({ value: ddmFair, weight: isFinancialSector ? 0.22 : 0.16 });
  }
  if (residualFair && residualFair > 0) {
    valComponents.push({ value: residualFair, weight: isFinancialSector ? 0.25 : 0.10 });
  } else if (apvFair && apvFair > 0) {
    valComponents.push({ value: apvFair, weight: 0.10 });
  } else if (ownerFair && ownerFair > 0) {
    valComponents.push({ value: ownerFair, weight: 0.10 });
  }

  let blendedFairValueIdr: number | null = null;
  if (valComponents.length > 0) {
    const wSum = valComponents.reduce((s, c) => s + c.weight, 0);
    blendedFairValueIdr = Math.round(valComponents.reduce((s, c) => s + c.value * c.weight, 0) / wSum);
  }
  const blendedUpsidePct =
    blendedFairValueIdr !== null && currentPrice > 0
      ? round1(((blendedFairValueIdr - currentPrice) / currentPrice) * 100)
      : null;

  // Pillar scoring (0..100 each)
  let incomeScore = 50;
  if (revYoyPct !== null) incomeScore += clamp(revYoyPct * 1.1, -18, 20);
  if (niYoyPct !== null) incomeScore += clamp(niYoyPct * 0.9, -20, 20);
  if (netMarginPct !== null) incomeScore += netMarginPct >= 18 ? 14 : netMarginPct >= 8 ? 6 : netMarginPct < 0 ? -24 : -4;
  if (roePct !== null) incomeScore += roePct >= 16 ? 12 : roePct >= 10 ? 5 : -10;
  incomeScore = clamp(Math.round(incomeScore), 10, 98);

  let balanceScore = 55;
  const safeDerLimit = isFinancialSector ? 7.5 : 1.0;
  if (der !== null) {
    balanceScore += der <= safeDerLimit * 0.6 ? 18 : der <= safeDerLimit ? 8 : der > safeDerLimit * 1.8 ? -24 : -10;
  }
  if (!isFinancialSector && currentRatio !== null) {
    balanceScore += currentRatio >= 1.5 ? 14 : currentRatio >= 1.1 ? 6 : -18;
  } else if (isFinancialSector && equityGrowthPct !== null) {
    balanceScore += equityGrowthPct >= 5 ? 12 : -5;
  }
  if (!isFinancialSector && netDebt < 0) balanceScore += 12; // Net Cash fortress
  if (qualityScore.altmanZone === 'DISTRESS') balanceScore -= 18;
  else if (qualityScore.altmanZone === 'SAFE') balanceScore += 8;
  balanceScore = clamp(Math.round(balanceScore), 10, 98);

  let cashflowScore = 50;
  if (fcfLatest !== null) {
    cashflowScore += fcfLatest > 0 ? 18 : -25;
  }
  if (cfoLatest !== null) {
    cashflowScore += cfoLatest > 0 ? 12 : -20;
  }
  if (cashConversionRatio !== null) {
    cashflowScore += cashConversionRatio >= 1.0 ? 16 : cashConversionRatio >= 0.7 ? 8 : -12;
  } else if (isFinancialSector && dividends.length > 0) {
    cashflowScore += 10;
  }
  cashflowScore = clamp(Math.round(cashflowScore), 10, 98);

  let valuationScore = 50;
  const anchorUpside = blendedUpsidePct ?? dcfUpsidePct ?? ddmUpside ?? 0;
  valuationScore += clamp(anchorUpside * 1.15, -38, 42);
  if (latestRatio?.per && latestRatio.per > 0 && latestRatio.per <= 12) valuationScore += 6;
  if (latestRatio?.per && latestRatio.per > 28) valuationScore -= 10;
  valuationScore = clamp(Math.round(valuationScore), 5, 98);

  const fundamentalComposite = Math.round(incomeScore * 0.36 + balanceScore * 0.32 + cashflowScore * 0.32);
  const convictionScore = clamp(Math.round(fundamentalComposite * 0.55 + valuationScore * 0.45), 10, 98);

  // Determine overall BUY / HOLD / SELL verdict
  let verdict: InvestmentVerdict = 'HOLD';
  let verdictLabel = 'TAHAN POSISI (HOLD)';
  let verdictShort: FundamentalNarrativeReport['verdictShort'] = 'HOLD';
  let recommendedOptionId: FundamentalDecisionOptionId = 'HOLD_DIVIDEND';

  const upsideAnchor = blendedUpsidePct ?? dcfUpsidePct ?? ddmUpside ?? 0;
  if (upsideAnchor >= 22 && fundamentalComposite >= 65 && balanceScore >= 55) {
    verdict = 'STRONG_BUY';
    verdictLabel = 'LAYAK BELI KUAT (STRONG BUY)';
    verdictShort = 'STRONG BUY';
    recommendedOptionId = 'BUY_ACCUMULATE';
  } else if (upsideAnchor >= 10 && fundamentalComposite >= 55) {
    verdict = 'BUY';
    verdictLabel = 'LAYAK BELI / AKUMULASI (BUY)';
    verdictShort = 'BUY';
    recommendedOptionId = 'BUY_ACCUMULATE';
  } else if (upsideAnchor <= -20 || (fundamentalComposite < 45 && upsideAnchor < -5) || (fcfLatest !== null && fcfLatest < 0 && der !== null && der > (isFinancialSector ? 10 : 2.0))) {
    verdict = 'SELL';
    verdictLabel = 'KURANGI / JUAL (SELL)';
    verdictShort = 'SELL';
    recommendedOptionId = 'TRIM_EXIT_TO_CASH';
  } else if (upsideAnchor <= -8 || fundamentalComposite < 50) {
    verdict = 'TRIM_SELL';
    verdictLabel = 'JUAL SEBAGIAN / TAKE PROFIT (TRIM)';
    verdictShort = 'TRIM / SELL';
    recommendedOptionId = 'TRIM_EXIT_TO_CASH';
  } else {
    verdict = 'HOLD';
    verdictLabel = 'TAHAN POSISI (HOLD)';
    verdictShort = 'HOLD';
    recommendedOptionId = 'HOLD_DIVIDEND';
  }

  // Pillar summaries
  const latestDivDps = dividends[0]?.dps ?? null;
  const divYieldPct =
    latestRatio?.dividendYieldPct ?? (latestDivDps && currentPrice > 0 ? (latestDivDps / currentPrice) * 100 : null);

  const pillars: StatementPillarSummary[] = [
    {
      id: 'INCOME',
      title: 'Laba Rugi (Income Statement)',
      statusLabel: incomeScore >= 70 ? 'EKSPANSIF & PROFITABEL' : incomeScore >= 50 ? 'STABIL MODERAT' : 'MARGIN TERTEKAN',
      tone: incomeScore >= 70 ? 'positive' : incomeScore >= 50 ? 'warning' : 'negative',
      headlineMetric: `Net Margin ${netMarginPct !== null ? `${netMarginPct.toFixed(1)}%` : '—'} · ROE ${roePct !== null ? `${roePct.toFixed(1)}%` : '—'}`,
      subMetrics: `Rev YoY: ${fmtSignedPct(revYoyPct)} · Laba YoY: ${fmtSignedPct(niYoyPct)}`,
      interpretation:
        revYoyPct !== null && revYoyPct >= 5
          ? `Top-line tumbuh ${fmtSignedPct(revYoyPct)} dengan daya serap margin laba bersih ${netMarginPct?.toFixed(1) ?? '—'}%.`
          : `Pertumbuhan pendapatan (${fmtSignedPct(revYoyPct)}) menuntut efisiensi beban operasional agar ROE bertahan.`,
    },
    {
      id: 'BALANCE',
      title: 'Neraca (Balance Sheet)',
      statusLabel: balanceScore >= 72 ? 'NERACA BENTENG (FORTRESS)' : balanceScore >= 52 ? 'SOLVENSI TERKENDALI' : 'LEVERAGE BERISIKO',
      tone: balanceScore >= 72 ? 'positive' : balanceScore >= 52 ? 'warning' : 'negative',
      headlineMetric: `DER ${fmtRatio(der)} · ${!isFinancialSector && netDebt < 0 ? 'Net Cash' : 'Net Debt'} ${formatCompactIDR(Math.abs(netDebt))}`,
      subMetrics: isFinancialSector
        ? `Ekuitas: ${formatCompactIDR(equityLatest)} · Aset: ${formatCompactIDR(assetsLatest)}`
        : `Current Ratio: ${fmtRatio(currentRatio)} · Altman Z: ${qualityScore.altmanZScore?.toFixed(2) ?? '—'}`,
      interpretation:
        isFinancialSector
          ? 'Struktur liabilitas didominasi dana pihak ketiga (DPK); kesehatan neraca dinilai dari pertumbuhan ekuitas dan kecukupan modal.'
          : netDebt < 0
            ? 'Posisi kas melampaui total utang berbunga (Net Cash), memberi bantalan kuat saat suku bunga tinggi.'
            : der !== null && der > 1.5
              ? 'Rasio utang berbunga relatif tinggi sehingga sensitif terhadap kenaikan cost of debt.'
              : 'Rasio solvabilitas dan likuiditas jangka pendek berada pada koridor aman.',
    },
    {
      id: 'CASHFLOW',
      title: 'Arus Kas (Cash Flow)',
      statusLabel: cashflowScore >= 70 ? 'CASH COW BERKUALITAS' : cashflowScore >= 50 ? 'ARUS KAS CUKUP' : 'DEFISIT / BURN CASH',
      tone: cashflowScore >= 70 ? 'positive' : cashflowScore >= 50 ? 'warning' : 'negative',
      headlineMetric: `FCF ${formatCompactIDR(fcfLatest)} · CFO ${formatCompactIDR(cfoLatest)}`,
      subMetrics: `Cash Conversion: ${cashConversionRatio !== null ? `${(cashConversionRatio * 100).toFixed(0)}%` : '—'} · CapEx: ${formatCompactIDR(capexLatestAbs)}`,
      interpretation:
        cashConversionRatio !== null && cashConversionRatio >= 0.9
          ? 'Laba akuntansi terkonversi kuat menjadi uang tunai nyata (CFO >= 90% Net Income) untuk mendanai dividen dan ekspansi.'
          : fcfLatest !== null && fcfLatest <= 0
            ? 'Free Cash Flow negatif menandakan belanja modal/modal kerja masih menyedot kas lebih besar daripada arus kas operasi.'
            : 'Generasi arus kas memadai untuk membiayai operasi rutin sekaligus menjaga ruang dividen.',
    },
    {
      id: 'VALUATION',
      title: 'Valuasi (DCF & DDM)',
      statusLabel:
        (blendedUpsidePct ?? 0) >= 12
          ? 'UNDERVALUED (DISKON)'
          : (blendedUpsidePct ?? 0) <= -12
            ? 'OVERVALUED (PREMIUM)'
            : 'FAIRLY VALUED (WAJAR)',
      tone: (blendedUpsidePct ?? 0) >= 12 ? 'positive' : (blendedUpsidePct ?? 0) <= -12 ? 'negative' : 'warning',
      headlineMetric: `Blended Fair Value ${formatIDR(blendedFairValueIdr)} (${fmtSignedPct(blendedUpsidePct)})`,
      subMetrics: `DCF: ${formatIDR(dcfIntrinsic)} · DDM: ${formatIDR(ddmFair)} · Div. Yield: ${divYieldPct !== null ? `${divYieldPct.toFixed(2)}%` : '—'}`,
      interpretation:
        blendedUpsidePct !== null && blendedUpsidePct >= 10
          ? `Harga pasar Rp ${currentPrice.toLocaleString('id-ID')} masih diperdagangkan di bawah nilai intrinsik konsensus DCF & DDM.`
          : blendedUpsidePct !== null && blendedUpsidePct <= -10
            ? 'Harga saat ini sudah mendiskon ekspektasi pertumbuhan tinggi, menyisakan Margin of Safety negatif.'
            : 'Valuasi pasar sejajar dengan nilai wajar fundamental; return ke depan akan bertumpu pada pertumbuhan laba & dividen.',
    },
  ];

  // Dampak terhadap Keuangan Perusahaan & Dampak terhadap Bisnis Perusahaan
  const companyFinancialImpact: CompanyImpactAnalysis = {
    title: 'Dampak Terhadap Kesehatan Keuangan Perusahaan (Corporate Finance)',
    tone: balanceScore >= 65 && cashflowScore >= 60 ? 'positive' : balanceScore < 48 || cashflowScore < 45 ? 'negative' : 'warning',
    summary:
      balanceScore >= 65 && cashflowScore >= 60
        ? `Kombinasi profitabilitas (ROE ${roePct?.toFixed(1) ?? '—'}%) dan generasi kas (FCF ${formatCompactIDR(fcfLatest)}) menciptakan kemandirian pendanaan (self-funding capacity) yang solid tanpa ketergantungan berlebih pada utang baru atau dilusi ekuitas.`
        : `Tekanan pada arus kas bebas (FCF ${formatCompactIDR(fcfLatest)}) atau beban leverage (DER ${fmtRatio(der)}) berpotensi mempersempit ruang ekspansi internal sehingga manajemen harus ekstra disiplin menjaga working capital dan struktur biaya bunga.`,
    bullets: [
      `Likuiditas & Solvabilitas: ${
        isFinancialSector
          ? `Sebagai emiten jasa keuangan, rasio DER ${fmtRatio(der)} mencerminkan penghimpunan dana nasabah dengan dukungan ekuitas ${formatCompactIDR(equityLatest)} (${equityGrowthPct !== null ? fmtSignedPct(equityGrowthPct) + ' YoY' : 'stabil'}).`
          : netDebt < 0
            ? `Status Net Cash sebesar ${formatCompactIDR(Math.abs(netDebt))} (Kas ${formatCompactIDR(cashLatest)} vs Utang ${formatCompactIDR(debtLatest)}) membebaskan perusahaan dari risiko refinancing suku bunga tinggi.`
            : `Net Debt ${formatCompactIDR(netDebt)} dengan Current Ratio ${fmtRatio(currentRatio)} menuntut arus kas operasi yang konsisten untuk melunasi kewajiban jatuh tempo.`
      }`,
      `Kualitas Laba & Kapasitas Dividen: ${
        cashConversionRatio !== null
          ? `Rasio CFO/Net Income sebesar ${(cashConversionRatio * 100).toFixed(0)}% menandakan ${cashConversionRatio >= 0.85 ? 'laba berkualitas tunai tinggi sehingga dividend payout' : 'konversi kas masih tertahan piutang/persediaan sehingga dividend payout'} (${latestRatio?.payoutRatioPct?.toFixed(1) ?? '—'}%) perlu dipantau ketat.`
          : `Kapasitas pembayaran dividen (yield ${divYieldPct?.toFixed(2) ?? '—'}%, DPS ${formatIDR(latestDivDps)}) bertumpu pada stabilitas laba bersih ${formatCompactIDR(niLatest)}.`
      }`,
      `Efisiensi Alokasi Modal: ${
        roicPct !== null
          ? `ROIC ${roicPct.toFixed(1)}% dibandingkan WACC asumsi ${(valuationAssumptions?.waccPct ?? 10.5).toFixed(1)}% menunjukkan perusahaan ${roicPct > (valuationAssumptions?.waccPct ?? 10.5) ? 'menciptakan nilai ekonomi positif (Economic Value Added > 0)' : 'belum menghasilkan spread pengembalian di atas biaya modalnya'}.`
          : `ROE sebesar ${roePct?.toFixed(1) ?? '—'}% vs Cost of Equity ${(valuationAssumptions?.costOfEquityPct ?? 11.0).toFixed(1)}% menjadi tolok ukur penciptaan nilai bagi pemegang saham.`
      }`,
    ],
  };

  const marginTrendDesc =
    grossMarginPct !== null && prevGrossMarginPct !== null
      ? grossMarginPct >= prevGrossMarginPct
        ? `naik +${(grossMarginPct - prevGrossMarginPct).toFixed(1)} bps/pp ke ${grossMarginPct.toFixed(1)}%`
        : `terkoreksi ${(grossMarginPct - prevGrossMarginPct).toFixed(1)} pp ke ${grossMarginPct.toFixed(1)}%`
      : grossMarginPct !== null
        ? `berada di level ${grossMarginPct.toFixed(1)}%`
        : `stabil di sektor ${sectorName}`;

  const companyBusinessImpact: CompanyImpactAnalysis = {
    title: 'Dampak Terhadap Operasional & Daya Saing Bisnis (Economic Moat)',
    tone: incomeScore >= 65 ? 'positive' : incomeScore < 48 ? 'negative' : 'warning',
    summary:
      incomeScore >= 65
        ? `Kinerja pendapatan (${fmtSignedPct(revYoyPct)} YoY) yang disertai stabilitas margin menegaskan posisi tawar (pricing power) dan efisiensi operasional ${symbol} di industri ${sectorName}.`
        : `Perlambatan pertumbuhan atau penyempitan margin mengindikasikan persaingan harga lebih ketat atau kenaikan biaya input yang memaksa ${symbol} berinovasi pada bauran produk dan pengendalian opex.`,
    bullets: [
      `Pricing Power & Margin Kotor: Gross Margin ${marginTrendDesc}, mencerminkan ${grossMarginPct !== null && grossMarginPct >= 30 ? 'kekuatan merek/skala ekonomi untuk meneruskan inflasi biaya ke pelanggan' : 'struktur bisnis bervolume tinggi dengan sensitivitas terhadap harga komoditas atau biaya bahan baku'}.`,
      `Skala Operasi & Efisiensi: Operating Margin ${opMarginPct !== null ? `${opMarginPct.toFixed(1)}%` : '—'} dan Net Margin ${netMarginPct !== null ? `${netMarginPct.toFixed(1)}%` : '—'} memperlihatkan seberapa lincah manajemen menjaga produktivitas tenaga kerja serta biaya distribusi.`,
      `Reinvestasi Pertumbuhan (CapEx): ${
        capexIntensityPct !== null
          ? `Perusahaan menginvestasikan kembali ${capexIntensityPct.toFixed(0)}% dari arus kas operasinya ke CapEx (${formatCompactIDR(capexLatestAbs)}), menjaga kapasitas ekspansi jangka panjang tanpa menggerus daya saing.`
          : `Posisi pangsa pasar di sektor ${sectorName} didukung oleh siklus modal kerja dan belanja modal yang terukur.`
      }`,
    ],
  };

  // 4-Stage Progressive Narrative (Descriptive -> Diagnostic -> Predictive -> Prescriptive)
  const waccAssump = valuationAssumptions?.waccPct ?? 10.5;
  const g5yAssump = valuationAssumptions?.growth5yPct ?? 9.0;
  const tgAssump = valuationAssumptions?.terminalGrowthPct ?? 4.0;
  const keAssump = valuationAssumptions?.costOfEquityPct ?? 11.0;

  const stages: FundamentalNarrativeStage[] = [
    {
      id: 'descriptive',
      stepNumber: '01',
      title: 'Descriptive Analysis — Potret Laba Rugi, Neraca, Arus Kas & Posisi Harga',
      subtitle: 'What Happened? (Fakta Laporan Keuangan & Valuasi)',
      headline: `${symbol} membukukan pendapatan ${formatCompactIDR(revLatest)} dan laba bersih ${formatCompactIDR(niLatest)} pada FY${latestFiscalYear}, sementara harga pasar ${formatIDR(currentPrice)} berada ${blendedUpsidePct !== null ? (blendedUpsidePct >= 0 ? `${blendedUpsidePct.toFixed(1)}% di bawah` : `${Math.abs(blendedUpsidePct).toFixed(1)}% di atas`) : 'di sekitar'} estimasi nilai wajar blended.`,
      paragraphs: [
        `Dari sisi Laporan Laba Rugi (Income Statement), ${companyName} (${symbol}) mencatat pendapatan ${formatCompactIDR(revLatest)} (${fmtSignedPct(revYoyPct)} YoY${revCagrPct !== null ? `, CAGR historis ${revCagrPct.toFixed(1)}%` : ''}) dan laba bersih ${formatCompactIDR(niLatest)} (${fmtSignedPct(niYoyPct)} YoY). Profitabilitas terjaga dengan Net Margin ${netMarginPct?.toFixed(1) ?? '—'}% dan Return on Equity (ROE) ${roePct?.toFixed(1) ?? '—'}%.`,
        `Dari sisi Neraca & Arus Kas (Balance Sheet & Cash Flow), total aset mencapai ${formatCompactIDR(assetsLatest)} dengan ekuitas ${formatCompactIDR(equityLatest)} dan rasio utang terhadap ekuitas (DER) ${fmtRatio(der)}. Arus kas operasi (CFO) tercatat ${formatCompactIDR(cfoLatest)} dan setelah dikurangi CapEx menghasilkan Free Cash Flow (FCF) sebesar ${formatCompactIDR(fcfLatest)}. Pada papan valuasi, saham diperdagangkan di PER ${fmtRatio(latestRatio?.per, 'x', 1)}, PBV ${fmtRatio(latestRatio?.pbv)}, dan Dividend Yield ${divYieldPct?.toFixed(2) ?? '—'}%.`,
      ],
      evidenceMetrics: [
        { label: `Laba Bersih FY${latestFiscalYear}`, value: formatCompactIDR(niLatest), tone: (niYoyPct ?? 0) >= 0 ? 'positive' : 'negative' },
        { label: 'Free Cash Flow (FCF)', value: formatCompactIDR(fcfLatest), tone: (fcfLatest ?? 0) > 0 ? 'positive' : 'negative' },
        { label: 'Nilai Wajar DCF Base', value: formatIDR(dcfIntrinsic), tone: (dcfMosPct ?? -1) >= 0 ? 'positive' : 'warning' },
        { label: 'Nilai Wajar DDM', value: formatIDR(twoStageFair ?? ddmFair), tone: (twoStageUpside ?? ddmUpside ?? -1) >= 0 ? 'positive' : 'warning' },
      ],
      persuasiveTakeaway: `Secara deskriptif, angka historis FY${latestFiscalYear} memberi fondasi fakta yang jernih: apakah pertumbuhan laba ${symbol} benar-benar ditopang uang tunai nyata (FCF) dan seberapa jauh diskon harga pasar terhadap nilai wajar DCF & DDM.`,
    },
    {
      id: 'diagnostic',
      stepNumber: '02',
      title: 'Diagnostic Analysis — Akar Kualitas Fundamental & Dampak Finansial-Bisnis',
      subtitle: 'Why It Happened? (Diagnosis Kualitas Laba, Solvensi & Moat)',
      headline: `Skor kualitas Piotroski F-Score ${qualityScore.piotroskiFScore ?? '—'}/9 mengungkap ${incomeScore >= 65 && cashflowScore >= 60 ? 'keselarasan sehat antara ekspansi bisnis dan ketahanan kas' : 'titik friksi antara pertumbuhan akuntansi dan struktur modal/kas'}.`,
      paragraphs: [
        `Mengapa performa tersebut terjadi? Dari kacamata keuangan perusahaan (Corporate Finance), rasio konversi kas (CFO/Net Income) berada di ${cashConversionRatio !== null ? `${(cashConversionRatio * 100).toFixed(0)}%` : 'level moderat'}, membuktikan bahwa profitabilitas ${cashConversionRatio !== null && cashConversionRatio >= 0.9 ? 'bukan sekadar laba di atas kertas (accrual), melainkan uang tunai riil yang siap mendanai dividen dan pelunasan utang' : 'masih sebagian terserap ke piutang, persediaan, atau siklus modal kerja sehingga manajemen harus menjaga buffer likuiditas'}. ${!isFinancialSector && qualityScore.altmanZScore ? `Altman Z-Score sebesar ${qualityScore.altmanZScore.toFixed(2)} menempatkan neraca pada zona ${qualityScore.altmanZone}.` : ''}`,
        `Dampak terhadap bisnis perusahaan (Business Operations): Gross Margin ${marginTrendDesc} bersama Operating Margin ${opMarginPct?.toFixed(1) ?? '—'}% mencerminkan ${incomeScore >= 65 ? 'pricing power dan efisiensi biaya yang melindungi pangsa pasar dari tekanan kompetitor' : 'tantangan pada biaya pokok atau kompetisi harga yang menguji efektivitas strategi komersial perusahaan'}. Meanwhile, pada model Reverse DCF, pasar saat ini mem-price-in ekspektasi pertumbuhan FCF sekitar ${extendedSuite?.reverseDcf.impliedGrowth5yPct !== null && extendedSuite?.reverseDcf.impliedGrowth5yPct !== undefined ? `${extendedSuite.reverseDcf.impliedGrowth5yPct.toFixed(1)}%/tahun` : `${g5yAssump.toFixed(1)}%/tahun`} — membandingkannya dengan historis ${fmtSignedPct(revYoyPct)} memperjelas apakah ekspektasi pasar terlalu optimistis atau justru pesimistis.`,
      ],
      evidenceMetrics: [
        { label: 'Piotroski F-Score', value: qualityScore.piotroskiFScore !== null ? `${qualityScore.piotroskiFScore}/9` : '—', tone: (qualityScore.piotroskiFScore ?? 0) >= 6 ? 'positive' : 'warning' },
        { label: 'Cash Conversion', value: cashConversionRatio !== null ? `${(cashConversionRatio * 100).toFixed(0)}%` : '—', tone: (cashConversionRatio ?? 0) >= 0.85 ? 'positive' : 'warning' },
        { label: isFinancialSector ? 'Solvensi (DER Bank)' : 'Altman Z-Score', value: isFinancialSector ? fmtRatio(der) : qualityScore.altmanZScore?.toFixed(2) ?? '—', tone: balanceScore >= 65 ? 'positive' : 'warning' },
        { label: 'Reverse DCF Implied', value: extendedSuite?.reverseDcf.impliedGrowth5yPct !== null && extendedSuite?.reverseDcf.impliedGrowth5yPct !== undefined ? `${extendedSuite.reverseDcf.impliedGrowth5yPct.toFixed(1)}%` : '—', tone: 'neutral' },
      ],
      persuasiveTakeaway: `Diagnosis ini memastikan kita tidak terjebak "value trap": saham murah hanya layak dikoleksi bila konversi kas nyata, struktur neraca solven, dan moat operasional bisnisnya masih utuh.`,
    },
    {
      id: 'predictive',
      stepNumber: '03',
      title: 'Predictive Analysis — Proyeksi Arus Kas DCF (Bear–Bull) & Jalur Dividen DDM',
      subtitle: 'What Could Happen? (Simulasi Nilai Intrinsik Multi-Skenario)',
      headline: `Rentang nilai intrinsik DCF membentang dari ${formatIDR(bearDcf?.intrinsicValuePerShare ?? dcfIntrinsic)} (Bear) hingga ${formatIDR(bullDcf?.intrinsicValuePerShare ?? dcfIntrinsic)} (Bull), dengan jangkar DDM 2-Tahap di ${formatIDR(twoStageFair ?? ddmFair)}.`,
      paragraphs: [
        `Dengan asumsi base-case pertumbuhan FCF 5 tahun ${g5yAssump.toFixed(1)}%, WACC ${waccAssump.toFixed(1)}%, dan terminal growth ${tgAssump.toFixed(1)}%, model DCF menghasilkan nilai intrinsik ${formatIDR(dcfIntrinsic)} per saham (Margin of Safety ${fmtSignedPct(dcfMosPct)}). Jika kondisi makro mendorong biaya modal naik atau pertumbuhan melambat ke skenario Bear, nilai wajar bergeser ke ${formatIDR(bearDcf?.intrinsicValuePerShare ?? null)}; sebaliknya dalam skenario Bull efisiensi margin mengangkat valuasi menuju ${formatIDR(bullDcf?.intrinsicValuePerShare ?? null)}.`,
        `Bagi investor berorientasi arus kas pemegang saham, Dividend Discount Model (Ke ${keAssump.toFixed(1)}%) mengestimasi nilai wajar Gordon DDM di ${formatIDR(ddmFair)} dan Two-Stage DDM di ${formatIDR(twoStageFair)} (APV ${formatIDR(apvFair)}). Menggabungkan seluruh model yang valid menghasilkan konsensus Blended Fair Value ${formatIDR(blendedFairValueIdr)} (${fmtSignedPct(blendedUpsidePct)} dibanding harga pasar ${formatIDR(currentPrice)}).`,
      ],
      evidenceMetrics: [
        { label: 'DCF Bear → Bull', value: `${formatIDR(bearDcf?.intrinsicValuePerShare ?? dcfIntrinsic)} – ${formatIDR(bullDcf?.intrinsicValuePerShare ?? dcfIntrinsic)}`, tone: 'neutral' },
        { label: 'Margin of Safety DCF', value: fmtSignedPct(dcfMosPct), tone: (dcfMosPct ?? -1) >= 10 ? 'positive' : (dcfMosPct ?? 0) < 0 ? 'negative' : 'warning' },
        { label: '2-Stage DDM Upside', value: fmtSignedPct(twoStageUpside ?? ddmUpside), tone: (twoStageUpside ?? ddmUpside ?? -1) >= 5 ? 'positive' : 'warning' },
        { label: 'Blended Fair Value', value: `${formatIDR(blendedFairValueIdr)} (${fmtSignedPct(blendedUpsidePct)})`, tone: (blendedUpsidePct ?? 0) >= 10 ? 'positive' : (blendedUpsidePct ?? 0) <= -10 ? 'negative' : 'warning' },
      ],
      persuasiveTakeaway: `Proyeksi prediktif membantu Anda melihat asimetri risk-reward: seberapa besar potensi upside menuju nilai wajar dibanding risiko penurunan menuju skenario Bear.`,
    },
    {
      id: 'prescriptive',
      stepNumber: '04',
      title: `Prescriptive Recommendation — Putusan ${verdictShort} & Dampak ke Portofolio`,
      subtitle: 'What Should We Do? (Keputusan Investasi & Sizing Eksak)',
      headline: `Keputusan Terkalibrasi: ${verdictLabel} (Skor Keyakinan ${convictionScore}/100) — ${recommendedOptionId === 'BUY_ACCUMULATE' ? 'disarankan akumulasi bertahap saat masih ada Margin of Safety.' : recommendedOptionId === 'HOLD_DIVIDEND' ? 'pertahankan posisi untuk compounding ROE dan arus dividen.' : 'kurangi bobot untuk mengunci profit dan meredam risiko valuasi premium.'}`,
      paragraphs: [
        `Apakah ${symbol} layak untuk dibeli, hold, atau jual? Berdasarkan sintesis fundamental (skor ${fundamentalComposite}/100) dan valuasi DCF/DDM (skor ${valuationScore}/100), ${symbol} memperoleh rekomendasi **${verdictLabel}**. ${
          verdict === 'STRONG_BUY' || verdict === 'BUY'
            ? `Margin of Safety positif (${fmtSignedPct(blendedUpsidePct)}) berpadu dengan ketahanan finansial memberi peluang entry/akumulasi yang menarik.`
            : verdict === 'HOLD'
              ? `Harga pasar sudah relatif mendekati nilai wajarnya (${fmtSignedPct(blendedUpsidePct)}), namun kualitas fundamental dan dividend yield (${divYieldPct?.toFixed(2) ?? '—'}%) tetap layak dipertahankan sebagai jangkar portofolio.`
              : `Harga pasar sudah melampaui nilai wajar fundamental (${fmtSignedPct(blendedUpsidePct)}) atau fundamental mengalami tekanan arus kas, sehingga risk-reward tidak lagi memadai untuk menambah risiko.`
        }`,
        `Di panel "Pilihan Keputusan & Simulasi Dampak ke Portofolio" tepat di bawah ini, Anda bisa membandingkan 4 jalur eksekusi konkret (Akumulasi Beli, Hold & Koleksi Dividen, Rebalance ke Bobot Ideal, atau Trim ke Kas RDN) lengkap dengan kalkulasi perubahan bobot sektor, Beta portofolio, ROE tertimbang, dan Dividend Yield portofolio Anda secara real-time.`,
      ],
      evidenceMetrics: [
        { label: 'Rekomendasi Utama', value: verdictShort, tone: verdict === 'STRONG_BUY' || verdict === 'BUY' ? 'positive' : verdict === 'HOLD' ? 'warning' : 'negative' },
        { label: 'Skor Fundamental', value: `${fundamentalComposite}/100`, tone: fundamentalComposite >= 65 ? 'positive' : fundamentalComposite >= 50 ? 'warning' : 'negative' },
        { label: 'Skor Valuasi', value: `${valuationScore}/100`, tone: valuationScore >= 60 ? 'positive' : valuationScore >= 45 ? 'warning' : 'negative' },
        { label: 'Conviction Index', value: `${convictionScore}/100`, tone: convictionScore >= 65 ? 'positive' : convictionScore >= 50 ? 'warning' : 'negative' },
      ],
      persuasiveTakeaway: `Jangan memisahkan analisis laporan keuangan dari ukuran posisi (position sizing): pilih opsi strategi di bawah agar eksekusi ${symbol} terukur terhadap kesehatan seluruh portofolio Anda.`,
    },
  ];

  // Portfolio context baseline
  const hasPortfolioContext = Boolean(activePortfolio && activePortfolio.summary.totalValue > 0);
  const portfolioName = activePortfolio?.name ?? 'Portofolio Simulasi (Benchmark Basket)';
  const totalValueIdr =
    hasPortfolioContext && activePortfolio ? Math.round(activePortfolio.summary.totalValue) : 100_000_000;

  const baseWeights: Record<string, number> = {};
  if (hasPortfolioContext && activePortfolio) {
    for (const h of activePortfolio.summary.holdings) {
      baseWeights[h.symbol] = Math.max(0, h.weightPct ?? 0);
    }
  } else {
    // Fallback diversified IDX basket if user has no funded portfolio yet
    const fallbackSyms = ['BBCA', 'TLKM', 'ASII'].filter((s) => s !== symbol).slice(0, 2);
    fallbackSyms.forEach((s) => {
      baseWeights[s] = 25;
    });
    baseWeights[symbol] = 20;
  }

  const eqSum = Object.values(baseWeights).reduce((s, v) => s + v, 0);
  const cashWeightBeforePct = Math.max(0, round1(100 - eqSum));
  const currentWeightPct = round1(baseWeights[symbol] ?? 0);
  const stockBeta = stock?.beta1y ?? 1.0;

  const baseStats = computePortfolioSnapshotStats(
    baseWeights,
    stocksUniverse,
    symbol,
    blendedUpsidePct,
    roePct,
    divYieldPct,
    stockBeta,
    sectorName
  );

  // Build 4 strategic decision options with exact before vs after portfolio simulation
  const buildOptionImpact = (targetAssetWeight: number): PortfolioFundamentalImpact => {
    const maxReachable = Math.max(currentWeightPct, Math.min(60, round1(currentWeightPct + cashWeightBeforePct)));
    const clampedTarget = clamp(round1(targetAssetWeight), 0, maxReachable);
    const deltaW = round1(clampedTarget - currentWeightPct);
    const nextWeights = { ...baseWeights, [symbol]: clampedTarget };
    const nextCash = clamp(round1(cashWeightBeforePct - deltaW), 0, 100);

    const afterStats = computePortfolioSnapshotStats(
      nextWeights,
      stocksUniverse,
      symbol,
      blendedUpsidePct,
      roePct,
      divYieldPct,
      stockBeta,
      sectorName
    );

    const estTradeIdr = Math.round((Math.abs(deltaW) / 100) * totalValueIdr);
    const tradeDirection: PortfolioFundamentalImpact['tradeDirection'] =
      Math.abs(deltaW) < 0.2 ? 'HOLD' : deltaW > 0 ? 'BUY' : 'SELL';

    const concLabel: PortfolioFundamentalImpact['concentrationRiskLabel'] =
      clampedTarget > 25 || afterStats.sectorWeightPct > 45
        ? 'TERKONSENTRASI TINGGI'
        : clampedTarget >= 8 && afterStats.sectorWeightPct <= 38
          ? 'DIVERSIFIKASI BAIK'
          : 'PROPORSIONAL';

    return {
      assetWeightBeforePct: currentWeightPct,
      assetWeightAfterPct: clampedTarget,
      cashWeightBeforePct,
      cashWeightAfterPct: nextCash,
      sectorWeightBeforePct: baseStats.sectorWeightPct,
      sectorWeightAfterPct: afterStats.sectorWeightPct,
      estimatedTradeValueIdr: estTradeIdr,
      tradeDirection: Math.abs(deltaW) >= 0.2 && currentWeightPct > 0 && clampedTarget > 0 && Math.abs(deltaW) <= 5 ? 'REBALANCE' : tradeDirection,
      portfolioBetaBefore: baseStats.beta,
      portfolioBetaAfter: afterStats.beta,
      portfolioDivYieldBeforePct: baseStats.divYieldPct,
      portfolioDivYieldAfterPct: afterStats.divYieldPct,
      portfolioWeightedRoeBeforePct: baseStats.weightedRoePct,
      portfolioWeightedRoeAfterPct: afterStats.weightedRoePct,
      portfolioUpsideBeforePct: baseStats.upsidePct,
      portfolioUpsideAfterPct: afterStats.upsidePct,
      concentrationRiskLabel: concLabel,
    };
  };

  // Option 1: Buy / Accumulate (+3..8% weight funded from available cash without shrinking existing weight)
  const addStep =
    cashWeightBeforePct >= 2
      ? Math.min(8, Math.max(3, round1(cashWeightBeforePct * 0.5)))
      : 0;
  const buyTargetW = Math.min(55, round1(currentWeightPct + addStep));
  // Option 2: Hold current position
  const holdTargetW = currentWeightPct;
  // Option 3: Rebalance to disciplined institutional core weight (12% when strong, 8% moderate, 5% weak)
  const idealCoreW = convictionScore >= 70 ? 15 : convictionScore >= 55 ? 10 : 5;
  // Option 4: Trim / Take Profit (halve position or reduce to 0% if SELL)
  const trimTargetW =
    verdict === 'SELL' ? 0 : Math.max(0, round1(currentWeightPct * 0.4));

  const buyImpact = buildOptionImpact(buyTargetW);
  const holdImpact = buildOptionImpact(holdTargetW);
  const rebalanceImpact = buildOptionImpact(idealCoreW);
  const trimImpact = buildOptionImpact(trimTargetW);

  const suitabilityFor = (id: FundamentalDecisionOptionId): { suit: FundamentalDecisionOption['suitability']; label: string } => {
    if (id === recommendedOptionId) return { suit: 'RECOMMENDED', label: 'REKOMENDASI UTAMA' };
    if (
      (id === 'BUY_ACCUMULATE' && (verdict === 'SELL' || verdict === 'TRIM_SELL')) ||
      (id === 'TRIM_EXIT_TO_CASH' && (verdict === 'STRONG_BUY' || verdict === 'BUY'))
    ) {
      return { suit: 'CAUTIONARY', label: 'PERLU KEHATI-HATIAN' };
    }
    return { suit: 'ALTERNATIVE', label: 'OPSI ALTERNATIF' };
  };

  const options: FundamentalDecisionOption[] = [
    {
      id: 'BUY_ACCUMULATE',
      title: currentWeightPct > 0 ? `Beli / Tambah Posisi (Accumulate) ${symbol}` : `Buka Posisi Baru (Initiate Buy) ${symbol}`,
      shortActionLabel: `Accumulate ${symbol}`,
      suitability: suitabilityFor('BUY_ACCUMULATE').suit,
      suitabilityLabel: suitabilityFor('BUY_ACCUMULATE').label,
      rationale:
        (blendedUpsidePct ?? 0) >= 10
          ? `Harga pasar masih menawarkan upside ${fmtSignedPct(blendedUpsidePct)} terhadap Blended Fair Value ${formatIDR(blendedFairValueIdr)} dengan fundamental skor ${fundamentalComposite}/100.`
          : `Menambah eksposur secara bertahap (DCA) jika Anda yakin skenario Bull DCF (${formatIDR(bullDcf?.intrinsicValuePerShare ?? dcfIntrinsic)}) tercapai lebih cepat.`,
      executionPlan: `Eksekusi pembelian bertahap (2–3 termin lot kelipatan 100 lembar) menggunakan dana Kas RDN hingga bobot ${symbol} mencapai ${buyImpact.assetWeightAfterPct}% (${formatCompactIDR(buyImpact.estimatedTradeValueIdr)}).`,
      riskTradeOff: `Mengurangi penyangga Kas RDN ke ${buyImpact.cashWeightAfterPct}% dan menaikkan bobot sektor ${sectorName} menjadi ${buyImpact.sectorWeightAfterPct}%.`,
      impact: buyImpact,
    },
    {
      id: 'HOLD_DIVIDEND',
      title: currentWeightPct > 0 ? `Hold Posisi & Nikmati Compounding Dividen ${symbol}` : `Pantau di Watchlist (Hold Cash / Wait Entry)`,
      shortActionLabel: currentWeightPct > 0 ? `Hold ${symbol}` : `Watchlist ${symbol}`,
      suitability: suitabilityFor('HOLD_DIVIDEND').suit,
      suitabilityLabel: suitabilityFor('HOLD_DIVIDEND').label,
      rationale:
        currentWeightPct > 0
          ? `Mempertahankan bobot ${currentWeightPct}% menjaga eksposur terhadap ROE ${roePct?.toFixed(1) ?? '—'}% dan aliran dividen tunai (${divYieldPct?.toFixed(2) ?? '—'}% yield) tanpa menambah transaksi/biaya broker.`
          : `Dengan posisi saat ini 0%, menunggu pullback ke area Margin of Safety >= 15% menjaga fleksibilitas Kas RDN.`,
      executionPlan: `Pertahankan alokasi saat ini di ${holdImpact.assetWeightAfterPct}% sambil memonitor rilis laporan keuangan kuartalan berikutnya (margin, CFO/Net Income, dan kebijakan dividen).`,
      riskTradeOff: `Jika saham mengalami re-rating cepat menuju target DCF Bull (${formatIDR(bullDcf?.intrinsicValuePerShare ?? dcfIntrinsic)}), Anda hanya menikmati upside dari porsi yang sudah ada.`,
      impact: holdImpact,
    },
    {
      id: 'REBALANCE_TARGET',
      title: `Rebalance Disiplin ke Bobot Ideal Institusional (${idealCoreW}%)`,
      shortActionLabel: `Rebalance ${idealCoreW}%`,
      suitability: suitabilityFor('REBALANCE_TARGET').suit,
      suitabilityLabel: suitabilityFor('REBALANCE_TARGET').label,
      rationale: `Menyelaraskan bobot ${symbol} menjadi ${idealCoreW}% sesuai Conviction Score (${convictionScore}/100) untuk mencegah single-stock concentration risk sekaligus mengoptimalkan ROE tertimbang portofolio.`,
      executionPlan: `${rebalanceImpact.assetWeightAfterPct >= currentWeightPct ? 'Tambah' : 'Kurangi'} eksposur sebesar ${formatCompactIDR(rebalanceImpact.estimatedTradeValueIdr)} agar bobot ${symbol} terkunci di ${rebalanceImpact.assetWeightAfterPct}% dan sektor ${sectorName} di ${rebalanceImpact.sectorWeightAfterPct}%.`,
      riskTradeOff: `Menuntut disiplin eksekusi rebalancing berkala dan menimbulkan biaya transaksi bursa minor.`,
      impact: rebalanceImpact,
    },
    {
      id: 'TRIM_EXIT_TO_CASH',
      title: verdict === 'SELL' ? `Jual / Exit Posisi & Amankan ke Kas RDN` : `Trim / Take Profit Sebagian ke Kas RDN`,
      shortActionLabel: verdict === 'SELL' ? `Sell / Exit ${symbol}` : `Trim ${symbol}`,
      suitability: suitabilityFor('TRIM_EXIT_TO_CASH').suit,
      suitabilityLabel: suitabilityFor('TRIM_EXIT_TO_CASH').label,
      rationale:
        (blendedUpsidePct ?? 0) < 0
          ? `Valuasi saat ini berada di atas nilai wajar fundamental (${fmtSignedPct(blendedUpsidePct)}), sehingga merealisasikan keuntungan ke Kas RDN melindungi portofolio dari risiko de-rating.`
          : `Mengurangi eksposur untuk menurunkan risiko sektor ${sectorName} (${baseStats.sectorWeightPct}% → ${trimImpact.sectorWeightAfterPct}%) dan menambah amunisi dry powder.`,
      executionPlan: `Kurangi posisi ${symbol} dari ${currentWeightPct}% menjadi ${trimImpact.assetWeightAfterPct}% (estimasi likuidasi ${formatCompactIDR(trimImpact.estimatedTradeValueIdr)}) dan parkir hasil penjualan di Kas RDN / instrumen likuid.`,
      riskTradeOff: `Menurunkan eksposur ROE tertimbang portofolio menjadi ${trimImpact.portfolioWeightedRoeAfterPct}% dan potensi kehilangan lanjutan rally jika sentimen pasar tetap euforia.`,
      impact: trimImpact,
    },
  ];

  const executiveHeadline = `${symbol}: ${verdictLabel} — Blended Fair Value ${formatIDR(blendedFairValueIdr)} (${fmtSignedPct(blendedUpsidePct)} vs Pasar ${formatIDR(currentPrice)})`;

  const executiveSummary =
    `Analisis terintegrasi atas Laba Rugi, Neraca, Arus Kas (FY${latestFiscalYear}), dan model valuasi DCF serta DDM menempatkan ${companyName} (${symbol}) pada rekomendasi ${verdictLabel} dengan Skor Keyakinan ${convictionScore}/100. ` +
    `Secara operasional, ${symbol} mencatat ROE ${roePct?.toFixed(1) ?? '—'}%, Net Margin ${netMarginPct?.toFixed(1) ?? '—'}%, dan FCF ${formatCompactIDR(fcfLatest)} (${cashConversionRatio !== null ? `konversi kas ${(cashConversionRatio * 100).toFixed(0)}%` : `DER ${fmtRatio(der)}`}). ` +
    `Dari sisi valuasi, konsensus DCF Base (${formatIDR(dcfIntrinsic)}) dan DDM (${formatIDR(twoStageFair ?? ddmFair)}) mengindikasikan ${blendedUpsidePct !== null && blendedUpsidePct >= 10 ? `diskon Margin of Safety ${blendedUpsidePct.toFixed(1)}% yang menarik untuk akumulasi terukur.` : blendedUpsidePct !== null && blendedUpsidePct <= -10 ? `harga sudah premium ${Math.abs(blendedUpsidePct).toFixed(1)}% di atas nilai wajar sehingga lebih bijak melakukan pengurangan bobot / take profit.` : `valuasi berada di zona wajar sehingga fokus strategi diarahkan pada kualitas dividen dan disiplin bobot portofolio.`}`;

  return {
    symbol,
    companyName,
    sectorName,
    isFinancialSector,
    generatedAtIso: new Date().toISOString(),
    verdict,
    verdictLabel,
    verdictShort,
    convictionScore,
    currentPrice,
    blendedFairValueIdr,
    blendedUpsidePct,
    dcfIntrinsicIdr: dcfIntrinsic ? Math.round(dcfIntrinsic) : null,
    dcfMosPct: dcfMosPct !== null ? round1(dcfMosPct) : null,
    ddmFairValueIdr: twoStageFair ? Math.round(twoStageFair) : ddmFair ? Math.round(ddmFair) : null,
    ddmUpsidePct: twoStageUpside ?? (ddmUpside !== null ? round1(ddmUpside) : null),
    executiveHeadline,
    executiveSummary,
    recommendedOptionId,
    hasPortfolioContext,
    portfolioName,
    portfolioTotalValueIdr: totalValueIdr,
    currentHoldingWeightPct: currentWeightPct,
    pillars,
    companyFinancialImpact,
    companyBusinessImpact,
    stages,
    options,
    provenanceDisclaimer:
      `Catatan Metodologi: Seluruh metrik laporan keuangan (Laba Rugi, Neraca, Arus Kas FY${latestFiscalYear}) dan valuasi DCF/DDM dihitung deterministik dari data database emiten dan asumsi parameter aktif (WACC ${waccAssump.toFixed(1)}%, Growth ${g5yAssump.toFixed(1)}%, Ke ${keAssump.toFixed(1)}%). Simulasi dampak portofolio bersifat pro-forma berdasarkan komposisi ${portfolioName}.`,
  };
}

export function exportFundamentalNarrativeAsMarkdown(
  report: FundamentalNarrativeReport,
  selectedOption?: FundamentalDecisionOption
): string {
  const opt =
    selectedOption ??
    report.options.find((o) => o.id === report.recommendedOptionId) ??
    report.options[0];
  const imp = opt.impact;

  const lines: string[] = [
    `# Fundamental & Valuation Narrative Analysis — ${report.symbol} (${report.companyName})`,
    `Verdict: **${report.verdictLabel}** | Conviction Score: ${report.convictionScore}/100 | Blended Fair Value: ${formatIDR(report.blendedFairValueIdr)} (${fmtSignedPct(report.blendedUpsidePct)})`,
    '',
    `## Ringkasan Eksekutif`,
    report.executiveSummary,
    '',
    `## Dampak Terhadap Keuangan Perusahaan`,
    report.companyFinancialImpact.summary,
    ...report.companyFinancialImpact.bullets.map((b) => `- ${b}`),
    '',
    `## Dampak Terhadap Bisnis & Daya Saing Perusahaan`,
    report.companyBusinessImpact.summary,
    ...report.companyBusinessImpact.bullets.map((b) => `- ${b}`),
    '',
    ...report.stages.flatMap((st) => [
      `## ${st.stepNumber}. ${st.title}`,
      `**${st.headline}**`,
      ...st.paragraphs,
      `> Intisari: ${st.persuasiveTakeaway}`,
      '',
    ]),
    `## Pilihan Strategis Terpilih: ${opt.title}`,
    `- Rencana Eksekusi: ${opt.executionPlan}`,
    `- Trade-Off Risiko: ${opt.riskTradeOff}`,
    `- Dampak Bobot ${report.symbol}: ${imp.assetWeightBeforePct}% -> ${imp.assetWeightAfterPct}% (Kas RDN: ${imp.cashWeightBeforePct}% -> ${imp.cashWeightAfterPct}%)`,
    `- Dampak Eksposur Sektor (${report.sectorName}): ${imp.sectorWeightBeforePct}% -> ${imp.sectorWeightAfterPct}%`,
    `- Dampak Portofolio: Beta ${imp.portfolioBetaBefore} -> ${imp.portfolioBetaAfter} | Div Yield ${imp.portfolioDivYieldBeforePct}% -> ${imp.portfolioDivYieldAfterPct}% | ROE Tertimbang ${imp.portfolioWeightedRoeBeforePct}% -> ${imp.portfolioWeightedRoeAfterPct}%`,
  ];

  return lines.join('\n');
}
