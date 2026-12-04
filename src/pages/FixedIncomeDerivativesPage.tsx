import React, { useMemo, useState } from 'react';
import { Landmark, Scale, Layers } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import {
  EChartBox,
  MetricStrip,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
} from '../components/ui/TerminalPrimitives.tsx';
import { MethodologyPopover } from '../components/ui/MethodologyPopover.tsx';
import { formatCompactIDR, formatIDR } from '../lib/finance.ts';
import {
  DEFAULT_SBN_CURVE_POINTS,
  buildBondLadderSchedule,
  buildOptionStrategyPreset,
  computeBondAnalytics,
  evaluateOptionStrategy,
  fitNelsonSiegelCurve,
  priceBinomialTreeCRR,
  priceBlackScholesWithGreeks,
  priceFuturesCostOfCarry,
  solveImpliedVolatility,
  type OptionStrategyPresetId,
  type OptionType,
  type YieldCurvePoint,
} from '../lib/fixedIncomeAndDerivatives.ts';

type DerivTab = 'BONDS' | 'OPTIONS' | 'STRATEGIES_FUTURES';

export function FixedIncomeDerivativesPage() {
  const { stocks } = useTerminal();
  const [tab, setTab] = useState<DerivTab>('BONDS');

  // --- Tab 1: Fixed Income & SBN Curve ---
  const [sbnPoints, setSbnPoints] = useState<YieldCurvePoint[]>(DEFAULT_SBN_CURVE_POINTS);
  const [faceValue, setFaceValue] = useState<number>(100_000_000);
  const [couponRatePct, setCouponRatePct] = useState<number>(6.75);
  const [yearsToMaturity, setYearsToMaturity] = useState<number>(10);
  const [frequency, setFrequency] = useState<1 | 2 | 4>(2);
  const [ytmInputPct, setYtmInputPct] = useState<number>(6.78);
  const [marketPriceOverride, setMarketPriceOverride] = useState<string>('');
  const [callPriceInput, setCallPriceInput] = useState<string>('');
  const [yearsToCallInput, setYearsToCallInput] = useState<string>('');

  // Bond Ladder
  const [ladderCapital, setLadderCapital] = useState<number>(500_000_000);
  const [ladderMinY, setLadderMinY] = useState<number>(1);
  const [ladderMaxY, setLadderMaxY] = useState<number>(5);

  // --- Tab 2: Options & Binomial ---
  const [optType, setOptType] = useState<OptionType>('CALL');
  const [optSpot, setOptSpot] = useState<number>(9500);
  const [optStrike, setOptStrike] = useState<number>(9600);
  const [optTimeYears, setOptTimeYears] = useState<number>(0.5);
  const [optRatePct, setOptRatePct] = useState<number>(6.0);
  const [optDivPct, setOptDivPct] = useState<number>(3.0);
  const [optVolPct, setOptVolPct] = useState<number>(24.0);
  const [optBinSteps, setOptBinSteps] = useState<number>(50);
  const [optExerciseStyle, setOptExerciseStyle] = useState<'EUROPEAN' | 'AMERICAN'>('AMERICAN');
  const [ivMarketPrice, setIvMarketPrice] = useState<number>(620);

  // --- Tab 3: Multi-Leg Strategies & Futures ---
  const [stratPreset, setStratPreset] = useState<OptionStrategyPresetId>('BULL_CALL_SPREAD');
  const [futSpot, setFutSpot] = useState<number>(7250);
  const [futRfPct, setFutRfPct] = useState<number>(6.0);
  const [futDivYieldPct, setFutDivYieldPct] = useState<number>(3.5);
  const [futStoragePct, setFutStoragePct] = useState<number>(0.0);
  const [futTimeYears, setFutTimeYears] = useState<number>(0.5);

  const nsFit = useMemo(() => fitNelsonSiegelCurve(sbnPoints, 0.609), [sbnPoints]);

  const matchingBenchmarkYield = useMemo(() => {
    const sorted = [...sbnPoints].sort(
      (a, b) => Math.abs(a.tenorYears - yearsToMaturity) - Math.abs(b.tenorYears - yearsToMaturity)
    );
    return sorted[0]?.yieldPct;
  }, [sbnPoints, yearsToMaturity]);

  const bondAnalytics = useMemo(
    () =>
      computeBondAnalytics({
        faceValue,
        couponRatePct,
        yearsToMaturity,
        frequency,
        yieldToMaturityPct: ytmInputPct,
        marketPriceOverride: marketPriceOverride.trim() ? Number(marketPriceOverride) : null,
        callPrice: callPriceInput.trim() ? Number(callPriceInput) : null,
        yearsToCall: yearsToCallInput.trim() ? Number(yearsToCallInput) : null,
        benchmarkYieldPct: matchingBenchmarkYield,
      }),
    [
      faceValue,
      couponRatePct,
      yearsToMaturity,
      frequency,
      ytmInputPct,
      marketPriceOverride,
      callPriceInput,
      yearsToCallInput,
      matchingBenchmarkYield,
    ]
  );

  const ladder = useMemo(
    () =>
      buildBondLadderSchedule({
        totalCapital: Math.max(10_000_000, ladderCapital),
        minYears: ladderMinY,
        maxYears: ladderMaxY,
        curvePoints: sbnPoints,
      }),
    [ladderCapital, ladderMinY, ladderMaxY, sbnPoints]
  );

  const bsResult = useMemo(
    () =>
      priceBlackScholesWithGreeks({
        type: optType,
        spot: optSpot,
        strike: optStrike,
        timeYears: optTimeYears,
        riskFreeRatePct: optRatePct,
        dividendYieldPct: optDivPct,
        volatilityPct: optVolPct,
      }),
    [optType, optSpot, optStrike, optTimeYears, optRatePct, optDivPct, optVolPct]
  );

  const binResult = useMemo(
    () =>
      priceBinomialTreeCRR({
        type: optType,
        spot: optSpot,
        strike: optStrike,
        timeYears: optTimeYears,
        riskFreeRatePct: optRatePct,
        dividendYieldPct: optDivPct,
        volatilityPct: optVolPct,
        steps: optBinSteps,
        exerciseStyle: optExerciseStyle,
      }),
    [optType, optSpot, optStrike, optTimeYears, optRatePct, optDivPct, optVolPct, optBinSteps, optExerciseStyle]
  );

  const ivSolveResult = useMemo(
    () =>
      solveImpliedVolatility({
        type: optType,
        marketOptionPrice: Math.max(0.01, ivMarketPrice),
        spot: optSpot,
        strike: optStrike,
        timeYears: optTimeYears,
        riskFreeRatePct: optRatePct,
        dividendYieldPct: optDivPct,
      }),
    [optType, ivMarketPrice, optSpot, optStrike, optTimeYears, optRatePct, optDivPct]
  );

  const stratLegs = useMemo(() => buildOptionStrategyPreset(stratPreset, optSpot), [stratPreset, optSpot]);
  const stratEval = useMemo(
    () =>
      evaluateOptionStrategy({
        legs: stratLegs,
        spot: optSpot,
        timeYears: optTimeYears,
        riskFreeRatePct: optRatePct,
        dividendYieldPct: optDivPct,
        volatilityPct: optVolPct,
      }),
    [stratLegs, optSpot, optTimeYears, optRatePct, optDivPct, optVolPct]
  );

  const futuresResult = useMemo(
    () =>
      priceFuturesCostOfCarry({
        spot: futSpot,
        riskFreeRatePct: futRfPct,
        dividendOrConvenienceYieldPct: futDivYieldPct,
        storageCostPct: futStoragePct,
        timeYears: futTimeYears,
      }),
    [futSpot, futRfPct, futDivYieldPct, futStoragePct, futTimeYears]
  );

  // Charts
  const nsChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { data: ['Kurva Nelson-Siegel', 'Titik Referensi SBN'], top: 0 },
      grid: { left: 48, right: 20, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: nsFit.evaluated.map((e) => e.label) },
      yAxis: { type: 'value', scale: true, name: 'Yield (%)' },
      series: [
        {
          name: 'Kurva Nelson-Siegel',
          type: 'line',
          smooth: true,
          data: nsFit.evaluated.map((e) => e.nelsonSiegelPct),
          lineStyle: { color: '#6C7CFF', width: 2.5 },
        },
        {
          name: 'Titik Referensi SBN',
          type: 'scatter',
          symbolSize: 8,
          data: nsFit.evaluated.map((e) => e.marketYieldPct),
          itemStyle: { color: '#1FD195' },
        },
      ],
    }),
    [nsFit]
  );

  const ladderChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { left: 60, right: 20, top: 24, bottom: 32 },
      xAxis: { type: 'category', data: ladder.rungs.map((r) => `Thn ${r.maturityYear}`) },
      yAxis: { type: 'value', name: 'Kupon / Thn (IDR)', axisLabel: { formatter: (v: number) => formatCompactIDR(v) } },
      series: [
        {
          name: 'Pendapatan Kupon Tahunan',
          type: 'bar',
          data: ladder.rungs.map((r) => r.annualCouponIncome),
          itemStyle: { color: '#22D3EE', borderRadius: [3, 3, 0, 0] },
        },
      ],
    }),
    [ladder]
  );

  const optSensitivityOption = useMemo(() => {
    const spots: number[] = [];
    const prices: number[] = [];
    const deltas: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const s = optSpot * (0.7 + (0.6 * i) / 24);
      const r = priceBlackScholesWithGreeks({
        type: optType,
        spot: s,
        strike: optStrike,
        timeYears: optTimeYears,
        riskFreeRatePct: optRatePct,
        dividendYieldPct: optDivPct,
        volatilityPct: optVolPct,
      });
      spots.push(Math.round(s));
      prices.push(r.price);
      deltas.push(r.delta);
    }
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['Premi Opsi', 'Delta (Δ)'], top: 0 },
      grid: { left: 52, right: 52, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: spots.map((s) => s.toLocaleString('id-ID')) },
      yAxis: [
        { type: 'value', name: 'Harga Opsi' },
        { type: 'value', name: 'Delta', min: -1, max: 1 },
      ],
      series: [
        {
          name: 'Premi Opsi',
          type: 'line',
          smooth: true,
          showSymbol: false,
          data: prices,
          lineStyle: { color: '#6C7CFF', width: 2.5 },
        },
        {
          name: 'Delta (Δ)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: false,
          data: deltas,
          lineStyle: { color: '#1FD195', type: 'dashed', width: 2 },
        },
      ],
    };
  }, [optType, optSpot, optStrike, optTimeYears, optRatePct, optDivPct, optVolPct]);

  const stratPayoffOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { left: 56, right: 20, top: 24, bottom: 32 },
      xAxis: { type: 'category', data: stratEval.payoffCurve.map((p) => p.spotAtExpiry.toLocaleString('id-ID')) },
      yAxis: { type: 'value', name: 'P&L Saat Expiry' },
      series: [
        {
          name: 'Payoff Saat Jatuh Tempo',
          type: 'line',
          showSymbol: false,
          data: stratEval.payoffCurve.map((p) => p.payoff),
          lineStyle: { color: '#E5A93B', width: 2.5 },
          areaStyle: { color: 'rgba(229, 169, 59, 0.14)' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#8C95AA', type: 'dashed' },
            data: [{ yAxis: 0 }],
          },
        },
      ],
    }),
    [stratEval]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Obligasi SBN, Kurva Imbal Hasil & Derivatif"
        subtitle="Kalkulator obligasi deterministik (YTM, YTC, Duration, Convexity, DV01, Bond Ladder), kurva Nelson-Siegel SBN, serta pricing opsi Black-Scholes, Greeks, Binomial CRR & strategi multi-leg."
        meta={['Fixed Income (Mod 06)', 'Derivatives (Mod 15)']}
        actions={
          <SegmentedControl
            value={tab}
            onChange={setTab}
            ariaLabel="Sub-modul Obligasi dan Derivatif"
            options={[
              { value: 'BONDS', label: 'Obligasi & Kurva SBN' },
              { value: 'OPTIONS', label: 'Opsi & Greeks' },
              { value: 'STRATEGIES_FUTURES', label: 'Strategi & Futures' },
            ]}
          />
        }
      />

      {tab === 'BONDS' && (
        <div className="space-y-4">
          <div className="px-3.5 py-2 rounded-xl border border-[#4F5FEF]/30 bg-[#4F5FEF]/8 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#0F172A] dark:text-[#F1F5F9]">
              <strong className="font-mono">REFERENCE_BENCHMARK:</strong> Titik kurva imbal hasil SBN di bawah dapat disesuaikan manual terhadap lelang terbaru DJPPR / PHEI (bukan feed lelang live). Perhitungan obligasi bersifat deterministik eksak.
            </span>
            <MethodologyPopover metricId="bond_duration" label="Metodologi Durasi" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-4 p-3.5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
                <Landmark className="w-4 h-4 text-[#3744D6] dark:text-[#8D9BFF]" />
                <span>Kalkulator Harga &amp; Durasi Obligasi</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="col-span-2">
                  <label htmlFor="bond-face" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Nilai Nominal (Face Value IDR)
                  </label>
                  <input
                    id="bond-face"
                    type="number"
                    min={1000}
                    step={1000000}
                    value={faceValue}
                    onChange={(e) => setFaceValue(Number(e.target.value) || 1000)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bond-cpn" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Kupon (% p.a.)
                  </label>
                  <input
                    id="bond-cpn"
                    type="number"
                    step={0.05}
                    value={couponRatePct}
                    onChange={(e) => setCouponRatePct(Number(e.target.value))}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bond-ytm" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Target YTM (% p.a.)
                  </label>
                  <input
                    id="bond-ytm"
                    type="number"
                    step={0.05}
                    value={ytmInputPct}
                    onChange={(e) => setYtmInputPct(Number(e.target.value))}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bond-tenor" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Tenor (Tahun)
                  </label>
                  <input
                    id="bond-tenor"
                    type="number"
                    min={0.5}
                    max={40}
                    step={0.5}
                    value={yearsToMaturity}
                    onChange={(e) => setYearsToMaturity(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bond-freq" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Frekuensi Kupon
                  </label>
                  <select
                    id="bond-freq"
                    value={frequency}
                    onChange={(e) => setFrequency(Number(e.target.value) as 1 | 2 | 4)}
                    className="wt-select w-full !h-8 text-xs"
                  >
                    <option value={2}>Semi-Annual (2x/thn SBN)</option>
                    <option value={4}>Quarterly (4x/thn)</option>
                    <option value={1}>Annual (1x/thn)</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label htmlFor="bond-price-ovr" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Harga Pasar Override (Opsional → Hitung YTM)
                  </label>
                  <input
                    id="bond-price-ovr"
                    type="number"
                    placeholder="Kosongkan untuk pakai YTM di atas"
                    value={marketPriceOverride}
                    onChange={(e) => setMarketPriceOverride(e.target.value)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bond-call-p" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Call Price (Opsional)
                  </label>
                  <input
                    id="bond-call-p"
                    type="number"
                    placeholder="e.g. 102000000"
                    value={callPriceInput}
                    onChange={(e) => setCallPriceInput(e.target.value)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bond-call-y" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Tahun s/d Call
                  </label>
                  <input
                    id="bond-call-y"
                    type="number"
                    step={0.5}
                    placeholder="e.g. 3"
                    value={yearsToCallInput}
                    onChange={(e) => setYearsToCallInput(e.target.value)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
              </div>
            </Panel>

            <div className="lg:col-span-8 space-y-4">
              <MetricStrip
                columns={5}
                items={[
                  {
                    label: 'Harga Wajar / Clean %',
                    value: `${bondAnalytics.cleanPricePctOfPar}% Par`,
                    subValue: formatIDR(bondAnalytics.dirtyPrice),
                    tone: bondAnalytics.cleanPricePctOfPar >= 100 ? 'positive' : 'neutral',
                  },
                  {
                    label: 'YTM & Current Yield',
                    value: `${bondAnalytics.ytmPct}%`,
                    subValue: `Current Yield ${bondAnalytics.currentYieldPct}%`,
                  },
                  {
                    label: 'Modified / Eff Duration',
                    value: `${bondAnalytics.modifiedDurationYears} thn`,
                    subValue: `Mac ${bondAnalytics.macaulayDurationYears} · Eff ${bondAnalytics.effectiveDurationYears}`,
                  },
                  {
                    label: 'Convexity & DV01',
                    value: `Conv ${bondAnalytics.convexity}`,
                    subValue: `DV01: ${formatIDR(bondAnalytics.dv01FullFace)}`,
                  },
                  {
                    label: 'Spread vs SBN / YTC',
                    value:
                      bondAnalytics.creditSpreadBps !== null
                        ? `${bondAnalytics.creditSpreadBps >= 0 ? '+' : ''}${bondAnalytics.creditSpreadBps} bps`
                        : '—',
                    subValue: bondAnalytics.ytcPct !== null ? `YTC: ${bondAnalytics.ytcPct}%` : 'Non-Callable',
                  },
                ]}
              />

              <Panel>
                <SectionHeader
                  title="Kurva Imbal Hasil SBN & Fit Nelson-Siegel"
                  meta={[`β0=${nsFit.beta0}% (Level)`, `β1=${nsFit.beta1}% (Slope)`, `β2=${nsFit.beta2}% (Curvature)`]}
                />
                <div className="p-3 space-y-3">
                  <EChartBox option={nsChartOption} height={240} fullscreenTitle="Kurva SBN Nelson-Siegel" />
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {sbnPoints.map((pt, idx) => (
                      <div key={pt.label} className="text-[10.5px]">
                        <label htmlFor={`sbn-pt-${idx}`} className="block text-[#475569] dark:text-[#8C95AA] mb-0.5">
                          {pt.label}
                        </label>
                        <input
                          id={`sbn-pt-${idx}`}
                          type="number"
                          step={0.05}
                          value={pt.yieldPct}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            setSbnPoints((prev) =>
                              prev.map((p, i) => (i === idx ? { ...p, yieldPct: nextVal } : p))
                            );
                          }}
                          className="wt-input w-full !h-7 font-mono text-[11px] !px-1.5"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-6">
              <SectionHeader
                title="Simulasi Shock Suku Bunga (+/- 100 bps) & Jadwal Arus Kas"
                meta={[
                  `-100 bps: ${formatCompactIDR(bondAnalytics.priceAtMinus100bps)}`,
                  `+100 bps: ${formatCompactIDR(bondAnalytics.priceAtPlus100bps)}`,
                ]}
              />
              <div className="p-3 overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                      <th className="py-1.5 pr-2">Periode</th>
                      <th className="py-1.5 pr-2">Tahun</th>
                      <th className="py-1.5 pr-2 text-right">Arus Kas</th>
                      <th className="py-1.5 pr-2 text-right">Present Value</th>
                      <th className="py-1.5 text-right">Bobot PV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bondAnalytics.cashflows.slice(0, 20).map((cf) => (
                      <tr key={cf.period} className="border-b last:border-b-0 border-[#E2E7F0]/60 dark:border-[#232A3B]/60">
                        <td className="py-1.5 pr-2">#{cf.period}</td>
                        <td className="py-1.5 pr-2">{cf.year}y</td>
                        <td className="py-1.5 pr-2 text-right">{formatCompactIDR(cf.cashflow)}</td>
                        <td className="py-1.5 pr-2 text-right">{formatCompactIDR(cf.pv)}</td>
                        <td className="py-1.5 text-right text-[#3744D6] dark:text-[#8D9BFF]">{cf.weightPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel className="lg:col-span-6">
              <SectionHeader
                title="Bond Ladder Builder (SBN Berjenjang)"
                meta={[
                  `Blended Yield: ${ladder.blendedYieldPct}%`,
                  `Durasi Portofolio: ${ladder.portfolioDurationYears} thn`,
                  `Kupon/Thn: ${formatCompactIDR(ladder.totalAnnualIncome)}`,
                ]}
                actions={
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <label htmlFor="lad-cap" className="text-[#475569] dark:text-[#8C95AA]">
                      Modal
                    </label>
                    <input
                      id="lad-cap"
                      type="number"
                      step={50000000}
                      value={ladderCapital}
                      onChange={(e) => setLadderCapital(Number(e.target.value) || 10_000_000)}
                      className="wt-input !w-28 !h-7 font-mono text-xs"
                    />
                    <label htmlFor="lad-min" className="text-[#475569] dark:text-[#8C95AA]">
                      Thn
                    </label>
                    <input
                      id="lad-min"
                      type="number"
                      min={1}
                      max={10}
                      value={ladderMinY}
                      onChange={(e) => setLadderMinY(Number(e.target.value) || 1)}
                      className="wt-input !w-12 !h-7 font-mono text-xs"
                    />
                    <span>–</span>
                    <input
                      id="lad-max"
                      type="number"
                      min={ladderMinY}
                      max={20}
                      value={ladderMaxY}
                      onChange={(e) => setLadderMaxY(Number(e.target.value) || ladderMinY)}
                      aria-label="Tenor maksimum bond ladder"
                      className="wt-input !w-12 !h-7 font-mono text-xs"
                    />
                  </div>
                }
              />
              <div className="p-3">
                <EChartBox option={ladderChartOption} height={240} fullscreenTitle="Bond Ladder Income Schedule" />
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'OPTIONS' && (
        <div className="space-y-4">
          <div className="px-3.5 py-2 rounded-xl border border-[#E5A93B]/40 bg-[#E5A93B]/10 text-xs text-[#0F172A] dark:text-[#F1F5F9]">
            <strong className="font-mono">MODEL_BASED / SIMULATED:</strong> Mesin Black-Scholes-Merton &amp; Binomial Tree CRR menggunakan parameter teoritis (BEI belum memiliki pasar opsi ekuitas ritel yang likuid; gunakan untuk edukasi hedging &amp; opsi global).
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-4 p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-semibold text-sm flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-[#3744D6] dark:text-[#8D9BFF]" />
                  Parameter Opsi
                </span>
                <SegmentedControl
                  value={optType}
                  onChange={setOptType}
                  ariaLabel="Tipe Opsi"
                  options={[
                    { value: 'CALL', label: 'CALL' },
                    { value: 'PUT', label: 'PUT' },
                  ]}
                />
              </div>

              <div>
                <label htmlFor="opt-idx-fill" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                  Ambil Spot &amp; Dividen dari Emiten BEI
                </label>
                <select
                  id="opt-idx-fill"
                  defaultValue=""
                  onChange={(e) => {
                    const st = stocks.find((s) => s.symbol === e.target.value);
                    if (!st) return;
                    setOptSpot(st.close);
                    setOptStrike(Math.round(st.close * 1.02));
                    setOptDivPct(Number((st.ratios?.dividendYieldPct ?? 2.5).toFixed(2)));
                  }}
                  className="wt-select w-full !h-8 text-xs"
                >
                  <option value="">-- Pilih Emiten BEI (Opsional) --</option>
                  {stocks.slice(0, 25).map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} ({formatIDR(s.close)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="opt-spot" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Harga Spot (S)
                  </label>
                  <input
                    id="opt-spot"
                    type="number"
                    step="any"
                    value={optSpot}
                    onChange={(e) => setOptSpot(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-strike" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Harga Strike (K)
                  </label>
                  <input
                    id="opt-strike"
                    type="number"
                    step="any"
                    value={optStrike}
                    onChange={(e) => setOptStrike(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-time" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Expiry T (Tahun)
                  </label>
                  <input
                    id="opt-time"
                    type="number"
                    min={0.02}
                    step={0.05}
                    value={optTimeYears}
                    onChange={(e) => setOptTimeYears(Number(e.target.value) || 0.1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-vol" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Volatilitas σ (%)
                  </label>
                  <input
                    id="opt-vol"
                    type="number"
                    min={1}
                    step={1}
                    value={optVolPct}
                    onChange={(e) => setOptVolPct(Number(e.target.value) || 10)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-rf" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Risk-Free r (%)
                  </label>
                  <input
                    id="opt-rf"
                    type="number"
                    step={0.25}
                    value={optRatePct}
                    onChange={(e) => setOptRatePct(Number(e.target.value))}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-div" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Dividen q (%)
                  </label>
                  <input
                    id="opt-div"
                    type="number"
                    step={0.25}
                    value={optDivPct}
                    onChange={(e) => setOptDivPct(Number(e.target.value))}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-steps" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Binomial Steps N
                  </label>
                  <input
                    id="opt-steps"
                    type="number"
                    min={10}
                    max={200}
                    value={optBinSteps}
                    onChange={(e) => setOptBinSteps(Number(e.target.value) || 50)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="opt-style" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Gaya Eksekusi Tree
                  </label>
                  <select
                    id="opt-style"
                    value={optExerciseStyle}
                    onChange={(e) => setOptExerciseStyle(e.target.value as 'EUROPEAN' | 'AMERICAN')}
                    className="wt-select w-full !h-8 text-xs"
                  >
                    <option value="AMERICAN">American</option>
                    <option value="EUROPEAN">European</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B] space-y-1.5">
                <label htmlFor="opt-iv-price" className="block text-[10.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Implied Volatility Solver (Newton-Raphson)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="opt-iv-price"
                    type="number"
                    step={5}
                    value={ivMarketPrice}
                    onChange={(e) => setIvMarketPrice(Number(e.target.value) || 1)}
                    className="wt-input flex-1 !h-8 font-mono text-xs"
                  />
                  <span className="font-mono font-semibold text-[#3744D6] dark:text-[#8D9BFF]">
                    {ivSolveResult.impliedVolPct !== null ? `IV: ${ivSolveResult.impliedVolPct}%` : 'Arbitrage'}
                  </span>
                </div>
                {ivSolveResult.reason && (
                  <p className="text-[10.5px] text-[#B91C1C] dark:text-[#F05A66]">{ivSolveResult.reason}</p>
                )}
              </div>
            </Panel>

            <div className="lg:col-span-8 space-y-4">
              <MetricStrip
                columns={5}
                items={[
                  {
                    label: `Black-Scholes ${optType}`,
                    value: bsResult.price.toLocaleString('id-ID'),
                    subValue: `C=${bsResult.callPrice} · P=${bsResult.putPrice}`,
                    tone: 'positive',
                  },
                  {
                    label: `Binomial CRR (${optExerciseStyle})`,
                    value: binResult.price.toLocaleString('id-ID'),
                    subValue: `Early Ex. Prem: ${binResult.earlyExercisePremium}`,
                  },
                  {
                    label: 'Intrinsik vs Time Value',
                    value: `${bsResult.intrinsicValue} / ${bsResult.timeValue}`,
                    subValue: `Parity Res: ${bsResult.parityResidual}`,
                  },
                  {
                    label: 'Delta (Δ) & Gamma (Γ)',
                    value: `${bsResult.delta} / ${bsResult.gamma}`,
                    subValue: `d1=${bsResult.d1} · d2=${bsResult.d2}`,
                  },
                  {
                    label: 'Theta / Vega / Rho',
                    value: `${bsResult.thetaPerDay}/hr`,
                    subValue: `ν=${bsResult.vegaPer1PctIv} · ρ=${bsResult.rhoPer1PctRate}`,
                  },
                ]}
              />

              <Panel>
                <SectionHeader
                  title="Profil Sensitivitas Harga Opsi & Delta terhadap Perubahan Spot"
                  meta={[`u=${binResult.u}`, `d=${binResult.d}`, `p*=${binResult.riskNeutralProb}`]}
                />
                <div className="p-3">
                  <EChartBox option={optSensitivityOption} height={290} fullscreenTitle="Sensitivitas Harga Opsi & Delta" />
                </div>
              </Panel>
            </div>
          </div>
        </div>
      )}

      {tab === 'STRATEGIES_FUTURES' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-8">
              <SectionHeader
                title="Pembentuk Strategi Opsi Multi-Leg & Diagram Payoff Jatuh Tempo"
                meta={[
                  `Net Premi: ${stratEval.netPremiumCost}`,
                  `Max Profit: ${stratEval.maxProfit}`,
                  `Max Loss: ${stratEval.maxLoss}`,
                ]}
                actions={
                  <select
                    aria-label="Pilih preset strategi opsi"
                    value={stratPreset}
                    onChange={(e) => setStratPreset(e.target.value as OptionStrategyPresetId)}
                    className="wt-select !h-7 text-xs"
                  >
                    <option value="LONG_CALL">Long Call</option>
                    <option value="LONG_PUT">Long Put</option>
                    <option value="COVERED_CALL">Covered Call</option>
                    <option value="BULL_CALL_SPREAD">Bull Call Spread</option>
                    <option value="STRADDLE">Long Straddle</option>
                    <option value="STRANGLE">Long Strangle</option>
                    <option value="IRON_CONDOR">Iron Condor</option>
                  </select>
                }
              />
              <div className="p-3 space-y-3">
                <EChartBox option={stratPayoffOption} height={260} fullscreenTitle={`Payoff Strategi ${stratPreset}`} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                  <div className="p-2 rounded bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    Net Delta: <strong>{stratEval.netDelta}</strong>
                  </div>
                  <div className="p-2 rounded bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    Net Gamma: <strong>{stratEval.netGamma}</strong>
                  </div>
                  <div className="p-2 rounded bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    Net Theta/hr: <strong>{stratEval.netThetaPerDay}</strong>
                  </div>
                  <div className="p-2 rounded bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                    Net Vega/1%: <strong>{stratEval.netVegaPer1Pct}</strong>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                        <th className="py-1.5 pr-2">Kaki Strategi</th>
                        <th className="py-1.5 pr-2">Instrumen</th>
                        <th className="py-1.5 pr-2">Posisi</th>
                        <th className="py-1.5 text-right">Strike / Basis</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular-nums">
                      {stratLegs.map((leg, idx) => (
                        <tr key={idx} className="border-b last:border-b-0 border-[#E2E7F0]/60 dark:border-[#232A3B]/60">
                          <td className="py-1.5 pr-2 font-sans font-medium">{leg.label}</td>
                          <td className="py-1.5 pr-2">{leg.instrument}</td>
                          <td className={`py-1.5 pr-2 ${leg.side > 0 ? 'text-[#065F46] dark:text-[#1FD195]' : 'text-[#B91C1C] dark:text-[#F05A66]'}`}>
                            {leg.side > 0 ? 'LONG (+1)' : 'SHORT (-1)'}
                          </td>
                          <td className="py-1.5 text-right">{leg.strike.toLocaleString('id-ID')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>

            <Panel className="lg:col-span-4 p-3.5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
                <Layers className="w-4 h-4 text-[#3744D6] dark:text-[#8D9BFF]" />
                <span>Harga Wajar Futures (Cost-of-Carry)</span>
              </div>
              <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] font-mono">
                F = S · e^((r + u − q) · T)
              </p>
              <div className="space-y-2.5">
                <div>
                  <label htmlFor="fut-spot" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                    Harga Spot Aset / Indeks
                  </label>
                  <input
                    id="fut-spot"
                    type="number"
                    step="any"
                    value={futSpot}
                    onChange={(e) => setFutSpot(Number(e.target.value) || 1)}
                    className="wt-input w-full !h-8 font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="fut-rf" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Risk-Free r (%)
                    </label>
                    <input
                      id="fut-rf"
                      type="number"
                      step={0.25}
                      value={futRfPct}
                      onChange={(e) => setFutRfPct(Number(e.target.value))}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="fut-q" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Dividen / Conv. Yield q (%)
                    </label>
                    <input
                      id="fut-q"
                      type="number"
                      step={0.25}
                      value={futDivYieldPct}
                      onChange={(e) => setFutDivYieldPct(Number(e.target.value))}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="fut-u" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Biaya Simpan u (%)
                    </label>
                    <input
                      id="fut-u"
                      type="number"
                      step={0.25}
                      value={futStoragePct}
                      onChange={(e) => setFutStoragePct(Number(e.target.value))}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="fut-t" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Tenor Kontrak T (Thn)
                    </label>
                    <input
                      id="fut-t"
                      type="number"
                      min={0.05}
                      step={0.05}
                      value={futTimeYears}
                      onChange={(e) => setFutTimeYears(Number(e.target.value) || 0.25)}
                      className="wt-input w-full !h-8 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B] space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#475569] dark:text-[#8C95AA]">Harga Wajar Futures</span>
                  <strong className="text-[#3744D6] dark:text-[#8D9BFF]">{futuresResult.fairFuturesPrice.toLocaleString('id-ID')}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569] dark:text-[#8C95AA]">Basis (F − S)</span>
                  <span>{futuresResult.basisPointsAmount >= 0 ? '+' : ''}{futuresResult.basisPointsAmount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569] dark:text-[#8C95AA]">Net Cost of Carry</span>
                  <span>{futuresResult.annualizedImpliedCarryPct}% p.a.</span>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
