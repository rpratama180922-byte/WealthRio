import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Terminal as TerminalIcon,
} from 'lucide-react';
import {
  FinancialTable,
  Panel,
  SectionHeader,
  StatusTextBadge,
  type FinancialColumn,
} from '../ui/TerminalPrimitives.tsx';
import {
  statusTone,
  type AuditFindingRow,
  type AuditModuleCatalogItem,
  type AuditRunDetailResponse,
  type AuditTestCaseRow,
} from './auditTypes.ts';

export function AuditExecutionCenter({
  detail,
  catalog,
  environment,
  setEnvironment,
  selectedModules,
  setSelectedModules,
  onStart,
  onControl,
}: {
  detail: AuditRunDetailResponse | null;
  catalog: AuditModuleCatalogItem[];
  environment: string;
  setEnvironment: (env: string) => void;
  selectedModules: string[];
  setSelectedModules: (mods: string[]) => void;
  onStart: () => void;
  onControl: (action: 'PAUSE' | 'RESUME' | 'STOP' | 'RERUN_FAILED') => void;
}) {
  const runStatus = detail?.run.status;
  const isRunning = runStatus === 'RUNNING';
  const isPaused = runStatus === 'PAUSED';
  const isActive = isRunning || isPaused;

  const testColumns: FinancialColumn<AuditTestCaseRow>[] = useMemo(
    () => [
      {
        key: 'testCode',
        label: 'Test ID',
        sortValue: (r) => r.testCode,
        render: (r) => <span className="font-mono font-semibold text-[var(--wt-blue)]">{r.testCode}</span>,
      },
      {
        key: 'moduleKey',
        label: 'Modul',
        sortValue: (r) => r.moduleKey,
        render: (r) => <span className="font-mono text-[11px]">{r.moduleKey}</span>,
      },
      {
        key: 'status',
        label: 'Status',
        sortValue: (r) => r.status,
        render: (r) => <StatusTextBadge label={r.status} tone={statusTone(r.status)} />,
      },
      {
        key: 'scenario',
        label: 'Skenario Uji',
        sortValue: (r) => r.scenario,
        render: (r) => <span className="whitespace-normal max-w-xs block">{r.scenario}</span>,
      },
      {
        key: 'expectedResult',
        label: 'Expected',
        render: (r) => <span className="whitespace-normal max-w-xs block text-[var(--wt-muted)]">{r.expectedResult}</span>,
      },
      {
        key: 'actualResult',
        label: 'Actual Output & Evidence',
        render: (r) => (
          <div className="whitespace-normal max-w-sm">
            <div className="text-[var(--wt-text)]">{r.actualResult}</div>
            {r.errorDetails && <div className="text-[10px] font-mono text-[#B91C1C] dark:text-[#F87171] mt-0.5">{r.errorDetails}</div>}
          </div>
        ),
      },
      {
        key: 'durationMs',
        label: 'Durasi',
        align: 'right',
        sortValue: (r) => r.durationMs,
        render: (r) => <span className="font-mono tabular-nums">{r.durationMs}ms</span>,
      },
    ],
    []
  );

  const logs = detail?.run.logs ?? [];

  return (
    <div className="space-y-3">
      <Panel className="p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-xs sm:text-sm font-semibold text-[var(--wt-text)]">
              Test Execution Center &amp; Scope Controls
            </h2>
            <p className="text-[11px] text-[var(--wt-muted)]">
              Pilih environment &amp; modul audit, lalu jalankan, jeda, lanjutkan, hentikan, atau uji ulang modul yang gagal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Audit Environment"
              value={environment}
              onChange={(e) => setEnvironment(e.target.value)}
              disabled={isActive}
              className="wt-select !h-8 text-xs"
            >
              <option value="LOCAL_DEV">LOCAL_DEV</option>
              <option value="AI_STUDIO_PREVIEW">AI_STUDIO_PREVIEW</option>
              <option value="STAGING">STAGING</option>
              <option value="PRODUCTION_READ_ONLY">PRODUCTION_READ_ONLY</option>
            </select>

            <button
              type="button"
              disabled={isActive || selectedModules.length === 0}
              onClick={onStart}
              className="wt-btn-primary !h-8 !px-3 text-xs disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Audit</span>
            </button>

            {isRunning && (
              <button type="button" onClick={() => onControl('PAUSE')} className="wt-btn-secondary !h-8 !px-2.5 text-xs">
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            )}
            {isPaused && (
              <button type="button" onClick={() => onControl('RESUME')} className="wt-btn-primary !h-8 !px-2.5 text-xs">
                <Play className="w-3.5 h-3.5" />
                <span>Resume</span>
              </button>
            )}
            {isActive && (
              <button type="button" onClick={() => onControl('STOP')} className="wt-btn-secondary !h-8 !px-2.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            )}
            {detail && !isActive && (
              <button type="button" onClick={() => onControl('RERUN_FAILED')} className="wt-btn-secondary !h-8 !px-2.5 text-xs">
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rerun Failed</span>
              </button>
            )}
          </div>
        </div>

        {/* Module Checkboxes */}
        <div className="pt-2 border-t border-[var(--wt-border)] space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--wt-muted)]">
              Modul Terpilih ({selectedModules.length}/{catalog.length})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedModules(catalog.map((c) => c.key))}
                className="text-[var(--wt-blue)] hover:underline"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                onClick={() => setSelectedModules([])}
                className="text-[var(--wt-muted)] hover:underline"
              >
                Kosongkan
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5">
            {catalog.map((c) => {
              const checked = selectedModules.includes(c.key);
              const isCurr = isActive && detail?.run.currentModule === c.key;
              return (
                <label
                  key={c.key}
                  className={`flex items-center gap-2 p-2 rounded border text-[11px] cursor-pointer transition-colors ${
                    isCurr
                      ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10'
                      : checked
                        ? 'border-[var(--wt-border-strong)] bg-[var(--wt-elevated)]/40'
                        : 'border-[var(--wt-border)] opacity-75'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isActive}
                    onChange={() => {
                      if (checked) setSelectedModules(selectedModules.filter((m) => m !== c.key));
                      else setSelectedModules([...selectedModules, c.key]);
                    }}
                  />
                  <span className="truncate font-medium text-[var(--wt-text)]">{c.name}</span>
                </label>
              );
            })}
          </div>
        </div>
      </Panel>

      {/* Live Execution Log Stream */}
      <Panel>
        <SectionHeader
          title="Execution Logs Stream"
          meta={[isActive ? `Sedang menjalankan: ${detail?.run.currentModule ?? 'initializing'}` : `${logs.length} entri log`]}
        />
        <div className="p-3 bg-[#090D16] text-[#CBD5E1] font-mono text-[11px] max-h-52 overflow-y-auto space-y-1">
          {logs.length === 0 ? (
            <div className="flex items-center gap-2 text-[#64748B]">
              <TerminalIcon className="w-3.5 h-3.5" />
              <span>Belum ada log eksekusi. Klik Start Audit untuk memulai pipeline.</span>
            </div>
          ) : (
            logs.map((l, idx) => (
              <div key={idx} className="flex items-start gap-2 leading-snug">
                <span className="text-[#64748B] shrink-0">{String(l.ts).slice(11, 19)}</span>
                <span
                  className={`shrink-0 font-semibold ${
                    l.level === 'ERROR'
                      ? 'text-[#F87171]'
                      : l.level === 'WARN'
                        ? 'text-[#F59E0B]'
                        : 'text-[#38BDF8]'
                  }`}
                >
                  [{l.moduleKey}]
                </span>
                <span className="break-words">{l.message}</span>
              </div>
            ))
          )}
        </div>
      </Panel>

      {/* Executed Test Cases Table */}
      <Panel>
        <SectionHeader
          title="Audit Test Cases & Reproducible Evidence"
          meta={[`${detail?.testCases.length ?? 0} skenario tercatat`]}
        />
        <FinancialTable
          rows={detail?.testCases ?? []}
          columns={testColumns}
          rowKey={(r) => r.id}
          searchPlaceholder="Cari Test ID, skenario, atau status..."
          exportFileName="UWSAE_Test_Cases"
          emptyTitle="Belum ada test case tereksekusi"
          emptyDescription="Mulai audit untuk mencatat skenario, input, expected vs actual output, serta durasi."
        />
      </Panel>
    </div>
  );
}

export function AuditFindingsCenter({
  findings,
  onUpdateRemediation,
}: {
  findings: AuditFindingRow[];
  onUpdateRemediation: (findingId: string, nextStatus: 'OPEN' | 'RESOLVED' | 'ACCEPTED_RISK') => void;
}) {
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      findings.filter((f) => {
        if (severityFilter !== 'ALL' && f.severity !== severityFilter) return false;
        if (statusFilter === 'UNRESOLVED' && f.remediationStatus !== 'OPEN') return false;
        if (statusFilter === 'RESOLVED' && f.remediationStatus !== 'RESOLVED') return false;
        return true;
      }),
    [findings, severityFilter, statusFilter]
  );

  return (
    <Panel>
      <SectionHeader
        title="Findings & Vulnerability Center (Risk Matrix = Likelihood × Impact)"
        meta={[`${filtered.length} dari ${findings.length} temuan`]}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Filter Severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="wt-select !h-7 text-[11px]"
            >
              <option value="ALL">Semua Severity</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <select
              aria-label="Filter Remediation"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="wt-select !h-7 text-[11px]"
            >
              <option value="ALL">Semua Status</option>
              <option value="UNRESOLVED">Unresolved (OPEN)</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>
        }
      />

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-xs text-[var(--wt-muted)]">
          Tidak ada temuan yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="divide-y divide-[var(--wt-border)]">
          {filtered.map((f) => {
            const isOpen = expandedId === f.id;
            return (
              <div key={f.id} className="bg-[var(--wt-surface)]">
                <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--wt-elevated)]/40">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : f.id)}
                    className="flex-1 min-w-0 text-left space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10.5px] font-semibold text-[var(--wt-blue)]">
                        {f.findingCode}
                      </span>
                      <StatusTextBadge label={f.severity} tone={statusTone(f.severity)} />
                      <StatusTextBadge label={f.remediationStatus} tone={statusTone(f.remediationStatus)} />
                      <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                        Risk {f.riskScore}/25 (L{f.likelihood}×I{f.impact})
                        {f.cvssScore ? ` · CVSS ${f.cvssScore}` : ''}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-[var(--wt-text)]">{f.title}</div>
                    <div className="text-[11px] text-[var(--wt-muted)] truncate">
                      {f.affectedFile ? `${f.affectedFile}${f.lineNumber ? `:${f.lineNumber}` : ''} — ` : ''}
                      {f.rootCause}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {f.remediationStatus !== 'RESOLVED' ? (
                      <button
                        type="button"
                        onClick={() => onUpdateRemediation(f.id, 'RESOLVED')}
                        className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                      >
                        <CheckCircle2 className="w-3 h-3 text-[#16A34A]" />
                        <span>Resolve</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUpdateRemediation(f.id, 'OPEN')}
                        className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                      >
                        <span>Reopen</span>
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 pb-3 pt-2 bg-[var(--wt-bg)]/60 border-t border-[var(--wt-border)]/60 space-y-2 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div>
                        <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Deskripsi &amp; Root Cause</div>
                        <p className="text-[11.5px] text-[var(--wt-text)] mt-0.5">{f.description}</p>
                        <p className="text-[11px] text-[var(--wt-muted)] mt-1">
                          <strong>Akar Penyebab:</strong> {f.rootCause}
                        </p>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Rencana Perbaikan</div>
                        <ul className="text-[11px] text-[var(--wt-text)] space-y-1 mt-0.5">
                          <li><strong>Quick Fix:</strong> {f.recommendationQuick}</li>
                          <li><strong>Standard Fix:</strong> {f.recommendationStandard}</li>
                          <li><strong>Structural:</strong> {f.recommendationStructural}</li>
                        </ul>
                      </div>
                    </div>
                    {f.evidenceText && (
                      <pre className="p-2 rounded bg-[#090D16] text-[#CBD5E1] font-mono text-[10.5px] overflow-x-auto whitespace-pre-wrap">
                        {f.evidenceText}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
