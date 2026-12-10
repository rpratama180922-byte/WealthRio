import React, { useMemo, useState } from 'react';
import { Database, KeyRound, ShieldAlert } from 'lucide-react';
import {
  FinancialTable,
  Panel,
  SectionHeader,
  StatusTextBadge,
  type FinancialColumn,
} from '../../../components/ui/TerminalPrimitives.tsx';
import type {
  AtlasModelEntry,
  DiscoveredApiEndpoint,
  DiscoveredDbTable,
  SystemAtlasSnapshot,
} from '../../../lib/systemAtlasTypes.ts';
import { AtlasStatusBadge } from './atlasUiUtils.tsx';

// ============================================================================
// 06. API & INTEGRATION REGISTRY
// ============================================================================
export function AtlasSectionApis({
  snapshot,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  onOpenModule: (moduleId: string) => void;
}) {
  const [authFilter, setAuthFilter] = useState<string>('ALL');
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  const filteredApis = useMemo(() => {
    return snapshot.apis.filter((a) => {
      if (authFilter !== 'ALL' && a.authMode !== authFilter) return false;
      if (moduleFilter !== 'ALL' && a.moduleId !== moduleFilter) return false;
      return true;
    });
  }, [snapshot.apis, authFilter, moduleFilter]);

  const apiColumns: FinancialColumn<DiscoveredApiEndpoint>[] = [
    {
      key: 'method',
      label: 'Method',
      sticky: true,
      sortValue: (r) => r.method,
      render: (r) => {
        const cls =
          r.method === 'GET'
            ? 'text-[#166534] dark:text-[#22C55E]'
            : r.method === 'POST'
              ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
              : r.method === 'DELETE'
                ? 'text-[#B91C1C] dark:text-[#F87171]'
                : 'text-[#92400E] dark:text-[#F59E0B]';
        return <span className={`font-mono font-bold ${cls}`}>{r.method}</span>;
      },
    },
    {
      key: 'fullPath',
      label: 'Endpoint Path',
      sortValue: (r) => r.fullPath,
      render: (r) => <span className="font-mono text-[11px] text-[var(--wt-text)]">{r.fullPath}</span>,
    },
    {
      key: 'moduleId',
      label: 'Modul',
      sortValue: (r) => r.moduleId,
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenModule(r.moduleId);
          }}
          className="font-mono text-[11px] text-[var(--wt-blue)] hover:underline"
        >
          {r.moduleId}
        </button>
      ),
    },
    {
      key: 'authMode',
      label: 'Auth Mode',
      sortValue: (r) => r.authMode,
      render: (r) => (
        <StatusTextBadge
          label={r.authMode}
          tone={r.authMode === 'REQUIRE_AUTH' ? 'positive' : r.authMode === 'OPTIONAL_AUTH' ? 'info' : 'warning'}
        />
      ),
    },
    {
      key: 'validation',
      label: 'Zod · RateLimit',
      sortValue: (r) => `${r.hasZodValidation}`,
      render: (r) => (
        <span className="font-mono text-[11px] text-[var(--wt-muted)]">
          {r.hasZodValidation ? 'Zod/Read' : 'No Zod'} · {r.rateLimited ? '360/min' : 'Bypass'}
        </span>
      ),
    },
    {
      key: 'tables',
      label: 'DB Tables Touched',
      sortValue: (r) => r.dbTablesTouched.join(','),
      render: (r) => (
        <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">
          {r.dbTablesTouched.slice(0, 3).join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'sourceFile',
      label: 'Sumber Route',
      sortValue: (r) => r.sourceFile,
      render: (r) => <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">{r.sourceFile}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Integrations Grid */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Integrasi Eksternal & Internal Runtime"
          meta={[`${snapshot.integrations.length} integrasi`, 'Kunci API tidak pernah diekspos nilainya']}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-[var(--wt-border)]">
          {snapshot.integrations.map((intg) => (
            <div key={intg.integrationId} className="bg-[var(--wt-surface)] p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10.5px] text-[var(--wt-blue)] font-semibold">{intg.integrationId}</div>
                  <div className="font-semibold text-[var(--wt-text)]">{intg.name}</div>
                </div>
                <AtlasStatusBadge status={intg.status} />
              </div>
              <p className="text-[11px] text-[var(--wt-muted)] leading-snug">{intg.purpose}</p>
              <div className="space-y-1 text-[11px] pt-1 border-t border-[var(--wt-border)]/70">
                <div>
                  <span className="text-[var(--wt-muted)]">Env Keys: </span>
                  <span className="font-mono text-[var(--wt-text)]">
                    {intg.envVariables.length > 0 ? intg.envVariables.join(', ') : 'Tidak butuh key'}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--wt-muted)]">Fallback: </span>
                  <span className="text-[var(--wt-text)]">{intg.fallbackBehavior}</span>
                </div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Timeout: {intg.timeoutSpec} · Health: {intg.healthCheckEndpoint ?? 'N/A'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* API Endpoints Table */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Express API Endpoint Registry"
          meta={[`${filteredApis.length} dari ${snapshot.apis.length} endpoint terdeteksi`]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter Auth Mode API"
                value={authFilter}
                onChange={(e) => setAuthFilter(e.target.value)}
                className="wt-input text-xs"
              >
                <option value="ALL">Semua Auth Mode</option>
                <option value="REQUIRE_AUTH">REQUIRE_AUTH</option>
                <option value="OPTIONAL_AUTH">OPTIONAL_AUTH</option>
                <option value="PUBLIC">PUBLIC</option>
              </select>
              <select
                aria-label="Filter Modul API"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="wt-input text-xs"
              >
                <option value="ALL">Semua Modul</option>
                {snapshot.modules.map((m) => (
                  <option key={m.moduleId} value={m.moduleId}>
                    {m.moduleId}
                  </option>
                ))}
              </select>
            </div>
          }
        />
        <FinancialTable
          testId="atlas-api-table"
          rows={filteredApis}
          columns={apiColumns}
          rowKey={(r) => `${r.apiId}-${r.sourceFile}`}
          searchPlaceholder="Cari endpoint, metode, atau file route..."
          searchFilter={(r, q) =>
            r.fullPath.toLowerCase().includes(q) ||
            r.method.toLowerCase().includes(q) ||
            r.sourceFile.toLowerCase().includes(q) ||
            r.moduleId.toLowerCase().includes(q)
          }
          maxHeightClass="max-h-[540px]"
          exportFileName="WealthRio_API_Registry"
        />
      </Panel>
    </div>
  );
}

// ============================================================================
// 07. DATABASE & ENTITY EXPLORER (97 Tables + Interactive SVG ERD)
// ============================================================================
export function AtlasSectionDatabase({
  snapshot,
  focusTable,
}: {
  snapshot: SystemAtlasSnapshot;
  focusTable?: string | null;
}) {
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [selectedTableName, setSelectedTableName] = useState<string>(
    focusTable || snapshot.tables[0]?.tableName || 'assets'
  );

  const owners = useMemo(() => {
    const set = new Set<string>();
    snapshot.tables.forEach((t) => {
      if (t.moduleOwnerId) set.add(t.moduleOwnerId);
    });
    return [...set].sort();
  }, [snapshot.tables]);

  const filteredTables = useMemo(() => {
    return snapshot.tables.filter((t) => {
      if (ownerFilter !== 'ALL' && t.moduleOwnerId !== ownerFilter) return false;
      if (tierFilter !== 'ALL' && t.persistenceTier !== tierFilter) return false;
      return true;
    });
  }, [snapshot.tables, ownerFilter, tierFilter]);

  const selectedTable = useMemo(
    () => snapshot.tables.find((t) => t.tableName === selectedTableName) ?? snapshot.tables[0],
    [snapshot.tables, selectedTableName]
  );

  // Scoped ERD nodes: selected table + FK targets + tables referencing it
  const erdGraph = useMemo(() => {
    if (!selectedTable) return { nodes: [], edges: [] };
    const neighborSet = new Set<string>([selectedTable.tableName]);
    const edges: Array<{ from: string; to: string; col: string }> = [];

    for (const fk of selectedTable.foreignKeys) {
      neighborSet.add(fk.referencesTable);
      edges.push({ from: selectedTable.tableName, to: fk.referencesTable, col: fk.column });
    }
    for (const t of snapshot.tables) {
      for (const fk of t.foreignKeys) {
        if (fk.referencesTable === selectedTable.tableName) {
          neighborSet.add(t.tableName);
          edges.push({ from: t.tableName, to: selectedTable.tableName, col: fk.column });
        }
      }
    }

    const list = [...neighborSet]
      .map((name) => snapshot.tables.find((t) => t.tableName === name))
      .filter((t): t is DiscoveredDbTable => Boolean(t))
      .slice(0, 12);

    const nodes = list.map((tbl, idx) => {
      const isCenter = tbl.tableName === selectedTable.tableName;
      if (isCenter) {
        return { table: tbl, x: 420, y: 175, isCenter: true };
      }
      const others = list.length - 1;
      const posIdx = idx > 0 ? idx - 1 : 0;
      const angle = (posIdx / Math.max(1, others)) * Math.PI * 2;
      return {
        table: tbl,
        x: 420 + Math.cos(angle) * 290,
        y: 175 + Math.sin(angle) * 130,
        isCenter: false,
      };
    });

    return { nodes, edges };
  }, [selectedTable, snapshot.tables]);

  const columns: FinancialColumn<DiscoveredDbTable>[] = [
    {
      key: 'tableName',
      label: 'Nama Tabel',
      sticky: true,
      sortValue: (r) => r.tableName,
      render: (r) => <span className="font-mono font-semibold text-[var(--wt-blue)]">{r.tableName}</span>,
    },
    {
      key: 'moduleOwnerId',
      label: 'Pemilik',
      sortValue: (r) => r.moduleOwnerId ?? 'ZZZ',
      render: (r) => <span className="font-mono text-[11px]">{r.moduleOwnerId ?? 'Unassigned'}</span>,
    },
    {
      key: 'columns',
      label: 'Kolom',
      align: 'right',
      sortValue: (r) => r.columns.length,
      render: (r) => <span className="font-mono tabular-nums">{r.columns.length}</span>,
    },
    {
      key: 'fks',
      label: 'FK',
      align: 'right',
      sortValue: (r) => r.foreignKeys.length,
      render: (r) => <span className="font-mono tabular-nums">{r.foreignKeys.length}</span>,
    },
    {
      key: 'mockDb',
      label: 'MockDb Parity',
      sortValue: (r) => (r.inMockDb ? 'YES' : 'NO'),
      render: (r) => (
        <StatusTextBadge label={r.inMockDb ? 'MOCK_OK' : 'PG_ONLY'} tone={r.inMockDb ? 'positive' : 'warning'} />
      ),
    },
    {
      key: 'tenant',
      label: 'Tenant Scope',
      sortValue: (r) => (r.hasTenantUserId ? 'USER_ID' : 'SHARED'),
      render: (r) => (
        <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">
          {r.hasTenantUserId ? 'userId scoped' : 'global / FK'}
        </span>
      ),
    },
  ];

  const mockParityCount = snapshot.tables.filter((t) => t.inMockDb).length;
  const migrationSqlCount = snapshot.tables.filter((t) => t.inMigrationSql).length;

  return (
    <div className="space-y-4">
      {/* Integrity Summary Strip */}
      <Panel variant="default" className="p-3 sm:p-4 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Total Tabel Drizzle</div>
          <div className="font-mono text-base font-bold text-[var(--wt-text)]">{snapshot.tables.length}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">MockDb Fallback Parity</div>
          <div className="font-mono text-base font-bold text-[#92400E] dark:text-[#F59E0B]">
            {mockParityCount}/{snapshot.tables.length} tabel
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">SQL Init Migration Coverage</div>
          <div className="font-mono text-base font-bold text-[var(--wt-text)]">
            {migrationSqlCount}/{snapshot.tables.length} tabel
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Total Relasi FK</div>
          <div className="font-mono text-base font-bold text-[var(--wt-blue)]">
            {snapshot.tables.reduce((a, b) => a + b.foreignKeys.length, 0)}
          </div>
        </div>
      </Panel>

      {/* Interactive ERD + Selected Entity Schema */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <Panel className="xl:col-span-7 overflow-hidden">
          <SectionHeader
            title={`Interactive FK ERD · Fokus: ${selectedTable?.tableName ?? '—'}`}
            meta={[`${erdGraph.nodes.length} entitas terhubung`, `${erdGraph.edges.length} foreign keys`]}
          />
          <div className="p-3 bg-[var(--wt-bg)] overflow-x-auto">
            <svg viewBox="0 0 840 350" className="w-full h-auto min-w-[560px]" role="img" aria-label="Diagram Relasi Entitas Database">
              {erdGraph.edges.map((ed, i) => {
                const a = erdGraph.nodes.find((n) => n.table.tableName === ed.from);
                const b = erdGraph.nodes.find((n) => n.table.tableName === ed.to);
                if (!a || !b) return null;
                return (
                  <g key={`${ed.from}-${ed.to}-${i}`}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#3B82F6" strokeOpacity={0.55} strokeWidth={1.5} />
                    <text
                      x={(a.x + b.x) / 2}
                      y={(a.y + b.y) / 2 - 4}
                      fontSize="8.5"
                      fill="#94A3B8"
                      textAnchor="middle"
                    >
                      {ed.col}
                    </text>
                  </g>
                );
              })}
              {erdGraph.nodes.map((node) => (
                <g
                  key={node.table.tableName}
                  transform={`translate(${node.x - 76}, ${node.y - 20})`}
                  onClick={() => setSelectedTableName(node.table.tableName)}
                  className="cursor-pointer"
                >
                  <rect
                    width={152}
                    height={40}
                    rx={6}
                    fill={node.isCenter ? '#1E3A8A' : '#0F172A'}
                    stroke={node.isCenter ? '#60A5FA' : '#334155'}
                    strokeWidth={node.isCenter ? 2 : 1.2}
                  />
                  <text x={8} y={16} fontSize="10" fontWeight="700" fill="#F8FAFC">
                    {node.table.tableName.slice(0, 21)}
                  </text>
                  <text x={8} y={30} fontSize="9" fill="#94A3B8">
                    {node.table.columns.length} cols · {node.table.inMockDb ? 'Mock+PG' : 'PG Only'}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </Panel>

        <Panel className="xl:col-span-5 p-4 space-y-3 text-xs">
          {selectedTable && (
            <>
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--wt-border)]">
                <div>
                  <div className="font-mono text-[10.5px] text-[var(--wt-blue)]">
                    <Database className="w-3 h-3 inline mr-1" aria-hidden="true" />
                    {selectedTable.schemaSymbol}
                  </div>
                  <h3 className="font-heading text-sm font-semibold text-[var(--wt-text)]">{selectedTable.tableName}</h3>
                  <div className="text-[11px] text-[var(--wt-muted)]">
                    Owner: {selectedTable.moduleOwnerId ?? 'Unassigned'} · {selectedTable.retentionPolicy}
                  </div>
                </div>
                <StatusTextBadge
                  label={selectedTable.inMockDb ? 'MOCK_SUPPORTED' : 'POSTGRES_ONLY'}
                  tone={selectedTable.inMockDb ? 'positive' : 'warning'}
                />
              </div>

              <div className="max-h-52 overflow-y-auto border border-[var(--wt-border)] rounded">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-[var(--wt-elevated)] text-[var(--wt-muted)]">
                    <tr>
                      <th className="text-left px-2 py-1">Kolom</th>
                      <th className="text-left px-2 py-1">Tipe</th>
                      <th className="text-left px-2 py-1">Null</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--wt-border)]/60">
                    {selectedTable.columns.map((c) => (
                      <tr key={c.name}>
                        <td className="px-2 py-1 font-mono text-[var(--wt-text)]">
                          {c.name === selectedTable.primaryKey && (
                            <KeyRound className="w-3 h-3 inline mr-1 text-[#F59E0B]" aria-hidden="true" />
                          )}
                          {c.name}
                        </td>
                        <td className="px-2 py-1 font-mono text-[var(--wt-muted)]">{c.type}</td>
                        <td className="px-2 py-1 font-mono text-[var(--wt-muted)]">{c.nullable ? 'NULL' : 'NOT NULL'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedTable.integrityFlags.length > 0 && (
                <div className="p-2.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/5 space-y-1">
                  <div className="text-[10.5px] font-semibold uppercase text-[#92400E] dark:text-[#F59E0B]">
                    Catatan Integritas Persistensi
                  </div>
                  {selectedTable.integrityFlags.map((fl, i) => (
                    <div key={i} className="text-[11px] text-[var(--wt-text)]">· {fl}</div>
                  ))}
                </div>
              )}
            </>
          )}
        </Panel>
      </div>

      {/* Full 97-Table Inspector */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Katalog Lengkap Tabel PostgreSQL (Drizzle Schema)"
          meta={[`${filteredTables.length} tabel tampil`]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter Pemilik Tabel"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="wt-input text-xs"
              >
                <option value="ALL">Semua Pemilik</option>
                {owners.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              <select
                aria-label="Filter Tier Persistensi"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className="wt-input text-xs"
              >
                <option value="ALL">Semua Tier</option>
                <option value="MOCK_FALLBACK_SUPPORTED">MockDb Supported</option>
                <option value="POSTGRES_CANONICAL">PostgreSQL Only</option>
              </select>
            </div>
          }
        />
        <FinancialTable
          testId="atlas-database-table"
          rows={filteredTables}
          columns={columns}
          rowKey={(r) => r.tableName}
          searchPlaceholder="Cari nama tabel, kolom, atau pemilik..."
          searchFilter={(r, q) =>
            r.tableName.toLowerCase().includes(q) ||
            (r.moduleOwnerId ?? '').toLowerCase().includes(q) ||
            r.columns.some((c) => c.name.toLowerCase().includes(q))
          }
          onRowClick={(r) => setSelectedTableName(r.tableName)}
          maxHeightClass="max-h-[480px]"
          exportFileName="WealthRio_Database_Schema"
        />
      </Panel>
    </div>
  );
}

// ============================================================================
// 08. CALCULATION & MODEL REGISTRY
// ============================================================================
export function AtlasSectionModels({ snapshot }: { snapshot: SystemAtlasSnapshot }) {
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [selectedModelId, setSelectedModelId] = useState<string>(snapshot.models[0]?.modelId ?? '');

  const filteredModels = useMemo(() => {
    return snapshot.models.filter((m) => (catFilter === 'ALL' ? true : m.category === catFilter));
  }, [snapshot.models, catFilter]);

  const selectedModel: AtlasModelEntry | null = useMemo(
    () => snapshot.models.find((m) => m.modelId === selectedModelId) ?? filteredModels[0] ?? null,
    [snapshot.models, selectedModelId, filteredModels]
  );

  const columns: FinancialColumn<AtlasModelEntry>[] = [
    {
      key: 'modelId',
      label: 'Model ID',
      sticky: true,
      sortValue: (r) => r.modelId,
      render: (r) => <span className="font-mono font-bold text-[var(--wt-blue)]">{r.modelId}</span>,
    },
    {
      key: 'name',
      label: 'Nama Model',
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="min-w-[180px]">
          <div className="font-semibold text-[var(--wt-text)]">{r.name}</div>
          <div className="text-[10.5px] text-[var(--wt-muted)]">{r.category} · v{r.version}</div>
        </div>
      ),
    },
    {
      key: 'engine',
      label: 'Engine & File',
      sortValue: (r) => r.sourceFile,
      render: (r) => <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">{r.sourceFile}</span>,
    },
    {
      key: 'impl',
      label: 'Implementasi',
      sortValue: (r) => r.implementationStatus,
      render: (r) => <AtlasStatusBadge status={r.implementationStatus} />,
    },
    {
      key: 'verif',
      label: 'Validasi Empiris',
      sortValue: (r) => r.verificationStatus,
      render: (r) => <AtlasStatusBadge status={r.verificationStatus} />,
    },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <Panel className="xl:col-span-7 overflow-hidden">
        <SectionHeader
          title="Registry Model Matematis, Finansial, Kuantitatif & AI"
          meta={[`${filteredModels.length} model terinventori`, 'Status implementasi terpisah dari validasi empiris']}
          actions={
            <select
              aria-label="Filter Kategori Model"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="wt-input text-xs"
            >
              <option value="ALL">Semua Kategori ({snapshot.models.length})</option>
              <option value="VALUATION">VALUATION</option>
              <option value="FINANCIAL">FINANCIAL</option>
              <option value="QUANTITATIVE">QUANTITATIVE</option>
              <option value="PREDICTIVE">PREDICTIVE</option>
              <option value="AI">AI</option>
            </select>
          }
        />
        <FinancialTable
          testId="atlas-models-table"
          rows={filteredModels}
          columns={columns}
          rowKey={(r) => r.modelId}
          searchPlaceholder="Cari ID model, rumus, atau file sumber..."
          searchFilter={(r, q) =>
            r.modelId.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q) ||
            r.formula.toLowerCase().includes(q) ||
            r.sourceFile.toLowerCase().includes(q)
          }
          onRowClick={(r) => setSelectedModelId(r.modelId)}
          maxHeightClass="max-h-[580px]"
          exportFileName="WealthRio_Model_Registry"
        />
      </Panel>

      <Panel className="xl:col-span-5 p-4 space-y-3 text-xs">
        {selectedModel ? (
          <>
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--wt-border)]">
              <div>
                <div className="font-mono text-[11px] font-bold text-[var(--wt-blue)]">
                  {selectedModel.modelId} · v{selectedModel.version}
                </div>
                <h3 className="font-heading text-sm font-semibold text-[var(--wt-text)]">{selectedModel.name}</h3>
                <div className="text-[11px] text-[var(--wt-muted)]">
                  {selectedModel.computationalEngine} · Frekuensi: {selectedModel.dataFrequency}
                </div>
              </div>
              <AtlasStatusBadge status={selectedModel.verificationStatus} />
            </div>

            <div>
              <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Tujuan Model</div>
              <p className="text-[var(--wt-text)] mt-0.5">{selectedModel.purpose}</p>
            </div>

            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
              <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Formula & Metodologi</div>
              <div className="font-mono text-[11px] text-[var(--wt-text)] break-words">{selectedModel.formula}</div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Input Units</div>
                <div className="text-[11px] text-[var(--wt-text)] mt-0.5">{selectedModel.inputUnits}</div>
              </div>
              <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Output Units</div>
                <div className="text-[11px] text-[var(--wt-text)] mt-0.5">{selectedModel.outputUnits}</div>
              </div>
            </div>

            <div>
              <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Variabel Input</div>
              <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-[var(--wt-text)]">
                {selectedModel.inputVariables.map((v, i) => (
                  <li key={i}>· {v}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Asumsi Pokok</div>
              <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--wt-text)]">
                {selectedModel.assumptions.map((a, i) => (
                  <li key={i}>· {a}</li>
                ))}
              </ul>
            </div>

            <div className="p-2.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/5 space-y-1">
              <div className="text-[10.5px] font-semibold uppercase text-[#92400E] dark:text-[#F59E0B] inline-flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" /> Keterbatasan Eksplisit
              </div>
              <ul className="space-y-0.5 text-[11px] text-[var(--wt-text)]">
                {selectedModel.limitations.map((l, i) => (
                  <li key={i}>· {l}</li>
                ))}
              </ul>
            </div>

            <div className="font-mono text-[10.5px] text-[var(--wt-muted)] pt-1 border-t border-[var(--wt-border)] space-y-0.5">
              <div>Source: {selectedModel.sourceFile}</div>
              <div>API: {selectedModel.apiReference}</div>
              <div>Test: {selectedModel.testReference}</div>
              <div>Lifecycle: {selectedModel.lifecycleStatus} · Validasi: {selectedModel.validationStatus}</div>
            </div>
          </>
        ) : (
          <div className="text-[var(--wt-muted)]">Pilih model untuk inspeksi kartu model lengkap.</div>
        )}
      </Panel>
    </div>
  );
}
