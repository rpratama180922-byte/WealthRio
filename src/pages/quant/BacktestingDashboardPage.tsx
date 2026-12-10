import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  ClipboardList,
  BarChart3,
  ShieldAlert,
  FileText,
  Compass,
  Layers,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab, type BacktestRunPayload } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { QuantMultiPaneChart, type QuantChartBar } from '../../components/quant/QuantMultiPaneChart.tsx';
import { StrategyQualityScorePanel } from '../../components/quant/StrategyQualityScorePanel.tsx';
import { ChartPatternCaption, QuantInsightPanel } from '../../components/quant/QuantInsightPanel.tsx';
import { QuantResearchReportModal } from '../../components/quant/QuantResearchReportModal.tsx';
import { mergeBarsWithIndicators, type ComputedIndicatorOutput } from '../../lib/quantChartAdapter.ts';
import {
  EChartBox,
  EmptyState,
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import { exportToCSV } from '../../lib/exporters.ts';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';

export function BacktestingDashboardPage() {
  const { stocks } = useTerminal();
  const {
    activeSymbol,
    setActiveSymbol,
    activeTimeframe,
    setActiveTimeframe,
    activeStrategy,
    useActiveDslInBacktest,
    setUseActiveDslInBacktest,
    activeBacktest,
    runningBacktest,
    asyncJobStatus,
    runBacktestV2,
    latestStressTest,
    runStressTest,
    apiV1Fetch,
    selectedTrade,
    setSelectedTrade,
  } = useQuantLab();

  const [mode, setMode] = useState<'SINGLE_ASSET' | 'MULTI_ASSET' | 'PORTFOLIO' | 'BENCHMARK_COMPARE'>('MULTI_ASSET');
  const [universe, setUniverse] = useState<'LQ45' | 'IDX30' | 'BLUE_CHIP' | 'ALL_IDX' | 'CUSTOM'>('LQ45');
  const [strategyMode, setStrategyMode] = useState<'ACTIVE_DSL' | 'MA_CROSSOVER' | 'MOMENTUM' | 'VALUE_INVESTING' | 'MEAN_REVERSION'>('ACTIVE_DSL');
  const [startDate, setStartDate] = useState('2024-06-03');
  const [endDate, setEndDate] = useState('2026-11-24');
  const [initialCapital, setInitialCapital] = useState(100_000_000);
  const [monthlyContribution, setMonthlyContribution] = useState(0);
  const [executionTiming, setExecutionTiming] = useState<'NEXT_BAR_OPEN' | 'SAME_BAR_CLOSE'>('NEXT_BAR_OPEN');
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT'>('MARKET');
  const [positionSizing, setPositionSizing] = useState<
    'PERCENT_EQUITY' | 'EQUAL_WEIGHT' | 'FIXED_AMOUNT' | 'RISK_BASED' | 'ATR_BASED' | 'KELLY'
  >('PERCENT_EQUITY');
  const [percentEquity, setPercentEquity] = useState(20);
  const [maxPositions, setMaxPositions] = useState(5);
  const [rebalancingFreq, setRebalancingFreq] = useState<'MONTHLY' | 'WEEKLY' | 'QUARTERLY' | 'DAILY'>('MONTHLY');
  const [buyFeeBps, setBuyFeeBps] = useState(15);
  const [sellFeeBps, setSellFeeBps] = useState(25);
  const [slippageBps, setSlippageBps] = useState(10);
  const [runAsync, setRunAsync] = useState(false);

  const [equityViewMode, setEquityViewMode] = useState<'IDR' | 'PCT' | 'LOG'>('IDR');
  const [metricsTab, setMetricsTab] = useState<'CORE' | 'RISK_TAIL' | 'EXECUTION'>('CORE');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [runningStress, setRunningStress] = useState(false);

  const [chartBars, setChartBars] = useState<QuantChartBar[]>([]);
  const [chartSymbol, setChartSymbol] = useState(activeSymbol);
  const [chartOverlays, setChartOverlays] = useState<string[]>(['sma20', 'ema20', 'supertrend']);
  const [chartSubPanes, setChartSubPanes] = useState<Array<'RSI' | 'MACD' | 'DRAWDOWN'>>(['RSI', 'DRAWDOWN']);

  useEffect(() => {
    setChartSymbol(activeSymbol);
  }, [activeSymbol]);

  useEffect(() => {
    let active = true;
    const targetSym =
      mode === 'SINGLE_ASSET'
        ? activeSymbol
        : chartSymbol || activeBacktest?.pairedTrades?.[0]?.symbol || activeSymbol;

    apiV1Fetch<{ bars?: QuantChartBar[]; indicators?: ComputedIndicatorOutput[] }>(
      `/indicators/${encodeURIComponent(targetSym)}?timeframe=${activeTimeframe}&indicators=SMA:20,EMA:20,RSI:14,MACD:12:26:9,SUPERTREND:10:3,BOLLINGER:20:2,KALMAN_PRICE:20`
    )
      .then((res) => {
        if (active && Array.isArray(res.bars)) {
          setChartBars(mergeBarsWithIndicators(res.bars, res.indicators));
        }
      })
      .catch(() => {
        if (active) setChartBars([]);
      });
    return () => {
      active = false;
    };
  }, [apiV1Fetch, activeSymbol, chartSymbol, activeTimeframe, mode, activeBacktest?.id]);

  const buildPayload = (): BacktestRunPayload => {
    const isSingle = mode === 'SINGLE_ASSET';
    return {
      name: strategyMode === 'ACTIVE_DSL' ? `${activeStrategy.name}` : `Simulasi ${strategyMode} (${universe})`,
      mode,
      strategyType: strategyMode === 'ACTIVE_DSL' ? activeStrategy.category : strategyMode,
      strategyDsl: strategyMode === 'ACTIVE_DSL' ? activeStrategy : undefined,
      universe: isSingle ? 'CUSTOM' : universe,
      customSymbols: isSingle ? [activeSymbol] : undefined,
      timeframe: activeTimeframe,
      startDate,
      endDate,
      initialCapital,
      monthlyContribution,
      rebalancingFrequency: rebalancingFreq,
      executionTiming,
      orderType,
      positionSizing,
      percentEquity,
      maxPositions: isSingle ? 1 : maxPositions,
      buyFeePct: buyFeeBps / 10000,
      sellFeePct: sellFeeBps / 10000,
      slippagePct: slippageBps / 10000,
      async: runAsync,
    };
  };

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setUseActiveDslInBacktest(strategyMode === 'ACTIVE_DSL');
    await runBacktestV2(buildPayload());
  };

  const handleQuickStress = async () => {
    setRunningStress(true);
    try {
      await runStressTest({ ...buildPayload(), async: false });
    } finally {
      setRunningStress(false);
    }
  };

  const equityOption = useMemo<EChartsCoreOption>(() => {
    const curve = activeBacktest?.equityCurve ?? [];
    if (curve.length === 0) return {};
    const dates = curve.map((c) => c.date);
    const cap0 = curve[0]?.portfolioValue || initialCapital;

    const toVal = (v: number) => {
      if (equityViewMode === 'PCT') {
        return Number((((v / cap0) - 1) * 100).toFixed(2));
      }
      return Math.round(v);
    };

    return {
      grid: { top: 28, right: 18, bottom: 26, left: equityViewMode === 'PCT' ? 52 : 76 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: dates, boundaryGap: false },
      yAxis: {
        type: equityViewMode === 'LOG' ? 'log' : 'value',
        axisLabel: {
          formatter: (val: number) =>
            equityViewMode === 'PCT' ? `${val.toFixed(1)}%` : formatCompactIDR(val),
        },
      },
      series: [
        {
          name: 'Portofolio',
          type: 'line',
          showSymbol: false,
          smooth: 0.15,
          lineStyle: { width: 2, color: '#3B82F6' },
          areaStyle: equityViewMode === 'LOG' ? undefined : { color: 'rgba(59, 130, 246, 0.12)' },
          data: curve.map((c) => toVal(c.portfolioValue)),
        },
        {
          name: 'Benchmark IHSG (^JKSE)',
          type: 'line',
          showSymbol: false,
          smooth: 0.15,
          lineStyle: { width: 1.5, type: 'dashed', color: '#F59E0B' },
          data: curve.map((c) => toVal(c.benchmarkValue)),
        },
      ],
    };
  }, [activeBacktest, equityViewMode, initialCapital]);

  const returnDistOption = useMemo<EChartsCoreOption>(() => {
    const bins = activeBacktest?.metrics?.returnDistributionBins ?? [];
    if (bins.length === 0) return {};
    return {
      grid: { top: 20, right: 16, bottom: 42, left: 42 },
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: bins.map((b) => b.rangeLabel),
        axisLabel: { rotate: 22, fontSize: 10 },
      },
      yAxis: { type: 'value', name: 'Trades' },
      series: [
        {
          name: 'Frekuensi Trade',
          type: 'bar',
          data: bins.map((b) => b.count),
          itemStyle: {
            color: (p: { name?: string }) =>
              String(p?.name ?? '').startsWith('-') ? '#EF4444' : '#3B82F6',
          },
        },
      ],
    };
  }, [activeBacktest]);

  const drawdownByDate = useMemo(
    () => (activeBacktest?.equityCurve ?? []).map((p) => ({ date: p.date, drawdownPct: p.drawdownPct })),
    [activeBacktest]
  );

  const m = activeBacktest?.metrics;
  const rec = activeBacktest?.reconciliation;

  return (
    <div className="space-y-3" data-testid="quant-backtesting-dashboard">
      <QuantLabChrome
        title="Backtesting Engine & Research Dashboard"
        subtitle="Mesin simulasi OHLCV historis BEI anti-lookahead dengan kontrol eksekusi, ukuran posisi, likuiditas 100 lembar/lot, biaya transaksi riil, Quality Score 8-Dimensi, dan Intelligence Engine 5-Level."
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {activeBacktest && (
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="wt-btn-primary !h-8 !px-2.5 text-[11px] whitespace-nowrap"
                data-testid="open-18-section-report-btn"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Laporan Riset 20-Bagian</span>
              </button>
            )}
            <Link to="/quant-lab/strategy-builder" className="wt-btn-secondary !h-8 !px-2.5 text-[11px] whitespace-nowrap">
              <GitBranch className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              <span>Edit Strategi DSL</span>
            </Link>
          </div>
        }
      />

      {/* Parameter Control Panel + Main Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left Config Form */}
        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader
            title="Konfigurasi Eksekusi & Simulasi"
            meta={[useActiveDslInBacktest ? activeStrategy.name : strategyMode, `${activeTimeframe}`]}
          />
          <form onSubmit={handleRunBacktest} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="bt-mode" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Mode Backtest</label>
                <select
                  id="bt-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as typeof mode)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="SINGLE_ASSET">Single Asset ({activeSymbol})</option>
                  <option value="MULTI_ASSET">Multi-Asset Scanner</option>
                  <option value="PORTFOLIO">Portfolio Allocation</option>
                  <option value="BENCHMARK_COMPARE">Benchmark Compare</option>
                </select>
              </div>
              <div>
                <label htmlFor="bt-timeframe" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Timeframe Bar</label>
                <select
                  id="bt-timeframe"
                  value={activeTimeframe}
                  onChange={(e) => setActiveTimeframe(e.target.value as '1D' | '1W' | '1M')}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="1D">1D (Harian)</option>
                  <option value="1W">1W (Mingguan)</option>
                  <option value="1M">1M (Bulanan)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="bt-strategy-mode" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Sumber Aturan Strategi</label>
                <select
                  id="bt-strategy-mode"
                  value={strategyMode}
                  onChange={(e) => setStrategyMode(e.target.value as typeof strategyMode)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="ACTIVE_DSL">DSL Aktif: {activeStrategy.name}</option>
                  <option value="MA_CROSSOVER">MA Crossover (12/26)</option>
                  <option value="MOMENTUM">Momentum Cross-Sectional</option>
                  <option value="VALUE_INVESTING">Value Investing (PIT)</option>
                  <option value="MEAN_REVERSION">RSI Mean Reversion</option>
                </select>
              </div>

              {mode === 'SINGLE_ASSET' ? (
                <div>
                  <label htmlFor="bt-symbol" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Ticker BEI</label>
                  <select
                    id="bt-symbol"
                    value={activeSymbol}
                    onChange={(e) => setActiveSymbol(e.target.value)}
                    className="wt-select w-full !h-8 font-mono text-[11px]"
                  >
                    {stocks.slice(0, 45).map((s) => (
                      <option key={s.symbol} value={s.symbol}>
                        {s.symbol} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label htmlFor="bt-universe" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Universe BEI</label>
                  <select
                    id="bt-universe"
                    value={universe}
                    onChange={(e) => setUniverse(e.target.value as typeof universe)}
                    className="wt-select w-full !h-8 text-[11px]"
                  >
                    <option value="LQ45">LQ45 (45 Likuid)</option>
                    <option value="IDX30">IDX30 (30 Blue Chip)</option>
                    <option value="BLUE_CHIP">Blue Chip Kapitalisasi Besar</option>
                    <option value="ALL_IDX">Seluruh Emiten Database</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="bt-start-date" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Tanggal Mulai</label>
                <input
                  id="bt-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="bt-end-date" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Tanggal Akhir</label>
                <input
                  id="bt-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="bt-initial-capital" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Modal Awal (IDR)</label>
                <input
                  id="bt-initial-capital"
                  type="number"
                  min={1000000}
                  step={1000000}
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(Number(e.target.value) || 100000000)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="bt-monthly-topup" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Top-Up Bulanan (IDR)</label>
                <input
                  id="bt-monthly-topup"
                  type="number"
                  min={0}
                  step={500000}
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(Number(e.target.value) || 0)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="bt-exec-timing" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Execution Timing</label>
                <select
                  id="bt-exec-timing"
                  value={executionTiming}
                  onChange={(e) => setExecutionTiming(e.target.value as typeof executionTiming)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="NEXT_BAR_OPEN">Next Bar Open (Anti-Lookahead)</option>
                  <option value="SAME_BAR_CLOSE">Same Bar Close</option>
                </select>
              </div>
              <div>
                <label htmlFor="bt-order-type" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Tipe Order</label>
                <select
                  id="bt-order-type"
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as typeof orderType)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="MARKET">Market Order</option>
                  <option value="LIMIT">Limit Order (-0.5%)</option>
                  <option value="STOP">Stop Breakout (+0.5%)</option>
                  <option value="STOP_LIMIT">Stop-Limit Order (+0.5% Trigger)</option>
                </select>
              </div>
            </div>

            {executionTiming === 'SAME_BAR_CLOSE' && (
              <div className="p-2 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[10.5px] text-[#92400E] dark:text-[#F59E0B] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>Mode Same-Bar Close berisiko optimistic bias. Gunakan Next Bar Open untuk validasi produksi.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label htmlFor="bt-pos-sizing" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Position Sizing</label>
                <select
                  id="bt-pos-sizing"
                  value={positionSizing}
                  onChange={(e) => setPositionSizing(e.target.value as typeof positionSizing)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="PERCENT_EQUITY">% Equity</option>
                  <option value="EQUAL_WEIGHT">Equal Weight</option>
                  <option value="RISK_BASED">Risk-Based %</option>
                  <option value="ATR_BASED">ATR Vol Sizing</option>
                  <option value="KELLY">Fractional Kelly</option>
                  <option value="FIXED_AMOUNT">Fixed Amount</option>
                </select>
              </div>
              <div>
                <label htmlFor="bt-pct-equity" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">% Ekuitas / Posisi</label>
                <input
                  id="bt-pct-equity"
                  type="number"
                  min={5}
                  max={100}
                  value={percentEquity}
                  onChange={(e) => setPercentEquity(Number(e.target.value) || 20)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="bt-max-positions" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Maks Posisi</label>
                <input
                  id="bt-max-positions"
                  type="number"
                  min={1}
                  max={25}
                  disabled={mode === 'SINGLE_ASSET'}
                  value={mode === 'SINGLE_ASSET' ? 1 : maxPositions}
                  onChange={(e) => setMaxPositions(Number(e.target.value) || 5)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <div>
                <label htmlFor="bt-rebalance" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Rebalance</label>
                <select
                  id="bt-rebalance"
                  value={rebalancingFreq}
                  onChange={(e) => setRebalancingFreq(e.target.value as typeof rebalancingFreq)}
                  className="wt-select w-full !h-8 text-[10.5px]"
                >
                  <option value="MONTHLY">Bulanan</option>
                  <option value="WEEKLY">Mingguan</option>
                  <option value="QUARTERLY">Kuartalan</option>
                  <option value="DAILY">Harian</option>
                </select>
              </div>
              <div>
                <label htmlFor="bt-buy-fee" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Fee Beli bps</label>
                <input
                  id="bt-buy-fee"
                  type="number"
                  min={0}
                  max={100}
                  value={buyFeeBps}
                  onChange={(e) => setBuyFeeBps(Number(e.target.value) || 0)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="bt-sell-fee" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Fee Jual bps</label>
                <input
                  id="bt-sell-fee"
                  type="number"
                  min={0}
                  max={100}
                  value={sellFeeBps}
                  onChange={(e) => setSellFeeBps(Number(e.target.value) || 0)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="bt-slippage" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Slippage bps</label>
                <input
                  id="bt-slippage"
                  type="number"
                  min={0}
                  max={100}
                  value={slippageBps}
                  onChange={(e) => setSlippageBps(Number(e.target.value) || 0)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <label htmlFor="bt-run-async" className="flex items-center gap-2 text-[11px] text-[var(--wt-muted)] cursor-pointer pt-0.5">
              <input
                id="bt-run-async"
                type="checkbox"
                checked={runAsync}
                onChange={(e) => setRunAsync(e.target.checked)}
              />
              <span>Jalankan melalui Async Background Job Queue + Polling</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="submit"
                disabled={runningBacktest}
                className="wt-btn-primary w-full !h-9 text-xs font-semibold justify-center"
                data-testid="run-backtest-v2-btn"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {runningBacktest
                    ? `Running (${asyncJobStatus ?? 'WAIT'})...`
                    : 'Jalankan Backtest'}
                </span>
              </button>
              <button
                type="button"
                disabled={runningStress}
                onClick={() => void handleQuickStress()}
                className="wt-btn-secondary w-full !h-9 text-xs font-semibold justify-center"
                data-testid="quick-stress-test-btn"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{runningStress ? 'Menguji 8 Skenario...' : 'Stress Test (8x)'}</span>
              </button>
            </div>
          </form>
        </Panel>

        {/* Right KPI + Equity Curve Panel */}
        <div className="xl:col-span-8 space-y-3">
          {!activeBacktest ? (
            <Panel className="p-8">
              <EmptyState
                title="Belum Ada Hasil Simulasi Backtesting Aktif"
                description="Atur parameter strategi atau pilih aturan DSL di panel kiri, lalu klik 'Jalankan Backtest' untuk mengeksekusi simulasi OHLCV penuh."
              />
            </Panel>
          ) : (
            <>
              <MetricStrip
                columns={6}
                testId="backtest-v2-kpi-strip"
                items={[
                  {
                    label: 'Total Return',
                    value: formatPct(m!.totalReturnPct),
                    subValue: `IHSG ${formatPct(m!.benchmarkReturnPct)}`,
                    tone: m!.totalReturnPct >= 0 ? 'positive' : 'negative',
                  },
                  {
                    label: 'CAGR (Tahunan)',
                    value: formatPct(m!.cagrPct),
                    subValue: `Alpha ${formatPct(m!.alphaAnnualPct ?? m!.excessReturnPct)}`,
                    tone: m!.cagrPct >= 0 ? 'positive' : 'negative',
                  },
                  {
                    label: 'Sharpe / Sortino',
                    value: `${m!.sharpeRatio.toFixed(2)} / ${m!.sortinoRatio.toFixed(2)}`,
                    subValue: `Calmar ${m!.calmarRatio.toFixed(2)}`,
                    tone: m!.sharpeRatio >= 1 ? 'positive' : m!.sharpeRatio < 0.3 ? 'warning' : 'neutral',
                  },
                  {
                    label: 'Max Drawdown',
                    value: formatPct(m!.maxDrawdownPct),
                    subValue: `Durasi ${m!.maxDrawdownDurationDays ?? 0}h · Rec ${m!.recoveryFactor.toFixed(2)}x`,
                    tone: Math.abs(m!.maxDrawdownPct) > 20 ? 'negative' : 'warning',
                  },
                  {
                    label: 'Win Rate & PF',
                    value: `${m!.winRatePct.toFixed(1)}% · ${m!.profitFactor.toFixed(2)}`,
                    subValue: `${m!.numTrades} Paired Trades`,
                    tone: m!.profitFactor >= 1.3 ? 'positive' : 'neutral',
                  },
                  {
                    label: 'Nilai Akhir Ekuitas',
                    value: formatCompactIDR(m!.finalValue),
                    subValue: `Fee ${formatCompactIDR(m!.totalFeesPaid)}`,
                    tone: m!.finalValue >= m!.totalContributed ? 'positive' : 'negative',
                  },
                ]}
              />

              {/* Extended Institutional Metrics Strip (Tab-Controlled) */}
              <Panel className="p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase font-semibold text-[var(--wt-muted)]">
                    Metrik Kuantitatif Institusional (§3.1 Lengkap)
                  </span>
                  <SegmentedControl
                    ariaLabel="Kategori metrik kuantitatif lengkap"
                    value={metricsTab}
                    onChange={setMetricsTab}
                    options={[
                      { value: 'CORE', label: 'Profit & Rasio' },
                      { value: 'RISK_TAIL', label: 'Risiko & Ekor' },
                      { value: 'EXECUTION', label: 'Trade & Likuiditas' },
                    ]}
                  />
                </div>
                {metricsTab === 'CORE' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Net Profit</div>
                      <div className="font-semibold">{formatCompactIDR(m!.netProfitIdr ?? (m!.finalValue - m!.totalContributed))}</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Gross Profit / Loss</div>
                      <div className="font-semibold">
                        +{formatCompactIDR(m!.grossProfitIdr ?? 0)} / {formatCompactIDR(m!.grossLossIdr ?? 0)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Sterling / Info Ratio</div>
                      <div className="font-semibold">
                        {(m!.sterlingRatio ?? 0).toFixed(2)} / {(m!.informationRatio ?? 0).toFixed(2)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Beta / Alpha Tahunan</div>
                      <div className="font-semibold">
                        {(m!.beta ?? 1).toFixed(2)} / {formatPct(m!.alphaAnnualPct ?? 0)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Avg Win / Avg Loss</div>
                      <div className="font-semibold">
                        +{formatPct(m!.avgWinPct ?? 0).replace('+', '')} / {formatPct(m!.avgLossPct ?? 0)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">95% CI Expectancy</div>
                      <div className="font-semibold">
                        {formatCompactIDR(m!.expectancyCiLowerIdr ?? 0)}..{formatCompactIDR(m!.expectancyCiUpperIdr ?? 0)}
                      </div>
                    </div>
                  </div>
                )}
                {metricsTab === 'RISK_TAIL' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Vol / Downside Dev</div>
                      <div className="font-semibold">
                        {m!.volatilityPct.toFixed(1)}% / {(m!.downsideDeviationPct ?? 0).toFixed(1)}%
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Avg DD / Max Durasi</div>
                      <div className="font-semibold">
                        {formatPct(m!.avgDrawdownPct ?? 0)} · {m!.maxDrawdownDurationDays ?? 0} hari
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">VaR 95% / CVaR 95%</div>
                      <div className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                        {(m!.var95Pct ?? 0).toFixed(2)}% / {(m!.cvar95Pct ?? 0).toFixed(2)}%
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Ulcer / Tail Ratio</div>
                      <div className="font-semibold">
                        {(m!.ulcerIndex ?? 0).toFixed(2)} / {(m!.tailRatio ?? 1).toFixed(2)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Skewness / Kurtosis</div>
                      <div className="font-semibold">
                        {(m!.returnSkewness ?? 0).toFixed(2)} / {(m!.returnKurtosis ?? 3).toFixed(2)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Win / Loss Rate</div>
                      <div className="font-semibold">
                        {m!.winRatePct.toFixed(1)}% / {(m!.lossRatePct ?? (100 - m!.winRatePct)).toFixed(1)}%
                      </div>
                    </div>
                  </div>
                )}
                {metricsTab === 'EXECUTION' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Konsentrasi Top-1</div>
                      <div className="font-semibold">{(m!.profitConcentrationTop1Pct ?? 0).toFixed(1)}%</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Konsentrasi Top-3</div>
                      <div className="font-semibold">{(m!.profitConcentrationTop3Pct ?? 0).toFixed(1)}%</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Konsentrasi Top-10</div>
                      <div className="font-semibold">{(m!.profitConcentrationTop10Pct ?? 0).toFixed(1)}%</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Lot Skipped (&lt;1 Lot)</div>
                      <div className="font-semibold">{m!.lotRoundingSkippedCount ?? 0} order</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Liquidity Capped</div>
                      <div className="font-semibold">{m!.liquidityCappedTrades ?? 0} order</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Exposure / Turnover</div>
                      <div className="font-semibold">
                        {m!.exposureTimePct.toFixed(0)}% / {m!.turnoverPct.toFixed(0)}%
                      </div>
                    </div>
                  </div>
                )}
              </Panel>

              {/* Equity Curve Chart */}
              <Panel className="p-3.5 space-y-2.5">
                <SectionHeader
                  title="Kurva Pertumbuhan Ekuitas vs Benchmark IHSG (^JKSE)"
                  meta={[
                    `${activeBacktest.startDate} s/d ${activeBacktest.endDate}`,
                    `Timing: ${activeBacktest.executionTiming ?? 'NEXT_BAR_OPEN'}`,
                  ]}
                  actions={
                    <SegmentedControl
                      ariaLabel="Skala Kurva Ekuitas"
                      value={equityViewMode}
                      onChange={setEquityViewMode}
                      options={[
                        { value: 'IDR', label: 'Nilai IDR' },
                        { value: 'PCT', label: 'Return %' },
                        { value: 'LOG', label: 'Skala Log' },
                      ]}
                    />
                  }
                />
                <EChartBox
                  option={equityOption}
                  height={280}
                  exportFilename={`EquityCurve_${activeBacktest.name}`}
                  onExportCsv={() =>
                    exportToCSV(
                      `EquityCurve_${activeBacktest.name}.csv`,
                      ['Date', 'PortfolioValue', 'BenchmarkValue', 'DrawdownPct', 'Cash', 'Invested'],
                      activeBacktest.equityCurve.map((c) => [
                        c.date,
                        c.portfolioValue,
                        c.benchmarkValue,
                        c.drawdownPct,
                        c.cash ?? 0,
                        c.invested ?? 0,
                      ])
                    )
                  }
                />
                <ChartPatternCaption
                  text={activeBacktest.insightEngine?.chartNarratives?.equityCurve}
                  label="Interpretasi Kurva Ekuitas"
                />
              </Panel>

              {/* Strict Accounting Reconciliation Strip */}
              {rec && (
                <Panel className="p-3 space-y-2" testId="accounting-reconciliation-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--wt-text)]">
                      <CheckCircle2
                        className={`w-4 h-4 ${rec.reconciled ? 'text-[#166534]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}
                      />
                      <span>Rekonsiliasi Akuntansi Portofolio</span>
                    </div>
                    <StatusTextBadge
                      label={rec.reconciled ? `TERREKONSILIASI (Δ Rp${rec.reconciliationDiff.toFixed(2)})` : 'SELISIH TERDETEKSI'}
                      tone={rec.reconciled ? 'positive' : 'negative'}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Modal + Top-Up</div>
                      <div className="font-semibold">{formatCompactIDR(rec.initialCapital + rec.extraContributed)}</div>
                    </div>
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Realized Gross P/L</div>
                      <div className={rec.realizedGrossPnl >= 0 ? 'text-[#166534] dark:text-[#22C55E] font-semibold' : 'text-[#B91C1C] dark:text-[#F87171] font-semibold'}>
                        {formatCompactIDR(rec.realizedGrossPnl)}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Unrealized P/L</div>
                      <div className="font-semibold">{formatCompactIDR(rec.unrealizedPnl)}</div>
                    </div>
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Dividen Bersih</div>
                      <div className="text-[#166534] dark:text-[#22C55E] font-semibold">+{formatCompactIDR(rec.netDividends)}</div>
                    </div>
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Total Fee & Pajak</div>
                      <div className="text-[#B91C1C] dark:text-[#F87171] font-semibold">-{formatCompactIDR(rec.totalFeesPaid)}</div>
                    </div>
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Kas + Saham Akhir</div>
                      <div className="font-semibold">{formatCompactIDR(rec.finalCash + rec.finalMarketValue)}</div>
                    </div>
                    <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                      <div className="text-[9.5px] text-[var(--wt-muted)]">Ekuitas Akhir</div>
                      <div className="text-[var(--wt-blue)] font-semibold">{formatIDR(rec.finalEquity)}</div>
                    </div>
                  </div>
                </Panel>
              )}
            </>
          )}
        </div>
      </div>

      {/* Strategy Quality Score (8 Dimensions) & 5-Level Quantitative Intelligence */}
      {activeBacktest && (
        <>
          <StrategyQualityScorePanel scoreData={activeBacktest.decisionIntelligence} />
          <QuantInsightPanel insight={activeBacktest.insightEngine} />
        </>
      )}

      {/* Quick Stress Test Summary Banner / Table if executed */}
      {latestStressTest && (
        <Panel className="p-3.5 space-y-2.5" data-testid="dashboard-stress-summary">
          <SectionHeader
            title={`Ringkasan Stress Test 8 Skenario (${latestStressTest.passCount}/8 PASS)`}
            actions={
              <Link to="/quant-lab/experiments" className="wt-btn-secondary !h-7 !px-2.5 text-[10.5px]">
                <Layers className="w-3 h-3" />
                <span>Buka Stress &amp; Comparison Lab</span>
              </Link>
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-[10.5px] font-mono">
            {latestStressTest.scenarios.map((sc) => (
              <div key={sc.scenarioId} className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                <div className="font-semibold text-[var(--wt-text)] truncate" title={sc.scenarioName}>
                  {sc.scenarioName}
                </div>
                <div className={sc.returnPct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}>
                  Ret {formatPct(sc.returnPct)}
                </div>
                <div className="text-[var(--wt-muted)]">DD {formatPct(sc.maxDrawdownPct)}</div>
                <StatusTextBadge
                  label={sc.status}
                  tone={sc.status === 'PASS' ? 'positive' : sc.status === 'WATCH' ? 'warning' : 'negative'}
                />
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Return Distribution + Regime Attribution */}
      {activeBacktest && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Panel className="p-3.5 space-y-2">
            <SectionHeader title="Histogram Distribusi Return Transaksi" meta={[`Skew ${(m?.returnSkewness ?? 0).toFixed(2)}`, `Kurt ${(m?.returnKurtosis ?? 3).toFixed(2)}`]} />
            <EChartBox
              option={returnDistOption}
              height={230}
              empty={!m?.returnDistributionBins || m.returnDistributionBins.length === 0}
            />
            <ChartPatternCaption
              text={activeBacktest.insightEngine?.chartNarratives?.returnDistribution}
              label="Interpretasi Distribusi Return"
            />
          </Panel>

          <Panel className="p-3.5 space-y-2">
            <SectionHeader
              title="Atribusi Kinerja Berdasarkan Market Regime"
              actions={
                <Link to="/quant-lab/market-regime" className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                  <Compass className="w-3 h-3" />
                  <span>Market Regime Lab</span>
                </Link>
              }
            />
            <FinancialTable
              rows={activeBacktest.regimeBreakdown ?? []}
              rowKey={(r) => r.regime}
              maxHeightClass="max-h-[230px]"
              columns={[
                { key: 'reg', label: 'Regime Pasar', render: (r) => <strong className="text-[11px]">{r.regime}</strong> },
                { key: 'time', label: 'Porsi', align: 'right', render: (r) => <span className="font-mono">{Number(r.pctTime ?? 0).toFixed(1)}%</span>, sortValue: (r) => r.pctTime ?? 0 },
                { key: 'ret', label: 'Return', align: 'right', render: (r) => <span className={`font-mono font-semibold ${Number(r.returnPct ?? 0) >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatPct(Number(r.returnPct ?? 0))}</span>, sortValue: (r) => r.returnPct ?? 0 },
                { key: 'sh', label: 'Sharpe', align: 'right', render: (r) => <span className="font-mono">{Number(r.sharpeRatio ?? 0).toFixed(2)}</span>, sortValue: (r) => r.sharpeRatio ?? 0 },
                { key: 'vol', label: 'Vol %', align: 'right', render: (r) => <span className="font-mono">{Number(r.volatilityPct ?? 0).toFixed(1)}%</span>, sortValue: (r) => r.volatilityPct ?? 0 },
              ]}
            />
            <ChartPatternCaption
              text={activeBacktest.insightEngine?.chartNarratives?.regimeTimeline}
              label="Interpretasi Rezim"
            />
          </Panel>
        </div>
      )}

      {/* TradingView Lightweight Charts v5 Multi-Pane + Trade Markers */}
      <Panel className="p-3.5 space-y-2.5">
        <SectionHeader
          title="Grafik Harga Multi-Pane & Penanda Transaksi (TradingView v5)"
          meta={[
            `Simbol: ${chartSymbol}`,
            activeBacktest ? `${activeBacktest.trades.filter((t) => t.symbol === chartSymbol).length} Eksekusi` : 'Preview OHLCV',
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Pilih simbol grafik multi-pane"
                value={chartSymbol}
                onChange={(e) => setChartSymbol(e.target.value)}
                className="wt-select !h-7 font-mono text-[11px]"
              >
                {Array.from(
                  new Set([
                    activeSymbol,
                    ...(activeBacktest?.pairedTrades.map((t) => t.symbol) ?? []),
                    'BBCA',
                    'BBRI',
                    'BMRI',
                    'TLKM',
                    'ASII',
                  ])
                ).map((sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                ))}
              </select>

              {(['sma20', 'ema20', 'kalman', 'bollinger', 'supertrend'] as const).map((ov) => {
                const active = chartOverlays.includes(ov);
                return (
                  <button
                    key={ov}
                    type="button"
                    onClick={() =>
                      setChartOverlays((prev) =>
                        prev.includes(ov) ? prev.filter((x) => x !== ov) : [...prev, ov]
                      )
                    }
                    className={`h-7 px-2 rounded border text-[10.5px] font-mono uppercase ${
                      active
                        ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]'
                        : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
                    }`}
                  >
                    {ov}
                  </button>
                );
              })}
              {(['RSI', 'MACD', 'DRAWDOWN'] as const).map((sp) => {
                const active = chartSubPanes.includes(sp);
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() =>
                      setChartSubPanes((prev) =>
                        prev.includes(sp) ? prev.filter((x) => x !== sp) : [...prev, sp]
                      )
                    }
                    className={`h-7 px-2 rounded border text-[10.5px] font-mono ${
                      active
                        ? 'border-[#A78BFA] bg-[#A78BFA]/10 text-[#A78BFA]'
                        : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
                    }`}
                  >
                    {sp}
                  </button>
                );
              })}
            </div>
          }
        />

        {chartBars.length > 0 ? (
          <QuantMultiPaneChart
            symbol={chartSymbol}
            bars={chartBars}
            activeOverlays={chartOverlays}
            activeSubPanes={chartSubPanes}
            executions={activeBacktest?.trades ?? []}
            pairedTrades={activeBacktest?.pairedTrades ?? []}
            highlightedTrade={selectedTrade}
            drawdownSeries={drawdownByDate}
            onSelectTrade={(t) => setSelectedTrade(t)}
          />
        ) : (
          <EmptyState title="Memuat OHLCV..." description="Mengambil data historis harga & indikator dari server." />
        )}
        {activeBacktest?.insightEngine?.chartNarratives?.drawdownCurve && (
          <ChartPatternCaption
            text={activeBacktest.insightEngine.chartNarratives.drawdownCurve}
            label="Interpretasi Drawdown & Eksekusi"
          />
        )}
      </Panel>

      {/* Paired Trades Quick Preview + Links to Deep Analytics */}
      {activeBacktest && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <Panel className="xl:col-span-8 p-3.5 space-y-2">
            <SectionHeader
              title="Ringkasan Transaksi Berpasangan (Paired Trades)"
              meta={[`${activeBacktest.pairedTrades.length} Transaksi`, 'Klik baris untuk sorot Entry/Exit pada chart']}
              actions={
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link to="/quant-lab/trade-journal" className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                    <ClipboardList className="w-3 h-3" />
                    <span>Trade Journal</span>
                  </Link>
                  <Link to="/quant-lab/performance" className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                    <BarChart3 className="w-3 h-3" />
                    <span>Performance</span>
                  </Link>
                  <Link to="/quant-lab/risk" className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                    <ShieldAlert className="w-3 h-3" />
                    <span>Risk</span>
                  </Link>
                </div>
              }
            />
            <FinancialTable
              rows={activeBacktest.pairedTrades.slice(0, 60)}
              rowKey={(r) => r.tradeId}
              exportFileName={`PairedTrades_${activeBacktest.name}`}
              onRowClick={(row) => {
                setSelectedTrade(row);
                setChartSymbol(row.symbol);
              }}
              maxHeightClass="max-h-[300px]"
              columns={[
                { key: 'id', label: 'ID', render: (r) => <span className="font-mono text-[10.5px]">{r.tradeId}</span>, sortValue: (r) => r.tradeId },
                { key: 'sym', label: 'Ticker', render: (r) => <strong className="font-mono text-[var(--wt-blue)]">{r.symbol}</strong>, sortValue: (r) => r.symbol },
                { key: 'entry', label: 'Entry', render: (r) => <span className="font-mono text-[10.5px]">{r.entryDate} @ {formatIDR(r.entryPrice)}</span>, sortValue: (r) => r.entryDate },
                { key: 'exit', label: 'Exit', render: (r) => <span className="font-mono text-[10.5px]">{r.exitDate} @ {formatIDR(r.exitPrice)}</span>, sortValue: (r) => r.exitDate },
                { key: 'netPnl', label: 'Net P/L', align: 'right', render: (r) => <span className={`font-mono font-semibold ${r.netPnl >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatIDR(r.netPnl)}</span>, sortValue: (r) => r.netPnl },
                { key: 'ret', label: 'Return %', align: 'right', render: (r) => <span className={`font-mono ${r.returnPct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatPct(r.returnPct)}</span>, sortValue: (r) => r.returnPct },
                { key: 'reason', label: 'Exit Reason', render: (r) => <span className="font-mono text-[10px] text-[var(--wt-muted)]">{r.exitReason}</span> },
              ]}
            />
          </Panel>

          <Panel className="xl:col-span-4 p-3.5 space-y-2">
            <SectionHeader title="Log Eksekusi & Diagnostik Engine" />
            <div className="space-y-1.5 max-h-[300px] overflow-y-auto text-[11px] font-mono">
              {activeBacktest.logs.map((l, idx) => (
                <div
                  key={idx}
                  className={`p-2 rounded border ${
                    l.level === 'WARN'
                      ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#92400E] dark:text-[#F59E0B]'
                      : 'border-[var(--wt-border)] bg-[var(--wt-bg)] text-[var(--wt-muted)]'
                  }`}
                >
                  <span className="font-semibold mr-1.5">[{l.level}]</span>
                  <span>{l.message}</span>
                </div>
              ))}
              {activeBacktest.disclaimer && (
                <p className="text-[10px] text-[var(--wt-muted)] pt-1 leading-relaxed">
                  {activeBacktest.disclaimer}
                </p>
              )}
            </div>
          </Panel>
        </div>
      )}

      <QuantResearchReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        backtest={activeBacktest}
        strategy={activeStrategy}
      />
    </div>
  );
}
