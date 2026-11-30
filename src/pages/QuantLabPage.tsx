import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  FlaskConical,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  Sigma,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import {
  EChartBox,
  EmptyState,
  MetricStrip,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
} from '../components/ui/TerminalPrimitives.tsx';
import { MethodologyPopover } from '../components/ui/MethodologyPopover.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../lib/finance.ts';
import {
  computeACFPACFAndLjungBox,
  computeADFStationarityTest,
  computeDescriptiveAndJarqueBera,
  computeEntropyAndHurst,
  computePCAEigenDecomposition,
  estimateBayesianReturnModel,
  estimateGARCH11,
  fitMarkovSwitching2State,
  runMultivariatePortfolioMonteCarlo,
  runOLSRegressionWithDiagnostics,
  simulateStochasticProcess,
  type StochasticProcessType,
} from '../lib/quantModels.ts';
import { buildQuantNarrativeReport } from '../lib/quantNarrative.ts';
import { QuantNarrativePanel } from '../components/quant/QuantNarrativePanel.tsx';

type QuantTab = 'NARRATIVE' | 'STATISTICS' | 'STOCHASTIC' | 'EXPERIMENTAL' | 'MONTE_CARLO';

interface BarPoint {
  date: string;
  close: number;
}

function toDailyReturns(bars: BarPoint[]): number[] {
  const rets: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    if (bars[i - 1].close > 0 && bars[i].close > 0) {
      rets.push(bars[i].close / bars[i - 1].close - 1);
    }
  }
  return rets;
}

export function QuantLabPage() {
  const { stocks, activePortfolio, apiFetch } = useTerminal();
  const [tab, setTab] = useState<QuantTab>('STATISTICS');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BBCA');

  // Historical bar cache for selected asset, ^JKSE benchmark, and portfolio/universe holdings
  const [barsBySymbol, setBarsBySymbol] = useState<Record<string, BarPoint[]>>({});
  const [loadingBars, setLoadingBars] = useState(false);

  // Stochastic simulator state
  const [stochProcess, setStochProcess] = useState<StochasticProcessType>('GBM');
  const [stochS0, setStochS0] = useState<number>(9500);
  const [stochMuPct, setStochMuPct] = useState<number>(11);
  const [stochSigmaPct, setStochSigmaPct] = useState<number>(22);
  const [stochHorizonY, setStochHorizonY] = useState<number>(1);
  const [stochSteps, setStochSteps] = useState<number>(120);
  const [stochPaths, setStochPaths] = useState<number>(300);
  const [stochKappa, setStochKappa] = useState<number>(1.8);
  const [stochTheta, setStochTheta] = useState<number>(9500);
  const [stochJumpLambda, setStochJumpLambda] = useState<number>(2.5);
  const [stochJumpMeanPct, setStochJumpMeanPct] = useState<number>(-4.0);
  const [stochJumpStdPct, setStochJumpStdPct] = useState<number>(6.5);
  const [stochHestonRho, setStochHestonRho] = useState<number>(-0.55);
  const [stochVolOfVol, setStochVolOfVol] = useState<number>(0.4);
  const [stochSeed, setStochSeed] = useState<number>(202611);

  // Experimental Bayesian prior controls
  const [bayesPriorMeanPct, setBayesPriorMeanPct] = useState<number>(10.5);
  const [bayesPriorStdPct, setBayesPriorStdPct] = useState<number>(8.0);

  // Multivariate Monte Carlo controls
  const [mcMethod, setMcMethod] = useState<'CHOLESKY_PARAMETRIC' | 'HISTORICAL_BLOCK_BOOTSTRAP'>(
    'CHOLESKY_PARAMETRIC'
  );
  const [mcInitialCapital, setMcInitialCapital] = useState<number>(100_000_000);
  const [mcMonthlyContrib, setMcMonthlyContrib] = useState<number>(2_500_000);
  const [mcHorizonYears, setMcHorizonYears] = useState<number>(10);
  const [mcInflationPct, setMcInflationPct] = useState<number>(3.2);
  const [mcTargetWealth, setMcTargetWealth] = useState<number>(650_000_000);
  const [mcRuinDdPct, setMcRuinDdPct] = useState<number>(30);
  const [mcSims, setMcSims] = useState<number>(300);

  // Sync default symbol from active portfolio or universe
  useEffect(() => {
    if (stocks.length === 0) return;
    const firstHolding = activePortfolio?.summary.holdings[0]?.symbol;
    if (firstHolding && stocks.some((s) => s.symbol === firstHolding)) {
      setSelectedSymbol((prev) => (prev ? prev : firstHolding));
    } else if (!stocks.some((s) => s.symbol === selectedSymbol)) {
      setSelectedSymbol(stocks[0].symbol);
    }
  }, [stocks, activePortfolio, selectedSymbol]);

  // Pre-seed Monte Carlo capital from active portfolio
  useEffect(() => {
    if (activePortfolio && activePortfolio.summary.totalValue > 0) {
      const base = Math.round(activePortfolio.summary.totalValue);
      setMcInitialCapital(base);
      setMcTargetWealth(Math.round(base * 2.5));
    }
  }, [activePortfolio?.id]);

  // Symbols needed for PCA & Multivariate MC (holdings or top 4 liquid stocks)
  const basketHoldings = useMemo(() => {
    const hs = activePortfolio?.summary.holdings ?? [];
    if (hs.length >= 2) {
      return hs.slice(0, 6).map((h) => ({ symbol: h.symbol, weightPct: h.weightPct ?? 0 }));
    }
    const fallback = stocks.slice(0, 4);
    const w = fallback.length > 0 ? 100 / fallback.length : 0;
    return fallback.map((s) => ({ symbol: s.symbol, weightPct: Number(w.toFixed(1)) }));
  }, [activePortfolio, stocks]);

  // Fetch ^JKSE, selectedSymbol, and basket holdings histories cleanly
  useEffect(() => {
    let active = true;
    const neededSymbols = Array.from(
      new Set(['^JKSE', selectedSymbol, ...basketHoldings.map((b) => b.symbol)].filter(Boolean))
    );
    const missing = neededSymbols.filter((sym) => !barsBySymbol[sym]);
    if (missing.length === 0) return;

    setLoadingBars(true);
    Promise.allSettled(
      missing.map(async (sym) => {
        if (sym === '^JKSE') {
          const res = await apiFetch<{ bars: BarPoint[] }>('/api/market/indices/%5EJKSE/history');
          return { sym, bars: res.bars ?? [] };
        }
        const res = await apiFetch<{ prices: BarPoint[] }>(`/api/market/stocks/${encodeURIComponent(sym)}`);
        return { sym, bars: res.prices ?? [] };
      })
    )
      .then((results) => {
        if (!active) return;
        const patch: Record<string, BarPoint[]> = {};
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value.bars.length > 0) {
            patch[r.value.sym] = r.value.bars;
          }
        }
        if (Object.keys(patch).length > 0) {
          setBarsBySymbol((prev) => ({ ...prev, ...patch }));
        }
      })
      .finally(() => {
        if (active) setLoadingBars(false);
      });

    return () => {
      active = false;
    };
  }, [selectedSymbol, basketHoldings, barsBySymbol, apiFetch]);

  const activeBars = barsBySymbol[selectedSymbol] ?? [];
  const ihsgBars = barsBySymbol['^JKSE'] ?? [];

  const { stockReturns, ihsgReturns, logPrices } = useMemo(() => {
    const sRet = toDailyReturns(activeBars);
    const bRet = toDailyReturns(ihsgBars);
    const logs = activeBars.filter((b) => b.close > 0).map((b) => Math.log(b.close));
    return { stockReturns: sRet, ihsgReturns: bRet, logPrices: logs };
  }, [activeBars, ihsgBars]);

  // Mod 12 Econometrics computations
  const jbStats = useMemo(() => computeDescriptiveAndJarqueBera(stockReturns), [stockReturns]);
  const adfLogPrice = useMemo(
    () => computeADFStationarityTest(logPrices, `ln(Harga ${selectedSymbol})`),
    [logPrices, selectedSymbol]
  );
  const adfReturns = useMemo(
    () => computeADFStationarityTest(stockReturns, `Return Harian ${selectedSymbol}`),
    [stockReturns, selectedSymbol]
  );
  const acfPacf = useMemo(() => computeACFPACFAndLjungBox(stockReturns, 12), [stockReturns]);
  const olsResult = useMemo(
    () => runOLSRegressionWithDiagnostics(stockReturns, ihsgReturns),
    [stockReturns, ihsgReturns]
  );
  const garchResult = useMemo(() => estimateGARCH11(stockReturns), [stockReturns]);

  const returnsMapForBasket = useMemo(() => {
    const out: Record<string, number[]> = {};
    for (const item of basketHoldings) {
      const bars = barsBySymbol[item.symbol];
      if (bars && bars.length > 20) {
        out[item.symbol] = toDailyReturns(bars);
      }
    }
    return out;
  }, [basketHoldings, barsBySymbol]);

  const pcaResult = useMemo(() => {
    const syms = Object.keys(returnsMapForBasket);
    if (syms.length < 2) return null;
    return computePCAEigenDecomposition(syms, returnsMapForBasket);
  }, [returnsMapForBasket]);

  // Mod 13 Stochastic simulation
  const stochSim = useMemo(
    () =>
      simulateStochasticProcess({
        process: stochProcess,
        s0: Math.max(0.01, stochS0),
        muAnnualPct: stochMuPct,
        sigmaAnnualPct: Math.max(0.5, stochSigmaPct),
        horizonYears: stochHorizonY,
        steps: stochSteps,
        numPaths: stochPaths,
        seed: stochSeed,
        kappa: stochKappa,
        theta: stochTheta,
        jumpIntensityLambda: stochJumpLambda,
        jumpMeanPct: stochJumpMeanPct,
        jumpStdPct: stochJumpStdPct,
        rho: stochHestonRho,
        volOfVol: stochVolOfVol,
      }),
    [
      stochProcess,
      stochS0,
      stochMuPct,
      stochSigmaPct,
      stochHorizonY,
      stochSteps,
      stochPaths,
      stochSeed,
      stochKappa,
      stochTheta,
      stochJumpLambda,
      stochJumpMeanPct,
      stochJumpStdPct,
      stochHestonRho,
      stochVolOfVol,
    ]
  );

  // Mod 14 Experimental computations
  const bayesResult = useMemo(
    () =>
      estimateBayesianReturnModel({
        dailyReturns: stockReturns,
        priorMeanAnnualPct: bayesPriorMeanPct,
        priorStdAnnualPct: bayesPriorStdPct,
      }),
    [stockReturns, bayesPriorMeanPct, bayesPriorStdPct]
  );
  const markovResult = useMemo(() => fitMarkovSwitching2State(stockReturns), [stockReturns]);
  const entropyHurstResult = useMemo(
    () => computeEntropyAndHurst(stockReturns, ihsgReturns),
    [stockReturns, ihsgReturns]
  );

  // Mod 16 Multivariate Monte Carlo
  const mcResult = useMemo(
    () =>
      runMultivariatePortfolioMonteCarlo({
        symbols: basketHoldings.map((b) => b.symbol),
        weightsPct: basketHoldings.map((b) => b.weightPct),
        dailyReturnsBySymbol: returnsMapForBasket,
        initialCapital: Math.max(1_000_000, mcInitialCapital),
        monthlyContribution: Math.max(0, mcMonthlyContrib),
        horizonYears: mcHorizonYears,
        numSimulations: mcSims,
        method: mcMethod,
        targetWealthGoal: Math.max(1_000_000, mcTargetWealth),
        ruinDrawdownThresholdPct: mcRuinDdPct,
        annualInflationPct: mcInflationPct,
      }),
    [
      basketHoldings,
      returnsMapForBasket,
      mcInitialCapital,
      mcMonthlyContrib,
      mcHorizonYears,
      mcSims,
      mcMethod,
      mcTargetWealth,
      mcRuinDdPct,
      mcInflationPct,
    ]
  );

  const selectedStockObj = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) ?? null,
    [stocks, selectedSymbol]
  );

  const allReturnsBySymbol = useMemo(() => {
    const out: Record<string, number[]> = { ...returnsMapForBasket };
    if (selectedSymbol && stockReturns.length > 0) {
      out[selectedSymbol] = stockReturns;
    }
    return out;
  }, [returnsMapForBasket, selectedSymbol, stockReturns]);

  const narrativeReport = useMemo(
    () =>
      buildQuantNarrativeReport({
        symbol: selectedSymbol,
        stock: selectedStockObj,
        activePortfolio,
        stocksUniverse: stocks,
        basketHoldings,
        returnsBySymbol: allReturnsBySymbol,
        jbStats,
        adfLogPrice,
        adfReturns,
        acfPacf,
        olsResult,
        garchResult,
        pcaResult,
        stochSim,
        bayesResult,
        markovResult,
        entropyHurstResult,
        mcResult,
      }),
    [
      selectedSymbol,
      selectedStockObj,
      activePortfolio,
      stocks,
      basketHoldings,
      allReturnsBySymbol,
      jbStats,
      adfLogPrice,
      adfReturns,
      acfPacf,
      olsResult,
      garchResult,
      pcaResult,
      stochSim,
      bayesResult,
      markovResult,
      entropyHurstResult,
      mcResult,
    ]
  );

  const calibrateStochasticFromStock = (sym: string) => {
    const st = stocks.find((s) => s.symbol === sym);
    if (!st) return;
    setSelectedSymbol(sym);
    setStochS0(st.close);
    setStochTheta(st.close);
    const bars = barsBySymbol[sym];
    if (bars && bars.length > 25) {
      const jb = computeDescriptiveAndJarqueBera(toDailyReturns(bars));
      if (jb) {
        setStochMuPct(Math.max(-35, Math.min(45, Math.round(jb.annualizedReturnPct * 10) / 10)));
        setStochSigmaPct(Math.max(5, Math.min(90, Math.round(jb.annualizedVolPct * 10) / 10)));
      }
    }
  };

  // ECharts options
  const histOption = useMemo(() => {
    if (!jbStats) return {};
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['Frekuensi Aktual', 'Kurva Normal'], top: 0 },
      grid: { left: 45, right: 20, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: jbStats.histogramBins.map((b) => b.label) },
      yAxis: { type: 'value', name: 'Hari' },
      series: [
        {
          name: 'Frekuensi Aktual',
          type: 'bar',
          data: jbStats.histogramBins.map((b) => b.actualCount),
          itemStyle: { color: '#6C7CFF', borderRadius: [3, 3, 0, 0] },
        },
        {
          name: 'Kurva Normal',
          type: 'line',
          smooth: true,
          data: jbStats.histogramBins.map((b) => b.normalExpectedCount),
          lineStyle: { color: '#E5A93B', width: 2 },
          itemStyle: { color: '#E5A93B' },
        },
      ],
    };
  }, [jbStats]);

  const qqOption = useMemo(() => {
    if (!jbStats) return {};
    const pts = jbStats.qqPoints.map((p) => [p.theoreticalZ, p.sampleZ]);
    const minZ = -3.2;
    const maxZ = 3.2;
    return {
      tooltip: { trigger: 'item' },
      grid: { left: 48, right: 22, top: 24, bottom: 36 },
      xAxis: { type: 'value', name: 'Theoretical Normal Z', min: minZ, max: maxZ },
      yAxis: { type: 'value', name: 'Sample Standardized Z' },
      series: [
        {
          name: 'Q-Q Kuantil',
          type: 'scatter',
          symbolSize: 6,
          data: pts,
          itemStyle: { color: '#22D3EE' },
        },
        {
          name: 'Garis 45° Normal',
          type: 'line',
          showSymbol: false,
          data: [
            [minZ, minZ],
            [maxZ, maxZ],
          ],
          lineStyle: { color: '#F05A66', type: 'dashed', width: 1.5 },
        },
      ],
    };
  }, [jbStats]);

  const acfOption = useMemo(() => {
    if (!acfPacf) return {};
    const bound = acfPacf.lags[0]?.upperBound95 ?? 0.15;
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['ACF', 'PACF'], top: 0 },
      grid: { left: 46, right: 22, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: acfPacf.lags.map((l) => `L${l.lag}`) },
      yAxis: { type: 'value', min: -0.5, max: 0.5 },
      series: [
        {
          name: 'ACF',
          type: 'bar',
          data: acfPacf.lags.map((l) => l.acf),
          itemStyle: { color: '#6C7CFF' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#E5A93B', type: 'dashed' },
            data: [{ yAxis: bound }, { yAxis: -bound }],
          },
        },
        {
          name: 'PACF',
          type: 'bar',
          data: acfPacf.lags.map((l) => l.pacf),
          itemStyle: { color: '#1FD195' },
        },
      ],
    };
  }, [acfPacf]);

  const olsOption = useMemo(() => {
    if (!olsResult) return {};
    const xs = olsResult.scatterPoints.map((p) => p.xPct);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const linePts = [
      [minX, Number((olsResult.alphaDailyPct + olsResult.beta * minX).toFixed(2))],
      [maxX, Number((olsResult.alphaDailyPct + olsResult.beta * maxX).toFixed(2))],
    ];
    return {
      tooltip: { trigger: 'item' },
      grid: { left: 50, right: 20, top: 24, bottom: 36 },
      xAxis: { type: 'value', name: 'Return IHSG (%)' },
      yAxis: { type: 'value', name: `Return ${selectedSymbol} (%)` },
      series: [
        {
          name: 'Observasi Harian',
          type: 'scatter',
          symbolSize: 5,
          data: olsResult.scatterPoints.map((p) => [p.xPct, p.yPct]),
          itemStyle: { color: 'rgba(108, 124, 255, 0.72)' },
        },
        {
          name: 'Garis Regresi OLS',
          type: 'line',
          showSymbol: false,
          data: linePts,
          lineStyle: { color: '#E5A93B', width: 2 },
        },
      ],
    };
  }, [olsResult, selectedSymbol]);

  const garchOption = useMemo(() => {
    if (!garchResult) return {};
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 20, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: garchResult.conditionalVolSeriesPct.map((_, i) => `t-${garchResult.conditionalVolSeriesPct.length - i}`),
      },
      yAxis: { type: 'value', name: 'Vol Bersyarat (% p.a.)' },
      series: [
        {
          name: 'GARCH(1,1) σ_t',
          type: 'line',
          showSymbol: false,
          smooth: true,
          data: garchResult.conditionalVolSeriesPct,
          lineStyle: { color: '#F05A66', width: 2 },
          areaStyle: { color: 'rgba(240, 90, 102, 0.14)' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#8C95AA', type: 'dashed' },
            data: [{ yAxis: garchResult.unconditionalAnnualVolPct, name: 'Uncond Vol' }],
          },
        },
      ],
    };
  }, [garchResult]);

  const stochFanOption = useMemo(() => {
    const xData = stochSim.timeAxisYears.map((t) => `${t.toFixed(2)}y`);
    const sampleSeries = stochSim.samplePaths.slice(0, 6).map((path, idx) => ({
      name: `Jalur #${idx + 1}`,
      type: 'line',
      showSymbol: false,
      data: path,
      lineStyle: { width: 1, opacity: 0.32, color: '#8C95AA' },
      silent: true,
    }));
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['P5', 'Median (P50)', 'P95'], top: 0 },
      grid: { left: 62, right: 20, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: xData },
      yAxis: { type: 'value', scale: true },
      series: [
        ...sampleSeries,
        {
          name: 'P5',
          type: 'line',
          showSymbol: false,
          data: stochSim.p5Path,
          lineStyle: { color: '#F05A66', type: 'dashed', width: 1.5 },
        },
        {
          name: 'Median (P50)',
          type: 'line',
          showSymbol: false,
          data: stochSim.p50Path,
          lineStyle: { color: '#6C7CFF', width: 2.5 },
        },
        {
          name: 'P95',
          type: 'line',
          showSymbol: false,
          data: stochSim.p95Path,
          lineStyle: { color: '#1FD195', type: 'dashed', width: 1.5 },
        },
      ],
    };
  }, [stochSim]);

  const stochHistOption = useMemo(() => {
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 45, right: 20, top: 20, bottom: 34 },
      xAxis: { type: 'category', data: stochSim.terminalHistogram.map((b) => b.binLabel) },
      yAxis: { type: 'value', name: 'Jalur' },
      series: [
        {
          name: 'Distribusi Terminal',
          type: 'bar',
          data: stochSim.terminalHistogram.map((b) => b.count),
          itemStyle: { color: '#22D3EE', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [stochSim]);

  const bayesChartOption = useMemo(() => {
    if (!bayesResult) return {};
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['Prior Density', 'Posterior Density'], top: 0 },
      grid: { left: 48, right: 20, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: bayesResult.posteriorDensityCurve.map((d) => `${d.ratePct}%`) },
      yAxis: { type: 'value', name: 'Densitas' },
      series: [
        {
          name: 'Prior Density',
          type: 'line',
          showSymbol: false,
          smooth: true,
          data: bayesResult.posteriorDensityCurve.map((d) => d.priorDensity),
          lineStyle: { color: '#8C95AA', type: 'dashed', width: 1.8 },
        },
        {
          name: 'Posterior Density',
          type: 'line',
          showSymbol: false,
          smooth: true,
          data: bayesResult.posteriorDensityCurve.map((d) => d.posteriorDensity),
          lineStyle: { color: '#1FD195', width: 2.4 },
          areaStyle: { color: 'rgba(31, 209, 149, 0.16)' },
        },
      ],
    };
  }, [bayesResult]);

  const markovChartOption = useMemo(() => {
    if (!markovResult) return {};
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 20, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: markovResult.highVolProbSeriesPct.map((_, i) => `t-${markovResult.highVolProbSeriesPct.length - i}`),
      },
      yAxis: { type: 'value', min: 0, max: 100, name: 'Prob High-Vol (%)' },
      series: [
        {
          name: 'P(Rezim Bergejolak)',
          type: 'line',
          showSymbol: false,
          data: markovResult.highVolProbSeriesPct,
          lineStyle: { color: '#E5A93B', width: 2 },
          areaStyle: { color: 'rgba(229, 169, 59, 0.18)' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#F05A66', type: 'dashed' },
            data: [{ yAxis: 50 }],
          },
        },
      ],
    };
  }, [markovResult]);

  const mcFanOption = useMemo(() => {
    return {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (val: unknown) => formatCompactIDR(Number(val)),
      },
      legend: { data: ['P10 Pesimis', 'Median P50 (Nominal)', 'P50 Riil (Inflasi)', 'P90 Optimis', 'Modal Disetor'], top: 0 },
      grid: { left: 72, right: 20, top: 36, bottom: 32 },
      xAxis: { type: 'category', data: mcResult.yearsAxis.map((y) => `Thn ${y}`) },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (v: number) => formatCompactIDR(v) },
      },
      series: [
        {
          name: 'P10 Pesimis',
          type: 'line',
          showSymbol: false,
          data: mcResult.p10Nominal,
          lineStyle: { color: '#F05A66', type: 'dashed', width: 1.5 },
        },
        {
          name: 'Median P50 (Nominal)',
          type: 'line',
          showSymbol: false,
          data: mcResult.p50Nominal,
          lineStyle: { color: '#6C7CFF', width: 2.5 },
        },
        {
          name: 'P50 Riil (Inflasi)',
          type: 'line',
          showSymbol: false,
          data: mcResult.p50Real,
          lineStyle: { color: '#22D3EE', width: 2 },
        },
        {
          name: 'P90 Optimis',
          type: 'line',
          showSymbol: false,
          data: mcResult.p90Nominal,
          lineStyle: { color: '#1FD195', type: 'dashed', width: 1.5 },
        },
        {
          name: 'Modal Disetor',
          type: 'line',
          showSymbol: false,
          data: mcResult.contributedPath,
          lineStyle: { color: '#8C95AA', type: 'dotted', width: 1.5 },
        },
      ],
    };
  }, [mcResult]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Laboratorium Kuantitatif, Ekonometrika & Simulasi"
        subtitle="Suite analisis statistik empiris BEI (Jarque-Bera, ADF, ACF/PACF, OLS, GARCH, PCA), simulasi proses stokastik, riset eksperimental Bayesian/Markov/Hurst, dan Monte Carlo portofolio multivariat."
        meta={[
          `Emiten Aktif: ${selectedSymbol}`,
          `Observasi: ${stockReturns.length} hari`,
          activePortfolio ? `Portofolio: ${activePortfolio.name}` : 'Mode Benchmark',
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="quant-lab-symbol" className="sr-only">
              Pilih emiten BEI untuk analisis kuantitatif
            </label>
            <select
              id="quant-lab-symbol"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="wt-select !h-8 text-xs"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
            <SegmentedControl
              value={tab}
              onChange={setTab}
              ariaLabel="Sub-modul Laboratorium Kuantitatif"
              options={[
                { value: 'NARRATIVE', label: 'Narasi & Prescriptive' },
                { value: 'STATISTICS', label: 'Statistik & Ekonometrika' },
                { value: 'STOCHASTIC', label: 'Simulasi Stokastik' },
                { value: 'EXPERIMENTAL', label: 'Model Eksperimental' },
                { value: 'MONTE_CARLO', label: 'Portofolio Monte Carlo' },
              ]}
            />
          </div>
        }
      />

      {loadingBars && stockReturns.length < 15 && (
        <Panel className="p-4 text-xs text-[#475569] dark:text-[#8C95AA]">
          Memuat histori harga harian {selectedSymbol} &amp; IHSG dari database...
        </Panel>
      )}

      {tab !== 'NARRATIVE' && (
        <Panel className="px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]">
              <span className="text-[#0284C7] dark:text-[#22D3EE]">Executive Quant Narrative</span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="text-[#475569] dark:text-[#8C95AA]">{narrativeReport.postureTitle}</span>
            </div>
            <p className="text-xs text-[#0F172A] dark:text-[#F1F5F9] mt-0.5 leading-snug">
              <strong className="font-semibold">{narrativeReport.executiveHeadline}:</strong>{' '}
              <span className="text-[#475569] dark:text-[#CBD5E1]">
                Opsi utama: {narrativeReport.options[0]?.shortActionLabel} (ΔVol{' '}
                <span className="font-mono tabular-nums">
                  {narrativeReport.options[0]?.impact.portfolioVolDeltaPct >= 0 ? '+' : ''}
                  {narrativeReport.options[0]?.impact.portfolioVolDeltaPct}%
                </span>
                , Peluang Target{' '}
                <span className="font-mono tabular-nums">
                  {narrativeReport.options[0]?.impact.goalProbAfterPct}%
                </span>
                ).
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTab('NARRATIVE')}
            className="px-3 py-1.5 rounded-lg border border-[#E2E7F0] dark:border-[#232A3B] text-[11.5px] font-semibold text-[#0284C7] dark:text-[#22D3EE] hover:bg-[#F5F7FA] dark:hover:bg-[#1C2233] shrink-0 transition-colors cursor-pointer"
          >
            Buka Analisis Naratif &amp; Dampak Portofolio
          </button>
        </Panel>
      )}

      {tab === 'NARRATIVE' && (
        <QuantNarrativePanel
          report={narrativeReport}
          onJumpToTab={(targetTab) => setTab(targetTab)}
        />
      )}

      {tab === 'STATISTICS' && (
        <div className="space-y-4">
          {!jbStats ? (
            <Panel>
              <EmptyState
                title="Histori Return Belum Mencukupi"
                description={`Dibutuhkan minimal 15 hari perdagangan untuk menghitung statistik deskriptif, uji normalitas Jarque-Bera, ACF/PACF, dan GARCH(1,1) pada ${selectedSymbol}.`}
              />
            </Panel>
          ) : (
            <>
              <MetricStrip
                columns={6}
                items={[
                  {
                    label: 'Return Tahunan',
                    value: `${jbStats.annualizedReturnPct >= 0 ? '+' : ''}${jbStats.annualizedReturnPct}%`,
                    subValue: `Harian ${jbStats.meanDailyPct}%`,
                    tone: jbStats.annualizedReturnPct >= 0 ? 'positive' : 'negative',
                  },
                  {
                    label: 'Volatilitas Tahunan',
                    value: `${jbStats.annualizedVolPct}%`,
                    subValue: `Std harian ${jbStats.stdDailyPct}%`,
                  },
                  {
                    label: 'Skew / Excess Kurtosis',
                    value: `${jbStats.skewness} / ${jbStats.excessKurtosis}`,
                    subValue: `Min ${jbStats.minPct}% · Max ${jbStats.maxPct}%`,
                    tone: jbStats.excessKurtosis > 2 ? 'warning' : 'neutral',
                  },
                  {
                    label: 'Jarque-Bera (Norm.)',
                    value: `${jbStats.jarqueBeraStat}`,
                    subValue: `p=${jbStats.jarqueBeraPValue} (${jbStats.isNormalAt5Pct ? 'Normal' : 'Fat-Tail'})`,
                    tone: jbStats.isNormalAt5Pct ? 'positive' : 'warning',
                  },
                  {
                    label: 'ADF Return (5%)',
                    value: adfReturns ? `τ = ${adfReturns.tauStatistic}` : 'N/A',
                    subValue: adfReturns
                      ? adfReturns.isStationary5Pct
                        ? 'Stasioner (< -2.89)'
                        : 'Non-Stasioner'
                      : 'Butuh ≥25 bar',
                    tone: adfReturns?.isStationary5Pct ? 'positive' : 'warning',
                  },
                  {
                    label: 'GARCH(1,1) Cond Vol',
                    value: garchResult ? `${garchResult.currentConditionalAnnualVolPct}%` : 'N/A',
                    subValue: garchResult ? `α=${garchResult.alpha} β=${garchResult.beta} (Pers. ${garchResult.persistence})` : 'Butuh ≥30 bar',
                  },
                ]}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Panel>
                  <SectionHeader
                    title="Distribusi Return Harian vs Kurva Normal"
                    meta={[`N=${jbStats.n}`, `JB=${jbStats.jarqueBeraStat} (p=${jbStats.jarqueBeraPValue})`]}
                  />
                  <div className="p-3">
                    <EChartBox option={histOption} height={260} fullscreenTitle={`Histogram Return ${selectedSymbol}`} />
                  </div>
                </Panel>

                <Panel>
                  <SectionHeader
                    title="Normal Q-Q Plot (Ekor Distribusi)"
                    meta={['Penyimpangan dari garis 45° menandakan fat-tails / skewness']}
                  />
                  <div className="p-3">
                    <EChartBox option={qqOption} height={260} fullscreenTitle={`Q-Q Plot ${selectedSymbol}`} />
                  </div>
                </Panel>

                <Panel>
                  <SectionHeader
                    title="Autokorelasi ACF & PACF (Lag 1–12)"
                    meta={
                      acfPacf
                        ? [
                            `Ljung-Box Q=${acfPacf.ljungBoxQ}`,
                            `p=${acfPacf.ljungBoxPApprox}`,
                            acfPacf.hasSignificantAutocorrelation ? 'Ada Memori Serial' : 'Mendekati White Noise',
                          ]
                        : []
                    }
                  />
                  <div className="p-3">
                    {acfPacf ? (
                      <EChartBox option={acfOption} height={250} fullscreenTitle={`ACF & PACF ${selectedSymbol}`} />
                    ) : (
                      <div className="py-12 text-center text-xs text-[#475569] dark:text-[#8C95AA]">
                        Butuh minimal 22 observasi return.
                      </div>
                    )}
                  </div>
                </Panel>

                <Panel>
                  <SectionHeader
                    title={`Regresi OLS ${selectedSymbol} terhadap IHSG (^JKSE)`}
                    meta={
                      olsResult
                        ? [
                            `β=${olsResult.beta} (t=${olsResult.tStatSlope})`,
                            `α=${olsResult.alphaAnnualPct}%/thn`,
                            `R²=${olsResult.rSquared}`,
                          ]
                        : []
                    }
                  />
                  <div className="p-3">
                    {olsResult ? (
                      <EChartBox option={olsOption} height={250} fullscreenTitle={`OLS Scatter ${selectedSymbol} vs IHSG`} />
                    ) : (
                      <div className="py-12 text-center text-xs text-[#475569] dark:text-[#8C95AA]">
                        Histori gabungan IHSG dan {selectedSymbol} belum mencukupi.
                      </div>
                    )}
                  </div>
                </Panel>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <Panel className="lg:col-span-7">
                  <SectionHeader
                    title="GARCH(1,1) Conditional Volatility Time Series"
                    meta={
                      garchResult
                        ? [
                            `Uncond Vol: ${garchResult.unconditionalAnnualVolPct}%`,
                            `Persistensi (α+β): ${garchResult.persistence}`,
                            `LogL: ${garchResult.logLikelihood}`,
                          ]
                        : []
                    }
                    actions={<MethodologyPopover metricId="garch_11" />}
                  />
                  <div className="p-3">
                    {garchResult ? (
                      <EChartBox option={garchOption} height={250} fullscreenTitle={`GARCH(1,1) ${selectedSymbol}`} />
                    ) : (
                      <div className="py-10 text-center text-xs text-[#475569] dark:text-[#8C95AA]">
                        Butuh minimal 30 return harian untuk estimasi Quasi-MLE GARCH(1,1).
                      </div>
                    )}
                  </div>
                </Panel>

                <Panel className="lg:col-span-5">
                  <SectionHeader
                    title="Uji Stasioneritas ADF & PCA Portofolio"
                    meta={[`Basket: ${basketHoldings.map((b) => b.symbol).join(', ')}`]}
                  />
                  <div className="p-3 space-y-3 text-xs">
                    <div className="space-y-1.5">
                      {adfLogPrice && (
                        <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="font-semibold">{adfLogPrice.seriesName}</span>
                            <span className={adfLogPrice.isStationary5Pct ? 'text-[#1FD195]' : 'text-[#E5A93B]'}>
                              τ = {adfLogPrice.tauStatistic} (crit {adfLogPrice.critical5Pct})
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] mt-0.5">
                            {adfLogPrice.interpretation}
                          </p>
                        </div>
                      )}
                      {adfReturns && (
                        <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="font-semibold">{adfReturns.seriesName}</span>
                            <span className={adfReturns.isStationary5Pct ? 'text-[#1FD195]' : 'text-[#F05A66]'}>
                              τ = {adfReturns.tauStatistic} (crit {adfReturns.critical5Pct})
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] mt-0.5">
                            {adfReturns.interpretation}
                          </p>
                        </div>
                      )}
                    </div>

                    {pcaResult && (
                      <div className="overflow-x-auto">
                        <div className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mb-1.5">
                          PCA Eigen-Decomposition (Matriks Korelasi)
                        </div>
                        <table className="w-full text-[11px] font-mono tabular-nums">
                          <thead>
                            <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                              <th className="py-1 pr-2">PC</th>
                              <th className="py-1 pr-2 text-right">Eigen</th>
                              <th className="py-1 pr-2 text-right">Var %</th>
                              <th className="py-1 text-right">Kum %</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pcaResult.components.slice(0, 4).map((c) => (
                              <tr key={c.pcIndex} className="border-b last:border-b-0 border-[#E2E7F0]/60 dark:border-[#232A3B]/60">
                                <td className="py-1 pr-2 font-semibold">PC{c.pcIndex}</td>
                                <td className="py-1 pr-2 text-right">{c.eigenvalue}</td>
                                <td className="py-1 pr-2 text-right text-[#4F5FEF] dark:text-[#8D9BFF]">
                                  {c.varianceExplainedPct}%
                                </td>
                                <td className="py-1 text-right">{c.cumulativeVariancePct}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </Panel>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'STOCHASTIC' && (
        <div className="space-y-4">
          <div className="px-3.5 py-2.5 rounded-xl border border-[#E5A93B]/40 bg-[#E5A93B]/10 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#F1F5F9]">
              <FlaskConical className="w-4 h-4 text-[#D97706] dark:text-[#E5A93B] shrink-0" />
              <span>
                <strong className="font-mono">SIMULATED:</strong> Jalur harga stokastik bersifat sintetis berbasis parameter SDE (bukan prediksi harga BEI aktual).
              </span>
            </div>
            <button
              type="button"
              onClick={() => calibrateStochasticFromStock(selectedSymbol)}
              className="wt-btn-secondary !h-7 text-[11px]"
            >
              Kalibrasi dari {selectedSymbol}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-4 p-3.5 space-y-3 text-xs">
              <div className="font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
                Parameter Persamaan Diferensial Stokastik (SDE)
              </div>

              <div>
                <label htmlFor="stoch-process" className="block text-[11px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
                  Model Proses Stokastik
                </label>
                <select
                  id="stoch-process"
                  value={stochProcess}
                  onChange={(e) => setStochProcess(e.target.value as StochasticProcessType)}
                  className="wt-select w-full !h-8 text-xs"
                >
                  <option value="GBM">Geometric Brownian Motion (GBM)</option>
                  <option value="ABM">Arithmetic Brownian Motion (ABM)</option>
                  <option value="ORNSTEIN_UHLENBECK">Ornstein–Uhlenbeck Mean Reversion</option>
                  <option value="VASICEK">Vasicek Interest Rate / Spread</option>
                  <option value="MERTON_JUMP">Merton Jump-Diffusion (Ekor Ekstrem)</option>
                  <option value="HESTON">Heston Stochastic Volatility</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="stoch-s0" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Nilai Awal (S0)
                  </label>
                  <input
                    id="stoch-s0"
                    type="number"
                    step="any"
                    value={stochS0}
                    onChange={(e) => setStochS0(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="stoch-t" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Horizon (Tahun)
                  </label>
                  <input
                    id="stoch-t"
                    type="number"
                    min={0.1}
                    max={25}
                    step={0.25}
                    value={stochHorizonY}
                    onChange={(e) => setStochHorizonY(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="stoch-mu" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Drift Tahunan μ (%)
                  </label>
                  <input
                    id="stoch-mu"
                    type="number"
                    step={0.5}
                    value={stochMuPct}
                    onChange={(e) => setStochMuPct(Number(e.target.value))}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="stoch-sig" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Volatilitas σ (% p.a.)
                  </label>
                  <input
                    id="stoch-sig"
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={stochSigmaPct}
                    onChange={(e) => setStochSigmaPct(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="stoch-steps" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Langkah Diskret
                  </label>
                  <input
                    id="stoch-steps"
                    type="number"
                    min={20}
                    max={300}
                    value={stochSteps}
                    onChange={(e) => setStochSteps(Number(e.target.value) || 60)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="stoch-paths" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Jumlah Jalur
                  </label>
                  <input
                    id="stoch-paths"
                    type="number"
                    min={50}
                    max={1000}
                    step={50}
                    value={stochPaths}
                    onChange={(e) => setStochPaths(Number(e.target.value) || 200)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
              </div>

              {(stochProcess === 'ORNSTEIN_UHLENBECK' || stochProcess === 'VASICEK' || stochProcess === 'HESTON') && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B]">
                  <div>
                    <label htmlFor="stoch-kappa" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Mean Reversion κ
                    </label>
                    <input
                      id="stoch-kappa"
                      type="number"
                      min={0.1}
                      step={0.1}
                      value={stochKappa}
                      onChange={(e) => setStochKappa(Number(e.target.value) || 1)}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                  {stochProcess !== 'HESTON' ? (
                    <div>
                      <label htmlFor="stoch-theta" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Target Jangka Panjang θ
                      </label>
                      <input
                        id="stoch-theta"
                        type="number"
                        step="any"
                        value={stochTheta}
                        onChange={(e) => setStochTheta(Number(e.target.value) || 1)}
                        className="wt-input w-full !h-8 font-mono text-xs"
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="stoch-rho" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Korelasi Vol ρ (-0.95..0.95)
                      </label>
                      <input
                        id="stoch-rho"
                        type="number"
                        min={-0.95}
                        max={0.95}
                        step={0.05}
                        value={stochHestonRho}
                        onChange={(e) => setStochHestonRho(Number(e.target.value))}
                        className="wt-input w-full !h-8 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              {stochProcess === 'MERTON_JUMP' && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B]">
                  <div>
                    <label htmlFor="stoch-lam" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Jump λ/thn
                    </label>
                    <input
                      id="stoch-lam"
                      type="number"
                      min={0}
                      step={0.5}
                      value={stochJumpLambda}
                      onChange={(e) => setStochJumpLambda(Number(e.target.value))}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="stoch-jm" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Jump Mean %
                    </label>
                    <input
                      id="stoch-jm"
                      type="number"
                      step={0.5}
                      value={stochJumpMeanPct}
                      onChange={(e) => setStochJumpMeanPct(Number(e.target.value))}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="stoch-js" className="block text-[10px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Jump Std %
                    </label>
                    <input
                      id="stoch-js"
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={stochJumpStdPct}
                      onChange={(e) => setStochJumpStdPct(Number(e.target.value) || 1)}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B]">
                <span className="font-mono text-[10.5px] text-[#475569] dark:text-[#8C95AA]">
                  Seed: {stochSeed}
                </span>
                <button
                  type="button"
                  onClick={() => setStochSeed((s) => s + 17)}
                  className="wt-btn-primary !h-7 text-[11px]"
                >
                  Acak Seed Baru
                </button>
              </div>
            </Panel>

            <div className="lg:col-span-8 space-y-4">
              <MetricStrip
                columns={5}
                items={[
                  { label: 'Mean Terminal', value: stochSim.terminalMean.toLocaleString('id-ID') },
                  { label: 'Median (P50)', value: stochSim.terminalMedian.toLocaleString('id-ID'), tone: 'positive' },
                  { label: 'Std Dev Terminal', value: stochSim.terminalStd.toLocaleString('id-ID') },
                  {
                    label: 'Prob >= S0',
                    value: `${stochSim.probAboveInitialPct}%`,
                    tone: stochSim.probAboveInitialPct >= 50 ? 'positive' : 'warning',
                  },
                  {
                    label: 'Rentang Min–Max',
                    value: `${stochSim.terminalMin.toLocaleString('id-ID')}–${stochSim.terminalMax.toLocaleString('id-ID')}`,
                  },
                ]}
              />

              <Panel>
                <SectionHeader
                  title="Jalur Simulasi Stokastik & Pita Kuantil (P5 – P50 – P95)"
                  meta={[stochSim.equationSummary]}
                />
                <div className="p-3">
                  <EChartBox option={stochFanOption} height={270} fullscreenTitle="Simulasi SDE Stokastik" />
                </div>
              </Panel>

              <Panel>
                <SectionHeader title="Distribusi Nilai Terminal Simulasi" meta={[`${stochPaths} jalur`]} />
                <div className="p-3">
                  <EChartBox option={stochHistOption} height={210} fullscreenTitle="Histogram Terminal SDE" />
                </div>
              </Panel>
            </div>
          </div>
        </div>
      )}

      {tab === 'EXPERIMENTAL' && (
        <div className="space-y-4">
          <div className="px-3.5 py-2.5 rounded-xl border border-[#F05A66]/40 bg-[#F05A66]/10 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#D63C49] dark:text-[#F05A66] shrink-0 mt-0.5" />
            <div className="text-[#0F172A] dark:text-[#F1F5F9]">
              <strong className="font-mono">EXPERIMENTAL_RESEARCH:</strong> Modul ini menjalankan pembaruan Bayesian konjugat, filter rezim Markov-Switching 2-State (Hamilton EM), Entropi Shannon/KL, dan Eksponen Hurst R/S. Hasil ditujukan untuk riset kuantitatif eksploratif dan sensitif terhadap panjang sampel historis.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-6">
              <SectionHeader
                title={`Model Return Bayesian (${selectedSymbol})`}
                meta={['EXPERIMENTAL_RESEARCH', 'Prior Konjugat Normal-Normal']}
                actions={
                  <div className="flex items-center gap-2 text-[11px]">
                    <label htmlFor="bayes-prior-m" className="text-[#475569] dark:text-[#8C95AA]">
                      Prior μ%
                    </label>
                    <input
                      id="bayes-prior-m"
                      type="number"
                      step={0.5}
                      value={bayesPriorMeanPct}
                      onChange={(e) => setBayesPriorMeanPct(Number(e.target.value))}
                      className="wt-input !w-16 !h-7 font-mono text-xs"
                    />
                    <label htmlFor="bayes-prior-sd" className="text-[#475569] dark:text-[#8C95AA]">
                      σ%
                    </label>
                    <input
                      id="bayes-prior-sd"
                      type="number"
                      min={1}
                      step={0.5}
                      value={bayesPriorStdPct}
                      onChange={(e) => setBayesPriorStdPct(Number(e.target.value) || 1)}
                      className="wt-input !w-14 !h-7 font-mono text-xs"
                    />
                  </div>
                }
              />
              <div className="p-3 space-y-3">
                {bayesResult ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                      <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                        <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Sample Mean</div>
                        <div className="font-semibold">{bayesResult.sampleMeanAnnualPct}%</div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                        <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Posterior Mean</div>
                        <div className="font-semibold text-[#1FD195]">{bayesResult.posteriorMeanAnnualPct}%</div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                        <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">95% Credible Int.</div>
                        <div className="font-semibold">
                          [{bayesResult.credibleInterval95Pct[0]}%, {bayesResult.credibleInterval95Pct[1]}%]
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                        <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">P(Return &gt; 0)</div>
                        <div className="font-semibold">{bayesResult.probPositiveReturnPct}%</div>
                      </div>
                    </div>
                    <EChartBox option={bayesChartOption} height={220} fullscreenTitle="Distribusi Prior vs Posterior Bayesian" />
                    <p className="text-[11px] text-[#475569] dark:text-[#8C95AA]">{bayesResult.limitation}</p>
                  </>
                ) : (
                  <div className="py-10 text-center text-xs text-[#475569] dark:text-[#8C95AA]">
                    Butuh minimal 15 observasi return harian.
                  </div>
                )}
              </div>
            </Panel>

            <Panel className="lg:col-span-6">
              <SectionHeader
                title={`2-State Markov Regime-Switching (${selectedSymbol})`}
                meta={
                  markovResult
                    ? [
                        `Status: ${markovResult.currentRegimeLabel}`,
                        `P(High-Vol Saat Ini): ${markovResult.currentHighVolProbPct}%`,
                      ]
                    : ['EXPERIMENTAL_RESEARCH']
                }
              />
              <div className="p-3 space-y-3">
                {markovResult ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                      <div className="p-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                        <div className="text-[10px] font-semibold text-[#1FD195]">Rezim 0: Tenang (Low-Vol)</div>
                        <div className="mt-1">
                          μ={markovResult.lowVolState.meanAnnualPct}% · σ={markovResult.lowVolState.volAnnualPct}% · Stat={markovResult.lowVolState.stationaryProbPct}%
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                        <div className="text-[10px] font-semibold text-[#E5A93B]">Rezim 1: Bergejolak (High-Vol)</div>
                        <div className="mt-1">
                          μ={markovResult.highVolState.meanAnnualPct}% · σ={markovResult.highVolState.volAnnualPct}% · Stat={markovResult.highVolState.stationaryProbPct}%
                        </div>
                      </div>
                    </div>
                    <EChartBox option={markovChartOption} height={220} fullscreenTitle="Markov High-Vol Regime Probability" />
                    <div className="text-[11px] font-mono text-[#475569] dark:text-[#8C95AA] flex flex-wrap justify-between gap-2">
                      <span>
                        Matriks Transisi P00={markovResult.transitionMatrix[0][0]}, P01={markovResult.transitionMatrix[0][1]} | P10={markovResult.transitionMatrix[1][0]}, P11={markovResult.transitionMatrix[1][1]}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="py-10 text-center text-xs text-[#475569] dark:text-[#8C95AA]">
                    Butuh minimal 30 observasi return harian untuk filter 2-State Markov EM.
                  </div>
                )}
              </div>
            </Panel>
          </div>

          <Panel>
            <SectionHeader
              title="Information Entropy, KL Divergence & R/S Hurst Fractal Exponent"
              meta={['EXPERIMENTAL_RESEARCH', `N=${entropyHurstResult?.observations ?? 0}`]}
            />
            <div className="p-3.5">
              {entropyHurstResult ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="text-[10px] uppercase text-[#475569] dark:text-[#8C95AA]">Shannon Entropy</div>
                    <div className="font-mono text-base font-semibold mt-1">{entropyHurstResult.shannonEntropyBits} bits</div>
                    <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">
                      Normalized: {entropyHurstResult.normalizedEntropyPct}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="text-[10px] uppercase text-[#475569] dark:text-[#8C95AA]">KL Div vs IHSG</div>
                    <div className="font-mono text-base font-semibold mt-1">
                      {entropyHurstResult.klDivergenceVsBenchmark ?? 'N/A'}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">Jarak distribusi return</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="text-[10px] uppercase text-[#475569] dark:text-[#8C95AA]">Hurst Exponent (H)</div>
                    <div className="font-mono text-base font-semibold mt-1 text-[#4F5FEF] dark:text-[#8D9BFF]">
                      {entropyHurstResult.hurstExponent}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">
                      Dimensi Fraktal: {entropyHurstResult.fractalDimension}
                    </div>
                  </div>
                  <div className="sm:col-span-2 p-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="text-[10px] uppercase text-[#475569] dark:text-[#8C95AA]">Interpretasi &amp; Batasan</div>
                    <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] mt-1">
                      {entropyHurstResult.regimeInterpretation}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#8C95AA] mt-1">
                      {entropyHurstResult.limitation}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-[#475569] dark:text-[#8C95AA]">
                  Butuh minimal 32 return harian untuk estimasi R/S Hurst &amp; Entropy.
                </div>
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'MONTE_CARLO' && (
        <div className="space-y-4">
          <div className="px-3.5 py-2.5 rounded-xl border border-[#E5A93B]/40 bg-[#E5A93B]/10 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#F1F5F9]">
              <Sparkles className="w-4 h-4 text-[#D97706] dark:text-[#E5A93B] shrink-0" />
              <span>
                <strong className="font-mono">SIMULATED ({mcMethod === 'CHOLESKY_PARAMETRIC' ? 'Cholesky Kovarians Multivariat' : 'Historical 21D Block Bootstrap'}):</strong> Proyeksi akumulasi kekayaan berbasis kovarians historis emiten ({basketHoldings.map((b) => `${b.symbol} ${b.weightPct}%`).join(', ')}).
              </span>
            </div>
            <SegmentedControl
              value={mcMethod}
              onChange={setMcMethod}
              ariaLabel="Metode Monte Carlo Portofolio"
              options={[
                { value: 'CHOLESKY_PARAMETRIC', label: 'Cholesky Multivariat' },
                { value: 'HISTORICAL_BLOCK_BOOTSTRAP', label: 'Block Bootstrap 21H' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-4 p-3.5 space-y-3 text-xs">
              <div className="font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
                Parameter Proyeksi Kekayaan &amp; Risiko Ruin
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mc-init" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Modal Awal (IDR)
                  </label>
                  <input
                    id="mc-init"
                    type="number"
                    min={1000000}
                    step={5000000}
                    value={mcInitialCapital}
                    onChange={(e) => setMcInitialCapital(Number(e.target.value) || 1_000_000)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="mc-contrib" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Setoran Bulanan (IDR)
                  </label>
                  <input
                    id="mc-contrib"
                    type="number"
                    min={0}
                    step={500000}
                    value={mcMonthlyContrib}
                    onChange={(e) => setMcMonthlyContrib(Number(e.target.value) || 0)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="mc-goal" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Target Kekayaan (IDR)
                  </label>
                  <input
                    id="mc-goal"
                    type="number"
                    min={1000000}
                    step={10000000}
                    value={mcTargetWealth}
                    onChange={(e) => setMcTargetWealth(Number(e.target.value) || 1_000_000)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="mc-horizon" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Horizon (Tahun)
                  </label>
                  <input
                    id="mc-horizon"
                    type="number"
                    min={1}
                    max={35}
                    value={mcHorizonYears}
                    onChange={(e) => setMcHorizonYears(Number(e.target.value) || 5)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="mc-inf" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Inflasi Tahunan (%)
                  </label>
                  <input
                    id="mc-inf"
                    type="number"
                    min={0}
                    max={25}
                    step={0.2}
                    value={mcInflationPct}
                    onChange={(e) => setMcInflationPct(Number(e.target.value) || 0)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="mc-ruin" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Batas Drawdown Ruin (%)
                  </label>
                  <input
                    id="mc-ruin"
                    type="number"
                    min={5}
                    max={80}
                    value={mcRuinDdPct}
                    onChange={(e) => setMcRuinDdPct(Number(e.target.value) || 25)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="mc-sims" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Jumlah Simulasi
                  </label>
                  <input
                    id="mc-sims"
                    type="number"
                    min={50}
                    max={1000}
                    step={50}
                    value={mcSims}
                    onChange={(e) => setMcSims(Number(e.target.value) || 300)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
              </div>
            </Panel>

            <div className="lg:col-span-8 space-y-4">
              <MetricStrip
                columns={4}
                items={[
                  {
                    label: `Median Nominal (Thn ${mcHorizonYears})`,
                    value: formatCompactIDR(mcResult.terminalMedianNominal),
                    subValue: formatIDR(mcResult.terminalMedianNominal),
                    tone: 'positive',
                  },
                  {
                    label: 'Median Riil (Stlh Inflasi)',
                    value: formatCompactIDR(mcResult.terminalMedianReal),
                    subValue: `Asumsi inflasi ${mcInflationPct}%/thn`,
                  },
                  {
                    label: 'Prob. Capai Target',
                    value: `${mcResult.goalProbabilityPct}%`,
                    subValue: `Target ${formatCompactIDR(mcTargetWealth)}`,
                    tone: mcResult.goalProbabilityPct >= 60 ? 'positive' : 'warning',
                  },
                  {
                    label: `Prob. Breach DD ≥ ${mcRuinDdPct}%`,
                    value: `${mcResult.ruinBreachProbabilityPct}%`,
                    subValue: 'Risiko drawdown ekstrem',
                    tone: mcResult.ruinBreachProbabilityPct <= 25 ? 'positive' : 'negative',
                  },
                ]}
              />

              <Panel>
                <SectionHeader title="Fan Chart Proyeksi Kekayaan Portofolio (P10 – P50 – P90)" />
                <div className="p-3">
                  <EChartBox option={mcFanOption} height={275} fullscreenTitle="Monte Carlo Portofolio Multivariat" />
                </div>
              </Panel>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel>
              <SectionHeader title="Tornado Analisis Sensitivitas (Nilai Riil Akhir)" />
              <div className="p-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                      <th className="py-2 pr-2">Faktor Penggerak</th>
                      <th className="py-2 pr-2 text-right">Skenario Rendah</th>
                      <th className="py-2 pr-2 text-right">Basis</th>
                      <th className="py-2 text-right">Skenario Tinggi</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    {mcResult.sensitivityTornado.map((row) => (
                      <tr key={row.factor} className="border-b last:border-b-0 border-[#E2E7F0]/60 dark:border-[#232A3B]/60">
                        <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {row.factor}
                        </td>
                        <td className="py-2 pr-2 text-right text-[#F05A66]">{formatCompactIDR(row.lowOutcome)}</td>
                        <td className="py-2 pr-2 text-right">{formatCompactIDR(row.baseOutcome)}</td>
                        <td className="py-2 text-right text-[#1FD195]">{formatCompactIDR(row.highOutcome)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel>
              <SectionHeader title="Matriks Stress Test Skenario Makro" />
              <div className="p-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                      <th className="py-2 pr-2">Skenario Stress</th>
                      <th className="py-2 pr-2">Dampak Nilai Median</th>
                      <th className="py-2 text-right">Perubahan</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    {mcResult.stressMatrix.map((st) => (
                      <tr key={st.scenario} className="border-b last:border-b-0 border-[#E2E7F0]/60 dark:border-[#232A3B]/60">
                        <td className="py-2 pr-2 font-sans">
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{st.scenario}</div>
                          <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">{st.shockDescription}</div>
                        </td>
                        <td className="py-2 pr-2">{formatCompactIDR(st.medianImpactValue)}</td>
                        <td
                          className={`py-2 text-right font-semibold ${
                            st.deltaPct >= 0 ? 'text-[#0D946C] dark:text-[#1FD195]' : 'text-[#D63C49] dark:text-[#F05A66]'
                          }`}
                        >
                          {formatPct(st.deltaPct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
