import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Layers,
  ShieldAlert,
  Compass,
  CheckCircle2,
  AlertTriangle,
  Info,
  Copy,
  Trash2,
  Plus,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import {
  ChartPatternCaption,
  QuantInsightPanel,
} from '../../components/quant/QuantInsightPanel.tsx';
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
import { DISCIPLINE_LABELS } from '../../lib/strategyTemplates.ts';

const COMPARE_LINE_COLORS = ['#3B82F6', '#16A34A', '#F59E0B', '#A855F7', '#EC4899'];

const REGIME_TONES: Record<string, 'positive' | 'negative' | 'warning' | 'neutral'> = {
  'Bullish Trending': 'positive',
  'Momentum Expansion': 'positive',
  'Low Volatility': 'neutral',
  Sideways: 'neutral',
  'Momentum Exhaustion': 'warning',
  'Transition Regime': 'warning',
  'High Volatility': 'warning',
  'Low Liquidity': 'warning',
  'High Entropy': 'negative',
  'Bearish Trending': 'negative',
};

export function ExperimentsComparisonPage() {
  const { notify, apiFetch } = useTerminal();
  const {
    templates,
    userStrategies,
    activeStrategy,
    activeBacktest,
    latestComparison,
    compareStrategies,
    latestStressTest,
    runStressTest,
  } = useQuantLab();

  interface ExperimentItem {
    id: string;
    title: string;
    hypothesis: string;
    universe: string;
    startDate: string;
    endDate: string;
    seed: number;
    dataHash: string;
    status: 'REGISTERED' | 'RUNNING' | 'COMPLETED' | 'ARCHIVED';
    conclusion: string | null;
    metricsSnapshot?: Record<string, unknown>;
    createdAt: string;
  }

  const [experiments, setExperiments] = useState<ExperimentItem[]>([]);
  const [expTitle, setExpTitle] = useState('');
  const [expHypothesis, setExpHypothesis] = useState('');
  const [expSeed, setExpSeed] = useState(42);
  const [savingExp, setSavingExp] = useState(false);

  const loadExperiments = async () => {
    try {
      const data = await apiFetch<{ experiments?: ExperimentItem[] }>('/api/v1/experiments');
      setExperiments(data.experiments ?? []);
    } catch {
      // silent initial load
    }
  };

  useEffect(() => {
    void loadExperiments();
  }, [apiFetch]);

  const allStrategies = useMemo(
    () => [...userStrategies, ...templates],
    [userStrategies, templates]
  );

  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() =>
    templates.slice(0, 3).map((t) => t.slug)
  );
  const [universe, setUniverse] = useState<'LQ45' | 'IDX30' | 'BLUE_CHIP' | 'ALL_IDX'>('LQ45');
  const [timeframe, setTimeframe] = useState<'1D' | '1W' | '1M'>('1D');
  const [startDate, setStartDate] = useState('2024-06-03');
  const [endDate, setEndDate] = useState('2026-11-24');
  const [initialCapital, setInitialCapital] = useState(100_000_000);
  const [executionTiming, setExecutionTiming] = useState<'NEXT_BAR_OPEN' | 'SAME_BAR_CLOSE'>(
    'NEXT_BAR_OPEN'
  );
  const [runningCompare, setRunningCompare] = useState(false);

  const [stressStrategySlug, setStressStrategySlug] = useState<string>(activeStrategy.slug);
  const [runningStress, setRunningStress] = useState(false);

  const toggleStrategySlug = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((s) => s !== slug) : prev;
      }
      if (prev.length >= 5) {
        notify('info', 'Maksimal 5 strategi dapat dibandingkan secara bersamaan.');
        return prev;
      }
      return [...prev, slug];
    });
  };

  const handleRunCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = allStrategies.filter((s) => selectedSlugs.includes(s.slug)).slice(0, 5);
    if (chosen.length < 2) {
      notify('error', 'Pilih minimal 2 strategi untuk dibandingkan.');
      return;
    }
    setRunningCompare(true);
    try {
      await compareStrategies({
        universe,
        timeframe,
        startDate,
        endDate,
        initialCapital,
        executionTiming,
        strategies: chosen.map((s) => ({
          name: s.name,
          approach: s.scientificMeta?.discipline
            ? DISCIPLINE_LABELS[s.scientificMeta.discipline]
            : s.category,
          strategyType: s.category || 'DSL',
          strategyDsl: s,
          riskControls: { ...s.riskRules } as Record<string, unknown>,
          maxPositions: 5,
          positionSizing: 'PERCENT_EQUITY',
        })),
      });
    } finally {
      setRunningCompare(false);
    }
  };

  const handleRegisterExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expHypothesis.trim()) {
      notify('error', 'Judul dan hipotesis eksperimen wajib diisi.');
      return;
    }
    setSavingExp(true);
    try {
      const created = await apiFetch<ExperimentItem>('/api/v1/experiments', {
        method: 'POST',
        body: JSON.stringify({
          title: expTitle.trim(),
          hypothesis: expHypothesis.trim(),
          universe,
          startDate,
          endDate,
          seed: expSeed,
          backtestRunId: activeBacktest?.id && !activeBacktest.id.startsWith('v2-') ? activeBacktest.id : null,
          configSnapshot: {
            activeStrategy: activeStrategy.name,
            timeframe,
            executionTiming,
          },
          metricsSnapshot: activeBacktest
            ? {
                cagrPct: activeBacktest.metrics.cagrPct,
                sharpeRatio: activeBacktest.metrics.sharpeRatio,
                maxDrawdownPct: activeBacktest.metrics.maxDrawdownPct,
              }
            : {},
          status: activeBacktest ? 'COMPLETED' : 'REGISTERED',
        }),
      });
      setExperiments((prev) => [created, ...prev]);
      setExpTitle('');
      setExpHypothesis('');
      notify('success', `Eksperimen "${created.title}" disimpan dengan hash ${created.dataHash}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mendaftarkan eksperimen.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDuplicateExp = async (id: string) => {
    try {
      const cloned = await apiFetch<ExperimentItem>(`/api/v1/experiments/${id}/duplicate`, {
        method: 'POST',
      });
      setExperiments((prev) => [cloned, ...prev]);
      notify('success', `Eksperimen diduplikasi: "${cloned.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menduplikasi eksperimen.');
    }
  };

  const handleUpdateExpStatus = async (id: string, status: ExperimentItem['status']) => {
    try {
      const updated = await apiFetch<ExperimentItem>(`/api/v1/experiments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setExperiments((prev) => prev.map((x) => (x.id === id ? updated : x)));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status eksperimen.');
    }
  };

  const handleDeleteExp = async (id: string) => {
    try {
      await apiFetch(`/api/v1/experiments/${id}`, { method: 'DELETE' });
      setExperiments((prev) => prev.filter((x) => x.id !== id));
      notify('info', 'Eksperimen dihapus dari registri.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus eksperimen.');
    }
  };

  const handleRunStress = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen =
      allStrategies.find((s) => s.slug === stressStrategySlug) ?? activeStrategy;
    setRunningStress(true);
    try {
      await runStressTest({
        name: `Stress Test: ${chosen.name}`,
        mode: 'MULTI_ASSET',
        strategyType: chosen.category || 'DSL',
        strategyDsl: chosen,
        universe,
        timeframe,
        startDate,
        endDate,
        initialCapital,
        executionTiming,
        riskControls: { ...chosen.riskRules } as Record<string, unknown>,
        maxPositions: 5,
      });
    } finally {
      setRunningStress(false);
    }
  };

  const compareChartOption = useMemo<EChartsCoreOption>(() => {
    if (!latestComparison || latestComparison.equitySeries.length === 0) return {};
    const names = latestComparison.strategies.map((s) => s.name);
    const dates = latestComparison.equitySeries.map((pt) => String(pt.date ?? ''));
    return {
      grid: { top: 34, right: 18, bottom: 26, left: 74 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: dates, boundaryGap: false },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (val: number) => formatCompactIDR(val) },
      },
      series: names.map((nm, idx) => ({
        name: nm,
        type: 'line',
        showSymbol: false,
        smooth: 0.15,
        lineStyle: { width: 2, color: COMPARE_LINE_COLORS[idx % COMPARE_LINE_COLORS.length] },
        data: latestComparison.equitySeries.map((pt) => Number(pt[nm] ?? initialCapital)),
      })),
    };
  }, [latestComparison, initialCapital]);

  return (
    <div className="space-y-4" data-testid="quant-experiments-page">
      <QuantLabChrome
        title="Strategy Comparison Lab & 8-Scenario Stress Testing"
        subtitle="Bandingkan 2 hingga 5 strategi multidisiplin secara apples-to-apples dengan dataset, tanggal, modal, dan biaya identik, lalu uji ketahanan pada 8 skenario stres ekstrem."
      />

      {/* SECTION 1: MULTI-STRATEGY COMPARISON */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader
            title="Parameter Eksperimen Komparasi"
            meta={[`${selectedSlugs.length}/5 Dipilih`]}
          />
          <form onSubmit={handleRunCompare} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="cmp-universe" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Universe BEI
                </label>
                <select
                  id="cmp-universe"
                  value={universe}
                  onChange={(e) => setUniverse(e.target.value as typeof universe)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="LQ45">LQ45</option>
                  <option value="IDX30">IDX30</option>
                  <option value="BLUE_CHIP">Blue Chip</option>
                  <option value="ALL_IDX">All IDX Database</option>
                </select>
              </div>
              <div>
                <label htmlFor="cmp-tf" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Timeframe
                </label>
                <select
                  id="cmp-tf"
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as typeof timeframe)}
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
                <label htmlFor="cmp-start" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Mulai
                </label>
                <input
                  id="cmp-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="cmp-end" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Akhir
                </label>
                <input
                  id="cmp-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="cmp-cap" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Modal Awal (IDR)
                </label>
                <input
                  id="cmp-cap"
                  type="number"
                  min={1_000_000}
                  step={1_000_000}
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(Number(e.target.value) || 100_000_000)}
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="cmp-timing" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Execution Timing
                </label>
                <select
                  id="cmp-timing"
                  value={executionTiming}
                  onChange={(e) => setExecutionTiming(e.target.value as typeof executionTiming)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="NEXT_BAR_OPEN">Next Bar Open</option>
                  <option value="SAME_BAR_CLOSE">Same Bar Close</option>
                </select>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                Pilih 2–5 Strategi Uji ({selectedSlugs.length} dipilih)
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1 p-1.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                {allStrategies.map((st) => {
                  const checked = selectedSlugs.includes(st.slug);
                  const discLabel = st.scientificMeta?.discipline
                    ? DISCIPLINE_LABELS[st.scientificMeta.discipline]
                    : st.category;
                  return (
                    <label
                      key={st.slug}
                      className={`flex items-start gap-2 p-1.5 rounded cursor-pointer border text-[11px] ${
                        checked
                          ? 'border-[var(--wt-blue)]/50 bg-[var(--wt-blue)]/10'
                          : 'border-transparent hover:bg-[var(--wt-elevated)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStrategySlug(st.slug)}
                        className="mt-0.5 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--wt-text)] truncate">{st.name}</div>
                        <div className="font-mono text-[9.5px] text-[var(--wt-muted)] truncate">
                          {discLabel} {st.scientificMeta?.isCombinationBlueprint ? '· Kombinasi' : ''}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={runningCompare || selectedSlugs.length < 2}
              className="wt-btn-primary w-full !h-9 justify-center text-xs font-semibold"
              data-testid="run-compare-strategies-btn"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {runningCompare
                  ? 'Membandingkan Strategi...'
                  : `Bandingkan ${selectedSlugs.length} Strategi`}
              </span>
            </button>
          </form>
        </Panel>

        <div className="xl:col-span-8 space-y-3">
          {!latestComparison ? (
            <Panel className="p-8">
              <EmptyState
                title="Belum Ada Hasil Perbandingan Strategi"
                description="Centang 2 hingga 5 strategi pada panel kiri (misalnya Trend vs Physics Entropy vs Smart Money vs Kombinasi), lalu klik Bandingkan Strategi."
              />
            </Panel>
          ) : (
            <>
              <Panel className="p-3.5 space-y-2">
                <SectionHeader
                  title="Perbandingan Kurva Ekuitas Identik (Single Source of Truth)"
                  meta={[
                    latestComparison.sharedConfig.universe,
                    `${latestComparison.sharedConfig.startDate} s/d ${latestComparison.sharedConfig.endDate}`,
                    latestComparison.sharedConfig.executionTiming,
                  ]}
                />
                <EChartBox option={compareChartOption} height={280} />
                <ChartPatternCaption
                  text={latestComparison.insightEngine?.chartNarratives?.comparisonCurve}
                  label="Interpretasi Kurva Komparasi"
                />
              </Panel>

              <Panel className="p-3.5 space-y-2">
                <SectionHeader title="Matriks KPI & Quality Score Lintas Strategi" />
                <FinancialTable
                  rows={latestComparison.strategies}
                  rowKey={(r) => r.name}
                  exportFileName={`StrategyComparison_${latestComparison.sharedConfig.universe}`}
                  columns={[
                    {
                      key: 'name',
                      label: 'Strategi',
                      render: (r) => (
                        <div>
                          <div className="font-semibold text-[var(--wt-text)]">{r.name}</div>
                          <div className="font-mono text-[9.5px] text-[var(--wt-muted)]">
                            {r.approach}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: 'qscore',
                      label: 'Quality',
                      align: 'right',
                      render: (r) => (
                        <strong className="font-mono text-[var(--wt-blue)]">
                          {r.qualityScore.toFixed(1)}
                        </strong>
                      ),
                      sortValue: (r) => r.qualityScore,
                    },
                    {
                      key: 'cls',
                      label: 'Klasifikasi',
                      render: (r) => (
                        <StatusTextBadge
                          label={r.classification}
                          tone={
                            r.classification === 'Robust'
                              ? 'positive'
                              : r.classification === 'High Risk' || r.classification === 'Not Validated'
                                ? 'negative'
                                : 'warning'
                          }
                        />
                      ),
                    },
                    {
                      key: 'cagr',
                      label: 'CAGR',
                      align: 'right',
                      render: (r) => (
                        <span
                          className={`font-mono ${
                            r.cagrPct >= 0
                              ? 'text-[#166534] dark:text-[#22C55E]'
                              : 'text-[#B91C1C] dark:text-[#F87171]'
                          }`}
                        >
                          {formatPct(r.cagrPct)}
                        </span>
                      ),
                      sortValue: (r) => r.cagrPct,
                    },
                    {
                      key: 'sharpe',
                      label: 'Sharpe / Sortino',
                      align: 'right',
                      render: (r) => (
                        <span className="font-mono">
                          {r.sharpeRatio.toFixed(2)} / {r.sortinoRatio.toFixed(2)}
                        </span>
                      ),
                      sortValue: (r) => r.sharpeRatio,
                    },
                    {
                      key: 'dd',
                      label: 'Max DD',
                      align: 'right',
                      render: (r) => (
                        <span className="font-mono text-[#B91C1C] dark:text-[#F87171]">
                          {formatPct(r.maxDrawdownPct)}
                        </span>
                      ),
                      sortValue: (r) => r.maxDrawdownPct,
                    },
                    {
                      key: 'pf',
                      label: 'PF / WR',
                      align: 'right',
                      render: (r) => (
                        <span className="font-mono">
                          {r.profitFactor.toFixed(2)} · {r.winRatePct.toFixed(0)}%
                        </span>
                      ),
                      sortValue: (r) => r.profitFactor,
                    },
                    {
                      key: 'exp',
                      label: 'Expectancy',
                      align: 'right',
                      render: (r) => <span className="font-mono">{formatCompactIDR(r.expectancyIdr)}</span>,
                      sortValue: (r) => r.expectancyIdr,
                    },
                    {
                      key: 'rec',
                      label: 'Keputusan',
                      render: (r) => <span className="font-mono text-[10px]">{r.recommendation}</span>,
                    },
                  ]}
                />
              </Panel>

              <QuantInsightPanel
                insight={latestComparison.insightEngine}
                title="Sintesis Keputusan Eksperimen Multi-Strategi"
                testId="comparison-insight-panel"
              />
            </>
          )}
        </div>
      </div>

      {/* SECTION 2: 8-SCENARIO STRESS TESTING */}
      <Panel className="p-3.5 space-y-3" data-testid="stress-test-section">
        <SectionHeader
          title="8-Scenario Institutional Stress Testing Engine"
          meta={[
            'Market Crash',
            'High Volatility',
            'Low Liquidity',
            'Bear Market',
            'Sideways',
            'Gap Risk',
            '6 Consecutive Losses',
            'Fee Expansion 2.5x',
          ]}
          actions={
            <form onSubmit={handleRunStress} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih strategi untuk Stress Test"
                value={stressStrategySlug}
                onChange={(e) => setStressStrategySlug(e.target.value)}
                className="wt-select !h-8 max-w-[230px] text-[11px]"
              >
                {allStrategies.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={runningStress}
                className="wt-btn-primary !h-8 !px-3 text-[11px] font-semibold"
                data-testid="run-stress-test-btn"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>
                  {runningStress ? 'Menguji 8 Skenario...' : 'Jalankan 8 Skenario Stress Test'}
                </span>
              </button>
            </form>
          }
        />

        {!latestStressTest ? (
          <EmptyState
            title="Belum Ada Hasil Stress Testing"
            description="Pilih strategi dan klik 'Jalankan 8 Skenario Stress Test' untuk menguji ketahanan terhadap Market Crash, Low Liquidity, Gap Risk, dan Lonjakan Biaya 2.5x."
          />
        ) : (
          <div className="space-y-3">
            <MetricStrip
              columns={5}
              items={[
                {
                  label: 'Skor Ketahanan',
                  value: `${latestStressTest.passCount} / 8 PASS`,
                  tone:
                    latestStressTest.passCount >= 6
                      ? 'positive'
                      : latestStressTest.passCount >= 4
                        ? 'warning'
                        : 'negative',
                },
                {
                  label: 'Baseline Return',
                  value: formatPct(latestStressTest.baseline.returnPct),
                  tone: latestStressTest.baseline.returnPct >= 0 ? 'positive' : 'negative',
                },
                {
                  label: 'Baseline Max DD',
                  value: formatPct(latestStressTest.baseline.maxDrawdownPct),
                  tone: 'warning',
                },
                {
                  label: 'Baseline Sharpe',
                  value: latestStressTest.baseline.sharpeRatio.toFixed(2),
                },
                {
                  label: 'Baseline Profit Factor',
                  value: latestStressTest.baseline.profitFactor.toFixed(2),
                },
              ]}
            />

            <FinancialTable
              rows={latestStressTest.scenarios}
              rowKey={(r) => r.scenarioId}
              exportFileName="StressTest_8_Scenarios"
              columns={[
                {
                  key: 'name',
                  label: 'Skenario Stres',
                  render: (r) => (
                    <div>
                      <div className="font-semibold text-[var(--wt-text)]">{r.scenarioName}</div>
                      <div className="text-[10px] text-[var(--wt-muted)]">{r.stressAssumption}</div>
                    </div>
                  ),
                },
                {
                  key: 'ret',
                  label: 'Return %',
                  align: 'right',
                  render: (r) => (
                    <span
                      className={`font-mono font-semibold ${
                        r.returnPct >= 0
                          ? 'text-[#166534] dark:text-[#22C55E]'
                          : 'text-[#B91C1C] dark:text-[#F87171]'
                      }`}
                    >
                      {formatPct(r.returnPct)}
                    </span>
                  ),
                  sortValue: (r) => r.returnPct,
                },
                {
                  key: 'delta',
                  label: 'Δ vs Baseline',
                  align: 'right',
                  render: (r) => (
                    <span className="font-mono text-[var(--wt-muted)]">
                      {formatPct(r.returnDeltaVsBaselinePct)}
                    </span>
                  ),
                  sortValue: (r) => r.returnDeltaVsBaselinePct,
                },
                {
                  key: 'dd',
                  label: 'Max Drawdown',
                  align: 'right',
                  render: (r) => (
                    <span className="font-mono text-[#B91C1C] dark:text-[#F87171]">
                      {formatPct(r.maxDrawdownPct)}
                    </span>
                  ),
                  sortValue: (r) => r.maxDrawdownPct,
                },
                {
                  key: 'sh',
                  label: 'Sharpe',
                  align: 'right',
                  render: (r) => <span className="font-mono">{r.sharpeRatio.toFixed(2)}</span>,
                  sortValue: (r) => r.sharpeRatio,
                },
                {
                  key: 'fee',
                  label: 'Total Fee',
                  align: 'right',
                  render: (r) => <span className="font-mono">{formatCompactIDR(r.totalFeesPaid)}</span>,
                  sortValue: (r) => r.totalFeesPaid,
                },
                {
                  key: 'status',
                  label: 'Status',
                  render: (r) => (
                    <StatusTextBadge
                      label={r.status}
                      tone={
                        r.status === 'PASS'
                          ? 'positive'
                          : r.status === 'WATCH'
                            ? 'warning'
                            : 'negative'
                      }
                    />
                  ),
                },
              ]}
            />

            <QuantInsightPanel
              insight={latestStressTest.insightEngine}
              title="Analisis Ketahanan Struktural (Stress Test Intelligence)"
              testId="stress-test-insight-panel"
            />
          </div>
        )}
      </Panel>

      {/* SECTION 3: RESEARCH EXPERIMENTS REGISTRY (PostgreSQL) */}
      <Panel className="p-3.5 space-y-3" data-testid="research-experiments-registry">
        <SectionHeader
          title="Registri Eksperimen Riset Kuantitatif (Seed · Data Hash · Hipotesis)"
          meta={[`${experiments.length} Eksperimen Tersimpan`, 'PostgreSQL Persisted']}
        />
        <form onSubmit={handleRegisterExperiment} className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end text-xs">
          <div className="lg:col-span-3">
            <label htmlFor="exp-title" className="block text-[10px] text-[var(--wt-muted)] mb-1">
              Judul Eksperimen
            </label>
            <input
              id="exp-title"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Mis. Momentum LQ45 T+1 Next Open"
              className="wt-input w-full !h-8 text-[11px]"
            />
          </div>
          <div className="lg:col-span-5">
            <label htmlFor="exp-hyp" className="block text-[10px] text-[var(--wt-muted)] mb-1">
              Hipotesis Kuantitatif
            </label>
            <input
              id="exp-hyp"
              value={expHypothesis}
              onChange={(e) => setExpHypothesis(e.target.value)}
              placeholder="Contoh: Filter kualitas ROE >12% memangkas drawdown momentum pada pasar sideways."
              className="wt-input w-full !h-8 text-[11px]"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="exp-seed" className="block text-[10px] text-[var(--wt-muted)] mb-1">
              Seed Reproduksi
            </label>
            <input
              id="exp-seed"
              type="number"
              value={expSeed}
              onChange={(e) => setExpSeed(Number(e.target.value) || 42)}
              className="wt-input w-full !h-8 font-mono text-[11px]"
            />
          </div>
          <div className="lg:col-span-2">
            <button type="submit" disabled={savingExp} className="wt-btn-primary w-full !h-8 justify-center text-[11px]">
              <Plus className="w-3.5 h-3.5" />
              <span>{savingExp ? 'Menyimpan...' : 'Catat Eksperimen'}</span>
            </button>
          </div>
        </form>

        {experiments.length === 0 ? (
          <div className="text-[11px] text-[var(--wt-muted)] py-2">
            Belum ada eksperimen terdaftar. Daftarkan hipotesis dan snapshot konfigurasi strategi Anda untuk audit reproduktibilitas.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[var(--wt-border)] rounded">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-3 py-2 font-medium">Judul & Hipotesis</th>
                  <th className="text-left px-2.5 py-2 font-medium">Universe / Periode</th>
                  <th className="text-left px-2.5 py-2 font-medium">Hash & Seed</th>
                  <th className="text-left px-2.5 py-2 font-medium">Status</th>
                  <th className="text-right px-3 py-2 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {experiments.map((ex) => (
                  <tr key={ex.id} className="wt-table-row">
                    <td className="px-3 py-2">
                      <div className="font-semibold text-[var(--wt-text)]">{ex.title}</div>
                      <div className="text-[10.5px] text-[var(--wt-muted)] line-clamp-1">{ex.hypothesis}</div>
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[10.5px]">
                      {ex.universe} · {ex.startDate}..{ex.endDate}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[10.5px]">
                      <div>#{ex.dataHash}</div>
                      <div className="text-[var(--wt-muted)]">seed={ex.seed}</div>
                    </td>
                    <td className="px-2.5 py-2">
                      <select
                        aria-label={`Status eksperimen ${ex.title}`}
                        value={ex.status}
                        onChange={(e) => void handleUpdateExpStatus(ex.id, e.target.value as ExperimentItem['status'])}
                        className="wt-select !h-7 text-[10.5px]"
                      >
                        <option value="REGISTERED">REGISTERED</option>
                        <option value="RUNNING">RUNNING</option>
                        <option value="COMPLETED">COMPLETED</option>
                        <option value="ARCHIVED">ARCHIVED</option>
                      </select>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDuplicateExp(ex.id)}
                          aria-label={`Duplikasi ${ex.title}`}
                          className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteExp(ex.id)}
                          aria-label={`Hapus ${ex.title}`}
                          className="wt-btn-secondary !h-7 !px-2 text-[10.5px] text-[#B91C1C] dark:text-[#F87171]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

export function MarketRegimeDashboardPage() {
  const { stocks } = useTerminal();
  const { activeSymbol, activeTimeframe, latestMarketRegime, runMarketRegime } = useQuantLab();

  const [symbol, setSymbol] = useState('^JKSE');
  const [timeframe, setTimeframe] = useState<'1D' | '1W' | '1M'>(activeTimeframe);
  const [startDate, setStartDate] = useState('2024-06-03');
  const [endDate, setEndDate] = useState('2026-11-24');
  const [loading, setLoading] = useState(false);

  const loadRegime = async (
    targetSym = symbol,
    targetTf = timeframe,
    sDate = startDate,
    eDate = endDate
  ) => {
    setLoading(true);
    try {
      await runMarketRegime({
        symbol: targetSym,
        timeframe: targetTf,
        startDate: sDate,
        endDate: eDate,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRegime('^JKSE', timeframe, startDate, endDate);
  }, []);

  const timelineOption = useMemo<EChartsCoreOption>(() => {
    const tl = latestMarketRegime?.timeline ?? [];
    if (tl.length === 0) return {};
    return {
      grid: { top: 32, right: 54, bottom: 28, left: 60 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          const idx = (arr[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0;
          const pt = tl[idx];
          if (!pt) return '';
          return [
            `<strong>${pt.date}</strong>`,
            `Harga: ${pt.close.toLocaleString('id-ID')}`,
            `Rezim: <strong>${pt.regime}</strong>`,
            `HMM Stress: ${pt.hmmStressProbPct.toFixed(1)}% · ADX: ${pt.adx.toFixed(1)}`,
            `Hurst: ${pt.hurst.toFixed(2)} · Entropy: ${pt.entropy.toFixed(2)} bit`,
          ].join('<br/>');
        },
      },
      xAxis: { type: 'category', data: tl.map((t) => t.date), boundaryGap: false },
      yAxis: [
        { type: 'value', name: 'Harga', scale: true },
        { type: 'value', name: 'HMM Stress %', min: 0, max: 100 },
      ],
      series: [
        {
          name: `Harga (${symbol})`,
          type: 'line',
          showSymbol: false,
          lineStyle: { width: 2, color: '#3B82F6' },
          data: tl.map((t) => t.close),
        },
        {
          name: 'HMM Stress Prob %',
          type: 'line',
          yAxisIndex: 1,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#EF4444', type: 'dashed' },
          areaStyle: { color: 'rgba(239, 68, 68, 0.10)' },
          data: tl.map((t) => t.hmmStressProbPct),
        },
      ],
    };
  }, [latestMarketRegime, symbol]);

  const ci = latestMarketRegime?.currentIndicators;

  return (
    <div className="space-y-3" data-testid="quant-market-regime-page">
      <QuantLabChrome
        title="Market Regime Intelligence & 2-State HMM"
        subtitle="Deteksi 10 rezim pasar secara kuantitatif menggunakan kombinasi ADX, ATR, Slope MA, Volatilitas Historis, Hurst Exponent, Shannon Entropy, RVOL, Change-Point Z-score, dan 2-State HMM."
        actions={
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadRegime();
            }}
            className="flex flex-wrap items-center gap-1.5"
          >
            <select
              aria-label="Pilih aset analisis regime"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="wt-select !h-8 font-mono text-[11px]"
            >
              <option value="^JKSE">^JKSE (IHSG Benchmark)</option>
              <option value={activeSymbol}>{activeSymbol} (Simbol Aktif)</option>
              {stocks.slice(0, 25).map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
            </select>
            <select
              aria-label="Timeframe regime"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as typeof timeframe)}
              className="wt-select !h-8 text-[11px]"
            >
              <option value="1D">1D</option>
              <option value="1W">1W</option>
              <option value="1M">1M</option>
            </select>
            <input
              aria-label="Tanggal mulai regime"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="wt-input !h-8 font-mono text-[11px]"
            />
            <input
              aria-label="Tanggal akhir regime"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="wt-input !h-8 font-mono text-[11px]"
            />
            <button
              type="submit"
              disabled={loading}
              className="wt-btn-primary !h-8 !px-3 text-[11px] font-semibold"
              data-testid="run-market-regime-btn"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{loading ? 'Menganalisis...' : 'Deteksi Regime'}</span>
            </button>
          </form>
        }
      />

      {!latestMarketRegime ? (
        <Panel className="p-8">
          <EmptyState
            title="Memuat Analisis Market Regime..."
            description="Menghitung indikator struktural ADX, Hurst, Shannon Entropy, dan probabilitas HMM 2-State."
          />
        </Panel>
      ) : (
        <>
          <MetricStrip
            columns={6}
            items={[
              {
                label: 'Regime Aktif',
                value: latestMarketRegime.currentRegime,
                subValue: `Keyakinan ${latestMarketRegime.confidencePct.toFixed(1)}%`,
                tone: REGIME_TONES[latestMarketRegime.currentRegime] ?? 'neutral',
              },
              {
                label: 'HMM Calm vs Stress',
                value: `${latestMarketRegime.hmmCalmProbPct.toFixed(0)}% / ${latestMarketRegime.hmmStressProbPct.toFixed(0)}%`,
                tone: latestMarketRegime.hmmStressProbPct >= 55 ? 'negative' : 'positive',
              },
              {
                label: 'ADX / Slope MA',
                value: `${(ci?.adx ?? 0).toFixed(1)} · ${(ci?.maSlopePct ?? 0) >= 0 ? '+' : ''}${(ci?.maSlopePct ?? 0).toFixed(2)}%`,
              },
              {
                label: 'Hurst / Entropy',
                value: `${(ci?.hurst ?? 0.5).toFixed(2)} · ${(ci?.entropy ?? 2.0).toFixed(2)} bit`,
                subValue: (ci?.hurst ?? 0.5) >= 0.55 ? 'Persisten Tren' : 'Mean-Rev/Acak',
              },
              {
                label: 'Volatilitas / ATR%',
                value: `${(ci?.volatilityPct ?? 0).toFixed(1)}% / ${(ci?.atrPct ?? 0).toFixed(2)}%`,
              },
              {
                label: 'RVOL / Change-Pt Z',
                value: `${(ci?.rvol ?? 1).toFixed(2)}x · Z=${(ci?.changePointZ ?? 0).toFixed(2)}`,
                tone: (ci?.changePointZ ?? 0) >= 2.0 ? 'warning' : 'neutral',
              },
            ]}
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <Panel className="xl:col-span-8 p-3.5 space-y-2">
              <SectionHeader
                title={`Timeline Regime Pasar & Probabilitas HMM (${symbol})`}
                actions={
                  <StatusTextBadge
                    label={latestMarketRegime.currentRegime}
                    tone={REGIME_TONES[latestMarketRegime.currentRegime] ?? 'neutral'}
                  />
                }
              />
              <EChartBox option={timelineOption} height={290} />
              <ChartPatternCaption
                text={latestMarketRegime.insightEngine?.chartNarratives?.timeline}
                label="Narasi Timeline Regime"
              />
            </Panel>

            <Panel className="xl:col-span-4 p-3.5 space-y-2.5 text-xs">
              <SectionHeader title="Karakteristik & Strategi Sesuai Rezim" />
              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">
                {latestMarketRegime.characteristics}
              </p>

              <div className="p-2.5 rounded border border-[#16A34A]/30 bg-[#16A34A]/5 space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-[#166534] dark:text-[#22C55E]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Strategi Cocok Saat Ini</span>
                </div>
                <ul className="list-disc pl-4 text-[11px] space-y-0.5 text-[var(--wt-text)]">
                  {latestMarketRegime.suitableStrategies.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="p-2.5 rounded border border-[#EF4444]/30 bg-[#EF4444]/5 space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-[#B91C1C] dark:text-[#F87171]">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Strategi Berisiko / Hindari</span>
                </div>
                <ul className="list-disc pl-4 text-[11px] space-y-0.5 text-[var(--wt-text)]">
                  {latestMarketRegime.riskyStrategies.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-[var(--wt-blue)]">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Checklist Konfirmasi & Pemicu Transisi</span>
                </div>
                <ul className="list-disc pl-4 text-[10.5px] space-y-0.5 text-[var(--wt-muted)]">
                  {latestMarketRegime.confirmationChecklist.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                  {latestMarketRegime.transitionTriggers.map((t) => (
                    <li key={t} className="text-[#92400E] dark:text-[#FBBF24]">
                      Transisi: {t}
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Distribusi Frekuensi 10 Kategori Rezim" />
              <FinancialTable
                rows={latestMarketRegime.distribution}
                rowKey={(r) => r.regime}
                columns={[
                  {
                    key: 'reg',
                    label: 'Kategori Rezim',
                    render: (r) => (
                      <StatusTextBadge
                        label={r.regime}
                        tone={REGIME_TONES[r.regime] ?? 'neutral'}
                      />
                    ),
                  },
                  {
                    key: 'bars',
                    label: 'Jumlah Bar',
                    align: 'right',
                    render: (r) => <span className="font-mono">{r.bars}</span>,
                    sortValue: (r) => r.bars,
                  },
                  {
                    key: 'pct',
                    label: 'Porsi Waktu %',
                    align: 'right',
                    render: (r) => <strong className="font-mono">{r.pct.toFixed(1)}%</strong>,
                    sortValue: (r) => r.pct,
                  },
                ]}
              />
            </Panel>

            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Matriks Probabilitas Transisi Rezim Empiris" />
              <FinancialTable
                rows={latestMarketRegime.transitionMatrix}
                rowKey={(r) => r.from}
                columns={[
                  {
                    key: 'from',
                    label: 'Dari Rezim',
                    render: (r) => <strong className="font-mono text-[11px]">{r.from}</strong>,
                  },
                  {
                    key: 'obs',
                    label: 'Obs',
                    align: 'right',
                    render: (r) => <span className="font-mono">{r.observations}</span>,
                  },
                  {
                    key: 'next',
                    label: 'Transisi Berikutnya (Probabilitas)',
                    render: (r) => (
                      <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono">
                        {r.transitions.map((tr) => (
                          <span
                            key={tr.to}
                            className="px-1.5 py-0.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]"
                          >
                            {tr.to}: <strong>{tr.pct.toFixed(0)}%</strong>
                          </span>
                        ))}
                      </div>
                    ),
                  },
                ]}
              />
            </Panel>
          </div>

          <QuantInsightPanel
            insight={latestMarketRegime.insightEngine}
            title="Market Regime Quantitative Intelligence"
            testId="market-regime-insight-panel"
          />

          <Panel className="p-2.5 flex items-start gap-2 text-[11px] text-[var(--wt-muted)]">
            <Info className="w-4 h-4 text-[var(--wt-blue)] shrink-0 mt-0.5" />
            <span>{latestMarketRegime.caveat}</span>
          </Panel>
        </>
      )}
    </div>
  );
}
