import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Data, Layout } from 'plotly.js-dist-min';
import { ShieldAlert, CheckCircle2, Save, Download } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import { Panel, SectionHeader, PageHeader, MetricStrip, SegmentedControl, EChartBox, EmptyState, StatusTextBadge } from '../components/ui/TerminalPrimitives.tsx';
import { MethodologyPopover } from '../components/ui/MethodologyPopover.tsx';
import { RiskIntelligenceMatrix } from '../components/intelligence/PortfolioIntelligencePanels.tsx';
import {
  InstitutionalStressSuitePanel,
  LiquidityResiliencePanel,
} from '../components/intelligence/InstitutionalDepthPanels.tsx';
import { calculateRiskMetrics, formatIDR, formatPct } from '../lib/finance.ts';
import {
  computeEulerAndMultiMethodVaR,
  computeExtendedRiskMetrics,
  computeCAPMSecurityMarketLine,
  runEmpiricalIDXFactorRegression,
} from '../lib/quantModels.ts';
import {
  evaluatePortfolioRiskLimits,
  computeCorrelatedStressAndMacroTransmission,
  build12PartRiskIntelligenceReport,
} from '../lib/phase2Quantitative.ts';
import { VolatilityAnalysisCard } from '../components/risk/VolatilityAnalysisCard.tsx';
import { PortfolioOptimizerPanel } from '../components/risk/PortfolioOptimizerPanel.tsx';
import {
  FinancialAreaChart,
  FinancialBarChart,
  FinancialCorrelationMatrix,
  PlotlyChartBox,
} from '../components/charts/index.ts';
import { buildVarLossDistribution, exportChartDatasetCSV } from '../lib/chartEngine.ts';
import { exportToCSV } from '../lib/exporters.ts';

export function RiskPage() {
  const { activePortfolio, stocks, settings, notify, apiFetch } = useTerminal();
  const [ihsgPrices, setIhsgPrices] = useState<Array<{ date: string; close: number }>>([]);
  const [stockHistories, setStockHistories] = useState<Record<string, Array<{ date: string; close: number }>>>({});
  const [historiesLoading, setHistoriesLoading] = useState(true);
  const [rfRatePct, setRfRatePct] = useState(6.0);
  const [varConfidence, setVarConfidence] = useState<'95' | '99'>('95');
  const [matrixMode, setMatrixMode] = useState<'CORR' | 'COV'>('CORR');
  const [selectedPair, setSelectedPair] = useState<{ rowSymbol: string; colSymbol: string; value: number } | null>(null);
  const [factorModel, setFactorModel] = useState<'CAPM' | 'FF3' | 'CARHART4' | 'FF5'>('FF5');
  const [factorTarget, setFactorTarget] = useState<string>('PORTFOLIO');

  // Phase 2: Risk Limits, Snapshots & Correlated Multi-Shock Stress
  const [maxVar95Limit, setMaxVar95Limit] = useState(3.5);
  const [maxDtlLimit, setMaxDtlLimit] = useState(5.0);
  const [ihsgShockPct, setIhsgShockPct] = useState(-12);
  const [usdIdrShockPct, setUsdIdrShockPct] = useState(7.5);
  const [biRateShiftBps, setBiRateShiftBps] = useState(100);
  const [advHaircutPct, setAdvHaircutPct] = useState(45);
  const [corrMultiplier, setCorrMultiplier] = useState(1.25);
  const [macroRegimeLabel, setMacroRegimeLabel] = useState<string>('Memuat...');
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [riskSnapshots, setRiskSnapshots] = useState<
    Array<{
      id: string;
      snapshotAt: string;
      var95Pct: number | null;
      maxDrawdownPct: number | null;
      annualizedVolPct: number | null;
      sharpeRatio: number | null;
      beta: number | null;
      hhiConcentration: number | null;
    }>
  >([]);

  const holdings = useMemo(
    () => (activePortfolio?.summary.holdings ?? []).filter((h) => h.units > 0 && (h.weightPct ?? 0) > 0),
    [activePortfolio]
  );

  useEffect(() => {
    fetchJson<{ bars?: Array<{ date: string; close: number }> }>('/api/market/indices/%5EJKSE/history')
      .then((d) => {
        if (d.bars) setIhsgPrices(d.bars);
      })
      .catch(() => {});
    fetchJson<{ regimeLabel?: string }>('/api/v1/intelligence/macro-regime')
      .then((m) => {
        if (m.regimeLabel) setMacroRegimeLabel(m.regimeLabel);
      })
      .catch(() => setMacroRegimeLabel('Normal / Transisi'));
    apiFetch<{ snapshots?: typeof riskSnapshots }>('/api/v1/phase2/risk/snapshots')
      .then((res) => setRiskSnapshots(res.snapshots ?? []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    if (holdings.length === 0) {
      setStockHistories({});
      setHistoriesLoading(false);
      return;
    }
    setHistoriesLoading(true);
    Promise.all(
      holdings.slice(0, 10).map((h) =>
        fetchJson<{ prices?: Array<{ date: string; close: number }> }>(`/api/market/stocks/${h.symbol}`)
          .then((d) => ({ sym: h.symbol, prices: d.prices ?? [] }))
          .catch(() => ({ sym: h.symbol, prices: [] }))
      )
    )
      .then((res) => {
        if (!active) return;
        const map: Record<string, Array<{ date: string; close: number }>> = {};
        for (const r of res) map[r.sym] = r.prices;
        setStockHistories(map);
      })
      .finally(() => {
        if (active) setHistoriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [holdings]);

  const { portReturns, benchReturns, symReturnsMap, dates } = useMemo(() => {
    if (ihsgPrices.length < 10 || holdings.length === 0) {
      return { portReturns: [] as number[], benchReturns: [] as number[], symReturnsMap: {} as Record<string, number[]>, dates: [] as string[] };
    }
    const totalWeight = holdings.reduce((s, h) => s + (h.weightPct ?? 0), 0) || 100;
    const priceBySymDate: Record<string, Map<string, number>> = {};
    for (const h of holdings) {
      const m = new Map<string, number>();
      for (const p of stockHistories[h.symbol] ?? []) m.set(p.date, p.close);
      priceBySymDate[h.symbol] = m;
    }

    const pRets: number[] = [];
    const bRets: number[] = [];
    const symRets: Record<string, number[]> = {};
    for (const h of holdings) symRets[h.symbol] = [];
    const dList: string[] = [];

    for (let i = 1; i < ihsgPrices.length; i++) {
      const prevDate = ihsgPrices[i - 1].date;
      const curDate = ihsgPrices[i].date;
      const bRet = ihsgPrices[i - 1].close > 0 ? ihsgPrices[i].close / ihsgPrices[i - 1].close - 1 : 0;

      let portDaily = 0;
      for (const h of holdings) {
        const w = (h.weightPct ?? 0) / totalWeight;
        const p0 = priceBySymDate[h.symbol]?.get(prevDate);
        const p1 = priceBySymDate[h.symbol]?.get(curDate);
        const r = p0 && p1 && p0 > 0 ? p1 / p0 - 1 : 0;
        portDaily += w * r;
        symRets[h.symbol].push(r);
      }
      pRets.push(portDaily);
      bRets.push(bRet);
      dList.push(curDate);
    }

    return { portReturns: pRets, benchReturns: bRets, symReturnsMap: symRets, dates: dList };
  }, [ihsgPrices, holdings, stockHistories]);

  const risk = useMemo(
    () => calculateRiskMetrics(portReturns, benchReturns, rfRatePct / 100),
    [portReturns, benchReturns, rfRatePct]
  );

  const extendedRisk = useMemo(
    () => computeExtendedRiskMetrics(portReturns, benchReturns, risk.drawdownSeries, rfRatePct),
    [portReturns, benchReturns, risk.drawdownSeries, rfRatePct]
  );

  const eulerVar = useMemo(
    () =>
      computeEulerAndMultiMethodVaR({
        symbols: holdings.map((h) => h.symbol),
        weightsPct: holdings.map((h) => h.weightPct ?? 0),
        symReturnsMap,
        portfolioReturns: portReturns,
        confidencePct: varConfidence === '99' ? 99 : 95,
      }),
    [holdings, symReturnsMap, portReturns, varConfidence]
  );

  const smlAnalysis = useMemo(() => {
    const portAnnRet =
      portReturns.length > 5
        ? (portReturns.reduce((s, v) => s + v, 0) / portReturns.length) * 252 * 100
        : null;
    const benchAnnRet =
      benchReturns.length > 5
        ? Math.max(rfRatePct + 3.5, (benchReturns.reduce((s, v) => s + v, 0) / benchReturns.length) * 252 * 100)
        : rfRatePct + 5.5;
    return computeCAPMSecurityMarketLine({
      stocks,
      riskFreeRatePct: rfRatePct,
      marketExpectedReturnPct: Number(benchAnnRet.toFixed(2)),
      portfolioBeta: risk.beta,
      portfolioActualReturnPct: portAnnRet,
    });
  }, [stocks, rfRatePct, benchReturns, portReturns, risk.beta]);

  const factorRegression = useMemo(() => {
    const targetRets = factorTarget === 'PORTFOLIO' ? portReturns : symReturnsMap[factorTarget] ?? [];
    return runEmpiricalIDXFactorRegression({
      targetLabel: factorTarget === 'PORTFOLIO' ? activePortfolio?.name ?? 'Portofolio' : factorTarget,
      targetDailyReturns: targetRets,
      marketDailyReturns: benchReturns,
      stockUniverse: stocks,
      stockHistories,
      rfAnnualPct: rfRatePct,
      model: factorModel,
    });
  }, [factorTarget, portReturns, symReturnsMap, activePortfolio?.name, benchReturns, stocks, stockHistories, rfRatePct, factorModel]);

  const smlChartOption = useMemo(() => {
    const maxBeta = Math.max(1.8, ...smlAnalysis.points.map((p) => p.beta));
    const linePts = [
      [0, smlAnalysis.riskFreeRatePct],
      [maxBeta, smlAnalysis.riskFreeRatePct + maxBeta * smlAnalysis.equityRiskPremiumPct],
    ];
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: { name?: string; value?: number[] }) => {
          const v = p.value ?? [];
          return `<b>${p.name || 'SML'}</b><br/>Beta: ${Number(v[0] ?? 0).toFixed(2)}<br/>Return: ${Number(v[1] ?? 0).toFixed(2)}%`;
        },
      },
      grid: { left: 48, right: 20, top: 20, bottom: 38 },
      xAxis: { type: 'value', name: 'Beta (β)', nameLocation: 'middle', nameGap: 22, min: 0 },
      yAxis: { type: 'value', name: 'Return (%)', scale: true },
      series: [
        {
          name: 'Garis SML CAPM',
          type: 'line',
          data: linePts,
          showSymbol: false,
          lineStyle: { color: '#4DB1FF', width: 2, type: 'dashed' },
        },
        {
          name: 'Emiten BEI',
          type: 'scatter',
          symbolSize: 8,
          data: smlAnalysis.points.slice(0, 25).map((pt) => ({
            name: pt.symbol,
            value: [pt.beta, pt.actualAnnualReturnPct],
            itemStyle: { color: pt.jensenAlphaPct >= 0 ? '#1FD195' : '#8C95AA' },
          })),
        },
        ...(smlAnalysis.portfolioPoint
          ? [
              {
                name: 'Portofolio',
                type: 'scatter',
                symbolSize: 14,
                data: [
                  {
                    name: 'PORTOFOLIO',
                    value: [smlAnalysis.portfolioPoint.beta, smlAnalysis.portfolioPoint.actualAnnualReturnPct],
                    itemStyle: { color: '#E5A93B' },
                  },
                ],
              },
            ]
          : []),
      ],
    };
  }, [smlAnalysis]);

  // Concentration HHI & Top sector weight
  const hhi = useMemo(() => {
    return holdings.reduce((s, h) => s + Math.pow((h.weightPct ?? 0) / 100, 2), 0);
  }, [holdings]);

  const maxStockWeight = useMemo(
    () => holdings.reduce((m, h) => Math.max(m, h.weightPct ?? 0), 0),
    [holdings]
  );

  const maxSectorWeight = useMemo(() => {
    const secMap = new Map<string, number>();
    for (const h of holdings) {
      secMap.set(h.sectorName, (secMap.get(h.sectorName) ?? 0) + (h.weightPct ?? 0));
    }
    return Math.max(0, ...Array.from(secMap.values()));
  }, [holdings]);

  // Pairwise correlation / covariance matrix across top 8 holdings
  const corrSymbols = holdings.slice(0, 8).map((h) => h.symbol);
  const corrMatrix = useMemo(() => {
    const metric = (a: number[], b: number[]) => {
      const n = Math.min(a.length, b.length);
      if (n < 5) return 0;
      const ma = a.reduce((s, v) => s + v, 0) / n;
      const mb = b.reduce((s, v) => s + v, 0) / n;
      let num = 0;
      let da = 0;
      let db = 0;
      for (let i = 0; i < n; i++) {
        const xa = a[i] - ma;
        const xb = b[i] - mb;
        num += xa * xb;
        da += xa * xa;
        db += xb * xb;
      }
      if (matrixMode === 'COV') {
        return Number(((num / (n - 1)) * 252 * 100).toFixed(4));
      }
      return da > 0 && db > 0 ? Number((num / Math.sqrt(da * db)).toFixed(3)) : 0;
    };

    return corrSymbols.map((rowSym) =>
      corrSymbols.map((colSym) => metric(symReturnsMap[rowSym] ?? [], symReturnsMap[colSym] ?? []))
    );
  }, [corrSymbols, symReturnsMap, matrixMode]);

  const varBins = useMemo(() => {
    const pctReturns = portReturns.map((r) => r * 100);
    return buildVarLossDistribution(pctReturns, risk.historicalVar95Pct, risk.historicalVar99Pct, 24);
  }, [portReturns, risk.historicalVar95Pct, risk.historicalVar99Pct]);

  const { varPlotlyData, varPlotlyLayout } = useMemo<{
    varPlotlyData: Data[];
    varPlotlyLayout: Partial<Layout>;
  }>(() => {
    if (varBins.length === 0) return { varPlotlyData: [], varPlotlyLayout: {} };
    const var95x = -Math.abs(risk.historicalVar95Pct);
    const var99x = -Math.abs(risk.historicalVar99Pct);
    const maxFreq = Math.max(1, ...varBins.map((b) => b.count));
    return {
      varPlotlyData: [
        {
          type: 'bar',
          name: 'Frekuensi Return Harian',
          x: varBins.map((b) => Number(b.midpoint.toFixed(2))),
          y: varBins.map((b) => b.count),
          marker: {
            color: varBins.map((b) =>
              b.zone === 'tail99' ? '#DC2626' : b.zone === 'tail95' ? '#F59E0B' : '#3B82F6'
            ),
          },
          hovertemplate: 'Return: %{x:.2f}%<br>Hari: %{y}<extra></extra>',
        },
        {
          type: 'scatter',
          mode: 'lines',
          name: `VaR 95% (${var95x.toFixed(2)}%)`,
          x: [var95x, var95x],
          y: [0, maxFreq],
          line: { color: '#F59E0B', width: 2, dash: 'dash' },
        },
        {
          type: 'scatter',
          mode: 'lines',
          name: `VaR 99% (${var99x.toFixed(2)}%)`,
          x: [var99x, var99x],
          y: [0, maxFreq],
          line: { color: '#EF4444', width: 2, dash: 'dot' },
        },
      ],
      varPlotlyLayout: {
        xaxis: { title: { text: 'Return Harian Portofolio (%)' } },
        yaxis: { title: { text: 'Frekuensi (Hari Bursa)' } },
        bargap: 0.08,
        margin: { t: 28, r: 18, b: 44, l: 50 },
      },
    };
  }, [varBins, risk.historicalVar95Pct, risk.historicalVar99Pct]);

  const equityVal = activePortfolio?.summary.equityValue ?? 0;
  const betaEff = risk.beta ?? 1;

  const stressScenarios = [
    { name: 'Koreksi IHSG -10%', shockPct: -10 * betaEff },
    { name: 'Krisis Pasar IHSG -20%', shockPct: -20 * betaEff },
    { name: 'Kenaikan BI Rate +100 bps (Proksi Sensitivitas Keuangan)', shockPct: -4.2 * betaEff },
    { name: 'Depresiasi Rupiah USD/IDR +10%', shockPct: -3.5 * betaEff },
  ];

  const limitEval = useMemo(
    () =>
      evaluatePortfolioRiskLimits({
        policy: {
          maxVolatilityPct: settings.riskMaxVolatilityPct,
          maxSingleStockPct: settings.riskMaxSingleStockPct,
          maxSectorPct: settings.riskMaxSectorPct,
          maxDrawdownPct: settings.riskMaxDrawdownPct,
          maxVar95Pct: maxVar95Limit,
          maxDaysToLiquidate: maxDtlLimit,
          watchTriggerRatio: 0.85,
        },
        holdings,
        stocks,
        annualizedVolatilityPct: risk.annualizedVolatilityPct,
        maxDrawdownPct: risk.maxDrawdownPct,
        var95Pct: risk.historicalVar95Pct,
      }),
    [holdings, stocks, settings, maxVar95Limit, maxDtlLimit, risk]
  );

  const correlatedStress = useMemo(
    () =>
      computeCorrelatedStressAndMacroTransmission({
        holdings,
        stocks,
        portfolioBeta: betaEff,
        shock: {
          ihsgShockPct,
          usdIdrShockPct,
          biRateShiftBps,
          advHaircutPct,
          crisisCorrelationMultiplier: corrMultiplier,
        },
      }),
    [holdings, stocks, betaEff, ihsgShockPct, usdIdrShockPct, biRateShiftBps, advHaircutPct, corrMultiplier]
  );

  const report12 = useMemo(() => {
    const sortedH = [...holdings].sort((a, b) => (b.weightPct ?? 0) - (a.weightPct ?? 0));
    const secTotals = new Map<string, number>();
    for (const h of holdings) {
      secTotals.set(h.sectorName, (secTotals.get(h.sectorName) ?? 0) + (h.weightPct ?? 0));
    }
    const topSec = Array.from(secTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    return build12PartRiskIntelligenceReport({
      portfolioName: activePortfolio?.name ?? 'Portofolio Aktif',
      annualizedVolPct: risk.annualizedVolatilityPct,
      beta: risk.beta,
      maxDrawdownPct: risk.maxDrawdownPct,
      var95Pct: risk.historicalVar95Pct,
      cvar95Pct: risk.cvar95Pct,
      hhi,
      topStockSymbol: sortedH[0]?.symbol ?? '—',
      topStockWeightPct: sortedH[0]?.weightPct ?? 0,
      topSectorName: topSec?.[0] ?? '—',
      topSectorWeightPct: topSec?.[1] ?? 0,
      limitEval,
      observations: risk.observations,
    });
  }, [holdings, activePortfolio?.name, risk, hhi, limitEval]);

  const handleSaveSnapshot = async () => {
    if (!activePortfolio) return;
    setSavingSnapshot(true);
    try {
      const saved = await apiFetch<(typeof riskSnapshots)[number]>('/api/v1/phase2/risk/snapshots', {
        method: 'POST',
        body: JSON.stringify({
          portfolioId: activePortfolio.id,
          scope: 'PORTFOLIO',
          var95Pct: risk.historicalVar95Pct,
          var99Pct: risk.historicalVar99Pct,
          cvar95Pct: risk.cvar95Pct,
          maxDrawdownPct: risk.maxDrawdownPct,
          annualizedVolPct: risk.annualizedVolatilityPct,
          sharpeRatio: risk.sharpeRatio,
          beta: risk.beta,
          hhiConcentration: hhi,
          stressSummary: {
            overallLimitStatus: limitEval.overallStatus,
            correlatedStressImpactPct: correlatedStress.portfolioImpactPct,
          },
        }),
      });
      setRiskSnapshots((prev) => [saved, ...prev]);
      notify('success', 'Snapshot profil risiko berhasil disimpan ke riwayat PostgreSQL.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan risk snapshot.');
    } finally {
      setSavingSnapshot(false);
    }
  };

  if (holdings.length === 0) {
    return (
      <EmptyState
        title="Belum Ada Posisi Saham untuk Dianalisis"
        description="Catat transaksi BUY di portofolio Anda untuk mengaktifkan kalkulasi volatilitas, Beta, Sharpe, VaR, dan korelasi."
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Risk Check — Jaga Ketahanan & Keamanan Portfolio"
        subtitle={`Ukur seberapa tahan portfolio Anda saat market bergejolak dan pastikan aset tidak terlalu menumpuk di satu saham (${risk.observations} hari bursa).`}
        actions={
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <MethodologyPopover metricId="sharpe_sortino" label="Rumus Sharpe/Sortino" />
            <MethodologyPopover metricId="var_cvar" label="VaR & CVaR" />
            <div className="flex items-center gap-2">
              <label htmlFor="risk-rf" className="font-medium text-[#475569] dark:text-[#8C95AA]">
                Risk-Free Rate (BI Rate %):
              </label>
              <input
                id="risk-rf"
                type="number"
                step="0.25"
                min="0"
                max="15"
                value={rfRatePct}
                onChange={(e) => setRfRatePct(Number(e.target.value))}
                className="wt-input w-20 font-mono"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleSaveSnapshot()}
              disabled={savingSnapshot}
              className="wt-btn-primary !h-8 !px-3 text-[11px]"
              data-testid="save-risk-snapshot-btn"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingSnapshot ? 'Menyimpan...' : 'Simpan Risk Snapshot'}</span>
            </button>
          </div>
        }
      />

      {/* Primary Risk KPIs */}
      <MetricStrip
        columns={6}
        items={[
          { label: 'Volatilitas Tahunan', value: `${risk.annualizedVolatilityPct.toFixed(2)}%` },
          {
            label: 'Beta vs IHSG',
            value: risk.beta !== null ? risk.beta.toFixed(2) : '—',
            subValue: `Korelasi: ${risk.correlation?.toFixed(2) ?? '—'}`,
          },
          {
            label: 'Sharpe / Sortino',
            value: `${risk.sharpeRatio?.toFixed(2) ?? '—'} / ${risk.sortinoRatio?.toFixed(2) ?? '—'}`,
          },
          {
            label: 'Max Drawdown',
            value: formatPct(risk.maxDrawdownPct),
            tone: 'negative',
            subValue: `Calmar: ${risk.calmarRatio?.toFixed(2) ?? '—'}`,
          },
          {
            label: 'Historical VaR 95% (1H)',
            value: formatPct(risk.historicalVar95Pct),
            tone: 'negative',
            subValue: `CVaR 95%: ${formatPct(risk.cvar95Pct)}`,
          },
          {
            label: 'Alpha / Info Ratio',
            value: formatPct(risk.alphaPct),
            subValue: `IR: ${risk.informationRatio?.toFixed(2) ?? '—'}`,
          },
        ]}
      />

      {/* Extended Risk-Adjusted Metrics Strip */}
      <MetricStrip
        columns={5}
        items={[
          {
            label: 'Ulcer Index',
            value: extendedRisk.ulcerIndexPct !== null ? `${extendedRisk.ulcerIndexPct.toFixed(2)}%` : '—',
            subValue: 'Kedalaman & durasi drawdown',
          },
          {
            label: 'Omega Ratio',
            value: extendedRisk.omegaRatio !== null ? extendedRisk.omegaRatio.toFixed(2) : '—',
            tone: (extendedRisk.omegaRatio ?? 0) >= 1.2 ? 'positive' : 'neutral',
            subValue: `Threshold ${rfRatePct.toFixed(1)}% p.a.`,
          },
          {
            label: 'Modigliani M²',
            value: extendedRisk.modiglianiM2Pct !== null ? `${extendedRisk.modiglianiM2Pct.toFixed(2)}%` : '—',
            subValue: 'Return disesuaikan vol IHSG',
          },
          {
            label: 'Upside Capture vs IHSG',
            value: extendedRisk.upsideCapturePct !== null ? `${extendedRisk.upsideCapturePct.toFixed(1)}%` : '—',
            tone: (extendedRisk.upsideCapturePct ?? 0) >= 100 ? 'positive' : 'neutral',
          },
          {
            label: 'Downside Capture vs IHSG',
            value: extendedRisk.downsideCapturePct !== null ? `${extendedRisk.downsideCapturePct.toFixed(1)}%` : '—',
            tone: (extendedRisk.downsideCapturePct ?? 100) <= 95 ? 'positive' : 'negative',
          },
        ]}
      />

      {/* 6-Rule Configurable Risk Limits + Correlated Multi-Shock Stress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel testId="risk-limits-engine-panel">
          <SectionHeader
            title="Sistem Batas Risiko & Alert (OK · WATCH · WARNING · CRITICAL)"
            meta={[`HHI ${hhi.toFixed(3)}`, `${limitEval.okCount}/6 OK`]}
            actions={
              <div className="flex items-center gap-2">
                <StatusTextBadge
                  label={limitEval.overallStatus}
                  tone={
                    limitEval.overallStatus === 'OK'
                      ? 'positive'
                      : limitEval.overallStatus === 'CRITICAL'
                        ? 'negative'
                        : 'warning'
                  }
                />
                <Link to="/settings" className="text-[11px] text-[var(--wt-blue)] hover:underline">
                  Ubah Batas
                </Link>
              </div>
            }
          />
          <div className="px-4 py-2 border-b border-[#E2E7F0] dark:border-[#232A3B] flex flex-wrap items-center gap-3 text-[11px] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/40">
            <div className="flex items-center gap-1.5">
              <label htmlFor="limit-var95" className="text-[#475569] dark:text-[#8C95AA]">Max VaR95 (%):</label>
              <input
                id="limit-var95"
                type="number"
                step="0.5"
                min={0.5}
                max={20}
                value={maxVar95Limit}
                onChange={(e) => setMaxVar95Limit(Number(e.target.value) || 3.5)}
                className="wt-input !h-6 w-14 font-mono text-right"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="limit-dtl" className="text-[#475569] dark:text-[#8C95AA]">Max Exit (Hari):</label>
              <input
                id="limit-dtl"
                type="number"
                step="0.5"
                min={0.5}
                max={30}
                value={maxDtlLimit}
                onChange={(e) => setMaxDtlLimit(Number(e.target.value) || 5)}
                className="wt-input !h-6 w-14 font-mono text-right"
              />
            </div>
          </div>
          <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-xs">
            {limitEval.items.map((item) => (
              <div key={item.limitId} className="px-4 py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.severity === 'OK' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#065F46] dark:text-[#1FD195] shrink-0" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-[#B91C1C] dark:text-[#F05A66] shrink-0" />
                    )}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{item.ruleName}</span>
                    <StatusTextBadge
                      label={item.severity}
                      tone={item.severity === 'OK' ? 'positive' : item.severity === 'CRITICAL' ? 'negative' : 'warning'}
                    />
                  </div>
                  <span className="font-mono tabular-nums font-semibold">
                    {item.actualValue} / {item.limitValue} {item.unit}
                  </span>
                </div>
                <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">
                  {item.evidence} {item.affectedPositions.length > 0 ? `Posisi: ${item.affectedPositions.join(', ')}.` : ''} {item.suggestedInvestigation}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel testId="correlated-macro-stress-panel">
          <SectionHeader
            title="Simulasi Stress Multi-Shock Terkorelasi & Transmisi Makro"
            meta={[`Rezim Fase 1: ${macroRegimeLabel}`, `Beta ${betaEff.toFixed(2)}`]}
          />
          <div className="p-3.5 space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label htmlFor="st-ihsg" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">IHSG (%)</label>
                <input id="st-ihsg" type="number" step="1" value={ihsgShockPct} onChange={(e) => setIhsgShockPct(Number(e.target.value))} className="wt-input w-full !h-7 font-mono" />
              </div>
              <div>
                <label htmlFor="st-fx" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">USD/IDR (%)</label>
                <input id="st-fx" type="number" step="0.5" value={usdIdrShockPct} onChange={(e) => setUsdIdrShockPct(Number(e.target.value))} className="wt-input w-full !h-7 font-mono" />
              </div>
              <div>
                <label htmlFor="st-bi" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">BI Rate (bps)</label>
                <input id="st-bi" type="number" step="25" value={biRateShiftBps} onChange={(e) => setBiRateShiftBps(Number(e.target.value))} className="wt-input w-full !h-7 font-mono" />
              </div>
              <div>
                <label htmlFor="st-adv" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">Haircut ADV (%)</label>
                <input id="st-adv" type="number" min="0" max="85" step="5" value={advHaircutPct} onChange={(e) => setAdvHaircutPct(Number(e.target.value))} className="wt-input w-full !h-7 font-mono" />
              </div>
              <div>
                <label htmlFor="st-corr" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">Korelasi Krisis</label>
                <input id="st-corr" type="number" min="1" max="2" step="0.05" value={corrMultiplier} onChange={(e) => setCorrMultiplier(Number(e.target.value) || 1)} className="wt-input w-full !h-7 font-mono" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/40">
              <div>
                <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Dampak Gabungan</div>
                <div className="font-mono font-bold text-sm text-[#B91C1C] dark:text-[#F05A66]">
                  {formatPct(correlatedStress.portfolioImpactPct)} ({formatIDR(correlatedStress.portfolioImpactIdr, true)})
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Ekuitas Pasca-Stres</div>
                <div className="font-mono font-bold text-sm">{formatIDR(correlatedStress.postStressEquityIdr)}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Return Pemulihan BEP</div>
                <div className="font-mono font-bold text-sm text-[#92400E] dark:text-[#E5A93B]">
                  +{correlatedStress.recoveryReturnRequiredPct.toFixed(1)}% ({correlatedStress.liquidityStressedPositions} posisi lambat)
                </div>
              </div>
            </div>

            <div className="overflow-x-auto max-h-44 border border-[#E2E7F0] dark:border-[#232A3B] rounded" tabIndex={0} aria-label="Tabel dampak stres sektoral">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-1.5 font-medium">Sektor / Transmisi</th>
                    <th className="text-right px-2.5 py-1.5 font-medium">Bobot</th>
                    <th className="text-right px-2.5 py-1.5 font-medium">Dampak %</th>
                    <th className="text-right px-3 py-1.5 font-medium">Dampak (IDR)</th>
                  </tr>
                </thead>
                <tbody>
                  {correlatedStress.sectorImpacts.map((sec) => (
                    <tr key={sec.sectorName} className="wt-table-row">
                      <td className="px-3 py-1.5 font-medium">{sec.sectorName}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">{sec.weightPct.toFixed(1)}%</td>
                      <td className={`px-2.5 py-1.5 text-right font-mono tabular-nums ${sec.impactPct < 0 ? 'text-[#B91C1C] dark:text-[#F05A66]' : 'text-[#065F46] dark:text-[#1FD195]'}`}>
                        {formatPct(sec.impactPct)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatIDR(sec.impactIdr, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">{correlatedStress.methodologyNote}</p>
          </div>
        </Panel>
      </div>

      {/* Volatility Analysis: 30-Day & 90-Day Rolling Volatility (Recharts) */}
      <VolatilityAnalysisCard
        holdings={holdings}
        stockHistories={stockHistories}
        ihsgPrices={ihsgPrices}
        portfolioReturns={portReturns}
        portfolioDates={dates}
        maxVolatilityLimitPct={settings.riskMaxVolatilityPct}
        loading={historiesLoading}
      />

      {/* Multi-Dimensional Risk Intelligence (IDX Liquidity, Credit/DER & Macro Sensitivity) */}
      <RiskIntelligenceMatrix portfolio={activePortfolio} stocks={stocks} />

      {/* Institutional Multi-Scenario Stress Suite (Historical vs Hypothetical) */}
      <InstitutionalStressSuitePanel
        portfolio={activePortfolio}
        stocks={stocks}
        portfolioBeta={risk.beta}
      />

      {/* Tiered Liquidity & Emergency Runway Resilience */}
      <LiquidityResiliencePanel portfolio={activePortfolio} stocks={stocks} />

      {/* Mean-Variance, Min-Variance, Max Sharpe, Risk Parity & Efficient Frontier Optimizer */}
      <PortfolioOptimizerPanel
        holdings={holdings}
        stockHistories={stockHistories}
        rfRatePct={rfRatePct}
        loading={historiesLoading}
      />

      {/* Euler Component VaR & Multi-Method VaR Comparison */}
      <Panel testId="euler-var-panel">
        <SectionHeader
          title={`Dekomposisi Risiko Euler VaR & Perbandingan 3 Metode VaR (${varConfidence}% 1-Hari)`}
          meta={[
            `Historical VaR: ${eulerVar.historicalVarPct.toFixed(2)}%`,
            `Parametric VaR: ${eulerVar.parametricNormalVarPct.toFixed(2)}%`,
            `Monte Carlo VaR: ${eulerVar.monteCarloVarPct.toFixed(2)}%`,
          ]}
          actions={
            <div className="flex items-center gap-2">
              <MethodologyPopover metricId="euler_var" label="Rumus Euler VaR" />
              <SegmentedControl
                value={varConfidence}
                onChange={setVarConfidence}
                ariaLabel="Tingkat kepercayaan VaR"
                options={[
                  { value: '95', label: '95% Conf' },
                  { value: '99', label: '99% Conf' },
                ]}
              />
            </div>
          }
        />
        <div className="overflow-x-auto" tabIndex={0} aria-label="Tabel dekomposisi Euler VaR">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-4 py-2.5 font-medium">Emiten</th>
                <th className="text-right px-3 py-2.5 font-medium">Bobot (%)</th>
                <th className="text-right px-3 py-2.5 font-medium">Volatilitas (Ann.)</th>
                <th className="text-right px-3 py-2.5 font-medium">Marginal VaR ({varConfidence}%)</th>
                <th className="text-right px-3 py-2.5 font-medium">Component VaR</th>
                <th className="text-right px-4 py-2.5 font-medium">Kontribusi Risiko Total</th>
              </tr>
            </thead>
            <tbody>
              {eulerVar.eulerBreakdown.map((row) => (
                <tr key={row.symbol} className="wt-table-row">
                  <td className="px-4 py-2 font-mono font-semibold text-[var(--wt-blue)]">{row.symbol}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{row.weightPct.toFixed(1)}%</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{row.annualVolPct.toFixed(2)}%</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B91C1C] dark:text-[#F05A66]">
                    {row.marginalVar95Pct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B91C1C] dark:text-[#F05A66]">
                    {row.componentVar95Pct.toFixed(2)}%
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums font-semibold">
                    {row.riskContributionPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {eulerVar.eulerBreakdown.length > 0 && (
          <div className="p-3 border-t border-[#E2E7F0] dark:border-[#232A3B]">
            <FinancialBarChart
              title={`Kontribusi Risiko Euler VaR vs Bobot Ekuitas (${varConfidence}%)`}
              subtitle="Identifikasi emiten penyumbang risiko terbesar relatif terhadap bobot modal"
              badgeText="Euler Decomposition"
              categories={eulerVar.eulerBreakdown.map((r) => r.symbol)}
              series={[
                {
                  name: 'Kontribusi Risiko (%)',
                  values: eulerVar.eulerBreakdown.map((r) => Number(r.riskContributionPct.toFixed(1))),
                },
                {
                  name: 'Bobot Modal (%)',
                  values: eulerVar.eulerBreakdown.map((r) => Number(r.weightPct.toFixed(1))),
                },
              ]}
              valueSuffix="%"
              height={220}
              exportFilename="WealthTerminal_EulerRiskContribution"
              testId="euler-risk-bar-chart"
            />
          </div>
        )}
      </Panel>

      {/* Asset Pricing: CAPM SML & Empirical Fama-French / Carhart Regression */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader
            title="CAPM Security Market Line (SML) & Jensen Alpha"
            meta={[`Rf ${rfRatePct.toFixed(1)}%`, `ERP ${smlAnalysis.equityRiskPremiumPct.toFixed(2)}%`]}
          />
          <div className="p-3 space-y-2">
            <EChartBox option={smlChartOption} height={270} testId="capm-sml-chart" />
            <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">
              Titik di atas garis SML menandakan Jensen Alpha positif relatif terhadap risiko sistematis (Beta vs IHSG).
            </div>
          </div>
        </Panel>

        <Panel>
          <SectionHeader
            title="Regresi Multi-Faktor Empiris BEI (CAPM / FF3 / Carhart / FF5)"
            meta={[`${factorRegression.observations} Hari Bursa`, `R² ${factorRegression.rSquared ?? '—'}`]}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <MethodologyPopover metricId="capm_ff5" label="Rumus Faktor" />
                <select
                  aria-label="Pilih target regresi faktor"
                  value={factorTarget}
                  onChange={(e) => setFactorTarget(e.target.value)}
                  className="wt-select !h-7 text-[11px]"
                >
                  <option value="PORTFOLIO">Portofolio Aktif</option>
                  {holdings.map((h) => (
                    <option key={h.symbol} value={h.symbol}>{h.symbol}</option>
                  ))}
                </select>
                <select
                  aria-label="Pilih model asset pricing"
                  value={factorModel}
                  onChange={(e) => setFactorModel(e.target.value as typeof factorModel)}
                  className="wt-select !h-7 text-[11px]"
                >
                  <option value="CAPM">CAPM (1-Faktor)</option>
                  <option value="FF3">Fama-French 3F</option>
                  <option value="CARHART4">Carhart 4F</option>
                  <option value="FF5">Fama-French 5F</option>
                </select>
              </div>
            }
          />
          <div className="p-3 space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Annualized Alpha (α)</div>
                <div className={`font-mono font-bold ${(factorRegression.alphaAnnualizedPct ?? 0) >= 0 ? 'text-[#065F46] dark:text-[#1FD195]' : 'text-[#B91C1C] dark:text-[#F05A66]'}`}>
                  {factorRegression.alphaAnnualizedPct !== null ? `${factorRegression.alphaAnnualizedPct > 0 ? '+' : ''}${factorRegression.alphaAnnualizedPct.toFixed(2)}%` : '—'}
                </div>
              </div>
              <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Adj. R-Squared</div>
                <div className="font-mono font-bold">{factorRegression.adjustedRSquared?.toFixed(3) ?? '—'}</div>
              </div>
              <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Residual Vol (Ann.)</div>
                <div className="font-mono font-bold">{factorRegression.residualVolAnnualPct !== null ? `${factorRegression.residualVolAnnualPct.toFixed(2)}%` : '—'}</div>
              </div>
            </div>
            <div className="overflow-x-auto rounded border border-[#E2E7F0] dark:border-[#232A3B]" tabIndex={0} aria-label="Tabel regresi faktor portofolio">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-1.5 font-medium">Faktor</th>
                    <th className="text-right px-2 py-1.5 font-medium">Beta Loading</th>
                    <th className="text-right px-2 py-1.5 font-medium">t-Stat</th>
                    <th className="text-right px-3 py-1.5 font-medium">p-Value</th>
                  </tr>
                </thead>
                <tbody>
                  {factorRegression.factors.map((f) => (
                    <tr key={f.name} className="wt-table-row">
                      <td className="px-3 py-1.5 font-medium">{f.name}</td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums font-semibold">{f.beta.toFixed(3)}</td>
                      <td className={`px-2 py-1.5 text-right font-mono tabular-nums ${f.significant ? 'text-[var(--wt-blue)] font-semibold' : 'text-[#475569] dark:text-[#8C95AA]'}`}>
                        {f.tStat.toFixed(2)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">{f.pApprox.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] leading-snug">
              {factorRegression.provenanceNote}
            </div>
          </div>
        </Panel>
      </div>

      {/* Charts: Correlation/Covariance Matrix, Drawdown Area & Plotly VaR Tail Loss */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader
            title={matrixMode === 'COV' ? 'Matriks Kovarians Antar Saham (Ann. ×100)' : 'Matriks Korelasi Antar Saham Portofolio'}
            meta={[matrixMode === 'COV' ? 'Kovarians Return Harian' : 'Return Harian Pearson']}
            actions={
              <SegmentedControl
                value={matrixMode}
                onChange={setMatrixMode}
                ariaLabel="Mode matriks korelasi atau kovarians"
                options={[
                  { value: 'CORR', label: 'Korelasi' },
                  { value: 'COV', label: 'Kovarians' },
                ]}
              />
            }
          />
          <div className="p-3 space-y-2">
            <FinancialCorrelationMatrix
              symbols={corrSymbols}
              matrix={corrMatrix}
              mode={matrixMode}
              height={310}
              exportFilename={`WealthTerminal_${matrixMode}_Matrix`}
              onSelectPair={(pair) => setSelectedPair(pair)}
              testId="risk-correlation-chart"
            />
            {selectedPair && (
              <div className="px-3 py-1.5 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/40 text-[11px] font-mono flex items-center justify-between">
                <span>
                  Pasangan Dipilih: <strong>{selectedPair.rowSymbol}</strong> ↔ <strong>{selectedPair.colSymbol}</strong>
                </span>
                <span className="font-semibold text-[var(--wt-blue)]">
                  {matrixMode === 'CORR'
                    ? `ρ = ${selectedPair.value.toFixed(2)}`
                    : `Cov = ${selectedPair.value.toFixed(4)}`}
                </span>
              </div>
            )}
          </div>
        </Panel>

        <FinancialAreaChart
          title="Kurva Drawdown Portofolio (%)"
          subtitle="Penurunan historis dari puncak ekuitas dengan zoom interaktif"
          badgeText={`VaR 99%: ${formatPct(risk.historicalVar99Pct)}`}
          labels={dates}
          values={risk.drawdownSeries.map((v) => Number(v.toFixed(2)))}
          seriesName="Drawdown (%)"
          tone="negative"
          yAxisSuffix="%"
          height={310}
          exportFilename="WealthTerminal_Risk_Drawdown"
          testId="risk-drawdown-chart"
        />
      </div>

      <PlotlyChartBox
        title="Distribusi Return Harian & Zona Risiko Ekor (VaR 95% / 99%)"
        subtitle="Visualisasi probabilitas kerugian harian ekstrem di sisi kiri distribusi (Plotly Scientific)"
        badgeText={`CVaR 95%: ${formatPct(risk.cvar95Pct)}`}
        data={varPlotlyData}
        layout={varPlotlyLayout}
        height={295}
        empty={varBins.length === 0}
        exportFilename="WealthTerminal_VaR_TailDistribution"
        onExportCsv={() =>
          exportChartDatasetCSV(
            'WealthTerminal_VaR_TailDistribution',
            ['Bin_Mid_%', 'Start_%', 'End_%', 'Days', 'Freq_%', 'Zone'],
            varBins.map((b) => [b.midpoint.toFixed(3), b.start.toFixed(3), b.end.toFixed(3), b.count, b.frequencyPct, b.zone])
          )
        }
        testId="risk-var-tail-plotly"
      />

      {/* 12-Part Structured Risk Intelligence Report + Snapshot History */}
      <Panel testId="risk-12part-report-panel">
        <SectionHeader
          title="Laporan Risk Intelligence Terstruktur 12-Bagian"
          meta={[`Portofolio ${report12.portfolioName}`, `${riskSnapshots.length} Snapshot Tersimpan`]}
          actions={
            <button
              type="button"
              onClick={() =>
                exportToCSV(
                  `RiskReport12_${report12.portfolioName.replace(/\s+/g, '_')}.csv`,
                  ['Bagian', 'Analisis'],
                  report12.sections.map((s) => [s.title, s.content])
                )
              }
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV (12 Bagian)</span>
            </button>
          }
        />
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {report12.sections.map((sec) => (
            <div key={sec.index} className="p-3 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/50 dark:bg-[#0B0D13]/40 space-y-1">
              <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{sec.title}</div>
              <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">{sec.content}</p>
            </div>
          ))}
        </div>

        {riskSnapshots.length > 0 && (
          <div className="border-t border-[#E2E7F0] dark:border-[#232A3B] p-4 space-y-2">
            <div className="text-xs font-semibold">Riwayat Snapshot Risiko Tersimpan (PostgreSQL)</div>
            <div className="overflow-x-auto border border-[#E2E7F0] dark:border-[#232A3B] rounded" tabIndex={0} aria-label="Tabel riwayat snapshot risiko">
              <table className="w-full text-[11px] font-mono">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-1.5 font-sans">Waktu Snapshot</th>
                    <th className="text-right px-2.5 py-1.5">Volatilitas</th>
                    <th className="text-right px-2.5 py-1.5">VaR 95%</th>
                    <th className="text-right px-2.5 py-1.5">Max DD</th>
                    <th className="text-right px-2.5 py-1.5">Beta</th>
                    <th className="text-right px-3 py-1.5">HHI</th>
                  </tr>
                </thead>
                <tbody>
                  {riskSnapshots.slice(0, 10).map((sn) => (
                    <tr key={sn.id} className="wt-table-row">
                      <td className="px-3 py-1.5 font-sans">{new Date(sn.snapshotAt).toLocaleString('id-ID')}</td>
                      <td className="px-2.5 py-1.5 text-right">{sn.annualizedVolPct !== null ? `${sn.annualizedVolPct.toFixed(2)}%` : '—'}</td>
                      <td className="px-2.5 py-1.5 text-right">{sn.var95Pct !== null ? `${sn.var95Pct.toFixed(2)}%` : '—'}</td>
                      <td className="px-2.5 py-1.5 text-right">{sn.maxDrawdownPct !== null ? `${sn.maxDrawdownPct.toFixed(2)}%` : '—'}</td>
                      <td className="px-2.5 py-1.5 text-right">{sn.beta !== null ? sn.beta.toFixed(2) : '—'}</td>
                      <td className="px-3 py-1.5 text-right">{sn.hhiConcentration !== null ? sn.hhiConcentration.toFixed(3) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
