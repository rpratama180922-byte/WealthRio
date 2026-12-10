import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { resolveApiUrl } from '../lib/apiClient.ts';
import { PageHeader, SegmentedControl, TableSkeleton } from '../components/ui/TerminalPrimitives.tsx';
import type {
  AuditDiscoveryResponse,
  AuditRunDetailResponse,
  AuditRunListItem,
} from '../components/audit/auditTypes.ts';
import { AuditOverviewAndExplorer } from '../components/audit/AuditOverviewAndExplorer.tsx';
import {
  AuditExecutionCenter,
  AuditFindingsCenter,
} from '../components/audit/AuditExecutionAndFindings.tsx';
import {
  AuditObservatoryAndCompat,
  AuditReportsAndHistory,
} from '../components/audit/AuditObservatoryAndReports.tsx';

type AuditTab = 'OVERVIEW' | 'EXECUTION' | 'FINDINGS' | 'OBSERVATORY' | 'REPORTS';

const TAB_OPTIONS: Array<{ value: AuditTab; label: string }> = [
  { value: 'OVERVIEW', label: 'Executive & Modules' },
  { value: 'EXECUTION', label: 'Execution & Tests' },
  { value: 'FINDINGS', label: 'Findings Center' },
  { value: 'OBSERVATORY', label: 'Perf, Compat & Graph' },
  { value: 'REPORTS', label: '18-Section Report & History' },
];

function resolveInitialTab(param: string | null): AuditTab {
  const normalized = (param ?? '').trim().toLowerCase();
  if (normalized === 'execution') return 'EXECUTION';
  if (normalized === 'findings') return 'FINDINGS';
  if (normalized === 'observatory') return 'OBSERVATORY';
  if (normalized === 'reports') return 'REPORTS';
  return 'OVERVIEW';
}

export function SystemAuditEnginePage() {
  const { apiFetch, notify, workspaceUser } = useTerminal();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTabState] = useState<AuditTab>(() => resolveInitialTab(searchParams.get('tab')));
  const tabQueryParam = searchParams.get('tab');
  useEffect(() => {
    const norm = (tabQueryParam ?? '').trim().toLowerCase();
    if (norm === 'framework' || norm === 'workflow' || norm === 'architecture') {
      navigate('/architecture-workflows', { replace: true });
      return;
    }
    setTabState(resolveInitialTab(tabQueryParam));
  }, [navigate, tabQueryParam]);

  const setTab = (next: AuditTab) => {
    setTabState(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'OVERVIEW') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', next.toLowerCase());
    }
    setSearchParams(nextParams, { replace: true });
  };
  const [discovery, setDiscovery] = useState<AuditDiscoveryResponse | null>(null);
  const [history, setHistory] = useState<AuditRunListItem[]>([]);
  const [detail, setDetail] = useState<AuditRunDetailResponse | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [loadingInit, setLoadingInit] = useState<boolean>(true);
  const [environment, setEnvironment] = useState<string>('LOCAL_DEV');
  const [selectedModules, setSelectedModules] = useState<string[]>([]);

  const loadDiscoveryAndHistory = useCallback(async () => {
    try {
      const [disc, hist] = await Promise.all([
        apiFetch<AuditDiscoveryResponse>('/api/audit/discovery'),
        apiFetch<{ runs: AuditRunListItem[] }>('/api/audit/runs'),
      ]);
      setDiscovery(disc);
      setSelectedModules((prev) => (prev.length === 0 ? disc.modules.map((m) => m.key) : prev));
      setHistory(hist.runs ?? []);
      if (hist.runs?.length && !activeRunId) {
        setActiveRunId(hist.runs[0].id);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat discovery UWSAE.');
    } finally {
      setLoadingInit(false);
    }
  }, [activeRunId, apiFetch, notify]);

  const loadRunDetail = useCallback(
    async (runId: string) => {
      try {
        const res = await apiFetch<AuditRunDetailResponse>(`/api/audit/runs/${encodeURIComponent(runId)}`);
        setDetail(res);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal memuat detail sesi audit.');
      }
    },
    [apiFetch, notify]
  );

  useEffect(() => {
    void loadDiscoveryAndHistory();
  }, [loadDiscoveryAndHistory]);

  useEffect(() => {
    if (activeRunId) {
      void loadRunDetail(activeRunId);
    }
  }, [activeRunId, loadRunDetail]);

  const isRunActive = detail?.run.status === 'RUNNING' || detail?.run.status === 'PAUSED';

  useEffect(() => {
    if (!activeRunId || !isRunActive) return;
    const timer = setInterval(() => {
      void loadRunDetail(activeRunId);
      void apiFetch<{ runs: AuditRunListItem[] }>('/api/audit/runs')
        .then((h) => setHistory(h.runs ?? []))
        .catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [activeRunId, apiFetch, isRunActive, loadRunDetail]);

  const handleStartAudit = async (overrideModules?: string[]) => {
    try {
      const mods = overrideModules ?? selectedModules;
      const res = await apiFetch<{ runId: string; status: string }>('/api/audit/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environment, selectedModules: mods }),
      });
      setActiveRunId(res.runId);
      await loadRunDetail(res.runId);
      notify('info', `Sesi audit UWSAE dimulai (${mods.length} modul).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memulai audit.');
    }
  };

  const handleControl = async (action: 'PAUSE' | 'RESUME' | 'STOP' | 'RERUN_FAILED') => {
    if (!activeRunId) return;
    try {
      const res = await apiFetch<{ ok: boolean; newRunId?: string; message: string }>(
        `/api/audit/runs/${encodeURIComponent(activeRunId)}/control`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        }
      );
      notify('info', res.message);
      if (res.newRunId) {
        setActiveRunId(res.newRunId);
        await loadRunDetail(res.newRunId);
      } else {
        await loadRunDetail(activeRunId);
      }
      const hist = await apiFetch<{ runs: AuditRunListItem[] }>('/api/audit/runs');
      setHistory(hist.runs ?? []);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengontrol eksekusi audit.');
    }
  };

  const handleUpdateRemediation = async (
    findingId: string,
    nextStatus: 'OPEN' | 'RESOLVED' | 'ACCEPTED_RISK'
  ) => {
    try {
      await apiFetch(`/api/audit/findings/${encodeURIComponent(findingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remediationStatus: nextStatus }),
      });
      if (activeRunId) await loadRunDetail(activeRunId);
      notify('success', `Status temuan diperbarui menjadi ${nextStatus}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status temuan.');
    }
  };

  const handleDownloadExport = async (runId: string, format: 'json' | 'csv' | 'html') => {
    try {
      const url = resolveApiUrl(`/api/audit/runs/${encodeURIComponent(runId)}/export?format=${format}`);
      const resp = await fetch(url, {
        headers: {
          'X-Workspace-User': workspaceUser.id,
          'X-Workspace-Name': encodeURIComponent(workspaceUser.name),
        },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `UWSAE_Audit_${runId.slice(0, 8)}.${format}`;
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengunduh ekspor laporan.');
    }
  };

  return (
    <div className="space-y-3 pb-6" data-testid="uwsae-audit-page">
      <PageHeader
        title="Universal Web System Audit Engine (UWSAE)"
        subtitle="Platform audit independen berbasis bukti nyata: arsitektur multi-stack, kualitas kode AST/TS, kontrak API/DB, OWASP & CVE, beban HTTP, aksesibilitas WCAG, kompatibilitas & kecerdasan remediasi."
        meta={[
          discovery ? `${discovery.stack.scannedFilesCount} files` : 'Scanning...',
          detail ? `Run ${detail.run.id.slice(0, 8)} (${detail.run.status})` : 'No run yet',
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isRunActive}
              onClick={() => void handleStartAudit(discovery?.modules.map((m) => m.key))}
              className="wt-btn-primary !h-8 !px-3 text-xs disabled:opacity-50"
            >
              {isRunActive ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isRunActive ? 'Audit Berjalan...' : 'Jalankan Full Audit'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void loadDiscoveryAndHistory();
                if (activeRunId) void loadRunDetail(activeRunId);
              }}
              className="wt-btn-secondary !h-8 !px-2.5 text-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={TAB_OPTIONS}
        ariaLabel="Navigasi Modul Dashboard UWSAE"
      />

      {loadingInit ? (
        <TableSkeleton rows={6} cols={4} />
      ) : (
        <>
          {tab === 'OVERVIEW' && (
            <AuditOverviewAndExplorer
              detail={detail}
              catalog={discovery?.modules ?? []}
              running={isRunActive}
              onRunSingleModule={(key) => void handleStartAudit([key])}
            />
          )}
          {tab === 'EXECUTION' && (
            <AuditExecutionCenter
              detail={detail}
              catalog={discovery?.modules ?? []}
              environment={environment}
              setEnvironment={setEnvironment}
              selectedModules={selectedModules}
              setSelectedModules={setSelectedModules}
              onStart={() => void handleStartAudit()}
              onControl={(a) => void handleControl(a)}
            />
          )}
          {tab === 'FINDINGS' && (
            <AuditFindingsCenter
              findings={detail?.findings ?? []}
              onUpdateRemediation={(id, st) => void handleUpdateRemediation(id, st)}
            />
          )}
          {tab === 'OBSERVATORY' && <AuditObservatoryAndCompat detail={detail} discovery={discovery} />}
          {tab === 'REPORTS' && (
            <AuditReportsAndHistory
              detail={detail}
              history={history}
              onSelectRun={(id) => setActiveRunId(id)}
              onDownloadExport={(id, fmt) => void handleDownloadExport(id, fmt)}
            />
          )}
        </>
      )}
    </div>
  );
}
