import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  useQuantLab,
  type OptimizationResultV2,
  type WalkForwardResultV2,
} from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { ChartPatternCaption, QuantInsightPanel } from '../../components/quant/QuantInsightPanel.tsx';
import {
  EChartBox,
  EmptyState,
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatPct } from '../../lib/finance.ts';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { computeBacktestOverfittingMetrics } from '../../lib/phase2Quantitative.ts';

export function OptimizationPage() {
  const navigate = useNavigate();
  const { notify } = useTerminal();
  const {
    activeStrategy,
    setActiveStrategy,
    activeBacktest,
    latestOptimization,
    setLatestOptimization,
    apiV1Fetch,
    runBacktestV2,
  } = useQuantLab();

  const [method, setMethod] = useState<'GRID' | 'RANDOM' | 'BAYESIAN' | 'GENETIC'>('GRID');
  const [objective, setObjective] = useState<
    'SHARPE_RATIO' | 'CAGR' | 'CALMAR_RATIO' | 'SORTINO_RATIO' | 'PROFIT_FACTOR' | 'MULTI_OBJECTIVE'
  >('SHARPE_RATIO');
  const [universe, setUniverse] = useState('LQ45');
  const [fastMin, setFastMin] = useState(5);
  const [fastMax, setFastMax] = useState(25);
  const [fastStep, setFastStep] = useState(5);
  const [slowMin, setSlowMin] = useState(25);
  const [slowMax, setSlowMax] = useState(65);
  const [slowStep, setSlowStep] = useState(10);
  const [running, setRunning] = useState(false);

  const handleRunOptimization = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const res = await apiV1Fetch<OptimizationResultV2>('/optimization/run', {
        method: 'POST',
        body: JSON.stringify({
          name: `Optimasi ${activeStrategy.name}`,
          method,
          objectiveMetric: objective,
          maxCombinations: 60,
          universe,
          strategyType: 'MA_CROSSOVER',
          strategyDsl: activeStrategy,
          paramGrid: {
            fastPeriod: { min: fastMin, max: fastMax, step: fastStep },
            slowPeriod: { min: slowMin, max: slowMax, step: slowStep },
          },
        }),
      });
      setLatestOptimization(res);
      notify('success', `Optimasi selesai: ${res.candidatesEvaluated} kombinasi parameter dievaluasi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan optimasi.');
    } finally {
      setRunning(false);
    }
  };

  const heatmapOption = useMemo<EChartsCoreOption>(() => {
    const hm = latestOptimization?.heatmap;
    if (!hm || hm.cells.length === 0) return {};
    const scores = hm.cells.map((c) => c[2]);
    const minVal = Math.min(...scores);
    const maxVal = Math.max(...scores);
    return {
      tooltip: { position: 'top' },
      grid: { top: 20, right: 20, bottom: 50, left: 60 },
      xAxis: { type: 'category', data: hm.xLabels, name: hm.xParam, nameLocation: 'middle', nameGap: 26 },
      yAxis: { type: 'category', data: hm.yLabels, name: hm.yParam },
      visualMap: {
        min: minVal,
        max: maxVal > minVal ? maxVal : minVal + 1,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        inRange: { color: ['#EF4444', '#F59E0B', '#16A34A'] },
      },
      series: [
        {
          name: latestOptimization?.objectiveMetric ?? 'Score',
          type: 'heatmap',
          data: hm.cells,
          label: { show: true, fontSize: 10 },
        },
      ],
    };
  }, [latestOptimization]);

  const sensitivityOption = useMemo<EChartsCoreOption>(() => {
    const sens = latestOptimization?.sensitivity ?? [];
    if (sens.length === 0) return {};
    return {
      grid: { top: 28, right: 20, bottom: 28, left: 52 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: sens.map((s) => s.paramValue) },
      yAxis: { type: 'value' },
      series: [
        { name: 'Avg Objective Score', type: 'bar', data: sens.map((s) => s.avgScore), itemStyle: { color: '#3B82F6' } },
        { name: 'Peak Score', type: 'line', data: sens.map((s) => s.maxScore), lineStyle: { color: '#16A34A', width: 2 } },
      ],
    };
  }, [latestOptimization]);

  const overfitAuditOpt = useMemo(() => {
    if (!latestOptimization) return null;
    const curve = activeBacktest?.equityCurve ?? [];
    const dailyRets: number[] = [];
    for (let i = 1; i < curve.length; i++) {
      const p0 = curve[i - 1].portfolioValue;
      const p1 = curve[i].portfolioValue;
      if (p0 > 0 && p1 > 0) dailyRets.push(p1 / p0 - 1);
    }
    return computeBacktestOverfittingMetrics({
      dailyReturns: dailyRets,
      trialsCount: Math.max(1, latestOptimization.candidatesEvaluated),
      numTrades: latestOptimization.best?.numTrades ?? 0,
      candidateSharpes: latestOptimization.results.map((r) => r.sharpeRatio),
    });
  }, [latestOptimization, activeBacktest]);

  const applyBestAndRun = async (params: Record<string, number>) => {
    const updatedDsl = JSON.parse(JSON.stringify(activeStrategy)) as typeof activeStrategy;
    for (const grp of [...updatedDsl.entryRules, ...updatedDsl.exitRules]) {
      for (const c of grp.conditions) {
        if (c.left.kind === 'INDICATOR' && c.left.paramAlias && params[c.left.paramAlias] !== undefined) {
          c.left.params = { ...(c.left.params ?? {}), period: params[c.left.paramAlias] };
        }
        if (c.right?.kind === 'INDICATOR' && c.right.paramAlias && params[c.right.paramAlias] !== undefined) {
          c.right.params = { ...(c.right.params ?? {}), period: params[c.right.paramAlias] };
        }
      }
    }
    setActiveStrategy(updatedDsl);
    const bt = await runBacktestV2({
      name: `${updatedDsl.name} (Optimized)`,
      mode: 'MULTI_ASSET',
      strategyType: updatedDsl.category,
      strategyDsl: updatedDsl,
      universe: universe as 'LQ45' | 'IDX30' | 'BLUE_CHIP',
      strategyParams: params,
      executionTiming: 'NEXT_BAR_OPEN',
    });
    if (bt) navigate('/quant-lab/backtesting');
  };

  return (
    <div className="space-y-3" data-testid="quant-optimization-page">
      <QuantLabChrome
        title="Strategy Optimization Engine (Grid · Random · Bayesian)"
        subtitle="Pencarian parameter optimal secara sistematis dengan peta panas 2D, kurva sensitivitas untuk mendeteksi plateau vs overfitting spike, serta penerapan satu-klik."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader title="Konfigurasi Pencarian Parameter" />
          <form onSubmit={handleRunOptimization} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="opt-method" className="block text-[10px] text-[var(--wt-muted)] mb-1">Metode Optimasi</label>
                <select id="opt-method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="wt-select w-full !h-8 text-[11px]">
                  <option value="GRID">Grid Search</option>
                  <option value="RANDOM">Random Search</option>
                  <option value="BAYESIAN">Bayesian Adaptive</option>
                  <option value="GENETIC">Genetic Algorithm (Evolusioner)</option>
                </select>
              </div>
              <div>
                <label htmlFor="opt-objective" className="block text-[10px] text-[var(--wt-muted)] mb-1">Fungsi Objektif</label>
                <select id="opt-objective" value={objective} onChange={(e) => setObjective(e.target.value as typeof objective)} className="wt-select w-full !h-8 text-[11px]">
                  <option value="SHARPE_RATIO">Sharpe Ratio</option>
                  <option value="CAGR">CAGR (%)</option>
                  <option value="CALMAR_RATIO">Calmar Ratio</option>
                  <option value="SORTINO_RATIO">Sortino Ratio</option>
                  <option value="MULTI_OBJECTIVE">Multi-Objective Score</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="opt-universe" className="block text-[10px] text-[var(--wt-muted)] mb-1">Universe BEI</label>
              <select id="opt-universe" value={universe} onChange={(e) => setUniverse(e.target.value)} className="wt-select w-full !h-8 text-[11px]">
                <option value="LQ45">LQ45</option>
                <option value="IDX30">IDX30</option>
                <option value="BLUE_CHIP">Blue Chip</option>
              </select>
            </div>

            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-2">
              <div className="text-[10.5px] font-semibold">Rentang Fast Period (EMA / Lookback)</div>
              <div className="grid grid-cols-3 gap-1.5">
                <input aria-label="Fast period minimum" type="number" min={2} value={fastMin} onChange={(e) => setFastMin(Number(e.target.value))} className="wt-input !h-7 font-mono text-[11px]" placeholder="Min" />
                <input aria-label="Fast period maksimum" type="number" min={5} value={fastMax} onChange={(e) => setFastMax(Number(e.target.value))} className="wt-input !h-7 font-mono text-[11px]" placeholder="Max" />
                <input aria-label="Fast period step" type="number" min={1} value={fastStep} onChange={(e) => setFastStep(Number(e.target.value))} className="wt-input !h-7 font-mono text-[11px]" placeholder="Step" />
              </div>
            </div>

            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-2">
              <div className="text-[10.5px] font-semibold">Rentang Slow Period</div>
              <div className="grid grid-cols-3 gap-1.5">
                <input aria-label="Slow period minimum" type="number" min={10} value={slowMin} onChange={(e) => setSlowMin(Number(e.target.value))} className="wt-input !h-7 font-mono text-[11px]" placeholder="Min" />
                <input aria-label="Slow period maksimum" type="number" min={15} value={slowMax} onChange={(e) => setSlowMax(Number(e.target.value))} className="wt-input !h-7 font-mono text-[11px]" placeholder="Max" />
                <input aria-label="Slow period step" type="number" min={1} value={slowStep} onChange={(e) => setSlowStep(Number(e.target.value))} className="wt-input !h-7 font-mono text-[11px]" placeholder="Step" />
              </div>
            </div>

            <button type="submit" disabled={running} className="wt-btn-primary w-full !h-9 justify-center text-xs font-semibold">
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Mengevaluasi Kombinasi...' : 'Jalankan Optimasi'}</span>
            </button>
          </form>
        </Panel>

        <div className="xl:col-span-8 space-y-3">
          {!latestOptimization ? (
            <Panel className="p-8">
              <EmptyState title="Belum Ada Hasil Optimasi" description="Tentukan metode pencarian dan rentang parameter, lalu klik Jalankan Optimasi." />
            </Panel>
          ) : (
            <>
              {latestOptimization.best && (
                <MetricStrip
                  columns={5}
                  items={[
                    {
                      label: 'Parameter Optimal',
                      value: Object.entries(latestOptimization.best.params).map(([k, v]) => `${k}=${v}`).join(' · '),
                      subValue: `${latestOptimization.candidatesEvaluated} kandidat diuji`,
                    },
                    { label: 'Skor Objektif', value: latestOptimization.best.score.toFixed(3), tone: 'positive' },
                    { label: 'Sharpe Optimal', value: latestOptimization.best.sharpeRatio.toFixed(2), tone: latestOptimization.best.sharpeRatio >= 1 ? 'positive' : 'neutral' },
                    { label: 'Return Total', value: formatPct(latestOptimization.best.totalReturnPct), tone: latestOptimization.best.totalReturnPct >= 0 ? 'positive' : 'negative' },
                    { label: 'Max Drawdown', value: formatPct(latestOptimization.best.maxDrawdownPct), tone: 'warning' },
                  ]}
                />
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Panel className="p-3.5 space-y-2">
                  <SectionHeader
                    title="Heatmap Parameter 2D"
                    actions={
                      latestOptimization.best && (
                        <button
                          type="button"
                          onClick={() => void applyBestAndRun(latestOptimization.best!.params)}
                          className="wt-btn-primary !h-7 !px-2.5 text-[10.5px]"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Terapkan Parameter Terbaik</span>
                        </button>
                      )
                    }
                  />
                  <EChartBox option={heatmapOption} height={260} empty={!latestOptimization.heatmap} />
                  <ChartPatternCaption text={latestOptimization.insightEngine?.chartNarratives?.heatmap} label="Interpretasi Heatmap" />
                </Panel>

                <Panel className="p-3.5 space-y-2">
                  <SectionHeader title="Sensitivitas Parameter Utama" meta={['Cari plateau stabil untuk hindari overfitting']} />
                  <EChartBox option={sensitivityOption} height={260} />
                  <ChartPatternCaption text={latestOptimization.insightEngine?.chartNarratives?.sensitivity} label="Interpretasi Sensitivitas" />
                </Panel>
              </div>

              {latestOptimization.robustnessZone && (
                <Panel className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[var(--wt-text)]">
                      Zona Stabilitas Parameter (Top-5 Avg {latestOptimization.robustnessZone.top5AvgScore.toFixed(3)} · Std {latestOptimization.robustnessZone.top5StdScore.toFixed(3)})
                    </div>
                    <div className="text-[11px] text-[var(--wt-muted)]">
                      {latestOptimization.robustnessZone.recommendedRangeSummary}
                      {latestOptimization.robustnessZone.warning ? ` — ${latestOptimization.robustnessZone.warning}` : ''}
                    </div>
                  </div>
                  {latestOptimization.overfittingRisk && (
                    <StatusTextBadge
                      label={`OVERFIT RISK: ${latestOptimization.overfittingRisk}`}
                      tone={latestOptimization.overfittingRisk === 'LOW' ? 'positive' : latestOptimization.overfittingRisk === 'MODERATE' ? 'warning' : 'negative'}
                    />
                  )}
                </Panel>
              )}
            </>
          )}
        </div>
      </div>

      {overfitAuditOpt && (
        <Panel className="p-3.5 space-y-2.5" data-testid="optimization-psr-dsr-audit">
          <SectionHeader
            title="Audit Anti-Overfitting Statistik (PSR · Deflated Sharpe · PBO)"
            meta={[
              `${overfitAuditOpt.trialsCount} Percobaan Parameter`,
              `Sampel: ${overfitAuditOpt.sampleAdequacy}`,
            ]}
            actions={
              <StatusTextBadge
                label={overfitAuditOpt.overfitVerdict}
                tone={
                  overfitAuditOpt.overfitVerdict === 'ROBUST'
                    ? 'positive'
                    : overfitAuditOpt.overfitVerdict === 'HIGH_OVERFIT_RISK'
                      ? 'negative'
                      : 'warning'
                }
              />
            }
          />
          <MetricStrip
            columns={5}
            items={[
              {
                label: 'Probabilistic Sharpe (PSR)',
                value:
                  overfitAuditOpt.probabilisticSharpeRatioPct !== null
                    ? `${overfitAuditOpt.probabilisticSharpeRatioPct.toFixed(1)}%`
                    : 'N/A',
                subValue: `${overfitAuditOpt.observations} bar observasi`,
              },
              {
                label: 'Deflated Sharpe (DSR)',
                value:
                  overfitAuditOpt.deflatedSharpeRatioPct !== null
                    ? `${overfitAuditOpt.deflatedSharpeRatioPct.toFixed(1)}%`
                    : 'N/A',
                tone:
                  (overfitAuditOpt.deflatedSharpeRatioPct ?? 0) >= 80
                    ? 'positive'
                    : (overfitAuditOpt.deflatedSharpeRatioPct ?? 0) >= 50
                      ? 'warning'
                      : 'negative',
                subValue:
                  overfitAuditOpt.expectedMaxSharpeNullAnnual !== null
                    ? `Ambang null: ${overfitAuditOpt.expectedMaxSharpeNullAnnual.toFixed(2)}`
                    : undefined,
              },
              {
                label: 'Prob. Overfitting (PBO)',
                value:
                  overfitAuditOpt.probabilityOfBacktestOverfittingPct !== null
                    ? `${overfitAuditOpt.probabilityOfBacktestOverfittingPct.toFixed(1)}%`
                    : 'N/A',
                tone:
                  (overfitAuditOpt.probabilityOfBacktestOverfittingPct ?? 100) < 30
                    ? 'positive'
                    : 'warning',
              },
              {
                label: 'Skewness / Ex. Kurtosis',
                value: `${overfitAuditOpt.skewness.toFixed(2)} / ${overfitAuditOpt.excessKurtosis.toFixed(2)}`,
                subValue: 'Koreksi non-normalitas',
              },
              {
                label: 'Kelayakan Sampel',
                value: overfitAuditOpt.sampleAdequacy,
                tone: overfitAuditOpt.sampleAdequacy === 'ADEQUATE' ? 'positive' : 'warning',
              },
            ]}
          />
          <p className="text-[11px] text-[var(--wt-muted)]">{overfitAuditOpt.explanation}</p>
        </Panel>
      )}

      {latestOptimization && (
        <QuantInsightPanel
          insight={latestOptimization.insightEngine}
          title="Optimization Decision Intelligence"
          testId="optimization-insight-panel"
        />
      )}

      {latestOptimization && (
        <Panel className="p-3.5 space-y-2">
          <SectionHeader title="Peringkat Kandidat Parameter" />
          <FinancialTable
            rows={latestOptimization.results}
            rowKey={(r) => JSON.stringify(r.params)}
            onRowClick={(r) => void applyBestAndRun(r.params)}
            maxHeightClass="max-h-[300px]"
            columns={[
              { key: 'params', label: 'Parameter', render: (r) => <span className="font-mono font-semibold">{Object.entries(r.params).map(([k, v]) => `${k}=${v}`).join(', ')}</span> },
              { key: 'score', label: 'Objective Score', align: 'right', render: (r) => <strong className="font-mono text-[var(--wt-blue)]">{r.score.toFixed(3)}</strong>, sortValue: (r) => r.score },
              { key: 'ret', label: 'Return %', align: 'right', render: (r) => <span className={`font-mono ${r.totalReturnPct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatPct(r.totalReturnPct)}</span>, sortValue: (r) => r.totalReturnPct },
              { key: 'sharpe', label: 'Sharpe', align: 'right', render: (r) => <span className="font-mono">{r.sharpeRatio.toFixed(2)}</span>, sortValue: (r) => r.sharpeRatio },
              { key: 'dd', label: 'Max DD', align: 'right', render: (r) => <span className="font-mono text-[#B91C1C] dark:text-[#F87171]">{formatPct(r.maxDrawdownPct)}</span>, sortValue: (r) => r.maxDrawdownPct },
              { key: 'wr', label: 'Win Rate', align: 'right', render: (r) => <span className="font-mono">{r.winRatePct.toFixed(1)}%</span>, sortValue: (r) => r.winRatePct },
              { key: 'trades', label: 'Trades', align: 'right', render: (r) => <span className="font-mono">{r.numTrades}</span>, sortValue: (r) => r.numTrades },
            ]}
          />
        </Panel>
      )}
    </div>
  );
}

export function WalkForwardPage() {
  const { notify } = useTerminal();
  const { activeStrategy, activeBacktest, latestWalkForward, setLatestWalkForward, apiV1Fetch } = useQuantLab();

  const [windowMode, setWindowMode] = useState<'ROLLING' | 'EXPANDING'>('ROLLING');
  const [foldsCount, setFoldsCount] = useState(4);
  const [objective, setObjective] = useState<'SHARPE_RATIO' | 'CAGR' | 'CALMAR_RATIO' | 'SORTINO_RATIO'>('SHARPE_RATIO');
  const [universe, setUniverse] = useState('LQ45');
  const [running, setRunning] = useState(false);

  const handleRunWf = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const res = await apiV1Fetch<WalkForwardResultV2>('/walk-forward/run', {
        method: 'POST',
        body: JSON.stringify({
          name: `Walk-Forward ${activeStrategy.name}`,
          windowMode,
          foldsCount,
          objectiveMetric: objective,
          universe,
          strategyType: 'MA_CROSSOVER',
          strategyDsl: activeStrategy,
          paramGrid: {
            fastPeriod: [8, 12, 16, 20],
            slowPeriod: [26, 40, 55],
          },
        }),
      });
      setLatestWalkForward(res);
      notify('success', `Analisis Walk-Forward ${res.foldsCount} fold selesai.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Walk-Forward analysis gagal.');
    } finally {
      setRunning(false);
    }
  };

  const wfChartOption = useMemo<EChartsCoreOption>(() => {
    const folds = latestWalkForward?.folds ?? [];
    if (folds.length === 0) return {};
    return {
      grid: { top: 28, right: 18, bottom: 26, left: 48 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: folds.map((f) => `Fold ${f.fold}`) },
      yAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${v}%` } },
      series: [
        { name: 'In-Sample Return %', type: 'bar', data: folds.map((f) => f.inSampleReturnPct), itemStyle: { color: '#3B82F6' } },
        { name: 'Validation Return %', type: 'bar', data: folds.map((f) => f.validationReturnPct), itemStyle: { color: '#F59E0B' } },
        { name: 'Out-of-Sample Return %', type: 'bar', data: folds.map((f) => f.outOfSampleReturnPct), itemStyle: { color: '#16A34A' } },
      ],
    };
  }, [latestWalkForward]);

  return (
    <div className="space-y-3" data-testid="quant-walk-forward-page">
      <QuantLabChrome
        title="Walk-Forward Analysis & Overfitting Guard"
        subtitle="Validasi ketahanan strategi pada data Out-of-Sample melalui jendela bergeser (Rolling) atau meluas (Expanding) dengan metrik stabilitas parameter."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader title="Konfigurasi Multi-Fold WFA" />
          <form onSubmit={handleRunWf} className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="wf-mode" className="block text-[10px] text-[var(--wt-muted)] mb-1">Mode Jendela</label>
              <select id="wf-mode" value={windowMode} onChange={(e) => setWindowMode(e.target.value as typeof windowMode)} className="wt-select w-full !h-8 text-[11px]">
                <option value="ROLLING">Rolling Window (Adaptif Rezim)</option>
                <option value="EXPANDING">Expanding Window (Anchored)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="wf-folds" className="block text-[10px] text-[var(--wt-muted)] mb-1">Jumlah Fold</label>
                <input id="wf-folds" type="number" min={2} max={8} value={foldsCount} onChange={(e) => setFoldsCount(Number(e.target.value) || 4)} className="wt-input w-full !h-8 font-mono text-[11px]" />
              </div>
              <div>
                <label htmlFor="wf-universe" className="block text-[10px] text-[var(--wt-muted)] mb-1">Universe</label>
                <select id="wf-universe" value={universe} onChange={(e) => setUniverse(e.target.value)} className="wt-select w-full !h-8 text-[11px]">
                  <option value="LQ45">LQ45</option>
                  <option value="IDX30">IDX30</option>
                  <option value="BLUE_CHIP">Blue Chip</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="wf-objective" className="block text-[10px] text-[var(--wt-muted)] mb-1">Objektif Optimasi per Fold</label>
              <select id="wf-objective" value={objective} onChange={(e) => setObjective(e.target.value as typeof objective)} className="wt-select w-full !h-8 text-[11px]">
                <option value="SHARPE_RATIO">Sharpe Ratio</option>
                <option value="CAGR">CAGR (%)</option>
                <option value="CALMAR_RATIO">Calmar Ratio</option>
                <option value="SORTINO_RATIO">Sortino Ratio</option>
              </select>
            </div>
            <button type="submit" disabled={running} className="wt-btn-primary w-full !h-9 justify-center text-xs font-semibold">
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Menjalankan Walk-Forward...' : 'Jalankan Walk-Forward'}</span>
            </button>
          </form>
        </Panel>

        <div className="xl:col-span-8 space-y-3">
          {!latestWalkForward ? (
            <Panel className="p-8">
              <EmptyState title="Belum Ada Hasil Walk-Forward" description="Pilih mode Rolling atau Expanding lalu jalankan evaluasi IS / Validation / OOS." />
            </Panel>
          ) : (
            <>
              <MetricStrip
                columns={5}
                items={[
                  { label: 'Rata-rata IS Return', value: formatPct(latestWalkForward.summary.avgInSampleReturnPct), subValue: `Sharpe ${latestWalkForward.summary.avgInSampleSharpe}` },
                  { label: 'Rata-rata OOS Return', value: formatPct(latestWalkForward.summary.avgOutOfSampleReturnPct), subValue: `Sharpe ${latestWalkForward.summary.avgOutOfSampleSharpe}`, tone: latestWalkForward.summary.avgOutOfSampleReturnPct >= 0 ? 'positive' : 'negative' },
                  { label: 'Stabilitas Parameter', value: `${latestWalkForward.summary.parameterStabilityPct}%`, tone: latestWalkForward.summary.parameterStabilityPct >= 60 ? 'positive' : 'warning' },
                  { label: 'WFA Efficiency', value: `${latestWalkForward.summary.efficiencyRatio.toFixed(2)}x`, subValue: 'OOS / IS Sharpe' },
                  {
                    label: 'Risiko Overfitting',
                    value: latestWalkForward.summary.overfittingRisk,
                    tone: latestWalkForward.summary.overfittingRisk === 'LOW' ? 'positive' : latestWalkForward.summary.overfittingRisk === 'MODERATE' ? 'warning' : 'negative',
                  },
                ]}
              />

              {latestWalkForward.summary.warnings.length > 0 && (
                <Panel className="p-2.5 flex items-center gap-2 text-xs text-[#92400E] dark:text-[#F59E0B]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{latestWalkForward.summary.warnings.join(' · ')}</span>
                </Panel>
              )}

              <Panel className="p-3.5 space-y-2">
                <SectionHeader
                  title="Perbandingan In-Sample, Validation, dan Out-of-Sample per Fold"
                  actions={
                    <StatusTextBadge
                      label={`OVERFIT: ${latestWalkForward.summary.overfittingRisk}`}
                      tone={latestWalkForward.summary.overfittingRisk === 'LOW' ? 'positive' : latestWalkForward.summary.overfittingRisk === 'MODERATE' ? 'warning' : 'negative'}
                    />
                  }
                />
                <EChartBox option={wfChartOption} height={260} />
                <ChartPatternCaption text={latestWalkForward.insightEngine?.chartNarratives?.foldsBar} label="Interpretasi Fold IS/Val/OOS" />
              </Panel>
            </>
          )}
        </div>
      </div>

      {latestWalkForward && (() => {
        const curve = activeBacktest?.equityCurve ?? [];
        const dailyRets: number[] = [];
        for (let i = 1; i < curve.length; i++) {
          if (curve[i - 1].portfolioValue > 0 && curve[i].portfolioValue > 0) {
            dailyRets.push(curve[i].portfolioValue / curve[i - 1].portfolioValue - 1);
          }
        }
        const wfAudit = computeBacktestOverfittingMetrics({
          dailyReturns: dailyRets,
          trialsCount: latestWalkForward.foldsCount * 12,
          inSampleSharpe: latestWalkForward.summary.avgInSampleSharpe,
          outOfSampleSharpe: latestWalkForward.summary.avgOutOfSampleSharpe,
          foldIsScores: latestWalkForward.folds.map((f) => f.inSampleReturnPct),
          foldOosScores: latestWalkForward.folds.map((f) => f.outOfSampleSharpe),
        });
        return (
          <Panel className="p-3.5 space-y-2.5" data-testid="walk-forward-psr-dsr-pbo">
            <SectionHeader
              title="Validasi Out-of-Sample PSR · DSR · PBO Lintas Fold"
              meta={[
                `${latestWalkForward.foldsCount} Fold (${latestWalkForward.windowMode})`,
                `Degradasi OOS/IS: ${wfAudit.oosDegradationRatio !== null ? `${wfAudit.oosDegradationRatio.toFixed(2)}x` : '—'}`,
              ]}
              actions={
                <StatusTextBadge
                  label={`PBO: ${wfAudit.probabilityOfBacktestOverfittingPct !== null ? `${wfAudit.probabilityOfBacktestOverfittingPct.toFixed(1)}%` : 'N/A'}`}
                  tone={(wfAudit.probabilityOfBacktestOverfittingPct ?? 100) < 35 ? 'positive' : 'warning'}
                />
              }
            />
            <p className="text-[11px] text-[var(--wt-muted)]">
              {wfAudit.explanation} {wfAudit.warnings.length > 0 ? `(${wfAudit.warnings.join(' · ')})` : ''}
            </p>
          </Panel>
        );
      })()}

      {latestWalkForward && (
        <QuantInsightPanel
          insight={latestWalkForward.insightEngine}
          title="Walk-Forward Overfitting Intelligence"
          testId="walk-forward-insight-panel"
        />
      )}

      {latestWalkForward && (
        <Panel className="p-3.5 space-y-2">
          <SectionHeader title="Rincian Fold Walk-Forward" />
          <FinancialTable
            rows={latestWalkForward.folds}
            rowKey={(r) => String(r.fold)}
            columns={[
              { key: 'fold', label: 'Fold', render: (r) => <strong className="font-mono">Fold {r.fold}</strong>, sortValue: (r) => r.fold },
              { key: 'is', label: 'In-Sample', render: (r) => <span className="font-mono text-[10.5px]">{r.inSamplePeriod}</span> },
              { key: 'oos', label: 'Out-of-Sample', render: (r) => <span className="font-mono text-[10.5px]">{r.outOfSamplePeriod}</span> },
              { key: 'params', label: 'Param Optimal', render: (r) => <span className="font-mono">{Object.entries(r.optimalParams).map(([k, v]) => `${k}=${v}`).join(', ')}</span> },
              { key: 'isRet', label: 'IS Ret', align: 'right', render: (r) => <span className="font-mono">{formatPct(r.inSampleReturnPct)}</span>, sortValue: (r) => r.inSampleReturnPct },
              { key: 'valRet', label: 'Val Ret', align: 'right', render: (r) => <span className="font-mono">{formatPct(r.validationReturnPct)}</span>, sortValue: (r) => r.validationReturnPct },
              { key: 'oosRet', label: 'OOS Ret', align: 'right', render: (r) => <strong className={`font-mono ${r.outOfSampleReturnPct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatPct(r.outOfSampleReturnPct)}</strong>, sortValue: (r) => r.outOfSampleReturnPct },
              { key: 'oosSh', label: 'OOS Sharpe', align: 'right', render: (r) => <span className="font-mono">{r.outOfSampleSharpe.toFixed(2)}</span>, sortValue: (r) => r.outOfSampleSharpe },
            ]}
          />
        </Panel>
      )}
    </div>
  );
}
