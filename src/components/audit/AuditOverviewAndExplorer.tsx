import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { ChevronDown, ChevronRight, Play, ShieldAlert } from 'lucide-react';
import {
  ArcScoreGauge,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../ui/TerminalPrimitives.tsx';
import {
  statusTone,
  type AuditModuleCatalogItem,
  type AuditModuleResultRow,
  type AuditRunDetailResponse,
} from './auditTypes.ts';

export function AuditOverviewAndExplorer({
  detail,
  catalog,
  running,
  onRunSingleModule,
}: {
  detail: AuditRunDetailResponse | null;
  catalog: AuditModuleCatalogItem[];
  running: boolean;
  onRunSingleModule: (moduleKey: string) => void;
}) {
  const [expandedModule, setExpandedModule] = useState<string | null>('security');

  const breakdown = detail?.run.scoreBreakdown;
  const counts = breakdown?.counts ?? {
    pass: 0,
    fail: 0,
    warning: 0,
    blocked: 0,
    notTested: catalog.length,
    notApplicable: 0,
  };
  const critFindings = breakdown?.findingsBySeverity?.CRITICAL ?? 0;
  const dimensions = breakdown?.dimensions ?? [];
  const moduleByKey = new Map<string, AuditModuleResultRow>(
    (detail?.modules ?? []).map((m) => [m.moduleKey, m])
  );

  const chartData = dimensions.map((d) => ({
    name: `${d.label.split(' ')[0]} (${d.weightPct}%)`,
    score: d.score ?? 0,
    untested: d.score === null,
    weightPct: d.weightPct,
    status: d.status,
  }));

  return (
    <div className="space-y-3">
      {/* Executive Overview Top Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <Panel className="lg:col-span-4 p-3 sm:p-4 flex flex-col justify-between gap-3" emphasis="blue">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--wt-muted)]">
                Weighted Audit Score
              </div>
              <div className="text-xs font-medium text-[var(--wt-text)] mt-0.5">
                {detail ? `${detail.run.environment} · ${detail.run.status}` : 'Belum Ada Audit Aktif'}
              </div>
            </div>
            <StatusTextBadge
              label={breakdown?.readinessLabel || 'INCOMPLETE AUDIT'}
              tone={statusTone(breakdown?.readinessLabel || 'INCOMPLETE')}
            />
          </div>

          <div className="flex items-center justify-around py-1">
            <ArcScoreGauge
              score={detail?.run.overallScore ?? null}
              max={100}
              label="Overall Quality Index"
              subLabel={`Coverage ${detail ? detail.run.coveragePct : 0}% · Conf ${detail ? detail.run.confidencePct : 0}%`}
            />
          </div>

          {breakdown?.criticalGateTriggered && breakdown.criticalGateReason && (
            <div className="p-2 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 text-[11px] text-[#B91C1C] dark:text-[#F87171] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{breakdown.criticalGateReason}</span>
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-8 flex flex-col">
          <SectionHeader
            title="Weighted Scoring Dimensions (8 Dimensi · Total Bobot 100%)"
            meta={['Skor NOT TESTED dipisah dari Coverage (%) & Critical Risk Gate']}
          />
          <div className="p-3 flex-1 min-h-[210px]">
            {chartData.length === 0 ? (
              <div className="h-[190px] flex items-center justify-center text-xs text-[var(--wt-muted)]">
                Jalankan audit penuh atau modul untuk melihat grafik skor 8 dimensi.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A3B8' }} interval={0} angle={-12} textAnchor="end" height={42} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: '#273449',
                      fontSize: '11px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.untested
                            ? '#475569'
                            : entry.score >= 85
                              ? '#16A34A'
                              : entry.score >= 65
                                ? '#F59E0B'
                                : '#EF4444'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
      </div>

      {/* Executive Counts Strip */}
      <MetricStrip
        columns={6}
        items={[
          { label: 'Passed Tests', value: String(counts.pass), tone: counts.pass > 0 ? 'positive' : 'neutral' },
          { label: 'Failed Tests', value: String(counts.fail), tone: counts.fail > 0 ? 'negative' : 'neutral' },
          { label: 'Warnings', value: String(counts.warning), tone: counts.warning > 0 ? 'warning' : 'neutral' },
          { label: 'Blocked (Missing Tool)', value: String(counts.blocked), tone: counts.blocked > 0 ? 'warning' : 'neutral' },
          { label: 'Untested / Manual', value: String(counts.notTested), tone: 'neutral' },
          { label: 'Critical Findings', value: String(critFindings), tone: critFindings > 0 ? 'negative' : 'positive' },
        ]}
      />

      {/* Audit Module Explorer + Indonesian 5-Part Intelligence */}
      <Panel>
        <SectionHeader
          title="Audit Module Explorer & Automated Audit Intelligence (10 Modul)"
          meta={['Klik baris modul untuk membuka Analisis Deskriptif, Diagnostik, Dampak, Preskriptif & 4 Opsi Strategis']}
        />
        <div className="divide-y divide-[var(--wt-border)]">
          {catalog.map((cat) => {
            const mod = moduleByKey.get(cat.key);
            const isOpen = expandedModule === cat.key;
            const status = mod?.status ?? 'NOT_TESTED';
            const intel = mod?.intelligenceJson;

            return (
              <div key={cat.key} className="bg-[var(--wt-surface)]">
                <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--wt-elevated)]/40 transition-colors">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedModule(isOpen ? null : cat.key)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[var(--wt-muted)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--wt-muted)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--wt-text)]">{cat.name}</span>
                        <StatusTextBadge label={status} tone={statusTone(status)} />
                      </div>
                      <div className="text-[11px] text-[var(--wt-muted)] truncate">{cat.description}</div>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] tabular-nums">
                    <div className="text-right">
                      <div className="text-[var(--wt-text)] font-semibold">
                        {mod?.score !== null && mod?.score !== undefined ? `${mod.score}/100` : '—'}
                      </div>
                      <div className="text-[10px] text-[var(--wt-muted)]">
                        Cov {mod ? `${mod.coveragePct}%` : '0%'} · {mod?.findingsCount ?? 0} findings
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => onRunSingleModule(cat.key)}
                      className="wt-btn-secondary !h-7 !px-2 text-[10.5px] disabled:opacity-50"
                      title={`Jalankan hanya modul ${cat.name}`}
                    >
                      <Play className="w-3 h-3" />
                      <span>Run</span>
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 pb-3 pt-1 bg-[var(--wt-bg)]/60 border-t border-[var(--wt-border)]/60 space-y-2.5 text-xs">
                    {!mod ? (
                      <p className="text-[var(--wt-muted)] py-2">
                        Modul ini berstatus <strong>NOT TESTED</strong> pada sesi yang dipilih. Klik tombol <strong>Run</strong> di kanan atau mulai Full Audit untuk mengeksekusi pengujian nyata.
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-3 font-mono text-[10.5px] text-[var(--wt-muted)]">
                          <span>PASS: <strong className="text-[#166534] dark:text-[#22C55E]">{mod.passedCount}</strong></span>
                          <span>FAIL: <strong className="text-[#B91C1C] dark:text-[#F87171]">{mod.failedCount}</strong></span>
                          <span>WARNING: <strong className="text-[#92400E] dark:text-[#F59E0B]">{mod.warningCount}</strong></span>
                          <span>BLOCKED: <strong>{mod.blockedCount}</strong></span>
                          <span>NOT TESTED: <strong>{mod.notTestedCount}</strong></span>
                          <span>Durasi: <strong>{mod.durationMs}ms</strong></span>
                        </div>

                        {intel && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--wt-blue)]">
                                A. Descriptive &amp; B. Diagnostic Analysis
                              </div>
                              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{intel.descriptive}</p>
                              <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{intel.diagnostic}</p>
                            </div>
                            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--wt-blue)]">
                                C. Impact &amp; D. Prescriptive Analysis
                              </div>
                              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{intel.impact}</p>
                              <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{intel.prescriptive}</p>
                            </div>
                          </div>
                        )}

                        {intel?.strategicOptions && (
                          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--wt-muted)]">
                              E. Strategic Remediation Options
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                              <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                                <div className="font-semibold text-[var(--wt-text)] mb-0.5">1. Quick Fix</div>
                                <div className="text-[var(--wt-muted)]">{intel.strategicOptions.quickFix}</div>
                              </div>
                              <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                                <div className="font-semibold text-[var(--wt-text)] mb-0.5">2. Standard Engineering</div>
                                <div className="text-[var(--wt-muted)]">{intel.strategicOptions.standardFix}</div>
                              </div>
                              <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                                <div className="font-semibold text-[var(--wt-text)] mb-0.5">3. Structural Refactor</div>
                                <div className="text-[var(--wt-muted)]">{intel.strategicOptions.structuralRefactor}</div>
                              </div>
                              <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                                <div className="font-semibold text-[var(--wt-text)] mb-0.5">4. Long-Term Architecture</div>
                                <div className="text-[var(--wt-muted)]">{intel.strategicOptions.longTermArchitecture}</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
