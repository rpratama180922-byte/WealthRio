import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader, Panel, TableSkeleton } from '../components/ui/TerminalPrimitives.tsx';
import { useTerminal } from '../context/TerminalContext.tsx';
import {
  RESEARCH_WORKBENCH_SUBMODULES,
  type FundamentalDimensionWeight,
  type ResearchOverviewResponse,
  type ResearchSubmoduleKey,
  type ResearchSubmoduleMeta,
  type ResearchWorkspacePayload,
  type UnifiedValuationAssumptions,
} from '../modules/research-workbench/types.ts';
import {
  BusinessModelView,
  GovernanceView,
  IndustryPeersView,
  ProfileView,
  ResearchOverviewView,
  SegmentsView,
} from '../modules/research-workbench/OverviewAndCompanyViews.tsx';
import { CompanyWorkspaceView } from '../modules/research-workbench/CompanyWorkspaceView.tsx';
import {
  EarningsQualityView,
  FinancialsView,
  FundamentalScoreView,
} from '../modules/research-workbench/FinancialsAndScoringViews.tsx';
import {
  ForecastingView,
  ScenariosSensitivityView,
  ValuationModelingView,
} from '../modules/research-workbench/ValuationAndForecastViews.tsx';
import {
  ArchiveView,
  CatalystsRisksView,
  DebateView,
  EvidenceManagerView,
  ReportGeneratorView,
  ThesisBuilderView,
  VersionsControlView,
} from '../modules/research-workbench/ThesisDebateEvidenceViews.tsx';

function isValidSubmodule(v: string | undefined): v is ResearchSubmoduleKey {
  return RESEARCH_WORKBENCH_SUBMODULES.some((s) => s.key === v);
}

const CATEGORIES = [
  'Overview & Company',
  'Financials & Quality',
  'Forecast & Valuation',
  'Thesis, Debate & Reports',
] as const;

export function ResearchWorkbenchPage() {
  const { submodule } = useParams<{ submodule?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { apiFetch, notify, stocks } = useTerminal();

  const activeSubmodule: ResearchSubmoduleKey = isValidSubmodule(submodule) ? submodule : 'workspace';
  const querySymbol = (searchParams.get('symbol') || 'BBCA').toUpperCase();
  const [selectedSymbol, setSelectedSymbol] = useState(querySymbol);
  const [overview, setOverview] = useState<ResearchOverviewResponse | null>(null);
  const [workspacePayload, setWorkspacePayload] = useState<ResearchWorkspacePayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [runningSymbol, setRunningSymbol] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await apiFetch<ResearchOverviewResponse>('/api/v1/research-workbench/overview');
      setOverview(data);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat ringkasan Research Workbench.');
    } finally {
      setLoadingOverview(false);
    }
  }, [apiFetch, notify]);

  const loadWorkspace = useCallback(
    async (sym: string) => {
      setLoadingWorkspace(true);
      try {
        const data = await apiFetch<ResearchWorkspacePayload>(
          `/api/v1/research-workbench/workspace/${encodeURIComponent(sym)}`
        );
        setWorkspacePayload(data);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : `Gagal memuat workspace riset ${sym}.`);
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [apiFetch, notify]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeSubmodule !== 'overview') {
      void loadWorkspace(selectedSymbol);
    }
  }, [activeSubmodule, selectedSymbol, loadWorkspace]);

  const activeMeta = useMemo(
    () => RESEARCH_WORKBENCH_SUBMODULES.find((s) => s.key === activeSubmodule) ?? RESEARCH_WORKBENCH_SUBMODULES[1],
    [activeSubmodule]
  );

  const symbolOptions = useMemo(() => {
    if (overview?.coverageUniverse && overview.coverageUniverse.length > 0) {
      return overview.coverageUniverse.map((u) => ({ symbol: u.symbol, name: u.companyName }));
    }
    if (stocks.length > 0) {
      return stocks.map((s) => ({ symbol: s.symbol, name: s.name }));
    }
    return [{ symbol: 'BBCA', name: 'Bank Central Asia Tbk' }];
  }, [overview, stocks]);

  const navigateTo = (sub: ResearchSubmoduleKey, sym = selectedSymbol) => {
    if (sym !== selectedSymbol) {
      setSelectedSymbol(sym);
      setSearchParams({ symbol: sym });
    }
    navigate(`/research-workbench/${sub}?symbol=${encodeURIComponent(sym)}`);
  };

  const handleRunWorkflow = async (sym = selectedSymbol) => {
    setRunningSymbol(sym);
    try {
      const res = await apiFetch<{ snapshotCode: string; workspacePayload: ResearchWorkspacePayload }>(
        `/api/v1/research-workbench/workspace/${encodeURIComponent(sym)}/run-workflow`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) }
      );
      setSelectedSymbol(sym);
      setWorkspacePayload(res.workspacePayload);
      notify('success', `Pipeline 12 langkah ${sym} selesai (${res.snapshotCode}).`);
      void loadOverview();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan pipeline riset.');
    } finally {
      setRunningSymbol(null);
    }
  };

  const withMutation = async (fn: () => Promise<void>, okMsg: string) => {
    setSaving(true);
    try {
      await fn();
      notify('success', okMsg);
      await loadWorkspace(selectedSymbol);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Operasi riset gagal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Institutional Research Workbench"
        subtitle="Unified Equity Research & Investment Analysis Environment — Siklus riset lengkap dari profil, model bisnis, laporan keuangan, valuasi multi-model, debat bull/bear, hingga handoff ke Decision Hub."
        meta={[
          `Submodul ${activeMeta.label}`,
          workspacePayload ? `${workspacePayload.companyHeader.symbol} (${workspacePayload.companyHeader.companyName})` : selectedSymbol,
          workspacePayload ? `Status ${workspacePayload.companyHeader.researchStatus}` : 'Memuat...',
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="rw-symbol-select" className="text-[11px] font-mono text-[var(--wt-muted)]">
              Emiten:
            </label>
            <select
              id="rw-symbol-select"
              value={selectedSymbol}
              onChange={(e) => {
                const sym = e.target.value;
                setSelectedSymbol(sym);
                setSearchParams({ symbol: sym });
              }}
              className="wt-select !h-8 text-xs font-mono"
            >
              {symbolOptions.map((item) => (
                <option key={item.symbol} value={item.symbol}>
                  {item.symbol} — {item.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={runningSymbol === selectedSymbol}
              onClick={() => void handleRunWorkflow(selectedSymbol)}
              className="px-3 py-1.5 rounded bg-[var(--wt-blue-fill)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {runningSymbol === selectedSymbol ? 'Menjalankan 12-Step...' : 'Run 12-Step Pipeline'}
            </button>
          </div>
        }
      />

      {/* Submodule Directory Navigation */}
      <Panel>
        <div className="p-3 space-y-2.5">
          {CATEGORIES.map((cat) => {
            const items = RESEARCH_WORKBENCH_SUBMODULES.filter((s) => s.category === cat);
            return (
              <div key={cat} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--wt-muted)] w-44 shrink-0">
                  {cat}
                </span>
                <div className="flex flex-wrap gap-1">
                  {items.map((item) => {
                    const active = item.key === activeSubmodule;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => navigateTo(item.key)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[var(--wt-blue-fill)] text-white'
                            : 'bg-[var(--wt-bg)] border border-[var(--wt-border)] text-[var(--wt-text)] hover:border-[var(--wt-blue)]'
                        }`}
                      >
                        {item.code} {item.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Active Submodule Body */}
      {activeSubmodule === 'overview' ? (
        loadingOverview && !overview ? (
          <TableSkeleton rows={8} />
        ) : (
          <ResearchOverviewView
            overview={overview}
            onSelectSymbol={(sym, sub = 'workspace') => navigateTo(sub, sym)}
            onRunWorkflow={(sym) => void handleRunWorkflow(sym)}
            runningSymbol={runningSymbol}
          />
        )
      ) : loadingWorkspace || !workspacePayload ? (
        <TableSkeleton rows={10} />
      ) : (
        <>
          {activeSubmodule === 'workspace' && (
            <CompanyWorkspaceView
              payload={workspacePayload}
              onNavigateSubmodule={(sub) => navigateTo(sub)}
              onRunWorkflow={() => void handleRunWorkflow(selectedSymbol)}
              runningWorkflow={runningSymbol === selectedSymbol}
            />
          )}
          {activeSubmodule === 'profile' && <ProfileView payload={workspacePayload} />}
          {activeSubmodule === 'business-model' && (
            <BusinessModelView
              payload={workspacePayload}
              saving={saving}
              onSave={(body) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/business-model`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }),
                  'Analisis model bisnis disimpan.'
                )
              }
            />
          )}
          {activeSubmodule === 'segments' && (
            <SegmentsView
              payload={workspacePayload}
              saving={saving}
              onAddSegment={(body) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/segments`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }),
                  'Segmen pendapatan ditambahkan.'
                )
              }
            />
          )}
          {activeSubmodule === 'industry-peers' && (
            <IndustryPeersView
              payload={workspacePayload}
              onSelectSymbol={(sym) => navigateTo('workspace', sym)}
            />
          )}
          {activeSubmodule === 'governance' && <GovernanceView payload={workspacePayload} />}
          {activeSubmodule === 'financials' && <FinancialsView payload={workspacePayload} />}
          {activeSubmodule === 'earnings-quality' && <EarningsQualityView payload={workspacePayload} />}
          {activeSubmodule === 'fundamental-score' && (
            <FundamentalScoreView
              payload={workspacePayload}
              saving={saving}
              onRecalculate={(weights: FundamentalDimensionWeight) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/fundamental-score`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ weights }),
                    }),
                  'Bobot skor fundamental diperbarui.'
                )
              }
            />
          )}
          {activeSubmodule === 'forecasting' && <ForecastingView payload={workspacePayload} />}
          {activeSubmodule === 'valuation' && (
            <ValuationModelingView
              payload={workspacePayload}
              running={saving}
              onRunValuation={(assumptions: Partial<UnifiedValuationAssumptions>) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/valuation/run`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(assumptions),
                    }),
                  'Valuation run tersimpan dengan provenance penuh.'
                )
              }
            />
          )}
          {activeSubmodule === 'scenarios' && <ScenariosSensitivityView payload={workspacePayload} />}
          {activeSubmodule === 'thesis' && (
            <ThesisBuilderView
              payload={workspacePayload}
              saving={saving}
              onSaveThesis={(body) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/thesis`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }),
                  'Tesis investasi berhasil diperbarui.'
                )
              }
            />
          )}
          {activeSubmodule === 'debate' && (
            <DebateView
              payload={workspacePayload}
              running={saving}
              onRunDebate={(bullNote, bearNote) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/debate/run`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ analystBullNote: bullNote, analystBearNote: bearNote }),
                    }),
                  'Sesi Bull/Bear Adjudicator selesai dijalankan.'
                )
              }
            />
          )}
          {activeSubmodule === 'evidence' && (
            <EvidenceManagerView
              payload={workspacePayload}
              saving={saving}
              onAddEvidence={(body) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/evidence`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }),
                  'Bukti riset ditambahkan ke registri.'
                )
              }
              onPatchStatus={(id, verificationStatus) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/evidence/${id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ verificationStatus }),
                    }),
                  `Status bukti diperbarui menjadi ${verificationStatus}.`
                )
              }
            />
          )}
          {activeSubmodule === 'catalysts-risks' && (
            <CatalystsRisksView
              payload={workspacePayload}
              saving={saving}
              onAddItem={(body) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/catalysts-risks`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }),
                  'Catatan katalis/risiko tersimpan.'
                )
              }
            />
          )}
          {activeSubmodule === 'versions' && (
            <VersionsControlView
              payload={workspacePayload}
              saving={saving}
              onCreateVersion={(approveImmediately) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/versions`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ approveImmediately }),
                    }),
                  approveImmediately ? 'Snapshot versi dibuat & disetujui.' : 'Snapshot versi review dibuat.'
                )
              }
              onApproveVersion={(versionId) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/versions/${versionId}/approve`, {
                      method: 'PATCH',
                    }),
                  'Versi riset resmi disetujui.'
                )
              }
              onHandoffDecisionHub={(body) =>
                withMutation(
                  () =>
                    apiFetch(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/handoff-decision-hub`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }),
                  'Temuan riset dikirim ke Phase 3 Decision Hub.'
                )
              }
            />
          )}
          {activeSubmodule === 'report' && (
            <ReportGeneratorView
              payload={workspacePayload}
              saving={saving}
              onGenerateReport={async () => {
                setSaving(true);
                try {
                  const res = await apiFetch<{
                    report: ResearchWorkspacePayload['reports'][number];
                    exports: { markdown: string; csv: string; html: string };
                  }>(`/api/v1/research-workbench/workspace/${encodeURIComponent(selectedSymbol)}/report`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ format: 'JSON' }),
                  });
                  notify('success', 'Laporan analis institusional berhasil disusun.');
                  await loadWorkspace(selectedSymbol);
                  return res;
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal menyusun laporan analis.');
                  return null;
                } finally {
                  setSaving(false);
                }
              }}
            />
          )}
          {activeSubmodule === 'archive' && <ArchiveView payload={workspacePayload} />}
        </>
      )}
    </div>
  );
}
