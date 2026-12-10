import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Sparkles, AlertTriangle } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  Panel,
  SectionHeader,
  PageHeader,
  MetricStrip,
  SegmentedControl,
  EChartBox,
  TableSkeleton,
} from '../components/ui/TerminalPrimitives.tsx';
import { formatIDR, formatCompactIDR, formatPct, calculateDCF, calculateDDM } from '../lib/finance.ts';
import { calculateExtendedValuationSuite } from '../lib/quantExpansion.ts';
import { calculateTwoStageDDM, calculateAPVValuation } from '../lib/quantModels.ts';
import {
  QualityChecklistPanel,
  MultiPerspectivePanel,
  FinancialCopilotPanel,
} from '../components/research/ResearchCommandPanels.tsx';
import { EarningsQualityAndEventStudyPanel } from '../components/research/EarningsQualityAndEventStudyPanel.tsx';
import { BusinessMoatAndDiagnosticsPanel } from '../components/research/BusinessMoatAndDiagnosticsPanel.tsx';
import { ThreeStatementForecastPanel } from '../components/valuation/ThreeStatementForecastPanel.tsx';
import { FundamentalNarrativePanel } from '../components/research/FundamentalNarrativePanel.tsx';
import { buildFundamentalNarrativeReport } from '../lib/fundamentalNarrative.ts';
import type { MacroScenarioShock } from '../lib/phase1Intelligence.ts';
import {
  FinancialHeatmap,
  FinancialScatterChart,
  FinancialWaterfall,
} from '../components/charts/index.ts';
import { buildDcfValuationBridge } from '../lib/chartEngine.ts';

// 1. /valuation — DCF, Bull/Base/Bear, 2D Sensitivity Matrix, DDM & Peer Comparison
export function ValuationPage() {
  const [searchParams] = useSearchParams();
  const { stocks, activePortfolio, notify } = useTerminal();
  const initialSym = (searchParams.get('symbol') || 'BBCA').toUpperCase();
  const [viewMode, setViewMode] = useState<'ALL' | 'NARRATIVE' | 'MODELS'>('ALL');

  const [symbol, setSymbol] = useState(initialSym);
  const [growth5yPct, setGrowth5yPct] = useState(9);
  const [terminalGrowthPct, setTerminalGrowthPct] = useState(4);
  const [waccPct, setWaccPct] = useState(10.5);
  const [ddmGrowthPct, setDdmGrowthPct] = useState(5.5);
  const [ddmKePct, setDdmKePct] = useState(11);
  const [twoStageHighGrowthPct, setTwoStageHighGrowthPct] = useState(11);
  const [twoStageYears, setTwoStageYears] = useState(5);
  const [apvTaxPct, setApvTaxPct] = useState(22);
  const [apvDistressProbPct, setApvDistressProbPct] = useState(3);
  const [macroScenarios, setMacroScenarios] = useState<MacroScenarioShock[]>([]);
  const [activeMacroScenarioId, setActiveMacroScenarioId] = useState<string>('BASE_CONSENSUS');

  const [detail, setDetail] = useState<{
    asset: { symbol: string; name: string; sectorName: string; sharesOutstanding: number | null };
    statements: Array<{ statementType: string; fiscalYear: number; periodLabel?: string; items: Array<{ lineCode: string; lineName?: string; amount: number }> }>;
    ratios: Array<{
      fiscalYear: number;
      periodLabel?: string;
      per: number | null;
      pbv: number | null;
      evEbitda?: number | null;
      roePct: number | null;
      roaPct?: number | null;
      roicPct?: number | null;
      der: number | null;
      currentRatio?: number | null;
      grossMarginPct?: number | null;
      operatingMarginPct?: number | null;
      netMarginPct?: number | null;
      revenueGrowthPct?: number | null;
      netIncomeGrowthPct?: number | null;
      epsGrowthPct?: number | null;
      dividendYieldPct?: number | null;
      payoutRatioPct?: number | null;
      freeCashFlow: number | null;
      eps: number | null;
      bvps: number | null;
    }>;
    dividends: Array<{ dps: number; fiscalYear: number }>;
    prices: Array<{ close: number; date: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchJson<typeof detail>(`/api/market/stocks/${encodeURIComponent(symbol)}`)
      .then((d) => setDetail(d))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [symbol]);

  useEffect(() => {
    fetchJson<{ scenarios?: MacroScenarioShock[] }>('/api/v1/intelligence/macro-regime')
      .then((res) => {
        if (Array.isArray(res.scenarios)) setMacroScenarios(res.scenarios);
      })
      .catch(() => {});
  }, []);

  const stockMeta = stocks.find((s) => s.symbol === symbol);
  const close = detail?.prices?.[detail.prices.length - 1]?.close ?? stockMeta?.close ?? 0;
  const latestRatio = detail?.ratios?.[detail.ratios.length - 1];
  const latestBs = detail?.statements
    ?.filter((s) => {
      const t = s.statementType.toUpperCase();
      return t === 'BALANCE' || t === 'BALANCE_SHEET';
    })
    .sort((a, b) => b.fiscalYear - a.fiscalYear)[0];
  const latestIsStmt = detail?.statements
    ?.filter((s) => {
      const t = s.statementType.toUpperCase();
      return t === 'INCOME' || t === 'INCOME_STATEMENT';
    })
    .sort((a, b) => b.fiscalYear - a.fiscalYear)[0];

  const cash = latestBs?.items.find((i) => i.lineCode === 'CASH')?.amount ?? 0;
  const debt = latestBs?.items.find((i) => i.lineCode === 'TOTAL_DEBT')?.amount ?? 0;
  const netDebt = debt - cash;
  const latestFcf = latestRatio?.freeCashFlow ?? null;
  const shares = detail?.asset?.sharesOutstanding ?? stockMeta?.sharesOutstanding ?? null;

  const baseYearVal = latestIsStmt?.fiscalYear ?? latestBs?.fiscalYear ?? 2025;
  const baseRevenueVal =
    latestIsStmt?.items.find((i) => i.lineCode === 'REVENUE' || i.lineCode === 'TOTAL_REVENUE' || i.lineCode === 'NET_INTEREST_INCOME')?.amount ?? 0;
  const baseEquityVal =
    latestBs?.items.find((i) => i.lineCode === 'TOTAL_EQUITY' || i.lineCode === 'EQUITY')?.amount ?? 0;
  const basePpeVal =
    latestBs?.items.find((i) => i.lineCode === 'PPE' || i.lineCode === 'NET_PPE')?.amount ?? Math.max(0, baseEquityVal * 0.45);
  const caVal = latestBs?.items.find((i) => i.lineCode === 'CURRENT_ASSETS')?.amount ?? baseEquityVal * 0.3;
  const clVal = latestBs?.items.find((i) => i.lineCode === 'CURRENT_LIABILITIES')?.amount ?? baseEquityVal * 0.2;
  const baseNwcVal = caVal - clVal;

  const baseDcf = useMemo(
    () =>
      calculateDCF({
        freeCashFlow: latestFcf,
        sharesOutstanding: shares,
        netDebt,
        growthRate5Y: growth5yPct / 100,
        terminalGrowthRate: terminalGrowthPct / 100,
        wacc: waccPct / 100,
        currentPrice: close,
      }),
    [latestFcf, shares, netDebt, growth5yPct, terminalGrowthPct, waccPct, close]
  );

  const bullDcf = useMemo(
    () =>
      calculateDCF({
        freeCashFlow: latestFcf,
        sharesOutstanding: shares,
        netDebt,
        growthRate5Y: (growth5yPct + 3) / 100,
        terminalGrowthRate: (terminalGrowthPct + 0.5) / 100,
        wacc: Math.max(waccPct - 1, terminalGrowthPct + 1) / 100,
        currentPrice: close,
      }),
    [latestFcf, shares, netDebt, growth5yPct, terminalGrowthPct, waccPct, close]
  );

  const bearDcf = useMemo(
    () =>
      calculateDCF({
        freeCashFlow: latestFcf,
        sharesOutstanding: shares,
        netDebt,
        growthRate5Y: Math.max(0, growth5yPct - 3) / 100,
        terminalGrowthRate: Math.max(2, terminalGrowthPct - 0.5) / 100,
        wacc: (waccPct + 1.5) / 100,
        currentPrice: close,
      }),
    [latestFcf, shares, netDebt, growth5yPct, terminalGrowthPct, waccPct, close]
  );

  const waccGrid = [waccPct - 1.5, waccPct - 0.75, waccPct, waccPct + 0.75, waccPct + 1.5];
  const tgGrid = [terminalGrowthPct - 1, terminalGrowthPct - 0.5, terminalGrowthPct, terminalGrowthPct + 0.5, terminalGrowthPct + 1];

  const latestDps = detail?.dividends?.[0]?.dps ?? null;
  const ddm = calculateDDM(latestDps, ddmGrowthPct / 100, ddmKePct / 100, close);

  const peers = useMemo(() => {
    const sec = detail?.asset?.sectorName ?? stockMeta?.sectorName;
    return stocks.filter((s) => s.sectorName === sec).slice(0, 6);
  }, [stocks, detail, stockMeta]);

  const extendedSuite = useMemo(() => {
    const latestIs = detail?.statements
      ?.filter((s) => {
        const t = s.statementType.toUpperCase();
        return t === 'INCOME' || t === 'INCOME_STATEMENT';
      })
      .sort((a, b) => b.fiscalYear - a.fiscalYear)[0];
    const latestCf = detail?.statements
      ?.filter((s) => {
        const t = s.statementType.toUpperCase();
        return t === 'CASHFLOW' || t === 'CASH_FLOW';
      })
      .sort((a, b) => b.fiscalYear - a.fiscalYear)[0];

    const findLine = (stmt: typeof latestIs, codes: string[]) => {
      if (!stmt) return null;
      for (const c of codes) {
        const hit = stmt.items.find((i) => i.lineCode === c);
        if (hit) return hit.amount;
      }
      return null;
    };

    const netIncome = findLine(latestIs, ['NET_INCOME', 'PROFIT_FOR_YEAR']);
    const operatingCashFlow = findLine(latestCf, ['CFO', 'OCF', 'OPERATING_CASH_FLOW']);
    const capex = findLine(latestCf, ['CAPEX', 'CAPITAL_EXPENDITURE']);
    const totalEquity = findLine(latestBs, ['TOTAL_EQUITY', 'EQUITY']);

    return calculateExtendedValuationSuite({
      symbol,
      sectorName: detail?.asset?.sectorName ?? stockMeta?.sectorName ?? 'Lainnya',
      currentPrice: close,
      sharesOutstanding: shares,
      netDebt,
      freeCashFlow: latestFcf,
      netIncome,
      operatingCashFlow,
      capex,
      totalEquity,
      eps: latestRatio?.eps ?? stockMeta?.ratios?.eps ?? null,
      bvps: latestRatio?.bvps ?? stockMeta?.ratios?.bvps ?? null,
      roePct: latestRatio?.roePct ?? stockMeta?.ratios?.roePct ?? null,
      historicalRevGrowthPct: latestRatio?.revenueGrowthPct ?? stockMeta?.ratios?.revenueGrowthPct ?? null,
      waccPct,
      costOfEquityPct: ddmKePct,
      terminalGrowthPct,
    });
  }, [detail, latestBs, stockMeta, symbol, close, shares, netDebt, latestFcf, latestRatio, waccPct, ddmKePct, terminalGrowthPct]);

  const twoStageDdm = useMemo(
    () =>
      calculateTwoStageDDM({
        dps0: latestDps,
        highGrowthRatePct: twoStageHighGrowthPct,
        highGrowthYears: twoStageYears,
        stableGrowthRatePct: ddmGrowthPct,
        costOfEquityPct: ddmKePct,
        currentPrice: close,
      }),
    [latestDps, twoStageHighGrowthPct, twoStageYears, ddmGrowthPct, ddmKePct, close]
  );

  const apvVal = useMemo(
    () =>
      calculateAPVValuation({
        freeCashFlow: latestFcf,
        sharesOutstanding: shares,
        totalDebt: debt,
        cash,
        unleveredKePct: ddmKePct,
        growth5yPct: growth5yPct,
        terminalGrowthPct,
        taxRatePct: apvTaxPct,
        distressProbPct: apvDistressProbPct,
        distressCostPctOfEv: 20,
        currentPrice: close,
      }),
    [latestFcf, shares, debt, cash, ddmKePct, growth5yPct, terminalGrowthPct, apvTaxPct, apvDistressProbPct, close]
  );

  const footballFieldOption = useMemo(() => {
    const items: Array<{ name: string; val: number; color: string }> = [];
    if (close > 0) items.push({ name: 'Harga Pasar', val: close, color: '#E5A93B' });
    if (bearDcf.intrinsicValuePerShare) items.push({ name: 'DCF Bear', val: bearDcf.intrinsicValuePerShare, color: '#F05A66' });
    if (baseDcf.intrinsicValuePerShare) items.push({ name: 'DCF Base', val: baseDcf.intrinsicValuePerShare, color: '#4DB1FF' });
    if (bullDcf.intrinsicValuePerShare) items.push({ name: 'DCF Bull', val: bullDcf.intrinsicValuePerShare, color: '#1FD195' });
    if (ddm.fairValue) items.push({ name: 'Gordon DDM', val: ddm.fairValue, color: '#22D3EE' });
    if (twoStageDdm.fairValuePerShare) items.push({ name: '2-Stage DDM', val: twoStageDdm.fairValuePerShare, color: '#0EA5E9' });
    if (extendedSuite.ownerEarnings.fairValueYieldAdjusted) {
      items.push({ name: 'Owner Earnings', val: extendedSuite.ownerEarnings.fairValueYieldAdjusted, color: '#8B5CF6' });
    }
    if (extendedSuite.residualIncome.fairValuePerShare) {
      items.push({ name: 'Residual Income', val: extendedSuite.residualIncome.fairValuePerShare, color: '#A855F7' });
    }
    if (apvVal.fairValuePerShare) items.push({ name: 'APV Model', val: apvVal.fairValuePerShare, color: '#14B8A6' });
    if (extendedSuite.grahamFloor.grahamNumber) items.push({ name: 'Graham Number', val: extendedSuite.grahamFloor.grahamNumber, color: '#94A3B8' });

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: Array<{ name: string; value: number }>) => {
          const p = params[0];
          if (!p) return '';
          const diffPct = close > 0 ? ((p.value - close) / close) * 100 : 0;
          return `<b>${p.name}</b><br/>Estimasi: ${formatIDR(p.value)}<br/>Selisih vs Pasar: ${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%`;
        },
      },
      grid: { left: 118, right: 24, top: 14, bottom: 26 },
      xAxis: { type: 'value' },
      yAxis: { type: 'category', data: items.map((i) => i.name) },
      series: [
        {
          type: 'bar',
          data: items.map((i) => ({ value: Math.round(i.val), itemStyle: { color: i.color } })),
          barWidth: '58%',
        },
      ],
    };
  }, [close, bearDcf, baseDcf, bullDcf, ddm, twoStageDdm, extendedSuite, apvVal]);

  const fundamentalNarrativeReport = useMemo(
    () =>
      buildFundamentalNarrativeReport({
        symbol,
        companyName: detail?.asset?.name ?? stockMeta?.name ?? symbol,
        sectorName: detail?.asset?.sectorName ?? stockMeta?.sectorName ?? 'Lainnya',
        currentPrice: close,
        sharesOutstanding: shares,
        stock: stockMeta ?? null,
        stocksUniverse: stocks,
        activePortfolio,
        statements: detail?.statements ?? [],
        ratios: detail?.ratios ?? [],
        dividends: detail?.dividends ?? [],
        dcf: baseDcf,
        bullDcf,
        bearDcf,
        ddm,
        twoStageDdm,
        apvVal,
        extendedSuite,
        valuationAssumptions: {
          waccPct,
          growth5yPct,
          terminalGrowthPct,
          costOfEquityPct: ddmKePct,
          ddmGrowthPct,
        },
      }),
    [
      symbol,
      detail,
      stockMeta,
      close,
      shares,
      stocks,
      activePortfolio,
      baseDcf,
      bullDcf,
      bearDcf,
      ddm,
      twoStageDdm,
      apvVal,
      extendedSuite,
      waccPct,
      growth5yPct,
      terminalGrowthPct,
      ddmKePct,
      ddmGrowthPct,
    ]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fair Value Lab — Cek Apakah Saham Masih Murah"
        subtitle="Hitung perkiraan harga wajar saham lewat simulasi cashflow (DCF), dividen, dan perbandingan dengan kompetitor sejenis."
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <SegmentedControl
              value={viewMode}
              onChange={setViewMode}
              ariaLabel="Mode tampilan lab valuasi"
              options={[
                { value: 'ALL', label: 'Semua' },
                { value: 'NARRATIVE', label: 'Narrative & Putusan' },
                { value: 'MODELS', label: 'Model DCF & DDM' },
              ]}
            />
            <label htmlFor="val-symbol" className="font-medium text-[#475569] dark:text-[#8C95AA]">
              Emiten:
            </label>
            <select
              id="val-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="wt-select"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {loading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : (
        <>
          <MetricStrip
            columns={4}
            items={[
              {
                label: 'Harga Pasar Terkini',
                value: formatIDR(close),
                subValue: detail?.asset?.name,
              },
              {
                label: 'Nilai Intrinsik DCF (Base)',
                value: baseDcf.status === 'VALID' ? formatIDR(baseDcf.intrinsicValuePerShare) : 'Data Tidak Cukup',
                tone:
                  baseDcf.marginOfSafetyPct !== null
                    ? baseDcf.marginOfSafetyPct >= 0
                      ? 'positive'
                      : 'negative'
                    : 'warning',
                subValue:
                  baseDcf.status === 'VALID'
                    ? `Margin of Safety: ${formatPct(baseDcf.marginOfSafetyPct)}`
                    : 'DCF tidak valid untuk FCF <= 0',
              },
              {
                label: 'Nilai Wajar DDM',
                value: ddm.status === 'VALID' ? formatIDR(ddm.fairValue) : '—',
                subValue: ddm.status === 'VALID' ? `Upside: ${formatPct(ddm.upsidePct)}` : ddm.reason,
              },
              {
                label: 'FCF Tahunan Terakhir & Net Debt',
                value: formatCompactIDR(latestFcf),
                subValue: `Net Debt: ${formatCompactIDR(netDebt)}`,
              },
            ]}
          />

          {(viewMode === 'ALL' || viewMode === 'NARRATIVE') && (
            <FundamentalNarrativePanel report={fundamentalNarrativeReport} />
          )}

          {(viewMode === 'ALL' || viewMode === 'MODELS') && (
          <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Parameter Inputs */}
            <Panel>
              <SectionHeader title="Asumsi Parameter Valuasi" />
              <div className="p-4 space-y-3 text-xs">
                <div>
                  <label htmlFor="val-g5" className="flex justify-between font-medium mb-1">
                    <span>Pertumbuhan FCF 5 Tahun (%)</span>
                    <span className="font-mono tabular-nums">{growth5yPct.toFixed(1)}%</span>
                  </label>
                  <input
                    id="val-g5"
                    type="range"
                    min="0"
                    max="25"
                    step="0.5"
                    value={growth5yPct}
                    onChange={(e) => setGrowth5yPct(Number(e.target.value))}
                    className="w-full accent-[var(--wt-blue-fill)] dark:accent-[var(--wt-blue-fill)]"
                  />
                </div>
                <div>
                  <label htmlFor="val-wacc" className="flex justify-between font-medium mb-1">
                    <span>WACC / Discount Rate (%)</span>
                    <span className="font-mono tabular-nums">{waccPct.toFixed(1)}%</span>
                  </label>
                  <input
                    id="val-wacc"
                    type="range"
                    min="7"
                    max="18"
                    step="0.5"
                    value={waccPct}
                    onChange={(e) => setWaccPct(Number(e.target.value))}
                    className="w-full accent-[var(--wt-blue-fill)] dark:accent-[var(--wt-blue-fill)]"
                  />
                </div>
                <div>
                  <label htmlFor="val-tg" className="flex justify-between font-medium mb-1">
                    <span>Terminal Growth Rate (%)</span>
                    <span className="font-mono tabular-nums">{terminalGrowthPct.toFixed(1)}%</span>
                  </label>
                  <input
                    id="val-tg"
                    type="range"
                    min="1"
                    max="6"
                    step="0.5"
                    value={terminalGrowthPct}
                    onChange={(e) => setTerminalGrowthPct(Number(e.target.value))}
                    className="w-full accent-[var(--wt-blue-fill)] dark:accent-[var(--wt-blue-fill)]"
                  />
                </div>

                <div className="pt-3 border-t border-[#E2E7F0] dark:border-[#232A3B] space-y-2">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Asumsi Dividend Discount Model</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="ddm-ke" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Cost of Equity (%)
                      </label>
                      <input
                        id="ddm-ke"
                        type="number"
                        step="0.5"
                        value={ddmKePct}
                        onChange={(e) => setDdmKePct(Number(e.target.value))}
                        className="wt-input w-full font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ddm-g" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Div. Growth (%)
                      </label>
                      <input
                        id="ddm-g"
                        type="number"
                        step="0.5"
                        value={ddmGrowthPct}
                        onChange={(e) => setDdmGrowthPct(Number(e.target.value))}
                        className="wt-input w-full font-mono"
                      />
                    </div>
                  </div>
                </div>

                {macroScenarios.length > 0 && (
                  <div className="pt-3 border-t border-[#E2E7F0] dark:border-[#232A3B] space-y-1.5">
                    <label htmlFor="val-macro-sc" className="block font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      Terapkan Shock Skenario Makro
                    </label>
                    <select
                      id="val-macro-sc"
                      value={activeMacroScenarioId}
                      onChange={(e) => {
                        const sc = macroScenarios.find((x) => x.id === e.target.value);
                        setActiveMacroScenarioId(e.target.value);
                        if (sc) {
                          const nextWacc = Number(Math.max(7.5, Math.min(18, 10.5 + sc.waccDeltaPct)).toFixed(2));
                          const nextGrowth = Number(Math.max(0, Math.min(25, 9 + sc.growthDeltaPct)).toFixed(2));
                          setWaccPct(nextWacc);
                          setGrowth5yPct(nextGrowth);
                          notify('info', `Skenario "${sc.name}" diterapkan: WACC ${nextWacc}%, Growth ${nextGrowth}%.`);
                        }
                      }}
                      className="wt-select w-full"
                    >
                      {macroScenarios.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name} (WACC {sc.waccDeltaPct >= 0 ? '+' : ''}{sc.waccDeltaPct}%)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </Panel>

            {/* Scenarios + Sensitivity Matrix */}
            <Panel className="lg:col-span-2">
              <SectionHeader title="Skenario Bull / Base / Bear & Matriks Sensitivitas DCF" />
              <div className="p-4 space-y-4 text-xs">
                {baseDcf.status === 'INSUFFICIENT_DATA' ? (
                  <div className="p-3.5 rounded-md border border-[#D97706]/40 dark:border-[#E5A93B]/40 bg-[#D97706]/8 dark:bg-[#E5A93B]/10 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#92400E] dark:text-[#E5A93B] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Model DCF Tidak Dapat Dihitung</div>
                      <p className="mt-1 text-[#475569] dark:text-[#8C95AA]">{baseDcf.reason}</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9] dark:bg-[#0B0D13] divide-y sm:divide-y-0 sm:divide-x divide-[#E2E7F0] dark:divide-[#232A3B]">
                      {[
                        { label: 'Skenario Bear', res: bearDcf, note: `Growth ${Math.max(0, growth5yPct - 3).toFixed(1)}% · WACC ${(waccPct + 1.5).toFixed(1)}%` },
                        { label: 'Skenario Base', res: baseDcf, note: `Growth ${growth5yPct.toFixed(1)}% · WACC ${waccPct.toFixed(1)}%` },
                        { label: 'Skenario Bull', res: bullDcf, note: `Growth ${(growth5yPct + 3).toFixed(1)}% · WACC ${Math.max(waccPct - 1, terminalGrowthPct + 1).toFixed(1)}%` },
                      ].map((sc) => (
                        <div key={sc.label} className="p-3">
                          <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{sc.label}</div>
                          <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] mt-0.5">{sc.note}</div>
                          <div className="font-mono tabular-nums text-base font-bold mt-1.5 text-[var(--wt-blue)]">
                            {formatIDR(sc.res.intrinsicValuePerShare)}
                          </div>
                          <div
                            className={`font-mono tabular-nums text-[11px] mt-0.5 ${
                              (sc.res.marginOfSafetyPct ?? 0) >= 0
                                ? 'text-[#065F46] dark:text-[#1FD195]'
                                : 'text-[#B91C1C] dark:text-[#F05A66]'
                            }`}
                          >
                            MoS: {formatPct(sc.res.marginOfSafetyPct)}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mb-2">
                        Matriks Sensitivitas Nilai Intrinsik (Baris = WACC, Kolom = Terminal Growth)
                      </div>
                      <div className="mb-3">
                        <FinancialHeatmap
                          title="Peta Panas Sensitivitas DCF (Klik sel untuk terapkan asumsi)"
                          xLabels={tgGrid.map((tg) => `${tg.toFixed(1)}%`)}
                          yLabels={waccGrid.map((w) => `${w.toFixed(2)}%`)}
                          cells={waccGrid.flatMap((w, yi) =>
                            tgGrid.map((tg, xi) => {
                              const cell = calculateDCF({
                                freeCashFlow: latestFcf,
                                sharesOutstanding: shares,
                                netDebt,
                                growthRate5Y: growth5yPct / 100,
                                terminalGrowthRate: tg / 100,
                                wacc: w / 100,
                                currentPrice: close,
                              });
                              return [xi, yi, Math.round(cell.intrinsicValuePerShare ?? 0)] as [number, number, number];
                            })
                          )}
                          valueFormatter={(v) => formatIDR(v)}
                          height={225}
                          onCellClick={({ xLabel, yLabel }) => {
                            const parsedTg = Number.parseFloat(xLabel);
                            const parsedWacc = Number.parseFloat(yLabel);
                            if (Number.isFinite(parsedTg)) setTerminalGrowthPct(parsedTg);
                            if (Number.isFinite(parsedWacc)) setWaccPct(parsedWacc);
                          }}
                          exportFilename={`WealthTerminal_${symbol}_DCF_Sensitivity`}
                          testId="valuation-dcf-heatmap"
                        />
                      </div>
                      <div className="overflow-x-auto rounded-md border border-[#E2E7F0] dark:border-[#232A3B]">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="wt-table-head">
                              <th className="px-3 py-2 text-left font-mono">WACC \ TG</th>
                              {tgGrid.map((tg) => (
                                <th key={tg} className="px-3 py-2 text-right font-mono">{tg.toFixed(1)}%</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {waccGrid.map((w) => (
                              <tr key={w} className="wt-table-row">
                                <td className="px-3 py-2 font-mono font-semibold bg-[#F1F4F9] dark:bg-[#0B0D13]">
                                  {w.toFixed(2)}%
                                </td>
                                {tgGrid.map((tg) => {
                                  const cell = calculateDCF({
                                    freeCashFlow: latestFcf,
                                    sharesOutstanding: shares,
                                    netDebt,
                                    growthRate5Y: growth5yPct / 100,
                                    terminalGrowthRate: tg / 100,
                                    wacc: w / 100,
                                    currentPrice: close,
                                  });
                                  const val = cell.intrinsicValuePerShare;
                                  const upside = val !== null && close > 0 ? (val - close) / close : 0;
                                  const isUndervalued = val !== null && val > close;
                                  const tintClass =
                                    val === null
                                      ? ''
                                      : upside >= 0.25
                                        ? 'bg-[#0D946C]/15 dark:bg-[#1FD195]/15'
                                        : isUndervalued
                                          ? 'bg-[#0D946C]/7 dark:bg-[#1FD195]/8'
                                          : upside <= -0.25
                                            ? 'bg-[#D63C49]/15 dark:bg-[#F05A66]/15'
                                            : 'bg-[#D63C49]/7 dark:bg-[#F05A66]/8';
                                  return (
                                    <td
                                      key={tg}
                                      className={`px-3 py-2 text-right font-mono tabular-nums ${tintClass} ${
                                        isUndervalued
                                          ? 'text-[#065F46] dark:text-[#1FD195] font-semibold'
                                          : 'text-[#B91C1C] dark:text-[#F05A66]'
                                      }`}
                                    >
                                      {formatIDR(val)}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </Panel>
          </div>

          {baseDcf.status === 'VALID' && (
            <Panel>
              <SectionHeader
                title={`Jembatan Valuasi DCF Enterprise Value → Equity Value (${symbol})`}
                meta={[`EV: ${formatCompactIDR(baseDcf.enterpriseValue)}`, `Equity: ${formatCompactIDR(baseDcf.equityValue)}`]}
              />
              <div className="p-3">
                <FinancialWaterfall
                  steps={buildDcfValuationBridge({
                    pvStage1: baseDcf.pvProjectedCashflows ?? 0,
                    pvTerminal: baseDcf.pvTerminalValue ?? 0,
                    cashAndEquivalents: cash,
                    totalDebt: debt,
                  })}
                  height={265}
                  exportFilename={`WealthTerminal_${symbol}_DCF_Bridge`}
                  testId="valuation-dcf-bridge"
                />
              </div>
            </Panel>
          )}

          {/* Extended Institutional Valuation Suite: Reverse DCF, Owner Earnings, Residual Income, Graham */}
          <Panel testId="extended-valuation-panel">
            <SectionHeader
              title="Ekspansi Model Valuasi Institusional (Reverse DCF · Owner Earnings · Residual Income · Graham)"
              meta={[`WACC ${waccPct.toFixed(1)}%`, `Cost of Equity ${ddmKePct.toFixed(1)}%`]}
            />
            <div className="p-3 sm:p-4 space-y-3 text-[11px] sm:text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* 1. Reverse DCF */}
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">1. Reverse DCF (Implied Growth)</div>
                  {extendedSuite.reverseDcf.status === 'VALID' ? (
                    <>
                      <div className="font-mono tabular-nums text-base font-bold text-[var(--wt-blue)]">
                        {extendedSuite.reverseDcf.impliedGrowth5yPct?.toFixed(1)}% / thn
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                        Historis: {extendedSuite.reverseDcf.historicalGrowthPct !== null ? `${extendedSuite.reverseDcf.historicalGrowthPct.toFixed(1)}%` : '—'} · Gap:{' '}
                        {extendedSuite.reverseDcf.expectationGapPct !== null ? `${extendedSuite.reverseDcf.expectationGapPct > 0 ? '+' : ''}${extendedSuite.reverseDcf.expectationGapPct.toFixed(1)}%` : '—'}
                      </div>
                      <p className="text-[10px] text-[#475569] dark:text-[#8C95AA] leading-snug">
                        {extendedSuite.reverseDcf.assessment}
                      </p>
                    </>
                  ) : (
                    <p className="text-[10px] text-[#92400E] dark:text-[#E5A93B]">{extendedSuite.reverseDcf.reason}</p>
                  )}
                </div>

                {/* 2. Owner Earnings */}
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">2. Buffett Owner Earnings</div>
                  {extendedSuite.ownerEarnings.status === 'VALID' ? (
                    <>
                      <div className="font-mono tabular-nums text-base font-bold text-[var(--wt-blue)]">
                        {formatIDR(extendedSuite.ownerEarnings.fairValueYieldAdjusted)}
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                        OE/sh: {formatIDR(extendedSuite.ownerEarnings.ownerEarningsPerShare)} · 12x: {formatIDR(extendedSuite.ownerEarnings.impliedValueAt12x)}
                      </div>
                      <div
                        className={`text-[11px] font-mono font-semibold ${
                          (extendedSuite.ownerEarnings.upsidePct ?? 0) >= 0
                            ? 'text-[#065F46] dark:text-[#1FD195]'
                            : 'text-[#B91C1C] dark:text-[#F05A66]'
                        }`}
                      >
                        Upside: {formatPct(extendedSuite.ownerEarnings.upsidePct)}
                      </div>
                    </>
                  ) : (
                    <p className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{extendedSuite.ownerEarnings.reason}</p>
                  )}
                </div>

                {/* 3. Residual Income */}
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">3. Ohlson Residual Income</div>
                  {extendedSuite.residualIncome.status === 'VALID' ? (
                    <>
                      <div className="font-mono tabular-nums text-base font-bold text-[var(--wt-blue)]">
                        {formatIDR(extendedSuite.residualIncome.fairValuePerShare)}
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                        BVPS: {formatIDR(extendedSuite.residualIncome.bvps)} · PV RI 5Y: {formatIDR(extendedSuite.residualIncome.pvResidualIncome5y)}
                      </div>
                      <div
                        className={`text-[11px] font-mono font-semibold ${
                          (extendedSuite.residualIncome.upsidePct ?? 0) >= 0
                            ? 'text-[#065F46] dark:text-[#1FD195]'
                            : 'text-[#B91C1C] dark:text-[#F05A66]'
                        }`}
                      >
                        Upside: {formatPct(extendedSuite.residualIncome.upsidePct)}
                      </div>
                    </>
                  ) : (
                    <p className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{extendedSuite.residualIncome.reason}</p>
                  )}
                </div>

                {/* 4. Benjamin Graham & Asset Floor */}
                <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">4. Graham &amp; Asset Floor</div>
                  {extendedSuite.grahamFloor.status === 'VALID' ? (
                    <>
                      <div className="font-mono tabular-nums text-base font-bold text-[var(--wt-blue)]">
                        {formatIDR(extendedSuite.grahamFloor.grahamNumber)}
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                        BVPS: {formatIDR(extendedSuite.grahamFloor.bvps)} · PBV: {extendedSuite.grahamFloor.pbvRatio?.toFixed(2) ?? '—'}x
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                        Net Cash/sh: {formatIDR(extendedSuite.grahamFloor.netCashPerShare)}
                      </div>
                    </>
                  ) : (
                    <p className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{extendedSuite.grahamFloor.reason}</p>
                  )}
                </div>
              </div>

              {extendedSuite.grahamFloor.bankingCaveat && (
                <div className="p-2.5 rounded border border-[#D97706]/40 bg-[#D97706]/8 text-[10px] sm:text-[11px] text-[#0F172A] dark:text-[#F1F5F9]">
                  <strong>Catatan Sektor Keuangan:</strong> {extendedSuite.grahamFloor.bankingCaveat}
                </div>
              )}
              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">
                {extendedSuite.methodologyNote}
              </div>
            </div>
          </Panel>

          {/* Two-Stage DDM, APV & Multi-Model Valuation Range Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel>
              <SectionHeader
                title="Two-Stage DDM & Adjusted Present Value (APV)"
                meta={['Model Multi-Tahap & Struktur Pajak']}
              />
              <div className="p-4 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ts-ddm-gh" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      2-Stage DDM High Growth (%)
                    </label>
                    <input
                      id="ts-ddm-gh"
                      type="number"
                      step="0.5"
                      value={twoStageHighGrowthPct}
                      onChange={(e) => setTwoStageHighGrowthPct(Number(e.target.value))}
                      className="wt-input w-full font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="ts-ddm-yr" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Durasi Fase Ekspansi (Thn)
                    </label>
                    <input
                      id="ts-ddm-yr"
                      type="number"
                      min="1"
                      max="12"
                      value={twoStageYears}
                      onChange={(e) => setTwoStageYears(Number(e.target.value))}
                      className="wt-input w-full font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="apv-tax" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Tarif Pajak Korporasi (%)
                    </label>
                    <input
                      id="apv-tax"
                      type="number"
                      min="0"
                      max="40"
                      value={apvTaxPct}
                      onChange={(e) => setApvTaxPct(Number(e.target.value))}
                      className="wt-input w-full font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="apv-dist" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                      Prob. Financial Distress (%)
                    </label>
                    <input
                      id="apv-dist"
                      type="number"
                      min="0"
                      max="50"
                      value={apvDistressProbPct}
                      onChange={(e) => setApvDistressProbPct(Number(e.target.value))}
                      className="wt-input w-full font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Two-Stage DDM</div>
                    {twoStageDdm.status === 'VALID' ? (
                      <>
                        <div className="font-mono tabular-nums text-base font-bold text-[var(--wt-blue)]">
                          {formatIDR(twoStageDdm.fairValuePerShare)}
                        </div>
                        <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                          PV Tahap 1: {formatIDR(twoStageDdm.pvStage1)} · PV Terminal: {formatIDR(twoStageDdm.pvTerminal)}
                        </div>
                        <div className={`text-[11px] font-mono font-semibold ${(twoStageDdm.upsidePct ?? 0) >= 0 ? 'text-[#065F46] dark:text-[#1FD195]' : 'text-[#B91C1C] dark:text-[#F05A66]'}`}>
                          Upside: {formatPct(twoStageDdm.upsidePct)}
                        </div>
                      </>
                    ) : (
                      <p className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{twoStageDdm.reason}</p>
                    )}
                  </div>

                  <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Adjusted Present Value (APV)</div>
                    {apvVal.status === 'VALID' ? (
                      <>
                        <div className="font-mono tabular-nums text-base font-bold text-[var(--wt-blue)]">
                          {formatIDR(apvVal.fairValuePerShare)}
                        </div>
                        <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                          Tax Shield: {formatCompactIDR(apvVal.pvTaxShield)} · Distress: -{formatCompactIDR(apvVal.expectedDistressCost)}
                        </div>
                        <div className={`text-[11px] font-mono font-semibold ${(apvVal.upsidePct ?? 0) >= 0 ? 'text-[#065F46] dark:text-[#1FD195]' : 'text-[#B91C1C] dark:text-[#F05A66]'}`}>
                          Upside: {formatPct(apvVal.upsidePct)}
                        </div>
                      </>
                    ) : (
                      <p className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{apvVal.reason}</p>
                    )}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel>
              <SectionHeader
                title={`Peta Perbandingan Multi-Model Valuasi (${symbol})`}
                meta={['Football-Field Harga Wajar vs Harga Pasar']}
              />
              <div className="p-3">
                <EChartBox option={footballFieldOption} height={275} testId="valuation-football-field-chart" />
              </div>
            </Panel>
          </div>

          <ThreeStatementForecastPanel
            symbol={symbol}
            baseYear={baseYearVal}
            baseRevenue={baseRevenueVal}
            baseCash={cash}
            baseDebt={debt}
            baseNetPpe={basePpeVal}
            baseWorkingCapital={baseNwcVal}
            baseEquity={baseEquityVal}
            sharesOutstanding={shares}
            currentPrice={close}
            waccPct={waccPct}
            terminalGrowthPct={terminalGrowthPct}
            onApplyWacc={(newWacc, newKe) => {
              setWaccPct(newWacc);
              setDdmKePct(newKe);
              notify('success', `CAPM WACC (${newWacc}%) dan Cost of Equity (${newKe}%) diterapkan ke seluruh model valuasi.`);
            }}
          />

          {/* Peer Comparison Scatter & Table */}
          <Panel>
            <SectionHeader
              title={`Perbandingan Valuasi Sektor (${detail?.asset?.sectorName ?? 'BEI'})`}
              meta={['Klik gelembung emiten untuk pindah analisis']}
            />
            {peers.some((p) => (p.ratios?.per ?? 0) > 0 && p.ratios?.roePct !== null) && (
              <div className="p-3 border-b border-[var(--wt-border)]">
                <FinancialScatterChart
                  title="Peta Valuasi Relatif Sektor (PER vs ROE %)"
                  subtitle="Kuadran kanan-bawah (ROE tinggi, PER rendah) menunjukkan potensi value-quality"
                  xLabel="PER"
                  yLabel="ROE"
                  xSuffix="x"
                  ySuffix="%"
                  highlightId={symbol}
                  height={240}
                  points={peers
                    .filter((p) => (p.ratios?.per ?? 0) > 0 && p.ratios?.roePct !== null)
                    .map((p) => ({
                      id: p.symbol,
                      label: p.symbol,
                      group: p.sectorName,
                      x: Number((p.ratios?.per ?? 0).toFixed(2)),
                      y: Number((p.ratios?.roePct ?? 0).toFixed(2)),
                      size: p.marketCap ?? 1e12,
                      meta: `PBV: ${p.ratios?.pbv?.toFixed(2) ?? '—'}x · Div Yield: ${p.ratios?.dividendYieldPct?.toFixed(2) ?? '—'}%`,
                    }))}
                  onPointClick={(pt) => setSymbol(pt.id)}
                  exportFilename={`WealthTerminal_${symbol}_Peer_Multiples`}
                  testId="valuation-peer-scatter"
                />
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-4 py-2.5 font-medium">Emiten</th>
                    <th className="text-right px-3 py-2.5 font-medium">Harga</th>
                    <th className="text-right px-3 py-2.5 font-medium">PER</th>
                    <th className="text-right px-3 py-2.5 font-medium">PBV</th>
                    <th className="text-right px-3 py-2.5 font-medium">ROE %</th>
                    <th className="text-right px-3 py-2.5 font-medium">DER</th>
                    <th className="text-right px-4 py-2.5 font-medium">Div Yield</th>
                  </tr>
                </thead>
                <tbody>
                  {peers.map((p) => (
                    <tr
                      key={p.symbol}
                      className={`wt-table-row ${
                        p.symbol === symbol ? 'bg-[var(--wt-blue-soft)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          to={`/stocks/${p.symbol}`}
                          className="font-mono font-semibold text-[var(--wt-blue)] hover:underline"
                        >
                          {p.symbol}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatIDR(p.close)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{p.ratios?.per ? `${p.ratios.per.toFixed(1)}x` : '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{p.ratios?.pbv ? `${p.ratios.pbv.toFixed(2)}x` : '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{p.ratios?.roePct ? `${p.ratios.roePct.toFixed(1)}%` : '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{p.ratios?.der !== null && p.ratios?.der !== undefined ? `${p.ratios.der.toFixed(2)}x` : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#065F46] dark:text-[#1FD195]">
                        {p.ratios?.dividendYieldPct ? `${p.ratios.dividendYieldPct.toFixed(2)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          </>
          )}
        </>
      )}
    </div>
  );
}

// Helper to render structured markdown headings & lists cleanly without raw <pre>
function StructuredAnalysisView({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-2 text-xs leading-relaxed text-[#0F172A] dark:text-[#F1F5F9]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <h3
              key={idx}
              className="font-heading text-[13px] font-semibold text-[var(--wt-blue)] pt-2.5 pb-1 border-b border-[#E2E7F0] dark:border-[#232A3B]"
            >
              {line.replace(/^###\s+/, '')}
            </h3>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h2
              key={idx}
              className="font-heading text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] pt-2"
            >
              {line.replace(/^##\s+/, '')}
            </h2>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-[var(--wt-blue)] font-bold mt-0.5">•</span>
              <span className="text-[#334155] dark:text-[#CBD5E1]">{line.slice(2).replace(/\*\*/g, '')}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[#334155] dark:text-[#CBD5E1]">
            {line.replace(/\*\*/g, '')}
          </p>
        );
      })}
    </div>
  );
}

// 2. /research — Research Hub, Business/Moat, Diagnostics, Multi-Perspective, 13-Criteria Checklist & Financial Copilot
export function ResearchPage() {
  const [searchParams] = useSearchParams();
  const { stocks, activePortfolio, overview, apiFetch, notify } = useTerminal();

  const urlTab = searchParams.get('tab');
  const urlSym = searchParams.get('symbol')?.toUpperCase();
  const urlEventDate = searchParams.get('eventDate') ?? undefined;

  const [researchTab, setResearchTab] = useState<'business_moat' | 'report' | 'multi' | 'checklist' | 'forensics' | 'copilot'>(
    urlTab === 'forensics' || urlTab === 'business_moat' || urlTab === 'multi' || urlTab === 'checklist' || urlTab === 'copilot' || urlTab === 'report'
      ? urlTab
      : 'business_moat'
  );
  const [reportType, setReportType] = useState<'STOCK_RESEARCH' | 'PORTFOLIO_REVIEW' | 'DAILY_COMMENTARY'>('STOCK_RESEARCH');
  const [symbol, setSymbol] = useState(urlSym || 'BBCA');
  const [assumptions, setAssumptions] = useState('Horizon investasi 3-5 tahun, fokus pada ketahanan ROE, likuiditas, dan dividen.');
  const [generating, setGenerating] = useState(false);
  const [narrative, setNarrative] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (urlSym) setSymbol(urlSym);
    if (
      urlTab === 'forensics' ||
      urlTab === 'business_moat' ||
      urlTab === 'multi' ||
      urlTab === 'checklist' ||
      urlTab === 'copilot' ||
      urlTab === 'report'
    ) {
      setResearchTab(urlTab);
    }
  }, [urlTab, urlSym]);

  const handleGenerate = async () => {
    setGenerating(true);
    setAiError(null);
    try {
      const selectedStock = stocks.find((s) => s.symbol === symbol);
      const snapshot =
        reportType === 'STOCK_RESEARCH'
          ? {
              emiten: selectedStock,
              tanggalDataTerbaru: overview?.freshness.latestDate,
            }
          : reportType === 'PORTFOLIO_REVIEW'
            ? {
                portofolio: activePortfolio?.name,
                strategi: activePortfolio?.strategyType,
                summary: activePortfolio?.summary,
                jumlahTransaksi: activePortfolio?.transactions.length ?? 0,
                tanggalDataTerbaru: overview?.freshness.latestDate,
              }
            : {
                indeks: overview?.indices,
                usdIdr: overview?.usdIdr,
                topGainers: overview?.topGainers,
                topLosers: overview?.topLosers,
              };

      const res = await apiFetch<{ narrative: string; model: string }>('/api/ai/narrative', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          symbol: reportType === 'STOCK_RESEARCH' ? symbol : undefined,
          userAssumptions: assumptions,
          contextSnapshot: snapshot,
        }),
      });
      setNarrative(res.narrative);
      notify('success', 'Analisis narasi AI 9-bagian berhasil dibuat berdasarkan data terverifikasi.');
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Gagal membuat narasi riset.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="AI Research Command Center, Moat & Diagnostik Laporan"
        subtitle="Tinjau model bisnis & moat 5-dimensi, common-size & rekonsiliasi neraca, forensik kualitas laba, analisis 6 lensa, checklist 13 kriteria, laporan AI 9-bagian, dan Financial Copilot."
        actions={
          <SegmentedControl
            value={researchTab}
            onChange={setResearchTab}
            ariaLabel="Mode modul riset"
            options={[
              { value: 'business_moat', label: 'Bisnis, Moat & Diagnostik' },
              { value: 'forensics', label: 'Kualitas Laba & Event Study' },
              { value: 'report', label: 'Laporan 9-Bagian (A–I)' },
              { value: 'multi', label: 'Multi-Perspektif 6 Lensa' },
              { value: 'checklist', label: 'Checklist 13-Kriteria' },
              { value: 'copilot', label: 'Financial Copilot' },
            ]}
          />
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] text-xs">
        <span className="text-[var(--wt-muted)]">
          Ingin mengintegrasikan riset <strong className="font-mono text-[var(--wt-text)]">{symbol}</strong> ke pipeline 20-submodul (segmen, skor 8 dimensi, Football Field, debat Bull/Bear, bukti, versi & Decision Hub)?
        </span>
        <Link
          to={`/research-workbench/workspace?symbol=${encodeURIComponent(symbol)}`}
          className="px-3 py-1 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 whitespace-nowrap shrink-0"
        >
          Buka Institutional Research Workbench →
        </Link>
      </div>

      {researchTab === 'business_moat' && (
        <BusinessMoatAndDiagnosticsPanel stocks={stocks} symbol={symbol} onSelectSymbol={setSymbol} />
      )}

      {researchTab === 'multi' && (
        <MultiPerspectivePanel stocks={stocks} symbol={symbol} onSelectSymbol={setSymbol} />
      )}

      {researchTab === 'checklist' && (
        <QualityChecklistPanel stocks={stocks} symbol={symbol} onSelectSymbol={setSymbol} />
      )}

      {researchTab === 'forensics' && (
        <EarningsQualityAndEventStudyPanel
          stocks={stocks}
          symbol={symbol}
          onSelectSymbol={setSymbol}
          initialEventDate={urlEventDate}
        />
      )}

      {researchTab === 'copilot' && (
        <FinancialCopilotPanel stocks={stocks} symbol={symbol} onSelectSymbol={setSymbol} />
      )}

      {researchTab === 'report' && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel>
          <SectionHeader title="Konfigurasi Laporan Riset" />
          <div className="p-4 space-y-3 text-xs">
            <div>
              <label htmlFor="res-type" className="block text-[11px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
                Jenis Analisis
              </label>
              <select
                id="res-type"
                value={reportType}
                onChange={(e) => setReportType(e.target.value as typeof reportType)}
                className="wt-select w-full"
              >
                <option value="STOCK_RESEARCH">Riset Emiten Mendalam</option>
                <option value="PORTFOLIO_REVIEW">Tinjauan Risiko & Kinerja Portofolio</option>
                <option value="DAILY_COMMENTARY">Komentar Pasar Harian BEI</option>
              </select>
            </div>

            {reportType === 'STOCK_RESEARCH' && (
              <div>
                <label htmlFor="res-sym" className="block text-[11px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
                  Emiten BEI
                </label>
                <select
                  id="res-sym"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  className="wt-select w-full"
                >
                  {stocks.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="res-assump" className="block text-[11px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
                Asumsi & Fokus Pengguna
              </label>
              <textarea
                id="res-assump"
                rows={4}
                value={assumptions}
                onChange={(e) => setAssumptions(e.target.value)}
                className="wt-input !h-auto w-full py-2"
              />
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="wt-btn-primary w-full !h-9"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generating ? 'Menyusun Laporan 9-Bagian...' : 'Buat Laporan Analis AI (A–I)'}</span>
            </button>
          </div>
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionHeader
            title="Output Kerangka Analis Keuangan Institusional (9 Bagian A–I)"
            meta={['A. Ringkasan', 'B–E. Metrik & Risiko', 'F–H. Temuan & Skenario', 'I. Batasan & Disclaimer']}
          />
          <div className="p-4 text-xs leading-relaxed">
            {aiError && (
              <div className="p-3 rounded-md border border-[#D97706]/50 dark:border-[#E5A93B]/50 bg-[#D97706]/10 dark:bg-[#E5A93B]/10 text-[#0F172A] dark:text-[#F1F5F9] mb-3">
                {aiError}
              </div>
            )}
            {narrative ? (
              <StructuredAnalysisView content={narrative} />
            ) : (
              <div className="text-[#475569] dark:text-[#8C95AA] space-y-2">
                <p>
                  Pilih jenis analisis di sebelah kiri dan tekan tombol untuk menyusun laporan 9-bagian (A. Ringkasan Eksekutif hingga I. Asumsi &amp; Disclaimer) menggunakan model Gemini server-side yang dikunci hanya pada fakta di database PostgreSQL Anda.
                </p>
                <p>
                  Sementara itu, seluruh metrik kuantitatif, rasio historis 4 tahun, dan valuasi DCF/DDM emiten dapat langsung ditinjau di{' '}
                  <Link to={`/stocks/${symbol}`} className="text-[var(--wt-blue)] hover:underline font-medium">
                    Terminal Emiten {symbol}
                  </Link>{' '}
                  dan{' '}
                  <Link to={`/valuation?symbol=${symbol}`} className="text-[var(--wt-blue)] hover:underline font-medium">
                    Lab Valuasi
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>
        </Panel>
      </div>
      )}
    </div>
  );
}
