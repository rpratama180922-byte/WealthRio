import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  SlidersHorizontal,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  ArrowUp,
  ArrowDown,
  Search,
  RefreshCw,
  BookOpenCheck,
  GraduationCap,
  RotateCcw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  Panel,
  SectionHeader,
  MetricStrip,
  SegmentedControl,
  StatusTextBadge,
  EChartBox,
  LightweightPriceChart,
  RangeTrackBar,
  ArcScoreGauge,
  AdaptiveColumnToggle,
  EmptyState,
  type LWBar,
} from '../components/ui/TerminalPrimitives.tsx';
import { TransactionModal } from '../components/portfolio/TransactionModal.tsx';
import { MarketHeatmap } from '../components/market/MarketHeatmap.tsx';
import { InstitutionalMacroStrip } from '../components/dashboard/InstitutionalMacroStrip.tsx';
import { FioriExecutiveAnalyticsDeck } from '../components/dashboard/FioriExecutiveAnalyticsDeck.tsx';
import { MarketIntelligenceSummary } from '../components/dashboard/MarketIntelligenceSummary.tsx';
import { DailyIntelligenceBrief } from '../components/dashboard/DailyIntelligenceBrief.tsx';
import { EconomicCalendar } from '../components/dashboard/EconomicCalendar.tsx';
import { InteractiveFactorMatrix } from '../components/dashboard/InteractiveFactorMatrix.tsx';
import { PortfolioQuantDesk } from '../components/dashboard/PortfolioQuantDesk.tsx';
import { ExecutiveIntelligencePanel } from '../components/intelligence/PortfolioIntelligencePanels.tsx';
import { formatIDR, formatCompactIDR, formatPct, calculateXIRR } from '../lib/finance.ts';
import {
  buildAlignedPortfolioAnalysis,
  computePortfolioAttribution,
  type DashboardPeriodKey,
} from '../lib/analytics.ts';
import { exportChartDatasetCSV } from '../lib/chartEngine.ts';
import {
  analyzePortfolioCashFlowAndLiquidity,
  evaluatePortfolioHealthDiagnostics,
} from '../lib/wealthIntelligence.ts';
import {
  DASHBOARD_PRESET_DEFINITIONS,
  type DashboardPresetId,
  type DashboardWidgetConfig,
  type DashboardWidgetId,
  type WidgetColSpan,
} from '../lib/uiPreferences.ts';

type WorkspaceTab = 'executive' | 'factor' | 'quant';
type PrimaryChartMode = 'equity' | 'stock' | 'rolling' | 'drawdown' | 'monthly';
type BottomLedgerTab = 'holdings' | 'movers';

export function DashboardPage() {
  const {
    workspaceUser,
    activePortfolio,
    stocks,
    overview,
    watchlists,
    marketLoading,
    refreshMarket,
    syncLiveMarket,
    syncingLive,
    lastSyncedAt,
    settings,
    theme,
    uiPreferences,
    updateUiPreferences,
    applyDashboardWorkspacePreset,
    resetUiPreferences,
  } = useTerminal();
  const isDark = theme === 'dark';

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('executive');
  const [chartMode, setChartMode] = useState<PrimaryChartMode>('equity');
  const [period, setPeriod] = useState<DashboardPeriodKey>('1Y');
  const [customFrom, setCustomFrom] = useState('2025-01-01');
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [bottomTab, setBottomTab] = useState<BottomLedgerTab>('holdings');
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [showAllLedgerCols, setShowAllLedgerCols] = useState(false);
  const [inspectedSymbol, setInspectedSymbol] = useState<string>('');
  const heatmapRef = useRef<HTMLDivElement | null>(null);

  const orderedWidgets = useMemo(
    () => [...uiPreferences.dashboard.widgets].sort((a, b) => a.order - b.order),
    [uiPreferences.dashboard.widgets]
  );

  const toggleWidgetVisible = (id: DashboardWidgetId, nextVisible: boolean) => {
    void updateUiPreferences((prev) => ({
      ...prev,
      dashboard: {
        ...prev.dashboard,
        widgets: prev.dashboard.widgets.map((w) => (w.id === id ? { ...w, visible: nextVisible } : w)),
      },
    }));
  };

  const setWidgetColSpan = (id: DashboardWidgetId, colSpan: WidgetColSpan) => {
    void updateUiPreferences((prev) => ({
      ...prev,
      dashboard: {
        ...prev.dashboard,
        widgets: prev.dashboard.widgets.map((w) => (w.id === id ? { ...w, colSpan } : w)),
      },
    }));
  };

  const moveWidgetOrder = (id: DashboardWidgetId, dir: -1 | 1) => {
    void updateUiPreferences((prev) => {
      const sorted = [...prev.dashboard.widgets].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((w) => w.id === id);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
      const copy = [...sorted];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return {
        ...prev,
        dashboard: {
          ...prev.dashboard,
          widgets: copy.map((w, i) => ({ ...w, order: i })),
        },
      };
    });
  };

  const [ihsgBars, setIhsgBars] = useState<Array<{ date: string; close: number }>>([]);
  const [holdingPriceMap, setHoldingPriceMap] = useState<Record<string, LWBar[]>>({});
  const [inspectedBars, setInspectedBars] = useState<LWBar[]>([]);
  const [sectorsData, setSectorsData] = useState<
    Array<{
      code?: string;
      nameId: string;
      totalMarketCap: number;
      avgDailyPct: number;
      avg1MPct: number;
      avg3MPct: number;
      avg1YPct: number;
      stocks?: Array<{ symbol: string; ret1M: number; ret3M: number; ret1Y: number }>;
    }>
  >([]);

  const syncEpoch = overview?.freshness?.lastSyncedAt ?? overview?.freshness?.latestDate ?? '';
  const initialMountRef = useRef(true);
  const prevSyncEpochRef = useRef('');

  useEffect(() => {
    const isInitial = initialMountRef.current;
    const isRealSyncUpdate =
      prevSyncEpochRef.current !== '' && syncEpoch !== '' && prevSyncEpochRef.current !== syncEpoch;
    if (!isInitial && !isRealSyncUpdate) {
      if (syncEpoch && prevSyncEpochRef.current === '') prevSyncEpochRef.current = syncEpoch;
      return;
    }
    initialMountRef.current = false;
    if (syncEpoch) prevSyncEpochRef.current = syncEpoch;

    fetchJson<{ bars?: Array<{ date: string; close: number }> }>('/api/market/indices/%5EJKSE/history')
      .then((d) => {
        if (d.bars) setIhsgBars(d.bars);
      })
      .catch(() => {});

    fetchJson<{ sectors?: typeof sectorsData }>('/api/market/sectors')
      .then((d) => {
        if (Array.isArray(d.sectors)) setSectorsData(d.sectors);
      })
      .catch(() => {});
  }, [syncEpoch]);

  const topSymbols = useMemo(() => {
    const available = new Set(stocks.map((s) => s.symbol));
    return (activePortfolio?.summary.holdings ?? [])
      .slice(0, 10)
      .map((h) => h.symbol)
      .filter((sym) => available.has(sym));
  }, [activePortfolio, stocks]);

  const topSymbolsKey = topSymbols.join(',');
  const lastHoldingFetchRef = useRef<{ symbolsKey: string; syncEpoch: string }>({
    symbolsKey: '',
    syncEpoch: '',
  });

  useEffect(() => {
    if (topSymbols.length === 0) {
      setHoldingPriceMap({});
      lastHoldingFetchRef.current = { symbolsKey: '', syncEpoch };
      return;
    }
    const prev = lastHoldingFetchRef.current;
    const symbolsChanged = prev.symbolsKey !== topSymbolsKey;
    const realSyncChanged = prev.syncEpoch !== '' && syncEpoch !== '' && prev.syncEpoch !== syncEpoch;
    if (!symbolsChanged && !realSyncChanged) {
      if (syncEpoch && prev.syncEpoch === '') prev.syncEpoch = syncEpoch;
      return;
    }
    lastHoldingFetchRef.current = { symbolsKey: topSymbolsKey, syncEpoch };

    let active = true;
    Promise.all(
      topSymbols.map((sym) =>
        fetchJson<{ prices?: LWBar[] }>(`/api/market/stocks/${sym}`)
          .then((d) => ({ sym, prices: d.prices ?? [] }))
          .catch(() => ({ sym, prices: [] }))
      )
    ).then((results) => {
      if (!active) return;
      const map: Record<string, LWBar[]> = {};
      for (const r of results) map[r.sym] = r.prices;
      setHoldingPriceMap(map);
    });
    return () => {
      active = false;
    };
  }, [topSymbols, topSymbolsKey, syncEpoch]);

  const summary = activePortfolio?.summary;

  const attributionRows = useMemo(
    () =>
      computePortfolioAttribution(
        summary?.holdings ?? [],
        stocks,
        summary?.totalValue ?? 0
      ),
    [summary, stocks]
  );

  // Determine default inspected symbol (top holding or top market stock)
  const resolvedInspectedSymbol = useMemo(() => {
    if (inspectedSymbol && stocks.some((s) => s.symbol === inspectedSymbol)) {
      return inspectedSymbol;
    }
    if (attributionRows.length > 0) {
      return attributionRows[0].symbol;
    }
    return stocks[0]?.symbol ?? 'BBCA';
  }, [inspectedSymbol, attributionRows, stocks]);

  // Keep inspectedBars synced either from holdingPriceMap or on-demand fetch
  useEffect(() => {
    if (!resolvedInspectedSymbol) return;
    const cached = holdingPriceMap[resolvedInspectedSymbol];
    if (cached && cached.length > 0) {
      setInspectedBars(cached);
      return;
    }
    let active = true;
    fetchJson<{ prices?: LWBar[] }>(`/api/market/stocks/${encodeURIComponent(resolvedInspectedSymbol)}`)
      .then((d) => {
        if (active && Array.isArray(d.prices)) {
          setInspectedBars(d.prices);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [resolvedInspectedSymbol, holdingPriceMap]);

  const inspectedStock = useMemo(
    () => stocks.find((s) => s.symbol === resolvedInspectedSymbol) ?? stocks[0] ?? null,
    [stocks, resolvedInspectedSymbol]
  );

  const inspectedHolding = useMemo(
    () => summary?.holdings.find((h) => h.symbol === resolvedInspectedSymbol) ?? null,
    [summary, resolvedInspectedSymbol]
  );

  // Horizontal scrollable asset ticker cards (holdings first, supplemented with blue-chip IDX stocks)
  const tickerStripItems = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      symbol: string;
      name: string;
      close: number;
      changePct: number;
      weightPct: number | null;
      isHeld: boolean;
    }> = [];

    for (const h of attributionRows) {
      const st = stocks.find((s) => s.symbol === h.symbol);
      seen.add(h.symbol);
      list.push({
        symbol: h.symbol,
        name: h.assetName,
        close: st?.close ?? h.marketPrice,
        changePct: h.dailyChangePct,
        weightPct: h.weightPct,
        isHeld: true,
      });
    }

    for (const st of stocks) {
      if (list.length >= 12) break;
      if (seen.has(st.symbol)) continue;
      seen.add(st.symbol);
      list.push({
        symbol: st.symbol,
        name: st.name,
        close: st.close,
        changePct: st.changePct,
        weightPct: null,
        isHeld: false,
      });
    }

    return list;
  }, [attributionRows, stocks]);

  const xirrPct = useMemo(() => {
    if (!activePortfolio || !summary || summary.totalValue <= 0) return null;
    const cfs: Array<{ date: string; amount: number }> = [];
    for (const tx of activePortfolio.transactions) {
      if (tx.txType === 'DEPOSIT' || tx.txType === 'TRANSFER_IN') {
        const amt = tx.units > 0 ? tx.units * tx.price : tx.price;
        cfs.push({ date: tx.txDate, amount: -Math.abs(amt) });
      } else if (tx.txType === 'WITHDRAWAL' || tx.txType === 'TRANSFER_OUT') {
        const amt = tx.units > 0 ? tx.units * tx.price : tx.price;
        cfs.push({ date: tx.txDate, amount: Math.abs(amt) });
      }
    }
    if (cfs.length === 0) return null;
    cfs.push({ date: new Date().toISOString(), amount: summary.totalValue });
    return calculateXIRR(cfs);
  }, [activePortfolio, summary]);

  const alignedAnalysis = useMemo(
    () =>
      buildAlignedPortfolioAnalysis(
        ihsgBars,
        holdingPriceMap,
        summary?.holdings ?? [],
        period,
        customFrom,
        customTo
      ),
    [ihsgBars, holdingPriceMap, summary, period, customFrom, customTo]
  );

  const cashFlow = useMemo(
    () => analyzePortfolioCashFlowAndLiquidity(activePortfolio?.transactions ?? [], summary),
    [activePortfolio, summary]
  );

  const diagnostics = useMemo(
    () =>
      evaluatePortfolioHealthDiagnostics({
        holdings: summary?.holdings ?? [],
        cashFlow,
        risk: alignedAnalysis.risk,
        settings,
      }),
    [summary, cashFlow, alignedAnalysis.risk, settings]
  );

  const sectorAlloc = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of summary?.holdings ?? []) {
      if (h.marketValue && h.marketValue > 0) {
        map.set(h.sectorName, (map.get(h.sectorName) ?? 0) + h.marketValue);
      }
    }
    if (summary && summary.cashBalance > 0) {
      map.set('Kas RDN', summary.cashBalance);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [summary]);

  const primaryChartOption = useMemo(() => {
    const { series, monthlyReturns } = alignedAnalysis;
    const gridSplitColor = isDark ? '#2E3742' : '#E5E9EE';
    const axisLabelColor = isDark ? '#A9B4BE' : '#556B82';
    const textColor = isDark ? '#EAECEE' : '#1D2D3E';
    const tooltipBg = isDark ? '#1D232A' : '#FFFFFF';
    const tooltipBorder = isDark ? '#414E5D' : '#BCC6D0';
    const horizonBlue = isDark ? '#4DB1FF' : '#0070F2';
    const horizonPos = isDark ? '#36C987' : '#256F3A';
    const horizonNeg = isDark ? '#FF6B72' : '#AA0808';
    const horizonWarn = isDark ? '#F5B04D' : '#C35500';
    const tooltipBase = {
      trigger: 'axis' as const,
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      borderWidth: 1,
      textStyle: { color: textColor, fontSize: 11, fontFamily: 'Inter, sans-serif' },
    };

    if (chartMode === 'rolling') {
      return {
        tooltip: tooltipBase,
        legend: {
          data: ['Volatilitas 20H (% p.a.)', 'Beta 20H vs IHSG'],
          top: 0,
          textStyle: { color: axisLabelColor, fontSize: 11 },
        },
        grid: { left: 48, right: 48, top: 34, bottom: 28 },
        xAxis: {
          type: 'category',
          data: series.map((c) => c.date),
          axisLine: { lineStyle: { color: gridSplitColor } },
          axisLabel: { color: axisLabelColor, fontSize: 10 },
        },
        yAxis: [
          {
            type: 'value',
            name: 'Vol (%)',
            nameTextStyle: { color: axisLabelColor, fontSize: 10 },
            scale: true,
            axisLabel: { color: axisLabelColor, fontSize: 10 },
            splitLine: { lineStyle: { color: gridSplitColor, type: 'dashed' } },
          },
          {
            type: 'value',
            name: 'Beta',
            nameTextStyle: { color: axisLabelColor, fontSize: 10 },
            scale: true,
            axisLabel: { color: axisLabelColor, fontSize: 10 },
            splitLine: { show: false },
          },
        ],
        series: [
          {
            name: 'Volatilitas 20H (% p.a.)',
            type: 'line',
            yAxisIndex: 0,
            data: series.map((c) => c.rollingVol20dPct),
            showSymbol: false,
            smooth: true,
            lineStyle: { width: 2, color: horizonWarn },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: isDark ? 'rgba(245, 176, 77, 0.24)' : 'rgba(195, 85, 0, 0.16)' },
                  { offset: 1, color: 'rgba(245, 176, 77, 0.01)' },
                ],
              },
            },
          },
          {
            name: 'Beta 20H vs IHSG',
            type: 'line',
            yAxisIndex: 1,
            data: series.map((c) => c.rollingBeta20d),
            showSymbol: false,
            smooth: true,
            lineStyle: { width: 2, color: horizonBlue },
          },
        ],
      };
    }

    if (chartMode === 'drawdown') {
      return {
        tooltip: tooltipBase,
        grid: { left: 48, right: 20, top: 24, bottom: 28 },
        xAxis: {
          type: 'category',
          data: series.map((c) => c.date),
          axisLine: { lineStyle: { color: gridSplitColor } },
          axisLabel: { color: axisLabelColor, fontSize: 10 },
        },
        yAxis: {
          type: 'value',
          max: 0,
          axisLabel: { color: axisLabelColor, fontSize: 10, formatter: '{value}%' },
          splitLine: { lineStyle: { color: gridSplitColor, type: 'dashed' } },
        },
        series: [
          {
            name: 'Drawdown (%)',
            type: 'line',
            data: series.map((c) => c.drawdownPct),
            showSymbol: false,
            smooth: true,
            lineStyle: { width: 2, color: horizonNeg },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: isDark ? 'rgba(255, 107, 114, 0.04)' : 'rgba(170, 8, 8, 0.04)' },
                  { offset: 1, color: isDark ? 'rgba(255, 107, 114, 0.26)' : 'rgba(170, 8, 8, 0.20)' },
                ],
              },
            },
          },
        ],
      };
    }

    if (chartMode === 'monthly') {
      return {
        tooltip: tooltipBase,
        legend: {
          data: ['Portofolio (%)', 'IHSG (%)'],
          top: 0,
          textStyle: { color: axisLabelColor, fontSize: 11 },
        },
        grid: { left: 48, right: 20, top: 34, bottom: 28 },
        xAxis: {
          type: 'category',
          data: monthlyReturns.map((m) => m.month),
          axisLine: { lineStyle: { color: gridSplitColor } },
          axisLabel: { color: axisLabelColor, fontSize: 10 },
        },
        yAxis: {
          type: 'value',
          axisLabel: { color: axisLabelColor, fontSize: 10, formatter: '{value}%' },
          splitLine: { lineStyle: { color: gridSplitColor, type: 'dashed' } },
        },
        series: [
          {
            name: 'Portofolio (%)',
            type: 'bar',
            barMaxWidth: 20,
            data: monthlyReturns.map((m) => ({
              value: m.retPct,
              itemStyle: {
                color: m.retPct >= 0 ? horizonPos : horizonNeg,
                borderRadius: m.retPct >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
              },
            })),
          },
          {
            name: 'IHSG (%)',
            type: 'bar',
            barMaxWidth: 16,
            data: monthlyReturns.map((m) => ({
              value: m.benchRetPct,
              itemStyle: {
                color: isDark ? '#546475' : '#9EB0C2',
                borderRadius: m.benchRetPct >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
              },
            })),
          },
        ],
      };
    }

    return {
      tooltip: tooltipBase,
      legend: {
        data: ['Portofolio (Indeks 100)', 'IHSG (^JKSE)', 'Active Spread (%)'],
        top: 0,
        textStyle: { color: axisLabelColor, fontSize: 11 },
      },
      grid: { left: 48, right: 48, top: 34, bottom: 28 },
      xAxis: {
        type: 'category',
        data: series.map((c) => c.date),
        axisLine: { lineStyle: { color: gridSplitColor } },
        axisLabel: { color: axisLabelColor, fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          scale: true,
          axisLabel: { color: axisLabelColor, fontSize: 10 },
          splitLine: { lineStyle: { color: gridSplitColor, type: 'dashed' } },
        },
        {
          type: 'value',
          name: 'Spread',
          nameTextStyle: { color: axisLabelColor, fontSize: 10 },
          scale: true,
          axisLabel: { color: axisLabelColor, fontSize: 10, formatter: '{value}%' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Portofolio (Indeks 100)',
          type: 'line',
          yAxisIndex: 0,
          data: series.map((c) => c.portfolioIdx),
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 2.4, color: horizonBlue },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: isDark ? 'rgba(77, 177, 255, 0.24)' : 'rgba(0, 112, 242, 0.16)' },
                { offset: 1, color: isDark ? 'rgba(77, 177, 255, 0.01)' : 'rgba(0, 112, 242, 0.01)' },
              ],
            },
          },
        },
        {
          name: 'IHSG (^JKSE)',
          type: 'line',
          yAxisIndex: 0,
          data: series.map((c) => c.ihsgIdx),
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 1.6, type: 'dashed', color: horizonWarn },
        },
        {
          name: 'Active Spread (%)',
          type: 'bar',
          yAxisIndex: 1,
          data: series.map((c) => ({
            value: c.activeSpreadPct,
            itemStyle: {
              color:
                c.activeSpreadPct >= 0
                  ? isDark
                    ? 'rgba(54, 201, 135, 0.28)'
                    : 'rgba(37, 111, 58, 0.22)'
                  : isDark
                    ? 'rgba(255, 107, 114, 0.28)'
                    : 'rgba(170, 8, 8, 0.22)',
              borderRadius: [2, 2, 0, 0],
            },
          })),
        },
      ],
    };
  }, [alignedAnalysis, chartMode, isDark]);

  // SAP Fiori Horizon Qualitative Donut for Executive Bento Card
  const allocOption = useMemo(
    () => ({
      color: isDark
        ? ['#4DB1FF', '#36C987', '#F5B04D', '#4DC6D6', '#0070F2', '#7A8C9E', '#FF6B72']
        : ['#0070F2', '#256F3A', '#C35500', '#046C7A', '#1B90FF', '#556B82', '#AA0808'],
      tooltip: {
        trigger: 'item',
        backgroundColor: isDark ? '#1D232A' : '#FFFFFF',
        borderColor: isDark ? '#414E5D' : '#BCC6D0',
        borderWidth: 1,
        textStyle: { color: isDark ? '#EAECEE' : '#1D2D3E', fontSize: 11, fontFamily: 'Inter, sans-serif' },
        formatter: (p: { name?: string; value?: number; percent?: number }) =>
          `${p.name ?? ''} ${formatIDR(p.value)} (${(p.percent ?? 0).toFixed(1).replace('.', ',')}%)`,
      },
      legend: {
        bottom: 0,
        type: 'scroll',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { fontSize: 9.5, color: isDark ? '#A9B4BE' : '#556B82' },
      },
      series: [
        {
          type: 'pie',
          radius: ['54%', '78%'],
          center: ['50%', '41%'],
          label: { show: false },
          labelLine: { show: false },
          itemStyle: {
            borderRadius: 4,
            borderColor: isDark ? '#1D232A' : '#FFFFFF',
            borderWidth: 2,
          },
          data: sectorAlloc,
        },
      ],
    }),
    [sectorAlloc, isDark]
  );

  // SAP Fiori Horizon Blue Area Sparkline for Period Summary Tile
  const miniPerfOption = useMemo(() => {
    const pts = alignedAnalysis.series.slice(-45);
    const stroke = isDark ? '#4DB1FF' : '#0070F2';
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? '#1D232A' : '#FFFFFF',
        borderColor: isDark ? '#414E5D' : '#BCC6D0',
        borderWidth: 1,
        textStyle: { color: isDark ? '#EAECEE' : '#1D2D3E', fontSize: 10.5 },
      },
      grid: { left: 4, right: 4, top: 8, bottom: 4 },
      xAxis: { type: 'category', data: pts.map((p) => p.date), show: false },
      yAxis: { type: 'value', scale: true, show: false },
      series: [
        {
          name: 'Indeks Portofolio',
          type: 'line',
          smooth: true,
          showSymbol: false,
          data: pts.map((p) => p.portfolioIdx),
          lineStyle: { width: 2, color: stroke },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: isDark ? 'rgba(77, 177, 255, 0.34)' : 'rgba(0, 112, 242, 0.24)' },
                { offset: 1, color: 'rgba(0, 112, 242, 0.01)' },
              ],
            },
          },
        },
      ],
    };
  }, [alignedAnalysis.series, isDark]);

  // Filtered holdings for bottom ledger table
  const filteredHoldings = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return attributionRows.filter(
      (h) => !q || h.symbol.toLowerCase().includes(q) || h.assetName.toLowerCase().includes(q)
    );
  }, [attributionRows, ledgerQuery]);

  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      })
    : null;

  const usdIdrRate = overview?.usdIdr?.rate ?? null;
  const totalUsdApprox =
    usdIdrRate && usdIdrRate > 0 && summary ? summary.totalValue / usdIdrRate : null;
  const activeHoldingsCount = (summary?.holdings ?? []).filter((h) => h.units > 0).length;

  const periodStartIdx = alignedAnalysis.series[0]?.portfolioIdx ?? 100;
  const periodEndIdx = alignedAnalysis.series[alignedAnalysis.series.length - 1]?.portfolioIdx ?? 100;
  const periodPerfPct = periodStartIdx > 0 ? ((periodEndIdx - periodStartIdx) / periodStartIdx) * 100 : 0;

  return (
    <div className="wt-reference-dashboard space-y-3.5 sm:space-y-4">
      {/* OpenUI5 / SAP Fiori Dynamic Object Page Header */}
      <div className="ui5-dynamic-header px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3.5">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--wt-muted)]">
            <span className="font-semibold text-[var(--wt-blue)]">Ringkasan Portofolio</span>
            <span className="font-semibold text-[var(--wt-text)]">
              {activePortfolio?.name ?? `Portofolio ${workspaceUser.name}`}
            </span>
            <span className="font-medium text-[var(--wt-muted)]">
              Pemilik <strong className="text-[var(--wt-text)] font-medium">{workspaceUser.name}</strong>
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--wt-elevated)] border border-[var(--wt-border)] tabular-nums text-[10.5px]">
              {activeHoldingsCount} emiten ({activePortfolio?.costBasisMethod ?? 'AVG_COST'})
            </span>
            {totalUsdApprox !== null && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--wt-elevated)] border border-[var(--wt-border)] tabular-nums text-[10.5px]">
                Setara US$ {totalUsdApprox.toLocaleString('id-ID', { maximumFractionDigits: 0 })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1.5">
            <h1 className="font-heading text-[18px] sm:text-[20px] font-semibold tracking-tight text-[var(--wt-text)] sr-only">
              Portfolio Manager
            </h1>
            <div
              data-testid="hero-portfolio-balance"
              className="tabular-nums text-[26px] sm:text-[34px] font-bold tracking-tight text-[var(--wt-text)] leading-none"
            >
              {formatIDR(summary?.totalValue)}
            </div>
            <StatusTextBadge
              tone={(summary?.unrealizedPnl ?? 0) >= 0 ? 'positive' : 'negative'}
              label={`${formatIDR(summary?.unrealizedPnl, true)} (${formatPct(summary?.totalReturnPct)})`}
            />
            <span
              className={`tabular-nums text-[11.5px] font-medium inline-flex items-center gap-0.5 ${
                periodPerfPct >= 0 ? 'text-[var(--wt-positive)]' : 'text-[var(--wt-negative)]'
              }`}
            >
              {periodPerfPct >= 0 ? (
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {period} {formatPct(periodPerfPct)}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 shrink-0">
          <StatusTextBadge
            tone="positive"
            label={`BEI ${overview?.freshness.latestDate ?? '—'}${syncedTimeLabel ? ` ${syncedTimeLabel} WIB` : ''}`}
          />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => syncLiveMarket()}
              disabled={syncingLive}
              className="wt-btn-secondary"
              title="Sinkronkan harga live BEI"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{syncingLive ? 'Sync...' : 'Sync BEI'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomizerOpen((v) => !v)}
              aria-expanded={customizerOpen}
              className="wt-btn-secondary"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kustomisasi</span>
            </button>
            <button
              type="button"
              onClick={() => setTxModalOpen(true)}
              className="wt-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Transaksi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Data Freshness Warning if stale (SAP Fiori MessageStrip Warning) */}
      {overview?.freshness.isStale && (
        <div className="px-4 py-2.5 rounded-xl border border-[var(--wt-warning)]/45 bg-[var(--wt-warning)]/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--wt-text)]">
            <AlertTriangle className="w-4 h-4 text-[var(--wt-warning)] shrink-0" />
            <span>
              Data harga penutupan BEI terakhir tercatat pada{' '}
              <strong className="font-mono tabular-nums">{overview.freshness.latestDate}</strong> ({overview.freshness.daysOld} hari lalu).
            </span>
          </div>
          <Link
            to="/data-center"
            onClick={() => refreshMarket()}
            className="text-xs font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap"
          >
            Buka Pusat Sinkronisasi Data →
          </Link>
        </div>
      )}

      {/* Institutional Workspace Customizer Panel */}
      {customizerOpen && (
        <Panel className="p-3.5 space-y-3.5" testId="dashboard-customizer-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wt-border)] pb-2.5">
            <div>
              <div className="text-xs font-semibold text-[var(--wt-text)]">
                Kustomisasi Tata Letak &amp; Template Workspace
              </div>
              <div className="text-[11px] text-[var(--wt-muted)]">
                Pilih template peran institusional, atur urutan, lebar kolom, dan visibilitas panel (tersimpan per user).
              </div>
            </div>
            <button
              type="button"
              onClick={() => void resetUiPreferences()}
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore Default</span>
            </button>
          </div>

          {/* 6 Workspace Templates */}
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--wt-muted)] mb-1.5">
              Template Workspace
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {(Object.keys(DASHBOARD_PRESET_DEFINITIONS) as DashboardPresetId[]).map((presetId) => {
                const def = DASHBOARD_PRESET_DEFINITIONS[presetId];
                const isActive = uiPreferences.dashboard.activePreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    data-testid={`workspace-preset-${presetId}`}
                    onClick={() => void applyDashboardWorkspacePreset(presetId)}
                    className={`p-2 rounded-lg border text-left transition-colors ${
                      isActive
                        ? 'border-[var(--wt-blue-fill)] bg-[var(--wt-blue-soft)] text-[var(--wt-text)]'
                        : 'border-[var(--wt-border)] bg-[var(--wt-elevated)]/60 text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">{def.label}</div>
                    <div className="text-[10px] opacity-80 line-clamp-2 mt-0.5">{def.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Global Section Quick Switches */}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[var(--wt-muted)] border-t border-b border-[var(--wt-border)] py-2">
            {(
              [
                ['showPortfolioKpis', 'Strip KPI Portofolio'],
                ['showMarketOverview', 'Strip Pasar Topbar'],
                ['showWatchlist', 'Widget Watchlist'],
                ['showMarketBreadth', 'Widget Market Breadth'],
                ['showTopGainersLosers', 'Top Gainers / Losers'],
                ['showPortfolioAllocation', 'Alokasi & Kesehatan'],
                ['showRecentTransactions', 'Transaksi Terbaru'],
                ['showRiskSummary', 'Ringkasan Risiko'],
                ['showAiInsights', 'Insight AI & Brief'],
              ] as const
            ).map(([flag, label]) => (
              <label key={flag} className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[var(--wt-text)]">
                <input
                  type="checkbox"
                  checked={uiPreferences.dashboard[flag]}
                  onChange={(e) =>
                    void updateUiPreferences((prev) => ({
                      ...prev,
                      dashboard: { ...prev.dashboard, [flag]: e.target.checked },
                    }))
                  }
                  className="accent-[var(--wt-blue-fill)]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {/* Ordered Widget Grid Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {orderedWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]/40 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleWidgetVisible(w.id, !w.visible)}
                    aria-label={`${w.visible ? 'Sembunyikan' : 'Tampilkan'} ${w.label}`}
                    className={`p-1 rounded border ${
                      w.visible
                        ? 'border-[var(--wt-blue)]/45 bg-[var(--wt-blue-soft)] text-[var(--wt-blue)]'
                        : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
                    }`}
                  >
                    {w.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                  <div className="min-w-0">
                    <div className="font-medium text-[11.5px] text-[var(--wt-text)] truncate">{w.label}</div>
                    <div className="text-[10px] text-[var(--wt-muted)] truncate">{w.description}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <select
                    aria-label={`Lebar kolom ${w.label}`}
                    value={w.colSpan}
                    onChange={(e) => setWidgetColSpan(w.id, Number(e.target.value) as WidgetColSpan)}
                    className="wt-select !h-6 !px-1.5 text-[10.5px] font-mono"
                  >
                    <option value={4}>4 Col</option>
                    <option value={6}>6 Col</option>
                    <option value={8}>8 Col</option>
                    <option value={12}>12 Col</option>
                  </select>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidgetOrder(w.id, -1)}
                    aria-label={`Naikkan ${w.label}`}
                    className="p-1 rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)] disabled:opacity-35"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedWidgets.length - 1}
                    onClick={() => moveWidgetOrder(w.id, 1)}
                    aria-label={`Turunkan ${w.label}`}
                    className="p-1 rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)] disabled:opacity-35"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* OpenUI5 SAP Fiori Analytical KPI Tile Strip */}
      {uiPreferences.dashboard.showPortfolioKpis && (
        <MetricStrip
          testId="dashboard-kpi-strip"
          columns={6}
          items={[
            {
              label: 'Total Nilai',
              value: formatIDR(summary?.totalValue),
              subValue: `Modal ${formatCompactIDR(summary?.netExternalCashflow)}`,
            },
            {
              label: 'Ekuitas dan Kas RDN',
              value: formatIDR(summary?.equityValue),
              subValue: `Kas ${formatCompactIDR(summary?.cashBalance)} (${
                summary && summary.totalValue > 0
                  ? `${((summary.cashBalance / summary.totalValue) * 100).toFixed(1).replace('.', ',')}%`
                  : '—'
              })`,
            },
            {
              label: 'Unrealized P/L',
              value: formatIDR(summary?.unrealizedPnl, true),
              tone: (summary?.unrealizedPnl ?? 0) >= 0 ? 'positive' : 'negative',
              subValue:
                summary && summary.investedCostBasis > 0
                  ? formatPct((summary.unrealizedPnl / summary.investedCostBasis) * 100)
                  : '—',
            },
            {
              label: 'Dividen & Realized',
              value: formatIDR((summary?.dividendIncome ?? 0) + (summary?.realizedPnl ?? 0), true),
              tone: (summary?.dividendIncome ?? 0) + (summary?.realizedPnl ?? 0) >= 0 ? 'positive' : 'negative',
              subValue: `Dividen: ${formatCompactIDR(summary?.dividendIncome)}`,
            },
            {
              label: 'Sharpe / Beta IHSG',
              value: `${alignedAnalysis.risk.sharpeRatio?.toFixed(2) ?? '—'} / ${
                alignedAnalysis.risk.beta?.toFixed(2) ?? '—'
              }`,
              subValue: `Vol ${alignedAnalysis.risk.annualizedVolatilityPct.toFixed(1)}% · MaxDD ${formatPct(
                alignedAnalysis.risk.maxDrawdownPct,
                1
              )}`,
            },
            {
              label: 'Total Return / XIRR',
              value: formatPct(summary?.totalReturnPct),
              tone: (summary?.totalReturnPct ?? 0) >= 0 ? 'positive' : 'negative',
              subValue: `XIRR ${xirrPct !== null ? formatPct(xirrPct) : '—'} · CAGR ${
                alignedAnalysis.periodCagrPct !== null ? formatPct(alignedAnalysis.periodCagrPct) : '—'
              }`,
            },
          ]}
        />
      )}

      {/* OpenUI5 IconTabBar + Period Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--wt-border)]">
        <div
          className="ui5-tabbar !border-b-0 max-w-full overflow-x-auto wt-no-scrollbar"
          role="tablist"
          aria-label="Mode Analisis Dasbor"
        >
          {(
            [
              ['executive', 'Ringkasan Eksekutif'],
              ['factor', 'Analitik Faktor & Sektor'],
              ['quant', 'Risiko & Stress-Test'],
            ] as const
          ).map(([tabKey, tabLabel]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={workspaceTab === tabKey}
              onClick={() => setWorkspaceTab(tabKey)}
              className={`ui5-tab whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40 ${
                workspaceTab === tabKey ? 'ui5-tab-active' : ''
              }`}
            >
              {tabLabel}
            </button>
          ))}
        </div>

        {workspaceTab !== 'factor' && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full pb-2 sm:pb-1.5">
            <div
              className="flex items-center gap-1 overflow-x-auto wt-no-scrollbar max-w-full pb-0.5 sm:pb-0 sm:flex-wrap"
              role="group"
              aria-label="Filter Periode Kinerja"
            >
              {(['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'ALL', 'CUSTOM'] as DashboardPeriodKey[]).map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={period === p}
                    onClick={() => setPeriod(p)}
                    className={`h-6 px-2 text-[10px] sm:h-7 sm:px-2.5 sm:text-[11px] rounded-lg font-mono tabular-nums transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40 ${
                      period === p
                        ? 'bg-[var(--wt-blue-fill)] text-white font-semibold shadow-xs'
                        : 'bg-[var(--wt-surface)] border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)] hover:border-[var(--wt-border-strong)]'
                    }`}
                  >
                    {p}
                  </button>
                )
              )}
            </div>
            {period === 'CUSTOM' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  aria-label="Tanggal mulai kustom"
                  className="wt-input"
                />
                <span className="text-[var(--wt-muted)]">s/d</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  aria-label="Tanggal akhir kustom"
                  className="wt-input"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: EXECUTIVE OVERVIEW (OPENUI5 OVERVIEW PAGE + DYNAMIC 12-COL GRID) */}
      {workspaceTab === 'executive' && (
        <div className="space-y-4">
          {/* Interactive Institutional Learning Hub Launcher Card */}
          <Panel variant="bento" testId="dashboard-learning-bento" className="p-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--wt-blue-soft)] border border-[var(--wt-blue)]/25 flex items-center justify-center shrink-0">
                  <BookOpenCheck className="w-4 h-4 text-[var(--wt-blue)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h2 className="font-heading text-xs sm:text-[13px] font-semibold text-[var(--wt-text)]">
                      Modul Pembelajaran &amp; Kurikulum Institusional BEI
                    </h2>
                    <span className="text-[10.5px] font-mono text-[var(--wt-muted)]">
                      12 Modul A–H · 20 Topik Teori · Latihan Level 1–5 · Capstone Rp1 Miliar
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--wt-muted)] mt-0.5 leading-snug">
                    Pelajari formula XIRR, DCF/DDM, Faktor Kuantitatif, Euler Risk, hingga Backtest Python lengkap dengan studi kasus saham BEI.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Link to="/valuation" className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                  Lab DCF &amp; DDM
                </Link>
                <Link to="/quant-lab" className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                  Lab Kuantitatif
                </Link>
                <Link to="/risk" className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                  Risiko &amp; VaR
                </Link>
                <Link to="/learning" className="wt-btn-primary !h-7 !px-3 text-[11px]">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Buka Modul Pembelajaran</span>
                </Link>
              </div>
            </div>
          </Panel>

          {/* Interactive SAP Fiori Asset Ticker Strip */}
          {tickerStripItems.length > 0 && (
            <div
              aria-label="Strip Kartu Saham Interaktif"
              className="flex items-stretch gap-2 overflow-x-auto wt-no-scrollbar pb-0.5"
            >
              {tickerStripItems.map((item) => {
                const isSelected = item.symbol === resolvedInspectedSymbol;
                const isPos = item.changePct >= 0;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => {
                      setInspectedSymbol(item.symbol);
                      if (chartMode !== 'stock') setChartMode('stock');
                    }}
                    className={`min-w-[136px] max-w-[164px] shrink-0 text-left px-3 py-2 rounded-xl border transition-all duration-150 ${
                      isSelected
                        ? 'bg-[var(--wt-blue-soft)] border-[var(--wt-blue-fill)] shadow-xs'
                        : 'wt-bento-tile'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-xs font-bold text-[var(--wt-text)]">{item.symbol}</span>
                      <span
                        className={`font-mono tabular-nums text-[10.5px] font-semibold ${
                          isPos ? 'text-[var(--wt-positive)]' : 'text-[var(--wt-negative)]'
                        }`}
                      >
                        {formatPct(item.changePct)}
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--wt-muted)] truncate mt-0.5">{item.name}</div>
                    <div className="flex items-center justify-between gap-1 mt-1 font-mono tabular-nums text-[11px]">
                      <span className="font-semibold text-[var(--wt-text)]">{formatIDR(item.close)}</span>
                      {item.weightPct !== null && (
                        <span className="text-[10px] text-[var(--wt-muted)]">{item.weightPct.toFixed(1)}%</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* OpenUI5 Overview Page Executive Analytical Visualization Deck (3 ECharts Cards) */}
          <FioriExecutiveAnalyticsDeck
            attributionRows={attributionRows}
            stocks={stocks}
            sectorAlloc={sectorAlloc}
            totalValue={summary?.totalValue ?? 0}
            cashBalance={summary?.cashBalance ?? 0}
            isDark={isDark}
            onSelectSymbol={(sym) => {
              setInspectedSymbol(sym);
              setChartMode('stock');
            }}
          />

          {/* Customizable 12-Column Dashboard Grid */}
          <div className="grid grid-cols-12 gap-3 sm:gap-3.5 items-stretch">
            {orderedWidgets.map((widget: DashboardWidgetConfig) => {
              if (!widget.visible) return null;
              if (widget.id === 'watchlistWidget' && !uiPreferences.dashboard.showWatchlist) return null;
              if (widget.id === 'marketBreadth' && !uiPreferences.dashboard.showMarketBreadth) return null;
              if (widget.id === 'allocation' && !uiPreferences.dashboard.showPortfolioAllocation) return null;
              if (widget.id === 'recentTransactions' && !uiPreferences.dashboard.showRecentTransactions) return null;
              if (widget.id === 'riskSummary' && !uiPreferences.dashboard.showRiskSummary) return null;
              if (
                (widget.id === 'marketIntelligenceSummary' || widget.id === 'dailyBrief') &&
                !uiPreferences.dashboard.showAiInsights
              ) {
                return null;
              }

              const spanClass =
                widget.colSpan === 12
                  ? 'col-span-12'
                  : widget.colSpan === 8
                    ? 'col-span-12 xl:col-span-8'
                    : widget.colSpan === 6
                      ? 'col-span-12 lg:col-span-6'
                      : 'col-span-12 lg:col-span-4';

              if (widget.id === 'macroStrip') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <InstitutionalMacroStrip />
                  </div>
                );
              }

              if (widget.id === 'marketIntelligenceSummary') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <MarketIntelligenceSummary
                      onSelectSymbol={(sym) => {
                        setInspectedSymbol(sym);
                        setChartMode('stock');
                      }}
                    />
                  </div>
                );
              }

              if (widget.id === 'executiveIntelligence') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <ExecutiveIntelligencePanel
                      portfolio={activePortfolio}
                      risk={alignedAnalysis.risk}
                      periodCagrPct={alignedAnalysis.periodCagrPct}
                      latestDate={overview?.freshness.latestDate ?? null}
                      isStaleData={Boolean(overview?.freshness.isStale)}
                    />
                  </div>
                );
              }

              if (widget.id === 'primaryAnalytics') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 h-full">
                      <Panel className="lg:col-span-2 overflow-hidden flex flex-col">
                        <SectionHeader
                          title={
                            chartMode === 'stock'
                              ? `Grafik Harga ${inspectedStock?.symbol ?? resolvedInspectedSymbol} — ${inspectedStock?.name ?? ''}`
                              : chartMode === 'rolling'
                                ? 'Sensitivitas Pasar & Volatilitas (20H Rolling)'
                                : chartMode === 'drawdown'
                                  ? 'Jejak Penurunan Maksimal (Drawdown)'
                                  : chartMode === 'monthly'
                                    ? 'Return Bulanan: Portofolio vs IHSG'
                                    : 'Kurva Ekuitas Portofolio vs IHSG'
                          }
                          meta={[`Periode ${period}`, `${alignedAnalysis.series.length} Hari Bursa`]}
                          actions={
                            <SegmentedControl
                              value={chartMode}
                              onChange={setChartMode}
                              ariaLabel="Mode Grafik Kinerja"
                              options={[
                                { value: 'equity', label: 'Ekuitas' },
                                { value: 'stock', label: `Saham (${resolvedInspectedSymbol})` },
                                { value: 'rolling', label: 'Risiko' },
                                { value: 'drawdown', label: 'Drawdown' },
                                { value: 'monthly', label: 'Bulanan' },
                              ]}
                            />
                          }
                        />

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[var(--wt-border)] border-b border-[var(--wt-border)]">
                          <div className="px-3 py-1.5 bg-[var(--wt-panel)] min-w-0">
                            <div className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--wt-muted)]">
                              {chartMode === 'stock' ? 'Emiten' : 'Portofolio'}
                            </div>
                            <div className="font-mono text-xs sm:text-sm font-bold text-[var(--wt-text)] truncate mt-0.5">
                              {chartMode === 'stock' ? resolvedInspectedSymbol : activePortfolio?.name ?? 'Utama'}
                            </div>
                          </div>
                          <div className="px-3 py-1.5 bg-[var(--wt-panel)] min-w-0">
                            <div className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--wt-muted)]">
                              {chartMode === 'stock' ? 'Harga Penutupan' : 'Nilai Portofolio'}
                            </div>
                            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[var(--wt-text)] mt-0.5">
                              {chartMode === 'stock'
                                ? formatIDR(inspectedStock?.close)
                                : formatCompactIDR(summary?.totalValue)}
                            </div>
                          </div>
                          <div className="px-3 py-1.5 bg-[var(--wt-panel)] min-w-0">
                            <div className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--wt-muted)]">
                              {chartMode === 'stock' ? 'Perubahan 1H' : `${period} Return`}
                            </div>
                            <div
                              className={`font-mono tabular-nums text-xs sm:text-sm font-bold mt-0.5 ${
                                (chartMode === 'stock' ? inspectedStock?.changePct ?? 0 : periodPerfPct) >= 0
                                  ? 'text-[var(--wt-positive)]'
                                  : 'text-[var(--wt-negative)]'
                              }`}
                            >
                              {chartMode === 'stock'
                                ? formatPct(inspectedStock?.changePct)
                                : formatPct(periodPerfPct)}
                            </div>
                          </div>
                          <div className="px-3 py-1.5 bg-[var(--wt-panel)] min-w-0">
                            <div className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--wt-muted)]">
                              {chartMode === 'stock' ? 'RSI (14) / PER' : 'Sharpe / Max DD'}
                            </div>
                            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[var(--wt-text)] mt-0.5">
                              {chartMode === 'stock'
                                ? `${inspectedStock?.technicals.rsi14?.toFixed(1) ?? '—'} · ${
                                    inspectedStock?.ratios?.per?.toFixed(1) ?? '—'
                                  }x`
                                : `${alignedAnalysis.risk.sharpeRatio?.toFixed(2) ?? '—'} · ${formatPct(
                                    alignedAnalysis.risk.maxDrawdownPct,
                                    1
                                  )}`}
                            </div>
                          </div>
                        </div>

                        <div className="p-2.5 flex-1">
                          {chartMode === 'stock' ? (
                            inspectedBars.length > 0 ? (
                              <LightweightPriceChart
                                bars={inspectedBars}
                                chartType="candlestick"
                                allowModeToggle
                                height={290}
                                mobileHeight={225}
                                defaultRange="6M"
                                exportFilename={`${resolvedInspectedSymbol}_chart`}
                                testId="dashboard-stock-candlestick-chart"
                              />
                            ) : (
                              <EmptyState
                                title="Memuat Data Candlestick"
                                description={`Mengambil data historis harga untuk ${resolvedInspectedSymbol}.`}
                              />
                            )
                          ) : alignedAnalysis.series.length > 1 ? (
                            <EChartBox
                              option={primaryChartOption}
                              height={295}
                              mobileHeight={225}
                              allowSvgExport
                              exportFilename="wealthrio_portfolio_equity"
                              onExportCsv={() =>
                                exportChartDatasetCSV(
                                  'wealthrio_portfolio_equity',
                                  ['Tanggal', 'Portofolio_Idx', 'IHSG_Idx', 'Spread_%', 'Drawdown_%'],
                                  alignedAnalysis.series.map((s) => [
                                    s.date,
                                    s.portfolioIdx.toFixed(2),
                                    s.ihsgIdx.toFixed(2),
                                    s.activeSpreadPct.toFixed(2),
                                    s.drawdownPct.toFixed(2),
                                  ])
                                )
                              }
                              testId="dashboard-primary-chart"
                            />
                          ) : (
                            <EmptyState
                              title="Data Kurva Belum Tersedia"
                              description="Tambahkan kepemilikan saham atau muat ulang data historis BEI untuk menampilkan analisis kinerja."
                            />
                          )}
                        </div>
                      </Panel>

                      <Panel className="flex flex-col justify-between overflow-hidden" testId="dashboard-stock-inspector">
                        <div>
                          <div className="px-3.5 py-2.5 border-b border-[var(--wt-border)] flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-[var(--wt-blue)]">
                                  {inspectedStock?.symbol ?? resolvedInspectedSymbol}
                                </span>
                                <span className="text-[10.5px] text-[var(--wt-muted)] truncate">
                                  {inspectedStock?.sectorName ?? 'BEI'}
                                </span>
                              </div>
                              <h3 className="font-heading text-xs font-semibold text-[var(--wt-text)] truncate mt-0.5">
                                {inspectedStock?.name ?? 'Pilih emiten pada strip di atas'}
                              </h3>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono tabular-nums text-sm font-bold text-[var(--wt-text)]">
                                {formatIDR(inspectedStock?.close)}
                              </div>
                              <div
                                className={`font-mono tabular-nums text-[11px] font-semibold ${
                                  (inspectedStock?.changePct ?? 0) >= 0
                                    ? 'text-[var(--wt-positive)]'
                                    : 'text-[var(--wt-negative)]'
                                }`}
                              >
                                {formatPct(inspectedStock?.changePct)}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-px bg-[var(--wt-border)] border-b border-[var(--wt-border)]">
                            {[
                              { k: 'Market Cap', v: formatCompactIDR(inspectedStock?.marketCap) },
                              {
                                k: 'PER / PBV',
                                v: `${inspectedStock?.ratios?.per?.toFixed(1) ?? '—'}x / ${
                                  inspectedStock?.ratios?.pbv?.toFixed(2) ?? '—'
                                }x`,
                              },
                              {
                                k: 'ROE / Margin',
                                v: `${inspectedStock?.ratios?.roePct?.toFixed(1) ?? '—'}% / ${
                                  inspectedStock?.ratios?.netMarginPct?.toFixed(1) ?? '—'
                                }%`,
                              },
                              {
                                k: 'Div Yield / DER',
                                v: `${inspectedStock?.ratios?.dividendYieldPct?.toFixed(2) ?? '—'}% / ${
                                  inspectedStock?.ratios?.der?.toFixed(2) ?? '—'
                                }x`,
                              },
                              {
                                k: 'Posisi Anda',
                                v: inspectedHolding
                                  ? `${inspectedHolding.lots.toLocaleString('id-ID')} lot`
                                  : 'Belum Dimiliki',
                              },
                              {
                                k: 'Nilai Posisi',
                                v: inspectedHolding ? formatCompactIDR(inspectedHolding.marketValue) : 'Rp 0',
                              },
                            ].map((cell) => (
                              <div key={cell.k} className="px-3 py-2 bg-[var(--wt-panel)]">
                                <div className="text-[10px] text-[var(--wt-muted)]">{cell.k}</div>
                                <div className="font-mono tabular-nums text-xs font-semibold text-[var(--wt-text)] mt-0.5 truncate">
                                  {cell.v}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="px-3.5 py-2.5 border-b border-[var(--wt-border)]">
                            <RangeTrackBar
                              low={inspectedStock?.low52w}
                              high={inspectedStock?.high52w}
                              current={inspectedStock?.close}
                            />
                          </div>
                        </div>

                        <div className="p-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--wt-elevated)]/60">
                          <button
                            type="button"
                            onClick={() => setTxModalOpen(true)}
                            className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Transaksi</span>
                          </button>
                          <div className="flex items-center gap-3 text-[11px] font-medium">
                            <Link
                              to={`/technical?symbol=${resolvedInspectedSymbol}`}
                              className="text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
                            >
                              Teknikal →
                            </Link>
                            <Link
                              to={`/stocks/${resolvedInspectedSymbol}`}
                              className="text-[var(--wt-blue)] hover:underline"
                            >
                              Riset Penuh →
                            </Link>
                          </div>
                        </div>
                      </Panel>
                    </div>
                  </div>
                );
              }

              if (widget.id === 'allocation') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <div className="grid grid-cols-1 gap-3 h-full">
                      <Panel variant="bento" className="p-3 flex flex-col justify-between">
                        <div className="flex items-center justify-between mb-1">
                          <div>
                            <h2 className="font-heading text-xs font-semibold text-[var(--wt-text)]">
                              Alokasi Sektor &amp; Kas RDN
                            </h2>
                            <div className="text-[10px] text-[var(--wt-muted)]">
                              {sectorAlloc.length} segmen aset aktif
                            </div>
                          </div>
                          <Link to="/portfolio" className="text-[10.5px] font-medium text-[var(--wt-blue)] hover:underline">
                            X-Ray →
                          </Link>
                        </div>
                        {sectorAlloc.length > 0 ? (
                          <EChartBox
                            option={allocOption}
                            height={150}
                            mobileHeight={140}
                            allowFullscreen={false}
                            testId="dashboard-allocation-chart"
                          />
                        ) : (
                          <div className="h-[140px] flex items-center justify-center text-[11px] text-[var(--wt-muted)]">
                            Belum ada posisi saham aktif
                          </div>
                        )}
                      </Panel>

                      <div className="grid grid-cols-2 gap-3">
                        <Panel variant="bento" className="p-3 flex flex-col justify-between">
                          <div className="flex items-center justify-between mb-1">
                            <h2 className="font-heading text-[11.5px] font-semibold text-[var(--wt-text)]">
                              Kesehatan
                            </h2>
                            <Link to="/portfolio" className="text-[10px] font-medium text-[var(--wt-blue)] hover:underline">
                              Audit →
                            </Link>
                          </div>
                          <ArcScoreGauge
                            score={diagnostics.overallScore}
                            label={diagnostics.overallLabel}
                            subLabel={`Kas ${cashFlow.cashRatioPct !== null ? `${cashFlow.cashRatioPct.toFixed(1)}%` : '—'}`}
                          />
                        </Panel>

                        <Panel variant="bento" className="p-3 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <h2 className="font-heading text-[11.5px] font-semibold text-[var(--wt-text)]">
                                Periode ({period})
                              </h2>
                              <div className="font-mono tabular-nums text-sm font-bold text-[var(--wt-text)] mt-0.5">
                                {formatCompactIDR(summary?.totalValue)}
                              </div>
                            </div>
                            <span
                              className={`font-mono tabular-nums text-[11px] font-semibold ${
                                periodPerfPct >= 0
                                  ? 'text-[var(--wt-positive)]'
                                  : 'text-[var(--wt-negative)]'
                              }`}
                            >
                              {formatPct(periodPerfPct)}
                            </span>
                          </div>
                          {alignedAnalysis.series.length > 1 ? (
                            <EChartBox
                              option={miniPerfOption}
                              height={76}
                              mobileHeight={72}
                              allowFullscreen={false}
                            />
                          ) : (
                            <div className="h-[72px] flex items-center justify-center text-[10.5px] text-[var(--wt-muted)]">
                              Menunggu data
                            </div>
                          )}
                        </Panel>
                      </div>
                    </div>
                  </div>
                );
              }

              if (widget.id === 'watchlistWidget') {
                const wlItems = watchlists.flatMap((wl) =>
                  wl.items.map((item) => ({ ...item, watchlistName: wl.name }))
                );
                if (wlItems.length === 0 && !uiPreferences.interface.showEmptyWidgets) return null;
                return (
                  <div key={widget.id} className={spanClass}>
                    <Panel className="h-full flex flex-col" testId="dashboard-watchlist-widget">
                      <SectionHeader
                        title="Pantauan Watchlist"
                        meta={[`${wlItems.length} emiten dipantau`]}
                        actions={
                          <Link to="/watchlists" className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline">
                            Kelola →
                          </Link>
                        }
                      />
                      {wlItems.length === 0 ? (
                        <EmptyState
                          title="Watchlist Masih Kosong"
                          description="Tambahkan emiten target beli ke watchlist untuk memantau selisih harga dan alert otomatis."
                          actionLabel="Buka Watchlist"
                          onAction={() => {}}
                        />
                      ) : (
                        <div className="divide-y divide-[var(--wt-border)]">
                          {wlItems.slice(0, 6).map((item) => {
                            const st = stocks.find((s) => s.symbol === item.symbol);
                            const gapPct =
                              st && item.targetBuyPrice && item.targetBuyPrice > 0
                                ? ((st.close - item.targetBuyPrice) / item.targetBuyPrice) * 100
                                : null;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setInspectedSymbol(item.symbol);
                                  setChartMode('stock');
                                }}
                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--wt-elevated)]/60 transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-[var(--wt-blue)]">
                                      {item.symbol}
                                    </span>
                                    <span className="text-[10.5px] text-[var(--wt-muted)] truncate">
                                      {st?.name ?? item.watchlistName}
                                    </span>
                                  </div>
                                  {item.targetBuyPrice ? (
                                    <div className="text-[10px] font-mono tabular-nums text-[var(--wt-muted)]">
                                      Target Beli {formatIDR(item.targetBuyPrice)}
                                      {gapPct !== null ? ` (${formatPct(gapPct, 1)})` : ''}
                                    </div>
                                  ) : null}
                                </div>
                                <div className="text-right font-mono tabular-nums shrink-0">
                                  <div className="text-xs font-semibold text-[var(--wt-text)]">
                                    {formatIDR(st?.close)}
                                  </div>
                                  <div
                                    className={`text-[10.5px] font-semibold ${
                                      (st?.changePct ?? 0) >= 0
                                        ? 'text-[var(--wt-positive)]'
                                        : 'text-[var(--wt-negative)]'
                                    }`}
                                  >
                                    {formatPct(st?.changePct)}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </Panel>
                  </div>
                );
              }

              if (widget.id === 'marketBreadth') {
                const adv = stocks.filter((s) => s.changePct > 0).length;
                const dec = stocks.filter((s) => s.changePct < 0).length;
                const unch = Math.max(0, stocks.length - adv - dec);
                const totalS = Math.max(1, stocks.length);
                return (
                  <div key={widget.id} className={spanClass}>
                    <Panel className="h-full flex flex-col" testId="dashboard-market-breadth-widget">
                      <SectionHeader
                        title="Market Breadth &amp; Top Movers BEI"
                        meta={[`${overview?.freshness.latestDate ?? '—'}`, `A/D ${adv}/${dec}`]}
                        actions={
                          <Link to="/markets" className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline">
                            Pasar →
                          </Link>
                        }
                      />
                      <div className="p-3 space-y-3">
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                            <span className="text-[var(--wt-positive)]">Naik: {adv}</span>
                            <span className="text-[var(--wt-muted)]">Stagnan: {unch}</span>
                            <span className="text-[var(--wt-negative)]">Turun: {dec}</span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden flex bg-[var(--wt-elevated)]">
                            <div style={{ width: `${(adv / totalS) * 100}%` }} className="bg-[var(--wt-positive)]" />
                            <div style={{ width: `${(unch / totalS) * 100}%` }} className="bg-[var(--wt-muted)]/60" />
                            <div style={{ width: `${(dec / totalS) * 100}%` }} className="bg-[var(--wt-negative)]" />
                          </div>
                        </div>

                        {uiPreferences.dashboard.showTopGainersLosers && (
                          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[var(--wt-border)] text-[11px] font-mono tabular-nums">
                            <div className="space-y-1.5">
                              <div className="text-[10px] font-sans font-semibold uppercase tracking-[0.05em] text-[var(--wt-positive)]">
                                Top Gainers
                              </div>
                              {(overview?.topGainers ?? []).slice(0, 4).map((g) => (
                                <Link
                                  key={g.symbol}
                                  to={`/stocks/${g.symbol}`}
                                  className="flex items-center justify-between hover:text-[var(--wt-blue)]"
                                >
                                  <span className="font-semibold text-[var(--wt-text)]">{g.symbol}</span>
                                  <span className="text-[var(--wt-positive)]">{formatPct(g.changePct)}</span>
                                </Link>
                              ))}
                            </div>
                            <div className="space-y-1.5 border-l border-[var(--wt-border)] pl-3">
                              <div className="text-[10px] font-sans font-semibold uppercase tracking-[0.05em] text-[var(--wt-negative)]">
                                Top Losers
                              </div>
                              {(overview?.topLosers ?? []).slice(0, 4).map((l) => (
                                <Link
                                  key={l.symbol}
                                  to={`/stocks/${l.symbol}`}
                                  className="flex items-center justify-between hover:text-[var(--wt-blue)]"
                                >
                                  <span className="font-semibold text-[var(--wt-text)]">{l.symbol}</span>
                                  <span className="text-[var(--wt-negative)]">{formatPct(l.changePct)}</span>
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </Panel>
                  </div>
                );
              }

              if (widget.id === 'recentTransactions') {
                const recentTxs = [...(activePortfolio?.transactions ?? [])]
                  .sort((a, b) => new Date(b.txDate).getTime() - new Date(a.txDate).getTime())
                  .slice(0, 6);
                if (recentTxs.length === 0 && !uiPreferences.interface.showEmptyWidgets) return null;
                return (
                  <div key={widget.id} className={spanClass}>
                    <Panel className="h-full flex flex-col" testId="dashboard-recent-transactions-widget">
                      <SectionHeader
                        title="Transaksi Terbaru"
                        meta={[activePortfolio?.name ?? 'Portofolio']}
                        actions={
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setTxModalOpen(true)}
                              className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline"
                            >
                              + Catat
                            </button>
                            <Link to="/transactions" className="text-[11px] font-medium text-[var(--wt-muted)] hover:text-[var(--wt-text)]">
                              Semua →
                            </Link>
                          </div>
                        }
                      />
                      {recentTxs.length === 0 ? (
                        <EmptyState
                          title="Belum Ada Transaksi"
                          description="Catat transaksi BUY, SELL, dividen, atau deposit RDN untuk memulai buku besar portofolio."
                          actionLabel="Catat Transaksi"
                          onAction={() => setTxModalOpen(true)}
                        />
                      ) : (
                        <div className="divide-y divide-[var(--wt-border)]">
                          {recentTxs.map((tx) => {
                            const gross = tx.units > 0 ? tx.units * tx.price : tx.price;
                            const isBuyOrOut = tx.txType === 'BUY' || tx.txType === 'WITHDRAWAL';
                            return (
                              <div key={tx.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`font-mono text-[10.5px] font-bold ${
                                        tx.txType === 'BUY'
                                          ? 'text-[#2563EB] dark:text-[#60A5FA]'
                                          : tx.txType === 'SELL'
                                            ? 'text-[var(--wt-negative)]'
                                            : tx.txType === 'DIVIDEND'
                                              ? 'text-[var(--wt-positive)]'
                                              : 'text-[var(--wt-muted)]'
                                      }`}
                                    >
                                      {tx.txType}
                                    </span>
                                    <span className="font-mono font-semibold text-[var(--wt-text)]">
                                      {tx.symbol ?? 'RDN'}
                                    </span>
                                  </div>
                                  <div className="text-[10.5px] font-mono tabular-nums text-[var(--wt-muted)]">
                                    {tx.txDate.slice(0, 10)}
                                    {tx.units > 0 ? ` · ${(tx.units / 100).toLocaleString('id-ID')} lot @ ${formatIDR(tx.price)}` : ''}
                                  </div>
                                </div>
                                <div
                                  className={`font-mono tabular-nums font-semibold shrink-0 ${
                                    isBuyOrOut ? 'text-[var(--wt-text)]' : 'text-[var(--wt-positive)]'
                                  }`}
                                >
                                  {formatIDR(gross)}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </Panel>
                  </div>
                );
              }

              if (widget.id === 'riskSummary') {
                const holdings = summary?.holdings ?? [];
                const topHolding = [...holdings].sort((a, b) => (b.weightPct ?? 0) - (a.weightPct ?? 0))[0];
                const sectorWeights = new Map<string, number>();
                for (const h of holdings) {
                  sectorWeights.set(h.sectorName, (sectorWeights.get(h.sectorName) ?? 0) + (h.weightPct ?? 0));
                }
                const topSector = Array.from(sectorWeights.entries()).sort((a, b) => b[1] - a[1])[0];
                const absDd = Math.abs(alignedAnalysis.risk.maxDrawdownPct);
                const maxDdLimit = settings.riskMaxDrawdownPct;
                const topHoldWeight = topHolding?.weightPct ?? 0;
                const topSectorWeight = topSector?.[1] ?? 0;
                return (
                  <div key={widget.id} className={spanClass}>
                    <Panel className="h-full flex flex-col" testId="dashboard-risk-summary-widget">
                      <SectionHeader
                        title="Ringkasan Risiko &amp; Konsentrasi"
                        meta={[
                          `Vol ${alignedAnalysis.risk.annualizedVolatilityPct.toFixed(1)}%`,
                          `Sharpe ${alignedAnalysis.risk.sharpeRatio?.toFixed(2) ?? '—'}`,
                        ]}
                        actions={
                          <Link to="/risk" className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline">
                            Analitik Risiko →
                          </Link>
                        }
                      />
                      <div className="p-3 space-y-2.5 text-xs">
                        {[
                          {
                            label: 'Max Drawdown Historis',
                            val: absDd,
                            limit: maxDdLimit,
                            unit: '%',
                            detail: `Batas ${maxDdLimit.toFixed(0)}%`,
                          },
                          {
                            label: `Konsentrasi Saham (${topHolding?.symbol ?? '—'})`,
                            val: topHoldWeight,
                            limit: settings.riskMaxSingleStockPct,
                            unit: '%',
                            detail: `Batas ${settings.riskMaxSingleStockPct.toFixed(0)}%`,
                          },
                          {
                            label: `Konsentrasi Sektor (${topSector?.[0] ?? '—'})`,
                            val: topSectorWeight,
                            limit: settings.riskMaxSectorPct,
                            unit: '%',
                            detail: `Batas ${settings.riskMaxSectorPct.toFixed(0)}%`,
                          },
                        ].map((row) => {
                          const breached = row.val > row.limit;
                          const ratio = row.limit > 0 ? Math.min(100, (row.val / row.limit) * 100) : 0;
                          return (
                            <div key={row.label} className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-[var(--wt-text)] truncate">{row.label}</span>
                                <span
                                  className={`font-mono tabular-nums text-[11px] font-semibold ${
                                    breached
                                      ? 'text-[var(--wt-negative)]'
                                      : 'text-[var(--wt-positive)]'
                                  }`}
                                >
                                  {row.val.toFixed(1)}
                                  {row.unit} · {breached ? 'Melewati Batas' : row.detail}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[var(--wt-elevated)] overflow-hidden">
                                <div
                                  style={{ width: `${ratio}%` }}
                                  className={breached ? 'h-full bg-[var(--wt-negative)]' : 'h-full bg-[var(--wt-blue-fill)]'}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Panel>
                  </div>
                );
              }

              if (widget.id === 'dailyBrief') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <DailyIntelligenceBrief />
                  </div>
                );
              }

              if (widget.id === 'economicCalendar') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <EconomicCalendar
                      selectedSector={selectedSector}
                      onSelectSector={setSelectedSector}
                      heatmapRef={heatmapRef}
                    />
                  </div>
                );
              }

              if (widget.id === 'marketHeatmap') {
                return (
                  <div key={widget.id} ref={heatmapRef} className={spanClass}>
                    <MarketHeatmap
                      stocks={stocks}
                      loading={marketLoading}
                      sectorFilter={selectedSector}
                      onSectorFilterChange={setSelectedSector}
                    />
                  </div>
                );
              }

              if (widget.id === 'contributors') {
                return (
                  <div key={widget.id} className={spanClass}>
                    <Panel className="overflow-hidden">
                      <div className="px-3 sm:px-4 py-2.5 border-b border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <SegmentedControl
                            value={bottomTab}
                            onChange={setBottomTab}
                            ariaLabel="Tampilan Tabel Bawah"
                            options={[
                              { value: 'holdings', label: `Posisi Portofolio (${attributionRows.length})` },
                              { value: 'movers', label: 'Penggerak Pasar BEI' },
                            ]}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          {bottomTab === 'holdings' && (
                            <>
                              <div className="relative">
                                <Search className="w-3 h-3 text-[var(--wt-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="text"
                                  value={ledgerQuery}
                                  onChange={(e) => setLedgerQuery(e.target.value)}
                                  placeholder="Filter emiten..."
                                  aria-label="Filter posisi portofolio"
                                  className="wt-input !h-7 pl-6 pr-2 w-32 sm:w-44 text-[11px]"
                                />
                              </div>
                              <AdaptiveColumnToggle
                                showAllColumns={showAllLedgerCols}
                                onToggle={() => setShowAllLedgerCols((v) => !v)}
                              />
                            </>
                          )}
                          <Link
                            to={bottomTab === 'holdings' ? '/holdings' : '/markets'}
                            className="text-xs font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap"
                          >
                            Lihat Semua →
                          </Link>
                        </div>
                      </div>

                      {bottomTab === 'holdings' ? (
                        filteredHoldings.length === 0 ? (
                          <EmptyState
                            title="Tidak Ada Posisi Ditemukan"
                            description="Catat transaksi BUY saham BEI untuk melacak kinerja tiap emiten dan rentang harga 52 minggu."
                            actionLabel="Catat Transaksi"
                            onAction={() => setTxModalOpen(true)}
                          />
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-[11px] sm:text-xs">
                              <thead>
                                <tr className="wt-table-head">
                                  <th className="text-left px-3 sm:px-4 py-2 font-medium wt-sticky-col">Emiten</th>
                                  <th className={`text-right px-3 py-2 font-medium whitespace-nowrap ${showAllLedgerCols ? '' : 'hidden md:table-cell'}`}>
                                    Harga
                                  </th>
                                  <th className="text-right px-2 sm:px-3 py-2 font-medium whitespace-nowrap">1H (%)</th>
                                  <th className="text-right px-2 sm:px-3 py-2 font-medium whitespace-nowrap">Nilai Pasar</th>
                                  <th className="text-right px-2 sm:px-3 py-2 font-medium whitespace-nowrap">Unrealized P/L</th>
                                  <th className={`text-left px-3 py-2 font-medium whitespace-nowrap ${showAllLedgerCols ? '' : 'hidden lg:table-cell'}`}>
                                    52W Range
                                  </th>
                                  <th className="text-right px-3 sm:px-4 py-2 font-medium whitespace-nowrap">Bobot</th>
                                </tr>
                              </thead>
                              <tbody>
                                {filteredHoldings.slice(0, 8).map((h) => {
                                  const st = stocks.find((s) => s.symbol === h.symbol);
                                  return (
                                    <tr
                                      key={h.symbol}
                                      onClick={() => setInspectedSymbol(h.symbol)}
                                      className="wt-table-row cursor-pointer"
                                    >
                                      <td className="px-3 sm:px-4 py-2 sm:py-2.5 wt-sticky-col">
                                        <Link
                                          to={`/stocks/${h.symbol}`}
                                          onClick={(e) => e.stopPropagation()}
                                          className="font-mono font-semibold text-[var(--wt-blue)] hover:underline"
                                        >
                                          {h.symbol}
                                        </Link>
                                        <div className="text-[10px] sm:text-[11px] text-[var(--wt-muted)] truncate max-w-[100px] sm:max-w-[160px]">
                                          {h.assetName}
                                        </div>
                                      </td>
                                      <td className={`px-3 py-2 sm:py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${showAllLedgerCols ? '' : 'hidden md:table-cell'}`}>
                                        {formatIDR(st?.close ?? h.marketPrice)}
                                      </td>
                                      <td
                                        className={`px-2 sm:px-3 py-2 sm:py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                          h.dailyChangePct >= 0
                                            ? 'text-[var(--wt-positive)]'
                                            : 'text-[var(--wt-negative)]'
                                        }`}
                                      >
                                        {formatPct(h.dailyChangePct)}
                                      </td>
                                      <td className="px-2 sm:px-3 py-2 sm:py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                                        {formatIDR(h.marketValue)}
                                      </td>
                                      <td
                                        className={`px-2 sm:px-3 py-2 sm:py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                          h.unrealizedPnl >= 0
                                            ? 'text-[var(--wt-positive)]'
                                            : 'text-[var(--wt-negative)]'
                                        }`}
                                      >
                                        <div>{formatIDR(h.unrealizedPnl, true)}</div>
                                        <div className="text-[10px]">{formatPct(h.unrealizedPnlPct)}</div>
                                      </td>
                                      <td className={`px-3 py-2 sm:py-2.5 ${showAllLedgerCols ? '' : 'hidden lg:table-cell'}`}>
                                        <RangeTrackBar
                                          compact
                                          low={st?.low52w}
                                          high={st?.high52w}
                                          current={st?.close ?? h.marketPrice}
                                        />
                                      </td>
                                      <td className="px-3 sm:px-4 py-2 sm:py-2.5 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                                        {h.weightPct.toFixed(1)}%
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--wt-border)]">
                          {[
                            { title: 'Top Gainers', rows: overview?.topGainers ?? [], tone: 'pos' },
                            { title: 'Top Losers', rows: overview?.topLosers ?? [], tone: 'neg' },
                            { title: 'Most Active (Nilai)', rows: overview?.mostActive ?? [], tone: 'neutral' },
                          ].map((col) => (
                            <div key={col.title} className="p-3.5 space-y-2">
                              <div
                                className={`text-xs font-semibold ${
                                  col.tone === 'pos'
                                    ? 'text-[var(--wt-positive)]'
                                    : col.tone === 'neg'
                                      ? 'text-[var(--wt-negative)]'
                                      : 'text-[var(--wt-blue)]'
                                }`}
                              >
                                {col.title}
                              </div>
                              {col.rows.slice(0, 5).map((r) => (
                                <Link
                                  key={r.symbol}
                                  to={`/stocks/${r.symbol}`}
                                  className="flex items-center justify-between text-xs py-1 rounded hover:bg-[var(--wt-elevated)] px-1.5 -mx-1.5 transition-colors"
                                >
                                  <span className="font-mono font-semibold">{r.symbol}</span>
                                  <span className="font-mono tabular-nums">{formatIDR(r.close)}</span>
                                  <span
                                    className={`font-mono tabular-nums ${
                                      r.changePct >= 0
                                        ? 'text-[var(--wt-positive)]'
                                        : 'text-[var(--wt-negative)]'
                                    }`}
                                  >
                                    {formatPct(r.changePct)}
                                  </span>
                                </Link>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </Panel>
                  </div>
                );
              }

              return null;
            })}
          </div>
        </div>
      )}

      {/* TAB 2: CROSS-SECTIONAL FACTOR & SECTOR INTELLIGENCE */}
      {workspaceTab === 'factor' && (
        <div className="space-y-4">
          <InteractiveFactorMatrix
            stocks={stocks}
            selectedSector={selectedSector}
            onSelectSector={setSelectedSector}
          />
          <MarketHeatmap
            stocks={stocks}
            loading={marketLoading}
            sectorFilter={selectedSector}
            onSectorFilterChange={setSelectedSector}
          />
        </div>
      )}

      {/* TAB 3: PORTFOLIO QUANT RISK, ATTRIBUTION & STRESS-TEST */}
      {workspaceTab === 'quant' && (
        <PortfolioQuantDesk
          analysis={alignedAnalysis}
          attribution={attributionRows}
          cashBalance={summary?.cashBalance ?? 0}
          portfolio={activePortfolio}
          stocks={stocks}
          holdingPriceMap={holdingPriceMap}
          sectorsData={sectorsData}
          period={period}
        />
      )}

      <TransactionModal open={txModalOpen} onClose={() => setTxModalOpen(false)} />
    </div>
  );
}
