import React, { useMemo, useState } from 'react';
import {
  MetricStrip,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR } from '../../lib/finance.ts';
import type { FundamentalDimensionWeight, ResearchWorkspacePayload } from './types.ts';

// 08. Financial Statement Analyzer
export function FinancialsView({ payload }: { payload: ResearchWorkspacePayload }) {
  const [stmtType, setStmtType] = useState<'INCOME' | 'BALANCE' | 'CASHFLOW'>('INCOME');

  const years = useMemo(() => {
    const yrs = Array.from(new Set(payload.statements.map((s) => s.fiscalYear))).sort((a, b) => a - b);
    return yrs.slice(-5);
  }, [payload.statements]);

  const rows = useMemo(() => {
    const filtered = payload.statements.filter((s) => s.statementType.toUpperCase().includes(stmtType));
    const lineMap = new Map<string, { lineCode: string; lineName: string; byYear: Record<number, number> }>();
    for (const s of filtered) {
      for (const it of s.items) {
        const entry = lineMap.get(it.lineCode) ?? { lineCode: it.lineCode, lineName: it.lineName, byYear: {} };
        entry.byYear[s.fiscalYear] = it.amount;
        lineMap.set(it.lineCode, entry);
      }
    }
    return Array.from(lineMap.values());
  }, [payload.statements, stmtType]);

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={4}
        items={[
          { label: 'Kelengkapan Laporan', value: `${payload.statementDiagnostics.completenessPct}%`, tone: payload.statementDiagnostics.completenessPct >= 80 ? 'positive' : 'warning' },
          { label: 'Validasi Akuntansi', value: `${payload.statementDiagnostics.validationChecks.filter((c) => c.status === 'VALID').length}/${payload.statementDiagnostics.validationChecks.length} Valid` },
          { label: 'Sumber PiT', value: payload.governedMetadata.financials?.sourceId ?? 'POSTGRES' },
          { label: 'Anomali Terdeteksi', value: String(payload.statementDiagnostics.anomalies.length), tone: payload.statementDiagnostics.anomalies.length > 0 ? 'warning' : 'positive' },
        ]}
      />
      <Panel>
        <SectionHeader
          title="08. Financial Statement Analyzer (Historis & Rekonsiliasi)"
          meta={['Point-in-Time Verified', 'Nilai dalam IDR']}
          actions={
            <SegmentedControl
              value={stmtType}
              ariaLabel="Pilih jenis laporan keuangan"
              onChange={(v) => setStmtType(v as typeof stmtType)}
              options={[
                { value: 'INCOME', label: 'Laba Rugi' },
                { value: 'BALANCE', label: 'Neraca' },
                { value: 'CASHFLOW', label: 'Arus Kas' },
              ]}
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                <th className="py-2 px-3 text-left">Kode Pos</th>
                <th className="py-2 px-3 text-left">Akun Laporan Keuangan</th>
                {years.map((y) => (
                  <th key={y} className="py-2 px-3 text-right font-mono">{y}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wt-border)]">
              {rows.map((r) => (
                <tr key={r.lineCode} className="hover:bg-[var(--wt-elevated)]/60">
                  <td className="py-2 px-3 font-mono text-[11px] text-[var(--wt-muted)]">{r.lineCode}</td>
                  <td className="py-2 px-3 font-medium">{r.lineName}</td>
                  {years.map((y) => (
                    <td key={y} className="py-2 px-3 text-right font-mono tabular-nums">
                      {r.byYear[y] !== undefined ? formatCompactIDR(r.byYear[y]) : '—'}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={2 + years.length} className="py-6 text-center text-[var(--wt-muted)]">Belum ada baris laporan untuk tipe {stmtType}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="p-3 border-t border-[var(--wt-border)] grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          {payload.statementDiagnostics.validationChecks.map((chk) => (
            <div key={chk.check} className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-[var(--wt-border)]">
              <div>
                <div className="font-medium">{chk.check}</div>
                <div className="text-[11px] text-[var(--wt-muted)]">{chk.detail}</div>
              </div>
              <StatusTextBadge label={chk.status} tone={chk.status === 'VALID' ? 'positive' : 'warning'} />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// 09. Earnings Quality & Accounting Red Flags
export function EarningsQualityView({ payload }: { payload: ResearchWorkspacePayload }) {
  const eq = payload.earningsQuality;
  const limitations = eq.dataProvenance?.limitations ?? [];
  return (
    <div className="space-y-4">
      <MetricStrip
        columns={5}
        items={[
          { label: 'Beneish M-Score', value: eq.beneishMScore.score !== null ? eq.beneishMScore.score.toFixed(2) : '—', subValue: eq.beneishMScore.verdict, tone: (eq.beneishMScore.score ?? -3) > -1.78 ? 'negative' : 'positive' },
          { label: 'Sloan Accrual', value: eq.sloanAccrual.accrualRatioPct !== null ? `${eq.sloanAccrual.accrualRatioPct.toFixed(2)}%` : '—', subValue: eq.sloanAccrual.verdict },
          { label: 'Cash Conversion Cycle', value: eq.workingCapital.cccDays !== null ? `${eq.workingCapital.cccDays.toFixed(1)} hr` : '—', subValue: `DSO ${eq.workingCapital.dsoDays?.toFixed(0) ?? '—'} · DPO ${eq.workingCapital.dpoDays?.toFixed(0) ?? '—'}` },
          { label: 'Piotroski F-Score', value: payload.scorecard.piotroskiFScore !== null ? `${payload.scorecard.piotroskiFScore}/9` : '—', tone: (payload.scorecard.piotroskiFScore ?? 0) >= 7 ? 'positive' : 'neutral' },
          { label: 'Altman Z-Score', value: payload.scorecard.altmanZScore !== null ? payload.scorecard.altmanZScore.toFixed(2) : '—', subValue: payload.scorecard.altmanZone },
        ]}
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="09. Diagnostik Beneish M-Score & Sloan Accrual" meta={[eq.beneishMScore.verdict]} />
          <div className="p-4 space-y-2 text-xs">
            <p className="text-[var(--wt-muted)]">
              {eq.beneishMScore.explanation}
            </p>
            {eq.beneishMScore.components.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-2 font-mono tabular-nums">
                {eq.beneishMScore.components.map((c) => (
                  <div key={c.code} className="flex justify-between px-2.5 py-1.5 rounded border border-[var(--wt-border)]">
                    <span className="text-[var(--wt-muted)]">{c.code}</span>
                    <span className="font-semibold">{c.value !== null ? c.value.toFixed(3) : '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
        <Panel emphasis={limitations.length > 0 ? 'warning' : 'positive'}>
          <SectionHeader title="DuPont 5-Factor & Catatan Kualitas Laba" meta={[eq.sloanAccrual.verdict]} />
          <div className="p-4 space-y-2 text-xs">
            <p className="text-[var(--wt-muted)]">{eq.sloanAccrual.explanation}</p>
            {limitations.length > 0 && (
              <ul className="space-y-1.5 list-disc pl-4 text-[#92400E] dark:text-[#F59E0B]">
                {limitations.map((flag, i) => (
                  <li key={i}>{flag}</li>
                ))}
              </ul>
            )}
            <div className="pt-3 border-t border-[var(--wt-border)] grid grid-cols-2 gap-2 font-mono tabular-nums">
              <div>EBIT Margin: {eq.dupont5Factor.ebitMarginPct?.toFixed(2) ?? '—'}%</div>
              <div>Asset Turnover: {eq.dupont5Factor.assetTurnover?.toFixed(2) ?? '—'}x</div>
              <div>Equity Multiplier: {eq.dupont5Factor.equityMultiplier?.toFixed(2) ?? '—'}x</div>
              <div>DuPont ROE: {eq.dupont5Factor.computedRoePct?.toFixed(2) ?? '—'}%</div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

// 10. Fundamental Quality Scoring (Configurable Weights + Transparent Inputs)
export function FundamentalScoreView({
  payload,
  onRecalculate,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onRecalculate: (weights: FundamentalDimensionWeight) => Promise<void>;
  saving: boolean;
}) {
  const sc = payload.scorecard;
  const [weights, setWeights] = useState<FundamentalDimensionWeight>(sc.weights);
  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onRecalculate(weights);
  };

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={5}
        items={[
          { label: 'Total Skor Kualitas', value: `${sc.totalScore}/100`, subValue: sc.ratingLabel, tone: sc.totalScore >= 70 ? 'positive' : 'neutral' },
          { label: 'Bobot Terukur', value: `${sc.measuredWeightPct}%`, tone: sc.measuredWeightPct < 100 ? 'warning' : 'positive' },
          { label: 'Piotroski F-Score', value: sc.piotroskiFScore !== null ? `${sc.piotroskiFScore}/9` : '—' },
          { label: 'Altman Z-Score', value: sc.altmanZScore !== null ? sc.altmanZScore.toFixed(2) : '—', subValue: sc.altmanZone },
          { label: 'Peringatan Data Hilang', value: String(sc.missingDataWarnings.length), tone: sc.missingDataWarnings.length > 0 ? 'warning' : 'positive' },
        ]}
      />
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel className="xl:col-span-8">
          <SectionHeader title="10. Rincian 8 Dimensi Fundamental Quality Scorecard" meta={['Tanpa angka fiktif · Menandai MISSING_DATA']} />
          <div className="divide-y divide-[var(--wt-border)] text-xs">
            {sc.dimensions.map((d) => (
              <div key={d.key} className="p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[var(--wt-text)]">{d.label}</div>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <StatusTextBadge
                      label={d.status}
                      tone={d.status === 'MEASURED' ? 'positive' : d.status === 'PARTIAL' ? 'warning' : 'negative'}
                    />
                    <span className="font-semibold">{d.rawScore !== null ? `${d.rawScore}/100` : 'N/A'}</span>
                    <span className="text-[var(--wt-muted)]">({d.weightPct}% bobot)</span>
                  </div>
                </div>
                <div className="text-[var(--wt-muted)]">{d.explanation}</div>
                {d.inputsUsed.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-[var(--wt-muted)]">
                    {d.inputsUsed.map((inp, idx) => (
                      <span key={idx}>
                        {inp.metric}: <strong className="text-[var(--wt-text)]">{inp.value}</strong>
                      </span>
                    ))}
                  </div>
                )}
                {d.missingFields.length > 0 && (
                  <div className="text-[11px] text-[#92400E] dark:text-[#F59E0B]">
                    Data hilang: {d.missingFields.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="xl:col-span-4">
          <SectionHeader title="Konfigurasi Bobot Analis" meta={[`Total: ${weightSum}%`]} />
          <form onSubmit={handleSubmit} className="p-4 space-y-2.5 text-xs">
            {sc.dimensions.map((d) => (
              <div key={d.key} className="flex items-center justify-between gap-3">
                <label htmlFor={`w-${d.key}`} className="text-[var(--wt-text)] truncate">{d.label}</label>
                <input
                  id={`w-${d.key}`}
                  type="number"
                  min={0}
                  max={100}
                  value={weights[d.key]}
                  onChange={(e) => setWeights((prev) => ({ ...prev, [d.key]: Number(e.target.value) }))}
                  className="wt-input !h-7 w-20 text-right font-mono tabular-nums"
                />
              </div>
            ))}
            <button type="submit" disabled={saving || weightSum <= 0} className="w-full mt-2 py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {saving ? 'Menghitung...' : 'Hitung Ulang & Simpan Skor'}
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
