import React, { useEffect, useMemo, useState } from 'react';
import { X, Eye, AlertTriangle } from 'lucide-react';
import { useQuantLab, type PairedTradeV2 } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { ChartPatternCaption, QuantInsightPanel } from '../../components/quant/QuantInsightPanel.tsx';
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
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';

export function TradeJournalPage() {
  const { activeBacktest, selectedTrade, setSelectedTrade, apiV1Fetch } = useQuantLab();
  const [symbolFilter, setSymbolFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');
  const [modalTrade, setModalTrade] = useState<PairedTradeV2 | null>(null);
  const [modalBars, setModalBars] = useState<QuantChartBar[]>([]);

  const trades = activeBacktest?.pairedTrades ?? [];

  const uniqueSymbols = useMemo(
    () => Array.from(new Set(trades.map((t) => t.symbol))).sort(),
    [trades]
  );

  const filteredTrades = useMemo(
    () =>
      trades.filter((t) => {
        if (symbolFilter !== 'ALL' && t.symbol !== symbolFilter) return false;
        if (outcomeFilter === 'WIN' && t.netPnl < 0) return false;
        if (outcomeFilter === 'LOSS' && t.netPnl >= 0) return false;
        return true;
      }),
    [trades, symbolFilter, outcomeFilter]
  );

  useEffect(() => {
    if (!modalTrade) return;
    let active = true;
    apiV1Fetch<{ bars?: QuantChartBar[]; indicators?: ComputedIndicatorOutput[] }>(
      `/indicators/${encodeURIComponent(modalTrade.symbol)}?timeframe=${activeBacktest?.timeframe ?? '1D'}&indicators=SMA:20,EMA:20,RSI:14`
    )
      .then((res) => {
        if (active) setModalBars(mergeBarsWithIndicators(res.bars ?? [], res.indicators));
      })
      .catch(() => {
        if (active) setModalBars([]);
      });
    return () => {
      active = false;
    };
  }, [modalTrade, apiV1Fetch, activeBacktest?.timeframe]);

  return (
    <div className="space-y-3" data-testid="quant-trade-journal-page">
      <QuantLabChrome
        title="Trade Journal & Entry-Exit Chart Inspector"
        subtitle="Audit lengkap setiap transaksi berpasangan (Entry ke Exit) lengkap dengan MAE/MFE, R-Multiple, durasi pegang, dan inspeksi visual penanda beli/jual pada grafik harga."
      />

      {!activeBacktest ? (
        <Panel className="p-8">
          <EmptyState title="Belum Ada Trade Journal" description="Jalankan simulasi di Backtesting Dashboard untuk menghasilkan riwayat transaksi." />
        </Panel>
      ) : (
        <>
          <MetricStrip
            columns={5}
            items={[
              { label: 'Total Paired Trades', value: String(trades.length), subValue: `${activeBacktest.metrics.numExecutions} eksekusi` },
              { label: 'Win Rate', value: `${activeBacktest.metrics.winRatePct.toFixed(1)}%`, tone: activeBacktest.metrics.winRatePct >= 50 ? 'positive' : 'warning' },
              { label: 'Expectancy (95% CI)', value: formatIDR(activeBacktest.metrics.expectancyIdr), subValue: `${formatCompactIDR(activeBacktest.metrics.expectancyCiLowerIdr ?? 0)}..${formatCompactIDR(activeBacktest.metrics.expectancyCiUpperIdr ?? 0)}`, tone: activeBacktest.metrics.expectancyIdr >= 0 ? 'positive' : 'negative' },
              { label: 'Konsentrasi Top-3', value: `${(activeBacktest.metrics.profitConcentrationTop3Pct ?? 0).toFixed(1)}%`, subValue: `Top-1 ${(activeBacktest.metrics.profitConcentrationTop1Pct ?? 0).toFixed(1)}% · PF ${activeBacktest.metrics.profitFactor.toFixed(2)}` },
              { label: 'Skew / Kurt / Hold', value: `${(activeBacktest.metrics.returnSkewness ?? 0).toFixed(2)} / ${(activeBacktest.metrics.returnKurtosis ?? 3).toFixed(1)}`, subValue: `${activeBacktest.metrics.avgHoldingDays.toFixed(1)} hari · Streak W:${activeBacktest.metrics.maxWinStreak}/L:${activeBacktest.metrics.maxLossStreak}` },
            ]}
          />

          <ChartPatternCaption text={activeBacktest.insightEngine?.chartNarratives?.tradeScatter} label="Diagnostik Pola Transaksi" />

          <Panel className="p-3.5 space-y-2.5">
            <SectionHeader
              title="Buku Besar Transaksi Kuantitatif"
              meta={['Klik baris untuk membuka inspeksi grafik Entry/Exit']}
              actions={
                <div className="flex flex-wrap items-center gap-1.5">
                  <select aria-label="Filter ticker transaksi" value={symbolFilter} onChange={(e) => setSymbolFilter(e.target.value)} className="wt-select !h-7 font-mono text-[11px]">
                    <option value="ALL">Semua Ticker</option>
                    {uniqueSymbols.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select aria-label="Filter hasil transaksi" value={outcomeFilter} onChange={(e) => setOutcomeFilter(e.target.value as typeof outcomeFilter)} className="wt-select !h-7 text-[11px]">
                    <option value="ALL">Win &amp; Loss</option>
                    <option value="WIN">Profit Only</option>
                    <option value="LOSS">Loss Only</option>
                  </select>
                </div>
              }
            />
            <FinancialTable
              rows={filteredTrades}
              rowKey={(r) => r.tradeId}
              exportFileName={`TradeJournal_${activeBacktest.name}`}
              onRowClick={(r) => {
                setSelectedTrade(r);
                setModalTrade(r);
              }}
              maxHeightClass="max-h-[460px]"
              columns={[
                { key: 'id', label: 'ID', render: (r) => <span className="font-mono text-[10.5px]">{r.tradeId}</span>, sortValue: (r) => r.tradeId },
                { key: 'sym', label: 'Ticker', render: (r) => <strong className="font-mono text-[var(--wt-blue)]">{r.symbol}</strong>, sortValue: (r) => r.symbol },
                { key: 'ed', label: 'Entry Date', render: (r) => <span className="font-mono">{r.entryDate}</span>, sortValue: (r) => r.entryDate },
                { key: 'ep', label: 'Entry Px', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.entryPrice)}</span>, sortValue: (r) => r.entryPrice },
                { key: 'xd', label: 'Exit Date', render: (r) => <span className="font-mono">{r.exitDate}</span>, sortValue: (r) => r.exitDate },
                { key: 'xp', label: 'Exit Px', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.exitPrice)}</span>, sortValue: (r) => r.exitPrice },
                { key: 'sh', label: 'Shares', align: 'right', render: (r) => <span className="font-mono">{r.shares.toLocaleString('id-ID')}</span>, sortValue: (r) => r.shares },
                { key: 'net', label: 'Net P/L', align: 'right', render: (r) => <strong className={`font-mono ${r.netPnl >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatIDR(r.netPnl)}</strong>, sortValue: (r) => r.netPnl },
                { key: 'ret', label: 'Return %', align: 'right', render: (r) => <span className={`font-mono ${r.returnPct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatPct(r.returnPct)}</span>, sortValue: (r) => r.returnPct },
                { key: 'rmul', label: 'R-Mult', align: 'right', render: (r) => <span className="font-mono">{r.rMultiple.toFixed(2)}R</span>, sortValue: (r) => r.rMultiple },
                { key: 'hold', label: 'Days', align: 'right', render: (r) => <span className="font-mono">{r.holdingDays}h</span>, sortValue: (r) => r.holdingDays },
                { key: 'reason', label: 'Reason', render: (r) => <StatusTextBadge label={r.exitReason} tone={r.netPnl >= 0 ? 'positive' : 'negative'} /> },
                {
                  key: 'inspect',
                  label: 'Chart',
                  render: (r) => (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTrade(r);
                        setModalTrade(r);
                      }}
                      className="text-[var(--wt-blue)] hover:underline inline-flex items-center gap-1 text-[10.5px]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Lihat</span>
                    </button>
                  ),
                },
              ]}
            />
          </Panel>
        </>
      )}

      {/* Interactive Chart Trade Inspection Modal */}
      {modalTrade && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6" onClick={() => setModalTrade(null)}>
          <div
            className="w-full max-w-4xl rounded-xl border border-[var(--wt-border-strong)] bg-[var(--wt-navy)] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--wt-border)] pb-2">
              <div>
                <h3 className="font-heading text-sm font-semibold">
                  Inspeksi Transaksi {modalTrade.tradeId} — {modalTrade.symbol} ({modalTrade.exitReason})
                </h3>
                <div className="font-mono text-[11px] text-[var(--wt-muted)]">
                  Entry {modalTrade.entryDate} @ {formatIDR(modalTrade.entryPrice)} → Exit {modalTrade.exitDate} @{' '}
                  {formatIDR(modalTrade.exitPrice)} · Net P/L{' '}
                  <strong className={modalTrade.netPnl >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}>
                    {formatIDR(modalTrade.netPnl)} ({formatPct(modalTrade.returnPct)})
                  </strong>{' '}
                  · MAE {formatPct(modalTrade.maePct ?? 0)} / MFE {formatPct(modalTrade.mfePct ?? 0)}
                </div>
              </div>
              <button type="button" onClick={() => setModalTrade(null)} aria-label="Tutup modal inspeksi" className="p-1.5 rounded hover:bg-[var(--wt-elevated)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            {modalBars.length > 0 ? (
              <QuantMultiPaneChart
                symbol={modalTrade.symbol}
                bars={modalBars}
                activeOverlays={['sma20', 'ema20']}
                activeSubPanes={['RSI']}
                pairedTrades={trades}
                highlightedTrade={modalTrade}
                height={340}
              />
            ) : (
              <EmptyState title="Memuat Grafik Transaksi..." description="Mengambil data OHLCV untuk inspeksi marker." />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function PerformanceAnalyticsPage() {
  const { activeBacktest } = useQuantLab();

  const monthlyOption = useMemo<EChartsCoreOption>(() => {
    const mr = activeBacktest?.monthlyReturns ?? [];
    if (mr.length === 0) return {};
    const years = Array.from(new Set(mr.map((r) => String(r.year)))).sort();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const cells = mr.map((r) => [r.month - 1, years.indexOf(String(r.year)), r.returnPct]);
    return {
      tooltip: { position: 'top' },
      grid: { top: 20, right: 20, bottom: 42, left: 55 },
      xAxis: { type: 'category', data: months },
      yAxis: { type: 'category', data: years },
      visualMap: { min: -10, max: 10, calculable: true, orient: 'horizontal', left: 'center', bottom: 0, inRange: { color: ['#EF4444', '#64748B', '#16A34A'] } },
      series: [{ name: 'Return Bulanan %', type: 'heatmap', data: cells, label: { show: true, fontSize: 10 } }],
    };
  }, [activeBacktest]);

  const annualOption = useMemo<EChartsCoreOption>(() => {
    const ar = activeBacktest?.annualReturns ?? [];
    if (ar.length === 0) return {};
    return {
      grid: { top: 28, right: 16, bottom: 26, left: 48 },
      legend: { top: 0 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: ar.map((a) => String(a.year)) },
      yAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${v}%` } },
      series: [
        { name: 'Portofolio %', type: 'bar', data: ar.map((a) => a.portfolioPct), itemStyle: { color: '#3B82F6' } },
        { name: 'Benchmark IHSG %', type: 'bar', data: ar.map((a) => a.benchmarkPct), itemStyle: { color: '#F59E0B' } },
      ],
    };
  }, [activeBacktest]);

  const rollingOption = useMemo<EChartsCoreOption>(() => {
    const rm = activeBacktest?.rollingMetrics ?? [];
    if (rm.length === 0) return {};
    return {
      grid: { top: 28, right: 48, bottom: 26, left: 48 },
      legend: { top: 0 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: rm.map((r) => r.date) },
      yAxis: [
        { type: 'value', name: 'Sharpe' },
        { type: 'value', name: 'Vol %' },
      ],
      series: [
        { name: 'Rolling Sharpe', type: 'line', showSymbol: false, data: rm.map((r) => r.rollingSharpe), lineStyle: { color: '#16A34A', width: 2 } },
        { name: 'Rolling Vol %', type: 'line', yAxisIndex: 1, showSymbol: false, data: rm.map((r) => r.rollingVolatilityPct), lineStyle: { color: '#F59E0B', width: 1.5 } },
      ],
    };
  }, [activeBacktest]);

  const maeMfeOption = useMemo<EChartsCoreOption>(() => {
    const pt = activeBacktest?.pairedTrades ?? [];
    if (pt.length === 0) return {};
    return {
      grid: { top: 22, right: 20, bottom: 36, left: 52 },
      tooltip: { trigger: 'item' },
      xAxis: { type: 'value', name: 'MAE % (Adverse)', nameLocation: 'middle', nameGap: 22 },
      yAxis: { type: 'value', name: 'MFE % (Favorable)' },
      series: [
        {
          type: 'scatter',
          symbolSize: 8,
          data: pt.map((t) => ({
            value: [t.maePct ?? 0, t.mfePct ?? 0],
            itemStyle: { color: t.netPnl >= 0 ? '#16A34A' : '#EF4444' },
          })),
        },
      ],
    };
  }, [activeBacktest]);

  return (
    <div className="space-y-3" data-testid="quant-performance-page">
      <QuantLabChrome
        title="Performance Analytics & Return Attribution"
        subtitle="Evaluasi mendalam imbal hasil bulanan (heatmap), perbandingan tahunan vs IHSG, stabilitas Rolling Sharpe & Volatilitas, serta efisiensi eksekusi MAE vs MFE."
      />

      {!activeBacktest ? (
        <Panel className="p-8">
          <EmptyState title="Belum Ada Data Performance" description="Jalankan simulasi Backtesting Engine terlebih dahulu untuk membuka analitik kinerja." />
        </Panel>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Peta Panas Return Bulanan (%)" />
              <EChartBox option={monthlyOption} height={260} />
              <ChartPatternCaption text={activeBacktest.insightEngine?.chartNarratives?.monthlyHeatmap} label="Interpretasi Bulanan" />
            </Panel>
            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Atribusi Return Tahunan vs Benchmark IHSG" />
              <EChartBox option={annualOption} height={260} />
              <ChartPatternCaption text={activeBacktest.insightEngine?.chartNarratives?.equityCurve} label="Interpretasi Tahunan" />
            </Panel>
            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Rolling Sharpe Ratio & Volatilitas (20-Bar)" />
              <EChartBox option={rollingOption} height={260} />
              <ChartPatternCaption text={activeBacktest.insightEngine?.chartNarratives?.rollingMetrics} label="Interpretasi Rolling Sharpe" />
            </Panel>
            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Sebaran MAE vs MFE per Transaksi (%)" meta={['Hijau = Profit, Merah = Loss']} />
              <EChartBox option={maeMfeOption} height={260} />
              <ChartPatternCaption text={activeBacktest.insightEngine?.chartNarratives?.tradeScatter} label="Interpretasi MAE vs MFE" />
            </Panel>
          </div>
          <QuantInsightPanel
            insight={activeBacktest.insightEngine}
            title="Performance Attribution Intelligence"
            testId="performance-insight-panel"
          />
        </div>
      )}
    </div>
  );
}

export function RiskAnalysisPage() {
  const { activeBacktest } = useQuantLab();

  const drawdownOption = useMemo<EChartsCoreOption>(() => {
    const curve = activeBacktest?.equityCurve ?? [];
    if (curve.length === 0) return {};
    return {
      grid: { top: 22, right: 16, bottom: 26, left: 52 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: curve.map((c) => c.date), boundaryGap: false },
      yAxis: { type: 'value', max: 0, axisLabel: { formatter: (v: number) => `${v}%` } },
      series: [
        {
          name: 'Underwater Drawdown %',
          type: 'line',
          showSymbol: false,
          lineStyle: { color: '#EF4444', width: 2 },
          areaStyle: { color: 'rgba(239, 68, 68, 0.25)' },
          data: curve.map((c) => c.drawdownPct),
        },
      ],
    };
  }, [activeBacktest]);

  const m = activeBacktest?.metrics;

  const concentrationHhi = useMemo(() => {
    const pos = activeBacktest?.finalPositions ?? [];
    if (pos.length === 0) return 0;
    return pos.reduce((acc, p) => acc + Math.pow(p.weightPct, 2), 0);
  }, [activeBacktest]);

  return (
    <div className="space-y-3" data-testid="quant-risk-analysis-page">
      <QuantLabChrome
        title="Quantitative Risk Analysis & Drawdown Diagnostics"
        subtitle="Analisis risiko ekor (VaR 95%/99%, Conditional VaR), kurva underwater drawdown, Ulcer Index, eksposur pasar, konsentrasi HHI, dan dampak biaya transaksi BEI."
      />

      {!activeBacktest || !m ? (
        <Panel className="p-8">
          <EmptyState title="Belum Ada Data Risiko" description="Jalankan simulasi Backtesting terlebih dahulu untuk mengekstrak metrik risiko." />
        </Panel>
      ) : (
        <>
          <MetricStrip
            columns={6}
            items={[
              { label: 'Max Drawdown', value: formatPct(m.maxDrawdownPct), tone: Math.abs(m.maxDrawdownPct) > 20 ? 'negative' : 'warning' },
              { label: 'VaR 95% / 99% (Harian)', value: `${(m.var95Pct ?? 0).toFixed(2)}% / ${(m.var99Pct ?? 0).toFixed(2)}%`, tone: 'warning' },
              { label: 'CVaR / Expected Shortfall', value: `${(m.cvar95Pct ?? 0).toFixed(2)}%`, tone: 'negative' },
              { label: 'Ulcer Index / Tail Ratio', value: `${(m.ulcerIndex ?? 0).toFixed(2)} / ${(m.tailRatio ?? 1).toFixed(2)}` },
              { label: 'Time in Market / Turnover', value: `${m.exposureTimePct.toFixed(1)}% · ${m.turnoverPct.toFixed(0)}%` },
              { label: 'Konsentrasi HHI', value: `${Math.round(concentrationHhi)}`, subValue: concentrationHhi > 2500 ? 'Terkonsentrasi' : 'Terdiversifikasi' },
            ]}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <Panel className="lg:col-span-8 p-3.5 space-y-2">
              <SectionHeader title="Kurva Underwater Drawdown (%)" meta={[`Max DD ${formatPct(m.maxDrawdownPct)}`, `Avg DD ${formatPct(m.avgDrawdownPct ?? 0)}`, `Durasi ${m.maxDrawdownDurationDays ?? 0}h`, `Beta ${m.beta?.toFixed(2) ?? '1.00'}`]} />
              <EChartBox option={drawdownOption} height={290} />
              <ChartPatternCaption text={activeBacktest.insightEngine?.chartNarratives?.drawdownCurve} label="Interpretasi Drawdown" />
            </Panel>

            <Panel className="lg:col-span-4 p-3.5 space-y-2.5 text-xs">
              <SectionHeader title="Friksi Biaya & Likuiditas BEI" />
              <div className="space-y-2 font-mono">
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex justify-between">
                  <span className="text-[var(--wt-muted)]">Total Komisi + PPh Jual</span>
                  <strong className="text-[#B91C1C] dark:text-[#F87171]">-{formatIDR(m.totalFeesPaid)}</strong>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex justify-between">
                  <span className="text-[var(--wt-muted)]">Beban Biaya % Modal</span>
                  <strong>{((m.totalFeesPaid / Math.max(1, m.totalContributed)) * 100).toFixed(2)}%</strong>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex justify-between">
                  <span className="text-[var(--wt-muted)]">Dividen Bersih / Downside Dev</span>
                  <strong>+{formatCompactIDR(m.totalDividendsNet)} · {(m.downsideDeviationPct ?? 0).toFixed(1)}%</strong>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex justify-between">
                  <span className="text-[var(--wt-muted)]">Order Capped / Lot Skipped</span>
                  <strong>{m.liquidityCappedTrades ?? 0} cap · {m.lotRoundingSkippedCount ?? 0} skip</strong>
                </div>
              </div>
              {activeBacktest.dataQualityIssues && activeBacktest.dataQualityIssues.length > 0 && (
                <div className="p-2 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[11px] flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>{activeBacktest.dataQualityIssues.length} emiten mengalami normalisasi anomali OHLCV sebelum simulasi.</span>
                </div>
              )}
            </Panel>
          </div>

          <QuantInsightPanel
            insight={activeBacktest.insightEngine}
            title="Risk & Tail Exposure Intelligence"
            testId="risk-analysis-insight-panel"
          />
        </>
      )}
    </div>
  );
}
