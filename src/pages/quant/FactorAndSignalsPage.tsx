import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Radio, RefreshCw, Info, AlertTriangle } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import {
  EChartBox,
  EmptyState,
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import type {
  FactorId,
  FactorResearchResult,
  QuantSignalDirection,
  QuantSignalMonitorSummary,
} from '../../lib/phase2Quantitative.ts';

export function FactorAndSignalsPage() {
  const { notify } = useTerminal();
  const [activeTab, setActiveTab] = useState<'FACTOR' | 'SIGNALS'>('FACTOR');

  // Factor Research state
  const [factorId, setFactorId] = useState<FactorId>('VALUE');
  const [horizonDays, setHorizonDays] = useState<number>(21);
  const [lookbackDays, setLookbackDays] = useState<number>(60);
  const [universe, setUniverse] = useState<'ALL_IDX' | 'LQ45' | 'IDX30' | 'IDX80'>('ALL_IDX');
  const [factorData, setFactorData] = useState<FactorResearchResult | null>(null);
  const [factorLoading, setFactorLoading] = useState(false);

  // Signal Monitor state
  const [signalUniverse, setSignalUniverse] = useState<'ALL_IDX' | 'LQ45' | 'IDX30'>('ALL_IDX');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | QuantSignalDirection>('ALL');
  const [signalSummary, setSignalSummary] = useState<QuantSignalMonitorSummary | null>(null);
  const [signalLoading, setSignalLoading] = useState(false);

  const loadFactorResearch = useCallback(async () => {
    setFactorLoading(true);
    try {
      const res = await fetchJson<FactorResearchResult>('/api/v1/phase2/factor-research', {
        method: 'POST',
        body: JSON.stringify({ factorId, horizonDays, lookbackDays, universe }),
      });
      setFactorData(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan Factor Research Engine.');
    } finally {
      setFactorLoading(false);
    }
  }, [factorId, horizonDays, lookbackDays, universe, notify]);

  const loadSignals = useCallback(async () => {
    setSignalLoading(true);
    try {
      const res = await fetchJson<QuantSignalMonitorSummary>(
        `/api/v1/phase2/signals?universe=${encodeURIComponent(signalUniverse)}`
      );
      setSignalSummary(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Quantitative Signal Monitor.');
    } finally {
      setSignalLoading(false);
    }
  }, [signalUniverse, notify]);

  useEffect(() => {
    void loadFactorResearch();
  }, [loadFactorResearch]);

  useEffect(() => {
    void loadSignals();
  }, [loadSignals]);

  const quintileChartOption = useMemo<EChartsCoreOption>(() => {
    if (!factorData || factorData.quintiles.length === 0) return {};
    return {
      grid: { top: 28, right: 20, bottom: 32, left: 54 },
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: factorData.quintiles.map((q) => q.quintile),
      },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (v: number) => `${v}%` },
      },
      series: [
        {
          name: `Avg Forward Return (${factorData.horizonDays}D)`,
          type: 'bar',
          data: factorData.quintiles.map((q) => q.avgForwardReturnPct),
          itemStyle: {
            color: (params: { value: number }) => (params.value >= 0 ? '#16A34A' : '#EF4444'),
          },
          label: {
            show: true,
            position: 'top',
            formatter: '{c}%',
            fontSize: 10,
          },
        },
      ],
    };
  }, [factorData]);

  const icChartOption = useMemo<EChartsCoreOption>(() => {
    if (!factorData || factorData.icHistory.length === 0) return {};
    return {
      grid: { top: 28, right: 20, bottom: 32, left: 54 },
      tooltip: { trigger: 'axis' },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      xAxis: {
        type: 'category',
        data: factorData.icHistory.map((h) => h.evalDate),
      },
      yAxis: {
        type: 'value',
      },
      series: [
        {
          name: 'Spearman Rank IC',
          type: 'bar',
          data: factorData.icHistory.map((h) => h.rankIC),
          itemStyle: {
            color: (p: { value: number }) => (p.value >= 0 ? '#3B82F6' : '#F59E0B'),
          },
        },
      ],
    };
  }, [factorData]);

  const filteredSignals = useMemo(() => {
    const list = signalSummary?.signals ?? [];
    if (directionFilter === 'ALL') return list;
    return list.filter((s) => s.direction === directionFilter);
  }, [signalSummary, directionFilter]);

  return (
    <div className="space-y-3" data-testid="quant-factor-signals-page">
      <QuantLabChrome
        title="Factor Research & Quantitative Signal Monitor"
        subtitle="Riset faktor cross-sectional PIT (Q1–Q5 Quintiles, Spearman Rank IC, ICIR, Long-Short Spread) serta monitor sinyal kuantitatif berbasis aturan dengan kondisi invalidasi dan kedaluwarsa eksplisit."
        actions={
          <SegmentedControl
            value={activeTab}
            onChange={setActiveTab}
            ariaLabel="Pilih tampilan Factor Research atau Signal Monitor"
            options={[
              { value: 'FACTOR', label: 'Factor Research Lab' },
              { value: 'SIGNALS', label: 'Signal Monitor' },
            ]}
          />
        }
      />

      {activeTab === 'FACTOR' ? (
        <>
          <Panel className="p-3.5 space-y-3">
            <SectionHeader
              title="Konfigurasi Pengujian Faktor Cross-Sectional"
              meta={[
                factorData ? `${factorData.sampleSize} Emiten Sampel` : 'PostgreSQL OHLCV + PIT',
                factorData ? `As-Of ${factorData.asOfDate}` : 'BEI',
              ]}
              actions={
                <button
                  type="button"
                  onClick={() => void loadFactorResearch()}
                  disabled={factorLoading}
                  className="wt-btn-primary !h-8 !px-3 text-[11px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${factorLoading ? 'animate-spin' : ''}`} />
                  <span>{factorLoading ? 'Menghitung...' : 'Hitung Ulang Faktor'}</span>
                </button>
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label htmlFor="fr-factor" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                  Faktor Risiko / Alpha
                </label>
                <select
                  id="fr-factor"
                  value={factorId}
                  onChange={(e) => setFactorId(e.target.value as FactorId)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="VALUE">Value (Inverse PER & PBV)</option>
                  <option value="QUALITY">Quality (ROE + Net Margin − DER)</option>
                  <option value="MOMENTUM">Price Momentum (Trailing Return)</option>
                  <option value="LOW_VOLATILITY">Low Volatility (Inverse Ann. Vol)</option>
                  <option value="DIVIDEND_YIELD">Dividend Yield</option>
                  <option value="MULTI_FACTOR_COMPOSITE">Multi-Factor Composite</option>
                </select>
              </div>
              <div>
                <label htmlFor="fr-horizon" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                  Horizon Forward Return
                </label>
                <select
                  id="fr-horizon"
                  value={horizonDays}
                  onChange={(e) => setHorizonDays(Number(e.target.value))}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value={5}>5 Hari Bursa (1 Minggu)</option>
                  <option value={21}>21 Hari Bursa (1 Bulan)</option>
                  <option value={63}>63 Hari Bursa (1 Kuartal)</option>
                </select>
              </div>
              <div>
                <label htmlFor="fr-lookback" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                  Jendela Lookback Faktor
                </label>
                <select
                  id="fr-lookback"
                  value={lookbackDays}
                  onChange={(e) => setLookbackDays(Number(e.target.value))}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value={20}>20 Hari Bursa</option>
                  <option value={60}>60 Hari Bursa</option>
                  <option value={120}>120 Hari Bursa</option>
                </select>
              </div>
              <div>
                <label htmlFor="fr-universe" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                  Universe Saham BEI
                </label>
                <select
                  id="fr-universe"
                  value={universe}
                  onChange={(e) => setUniverse(e.target.value as typeof universe)}
                  className="wt-select w-full !h-8 text-[11px]"
                >
                  <option value="ALL_IDX">Seluruh Emiten Database</option>
                  <option value="LQ45">LQ45</option>
                  <option value="IDX30">IDX30</option>
                  <option value="IDX80">IDX80</option>
                </select>
              </div>
            </div>
          </Panel>

          {!factorData ? (
            <Panel className="p-8">
              <EmptyState
                title={factorLoading ? 'Memuat Riset Faktor Cross-Sectional...' : 'Belum Ada Data Faktor'}
                description="Pilih faktor dan horizon forward return untuk menghitung Rank IC dan sebaran kuantil Q1–Q5."
              />
            </Panel>
          ) : (
            <>
              <MetricStrip
                columns={6}
                items={[
                  {
                    label: 'Mean Rank IC',
                    value: factorData.meanRankIC.toFixed(4),
                    tone: factorData.meanRankIC > 0.03 ? 'positive' : factorData.meanRankIC < -0.02 ? 'negative' : 'neutral',
                    subValue: `Std ${factorData.icStdDev.toFixed(3)}`,
                  },
                  {
                    label: 'ICIR (Konsistensi)',
                    value: factorData.icir.toFixed(2),
                    tone: factorData.icir >= 0.4 ? 'positive' : 'neutral',
                    subValue: `Hit Rate ${factorData.hitRatePct.toFixed(0)}%`,
                  },
                  {
                    label: 'Spread Q5 − Q1',
                    value: `${factorData.longShortSpreadPct >= 0 ? '+' : ''}${factorData.longShortSpreadPct.toFixed(2)}%`,
                    tone: factorData.longShortSpreadPct > 0 ? 'positive' : 'negative',
                    subValue: `Horizon ${factorData.horizonDays}D`,
                  },
                  {
                    label: 'Monotonicity',
                    value: factorData.monotonicityScore.toFixed(2),
                    tone: factorData.monotonicityScore >= 0.6 ? 'positive' : 'neutral',
                    subValue: 'Korelasi peringkat Q1→Q5',
                  },
                  {
                    label: 'Factor Turnover',
                    value: `${factorData.factorTurnoverPct.toFixed(1)}%`,
                    subValue: 'Rotasi penghuni Q5',
                  },
                  {
                    label: 'Ukuran Sampel',
                    value: `${factorData.sampleSize} Emiten`,
                    subValue: `Tanggal ${factorData.asOfDate}`,
                  },
                ]}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Panel className="p-3.5 space-y-2">
                  <SectionHeader
                    title="Rata-rata Forward Return per Kuantil (Q1 Terendah → Q5 Tertinggi)"
                    meta={[factorData.factorLabel]}
                  />
                  <EChartBox option={quintileChartOption} height={260} />
                </Panel>
                <Panel className="p-3.5 space-y-2">
                  <SectionHeader
                    title="Spearman Rank Information Coefficient (IC) Historis"
                    meta={[`${factorData.icHistory.length} Irisan Waktu`]}
                  />
                  <EChartBox option={icChartOption} height={260} empty={factorData.icHistory.length === 0} />
                </Panel>
              </div>

              <Panel className="p-3.5 space-y-2">
                <SectionHeader
                  title="Peringkat Lintas Saham (Z-Score & Forward Return Terukur)"
                  meta={[`${factorData.rankedStocks.length} Emiten`]}
                />
                <FinancialTable
                  rows={factorData.rankedStocks}
                  rowKey={(r) => r.symbol}
                  maxHeightClass="max-h-[340px]"
                  columns={[
                    { key: 'rank', label: '#', render: (r) => <span className="font-mono font-semibold">{r.rank}</span>, sortValue: (r) => r.rank },
                    {
                      key: 'symbol',
                      label: 'Emiten',
                      render: (r) => (
                        <Link to={`/stocks/${r.symbol}`} className="font-mono font-semibold text-[var(--wt-blue)] hover:underline">
                          {r.symbol}
                        </Link>
                      ),
                    },
                    { key: 'sector', label: 'Sektor', render: (r) => <span className="text-[11px]">{r.sectorName}</span> },
                    { key: 'quintile', label: 'Kuantil', render: (r) => <StatusTextBadge label={`Q${r.quintile}`} tone={r.quintile === 5 ? 'positive' : r.quintile === 1 ? 'negative' : 'neutral'} />, sortValue: (r) => r.quintile },
                    { key: 'raw', label: 'Skor Mentah', align: 'right', render: (r) => <span className="font-mono tabular-nums">{r.rawFactorValue.toFixed(2)}</span>, sortValue: (r) => r.rawFactorValue },
                    { key: 'z', label: 'Z-Score', align: 'right', render: (r) => <strong className="font-mono tabular-nums">{r.zScore >= 0 ? `+${r.zScore.toFixed(2)}` : r.zScore.toFixed(2)}</strong>, sortValue: (r) => r.zScore },
                    {
                      key: 'fwd',
                      label: `Fwd Ret (${factorData.horizonDays}D)`,
                      align: 'right',
                      render: (r) => (
                        <span className={`font-mono tabular-nums ${(r.forwardReturnPct ?? 0) >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                          {r.forwardReturnPct !== null ? `${r.forwardReturnPct >= 0 ? '+' : ''}${r.forwardReturnPct.toFixed(2)}%` : '—'}
                        </span>
                      ),
                      sortValue: (r) => r.forwardReturnPct ?? -999,
                    },
                    {
                      key: 'vol',
                      label: 'Vol (Ann.)',
                      align: 'right',
                      render: (r) => <span className="font-mono tabular-nums">{r.annualizedVolPct !== null ? `${r.annualizedVolPct.toFixed(1)}%` : '—'}</span>,
                      sortValue: (r) => r.annualizedVolPct ?? 0,
                    },
                  ]}
                />
              </Panel>

              <Panel className="p-3 space-y-1.5 text-[11px] text-[var(--wt-muted)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--wt-text)]">
                  <Info className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                  <span>Metodologi & Batasan Statistik Faktor</span>
                </div>
                <p>{factorData.methodology}</p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {factorData.caveats.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </Panel>
            </>
          )}
        </>
      ) : (
        <>
          <Panel className="p-3.5 space-y-3">
            <SectionHeader
              title="Quantitative Signal Monitor (Berbasis Aturan & Anti-Lookahead)"
              meta={[
                signalSummary ? `Model ${signalSummary.modelVersion}` : 'Rule Engine',
                signalSummary ? `${signalSummary.universeCount} Emiten Dipindai` : 'BEI',
              ]}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter universe monitor sinyal"
                    value={signalUniverse}
                    onChange={(e) => setSignalUniverse(e.target.value as typeof signalUniverse)}
                    className="wt-select !h-8 text-[11px]"
                  >
                    <option value="ALL_IDX">Seluruh Emiten Database</option>
                    <option value="LQ45">LQ45</option>
                    <option value="IDX30">IDX30</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadSignals()}
                    disabled={signalLoading}
                    className="wt-btn-primary !h-8 !px-3 text-[11px]"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>{signalLoading ? 'Memindai...' : 'Pindai Ulang Sinyal'}</span>
                  </button>
                </div>
              }
            />

            {signalSummary && (
              <div className="p-2.5 rounded border border-[#E5A93B]/40 bg-[#E5A93B]/10 text-[11px] text-[#92400E] dark:text-[#F5D08A] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{signalSummary.disclaimer}</span>
              </div>
            )}
          </Panel>

          {signalSummary && (
            <>
              <MetricStrip
                columns={5}
                items={[
                  { label: 'Total Dipindai', value: `${signalSummary.universeCount} Emiten` },
                  { label: 'Sinyal LONG', value: `${signalSummary.longCount}`, tone: 'positive' },
                  { label: 'Sinyal WATCH', value: `${signalSummary.watchCount}`, tone: 'neutral' },
                  { label: 'Sinyal REDUCE', value: `${signalSummary.reduceCount}`, tone: 'warning' },
                  { label: 'Netral / FLAT', value: `${signalSummary.flatCount}` },
                ]}
              />

              <Panel className="p-3.5 space-y-2.5">
                <SectionHeader
                  title="Daftar Sinyal Aktif, Pemicu, Invalidasi & Kedaluwarsa"
                  actions={
                    <SegmentedControl
                      value={directionFilter}
                      onChange={setDirectionFilter}
                      ariaLabel="Filter arah sinyal kuantitatif"
                      options={[
                        { value: 'ALL', label: 'Semua' },
                        { value: 'LONG', label: 'LONG' },
                        { value: 'WATCH', label: 'WATCH' },
                        { value: 'REDUCE', label: 'REDUCE' },
                        { value: 'FLAT', label: 'FLAT' },
                      ]}
                    />
                  }
                />

                <FinancialTable
                  rows={filteredSignals}
                  rowKey={(r) => r.signalId}
                  maxHeightClass="max-h-[420px]"
                  columns={[
                    {
                      key: 'sym',
                      label: 'Emiten & ID',
                      render: (r) => (
                        <div>
                          <Link to={`/stocks/${r.symbol}`} className="font-mono font-semibold text-[var(--wt-blue)] hover:underline">
                            {r.symbol}
                          </Link>
                          <div className="text-[10px] font-mono text-[var(--wt-muted)]">{r.signalId}</div>
                        </div>
                      ),
                    },
                    {
                      key: 'dir',
                      label: 'Arah',
                      render: (r) => (
                        <StatusTextBadge
                          label={r.direction}
                          tone={r.direction === 'LONG' ? 'positive' : r.direction === 'REDUCE' ? 'negative' : r.direction === 'WATCH' ? 'warning' : 'neutral'}
                        />
                      ),
                      sortValue: (r) => r.direction,
                    },
                    {
                      key: 'str',
                      label: 'Kekuatan (0–100)',
                      align: 'right',
                      render: (r) => <strong className="font-mono tabular-nums">{r.strength}/100</strong>,
                      sortValue: (r) => r.strength,
                    },
                    {
                      key: 'trig',
                      label: 'Kondisi Pemicu',
                      render: (r) => <span className="text-[11px]">{r.triggerCondition}</span>,
                    },
                    {
                      key: 'inv',
                      label: 'Invalidasi & Kedaluwarsa',
                      render: (r) => (
                        <div className="text-[10.5px] space-y-0.5">
                          <div className="text-[#B91C1C] dark:text-[#F87171]">{r.invalidationCondition}</div>
                          <div className="text-[var(--wt-muted)]">{r.expirationRule}</div>
                        </div>
                      ),
                    },
                    {
                      key: 'basis',
                      label: 'Basis Data & Versi',
                      render: (r) => (
                        <div className="text-[10px] font-mono text-[var(--wt-muted)]">
                          <div>{r.dataBasis}</div>
                          <div>{r.modelVersion}</div>
                        </div>
                      ),
                    },
                  ]}
                />
              </Panel>
            </>
          )}
        </>
      )}
    </div>
  );
}
