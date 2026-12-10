export interface DataTierStatus {
  dataBasis: string;
  researchOnly: boolean;
  tier1_ohlcv: { status: string; barsCount: number; latestBar: string | null };
  tier2_intraday: { status: string; barsCount: number; interval: string | null; note: string };
  tier3_trades: { status: string; recordsCount: number; note: string };
  tier4_orderbook: { status: string; snapshotsCount: number; note: string };
}

export interface PhysicsScannerRow {
  symbol: string;
  name: string;
  sector: string;
  close: number;
  changePct: number;
  lastDate: string;
  mci: number;
  mspi: number;
  criticalityScore: number;
  marketEnergy: number;
  energyZScore: number;
  energyState: string;
  relativeVolume: number;
  entropy: number;
  hurst: number | null;
  waveSync: number;
  regime: string;
  regimeDuration: number;
  signalState: string;
  recommendedStyle: string;
  calibratedProbPct: number;
  expectedNetReturnPct: number;
  oosBrierScore: number;
  targetLabel: string;
  horizonKey: string;
  researchOnly: boolean;
  dataBasis: string;
  entryZoneLow: number;
  entryZoneHigh: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskRewardRatio: number;
}

export interface PhysicsScannerResponse {
  engineVersion: string;
  generatedAt: string;
  horizonKey: string;
  targetLabel: string;
  universeCount: number;
  filteredCount: number;
  overview: {
    avgMci: number;
    avgMspi: number;
    avgEntropy: number;
    highCriticalityCount: number;
    actionableSignalsCount: number;
    regimeDistribution: Record<string, number>;
    signalDistribution: Record<string, number>;
    sectorHeatmap: Array<{ sector: string; count: number; avgMspi: number; maxMspi: number }>;
    researchOnly: boolean;
  };
  rankings: PhysicsScannerRow[];
  topOpportunities: PhysicsScannerRow[];
}

export interface HorizonTargetMetric {
  targetPct: number;
  probabilityPct: number;
  expectedNetReturnPct: number;
  riskAdjustedScore: number;
  positiveEdge: boolean;
}

export interface HorizonMatrixRow {
  horizonKey: string;
  horizonLabel: string;
  barsAhead: number;
  dataBasis: string;
  calibratedProb2Pct: number;
  rawProb2Pct: number;
  expectedNetReturn2Pct: number;
  oosPrecision: number;
  oosBrierScore: number;
  researchOnly: boolean;
  targets: Record<string, HorizonTargetMetric>;
}

export interface PhysicsStrategyEval {
  code: string;
  name: string;
  description: string;
  activeNow: boolean;
  suitabilityScore: number;
  recommendedStyle: string;
  entryTrigger: string;
  invalidationPrice: number;
  historicalTrades: number;
  winRatePct: number;
  avgNetReturnPct: number;
  profitFactor: number;
}

export interface PhysicsStockAnalysis {
  engineVersion: string;
  generatedAt: string;
  symbol: string;
  name: string;
  sector: string;
  lastPrice: number;
  lastDate: string;
  changePct: number;
  mci: number;
  mspi: number;
  dataAvailability: DataTierStatus;
  pillars: {
    thermodynamics: {
      marketEnergy: number;
      energyZScore: number;
      energyVelocity: number;
      energyAcceleration: number;
      energyPersistence: number;
      energyAnomaly: boolean;
      energyState: string;
      relativeVolume: number;
      rollingVolatilityPct: number;
    };
    statisticalMechanics: {
      tier3Data: {
        status: string;
        buyerInitiatedVolume: number | null;
        sellerInitiatedVolume: number | null;
        netTradeFlow: number | null;
        orderFlowImbalance: number | null;
        aggressiveBuyRatio: number | null;
        aggressiveSellRatio: number | null;
        note?: string;
      };
      ohlcvProxies: {
        closeLocationValue: number;
        volumeParticipationRatio: number;
        accumulationPressureZ: number;
        label: string;
      };
    };
    criticalPhenomena: {
      compressionRatio: number;
      priceRangeCompression: number;
      compressionPercentile: number;
      rangePercentile: number;
      criticalityScore: number;
      deltaCriticality: number;
      phaseTransitionDetected: boolean;
      compressionDurationBars: number;
    };
    fluidDynamics: {
      orderBook: {
        status: string;
        bidVolume: number | null;
        askVolume: number | null;
        orderBookImbalance: number | null;
        spreadBps: number | null;
        note?: string;
      };
      ohlcvProxies: {
        liquidityPressureProxy: number;
        priceVelocityAtr: number;
        priceAccelerationAtr: number;
        amihudIlliquidity: number;
        liquidityResilienceScore: number;
        flowViscosity: number;
        label: string;
      };
    };
    wavePhysics: {
      dominantCyclePeriod: number | null;
      dominantFrequency: number | null;
      signalAmplitude: number;
      snr: number;
      waveletEnergyDistribution: {
        approxTrendPct: number;
        detailLowFreqPct: number;
        detailMidFreqPct: number;
        detailHighFreqPct: number;
      };
      waveSynchronizationScore: number;
    };
    nonlinearDynamics: {
      hurstExponent: number | null;
      fractalDimension: number | null;
      volatilityClustering: number;
      nonlinearDependence: number;
      regimeInstability: number;
      lyapunovExponent: number | null;
      lyapunovStatus: string;
    };
    informationTheory: {
      shannonEntropy: number;
      volumeEntropy: number;
      directionalEntropy: number;
      entropyChange5: number;
      entropyAnomaly: boolean;
    };
    hawkesProcess: {
      status: string;
      lambdaIntensity: number | null;
      muBaseline: number | null;
      branchingRatio: number | null;
      excitationRatio: number | null;
      note?: string;
    };
  };
  regime: {
    currentRegime: string;
    probability: number;
    durationBars: number;
    transitionProbability: number;
    transitionMatrixFromCurrent: Record<string, number>;
    mainCharacteristics: string[];
    supportingFeatures: Array<{ feature: string; value: number }>;
    confidence: number;
    invalidationCondition: string;
    recentSequence: string[];
  };
  prediction: {
    matrix: HorizonMatrixRow[];
    bestHorizon: string;
    bestExpectedNetReturnPct: number;
    featureContributions: Array<{
      feature: string;
      label: string;
      value: number;
      contribution: number;
      direction: string;
    }>;
    oosValidationSummary: {
      sampleCount: number;
      precision: number;
      recall: number;
      precisionAtK: number;
      prAuc: number;
      brierScore: number;
      calibrationError: number;
      falsePositiveRate: number;
      signalCoverage: number;
      expectedNetReturnPct: number;
    };
    researchOnly: boolean;
  };
  signal: {
    symbol: string;
    signalState: string;
    recommendedStyle: string;
    executionFeasibility: {
      pass: boolean;
      avgDailyTurnoverIdr: number;
      liquidityPass: boolean;
      impactPass: boolean;
      roundTripCostPct: number;
    };
    riskPlan: {
      referencePrice: number;
      entryZoneLow: number;
      entryZoneHigh: number;
      stopLoss: number;
      takeProfit1: number;
      takeProfit2: number;
      riskRewardRatio: number;
      suggestedPositionPct: number;
    };
    explanation: {
      whyDetected: string;
      whyNow: string;
      whatConfirms: string;
      whatInvalidates: string;
      remainingRisks: string;
    };
  };
  strategies: PhysicsStrategyEval[];
  insights: {
    descriptive: string;
    diagnostic: string;
    predictive: string;
    prescriptive: {
      conservative: string;
      balanced: string;
      aggressive: string;
      noTrade: string;
    };
    riskAssessment: string;
    finalConclusion: {
      executiveConclusion: string;
      marketStructure: string;
      physicsInterpretation: string;
      predictiveOutlook: string;
      strategicOptions: string;
      riskAndInvalidation: string;
      finalDecision: string;
    };
  };
  chartSeries: Array<{
    date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    mci: number;
    mspi: number;
    marketEnergy: number;
    criticalityScore: number;
    entropy: number;
  }>;
}

export interface AblationModelRow {
  code: string;
  name: string;
  sampleCount: number;
  precision: number;
  recall: number;
  precisionAtK: number;
  prAuc: number;
  brierScore: number;
  calibrationError: number;
  falsePositiveRate: number;
  signalCoverage: number;
  avgLeadTimeBars: number;
  expectedNetReturnPct: number;
}

export interface PhysicsDiagnosticsResponse {
  engineVersion: string;
  modelVersionId: string;
  trainedAt: string;
  stocksEvaluated: string[];
  totalSamples: number;
  horizonBars: number;
  targetPct: number;
  validationGatePassed: boolean;
  validationGateNote: string;
  ablationComparison: AblationModelRow[];
  calibrationCurve: Array<{
    bin: string;
    count: number;
    predictedAvgPct: number;
    observedRatePct: number;
  }>;
  featureDrift: Array<{
    feature: string;
    label: string;
    zShift: number;
    status: string;
  }>;
  globalFeatureImportance: Array<{
    feature: string;
    label: string;
    weight: number;
    importancePct: number;
  }>;
  savedVersions?: Array<{
    id: string;
    modelVersionId: string;
    engineVersion: string;
    horizonBars: number;
    targetPct: number;
    totalSamples: number;
    validationGatePassed: boolean;
    isActive: boolean;
    brierScore: number;
    precisionScore: number;
    createdAt: string;
  }>;
}

export interface PhysicsSignalJournalItem {
  id: string;
  symbol: string;
  horizonKey: string;
  targetPct: number;
  signalState: string;
  regime: string;
  mci: number;
  mspi: number;
  calibratedProbPct: number;
  expectedNetReturnPct: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  recommendedStyle: string;
  dataBasis: string;
  researchOnly: boolean;
  outcomeStatus: string;
  realizedReturnPct: number | null;
  notes: string | null;
  createdAt: string;
  evaluatedAt: string | null;
}
