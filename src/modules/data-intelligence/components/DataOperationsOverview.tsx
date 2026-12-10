import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Layers,
} from 'lucide-react';
import { MetricStrip, Panel, SectionHeader } from '../../../components/ui/TerminalPrimitives.tsx';
import type { DataCenterSubmoduleId } from '../../../lib/dataGovernance/types.ts';
import { statusTextColor, type DataCenterDashboardSnapshot } from '../types.ts';

export function DataOperationsOverview({
  snapshot,
  onNavigateSubmodule,
  onRunReconciliation,
}: {
  snapshot: DataCenterDashboardSnapshot;
  onNavigateSubmodule: (sub: DataCenterSubmoduleId) => void;
  onRunReconciliation: () => void;
}) {
  const [selectedDatasetCode, setSelectedDatasetCode] = useState<string>(
    snapshot.datasets[0]?.datasetCode ?? 'DS_DAILY_OHLCV'
  );

  const selectedDataset =
    snapshot.datasets.find((d) => d.datasetCode === selectedDatasetCode) ?? snapshot.datasets[0];
  const selectedLineage = snapshot.lineage.filter((l) => l.datasetCode === selectedDataset?.datasetCode);
  const openExceptions = snapshot.qualityResults.filter((q) => q.resolutionStatus === 'OPEN');

  const pipelineStages = [
    { label: '01 Sources', count: snapshot.sources.length, status: 'ACTIVE', target: 'sources' as const },
    { label: '02 Normalization', count: snapshot.jobs.length, status: 'ACTIVE', target: 'normalization' as const },
    {
      label: '03 Quality Gate',
      count: openExceptions.length,
      status: openExceptions.length > 0 ? 'WARNING' : 'VALID',
      target: 'quality' as const,
    },
    { label: '04 Corp Actions', count: snapshot.corporateActionAdjustments.length, status: 'APPLIED', target: 'corporate-actions' as const },
    { label: '05 PiT Versions', count: snapshot.pitVersions.length, status: 'VALID', target: 'point-in-time' as const },
    { label: '06 Canonical Store', count: snapshot.datasets.length, status: 'VERIFIED', target: 'lineage' as const },
  ];

  return (
    <div className="space-y-4">
      {/* TOP ZONE — Institutional Data Health KPIs */}
      <MetricStrip
        columns={6}
        testId="data-ops-kpis"
        items={[
          {
            label: 'Total Datasets',
            value: String(snapshot.kpis.totalDatasets),
            subValue: `${snapshot.datasets.filter((d) => d.pitEnabled).length} PiT-Enabled`,
          },
          {
            label: 'Total Records',
            value: snapshot.kpis.totalRecords.toLocaleString('en-US'),
            subValue: `${snapshot.universeSymbols.length} IDX Issuers`,
          },
          {
            label: 'Active Sources',
            value: `${snapshot.kpis.activeSourcesCount} / ${snapshot.kpis.totalSourcesCount}`,
            tone: snapshot.kpis.activeSourcesCount > 0 ? 'positive' : 'warning',
            subValue: snapshot.sources[0]?.sourceCode ?? '—',
          },
          {
            label: 'Overall Quality',
            value: `${snapshot.kpis.qualityScorePct}%`,
            tone: snapshot.kpis.qualityScorePct >= 90 ? 'positive' : 'warning',
            subValue: `${snapshot.rules.filter((r) => r.isEnabled).length} Active Rules`,
          },
          {
            label: 'Quarantined Items',
            value: String(snapshot.kpis.openQuarantinedCount),
            tone: snapshot.kpis.openQuarantinedCount > 0 ? 'warning' : 'positive',
            subValue: 'Blocked from Canonical',
          },
          {
            label: 'Storage Engine',
            value: snapshot.kpis.storageBackend === 'POSTGRESQL' ? 'PostgreSQL' : 'Mock Memory',
            tone: snapshot.kpis.storageBackend === 'POSTGRESQL' ? 'positive' : 'neutral',
            subValue: `${snapshot.kpis.revisionsCount} Audit Revisions`,
          },
        ]}
      />

      {/* CENTER + RIGHT RAIL */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* CENTER WORKSPACE */}
        <div className="xl:col-span-8 space-y-4">
          <Panel>
            <SectionHeader
              title="End-to-End Authoritative Data Pipeline"
              meta={['Source -> Quarantine Gate -> Adjustment -> PiT Store -> Consuming Modules']}
              actions={
                <button
                  type="button"
                  onClick={onRunReconciliation}
                  className="wt-btn-secondary text-[11px]"
                >
                  Run Cross-Source Reconciliation
                </button>
              }
            />
            <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {pipelineStages.map((stage) => (
                <button
                  key={stage.label}
                  type="button"
                  onClick={() => onNavigateSubmodule(stage.target)}
                  className="text-left p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 hover:border-[var(--wt-blue)] transition-colors"
                >
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--wt-muted)]">
                    {stage.label}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-1">
                    <span className="font-mono text-base font-semibold tabular-nums text-[var(--wt-text)]">
                      {stage.count}
                    </span>
                    <span className={`font-mono text-[10px] font-semibold ${statusTextColor(stage.status)}`}>
                      {stage.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </Panel>

          <Panel>
            <SectionHeader
              title="Freshness SLA & Provider Health Matrix"
              meta={[`${snapshot.datasets.filter((d) => d.isWithinSla).length}/${snapshot.datasets.length} Datasets Within SLA`]}
              actions={
                <button
                  type="button"
                  onClick={() => onNavigateSubmodule('freshness')}
                  className="text-[11px] font-mono text-[var(--wt-blue)] hover:underline"
                >
                  Configure Thresholds
                </button>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2">Dataset</th>
                    <th className="text-left px-3 py-2">Primary Source</th>
                    <th className="text-left px-3 py-2">Freshness</th>
                    <th className="text-left px-3 py-2">Quality</th>
                    <th className="text-right px-3 py-2">Version</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.datasets.map((ds) => (
                    <tr
                      key={ds.id}
                      onClick={() => setSelectedDatasetCode(ds.datasetCode)}
                      className={`wt-table-row cursor-pointer ${
                        selectedDataset?.datasetCode === ds.datasetCode ? 'bg-[var(--wt-blue)]/10' : ''
                      }`}
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium text-[var(--wt-text)]">{ds.name}</div>
                        <div className="font-mono text-[10px] text-[var(--wt-muted)]">{ds.datasetCode}</div>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">{ds.primarySourceCode}</td>
                      <td className={`px-3 py-2 font-mono text-[11px] font-semibold ${statusTextColor(ds.computedFreshnessStatus)}`}>
                        {ds.computedFreshnessStatus}
                      </td>
                      <td className={`px-3 py-2 font-mono text-[11px] font-semibold ${statusTextColor(ds.qualityStatus)}`}>
                        {ds.qualityStatus}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">v{ds.currentVersion}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* RIGHT STATUS & EXCEPTION RAIL */}
        <div className="xl:col-span-4 space-y-4">
          <Panel emphasis={openExceptions.length > 0 ? 'warning' : 'positive'}>
            <SectionHeader
              title="Quarantine Gate & Active Alerts"
              actions={
                <button
                  type="button"
                  onClick={() => onNavigateSubmodule('quality')}
                  className="text-[11px] font-mono text-[var(--wt-blue)] hover:underline"
                >
                  Inspect Queue
                </button>
              }
            />
            {openExceptions.length === 0 ? (
              <div className="p-4 text-xs flex items-center gap-2 text-[#166534] dark:text-[#22C55E]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Zero unreviewed quarantined records; all canonical tables verified.</span>
              </div>
            ) : (
              <div className="divide-y divide-[var(--wt-border)] text-xs max-h-60 overflow-y-auto">
                {openExceptions.slice(0, 6).map((ex) => (
                  <div key={ex.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-semibold text-[var(--wt-text)]">
                        {ex.entityKey} · {ex.ruleCode}
                      </span>
                      <span className={statusTextColor(ex.status)}>{ex.status}</span>
                    </div>
                    <p className="text-[11px] text-[var(--wt-muted)] leading-snug">{ex.details}</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <SectionHeader
              title="Recent Ingestion & Sync Jobs"
              actions={
                <button
                  type="button"
                  onClick={() => onNavigateSubmodule('import-export')}
                  className="text-[11px] font-mono text-[var(--wt-blue)] hover:underline"
                >
                  Import / Export
                </button>
              }
            />
            <div className="divide-y divide-[var(--wt-border)] text-xs max-h-64 overflow-y-auto">
              {snapshot.jobs.slice(0, 6).map((job) => (
                <div key={job.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-medium text-[var(--wt-text)] truncate">
                      {job.jobCode}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--wt-muted)]">
                      {job.datasetCode} · {job.sourceCode}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono text-[11px] font-semibold ${statusTextColor(job.status)}`}>
                      {job.status}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--wt-muted)] tabular-nums">
                      {job.recordsValid}/{job.recordsTotal} valid
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <SectionHeader
              title="Latest Revisions & Restatements"
              actions={
                <button
                  type="button"
                  onClick={() => onNavigateSubmodule('revisions')}
                  className="text-[11px] font-mono text-[var(--wt-blue)] hover:underline"
                >
                  View All
                </button>
              }
            />
            {snapshot.revisions.length === 0 ? (
              <div className="p-3 text-xs text-[var(--wt-muted)]">No post-publication revisions logged yet.</div>
            ) : (
              <div className="divide-y divide-[var(--wt-border)] text-xs max-h-56 overflow-y-auto">
                {snapshot.revisions.slice(0, 5).map((rev) => (
                  <div key={rev.id} className="px-3 py-2 space-y-0.5">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-semibold text-[var(--wt-text)]">
                        {rev.entityKey} ({rev.periodKey})
                      </span>
                      <span className="text-[var(--wt-blue)]">v{rev.version}</span>
                    </div>
                    <div className="text-[11px] text-[var(--wt-muted)]">
                      {rev.fieldName}: {rev.previousValue ?? '∅'} → {rev.newValue ?? '∅'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* BOTTOM ZONE — Governed Dataset Provenance Explorer */}
      {selectedDataset && (
        <Panel>
          <SectionHeader
            title={`Dataset Provenance & Consumer Map — ${selectedDataset.name}`}
            meta={[
              `Canonical Table: ${selectedDataset.canonicalTable}`,
              `Version: v${selectedDataset.currentVersion}`,
              `Records: ${selectedDataset.recordCount.toLocaleString('en-US')}`,
            ]}
            actions={
              <button
                type="button"
                onClick={() => onNavigateSubmodule('lineage')}
                className="wt-btn-secondary text-[11px]"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Full Lineage Graph</span>
              </button>
            }
          />
          <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--wt-muted)]">
                Consuming Wealth Management Modules (Single Source of Truth)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {selectedDataset.consumingModulesJson.map((mod) => (
                  <div
                    key={mod}
                    className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 font-mono text-[11px] text-[var(--wt-text)] flex items-center gap-1.5"
                  >
                    <Layers className="w-3 h-3 text-[var(--wt-blue)] shrink-0" />
                    <span className="truncate">{mod}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--wt-muted)]">
                Active Lineage Chain ({selectedLineage[0]?.lineageCode ?? 'Canonical Pipeline'})
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  selectedLineage[0]?.lineageChainJson ?? [
                    { stage: 'SOURCE', name: selectedDataset.primarySourceCode },
                    { stage: 'QUALITY_GATE', name: selectedDataset.qualityStatus },
                    { stage: 'CANONICAL_STORE', name: selectedDataset.canonicalTable },
                  ]
                ).map((node, idx, arr) => (
                  <React.Fragment key={idx}>
                    <div className="px-2 py-1 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] font-mono text-[10.5px]">
                      <span className="text-[var(--wt-muted)]">{String(node.stage)}:</span>{' '}
                      <span className="text-[var(--wt-text)] font-medium">
                        {String(node.name ?? node.target ?? node.status ?? '')}
                      </span>
                    </div>
                    {idx < arr.length - 1 && <ArrowRight className="w-3 h-3 text-[var(--wt-muted)]" />}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
