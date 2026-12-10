import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Database, RefreshCw, ShieldCheck } from 'lucide-react';
import { PageHeader, Panel, TableSkeleton } from '../components/ui/TerminalPrimitives.tsx';
import { useTerminal } from '../context/TerminalContext.tsx';
import type { DataCenterSubmoduleId } from '../lib/dataGovernance/types.ts';
import { DATA_CENTER_SUBMODULES, type DataCenterDashboardSnapshot } from '../modules/data-intelligence/types.ts';
import { DataOperationsOverview } from '../modules/data-intelligence/components/DataOperationsOverview.tsx';
import {
  CorporateActionEngineView,
  DataSourceRegistryView,
  FinancialStatementRepoView,
  HistoricalOhlcvRepoView,
  IntradayRepoView,
  NormalizationEngineView,
  ProviderManagementView,
} from '../modules/data-intelligence/components/SourcesAndRepositoriesViews.tsx';
import {
  AccessGovernanceView,
  BackupRecoveryView,
  DataQualityView,
  FreshnessMonitoringView,
  ImportExportView,
  LineageProvenanceView,
  PointInTimeView,
  ReconciliationCenterView,
  RevisionHistoryView,
} from '../modules/data-intelligence/components/GovernanceQualityAndDrViews.tsx';

function isValidSubmodule(value: string | undefined): value is DataCenterSubmoduleId {
  return DATA_CENTER_SUBMODULES.some((s) => s.id === value);
}

export function DataIntelligenceCenterPage() {
  const { submodule } = useParams<{ submodule?: string }>();
  const navigate = useNavigate();
  const { apiFetch, notify, stocks } = useTerminal();

  const activeSubmodule: DataCenterSubmoduleId = isValidSubmodule(submodule) ? submodule : 'overview';
  const [snapshot, setSnapshot] = useState<DataCenterDashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState('BBCA');

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await apiFetch<DataCenterDashboardSnapshot>('/api/v1/data-center/overview');
        setSnapshot(res);
        if (
          res.universeSymbols.length > 0 &&
          !res.universeSymbols.some((u) => u.symbol === selectedSymbol)
        ) {
          setSelectedSymbol(res.universeSymbols[0].symbol);
        }
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to load Institutional Data Intelligence Center.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiFetch, notify, selectedSymbol]
  );

  useEffect(() => {
    void loadSnapshot(false);
  }, []);

  const symbolOptions = useMemo(() => {
    if (snapshot?.universeSymbols && snapshot.universeSymbols.length > 0) {
      return snapshot.universeSymbols;
    }
    if (stocks.length > 0) {
      return stocks.map((s) => ({ symbol: s.symbol, name: s.name, currency: 'IDR' }));
    }
    return [{ symbol: 'BBCA', name: 'Bank Central Asia Tbk', currency: 'IDR' }];
  }, [snapshot, stocks]);

  const activeSubDef = useMemo(
    () => DATA_CENTER_SUBMODULES.find((s) => s.id === activeSubmodule) ?? DATA_CENTER_SUBMODULES[0],
    [activeSubmodule]
  );

  const navigateSubmodule = (sub: DataCenterSubmoduleId) => {
    navigate(`/data-intelligence/${sub}`);
  };

  const handleQuickReconciliation = async () => {
    setRefreshing(true);
    try {
      const res = await apiFetch<{
        run: { runCode: string; status: string; totalCompared: number; discrepancyCount: number };
      }>('/api/v1/data-center/reconciliation/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tolerancePct: 0.5 }),
      });
      notify(
        'info',
        `Reconciliation ${res.run.runCode}: ${res.run.status} (${res.run.discrepancyCount} discrepancies across ${res.run.totalCompared} bars).`
      );
      await loadSnapshot(true);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cross-source reconciliation failed.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Institutional Data Intelligence Center"
        subtitle="Authoritative enterprise data management, quality quarantine gate, point-in-time ledger, lineage, and DR infrastructure across all Wealth Management modules."
        meta={[
          `Submodule ${activeSubDef.code}: ${activeSubDef.label}`,
          snapshot ? `Engine: ${snapshot.kpis.engineLabel}` : 'Loading Registry...',
          snapshot ? `${snapshot.kpis.totalRecords.toLocaleString('en-US')} Governed Records` : '—',
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="dic-symbol" className="text-[11px] font-mono text-[var(--wt-muted)]">
              Issuer:
            </label>
            <select
              id="dic-symbol"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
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
              disabled={refreshing}
              onClick={() => void loadSnapshot(true)}
              className="wt-btn-secondary !h-8 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT SUBMODULE NAVIGATOR (01 - 17) */}
        <Panel className="lg:col-span-3 lg:sticky lg:top-16 overflow-hidden">
          <div className="px-3 py-2.5 border-b border-[var(--wt-border)] bg-[var(--wt-bg)]/50 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[var(--wt-text)]">
              <Database className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              <span>17 Data Governance Modules</span>
            </div>
            <ShieldCheck className="w-3.5 h-3.5 text-[#166534] dark:text-[#22C55E]" />
          </div>
          <nav aria-label="Institutional Data Intelligence Submodules" className="p-1.5 space-y-0.5 max-h-[72vh] overflow-y-auto">
            {DATA_CENTER_SUBMODULES.map((sub) => {
              const isActive = sub.id === activeSubmodule;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => navigateSubmodule(sub.id)}
                  className={`w-full text-left px-2.5 py-2 rounded transition-colors flex items-start gap-2 ${
                    isActive
                      ? 'bg-[var(--wt-blue)]/12 border border-[var(--wt-blue)]/40 text-[var(--wt-text)]'
                      : 'hover:bg-[var(--wt-bg)]/60 text-[var(--wt-muted)] hover:text-[var(--wt-text)] border border-transparent'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] font-semibold mt-0.5 shrink-0 ${
                      isActive ? 'text-[var(--wt-blue)]' : 'text-[var(--wt-muted)]'
                    }`}
                  >
                    {sub.code}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium leading-tight truncate">{sub.label}</div>
                    <div className="text-[10px] text-[var(--wt-muted)] truncate mt-0.5">{sub.shortDesc}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </Panel>

        {/* ACTIVE SUBMODULE WORKSPACE */}
        <div className="lg:col-span-9 min-w-0">
          {loading || !snapshot ? (
            <Panel>
              <TableSkeleton rows={8} cols={5} />
            </Panel>
          ) : (
            <>
              {activeSubmodule === 'overview' && (
                <DataOperationsOverview
                  snapshot={snapshot}
                  onNavigateSubmodule={navigateSubmodule}
                  onRunReconciliation={() => void handleQuickReconciliation()}
                />
              )}
              {activeSubmodule === 'sources' && (
                <DataSourceRegistryView
                  snapshot={snapshot}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'providers' && (
                <ProviderManagementView
                  snapshot={snapshot}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'financial-statements' && (
                <FinancialStatementRepoView
                  symbol={selectedSymbol}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'historical-ohlcv' && (
                <HistoricalOhlcvRepoView symbol={selectedSymbol} apiFetch={apiFetch} />
              )}
              {activeSubmodule === 'intraday' && (
                <IntradayRepoView symbol={selectedSymbol} apiFetch={apiFetch} />
              )}
              {activeSubmodule === 'corporate-actions' && (
                <CorporateActionEngineView
                  symbol={selectedSymbol}
                  snapshot={snapshot}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'normalization' && (
                <NormalizationEngineView apiFetch={apiFetch} notify={notify} />
              )}
              {activeSubmodule === 'quality' && (
                <DataQualityView
                  snapshot={snapshot}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'reconciliation' && (
                <ReconciliationCenterView
                  snapshot={snapshot}
                  symbol={selectedSymbol}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'point-in-time' && (
                <PointInTimeView symbol={selectedSymbol} apiFetch={apiFetch} notify={notify} />
              )}
              {activeSubmodule === 'lineage' && <LineageProvenanceView snapshot={snapshot} />}
              {activeSubmodule === 'freshness' && (
                <FreshnessMonitoringView
                  snapshot={snapshot}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'revisions' && <RevisionHistoryView snapshot={snapshot} />}
              {activeSubmodule === 'import-export' && (
                <ImportExportView
                  symbol={selectedSymbol}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
              {activeSubmodule === 'backup-recovery' && (
                <BackupRecoveryView apiFetch={apiFetch} notify={notify} />
              )}
              {activeSubmodule === 'access-governance' && (
                <AccessGovernanceView
                  snapshot={snapshot}
                  apiFetch={apiFetch}
                  notify={notify}
                  onRefresh={() => void loadSnapshot(true)}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
