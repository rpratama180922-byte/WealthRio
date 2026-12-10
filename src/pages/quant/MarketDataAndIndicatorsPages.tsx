import React, { useEffect, useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, RefreshCw, Sliders } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { QuantMultiPaneChart, type QuantChartBar } from '../../components/quant/QuantMultiPaneChart.tsx';
import { mergeBarsWithIndicators, type ComputedIndicatorOutput } from '../../lib/quantChartAdapter.ts';
import {
  EChartBox,
  EmptyState,
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR } from '../../lib/finance.ts';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';

interface DataQualityReport {
  totalInput?: number;
  validBars?: number;
  duplicatesRemoved?: number;
  ohlcIssuesFixedOrRejected?: number;
  extremeMovesFlagged?: number;
  missingDateGaps?: number;
  startDate?: string;
  endDate?: string;
}

const SAMPLE_CSV = `date,open,high,low,close,volume
2026-10-01,9500,9650,9450,9600,45200000
2026-10-02,9625,9750,9550,9700,51800000
2026-10-05,9700,9825,9650,9800,48900000
2026-10-06,9775,9900,9700,9850,53100000
2026-10-07,9850,9925,9750,9775,41200000`;

export function MarketDataPage() {
  const { notify } = useTerminal();
  const { activeSymbol, setActiveSymbol, activeTimeframe, setActiveTimeframe, apiV1Fetch } = useQuantLab();

  const [catalog, setCatalog] = useState<Array<{ symbol: string; name: string; sector: string; indices: string[]; listingDate: string | null }>>([]);
  const [bars, setBars] = useState<QuantChartBar[]>([]);
  const [quality, setQuality] = useState<DataQualityReport | null>(null);
  const [loading, setLoading] = useState(false);

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importSym, setImportSym] = useState(activeSymbol);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    apiV1Fetch<{ symbols?: typeof catalog }>('/market-data/catalog')
      .then((res) => {
        if (Array.isArray(res.symbols)) setCatalog(res.symbols);
      })
      .catch(() => {});
  }, [apiV1Fetch]);

  const loadSymbolData = async () => {
    setLoading(true);
    try {
      const res = await apiV1Fetch<{ bars?: QuantChartBar[]; qualityReport?: DataQualityReport }>(
        `/market-data/${encodeURIComponent(activeSymbol)}?timeframe=${activeTimeframe}`
      );
      setBars(Array.isArray(res.bars) ? res.bars : []);
      setQuality(res.qualityReport ?? null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat data pasar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSymbolData();
    setImportSym(activeSymbol);
  }, [activeSymbol, activeTimeframe]);

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    try {
      const res = await apiV1Fetch<{ bars?: QuantChartBar[]; qualityReport?: DataQualityReport; symbol: string }>(
        '/market-data/import',
        {
          method: 'POST',
          body: JSON.stringify({
            symbol: importSym,
            timeframe: activeTimeframe,
            csv: csvText,
            fileName: `${importSym}_manual.csv`,
          }),
        }
      );
      if (Array.isArray(res.bars)) setBars(res.bars);
      if (res.qualityReport) setQuality(res.qualityReport);
      setActiveSymbol(res.symbol);
      notify('success', `Berhasil memvalidasi & mengimpor ${res.bars?.length ?? 0} bar OHLCV untuk ${res.symbol}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor CSV.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-3" data-testid="quant-market-data">
      <QuantLabChrome
        title="Market Data Explorer & CSV Importer"
        subtitle="Inspeksi bar OHLCV historis BEI, resampel timeframe (1D/1W/1M), validasi anomali data, dan impor dataset CSV kustom ke database penelitian."
        actions={
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Pilih timeframe market data"
              value={activeTimeframe}
              onChange={(e) => setActiveTimeframe(e.target.value as '1D' | '1W' | '1M')}
              className="wt-select !h-8 text-[11px]"
            >
              <option value="1D">1D Harian</option>
              <option value="1W">1W Mingguan</option>
              <option value="1M">1M Bulanan</option>
            </select>
            <button type="button" onClick={() => void loadSymbolData()} className="wt-btn-secondary !h-8 !px-2.5 text-[11px]">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        }
      />

      {quality && (
        <MetricStrip
          columns={5}
          items={[
            { label: 'Total Bar Valid', value: String(quality.validBars ?? bars.length), subValue: `${quality.startDate ?? '—'} s/d ${quality.endDate ?? '—'}` },
            { label: 'Duplikasi Dihapus', value: String(quality.duplicatesRemoved ?? 0), tone: (quality.duplicatesRemoved ?? 0) === 0 ? 'positive' : 'warning' },
            { label: 'Anomali OHLC', value: String(quality.ohlcIssuesFixedOrRejected ?? 0), tone: (quality.ohlcIssuesFixedOrRejected ?? 0) === 0 ? 'positive' : 'warning' },
            { label: 'Lonjakan Ekstrem >36%', value: String(quality.extremeMovesFlagged ?? 0), tone: (quality.extremeMovesFlagged ?? 0) === 0 ? 'positive' : 'warning' },
            { label: 'Celah Tanggal Trading', value: String(quality.missingDateGaps ?? 0), subValue: `Timeframe ${activeTimeframe}` },
          ]}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-8 p-3.5 space-y-2.5">
          <SectionHeader
            title={`Grafik Harga Historis OHLCV — ${activeSymbol}`}
            meta={[`${bars.length} Bar (${activeTimeframe})`, 'Data Pipeline Verified']}
          />
          {bars.length > 0 ? (
            <QuantMultiPaneChart symbol={activeSymbol} bars={bars} activeOverlays={[]} height={380} />
          ) : (
            <EmptyState title="Belum Ada Bar OHLCV" description="Pilih emiten BEI atau impor dataset CSV di sebelah kanan." />
          )}
        </Panel>

        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader title="Impor Dataset OHLCV via CSV" meta={['date,open,high,low,close,volume']} />
          <form onSubmit={handleImportCsv} className="space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="md-import-sym" className="block text-[10px] text-[var(--wt-muted)] mb-1">Simbol Emiten</label>
                <input
                  id="md-import-sym"
                  type="text"
                  value={importSym}
                  onChange={(e) => setImportSym(e.target.value.toUpperCase())}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                  required
                />
              </div>
              <div className="flex items-end">
                <label className="wt-btn-secondary w-full !h-8 justify-center cursor-pointer text-[11px]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload File .CSV</span>
                  <input
                    aria-label="Upload file CSV OHLCV"
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(ev) => {
                      const file = ev.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') setCsvText(reader.result);
                      };
                      reader.readAsText(file);
                    }}
                  />
                </label>
              </div>
            </div>
            <textarea
              aria-label="Konten CSV OHLCV"
              rows={9}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="wt-input w-full !h-auto p-2 font-mono text-[10.5px]"
            />
            <button type="submit" disabled={importing} className="wt-btn-primary w-full !h-8 justify-center text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{importing ? 'Memvalidasi & Mengimpor...' : 'Validasi & Simpan ke Database'}</span>
            </button>
          </form>
        </Panel>
      </div>

      <Panel className="p-3.5 space-y-2">
        <SectionHeader title={`Tabel Data OHLCV & Katalog Universe (${catalog.length} Emiten)`} />
        <FinancialTable
          rows={[...bars].reverse().slice(0, 120)}
          rowKey={(r) => r.date}
          exportFileName={`OHLCV_${activeSymbol}_${activeTimeframe}`}
          maxHeightClass="max-h-[300px]"
          columns={[
            { key: 'date', label: 'Tanggal', render: (r) => <span className="font-mono">{r.date}</span>, sortValue: (r) => r.date },
            { key: 'open', label: 'Open', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.open)}</span>, sortValue: (r) => r.open },
            { key: 'high', label: 'High', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.high)}</span>, sortValue: (r) => r.high },
            { key: 'low', label: 'Low', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.low)}</span>, sortValue: (r) => r.low },
            { key: 'close', label: 'Close', align: 'right', render: (r) => <strong className="font-mono">{formatIDR(r.close)}</strong>, sortValue: (r) => r.close },
            { key: 'vol', label: 'Volume', align: 'right', render: (r) => <span className="font-mono">{formatCompactIDR(r.volume ?? 0).replace('Rp', '')}</span>, sortValue: (r) => r.volume ?? 0 },
          ]}
        />
      </Panel>
    </div>
  );
}

export function IndicatorsExplorerPage() {
  const { notify } = useTerminal();
  const { activeSymbol, activeTimeframe, indicatorsCatalog, apiV1Fetch } = useQuantLab();

  const [selectedCode, setSelectedCode] = useState('SUPERTREND');
  const [paramPeriod, setParamPeriod] = useState(10);
  const [paramMult, setParamMult] = useState(3);
  const [chartBars, setChartBars] = useState<QuantChartBar[]>([]);
  const [indMeta, setIndMeta] = useState<ComputedIndicatorOutput | null>(null);
  const [catFilter, setCatFilter] = useState<
    'ALL' | 'TREND' | 'MOMENTUM' | 'VOLATILITY' | 'VOLUME' | 'STATISTICAL' | 'PHYSICS' | 'INFORMATION'
  >('ALL');

  const activeCatalogItem = useMemo(
    () => indicatorsCatalog.find((i) => i.code === selectedCode) ?? indicatorsCatalog[0],
    [indicatorsCatalog, selectedCode]
  );

  useEffect(() => {
    if (!activeCatalogItem) return;
    if (activeCatalogItem.defaultParams.period !== undefined) {
      setParamPeriod(activeCatalogItem.defaultParams.period);
    } else if (activeCatalogItem.defaultParams.fast !== undefined) {
      setParamPeriod(activeCatalogItem.defaultParams.fast);
    } else if (activeCatalogItem.defaultParams.tenkan !== undefined) {
      setParamPeriod(activeCatalogItem.defaultParams.tenkan);
    } else if (activeCatalogItem.defaultParams.kPeriod !== undefined) {
      setParamPeriod(activeCatalogItem.defaultParams.kPeriod);
    }
    if (activeCatalogItem.defaultParams.multiplier !== undefined) {
      setParamMult(activeCatalogItem.defaultParams.multiplier);
    } else if (activeCatalogItem.defaultParams.stdDev !== undefined) {
      setParamMult(activeCatalogItem.defaultParams.stdDev);
    } else if (activeCatalogItem.defaultParams.dPeriod !== undefined) {
      setParamMult(activeCatalogItem.defaultParams.dPeriod);
    }
  }, [activeCatalogItem?.code]);

  useEffect(() => {
    let active = true;
    let token = `${selectedCode}:${paramPeriod}`;
    if (selectedCode === 'OBV') {
      token = 'OBV';
    } else if (selectedCode === 'SUPERTREND' || selectedCode === 'BOLLINGER' || selectedCode === 'KELTNER' || selectedCode === 'STOCHASTIC') {
      token = `${selectedCode}:${paramPeriod}:${paramMult}`;
    } else if (selectedCode === 'MACD') {
      token = `MACD:${paramPeriod}:26:9`;
    } else if (selectedCode === 'ICHIMOKU') {
      token = `ICHIMOKU:${paramPeriod}:26:52`;
    } else if (selectedCode === 'PSAR') {
      token = 'PSAR:0.02:0.2';
    }

    apiV1Fetch<{ bars?: QuantChartBar[]; indicators?: ComputedIndicatorOutput[] }>(
      `/indicators/${encodeURIComponent(activeSymbol)}?timeframe=${activeTimeframe}&indicators=${encodeURIComponent(token)},RSI:14,MACD:12:26:9`
    )
      .then((res) => {
        if (!active) return;
        const merged = mergeBarsWithIndicators(res.bars ?? [], res.indicators ?? []);
        setChartBars(merged);
        setIndMeta(res.indicators?.[0] ?? null);
      })
      .catch((err) => {
        if (active) notify('error', err instanceof Error ? err.message : 'Gagal menghitung indikator.');
      });
    return () => {
      active = false;
    };
  }, [apiV1Fetch, activeSymbol, activeTimeframe, selectedCode, paramPeriod, paramMult, notify]);

  const filteredCatalog = useMemo(
    () =>
      indicatorsCatalog.filter((c) => (catFilter === 'ALL' ? true : c.category === catFilter)),
    [indicatorsCatalog, catFilter]
  );

  const subPanesToShow = useMemo<Array<'RSI' | 'MACD' | 'STOCHASTIC' | 'ATR'>>(() => {
    if (selectedCode === 'MACD') return ['MACD'];
    if (selectedCode === 'STOCHASTIC') return ['STOCHASTIC'];
    if (selectedCode === 'ATR') return ['ATR'];
    return ['RSI'];
  }, [selectedCode]);

  const overlaysToShow = useMemo(() => {
    if (selectedCode === 'BOLLINGER') return ['bollinger'];
    if (selectedCode === 'KELTNER') return ['keltner'];
    if (selectedCode === 'DONCHIAN') return ['donchian'];
    if (selectedCode === 'ICHIMOKU') return ['ichimoku'];
    if (selectedCode === 'SUPERTREND') return ['supertrend'];
    if (selectedCode === 'PSAR') return ['psar'];
    if (selectedCode === 'VWAP') return ['vwap'];
    if (selectedCode === 'KALMAN_PRICE') return ['kalman'];
    if (selectedCode === 'EMA') return ['ema20'];
    if (selectedCode === 'WMA' || selectedCode === 'VWMA') return [`ind_${selectedCode}_value`];
    if (selectedCode === 'SMA') return ['sma20'];
    return ['sma20'];
  }, [selectedCode]);

  const dedicatedOscillatorOption = useMemo<EChartsCoreOption>(() => {
    if (!indMeta || chartBars.length === 0 || activeCatalogItem?.overlay) return {};
    const fields = Object.keys(indMeta.series || {});
    if (fields.length === 0) return {};
    const colors = ['#3B82F6', '#16A34A', '#F59E0B', '#A855F7'];
    return {
      grid: { top: 28, right: 16, bottom: 24, left: 56 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: chartBars.map((b) => b.date), boundaryGap: false },
      yAxis: { type: 'value', scale: true },
      series: fields.map((f, idx) => ({
        name: `${selectedCode}.${f}`,
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.8, color: colors[idx % colors.length] },
        data: chartBars.map((b) => {
          const val = b[`ind_${selectedCode}_${f}`];
          return typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(4)) : null;
        }),
      })),
    };
  }, [indMeta, chartBars, activeCatalogItem?.overlay, selectedCode]);

  const latestTelemetry = useMemo(() => {
    if (!indMeta || chartBars.length === 0) return [];
    const last = chartBars[chartBars.length - 1];
    return Object.keys(indMeta.series || {}).map((f) => {
      const val = last[`ind_${selectedCode}_${f}`];
      return {
        field: f,
        value: typeof val === 'number' && Number.isFinite(val) ? val : null,
      };
    });
  }, [indMeta, chartBars, selectedCode]);

  return (
    <div className="space-y-3" data-testid="quant-indicators-explorer">
      <QuantLabChrome
        title={`Technical & Scientific Indicators Explorer (${indicatorsCatalog.length || 43} Indikator)`}
        subtitle="Katalog lengkap 43 indikator tren, momentum, volatilitas, aliran volume (OBV/ADL/CMF/VSA/CLV/VOL_ZSCORE/EOM/VWAP_DIST), statistik/ekonometrika (Z-Score/Kalman/Autocorr), fisika (Velocity/Acceleration), dan teori informasi (Entropy/Hurst/SNR)."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Catalog Selector */}
        <Panel className="xl:col-span-4 p-3.5 space-y-2.5">
          <SectionHeader title={`Katalog Indikator (${filteredCatalog.length})`} />
          <div className="flex flex-wrap gap-1">
            {(['ALL', 'TREND', 'MOMENTUM', 'VOLATILITY', 'VOLUME', 'STATISTICAL', 'PHYSICS', 'INFORMATION'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`h-6 px-2 rounded border text-[9.5px] font-mono ${
                  catFilter === c
                    ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)] font-semibold'
                    : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="space-y-1 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredCatalog.map((ind) => {
              const active = ind.code === selectedCode;
              return (
                <button
                  key={ind.code}
                  type="button"
                  onClick={() => setSelectedCode(ind.code)}
                  className={`w-full p-2.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'border-[var(--wt-blue)]/50 bg-[var(--wt-blue)]/10'
                      : 'border-[var(--wt-border)] bg-[var(--wt-bg)] hover:bg-[var(--wt-elevated)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--wt-text)]">{ind.name}</span>
                    <StatusTextBadge label={ind.overlay ? 'OVERLAY' : ind.category} tone={ind.overlay ? 'info' : 'neutral'} />
                  </div>
                  <div className="font-mono text-[10px] text-[var(--wt-muted)] mt-1 truncate">{ind.formula}</div>
                </button>
              );
            })}
          </div>
        </Panel>

        {/* Parameter Tuning + Live Multi-Pane Chart */}
        <Panel className="xl:col-span-8 p-3.5 space-y-3">
          {activeCatalogItem && (
            <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Sliders className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                  <span className="text-xs font-semibold text-[var(--wt-text)]">{activeCatalogItem.name}</span>
                  <StatusTextBadge label={activeCatalogItem.category} tone="info" />
                </div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Formula: {activeCatalogItem.formula}
                </div>
                {indMeta && (
                  <div className="font-mono text-[10px] text-[var(--wt-blue)] flex flex-wrap items-center gap-2">
                    <span>Warmup: {indMeta.warmupPeriod} bar</span>
                    <span>· Fields: {activeCatalogItem.fields.join(', ')}</span>
                    {latestTelemetry.map((t) => (
                      <span key={t.field} className="text-[var(--wt-text)] font-semibold">
                        · Terkini {t.field}: {t.value !== null ? t.value.toFixed(3) : '—'}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs shrink-0">
                {selectedCode !== 'OBV' && selectedCode !== 'PSAR' && (
                  <div>
                    <label htmlFor="ind-period" className="block text-[9.5px] text-[var(--wt-muted)]">Periode</label>
                    <input
                      id="ind-period"
                      type="number"
                      min={2}
                      max={200}
                      value={paramPeriod}
                      onChange={(e) => setParamPeriod(Number(e.target.value) || 14)}
                      className="wt-input w-20 !h-8 font-mono text-[11px]"
                    />
                  </div>
                )}
                {(selectedCode === 'SUPERTREND' || selectedCode === 'BOLLINGER' || selectedCode === 'KELTNER' || selectedCode === 'STOCHASTIC') && (
                  <div>
                    <label htmlFor="ind-mult" className="block text-[9.5px] text-[var(--wt-muted)]">
                      {selectedCode === 'STOCHASTIC' ? '%D Period' : 'Multiplier'}
                    </label>
                    <input
                      id="ind-mult"
                      type="number"
                      step="0.5"
                      min={1}
                      max={20}
                      value={paramMult}
                      onChange={(e) => setParamMult(Number(e.target.value) || 2)}
                      className="wt-input w-20 !h-8 font-mono text-[11px]"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {!activeCatalogItem?.overlay && indMeta && chartBars.length > 0 && (
            <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5">
              <SectionHeader title={`Panel Khusus Indikator: ${activeCatalogItem?.name ?? selectedCode}`} meta={[`${activeSymbol} (${activeTimeframe})`]} />
              <EChartBox option={dedicatedOscillatorOption} height={200} />
            </div>
          )}

          {chartBars.length > 0 ? (
            <QuantMultiPaneChart
              symbol={activeSymbol}
              bars={chartBars}
              activeOverlays={overlaysToShow}
              activeSubPanes={subPanesToShow}
              height={390}
            />
          ) : (
            <EmptyState title="Menghitung Indikator..." description="Memproses data historis dari backend Python." />
          )}
        </Panel>
      </div>
    </div>
  );
}
