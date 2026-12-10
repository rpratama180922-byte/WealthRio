import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
  ColorType,
  type IChartApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import { Download, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import type { ExecutionRecordV2, PairedTradeV2 } from '../../context/QuantLabContext.tsx';
import { exportToCSV } from '../../lib/exporters.ts';
import { getAdaptiveChartHeight, useIsMobileViewport } from '../../lib/responsiveTerminal.ts';

export interface QuantChartBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  [key: string]: string | number | null | undefined;
}

export interface SubPaneSpec {
  id: 'RSI' | 'MACD' | 'STOCHASTIC' | 'ATR' | 'DRAWDOWN';
  label: string;
}

export function QuantMultiPaneChart({
  symbol,
  bars,
  chartMode = 'candlestick',
  showVolume = true,
  activeOverlays = ['sma20', 'ema20'],
  activeSubPanes = [],
  executions = [],
  pairedTrades = [],
  highlightedTrade = null,
  drawdownSeries = [],
  height = 460,
  onSelectTrade,
  exportFilename,
  testId,
}: {
  symbol: string;
  bars: QuantChartBar[];
  chartMode?: 'candlestick' | 'ohlc' | 'line' | 'area';
  showVolume?: boolean;
  activeOverlays?: string[];
  activeSubPanes?: Array<SubPaneSpec['id']>;
  executions?: ExecutionRecordV2[];
  pairedTrades?: PairedTradeV2[];
  highlightedTrade?: PairedTradeV2 | null;
  drawdownSeries?: Array<{ date: string; drawdownPct: number }>;
  height?: number;
  onSelectTrade?: (trade: PairedTradeV2) => void;
  exportFilename?: string;
  testId?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const { theme } = useTerminal();
  const isMobile = useIsMobileViewport(768);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveredBar, setHoveredBar] = useState<QuantChartBar | null>(null);

  const effectiveHeight = useMemo(() => {
    const extraPaneHeight = activeSubPanes.length * (isMobile ? 85 : 105);
    const base = isFullscreen
      ? Math.max(420, typeof window !== 'undefined' ? window.innerHeight - 120 : 620)
      : getAdaptiveChartHeight(height + extraPaneHeight, isMobile);
    return base;
  }, [height, activeSubPanes.length, isMobile, isFullscreen]);

  const symbolExecutions = useMemo(
    () => executions.filter((e) => e.symbol === symbol),
    [executions, symbol]
  );

  const symbolTrades = useMemo(
    () => pairedTrades.filter((t) => t.symbol === symbol),
    [pairedTrades, symbol]
  );

  useEffect(() => {
    if (!containerRef.current || bars.length === 0) return;
    const isDark = theme === 'dark';

    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: effectiveHeight,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#0F1623' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: isMobile ? 10 : 11,
        panes: {
          separatorColor: isDark ? '#273449' : '#CBD5E1',
          separatorHoverColor: isDark ? '#0070F2' : '#3B82F6',
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: isDark ? '#1E293B' : '#EEF2F6' },
        horzLines: { color: isDark ? '#1E293B' : '#EEF2F6' },
      },
      rightPriceScale: {
        borderColor: isDark ? '#273449' : '#E2E7F0',
        autoScale: true,
      },
      timeScale: {
        borderColor: isDark ? '#273449' : '#E2E7F0',
        timeVisible: true,
      },
      crosshair: { mode: 0 },
    });
    chartRef.current = chart;

    // Pane 0: Main Price Series
    let mainSeries;
    if (chartMode === 'candlestick') {
      mainSeries = chart.addSeries(
        CandlestickSeries,
        {
          upColor: '#16A34A',
          downColor: '#EF4444',
          borderVisible: false,
          wickUpColor: '#16A34A',
          wickDownColor: '#EF4444',
        },
        0
      );
      mainSeries.setData(
        bars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (chartMode === 'ohlc') {
      mainSeries = chart.addSeries(
        BarSeries,
        {
          upColor: '#16A34A',
          downColor: '#EF4444',
        },
        0
      );
      mainSeries.setData(
        bars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (chartMode === 'area') {
      mainSeries = chart.addSeries(
        AreaSeries,
        {
          lineColor: '#3B82F6',
          topColor: isDark ? 'rgba(59,130,246,0.28)' : 'rgba(37,99,235,0.22)',
          bottomColor: 'rgba(59,130,246,0.01)',
          lineWidth: 2,
        },
        0
      );
      mainSeries.setData(bars.map((b) => ({ time: b.date as Time, value: b.close })));
    } else {
      mainSeries = chart.addSeries(
        LineSeries,
        {
          color: '#3B82F6',
          lineWidth: 2,
        },
        0
      );
      mainSeries.setData(bars.map((b) => ({ time: b.date as Time, value: b.close })));
    }

    // Volume Overlay on Pane 0
    if (showVolume && bars.some((b) => (b.volume ?? 0) > 0)) {
      const vol = chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceScaleId: '',
        },
        0
      );
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      vol.setData(
        bars.map((b) => ({
          time: b.date as Time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? 'rgba(22, 163, 74, 0.32)' : 'rgba(239, 68, 68, 0.32)',
        }))
      );
    }

    // Overlays on Pane 0
    const addLineOverlay = (field: string, color: string, title: string, style: 0 | 1 | 2 = 0) => {
      const pts = bars
        .map((b) => {
          const val = b[field];
          return typeof val === 'number' && Number.isFinite(val)
            ? { time: b.date as Time, value: val }
            : null;
        })
        .filter((x): x is { time: Time; value: number } => x !== null);
      if (pts.length === 0) return;
      const s = chart.addSeries(
        LineSeries,
        { color, lineWidth: 1, lineStyle: style, title, priceLineVisible: false, lastValueVisible: false },
        0
      );
      s.setData(pts);
    };

    const overlayColors: Record<string, { color: string; label: string; style?: 0 | 1 | 2 }> = {
      sma20: { color: '#22D3EE', label: 'SMA 20' },
      ema20: { color: '#F59E0B', label: 'EMA 20' },
      sma50: { color: '#A78BFA', label: 'SMA 50' },
      vwap: { color: '#EC4899', label: 'VWAP' },
      kalman: { color: '#38BDF8', label: 'Kalman Trend' },
      supertrend: { color: '#10B981', label: 'Supertrend' },
      psar: { color: '#F97316', label: 'PSAR', style: 2 },
      bbUpper: { color: 'rgba(148,163,184,0.65)', label: 'BB Upper', style: 1 },
      bbLower: { color: 'rgba(148,163,184,0.65)', label: 'BB Lower', style: 1 },
      donchianUpper: { color: 'rgba(56,189,248,0.65)', label: 'Donchian Hi', style: 1 },
      donchianLower: { color: 'rgba(56,189,248,0.65)', label: 'Donchian Lo', style: 1 },
      ichimokuSenkouA: { color: 'rgba(34,197,94,0.65)', label: 'Span A' },
      ichimokuSenkouB: { color: 'rgba(239,68,68,0.65)', label: 'Span B' },
    };

    for (const key of activeOverlays) {
      if (key === 'bollinger') {
        addLineOverlay('bbUpper', 'rgba(148,163,184,0.65)', 'BB Up', 1);
        addLineOverlay('bbMiddle', 'rgba(148,163,184,0.45)', 'BB Mid', 2);
        addLineOverlay('bbLower', 'rgba(148,163,184,0.65)', 'BB Lo', 1);
      } else if (key === 'keltner') {
        addLineOverlay('keltnerUpper', 'rgba(168,85,247,0.75)', 'KC Up', 1);
        addLineOverlay('keltnerMiddle', 'rgba(168,85,247,0.55)', 'KC Mid', 2);
        addLineOverlay('keltnerLower', 'rgba(168,85,247,0.75)', 'KC Lo', 1);
      } else if (key === 'donchian') {
        addLineOverlay('donchianUpper', 'rgba(56,189,248,0.7)', 'DC Hi', 1);
        addLineOverlay('donchianLower', 'rgba(56,189,248,0.7)', 'DC Lo', 1);
      } else if (key === 'ichimoku') {
        addLineOverlay('ichimokuTenkan', '#3B82F6', 'Tenkan');
        addLineOverlay('ichimokuKijun', '#EF4444', 'Kijun');
        addLineOverlay('ichimokuSenkouA', 'rgba(34,197,94,0.65)', 'Senkou A', 1);
        addLineOverlay('ichimokuSenkouB', 'rgba(239,68,68,0.65)', 'Senkou B', 1);
      } else {
        // Also support dynamic field keys like indicator_SMA_value or exact match
        const meta = overlayColors[key];
        if (meta) {
          addLineOverlay(key, meta.color, meta.label, meta.style ?? 0);
        } else {
          addLineOverlay(key, '#60A5FA', key);
        }
      }
    }

    // Trade Entry / Exit Markers on Main Price Series using v5 createSeriesMarkers
    const barDatesSet = new Set(bars.map((b) => b.date));
    const markerList: Array<SeriesMarker<Time>> = [];

    if (symbolExecutions.length > 0) {
      for (const ex of symbolExecutions) {
        if (!barDatesSet.has(ex.date)) continue;
        const isBuy = ex.side === 'BUY';
        markerList.push({
          time: ex.date as Time,
          position: isBuy ? 'belowBar' : 'aboveBar',
          color: isBuy ? '#16A34A' : '#EF4444',
          shape: isBuy ? 'arrowUp' : 'arrowDown',
          text: `${isBuy ? 'B' : 'S'} @${Math.round(ex.price).toLocaleString('id-ID')}`,
        });
      }
    } else if (symbolTrades.length > 0) {
      for (const t of symbolTrades) {
        if (barDatesSet.has(t.entryDate)) {
          markerList.push({
            time: t.entryDate as Time,
            position: 'belowBar',
            color: '#16A34A',
            shape: 'arrowUp',
            text: `ENTRY ${t.tradeId}`,
          });
        }
        if (barDatesSet.has(t.exitDate)) {
          markerList.push({
            time: t.exitDate as Time,
            position: 'aboveBar',
            color: t.netPnl >= 0 ? '#22C55E' : '#EF4444',
            shape: 'arrowDown',
            text: `EXIT ${t.netPnl >= 0 ? '+' : ''}${t.returnPct.toFixed(1)}%`,
          });
        }
      }
    }

    markerList.sort((a, b) => String(a.time).localeCompare(String(b.time)));
    if (markerList.length > 0) {
      createSeriesMarkers(mainSeries, markerList);
    }

    // Highlighted Trade Entry / Exit Price Lines
    if (highlightedTrade && highlightedTrade.symbol === symbol) {
      mainSeries.createPriceLine({
        price: highlightedTrade.entryPrice,
        color: '#16A34A',
        lineWidth: 2,
        lineStyle: 2,
        axisLabelVisible: true,
        title: `Entry ${highlightedTrade.tradeId}`,
      });
      mainSeries.createPriceLine({
        price: highlightedTrade.exitPrice,
        color: highlightedTrade.netPnl >= 0 ? '#22C55E' : '#EF4444',
        lineWidth: 2,
        lineStyle: 2,
        axisLabelVisible: true,
        title: `Exit (${highlightedTrade.exitReason})`,
      });
    }

    // Sub-Panes (Pane 1..N)
    let nextPaneIndex = 1;
    for (const sp of activeSubPanes) {
      if (sp === 'RSI') {
        const pts = bars
          .map((b) => (typeof b.rsi === 'number' ? { time: b.date as Time, value: b.rsi } : null))
          .filter((x): x is { time: Time; value: number } => x !== null);
        if (pts.length > 0) {
          const s = chart.addSeries(LineSeries, { color: '#A78BFA', lineWidth: 2, title: 'RSI(14)' }, nextPaneIndex);
          s.setData(pts);
          s.createPriceLine({ price: 70, color: 'rgba(239,68,68,0.5)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '70' });
          s.createPriceLine({ price: 30, color: 'rgba(22,163,74,0.5)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '30' });
          nextPaneIndex++;
        }
      } else if (sp === 'MACD') {
        const macdPts = bars
          .map((b) => (typeof b.macd === 'number' ? { time: b.date as Time, value: b.macd } : null))
          .filter((x): x is { time: Time; value: number } => x !== null);
        const sigPts = bars
          .map((b) => (typeof b.macdSignal === 'number' ? { time: b.date as Time, value: b.macdSignal } : null))
          .filter((x): x is { time: Time; value: number } => x !== null);
        const histPts = bars
          .map((b) =>
            typeof b.macdHist === 'number'
              ? {
                  time: b.date as Time,
                  value: b.macdHist,
                  color: b.macdHist >= 0 ? 'rgba(22,163,74,0.5)' : 'rgba(239,68,68,0.5)',
                }
              : null
          )
          .filter((x): x is { time: Time; value: number; color: string } => x !== null);
        if (macdPts.length > 0) {
          if (histPts.length > 0) {
            const hs = chart.addSeries(HistogramSeries, { title: 'Hist' }, nextPaneIndex);
            hs.setData(histPts);
          }
          const ms = chart.addSeries(LineSeries, { color: '#3B82F6', lineWidth: 2, title: 'MACD' }, nextPaneIndex);
          ms.setData(macdPts);
          if (sigPts.length > 0) {
            const ss = chart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1, title: 'Signal' }, nextPaneIndex);
            ss.setData(sigPts);
          }
          nextPaneIndex++;
        }
      } else if (sp === 'STOCHASTIC') {
        const kPts = bars
          .map((b) => (typeof b.stochK === 'number' ? { time: b.date as Time, value: b.stochK } : null))
          .filter((x): x is { time: Time; value: number } => x !== null);
        const dPts = bars
          .map((b) => (typeof b.stochD === 'number' ? { time: b.date as Time, value: b.stochD } : null))
          .filter((x): x is { time: Time; value: number } => x !== null);
        if (kPts.length > 0) {
          const ks = chart.addSeries(LineSeries, { color: '#22D3EE', lineWidth: 2, title: '%K' }, nextPaneIndex);
          ks.setData(kPts);
          if (dPts.length > 0) {
            const ds = chart.addSeries(LineSeries, { color: '#F97316', lineWidth: 1, title: '%D' }, nextPaneIndex);
            ds.setData(dPts);
          }
          nextPaneIndex++;
        }
      } else if (sp === 'ATR') {
        const atrPts = bars
          .map((b) => (typeof b.atr === 'number' ? { time: b.date as Time, value: b.atr } : null))
          .filter((x): x is { time: Time; value: number } => x !== null);
        if (atrPts.length > 0) {
          const as = chart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 2, title: 'ATR(14)' }, nextPaneIndex);
          as.setData(atrPts);
          nextPaneIndex++;
        }
      } else if (sp === 'DRAWDOWN' && drawdownSeries.length > 0) {
        const ddPts = drawdownSeries.map((d) => ({ time: d.date as Time, value: d.drawdownPct }));
        const ds = chart.addSeries(
          AreaSeries,
          {
            lineColor: '#EF4444',
            topColor: 'rgba(239,68,68,0.03)',
            bottomColor: 'rgba(239,68,68,0.32)',
            lineWidth: 2,
            title: 'Drawdown %',
          },
          nextPaneIndex
        );
        ds.setData(ddPts);
        nextPaneIndex++;
      }
    }

    chart.timeScale().fitContent();

    const barMap = new Map(bars.map((b) => [b.date, b]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredBar(null);
        return;
      }
      const key = typeof param.time === 'string' ? param.time : '';
      setHoveredBar(barMap.get(key) ?? null);
    });

    if (onSelectTrade && symbolTrades.length > 0) {
      chart.subscribeClick((param) => {
        if (!param.time) return;
        const clickDate = typeof param.time === 'string' ? param.time : '';
        const match = symbolTrades.find((t) => t.entryDate === clickDate || t.exitDate === clickDate);
        if (match) onSelectTrade(match);
      });
    }

    const obs = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    obs.observe(containerRef.current);

    return () => {
      obs.disconnect();
      chartRef.current = null;
      chart.remove();
    };
  }, [
    bars,
    chartMode,
    showVolume,
    activeOverlays,
    activeSubPanes,
    symbolExecutions,
    symbolTrades,
    highlightedTrade,
    drawdownSeries,
    effectiveHeight,
    theme,
    isMobile,
    symbol,
    onSelectTrade,
  ]);

  const activeBar = hoveredBar ?? bars[bars.length - 1] ?? null;

  const handleExportPng = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const canvas = chart.takeScreenshot();
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `${exportFilename ?? `QuantChart_${symbol}`}_${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
    } catch {
      // ignore screenshot restriction
    }
  };

  const handleExportCsv = () => {
    exportToCSV(
      `${exportFilename ?? `QuantData_${symbol}`}_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Open', 'High', 'Low', 'Close', 'Volume'],
      bars.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume ?? 0])
    );
  };

  const body = (
    <div className="space-y-2 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[var(--wt-muted)]">
          <span className="font-semibold text-[var(--wt-text)]">{symbol}</span>
          {activeBar && (
            <>
              <span>{activeBar.date}</span>
              <span>O:{activeBar.open.toLocaleString('id-ID')}</span>
              <span>H:{activeBar.high.toLocaleString('id-ID')}</span>
              <span>L:{activeBar.low.toLocaleString('id-ID')}</span>
              <span className="text-[var(--wt-text)] font-semibold">
                C:{activeBar.close.toLocaleString('id-ID')}
              </span>
              {typeof activeBar.rsi === 'number' && (
                <span className="text-[#A78BFA]">RSI:{activeBar.rsi.toFixed(1)}</span>
              )}
              {typeof activeBar.supertrend === 'number' && (
                <span className="text-[#10B981]">ST:{activeBar.supertrend.toLocaleString('id-ID')}</span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-6 px-2 rounded border border-[var(--wt-border)] font-mono text-[10px] text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            title="Ekspor PNG"
            aria-label="Ekspor chart ke PNG"
            className="h-6 w-6 flex items-center justify-center rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
          >
            <Download className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => chartRef.current?.timeScale().fitContent()}
            title="Reset Zoom"
            aria-label="Reset zoom chart"
            className="h-6 px-2 rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)] inline-flex items-center gap-1 text-[10px]"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            className="h-6 w-6 flex items-center justify-center rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
          >
            {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        data-testid={testId}
        className="w-full rounded border border-[var(--wt-border)] overflow-hidden"
        style={{ height: `${effectiveHeight}px` }}
      />
    </div>
  );

  if (isFullscreen) {
    return (
      <div
        className="fixed inset-0 z-50 bg-[var(--wt-bg)] p-3 sm:p-5 flex flex-col wt-safe-top wt-safe-bottom"
        role="dialog"
        aria-modal="true"
        aria-label={`Multi-Pane Chart ${symbol}`}
      >
        <div className="flex-1 min-h-0">{body}</div>
      </div>
    );
  }

  return body;
}
