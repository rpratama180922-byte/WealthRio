import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, RefreshCw, AlertTriangle } from 'lucide-react';
import { Panel, SectionHeader, SegmentedControl, EChartBox, TableSkeleton } from '../ui/TerminalPrimitives.tsx';
import { formatPct } from '../../lib/finance.ts';
import { fetchJson } from '../../lib/apiClient.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  DEFAULT_SBN_CURVE_POINTS,
  DEFAULT_UST_CURVE_POINTS,
  assessYieldCurveMacroSignals,
  computeTaylorRulePolicyRate,
  fitNelsonSiegelCurve,
  type YieldCurvePoint,
} from '../../lib/fixedIncomeAndDerivatives.ts';
import { evaluateMacroRegimeAndScenarios } from '../../lib/phase1Intelligence.ts';

interface GlobalMacroQuote {
  symbol: string;
  label: string;
  category: 'GLOBAL_INDEX' | 'FX' | 'COMMODITY' | 'CRYPTO';
  unit: string;
  price: number | null;
  prevClose: number | null;
  changePct: number | null;
  priceDate: string | null;
  source: 'YAHOO_FINANCE';
  isDelayed: boolean;
  status: 'OK' | 'UNAVAILABLE';
}

interface GlobalCorrelationRow {
  symbol: string;
  label: string;
  corrVsIhsg: number | null;
  observations: number;
  status: 'OK' | 'UNAVAILABLE';
}

export function GlobalMacroPulsePanel() {
  const { activePortfolio, overview } = useTerminal();
  const [tab, setTab] = useState<'quotes' | 'regime' | 'yields' | 'correlations'>('quotes');
  const [quotes, setQuotes] = useState<GlobalMacroQuote[]>([]);
  const [correlations, setCorrelations] = useState<GlobalCorrelationRow[]>([]);
  const [corrLoading, setCorrLoading] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Reference Yield Curve & Taylor Rule inputs (explicitly editable REFERENCE_BENCHMARK)
  const [sbnPoints, setSbnPoints] = useState<YieldCurvePoint[]>(DEFAULT_SBN_CURVE_POINTS);
  const [ustPoints] = useState<YieldCurvePoint[]>(DEFAULT_UST_CURVE_POINTS);
  const [biRatePct, setBiRatePct] = useState(6.0);
  const [inflationPct, setInflationPct] = useState(2.6);
  const [targetInflationPct, setTargetInflationPct] = useState(2.5);
  const [outputGapPct, setOutputGapPct] = useState(0.2);

  const loadQuotes = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await fetchJson<{ quotes?: GlobalMacroQuote[]; fetchedAt?: string | null }>(
        `/api/market/global-macro${force ? '?refresh=1' : ''}`
      );
      if (Array.isArray(data.quotes)) {
        setQuotes(data.quotes);
        setFetchedAt(data.fetchedAt ?? null);
      }
    } catch {
      // Preserve existing state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadQuotes(false);
  }, []);

  useEffect(() => {
    if (tab !== 'correlations' || correlations.length > 0) return;
    setCorrLoading(true);
    fetchJson<{ correlations?: GlobalCorrelationRow[] }>('/api/market/global-correlations')
      .then((d) => {
        if (Array.isArray(d.correlations)) setCorrelations(d.correlations);
      })
      .catch(() => {})
      .finally(() => setCorrLoading(false));
  }, [tab, correlations.length]);

  const nsFit = useMemo(() => fitNelsonSiegelCurve(sbnPoints), [sbnPoints]);
  const macroSignal = useMemo(() => assessYieldCurveMacroSignals(sbnPoints, ustPoints), [sbnPoints, ustPoints]);
  const taylor = useMemo(
    () =>
      computeTaylorRulePolicyRate({
        neutralRealRatePct: 2.0,
        currentInflationPct: inflationPct,
        targetInflationPct,
        outputGapPct,
        actualPolicyRatePct: biRatePct,
      }),
    [inflationPct, targetInflationPct, outputGapPct, biRatePct]
  );

  const regimeIntelligence = useMemo(() => {
    const usdQuote = quotes.find((q) => q.symbol === 'USDIDR=X');
    const brentQuote = quotes.find((q) => q.symbol === 'BZ=F');
    const goldQuote = quotes.find((q) => q.symbol === 'GC=F');
    const sbn10y = sbnPoints.find((p) => p.tenorYears === 10)?.yieldPct ?? 6.85;
    const sbn2y = sbnPoints.find((p) => p.tenorYears === 2)?.yieldPct ?? 6.45;
    return evaluateMacroRegimeAndScenarios({
      usdIdr: usdQuote?.price ?? overview?.usdIdr?.rate ?? null,
      usdIdrChangePct: usdQuote?.changePct ?? null,
      biRatePct,
      inflationPct,
      sbn10yPct: sbn10y,
      sbn2yPct: sbn2y,
      brentPrice: brentQuote?.price ?? null,
      brentChangePct: brentQuote?.changePct ?? null,
      goldPrice: goldQuote?.price ?? null,
      ihsgChangePct: overview?.indices?.[0]?.changePct ?? null,
      observationDate: overview?.freshness.latestDate || new Date().toISOString().slice(0, 10),
    });
  }, [quotes, sbnPoints, overview, biRatePct, inflationPct]);

  const yieldCurveOption = useMemo(() => {
    const tenors = sbnPoints.map((p) => p.label);
    const ustMap = new Map(ustPoints.map((u) => [u.tenorYears, u.yieldPct]));
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['SBN Indonesia (Ref)', 'US Treasury (Ref)'], top: 0, textStyle: { fontSize: 10 } },
      grid: { left: 42, right: 16, top: 30, bottom: 26 },
      xAxis: { type: 'category', data: tenors },
      yAxis: { type: 'value', name: 'Yield (%)', scale: true },
      series: [
        { name: 'SBN Indonesia (Ref)', type: 'line', smooth: true, data: sbnPoints.map((p) => p.yieldPct), lineStyle: { color: '#4DB1FF', width: 2 } },
        { name: 'US Treasury (Ref)', type: 'line', smooth: true, data: sbnPoints.map((p) => ustMap.get(p.tenorYears) ?? null), lineStyle: { color: '#1FD195', width: 2, type: 'dashed' } },
      ],
    };
  }, [sbnPoints, ustPoints]);

  // Portfolio Geographic/FX Revenue & Macro Exposure Proxy based on IDX-IC sectors
  const portfolioExposure = useMemo(() => {
    const holdings = (activePortfolio?.summary.holdings ?? []).filter((h) => h.units > 0 && (h.weightPct ?? 0) > 0);
    if (holdings.length === 0) return [];
    let domIdr = 0;
    let usdExport = 0;
    let regionalSea = 0;
    let globalTech = 0;
    for (const h of holdings) {
      const w = h.weightPct ?? 0;
      const sec = h.sectorName.toLowerCase();
      if (sec.includes('energi') || sec.includes('barang baku')) {
        usdExport += w * 0.75;
        domIdr += w * 0.25;
      } else if (sec.includes('teknologi')) {
        globalTech += w * 0.4;
        domIdr += w * 0.6;
      } else if (sec.includes('keuangan') || sec.includes('infrastruktur')) {
        domIdr += w * 0.85;
        regionalSea += w * 0.15;
      } else {
        domIdr += w * 0.9;
        regionalSea += w * 0.1;
      }
    }
    return [
      { name: 'Ekonomi Domestik (IDR)', value: Number(domIdr.toFixed(1)) },
      { name: 'Ekspor Komoditas (USD-Linked)', value: Number(usdExport.toFixed(1)) },
      { name: 'Regional ASEAN / Supply Chain', value: Number(regionalSea.toFixed(1)) },
      { name: 'Siklus Teknologi Global', value: Number(globalTech.toFixed(1)) },
    ].filter((x) => x.value > 0);
  }, [activePortfolio]);

  const groups: Array<{ key: GlobalMacroQuote['category']; title: string }> = [
    { key: 'GLOBAL_INDEX', title: 'Indeks Ekuitas Global' },
    { key: 'FX', title: 'Kurs Valas Utama (FX)' },
    { key: 'COMMODITY', title: 'Komoditas & Energi' },
    { key: 'CRYPTO', title: 'Aset Kripto Global' },
  ];

  const fetchedTimeLabel = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }) + ' WIB'
    : '—';

  return (
    <Panel testId="global-macro-panel">
      <SectionHeader
        title="Pasar Global, Valas, Kurva SBN/UST & Korelasi Makro"
        meta={['Yahoo Finance Delayed', `Update ${fetchedTimeLabel}`]}
        actions={
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full w-full lg:w-auto">
            <div className="min-w-0 max-w-full flex-1 sm:flex-initial">
              <SegmentedControl
                value={tab}
                onChange={setTab}
                ariaLabel="Tab makro global"
                options={[
                  { value: 'quotes', label: 'Quote Lintas Aset' },
                  { value: 'regime', label: 'Regime & Transmisi' },
                  { value: 'yields', label: 'Yield Curve & Taylor' },
                  { value: 'correlations', label: 'Korelasi & Eksposur' },
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => loadQuotes(true)}
              disabled={refreshing}
              className="wt-btn-secondary shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Memuat...' : 'Segarkan'}</span>
            </button>
          </div>
        }
      />

      {tab === 'quotes' && (
        loading && quotes.length === 0 ? (
          <TableSkeleton rows={3} cols={4} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2E7F0] dark:divide-[#232A3B]">
            {groups.map((grp) => {
              const rows = quotes.filter((q) => q.category === grp.key);
              return (
                <div key={grp.key} className="p-3 sm:p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    <Globe className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                    <span>{grp.title}</span>
                  </div>
                  <div className="divide-y divide-[#E2E7F0]/70 dark:divide-[#232A3B]/70">
                    {rows.map((q) => (
                      <div
                        key={q.symbol}
                        className="py-1.5 flex items-center justify-between gap-2 text-[11px] sm:text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {q.label}
                          </div>
                          <div className="font-mono text-[10px] text-[#475569] dark:text-[#8C95AA]">
                            {q.symbol} · {q.unit}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          {q.status === 'OK' && q.price !== null ? (
                            <>
                              <div className="font-mono tabular-nums font-semibold">
                                {q.price.toLocaleString('id-ID', {
                                  minimumFractionDigits: q.unit === 'USD' && q.category === 'FX' ? 4 : 2,
                                  maximumFractionDigits: q.unit === 'USD' && q.category === 'FX' ? 4 : 2,
                                })}
                              </div>
                              <div
                                className={`font-mono tabular-nums text-[10px] ${
                                  (q.changePct ?? 0) >= 0
                                    ? 'text-[#065F46] dark:text-[#1FD195]'
                                    : 'text-[#B91C1C] dark:text-[#F05A66]'
                                }`}
                              >
                                {formatPct(q.changePct)}
                              </div>
                            </>
                          ) : (
                            <div className="font-mono text-[10px] text-[#475569] dark:text-[#8C95AA]">
                              Tidak tersedia
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'yields' && (
        <div className="p-3 sm:p-4 space-y-4 text-xs">
          <div className="p-2.5 rounded border border-[#D97706]/40 bg-[#D97706]/8 flex items-start gap-2 text-[11px] text-[#0F172A] dark:text-[#F1F5F9]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#92400E] dark:text-[#E5A93B] shrink-0 mt-0.5" />
            <span>
              <strong>REFERENCE_BENCHMARK (Dapat Diubah):</strong> Angka kurva SBN &amp; UST adalah benchmark referensi yang dapat Anda ubah langsung di bawah (bukan feed lelang obligasi live).
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-3">
              <EChartBox option={yieldCurveOption} height={240} testId="macro-yield-curve-chart" />
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {sbnPoints.map((pt, idx) => (
                  <div key={pt.label}>
                    <label htmlFor={`sbn-pt-${idx}`} className="block text-[10px] font-mono text-[#475569] dark:text-[#8C95AA] mb-0.5">
                      {pt.label} (%)
                    </label>
                    <input
                      id={`sbn-pt-${idx}`}
                      type="number"
                      step="0.05"
                      value={pt.yieldPct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSbnPoints((prev) => prev.map((x, i) => (i === idx ? { ...x, yieldPct: val } : x)));
                      }}
                      className="wt-input !h-7 w-full font-mono text-[11px]"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-1.5">
                <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Sinyal Siklus Makro: {macroSignal.cyclePhase}
                </div>
                <div className="text-[11px] font-mono text-[#475569] dark:text-[#8C95AA]">
                  SBN 10Y–2Y: {macroSignal.sbn10y2yBps} bps · ID–US 10Y: {macroSignal.idUs10ySpreadBps} bps
                </div>
                <div className="text-[11px] font-mono text-[#475569] dark:text-[#8C95AA]">
                  Nelson-Siegel β₀={nsFit.beta0} · β₁={nsFit.beta1} · β₂={nsFit.beta2}
                </div>
                <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-snug">{macroSignal.summary}</p>
              </div>

              <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] space-y-2">
                <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Taylor Rule Policy Rate (BI Rate)</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="tr-bi" className="block text-[10px] text-[#475569] dark:text-[#8C95AA]">BI Rate (%)</label>
                    <input id="tr-bi" type="number" step="0.25" value={biRatePct} onChange={(e) => setBiRatePct(Number(e.target.value))} className="wt-input !h-7 w-full font-mono" />
                  </div>
                  <div>
                    <label htmlFor="tr-inf" className="block text-[10px] text-[#475569] dark:text-[#8C95AA]">Inflasi IHK (%)</label>
                    <input id="tr-inf" type="number" step="0.1" value={inflationPct} onChange={(e) => setInflationPct(Number(e.target.value))} className="wt-input !h-7 w-full font-mono" />
                  </div>
                  <div>
                    <label htmlFor="tr-tgt" className="block text-[10px] text-[#475569] dark:text-[#8C95AA]">Target BI (%)</label>
                    <input id="tr-tgt" type="number" step="0.1" value={targetInflationPct} onChange={(e) => setTargetInflationPct(Number(e.target.value))} className="wt-input !h-7 w-full font-mono" />
                  </div>
                  <div>
                    <label htmlFor="tr-gap" className="block text-[10px] text-[#475569] dark:text-[#8C95AA]">Output Gap (%)</label>
                    <input id="tr-gap" type="number" step="0.1" value={outputGapPct} onChange={(e) => setOutputGapPct(Number(e.target.value))} className="wt-input !h-7 w-full font-mono" />
                  </div>
                </div>
                <div className="pt-1 border-t border-[#E2E7F0] dark:border-[#232A3B] flex items-center justify-between">
                  <span className="text-[11px] text-[#475569] dark:text-[#8C95AA]">Taylor Rate: <strong className="font-mono text-[var(--wt-blue)]">{taylor.impliedTaylorRatePct}%</strong></span>
                  <span className="font-mono text-[10.5px] font-semibold">{taylor.stanceLabel}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'correlations' && (
        <div className="p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Korelasi Empiris Lintas Aset Global vs IHSG (6 Bulan Terakhir)
            </div>
            {corrLoading ? (
              <TableSkeleton rows={5} cols={3} />
            ) : (
              <div className="overflow-x-auto rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="wt-table-head">
                      <th className="text-left px-3 py-2 font-medium">Aset Global</th>
                      <th className="text-right px-3 py-2 font-medium">Observasi</th>
                      <th className="text-right px-3 py-2 font-medium">Korelasi vs IHSG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correlations.map((c) => (
                      <tr key={c.symbol} className="wt-table-row">
                        <td className="px-3 py-2">
                          <div className="font-medium">{c.label}</div>
                          <div className="font-mono text-[10px] text-[#475569] dark:text-[#8C95AA]">{c.symbol}</div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{c.observations || '—'}</td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                            c.corrVsIhsg === null
                              ? 'text-[#475569] dark:text-[#8C95AA]'
                              : c.corrVsIhsg >= 0.25
                                ? 'text-[#065F46] dark:text-[#1FD195]'
                                : c.corrVsIhsg <= -0.25
                                  ? 'text-[#B91C1C] dark:text-[#F05A66]'
                                  : ''
                          }`}
                        >
                          {c.status === 'OK' && c.corrVsIhsg !== null ? c.corrVsIhsg.toFixed(3) : 'UNAVAILABLE'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Estimasi Eksposur Geografis &amp; Valuta Portofolio Aktif
            </div>
            {portfolioExposure.length === 0 ? (
              <div className="p-4 rounded border border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA]">
                Belum ada kepemilikan saham aktif pada portofolio saat ini untuk memetakan eksposur pendapatan FX &amp; domestik.
              </div>
            ) : (
              <div className="space-y-2.5 p-3 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                {portfolioExposure.map((ex) => (
                  <div key={ex.name} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">{ex.name}</span>
                      <span className="font-mono tabular-nums font-semibold">{ex.value.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E2E7F0] dark:bg-[#1B2030] overflow-hidden">
                      <div className="h-full bg-[#4DB1FF]" style={{ width: `${Math.min(100, ex.value)}%` }} />
                    </div>
                  </div>
                ))}
                <p className="text-[10.5px] text-[#475569] dark:text-[#8C95AA] pt-1">
                  Proksi heuristik berdasarkan struktur sektor IDX-IC emiten aktif (komoditas/energi berkorelasi tinggi dengan pendapatan ekspor USD).
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {tab === 'regime' && (
        <div className="p-3 sm:p-4 space-y-4 text-xs">
          {/* Economic Regime Summary + Provenance Signals */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 p-3.5 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-heading text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Regime Ekonomi Terklasifikasi: {regimeIntelligence.regimeLabel}
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--wt-blue)]">
                  {regimeIntelligence.regimeCode} · {regimeIntelligence.confidenceLabel}
                </span>
              </div>
              <p className="text-[#334155] dark:text-[#CBD5E1] leading-relaxed">{regimeIntelligence.summary}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {regimeIntelligence.supportingSignals.map((sig) => (
                  <div key={sig.indicator} className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-white dark:bg-[#111520]">
                    <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA] truncate">{sig.indicator}</div>
                    <div className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                      {sig.valueLabel}
                    </div>
                    <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{sig.signal}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] space-y-2">
              <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Kontrak Data Makro (PIT Provenance)</div>
              <div className="divide-y divide-[#E2E7F0]/70 dark:divide-[#232A3B]/70">
                {regimeIntelligence.macroDataPoints.map((pt) => (
                  <div key={pt.indicator_id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{pt.label}</div>
                      <div className="font-mono text-[10px] text-[#475569] dark:text-[#8C95AA]">
                        Obs: {pt.observation_date} · {pt.source_id}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold shrink-0">
                      {pt.value !== null ? `${pt.value.toLocaleString('id-ID')} ${pt.unit}` : '—'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Macro Scenario Shocks */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Simulasi Skenario &amp; Shock Makroekonomi (Terhubung ke Lab Valuasi)
              </div>
              <Link to="/valuation" className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline">
                Uji Dampak Skenario di Lab Valuasi →
              </Link>
            </div>
            <div className="overflow-x-auto rounded border border-[#E2E7F0] dark:border-[#232A3B]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2 font-medium">Skenario Makro</th>
                    <th className="text-right px-3 py-2 font-medium">Δ BI Rate</th>
                    <th className="text-right px-3 py-2 font-medium">Δ USD/IDR</th>
                    <th className="text-right px-3 py-2 font-medium">Δ WACC</th>
                    <th className="text-right px-3 py-2 font-medium">Δ Growth</th>
                    <th className="text-left px-3 py-2 font-medium">Sektor Diuntungkan vs Tertekan</th>
                  </tr>
                </thead>
                <tbody>
                  {regimeIntelligence.scenarios.map((sc) => (
                    <tr key={sc.id} className="wt-table-row">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{sc.name}</div>
                        <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">{sc.triggerSummary}</div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {sc.biRateDeltaBps >= 0 ? '+' : ''}{sc.biRateDeltaBps} bps
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {sc.usdIdrChangePct >= 0 ? '+' : ''}{sc.usdIdrChangePct}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        {sc.waccDeltaPct >= 0 ? '+' : ''}{sc.waccDeltaPct}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        {sc.growthDeltaPct >= 0 ? '+' : ''}{sc.growthDeltaPct}%
                      </td>
                      <td className="px-3 py-2 text-[11px]">
                        <span className="text-[#065F46] dark:text-[#1FD195] font-medium">
                          +{sc.favoredSectors.join(', ')}
                        </span>
                        <span className="mx-1.5 text-[#475569] dark:text-[#8C95AA]">·</span>
                        <span className="text-[#B91C1C] dark:text-[#F05A66]">
                          -{sc.vulnerableSectors.join(', ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 11 IDX-IC Sector Transmission Matrix */}
          <div className="space-y-2">
            <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Matriks Transmisi Makro ke 11 Sektor IDX-IC
            </div>
            <div className="overflow-x-auto rounded border border-[#E2E7F0] dark:border-[#232A3B]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2 font-medium">Sektor IDX-IC</th>
                    <th className="text-left px-3 py-2 font-medium">Sens. Suku Bunga</th>
                    <th className="text-left px-3 py-2 font-medium">Sens. USD/IDR</th>
                    <th className="text-left px-3 py-2 font-medium">Sens. Komoditas</th>
                    <th className="text-left px-3 py-2 font-medium">Dampak Regime</th>
                    <th className="text-left px-3 py-2 font-medium">Mekanisme Transmisi</th>
                  </tr>
                </thead>
                <tbody>
                  {regimeIntelligence.sectorTransmissionMatrix.map((row) => (
                    <tr key={row.sectorName} className="wt-table-row">
                      <td className="px-3 py-2 font-semibold">{row.sectorName}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{row.rateSensitivity}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{row.fxUsdIdrSensitivity}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{row.commoditySensitivity}</td>
                      <td
                        className={`px-3 py-2 font-mono text-[11px] font-semibold ${
                          row.regimeImpact === 'DIUNTUNGKAN'
                            ? 'text-[#065F46] dark:text-[#1FD195]'
                            : row.regimeImpact === 'TERTEKAN'
                              ? 'text-[#B91C1C] dark:text-[#F05A66]'
                              : 'text-[#475569] dark:text-[#8C95AA]'
                        }`}
                      >
                        {row.regimeImpact}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[#475569] dark:text-[#8C95AA]">{row.rationale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
