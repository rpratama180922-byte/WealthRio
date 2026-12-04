import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  Panel,
  SectionHeader,
  PageHeader,
  SegmentedControl,
  LightweightPriceChart,
  EChartBox,
  TableSkeleton,
  type LWBar,
} from '../components/ui/TerminalPrimitives.tsx';
import { NominalInput } from '../components/ui/NominalInput.tsx';
import {
  computeSMA,
  computeEMA,
  computeRSI,
  computeMACD,
  computeBollingerBands,
  computeATR,
  computeStochastic,
  computeOBV,
  computeFibonacciLevels,
  formatIDR,
  type OHLCVBar,
} from '../lib/finance.ts';

function resampleBars(bars: OHLCVBar[], timeframe: 'DAILY' | 'WEEKLY' | 'MONTHLY'): OHLCVBar[] {
  if (timeframe === 'DAILY' || bars.length === 0) return bars;
  const groups = new Map<string, OHLCVBar[]>();
  for (const b of bars) {
    let key = b.date;
    if (timeframe === 'MONTHLY') key = b.date.slice(0, 7);
    else {
      const d = new Date(`${b.date}T00:00:00Z`);
      const day = d.getUTCDay();
      const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
      const mon = new Date(d);
      mon.setUTCDate(diff);
      key = mon.toISOString().slice(0, 10);
    }
    const arr = groups.get(key) ?? [];
    arr.push(b);
    groups.set(key, arr);
  }
  return Array.from(groups.values()).map((grp) => ({
    date: grp[grp.length - 1].date,
    open: grp[0].open,
    high: Math.max(...grp.map((x) => x.high)),
    low: Math.min(...grp.map((x) => x.low)),
    close: grp[grp.length - 1].close,
    volume: grp.reduce((s, x) => s + x.volume, 0),
  }));
}

export function TechnicalPage() {
  const [searchParams] = useSearchParams();
  const { stocks, notify, uiPreferences, updateUiPreferences } = useTerminal();

  const [symbol, setSymbol] = useState((searchParams.get('symbol') || 'BBCA').toUpperCase());
  const [compareSymbol, setCompareSymbol] = useState<string>('');
  const [compareBars, setCompareBars] = useState<Array<{ date: string; close: number }>>([]);
  const [chartType, setChartType] = useState<'candlestick' | 'ohlc' | 'line' | 'area'>('candlestick');
  const [timeframe, setTimeframe] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(true);
  const [showSma200, setShowSma200] = useState(false);
  const [showBb, setShowBb] = useState(false);
  const [showFib, setShowFib] = useState(false);
  const [subIndicator, setSubIndicator] = useState<'RSI' | 'MACD' | 'STOCH' | 'ATR' | 'OBV'>('RSI');
  const [supportInput, setSupportInput] = useState('');
  const [resistanceInput, setResistanceInput] = useState('');
  const [presetName, setPresetName] = useState('');
  const [syncedHoverDate, setSyncedHoverDate] = useState<string | null>(null);
  const [rawBars, setRawBars] = useState<OHLCVBar[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchJson<{ prices?: OHLCVBar[] }>(`/api/market/stocks/${encodeURIComponent(symbol)}`)
      .then((d) => {
        if (d.prices) setRawBars(d.prices);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [symbol]);

  useEffect(() => {
    if (!compareSymbol) {
      setCompareBars([]);
      return;
    }
    const url =
      compareSymbol === '^JKSE'
        ? '/api/market/indices/%5EJKSE/history'
        : `/api/market/stocks/${encodeURIComponent(compareSymbol)}`;
    fetchJson<{ bars?: Array<{ date: string; close: number }>; prices?: Array<{ date: string; close: number }> }>(url)
      .then((d) => {
        setCompareBars(d.bars ?? d.prices ?? []);
      })
      .catch(() => setCompareBars([]));
  }, [compareSymbol]);

  useEffect(() => {
    if (!uiPreferences.charts.syncCrosshair || typeof window === 'undefined') return;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ syncGroupId: string; date: string | null }>).detail;
      if (detail && detail.syncGroupId === 'technical-workspace') {
        setSyncedHoverDate(detail.date);
      }
    };
    window.addEventListener('wt:chart-crosshair', handler as EventListener);
    return () => window.removeEventListener('wt:chart-crosshair', handler as EventListener);
  }, [uiPreferences.charts.syncCrosshair]);

  const applySavedPreset = (presetId: string) => {
    const preset = uiPreferences.charts.savedPresets.find((p) => p.id === presetId);
    if (!preset) return;
    setChartType(preset.chartType);
    setShowSma20(preset.indicators.includes('SMA20'));
    setShowSma50(preset.indicators.includes('SMA50'));
    setShowSma200(preset.indicators.includes('SMA200'));
    setShowBb(preset.indicators.includes('BB'));
    if (preset.indicators.includes('MACD')) setSubIndicator('MACD');
    else if (preset.indicators.includes('RSI')) setSubIndicator('RSI');
    notify('info', `Preset "${preset.name}" diterapkan.`);
  };

  const handleSavePreset = () => {
    const cleanName = presetName.trim() || `${symbol} ${timeframe} Setup`;
    const indicators = [
      showSma20 ? 'SMA20' : null,
      showSma50 ? 'SMA50' : null,
      showSma200 ? 'SMA200' : null,
      showBb ? 'BB' : null,
      subIndicator,
    ].filter((x): x is string => x !== null);
    void updateUiPreferences((prev) => ({
      ...prev,
      charts: {
        ...prev.charts,
        savedPresets: [
          {
            id: `preset-${Date.now()}`,
            name: cleanName,
            indicators,
            chartType,
            showVwap: false,
            showVolume: prev.charts.showVolume,
          },
          ...prev.charts.savedPresets,
        ].slice(0, 10),
      },
    }));
    setPresetName('');
    notify('success', `Preset indikator "${cleanName}" disimpan ke preferensi user.`);
  };

  const bars = useMemo(() => resampleBars(rawBars, timeframe), [rawBars, timeframe]);
  const closes = useMemo(() => bars.map((b) => b.close), [bars]);

  const sma20 = useMemo(() => computeSMA(closes, 20), [closes]);
  const sma50 = useMemo(() => computeSMA(closes, 50), [closes]);
  const sma200 = useMemo(() => computeSMA(closes, 200), [closes]);
  const ema20 = useMemo(() => computeEMA(closes, 20), [closes]);
  const bb = useMemo(() => computeBollingerBands(closes, 20, 2), [closes]);
  const rsi14 = useMemo(() => computeRSI(closes, 14), [closes]);
  const macd = useMemo(() => computeMACD(closes, 12, 26, 9), [closes]);
  const stoch = useMemo(() => computeStochastic(bars, 14, 3), [bars]);
  const atr14 = useMemo(() => computeATR(bars, 14), [bars]);
  const obv = useMemo(() => computeOBV(bars), [bars]);

  const fibLevels = useMemo(() => {
    if (!showFib || bars.length === 0) return [];
    const recent = bars.slice(-120);
    const hi = Math.max(...recent.map((b) => b.high));
    const lo = Math.min(...recent.map((b) => b.low));
    return computeFibonacciLevels(hi, lo);
  }, [showFib, bars]);

  const horizontalLines = useMemo(() => {
    const lines: Array<{ price: number; label: string; color: string }> = [];
    const sup = Number(supportInput);
    const res = Number(resistanceInput);
    if (Number.isFinite(sup) && sup > 0) lines.push({ price: sup, label: 'Support', color: '#1FD195' });
    if (Number.isFinite(res) && res > 0) lines.push({ price: res, label: 'Resistance', color: '#F05A66' });
    if (showFib) {
      for (const fl of fibLevels) {
        lines.push({ price: Math.round(fl.price), label: `Fib ${fl.level}`, color: '#E5A93B' });
      }
    }
    return lines;
  }, [supportInput, resistanceInput, showFib, fibLevels]);

  const overlays = useMemo(
    () => ({
      sma20: showSma20 ? sma20 : undefined,
      sma50: showSma50 ? sma50 : undefined,
      sma200: showSma200 ? sma200 : undefined,
      bbUpper: showBb ? bb.upper : undefined,
      bbLower: showBb ? bb.lower : undefined,
    }),
    [showSma20, showSma50, showSma200, showBb, sma20, sma50, sma200, bb]
  );

  const subOption = useMemo(() => {
    const dates = bars.map((b) => b.date);
    if (subIndicator === 'RSI') {
      return {
        tooltip: { trigger: 'axis' },
        grid: { left: 45, right: 20, top: 20, bottom: 25 },
        xAxis: { type: 'category', data: dates },
        yAxis: { type: 'value', min: 0, max: 100 },
        series: [{ name: 'RSI (14)', type: 'line', data: rsi14, showSymbol: false, lineStyle: { color: '#22D3EE' } }],
      };
    }
    if (subIndicator === 'MACD') {
      return {
        tooltip: { trigger: 'axis' },
        legend: { data: ['MACD', 'Signal', 'Histogram'], top: 0 },
        grid: { left: 45, right: 20, top: 28, bottom: 25 },
        xAxis: { type: 'category', data: dates },
        yAxis: { type: 'value' },
        series: [
          { name: 'MACD', type: 'line', data: macd.macd, showSymbol: false, lineStyle: { color: '#6C7CFF' } },
          { name: 'Signal', type: 'line', data: macd.signal, showSymbol: false, lineStyle: { color: '#E5A93B' } },
          { name: 'Histogram', type: 'bar', data: macd.histogram, itemStyle: { color: '#1FD195' } },
        ],
      };
    }
    if (subIndicator === 'STOCH') {
      return {
        tooltip: { trigger: 'axis' },
        legend: { data: ['%K', '%D'], top: 0 },
        grid: { left: 45, right: 20, top: 28, bottom: 25 },
        xAxis: { type: 'category', data: dates },
        yAxis: { type: 'value', min: 0, max: 100 },
        series: [
          { name: '%K', type: 'line', data: stoch.k, showSymbol: false, lineStyle: { color: '#6C7CFF' } },
          { name: '%D', type: 'line', data: stoch.d, showSymbol: false, lineStyle: { color: '#F05A66' } },
        ],
      };
    }
    if (subIndicator === 'ATR') {
      return {
        tooltip: { trigger: 'axis' },
        grid: { left: 45, right: 20, top: 20, bottom: 25 },
        xAxis: { type: 'category', data: dates },
        yAxis: { type: 'value' },
        series: [{ name: 'ATR (14)', type: 'line', data: atr14, showSymbol: false, lineStyle: { color: '#E5A93B' } }],
      };
    }
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 60, right: 20, top: 20, bottom: 25 },
      xAxis: { type: 'category', data: dates },
      yAxis: { type: 'value' },
      series: [{ name: 'OBV', type: 'line', data: obv, showSymbol: false, lineStyle: { color: '#1FD195' } }],
    };
  }, [bars, subIndicator, rsi14, macd, stoch, atr14, obv]);

  const lastIdx = bars.length - 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Technical Analysis & Price Action Chart"
        subtitle="Baca tren harga saham pakai candlestick, Moving Average, Bollinger Bands, RSI, dan area support-resistance secara praktis."
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              aria-label="Pilih Saham Teknikal"
              className="wt-select"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>

            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as typeof timeframe)}
              aria-label="Timeframe"
              className="wt-select"
            >
              <option value="DAILY">Harian (Daily)</option>
              <option value="WEEKLY">Mingguan (Weekly)</option>
              <option value="MONTHLY">Bulanan (Monthly)</option>
            </select>

            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value as typeof chartType)}
              aria-label="Tipe Grafik"
              className="wt-select"
            >
              <option value="candlestick">Candlestick</option>
              <option value="ohlc">OHLC Bar</option>
              <option value="line">Line</option>
              <option value="area">Area</option>
            </select>

            <select
              value={compareSymbol}
              onChange={(e) => setCompareSymbol(e.target.value)}
              aria-label="Bandingkan Ticker atau Benchmark"
              className="wt-select"
            >
              <option value="">Tanpa Perbandingan</option>
              <option value="^JKSE">Bandingkan: IHSG (^JKSE)</option>
              {stocks
                .filter((s) => s.symbol !== symbol)
                .slice(0, 20)
                .map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    Bandingkan: {s.symbol}
                  </option>
                ))}
            </select>
          </div>
        }
      />

      {/* Overlay Controls */}
      <Panel className="px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showSma20} onChange={(e) => setShowSma20(e.target.checked)} />
          <span className="text-[#0891B2] dark:text-[#22D3EE] font-mono">SMA 20</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showSma50} onChange={(e) => setShowSma50(e.target.checked)} />
          <span className="text-[#92400E] dark:text-[#E5A93B] font-mono">SMA 50</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showSma200} onChange={(e) => setShowSma200(e.target.checked)} />
          <span className="text-[#6D28D9] dark:text-[#C084FC] font-mono">SMA 200</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showBb} onChange={(e) => setShowBb(e.target.checked)} />
          <span>Bollinger Bands (20, 2)</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showFib} onChange={(e) => setShowFib(e.target.checked)} />
          <span>Fibonacci Retracement (120H)</span>
        </label>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto">
          <NominalInput
            value={supportInput}
            onValueChange={(_, raw) => setSupportInput(raw)}
            placeholder="Support (Rp)"
            aria-label="Garis Support"
            className="wt-input !h-7 flex-1 min-w-0 sm:flex-none sm:w-32 font-mono"
          />
          <NominalInput
            value={resistanceInput}
            onValueChange={(_, raw) => setResistanceInput(raw)}
            placeholder="Resistance (Rp)"
            aria-label="Garis Resistance"
            className="wt-input !h-7 flex-1 min-w-0 sm:flex-none sm:w-36 font-mono"
          />
          <button
            type="button"
            onClick={handleSavePreset}
            className="wt-btn-primary !h-7 !px-3 shrink-0"
          >
            Simpan Preset
          </button>
        </div>
        <div className="w-full flex flex-wrap items-center gap-2 pt-1.5 border-t border-[var(--wt-border)]">
          <span className="text-[11px] font-medium text-[var(--wt-muted)]">Preset Tersimpan:</span>
          {uiPreferences.charts.savedPresets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applySavedPreset(p.id)}
              className="wt-btn-secondary !h-6 !px-2 text-[10.5px]"
            >
              {p.name}
            </button>
          ))}
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Nama preset baru..."
            aria-label="Nama preset indikator baru"
            className="wt-input !h-6 w-36 text-[11px] ml-auto"
          />
        </div>
      </Panel>

      {/* Main Chart */}
      <Panel>
        <SectionHeader
          title={`${symbol} · ${timeframe} (${bars.length} Bar)`}
          meta={[
            lastIdx >= 0 ? `Close: ${formatIDR(bars[lastIdx].close)}` : '—',
            `EMA20: ${ema20[lastIdx] ? formatIDR(ema20[lastIdx]) : '—'}`,
            `RSI14: ${rsi14[lastIdx] ? rsi14[lastIdx]!.toFixed(1) : '—'}`,
            `ATR14: ${atr14[lastIdx] ? formatIDR(atr14[lastIdx]) : '—'}`,
            ...(compareSymbol ? [`Overlay: ${compareSymbol} (Rebased)`] : []),
          ]}
        />
        <div className="p-2.5 sm:p-3">
          {loading ? (
            <TableSkeleton rows={6} cols={4} />
          ) : (
            <LightweightPriceChart
              bars={bars as LWBar[]}
              chartType={chartType}
              height={390}
              mobileHeight={255}
              overlays={overlays}
              horizontalLines={horizontalLines}
              comparisonSeries={
                compareSymbol && compareBars.length > 1
                  ? [{ symbol: compareSymbol, color: '#F59E0B', bars: compareBars }]
                  : []
              }
              syncGroupId="technical-workspace"
              exportFilename={`WealthTerminal_${symbol}_${timeframe}`}
              testId="technical-main-chart"
            />
          )}
        </div>
      </Panel>

      {/* Sub-Chart Oscillator */}
      <Panel>
        <SectionHeader
          title={`Panel Osilator & Volatilitas (${subIndicator})`}
          meta={syncedHoverDate ? [`Crosshair: ${syncedHoverDate}`] : undefined}
          actions={
            <SegmentedControl
              value={subIndicator}
              onChange={setSubIndicator}
              ariaLabel="Pilih indikator osilator"
              options={[
                { value: 'RSI', label: 'RSI' },
                { value: 'MACD', label: 'MACD' },
                { value: 'STOCH', label: 'STOCH' },
                { value: 'ATR', label: 'ATR' },
                { value: 'OBV', label: 'OBV' },
              ]}
            />
          }
        />
        <div className="p-2.5 sm:p-3">
          <EChartBox
            option={subOption}
            height={210}
            mobileHeight={185}
            exportFilename={`WealthTerminal_${symbol}_${subIndicator}`}
            testId="technical-oscillator-chart"
          />
        </div>
      </Panel>
    </div>
  );
}
