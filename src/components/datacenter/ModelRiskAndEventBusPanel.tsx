import React, { useEffect, useState, useMemo } from 'react';
import { ShieldCheck, RefreshCw, Activity } from 'lucide-react';
import { fetchJson } from '../../lib/apiClient.ts';
import { Panel, SectionHeader, MetricStrip } from '../ui/TerminalPrimitives.tsx';
import type { DomainEventRecord, ModelRiskInventoryEntry } from '../../lib/sharedContracts.ts';

interface ContractsPayload {
  contractVersion: string;
  modelCount: number;
  models: ModelRiskInventoryEntry[];
  securityBoundary: {
    strictAuthEnvVar: string;
    strictAuthActive: boolean;
    note: string;
  };
}

interface EventsPayload {
  inMemoryEvents: DomainEventRecord[];
  persistedAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
  }>;
  totalInMemory: number;
}

export function ModelRiskAndEventBusPanel() {
  const [contracts, setContracts] = useState<ContractsPayload | null>(null);
  const [eventsData, setEventsData] = useState<EventsPayload | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [loadingEvents, setLoadingEvents] = useState(false);

  const loadData = async () => {
    setLoadingEvents(true);
    try {
      const [c, e] = await Promise.all([
        fetchJson<ContractsPayload>('/api/v1/intelligence/contracts'),
        fetchJson<EventsPayload>('/api/v1/intelligence/events?limit=25'),
      ]);
      setContracts(c);
      setEventsData(e);
    } catch {
      // Ignore transient errors cleanly
    } finally {
      setLoadingEvents(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const categories = useMemo(() => {
    if (!contracts) return ['ALL'];
    return ['ALL', ...Array.from(new Set(contracts.models.map((m) => m.category)))];
  }, [contracts]);

  const filteredModels = useMemo(() => {
    if (!contracts) return [];
    if (categoryFilter === 'ALL') return contracts.models;
    return contracts.models.filter((m) => m.category === categoryFilter);
  }, [contracts, categoryFilter]);

  return (
    <div className="space-y-4" data-testid="model-risk-event-bus-panel">
      {contracts && (
        <MetricStrip
          columns={4}
          items={[
            { label: 'Model Risk Inventory', value: `${contracts.modelCount} Model`, subValue: contracts.contractVersion },
            {
              label: 'Model Tervalidasi',
              value: `${contracts.models.filter((m) => m.validationStatus === 'VALIDATED').length} / ${contracts.modelCount}`,
              tone: 'positive',
            },
            {
              label: 'Domain Events Aktif',
              value: `${eventsData?.totalInMemory ?? 0} Sesi`,
              subValue: `${eventsData?.persistedAuditLogs.length ?? 0} log audit DB`,
            },
            {
              label: 'Batas Keamanan Strict Auth',
              value: contracts.securityBoundary.strictAuthActive ? 'STRICT TOKEN' : 'WORKSPACE LOKAL',
              tone: contracts.securityBoundary.strictAuthActive ? 'positive' : 'warning',
              subValue: contracts.securityBoundary.strictAuthEnvVar,
            },
          ]}
        />
      )}

      {/* Innovation 08: Model Risk Inventory */}
      <Panel>
        <SectionHeader
          title="Model Risk Management Inventory & Formula Governance (Innovation 08)"
          meta={['Kontrak Data Standar', 'Versi & Batasan Transparan']}
          actions={
            <div className="flex items-center gap-2">
              <label htmlFor="mrm-cat-filter" className="sr-only">
                Filter kategori model
              </label>
              <select
                id="mrm-cat-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="wt-select"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'ALL' ? 'Semua Kategori Model' : cat}
                  </option>
                ))}
              </select>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] sm:text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2 font-medium">Model &amp; Modul</th>
                <th className="text-left px-2.5 py-2 font-medium hidden md:table-cell">Ekspresi Formula</th>
                <th className="text-left px-2.5 py-2 font-medium">Status Validasi</th>
                <th className="text-left px-3 py-2 font-medium">Batasan Utama (Known Limitations)</th>
              </tr>
            </thead>
            <tbody>
              {filteredModels.map((m) => (
                <tr key={m.modelId} className="wt-table-row align-top">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{m.name}</div>
                    <div className="font-mono text-[10px] text-[var(--wt-blue)]">
                      {m.modelId} · {m.moduleCode} · v{m.version}
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 font-mono text-[10px] text-[#475569] dark:text-[#8C95AA] hidden md:table-cell max-w-[300px]">
                    {m.formulaExpression}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap font-mono text-[10px] font-semibold">
                    <span
                      className={
                        m.validationStatus === 'VALIDATED'
                          ? 'text-[#065F46] dark:text-[#1FD195]'
                          : 'text-[#92400E] dark:text-[#E5A93B]'
                      }
                    >
                      {m.validationStatus}
                    </span>
                    <div className="text-[#475569] dark:text-[#8C95AA] font-normal">{m.outputUnit}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569] dark:text-[#8C95AA]">
                    {m.knownLimitations[0]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {contracts && (
          <div className="px-4 py-2.5 border-t border-[#E2E7F0] dark:border-[#232A3B] text-[11px] text-[#475569] dark:text-[#8C95AA] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--wt-blue)] shrink-0" />
            <span>{contracts.securityBoundary.note}</span>
          </div>
        )}
      </Panel>

      {/* Part V §5.4: Domain Event Bus Stream */}
      <Panel>
        <SectionHeader
          title="Aliran Domain Event Bus Terintegrasi (Part V — Event-Driven)"
          meta={['Idempotent Deduplication', 'Audit Trail Persisten']}
          actions={
            <button
              type="button"
              onClick={loadData}
              disabled={loadingEvents}
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
              <span>Segarkan Event</span>
            </button>
          }
        />
        <div className="p-3 sm:p-4 space-y-2 text-xs">
          {eventsData && eventsData.inMemoryEvents.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-[#E2E7F0] dark:border-[#232A3B]">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2 font-medium">Waktu</th>
                    <th className="text-left px-2.5 py-2 font-medium">Event Name</th>
                    <th className="text-left px-2.5 py-2 font-medium">Modul Sumber</th>
                    <th className="text-left px-2.5 py-2 font-medium">Entitas</th>
                    <th className="text-right px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {eventsData.inMemoryEvents.map((ev) => (
                    <tr key={ev.eventId} className="wt-table-row">
                      <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                        {ev.occurredAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-2.5 py-2 font-mono font-semibold text-[var(--wt-blue)]">
                        {ev.eventName}
                      </td>
                      <td className="px-2.5 py-2 font-mono">{ev.sourceModule}</td>
                      <td className="px-2.5 py-2 font-mono text-[#475569] dark:text-[#8C95AA]">
                        {ev.entityType}:{ev.entityId.slice(0, 12)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#065F46] dark:text-[#1FD195]">
                        {ev.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#475569] dark:text-[#8C95AA]">
              <Activity className="w-4 h-4 shrink-0" />
              <span>
                Belum ada domain event baru pada sesi server saat ini. Event otomatis tercatat saat transaksi portofolio, sinkronisasi pasar, backtest, atau keputusan komite investasi dijalankan ({eventsData?.persistedAuditLogs.length ?? 0} riwayat tersimpan di database audit).
              </span>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
