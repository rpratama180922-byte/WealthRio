import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchJson } from '../lib/apiClient.ts';
import { useTerminal } from './TerminalContext.tsx';
import {
  STRATEGY_LIBRARY_TEMPLATES,
  type StrategyDslDefinition,
} from '../lib/strategyTemplates.ts';

export interface IndicatorCatalogItem {
  code: string;
  name: string;
  category: 'TREND' | 'MOMENTUM' | 'VOLATILITY' | 'VOLUME';
  overlay: boolean;
  formula: string;
  defaultParams: Record<string, number>;
  fields: string[];
}

export interface PairedTradeV2 {
  tradeId: string;
  strategyName: string;
  symbol: string;
  side: string;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  shares: number;
  lots?: number;
  grossPnl: number;
  fees: number;
  netPnl: number;
  returnPct: number;
  holdingDays: number;
  exitReason: string;
  rMultiple: number;
  maePct?: number;
  mfePct?: number;
}

export interface ExecutionRecordV2 {
  date: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  units: number;
  price: number;
  fee: number;
  pnl: number | null;
  reason?: string;
}

export interface EquityPointV2 {
  date: string;
  portfolioValue: number;
  benchmarkValue: number;
  drawdownPct: number;
  cash?: number;
  invested?: number;
}

export interface ReconciliationSummaryV2 {
  initialCapital: number;
  extraContributed: number;
  netDividends: number;
  realizedGrossPnl: number;
  unrealizedPnl: number;
  totalFeesPaid: number;
  finalCash: number;
  finalMarketValue: number;
  finalEquity: number;
  expectedEquity: number;
  reconciliationDiff: number;
  reconciled: boolean;
}

export interface BacktestMetricsV2 {
  totalReturnPct: number;
  cagrPct: number;
  annualReturnPct: number;
  benchmarkReturnPct: number;
  excessReturnPct: number;
  volatilityPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdownPct: number;
  calmarRatio: number;
  var95Pct?: number;
  var99Pct?: number;
  cvar95Pct?: number;
  ulcerIndex?: number;
  tailRatio?: number;
  beta?: number;
  alphaAnnualPct?: number;
  winRatePct: number;
  profitFactor: number;
  payoffRatio: number;
  expectancyIdr: number;
  avgHoldingDays: number;
  maxWinStreak: number;
  maxLossStreak: number;
  numTrades: number;
  numExecutions: number;
  turnoverPct: number;
  exposureTimePct: number;
  recoveryFactor: number;
  finalValue: number;
  totalContributed: number;
  totalFeesPaid: number;
  totalDividendsNet: number;
}

export interface BacktestResultV2 {
  id: string;
  persisted?: boolean;
  dataSnapshotId?: string;
  name: string;
  mode: string;
  strategyType: string;
  universe: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  engineVersion?: string;
  executionTiming?: string;
  metrics: BacktestMetricsV2;
  reconciliation: ReconciliationSummaryV2 | null;
  equityCurve: EquityPointV2[];
  monthlyReturns: Array<{ year: number; month: number; returnPct: number }>;
  annualReturns: Array<{ year: number; portfolioPct: number; benchmarkPct: number }>;
  rollingMetrics: Array<{ date: string; rollingVolatilityPct: number; rollingSharpe: number }>;
  sectorContribution: Array<{ sector: string; contributionPct: number; avgWeightPct: number }>;
  assetAttribution: Array<{ symbol: string; sector: string; netPnl: number; contributionPct: number }>;
  correlationMatrix: { symbols: string[]; matrix: number[][] } | null;
  pairedTrades: PairedTradeV2[];
  trades: ExecutionRecordV2[];
  finalPositions: Array<{
    symbol: string;
    sector?: string;
    units: number;
    avgEntryPrice?: number;
    markPrice?: number;
    marketValue: number;
    unrealizedPnl?: number;
    weightPct: number;
  }>;
  walkForward?: {
    splitDate: string;
    inSampleReturnPct: number;
    outOfSampleReturnPct: number;
    inSampleSharpe: number;
    outOfSampleSharpe: number;
  };
  monteCarlo?: {
    runs: number;
    p10FinalValue: number;
    p50FinalValue: number;
    p90FinalValue: number;
    probLossPct: number;
  };
  dataQualityIssues?: Array<Record<string, unknown>>;
  logs: Array<{ level: string; message: string }>;
  methodologyNotes?: Record<string, unknown>;
  disclaimer?: string;
  parameters?: Record<string, unknown>;
}

export interface BacktestRunListItem {
  id: string;
  name: string;
  mode: string;
  strategyType: string;
  universe: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  dataSnapshotId?: string | null;
  createdAt: string;
  metrics?: {
    totalReturnPct?: string | number;
    sharpeRatio?: string | number;
    maxDrawdownPct?: string | number;
    numTrades?: number;
  } | null;
}

export interface OptimizationResultV2 {
  method: string;
  objectiveMetric: string;
  totalPossibleCombinations: number;
  candidatesEvaluated: number;
  best: {
    params: Record<string, number>;
    score: number;
    totalReturnPct: number;
    cagrPct: number;
    sharpeRatio: number;
    sortinoRatio: number;
    calmarRatio: number;
    maxDrawdownPct: number;
    winRatePct: number;
    profitFactor: number;
    numTrades: number;
  } | null;
  results: Array<{
    params: Record<string, number>;
    score: number;
    totalReturnPct: number;
    cagrPct: number;
    sharpeRatio: number;
    sortinoRatio: number;
    calmarRatio: number;
    maxDrawdownPct: number;
    winRatePct: number;
    profitFactor: number;
    numTrades: number;
  }>;
  heatmap: {
    xParam: string;
    yParam: string;
    xLabels: string[];
    yLabels: string[];
    cells: Array<[number, number, number]>;
  } | null;
  sensitivity: Array<{
    paramValue: string;
    avgScore: number;
    maxScore: number;
  }>;
}

export interface WalkForwardResultV2 {
  windowMode: string;
  objectiveMetric: string;
  foldsCount: number;
  folds: Array<{
    fold: number;
    inSamplePeriod: string;
    validationPeriod: string;
    outOfSamplePeriod: string;
    optimalParams: Record<string, number>;
    inSampleReturnPct: number;
    inSampleSharpe: number;
    validationReturnPct: number;
    validationSharpe: number;
    outOfSampleReturnPct: number;
    outOfSampleSharpe: number;
    outOfSampleMaxDDPct: number;
  }>;
  summary: {
    avgInSampleReturnPct: number;
    avgOutOfSampleReturnPct: number;
    avgInSampleSharpe: number;
    avgOutOfSampleSharpe: number;
    parameterStabilityPct: number;
    efficiencyRatio: number;
    overfittingRisk: 'LOW' | 'MODERATE' | 'HIGH';
    warnings: string[];
  };
}

export interface MonteCarloResultV2 {
  method: string;
  iterations: number;
  horizonSteps: number;
  initialCapital: number;
  ruinThresholdPct: number;
  percentiles: {
    p5: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
  };
  drawdownStats: {
    medianMaxDDPct: number;
    p95MaxDDPct: number;
    probDD10Pct: number;
    probDD20Pct: number;
    probDD30Pct: number;
  };
  probLossPct: number;
  riskOfRuinPct: number;
  fanChart: Array<{
    step: number;
    p5: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
  }>;
  histogram: Array<{
    rangeStart: number;
    rangeEnd: number;
    count: number;
  }>;
  caveat: string;
}

export interface BacktestRunPayload {
  name?: string;
  mode?: 'SINGLE_ASSET' | 'MULTI_ASSET' | 'PORTFOLIO' | 'BENCHMARK_COMPARE';
  strategyType?: string;
  strategyDsl?: StrategyDslDefinition | null;
  quantStrategyId?: string;
  universe?: 'ALL_IDX' | 'LQ45' | 'IDX30' | 'IDX80' | 'BLUE_CHIP' | 'SECTOR' | 'CUSTOM';
  sectorCode?: string;
  customSymbols?: string[];
  timeframe?: '1D' | '1W' | '1M';
  startDate?: string;
  endDate?: string;
  initialCapital?: number;
  monthlyContribution?: number;
  rebalancingFrequency?: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL' | 'NONE';
  executionTiming?: 'NEXT_BAR_OPEN' | 'SAME_BAR_CLOSE';
  orderType?: 'MARKET' | 'LIMIT' | 'STOP';
  limitOffsetPct?: number;
  maxPositions?: number;
  positionSizing?:
    | 'FIXED_AMOUNT'
    | 'PERCENT_EQUITY'
    | 'EQUAL_WEIGHT'
    | 'RISK_BASED'
    | 'ATR_BASED'
    | 'KELLY'
    | 'INV_VOL'
    | 'SCORE_WEIGHTED';
  fixedOrderAmount?: number;
  percentEquity?: number;
  riskPerTradePct?: number;
  allocationMethod?: 'EQUAL_WEIGHT' | 'RISK_PARITY' | 'FIXED_ALLOCATION' | 'VOLATILITY_TARGETING';
  targetVolatilityPct?: number;
  portfolioWeights?: Record<string, number>;
  lotSize?: number;
  maxVolumeParticipationPct?: number;
  buyFeePct?: number;
  sellFeePct?: number;
  levyPct?: number;
  slippagePct?: number;
  spreadPct?: number;
  dividendTaxPct?: number;
  dividendReinvestment?: boolean;
  riskControls?: Record<string, unknown>;
  strategyParams?: Record<string, unknown>;
  seed?: number;
  async?: boolean;
}

interface QuantLabContextValue {
  activeSymbol: string;
  setActiveSymbol: (sym: string) => void;
  activeTimeframe: '1D' | '1W' | '1M';
  setActiveTimeframe: (tf: '1D' | '1W' | '1M') => void;
  activeStrategy: StrategyDslDefinition;
  setActiveStrategy: (s: StrategyDslDefinition) => void;
  useActiveDslInBacktest: boolean;
  setUseActiveDslInBacktest: (use: boolean) => void;
  templates: StrategyDslDefinition[];
  userStrategies: StrategyDslDefinition[];
  indicatorsCatalog: IndicatorCatalogItem[];
  activeBacktest: BacktestResultV2 | null;
  setActiveBacktest: (bt: BacktestResultV2 | null) => void;
  backtestHistory: BacktestRunListItem[];
  runningBacktest: boolean;
  asyncJobStatus: string | null;
  selectedTrade: PairedTradeV2 | null;
  setSelectedTrade: (trade: PairedTradeV2 | null) => void;
  latestOptimization: OptimizationResultV2 | null;
  setLatestOptimization: (opt: OptimizationResultV2 | null) => void;
  latestWalkForward: WalkForwardResultV2 | null;
  setLatestWalkForward: (wf: WalkForwardResultV2 | null) => void;
  latestMonteCarlo: MonteCarloResultV2 | null;
  setLatestMonteCarlo: (mc: MonteCarloResultV2 | null) => void;
  apiV1Fetch: <T = unknown>(path: string, init?: RequestInit) => Promise<T>;
  refreshStrategies: () => Promise<void>;
  refreshBacktestHistory: () => Promise<void>;
  loadBacktestById: (runId: string) => Promise<BacktestResultV2 | null>;
  runBacktestV2: (payload: BacktestRunPayload) => Promise<BacktestResultV2 | null>;
}

const QuantLabContext = createContext<QuantLabContextValue | null>(null);

export function QuantLabProvider({ children }: { children: React.ReactNode }) {
  const { workspaceUser, notify } = useTerminal();

  const [activeSymbol, setActiveSymbol] = useState('BBCA');
  const [activeTimeframe, setActiveTimeframe] = useState<'1D' | '1W' | '1M'>('1D');
  const [activeStrategy, setActiveStrategy] = useState<StrategyDslDefinition>(STRATEGY_LIBRARY_TEMPLATES[0]);
  const [useActiveDslInBacktest, setUseActiveDslInBacktest] = useState(true);
  const [templates, setTemplates] = useState<StrategyDslDefinition[]>(STRATEGY_LIBRARY_TEMPLATES);
  const [userStrategies, setUserStrategies] = useState<StrategyDslDefinition[]>([]);
  const [indicatorsCatalog, setIndicatorsCatalog] = useState<IndicatorCatalogItem[]>([]);
  const [activeBacktest, setActiveBacktest] = useState<BacktestResultV2 | null>(null);
  const [backtestHistory, setBacktestHistory] = useState<BacktestRunListItem[]>([]);
  const [runningBacktest, setRunningBacktest] = useState(false);
  const [asyncJobStatus, setAsyncJobStatus] = useState<string | null>(null);
  const [selectedTrade, setSelectedTrade] = useState<PairedTradeV2 | null>(null);
  const [latestOptimization, setLatestOptimization] = useState<OptimizationResultV2 | null>(null);
  const [latestWalkForward, setLatestWalkForward] = useState<WalkForwardResultV2 | null>(null);
  const [latestMonteCarlo, setLatestMonteCarlo] = useState<MonteCarloResultV2 | null>(null);

  const apiV1Fetch = useCallback(
    async <T = unknown>(path: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      headers.set('X-Workspace-User', workspaceUser.id);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetchJson<T>(`/api/v1${path}`, { ...init, headers });
    },
    [workspaceUser.id]
  );

  const refreshStrategies = useCallback(async () => {
    try {
      const res = await apiV1Fetch<{
        templates?: StrategyDslDefinition[];
        userStrategies?: StrategyDslDefinition[];
      }>('/strategies');
      if (Array.isArray(res.templates) && res.templates.length > 0) {
        setTemplates(res.templates);
      }
      setUserStrategies(Array.isArray(res.userStrategies) ? res.userStrategies : []);
    } catch {
      // Keep bundled templates if backend temporarily unavailable
    }
  }, [apiV1Fetch]);

  const refreshBacktestHistory = useCallback(async () => {
    try {
      const res = await apiV1Fetch<{ runs?: BacktestRunListItem[] }>('/backtests');
      setBacktestHistory(Array.isArray(res.runs) ? res.runs : []);
    } catch {
      setBacktestHistory([]);
    }
  }, [apiV1Fetch]);

  const loadBacktestById = useCallback(
    async (runId: string): Promise<BacktestResultV2 | null> => {
      try {
        const res = await apiV1Fetch<{ result?: BacktestResultV2 }>(`/backtest/${encodeURIComponent(runId)}`);
        if (res.result) {
          setActiveBacktest(res.result);
          return res.result;
        }
        return null;
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal memuat hasil backtest.');
        return null;
      }
    },
    [apiV1Fetch, notify]
  );

  useEffect(() => {
    void refreshStrategies();
    void refreshBacktestHistory();
  }, [refreshStrategies, refreshBacktestHistory]);

  useEffect(() => {
    let active = true;
    apiV1Fetch<{ indicators?: IndicatorCatalogItem[] }>('/indicators/catalog')
      .then((res) => {
        if (active && Array.isArray(res.indicators)) {
          setIndicatorsCatalog(res.indicators);
        }
      })
      .catch(() => {
        // fallback handled smoothly in pages
      });
    return () => {
      active = false;
    };
  }, [apiV1Fetch]);

  const runBacktestV2 = useCallback(
    async (payload: BacktestRunPayload): Promise<BacktestResultV2 | null> => {
      setRunningBacktest(true);
      setAsyncJobStatus(payload.async ? 'QUEUED' : 'RUNNING');
      try {
        if (payload.async) {
          const queued = await apiV1Fetch<{ runId: string; status: string }>('/backtest/run', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          setAsyncJobStatus(queued.status || 'QUEUED');
          for (let attempt = 0; attempt < 90; attempt++) {
            await new Promise((r) => setTimeout(r, 450));
            const polled = await apiV1Fetch<{
              status: string;
              error?: string;
              result?: BacktestResultV2;
            }>(`/backtest/${encodeURIComponent(queued.runId)}`);
            setAsyncJobStatus(polled.status);
            if (polled.status === 'COMPLETED' && polled.result) {
              setActiveBacktest(polled.result);
              setSelectedTrade(null);
              void refreshBacktestHistory();
              notify('success', `Backtest "${polled.result.name}" selesai (${polled.result.metrics.numTrades} transaksi).`);
              return polled.result;
            }
            if (polled.status === 'FAILED') {
              throw new Error(polled.error || 'Simulasi backtest gagal.');
            }
          }
          throw new Error('Timeout menunggu antrean job backtest.');
        }

        const result = await apiV1Fetch<BacktestResultV2>('/backtest/run', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setActiveBacktest(result);
        setSelectedTrade(null);
        void refreshBacktestHistory();
        notify('success', `Backtest "${result.name}" selesai (${result.metrics.numTrades} paired trades).`);
        return result;
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal menjalankan simulasi backtest.');
        return null;
      } finally {
        setRunningBacktest(false);
        setAsyncJobStatus(null);
      }
    },
    [apiV1Fetch, notify, refreshBacktestHistory]
  );

  return (
    <QuantLabContext.Provider
      value={{
        activeSymbol,
        setActiveSymbol,
        activeTimeframe,
        setActiveTimeframe,
        activeStrategy,
        setActiveStrategy,
        useActiveDslInBacktest,
        setUseActiveDslInBacktest,
        templates,
        userStrategies,
        indicatorsCatalog,
        activeBacktest,
        setActiveBacktest,
        backtestHistory,
        runningBacktest,
        asyncJobStatus,
        selectedTrade,
        setSelectedTrade,
        latestOptimization,
        setLatestOptimization,
        latestWalkForward,
        setLatestWalkForward,
        latestMonteCarlo,
        setLatestMonteCarlo,
        apiV1Fetch,
        refreshStrategies,
        refreshBacktestHistory,
        loadBacktestById,
        runBacktestV2,
      }}
    >
      {children}
    </QuantLabContext.Provider>
  );
}

export function useQuantLab(): QuantLabContextValue {
  const ctx = useContext(QuantLabContext);
  if (!ctx) {
    throw new Error('useQuantLab harus digunakan di dalam QuantLabProvider.');
  }
  return ctx;
}
