import React, { useState, useEffect, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Activity, Calculator } from 'lucide-react';
import { useTerminal, type StockSummary } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';
import {
  Panel,
  SectionHeader,
  MetricStrip,
  EChartBox,
  TableSkeleton,
} from '../ui/TerminalPrimitives.tsx';
import { formatCompactIDR } from '../../lib/finance.ts';
import type {
  EarningsQualityAndWorkingCapitalResult,
  EventStudyResult,
} from '../../lib/sharedContracts.ts';

export function EarningsQualityAndEventStudyPanel({
  stocks,
  symbol,
  onSelectSymbol,
  initialEventDate,
}: {
  stocks: StockSummary[];
  symbol: string;
  onSelectSymbol: (sym: string) => void;
  initialEventDate?: string;
}) {
  const { overview, notify } = useTerminal();
  const [eqData, setEqData] = useState<EarningsQualityAndWorkingCapitalResult | null>(null);
  const [eqLoading, setEqLoading] = useState(true);
  const [eqError, setEqError] = useState<string | null>(null);

  const defaultEventDate = useMemo(() => {
    if (initialEventDate && /^\d{4}-\d{2}-\d{2}$/.test(initialEventDate)) return initialEventDate;
    const latest = overview?.freshness.latestDate;
    if (!latest) return '2026-09-15';
    const d = new Date(latest);
    d.setUTCDate(d.getUTCDate() - 25);
    return d.toISOString().slice(0, 10);
  }, [initialEventDate, overview?.freshness.latestDate]);

  const [eventDate, setEventDate] = useState(defaultEventDate);
  const [windowDays, setWindowDays] = useState<'3_5' | '5_10' | '10_20'>('5_10');
  const [eventRes, setEventRes] = useState<EventStudyResult | null>(null);
  const [evLoading, setEvLoading] = useState(false);

  useEffect(() => {
    setEventDate(defaultEventDate);
  }, [defaultEventDate]);

  useEffect(() => {
    let cancelled = false;
    setEqLoading(true);
    setEqError(null);
    fetchJson<EarningsQualityAndWorkingCapitalResult>(
      `/api/v1/intelligence/earnings-quality/${encodeURIComponent(symbol)}`
    )
      .then((res) => {
        if (!cancelled) setEqData(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) setEqError(err instanceof Error ? err.message : 'Gagal memuat analisis kualitas laba.');
      })
      .finally(() => {
        if (!cancelled) setEqLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const runEventStudy = async (targetDate = eventDate, targetWin = windowDays) => {
    const [preStr, postStr] = targetWin.split('_');
    setEvLoading(true);
    try {
      const res = await fetchJson<EventStudyResult>('/api/v1/intelligence/event-study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          eventDate: targetDate,
          benchmarkSymbol: '^JKSE',
          preDays: Number(preStr) || 5,
          postDays: Number(postStr) || 10,
          estimationWindowDays: 60,
        }),
      });
      setEventRes(res);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Event study gagal dijalankan.');
    } finally {
      setEvLoading(false);
    }
  };

  useEffect(() => {
    void runEventStudy(defaultEventDate, '5_10');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  const eventChartOption = useMemo(() => {
    if (!eventRes || eventRes.series.length === 0) return {};
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['AR Harian (%)', 'CAR Kumulatif (%)'], bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 28, left: 48, right: 48, bottom: 42 },
      xAxis: {
        type: 'category',
        data: eventRes.series.map((p) => `t${p.relDay >= 0 ? `+${p.relDay}` : p.relDay}`),
        axisLabel: { fontSize: 10 },
      },
      yAxis: [
        { type: 'value', name: 'AR %', axisLabel: { fontSize: 10, formatter: '{value}%' } },
        { type: 'value', name: 'CAR %', axisLabel: { fontSize: 10, formatter: '{value}%' } },
      ],
      series: [
        {
          name: 'AR Harian (%)',
          type: 'bar',
          data: eventRes.series.map((p) => ({
            value: p.abnormalReturnPct,
            itemStyle: { color: p.abnormalReturnPct >= 0 ? '#1FD195' : '#F05A66' },
          })),
        },
        {
          name: 'CAR Kumulatif (%)',
          type: 'line',
          yAxisIndex: 1,
          smooth: false,
          symbolSize: 6,
          lineStyle: { width: 2.5, color: '#0070F2' },
          itemStyle: { color: '#0070F2' },
          data: eventRes.series.map((p) => p.carPct),
        },
      ],
    };
  }, [eventRes]);

  return (
    <div className="space-y-4" data-testid="earnings-quality-event-study-panel">
      {/* Control Header */}
      <Panel>
        <SectionHeader
          title={`Forensik Kualitas Laba (Module 02) & Event Study AR/CAR (Module 09) — ${symbol}`}
          meta={[
            eqData ? `Sektor: ${eqData.sectorName}` : 'Memuat...',
            eqData?.fiscalYearCurrent ? `Periode: FY${eqData.fiscalYearCurrent}` : 'Periode Dasar',
            `Benchmark: ^JKSE`,
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="eq-sym" className="sr-only">
                Pilih emiten BEI
              </label>
              <select
                id="eq-sym"
                aria-label="Pilih emiten BEI forensik laba"
                value={symbol}
                onChange={(e) => onSelectSymbol(e.target.value)}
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
      </Panel>

      {eqLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : eqError ? (
        <Panel className="p-4 text-xs text-[#B91C1C] dark:text-[#F05A66]">{eqError}</Panel>
      ) : eqData ? (
        <>
          <MetricStrip
            columns={5}
            items={[
              {
                label: 'Beneish M-Score',
                value:
                  eqData.beneishMScore.status === 'NOT_APPLICABLE_BANK'
                    ? 'N/A (Bank)'
                    : eqData.beneishMScore.score !== null
                      ? eqData.beneishMScore.score.toFixed(2)
                      : 'Terbatas',
                subValue: eqData.beneishMScore.verdict,
                tone:
                  eqData.beneishMScore.verdict === 'WASPADA (ELEVATED)'
                    ? 'negative'
                    : eqData.beneishMScore.verdict === 'AMAN (LOW_RISK)'
                      ? 'positive'
                      : 'neutral',
              },
              {
                label: 'Sloan Accrual Ratio',
                value:
                  eqData.sloanAccrual.accrualRatioPct !== null
                    ? `${eqData.sloanAccrual.accrualRatioPct.toFixed(2)}%`
                    : 'Terbatas',
                subValue: eqData.sloanAccrual.verdict.replace(/_/g, ' '),
                tone:
                  eqData.sloanAccrual.verdict === 'KUALITAS_KAS_TINGGI'
                    ? 'positive'
                    : eqData.sloanAccrual.verdict === 'AKRUAL_AGRESIF'
                      ? 'negative'
                      : 'neutral',
              },
              {
                label: 'Konversi Kas (CFO / NI)',
                value:
                  eqData.sloanAccrual.cashConversionRatio !== null
                    ? `${eqData.sloanAccrual.cashConversionRatio.toFixed(2)}x`
                    : '—',
                subValue: 'Target sehat >= 1.0x',
                tone: (eqData.sloanAccrual.cashConversionRatio ?? 0) >= 1 ? 'positive' : 'warning',
              },
              {
                label: '5-Factor DuPont ROE',
                value:
                  eqData.dupont5Factor.computedRoePct !== null
                    ? `${eqData.dupont5Factor.computedRoePct.toFixed(2)}%`
                    : 'Terbatas',
                subValue:
                  eqData.dupont5Factor.ebitMarginPct !== null
                    ? `EBIT Margin ${eqData.dupont5Factor.ebitMarginPct}% · Lev ${eqData.dupont5Factor.equityMultiplier}x`
                    : 'Butuh EBT/EBIT',
              },
              {
                label: 'Cash Conversion Cycle',
                value:
                  eqData.workingCapital.status === 'NOT_APPLICABLE_BANK'
                    ? 'N/A (Bank)'
                    : eqData.workingCapital.cccDays !== null
                      ? `${eqData.workingCapital.cccDays.toFixed(1)} hari`
                      : 'Parsial',
                subValue:
                  eqData.workingCapital.workingCapitalIdr !== null
                    ? `Modal Kerja: ${formatCompactIDR(eqData.workingCapital.workingCapitalIdr)}`
                    : eqData.workingCapital.status,
              },
            ]}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Beneish M-Score & Sloan Explanation */}
            <Panel className="lg:col-span-2">
              <SectionHeader
                title="Dekomposisi Beneish 8-Variabel & Kualitas Akrual"
                meta={[`Versi: ${eqData.dataProvenance.methodologyVersion}`, `Sumber: ${eqData.dataProvenance.sourceProvider}`]}
              />
              <div className="p-3 sm:p-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F8FAFC] dark:bg-[#0D111A] space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {eqData.beneishMScore.verdict === 'WASPADA (ELEVATED)' ? (
                        <AlertTriangle className="w-4 h-4 text-[#B91C1C] dark:text-[#F05A66]" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-[#065F46] dark:text-[#1FD195]" />
                      )}
                      <span>Kesimpulan Beneish M-Score</span>
                    </div>
                    <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                      {eqData.beneishMScore.explanation}
                    </p>
                  </div>

                  <div className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F8FAFC] dark:bg-[#0D111A] space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      <Calculator className="w-4 h-4 text-[var(--wt-blue)]" />
                      <span>Kualitas Kas &amp; Akrual Sloan</span>
                    </div>
                    <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                      {eqData.sloanAccrual.explanation}
                    </p>
                  </div>
                </div>

                {eqData.beneishMScore.components.length > 0 && (
                  <div className="overflow-x-auto rounded-md border border-[#E2E7F0] dark:border-[#232A3B]">
                    <table className="w-full text-[11px] sm:text-xs">
                      <thead>
                        <tr className="wt-table-head">
                          <th className="text-left px-3 py-2 font-medium">Variabel</th>
                          <th className="text-right px-2.5 py-2 font-medium">Nilai</th>
                          <th className="text-right px-2.5 py-2 font-medium">Bobot</th>
                          <th className="text-right px-2.5 py-2 font-medium">Kontribusi</th>
                          <th className="text-left px-2.5 py-2 font-medium">Ambang</th>
                          <th className="text-left px-3 py-2 font-medium">Catatan Data</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eqData.beneishMScore.components.map((c) => (
                          <tr key={c.code} className="wt-table-row">
                            <td className="px-3 py-2">
                              <span className="font-mono font-semibold text-[var(--wt-blue)]">{c.code}</span>
                              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">{c.label}</div>
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {c.value !== null ? c.value.toFixed(3) : '—'}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">{c.weight.toFixed(3)}</td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold">
                              {c.contribution !== null ? c.contribution.toFixed(3) : '—'}
                            </td>
                            <td className="px-2.5 py-2 font-mono text-[10px]">{c.redFlagThreshold}</td>
                            <td
                              className={`px-3 py-2 text-[10px] ${
                                c.flagged
                                  ? 'text-[#B91C1C] dark:text-[#F05A66] font-semibold'
                                  : 'text-[#475569] dark:text-[#8C95AA]'
                              }`}
                            >
                              {c.flagged ? `RED FLAG · ${c.dataNote}` : c.dataNote}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Panel>

            {/* 5-Factor DuPont & Working Capital CCC */}
            <Panel>
              <SectionHeader title="5-Factor DuPont &amp; Modal Kerja" />
              <div className="p-3 sm:p-4 space-y-3 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Dekomposisi DuPont 5-Faktor</div>
                  <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                    {eqData.dupont5Factor.explanation}
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Tax Burden</div>
                      <div className="font-semibold tabular-nums">{eqData.dupont5Factor.taxBurden?.toFixed(3) ?? '—'}</div>
                    </div>
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Interest Burden</div>
                      <div className="font-semibold tabular-nums">{eqData.dupont5Factor.interestBurden?.toFixed(3) ?? '—'}</div>
                    </div>
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">EBIT Margin</div>
                      <div className="font-semibold tabular-nums">
                        {eqData.dupont5Factor.ebitMarginPct !== null ? `${eqData.dupont5Factor.ebitMarginPct}%` : '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Asset Turnover</div>
                      <div className="font-semibold tabular-nums">
                        {eqData.dupont5Factor.assetTurnover !== null ? `${eqData.dupont5Factor.assetTurnover}x` : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B] space-y-1.5">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Siklus Kas Modal Kerja (CCC)</div>
                  <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                    {eqData.workingCapital.explanation}
                  </p>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">DSO</div>
                      <div className="font-semibold tabular-nums">{eqData.workingCapital.dsoDays ?? '—'}h</div>
                    </div>
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">DIO</div>
                      <div className="font-semibold tabular-nums">{eqData.workingCapital.dioDays ?? '—'}h</div>
                    </div>
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                      <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">DPO</div>
                      <div className="font-semibold tabular-nums">{eqData.workingCapital.dpoDays ?? '—'}h</div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B] text-[10px] text-[#475569] dark:text-[#8C95AA] space-y-1">
                  <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Batasan &amp; Kepatuhan Audit:</strong>
                  {eqData.dataProvenance.limitations.map((lim, idx) => (
                    <div key={idx}>• {lim}</div>
                  ))}
                </div>
              </div>
            </Panel>
          </div>
        </>
      ) : null}

      {/* Section 2: Event Study Abnormal Return (AR & CAR) */}
      <Panel>
        <SectionHeader
          title={`Event Study Market Model (AR & CAR OLS vs ^JKSE) — ${symbol}`}
          meta={
            eventRes
              ? [
                  eventRes.eventDateResolved ? `Tgl Efektif: ${eventRes.eventDateResolved}` : 'Pilih tanggal',
                  eventRes.betaVsBenchmark !== null ? `Beta: ${eventRes.betaVsBenchmark}` : 'Beta: —',
                  eventRes.tStatCar !== null ? `t-Stat CAR: ${eventRes.tStatCar}` : 't-Stat: —',
                ]
              : ['Siap dijalankan']
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="ev-date" className="sr-only">
                Tanggal peristiwa
              </label>
              <input
                id="ev-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="wt-input font-mono text-xs"
              />
              <label htmlFor="ev-window" className="sr-only">
                Jendela hari peristiwa
              </label>
              <select
                id="ev-window"
                value={windowDays}
                onChange={(e) => setWindowDays(e.target.value as typeof windowDays)}
                className="wt-select"
              >
                <option value="3_5">Window [-3, +5] hari</option>
                <option value="5_10">Window [-5, +10] hari</option>
                <option value="10_20">Window [-10, +20] hari</option>
              </select>
              <button
                type="button"
                onClick={() => runEventStudy(eventDate, windowDays)}
                disabled={evLoading}
                className="wt-btn-primary"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{evLoading ? 'Menghitung...' : 'Hitung CAR'}</span>
              </button>
            </div>
          }
        />

        <div className="p-3 sm:p-4 space-y-3 text-xs">
          {eventRes && eventRes.status === 'VALID' ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                  <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Cumulative Abnormal Return</div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums ${
                      (eventRes.totalCarPct ?? 0) >= 0
                        ? 'text-[#065F46] dark:text-[#1FD195]'
                        : 'text-[#B91C1C] dark:text-[#F05A66]'
                    }`}
                  >
                    {(eventRes.totalCarPct ?? 0) >= 0 ? '+' : ''}
                    {eventRes.totalCarPct?.toFixed(2)}%
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                  <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Beta OLS Pra-Peristiwa</div>
                  <div className="font-mono text-base font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                    {eventRes.betaVsBenchmark?.toFixed(3)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                  <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Statistik t (CAR)</div>
                  <div className="font-mono text-base font-bold tabular-nums text-[var(--wt-blue)]">
                    {eventRes.tStatCar?.toFixed(2)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                  <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">Signifikansi 95%</div>
                  <div
                    className={`font-mono text-sm font-bold ${
                      eventRes.statisticallySignificant5Pct
                        ? 'text-[#065F46] dark:text-[#1FD195]'
                        : 'text-[#475569] dark:text-[#8C95AA]'
                    }`}
                  >
                    {eventRes.statisticallySignificant5Pct ? 'SIGNIFIKAN (|t| >= 1.96)' : 'TIDAK SIGNIFIKAN'}
                  </div>
                </div>
              </div>

              <EChartBox option={eventChartOption} height={260} testId="event-study-car-chart" />

              <div className="text-[11px] text-[#475569] dark:text-[#8C95AA] space-y-1">
                <p className="text-[#0F172A] dark:text-[#F1F5F9] font-medium">{eventRes.interpretation}</p>
                <p>{eventRes.methodologyNote}</p>
              </div>
            </>
          ) : (
            <div className="text-[#475569] dark:text-[#8C95AA]">
              {eventRes?.interpretation ?? 'Pilih tanggal peristiwa pada rentang data historis harga untuk menghitung AR dan CAR.'}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
