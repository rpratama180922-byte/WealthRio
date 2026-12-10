import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FolderTree,
  GitFork,
  Layers,
  MessageSquarePlus,
  Search,
} from 'lucide-react';
import {
  EmptyState,
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  type FinancialColumn,
} from '../../../components/ui/TerminalPrimitives.tsx';
import type {
  AtlasSectionId,
  ImplementationStatus,
  SystemAtlasSnapshot,
  SystemModule,
  SystemSubmodule,
} from '../../../lib/systemAtlasTypes.ts';
import { AtlasStatusBadge } from './atlasUiUtils.tsx';

// ============================================================================
// 00. SYSTEM OVERVIEW
// ============================================================================
export function AtlasSectionOverview({
  snapshot,
  onNavigateSection,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  onNavigateSection: (sec: AtlasSectionId, focusId?: string) => void;
  onOpenModule: (moduleId: string, submoduleId?: string) => void;
}) {
  const m = snapshot.metrics;
  const distEntries = (Object.entries(m.statusDistribution) as Array<[ImplementationStatus, number]>)
    .filter(([, count]) => count > 0);

  const layerModuleCounts = useMemo(() => {
    return snapshot.architectureLayers.map((layer) => ({
      ...layer,
      nodeCount: snapshot.architectureNodes.filter((n) => n.layer === layer.layerId).length,
      moduleCount: snapshot.modules.filter((mod) => mod.layers.includes(layer.layerId)).length,
    }));
  }, [snapshot]);

  return (
    <div className="space-y-4">
      <MetricStrip
        testId="atlas-overview-metrics"
        columns={6}
        items={[
          {
            label: 'Master Modules',
            value: `${m.totalModules}`,
            subValue: `${m.totalSubmodules} submodul terdaftar`,
          },
          {
            label: 'Submodul Terverifikasi',
            value: `${m.verifiedSubmodules + m.partiallyVerifiedSubmodules}`,
            subValue: `${m.verifiedSubmodules} verified · ${m.partiallyVerifiedSubmodules} partial`,
            tone: 'positive',
          },
          {
            label: 'Degraded & Planned',
            value: `${m.degradedSubmodules} / ${m.plannedSubmodules}`,
            subValue: `${m.degradedSubmodules} degraded · ${m.plannedSubmodules} planned`,
            tone: m.degradedSubmodules > 0 ? 'warning' : 'neutral',
          },
          {
            label: 'API & UI Routes',
            value: `${m.totalApiEndpoints} API`,
            subValue: `${m.mappedUiRoutes}/${m.totalUiRoutes} rute UI terpetakan`,
          },
          {
            label: 'Database & Models',
            value: `${m.totalDbTables} Tabel`,
            subValue: `${m.totalModels} model · ${m.totalPythonModules} Python`,
          },
          {
            label: 'Tests & Docs',
            value: `${m.totalTestCases} Kasus`,
            subValue: `${m.totalTestFiles} berkas uji · ${m.totalDocs} docs`,
            tone: 'positive',
          },
        ]}
      />

      {/* Runtime Truth Strip */}
      <Panel variant="default" className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--wt-border)]">
          <div className="text-xs font-semibold text-[var(--wt-text)]">
            Kondisi Runtime Aktual & Kejujuran Sistem
          </div>
          <span className="font-mono text-[11px] text-[var(--wt-muted)] tabular-nums">
            Scan {snapshot.scannerMode} · {snapshot.reconciliationDurationMs} ms · {snapshot.metrics.scannedFilesCount} berkas dipindai
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-3 text-xs">
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--wt-muted)] font-semibold">Database Backend</div>
            <div className="font-mono text-xs font-semibold text-[var(--wt-text)] mt-1">{snapshot.runtimeEnvironment.dbMode}</div>
            <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">
              {snapshot.tables.filter((t) => t.inMockDb).length}/{snapshot.tables.length} tabel ada di MockDb
            </div>
          </div>
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--wt-muted)] font-semibold">Strict Auth Mode</div>
            <div className={`font-mono text-xs font-semibold mt-1 ${snapshot.runtimeEnvironment.strictAuthEnabled ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#92400E] dark:text-[#F59E0B]'}`}>
              REQUIRE_STRICT_AUTH={String(snapshot.runtimeEnvironment.strictAuthEnabled)}
            </div>
            <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">
              {snapshot.runtimeEnvironment.strictAuthEnabled ? 'Bearer JWT wajib' : 'Fallback X-Workspace-User aktif untuk preview'}
            </div>
          </div>
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--wt-muted)] font-semibold">Gemini GenAI Integration</div>
            <div className={`font-mono text-xs font-semibold mt-1 ${snapshot.runtimeEnvironment.geminiConfigured ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#92400E] dark:text-[#F59E0B]'}`}>
              {snapshot.runtimeEnvironment.geminiConfigured ? 'Terkonfigurasi' : 'Fallback Deterministik Aktif'}
            </div>
            <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">Kunci API hanya dibaca di server process.env</div>
          </div>
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--wt-muted)] font-semibold">Python Computational Runtime</div>
            <div className={`font-mono text-xs font-semibold mt-1 ${snapshot.runtimeEnvironment.pythonAvailable ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
              {snapshot.runtimeEnvironment.pythonAvailable ? snapshot.runtimeEnvironment.pythonVersion : 'Tidak tersedia'}
            </div>
            <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">
              Node {snapshot.runtimeEnvironment.nodeVersion} · {m.totalPythonModules} file Python
            </div>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Status Distribution & 10-Layer Chain */}
        <Panel className="xl:col-span-7 overflow-hidden">
          <SectionHeader
            title="Distribusi Status Submodul & Rantai Arsitektur 10-Lapisan"
            meta={[`${m.totalSubmodules} submodul`, `${snapshot.architectureLayers.length} lapisan`]}
            actions={
              <button
                type="button"
                onClick={() => onNavigateSection('architecture')}
                className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buka Diagram Arsitektur</span>
              </button>
            }
          />
          <div className="p-3 sm:p-4 space-y-4">
            {/* Distribution Stacked Bar */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-[var(--wt-muted)] mb-1.5">
                <span>Komposisi Jujur ({m.totalSubmodules} Submodul)</span>
                <span className="font-mono tabular-nums">
                  {Math.round(((m.verifiedSubmodules + m.partiallyVerifiedSubmodules) / Math.max(1, m.totalSubmodules)) * 100)}% terverifikasi / parsial
                </span>
              </div>
              <div className="w-full h-3 rounded overflow-hidden bg-[var(--wt-bg)] border border-[var(--wt-border)] flex">
                {distEntries.map(([st, cnt]) => {
                  const pct = (cnt / Math.max(1, m.totalSubmodules)) * 100;
                  const bg =
                    st === 'VERIFIED'
                      ? 'bg-[#16A34A]'
                      : st === 'PARTIALLY_VERIFIED'
                        ? 'bg-[#3B82F6]'
                        : st === 'IMPLEMENTED'
                          ? 'bg-[#64748B]'
                          : st === 'DEGRADED'
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#94A3B8]/40';
                  return (
                    <div
                      key={st}
                      style={{ width: `${pct}%` }}
                      className={bg}
                      title={`${st}: ${cnt} submodul (${pct.toFixed(1)}%)`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2.5 text-[11px]">
                {distEntries.map(([st, cnt]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onNavigateSection('tracker')}
                    className="inline-flex items-center gap-1.5 text-[var(--wt-text)] hover:text-[var(--wt-blue)]"
                  >
                    <AtlasStatusBadge status={st} />
                    <span className="font-mono tabular-nums font-semibold">{cnt}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 10-Layer Chain */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--wt-border)]">
              <div className="text-[11px] font-semibold text-[var(--wt-muted)] uppercase tracking-wider">
                Aliran Lapisan Arsitektur End-to-End
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {layerModuleCounts.map((layer) => (
                  <button
                    key={layer.layerId}
                    type="button"
                    onClick={() => onNavigateSection('architecture', layer.layerId)}
                    className="flex items-center justify-between gap-2 p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] hover:border-[var(--wt-blue)] text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-[var(--wt-text)] truncate">{layer.name}</div>
                      <div className="text-[10.5px] text-[var(--wt-muted)] truncate">{layer.description}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[10.5px] text-[var(--wt-muted)] shrink-0">
                      {layer.nodeCount} node · {layer.moduleCount} mod
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Panel>

        {/* System Alerts Panel */}
        <Panel className="xl:col-span-5 overflow-hidden">
          <SectionHeader
            title="Peringatan Audit & Celah Kejujuran Sistem"
            meta={[`${snapshot.alerts.length} temuan aktif`]}
          />
          <div className="divide-y divide-[var(--wt-border)] max-h-[460px] overflow-y-auto">
            {snapshot.alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--wt-muted)] flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                <span>Tidak ada anomali atau unmapped item terdeteksi.</span>
              </div>
            ) : (
              snapshot.alerts.map((al) => {
                const sevColor =
                  al.severity === 'HIGH'
                    ? 'text-[#B91C1C] dark:text-[#F87171]'
                    : al.severity === 'MEDIUM'
                      ? 'text-[#92400E] dark:text-[#F59E0B]'
                      : 'text-[var(--wt-blue)]';
                return (
                  <button
                    key={al.alertId}
                    type="button"
                    onClick={() => onNavigateSection(al.targetSection)}
                    className="w-full text-left p-3 hover:bg-[var(--wt-elevated)]/60 transition-colors flex items-start gap-2.5"
                  >
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${sevColor}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-mono text-[10px] font-bold uppercase ${sevColor}`}>
                          {al.severity} · {al.category.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--wt-muted)] truncate">{al.componentRef}</span>
                      </div>
                      <div className="text-xs font-semibold text-[var(--wt-text)]">{al.title}</div>
                      <p className="text-[11px] text-[var(--wt-muted)] leading-snug">{al.description}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--wt-muted)] shrink-0 mt-1" aria-hidden="true" />
                  </button>
                );
              })
            )}
          </div>
        </Panel>
      </div>

      {/* Quick Core Modules Entry */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Pintasan Modul Utama & Kesenjangan Kesiapan"
          meta={[`${snapshot.modules.length} modul terdaftar`]}
          actions={
            <button
              type="button"
              onClick={() => onNavigateSection('directory')}
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              Lihat Direktori Penuh
            </button>
          }
        />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-px bg-[var(--wt-border)]">
          {snapshot.modules.slice(0, 12).map((mod) => (
            <button
              key={mod.moduleId}
              type="button"
              onClick={() => onOpenModule(mod.moduleId)}
              className="bg-[var(--wt-surface)] hover:bg-[var(--wt-elevated)]/70 p-3 text-left transition-colors flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[var(--wt-blue)]">{mod.moduleId}</span>
                  <AtlasStatusBadge status={mod.status} />
                </div>
                <div className="text-xs font-semibold text-[var(--wt-text)] line-clamp-1">{mod.name}</div>
                <div className="text-[11px] text-[var(--wt-muted)] line-clamp-2">{mod.description}</div>
              </div>
              <div className="text-[10.5px] font-mono text-[var(--wt-muted)] tabular-nums">
                {mod.submodules.length} submodul · {mod.apiEndpoints.length} API · {mod.databaseTables.length} tabel
              </div>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ============================================================================
// 01. MASTER MODULE DIRECTORY
// ============================================================================
export function AtlasSectionDirectory({
  snapshot,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  onOpenModule: (moduleId: string, submoduleId?: string) => void;
}) {
  const [domainFilter, setDomainFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredModules = useMemo(() => {
    return snapshot.modules.filter((m) => {
      if (domainFilter !== 'ALL' && m.domain !== domainFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      return true;
    });
  }, [snapshot.modules, domainFilter, statusFilter]);

  const columns: FinancialColumn<SystemModule>[] = [
    {
      key: 'moduleId',
      label: 'Kode',
      sticky: true,
      sortValue: (r) => r.moduleId,
      render: (r) => <span className="font-mono font-bold text-[var(--wt-blue)]">{r.moduleId}</span>,
    },
    {
      key: 'name',
      label: 'Nama Modul',
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="min-w-[200px]">
          <div className="font-semibold text-[var(--wt-text)]">{r.name}</div>
          <div className="text-[10.5px] text-[var(--wt-muted)]">{r.category} · {r.owner}</div>
        </div>
      ),
    },
    {
      key: 'domain',
      label: 'Domain',
      sortValue: (r) => r.domain,
      render: (r) => <span className="text-[11px] text-[var(--wt-text)]">{r.domain}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortValue: (r) => r.status,
      render: (r) => <AtlasStatusBadge status={r.status} />,
    },
    {
      key: 'submodules',
      label: 'Submodul',
      align: 'right',
      sortValue: (r) => r.submodules.length,
      render: (r) => {
        const planned = r.submodules.filter((s) => s.status === 'PLANNED').length;
        return (
          <span className="font-mono tabular-nums text-[var(--wt-text)]">
            {r.submodules.length}
            {planned > 0 && <span className="text-[var(--wt-muted)]"> ({planned} planned)</span>}
          </span>
        );
      },
    },
    {
      key: 'routes',
      label: 'Rute UI',
      sortValue: (r) => r.routes.join(','),
      render: (r) => (
        <span className="font-mono text-[11px] text-[var(--wt-muted)]">
          {r.routes.slice(0, 2).join(', ') || 'Backend / Engine'}
        </span>
      ),
    },
    {
      key: 'assets',
      label: 'API · DB · Test',
      align: 'right',
      sortValue: (r) => r.apiEndpoints.length + r.databaseTables.length,
      render: (r) => (
        <span className="font-mono tabular-nums text-[11px] text-[var(--wt-muted)]">
          {r.apiEndpoints.length} · {r.databaseTables.length} · {r.testReferences.length}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <Panel variant="default" className="p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Domain Modul"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="wt-input text-xs"
          >
            <option value="ALL">Semua Domain ({snapshot.modules.length})</option>
            <option value="Core Product">Core Product (M01–M12)</option>
            <option value="Phase 3 Institutional">Phase 3 Institutional (P3-M01–P3-M10)</option>
            <option value="Platform & Quant Core">Platform & Quant Core</option>
          </select>
          <select
            aria-label="Filter Status Modul"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="wt-input text-xs"
          >
            <option value="ALL">Semua Status</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="PARTIALLY_VERIFIED">PARTIALLY VERIFIED</option>
            <option value="IMPLEMENTED">IMPLEMENTED</option>
            <option value="DEGRADED">DEGRADED</option>
            <option value="PLANNED">PLANNED</option>
          </select>
        </div>
        <span className="text-[11px] text-[var(--wt-muted)]">
          Klik baris modul untuk membuka Explorer detail lengkap.
        </span>
      </Panel>

      <Panel className="overflow-hidden">
        <SectionHeader
          title="Direktori Master Modul Wealth Management"
          meta={[`${filteredModules.length} modul tampil`, `${filteredModules.reduce((a, b) => a + b.submodules.length, 0)} submodul`]}
        />
        <FinancialTable
          testId="atlas-directory-table"
          rows={filteredModules}
          columns={columns}
          rowKey={(r) => r.moduleId}
          searchPlaceholder="Cari kode, nama modul, tabel DB, atau file..."
          searchFilter={(r, q) =>
            r.moduleId.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.routes.some((rt) => rt.toLowerCase().includes(q)) ||
            r.databaseTables.some((tb) => tb.toLowerCase().includes(q)) ||
            r.frontendFiles.some((f) => f.toLowerCase().includes(q)) ||
            r.backendFiles.some((f) => f.toLowerCase().includes(q))
          }
          onRowClick={(r) => onOpenModule(r.moduleId)}
          maxHeightClass="max-h-[600px]"
          exportFileName="WealthManagement_Master_Modules"
        />
      </Panel>
    </div>
  );
}

// ============================================================================
// 02. MODULE & SUBMODULE EXPLORER
// ============================================================================
export function AtlasSectionExplorer({
  snapshot,
  selectedModuleId,
  selectedSubmoduleId,
  onSelectModule,
  onSelectSubmodule,
  onNavigateSection,
  onSaveAnnotation,
}: {
  snapshot: SystemAtlasSnapshot;
  selectedModuleId: string;
  selectedSubmoduleId: string | null;
  onSelectModule: (moduleId: string) => void;
  onSelectSubmodule: (submoduleId: string | null) => void;
  onNavigateSection: (sec: AtlasSectionId, focusId?: string) => void;
  onSaveAnnotation: (payload: { entityId: string; action: 'REVIEW_NOTE' | 'RISK_FLAG' | 'VERIFICATION_NOTE'; note: string }) => Promise<void>;
}) {
  const [treeQuery, setTreeQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([selectedModuleId]));
  const [noteAction, setNoteAction] = useState<'REVIEW_NOTE' | 'RISK_FLAG' | 'VERIFICATION_NOTE'>('REVIEW_NOTE');
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const activeModule = useMemo(
    () => snapshot.modules.find((m) => m.moduleId === selectedModuleId) ?? snapshot.modules[0],
    [snapshot.modules, selectedModuleId]
  );

  const activeSubmodule: SystemSubmodule | null = useMemo(() => {
    if (!activeModule || !selectedSubmoduleId) return null;
    return activeModule.submodules.find((s) => s.submoduleId === selectedSubmoduleId) ?? null;
  }, [activeModule, selectedSubmoduleId]);

  const filteredTree = useMemo(() => {
    const q = treeQuery.trim().toLowerCase();
    if (!q) return snapshot.modules;
    return snapshot.modules.filter(
      (m) =>
        m.moduleId.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.submodules.some((s) => s.submoduleId.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
    );
  }, [snapshot.modules, treeQuery]);

  const toggleExpand = (modId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(modId)) next.delete(modId);
      else next.add(modId);
      return next;
    });
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !activeModule) return;
    setSavingNote(true);
    try {
      const targetId = activeSubmodule ? activeSubmodule.submoduleId : activeModule.moduleId;
      await onSaveAnnotation({ entityId: targetId, action: noteAction, note: noteText.trim() });
      setNoteText('');
    } finally {
      setSavingNote(false);
    }
  };

  const entityAnnotations = useMemo(() => {
    if (!activeModule) return [];
    const targetIds = new Set([activeModule.moduleId, ...activeModule.submodules.map((s) => s.submoduleId)]);
    return snapshot.annotations.filter((a) => targetIds.has(a.entityId));
  }, [snapshot.annotations, activeModule]);

  if (!activeModule) {
    return <EmptyState title="Tidak ada modul" description="Catalog modul kosong." />;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Split Tree */}
      <Panel className="lg:col-span-4 overflow-hidden">
        <SectionHeader title="Pohon Modul & Submodul" meta={[`${filteredTree.length} modul`]} />
        <div className="p-2.5 border-b border-[var(--wt-border)]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={treeQuery}
              onChange={(e) => setTreeQuery(e.target.value)}
              placeholder="Filter pohon modul/submodul..."
              aria-label="Filter pohon modul"
              className="wt-input w-full pl-8 text-xs"
            />
          </div>
        </div>
        <div className="max-h-[680px] overflow-y-auto divide-y divide-[var(--wt-border)]/60">
          {filteredTree.map((mod) => {
            const isOpen = expanded.has(mod.moduleId) || Boolean(treeQuery.trim());
            const isSelected = mod.moduleId === activeModule.moduleId && !activeSubmodule;
            return (
              <div key={mod.moduleId} className="bg-[var(--wt-surface)]">
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-2 text-xs ${
                    isSelected ? 'bg-[var(--wt-blue)]/10 text-[var(--wt-blue)]' : 'hover:bg-[var(--wt-elevated)]/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(mod.moduleId)}
                    aria-label={`Toggle submodul ${mod.moduleId}`}
                    className="p-0.5 text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
                  >
                    {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule(mod.moduleId);
                      onSelectSubmodule(null);
                      setExpanded((prev) => new Set(prev).add(mod.moduleId));
                    }}
                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium">
                      <span className="font-mono font-bold mr-1.5">{mod.moduleId}</span>
                      {mod.name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--wt-muted)] shrink-0">
                      {mod.submodules.length}
                    </span>
                  </button>
                </div>

                {isOpen && (
                  <div className="pl-7 pr-2 pb-1.5 space-y-0.5 bg-[var(--wt-bg)]/50">
                    {mod.submodules.map((sub) => {
                      const subSelected = activeSubmodule?.submoduleId === sub.submoduleId;
                      return (
                        <button
                          key={sub.submoduleId}
                          type="button"
                          onClick={() => {
                            onSelectModule(mod.moduleId);
                            onSelectSubmodule(sub.submoduleId);
                          }}
                          className={`w-full text-left px-2 py-1 rounded text-[11px] flex items-center justify-between gap-1.5 ${
                            subSelected
                              ? 'bg-[var(--wt-blue-fill)] text-white font-medium'
                              : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)] hover:bg-[var(--wt-elevated)]/60'
                          }`}
                        >
                          <span className="truncate">
                            <span className="font-mono mr-1">{sub.submoduleId}</span>
                            {sub.name}
                          </span>
                          <span className="font-mono text-[9.5px] opacity-85 shrink-0">
                            {sub.status === 'PLANNED' ? 'PLAN' : sub.status === 'DEGRADED' ? 'DEG' : sub.status === 'VERIFIED' ? 'OK' : 'PART'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Right Detail Inspector */}
      <div className="lg:col-span-8 space-y-4 min-w-0">
        <Panel className="p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--wt-border)]">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--wt-muted)]">
                <span className="font-bold text-[var(--wt-blue)]">
                  {activeSubmodule ? `${activeModule.moduleId} › ${activeSubmodule.submoduleId}` : activeModule.moduleId}
                </span>
                <span>·</span>
                <span>{activeModule.domain}</span>
                <span>·</span>
                <span>{activeModule.owner}</span>
              </div>
              <h2 className="font-heading text-base font-semibold text-[var(--wt-text)]">
                {activeSubmodule ? activeSubmodule.name : activeModule.name}
              </h2>
              <p className="text-xs text-[var(--wt-muted)] leading-relaxed">
                {activeSubmodule ? activeSubmodule.description : activeModule.description}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <AtlasStatusBadge status={activeSubmodule ? activeSubmodule.status : activeModule.status} />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onNavigateSection('dependencies', activeModule.moduleId)}
                  className="wt-btn-secondary !h-7 !px-2 text-[11px]"
                >
                  <GitFork className="w-3 h-3" aria-hidden="true" />
                  <span>Impact Analysis</span>
                </button>
                {activeSubmodule && (
                  <button
                    type="button"
                    onClick={() => onSelectSubmodule(null)}
                    className="wt-btn-secondary !h-7 !px-2 text-[11px]"
                  >
                    Kembali ke Induk {activeModule.moduleId}
                  </button>
                )}
              </div>
            </div>
          </div>

          {activeSubmodule ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Functional Scope</div>
                  <p className="text-[var(--wt-text)]">{activeSubmodule.functionalScope}</p>
                </div>
                <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Processing Logic</div>
                  <p className="text-[var(--wt-text)]">{activeSubmodule.processingLogic}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <DetailListCard title="User Inputs" items={activeSubmodule.userInputs} />
                <DetailListCard title="Outputs & Artifacts" items={activeSubmodule.outputs} />
                <DetailListCard title="UI Routes" items={activeSubmodule.routes} mono />
                <DetailListCard title="API Endpoints" items={activeSubmodule.apiEndpoints} mono />
                <DetailListCard title="Frontend Files" items={activeSubmodule.frontendFiles} mono />
                <DetailListCard title="Backend & Engine Files" items={[...activeSubmodule.backendFiles, ...activeSubmodule.engineFiles]} mono />
                <DetailListCard title="Database Tables" items={activeSubmodule.databaseTables} mono />
                <DetailListCard title="Test & Workflow Refs" items={[...activeSubmodule.testReferences, ...activeSubmodule.workflowIds]} mono />
              </div>

              {(activeSubmodule.knownIssues.length > 0 || activeSubmodule.futureImprovements.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <DetailListCard title="Known Issues / Honest Gaps" items={activeSubmodule.knownIssues} />
                  <DetailListCard title="Future Improvements" items={activeSubmodule.futureImprovements} />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Business Purpose</div>
                <p className="text-[var(--wt-text)]">{activeModule.businessPurpose}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <DetailListCard title="Architecture Layers" items={activeModule.layers} mono />
                <DetailListCard title="UI Routes" items={activeModule.routes} mono />
                <DetailListCard title="Frontend Files" items={activeModule.frontendFiles} mono />
                <DetailListCard title="Backend Files" items={activeModule.backendFiles} mono />
                <DetailListCard title="Computational Engines & AI" items={[...activeModule.engineFiles, ...activeModule.aiServiceFiles]} mono />
                <DetailListCard title="API Endpoints" items={activeModule.apiEndpoints} mono />
                <DetailListCard title="Database Tables" items={activeModule.databaseTables} mono />
                <DetailListCard title="Model & Workflow Links" items={[...activeModule.modelIds, ...activeModule.workflowIds, ...activeModule.dependencies]} mono />
                <DetailListCard title="Tests & Documentation" items={[...activeModule.testReferences, ...activeModule.docReferences]} mono />
                <DetailListCard title="Security & Verification Evidence" items={[...activeModule.securityNotes, ...activeModule.verificationEvidence]} />
              </div>

              {activeModule.limitations.length > 0 && (
                <DetailListCard title="Keterbatasan & Catatan Kejujuran" items={activeModule.limitations} />
              )}

              {/* Submodules Summary Table */}
              <div className="pt-2 border-t border-[var(--wt-border)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-xs font-semibold text-[var(--wt-text)]">
                    Daftar Submodul ({activeModule.submodules.length})
                  </span>
                  <span className="text-[11px] text-[var(--wt-muted)]">Klik submodul untuk melihat 20+ atribut detailnya</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeModule.submodules.map((sub) => (
                    <button
                      key={sub.submoduleId}
                      type="button"
                      onClick={() => onSelectSubmodule(sub.submoduleId)}
                      className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] hover:border-[var(--wt-blue)] text-left transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[var(--wt-blue)]">{sub.submoduleId}</span>
                        <AtlasStatusBadge status={sub.status} />
                      </div>
                      <div className="text-xs font-semibold text-[var(--wt-text)]">{sub.name}</div>
                      <div className="text-[11px] text-[var(--wt-muted)] line-clamp-2">{sub.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Panel>

        {/* Operator Annotations (Audit Trail Persisted) */}
        <Panel className="p-4 space-y-3">
          <SectionHeader
            title={`Anotasi Operator & Jejak Audit (${activeSubmodule ? activeSubmodule.submoduleId : activeModule.moduleId})`}
            meta={[`${entityAnnotations.length} catatan tersimpan di audit_logs`]}
          />
          <form onSubmit={handleSubmitNote} className="flex flex-col sm:flex-row gap-2">
            <select
              aria-label="Jenis anotasi"
              value={noteAction}
              onChange={(e) => setNoteAction(e.target.value as 'REVIEW_NOTE' | 'RISK_FLAG' | 'VERIFICATION_NOTE')}
              className="wt-input text-xs sm:w-44"
            >
              <option value="REVIEW_NOTE">Review Note</option>
              <option value="VERIFICATION_NOTE">Verification Note</option>
              <option value="RISK_FLAG">Risk Flag</option>
            </select>
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Tambahkan catatan audit teknis atau status verifikasi..."
              aria-label="Isi catatan operator"
              className="wt-input flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={savingNote || noteText.trim().length < 3}
              className="wt-btn-primary !h-8 !px-3 text-xs shrink-0 disabled:opacity-50"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savingNote ? 'Menyimpan...' : 'Simpan Anotasi'}</span>
            </button>
          </form>

          {entityAnnotations.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {entityAnnotations.map((an) => (
                <div
                  key={an.id}
                  className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] text-xs flex flex-wrap items-start justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-mono text-[10.5px] text-[var(--wt-blue)] font-semibold">
                      {an.entityId} · {an.action} · {an.actor}
                    </div>
                    <div className="text-[var(--wt-text)]">{an.note}</div>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--wt-muted)]">
                    {an.createdAt.slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function DetailListCard({
  title,
  items,
  mono = false,
}: {
  title: string;
  items: string[];
  mono?: boolean;
}) {
  return (
    <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--wt-muted)] flex items-center justify-between">
        <span>{title}</span>
        <span className="font-mono tabular-nums">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <div className="text-[11px] text-[var(--wt-muted)] italic">Tidak ada item terdaftar pada scope ini.</div>
      ) : (
        <ul className="space-y-1 max-h-36 overflow-y-auto">
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className={`text-[11px] text-[var(--wt-text)] break-words flex items-start gap-1.5 ${
                mono ? 'font-mono' : ''
              }`}
            >
              {mono ? (
                <FileCode2 className="w-3 h-3 text-[var(--wt-muted)] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <FolderTree className="w-3 h-3 text-[var(--wt-muted)] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
