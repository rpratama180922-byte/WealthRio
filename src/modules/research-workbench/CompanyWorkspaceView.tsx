import React, { useMemo } from 'react';
import {
  EChartBox,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { ResearchSubmoduleKey, ResearchWorkspacePayload } from './types.ts';

// 02. Company Research Workspace (Unified Command Center per §5.19)
export function CompanyWorkspaceView({
  payload,
  onNavigateSubmodule,
  onRunWorkflow,
  runningWorkflow,
}: {
  payload: ResearchWorkspacePayload;
  onNavigateSubmodule: (sub: ResearchSubmoduleKey) => void;
  onRunWorkflow: () => void;
  runningWorkflow: boolean;
}) {
  const h = payload.companyHeader;
  const val = payload.valuation;
  const sc = payload.scorecard;

  const priceOption = useMemo(() => {
    const pts = payload.priceSeries.slice(-90);
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 56, right: 16, top: 20, bottom: 28 },
      xAxis: { type: 'category', data: pts.map((p) => p.date), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', scale: true, axisLabel: { fontSize: 10 } },
      series: [
        {
          name: 'Adjusted Close',
          type: 'line',
          data: pts.map((p) => p.close),
          smooth: false,
          showSymbol: false,
          lineStyle: { width: 2, color: '#2563EB' },
          areaStyle: { color: 'rgba(37,99,235,0.12)' },
        },
      ],
    };
  }, [payload.priceSeries]);

  const segmentOption = useMemo(() => {
    const segs = payload.segments.slice(0, 6);
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 16, top: 20, bottom: 32 },
      xAxis: { type: 'category', data: segs.map((s) => s.segmentName), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', max: 100 },
      series: [
        {
          name: 'Share %',
          type: 'bar',
          data: segs.map((s) => s.revenueSharePct),
          itemStyle: { color: '#0EA5E9', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [payload.segments]);

  const verifiedEvidenceCount = payload.evidence.filter((e) => e.verificationStatus === 'VERIFIED').length;
  const unverifiedEvidenceCount = payload.evidence.length - verifiedEvidenceCount;
  const allWarnings = [...sc.missingDataWarnings, ...val.provenance.warnings, ...payload.segmentSummary.warnings];
  const latestSteps = payload.snapshots[0]?.workflowStepsJson ?? [];

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={6}
        items={[
          { label: 'Harga Terakhir', value: formatIDR(h.lastPrice), subValue: formatPct(h.changePct), tone: h.changePct >= 0 ? 'positive' : 'negative' },
          { label: 'Nilai Wajar Komposit', value: val.weightedCompositeFairValue ? formatIDR(val.weightedCompositeFairValue) : '—', subValue: val.weightedUpsidePct !== null ? `Upside ${formatPct(val.weightedUpsidePct)}` : '—', tone: (val.weightedUpsidePct ?? 0) >= 0 ? 'positive' : 'negative' },
          { label: 'Skor Fundamental', value: `${sc.totalScore}/100`, subValue: `${sc.ratingLabel} (${sc.measuredWeightPct}% terukur)`, tone: sc.totalScore >= 70 ? 'positive' : 'neutral' },
          { label: 'Rating & Conviction', value: h.rating, subValue: `Conviction: ${h.conviction}`, tone: h.rating.includes('BUY') ? 'positive' : 'neutral' },
          { label: 'Market Cap', value: h.marketCapIdr ? formatCompactIDR(h.marketCapIdr) : '—', subValue: `${h.sectorName}` },
          { label: 'Kualitas & Versi', value: `${h.dataQualityStatus}`, subValue: `v${payload.workspace.activeVersion} · LK ${h.lastFinancialUpdate}` },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Main Column */}
        <div className="xl:col-span-8 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel>
              <SectionHeader
                title="Tren Harga Governed Adjusted (90 Hari)"
                meta={[payload.governedMetadata.ohlcv.sourceId, h.dataFreshnessStatus]}
              />
              <div className="p-3">
                <EChartBox option={priceOption} height={220} empty={payload.priceSeries.length === 0} emptyMessage="Belum ada bar harga governed." />
              </div>
            </Panel>
            <Panel>
              <SectionHeader
                title="Struktur Segmen Pendapatan"
                meta={[`${payload.segmentSummary.totalSegments} segmen`, `HHI ${payload.segmentSummary.herfindahlConcentrationIndex ?? '—'}`]}
                actions={
                  <button type="button" onClick={() => onNavigateSubmodule('segments')} className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0">
                    Kelola Segmen
                  </button>
                }
              />
              <div className="p-3">
                <EChartBox option={segmentOption} height={220} empty={payload.segments.length === 0} emptyMessage="Belum ada segmen pendapatan tercatat." />
              </div>
            </Panel>
          </div>

          <Panel>
            <SectionHeader
              title="Ringkasan Profitabilitas, Neraca & Arus Kas Historis"
              meta={[`${payload.ratiosHistory.length} tahun fiskal`]}
              actions={
                <button type="button" onClick={() => onNavigateSubmodule('financials')} className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0">
                  Buka Analyzer Lengkap
                </button>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                    <th className="py-2 px-3 text-left">FY</th>
                    <th className="py-2 px-3 text-right">PER</th>
                    <th className="py-2 px-3 text-right">PBV</th>
                    <th className="py-2 px-3 text-right">ROE %</th>
                    <th className="py-2 px-3 text-right">Op. Margin %</th>
                    <th className="py-2 px-3 text-right">Net Margin %</th>
                    <th className="py-2 px-3 text-right">DER</th>
                    <th className="py-2 px-3 text-right">FCF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--wt-border)] font-mono tabular-nums">
                  {payload.ratiosHistory.slice(-5).map((r) => (
                    <tr key={r.fiscalYear}>
                      <td className="py-2 px-3 font-semibold">{r.fiscalYear}</td>
                      <td className="py-2 px-3 text-right">{r.per !== null ? `${r.per.toFixed(1)}x` : '—'}</td>
                      <td className="py-2 px-3 text-right">{r.pbv !== null ? `${r.pbv.toFixed(2)}x` : '—'}</td>
                      <td className="py-2 px-3 text-right">{r.roePct !== null ? `${r.roePct.toFixed(1)}%` : '—'}</td>
                      <td className="py-2 px-3 text-right">{r.operatingMarginPct != null ? `${r.operatingMarginPct.toFixed(1)}%` : '—'}</td>
                      <td className="py-2 px-3 text-right">{r.netMarginPct != null ? `${r.netMarginPct.toFixed(1)}%` : '—'}</td>
                      <td className="py-2 px-3 text-right">{r.der !== null ? `${r.der.toFixed(2)}x` : '—'}</td>
                      <td className="py-2 px-3 text-right">{r.freeCashFlow != null ? formatCompactIDR(r.freeCashFlow) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel>
            <SectionHeader
              title="Ringkasan Valuasi Multi-Model (Football Field) & Tesis Inti"
              meta={[`WACC ${val.capmWacc.effectiveWaccPct}%`, `Terminal Growth ${val.assumptionsUsed.terminalGrowthPct}%`]}
              actions={
                <button type="button" onClick={() => onNavigateSubmodule('valuation')} className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0">
                  Ubah Asumsi Model
                </button>
              }
            />
            <div className="p-4 space-y-3 text-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                      <th className="py-1.5 px-2 text-left">Model</th>
                      <th className="py-1.5 px-2 text-right">Low</th>
                      <th className="py-1.5 px-2 text-right">Mid</th>
                      <th className="py-1.5 px-2 text-right">High</th>
                      <th className="py-1.5 px-2 text-right">Upside Mid</th>
                      <th className="py-1.5 px-2 text-right">Bobot</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--wt-border)] font-mono tabular-nums">
                    {val.footballField.slice(0, 6).map((ff) => (
                      <tr key={ff.modelKey}>
                        <td className="py-1.5 px-2 font-sans font-medium">{ff.modelName}</td>
                        <td className="py-1.5 px-2 text-right">{ff.lowValue !== null ? formatIDR(ff.lowValue) : '—'}</td>
                        <td className="py-1.5 px-2 text-right font-semibold">{ff.midValue !== null ? formatIDR(ff.midValue) : '—'}</td>
                        <td className="py-1.5 px-2 text-right">{ff.highValue !== null ? formatIDR(ff.highValue) : '—'}</td>
                        <td className={`py-1.5 px-2 text-right ${(ff.upsideMidPct ?? 0) >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                          {ff.upsideMidPct !== null ? formatPct(ff.upsideMidPct) : ff.reasonIfUnavailable ?? '—'}
                        </td>
                        <td className="py-1.5 px-2 text-right">{ff.weightInCompositePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pt-3 border-t border-[var(--wt-border)]">
                <div className="font-semibold text-[var(--wt-text)]">{payload.thesis?.title ?? `Tesis ${h.symbol}`}</div>
                <p className="text-[var(--wt-muted)] mt-1 leading-relaxed">
                  {payload.thesis?.entryRationale ?? payload.businessModel.narrativeSummary}
                </p>
              </div>
            </div>
          </Panel>
        </div>

        {/* Side Panel */}
        <div className="xl:col-span-4 space-y-4">
          <Panel emphasis={allWarnings.length > 0 ? 'warning' : 'positive'}>
            <SectionHeader title="Integritas Bukti & Peringatan Data" meta={[`${verifiedEvidenceCount} verified · ${unverifiedEvidenceCount} pending`]} />
            <div className="p-3 space-y-2 text-xs">
              {allWarnings.length === 0 ? (
                <div className="text-[#166534] dark:text-[#22C55E]">Semua dimensi keuangan utama terukur tanpa celah data kritis.</div>
              ) : (
                <ul className="space-y-1.5 text-[#92400E] dark:text-[#F59E0B] list-disc pl-4">
                  {allWarnings.slice(0, 5).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {unverifiedEvidenceCount > 0 && (
                <div className="pt-2 border-t border-[var(--wt-border)] flex items-center justify-between">
                  <span className="text-[var(--wt-muted)]">{unverifiedEvidenceCount} item bukti perlu verifikasi</span>
                  <button type="button" onClick={() => onNavigateSubmodule('evidence')} className="text-[var(--wt-blue)] hover:underline font-medium">
                    Verifikasi
                  </button>
                </div>
              )}
            </div>
          </Panel>

          <Panel>
            <SectionHeader
              title="Verdict Debat Bull/Bear Adjudicator"
              meta={[payload.latestDebate?.adjudicatorVerdictJson.verdictLabel ?? 'Belum Ada']}
              actions={
                <button type="button" onClick={() => onNavigateSubmodule('debate')} className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0">
                  Buka Debat
                </button>
              }
            />
            <div className="p-3 space-y-2 text-xs">
              {payload.latestDebate ? (
                <>
                  <div className="flex items-center justify-between">
                    <StatusTextBadge label={payload.latestDebate.adjudicatorVerdictJson.verdictLabel} tone="info" />
                    <span className="font-mono tabular-nums text-[var(--wt-muted)]">
                      Cakupan Bukti {payload.latestDebate.adjudicatorVerdictJson.evidenceCoveragePct}%
                    </span>
                  </div>
                  <p className="text-[var(--wt-muted)] leading-relaxed">{payload.latestDebate.adjudicatorVerdictJson.summary}</p>
                  {payload.latestDebate.unsupportedClaimsJson.length > 0 && (
                    <div className="text-[11px] text-[#92400E] dark:text-[#F59E0B]">
                      {payload.latestDebate.unsupportedClaimsJson.length} klaim belum bertumpu bukti terverifikasi.
                    </div>
                  )}
                </>
              ) : (
                <div className="text-[var(--wt-muted)]">Jalankan pipeline riset untuk memicu sesi debat otomatis.</div>
              )}
            </div>
          </Panel>

          <Panel>
            <SectionHeader
              title="Katalis & Risiko Utama"
              meta={[`${payload.catalysts.length} katalis · ${payload.risks.length} risiko`]}
              actions={
                <button type="button" onClick={() => onNavigateSubmodule('catalysts-risks')} className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0">
                  Kelola
                </button>
              }
            />
            <div className="divide-y divide-[var(--wt-border)] text-xs">
              {payload.catalysts.slice(0, 2).map((c) => (
                <div key={c.id} className="p-3">
                  <div className="font-medium text-[var(--wt-text)]">Katalis: {c.title}</div>
                  <div className="text-[11px] text-[var(--wt-muted)] mt-0.5 font-mono">
                    {c.expectedWindow} · {c.direction} ({c.probabilityPct}%)
                  </div>
                </div>
              ))}
              {payload.risks.slice(0, 2).map((r) => (
                <div key={r.id} className="p-3">
                  <div className="font-medium text-[var(--wt-text)]">Risiko: {r.riskTitle}</div>
                  <div className="text-[11px] text-[var(--wt-muted)] mt-0.5 font-mono">
                    Prob {r.probability} · Impact {r.impact}
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <SectionHeader
              title="Alur Pipeline 12 Langkah"
              meta={[payload.snapshots[0]?.snapshotCode ?? 'Live']}
              actions={
                <button
                  type="button"
                  disabled={runningWorkflow}
                  onClick={onRunWorkflow}
                  className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {runningWorkflow ? 'Running...' : 'Re-Run All'}
                </button>
              }
            />
            <div className="p-3 space-y-1.5 text-[11px]">
              {latestSteps.slice(0, 6).map((st) => (
                <div key={st.step} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="truncate text-[var(--wt-text)]">
                    <span className="font-mono text-[var(--wt-muted)] mr-1">{String(st.step).padStart(2, '0')}.</span>
                    {st.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#166534] dark:text-[#22C55E] shrink-0">{st.status}</span>
                </div>
              ))}
              <div className="pt-2 border-t border-[var(--wt-border)] flex flex-wrap gap-2">
                <button type="button" onClick={() => onNavigateSubmodule('versions')} className="px-3 py-1.5 rounded bg-[var(--wt-blue-fill)] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0">
                  Versi & Kirim ke Decision Hub
                </button>
                <button type="button" onClick={() => onNavigateSubmodule('report')} className="px-3 py-1.5 rounded border border-[var(--wt-border)] text-xs font-medium hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">
                  Generate Report
                </button>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
