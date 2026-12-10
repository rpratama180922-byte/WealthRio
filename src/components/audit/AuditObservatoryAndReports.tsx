import React, { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Download, FileText, GitCompare, Network } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  EChartBox,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../ui/TerminalPrimitives.tsx';
import {
  statusTone,
  type AuditDiscoveryResponse,
  type AuditRunDetailResponse,
  type AuditRunListItem,
} from './auditTypes.ts';

export function AuditObservatoryAndCompat({
  detail,
  discovery,
}: {
  detail: AuditRunDetailResponse | null;
  discovery: AuditDiscoveryResponse | null;
}) {
  const perfMod = detail?.modules.find((m) => m.moduleKey === 'performance');
  const compatMod = detail?.modules.find((m) => m.moduleKey === 'compatibility');
  const repoMod = detail?.modules.find((m) => m.moduleKey === 'repo_architecture');

  const perfEvidence = (perfMod?.evidenceJson ?? {}) as {
    loadPhases?: Array<{
      phase: string;
      virtualUsers: number;
      rps: number;
      p50Ms: number;
      p95Ms: number;
      p99Ms: number;
      errorCount: number;
      totalRequests: number;
    }>;
    webVitals?: {
      measured: boolean;
      ttfbMs: number | null;
      fcpMs: number | null;
      lcpMs: number | null;
      cls: number | null;
      requestCount: number;
      failedRequests: number;
      note?: string;
    };
    memoryProfile?: { rssMb: number; heapUsedMb: number; heapDeltaMb: number };
    bundleFiles?: Array<{ name: string; sizeKb: number }>;
    totalBundleKb?: number;
  };

  const compatEvidence = (compatMod?.evidenceJson ?? {}) as {
    viewportMatrix?: Array<{
      label: string;
      width: number;
      height: number;
      route: string;
      overflowPx: number;
      consoleErrors: number;
      pageErrors: number;
      chartsRendered: number;
      status: string;
    }>;
    browsers?: Record<string, { installed: boolean; status?: string; testedViewports?: number }>;
  };

  const graph = ((repoMod?.evidenceJson as { graph?: AuditDiscoveryResponse['graph'] } | undefined)?.graph ??
    discovery?.graph) ?? {
    nodes: [],
    edges: [],
    circularChains: [],
    brokenImports: [],
    orphanCandidates: [],
    duplicateBasenames: [],
  };

  const graphOption = useMemo(() => {
    const colorByLayer: Record<string, string> = {
      frontend: '#3B82F6',
      backend: '#16A34A',
      database: '#F59E0B',
      python: '#A78BFA',
      config: '#94A3B8',
    };
    return {
      tooltip: { trigger: 'item' as const },
      legend: [{ data: ['frontend', 'backend', 'database', 'python'] }],
      series: [
        {
          type: 'graph' as const,
          layout: 'force' as const,
          roam: true,
          draggable: true,
          categories: [
            { name: 'frontend', itemStyle: { color: colorByLayer.frontend } },
            { name: 'backend', itemStyle: { color: colorByLayer.backend } },
            { name: 'database', itemStyle: { color: colorByLayer.database } },
            { name: 'python', itemStyle: { color: colorByLayer.python } },
          ],
          data: graph.nodes.map((n) => ({
            id: n.id,
            name: n.label,
            value: `${n.id} (in:${n.inDegree}, out:${n.outDegree})`,
            symbolSize: Math.min(28, 10 + (n.inDegree + n.outDegree) * 1.4),
            category: n.layer === 'config' ? 'backend' : n.layer,
            itemStyle: { color: colorByLayer[n.layer] ?? '#64748B' },
          })),
          edges: graph.edges,
          force: { repulsion: 130, edgeLength: 60 },
          lineStyle: { color: 'rgba(148,163,184,0.35)', curveness: 0.12 },
          label: { show: graph.nodes.length <= 35, fontSize: 9 },
        },
      ],
    };
  }, [graph]);

  const vitals = perfEvidence.webVitals;

  return (
    <div className="space-y-3">
      {/* Performance Observatory */}
      <MetricStrip
        columns={6}
        items={[
          { label: 'TTFB (Playwright)', value: vitals?.ttfbMs !== null && vitals?.ttfbMs !== undefined ? `${vitals.ttfbMs} ms` : '—' },
          { label: 'FCP', value: vitals?.fcpMs !== null && vitals?.fcpMs !== undefined ? `${vitals.fcpMs} ms` : '—' },
          { label: 'LCP', value: vitals?.lcpMs !== null && vitals?.lcpMs !== undefined ? `${vitals.lcpMs} ms` : '—' },
          { label: 'CLS', value: vitals?.cls !== null && vitals?.cls !== undefined ? String(vitals.cls) : '—' },
          { label: 'Dist Bundle Total', value: perfEvidence.totalBundleKb ? `${perfEvidence.totalBundleKb} KB` : '—' },
          { label: 'Node RSS Memory', value: perfEvidence.memoryProfile ? `${perfEvidence.memoryProfile.rssMb} MB` : '—' },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <Panel className="lg:col-span-7">
          <SectionHeader
            title="Performance Observatory · Concurrent Load Latency (ms) & RPS"
            meta={[vitals?.note || 'Benchmark beban HTTP lokal (1, 10, 25, 50 VU)']}
          />
          <div className="p-3 h-[230px]">
            {!perfEvidence.loadPhases || perfEvidence.loadPhases.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--wt-muted)]">
                Jalankan modul Performance untuk melihat grafik latensi P50/P95/P99 &amp; RPS.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={205}>
                <BarChart data={perfEvidence.loadPhases} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="phase" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#111827', borderColor: '#273449', fontSize: '11px' }} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <Bar dataKey="p50Ms" name="P50 (ms)" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="p95Ms" name="P95 (ms)" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="p99Ms" name="P99 (ms)" fill="#EF4444" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <SectionHeader title="Detected Technology Stack & External Tools" />
          <div className="p-3 space-y-2 text-xs max-h-[230px] overflow-y-auto">
            {discovery?.stack ? (
              <>
                <div className="text-[11px] text-[var(--wt-muted)]">
                  <strong className="text-[var(--wt-text)]">{discovery.stack.scannedFilesCount}</strong> files ·{' '}
                  <strong className="text-[var(--wt-text)]">{discovery.stack.uiRoutesCount}</strong> UI routes ·{' '}
                  <strong className="text-[var(--wt-text)]">{discovery.stack.apiRoutesCount}</strong> API endpoints ·{' '}
                  <strong className="text-[var(--wt-text)]">{discovery.stack.pythonModulesCount}</strong> Python modules
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.entries(discovery.stack.externalTools).map(([tool, info]) => (
                    <div key={tool} className="p-1.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex items-center justify-between gap-1">
                      <span className="font-mono text-[10.5px] font-semibold">{tool}</span>
                      <StatusTextBadge
                        label={info.installed ? 'READY' : 'ABSENT'}
                        tone={info.installed ? 'positive' : 'neutral'}
                      />
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-[var(--wt-muted)]">Memuat inventori teknologi...</div>
            )}
          </div>
        </Panel>
      </div>

      {/* Compatibility Matrix */}
      <Panel>
        <SectionHeader
          title="Browser & Device Compatibility Matrix (320px – 1920px)"
          meta={['Chromium Headless terverifikasi; Firefox & WebKit dilaporkan jujur bila tidak terpasang']}
        />
        <div className="p-3 space-y-2.5">
          {compatEvidence.browsers && (
            <div className="flex flex-wrap gap-2 text-xs">
              {Object.entries(compatEvidence.browsers).map(([b, info]) => (
                <div key={b} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex items-center gap-2">
                  <span className="font-mono uppercase text-[11px] font-semibold">{b}</span>
                  <StatusTextBadge
                    label={info.installed ? 'READY' : 'BLOCKED'}
                    tone={info.installed ? 'positive' : 'neutral'}
                  />
                </div>
              ))}
            </div>
          )}

          {!compatEvidence.viewportMatrix || compatEvidence.viewportMatrix.length === 0 ? (
            <div className="py-4 text-center text-xs text-[var(--wt-muted)]">
              Jalankan modul Compatibility untuk menghasilkan matriks pengujian lintas viewport.
            </div>
          ) : (
            <div className="overflow-x-auto border border-[var(--wt-border)] rounded">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="px-2.5 py-1.5 text-left">Viewport</th>
                    <th className="px-2.5 py-1.5 text-left">Route Diuji</th>
                    <th className="px-2.5 py-1.5 text-right">Overflow</th>
                    <th className="px-2.5 py-1.5 text-right">Page Err</th>
                    <th className="px-2.5 py-1.5 text-right">Console Err</th>
                    <th className="px-2.5 py-1.5 text-right">Charts</th>
                    <th className="px-2.5 py-1.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {compatEvidence.viewportMatrix.map((vp) => (
                    <tr key={vp.label} className="wt-table-row">
                      <td className="px-2.5 py-1.5 font-medium">{vp.label}</td>
                      <td className="px-2.5 py-1.5 font-mono text-[11px]">{vp.route}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">{vp.overflowPx}px</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">{vp.pageErrors}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">{vp.consoleErrors}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">{vp.chartsRendered}</td>
                      <td className="px-2.5 py-1.5">
                        <StatusTextBadge label={vp.status} tone={statusTone(vp.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Panel>

      {/* Module Dependency Graph */}
      <Panel>
        <SectionHeader
          title="Module Dependency Graph & Architecture Health"
          meta={[
            `${graph.nodes.length} nodes`,
            `${graph.edges.length} edges`,
            `${graph.circularChains.length} circular`,
            `${graph.brokenImports.length} broken imports`,
          ]}
        />
        <div className="p-3">
          {graph.nodes.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--wt-muted)] flex flex-col items-center gap-1.5">
              <Network className="w-5 h-5" />
              <span>Graf dependensi akan muncul setelah pemindaian repository selesai.</span>
            </div>
          ) : (
            <EChartBox option={graphOption} height={320} exportFilename="UWSAE_Dependency_Graph" />
          )}
        </div>
      </Panel>
    </div>
  );
}

export function AuditReportsAndHistory({
  detail,
  history,
  onSelectRun,
  onDownloadExport,
}: {
  detail: AuditRunDetailResponse | null;
  history: AuditRunListItem[];
  onSelectRun: (runId: string) => void;
  onDownloadExport: (runId: string, format: 'json' | 'csv' | 'html') => void;
}) {
  const [openSec, setOpenSec] = useState<number | null>(1);
  const sections = detail?.run.report?.sections ?? [];

  const handleExportPdf = () => {
    if (!detail) return;
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text('UNIVERSAL WEB SYSTEM AUDIT ENGINE (UWSAE)', 14, 16);
    doc.setFontSize(10);
    doc.text(
      `Target: ${detail.run.targetName} | Env: ${detail.run.environment} | Score: ${detail.run.overallScore ?? 'N/A'}/100 | Coverage: ${detail.run.coveragePct}%`,
      14,
      23
    );

    autoTable(doc, {
      startY: 28,
      head: [['#', 'Section', 'Status', 'Summary']],
      body: sections.map((s) => [String(s.sectionNumber), s.title, s.status, s.summary.slice(0, 140)]),
      styles: { fontSize: 8 },
    });

    if (detail.findings.length > 0) {
      doc.addPage();
      doc.setFontSize(12);
      doc.text('Findings & Risk Matrix', 14, 15);
      autoTable(doc, {
        startY: 20,
        head: [['Code', 'Severity', 'Risk', 'Title', 'Root Cause']],
        body: detail.findings.map((f) => [
          f.findingCode,
          f.severity,
          `${f.riskScore}/25`,
          f.title.slice(0, 60),
          f.rootCause.slice(0, 80),
        ]),
        styles: { fontSize: 8 },
      });
    }
    doc.save(`UWSAE_Audit_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="space-y-3">
      {/* 18-Section Comprehensive Report & Export */}
      <Panel>
        <SectionHeader
          title="Comprehensive 18-Section Audit Report & Multi-Format Export"
          meta={[detail ? `Run ${detail.run.id.slice(0, 8)}` : 'Pilih sesi audit']}
          actions={
            detail ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={handleExportPdf} className="wt-btn-primary !h-7 !px-2.5 text-[11px]">
                  <Download className="w-3 h-3" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadExport(detail.run.id, 'html')}
                  className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                >
                  <span>HTML</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadExport(detail.run.id, 'json')}
                  className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                >
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadExport(detail.run.id, 'csv')}
                  className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                >
                  <span>CSV</span>
                </button>
              </div>
            ) : undefined
          }
        />

        {sections.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--wt-muted)] flex flex-col items-center gap-1.5">
            <FileText className="w-5 h-5" />
            <span>Laporan 18 bagian terbentuk otomatis setelah eksekusi audit selesai.</span>
          </div>
        ) : (
          <div className="divide-y divide-[var(--wt-border)]">
            {sections.map((sec) => {
              const expanded = openSec === sec.sectionNumber;
              return (
                <div key={sec.sectionNumber} className="bg-[var(--wt-surface)]">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenSec(expanded ? null : sec.sectionNumber)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--wt-elevated)]/40"
                  >
                    <span className="text-xs font-medium text-[var(--wt-text)]">
                      {sec.sectionNumber}. {sec.title}
                    </span>
                    <StatusTextBadge label={sec.status} tone={statusTone(sec.status)} />
                  </button>
                  {expanded && (
                    <div className="px-4 pb-3 pt-1 bg-[var(--wt-bg)]/60 border-t border-[var(--wt-border)]/60 text-xs space-y-1.5">
                      <p className="text-[var(--wt-text)] leading-relaxed">{sec.summary}</p>
                      <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-[var(--wt-muted)]">
                        {sec.bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Audit History & Before/After Diff */}
      <Panel>
        <SectionHeader
          title="Audit History & Before/After Comparison"
          meta={[`${history.length} sesi tersimpan`]}
        />
        <div className="p-3 space-y-3">
          {detail?.diff && (
            <div className="p-2.5 rounded border border-[var(--wt-border-strong)] bg-[var(--wt-bg)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[var(--wt-blue)]" />
                <span>
                  Perbandingan vs Run <strong className="font-mono">{detail.diff.previousRunId.slice(0, 8)}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span>
                  Score Delta:{' '}
                  <strong className={(detail.diff.scoreDelta ?? 0) >= 0 ? 'text-[#16A34A]' : 'text-[#EF4444]'}>
                    {detail.diff.scoreDelta !== null
                      ? `${detail.diff.scoreDelta >= 0 ? '+' : ''}${detail.diff.scoreDelta}`
                      : '—'}
                  </strong>
                </span>
                <span>Resolved: <strong className="text-[#16A34A]">{detail.diff.resolvedFindings.length}</strong></span>
                <span>New/Regression: <strong className="text-[#EF4444]">{detail.diff.newFindings.length}</strong></span>
              </div>
            </div>
          )}

          {history.length === 0 ? (
            <div className="text-xs text-[var(--wt-muted)] text-center py-4">Belum ada riwayat sesi audit.</div>
          ) : (
            <div className="overflow-x-auto border border-[var(--wt-border)] rounded">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="px-2.5 py-1.5 text-left">Run ID</th>
                    <th className="px-2.5 py-1.5 text-left">Env</th>
                    <th className="px-2.5 py-1.5 text-left">Status</th>
                    <th className="px-2.5 py-1.5 text-right">Score</th>
                    <th className="px-2.5 py-1.5 text-right">Coverage</th>
                    <th className="px-2.5 py-1.5 text-left">Readiness</th>
                    <th className="px-2.5 py-1.5 text-left">Waktu Mulai</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => {
                    const selected = detail?.run.id === h.id;
                    return (
                      <tr
                        key={h.id}
                        onClick={() => onSelectRun(h.id)}
                        className={`wt-table-row cursor-pointer ${selected ? 'bg-[var(--wt-blue)]/10' : ''}`}
                      >
                        <td className="px-2.5 py-1.5 font-mono text-[11px] text-[var(--wt-blue)]">
                          {h.id.slice(0, 8)}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px]">{h.environment}</td>
                        <td className="px-2.5 py-1.5">
                          <StatusTextBadge label={h.status} tone={statusTone(h.status)} />
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-semibold">
                          {h.overallScore !== null ? `${h.overallScore}/100` : '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{h.coveragePct}%</td>
                        <td className="px-2.5 py-1.5">
                          <StatusTextBadge
                            label={h.productionReady ? 'PRODUCTION-READY' : h.criticalGateTriggered ? 'CRITICAL GATE' : 'NOT READY'}
                            tone={h.productionReady ? 'positive' : h.criticalGateTriggered ? 'negative' : 'warning'}
                          />
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px] text-[var(--wt-muted)]">
                          {new Date(h.startedAt).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
