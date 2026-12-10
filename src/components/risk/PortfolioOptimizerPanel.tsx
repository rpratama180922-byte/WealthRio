import React, { useMemo, useState } from 'react';
import { Sliders, AlertTriangle } from 'lucide-react';
import type { Data, Layout } from 'plotly.js-dist-min';
import {
  Panel,
  SectionHeader,
  SegmentedControl,
  TableSkeleton,
} from '../ui/TerminalPrimitives.tsx';
import { PlotlyChartBox } from '../charts/PlotlyChartBox.tsx';
import { exportChartDatasetCSV } from '../../lib/chartEngine.ts';
import {
  computePortfolioOptimization,
  type PortfolioOptimizationStrategy,
} from '../../lib/quantExpansion.ts';
import { computeBlackLittermanPosterior } from '../../lib/quantModels.ts';

interface HoldingSummaryLike {
  symbol: string;
  assetName: string;
  weightPct: number | null;
}

export function PortfolioOptimizerPanel({
  holdings,
  stockHistories,
  rfRatePct,
  loading,
}: {
  holdings: HoldingSummaryLike[];
  stockHistories: Record<string, Array<{ date: string; close: number }>>;
  rfRatePct: number;
  loading: boolean;
}) {
  const [selectedStrategyId, setSelectedStrategyId] =
    useState<PortfolioOptimizationStrategy['id']>('MAX_SHARPE');
  const [optimizerMode, setOptimizerMode] = useState<'MV' | 'BL'>('MV');
  const [blViews, setBlViews] = useState<Record<string, { enabled: boolean; expectedPct: number; confidencePct: number }>>({});

  const optimization = useMemo(() => {
    const active = holdings.slice(0, 10);
    if (active.length < 2) {
      return computePortfolioOptimization({
        symbols: active.map((h) => h.symbol),
        currentWeightsPct: active.map((h) => h.weightPct ?? 0),
        dailyReturnsBySymbol: {},
        riskFreeRateAnnual: rfRatePct / 100,
      });
    }

    const dailyReturnsBySymbol: Record<string, number[]> = {};
    for (const h of active) {
      const bars = stockHistories[h.symbol] ?? [];
      const rets: number[] = [];
      for (let i = 1; i < bars.length; i++) {
        const c0 = bars[i - 1].close;
        const c1 = bars[i].close;
        if (c0 > 0 && c1 > 0) rets.push(c1 / c0 - 1);
      }
      dailyReturnsBySymbol[h.symbol] = rets;
    }

    return computePortfolioOptimization({
      symbols: active.map((h) => h.symbol),
      currentWeightsPct: active.map((h) => h.weightPct ?? 0),
      dailyReturnsBySymbol,
      riskFreeRateAnnual: rfRatePct / 100,
    });
  }, [holdings, stockHistories, rfRatePct]);

  const activeStrategy = useMemo(() => {
    return (
      optimization.strategies.find((s) => s.id === selectedStrategyId) ??
      optimization.strategies[0] ??
      null
    );
  }, [optimization.strategies, selectedStrategyId]);

  const currentStrategy = useMemo(
    () => optimization.strategies.find((s) => s.id === 'CURRENT') ?? null,
    [optimization.strategies]
  );

  const blackLitterman = useMemo(() => {
    const active = holdings.slice(0, 10);
    const dailyReturnsBySymbol: Record<string, number[]> = {};
    for (const h of active) {
      const bars = stockHistories[h.symbol] ?? [];
      const rets: number[] = [];
      for (let i = 1; i < bars.length; i++) {
        if (bars[i - 1].close > 0 && bars[i].close > 0) rets.push(bars[i].close / bars[i - 1].close - 1);
      }
      dailyReturnsBySymbol[h.symbol] = rets;
    }
    const views = active
      .filter((h) => blViews[h.symbol]?.enabled)
      .map((h) => ({
        symbol: h.symbol,
        expectedAnnualReturnPct: blViews[h.symbol].expectedPct,
        confidencePct: blViews[h.symbol].confidencePct,
      }));
    return computeBlackLittermanPosterior({
      symbols: active.map((h) => h.symbol),
      marketCapWeightsPct: active.map((h) => h.weightPct ?? 0),
      dailyReturnsBySymbol,
      views,
      riskFreeRateAnnual: rfRatePct / 100,
    });
  }, [holdings, stockHistories, rfRatePct, blViews]);

  const { frontierPlotlyData, frontierPlotlyLayout } = useMemo<{
    frontierPlotlyData: Data[];
    frontierPlotlyLayout: Partial<Layout>;
  }>(() => {
    if (!optimization.available) return { frontierPlotlyData: [], frontierPlotlyLayout: {} };
    const frontierTrace: Data = {
      type: 'scatter',
      mode: 'lines+markers',
      name: 'Efficient Frontier',
      x: optimization.frontier.map((p) => Number(p.volatilityPct.toFixed(2))),
      y: optimization.frontier.map((p) => Number(p.expectedReturnPct.toFixed(2))),
      line: { color: '#3B82F6', width: 2.2, shape: 'spline' },
      marker: { size: 5, color: '#3B82F6' },
      hovertemplate: 'Vol: %{x:.2f}%<br>Exp. Return: %{y:.2f}%<extra>Efficient Frontier</extra>',
    };

    const strategiesTrace: Data = {
      type: 'scatter',
      mode: 'markers+text',
      name: 'Strategi Alokasi',
      x: optimization.strategies.map((s) => Number(s.annualVolatilityPct.toFixed(2))),
      y: optimization.strategies.map((s) => Number(s.expectedReturnPct.toFixed(2))),
      text: optimization.strategies.map((s) => s.label),
      textposition: 'top center',
      textfont: { size: 10 },
      marker: {
        size: optimization.strategies.map((s) => (s.id === selectedStrategyId ? 15 : 11)),
        color: optimization.strategies.map((s) =>
          s.id === 'CURRENT'
            ? '#F59E0B'
            : s.id === 'MAX_SHARPE'
              ? '#16A34A'
              : s.id === 'MIN_VARIANCE'
                ? '#3B82F6'
                : s.id === 'RISK_PARITY'
                  ? '#22D3EE'
                  : '#94A3B8'
        ),
        line: { width: 1.5, color: '#FFFFFF' },
      },
      hovertemplate: '<b>%{text}</b><br>Volatilitas: %{x:.2f}%<br>Exp. Return: %{y:.2f}%<extra></extra>',
    };

    return {
      frontierPlotlyData: [frontierTrace, strategiesTrace],
      frontierPlotlyLayout: {
        xaxis: { title: { text: 'Volatilitas Tahunan (%)' } },
        yaxis: { title: { text: 'Expected Return (%)' } },
        margin: { t: 28, r: 20, b: 44, l: 54 },
      },
    };
  }, [optimization, selectedStrategyId]);

  return (
    <Panel testId="portfolio-optimizer-panel">
      <SectionHeader
        title="Portfolio Optimizer & Efficient Frontier (Mean-Variance & Risk Parity)"
        meta={[
          optimization.available ? `${optimization.observations} Hari Bursa` : 'Simulasi Alokasi',
          `Risk-Free ${rfRatePct.toFixed(1)}%`,
        ]}
        actions={
          optimization.available ? (
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
              <SegmentedControl
                value={optimizerMode}
                onChange={setOptimizerMode}
                ariaLabel="Mode optimasi portofolio"
                options={[
                  { value: 'MV', label: 'Mean-Variance / RP' },
                  { value: 'BL', label: 'Black-Litterman' },
                ]}
              />
              {optimizerMode === 'MV' && (
                <div className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                  <select
                    aria-label="Pilih strategi target optimasi"
                    value={selectedStrategyId}
                    onChange={(e) => setSelectedStrategyId(e.target.value as PortfolioOptimizationStrategy['id'])}
                    className="wt-select"
                  >
                    {optimization.strategies
                      .filter((s) => s.id !== 'CURRENT')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          Target: {s.label}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          ) : undefined
        }
      />

      {loading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : !optimization.available ? (
        <div className="p-4 text-[11px] sm:text-xs text-[#475569] dark:text-[#8C95AA]">
          {optimization.reason}
        </div>
      ) : (
        <div className="p-3 sm:p-4 space-y-3 sm:space-y-4">
          {optimizerMode === 'BL' && blackLitterman.available ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                  <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">Posterior Expected Return</div>
                  <div className="font-mono text-base font-bold text-[#065F46] dark:text-[#1FD195] mt-0.5">
                    {blackLitterman.posteriorExpectedReturnPct.toFixed(2)}%
                  </div>
                </div>
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                  <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">Posterior Volatilitas (Ann.)</div>
                  <div className="font-mono text-base font-bold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                    {blackLitterman.posteriorAnnualVolPct.toFixed(2)}%
                  </div>
                </div>
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                  <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">Posterior Sharpe Ratio</div>
                  <div className="font-mono text-base font-bold text-[var(--wt-blue)] mt-0.5">
                    {blackLitterman.posteriorSharpe?.toFixed(2) ?? '—'}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-[#E2E7F0] dark:border-[#232A3B]" tabIndex={0} aria-label="Tabel konfigurasi view Black-Litterman">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="wt-table-head">
                      <th className="text-left px-3 py-2 font-medium">Emiten</th>
                      <th className="text-center px-2 py-2 font-medium">Aktifkan View</th>
                      <th className="text-right px-2 py-2 font-medium">Target Return (%)</th>
                      <th className="text-right px-2 py-2 font-medium">Confidence (%)</th>
                      <th className="text-right px-2 py-2 font-medium">Prior Implied</th>
                      <th className="text-right px-2 py-2 font-medium">Posterior E[R]</th>
                      <th className="text-right px-2 py-2 font-medium">Bobot Prior</th>
                      <th className="text-right px-3 py-2 font-medium">Bobot Posterior BL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blackLitterman.symbols.map((sym) => {
                      const v = blViews[sym] ?? {
                        enabled: false,
                        expectedPct: Math.max(8, Number((blackLitterman.priorImpliedReturnsPct[sym] + 2).toFixed(1))),
                        confidencePct: 65,
                      };
                      return (
                        <tr key={sym} className="wt-table-row">
                          <td className="px-3 py-2 font-mono font-semibold text-[var(--wt-blue)]">{sym}</td>
                          <td className="px-2 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={v.enabled}
                              aria-label={`Aktifkan view Black-Litterman untuk ${sym}`}
                              onChange={(e) =>
                                setBlViews((prev) => ({
                                  ...prev,
                                  [sym]: { ...v, enabled: e.target.checked },
                                }))
                              }
                            />
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              step="0.5"
                              value={v.expectedPct}
                              disabled={!v.enabled}
                              aria-label={`Target return ${sym}`}
                              onChange={(e) =>
                                setBlViews((prev) => ({
                                  ...prev,
                                  [sym]: { ...v, expectedPct: Number(e.target.value) },
                                }))
                              }
                              className="wt-input !h-7 w-20 font-mono text-right disabled:opacity-45"
                            />
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min="10"
                              max="95"
                              step="5"
                              value={v.confidencePct}
                              disabled={!v.enabled}
                              aria-label={`Tingkat keyakinan ${sym}`}
                              onChange={(e) =>
                                setBlViews((prev) => ({
                                  ...prev,
                                  [sym]: { ...v, confidencePct: Number(e.target.value) },
                                }))
                              }
                              className="wt-input !h-7 w-16 font-mono text-right disabled:opacity-45"
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            {blackLitterman.priorImpliedReturnsPct[sym]?.toFixed(2)}%
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums font-semibold text-[var(--wt-blue)]">
                            {blackLitterman.posteriorReturnsPct[sym]?.toFixed(2)}%
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            {blackLitterman.priorWeightsPct[sym]?.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#065F46] dark:text-[#1FD195]">
                            {blackLitterman.posteriorWeightsPct[sym]?.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {/* Efficient Frontier Chart (Plotly Quantitative Engine) */}
                <PlotlyChartBox
                  title="Kurva Efficient Frontier & Posisi Bobot Aktual"
                  subtitle="Klik titik strategi untuk membandingkan bobot target"
                  badgeText="Plotly Optimizer"
                  data={frontierPlotlyData}
                  layout={frontierPlotlyLayout}
                  height={265}
                  exportFilename="WealthTerminal_EfficientFrontier"
                  onExportCsv={() =>
                    exportChartDatasetCSV(
                      'WealthTerminal_EfficientFrontier',
                      ['Volatilitas_%', 'Expected_Return_%'],
                      optimization.frontier.map((p) => [p.volatilityPct.toFixed(2), p.expectedReturnPct.toFixed(2)])
                    )
                  }
                  onPointClick={(pt) => {
                    if (typeof pt.text === 'string') {
                      const matched = optimization.strategies.find((s) => s.label === pt.text);
                      if (matched && matched.id !== 'CURRENT') {
                        setSelectedStrategyId(matched.id);
                      }
                    }
                  }}
                  testId="efficient-frontier-chart"
                />

                {/* Strategy Metrics Comparison */}
                <div className="overflow-x-auto rounded-md border border-[#E2E7F0] dark:border-[#232A3B]" tabIndex={0} aria-label="Tabel perbandingan strategi optimasi portofolio">
                  <table className="w-full text-[11px] sm:text-xs">
                    <thead>
                      <tr className="wt-table-head">
                        <th className="text-left px-2.5 py-2 font-medium">Strategi Alokasi (10 MV/Risk)</th>
                        <th className="text-right px-2 py-2 font-medium">Exp. Ret</th>
                        <th className="text-right px-2 py-2 font-medium">Volatilitas</th>
                        <th className="text-right px-2 py-2 font-medium">Sharpe</th>
                        <th className="text-right px-2 py-2 font-medium">Div. Ratio</th>
                        <th className="text-right px-2.5 py-2 font-medium">Eff. Bets</th>
                      </tr>
                    </thead>
                    <tbody>
                      {optimization.strategies.map((s) => {
                        const isSelected = s.id === selectedStrategyId;
                        return (
                          <tr
                            key={s.id}
                            onClick={() => {
                              if (s.id !== 'CURRENT') setSelectedStrategyId(s.id);
                            }}
                            className={`wt-table-row cursor-pointer ${
                              isSelected ? 'bg-[var(--wt-blue-soft)]' : ''
                            }`}
                          >
                            <td className="px-2.5 py-2">
                              <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{s.label}</div>
                              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] leading-snug">
                                {s.description}
                              </div>
                            </td>
                            <td
                              className={`px-2 py-2 text-right font-mono tabular-nums ${
                                s.expectedReturnPct >= 0
                                  ? 'text-[#065F46] dark:text-[#1FD195]'
                                  : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              }`}
                            >
                              {s.expectedReturnPct.toFixed(2)}%
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {s.annualVolatilityPct.toFixed(2)}%
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums font-semibold">
                              {s.sharpeRatio !== null ? s.sharpeRatio.toFixed(2) : '—'}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[var(--wt-blue)]">
                              {s.diversificationRatio.toFixed(2)}x
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {s.effectiveBets.toFixed(1)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Target Rebalance Weights Table */}
              {activeStrategy && currentStrategy && (
                <div className="overflow-x-auto rounded-md border border-[#E2E7F0] dark:border-[#232A3B]" tabIndex={0} aria-label="Tabel target bobot rebalancing">
                  <table className="w-full text-[11px] sm:text-xs">
                    <thead>
                      <tr className="wt-table-head">
                        <th className="text-left px-3 py-2 font-medium">Emiten</th>
                        <th className="text-right px-2.5 py-2 font-medium">Exp. Return (Ann.)</th>
                        <th className="text-right px-2.5 py-2 font-medium">Volatilitas (Ann.)</th>
                        <th className="text-right px-2.5 py-2 font-medium">Bobot Aktual</th>
                        <th className="text-right px-2.5 py-2 font-medium">Target ({activeStrategy.label})</th>
                        <th className="text-right px-3 py-2 font-medium">Selisih Rebalance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {optimization.assets.map((asset) => {
                        const curW = currentStrategy.weightsPct[asset.symbol] ?? 0;
                        const tgtW = activeStrategy.weightsPct[asset.symbol] ?? 0;
                        const delta = Number((tgtW - curW).toFixed(1));
                        return (
                          <tr key={asset.symbol} className="wt-table-row">
                            <td className="px-3 py-2 font-mono font-semibold text-[var(--wt-blue)]">
                              {asset.symbol}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {asset.expectedReturnPct.toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {asset.annualVolatilityPct.toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {curW.toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold">
                              {tgtW.toFixed(1)}%
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                                delta > 1
                                  ? 'text-[#065F46] dark:text-[#1FD195]'
                                  : delta < -1
                                    ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                                    : 'text-[#475569] dark:text-[#8C95AA]'
                              }`}
                            >
                              {delta > 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <div className="p-2.5 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9] dark:bg-[#0B0D13] text-[10px] sm:text-[11px] text-[#475569] dark:text-[#8C95AA] flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-[#92400E] dark:text-[#E5A93B] shrink-0 mt-0.5" />
            <span>{optimization.disclaimer}</span>
          </div>
        </div>
      )}
    </Panel>
  );
}
