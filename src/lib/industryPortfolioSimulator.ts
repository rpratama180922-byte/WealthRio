import {
  calculateRiskMetrics,
  reconcilePortfolioLedger,
  type CostBasisMethod,
  type LedgerTransaction,
  type RiskMetricsResult,
} from './finance.ts';
import { IDX_COMPANIES, IDX_SECTORS } from '../services/marketData/seedCatalog.ts';

export type FactorStyle = 'DEFENSIVE' | 'CYCLICAL' | 'INCOME' | 'GROWTH' | 'QUALITY';

export type MacroScenarioId =
  | 'HISTORICAL_REAL'
  | 'RATE_CUT_EXPANSION'
  | 'COMMODITY_BOOM'
  | 'DEFENSIVE_ROTATION'
  | 'RATE_HIKE_TIGHTENING'
  | 'MARKET_CRASH_20PCT';

export type RebalanceCadence = 'NONE' | 'QUARTERLY' | 'SEMIANNUAL';

export interface IndustryTaxonomyItem {
  sectorCode: string;
  sectorName: string;
  sectorNameId: string;
  industryCode: string;
  industryName: string;
  industryNameId: string;
  factorStyle: FactorStyle;
  rateSensitivity: number; // positive benefits from rate hikes; negative benefits from rate cuts
  commodityBeta: number;
  defensiveScore: number; // 1 (high beta) to 10 (ultra defensive)
  defaultTickers: string[];
}

const INDUSTRY_PROFILES: Record<
  string,
  { factorStyle: FactorStyle; rateSensitivity: number; commodityBeta: number; defensiveScore: number }
> = {
  BANK: { factorStyle: 'QUALITY', rateSensitivity: 0.35, commodityBeta: 0.15, defensiveScore: 7 },
  FIN_SVC: { factorStyle: 'INCOME', rateSensitivity: -0.45, commodityBeta: 0.1, defensiveScore: 6 },
  TELECOM: { factorStyle: 'INCOME', rateSensitivity: -0.25, commodityBeta: 0.0, defensiveScore: 8 },
  UTILITY: { factorStyle: 'DEFENSIVE', rateSensitivity: -0.35, commodityBeta: 0.05, defensiveScore: 8 },
  FOOD_BEV: { factorStyle: 'DEFENSIVE', rateSensitivity: -0.15, commodityBeta: -0.15, defensiveScore: 9 },
  PERSONAL_CARE: { factorStyle: 'DEFENSIVE', rateSensitivity: -0.1, commodityBeta: -0.1, defensiveScore: 9 },
  RETAIL: { factorStyle: 'GROWTH', rateSensitivity: -0.5, commodityBeta: 0.05, defensiveScore: 5 },
  MEDIA: { factorStyle: 'CYCLICAL', rateSensitivity: -0.4, commodityBeta: 0.0, defensiveScore: 4 },
  COAL: { factorStyle: 'INCOME', rateSensitivity: 0.25, commodityBeta: 1.25, defensiveScore: 4 },
  OIL_GAS: { factorStyle: 'CYCLICAL', rateSensitivity: 0.1, commodityBeta: 0.95, defensiveScore: 5 },
  METALS: { factorStyle: 'CYCLICAL', rateSensitivity: -0.1, commodityBeta: 1.3, defensiveScore: 3 },
  CEMENT: { factorStyle: 'CYCLICAL', rateSensitivity: -0.45, commodityBeta: 0.3, defensiveScore: 5 },
  HOLDING_IND: { factorStyle: 'QUALITY', rateSensitivity: -0.2, commodityBeta: 0.45, defensiveScore: 6 },
  HEAVY_EQ: { factorStyle: 'INCOME', rateSensitivity: 0.1, commodityBeta: 0.9, defensiveScore: 5 },
  PHARMA: { factorStyle: 'DEFENSIVE', rateSensitivity: -0.1, commodityBeta: -0.05, defensiveScore: 9 },
  HOSPITAL: { factorStyle: 'QUALITY', rateSensitivity: -0.2, commodityBeta: 0.0, defensiveScore: 9 },
  REAL_ESTATE: { factorStyle: 'CYCLICAL', rateSensitivity: -0.85, commodityBeta: 0.1, defensiveScore: 4 },
  ECOMMERCE: { factorStyle: 'GROWTH', rateSensitivity: -0.9, commodityBeta: 0.0, defensiveScore: 2 },
  LOGISTICS: { factorStyle: 'GROWTH', rateSensitivity: -0.3, commodityBeta: -0.2, defensiveScore: 6 },
};

export const INDUSTRY_TAXONOMY: IndustryTaxonomyItem[] = IDX_SECTORS.flatMap((sec) =>
  sec.industries.map((ind) => {
    const profile = INDUSTRY_PROFILES[ind.code] ?? {
      factorStyle: 'QUALITY' as FactorStyle,
      rateSensitivity: 0,
      commodityBeta: 0.2,
      defensiveScore: 5,
    };
    const defaultTickers = IDX_COMPANIES.filter((c) => c.industryCode === ind.code).map((c) => c.symbol);
    return {
      sectorCode: sec.code,
      sectorName: sec.name,
      sectorNameId: sec.nameId,
      industryCode: ind.code,
      industryName: ind.name,
      industryNameId: ind.nameId,
      factorStyle: profile.factorStyle,
      rateSensitivity: profile.rateSensitivity,
      commodityBeta: profile.commodityBeta,
      defensiveScore: profile.defensiveScore,
      defaultTickers,
    };
  })
);

export const INDUSTRY_BY_CODE = new Map(INDUSTRY_TAXONOMY.map((i) => [i.industryCode, i]));

export interface MacroScenarioMeta {
  id: MacroScenarioId;
  name: string;
  shortLabel: string;
  description: string;
  ihsgShockAnnualPct: number;
  volatilityMultiplier: number;
}

export const MACRO_SCENARIO_PRESETS: MacroScenarioMeta[] = [
  {
    id: 'HISTORICAL_REAL',
    name: 'Historis Riil BEI (Baseline)',
    shortLabel: 'Historis Riil',
    description: 'Simulasi menggunakan data harga harian OHLCV dan jadwal dividen historis BEI tanpa distorsi skenario tambahan.',
    ihsgShockAnnualPct: 0,
    volatilityMultiplier: 1.0,
  },
  {
    id: 'RATE_CUT_EXPANSION',
    name: 'Siklus Pemangkasan BI Rate',
    shortLabel: 'Rate Cut',
    description: 'Pelonggaran moneter mendorong re-rating Properti, Multifinance, Ritel, Teknologi, dan ekspansi kredit Perbankan.',
    ihsgShockAnnualPct: 9.5,
    volatilityMultiplier: 0.95,
  },
  {
    id: 'COMMODITY_BOOM',
    name: 'Supercycle Komoditas & Hilirisasi',
    shortLabel: 'Komoditas Boom',
    description: 'Lonjakan harga batu bara, nikel, tembaga, dan migas mendongkrak Energi, Logam Dasar, Alat Berat, dan Infrastruktur.',
    ihsgShockAnnualPct: 6.0,
    volatilityMultiplier: 1.15,
  },
  {
    id: 'DEFENSIVE_ROTATION',
    name: 'Rotasi Defensif & Risk-Off',
    shortLabel: 'Rotasi Defensif',
    description: 'Arus dana institusi beralih ke Konsumer Primer, Kesehatan, Telekomunikasi, dan Jalan Tol sementara siklikal melandai.',
    ihsgShockAnnualPct: -4.5,
    volatilityMultiplier: 1.1,
  },
  {
    id: 'RATE_HIKE_TIGHTENING',
    name: 'Pengetatan Moneter & Tekanan Kurs',
    shortLabel: 'BI Rate Naik',
    description: 'Kenaikan imbal hasil obligasi menekan emiten ber-utang/durasi panjang (Properti & Tech), sementara eksportir USD & Bank besar lebih tahan.',
    ihsgShockAnnualPct: -6.0,
    volatilityMultiplier: 1.18,
  },
  {
    id: 'MARKET_CRASH_20PCT',
    name: 'Stress Test Koreksi Pasar -20%',
    shortLabel: 'Stress -20%',
    description: 'Simulasi shock koreksi pasar ekuitas -20% yang dikalibrasi terhadap beta masing-masing industri BEI.',
    ihsgShockAnnualPct: -22.0,
    volatilityMultiplier: 1.45,
  },
];

export interface SimulationPreset {
  id: string;
  name: string;
  badgeLabel: string;
  strategyType: string;
  riskProfile: 'KONSERVATIF' | 'MODERAT' | 'AGRESIF' | 'INCOME';
  description: string;
  defaultCapital: number;
  defaultMonthlyTopUp: number;
  onlySyariah: boolean;
  industryWeights: Record<string, number>; // industryCode -> weight % (sum = 100)
  brokerName: string;
  rdnBank: string;
}

export const INDUSTRY_SIMULATION_PRESETS: SimulationPreset[] = [
  {
    id: 'ALL_WEATHER_11_SEKTOR',
    name: 'Konglomerasi 11 Sektor & 19 Industri',
    badgeLabel: '11 Sektor · 19 Industri',
    strategyType: 'MULTI_INDUSTRY_CORE',
    riskProfile: 'MODERAT',
    description:
      'Portofolio dummy institusional paling lengkap yang mencakup seluruh 11 sektor IDX-IC dan seluruh 19 sub-industri utama Bursa Efek Indonesia.',
    defaultCapital: 250_000_000,
    defaultMonthlyTopUp: 7_500_000,
    onlySyariah: false,
    industryWeights: {
      BANK: 15,
      FIN_SVC: 4,
      TELECOM: 8,
      UTILITY: 5,
      FOOD_BEV: 9,
      PERSONAL_CARE: 4,
      RETAIL: 5,
      MEDIA: 3,
      COAL: 7,
      OIL_GAS: 4,
      METALS: 6,
      CEMENT: 3,
      HOLDING_IND: 6,
      HEAVY_EQ: 5,
      PHARMA: 4,
      HOSPITAL: 4,
      REAL_ESTATE: 3,
      ECOMMERCE: 2,
      LOGISTICS: 3,
    },
    brokerName: 'Mandiri Sekuritas (CC)',
    rdnBank: 'Mandiri',
  },
  {
    id: 'INCOME_DIVIDEN_MULTI_INDUSTRI',
    name: 'Mesin Dividen Lintas Industri',
    badgeLabel: 'High Dividend Yield',
    strategyType: 'DIVIDEND_INCOME',
    riskProfile: 'INCOME',
    description:
      'Kombinasi emiten pembayar dividen tinggi lintas perbankan BUMN, tambang batu bara, alat berat, distribusi gas, telekomunikasi, dan konsumer.',
    defaultCapital: 200_000_000,
    defaultMonthlyTopUp: 5_000_000,
    onlySyariah: false,
    industryWeights: {
      BANK: 24,
      FIN_SVC: 8,
      COAL: 20,
      HEAVY_EQ: 12,
      TELECOM: 10,
      OIL_GAS: 8,
      HOLDING_IND: 8,
      PERSONAL_CARE: 5,
      LOGISTICS: 5,
    },
    brokerName: 'Indo Premier Sekuritas (PD)',
    rdnBank: 'BCA',
  },
  {
    id: 'GROWTH_DIGITAL_FINTECH',
    name: 'Pertumbuhan Ekonomi Baru & Digital',
    badgeLabel: 'Growth & Tech Tilt',
    strategyType: 'GROWTH',
    riskProfile: 'AGRESIF',
    description:
      'Eksposur ke transformasi digital perbankan, multifinance, ekosistem e-commerce, media OTT, ritel gaya hidup, layanan kesehatan modern, dan logistik EV.',
    defaultCapital: 150_000_000,
    defaultMonthlyTopUp: 6_000_000,
    onlySyariah: false,
    industryWeights: {
      BANK: 22,
      FIN_SVC: 8,
      TELECOM: 12,
      ECOMMERCE: 12,
      RETAIL: 14,
      MEDIA: 8,
      HOSPITAL: 10,
      LOGISTICS: 8,
      REAL_ESTATE: 6,
    },
    brokerName: 'Stockbit Sekuritas (XL)',
    rdnBank: 'BCA',
  },
  {
    id: 'COMMODITY_INFRA_CYCLE',
    name: 'Komoditas, Hilirisasi & Infrastruktur',
    badgeLabel: 'Cyclical & Resource',
    strategyType: 'MOMENTUM_TACTICAL',
    riskProfile: 'AGRESIF',
    description:
      'Menangkap siklus komoditas energi, hilirisasi mineral/tembaga/nikel, kontraktor alat berat, distributor BBM industri, jalan tol, dan semen.',
    defaultCapital: 300_000_000,
    defaultMonthlyTopUp: 5_000_000,
    onlySyariah: false,
    industryWeights: {
      METALS: 22,
      COAL: 18,
      OIL_GAS: 14,
      HEAVY_EQ: 14,
      UTILITY: 12,
      CEMENT: 10,
      HOLDING_IND: 10,
    },
    brokerName: 'Mirae Asset Sekuritas (YP)',
    rdnBank: 'BRI',
  },
  {
    id: 'DEFENSIVE_CORE_HEALTH',
    name: 'Defensif Konsumer, Kesehatan & Properti',
    badgeLabel: 'Low-Beta Defensive',
    strategyType: 'CORE_VALUE',
    riskProfile: 'KONSERVATIF',
    description:
      'Portofolio defensif bervolatilitas rendah dengan bobot besar di makanan pokok, produk rumah tangga, rumah sakit, farmasi, tol, dan perbankan inti.',
    defaultCapital: 180_000_000,
    defaultMonthlyTopUp: 4_000_000,
    onlySyariah: false,
    industryWeights: {
      FOOD_BEV: 24,
      BANK: 18,
      HOSPITAL: 14,
      PHARMA: 12,
      PERSONAL_CARE: 10,
      TELECOM: 10,
      UTILITY: 6,
      REAL_ESTATE: 6,
    },
    brokerName: 'BCA Sekuritas (SQ)',
    rdnBank: 'BCA',
  },
  {
    id: 'SYARIAH_MULTI_SEKTOR',
    name: 'Portofolio Syariah Multi-Industri (JII / ISSI)',
    badgeLabel: '100% Saham Syariah',
    strategyType: 'SYARIAH_MULTI_INDUSTRY',
    riskProfile: 'MODERAT',
    description:
      'Simulasi lengkap emiten sesuai prinsip Syariah (DES OJK / JII) terdiversifikasi lintas 10 sektor mulai dari perbankan syariah, telko, konsumer, kesehatan, hingga energi.',
    defaultCapital: 160_000_000,
    defaultMonthlyTopUp: 5_000_000,
    onlySyariah: true,
    industryWeights: {
      BANK: 14,
      TELECOM: 12,
      UTILITY: 8,
      FOOD_BEV: 14,
      RETAIL: 8,
      MEDIA: 4,
      COAL: 8,
      OIL_GAS: 6,
      METALS: 6,
      CEMENT: 4,
      HEAVY_EQ: 6,
      PHARMA: 5,
      HOSPITAL: 5,
    },
    brokerName: 'Phintraco Sekuritas (AT)',
    rdnBank: 'BSI',
  },
];

export interface MarketAssetSnapshot {
  symbol: string;
  name: string;
  sectorCode: string;
  sectorName: string;
  industryCode: string;
  industryName: string;
  isSyariah: boolean;
  latestPrice: number;
  per: number | null;
  pbv: number | null;
  roePct: number | null;
  dividendYieldPct: number | null;
  bars: Array<{ date: string; close: number }>;
  dividends: Array<{
    fiscalYear: number;
    dividendType: string;
    dps: number;
    exDate: string;
    paymentDate: string | null;
  }>;
}

export interface MultiIndustrySimulationRequest {
  presetId: string;
  portfolioName?: string;
  industryWeights: Record<string, number>;
  initialCapital: number;
  monthlyContribution: number;
  horizonMonths: 3 | 6 | 12 | 18 | 24;
  costBasisMethod: CostBasisMethod;
  rebalanceCadence: RebalanceCadence;
  scenarioId: MacroScenarioId;
  includeDividends: boolean;
  onlySyariah: boolean;
  buyFeePct?: number;
  sellFeePct?: number;
  dividendTaxPct?: number;
  customSectorShockPct?: Record<string, number>;
}

export interface SimulatedIndustrySummary {
  sectorCode: string;
  sectorName: string;
  industryCode: string;
  industryName: string;
  factorStyle: FactorStyle;
  targetWeightPct: number;
  actualWeightPct: number;
  weightDriftPct: number;
  tickerCount: number;
  tickers: string[];
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  dividendIncome: number;
  contributionToReturnPct: number;
}

export interface SimulatedHoldingRow {
  symbol: string;
  name: string;
  sectorCode: string;
  sectorName: string;
  industryCode: string;
  industryName: string;
  isSyariah: boolean;
  units: number;
  lots: number;
  avgCost: number;
  marketPrice: number;
  marketValue: number;
  targetWeightPct: number;
  actualWeightPct: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  dividendReceived: number;
  per: number | null;
  pbv: number | null;
  roePct: number | null;
}

export interface SimulatedEquityPoint {
  date: string;
  totalValue: number;
  equityValue: number;
  cashBalance: number;
  cumulativeInvested: number;
  portfolioReturnPct: number;
  benchmarkReturnPct: number;
  drawdownPct: number;
}

export interface SimulatedDividendEvent {
  symbol: string;
  sectorName: string;
  industryName: string;
  exDate: string;
  paymentDate: string;
  dps: number;
  unitsHeld: number;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
}

export interface MultiIndustrySimulationResult {
  generatedAt: string;
  config: MultiIndustrySimulationRequest;
  presetName: string;
  startDate: string;
  endDate: string;
  tradingDays: number;
  summary: {
    initialCapital: number;
    totalDeposits: number;
    cashBalance: number;
    equityValue: number;
    totalValue: number;
    realizedPnlAvgCost: number;
    realizedPnlFifo: number;
    unrealizedPnl: number;
    dividendIncomeNet: number;
    totalFeesAndTaxes: number;
    totalReturnAmount: number;
    totalReturnPct: number;
    benchmarkReturnPct: number;
    excessReturnPct: number;
    activeIndustriesCount: number;
    activeSectorsCount: number;
    activeHoldingsCount: number;
    sectorHhi: number; // 0-10000
    diversificationScore: number; // 0-100
  };
  riskMetrics: RiskMetricsResult;
  industries: SimulatedIndustrySummary[];
  sectors: Array<{
    sectorCode: string;
    sectorName: string;
    targetWeightPct: number;
    actualWeightPct: number;
    marketValue: number;
    unrealizedPnl: number;
    unrealizedPnlPct: number;
    dividendIncome: number;
    industryCount: number;
  }>;
  holdings: SimulatedHoldingRow[];
  transactions: LedgerTransaction[];
  dividendSchedule: SimulatedDividendEvent[];
  equityCurve: SimulatedEquityPoint[];
  correlationMatrix: {
    labels: string[];
    values: Array<[number, number, number]>;
  };
  scenarioComparison: Array<{
    scenarioId: MacroScenarioId;
    name: string;
    projectedTotalValue: number;
    projectedReturnPct: number;
    impactVsBaselinePct: number;
  }>;
}

function getScenarioIndustryAnnualImpact(
  scenarioId: MacroScenarioId,
  industry: IndustryTaxonomyItem,
  customSectorShockPct?: Record<string, number>
): number {
  if (scenarioId === 'HISTORICAL_REAL') {
    const custom = customSectorShockPct?.[industry.sectorCode];
    return typeof custom === 'number' && Number.isFinite(custom) ? custom / 100 : 0;
  }

  let shockPct = 0;
  switch (scenarioId) {
    case 'RATE_CUT_EXPANSION':
      shockPct = -industry.rateSensitivity * 16 + (industry.factorStyle === 'GROWTH' ? 6 : 3);
      break;
    case 'COMMODITY_BOOM':
      shockPct = industry.commodityBeta * 22 + (industry.industryCode === 'HEAVY_EQ' ? 10 : 0);
      break;
    case 'DEFENSIVE_ROTATION':
      shockPct = (industry.defensiveScore - 5.5) * 4.2 - industry.commodityBeta * 6;
      break;
    case 'RATE_HIKE_TIGHTENING':
      shockPct = industry.rateSensitivity * 14 + industry.commodityBeta * 5 - 3;
      break;
    case 'MARKET_CRASH_20PCT': {
      const betaProxy = 1.45 - industry.defensiveScore * 0.085 + Math.abs(industry.commodityBeta) * 0.12;
      shockPct = -20 * Math.max(0.45, betaProxy);
      break;
    }
  }

  const customOverride = customSectorShockPct?.[industry.sectorCode];
  if (typeof customOverride === 'number' && Number.isFinite(customOverride)) {
    shockPct += customOverride;
  }
  return shockPct / 100;
}

export function normalizeIndustryWeights(
  weights: Record<string, number>,
  onlySyariah = false,
  catalogAssets?: MarketAssetSnapshot[]
): Record<string, number> {
  const validIndustries = new Set(
    INDUSTRY_TAXONOMY.filter((ind) => {
      if (!onlySyariah) return true;
      if (catalogAssets && catalogAssets.length > 0) {
        return catalogAssets.some((a) => a.industryCode === ind.industryCode && a.isSyariah);
      }
      return IDX_COMPANIES.some((c) => c.industryCode === ind.industryCode && c.isSyariah);
    }).map((i) => i.industryCode)
  );

  const cleaned: Record<string, number> = {};
  let total = 0;
  for (const [code, raw] of Object.entries(weights)) {
    if (!validIndustries.has(code)) continue;
    const val = Number(raw);
    if (Number.isFinite(val) && val > 0) {
      cleaned[code] = val;
      total += val;
    }
  }

  if (total <= 0) {
    // Fallback equal weight across valid industries
    const list = Array.from(validIndustries);
    const each = list.length > 0 ? 100 / list.length : 0;
    const eq: Record<string, number> = {};
    list.forEach((code) => {
      eq[code] = Number(each.toFixed(2));
    });
    return eq;
  }

  const normalized: Record<string, number> = {};
  for (const [code, val] of Object.entries(cleaned)) {
    normalized[code] = (val / total) * 100;
  }
  return normalized;
}

function roundLotUnits(targetCash: number, price: number): number {
  if (price <= 0 || targetCash <= 0) return 0;
  const lotCost = price * 100;
  const lots = Math.floor(targetCash / lotCost);
  return Math.max(0, lots) * 100;
}

export function runMultiIndustrySimulation(
  request: MultiIndustrySimulationRequest,
  universe: MarketAssetSnapshot[],
  ihsgBars: Array<{ date: string; close: number }>
): MultiIndustrySimulationResult {
  const buyFeePct = request.buyFeePct ?? 0.0015;
  const sellFeePct = request.sellFeePct ?? 0.0025;
  const dividendTaxPct = request.dividendTaxPct ?? 0.1;
  const initialCapital = Math.max(5_000_000, request.initialCapital || 150_000_000);
  const monthlyContribution = Math.max(0, request.monthlyContribution || 0);

  const normalizedWeights = normalizeIndustryWeights(request.industryWeights, request.onlySyariah, universe);
  const presetMeta = INDUSTRY_SIMULATION_PRESETS.find((p) => p.id === request.presetId);

  // Determine common date window from IHSG or longest asset series
  const refDatesSource =
    ihsgBars.length >= 40
      ? ihsgBars.map((b) => b.date)
      : (universe[0]?.bars ?? []).map((b) => b.date);

  const targetBarCount = Math.min(
    refDatesSource.length,
    Math.max(40, Math.round(request.horizonMonths * 21))
  );
  const windowDates = refDatesSource.slice(-targetBarCount);
  const startDate = windowDates[0] ?? new Date().toISOString().slice(0, 10);
  const endDate = windowDates[windowDates.length - 1] ?? startDate;
  const dateIndexMap = new Map(windowDates.map((d, idx) => [d, idx]));

  // Select eligible assets per industry (max 2 top representative assets per active industry to keep trades realistic & legible)
  interface SelectedAssetPlan {
    asset: MarketAssetSnapshot;
    industry: IndustryTaxonomyItem;
    targetWeightPct: number;
    adjustedSeries: number[]; // aligned to windowDates
  }

  const selectedPlans: SelectedAssetPlan[] = [];
  const assetBySym = new Map(universe.map((a) => [a.symbol, a]));

  const ihsgByDate = new Map(ihsgBars.map((b) => [b.date, b.close]));
  const alignedIhsgBase: number[] = [];
  let lastIhsg = ihsgBars.find((b) => b.date >= startDate)?.close ?? ihsgBars[0]?.close ?? 7200;
  for (const d of windowDates) {
    const px = ihsgByDate.get(d);
    if (px && px > 0) lastIhsg = px;
    alignedIhsgBase.push(lastIhsg);
  }

  const scenarioMeta =
    MACRO_SCENARIO_PRESETS.find((s) => s.id === request.scenarioId) ?? MACRO_SCENARIO_PRESETS[0];

  const adjustedIhsg = alignedIhsgBase.map((px, i) => {
    const frac = windowDates.length > 1 ? i / (windowDates.length - 1) : 0;
    const shockMul = Math.exp((scenarioMeta.ihsgShockAnnualPct / 100) * frac * (windowDates.length / 252));
    return px * shockMul;
  });

  for (const [indCode, indWeightPct] of Object.entries(normalizedWeights)) {
    if (indWeightPct <= 0.05) continue;
    const indMeta = INDUSTRY_BY_CODE.get(indCode);
    if (!indMeta) continue;

    const candidates = universe
      .filter((a) => a.industryCode === indCode && (!request.onlySyariah || a.isSyariah) && a.bars.length > 10)
      .sort((a, b) => {
        // Prefer larger/core representative tickers first
        const aDiv = a.dividendYieldPct ?? 0;
        const bDiv = b.dividendYieldPct ?? 0;
        if (request.presetId === 'INCOME_DIVIDEN_MULTI_INDUSTRI') return bDiv - aDiv;
        return b.bars.length - a.bars.length || a.symbol.localeCompare(b.symbol);
      });

    if (candidates.length === 0) continue;

    // Use up to 2 issuers when industry weight >= 12% and 2+ issuers exist, else 1 primary issuer
    const pickCount = indWeightPct >= 12 && candidates.length >= 2 ? 2 : 1;
    const chosen = candidates.slice(0, pickCount);
    const weightSplits = pickCount === 2 ? [0.6, 0.4] : [1.0];

    const annualImpact = getScenarioIndustryAnnualImpact(
      request.scenarioId,
      indMeta,
      request.customSectorShockPct
    );

    chosen.forEach((asset, cIdx) => {
      const barMap = new Map(asset.bars.map((b) => [b.date, b.close]));
      let lastPx = asset.bars.find((b) => b.date >= startDate)?.close ?? asset.bars[0]?.close ?? asset.latestPrice;
      const rawSeries: number[] = [];
      for (const d of windowDates) {
        const px = barMap.get(d);
        if (px && px > 0) lastPx = px;
        rawSeries.push(lastPx);
      }

      const yearsFactor = Math.max(0.25, windowDates.length / 252);
      const meanLog = rawSeries.length > 1 ? Math.log(rawSeries[rawSeries.length - 1] / Math.max(1, rawSeries[0])) : 0;
      const adjustedSeries = rawSeries.map((px, idx) => {
        const frac = windowDates.length > 1 ? idx / (windowDates.length - 1) : 0;
        const baselineDriftAdj = Math.exp(annualImpact * frac * yearsFactor);
        // Volatility scale around trend when stress scenarios active
        const expectedLog = meanLog * frac;
        const actualLog = Math.log(Math.max(1, px) / Math.max(1, rawSeries[0]));
        const residual = actualLog - expectedLog;
        const volFactor = scenarioMeta.volatilityMultiplier;
        const scaledLog = expectedLog + residual * volFactor;
        const scaledPx = rawSeries[0] * Math.exp(scaledLog) * baselineDriftAdj;
        return Math.max(50, Math.round(scaledPx));
      });

      selectedPlans.push({
        asset,
        industry: indMeta,
        targetWeightPct: indWeightPct * weightSplits[cIdx],
        adjustedSeries,
      });
    });
  }

  // Re-normalize selected plans weights strictly to 100%
  const sumTarget = selectedPlans.reduce((s, p) => s + p.targetWeightPct, 0);
  if (sumTarget > 0) {
    selectedPlans.forEach((p) => {
      p.targetWeightPct = (p.targetWeightPct / sumTarget) * 100;
    });
  }

  // Generate realistic multi-date ledger transactions
  const ledger: LedgerTransaction[] = [];
  const dividendSchedule: SimulatedDividendEvent[] = [];
  const heldUnits = new Map<string, number>();
  let rdnCash = 0;
  let txSeq = 1;

  const nextId = () => `sim-tx-${String(txSeq++).padStart(4, '0')}`;

  if (windowDates.length > 0 && selectedPlans.length > 0) {
    // Day 0: Initial Deposit
    const day0 = windowDates[0];
    ledger.push({
      id: nextId(),
      symbol: null,
      assetName: null,
      sectorName: null,
      txType: 'DEPOSIT',
      txDate: `${day0}T02:00:00.000Z`,
      units: 1,
      price: initialCapital,
      feeAmount: 0,
      taxAmount: 0,
      notes: `Setoran modal awal simulasi ${presetMeta?.name ?? 'Multi-Industri'}`,
    });
    rdnCash += initialCapital;

    // Reserve ~4% liquidity buffer so RDN never goes negative after fees & IDX lot rounding
    const deployableInitial = initialCapital * 0.96;

    // Tranche 1 & Tranche 2 staged buys across the first 2-4 trading days (and partial profit-take later if >= 60 bars)
    const stageOffset1 = 0;
    const stageOffset2 = Math.min(windowDates.length - 1, 8);

    selectedPlans.forEach((plan, pIdx) => {
      const allocCashTotal = (plan.targetWeightPct / 100) * deployableInitial;
      const twoTranches = allocCashTotal >= plan.adjustedSeries[0] * 400 && windowDates.length > 15;
      const tranche1Budget = twoTranches ? allocCashTotal * 0.65 : allocCashTotal;
      const dIdx1 = Math.min(windowDates.length - 1, stageOffset1 + (pIdx % 3));
      const px1 = plan.adjustedSeries[dIdx1];
      const units1 = roundLotUnits(tranche1Budget / (1 + buyFeePct), px1);

      if (units1 > 0) {
        const gross1 = units1 * px1;
        const fee1 = Math.round(gross1 * buyFeePct);
        if (rdnCash >= gross1 + fee1) {
          rdnCash -= gross1 + fee1;
          heldUnits.set(plan.asset.symbol, (heldUnits.get(plan.asset.symbol) ?? 0) + units1);
          ledger.push({
            id: nextId(),
            symbol: plan.asset.symbol,
            assetName: plan.asset.name,
            sectorName: plan.industry.sectorNameId,
            txType: 'BUY',
            txDate: `${windowDates[dIdx1]}T03:15:00.000Z`,
            units: units1,
            price: px1,
            feeAmount: fee1,
            taxAmount: 0,
            notes: `Alokasi awal ${plan.industry.industryNameId} (Tranche 1)`,
          });
        }
      }

      if (twoTranches) {
        const tranche2Budget = allocCashTotal * 0.35;
        const dIdx2 = Math.min(windowDates.length - 1, stageOffset2 + (pIdx % 4));
        const px2 = plan.adjustedSeries[dIdx2];
        const units2 = roundLotUnits(tranche2Budget / (1 + buyFeePct), px2);
        if (units2 > 0) {
          const gross2 = units2 * px2;
          const fee2 = Math.round(gross2 * buyFeePct);
          if (rdnCash >= gross2 + fee2) {
            rdnCash -= gross2 + fee2;
            heldUnits.set(plan.asset.symbol, (heldUnits.get(plan.asset.symbol) ?? 0) + units2);
            ledger.push({
              id: nextId(),
              symbol: plan.asset.symbol,
              assetName: plan.asset.name,
              sectorName: plan.industry.sectorNameId,
              txType: 'BUY',
              txDate: `${windowDates[dIdx2]}T04:10:00.000Z`,
              units: units2,
              price: px2,
              feeAmount: fee2,
              taxAmount: 0,
              notes: `Akumulasi bertahap ${plan.industry.industryNameId} (Tranche 2)`,
            });
          }
        }
      }
    });

    // Monthly top-ups & periodic rebalancing / partial profit-taking
    const rebalanceEveryBars =
      request.rebalanceCadence === 'QUARTERLY'
        ? 63
        : request.rebalanceCadence === 'SEMIANNUAL'
          ? 126
          : 0;

    let lastMonth = windowDates[0].slice(0, 7);
    let lastRebalanceIdx = 0;

    for (let i = 1; i < windowDates.length - 1; i++) {
      const dateStr = windowDates[i];
      const monthKey = dateStr.slice(0, 7);

      // Monthly DCA top-up & deploy to most underweight industry positions
      if (monthKey !== lastMonth && monthlyContribution > 0) {
        lastMonth = monthKey;
        ledger.push({
          id: nextId(),
          symbol: null,
          assetName: null,
          sectorName: null,
          txType: 'DEPOSIT',
          txDate: `${dateStr}T02:30:00.000Z`,
          units: 1,
          price: monthlyContribution,
          feeAmount: 0,
          taxAmount: 0,
          notes: `Top-up DCA bulanan (${monthKey})`,
        });
        rdnCash += monthlyContribution;

        // Calculate current equity weights and allocate DCA cash to top 4 most underweight holdings
        const totalEq = selectedPlans.reduce(
          (s, p) => s + (heldUnits.get(p.asset.symbol) ?? 0) * p.adjustedSeries[i],
          0
        );
        const totalNav = totalEq + rdnCash;
        const underweights = selectedPlans
          .map((p) => {
            const curVal = (heldUnits.get(p.asset.symbol) ?? 0) * p.adjustedSeries[i];
            const curW = totalNav > 0 ? (curVal / totalNav) * 100 : 0;
            return { plan: p, gap: p.targetWeightPct - curW, px: p.adjustedSeries[i] };
          })
          .filter((x) => x.gap > 0 && x.px > 0)
          .sort((a, b) => b.gap - a.gap)
          .slice(0, 4);

        const totalGap = underweights.reduce((s, u) => s + u.gap, 0);
        const deployDca = rdnCash * 0.9;
        for (const u of underweights) {
          const shareCash = totalGap > 0 ? (u.gap / totalGap) * deployDca : 0;
          const buyUnits = roundLotUnits(shareCash / (1 + buyFeePct), u.px);
          if (buyUnits > 0) {
            const gross = buyUnits * u.px;
            const fee = Math.round(gross * buyFeePct);
            if (rdnCash >= gross + fee) {
              rdnCash -= gross + fee;
              heldUnits.set(u.plan.asset.symbol, (heldUnits.get(u.plan.asset.symbol) ?? 0) + buyUnits);
              ledger.push({
                id: nextId(),
                symbol: u.plan.asset.symbol,
                assetName: u.plan.asset.name,
                sectorName: u.plan.industry.sectorNameId,
                txType: 'BUY',
                txDate: `${dateStr}T06:00:00.000Z`,
                units: buyUnits,
                price: u.px,
                feeAmount: fee,
                taxAmount: 0,
                notes: `DCA otomatis ${u.plan.industry.industryNameId}`,
              });
            }
          }
        }
      }

      // Dividend payouts on ex-date
      if (request.includeDividends) {
        for (const plan of selectedPlans) {
          const units = heldUnits.get(plan.asset.symbol) ?? 0;
          if (units <= 0) continue;
          for (const dv of plan.asset.dividends) {
            if (dv.exDate === dateStr && dv.dps > 0) {
              const grossDiv = Math.round(units * dv.dps);
              const taxDiv = Math.round(grossDiv * dividendTaxPct);
              const netDiv = grossDiv - taxDiv;
              rdnCash += netDiv;
              ledger.push({
                id: nextId(),
                symbol: plan.asset.symbol,
                assetName: plan.asset.name,
                sectorName: plan.industry.sectorNameId,
                txType: 'DIVIDEND',
                txDate: `${dateStr}T08:00:00.000Z`,
                units,
                price: dv.dps,
                feeAmount: 0,
                taxAmount: taxDiv,
                notes: `Dividen ${dv.dividendType} FY${dv.fiscalYear} (${plan.industry.industryNameId})`,
              });
              dividendSchedule.push({
                symbol: plan.asset.symbol,
                sectorName: plan.industry.sectorNameId,
                industryName: plan.industry.industryNameId,
                exDate: dv.exDate,
                paymentDate: dv.paymentDate ?? dv.exDate,
                dps: dv.dps,
                unitsHeld: units,
                grossAmount: grossDiv,
                taxAmount: taxDiv,
                netAmount: netDiv,
              });
            }
          }
        }
      }

      // Rebalancing / partial profit taking (creates realistic SELL orders and demonstrates AVG_COST vs FIFO)
      if (rebalanceEveryBars > 0 && i - lastRebalanceIdx >= rebalanceEveryBars) {
        lastRebalanceIdx = i;
        const totalEq = selectedPlans.reduce(
          (s, p) => s + (heldUnits.get(p.asset.symbol) ?? 0) * p.adjustedSeries[i],
          0
        );
        const nav = totalEq + rdnCash;

        // First trim overweights > +1.5% drift
        for (const plan of selectedPlans) {
          const curUnits = heldUnits.get(plan.asset.symbol) ?? 0;
          if (curUnits < 200) continue;
          const px = plan.adjustedSeries[i];
          const curVal = curUnits * px;
          const targetVal = (plan.targetWeightPct / 100) * nav;
          const excessVal = curVal - targetVal;
          if (excessVal > nav * 0.015 && excessVal >= px * 100) {
            const sellLots = Math.min(Math.floor(curUnits / 100) - 1, Math.floor(excessVal / (px * 100)));
            const sellUnits = sellLots * 100;
            if (sellUnits > 0) {
              const gross = sellUnits * px;
              const fee = Math.round(gross * sellFeePct);
              rdnCash += gross - fee;
              heldUnits.set(plan.asset.symbol, curUnits - sellUnits);
              ledger.push({
                id: nextId(),
                symbol: plan.asset.symbol,
                assetName: plan.asset.name,
                sectorName: plan.industry.sectorNameId,
                txType: 'SELL',
                txDate: `${dateStr}T07:00:00.000Z`,
                units: sellUnits,
                price: px,
                feeAmount: fee,
                taxAmount: 0,
                notes: `Rebalancing trim overweight (${plan.industry.industryNameId})`,
              });
            }
          }
        }

        // Then top up underweights
        for (const plan of selectedPlans) {
          const curUnits = heldUnits.get(plan.asset.symbol) ?? 0;
          const px = plan.adjustedSeries[i];
          const curVal = curUnits * px;
          const targetVal = (plan.targetWeightPct / 100) * nav;
          const deficitVal = targetVal - curVal;
          if (deficitVal > nav * 0.01 && rdnCash > px * 100 * (1 + buyFeePct)) {
            const buyUnits = roundLotUnits(Math.min(deficitVal, rdnCash * 0.85) / (1 + buyFeePct), px);
            if (buyUnits > 0) {
              const gross = buyUnits * px;
              const fee = Math.round(gross * buyFeePct);
              if (rdnCash >= gross + fee) {
                rdnCash -= gross + fee;
                heldUnits.set(plan.asset.symbol, curUnits + buyUnits);
                ledger.push({
                  id: nextId(),
                  symbol: plan.asset.symbol,
                  assetName: plan.asset.name,
                  sectorName: plan.industry.sectorNameId,
                  txType: 'BUY',
                  txDate: `${dateStr}T07:20:00.000Z`,
                  units: buyUnits,
                  price: px,
                  feeAmount: fee,
                  taxAmount: 0,
                  notes: `Rebalancing akumulasi underweight (${plan.industry.industryNameId})`,
                });
              }
            }
          }
        }
      }
    }

    // Fallback pro-rata dividend if window didn't include historical ex-dates or horizon < 12M
    if (request.includeDividends && dividendSchedule.length === 0) {
      const midIdx = Math.floor(windowDates.length * 0.72);
      const midDate = windowDates[midIdx] ?? endDate;
      for (const plan of selectedPlans.slice(0, 8)) {
        const units = heldUnits.get(plan.asset.symbol) ?? 0;
        const annualDps = plan.asset.dividends.reduce((s, d) => s + d.dps, 0);
        if (units <= 0 || annualDps <= 0) continue;
        const scaledDps = Math.round(annualDps * Math.min(1, request.horizonMonths / 12));
        if (scaledDps <= 0) continue;
        const grossDiv = Math.round(units * scaledDps);
        const taxDiv = Math.round(grossDiv * dividendTaxPct);
        const netDiv = grossDiv - taxDiv;
        ledger.push({
          id: nextId(),
          symbol: plan.asset.symbol,
          assetName: plan.asset.name,
          sectorName: plan.industry.sectorNameId,
          txType: 'DIVIDEND',
          txDate: `${midDate}T08:00:00.000Z`,
          units,
          price: scaledDps,
          feeAmount: 0,
          taxAmount: taxDiv,
          notes: `Estimasi Dividen Tunai Pro-Rata (${plan.industry.industryNameId})`,
        });
        dividendSchedule.push({
          symbol: plan.asset.symbol,
          sectorName: plan.industry.sectorNameId,
          industryName: plan.industry.industryNameId,
          exDate: midDate,
          paymentDate: endDate,
          dps: scaledDps,
          unitsHeld: units,
          grossAmount: grossDiv,
          taxAmount: taxDiv,
          netAmount: netDiv,
        });
      }
    }
  }

  // Final end-date prices map
  const endPriceMap: Record<string, number> = {};
  for (const plan of selectedPlans) {
    endPriceMap[plan.asset.symbol] =
      plan.adjustedSeries[plan.adjustedSeries.length - 1] ?? plan.asset.latestPrice;
  }

  // Exact ledger reconciliation for both AVG_COST and FIFO
  const avgSummary = reconcilePortfolioLedger(ledger, endPriceMap, 'AVG_COST', false);
  const fifoSummary = reconcilePortfolioLedger(ledger, endPriceMap, 'FIFO', false);
  const chosenSummary = request.costBasisMethod === 'FIFO' ? fifoSummary : avgSummary;

  // Build daily equity curve from ledger state + adjusted prices (Time-Weighted Return to neutralize cashflows vs IHSG)
  const txByDate = new Map<string, LedgerTransaction[]>();
  for (const tx of ledger) {
    const d = tx.txDate.slice(0, 10);
    const list = txByDate.get(d) ?? [];
    list.push(tx);
    txByDate.set(d, list);
  }

  const runningUnits = new Map<string, number>();
  let runningCash = 0;
  let runningDeposits = 0;
  let prevEndNav = 0;
  let twrIndex = 100;
  let twrPeak = 100;
  const dailyPortReturns: number[] = [];
  const dailyIhsgReturns: number[] = [];
  const equityCurve: SimulatedEquityPoint[] = [];

  for (let i = 0; i < windowDates.length; i++) {
    const d = windowDates[i];
    const dayTxs = txByDate.get(d) ?? [];
    let dayExternalFlow = 0;

    for (const tx of dayTxs) {
      if (tx.txType === 'DEPOSIT') {
        const net = tx.price * tx.units - tx.feeAmount - tx.taxAmount;
        runningCash += net;
        runningDeposits += net;
        dayExternalFlow += net;
      } else if (tx.txType === 'BUY' && tx.symbol) {
        const totalCost = tx.units * tx.price + tx.feeAmount + tx.taxAmount;
        runningCash -= totalCost;
        runningUnits.set(tx.symbol, (runningUnits.get(tx.symbol) ?? 0) + tx.units);
      } else if (tx.txType === 'SELL' && tx.symbol) {
        const netProc = tx.units * tx.price - tx.feeAmount - tx.taxAmount;
        runningCash += netProc;
        runningUnits.set(tx.symbol, Math.max(0, (runningUnits.get(tx.symbol) ?? 0) - tx.units));
      } else if (tx.txType === 'DIVIDEND') {
        const netDiv = tx.units * tx.price - tx.feeAmount - tx.taxAmount;
        runningCash += netDiv;
      }
    }

    let equityVal = 0;
    for (const plan of selectedPlans) {
      const u = runningUnits.get(plan.asset.symbol) ?? 0;
      if (u > 0) equityVal += u * plan.adjustedSeries[i];
    }
    const nav = equityVal + runningCash;

    if (i > 0 && prevEndNav + dayExternalFlow > 0) {
      const subRet = (nav - dayExternalFlow - prevEndNav) / (prevEndNav + dayExternalFlow * 0.5);
      const boundedRet = Math.max(-0.35, Math.min(0.35, subRet));
      dailyPortReturns.push(boundedRet);
      twrIndex *= 1 + boundedRet;
      if (twrIndex > twrPeak) twrPeak = twrIndex;
    } else if (i > 0) {
      dailyPortReturns.push(0);
    }

    if (i > 0 && adjustedIhsg[i - 1] > 0) {
      dailyIhsgReturns.push((adjustedIhsg[i] - adjustedIhsg[i - 1]) / adjustedIhsg[i - 1]);
    }

    const drawdownPct = twrPeak > 0 ? ((twrIndex - twrPeak) / twrPeak) * 100 : 0;
    const ihsgRetPct =
      adjustedIhsg[0] > 0 ? ((adjustedIhsg[i] - adjustedIhsg[0]) / adjustedIhsg[0]) * 100 : 0;

    equityCurve.push({
      date: d,
      totalValue: Math.round(nav),
      equityValue: Math.round(equityVal),
      cashBalance: Math.round(runningCash),
      cumulativeInvested: Math.round(runningDeposits),
      portfolioReturnPct: Number((twrIndex - 100).toFixed(2)),
      benchmarkReturnPct: Number(ihsgRetPct.toFixed(2)),
      drawdownPct: Number(drawdownPct.toFixed(2)),
    });

    prevEndNav = nav;
  }

  const riskMetrics = calculateRiskMetrics(dailyPortReturns, dailyIhsgReturns, 0.06);

  // Per-holding attribution rows
  const planBySym = new Map(selectedPlans.map((p) => [p.asset.symbol, p]));
  const holdingRows: SimulatedHoldingRow[] = chosenSummary.holdings
    .filter((h) => h.units > 0 || Math.abs(h.realizedPnl) > 0 || h.dividendReceived > 0)
    .map((h) => {
      const plan = planBySym.get(h.symbol);
      const a = plan?.asset ?? assetBySym.get(h.symbol);
      return {
        symbol: h.symbol,
        name: a?.name ?? h.assetName,
        sectorCode: a?.sectorCode ?? 'IDXFIN',
        sectorName: a?.sectorName ?? h.sectorName,
        industryCode: a?.industryCode ?? 'BANK',
        industryName: a?.industryName ?? h.sectorName,
        isSyariah: a?.isSyariah ?? false,
        units: h.units,
        lots: h.lots,
        avgCost: h.avgCost,
        marketPrice: h.marketPrice ?? 0,
        marketValue: h.marketValue ?? 0,
        targetWeightPct: Number((plan?.targetWeightPct ?? 0).toFixed(2)),
        actualWeightPct: Number((h.weightPct ?? 0).toFixed(2)),
        unrealizedPnl: h.unrealizedPnl ?? 0,
        unrealizedPnlPct: h.unrealizedPnlPct ?? 0,
        realizedPnl: h.realizedPnl,
        dividendReceived: h.dividendReceived,
        per: a?.per ?? null,
        pbv: a?.pbv ?? null,
        roePct: a?.roePct ?? null,
      };
    });

  // Aggregate by 19 Industries
  const industryMap = new Map<string, SimulatedIndustrySummary>();
  for (const plan of selectedPlans) {
    const code = plan.industry.industryCode;
    if (!industryMap.has(code)) {
      industryMap.set(code, {
        sectorCode: plan.industry.sectorCode,
        sectorName: plan.industry.sectorNameId,
        industryCode: code,
        industryName: plan.industry.industryNameId,
        factorStyle: plan.industry.factorStyle,
        targetWeightPct: 0,
        actualWeightPct: 0,
        weightDriftPct: 0,
        tickerCount: 0,
        tickers: [],
        marketValue: 0,
        costBasis: 0,
        unrealizedPnl: 0,
        unrealizedPnlPct: 0,
        realizedPnl: 0,
        dividendIncome: 0,
        contributionToReturnPct: 0,
      });
    }
    const row = industryMap.get(code)!;
    row.targetWeightPct += plan.targetWeightPct;
    if (!row.tickers.includes(plan.asset.symbol)) {
      row.tickers.push(plan.asset.symbol);
      row.tickerCount++;
    }
  }

  const totalDeposits = chosenSummary.netExternalCashflow;
  for (const h of holdingRows) {
    const row = industryMap.get(h.industryCode);
    if (!row) continue;
    row.marketValue += h.marketValue;
    row.costBasis += h.units * h.avgCost;
    row.unrealizedPnl += h.unrealizedPnl;
    row.realizedPnl += h.realizedPnl;
    row.dividendIncome += h.dividendReceived;
    row.actualWeightPct += h.actualWeightPct;
  }

  const industriesSummary = Array.from(industryMap.values())
    .map((row) => ({
      ...row,
      targetWeightPct: Number(row.targetWeightPct.toFixed(2)),
      actualWeightPct: Number(row.actualWeightPct.toFixed(2)),
      weightDriftPct: Number((row.actualWeightPct - row.targetWeightPct).toFixed(2)),
      unrealizedPnlPct: row.costBasis > 0 ? Number(((row.unrealizedPnl / row.costBasis) * 100).toFixed(2)) : 0,
      contributionToReturnPct:
        totalDeposits > 0
          ? Number((((row.unrealizedPnl + row.realizedPnl + row.dividendIncome) / totalDeposits) * 100).toFixed(2))
          : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  // Aggregate by 11 Sectors
  const sectorAgg = new Map<
    string,
    {
      sectorCode: string;
      sectorName: string;
      targetWeightPct: number;
      actualWeightPct: number;
      marketValue: number;
      costBasis: number;
      unrealizedPnl: number;
      dividendIncome: number;
      industryCodes: Set<string>;
    }
  >();

  for (const ind of industriesSummary) {
    if (!sectorAgg.has(ind.sectorCode)) {
      sectorAgg.set(ind.sectorCode, {
        sectorCode: ind.sectorCode,
        sectorName: ind.sectorName,
        targetWeightPct: 0,
        actualWeightPct: 0,
        marketValue: 0,
        costBasis: 0,
        unrealizedPnl: 0,
        dividendIncome: 0,
        industryCodes: new Set<string>(),
      });
    }
    const s = sectorAgg.get(ind.sectorCode)!;
    s.targetWeightPct += ind.targetWeightPct;
    s.actualWeightPct += ind.actualWeightPct;
    s.marketValue += ind.marketValue;
    s.costBasis += ind.costBasis;
    s.unrealizedPnl += ind.unrealizedPnl;
    s.dividendIncome += ind.dividendIncome;
    s.industryCodes.add(ind.industryCode);
  }

  const sectorsSummary = Array.from(sectorAgg.values())
    .map((s) => ({
      sectorCode: s.sectorCode,
      sectorName: s.sectorName,
      targetWeightPct: Number(s.targetWeightPct.toFixed(2)),
      actualWeightPct: Number(s.actualWeightPct.toFixed(2)),
      marketValue: s.marketValue,
      unrealizedPnl: s.unrealizedPnl,
      unrealizedPnlPct: s.costBasis > 0 ? Number(((s.unrealizedPnl / s.costBasis) * 100).toFixed(2)) : 0,
      dividendIncome: s.dividendIncome,
      industryCount: s.industryCodes.size,
    }))
    .sort((a, b) => b.actualWeightPct - a.actualWeightPct);

  const sectorHhi = sectorsSummary.reduce((sum, s) => sum + s.actualWeightPct * s.actualWeightPct, 0);
  const diversificationScore = Math.min(
    100,
    Math.round((1 - Math.min(1, sectorHhi / 10000)) * 75 + Math.min(25, (industriesSummary.length / 19) * 25))
  );

  // Cross-industry daily return correlation matrix (top 8 industries by weight)
  const topIndustries = industriesSummary.slice(0, 8);
  const indReturnSeries = topIndustries.map((ind) => {
    const indPlans = selectedPlans.filter((p) => p.industry.industryCode === ind.industryCode);
    const rets: number[] = [];
    for (let i = 1; i < windowDates.length; i++) {
      let wSum = 0;
      let rSum = 0;
      for (const p of indPlans) {
        const prev = p.adjustedSeries[i - 1];
        const curr = p.adjustedSeries[i];
        if (prev > 0) {
          rSum += ((curr - prev) / prev) * p.targetWeightPct;
          wSum += p.targetWeightPct;
        }
      }
      rets.push(wSum > 0 ? rSum / wSum : 0);
    }
    return rets;
  });

  const corrLabels = topIndustries.map((i) => i.industryName.slice(0, 16));
  const corrValues: Array<[number, number, number]> = [];
  for (let r = 0; r < indReturnSeries.length; r++) {
    for (let c = 0; c < indReturnSeries.length; c++) {
      if (r === c) {
        corrValues.push([c, r, 1]);
        continue;
      }
      const x = indReturnSeries[r];
      const y = indReturnSeries[c];
      const len = Math.min(x.length, y.length);
      if (len < 3) {
        corrValues.push([c, r, 0]);
        continue;
      }
      const mx = x.reduce((s, v) => s + v, 0) / len;
      const my = y.reduce((s, v) => s + v, 0) / len;
      let cov = 0;
      let vx = 0;
      let vy = 0;
      for (let k = 0; k < len; k++) {
        const dx = x[k] - mx;
        const dy = y[k] - my;
        cov += dx * dy;
        vx += dx * dx;
        vy += dy * dy;
      }
      const corr = vx > 1e-12 && vy > 1e-12 ? cov / Math.sqrt(vx * vy) : 0;
      corrValues.push([c, r, Number(corr.toFixed(2))]);
    }
  }

  // Scenario stress-test sensitivity preview across all 6 macro regimes
  const baselineTotalReturnPct =
    equityCurve.length > 0 ? equityCurve[equityCurve.length - 1].portfolioReturnPct : 0;
  const yearsHorizon = Math.max(0.25, windowDates.length / 252);
  const scenarioComparison = MACRO_SCENARIO_PRESETS.map((sc) => {
    const weightedShock = industriesSummary.reduce((sum, ind) => {
      const indMeta = INDUSTRY_BY_CODE.get(ind.industryCode);
      if (!indMeta) return sum;
      const impact = getScenarioIndustryAnnualImpact(sc.id, indMeta, request.customSectorShockPct);
      return sum + (ind.targetWeightPct / 100) * impact * 100 * yearsHorizon;
    }, 0);
    const currentAnnualImpact = industriesSummary.reduce((sum, ind) => {
      const indMeta = INDUSTRY_BY_CODE.get(ind.industryCode);
      if (!indMeta) return sum;
      const impact = getScenarioIndustryAnnualImpact(request.scenarioId, indMeta, request.customSectorShockPct);
      return sum + (ind.targetWeightPct / 100) * impact * 100 * yearsHorizon;
    }, 0);
    const deltaVsBaseline = weightedShock - currentAnnualImpact;
    const projectedRet = Number((baselineTotalReturnPct + deltaVsBaseline).toFixed(2));
    const projectedVal = Math.round(totalDeposits * (1 + projectedRet / 100));
    return {
      scenarioId: sc.id,
      name: sc.shortLabel,
      projectedTotalValue: projectedVal,
      projectedReturnPct: projectedRet,
      impactVsBaselinePct: Number(deltaVsBaseline.toFixed(2)),
    };
  });

  const lastCurvePt = equityCurve[equityCurve.length - 1];
  const portReturnPct = lastCurvePt ? lastCurvePt.portfolioReturnPct : chosenSummary.totalReturnPct ?? 0;
  const benchReturnPct = lastCurvePt ? lastCurvePt.benchmarkReturnPct : 0;

  return {
    generatedAt: new Date().toISOString(),
    config: request,
    presetName: request.portfolioName?.trim() || presetMeta?.name || 'Portofolio Simulasi Multi-Industri',
    startDate,
    endDate,
    tradingDays: windowDates.length,
    summary: {
      initialCapital,
      totalDeposits: chosenSummary.netExternalCashflow,
      cashBalance: chosenSummary.cashBalance,
      equityValue: chosenSummary.equityValue,
      totalValue: chosenSummary.totalValue,
      realizedPnlAvgCost: avgSummary.realizedPnl,
      realizedPnlFifo: fifoSummary.realizedPnl,
      unrealizedPnl: chosenSummary.unrealizedPnl,
      dividendIncomeNet: chosenSummary.dividendIncome,
      totalFeesAndTaxes: chosenSummary.totalFeesAndTaxes,
      totalReturnAmount: chosenSummary.totalReturnAmount,
      totalReturnPct: portReturnPct,
      benchmarkReturnPct: benchReturnPct,
      excessReturnPct: Number((portReturnPct - benchReturnPct).toFixed(2)),
      activeIndustriesCount: industriesSummary.length,
      activeSectorsCount: sectorsSummary.length,
      activeHoldingsCount: holdingRows.filter((h) => h.units > 0).length,
      sectorHhi: Math.round(sectorHhi),
      diversificationScore,
    },
    riskMetrics,
    industries: industriesSummary,
    sectors: sectorsSummary,
    holdings: holdingRows,
    transactions: ledger,
    dividendSchedule,
    equityCurve,
    correlationMatrix: {
      labels: corrLabels,
      values: corrValues,
    },
    scenarioComparison,
  };
}
