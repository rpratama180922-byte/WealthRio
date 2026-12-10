import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Radio,
  Server,
  ShieldAlert,
  ShieldCheck,
  TestTube2,
} from 'lucide-react';
import {
  FinancialTable,
  Panel,
  SectionHeader,
  StatusTextBadge,
  type FinancialColumn,
} from '../../../components/ui/TerminalPrimitives.tsx';
import type {
  DiscoveredDocItem,
  DiscoveredTestFile,
  ImplementationStatus,
  SystemAtlasSnapshot,
  SystemSubmodule,
} from '../../../lib/systemAtlasTypes.ts';
import { AtlasStatusBadge } from './atlasUiUtils.tsx';

// ============================================================================
// 09. DATA FLOW & EVENT BUS
// ============================================================================
export function AtlasSectionDataFlow({ snapshot }: { snapshot: SystemAtlasSnapshot }) {
  return (
    <div className="space-y-4">
      {/* Data Pipelines */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Alur Ingesti, Validasi & Persistensi Data (Data Flows)"
          meta={[`${snapshot.dataFlows.length} pipeline utama`]}
        />
        <div className="divide-y divide-[var(--wt-border)]">
          {snapshot.dataFlows.map((df) => (
            <div key={df.flowId} className="p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-[var(--wt-blue)] mr-2">{df.flowId}</span>
                  <span className="font-semibold text-[var(--wt-text)]">{df.name}</span>
                </div>
                <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Frekuensi: {df.updateFrequency} · Pemilik: {df.ownerModuleId}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-[11px]">
                <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                  <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Source & Ingestion</div>
                  <div className="text-[var(--wt-text)] mt-0.5">{df.source} · {df.ingestionMethod}</div>
                </div>
                <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                  <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Transformation</div>
                  <div className="text-[var(--wt-text)] mt-0.5">{df.transformation}</div>
                </div>
                <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                  <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Validation Gate</div>
                  <div className="text-[var(--wt-text)] mt-0.5">{df.validation}</div>
                </div>
                <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                  <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Canonical Storage & Consumers</div>
                  <div className="font-mono text-[var(--wt-text)] mt-0.5">{df.canonicalDestination}</div>
                  <div className="text-[var(--wt-muted)] mt-0.5">→ {df.downstreamConsumers.join(', ')}</div>
                </div>
              </div>
              <div className="text-[10.5px] text-[var(--wt-muted)]">
                Trigger: {df.eventTrigger} · Provenance: {df.provenanceNote}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Domain Event Bus */}
        <Panel className="overflow-hidden">
          <SectionHeader
            title="Event Bus & WebSocket Channels"
            meta={[`${snapshot.events.length} saluran event terdaftar`]}
          />
          <div className="divide-y divide-[var(--wt-border)]">
            {snapshot.events.map((ev) => (
              <div key={ev.eventName} className="p-3 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[var(--wt-blue)] inline-flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                    {ev.eventName}
                  </span>
                  <StatusTextBadge
                    label={ev.deliveryMechanism}
                    tone={ev.deliveryMechanism === 'IN_MEMORY_EVENT_BUS' ? 'warning' : 'info'}
                  />
                </div>
                <div className="text-[11px] text-[var(--wt-text)]">
                  Publisher: <span className="font-mono">{ev.publisherModule}</span> → Subscribers:{' '}
                  <span className="font-mono">{ev.subscribers.join(', ')}</span>
                </div>
                <div className="text-[11px] text-[var(--wt-muted)]">{ev.triggerCondition}</div>
                <div className="text-[10.5px] font-mono text-[var(--wt-muted)]">
                  Idempotency: {ev.idempotencyStrategy} · {ev.persistenceNote}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Async Background Jobs */}
        <Panel className="overflow-hidden">
          <SectionHeader
            title="Background Jobs & Recovery Behavior"
            meta={['Membedakan job berbasis DB vs Process-Local RAM']}
          />
          <div className="divide-y divide-[var(--wt-border)]">
            {snapshot.backgroundJobs.map((job) => (
              <div key={job.jobId} className="p-3 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--wt-text)]">
                    <span className="font-mono text-[var(--wt-blue)] mr-1.5">{job.jobId}</span>
                    {job.name}
                  </span>
                  <StatusTextBadge
                    label={job.persistenceType === 'PROCESS_LOCAL_MEMORY' ? 'PROCESS RAM ONLY' : 'DB PERSISTED'}
                    tone={job.persistenceType === 'PROCESS_LOCAL_MEMORY' ? 'warning' : 'positive'}
                  />
                </div>
                <div className="text-[11px] text-[var(--wt-muted)]">
                  Trigger: {job.trigger} · Limit: {job.timeoutOrLimits}
                </div>
                <div className="text-[11px] text-[var(--wt-text)]">
                  Recovery after restart: {job.recoveryAfterRestart}
                </div>
                {job.warningFlag && (
                  <div className="text-[10.5px] text-[#92400E] dark:text-[#F59E0B]">{job.warningFlag}</div>
                )}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ============================================================================
// 10. SECURITY & ACCESS GOVERNANCE
// ============================================================================
export function AtlasSectionSecurity({ snapshot }: { snapshot: SystemAtlasSnapshot }) {
  const sec = snapshot.securityInventory;
  const permKeys: Array<'VIEW' | 'CREATE' | 'UPDATE' | 'DELETE' | 'EXECUTE' | 'APPROVE' | 'EXPORT' | 'ADMINISTER'> = [
    'VIEW',
    'CREATE',
    'UPDATE',
    'DELETE',
    'EXECUTE',
    'APPROVE',
    'EXPORT',
    'ADMINISTER',
  ];

  return (
    <div className="space-y-4">
      {!sec.strictAuthFlag && (
        <div className="p-3.5 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/10 text-xs flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#92400E] dark:text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="font-semibold text-[#92400E] dark:text-[#F59E0B]">
              Perhatian Keamanan Produksi: REQUIRE_STRICT_AUTH saat ini = false
            </div>
            <p className="text-[var(--wt-text)] leading-snug">
              Mode preview saat ini mengizinkan header <code className="font-mono">X-Workspace-User</code> agar workspace lokal berfungsi tanpa login Firebase. Sebelum deployment produksi multi-user, aktifkan <code className="font-mono">REQUIRE_STRICT_AUTH=true</code> dan setel Firebase Admin + <code className="font-mono">AUTHORIZED_USER_EMAIL</code>.
            </p>
          </div>
        </div>
      )}

      <Panel className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
          <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Authentication & Token Validation</div>
          <div className="font-semibold text-[var(--wt-text)]">{sec.authProvider}</div>
          <div className="text-[11px] text-[var(--wt-muted)]">{sec.tokenValidation}</div>
        </div>
        <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
          <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Tenant & Workspace Isolation</div>
          <div className="font-semibold text-[var(--wt-text)]">Row-level + App Query Scope</div>
          <div className="text-[11px] text-[var(--wt-muted)]">{sec.workspaceIsolation}</div>
        </div>
        <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
          <div className="text-[10px] font-semibold uppercase text-[var(--wt-muted)]">Rate Limit & Secret Hygiene</div>
          <div className="font-semibold text-[var(--wt-text)]">{sec.rateLimitPolicy}</div>
          <div className="text-[11px] text-[var(--wt-muted)]">{sec.secretManagement}</div>
        </div>
      </Panel>

      {/* Role Permissions Matrix */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Role Permissions Matrix (Diturunkan dari Middleware & Phase 3 Governance)"
          meta={[`${sec.roleMatrix.length} profil akses`]}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="wt-table-head">
                <th className="px-3 py-2 text-left">Peran / Persona</th>
                <th className="px-3 py-2 text-left">Basis Implementasi Repo</th>
                {permKeys.map((pk) => (
                  <th key={pk} className="px-2.5 py-2 text-center font-mono text-[10.5px]">
                    {pk}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wt-border)]">
              {sec.roleMatrix.map((row) => (
                <tr key={row.role} className="wt-table-row">
                  <td className="px-3 py-2 font-semibold text-[var(--wt-text)] whitespace-nowrap">{row.role}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[var(--wt-muted)]">{row.repoBasis}</td>
                  {permKeys.map((pk) => (
                    <td key={pk} className="px-2.5 py-2 text-center font-mono">
                      {row.permissions[pk] ? (
                        <span className="text-[#166534] dark:text-[#22C55E] font-bold">YES</span>
                      ) : (
                        <span className="text-[var(--wt-muted)]">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Security Findings */}
      <Panel className="overflow-hidden">
        <SectionHeader title="Temuan Tata Kelola Keamanan & Kontrol" meta={[`${sec.auditFindings.length} butir`]} />
        <div className="divide-y divide-[var(--wt-border)]">
          {sec.auditFindings.map((f, i) => (
            <div key={i} className="p-3.5 flex flex-wrap items-start justify-between gap-2 text-xs">
              <div className="space-y-0.5 max-w-3xl">
                <div className="font-semibold text-[var(--wt-text)]">{f.title}</div>
                <p className="text-[11px] text-[var(--wt-muted)]">{f.detail}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusTextBadge
                  label={f.severity}
                  tone={f.severity === 'HIGH' ? 'negative' : f.severity === 'MEDIUM' ? 'warning' : 'positive'}
                />
                <span className="font-mono text-[11px] text-[var(--wt-muted)]">{f.status}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ============================================================================
// 11. IMPLEMENTATION & FEATURE TRACKER
// ============================================================================
export function AtlasSectionTracker({
  snapshot,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  onOpenModule: (moduleId: string, submoduleId?: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const allSubmodules = useMemo(() => {
    const rows = snapshot.modules.flatMap((m) => m.submodules);
    if (statusFilter === 'ALL') return rows;
    return rows.filter((s) => s.status === statusFilter);
  }, [snapshot.modules, statusFilter]);

  const columns: FinancialColumn<SystemSubmodule>[] = [
    {
      key: 'submoduleId',
      label: 'Submodul',
      sticky: true,
      sortValue: (r) => r.submoduleId,
      render: (r) => <span className="font-mono font-bold text-[var(--wt-blue)]">{r.submoduleId}</span>,
    },
    {
      key: 'name',
      label: 'Fitur / Submodul',
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="min-w-[210px]">
          <div className="font-semibold text-[var(--wt-text)]">{r.name}</div>
          <div className="text-[10.5px] text-[var(--wt-muted)] truncate max-w-md">{r.description}</div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status Jujur',
      sortValue: (r) => r.status,
      render: (r) => <AtlasStatusBadge status={r.status} />,
    },
    {
      key: 'evidence',
      label: 'Bukti Implementasi & Test',
      sortValue: (r) => r.testReferences.join(','),
      render: (r) => (
        <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">
          {r.testReferences[0] || r.apiEndpoints[0] || r.knownIssues[0] || 'Roadmap / Belum dibangun'}
        </span>
      ),
    },
  ];

  const statuses: ImplementationStatus[] = ['VERIFIED', 'PARTIALLY_VERIFIED', 'IMPLEMENTED', 'DEGRADED', 'PLANNED'];

  return (
    <div className="space-y-4">
      <Panel variant="default" className="p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-2.5 py-1 rounded text-xs font-medium border ${
              statusFilter === 'ALL'
                ? 'bg-[var(--wt-blue-fill)] text-white border-[var(--wt-blue)]'
                : 'bg-[var(--wt-bg)] text-[var(--wt-text)] border-[var(--wt-border)]'
            }`}
          >
            Semua ({snapshot.metrics.totalSubmodules})
          </button>
          {statuses.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded text-xs font-medium border ${
                statusFilter === st
                  ? 'bg-[var(--wt-blue-fill)] text-white border-[var(--wt-blue)]'
                  : 'bg-[var(--wt-bg)] text-[var(--wt-text)] border-[var(--wt-border)]'
              }`}
            >
              {st.replace(/_/g, ' ')} ({snapshot.metrics.statusDistribution[st] ?? 0})
            </button>
          ))}
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <SectionHeader
          title="Pelacakan Implementasi Berbasis Bukti"
          meta={[`${allSubmodules.length} submodul tampil`, 'IMPLEMENTED != VERIFIED']}
        />
        <FinancialTable
          testId="atlas-tracker-table"
          rows={allSubmodules}
          columns={columns}
          rowKey={(r) => r.submoduleId}
          searchPlaceholder="Cari submodul, isu, atau bukti test..."
          searchFilter={(r, q) =>
            r.submoduleId.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q) ||
            r.knownIssues.some((k) => k.toLowerCase().includes(q)) ||
            r.testReferences.some((t) => t.toLowerCase().includes(q))
          }
          onRowClick={(r) => onOpenModule(r.parentModuleId, r.submoduleId)}
          maxHeightClass="max-h-[580px]"
          exportFileName="WealthRio_Feature_Tracker"
        />
      </Panel>
    </div>
  );
}

// ============================================================================
// 12. TESTING & VERIFICATION CENTER
// ============================================================================
export function AtlasSectionVerification({ snapshot }: { snapshot: SystemAtlasSnapshot }) {
  const columns: FinancialColumn<DiscoveredTestFile>[] = [
    {
      key: 'testFile',
      label: 'Berkas Pengujian',
      sticky: true,
      sortValue: (r) => r.testFile,
      render: (r) => <span className="font-mono font-semibold text-[var(--wt-blue)]">{r.testFile}</span>,
    },
    {
      key: 'suiteType',
      label: 'Jenis Suite',
      sortValue: (r) => r.suiteType,
      render: (r) => (
        <StatusTextBadge
          label={r.suiteType}
          tone={r.suiteType === 'PYTHON_QUANT' ? 'info' : r.suiteType === 'HTTP_INTEGRATION' ? 'warning' : 'positive'}
        />
      ),
    },
    {
      key: 'caseCount',
      label: 'Jumlah Test Case',
      align: 'right',
      sortValue: (r) => r.caseCount,
      render: (r) => <span className="font-mono font-bold tabular-nums">{r.caseCount}</span>,
    },
    {
      key: 'mappedModules',
      label: 'Modul Tercakup',
      sortValue: (r) => r.mappedModuleIds.join(','),
      render: (r) => (
        <span className="font-mono text-[11px] text-[var(--wt-text)]">
          {r.mappedModuleIds.join(', ') || 'Core / Cross-Cutting'}
        </span>
      ),
    },
    {
      key: 'samples',
      label: 'Contoh Skenario',
      sortValue: (r) => r.sampleCaseNames.join(','),
      render: (r) => (
        <span className="text-[11px] text-[var(--wt-muted)] truncate max-w-sm block">
          {r.sampleCaseNames.slice(0, 2).join(' · ')}
        </span>
      ),
    },
  ];

  const unitCount = snapshot.tests.filter((t) => t.suiteType === 'UNIT_DOMAIN').reduce((a, b) => a + b.caseCount, 0);
  const httpCount = snapshot.tests.filter((t) => t.suiteType === 'HTTP_INTEGRATION').reduce((a, b) => a + b.caseCount, 0);
  const pyCount = snapshot.tests.filter((t) => t.suiteType === 'PYTHON_QUANT').reduce((a, b) => a + b.caseCount, 0);

  return (
    <div className="space-y-4">
      <Panel variant="default" className="p-3 sm:p-4 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Total Test Cases Terdeteksi</div>
          <div className="font-mono text-base font-bold text-[#166534] dark:text-[#22C55E]">
            {snapshot.metrics.totalTestCases} kasus ({snapshot.metrics.totalTestFiles} file)
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Unit & Domain Engines (TS)</div>
          <div className="font-mono text-base font-bold text-[var(--wt-text)]">{unitCount} kasus</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">HTTP API Integration (TS)</div>
          <div className="font-mono text-base font-bold text-[var(--wt-text)]">{httpCount} kasus</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-semibold text-[var(--wt-muted)]">Python Quant Engines</div>
          <div className="font-mono text-base font-bold text-[var(--wt-text)]">{pyCount} kasus</div>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <SectionHeader
          title="Inventori Test Suites & Pemetaan Modul"
          meta={['Jumlah test case dipindai langsung dari file *.test.ts dan python/test_*.py']}
        />
        <FinancialTable
          testId="atlas-tests-table"
          rows={snapshot.tests}
          columns={columns}
          rowKey={(r) => r.testFile}
          searchPlaceholder="Cari berkas test, modul, atau nama skenario..."
          maxHeightClass="max-h-[480px]"
          exportFileName="WealthRio_Test_Inventory"
        />
      </Panel>

      <Panel className="p-4 space-y-2 text-xs">
        <div className="font-heading font-semibold text-[var(--wt-text)] inline-flex items-center gap-1.5">
          <TestTube2 className="w-4 h-4 text-[var(--wt-blue)]" aria-hidden="true" />
          Perintah Verifikasi Resmi Workspace
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
          <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">npx tsx --test src/lib/*.test.ts</div>
          <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">npx tsx --test src/server/*.test.ts</div>
          <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">python3 -m unittest discover -s python -p &apos;test_*.py&apos;</div>
          <div className="p-2 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">npm run lint &amp;&amp; npm run build</div>
        </div>
      </Panel>
    </div>
  );
}

// ============================================================================
// 13. DEPLOYMENT & INFRASTRUCTURE
// ============================================================================
export function AtlasSectionInfrastructure({ snapshot }: { snapshot: SystemAtlasSnapshot }) {
  const env = snapshot.runtimeEnvironment;
  const readinessItems = [
    { label: 'Frontend Vite Production Build & Lazy Chunk Retry', ok: true, detail: 'npm run build + lazyWithRetry di App.tsx' },
    { label: 'Express API Gateway + CORS + CSP + Rate Limiter', ok: true, detail: 'server.ts Port 3000 + trust proxy 1' },
    { label: 'Python 3 Computational Runtime Available', ok: env.pythonAvailable, detail: env.pythonVersion },
    { label: 'PostgreSQL Persistent Database Connected', ok: env.dbMode.includes('PostgreSQL'), detail: env.dbMode },
    { label: 'Strict Firebase JWT Auth Enforced (REQUIRE_STRICT_AUTH=true)', ok: env.strictAuthEnabled, detail: env.strictAuthEnabled ? 'Aktif' : 'Nonaktif (Mode Preview)' },
    { label: 'Gemini API Key Configured on Server', ok: env.geminiConfigured, detail: env.geminiConfigured ? 'Tersedia' : 'Fallback Deterministik Aktif' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel className="overflow-hidden">
          <SectionHeader title="Production Readiness Checklist (Kondisi Aktual)" meta={[`${readinessItems.filter((r) => r.ok).length}/${readinessItems.length} siap`]} />
          <div className="divide-y divide-[var(--wt-border)]">
            {readinessItems.map((item) => (
              <div key={item.label} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  {item.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div>
                    <div className="font-semibold text-[var(--wt-text)]">{item.label}</div>
                    <div className="text-[11px] font-mono text-[var(--wt-muted)]">{item.detail}</div>
                  </div>
                </div>
                <StatusTextBadge label={item.ok ? 'READY' : 'ACTION_NEEDED'} tone={item.ok ? 'positive' : 'warning'} />
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <SectionHeader
            title="Environment Keys Terdaftar (.env.example)"
            meta={[`${env.envExampleKeys.length} key names`, 'Nilai rahasia tidak pernah dibaca/dikirim']}
          />
          <div className="p-3.5 space-y-2 text-xs">
            <p className="text-[11px] text-[var(--wt-muted)]">
              Daftar nama variabel konfigurasi resmi dari <code className="font-mono">.env.example</code> untuk pemisahan Development, Preview, Staging, dan Production:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              {env.envExampleKeys.map((k) => (
                <div key={k} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] flex items-center gap-1.5">
                  <Server className="w-3 h-3 text-[var(--wt-muted)] shrink-0" aria-hidden="true" />
                  <span className="truncate text-[var(--wt-text)]">{k}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ============================================================================
// 14. TECHNICAL DOCUMENTATION & ATLAS EXPORT
// ============================================================================
export function AtlasSectionDocumentation({
  snapshot,
  onExportAtlas,
}: {
  snapshot: SystemAtlasSnapshot;
  onExportAtlas: (format: 'json' | 'md') => Promise<void>;
}) {
  const [catFilter, setCatFilter] = useState<string>('ALL');

  const categories = useMemo(() => {
    return [...new Set(snapshot.docs.map((d) => d.category))];
  }, [snapshot.docs]);

  const filteredDocs = useMemo(() => {
    if (catFilter === 'ALL') return snapshot.docs;
    return snapshot.docs.filter((d) => d.category === catFilter);
  }, [snapshot.docs, catFilter]);

  const columns: FinancialColumn<DiscoveredDocItem>[] = [
    {
      key: 'fileName',
      label: 'Berkas Dokumen',
      sticky: true,
      sortValue: (r) => r.fileName,
      render: (r) => (
        <span className="font-mono font-semibold text-[var(--wt-blue)] inline-flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {r.fileName}
        </span>
      ),
    },
    {
      key: 'title',
      label: 'Judul Dokumen',
      sortValue: (r) => r.title,
      render: (r) => <span className="text-[var(--wt-text)] font-medium">{r.title}</span>,
    },
    {
      key: 'category',
      label: 'Kategori',
      sortValue: (r) => r.category,
      render: (r) => <span className="text-[11px] text-[var(--wt-muted)]">{r.category}</span>,
    },
    {
      key: 'lines',
      label: 'Baris',
      align: 'right',
      sortValue: (r) => r.lineCount,
      render: (r) => <span className="font-mono tabular-nums">{r.lineCount}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortValue: (r) => r.status,
      render: (r) => (
        <StatusTextBadge label={r.status} tone={r.status === 'ACTIVE' ? 'positive' : 'neutral'} />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Panel variant="default" className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-[var(--wt-text)]">Ekspor Dokumen Master System Atlas</div>
          <div className="text-[11px] text-[var(--wt-muted)]">
            Unduh snapshot terrekonsiliasi seluruh modul, arsitektur, alur kerja, tabel, & temuan tanpa kredensial rahasia.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onExportAtlas('md')}
            className="wt-btn-primary !h-8 !px-3 text-xs"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ekspor Markdown (.md)</span>
          </button>
          <button
            type="button"
            onClick={() => void onExportAtlas('json')}
            className="wt-btn-secondary !h-8 !px-3 text-xs"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ekspor JSON (.json)</span>
          </button>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <SectionHeader
          title="Pustaka Dokumentasi Teknis (docs/*.md)"
          meta={[`${filteredDocs.length} dari ${snapshot.docs.length} dokumen`]}
          actions={
            <select
              aria-label="Filter Kategori Dokumentasi"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="wt-input text-xs"
            >
              <option value="ALL">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          }
        />
        <FinancialTable
          testId="atlas-docs-table"
          rows={filteredDocs}
          columns={columns}
          rowKey={(r) => r.docId}
          searchPlaceholder="Cari judul atau berkas dokumentasi..."
          maxHeightClass="max-h-[520px]"
          exportFileName="WealthRio_Docs_Catalog"
        />
      </Panel>
    </div>
  );
}
