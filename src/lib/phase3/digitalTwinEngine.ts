/**
 * WealthRio Phase 3 — M02: Advanced Digital Twin & Scenario Intelligence Engine
 * Composes authoritative Phase 1 (computeCapmWacc, buildIntegratedThreeStatementModel, evaluateCompanyMoatAndFiveForces)
 * and Phase 2 (computeCorrelatedStressAndMacroTransmission) engines without duplicating core formulas.
 */

import {
  buildIntegratedThreeStatementModel,
  computeCapmWacc,
  evaluateCompanyMoatAndFiveForces,
  type IntegratedThreeStatementResult,
  type RatioSnapshotInput,
} from '../phase1Intelligence.ts';
import {
  computeCorrelatedStressAndMacroTransmission,
  type JointMacroStressResult,
} from '../phase2Quantitative.ts';
import type { ReconciledHolding } from '../finance.ts';
import type { StockSummary } from '../../context/TerminalContext.tsx';

export type DigitalTwinEntityType =
  | 'COMPANY'
  | 'EQUITY_INSTRUMENT'
  | 'INDUSTRY'
  | 'MARKET_REGIME'
  | 'PORTFOLIO'
  | 'STRATEGY'
  | 'FINANCIAL_MODEL';

export type TwinScenarioType = 'MACRO' | 'COMPANY' | 'MARKET' | 'PORTFOLIO' | 'COMBINED';

export type TwinScenarioCaseKind =
  | 'BASE'
  | 'BULL'
  | 'BEAR'
  | 'USER_DEFINED'
  | 'HISTORICAL_ANALOGUE'
  | 'SEVERE_STRESS';

export type EstimationMode = 'DETERMINISTIC' | 'STATISTICAL' | 'AI_ASSISTED';

export interface CompanyTwinFinancialBaseline {
  symbol: string;
  companyName: string;
  sectorName: string;
  baseYear: number;
  currentPrice: number;
  sharesOutstanding: number | null;
  marketCapIdr: number | null;
  beta: number;
  baseRevenue: number;
  baseCash: number;
  baseDebt: number;
  baseNetPpe: number;
  baseWorkingCapital: number;
  baseEquity: number;
  revenueGrowthPct: number;
  ebitMarginPct: number;
  daPctOfRev: number;
  capexPctOfRev: number;
  nwcPctOfRev: number;
  taxRatePct: number;
  interestRateOnDebtPct: number;
  payoutRatioPct: number;
  riskFreeRatePct: number;
  equityRiskPremiumPct: number;
  terminalGrowthPct: number;
  per: number | null;
  pbv: number | null;
  roePct: number | null;
}

export interface DigitalTwinScenarioShocks {
  biRateShiftBps: number;
  usdIdrShockPct: number;
  ihsgShockPct: number;
  revenueGrowthDeltaPct: number;
  ebitMarginDeltaPct: number;
  capexPctDelta: number;
  terminalGrowthDeltaPct: number;
  equityRiskPremiumDeltaPct: number;
  advHaircutPct: number;
  crisisCorrelationMultiplier: number;
}

export interface TornadoSensitivityBar {
  driver: string;
  unit: string;
  lowLabel: string;
  highLabel: string;
  lowIntrinsicValue: number | null;
  highIntrinsicValue: number | null;
  spreadIdr: number;
}

export interface CompanyScenarioOutcome {
  caseKind: TwinScenarioCaseKind;
  name: string;
  estimationMode: EstimationMode;
  waccPct: number;
  costOfEquityPct: number;
  intrinsicValuePerShare: number | null;
  marginOfSafetyPct: number | null;
  impliedEnterpriseValue: number | null;
  impliedEquityValue: number | null;
  year5Revenue: number | null;
  year5NetIncome: number | null;
  year5Fcff: number | null;
  allYearsBalanced: boolean;
  threeStatement: IntegratedThreeStatementResult;
  drawdownRiskEstimatePct: number;
}

export interface DigitalTwinSimulationComparison {
  simulationVersion: string;
  executedAt: string;
  symbol: string;
  twinEntityType: DigitalTwinEntityType;
  baselineSnapshotVersion: number;
  scenarios: CompanyScenarioOutcome[];
  tornadoSensitivities: TornadoSensitivityBar[];
  portfolioTransmission: JointMacroStressResult | null;
  validationMetadata: {
    engineVersion: string;
    modelRefs: string[];
    deterministicVsStatisticalNote: string;
    limitations: string[];
    reproducibleParamsHash: string;
  };
}

export const PRESET_SCENARIO_SHOCKS: Record<
  Exclude<TwinScenarioCaseKind, 'USER_DEFINED'>,
  { name: string; estimationMode: EstimationMode; shocks: DigitalTwinScenarioShocks }
> = {
  BASE: {
    name: 'Kasus Dasar (Base Case)',
    estimationMode: 'DETERMINISTIC',
    shocks: {
      biRateShiftBps: 0,
      usdIdrShockPct: 0,
      ihsgShockPct: 0,
      revenueGrowthDeltaPct: 0,
      ebitMarginDeltaPct: 0,
      capexPctDelta: 0,
      terminalGrowthDeltaPct: 0,
      equityRiskPremiumDeltaPct: 0,
      advHaircutPct: 0,
      crisisCorrelationMultiplier: 1.0,
    },
  },
  BULL: {
    name: 'Ekspansi & Pemangkasan Suku Bunga (Bull Case)',
    estimationMode: 'DETERMINISTIC',
    shocks: {
      biRateShiftBps: -75,
      usdIdrShockPct: -2.5,
      ihsgShockPct: 12,
      revenueGrowthDeltaPct: 3.0,
      ebitMarginDeltaPct: 1.8,
      capexPctDelta: -0.5,
      terminalGrowthDeltaPct: 0.5,
      equityRiskPremiumDeltaPct: -0.5,
      advHaircutPct: 0,
      crisisCorrelationMultiplier: 1.0,
    },
  },
  BEAR: {
    name: 'Perlambatan & Pengetatan Moneter (Bear Case)',
    estimationMode: 'DETERMINISTIC',
    shocks: {
      biRateShiftBps: 100,
      usdIdrShockPct: 5.5,
      ihsgShockPct: -12,
      revenueGrowthDeltaPct: -3.5,
      ebitMarginDeltaPct: -2.2,
      capexPctDelta: 0.5,
      terminalGrowthDeltaPct: -0.5,
      equityRiskPremiumDeltaPct: 0.75,
      advHaircutPct: 25,
      crisisCorrelationMultiplier: 1.25,
    },
  },
  HISTORICAL_ANALOGUE: {
    name: 'Analogi Historis: Taper Tantrum / Depresiasi Rupiah',
    estimationMode: 'STATISTICAL',
    shocks: {
      biRateShiftBps: 150,
      usdIdrShockPct: 10.0,
      ihsgShockPct: -18,
      revenueGrowthDeltaPct: -4.0,
      ebitMarginDeltaPct: -2.8,
      capexPctDelta: 0.8,
      terminalGrowthDeltaPct: -0.75,
      equityRiskPremiumDeltaPct: 1.25,
      advHaircutPct: 35,
      crisisCorrelationMultiplier: 1.4,
    },
  },
  SEVERE_STRESS: {
    name: 'Stres Likuiditas & Krisis Sistemik Ekstrem',
    estimationMode: 'STATISTICAL',
    shocks: {
      biRateShiftBps: 225,
      usdIdrShockPct: 16.0,
      ihsgShockPct: -28,
      revenueGrowthDeltaPct: -7.5,
      ebitMarginDeltaPct: -4.5,
      capexPctDelta: 1.0,
      terminalGrowthDeltaPct: -1.0,
      equityRiskPremiumDeltaPct: 2.0,
      advHaircutPct: 55,
      crisisCorrelationMultiplier: 1.65,
    },
  },
};

function computeSimpleHash(obj: unknown): string {
  const s = JSON.stringify(obj);
  let hash = 2166136261;
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `dt-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildCompanyTwinState(input: {
  baseline: CompanyTwinFinancialBaseline;
  ratiosHistory: Array<Partial<RatioSnapshotInput> & { fiscalYear: number }>;
  businessDescription: string | null;
}) {
  const { baseline } = input;
  const totalCapital = Math.max(1, (baseline.marketCapIdr ?? baseline.baseEquity) + baseline.baseDebt);
  const debtWeightPct = Math.max(0, Math.min(80, (baseline.baseDebt / totalCapital) * 100));

  const wacc = computeCapmWacc({
    riskFreeRatePct: baseline.riskFreeRatePct,
    beta: baseline.beta,
    equityRiskPremiumPct: baseline.equityRiskPremiumPct,
    costOfDebtPreTaxPct: baseline.interestRateOnDebtPct,
    taxRatePct: baseline.taxRatePct,
    debtWeightPct,
  });

  const threeStmt = buildIntegratedThreeStatementModel({
    baseYear: baseline.baseYear,
    baseRevenue: baseline.baseRevenue,
    baseCash: baseline.baseCash,
    baseDebt: baseline.baseDebt,
    baseNetPpe: baseline.baseNetPpe,
    baseWorkingCapital: baseline.baseWorkingCapital,
    baseEquity: baseline.baseEquity,
    sharesOutstanding: baseline.sharesOutstanding,
    currentPrice: baseline.currentPrice,
    revenueGrowthPct: baseline.revenueGrowthPct,
    ebitMarginPct: baseline.ebitMarginPct,
    daPctOfRev: baseline.daPctOfRev,
    capexPctOfRev: baseline.capexPctOfRev,
    nwcPctOfRev: baseline.nwcPctOfRev,
    taxRatePct: baseline.taxRatePct,
    interestRateOnDebtPct: baseline.interestRateOnDebtPct,
    payoutRatioPct: baseline.payoutRatioPct,
    waccPct: wacc.waccPct,
    terminalGrowthPct: Math.min(baseline.terminalGrowthPct, wacc.waccPct - 1.0),
  });

  const normalizedRatios: RatioSnapshotInput[] = input.ratiosHistory.map((r) => ({
    fiscalYear: r.fiscalYear,
    per: r.per ?? null,
    pbv: r.pbv ?? null,
    roePct: r.roePct ?? null,
    roaPct: r.roaPct ?? null,
    roicPct: r.roicPct ?? null,
    der: r.der ?? null,
    currentRatio: r.currentRatio ?? null,
    grossMarginPct: r.grossMarginPct ?? null,
    operatingMarginPct: r.operatingMarginPct ?? null,
    netMarginPct: r.netMarginPct ?? null,
    revenueGrowthPct: r.revenueGrowthPct ?? null,
    netIncomeGrowthPct: r.netIncomeGrowthPct ?? null,
    dividendYieldPct: r.dividendYieldPct ?? null,
    freeCashFlow: r.freeCashFlow ?? null,
  }));

  const moat = evaluateCompanyMoatAndFiveForces({
    symbol: baseline.symbol,
    companyName: baseline.companyName,
    sectorName: baseline.sectorName,
    marketCapIdr: baseline.marketCapIdr,
    businessDescription: input.businessDescription,
    ratiosHistory: normalizedRatios,
  });

  return {
    entityType: 'COMPANY' as const,
    symbol: baseline.symbol,
    companyName: baseline.companyName,
    sectorName: baseline.sectorName,
    currentPrice: baseline.currentPrice,
    wacc,
    threeStatement: threeStmt,
    moatSummary: {
      moatVerdict: moat.moatRating,
      overallScore: moat.totalMoatScore,
    },
    baseline,
  };
}

function evaluateSingleCompanyScenario(
  baseline: CompanyTwinFinancialBaseline,
  caseKind: TwinScenarioCaseKind,
  name: string,
  estimationMode: EstimationMode,
  shocks: DigitalTwinScenarioShocks
): CompanyScenarioOutcome {
  const secLow = baseline.sectorName.toLowerCase();
  const isCommodity = secLow.includes('energi') || secLow.includes('bahan baku');
  const isBank = secLow.includes('keuangan') || secLow.includes('bank');

  // FX & interest rate indirect fundamental transmission
  const fxRevenueAdj = isCommodity
    ? shocks.usdIdrShockPct * 0.28
    : shocks.usdIdrShockPct * -0.15;
  const rateMarginAdj = isBank
    ? (shocks.biRateShiftBps / 100) * 0.35
    : (shocks.biRateShiftBps / 100) * -0.35;

  const shockedRf = Math.max(2.5, baseline.riskFreeRatePct + shocks.biRateShiftBps / 100);
  const shockedErp = Math.max(3.0, baseline.equityRiskPremiumPct + shocks.equityRiskPremiumDeltaPct);
  const shockedKd = Math.max(3.5, baseline.interestRateOnDebtPct + (shocks.biRateShiftBps / 100) * 0.85);
  const totalCapital = Math.max(1, (baseline.marketCapIdr ?? baseline.baseEquity) + baseline.baseDebt);
  const debtWeightPct = Math.max(0, Math.min(80, (baseline.baseDebt / totalCapital) * 100));

  const waccRes = computeCapmWacc({
    riskFreeRatePct: shockedRf,
    beta: baseline.beta,
    equityRiskPremiumPct: shockedErp,
    costOfDebtPreTaxPct: shockedKd,
    taxRatePct: baseline.taxRatePct,
    debtWeightPct,
  });

  const shockedRevGrowth = Math.max(-25, Math.min(45, baseline.revenueGrowthPct + shocks.revenueGrowthDeltaPct + fxRevenueAdj));
  const shockedEbitMargin = Math.max(2, Math.min(75, baseline.ebitMarginPct + shocks.ebitMarginDeltaPct + rateMarginAdj));
  const shockedCapex = Math.max(0.5, baseline.capexPctOfRev + shocks.capexPctDelta);
  const rawTg = baseline.terminalGrowthPct + shocks.terminalGrowthDeltaPct;
  const shockedTg = Math.max(1.0, Math.min(rawTg, waccRes.waccPct - 1.0));

  const stmt = buildIntegratedThreeStatementModel({
    baseYear: baseline.baseYear,
    baseRevenue: baseline.baseRevenue,
    baseCash: baseline.baseCash,
    baseDebt: baseline.baseDebt,
    baseNetPpe: baseline.baseNetPpe,
    baseWorkingCapital: baseline.baseWorkingCapital,
    baseEquity: baseline.baseEquity,
    sharesOutstanding: baseline.sharesOutstanding,
    currentPrice: baseline.currentPrice,
    revenueGrowthPct: shockedRevGrowth,
    ebitMarginPct: shockedEbitMargin,
    daPctOfRev: baseline.daPctOfRev,
    capexPctOfRev: shockedCapex,
    nwcPctOfRev: baseline.nwcPctOfRev,
    taxRatePct: baseline.taxRatePct,
    interestRateOnDebtPct: shockedKd,
    payoutRatioPct: baseline.payoutRatioPct,
    waccPct: waccRes.waccPct,
    terminalGrowthPct: shockedTg,
  });

  const y5 = stmt.forecastYears[stmt.forecastYears.length - 1] ?? null;
  const drawdownRiskEstimatePct = Number(
    Math.min(
      65,
      Math.max(
        4,
        Math.abs(shocks.ihsgShockPct) * baseline.beta * shocks.crisisCorrelationMultiplier +
          Math.max(0, waccRes.waccPct - 10) * 1.6
      )
    ).toFixed(2)
  );

  return {
    caseKind,
    name,
    estimationMode,
    waccPct: waccRes.waccPct,
    costOfEquityPct: waccRes.costOfEquityPct,
    intrinsicValuePerShare: stmt.impliedValuation.intrinsicValuePerShare,
    marginOfSafetyPct: stmt.impliedValuation.marginOfSafetyPct,
    impliedEnterpriseValue: stmt.impliedValuation.enterpriseValue,
    impliedEquityValue: stmt.impliedValuation.equityValue,
    year5Revenue: y5?.revenue ?? null,
    year5NetIncome: y5?.netIncome ?? null,
    year5Fcff: y5?.fcff ?? null,
    allYearsBalanced: stmt.allYearsBalanced,
    threeStatement: stmt,
    drawdownRiskEstimatePct,
  };
}

export function runDigitalTwinScenarioComparison(input: {
  baseline: CompanyTwinFinancialBaseline;
  twinEntityType?: DigitalTwinEntityType;
  baselineSnapshotVersion?: number;
  customScenarioName?: string;
  customShocks?: Partial<DigitalTwinScenarioShocks>;
  portfolioContext?: {
    holdings: ReconciledHolding[];
    stocks: StockSummary[];
    portfolioBeta: number;
  } | null;
}): DigitalTwinSimulationComparison {
  const twinEntityType = input.twinEntityType ?? 'COMPANY';
  const baselineSnapshotVersion = input.baselineSnapshotVersion ?? 1;
  const presets: Array<Exclude<TwinScenarioCaseKind, 'USER_DEFINED'>> = ['BASE', 'BULL', 'BEAR', 'HISTORICAL_ANALOGUE', 'SEVERE_STRESS'];
  const scenarios: CompanyScenarioOutcome[] = presets.map((k) => {
    const p = PRESET_SCENARIO_SHOCKS[k];
    return evaluateSingleCompanyScenario(input.baseline, k, p.name, p.estimationMode, p.shocks);
  });

  let activeShocks = PRESET_SCENARIO_SHOCKS.BASE.shocks;
  if (input.customShocks) {
    activeShocks = { ...PRESET_SCENARIO_SHOCKS.BASE.shocks, ...input.customShocks };
    scenarios.push(
      evaluateSingleCompanyScenario(
        input.baseline,
        'USER_DEFINED',
        input.customScenarioName?.trim() || 'Skenario Kustom Pengguna',
        'DETERMINISTIC',
        activeShocks
      )
    );
  }

  // Tornado sensitivity analysis around Base Case
  const baseShocks = PRESET_SCENARIO_SHOCKS.BASE.shocks;
  const runTornado = (
    driver: string,
    unit: string,
    lowLabel: string,
    highLabel: string,
    lowPatch: Partial<DigitalTwinScenarioShocks>,
    highPatch: Partial<DigitalTwinScenarioShocks>
  ): TornadoSensitivityBar => {
    const lowOut = evaluateSingleCompanyScenario(input.baseline, 'USER_DEFINED', `${driver} Low`, 'DETERMINISTIC', {
      ...baseShocks,
      ...lowPatch,
    });
    const highOut = evaluateSingleCompanyScenario(input.baseline, 'USER_DEFINED', `${driver} High`, 'DETERMINISTIC', {
      ...baseShocks,
      ...highPatch,
    });
    const lv = lowOut.intrinsicValuePerShare;
    const hv = highOut.intrinsicValuePerShare;
    const spreadIdr = lv !== null && hv !== null ? Number(Math.abs(hv - lv).toFixed(2)) : 0;
    return {
      driver,
      unit,
      lowLabel,
      highLabel,
      lowIntrinsicValue: lv,
      highIntrinsicValue: hv,
      spreadIdr,
    };
  };

  const tornadoSensitivities: TornadoSensitivityBar[] = [
    runTornado('Pertumbuhan Pendapatan', '% / thn', '-3.0%', '+3.0%', { revenueGrowthDeltaPct: -3 }, { revenueGrowthDeltaPct: 3 }),
    runTornado('Margin EBIT', 'bps', '-200 bps', '+200 bps', { ebitMarginDeltaPct: -2 }, { ebitMarginDeltaPct: 2 }),
    runTornado('BI-Rate / Suku Bunga Acuan', 'bps', '+150 bps', '-100 bps', { biRateShiftBps: 150 }, { biRateShiftBps: -100 }),
    runTornado('Kurs USD/IDR', '%', '+10% Melemah', '-5% Menguat', { usdIdrShockPct: 10 }, { usdIdrShockPct: -5 }),
    runTornado('Equity Risk Premium', '%', '+1.0%', '-0.5%', { equityRiskPremiumDeltaPct: 1.0 }, { equityRiskPremiumDeltaPct: -0.5 }),
    runTornado('Terminal Growth', '%', '-0.75%', '+0.50%', { terminalGrowthDeltaPct: -0.75 }, { terminalGrowthDeltaPct: 0.5 }),
  ].sort((a, b) => b.spreadIdr - a.spreadIdr);

  const portfolioTransmission = input.portfolioContext
    ? computeCorrelatedStressAndMacroTransmission({
        holdings: input.portfolioContext.holdings,
        stocks: input.portfolioContext.stocks,
        portfolioBeta: input.portfolioContext.portfolioBeta,
        shock: {
          ihsgShockPct: activeShocks.ihsgShockPct || -10,
          usdIdrShockPct: activeShocks.usdIdrShockPct || 4,
          biRateShiftBps: activeShocks.biRateShiftBps || 75,
          advHaircutPct: activeShocks.advHaircutPct || 20,
          crisisCorrelationMultiplier: activeShocks.crisisCorrelationMultiplier || 1.25,
        },
      })
    : null;

  return {
    simulationVersion: 'dt-sim-3.0.0',
    executedAt: new Date().toISOString(),
    symbol: input.baseline.symbol,
    twinEntityType,
    baselineSnapshotVersion,
    scenarios,
    tornadoSensitivities,
    portfolioTransmission,
    validationMetadata: {
      engineVersion: 'phase3-digital-twin-3.0.0',
      modelRefs: ['DCF_FCFF_V2', 'CAPM_WACC_V1', 'THREE_STATEMENT_INTEGRATED_V1', 'CORRELATED_MACRO_STRESS_V2'],
      deterministicVsStatisticalNote:
        'Base/Bull/Bear/User-Defined dihitung deterministik melalui mesin 3-Statement + CAPM WACC; Historical Analogue & Severe Stress menyertakan pengali korelasi tail statistik.',
      limitations: [
        'Proyeksi 5 tahun mengasumsikan rasio D&A, modal kerja, dan belanja modal konstan di luar parameter shock yang dipilih.',
        'Untuk sektor perbankan (BBRI/BBCA/BMRI/BBNI), FCF non-finansial bersifat proksi dan harus dikonfirmasi dengan Dividend Discount Model (DDM).',
      ],
      reproducibleParamsHash: computeSimpleHash({ baseline: input.baseline, activeShocks }),
    },
  };
}
