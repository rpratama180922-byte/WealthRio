import React, { useEffect, useState } from 'react';
import { Plus, Play } from 'lucide-react';
import { Panel, SectionHeader, TableSkeleton } from '../../../components/ui/TerminalPrimitives.tsx';
import { statusTextColor, type DataCenterDashboardSnapshot } from '../types.ts';

type ApiFetchFn = <T>(path: string, init?: RequestInit) => Promise<T>;
type NotifyFn = (tone: 'success' | 'error' | 'info', message: string) => void;

// 02. Data Source Registry
export function DataSourceRegistryView({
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
  const [showAdd, setShowAdd] = useState(false);
  const [sourceCode, setSourceCode] = useState('');
  const [providerName, setProviderName] = useState('');
  const [category, setCategory] = useState('DAILY_OHLCV');
  const [integrationType, setIntegrationType] = useState<'REST_API' | 'WEB_FEED' | 'FILE_IMPORT' | 'INTERNAL_DB'>('REST_API');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceCode.trim() || !providerName.trim()) return;
    setSaving(true);
    try {
      await apiFetch('/api/v1/data-center/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceCode: sourceCode.trim(),
          providerName: providerName.trim(),
          category,
          integrationType,
        }),
      });
      notify('success', `Data source ${sourceCode.trim().toUpperCase()} saved.`);
      setSourceCode('');
      setProviderName('');
      setShowAdd(false);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save data source.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="Central Data Source Registry"
          meta={[`${snapshot.sources.length} Registered Providers`, 'No Secret Credentials Exposed']}
          actions={
            <button type="button" onClick={() => setShowAdd((v) => !v)} className="wt-btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" />
              <span>Register Source</span>
            </button>
          }
        />

        {showAdd && (
          <form onSubmit={handleSave} className="p-4 border-b border-[var(--wt-border)] bg-[var(--wt-bg)]/40 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
            <input
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder="SOURCE_CODE (e.g. IDX_RTI)"
              className="wt-input font-mono"
              required
            />
            <input
              value={providerName}
              onChange={(e) => setProviderName(e.target.value)}
              placeholder="Provider Display Name"
              className="wt-input sm:col-span-2"
              required
            />
            <select aria-label="Data category" value={category} onChange={(e) => setCategory(e.target.value)} className="wt-input">
              <option value="DAILY_OHLCV">DAILY_OHLCV</option>
              <option value="INTRADAY_OHLCV">INTRADAY_OHLCV</option>
              <option value="MARKET_INDICES">MARKET_INDICES</option>
              <option value="FUNDAMENTALS">FUNDAMENTALS</option>
              <option value="CORPORATE_ACTIONS">CORPORATE_ACTIONS</option>
              <option value="FOREIGN_FLOW">FOREIGN_FLOW</option>
              <option value="BROKER_SUMMARY">BROKER_SUMMARY</option>
              <option value="ORDER_BOOK">ORDER_BOOK</option>
              <option value="FX">FX</option>
              <option value="COMMODITIES">COMMODITIES</option>
              <option value="ECONOMIC_INDICATORS">ECONOMIC_INDICATORS</option>
            </select>
            <div className="flex gap-2">
              <select
                aria-label="Integration type"
                value={integrationType}
                onChange={(e) => setIntegrationType(e.target.value as typeof integrationType)}
                className="wt-input flex-1"
              >
                <option value="REST_API">REST_API</option>
                <option value="WEB_FEED">WEB_FEED</option>
                <option value="FILE_IMPORT">FILE_IMPORT</option>
                <option value="INTERNAL_DB">INTERNAL_DB</option>
              </select>
              <button type="submit" disabled={saving} className="wt-btn-primary">
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Source ID</th>
                <th className="text-left px-3 py-2">Provider & Coverage</th>
                <th className="text-left px-3 py-2">Category</th>
                <th className="text-left px-3 py-2">Type / Auth</th>
                <th className="text-left px-3 py-2">Frequency</th>
                <th className="text-right px-3 py-2">Reliability</th>
                <th className="text-left px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.sources.map((src) => (
                <tr key={src.id} className="wt-table-row">
                  <td className="px-3 py-2.5 font-mono font-semibold text-[var(--wt-blue)]">{src.sourceCode}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-[var(--wt-text)]">{src.providerName}</div>
                    <div className="text-[10.5px] text-[var(--wt-muted)]">
                      {src.coverageScope} · From {src.historicalFromDate ?? '2020-01-01'} · {src.licenseRestrictions}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">{src.category}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">
                    {src.integrationType} / {src.authMethod}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">{src.updateFrequency}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{src.reliabilityScore}%</td>
                  <td className={`px-3 py-2.5 font-mono font-semibold ${statusTextColor(src.connectionStatus)}`}>
                    {src.connectionStatus}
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

// 03. Market Data Provider Management
export function ProviderManagementView({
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
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);

  const handlePatch = async (sourceCode: string, patch: Record<string, unknown>) => {
    setUpdatingCode(sourceCode);
    try {
      await apiFetch(`/api/v1/data-center/sources/${encodeURIComponent(sourceCode)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      notify('success', `Provider ${sourceCode} routing updated.`);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update provider routing.');
    } finally {
      setUpdatingCode(null);
    }
  };

  return (
    <Panel>
      <SectionHeader
        title="Market Data Provider Prioritization & Fallback Routing"
        meta={['Zero Fabricated Fallback Policy', 'Priority 1 = Primary Authoritative Feed']}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="wt-table-head">
              <th className="text-left px-3 py-2">Priority</th>
              <th className="text-left px-3 py-2">Provider</th>
              <th className="text-left px-3 py-2">Fallback Source</th>
              <th className="text-left px-3 py-2">Health Status</th>
              <th className="text-left px-3 py-2">Enabled</th>
              <th className="text-right px-3 py-2">Routing Controls</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.sources.map((src) => (
              <tr key={src.id} className="wt-table-row">
                <td className="px-3 py-2.5 font-mono font-semibold">P{src.priorityOrder}</td>
                <td className="px-3 py-2.5">
                  <div className="font-medium text-[var(--wt-text)]">{src.providerName}</div>
                  <div className="font-mono text-[10px] text-[var(--wt-muted)]">
                    {src.sourceCode} · {src.category}
                  </div>
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px]">{src.fallbackSourceCode ?? 'NONE (Strict Reject)'}</td>
                <td className={`px-3 py-2.5 font-mono font-semibold ${statusTextColor(src.connectionStatus)}`}>
                  {src.connectionStatus}
                </td>
                <td className="px-3 py-2.5 font-mono">{src.isEnabled ? 'YES' : 'NO'}</td>
                <td className="px-3 py-2.5 text-right space-x-1.5">
                  <button
                    type="button"
                    disabled={updatingCode === src.sourceCode}
                    onClick={() => handlePatch(src.sourceCode, { priorityOrder: Math.max(1, src.priorityOrder - 1) })}
                    className="wt-btn-secondary text-[11px]"
                  >
                    Promote
                  </button>
                  <button
                    type="button"
                    disabled={updatingCode === src.sourceCode}
                    onClick={() => handlePatch(src.sourceCode, { isEnabled: !src.isEnabled })}
                    className="wt-btn-secondary text-[11px]"
                  >
                    {src.isEnabled ? 'Disable' : 'Enable'}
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

// 04. Financial Statement Repository
export function FinancialStatementRepoView({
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
  const [data, setData] = useState<{
    symbol: string;
    name: string;
    asOfTimestamp: string;
    statements: Array<{
      id: string;
      statementType: string;
      fiscalYear: number | null;
      periodLabel: string;
      publicationDate: string;
      currency: string;
      isAudited: boolean;
      sourceProvider: string;
      items: Array<{ lineCode: string; lineName: string; amount: number }>;
    }>;
    pitVersions: Array<{
      id: string;
      periodKey: string;
      version: number;
      publicationDate: string;
      availableAt: string;
      isRestated: boolean;
      payload: Record<string, unknown>;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [periodKey, setPeriodKey] = useState('FY 2024');
  const [pubDate, setPubDate] = useState('2025-03-15');
  const [totalAssets, setTotalAssets] = useState('1400000000000000');
  const [totalLiabilities, setTotalLiabilities] = useState('1150000000000000');
  const [totalEquity, setTotalEquity] = useState('250000000000000');
  const [reason, setReason] = useState('Audited restatement verification');
  const [submitting, setSubmitting] = useState(false);

  const loadStatements = () => {
    setLoading(true);
    apiFetch<NonNullable<typeof data>>(`/api/v1/data-center/financial-statements/${encodeURIComponent(symbol)}`)
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatements();
  }, [symbol]);

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/data-center/financial-statements/revision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          periodKey,
          effectiveDate: '2024-12-31',
          publicationDate: pubDate,
          revisionReason: reason,
          payload: {
            totalAssets: Number(totalAssets),
            totalLiabilities: Number(totalLiabilities),
            totalEquity: Number(totalEquity),
          },
        }),
      });
      notify('success', `Financial statement revision recorded for ${symbol} (${periodKey}).`);
      loadStatements();
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Statement validation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <TableSkeleton rows={6} cols={5} />;

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title={`Central Financial Statement Repository — ${symbol} (${data?.name ?? ''})`}
          meta={[`${data?.statements.length ?? 0} Canonical Statements`, `${data?.pitVersions.length ?? 0} PiT Versions`]}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Period</th>
                <th className="text-left px-3 py-2">Statement</th>
                <th className="text-left px-3 py-2">Publication Date</th>
                <th className="text-left px-3 py-2">Currency / Audit</th>
                <th className="text-left px-3 py-2">Source</th>
                <th className="text-right px-3 py-2">Line Items</th>
              </tr>
            </thead>
            <tbody>
              {(data?.statements ?? []).map((st) => (
                <tr key={st.id} className="wt-table-row">
                  <td className="px-3 py-2 font-mono font-semibold">{st.periodLabel || st.fiscalYear}</td>
                  <td className="px-3 py-2 font-mono">{st.statementType}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{st.publicationDate}</td>
                  <td className="px-3 py-2 font-mono">
                    {st.currency} · {st.isAudited ? 'AUDITED' : 'UNAUDITED'}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{st.sourceProvider}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{st.items.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <SectionHeader title="Record Audited Restatement / PiT Financial Revision" meta={['Enforces Assets = Liabilities + Equity Guard']} />
        <form onSubmit={handleSubmitRevision} className="p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Period</label>
            <input aria-label="Fiscal period key" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Publication Date</label>
            <input aria-label="Publication date" type="date" value={pubDate} onChange={(e) => setPubDate(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Total Assets</label>
            <input aria-label="Total assets" value={totalAssets} onChange={(e) => setTotalAssets(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Total Liabilities</label>
            <input aria-label="Total liabilities" value={totalLiabilities} onChange={(e) => setTotalLiabilities(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Total Equity</label>
            <input aria-label="Total equity" value={totalEquity} onChange={(e) => setTotalEquity(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={submitting} className="wt-btn-primary w-full justify-center">
              {submitting ? 'Validating...' : 'Publish Revision'}
            </button>
          </div>
          <div className="sm:col-span-3 lg:col-span-6">
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Revision / restatement reason..."
              className="wt-input w-full"
            />
          </div>
        </form>
      </Panel>
    </div>
  );
}

// 05. Historical OHLCV Repository
export function HistoricalOhlcvRepoView({
  symbol,
  apiFetch,
}: {
  symbol: string;
  apiFetch: ApiFetchFn;
}) {
  const [adjusted, setAdjusted] = useState(true);
  const [data, setData] = useState<{
    symbol: string;
    name: string;
    bars: Array<{
      priceDate: string;
      rawOpen: number;
      rawHigh: number;
      rawLow: number;
      rawClose: number;
      adjustedClose: number;
      rawVolume: number;
      cumulativeFactor: number;
      appliedEvents: string[];
    }>;
    governance: { version: number; qualityStatus: string; lineageId: string };
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<NonNullable<typeof data>>(
      `/api/v1/data-center/ohlcv/${encodeURIComponent(symbol)}?adjusted=${adjusted}&limit=60`
    )
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [symbol, adjusted]);

  if (loading) return <TableSkeleton rows={8} cols={7} />;

  const bars = [...(data?.bars ?? [])].reverse().slice(0, 30);

  return (
    <Panel>
      <SectionHeader
        title={`Historical OHLCV Repository — ${symbol}`}
        meta={[
          `Dataset v${data?.governance.version ?? 1}`,
          `Quality: ${data?.governance.qualityStatus ?? 'VALID'}`,
          `Lineage: ${data?.governance.lineageId ?? '—'}`,
        ]}
        actions={
          <button
            type="button"
            onClick={() => setAdjusted((v) => !v)}
            className="wt-btn-secondary text-xs"
          >
            Mode: {adjusted ? 'Corporate-Action Adjusted' : 'Unadjusted Raw'}
          </button>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="wt-table-head">
              <th className="text-left px-3 py-2">Date</th>
              <th className="text-right px-3 py-2">Raw Open</th>
              <th className="text-right px-3 py-2">Raw High</th>
              <th className="text-right px-3 py-2">Raw Low</th>
              <th className="text-right px-3 py-2">Raw Close</th>
              <th className="text-right px-3 py-2">Adj Close</th>
              <th className="text-right px-3 py-2">Factor</th>
              <th className="text-right px-3 py-2">Volume</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.priceDate} className="wt-table-row font-mono tabular-nums">
                <td className="px-3 py-2">{b.priceDate}</td>
                <td className="px-3 py-2 text-right">{b.rawOpen.toLocaleString('en-US')}</td>
                <td className="px-3 py-2 text-right">{b.rawHigh.toLocaleString('en-US')}</td>
                <td className="px-3 py-2 text-right">{b.rawLow.toLocaleString('en-US')}</td>
                <td className="px-3 py-2 text-right">{b.rawClose.toLocaleString('en-US')}</td>
                <td className="px-3 py-2 text-right font-semibold text-[var(--wt-blue)]">
                  {b.adjustedClose.toLocaleString('en-US')}
                </td>
                <td className="px-3 py-2 text-right text-[var(--wt-muted)]">{b.cumulativeFactor.toFixed(6)}</td>
                <td className="px-3 py-2 text-right">{b.rawVolume.toLocaleString('en-US')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// 06. Intraday Data Repository
export function IntradayRepoView({
  symbol,
  apiFetch,
}: {
  symbol: string;
  apiFetch: ApiFetchFn;
}) {
  const [rows, setRows] = useState<
    Array<{ id: string; symbol: string; timestampUtc: string; interval: string; open: number; high: number; low: number; close: number; volume: number; sourceProvider: string }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ rows: typeof rows }>(`/api/v1/data-center/intraday?symbol=${encodeURIComponent(symbol)}`)
      .then((res) => setRows(res.rows ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [symbol]);

  if (loading) return <TableSkeleton rows={5} cols={6} />;

  return (
    <Panel>
      <SectionHeader
        title={`Intraday OHLCV Repository — ${symbol}`}
        meta={['IDX Session 1 & Session 2 Coverage', `${rows.length} Stored Intraday Bars`]}
      />
      {rows.length === 0 ? (
        <div className="p-6 text-xs text-[var(--wt-muted)]">
          No intraday bars ingested yet for {symbol}. Use Submodule 15 (Data Import & Export) or Smart Money Lab L2 importer to populate session bars without fabricating synthetic ticks.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Timestamp (UTC)</th>
                <th className="text-left px-3 py-2">Interval</th>
                <th className="text-right px-3 py-2">Open</th>
                <th className="text-right px-3 py-2">High</th>
                <th className="text-right px-3 py-2">Low</th>
                <th className="text-right px-3 py-2">Close</th>
                <th className="text-right px-3 py-2">Volume</th>
                <th className="text-left px-3 py-2">Source</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="wt-table-row font-mono tabular-nums">
                  <td className="px-3 py-2">{String(r.timestampUtc).slice(0, 19).replace('T', ' ')}</td>
                  <td className="px-3 py-2">{r.interval}</td>
                  <td className="px-3 py-2 text-right">{r.open}</td>
                  <td className="px-3 py-2 text-right">{r.high}</td>
                  <td className="px-3 py-2 text-right">{r.low}</td>
                  <td className="px-3 py-2 text-right font-semibold">{r.close}</td>
                  <td className="px-3 py-2 text-right">{r.volume.toLocaleString('en-US')}</td>
                  <td className="px-3 py-2">{r.sourceProvider}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

// 07. Corporate Action Adjustment Engine
export function CorporateActionEngineView({
  symbol,
  snapshot,
  apiFetch,
  notify,
  onRefresh,
}: {
  symbol: string;
  snapshot: DataCenterDashboardSnapshot;
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
  onRefresh: () => void;
}) {
  const [actionType, setActionType] = useState<'STOCK_SPLIT' | 'REVERSE_SPLIT' | 'CASH_DIVIDEND' | 'STOCK_DIVIDEND' | 'RIGHTS_ISSUE' | 'BONUS_SHARES'>('STOCK_SPLIT');
  const [effectiveDate, setEffectiveDate] = useState('2025-06-15');
  const [num, setNum] = useState('5');
  const [den, setDen] = useState('1');
  const [dps, setDps] = useState('250');
  const [exPrice, setExPrice] = useState('7000');
  const [preview, setPreview] = useState<{
    step: { singleEventFactor: number; formulaNotes: string };
    applied: boolean;
    previewBars: Array<{ priceDate: string; rawClose: number; adjustedClose: number; cumulativeFactor: number }>;
  } | null>(null);
  const [running, setRunning] = useState(false);

  const runAdjustment = async (apply: boolean) => {
    setRunning(true);
    try {
      const res = await apiFetch<NonNullable<typeof preview>>('/api/v1/data-center/corporate-actions/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          actionType,
          effectiveDate,
          ratioNumerator: Number(num),
          ratioDenominator: Number(den),
          cashAmountPerShare: Number(dps),
          exercisePrice: Number(exPrice),
          apply,
        }),
      });
      setPreview(res);
      notify(apply ? 'success' : 'info', apply ? `Applied adjustment factor to ${symbol}.` : `Preview calculated: ${res.step.formulaNotes}`);
      if (apply) onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Corporate action computation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title={`Corporate Action Adjustment Engine — ${symbol}`}
          meta={['Versioned Backward Factor Calculation', 'Preserves Raw Unadjusted Series']}
        />
        <div className="p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Action Type</label>
            <select aria-label="Corporate action type" value={actionType} onChange={(e) => setActionType(e.target.value as typeof actionType)} className="wt-input w-full">
              <option value="STOCK_SPLIT">STOCK_SPLIT</option>
              <option value="REVERSE_SPLIT">REVERSE_SPLIT</option>
              <option value="CASH_DIVIDEND">CASH_DIVIDEND</option>
              <option value="STOCK_DIVIDEND">STOCK_DIVIDEND</option>
              <option value="RIGHTS_ISSUE">RIGHTS_ISSUE (TERP)</option>
              <option value="BONUS_SHARES">BONUS_SHARES</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Ex / Effective Date</label>
            <input aria-label="Ex or effective date" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">New Shares (Num)</label>
            <input aria-label="New shares numerator" value={num} onChange={(e) => setNum(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">Old Shares (Den)</label>
            <input aria-label="Old shares denominator" value={den} onChange={(e) => setDen(e.target.value)} className="wt-input w-full font-mono" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[var(--wt-muted)] mb-1">DPS / Exercise Price</label>
            <input
              aria-label="Dividend per share or exercise price"
              value={actionType === 'CASH_DIVIDEND' ? dps : exPrice}
              onChange={(e) => (actionType === 'CASH_DIVIDEND' ? setDps(e.target.value) : setExPrice(e.target.value))}
              className="wt-input w-full font-mono"
            />
          </div>
          <div className="flex items-end gap-2">
            <button type="button" disabled={running} onClick={() => runAdjustment(false)} className="wt-btn-secondary flex-1 justify-center">
              Preview
            </button>
            <button type="button" disabled={running} onClick={() => runAdjustment(true)} className="wt-btn-primary flex-1 justify-center">
              Apply
            </button>
          </div>
        </div>

        {preview && (
          <div className="px-4 pb-4 space-y-2 text-xs">
            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 font-mono">
              Factor: <span className="text-[var(--wt-blue)] font-semibold">{preview.step.singleEventFactor}</span> — {preview.step.formulaNotes}
            </div>
          </div>
        )}
      </Panel>

      <Panel>
        <SectionHeader title="Applied Corporate Action Adjustment Ledger" />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-3 py-2">Symbol</th>
                <th className="text-left px-3 py-2">Action</th>
                <th className="text-left px-3 py-2">Effective Date</th>
                <th className="text-right px-3 py-2">Adj Factor</th>
                <th className="text-left px-3 py-2">Formula / Notes</th>
                <th className="text-left px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.corporateActionAdjustments.slice(0, 25).map((adj) => (
                <tr key={adj.id} className="wt-table-row">
                  <td className="px-3 py-2 font-mono font-semibold">{adj.symbol}</td>
                  <td className="px-3 py-2 font-mono">{adj.actionType}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{adj.effectiveDate}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--wt-blue)]">{Number(adj.adjustmentFactor).toFixed(6)}</td>
                  <td className="px-3 py-2 text-[var(--wt-muted)]">{adj.formulaNotes}</td>
                  <td className={`px-3 py-2 font-mono font-semibold ${statusTextColor(adj.status)}`}>{adj.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// 08. Data Normalization Engine
export function NormalizationEngineView({
  apiFetch,
  notify,
}: {
  apiFetch: ApiFetchFn;
  notify: NotifyFn;
}) {
  const [rawInput, setRawInput] = useState(
    JSON.stringify(
      [
        { ticker: 'bbca.jk', date: '2026-11-24T09:00:00Z', open: 10150, high: 10300, low: 10100, close: 10250, volume: 45200000, currency: 'idr' },
        { ticker: 'BBRI', date: '2026-11-24', open: 4500, high: 4400, low: 4600, close: 4550, volume: 12000000, currency: 'IDR' },
      ],
      null,
      2
    )
  );
  const [output, setOutput] = useState<{
    normalized: Array<Record<string, unknown>>;
    validation: { summary: { total: number; valid: number; quarantined: number }; quarantinedRecords: Array<{ entityKey: string; ruleCode: string; details: string }> };
  } | null>(null);

  const handleNormalize = async () => {
    try {
      const parsed = JSON.parse(rawInput) as unknown[];
      const res = await apiFetch<NonNullable<typeof output>>('/api/v1/data-center/normalize/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: parsed }),
      });
      setOutput(res);
      notify('info', `Normalized ${res.validation.summary.total} rows (${res.validation.summary.quarantined} quarantined).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Normalization failed — verify valid JSON array.');
    }
  };

  return (
    <Panel>
      <SectionHeader
        title="Canonical Data Normalization & Schema Sandbox"
        meta={['Strips .JK Suffix', 'Standardizes ISO Dates & Currency', 'Detects OHLC Violations']}
        actions={
          <button type="button" onClick={handleNormalize} className="wt-btn-primary text-xs">
            <Play className="w-3.5 h-3.5" />
            <span>Run Normalization</span>
          </button>
        }
      />
      <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block font-mono text-[10px] text-[var(--wt-muted)] mb-1">Raw Feed Payload (JSON Array)</label>
          <textarea
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            rows={10}
            className="wt-input w-full font-mono text-[11px]"
          />
        </div>
        <div className="space-y-2">
          <div className="font-mono text-[10px] text-[var(--wt-muted)]">Normalization & Quarantine Gate Result</div>
          {!output ? (
            <div className="p-4 border border-dashed border-[var(--wt-border)] rounded text-[var(--wt-muted)]">
              Click "Run Normalization" to test ticker normalization, date parsing, and OHLC validation.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 font-mono">
                Total: {output.validation.summary.total} · Valid: {output.validation.summary.valid} · Quarantined: {output.validation.summary.quarantined}
              </div>
              {output.validation.quarantinedRecords.map((q, idx) => (
                <div key={idx} className="p-2 rounded border border-[#B91C1C]/40 bg-[#B91C1C]/10 text-[#F87171] font-mono text-[11px]">
                  [{q.ruleCode}] {q.entityKey}: {q.details}
                </div>
              ))}
              <pre className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]/50 font-mono text-[10.5px] overflow-x-auto max-h-52">
                {JSON.stringify(output.normalized, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
