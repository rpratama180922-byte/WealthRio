import { calculateDCF, calculateDDM } from '../finance.ts';
import { calculateAPVValuation, calculateTwoStageDDM } from '../quantModels.ts';
import { calculateExtendedValuationSuite } from '../quantExpansion.ts';
import {
  buildIntegratedThreeStatementModel,
  computeCapmWacc,
  type RatioSnapshotInput,
  type StatementSnapshotInput,
} from '../phase1Intelligence.ts';
import type {
  BullBearDebateResult,
  DebateArgumentPoint,
  FootballFieldRange,
  ResearchRating,
  TransparentFundamentalScoreResult,
  UnifiedValuationAssumptions,
  UnifiedValuationSuiteResult,
  ValuationSensitivityGrid,
} from './types.ts';

function sanitizeCsvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Orchestrates WealthRio's existing DCF, DDM, Two-Stage DDM, APV, Reverse DCF,
 * Residual Income, Owner Earnings, Graham Floor, CAPM WACC, 3-Statement Forecast,
 * and Relative Peer Valuation into one reproducible output with Football Field & Sensitivity Grid.
 */
export function runUnifiedValuationOrchestrator(input: {
  symbol: string;
  companyName: string;
  sectorName: string;
  currentPrice: number;
  sharesOutstanding: number | null;
  asOfDate: string;
  sourceProvider: string;
  statements: StatementSnapshotInput[];
  ratiosHistory: RatioSnapshotInput[];
  latestDps: number | null;
  peerMetrics: Array<{ symbol: string; per: number | null; pbv: number | null; evEbitda: number | null }>;
  assumptions?: Partial<UnifiedValuationAssumptions>;
}): UnifiedValuationSuiteResult {
  const warnings: string[] = [];
  const sortedRatios = [...input.ratiosHistory].sort((a, b) => a.fiscalYear - b.fiscalYear);
  const latestRatio = sortedRatios[sortedRatios.length - 1];

  const sortedStmts = [...input.statements].sort((a, b) => b.fiscalYear - a.fiscalYear);
  const latestYr = sortedStmts[0]?.fiscalYear ?? latestRatio?.fiscalYear ?? 2024;
  const latestItems = new Map<string, number>();
  for (const s of sortedStmts.filter((x) => x.fiscalYear === latestYr)) {
    for (const it of s.items) {
      latestItems.set(it.lineCode, it.amount);
    }
  }

  const cash = latestItems.get('CASH') ?? latestItems.get('CASH_AND_EQUIVALENTS') ?? 0;
  const totalDebt = latestItems.get('TOTAL_DEBT') ?? latestItems.get('SHORT_TERM_DEBT') ?? 0;
  const netDebt = totalDebt - cash;
  const revenue =
    latestItems.get('REVENUE') ??
    latestItems.get('TOTAL_REVENUE') ??
    latestItems.get('NET_INTEREST_INCOME') ??
    0;
  const netIncome = latestItems.get('NET_INCOME') ?? null;
  const ocf = latestItems.get('CFO') ?? latestItems.get('OPERATING_CASH_FLOW') ?? null;
  const capex = latestItems.get('CAPEX') ?? null;
  const totalEquity = latestItems.get('TOTAL_EQUITY') ?? latestItems.get('EQUITY') ?? null;
  const ppe = latestItems.get('PPE') ?? latestItems.get('NET_PPE') ?? (totalEquity ? totalEquity * 0.45 : 0);
  const curAssets = latestItems.get('CURRENT_ASSETS') ?? (totalEquity ? totalEquity * 0.35 : 0);
  const curLiab = latestItems.get('CURRENT_LIABILITIES') ?? (totalEquity ? totalEquity * 0.25 : 0);

  const fcf =
    latestRatio?.freeCashFlow ??
    (ocf !== null && capex !== null ? ocf - Math.abs(capex) : null);

  const eps =
    latestRatio?.per && latestRatio.per > 0 && input.currentPrice > 0
      ? input.currentPrice / latestRatio.per
      : netIncome !== null && input.sharesOutstanding && input.sharesOutstanding > 0
        ? netIncome / input.sharesOutstanding
        : null;
  const bvps =
    latestRatio?.pbv && latestRatio.pbv > 0 && input.currentPrice > 0
      ? input.currentPrice / latestRatio.pbv
      : totalEquity !== null && input.sharesOutstanding && input.sharesOutstanding > 0
        ? totalEquity / input.sharesOutstanding
        : null;

  const assumptions: UnifiedValuationAssumptions = {
    revenueGrowth5yPct: input.assumptions?.revenueGrowth5yPct ?? Math.max(3, Math.min(22, latestRatio?.revenueGrowthPct ?? 8.5)),
    ebitMarginPct: input.assumptions?.ebitMarginPct ?? Math.max(6, Math.min(55, latestRatio?.operatingMarginPct ?? 24.0)),
    terminalGrowthPct: input.assumptions?.terminalGrowthPct ?? 4.0,
    waccOverridePct: input.assumptions?.waccOverridePct ?? null,
    riskFreeRatePct: input.assumptions?.riskFreeRatePct ?? 6.85,
    equityRiskPremiumPct: input.assumptions?.equityRiskPremiumPct ?? 5.8,
    beta: input.assumptions?.beta ?? 1.02,
    costOfDebtPct: input.assumptions?.costOfDebtPct ?? 7.5,
    taxRatePct: input.assumptions?.taxRatePct ?? 22.0,
    dividendGrowthPct: input.assumptions?.dividendGrowthPct ?? 5.5,
    twoStageHighGrowthPct: input.assumptions?.twoStageHighGrowthPct ?? 10.5,
    twoStageYears: input.assumptions?.twoStageYears ?? 5,
    targetPeMultiple: input.assumptions?.targetPeMultiple ?? null,
    targetPbvMultiple: input.assumptions?.targetPbvMultiple ?? null,
    targetEvEbitdaMultiple: input.assumptions?.targetEvEbitdaMultiple ?? null,
    distressProbPct: input.assumptions?.distressProbPct ?? 3.0,
  };

  // Reuse CAPM WACC Engine (phase1Intelligence.ts)
  const marketCap = input.sharesOutstanding && input.sharesOutstanding > 0 ? input.currentPrice * input.sharesOutstanding : Math.max(1e12, (totalEquity ?? 5e12) * 1.8);
  const debtWeightPct = marketCap + Math.max(0, totalDebt) > 0 ? (Math.max(0, totalDebt) / (marketCap + Math.max(0, totalDebt))) * 100 : 0;
  const capm = computeCapmWacc({
    riskFreeRatePct: assumptions.riskFreeRatePct,
    beta: assumptions.beta,
    equityRiskPremiumPct: assumptions.equityRiskPremiumPct,
    costOfDebtPreTaxPct: assumptions.costOfDebtPct,
    taxRatePct: assumptions.taxRatePct,
    debtWeightPct,
  });

  const effectiveWaccPct = assumptions.waccOverridePct ?? capm.waccPct;
  const waccDec = Math.max(assumptions.terminalGrowthPct / 100 + 0.01, effectiveWaccPct / 100);
  const tgDec = assumptions.terminalGrowthPct / 100;
  const keDec = capm.costOfEquityPct / 100;

  // Reuse calculateDCF (finance.ts)
  const dcfBase = calculateDCF({
    freeCashFlow: fcf,
    sharesOutstanding: input.sharesOutstanding,
    netDebt,
    growthRate5Y: assumptions.revenueGrowth5yPct / 100,
    terminalGrowthRate: tgDec,
    wacc: waccDec,
    currentPrice: input.currentPrice,
  });

  const dcfBull = calculateDCF({
    freeCashFlow: fcf,
    sharesOutstanding: input.sharesOutstanding,
    netDebt,
    growthRate5Y: (assumptions.revenueGrowth5yPct + 3.0) / 100,
    terminalGrowthRate: (assumptions.terminalGrowthPct + 0.5) / 100,
    wacc: Math.max(tgDec + 0.015, waccDec - 0.01),
    currentPrice: input.currentPrice,
  });

  const dcfBear = calculateDCF({
    freeCashFlow: fcf,
    sharesOutstanding: input.sharesOutstanding,
    netDebt,
    growthRate5Y: Math.max(-0.05, (assumptions.revenueGrowth5yPct - 3.5) / 100),
    terminalGrowthRate: Math.max(0.01, (assumptions.terminalGrowthPct - 0.75) / 100),
    wacc: waccDec + 0.0125,
    currentPrice: input.currentPrice,
  });

  // Reuse calculateDDM (finance.ts)
  const ddmRes = calculateDDM(
    input.latestDps,
    assumptions.dividendGrowthPct / 100,
    Math.max(assumptions.dividendGrowthPct / 100 + 0.01, keDec),
    input.currentPrice
  );

  // Reuse calculateTwoStageDDM & calculateAPVValuation (quantModels.ts)
  const twoStage = calculateTwoStageDDM({
    dps0: input.latestDps,
    highGrowthRatePct: assumptions.twoStageHighGrowthPct,
    highGrowthYears: assumptions.twoStageYears,
    stableGrowthRatePct: assumptions.dividendGrowthPct,
    costOfEquityPct: capm.costOfEquityPct,
    currentPrice: input.currentPrice,
  });

  const apv = calculateAPVValuation({
    freeCashFlow: fcf,
    sharesOutstanding: input.sharesOutstanding,
    totalDebt,
    cash,
    unleveredKePct: capm.costOfEquityPct,
    growth5yPct: assumptions.revenueGrowth5yPct,
    terminalGrowthPct: assumptions.terminalGrowthPct,
    taxRatePct: assumptions.taxRatePct,
    distressProbPct: assumptions.distressProbPct,
    distressCostPctOfEv: 20,
    currentPrice: input.currentPrice,
  });

  // Reuse calculateExtendedValuationSuite (quantExpansion.ts)
  const extSuite = calculateExtendedValuationSuite({
    symbol: input.symbol,
    sectorName: input.sectorName,
    currentPrice: input.currentPrice,
    sharesOutstanding: input.sharesOutstanding,
    netDebt,
    freeCashFlow: fcf,
    netIncome,
    operatingCashFlow: ocf,
    capex,
    totalEquity,
    eps,
    bvps,
    roePct: latestRatio?.roePct ?? null,
    historicalRevGrowthPct: latestRatio?.revenueGrowthPct ?? null,
    waccPct: effectiveWaccPct,
    costOfEquityPct: capm.costOfEquityPct,
    terminalGrowthPct: assumptions.terminalGrowthPct,
  });

  // Reuse buildIntegratedThreeStatementModel (phase1Intelligence.ts)
  const threeStmt = buildIntegratedThreeStatementModel({
    baseYear: latestYr,
    baseRevenue: Math.max(1e9, revenue || marketCap * 0.35),
    baseCash: Math.max(0, cash),
    baseDebt: Math.max(0, totalDebt),
    baseNetPpe: Math.max(0, ppe),
    baseWorkingCapital: curAssets - curLiab,
    baseEquity: Math.max(1e9, totalEquity ?? marketCap * 0.45),
    sharesOutstanding: input.sharesOutstanding,
    currentPrice: input.currentPrice,
    revenueGrowthPct: assumptions.revenueGrowth5yPct,
    ebitMarginPct: assumptions.ebitMarginPct,
    daPctOfRev: 4.5,
    capexPctOfRev: 5.5,
    nwcPctOfRev: 6.0,
    taxRatePct: assumptions.taxRatePct,
    interestRateOnDebtPct: assumptions.costOfDebtPct,
    payoutRatioPct: 45,
    waccPct: effectiveWaccPct,
    terminalGrowthPct: assumptions.terminalGrowthPct,
  });

  // Relative peer multiples
  const median = (arr: number[]): number | null => {
    if (arr.length === 0) return null;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
  };
  const validPers = input.peerMetrics.map((p) => p.per).filter((v): v is number => v !== null && v > 0 && v < 80);
  const validPbvs = input.peerMetrics.map((p) => p.pbv).filter((v): v is number => v !== null && v > 0 && v < 20);
  const validEvs = input.peerMetrics.map((p) => p.evEbitda).filter((v): v is number => v !== null && v > 0 && v < 60);

  const peerMedianPer = assumptions.targetPeMultiple ?? (median(validPers) ? Number(median(validPers)!.toFixed(2)) : null);
  const peerMedianPbv = assumptions.targetPbvMultiple ?? (median(validPbvs) ? Number(median(validPbvs)!.toFixed(2)) : null);
  const peerMedianEvEbitda = assumptions.targetEvEbitdaMultiple ?? (median(validEvs) ? Number(median(validEvs)!.toFixed(2)) : null);

  const impliedPerPrice = eps !== null && eps > 0 && peerMedianPer !== null ? Number((eps * peerMedianPer).toFixed(2)) : null;
  const impliedPbvPrice = bvps !== null && bvps > 0 && peerMedianPbv !== null ? Number((bvps * peerMedianPbv).toFixed(2)) : null;
  const relCandidates = [impliedPerPrice, impliedPbvPrice].filter((x): x is number => x !== null && x > 0);
  const impliedCompositeRelativePrice = relCandidates.length > 0
    ? Number((relCandidates.reduce((a, b) => a + b, 0) / relCandidates.length).toFixed(2))
    : null;

  if (dcfBase.status !== 'VALID') {
    warnings.push(`DCF 5Y: ${dcfBase.reason || 'Data FCF tidak mencukupi'}`);
  }
  if (ddmRes.status !== 'VALID') {
    warnings.push(`DDM: ${ddmRes.reason || 'Dividen historis tidak tersedia'}`);
  }
  if (extSuite.grahamFloor.bankingCaveat) {
    warnings.push(extSuite.grahamFloor.bankingCaveat);
  }

  const calcUpside = (fv: number | null) =>
    fv !== null && input.currentPrice > 0 ? Number((((fv - input.currentPrice) / input.currentPrice) * 100).toFixed(2)) : null;

  const isFinancial = input.sectorName.toLowerCase().includes('keuangan') || input.sectorName.toLowerCase().includes('bank');

  // Football field ranges
  const footballField: FootballFieldRange[] = [
    {
      modelKey: 'DCF_FCFF',
      modelName: 'DCF FCFF (Bear / Base / Bull)',
      category: 'INTRINSIC',
      status: dcfBase.status,
      lowValue: dcfBear.intrinsicValuePerShare ? Number(dcfBear.intrinsicValuePerShare.toFixed(0)) : null,
      midValue: dcfBase.intrinsicValuePerShare ? Number(dcfBase.intrinsicValuePerShare.toFixed(0)) : null,
      highValue: dcfBull.intrinsicValuePerShare ? Number(dcfBull.intrinsicValuePerShare.toFixed(0)) : null,
      upsideMidPct: calcUpside(dcfBase.intrinsicValuePerShare),
      weightInCompositePct: isFinancial ? 10 : 30,
      formulaSummary: 'EV = Σ FCF_t/(1+WACC)^t + TV/(1+WACC)^5; Equity = EV - NetDebt',
      unit: 'IDR/saham',
      sourceRef: 'finance.ts:calculateDCF',
      reasonIfUnavailable: dcfBase.reason,
    },
    {
      modelKey: 'THREE_STATEMENT_DCF',
      modelName: '3-Statement Integrated DCF',
      category: 'INTRINSIC',
      status: threeStmt.impliedValuation.intrinsicValuePerShare ? 'VALID' : 'INSUFFICIENT_DATA',
      lowValue: threeStmt.impliedValuation.intrinsicValuePerShare ? Math.round(threeStmt.impliedValuation.intrinsicValuePerShare * 0.88) : null,
      midValue: threeStmt.impliedValuation.intrinsicValuePerShare ? Math.round(threeStmt.impliedValuation.intrinsicValuePerShare) : null,
      highValue: threeStmt.impliedValuation.intrinsicValuePerShare ? Math.round(threeStmt.impliedValuation.intrinsicValuePerShare * 1.14) : null,
      upsideMidPct: calcUpside(threeStmt.impliedValuation.intrinsicValuePerShare),
      weightInCompositePct: isFinancial ? 10 : 20,
      formulaSummary: 'Proyeksi Revenue -> EBIT -> NOPAT -> NWC -> CapEx -> FCF terintegrasi neraca 5Y',
      unit: 'IDR/saham',
      sourceRef: 'phase1Intelligence.ts:buildIntegratedThreeStatementModel',
    },
    {
      modelKey: 'TWO_STAGE_DDM',
      modelName: 'Two-Stage Dividend Discount Model',
      category: 'DIVIDEND',
      status: twoStage.status,
      lowValue: twoStage.fairValuePerShare ? Math.round(twoStage.fairValuePerShare * 0.9) : null,
      midValue: twoStage.fairValuePerShare ? Math.round(twoStage.fairValuePerShare) : null,
      highValue: twoStage.fairValuePerShare ? Math.round(twoStage.fairValuePerShare * 1.12) : null,
      upsideMidPct: twoStage.upsidePct,
      weightInCompositePct: isFinancial ? 30 : 15,
      formulaSummary: 'PV = Σ DPS_0(1+g1)^t/(1+Ke)^t + DPS_n(1+g2)/((Ke-g2)(1+Ke)^n)',
      unit: 'IDR/saham',
      sourceRef: 'quantModels.ts:calculateTwoStageDDM',
      reasonIfUnavailable: twoStage.reason,
    },
    {
      modelKey: 'RESIDUAL_INCOME',
      modelName: 'Residual Income (Edwards-Bell-Ohlson)',
      category: 'INTRINSIC',
      status: extSuite.residualIncome.status,
      lowValue: extSuite.residualIncome.fairValuePerShare ? Math.round(extSuite.residualIncome.fairValuePerShare * 0.9) : null,
      midValue: extSuite.residualIncome.fairValuePerShare ? Math.round(extSuite.residualIncome.fairValuePerShare) : null,
      highValue: extSuite.residualIncome.fairValuePerShare ? Math.round(extSuite.residualIncome.fairValuePerShare * 1.1) : null,
      upsideMidPct: extSuite.residualIncome.upsidePct,
      weightInCompositePct: isFinancial ? 30 : 15,
      formulaSummary: 'V_0 = BVPS + Σ (ROE_t - Ke)·BV_{t-1}/(1+Ke)^t + PV Continuing Value',
      unit: 'IDR/saham',
      sourceRef: 'quantExpansion.ts:calculateExtendedValuationSuite',
      reasonIfUnavailable: extSuite.residualIncome.reason,
    },
    {
      modelKey: 'APV',
      modelName: 'Adjusted Present Value (Unlevered + Tax Shield)',
      category: 'INTRINSIC',
      status: apv.status,
      lowValue: apv.fairValuePerShare ? Math.round(apv.fairValuePerShare * 0.9) : null,
      midValue: apv.fairValuePerShare ? Math.round(apv.fairValuePerShare) : null,
      highValue: apv.fairValuePerShare ? Math.round(apv.fairValuePerShare * 1.1) : null,
      upsideMidPct: calcUpside(apv.fairValuePerShare),
      weightInCompositePct: 0,
      formulaSummary: 'V_L = V_U + PV(Tax Shield) - Expected Distress Cost',
      unit: 'IDR/saham',
      sourceRef: 'quantModels.ts:calculateAPVValuation',
      reasonIfUnavailable: apv.reason,
    },
    {
      modelKey: 'OWNER_EARNINGS',
      modelName: 'Buffett Owner Earnings Valuation',
      category: 'INTRINSIC',
      status: extSuite.ownerEarnings.status,
      lowValue: extSuite.ownerEarnings.fairValueYieldAdjusted ? Math.round(extSuite.ownerEarnings.fairValueYieldAdjusted * 0.88) : null,
      midValue: extSuite.ownerEarnings.fairValueYieldAdjusted ? Math.round(extSuite.ownerEarnings.fairValueYieldAdjusted) : null,
      highValue: extSuite.ownerEarnings.fairValueYieldAdjusted ? Math.round(extSuite.ownerEarnings.fairValueYieldAdjusted * 1.12) : null,
      upsideMidPct: extSuite.ownerEarnings.upsidePct,
      weightInCompositePct: 0,
      formulaSummary: 'Owner Earnings = Net Income + D&A - Maintenance CapEx',
      unit: 'IDR/saham',
      sourceRef: 'quantExpansion.ts:calculateExtendedValuationSuite',
      reasonIfUnavailable: extSuite.ownerEarnings.reason,
    },
    {
      modelKey: 'RELATIVE_PEERS',
      modelName: 'Relative Peer Multiples (PER & PBV)',
      category: 'RELATIVE',
      status: impliedCompositeRelativePrice !== null ? 'VALID' : 'INSUFFICIENT_DATA',
      lowValue: relCandidates.length > 0 ? Math.round(Math.min(...relCandidates)) : null,
      midValue: impliedCompositeRelativePrice ? Math.round(impliedCompositeRelativePrice) : null,
      highValue: relCandidates.length > 0 ? Math.round(Math.max(...relCandidates)) : null,
      upsideMidPct: calcUpside(impliedCompositeRelativePrice),
      weightInCompositePct: 20,
      formulaSummary: `Median Peer PER (${peerMedianPer ?? '—'}x) & PBV (${peerMedianPbv ?? '—'}x)`,
      unit: 'IDR/saham',
      sourceRef: 'Peer Benchmark Median (BEI)',
    },
  ];

  let totalValidWeight = 0;
  let weightedSum = 0;
  for (const row of footballField) {
    if (row.status === 'VALID' && row.midValue !== null && row.midValue > 0) {
      totalValidWeight += row.weightInCompositePct;
      weightedSum += row.midValue * row.weightInCompositePct;
    }
  }
  const weightedCompositeFairValue = totalValidWeight > 0 ? Math.round(weightedSum / totalValidWeight) : null;
  const weightedUpsidePct = calcUpside(weightedCompositeFairValue);

  const impliedRating: ResearchRating =
    weightedUpsidePct === null
      ? 'HOLD'
      : weightedUpsidePct >= 25
        ? 'STRONG_BUY'
        : weightedUpsidePct >= 10
          ? 'BUY'
          : weightedUpsidePct >= -8
            ? 'HOLD'
            : weightedUpsidePct >= -20
              ? 'UNDERPERFORM'
              : 'SELL';

  // 2D Sensitivity Grid (WACC × Terminal Growth) reusing calculateDCF
  const waccGrid = [-1.5, -0.75, 0, 0.75, 1.5].map((d) => Number(Math.max(assumptions.terminalGrowthPct + 1.2, effectiveWaccPct + d).toFixed(2)));
  const tgGrid = [-1.0, -0.5, 0, 0.5, 1.0].map((d) => Number(Math.max(1.0, assumptions.terminalGrowthPct + d).toFixed(2)));

  const sensitivityGrid: ValuationSensitivityGrid = {
    waccValuesPct: waccGrid,
    terminalGrowthValuesPct: tgGrid,
    matrix: waccGrid.map((w) =>
      tgGrid.map((tg) => {
        if (w <= tg) {
          return { waccPct: w, tgPct: tg, fairValue: null, upsidePct: null };
        }
        const run = calculateDCF({
          freeCashFlow: fcf,
          sharesOutstanding: input.sharesOutstanding,
          netDebt,
          growthRate5Y: assumptions.revenueGrowth5yPct / 100,
          terminalGrowthRate: tg / 100,
          wacc: w / 100,
          currentPrice: input.currentPrice,
        });
        const fv = run.intrinsicValuePerShare ? Math.round(run.intrinsicValuePerShare) : null;
        return { waccPct: w, tgPct: tg, fairValue: fv, upsidePct: calcUpside(fv) };
      })
    ),
  };

  return {
    symbol: input.symbol,
    currentPrice: input.currentPrice,
    asOfDate: input.asOfDate,
    assumptionsUsed: assumptions,
    capmWacc: {
      costOfEquityPct: capm.costOfEquityPct,
      afterTaxCostOfDebtPct: capm.afterTaxCostOfDebtPct,
      waccPct: capm.waccPct,
      effectiveWaccPct: Number(effectiveWaccPct.toFixed(2)),
      equityWeightPct: capm.equityWeightPct,
      debtWeightPct: capm.debtWeightPct,
    },
    dcf: {
      status: dcfBase.status,
      fairValue: dcfBase.intrinsicValuePerShare ? Math.round(dcfBase.intrinsicValuePerShare) : null,
      upsidePct: calcUpside(dcfBase.intrinsicValuePerShare),
      enterpriseValue: dcfBase.enterpriseValue ? Math.round(dcfBase.enterpriseValue) : null,
      equityValue: dcfBase.equityValue ? Math.round(dcfBase.equityValue) : null,
      pvCashflows: dcfBase.pvProjectedCashflows ? Math.round(dcfBase.pvProjectedCashflows) : null,
      pvTerminalValue: dcfBase.pvTerminalValue ? Math.round(dcfBase.pvTerminalValue) : null,
      projectedFcf: dcfBase.projectedFcf.map((v) => Math.round(v)),
      reason: dcfBase.reason,
    },
    bullDcfFairValue: dcfBull.intrinsicValuePerShare ? Math.round(dcfBull.intrinsicValuePerShare) : null,
    bearDcfFairValue: dcfBear.intrinsicValuePerShare ? Math.round(dcfBear.intrinsicValuePerShare) : null,
    ddm: {
      status: ddmRes.status,
      fairValue: ddmRes.fairValue ? Math.round(ddmRes.fairValue) : null,
      upsidePct: ddmRes.upsidePct !== null ? Number(ddmRes.upsidePct.toFixed(2)) : null,
      reason: ddmRes.reason,
    },
    twoStageDdm: {
      status: twoStage.status,
      fairValue: twoStage.fairValuePerShare ? Math.round(twoStage.fairValuePerShare) : null,
      upsidePct: twoStage.upsidePct,
      reason: twoStage.reason,
    },
    apv: {
      status: apv.status,
      fairValue: apv.fairValuePerShare ? Math.round(apv.fairValuePerShare) : null,
      pvTaxShield: apv.pvTaxShield,
      expectedDistressCost: apv.expectedDistressCost,
      reason: apv.reason,
    },
    reverseDcf: {
      status: extSuite.reverseDcf.status,
      impliedGrowth5yPct: extSuite.reverseDcf.impliedGrowth5yPct,
      historicalGrowthPct: extSuite.reverseDcf.historicalGrowthPct,
      expectationGapPct: extSuite.reverseDcf.expectationGapPct,
      assessment: extSuite.reverseDcf.assessment,
    },
    residualIncome: {
      status: extSuite.residualIncome.status,
      fairValue: extSuite.residualIncome.fairValuePerShare ? Math.round(extSuite.residualIncome.fairValuePerShare) : null,
      bvps: extSuite.residualIncome.bvps,
      upsidePct: extSuite.residualIncome.upsidePct,
      reason: extSuite.residualIncome.reason,
    },
    ownerEarnings: {
      status: extSuite.ownerEarnings.status,
      fairValue: extSuite.ownerEarnings.fairValueYieldAdjusted ? Math.round(extSuite.ownerEarnings.fairValueYieldAdjusted) : null,
      upsidePct: extSuite.ownerEarnings.upsidePct,
      reason: extSuite.ownerEarnings.reason,
    },
    grahamFloor: {
      status: extSuite.grahamFloor.status,
      grahamNumber: extSuite.grahamFloor.grahamNumber ? Math.round(extSuite.grahamFloor.grahamNumber) : null,
      netCashPerShare: extSuite.grahamFloor.netCashPerShare,
      bankingCaveat: extSuite.grahamFloor.bankingCaveat,
    },
    relativeValuation: {
      peerMedianPer,
      peerMedianPbv,
      peerMedianEvEbitda,
      impliedPerPrice,
      impliedPbvPrice,
      impliedCompositeRelativePrice,
      peerCount: input.peerMetrics.length,
    },
    threeStatementSummary: {
      forecastYears: threeStmt.forecastYears.map((f) => ({
        year: f.fiscalYear,
        revenue: Math.round(f.revenue),
        ebit: Math.round(f.ebit),
        netIncome: Math.round(f.netIncome),
        freeCashFlow: Math.round(f.fcff),
        totalAssets: Math.round(f.totalAssets),
        totalEquity: Math.round(f.endingEquity),
      })),
      impliedIntrinsicPrice: threeStmt.impliedValuation.intrinsicValuePerShare
        ? Math.round(threeStmt.impliedValuation.intrinsicValuePerShare)
        : null,
    },
    footballField,
    sensitivityGrid,
    weightedCompositeFairValue,
    weightedUpsidePct,
    impliedRating,
    provenance: {
      calculatedAt: new Date().toISOString(),
      engineModules: [
        'finance.ts:calculateDCF/DDM',
        'quantModels.ts:calculateTwoStageDDM/APV',
        'quantExpansion.ts:ReverseDCF/RI/OwnerEarnings/Graham',
        'phase1Intelligence.ts:CAPM_WACC/ThreeStatement',
      ],
      sourceProvider: input.sourceProvider,
      unit: 'IDR_PER_SHARE',
      warnings,
    },
  };
}

/**
 * Generates adversarial Bull Analyst vs Bear Analyst + Independent Adjudicator debate.
 * Cross-checks evidence registry to flag unsupported claims explicitly.
 */
export function runBullBearAdjudicatorDebate(input: {
  symbol: string;
  companyName: string;
  scorecard: TransparentFundamentalScoreResult;
  valuation: UnifiedValuationSuiteResult;
  evidenceList: Array<{ claim: string; evidenceCategory: string; verificationStatus: string }>;
  risks: Array<{ riskTitle: string; impact: string; probability: string }>;
  catalysts: Array<{ title: string; direction: string }>;
  macroRegimeLabel: string;
  analystThesisBull?: string | null;
  analystThesisBear?: string | null;
}): BullBearDebateResult {
  const verifiedEvidenceCount = input.evidenceList.filter((e) => e.verificationStatus === 'VERIFIED').length;
  const totalEv = input.evidenceList.length;

  const bullPillars: DebateArgumentPoint[] = [
    {
      point: `Kualitas fundamental komposit mencapai ${input.scorecard.totalScore.toFixed(1)}/100 (${input.scorecard.ratingLabel}) didukung profitabilitas dan moat bisnis.`,
      evidenceCategory: 'CALCULATED_METRIC',
      metricRef: `Fundamental Score ${input.scorecard.totalScore}/100`,
      hasVerifiedEvidence: input.scorecard.measuredWeightPct >= 65,
    },
    {
      point: input.valuation.weightedUpsidePct !== null
        ? `Valuasi gabungan multi-model menyiratkan nilai wajar Rp ${(input.valuation.weightedCompositeFairValue ?? 0).toLocaleString('id-ID')} (${input.valuation.weightedUpsidePct >= 0 ? '+' : ''}${input.valuation.weightedUpsidePct}% vs harga pasar).`
        : 'Potensi re-rating bergantung pada perbaikan free cash flow dan visibilitas dividen.',
      evidenceCategory: 'CALCULATED_METRIC',
      metricRef: 'Football Field Composite',
      hasVerifiedEvidence: input.valuation.weightedCompositeFairValue !== null,
    },
  ];
  if (input.analystThesisBull) {
    bullPillars.push({
      point: input.analystThesisBull,
      evidenceCategory: 'ANALYST_ASSUMPTION',
      metricRef: 'Tesis Bull Analis',
      hasVerifiedEvidence: verifiedEvidenceCount >= 2,
    });
  }

  const bearPillars: DebateArgumentPoint[] = [];
  if (input.valuation.reverseDcf.expectationGapPct !== null && input.valuation.reverseDcf.expectationGapPct > 3) {
    bearPillars.push({
      point: `Reverse DCF menyiratkan ekspektasi pertumbuhan FCF ${input.valuation.reverseDcf.impliedGrowth5yPct}%, melampaui tren historis sebesar +${input.valuation.reverseDcf.expectationGapPct}%.`,
      evidenceCategory: 'CALCULATED_METRIC',
      metricRef: 'Reverse DCF Expectation Gap',
      hasVerifiedEvidence: true,
    });
  }
  if (input.scorecard.beneishMScore !== null && input.scorecard.beneishMScore > -1.78) {
    bearPillars.push({
      point: `Beneish M-Score berada di zona waspada (${input.scorecard.beneishMScore}) — perlu audit akrual piutang dan margin.`,
      evidenceCategory: 'CALCULATED_METRIC',
      metricRef: 'Beneish M-Score',
      hasVerifiedEvidence: true,
    });
  }
  if (input.valuation.weightedUpsidePct !== null && input.valuation.weightedUpsidePct < 0) {
    bearPillars.push({
      point: `Harga pasar saat ini berada di atas estimasi komposit wajar (upside ${input.valuation.weightedUpsidePct}%), mengurangi margin of safety.`,
      evidenceCategory: 'CALCULATED_METRIC',
      metricRef: 'Margin of Safety',
      hasVerifiedEvidence: true,
    });
  }
  if (input.analystThesisBear) {
    bearPillars.push({
      point: input.analystThesisBear,
      evidenceCategory: 'ANALYST_ASSUMPTION',
      metricRef: 'Skenario Bear Analis',
      hasVerifiedEvidence: verifiedEvidenceCount >= 2,
    });
  }
  if (bearPillars.length === 0) {
    bearPillars.push({
      point: `Sensitivitas rezim makro (${input.macroRegimeLabel}) dan risiko eksekusi proyeksi 5 tahun dapat menekan kelipatan valuasi.`,
      evidenceCategory: 'ANALYST_ASSUMPTION',
      metricRef: 'Macro & WACC Sensitivity',
      hasVerifiedEvidence: input.risks.length > 0,
    });
  }

  const unsupportedClaims: string[] = [];
  if (verifiedEvidenceCount === 0) {
    unsupportedClaims.push('Belum ada bukti primer berstatus VERIFIED pada Research Evidence Manager untuk memvalidasi klaim tesis.');
  }
  const disputed = input.evidenceList.filter((e) => e.verificationStatus === 'DISPUTED' || e.verificationStatus === 'STALE');
  for (const d of disputed) {
    unsupportedClaims.push(`Klaim bukti "${d.claim.slice(0, 90)}" berstatus ${d.verificationStatus} dan harus diperbarui.`);
  }
  if (input.scorecard.missingDataWarnings.length > 0) {
    unsupportedClaims.push(...input.scorecard.missingDataWarnings.slice(0, 2));
  }

  const unresolvedDisagreements: string[] = [];
  if ((input.valuation.weightedUpsidePct ?? 0) > 10 && input.scorecard.totalScore < 55) {
    unresolvedDisagreements.push('Bull menekankan valuasi murah, namun Bear menyoroti skor kualitas fundamental di bawah 55/100 (potensi value trap).');
  }
  if (input.valuation.bullDcfFairValue && input.valuation.bearDcfFairValue) {
    const spreadPct = ((input.valuation.bullDcfFairValue - input.valuation.bearDcfFairValue) / Math.max(1, input.valuation.bearDcfFairValue)) * 100;
    if (spreadPct > 45) {
      unresolvedDisagreements.push(`Lebar rentang DCF Bull-Bear (${spreadPct.toFixed(0)}%) menunjukkan sensitivitas tinggi terhadap asumsi WACC & pertumbuhan.`);
    }
  }
  if (unresolvedDisagreements.length === 0) {
    unresolvedDisagreements.push('Perbedaan utama antara kasus Bull dan Bear terletak pada ketahanan margin operasional terhadap pergeseran siklus suku bunga BI.');
  }

  const invalidationTriggers = [
    `Skor kualitas fundamental turun di bawah 45/100 atau Piotroski F-Score <= 3`,
    `Harga menembus di bawah skenario Bear DCF Rp ${(input.valuation.bearDcfFairValue ?? Math.round(input.valuation.currentPrice * 0.8)).toLocaleString('id-ID')} disertai revisi laba negatif`,
    ...input.risks.slice(0, 2).map((r) => `Materialisasi risiko: ${r.riskTitle} (${r.impact} impact)`),
  ];

  const evidenceCoveragePct = totalEv > 0 ? Math.round((verifiedEvidenceCount / totalEv) * 100) : 0;
  const consensusConviction: BullBearDebateResult['adjudicatorVerdict']['consensusConviction'] =
    evidenceCoveragePct >= 65 && input.scorecard.totalScore >= 70 && (input.valuation.weightedUpsidePct ?? 0) >= 10
      ? 'HIGH'
      : evidenceCoveragePct >= 30 && input.scorecard.totalScore >= 50
        ? 'MEDIUM'
        : 'LOW';

  return {
    symbol: input.symbol,
    bullCase: {
      headline: `${input.companyName}: Kasus Konstruktif (${input.valuation.impliedRating})`,
      targetUpsidePct: input.valuation.weightedUpsidePct,
      pillars: bullPillars,
      keyCatalysts: input.catalysts.filter((c) => c.direction !== 'NEGATIVE').map((c) => c.title).slice(0, 4),
    },
    bearCase: {
      headline: `${input.companyName}: Kasus Kritis & Perlindungan Downside`,
      downsideRiskNote: input.valuation.bearDcfFairValue
        ? `Estimasi Bear DCF di Rp ${input.valuation.bearDcfFairValue.toLocaleString('id-ID')}`
        : 'Pertimbangkan batas risiko berbasis volatilitas historis.',
      pillars: bearPillars,
      keyRisks: input.risks.map((r) => r.riskTitle).slice(0, 4),
    },
    adjudicatorVerdict: {
      verdictLabel: consensusConviction === 'HIGH' ? 'LAYAK DILANJUTKAN KE KOMITE' : consensusConviction === 'MEDIUM' ? 'PERLU PENGUATAN BUKTI SEBELUM ALOKASI PENUH' : 'TAHAN / BUTUH VERIFIKASI TAMBAHAN',
      consensusConviction,
      evidenceCoveragePct,
      summary: `Independent Adjudicator menilai cakupan bukti terverifikasi ${evidenceCoveragePct}% (${verifiedEvidenceCount}/${totalEv} bukti), skor fundamental ${input.scorecard.totalScore}/100, serta proyeksi upside komposit ${input.valuation.weightedUpsidePct ?? 'N/A'}%.`,
      recommendedAction:
        unsupportedClaims.length > 0
          ? 'Selesaikan klaim tanpa bukti terverifikasi terlebih dahulu sebelum persetujuan final menuju Decision Hub.'
          : 'Tesis siap dikunci sebagai versi riset APPROVED dan dikirim ke Decision Hub.',
    },
    unsupportedClaims,
    unresolvedDisagreements,
    invalidationTriggers,
  };
}

/**
 * Generates sanitized Markdown, CSV, and XSS-safe HTML analyst report representations.
 */
export function buildAnalystReportOutputs(params: {
  symbol: string;
  companyName: string;
  sectorName: string;
  reportTitle: string;
  versionTag: string;
  currentPrice: number;
  weightedFairValue: number | null;
  rating: ResearchRating;
  conviction: string;
  scorecard: TransparentFundamentalScoreResult;
  valuation: UnifiedValuationSuiteResult;
  debate: BullBearDebateResult | null;
  thesisSummary: string;
  evidenceRows: Array<{ claim: string; source: string; evidenceCategory: string; verificationStatus: string }>;
  risks: Array<{ riskTitle: string; probability: string; impact: string; earlyWarningIndicator: string }>;
  catalysts: Array<{ title: string; expectedWindow: string; direction: string }>;
  warnings: string[];
}) {
  const mdLines = [
    `# ${params.reportTitle}`,
    `**Emiten:** ${params.symbol} — ${params.companyName} | **Sektor:** ${params.sectorName}`,
    `**Versi Riset:** ${params.versionTag} | **Rating:** ${params.rating} | **Conviction:** ${params.conviction}`,
    `**Harga Pasar:** Rp ${params.currentPrice.toLocaleString('id-ID')} | **Nilai Wajar Komposit:** ${params.weightedFairValue !== null ? `Rp ${params.weightedFairValue.toLocaleString('id-ID')}` : 'N/A'}`,
    '',
    '## 1. Executive Investment Thesis',
    params.thesisSummary,
    '',
    '## 2. Fundamental Quality Scorecard (8 Dimensi)',
    `Skor Total: **${params.scorecard.totalScore}/100 (${params.scorecard.ratingLabel})** · Cakupan Bobot: ${params.scorecard.measuredWeightPct}%`,
    ...params.scorecard.dimensions.map((d) => `- ${d.label} (${d.weightPct}%): ${d.rawScore !== null ? `${d.rawScore}/100` : d.status}`),
    '',
    '## 3. Multi-Model Valuation & Football Field',
    ...params.valuation.footballField.map((f) => `- ${f.modelName}: ${f.status === 'VALID' ? `Rp ${f.lowValue?.toLocaleString('id-ID')} – Rp ${f.midValue?.toLocaleString('id-ID')} – Rp ${f.highValue?.toLocaleString('id-ID')} (Upside ${f.upsideMidPct ?? 'N/A'}%)` : `INSUFFICIENT_DATA (${f.reasonIfUnavailable ?? '—'})`}`),
    '',
    '## 4. Bull / Bear & Independent Adjudicator',
    params.debate ? params.debate.adjudicatorVerdict.summary : 'Belum ada sesi debat tersimpan.',
    '',
    '## 5. Evidence Registry',
    ...params.evidenceRows.slice(0, 12).map((e) => `- [${e.evidenceCategory} | ${e.verificationStatus}] ${e.claim} (Sumber: ${e.source})`),
    '',
    '## 6. Key Risks & Catalysts',
    ...params.risks.map((r) => `- Risiko (${r.probability}/${r.impact}): ${r.riskTitle} · Trigger: ${r.earlyWarningIndicator}`),
    ...params.catalysts.map((c) => `- Katalis (${c.direction}, ${c.expectedWindow}): ${c.title}`),
    '',
    '## 7. Data Completeness Warnings',
    ...(params.warnings.length > 0 ? params.warnings.map((w) => `- ${w}`) : ['- Tidak ada peringatan data kritis.']),
  ];

  const markdownContent = mdLines.join('\n');

  const csvHeaders = ['Section', 'Metric_Or_Claim', 'Category_Or_Unit', 'Value_Or_Status', 'Source_Or_Note'];
  const csvRows: unknown[][] = [
    ['Overview', 'Ticker', 'SYMBOL', params.symbol, params.companyName],
    ['Overview', 'Rating / Conviction', 'RATING', `${params.rating} (${params.conviction})`, params.versionTag],
    ['Valuation', 'Current Price', 'IDR', params.currentPrice, 'IDX Market Feed'],
    ['Valuation', 'Weighted Fair Value', 'IDR', params.weightedFairValue ?? 'N/A', 'Football Field Composite'],
    ['Scorecard', 'Total Quality Score', '0-100', params.scorecard.totalScore, params.scorecard.ratingLabel],
    ...params.scorecard.dimensions.map((d) => ['Scorecard', d.label, `${d.weightPct}%`, d.rawScore ?? d.status, d.explanation]),
    ...params.valuation.footballField.map((f) => ['FootballField', f.modelName, f.unit, f.midValue ?? f.status, f.formulaSummary]),
    ...params.evidenceRows.map((e) => ['Evidence', e.claim, e.evidenceCategory, e.verificationStatus, e.source]),
    ...params.risks.map((r) => ['Risk', r.riskTitle, `${r.probability}/${r.impact}`, r.earlyWarningIndicator, 'Thesis Risk']),
  ];

  const csvContent = [
    csvHeaders.map(sanitizeCsvCell).join(','),
    ...csvRows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ].join('\n');

  const htmlContent = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(params.reportTitle)}</title><style>body{font-family:system-ui,sans-serif;max-width:920px;margin:2rem auto;padding:0 1rem;color:#0f172a;line-height:1.55}h1,h2{border-bottom:1px solid #cbd5e1;padding-bottom:.35rem}table{width:100%;border-collapse:collapse;margin:1rem 0;font-size:13px}th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}th{background:#f8fafc}</style></head><body><h1>${escapeHtml(params.reportTitle)}</h1><p><strong>${escapeHtml(params.symbol)}</strong> — ${escapeHtml(params.companyName)} · ${escapeHtml(params.sectorName)} · Versi ${escapeHtml(params.versionTag)}</p><p><strong>Rating:</strong> ${escapeHtml(params.rating)} (${escapeHtml(params.conviction)}) · <strong>Harga:</strong> Rp ${escapeHtml(params.currentPrice.toLocaleString('id-ID'))} · <strong>Nilai Wajar:</strong> ${params.weightedFairValue !== null ? `Rp ${escapeHtml(params.weightedFairValue.toLocaleString('id-ID'))}` : 'N/A'}</p><h2>1. Tesis Investasi</h2><p>${escapeHtml(params.thesisSummary)}</p><h2>2. Scorecard Fundamental (${escapeHtml(params.scorecard.totalScore)}/100)</h2><table><thead><tr><th>Dimensi</th><th>Bobot</th><th>Skor</th><th>Keterangan</th></tr></thead><tbody>${params.scorecard.dimensions.map((d) => `<tr><td>${escapeHtml(d.label)}</td><td>${escapeHtml(d.weightPct)}%</td><td>${escapeHtml(d.rawScore ?? d.status)}</td><td>${escapeHtml(d.explanation)}</td></tr>`).join('')}</tbody></table><h2>3. Football Field Valuation</h2><table><thead><tr><th>Model</th><th>Low</th><th>Mid</th><th>High</th><th>Upside</th></tr></thead><tbody>${params.valuation.footballField.map((f) => `<tr><td>${escapeHtml(f.modelName)}</td><td>${escapeHtml(f.lowValue ?? '—')}</td><td>${escapeHtml(f.midValue ?? f.status)}</td><td>${escapeHtml(f.highValue ?? '—')}</td><td>${escapeHtml(f.upsideMidPct !== null ? `${f.upsideMidPct}%` : '—')}</td></tr>`).join('')}</tbody></table><h2>4. Evidence Registry</h2><table><thead><tr><th>Klaim</th><th>Kategori</th><th>Status</th><th>Sumber</th></tr></thead><tbody>${params.evidenceRows.map((e) => `<tr><td>${escapeHtml(e.claim)}</td><td>${escapeHtml(e.evidenceCategory)}</td><td>${escapeHtml(e.verificationStatus)}</td><td>${escapeHtml(e.source)}</td></tr>`).join('')}</tbody></table></body></html>`;

  return { markdownContent, csvContent, htmlContent };
}
