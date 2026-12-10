import React, { useMemo, useState } from 'react';
import {
  EChartBox,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { ResearchWorkspacePayload, UnifiedValuationAssumptions } from './types.ts';

// 11. Financial Forecasting (Integrated 3-Statement Driver Model)
export function ForecastingView({ payload }: { payload: ResearchWorkspacePayload }) {
  const ts = payload.valuation.threeStatementSummary;
  const a = payload.valuation.assumptionsUsed;

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={5}
        items={[
          { label: 'Growth 5Y Asumsi', value: `${a.revenueGrowth5yPct.toFixed(1)}%` },
          { label: 'EBIT Margin Target', value: `${a.ebitMarginPct.toFixed(1)}%` },
          { label: 'Terminal Growth', value: `${a.terminalGrowthPct.toFixed(1)}%` },
          { label: 'Effective WACC', value: `${payload.valuation.capmWacc.effectiveWaccPct.toFixed(2)}%` },
          { label: 'Implied 3-Stmt Price', value: ts.impliedIntrinsicPrice !== null ? formatIDR(ts.impliedIntrinsicPrice) : '—', tone: 'positive' },
        ]}
      />
      <Panel>
        <SectionHeader
          title="11. Proyeksi Keuangan Terintegrasi 5 Tahun (3-Statement Model)"
          meta={['Reusing Wealth Management buildIntegratedThreeStatementModel', 'Nilai dalam IDR']}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                <th className="py-2 px-3 text-left">Tahun Proyeksi</th>
                <th className="py-2 px-3 text-right">Pendapatan</th>
                <th className="py-2 px-3 text-right">EBIT</th>
                <th className="py-2 px-3 text-right">Laba Bersih</th>
                <th className="py-2 px-3 text-right">Free Cash Flow</th>
                <th className="py-2 px-3 text-right">Total Aset</th>
                <th className="py-2 px-3 text-right">Total Ekuitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wt-border)] font-mono tabular-nums">
              {ts.forecastYears.map((fy) => (
                <tr key={fy.year} className="hover:bg-[var(--wt-elevated)]/60">
                  <td className="py-2.5 px-3 font-semibold">{fy.year}E</td>
                  <td className="py-2.5 px-3 text-right">{formatCompactIDR(fy.revenue)}</td>
                  <td className="py-2.5 px-3 text-right">{formatCompactIDR(fy.ebit)}</td>
                  <td className="py-2.5 px-3 text-right">{formatCompactIDR(fy.netIncome)}</td>
                  <td className="py-2.5 px-3 text-right font-semibold">{formatCompactIDR(fy.freeCashFlow)}</td>
                  <td className="py-2.5 px-3 text-right">{formatCompactIDR(fy.totalAssets)}</td>
                  <td className="py-2.5 px-3 text-right">{formatCompactIDR(fy.totalEquity)}</td>
                </tr>
              ))}
              {ts.forecastYears.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-[var(--wt-muted)]">Data historis laporan keuangan belum cukup untuk proyeksi 3-statement.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// 12. Valuation Modeling (Multi-Model Orchestrator + Football Field)
export function ValuationModelingView({
  payload,
  onRunValuation,
  running,
}: {
  payload: ResearchWorkspacePayload;
  onRunValuation: (assumptions: Partial<UnifiedValuationAssumptions>) => Promise<void>;
  running: boolean;
}) {
  const val = payload.valuation;
  const [form, setForm] = useState<UnifiedValuationAssumptions>(val.assumptionsUsed);

  const footballOption = useMemo(() => {
    const valid = val.footballField.filter((f) => f.status === 'VALID' && f.midValue !== null);
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 150, right: 24, top: 24, bottom: 28 },
      xAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      yAxis: { type: 'category', data: valid.map((v) => v.modelName), axisLabel: { fontSize: 10 } },
      series: [
        {
          name: 'Low',
          type: 'scatter',
          data: valid.map((v) => v.lowValue),
          symbolSize: 8,
          itemStyle: { color: '#94A3B8' },
        },
        {
          name: 'Mid Fair Value',
          type: 'bar',
          barWidth: 12,
          data: valid.map((v) => v.midValue),
          itemStyle: { color: '#2563EB', borderRadius: [0, 4, 4, 0] },
        },
        {
          name: 'High',
          type: 'scatter',
          data: valid.map((v) => v.highValue),
          symbolSize: 8,
          itemStyle: { color: '#16A34A' },
        },
      ],
    };
  }, [val.footballField]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onRunValuation(form);
  };

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={6}
        items={[
          { label: 'Harga Pasar', value: formatIDR(val.currentPrice) },
          { label: 'Composite Fair Value', value: val.weightedCompositeFairValue ? formatIDR(val.weightedCompositeFairValue) : '—', tone: 'positive' },
          { label: 'Upside Komposit', value: val.weightedUpsidePct !== null ? formatPct(val.weightedUpsidePct) : '—', tone: (val.weightedUpsidePct ?? 0) >= 0 ? 'positive' : 'negative' },
          { label: 'Implied Rating', value: val.impliedRating, tone: val.impliedRating.includes('BUY') ? 'positive' : 'neutral' },
          { label: 'CAPM WACC', value: `${val.capmWacc.effectiveWaccPct}%`, subValue: `Ke ${val.capmWacc.costOfEquityPct}%` },
          { label: 'Reverse DCF Implied Growth', value: val.reverseDcf.impliedGrowth5yPct !== null ? `${val.reverseDcf.impliedGrowth5yPct}%` : '—', subValue: val.reverseDcf.assessment },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel className="xl:col-span-8">
          <SectionHeader
            title="12. Valuation Football Field & Reconciled Multi-Model Matrix"
            meta={[`Unit: ${val.provenance.unit}`, `Engines: ${val.provenance.engineModules.join(', ')}`]}
          />
          <div className="p-3">
            <EChartBox
              option={footballOption}
              height={250}
              empty={val.footballField.filter((f) => f.status === 'VALID').length === 0}
              emptyMessage="Data keuangan tidak mencukupi untuk menghitung rentang valuasi."
            />
          </div>
          <div className="overflow-x-auto border-t border-[var(--wt-border)]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                  <th className="py-2 px-3 text-left">Model Valuasi</th>
                  <th className="py-2 px-3 text-left">Status</th>
                  <th className="py-2 px-3 text-right">Low</th>
                  <th className="py-2 px-3 text-right">Mid</th>
                  <th className="py-2 px-3 text-right">High</th>
                  <th className="py-2 px-3 text-right">Upside Mid</th>
                  <th className="py-2 px-3 text-right">Bobot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wt-border)] font-mono tabular-nums">
                {val.footballField.map((ff) => (
                  <tr key={ff.modelKey}>
                    <td className="py-2 px-3 font-sans">
                      <div className="font-medium text-[var(--wt-text)]">{ff.modelName}</div>
                      <div className="text-[10.5px] text-[var(--wt-muted)]">{ff.formulaSummary}</div>
                    </td>
                    <td className="py-2 px-3">
                      <StatusTextBadge label={ff.status} tone={ff.status === 'VALID' ? 'positive' : 'warning'} />
                    </td>
                    <td className="py-2 px-3 text-right">{ff.lowValue !== null ? formatIDR(ff.lowValue) : '—'}</td>
                    <td className="py-2 px-3 text-right font-semibold">{ff.midValue !== null ? formatIDR(ff.midValue) : '—'}</td>
                    <td className="py-2 px-3 text-right">{ff.highValue !== null ? formatIDR(ff.highValue) : '—'}</td>
                    <td className={`py-2 px-3 text-right ${(ff.upsideMidPct ?? 0) >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                      {ff.upsideMidPct !== null ? formatPct(ff.upsideMidPct) : ff.reasonIfUnavailable ?? '—'}
                    </td>
                    <td className="py-2 px-3 text-right">{ff.weightInCompositePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <SectionHeader title="Parameter & Asumsi Model (Reproducible)" meta={[`${payload.valuationRunsHistory.length} run tersimpan`]} />
          <form onSubmit={handleSubmit} className="p-4 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="val-g5" className="block text-[11px] text-[var(--wt-muted)] mb-1">Growth 5Y (%)</label>
                <input id="val-g5" type="number" step="0.5" value={form.revenueGrowth5yPct} onChange={(e) => setForm((p) => ({ ...p, revenueGrowth5yPct: Number(e.target.value) }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-ebit" className="block text-[11px] text-[var(--wt-muted)] mb-1">EBIT Margin (%)</label>
                <input id="val-ebit" type="number" step="0.5" value={form.ebitMarginPct} onChange={(e) => setForm((p) => ({ ...p, ebitMarginPct: Number(e.target.value) }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-tg" className="block text-[11px] text-[var(--wt-muted)] mb-1">Terminal Growth (%)</label>
                <input id="val-tg" type="number" step="0.25" value={form.terminalGrowthPct} onChange={(e) => setForm((p) => ({ ...p, terminalGrowthPct: Number(e.target.value) }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-wacc" className="block text-[11px] text-[var(--wt-muted)] mb-1">Override WACC (%)</label>
                <input id="val-wacc" type="number" step="0.25" placeholder="CAPM Auto" value={form.waccOverridePct ?? ''} onChange={(e) => setForm((p) => ({ ...p, waccOverridePct: e.target.value ? Number(e.target.value) : null }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-rf" className="block text-[11px] text-[var(--wt-muted)] mb-1">Risk-Free Rate (%)</label>
                <input id="val-rf" type="number" step="0.1" value={form.riskFreeRatePct} onChange={(e) => setForm((p) => ({ ...p, riskFreeRatePct: Number(e.target.value) }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-beta" className="block text-[11px] text-[var(--wt-muted)] mb-1">Beta</label>
                <input id="val-beta" type="number" step="0.05" value={form.beta} onChange={(e) => setForm((p) => ({ ...p, beta: Number(e.target.value) }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-ddmg" className="block text-[11px] text-[var(--wt-muted)] mb-1">Div Growth (%)</label>
                <input id="val-ddmg" type="number" step="0.5" value={form.dividendGrowthPct} onChange={(e) => setForm((p) => ({ ...p, dividendGrowthPct: Number(e.target.value) }))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="val-pe" className="block text-[11px] text-[var(--wt-muted)] mb-1">Target PER (x)</label>
                <input id="val-pe" type="number" step="0.5" placeholder="Peer Median" value={form.targetPeMultiple ?? ''} onChange={(e) => setForm((p) => ({ ...p, targetPeMultiple: e.target.value ? Number(e.target.value) : null }))} className="wt-input w-full font-mono" />
              </div>
            </div>
            <button type="submit" disabled={running} className="w-full py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {running ? 'Menghitung & Menyimpan...' : 'Jalankan & Rekam Valuation Run'}
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

// 13. Scenario & Sensitivity Analysis
export function ScenariosSensitivityView({ payload }: { payload: ResearchWorkspacePayload }) {
  const grid = payload.valuation.sensitivityGrid;
  const price = payload.valuation.currentPrice;

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="13. Matriks Sensitivitas 2D (WACC vs Terminal Growth)"
          meta={[`Harga Pasar Saat Ini: ${formatIDR(price)}`, 'Sel hijau menandakan margin of safety positif']}
        />
        <div className="overflow-x-auto p-3">
          <table className="w-full text-xs font-mono tabular-nums border-collapse">
            <thead>
              <tr>
                <th className="p-2 border border-[var(--wt-border)] text-left text-[var(--wt-muted)]">WACC \ TG</th>
                {grid.terminalGrowthValuesPct.map((tg) => (
                  <th key={tg} className="p-2 border border-[var(--wt-border)] text-right">TG {tg.toFixed(1)}%</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.matrix.map((row, rIdx) => (
                <tr key={grid.waccValuesPct[rIdx]}>
                  <td className="p-2 border border-[var(--wt-border)] font-semibold">WACC {grid.waccValuesPct[rIdx].toFixed(2)}%</td>
                  {row.map((cell) => {
                    const pos = (cell.upsidePct ?? 0) >= 0;
                    return (
                      <td
                        key={`${cell.waccPct}-${cell.tgPct}`}
                        className={`p-2 border border-[var(--wt-border)] text-right ${
                          pos ? 'bg-[#16A34A]/10 text-[#166534] dark:text-[#22C55E]' : 'bg-[#EF4444]/10 text-[#B91C1C] dark:text-[#F87171]'
                        }`}
                      >
                        <div>{cell.fairValue !== null ? formatIDR(cell.fairValue) : '—'}</div>
                        <div className="text-[10px] opacity-80">{cell.upsidePct !== null ? formatPct(cell.upsidePct) : '—'}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <SectionHeader title={`Skenario Makro Terkait (${payload.macroRegime.regimeLabel})`} meta={[payload.macroRegime.narrative]} />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                <th className="py-2 px-3 text-left">Skenario</th>
                <th className="py-2 px-3 text-right">Dampak Multiple Ekuitas</th>
                <th className="py-2 px-3 text-right">Pergeseran WACC</th>
                <th className="py-2 px-3 text-left">Deskripsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wt-border)]">
              {payload.macroRegime.scenarios.map((sc) => (
                <tr key={sc.id}>
                  <td className="py-2 px-3 font-medium">{sc.label}</td>
                  <td className={`py-2 px-3 text-right font-mono tabular-nums ${sc.equityMultipleImpactPct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                    {formatPct(sc.equityMultipleImpactPct)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{sc.waccShiftBps > 0 ? `+${sc.waccShiftBps}` : sc.waccShiftBps} bps</td>
                  <td className="py-2 px-3 text-[var(--wt-muted)]">{sc.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
