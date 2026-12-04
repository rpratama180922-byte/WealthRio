import React, { useMemo, useState } from 'react';
import { Play, Info } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab, type MonteCarloResultV2 } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import {
  EChartBox,
  EmptyState,
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';

export function MonteCarloPage() {
  const { notify } = useTerminal();
  const { activeBacktest, latestMonteCarlo, setLatestMonteCarlo, apiV1Fetch } = useQuantLab();

  const [method, setMethod] = useState<'TRADE_BOOTSTRAP' | 'RETURN_BOOTSTRAP'>('TRADE_BOOTSTRAP');
  const [iterations, setIterations] = useState(1000);
  const [ruinThresholdPct, setRuinThresholdPct] = useState(30);
  const [seed, setSeed] = useState(42);
  const [running, setRunning] = useState(false);

  const handleRunMc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBacktest) {
      notify('info', 'Jalankan Backtest terlebih dahulu sebagai sumber distribusi trade/return.');
      return;
    }
    setRunning(true);
    try {
      const tradeReturnsPct = activeBacktest.pairedTrades.map((t) => t.returnPct);
      const curve = activeBacktest.equityCurve;
      const dailyReturns: number[] = [];
      for (let i = 1; i < curve.length; i++) {
        if (curve[i - 1].portfolioValue > 0) {
          dailyReturns.push((curve[i].portfolioValue / curve[i - 1].portfolioValue) - 1);
        }
      }
      const res = await apiV1Fetch<MonteCarloResultV2>('/monte-carlo/run', {
        method: 'POST',
        body: JSON.stringify({
          backtestRunId: activeBacktest.persisted ? activeBacktest.id : undefined,
          method,
          iterations,
          initialCapital: activeBacktest.initialCapital || 100_000_000,
          ruinThresholdPct,
          seed,
          tradeReturnsPct,
          dailyReturns,
        }),
      });
      setLatestMonteCarlo(res);
      notify('success', `Simulasi Monte Carlo (${res.iterations} skenario) selesai.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan Monte Carlo.');
    } finally {
      setRunning(false);
    }
  };

  const fanChartOption = useMemo<EChartsCoreOption>(() => {
    const fan = latestMonteCarlo?.fanChart ?? [];
    if (fan.length === 0) return {};
    return {
      grid: { top: 28, right: 20, bottom: 26, left: 72 },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: fan.map((f) => `Step ${f.step}`) },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (v: number) => formatCompactIDR(v) },
      },
      series: [
        { name: 'P95 (Optimis)', type: 'line', showSymbol: false, lineStyle: { type: 'dashed', color: '#16A34A' }, data: fan.map((f) => f.p95) },
        { name: 'P75', type: 'line', showSymbol: false, lineStyle: { color: '#22C55E', width: 1.5 }, data: fan.map((f) => f.p75) },
        { name: 'P50 (Median)', type: 'line', showSymbol: false, lineStyle: { color: '#3B82F6', width: 2.5 }, data: fan.map((f) => f.p50) },
        { name: 'P25', type: 'line', showSymbol: false, lineStyle: { color: '#F59E0B', width: 1.5 }, data: fan.map((f) => f.p25) },
        { name: 'P5 (Ekor Buruk)', type: 'line', showSymbol: false, lineStyle: { type: 'dashed', color: '#EF4444' }, data: fan.map((f) => f.p5) },
      ],
    };
  }, [latestMonteCarlo]);

  const histOption = useMemo<EChartsCoreOption>(() => {
    const hist = latestMonteCarlo?.histogram ?? [];
    if (hist.length === 0) return {};
    return {
      grid: { top: 20, right: 16, bottom: 38, left: 44 },
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: hist.map((h) => formatCompactIDR((h.rangeStart + h.rangeEnd) / 2)),
        axisLabel: { rotate: 25, fontSize: 10 },
      },
      yAxis: { type: 'value' },
      series: [{ name: 'Frekuensi Simulasi', type: 'bar', data: hist.map((h) => h.count), itemStyle: { color: '#6C7CFF' } }],
    };
  }, [latestMonteCarlo]);

  return (
    <div className="space-y-3" data-testid="quant-monte-carlo-page">
      <QuantLabChrome
        title="Monte Carlo Bootstrap Stress Simulation"
        subtitle="Simulasi 1.000–10.000 jalur acak berbasis trade returns atau daily returns aktual untuk memetakan Risk of Ruin, distribusi drawdown, dan pita kepercayaan P5–P95."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader title="Parameter Bootstrap Monte Carlo" />
          <form onSubmit={handleRunMc} className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="mc-method" className="block text-[10px] text-[var(--wt-muted)] mb-1">Metode Resampling</label>
              <select id="mc-method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="wt-select w-full !h-8 text-[11px]">
                <option value="TRADE_BOOTSTRAP">Trade-Level Bootstrap</option>
                <option value="RETURN_BOOTSTRAP">Daily Return Bootstrap</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="mc-iterations" className="block text-[10px] text-[var(--wt-muted)] mb-1">Iterasi (100 - 10.000)</label>
                <select id="mc-iterations" value={iterations} onChange={(e) => setIterations(Number(e.target.value))} className="wt-select w-full !h-8 font-mono text-[11px]">
                  <option value={500}>500 runs</option>
                  <option value={1000}>1.000 runs</option>
                  <option value={2500}>2.500 runs</option>
                  <option value={5000}>5.000 runs</option>
                  <option value={10000}>10.000 runs</option>
                </select>
              </div>
              <div>
                <label htmlFor="mc-ruin" className="block text-[10px] text-[var(--wt-muted)] mb-1">Ambang Ruin (-% Modal)</label>
                <input id="mc-ruin" type="number" min={5} max={90} value={ruinThresholdPct} onChange={(e) => setRuinThresholdPct(Number(e.target.value) || 30)} className="wt-input w-full !h-8 font-mono text-[11px]" />
              </div>
            </div>
            <div>
              <label htmlFor="mc-seed" className="block text-[10px] text-[var(--wt-muted)] mb-1">Random Seed (Reproducibility)</label>
              <input id="mc-seed" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="wt-input w-full !h-8 font-mono text-[11px]" />
            </div>
            <button type="submit" disabled={running} className="wt-btn-primary w-full !h-9 justify-center text-xs font-semibold">
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Menjalankan Simulasi...' : 'Jalankan Monte Carlo'}</span>
            </button>
          </form>
        </Panel>

        <div className="xl:col-span-8 space-y-3">
          {!latestMonteCarlo ? (
            <Panel className="p-8">
              <EmptyState title="Belum Ada Simulasi Monte Carlo" description="Pastikan ada hasil backtest aktif lalu jalankan 1.000–10.000 iterasi bootstrap." />
            </Panel>
          ) : (
            <>
              <MetricStrip
                columns={5}
                items={[
                  { label: 'P50 Median Ekuitas', value: formatCompactIDR(latestMonteCarlo.percentiles.p50), subValue: `P5 ${formatCompactIDR(latestMonteCarlo.percentiles.p5)}`, tone: 'positive' },
                  { label: 'P95 Ekuitas Optimis', value: formatCompactIDR(latestMonteCarlo.percentiles.p95), tone: 'positive' },
                  { label: 'Risk of Ruin', value: `${latestMonteCarlo.riskOfRuinPct.toFixed(2)}%`, subValue: `Ekuitas <= -${latestMonteCarlo.ruinThresholdPct}%`, tone: latestMonteCarlo.riskOfRuinPct < 5 ? 'positive' : 'negative' },
                  { label: 'Prob. Rugi (< Modal)', value: `${latestMonteCarlo.probLossPct.toFixed(1)}%`, tone: latestMonteCarlo.probLossPct < 20 ? 'positive' : 'warning' },
                  { label: 'Prob. DD >20% / >30%', value: `${latestMonteCarlo.drawdownStats.probDD20Pct}% / ${latestMonteCarlo.drawdownStats.probDD30Pct}%`, subValue: `P95 MaxDD -${latestMonteCarlo.drawdownStats.p95MaxDDPct}%`, tone: 'warning' },
                ]}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Panel className="p-3.5 space-y-2">
                  <SectionHeader title="Fan Chart Persentil P5–P95" meta={[`${latestMonteCarlo.iterations} Iterasi`, latestMonteCarlo.method]} />
                  <EChartBox option={fanChartOption} height={260} />
                </Panel>
                <Panel className="p-3.5 space-y-2">
                  <SectionHeader title="Distribusi Ekuitas Akhir" />
                  <EChartBox option={histOption} height={260} />
                </Panel>
              </div>

              <Panel className="p-2.5 flex items-start gap-2 text-[11px] text-[var(--wt-muted)]">
                <Info className="w-4 h-4 text-[var(--wt-blue)] shrink-0 mt-0.5" />
                <span>{latestMonteCarlo.caveat}</span>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function PortfolioBacktestPage() {
  const { stocks } = useTerminal();
  const { activeBacktest, runningBacktest, runBacktestV2 } = useQuantLab();

  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII']);
  const [allocMethod, setAllocMethod] = useState<'EQUAL_WEIGHT' | 'RISK_PARITY' | 'FIXED_ALLOCATION' | 'VOLATILITY_TARGETING'>('RISK_PARITY');
  const [weights, setWeights] = useState<Record<string, number>>({ BBCA: 25, BBRI: 25, BMRI: 20, TLKM: 15, ASII: 15 });
  const [rebalance, setRebalance] = useState<'MONTHLY' | 'QUARTERLY' | 'WEEKLY'>('MONTHLY');
  const [targetVolPct, setTargetVolPct] = useState(15);

  const toggleSymbol = (sym: string) => {
    setSelectedSymbols((prev) =>
      prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym].slice(0, 10)
    );
  };

  const handleRunPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    await runBacktestV2({
      name: `Portofolio ${allocMethod} (${selectedSymbols.join(',')})`,
      mode: 'PORTFOLIO',
      strategyType: 'MOMENTUM',
      universe: 'CUSTOM',
      customSymbols: selectedSymbols,
      allocationMethod: allocMethod,
      targetVolatilityPct: targetVolPct,
      portfolioWeights: weights,
      rebalancingFrequency: rebalance,
      maxPositions: selectedSymbols.length,
      executionTiming: 'NEXT_BAR_OPEN',
    });
  };

  const corrOption = useMemo<EChartsCoreOption>(() => {
    const cm = activeBacktest?.correlationMatrix;
    if (!cm || cm.symbols.length === 0) return {};
    const cells: Array<[number, number, number]> = [];
    for (let i = 0; i < cm.symbols.length; i++) {
      for (let j = 0; j < cm.symbols.length; j++) {
        cells.push([i, j, Number((cm.matrix[i]?.[j] ?? 0).toFixed(2))]);
      }
    }
    return {
      tooltip: { position: 'top' },
      grid: { top: 20, right: 20, bottom: 45, left: 55 },
      xAxis: { type: 'category', data: cm.symbols },
      yAxis: { type: 'category', data: cm.symbols },
      visualMap: { min: -1, max: 1, calculable: true, orient: 'horizontal', left: 'center', bottom: 0, inRange: { color: ['#EF4444', '#94A3B8', '#16A34A'] } },
      series: [{ name: 'Korelasi', type: 'heatmap', data: cells, label: { show: true, fontSize: 10 } }],
    };
  }, [activeBacktest]);

  const sectorOption = useMemo<EChartsCoreOption>(() => {
    const secs = activeBacktest?.sectorContribution ?? [];
    if (secs.length === 0) return {};
    return {
      grid: { top: 20, right: 16, bottom: 26, left: 105 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${v}%` } },
      yAxis: { type: 'category', data: secs.map((s) => s.sector) },
      series: [
        {
          name: 'Kontribusi P/L %',
          type: 'bar',
          data: secs.map((s) => s.contributionPct),
          itemStyle: { color: (p: { value: number }) => (p.value >= 0 ? '#16A34A' : '#EF4444') },
        },
      ],
    };
  }, [activeBacktest]);

  return (
    <div className="space-y-3" data-testid="quant-portfolio-backtest-page">
      <QuantLabChrome
        title="Multi-Asset Portfolio Backtesting & Correlation"
        subtitle="Simulasi portofolio multi-saham dengan metode Equal Weight, Risk Parity (Inverse Volatility), Fixed Allocation, atau Volatility Targeting beserta matriks korelasi & atribusi sektor."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-4 p-3.5 space-y-3">
          <SectionHeader title="Alokasi Portofolio Multi-Aset" />
          <form onSubmit={handleRunPortfolio} className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="pb-alloc" className="block text-[10px] text-[var(--wt-muted)] mb-1">Metode Alokasi</label>
              <select id="pb-alloc" value={allocMethod} onChange={(e) => setAllocMethod(e.target.value as typeof allocMethod)} className="wt-select w-full !h-8 text-[11px]">
                <option value="EQUAL_WEIGHT">Equal Weight</option>
                <option value="RISK_PARITY">Risk Parity (Inverse Vol)</option>
                <option value="FIXED_ALLOCATION">Fixed Target Weight (%)</option>
                <option value="VOLATILITY_TARGETING">Volatility Targeting</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="pb-rebal" className="block text-[10px] text-[var(--wt-muted)] mb-1">Frekuensi Rebalance</label>
                <select id="pb-rebal" value={rebalance} onChange={(e) => setRebalance(e.target.value as typeof rebalance)} className="wt-select w-full !h-8 text-[11px]">
                  <option value="MONTHLY">Bulanan</option>
                  <option value="QUARTERLY">Kuartalan</option>
                  <option value="WEEKLY">Mingguan</option>
                </select>
              </div>
              {allocMethod === 'VOLATILITY_TARGETING' && (
                <div>
                  <label htmlFor="pb-vol" className="block text-[10px] text-[var(--wt-muted)] mb-1">Target Volatilitas (%)</label>
                  <input id="pb-vol" type="number" min={5} max={50} value={targetVolPct} onChange={(e) => setTargetVolPct(Number(e.target.value) || 15)} className="wt-input w-full !h-8 font-mono text-[11px]" />
                </div>
              )}
            </div>

            <div>
              <div className="text-[10px] text-[var(--wt-muted)] mb-1">Pilih Keranjang Saham ({selectedSymbols.length}/10)</div>
              <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto p-1.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                {(stocks.length > 0 ? stocks.slice(0, 30).map((s) => s.symbol) : ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII', 'UNVR', 'ICBP', 'ADRO']).map((sym) => {
                  const active = selectedSymbols.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleSymbol(sym)}
                      className={`h-6 px-2 rounded border font-mono text-[10.5px] ${
                        active
                          ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/15 text-[var(--wt-blue)] font-semibold'
                          : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
            </div>

            {allocMethod === 'FIXED_ALLOCATION' && (
              <div className="space-y-1 p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                <div className="text-[10px] font-medium text-[var(--wt-muted)]">Bobot Relatif per Emiten</div>
                {selectedSymbols.map((sym) => (
                  <div key={sym} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold w-12">{sym}</span>
                    <input
                      aria-label={`Bobot ${sym}`}
                      type="number"
                      min={0}
                      max={100}
                      value={weights[sym] ?? 20}
                      onChange={(e) => setWeights((prev) => ({ ...prev, [sym]: Number(e.target.value) || 0 }))}
                      className="wt-input !h-7 w-20 font-mono text-[11px]"
                    />
                  </div>
                ))}
              </div>
            )}

            <button type="submit" disabled={runningBacktest || selectedSymbols.length < 2} className="wt-btn-primary w-full !h-9 justify-center text-xs font-semibold">
              <Play className="w-3.5 h-3.5" />
              <span>{runningBacktest ? 'Mensimulasikan Portofolio...' : 'Jalankan Portfolio Backtest'}</span>
            </button>
          </form>
        </Panel>

        <div className="xl:col-span-8 space-y-3">
          {!activeBacktest ? (
            <Panel className="p-8">
              <EmptyState title="Belum Ada Hasil Portfolio Backtest" description="Pilih minimal 2 saham BEI dan metode alokasi di panel kiri lalu jalankan simulasi." />
            </Panel>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <Panel className="p-3.5 space-y-2">
                <SectionHeader title="Matriks Korelasi Return Antar-Aset" />
                <EChartBox option={corrOption} height={270} empty={!activeBacktest.correlationMatrix?.symbols?.length} />
              </Panel>
              <Panel className="p-3.5 space-y-2">
                <SectionHeader title="Kontribusi Return Berdasarkan Sektor" />
                <EChartBox option={sectorOption} height={270} empty={activeBacktest.sectorContribution.length === 0} />
              </Panel>
            </div>
          )}

          {activeBacktest && (
            <Panel className="p-3.5 space-y-2">
              <SectionHeader title="Atribusi P/L Bersih per Saham" />
              <FinancialTable
                rows={activeBacktest.assetAttribution}
                rowKey={(r) => r.symbol}
                columns={[
                  { key: 'sym', label: 'Ticker', render: (r) => <strong className="font-mono text-[var(--wt-blue)]">{r.symbol}</strong>, sortValue: (r) => r.symbol },
                  { key: 'sec', label: 'Sektor', render: (r) => <span>{r.sector}</span>, sortValue: (r) => r.sector },
                  { key: 'pnl', label: 'Net P/L', align: 'right', render: (r) => <span className={`font-mono font-semibold ${r.netPnl >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>{formatIDR(r.netPnl)}</span>, sortValue: (r) => r.netPnl },
                  { key: 'contrib', label: 'Kontribusi %', align: 'right', render: (r) => <span className="font-mono">{formatPct(r.contributionPct)}</span>, sortValue: (r) => r.contributionPct },
                ]}
              />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
