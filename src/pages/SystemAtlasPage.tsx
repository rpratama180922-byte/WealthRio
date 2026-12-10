import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { resolveApiUrl } from '../lib/apiClient.ts';
import { PageHeader, Panel, TableSkeleton } from '../components/ui/TerminalPrimitives.tsx';
import type {
  AtlasSectionId,
  ChangeImpactResult,
  SystemAtlasSnapshot,
} from '../lib/systemAtlasTypes.ts';
import {
  ATLAS_SECTIONS,
  searchSystemAtlas,
  type GlobalSearchHit,
} from '../modules/system-atlas/components/atlasUiUtils.tsx';
import {
  AtlasSectionDirectory,
  AtlasSectionExplorer,
  AtlasSectionOverview,
} from '../modules/system-atlas/components/AtlasOverviewAndModules.tsx';
import {
  AtlasSectionArchitecture,
  AtlasSectionDependencies,
  AtlasSectionWorkflows,
} from '../modules/system-atlas/components/AtlasArchitectureWorkflowsDeps.tsx';
import {
  AtlasSectionApis,
  AtlasSectionDatabase,
  AtlasSectionModels,
} from '../modules/system-atlas/components/AtlasApiDbModels.tsx';
import {
  AtlasSectionDataFlow,
  AtlasSectionDocumentation,
  AtlasSectionInfrastructure,
  AtlasSectionSecurity,
  AtlasSectionTracker,
  AtlasSectionVerification,
} from '../modules/system-atlas/components/AtlasOpsGovernanceTestingDocs.tsx';

function resolveSectionId(param?: string): AtlasSectionId {
  const clean = (param ?? '').trim().toLowerCase();
  const match = ATLAS_SECTIONS.find((s) => s.id === clean);
  return match ? match.id : 'overview';
}

export function SystemAtlasPage() {
  const { apiFetch, notify, workspaceUser } = useTerminal();
  const navigate = useNavigate();
  const { section: sectionParam } = useParams<{ section?: string }>();

  const activeSection = resolveSectionId(sectionParam);
  const activeMeta = ATLAS_SECTIONS.find((s) => s.id === activeSection) ?? ATLAS_SECTIONS[0];

  const [snapshot, setSnapshot] = useState<SystemAtlasSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [globalQuery, setGlobalQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  // Focus states across sections
  const [selectedModuleId, setSelectedModuleId] = useState<string>('M01');
  const [selectedSubmoduleId, setSelectedSubmoduleId] = useState<string | null>(null);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('WF-001');
  const [archLayerFocus, setArchLayerFocus] = useState<string | null>(null);
  const [impactTargetId, setImpactTargetId] = useState<string>('M06');
  const [dbFocusTable, setDbFocusTable] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiFetch<SystemAtlasSnapshot>('/api/system-atlas/snapshot');
      setSnapshot(data);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat System Atlas.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, notify]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handleResync = async () => {
    try {
      setSyncing(true);
      const res = await apiFetch<{ syncedAt: string; durationMs: number; snapshot: SystemAtlasSnapshot }>(
        '/api/system-atlas/sync',
        { method: 'POST' }
      );
      setSnapshot(res.snapshot);
      notify('success', `System Atlas disinkronkan ulang (${res.durationMs} ms).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyinkronkan System Atlas.');
    } finally {
      setSyncing(false);
    }
  };

  const navigateSection = useCallback(
    (sec: AtlasSectionId, focusId?: string) => {
      if (focusId) {
        if (sec === 'architecture') setArchLayerFocus(focusId);
        if (sec === 'dependencies') setImpactTargetId(focusId);
        if (sec === 'workflows') setSelectedWorkflowId(focusId);
        if (sec === 'database') setDbFocusTable(focusId);
        if (sec === 'explorer') {
          const [modId, subId] = focusId.split('::');
          if (modId) setSelectedModuleId(modId);
          setSelectedSubmoduleId(subId ?? null);
        }
      }
      navigate(sec === 'overview' ? '/system-atlas' : `/system-atlas/${sec}`);
    },
    [navigate]
  );

  const openModuleExplorer = useCallback(
    (moduleId: string, submoduleId?: string) => {
      setSelectedModuleId(moduleId);
      setSelectedSubmoduleId(submoduleId ?? null);
      navigate('/system-atlas/explorer');
    },
    [navigate]
  );

  const handleFetchImpact = useCallback(
    async (componentId: string): Promise<ChangeImpactResult | null> => {
      try {
        return await apiFetch<ChangeImpactResult>(
          `/api/system-atlas/dependencies/impact/${encodeURIComponent(componentId)}`
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal menghitung Change Impact.');
        return null;
      }
    },
    [apiFetch, notify]
  );

  const handleSaveAnnotation = useCallback(
    async (payload: {
      entityId: string;
      action: 'REVIEW_NOTE' | 'RISK_FLAG' | 'VERIFICATION_NOTE';
      note: string;
    }) => {
      try {
        const res = await apiFetch<{ annotations: SystemAtlasSnapshot['annotations'] }>(
          '/api/system-atlas/annotations',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        setSnapshot((prev) => (prev ? { ...prev, annotations: res.annotations } : prev));
        notify('success', `Anotasi untuk ${payload.entityId} tersimpan ke audit_logs.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal menyimpan anotasi.');
      }
    },
    [apiFetch, notify]
  );

  const handleExportAtlas = useCallback(
    async (format: 'json' | 'md') => {
      try {
        const url = resolveApiUrl(`/api/system-atlas/export?format=${format}`);
        const res = await fetch(url, {
          headers: {
            'X-Workspace-User': workspaceUser.id,
            'X-Workspace-Name': encodeURIComponent(workspaceUser.name),
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `WealthManagement_System_Atlas_${new Date().toISOString().slice(0, 10)}.${format}`;
        a.click();
        URL.revokeObjectURL(dlUrl);
        notify('success', `Ekspor System Atlas (.${format}) berhasil diunduh.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal mengekspor System Atlas.');
      }
    },
    [notify, workspaceUser]
  );

  const searchHits: GlobalSearchHit[] = useMemo(() => {
    if (!snapshot || !globalQuery.trim()) return [];
    return searchSystemAtlas(snapshot, globalQuery);
  }, [snapshot, globalQuery]);

  const handleSelectHit = (hit: GlobalSearchHit) => {
    setSearchOpen(false);
    setGlobalQuery('');
    navigateSection(hit.targetSection, hit.targetId);
  };

  return (
    <div className="space-y-4" data-testid="system-atlas-page">
      <PageHeader
        title="Wealth Management System Atlas"
        subtitle="Master Module Registry, 10-Layer Architecture, End-to-End Workflows, Dependency Impact & Governance Intelligence · Created by Rio Pratama"
        meta={
          snapshot
            ? [
                `${snapshot.metrics.totalModules} modul (${snapshot.metrics.totalSubmodules} submodul)`,
                `${snapshot.metrics.totalApiEndpoints} API`,
                `${snapshot.metrics.totalDbTables} tabel`,
                `Sync ${snapshot.generatedAt.slice(11, 19)} UTC`,
              ]
            : ['Memuat metadata...']
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Global Search Box */}
            <div className="relative w-56 sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Cari modul, API, tabel, WF..."
                aria-label="Global search System Atlas"
                className="wt-input w-full pl-8 text-xs"
              />
              {searchOpen && searchHits.length > 0 && (
                <div className="absolute right-0 left-0 sm:w-96 sm:right-0 sm:left-auto top-9 z-40 rounded-lg border border-[var(--wt-border-strong)] bg-[var(--wt-surface)] shadow-xl max-h-80 overflow-y-auto divide-y divide-[var(--wt-border)]">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onMouseDown={() => handleSelectHit(hit)}
                      className="w-full text-left px-3 py-2 hover:bg-[var(--wt-elevated)] transition-colors space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-[var(--wt-blue)]">
                        <span className="font-bold">{hit.kind}</span>
                        <span className="text-[var(--wt-muted)]">→ {hit.targetSection}</span>
                      </div>
                      <div className="text-xs font-semibold text-[var(--wt-text)] truncate">{hit.title}</div>
                      <div className="text-[11px] text-[var(--wt-muted)] truncate">{hit.subtitle}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleResync()}
              disabled={syncing || loading}
              className="wt-btn-secondary !h-8 !px-2.5 text-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{syncing ? 'Memindai...' : 'Sinkronkan Ulang'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportAtlas('md')}
              disabled={!snapshot}
              className="wt-btn-primary !h-8 !px-2.5 text-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ekspor .md</span>
            </button>
          </div>
        }
      />

      {/* Mobile / Tablet Section Selector */}
      <div className="lg:hidden">
        <select
          aria-label="Pilih Bagian System Atlas"
          value={activeSection}
          onChange={(e) => navigateSection(e.target.value as AtlasSectionId)}
          className="wt-input w-full text-xs font-semibold"
        >
          {ATLAS_SECTIONS.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.label}
            </option>
          ))}
        </select>
      </div>

      {/* Main Layout: Desktop 15-Section Sidebar + Active Section View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 sticky top-16">
          <Panel variant="default" className="overflow-hidden">
            <div className="px-3 py-2 border-b border-[var(--wt-border)] flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--wt-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--wt-blue)]" aria-hidden="true" />
              <span>Atlas Index (00–14)</span>
            </div>
            <nav aria-label="Navigasi Seksi System Atlas" className="p-1.5 space-y-0.5">
              {ATLAS_SECTIONS.map((sec) => {
                const active = sec.id === activeSection;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => navigateSection(sec.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-[11.5px] transition-colors truncate ${
                      active
                        ? 'bg-[var(--wt-blue-fill)] text-white font-semibold'
                        : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)] hover:bg-[var(--wt-elevated)]/70'
                    }`}
                    title={sec.label}
                  >
                    {sec.shortLabel}
                  </button>
                );
              })}
            </nav>
          </Panel>
        </aside>

        <main className="lg:col-span-9 xl:col-span-10 space-y-3 min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div>
              <h2 className="font-heading text-sm sm:text-base font-semibold text-[var(--wt-text)]">
                {activeMeta.label}
              </h2>
              <p className="text-[11.5px] text-[var(--wt-muted)]">{activeMeta.subtitle}</p>
            </div>
          </div>

          {loading || !snapshot ? (
            <Panel className="overflow-hidden">
              <TableSkeleton rows={8} cols={5} />
            </Panel>
          ) : activeSection === 'overview' ? (
            <AtlasSectionOverview
              snapshot={snapshot}
              onNavigateSection={navigateSection}
              onOpenModule={openModuleExplorer}
            />
          ) : activeSection === 'directory' ? (
            <AtlasSectionDirectory snapshot={snapshot} onOpenModule={openModuleExplorer} />
          ) : activeSection === 'explorer' ? (
            <AtlasSectionExplorer
              snapshot={snapshot}
              selectedModuleId={selectedModuleId}
              selectedSubmoduleId={selectedSubmoduleId}
              onSelectModule={setSelectedModuleId}
              onSelectSubmodule={setSelectedSubmoduleId}
              onNavigateSection={navigateSection}
              onSaveAnnotation={handleSaveAnnotation}
            />
          ) : activeSection === 'architecture' ? (
            <AtlasSectionArchitecture
              snapshot={snapshot}
              initialLayer={archLayerFocus}
              onOpenModule={openModuleExplorer}
            />
          ) : activeSection === 'workflows' ? (
            <AtlasSectionWorkflows
              snapshot={snapshot}
              selectedWorkflowId={selectedWorkflowId}
              onSelectWorkflow={setSelectedWorkflowId}
              onOpenModule={openModuleExplorer}
            />
          ) : activeSection === 'dependencies' ? (
            <AtlasSectionDependencies
              snapshot={snapshot}
              initialComponentId={impactTargetId}
              onFetchImpact={handleFetchImpact}
              onOpenModule={openModuleExplorer}
            />
          ) : activeSection === 'apis' ? (
            <AtlasSectionApis snapshot={snapshot} onOpenModule={openModuleExplorer} />
          ) : activeSection === 'database' ? (
            <AtlasSectionDatabase snapshot={snapshot} focusTable={dbFocusTable} />
          ) : activeSection === 'models' ? (
            <AtlasSectionModels snapshot={snapshot} />
          ) : activeSection === 'data-flow' ? (
            <AtlasSectionDataFlow snapshot={snapshot} />
          ) : activeSection === 'security' ? (
            <AtlasSectionSecurity snapshot={snapshot} />
          ) : activeSection === 'tracker' ? (
            <AtlasSectionTracker snapshot={snapshot} onOpenModule={openModuleExplorer} />
          ) : activeSection === 'verification' ? (
            <AtlasSectionVerification snapshot={snapshot} />
          ) : activeSection === 'infrastructure' ? (
            <AtlasSectionInfrastructure snapshot={snapshot} />
          ) : (
            <AtlasSectionDocumentation snapshot={snapshot} onExportAtlas={handleExportAtlas} />
          )}
        </main>
      </div>
    </div>
  );
}
