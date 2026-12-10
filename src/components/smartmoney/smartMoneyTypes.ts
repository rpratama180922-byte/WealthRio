export type SmartMoneyRankMode =
  | 'COMPOSITE'
  | 'ACCUMULATION_PROXY'
  | 'VOLUME_ANOMALY'
  | 'NEWS_CATALYST'
  | 'RELATIVE_STRENGTH'
  | 'RISK_ADJUSTED';

export interface SmartMoneyUniverseRow {
  symbol: string;
  name: string;
  sector: string;
  close: number;
  change1dPct: number;
  rvol20: number | null;
  volumeZScore20: number | null;
  anomalyClass: string;
  vwapSignal: string;
  clv: number | null;
  adv20ValueIdr: number | null;
  liquidityScore: number | null;
  liquidityClass: string;
  rs20dPct: number | null;
  sectorRsPercentile?: number;
  proxyScore: number | null;
  proxyClassification: string;
  divergencePattern: string | null;
  absorptionDetected: boolean;
  brokerFlowStatus: string;
  brokerFlowScore: number | null;
  orderFlowStatus: string;
  compositeScore: number;
  direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  actionStance: string;
  dataQualityScore: number;
  signalAgreementPct: number;
  confidenceLevel: 'LOW' | 'MODERATE' | 'HIGH';
  probPositive5DPct: number | null;
  newsImpactScore: number;
  isBlockedByRiskGate: boolean;
  hardRiskGatesCount: number;
  conflictsCount: number;
}

export interface SmartMoneySectorRow {
  sector: string;
  stockCount: number;
  avgCompositeScore: number;
  avgProxyScore: number;
  avgRs20dPct: number;
  avgRvol20: number;
  accumulatingCount: number;
  unusualVolumeCount: number;
}

export interface SmartMoneyNewsItem {
  title: string;
  snippet: string;
  sourceName: string;
  domain: string;
  url: string;
  publishedAt: string | null;
  category: string;
  subCategory: string;
  matchedSymbols: string[];
  affectedSectors: string[];
  transmissionChannel: string;
  polarity: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  impactScore: number;
  factors: {
    sourceReliability: number;
    materiality: number;
    earningsSensitivity: number;
    surpriseFactor: number;
    novelty: number;
    persistence: number;
  };
  isRumor: boolean;
  promptInjectionSanitized: boolean;
}

export interface SmartMoneyOverviewResponse {
  mode: SmartMoneyRankMode;
  universeCount: number;
  marketRegime: {
    currentRegime: string;
    confidencePct: number;
    hmmCalmProbPct?: number;
    hmmStressProbPct?: number;
    characteristics?: string[];
    suitableStrategies?: string[];
    riskyStrategies?: string[];
  };
  sectorIntelligence: SmartMoneySectorRow[];
  rankings: SmartMoneyUniverseRow[];
  newsCatalog: SmartMoneyNewsItem[];
  dataAvailabilitySummary: {
    ohlcvAvailableCount: number;
    realBrokerFlowCount: number;
    realOrderBookL2Count: number;
    accumulationProxyCount: number;
  };
}

export interface EventStudyResult {
  status: string;
  mode: string;
  sampleSize: number;
  lowSampleWarning: boolean;
  avgAR_T0: number | null;
  avgCAR_T1: number | null;
  avgCAR_T3: number | null;
  avgCAR_T5: number | null;
  positiveRateT5Pct: number | null;
  events: Array<{
    eventDate: string;
    arT0Pct: number;
    carT1Pct: number;
    carT3Pct: number;
    carT5Pct: number;
  }>;
  statisticalCaveat: string;
}

export interface SmartMoneyStockAnalysis {
  symbol: string;
  name: string;
  sector: string;
  price: {
    close: number;
    change1dPct: number;
    date: string | null;
  };
  dataAvailability: {
    ohlcv?: { status: string; score?: number; barsCount?: number; latestDate?: string };
    brokerFlow?: { status: string; isAvailable: boolean; note?: string };
    orderBookL2?: { status: string; isAvailable: boolean; note?: string };
    bandarmologyProxy?: { status: string; label?: string; note?: string };
    newsFeed?: { status: string; itemsCount?: number };
    benchmarkIndex?: { status: string; barsCount?: number };
  };
  ohlcvAudit: {
    isValid: boolean;
    score: number;
    barsCount: number;
    latestDate: string | null;
    isStale: boolean;
    extremeReturnOutliers: number;
    warnings?: string[];
  };
  volumeAnalytics: {
    status: string;
    rvol5: number | null;
    rvol10: number | null;
    rvol20: number | null;
    rvol50: number | null;
    volumeZScore20: number | null;
    volumeZScore50: number | null;
    volumeRoc5Pct: number | null;
    volumeRoc20Pct: number | null;
    latestVolume: number | null;
    valueTradedIdr: number | null;
    avgValueTraded20Idr: number | null;
    vwap20: number | null;
    priceVsVwapPct: number | null;
    vwapSignal: string;
    clv: number | null;
    clvMa5: number | null;
    volumeClimax: boolean;
    climaxType: string | null;
    anomalyClass: string;
    recentSeries: Array<{
      date: string;
      close: number;
      volume: number;
      valueTradedIdr: number;
      rvol20: number | null;
      volumeZScore20: number | null;
      vwap20: number | null;
      clv: number | null;
    }>;
  };
  bandarmologyProxy: {
    status: string;
    classification: string;
    proxyScore: number | null;
    divergencePattern: string | null;
    divergenceLabel: string | null;
    obvBullishDivergence: boolean;
    obvBearishDivergence: boolean;
    absorptionDetected: boolean;
    metrics: {
      cmf20: number | null;
      mfi14: number | null;
      eom14: number | null;
      vsaRatio: number | null;
      obvSlopePct: number | null;
      obvAboveMa: boolean;
      adlAboveMa: boolean;
      clv: number | null;
      clvMa5: number | null;
      priceChange10dPct: number | null;
      volumeTrendRatio: number | null;
    };
    evidence: string[];
    limitations: string[];
  };
  brokerFlow: {
    status: string;
    isAvailable: boolean;
    classification: string;
    score: number | null;
    daysCount?: number;
    topNetBuy: number | null;
    top3NetFlowIdr: number | null;
    top5NetFlowIdr: number | null;
    top10NetFlowIdr: number | null;
    totalGrossValueIdr: number | null;
    buySellRatio: number | null;
    brokerPersistenceDays: number | null;
    brokerConcentrationPct: number | null;
    avgBuyCostProxy: number | null;
    avgSellCostProxy: number | null;
    brokerRotation: string | null;
    topBuyers: Array<{
      brokerCode: string;
      buyValueIdr: number;
      sellValueIdr: number;
      netValueIdr: number;
      netVolume: number;
      avgBuyPrice: number | null;
      avgSellPrice: number | null;
    }>;
    topSellers: Array<{
      brokerCode: string;
      buyValueIdr: number;
      sellValueIdr: number;
      netValueIdr: number;
      netVolume: number;
      avgBuyPrice: number | null;
      avgSellPrice: number | null;
    }>;
    explanation: string;
  };
  orderFlowL2: {
    status: string;
    isAvailable: boolean;
    obi: number | null;
    ofi: number | null;
    aggressiveBuyRatio: number | null;
    spreadBps: number | null;
    classification: string;
    explanation: string;
  };
  liquidityAndRelativeStrength: {
    status: string;
    adv20Volume: number | null;
    adv20ValueIdr: number | null;
    turnoverRatioPct: number | null;
    amihudIlliquidity: number | null;
    liquidityScore: number;
    liquidityClass: string;
    atrPct: number | null;
    hv20Pct: number | null;
    distFrom52wHighPct: number | null;
    distFrom52wLowPct: number | null;
    rs5dPct: number | null;
    rs20dPct: number | null;
    rs60dPct: number | null;
  };
  newsCatalysts: SmartMoneyNewsItem[];
  eventStudy: EventStudyResult;
  marketRegime: {
    currentRegime: string;
    confidencePct: number;
    hmmStressProbPct: number | null;
    characteristics?: string[];
  };
  signalFusion: {
    compositeScore: number;
    direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
    actionStance: string;
    dataQualityScore: number;
    signalAgreementPct: number;
    confidenceLevel: 'LOW' | 'MODERATE' | 'HIGH';
    factors: Array<{
      key: string;
      label: string;
      weightPct: number;
      score: number;
      sourceMode: string;
    }>;
    technicalDetail: {
      score: number;
      status: string;
      rsi14: number | null;
      adx14: number | null;
      trend: string;
    };
    conflicts: string[];
    hardRiskGates: Array<{
      code: string;
      severity: 'BLOCK' | 'WARN';
      message: string;
    }>;
    isBlockedByRiskGate: boolean;
    calibratedProbability: {
      status: string;
      probPositive5DPct: number | null;
      baseRatePct: number | null;
      brierScore: number | null;
      precisionAtSignalPct: number | null;
      sampleSize?: number;
      caveat?: string;
    };
  };
}

export interface StructuredResearchReport {
  symbol: string;
  name: string;
  sector: string;
  generatedAt: string;
  modelUsed: string;
  executiveHeadline: string;
  compositeScore: number;
  direction: string;
  actionStance: string;
  confidenceLevel: string;
  dataQualityScore: number;
  levels: Array<{
    level: 1 | 2 | 3 | 4 | 5;
    title: string;
    subtitle: string;
  }>;
  sections: Array<{
    id: number;
    level: 1 | 2 | 3 | 4 | 5;
    levelTitle: string;
    title: string;
    statusTag: 'VERIFIED' | 'PROXY' | 'DATA_NOT_AVAILABLE' | 'HYPOTHESIS';
    what: string;
    why: string;
    soWhat: string;
    whatNext: string;
  }>;
  strategicAlternatives: Array<{
    code: 'A' | 'B' | 'C' | 'D' | 'E';
    name: string;
    suitableRegime: string;
    entryTrigger: string;
    invalidationRule: string;
    positionSizingGuidance: string;
    pros: string;
    cons: string;
    selectionScore: number;
  }>;
  selectedOptionCode: 'A' | 'B' | 'C' | 'D' | 'E';
  strategyAutopsy: {
    strongestDrivers: string[];
    fragilityPoints: string[];
    historicalFalsePositiveConditions: string[];
    monitoringTriggers: string[];
  };
  markdownContent: string;
}

export interface SavedSmartMoneyReportItem {
  id: string;
  symbol: string;
  reportMode: string;
  summaryHeadline: string;
  modelUsed: string;
  createdAt: string;
  report: StructuredResearchReport;
}
