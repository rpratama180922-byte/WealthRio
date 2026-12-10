import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { StockSummary } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';
import { formatCompactIDR } from '../../lib/finance.ts';
import { Panel, SectionHeader, MetricStrip, TableSkeleton } from '../ui/TerminalPrimitives.tsx';
import type {
  CompanyMoatAndStrategyResult,
  StatementDiagnosticsResult,
} from '../../lib/phase1Intelligence.ts';

interface ResearchContextResponse {
  symbol: string;
  asOfDate: string;
  company: {
    name: string;
    sectorName: string;
    board: string;
    isSyariah: boolean;
    sharesOutstanding: number | null;
    currentPrice: number | null;
    marketCapIdr: number | null;
    overview: string | null;
    businessSegments: Array<{ name: string; revenueSharePct: number }>;
    auditor: string | null;
  };
  diagnostics: StatementDiagnosticsResult;
  moatAndStrategy: CompanyMoatAndStrategyResult;
  macroContext: {
    regimeCode: string;
    regimeLabel: string;
    usdIdr: number | null;
    sbn10yBenchmarkPct: number;
    suggestedWaccBenchmarkPct: number;
  };
}

export function BusinessMoatAndDiagnosticsPanel({
  stocks,
  symbol,
  onSelectSymbol,
}: {
  stocks: StockSummary[];
  symbol: string;
  onSelectSymbol: (sym: string) => void;
}) {
  const [asOfDate, setAsOfDate] = useState<string>('');
  const [data, setData] = useState<ResearchContextResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = asOfDate ? `?asOfDate=${encodeURIComponent(asOfDate)}` : '';
    fetchJson<ResearchContextResponse>(`/api/v1/intelligence/research-context/${encodeURIComponent(symbol)}${qs}`)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Gagal memuat Research Context emiten.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, asOfDate]);

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="Kontrol Konteks Riset Terpadu & Filter Point-in-Time (PIT)"
          meta={
            data
              ? [
                  `Emiten: ${data.symbol}`,
                  `Sektor: ${data.company.sectorName}`,
                  `Regime Makro: ${data.macroContext.regimeLabel}`,
                ]
              : ['Memuat konteks...']
          }
          actions={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="moat-sym" className="font-medium text-[#475569] dark:text-[#8C95AA]">
                Emiten:
              </label>
              <select
                id="moat-sym"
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

              <label htmlFor="moat-asof" className="font-medium text-[#475569] dark:text-[#8C95AA] ml-1">
                As-Of PIT:
              </label>
              <input
                id="moat-asof"
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="wt-input !h-8 font-mono text-xs"
                title="Opsional: filter laporan keuangan hanya yang terbit <= tanggal ini"
              />
              {asOfDate && (
                <button type="button" onClick={() => setAsOfDate('')} className="wt-btn-secondary !h-8">
                  Reset Tanggal
                </button>
              )}
            </div>
          }
        />
      </Panel>

      {loading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : error || !data ? (
        <Panel>
          <div className="p-4 text-xs text-[#B91C1C] dark:text-[#F05A66]">
            {error || 'Data Research Context tidak tersedia.'}
          </div>
        </Panel>
      ) : (
        <>
          <MetricStrip
            columns={4}
            items={[
              {
                label: 'Skor Economic Moat',
                value: `${data.moatAndStrategy.totalMoatScore} / 100`,
                tone:
                  data.moatAndStrategy.moatRating === 'WIDE_MOAT'
                    ? 'positive'
                    : data.moatAndStrategy.moatRating === 'NARROW_MOAT'
                      ? 'warning'
                      : 'negative',
                subValue: `Klasifikasi: ${data.moatAndStrategy.moatRating.replace('_', ' ')}`,
              },
              {
                label: 'Status Kualitas & Rekonsiliasi Data',
                value: data.diagnostics.overallDataQuality,
                tone: data.diagnostics.overallDataQuality === 'VALID' ? 'positive' : 'warning',
                subValue: `Neraca Seimbang: ${data.diagnostics.reconciliation.balanced ? 'YA' : 'CEK SELISIH'}`,
              },
              {
                label: 'Interest Coverage & Net Debt/EBITDA',
                value: data.diagnostics.isFinancialSector
                  ? 'N/A (Bank)'
                  : `${data.diagnostics.solvencyAndLiquidity.interestCoverage ?? '—'}x / ${data.diagnostics.solvencyAndLiquidity.netDebtToEbitda ?? '—'}x`,
                subValue: `Risiko Solvabilitas: ${data.diagnostics.solvencyAndLiquidity.ohlsonRiskFlag}`,
              },
              {
                label: 'Quick Ratio & Cash Ratio',
                value: data.diagnostics.isFinancialSector
                  ? 'N/A (Bank)'
                  : `${data.diagnostics.solvencyAndLiquidity.quickRatio ?? '—'}x / ${data.diagnostics.solvencyAndLiquidity.cashRatio ?? '—'}x`,
                subValue: data.company.auditor ? `Auditor: ${data.company.auditor}` : `Papan: ${data.company.board}`,
              },
            ]}
          />

          {/* Module 01: Business Model, Moat 5-Dimension Scorecard & Porter 5 Forces */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel>
              <SectionHeader
                title={`Model Bisnis & Kartu Skor Moat 5-Dimensi (${data.symbol})`}
                meta={[`Total ${data.moatAndStrategy.totalMoatScore}/100`, data.moatAndStrategy.moatRating]}
              />
              <div className="p-4 space-y-3 text-xs">
                <p className="text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  {data.moatAndStrategy.businessSummary}
                </p>

                {data.company.businessSegments.length > 0 && (
                  <div className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mb-1.5">
                      Komposisi Segmen Bisnis
                    </div>
                    <div className="space-y-1">
                      {data.company.businessSegments.map((seg) => (
                        <div key={seg.name} className="flex items-center justify-between font-mono tabular-nums text-[11px]">
                          <span className="font-sans text-[#475569] dark:text-[#8C95AA]">{seg.name}</span>
                          <span className="font-semibold">{seg.revenueSharePct.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5 pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B]">
                  {data.moatAndStrategy.moatDimensions.map((dim) => (
                    <div key={dim.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{dim.dimension}</span>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--wt-blue)] shrink-0">
                          {dim.score}/{dim.maxScore} · {dim.strength}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#E2E7F0] dark:bg-[#1B2030] overflow-hidden">
                        <div
                          className={`h-full ${
                            dim.strength === 'KUAT'
                              ? 'bg-[#0D946C] dark:bg-[#1FD195]'
                              : dim.strength === 'MODERAT'
                                ? 'bg-[#0070F2] dark:bg-[#4DB1FF]'
                                : 'bg-[#D97706] dark:bg-[#E5A93B]'
                          }`}
                          style={{ width: `${(dim.score / dim.maxScore) * 100}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#8C95AA]">
                        {dim.evidence} ({dim.metricBasis})
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </Panel>

            <Panel>
              <SectionHeader
                title="Analisis Persaingan Industri (Porter’s Five Forces)"
                meta={[data.company.sectorName, 'Kerangka Struktural']}
              />
              <div className="p-4 space-y-3 text-xs">
                <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B]">
                  {data.moatAndStrategy.porterFiveForces.map((pf) => (
                    <div key={pf.force} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{pf.force}</span>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            pf.intensity.startsWith('RENDAH')
                              ? 'text-[#065F46] dark:text-[#1FD195]'
                              : pf.intensity.startsWith('TINGGI')
                                ? 'text-[#B91C1C] dark:text-[#F05A66]'
                                : 'text-[#92400E] dark:text-[#E5A93B]'
                          }`}
                        >
                          {pf.intensity}
                        </span>
                      </div>
                      <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">{pf.rationale}</p>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B] text-[11px] text-[#475569] dark:text-[#8C95AA]">
                  <strong>Keterbatasan Model:</strong> {data.moatAndStrategy.methodologyAndLimitations}
                </div>
              </div>
            </Panel>
          </div>

          {/* Module 02: Data Quality Audit, Balance Sheet Reconciliation & Solvency */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel>
              <SectionHeader
                title="Audit Kualitas Data & Rekonsiliasi Neraca (A = L + E)"
                meta={[
                  `Periode Terbaru: FY${data.diagnostics.latestFiscalYear ?? '—'}`,
                  `Status: ${data.diagnostics.overallDataQuality}`,
                ]}
              />
              <div className="p-4 space-y-2.5 text-xs">
                {data.diagnostics.validationChecks.map((chk) => (
                  <div
                    key={chk.ruleCode}
                    className="flex items-start justify-between gap-3 py-1.5 border-b border-[#E2E7F0]/70 dark:border-[#232A3B]/70 last:border-b-0"
                  >
                    <div className="flex items-start gap-2">
                      {chk.status === 'VALID' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#065F46] dark:text-[#1FD195] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-[#92400E] dark:text-[#E5A93B] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{chk.ruleName}</div>
                        <div className="text-[#475569] dark:text-[#8C95AA]">{chk.message}</div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] shrink-0 font-semibold">{chk.status}</span>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel>
              <SectionHeader
                title="Diagnostik Solvabilitas, Likuiditas & Ohlson Distress Flag"
                meta={[`Flag: ${data.diagnostics.solvencyAndLiquidity.ohlsonRiskFlag}`]}
              />
              <div className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono tabular-nums">
                  <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="font-sans text-[11px] text-[#475569] dark:text-[#8C95AA]">Interest Coverage</div>
                    <div className="text-sm font-bold mt-0.5">
                      {data.diagnostics.solvencyAndLiquidity.interestCoverage !== null
                        ? `${data.diagnostics.solvencyAndLiquidity.interestCoverage.toFixed(2)}x`
                        : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="font-sans text-[11px] text-[#475569] dark:text-[#8C95AA]">Net Debt / EBITDA</div>
                    <div className="text-sm font-bold mt-0.5">
                      {data.diagnostics.solvencyAndLiquidity.netDebtToEbitda !== null
                        ? `${data.diagnostics.solvencyAndLiquidity.netDebtToEbitda.toFixed(2)}x`
                        : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                    <div className="font-sans text-[11px] text-[#475569] dark:text-[#8C95AA]">OCF / Liab. Lancar</div>
                    <div className="text-sm font-bold mt-0.5">
                      {data.diagnostics.solvencyAndLiquidity.ocfToCurrentLiabilities !== null
                        ? `${data.diagnostics.solvencyAndLiquidity.ocfToCurrentLiabilities.toFixed(2)}x`
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-[var(--wt-blue)] shrink-0 mt-0.5" />
                  <p>{data.diagnostics.solvencyAndLiquidity.interpretation}</p>
                </div>
              </div>
            </Panel>
          </div>

          {/* Common-Size Vertical & Horizontal Table */}
          <Panel>
            <SectionHeader
              title={`Analisis Common-Size Vertikal & Horizontal YoY (${data.symbol})`}
              meta={[
                `FY${data.diagnostics.priorFiscalYear ?? '—'} vs FY${data.diagnostics.latestFiscalYear ?? '—'}`,
                'Angka dalam IDR',
              ]}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-4 py-2.5 font-medium">Pos Laporan Keuangan</th>
                    <th className="text-left px-3 py-2.5 font-medium">Basis</th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      FY{data.diagnostics.priorFiscalYear ?? '—'}
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">Common-Size (t-1)</th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      FY{data.diagnostics.latestFiscalYear ?? '—'}
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">Common-Size (t)</th>
                    <th className="text-right px-4 py-2.5 font-medium">Pertumbuhan YoY</th>
                  </tr>
                </thead>
                <tbody>
                  {data.diagnostics.commonSizeTable.map((row) => (
                    <tr key={row.lineCode} className="wt-table-row">
                      <td className="px-4 py-2 font-medium text-[#0F172A] dark:text-[#F1F5F9]">{row.label}</td>
                      <td className="px-3 py-2 text-[#475569] dark:text-[#8C95AA]">{row.baseDenomLabel}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatCompactIDR(row.priorAmount)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#475569] dark:text-[#8C95AA]">
                        {row.priorCommonSizePct !== null ? `${row.priorCommonSizePct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">
                        {formatCompactIDR(row.latestAmount)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        {row.latestCommonSizePct !== null ? `${row.latestCommonSizePct.toFixed(1)}%` : '—'}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono tabular-nums font-semibold ${
                          row.yoyChangePct === null
                            ? 'text-[#475569] dark:text-[#8C95AA]'
                            : row.yoyChangePct >= 0
                              ? 'text-[#065F46] dark:text-[#1FD195]'
                              : 'text-[#B91C1C] dark:text-[#F05A66]'
                        }`}
                      >
                        {row.yoyChangePct !== null
                          ? `${row.yoyChangePct >= 0 ? '+' : ''}${row.yoyChangePct.toFixed(1)}%`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 border-t border-[#E2E7F0] dark:border-[#232A3B] text-[11px] text-[#475569] dark:text-[#8C95AA]">
              {data.diagnostics.methodologyNote}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
