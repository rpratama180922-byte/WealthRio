import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Play, ShieldCheck } from 'lucide-react';
import { Panel, SectionHeader, TableSkeleton } from '../../../components/ui/TerminalPrimitives.tsx';
import { sanitizeCsvCell } from '../../../lib/dataGovernance/pitAndFreshnessEngine.ts';
import { GoogleDriveBackupPanel } from '../../../components/settings/GoogleDriveBackupPanel.tsx';
import { statusTextColor, type DataCenterDashboardSnapshot } from '../types.ts';

type ApiFetchFn = <T>(path: string, init?: RequestInit) => Promise<T>;
type NotifyFn = (tone: 'success' | 'error' | 'info', message: string) => void;

// 09. Data Quality & Validation
export function DataQualityView({
  snapshot,
  apiFetch,
  notify,
  onRefresh,
}: {
  snapshot: DataCenterDashboardSnapshot;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
  onRefresh: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleRule = async (ruleCode: string, isEnabled: boolean) => {
    setBusyId(ruleCode);
    try {
      await apiFetch(`/api/v1/data-center/quality/rules/${encodeURIComponent(ruleCode)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isEnabled: !isEnabled }),
      });
      notify('info', `Rule ${ruleCode} ${!isEnabled ? 'enabled' : 'disabled'}.`);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to toggle rule.');
    } finally {
      setBusyId(null);
    }
  };

  const resolveItem = async (id: string, resolutionStatus: 'APPROVED_OVERRIDE' | 'CORRECTED' | 'DISMISSED') => {
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/data-center/quality/results/${encodeURIComponent(id)}/resolve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolutionStatus, reason: `Governance officer action: ${resolutionStatus}` }),
      });
      notify('success', `Quarantined record marked as ${resolutionStatus}.`);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to resolve quarantined item.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="Configurable Data Quality Rules & Quarantine Policy"
          meta={[`${snapshot.rules.length} Active Rules`, 'Blocks INVALID / QUARANTINED Records from Canonical Datasets']}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Rule Code</th>
                <th className="text-left px-3 py-2">Rule Name & Description</th>
                <th className="text-left px-3 py-2">Category</th>
                <th className="text-left px-3 py-2">Severity</th>
                <th className="text-left px-3 py-2">On Fail</th>
                <th className="text-right px-3 py-2">State</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.rules.map((r) => (
                <tr key={r.id} className="wt-table-row">
                  <td className="px-3 py-2 font-mono font-semibold text-[var(--wt-blue)]">{r.ruleCode}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[var(--wt-text)]">{r.name}</div>
                    <div className="text-[11px] text-[var(--wt-muted)]">{r.description}</div>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{r.category}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{r.severity}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{r.actionOnFail}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      disabled={busyId === r.ruleCode}
                      onClick={() => toggleRule(r.ruleCode, r.isEnabled)}
                      className="wt-btn-secondary text-[11px]"
                    >
                      {r.isEnabled ? 'ENABLED' : 'DISABLED'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <SectionHeader
          title="Quarantine & Validation Findings Queue"
          meta={[`${snapshot.qualityResults.filter((q) => q.resolutionStatus === 'OPEN').length} Open Exceptions`]}
        />
        {snapshot.qualityResults.length === 0 ? (
          <div className="p-4 text-xs text-[#166534] dark:text-[#22C55E] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>No quarantined or flagged records in the validation queue.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-3 py-2">Entity / Date</th>
                  <th className="text-left px-3 py-2">Rule / Details</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-left px-3 py-2">Resolution</th>
                  <th className="text-right px-3 py-2">Governance Action</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.qualityResults.map((q) => (
                  <tr key={q.id} className="wt-table-row">
                    <td className="px-3 py-2 font-mono">
                      <div className="font-semibold">{q.entityKey}</div>
                      <div className="text-[10px] text-[var(--wt-muted)]">{q.recordDate ?? 'N/A'}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono text-[10.5px] text-[var(--wt-blue)]">{q.ruleCode}</div>
                      <div className="text-[11px] text-[var(--wt-muted)]">{q.details}</div>
                    </td>
                    <td className={`px-3 py-2 font-mono font-semibold ${statusTextColor(q.status)}`}>{q.status}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{q.resolutionStatus}</td>
                    <td className="px-3 py-2 text-right space-x-1">
                      {q.resolutionStatus === 'OPEN' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() => resolveItem(q.id, 'CORRECTED')}
                            className="wt-btn-secondary text-[10.5px]"
                          >
                            Mark Corrected
                          </button>
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() => resolveItem(q.id, 'DISMISSED')}
                            className="wt-btn-secondary text-[10.5px]"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

// 10. Data Reconciliation Center
export function ReconciliationCenterView({
  snapshot,
  symbol,
  apiFetch,
  notify,
  onRefresh,
}: {
  snapshot: DataCenterDashboardSnapshot;
  symbol: string;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
  onRefresh: () => void;
}) {
  const [tolerance, setTolerance] = useState('0.5');
  const [running, setRunning] = useState(false);

  const handleRun = async (filterSymbol?: string) => {
    setRunning(true);
    try {
      const res = await apiFetch<{ run: { runCode: string; status: string; totalCompared: number; discrepancyCount: number } }>(
        '/api/v1/data-center/reconciliation/run',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol: filterSymbol, tolerancePct: Number(tolerance) || 0.5 }),
        }
      );
      notify('info', `Reconciliation ${res.run.runCode}: ${res.run.status} (${res.run.discrepancyCount} discrepancies across ${res.run.totalCompared} points).`);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Reconciliation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel>
      <SectionHeader
        title="Cross-Source Data Reconciliation Center"
        meta={['Compares Canonical market_prices vs Quant market_bars / Feeds']}
        actions={
          <div className="flex items-center gap-2">
            <input
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
              className="wt-input w-20 font-mono text-xs"
              title="Tolerance (%)"
            />
            <button type="button" disabled={running} onClick={() => handleRun(symbol)} className="wt-btn-secondary text-xs">
              Reconcile {symbol}
            </button>
            <button type="button" disabled={running} onClick={() => handleRun(undefined)} className="wt-btn-primary text-xs">
              <Play className="w-3.5 h-3.5" />
              <span>Reconcile Full Universe</span>
            </button>
          </div>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="wt-table-head">
              <th className="text-left px-3 py-2">Run Code</th>
              <th className="text-left px-3 py-2">Source A vs Source B</th>
              <th className="text-right px-3 py-2">Compared</th>
              <th className="text-right px-3 py-2">Matched</th>
              <th className="text-right px-3 py-2">Discrepancies</th>
              <th className="text-right px-3 py-2">Max Dev %</th>
              <th className="text-left px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.reconciliationRuns.map((run) => (
              <tr key={run.id} className="wt-table-row">
                <td className="px-3 py-2 font-mono font-semibold">{run.runCode}</td>
                <td className="px-3 py-2 text-[11px]">
                  {run.sourceA} <span className="text-[var(--wt-muted)]">vs</span> {run.sourceB}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{run.totalCompared}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{run.matchedCount}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{run.discrepancyCount}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{run.maxDeviationPct}%</td>
                <td className={`px-3 py-2 font-mono font-semibold ${statusTextColor(run.status)}`}>{run.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// 11. Point-in-Time Data Management
export function PointInTimeView({
  symbol,
  apiFetch,
  notify,
}: {
  symbol: string;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
}) {
  const [asOf, setAsOf] = useState('2024-06-01T12:00');
  const [result, setResult] = useState<{
    asOfTimestamp: string;
    excludedFutureCount: number;
    totalStoredVersions: number;
    visibleRecords: Array<{
      entityKey: string;
      periodKey: string;
      version: number;
      publicationDate: string;
      availableAt: string;
      isRestated: boolean;
      payload: Record<string, unknown>;
    }>;
  } | null>(null);

  const runQuery = async (targetAsOf = asOf) => {
    try {
      const iso = new Date(targetAsOf).toISOString();
      const res = await apiFetch<NonNullable<typeof result>>(
        `/api/v1/data-center/point-in-time/query?datasetCode=DS_FINANCIAL_STATEMENTS&symbol=${encodeURIComponent(symbol)}&asOf=${encodeURIComponent(iso)}`
      );
      setResult(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Point-in-Time query failed.');
    }
  };

  useEffect(() => {
    void runQuery();
  }, [symbol]);

  return (
    <Panel>
      <SectionHeader
        title={`Point-in-Time (PiT) Time-Travel Engine — ${symbol}`}
        meta={['Strict Look-Ahead Bias Prevention (availableAt <= asOf)']}
        actions={
          <div className="flex items-center gap-2">
            <input
              aria-label="As-of point-in-time timestamp"
              type="datetime-local"
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
              className="wt-input font-mono text-xs"
            />
            <button type="button" onClick={() => runQuery()} className="wt-btn-primary text-xs">
              Query As-Of
            </button>
          </div>
        }
      />
      {result && (
        <div className="p-4 space-y-3 text-xs">
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 font-mono flex flex-wrap gap-4">
            <span>As-Of Timestamp: {result.asOfTimestamp}</span>
            <span className="text-[#166534] dark:text-[#22C55E]">Visible Versions: {result.visibleRecords.length}</span>
            <span className="text-[#92400E] dark:text-[#F59E0B]">
              Blocked Future Filings (Look-Ahead Guard): {result.excludedFutureCount}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-3 py-2">Period</th>
                  <th className="text-left px-3 py-2">Version</th>
                  <th className="text-left px-3 py-2">Publication Date</th>
                  <th className="text-left px-3 py-2">Available At</th>
                  <th className="text-left px-3 py-2">Payload Snapshot</th>
                </tr>
              </thead>
              <tbody>
                {result.visibleRecords.map((rec) => (
                  <tr key={`${rec.periodKey}-${rec.version}`} className="wt-table-row font-mono">
                    <td className="px-3 py-2 font-semibold">{rec.periodKey}</td>
                    <td className="px-3 py-2 text-[var(--wt-blue)]">
                      v{rec.version} {rec.isRestated ? '(RESTATED)' : ''}
                    </td>
                    <td className="px-3 py-2">{rec.publicationDate}</td>
                    <td className="px-3 py-2">{rec.availableAt.slice(0, 19).replace('T', ' ')}Z</td>
                    <td className="px-3 py-2 text-[10.5px] text-[var(--wt-muted)]">
                      {JSON.stringify(rec.payload).slice(0, 120)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Panel>
  );
}

// 12. Data Lineage & Provenance
export function LineageProvenanceView({ snapshot }: { snapshot: DataCenterDashboardSnapshot }) {
  return (
    <Panel>
      <SectionHeader
        title="End-to-End Data Lineage & Provenance Registry"
        meta={[`${snapshot.lineage.length} Traceable Lineage Chains`, 'SHA-256 Verified']}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="wt-table-head">
              <th className="text-left px-3 py-2">Lineage ID</th>
              <th className="text-left px-3 py-2">Dataset / Entity</th>
              <th className="text-left px-3 py-2">Source & Stage</th>
              <th className="text-left px-3 py-2">Target Store</th>
              <th className="text-left px-3 py-2">Consumers</th>
              <th className="text-left px-3 py-2">Data Hash</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.lineage.map((lin) => (
              <tr key={lin.id} className="wt-table-row">
                <td className="px-3 py-2 font-mono font-semibold text-[var(--wt-blue)]">{lin.lineageCode}</td>
                <td className="px-3 py-2 font-mono">
                  <div>{lin.datasetCode}</div>
                  <div className="text-[10px] text-[var(--wt-muted)]">{lin.entityKey}</div>
                </td>
                <td className="px-3 py-2 font-mono text-[11px]">
                  <div>{lin.sourceCode}</div>
                  <div className="text-[10px] text-[var(--wt-muted)]">{lin.normalizationStage}</div>
                </td>
                <td className="px-3 py-2 font-mono text-[11px]">{lin.canonicalTarget}</td>
                <td className="px-3 py-2 text-[11px] text-[var(--wt-muted)]">
                  {lin.consumingModulesJson.join(', ')}
                </td>
                <td className="px-3 py-2 font-mono text-[10.5px]">{lin.dataHash}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// 13. Data Freshness Monitoring
export function FreshnessMonitoringView({
  snapshot,
  apiFetch,
  notify,
  onRefresh,
}: {
  snapshot: DataCenterDashboardSnapshot;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
  onRefresh: () => void;
}) {
  const [thresholds, setThresholds] = useState<Record<string, string>>({});

  const updateThreshold = async (datasetCode: string, currentVal: number) => {
    const nextVal = Number(thresholds[datasetCode] ?? currentVal);
    if (!Number.isFinite(nextVal) || nextVal < 1) return;
    try {
      await apiFetch(`/api/v1/data-center/freshness/${encodeURIComponent(datasetCode)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ freshnessThresholdMinutes: Math.round(nextVal) }),
      });
      notify('success', `Freshness SLA threshold updated for ${datasetCode}.`);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update threshold.');
    }
  };

  return (
    <Panel>
      <SectionHeader
        title="Data Freshness SLA Monitoring"
        meta={['REAL_TIME (<=5m) · DELAYED (<=60m) · RECENTLY_UPDATED · STALE · UNAVAILABLE']}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="wt-table-head">
              <th className="text-left px-3 py-2">Dataset</th>
              <th className="text-left px-3 py-2">Status</th>
              <th className="text-right px-3 py-2">Age (min)</th>
              <th className="text-right px-3 py-2">SLA Threshold (min)</th>
              <th className="text-left px-3 py-2">Within SLA</th>
              <th className="text-right px-3 py-2">Configure</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.datasets.map((ds) => (
              <tr key={ds.id} className="wt-table-row">
                <td className="px-3 py-2">
                  <div className="font-medium text-[var(--wt-text)]">{ds.name}</div>
                  <div className="font-mono text-[10px] text-[var(--wt-muted)]">{ds.datasetCode}</div>
                </td>
                <td className={`px-3 py-2 font-mono font-semibold ${statusTextColor(ds.computedFreshnessStatus)}`}>
                  {ds.computedFreshnessStatus}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {ds.ageMinutes > 1_000_000 ? 'N/A' : ds.ageMinutes.toLocaleString('en-US')}
                </td>
                <td className="px-3 py-2 text-right font-mono">
                  <input
                    aria-label={`Freshness threshold in minutes for ${ds.datasetCode}`}
                    value={thresholds[ds.datasetCode] ?? String(ds.freshnessThresholdMinutes)}
                    onChange={(e) => setThresholds((prev) => ({ ...prev, [ds.datasetCode]: e.target.value }))}
                    className="wt-input w-24 text-right font-mono text-xs"
                  />
                </td>
                <td className="px-3 py-2 font-mono">{ds.isWithinSla ? 'YES' : 'BREACHED'}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => updateThreshold(ds.datasetCode, ds.freshnessThresholdMinutes)}
                    className="wt-btn-secondary text-[11px]"
                  >
                    Save SLA
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// 14. Data Revision History
export function RevisionHistoryView({ snapshot }: { snapshot: DataCenterDashboardSnapshot }) {
  return (
    <Panel>
      <SectionHeader
        title="Immutable Data Revision & Restatement History"
        meta={[`${snapshot.revisions.length} Recorded Revisions`]}
      />
      {snapshot.revisions.length === 0 ? (
        <div className="p-6 text-xs text-[var(--wt-muted)]">
          No field-level restatements or adjustments logged yet. Revisions appear automatically when statements are restated, corporate actions are applied, or quarantined rows are resolved.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Entity / Period</th>
                <th className="text-left px-3 py-2">Type</th>
                <th className="text-left px-3 py-2">Field</th>
                <th className="text-left px-3 py-2">Previous → New</th>
                <th className="text-left px-3 py-2">Reason</th>
                <th className="text-left px-3 py-2">Actor</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.revisions.map((r) => (
                <tr key={r.id} className="wt-table-row">
                  <td className="px-3 py-2 font-mono">
                    <span className="font-semibold">{r.entityKey}</span> ({r.periodKey}) v{r.version}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{r.revisionType}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{r.fieldName}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {r.previousValue ?? '∅'} → <span className="text-[var(--wt-blue)]">{r.newValue ?? '∅'}</span>
                  </td>
                  <td className="px-3 py-2 text-[var(--wt-muted)]">{r.revisionReason}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{r.changedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

// 15. Data Import & Export
export function ImportExportView({
  symbol,
  apiFetch,
  notify,
  onRefresh,
}: {
  symbol: string;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
  onRefresh: () => void;
}) {
  const [importJson, setImportJson] = useState(
    JSON.stringify(
      [
        { symbol, priceDate: '2026-11-25', open: 10200, high: 10350, low: 10150, close: 10300, volume: 38500000 },
      ],
      null,
      2
    )
  );
  const [importing, setImporting] = useState(false);

  const handleImport = async () => {
    setImporting(true);
    try {
      const bars = JSON.parse(importJson) as unknown[];
      const res = await apiFetch<{ writtenCount: number; validation: { summary: { quarantined: number } } }>(
        '/api/v1/data-center/import',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bars, jobMode: 'IMPORT_JSON' }),
        }
      );
      notify(
        'success',
        `Imported ${res.writtenCount} trusted bars (${res.validation.summary.quarantined} quarantined).`
      );
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Governed import rejected or invalid payload.');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const payload = await apiFetch<{
        bars: Array<{
          symbol: string;
          priceDate: string;
          rawOpen: number;
          rawHigh: number;
          rawLow: number;
          rawClose: number;
          adjustedClose: number;
          rawVolume: number;
          cumulativeFactor: number;
        }>;
      }>(
        `/api/v1/data-center/export?datasetCode=DS_DAILY_OHLCV&symbol=${encodeURIComponent(symbol)}&format=json`
      );
      let blob: Blob;
      if (format === 'csv') {
        const header = ['symbol', 'priceDate', 'rawOpen', 'rawHigh', 'rawLow', 'rawClose', 'adjustedClose', 'volume', 'cumulativeFactor'].join(',');
        const rows = (payload.bars ?? []).map((b) =>
          [b.symbol, b.priceDate, b.rawOpen, b.rawHigh, b.rawLow, b.rawClose, b.adjustedClose, b.rawVolume, b.cumulativeFactor]
            .map((v) => sanitizeCsvCell(v))
            .join(',')
        );
        blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
      } else {
        blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${symbol}_governed.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', `Exported governed ${symbol} dataset (${format.toUpperCase()}).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Export failed or denied by policy.');
    }
  };

  return (
    <Panel>
      <SectionHeader
        title="Quarantine-Gated Data Import & Governed Export"
        meta={['All Imports Audited', 'CSV Injection Sanitization Active']}
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => handleExport('csv')} className="wt-btn-secondary text-xs">
              <Download className="w-3.5 h-3.5" />
              <span>Export {symbol} (CSV)</span>
            </button>
            <button type="button" onClick={() => handleExport('json')} className="wt-btn-secondary text-xs">
              <Download className="w-3.5 h-3.5" />
              <span>Export {symbol} (JSON)</span>
            </button>
          </div>
        }
      />
      <div className="p-4 space-y-3 text-xs">
        <textarea
          value={importJson}
          onChange={(e) => setImportJson(e.target.value)}
          rows={6}
          className="wt-input w-full font-mono text-[11px]"
        />
        <button type="button" disabled={importing} onClick={handleImport} className="wt-btn-primary">
          {importing ? 'Validating & Ingesting...' : 'Run Governed Import Batch'}
        </button>
      </div>
    </Panel>
  );
}

// 16. Data Backup & Recovery
export function BackupRecoveryView({
  apiFetch,
  notify,
}: {
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
}) {
  const [data, setData] = useState<{
    storageBackend: 'POSTGRESQL' | 'MOCK_MEMORY';
    engineLabel: string;
    fallbackReason: string | null;
    backups: Array<{
      id: string;
      backupCode: string;
      storageBackend: string;
      backupFormat: string;
      rowCount: number;
      sizeBytes: number;
      checksumSha256: string;
      status: string;
      createdAt: string;
    }>;
    recoveryTests: Array<{
      id: string;
      backupCode: string;
      tablesVerified: number;
      rowsVerified: number;
      checksumMatched: boolean;
      schemaMatched: boolean;
      rtoMs: number;
      status: string;
      createdAt: string;
    }>;
    drRunbook: { rpoTargetMinutes: number; rtoTargetMinutes: number; postgresCliCommand: string; restoreVerifyCommand: string };
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadBackups = () => {
    apiFetch<NonNullable<typeof data>>('/api/v1/data-center/backups')
      .then((res) => setData(res))
      .catch(() => {});
  };

  useEffect(() => {
    loadBackups();
  }, []);

  const createBackup = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ record: { backupCode: string }; environmentWarning: string | null }>(
        '/api/v1/data-center/backups',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: 'FULL_GOVERNANCE_AND_MARKET' }),
        }
      );
      notify(res.environmentWarning ? 'info' : 'success', `Backup ${res.record.backupCode} created. ${res.environmentWarning ?? ''}`);
      loadBackups();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Backup creation failed.');
    } finally {
      setBusy(false);
    }
  };

  const runRestoreTest = async (id: string) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ testRecord: { status: string; rowsVerified: number; rtoMs: number } }>(
        `/api/v1/data-center/backups/${encodeURIComponent(id)}/restore-test`,
        { method: 'POST' }
      );
      notify('success', `Restore Integrity Test ${res.testRecord.status}: ${res.testRecord.rowsVerified} rows verified in ${res.testRecord.rtoMs}ms.`);
      loadBackups();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Restore verification failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <TableSkeleton rows={5} cols={5} />;

  return (
    <div className="space-y-4">
      <GoogleDriveBackupPanel compact />

      <Panel emphasis={data.storageBackend === 'POSTGRESQL' ? 'positive' : 'warning'}>
        <SectionHeader
          title="Backup, SHA-256 Verification & Disaster Recovery Console"
          meta={[`Active Backend: ${data.engineLabel}`, `RPO ${data.drRunbook.rpoTargetMinutes}m · RTO ${data.drRunbook.rtoTargetMinutes}m`]}
          actions={
            <button type="button" disabled={busy} onClick={createBackup} className="wt-btn-primary text-xs">
              Create Logical Snapshot
            </button>
          }
        />
        <div className="p-4 space-y-2 text-xs">
          {data.storageBackend === 'MOCK_MEMORY' && (
            <div className="p-2.5 rounded border border-[#92400E]/40 bg-[#92400E]/10 text-[#F59E0B] font-mono">
              Honest Environment Notice: Runtime is currently using Mock Memory fallback ({data.fallbackReason ?? 'NO_SQL_CONFIG'}). Configure DATABASE_URL / SQL_HOST to execute production PostgreSQL pg_dump backups.
            </div>
          )}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 font-mono text-[11px] space-y-1">
            <div>PostgreSQL CLI Backup: {data.drRunbook.postgresCliCommand}</div>
            <div>Restore Verification: {data.drRunbook.restoreVerifyCommand}</div>
          </div>
        </div>
      </Panel>

      <Panel>
        <SectionHeader title="Backup Artifacts & Non-Destructive Restore Verification" />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Backup Code</th>
                <th className="text-left px-3 py-2">Backend / Format</th>
                <th className="text-right px-3 py-2">Rows</th>
                <th className="text-left px-3 py-2">SHA-256 Seal</th>
                <th className="text-left px-3 py-2">Status</th>
                <th className="text-right px-3 py-2">Verify Restore</th>
              </tr>
            </thead>
            <tbody>
              {data.backups.map((b) => (
                <tr key={b.id} className="wt-table-row">
                  <td className="px-3 py-2 font-mono font-semibold">{b.backupCode}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {b.storageBackend} · {b.backupFormat}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{b.rowCount.toLocaleString('en-US')}</td>
                  <td className="px-3 py-2 font-mono text-[10.5px]">{b.checksumSha256.slice(0, 16)}...</td>
                  <td className={`px-3 py-2 font-mono font-semibold ${statusTextColor(b.status)}`}>{b.status}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runRestoreTest(b.id)}
                      className="wt-btn-secondary text-[11px]"
                    >
                      Run Restore Test
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {data.recoveryTests.length > 0 && (
        <Panel>
          <SectionHeader title="Recovery Integrity Test Ledger" />
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-3 py-2">Backup Code</th>
                  <th className="text-right px-3 py-2">Tables / Rows Verified</th>
                  <th className="text-left px-3 py-2">Checksum Match</th>
                  <th className="text-left px-3 py-2">Schema Match</th>
                  <th className="text-right px-3 py-2">RTO (ms)</th>
                  <th className="text-left px-3 py-2">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {data.recoveryTests.map((t) => (
                  <tr key={t.id} className="wt-table-row font-mono">
                    <td className="px-3 py-2">{t.backupCode}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {t.tablesVerified} tbl / {t.rowsVerified} rows
                    </td>
                    <td className="px-3 py-2">{t.checksumMatched ? 'VERIFIED' : 'MISMATCH'}</td>
                    <td className="px-3 py-2">{t.schemaMatched ? 'VERIFIED' : 'MISMATCH'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.rtoMs} ms</td>
                    <td className={`px-3 py-2 font-semibold ${statusTextColor(t.status)}`}>{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

// 17. Data Access Governance
export function AccessGovernanceView({
  snapshot,
  apiFetch,
  notify,
  onRefresh,
}: {
  snapshot: DataCenterDashboardSnapshot;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
  onRefresh: () => void;
}) {
  const [policyCode, setPolicyCode] = useState('POL_VIEWER_STRICT');
  const [roleName, setRoleName] = useState<'INSTITUTIONAL_ADMIN' | 'QUANT_RESEARCHER' | 'PORTFOLIO_ANALYST' | 'VIEWER'>('VIEWER');
  const [datasetCode, setDatasetCode] = useState('DS_DAILY_OHLCV');
  const [scopesRaw, setScopesRaw] = useState('READ,PIT_AS_OF');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/data-center/access-policies/${encodeURIComponent(policyCode)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleName,
          datasetCode,
          allowedScopes: scopesRaw.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          piiMaskingEnabled: true,
          requireStrictAudit: true,
          isActive: true,
        }),
      });
      notify('success', `Access policy ${policyCode} saved.`);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update access policy.');
    }
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="Role-Based Data Access Governance & PII Controls"
          meta={[`${snapshot.policies.length} Active Policies`, 'Strict Workspace Audit Logging']}
        />
        <form onSubmit={handleSave} className="p-4 border-b border-[var(--wt-border)] bg-[var(--wt-bg)]/40 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <input aria-label="Policy code" value={policyCode} onChange={(e) => setPolicyCode(e.target.value)} className="wt-input font-mono" placeholder="POLICY_CODE" />
          <select aria-label="Governance role name" value={roleName} onChange={(e) => setRoleName(e.target.value as typeof roleName)} className="wt-input">
            <option value="INSTITUTIONAL_ADMIN">INSTITUTIONAL_ADMIN</option>
            <option value="QUANT_RESEARCHER">QUANT_RESEARCHER</option>
            <option value="PORTFOLIO_ANALYST">PORTFOLIO_ANALYST</option>
            <option value="VIEWER">VIEWER</option>
          </select>
          <input aria-label="Dataset scope code" value={datasetCode} onChange={(e) => setDatasetCode(e.target.value)} className="wt-input font-mono" placeholder="Dataset Code or *" />
          <input aria-label="Allowed permission scopes" value={scopesRaw} onChange={(e) => setScopesRaw(e.target.value)} className="wt-input font-mono" placeholder="READ,EXPORT,INGEST..." />
          <button type="submit" className="wt-btn-primary justify-center">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Upsert Policy</span>
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Policy Code</th>
                <th className="text-left px-3 py-2">Role</th>
                <th className="text-left px-3 py-2">Dataset Scope</th>
                <th className="text-left px-3 py-2">Allowed Permissions</th>
                <th className="text-left px-3 py-2">PII Masking / Audit</th>
                <th className="text-left px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.policies.map((pol) => (
                <tr key={pol.id} className="wt-table-row">
                  <td className="px-3 py-2 font-mono font-semibold text-[var(--wt-blue)]">{pol.policyCode}</td>
                  <td className="px-3 py-2 font-mono">{pol.roleName}</td>
                  <td className="px-3 py-2 font-mono">{pol.datasetCode}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{pol.allowedScopesJson.join(', ')}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    Mask: {pol.piiMaskingEnabled ? 'ON' : 'OFF'} · Audit: {pol.requireStrictAudit ? 'STRICT' : 'STANDARD'}
                  </td>
                  <td className="px-3 py-2 font-mono font-semibold text-[#166534] dark:text-[#22C55E]">
                    {pol.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
