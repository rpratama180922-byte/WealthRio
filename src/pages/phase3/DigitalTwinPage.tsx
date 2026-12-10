import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Play, Layers, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  PageHeader,
  Panel,
  SectionHeader,
  MetricStrip,
  FinancialTable,
  EChartBox,
  StatusTextBadge,
  TableSkeleton,
  type FinancialColumn,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type {
  CompanyScenarioOutcome,
  DigitalTwinEntityType,
  DigitalTwinSimulationComparison,
} from '../../lib/phase3/digitalTwinEngine.ts';

interface TwinRow {
  id: string;
  entityType: string;
  entityId: string;
  name: string;
  currentVersion: number;
  validationStatus: string;
  lastSyncedAt: string;
}

interface SnapshotRow {
  id: string;
  twinId: string;
  version: number;
  dataHash: string;
  createdAt: string;
}

interface SavedScenarioRow {
  id: string;
  scenarioType: string;
  name: string;
  estimationMode: string;
  version: string;
  createdAt: string;
  outputsJson: {
    portfolioImpactPct?: number | null;
  };
}

interface DigitalTwinRegistryPayload {
  twins: TwinRow[];
  snapshots: SnapshotRow[];
  recentScenarios: SavedScenarioRow[];
}

const ENTITY_TYPES: Array<{ value: DigitalTwinEntityType; label: string }> = [
  { value: 'COMPANY', label: 'COMPANY (Emiten)' },
  { value: 'EQUITY_INSTRUMENT', label: 'EQUITY_INSTRUMENT' },
  { value: 'PORTFOLIO', label: 'PORTFOLIO (Aktif)' },
  { value: 'INDUSTRY', label: 'INDUSTRY (Sektor)' },
  { value: 'MARKET_REGIME', label: 'MARKET_REGIME (Makro)' },
  { value: 'STRATEGY', label: 'STRATEGY (Kuantitatif)' },
  { value: 'FINANCIAL_MODEL', label: 'FINANCIAL_MODEL' },
];

export function DigitalTwinPage() {
  const { stocks, apiFetch, notify } = useTerminal();
  const [symbol, setSymbol] = useState('BBCA');
  const [entityType, setEntityType] = useState<DigitalTwinEntityType>('COMPANY');
  const [registry, setRegistry] = useState<DigitalTwinRegistryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [simulating, setSimulating] = useState(false);

  // Scenario Builder Shocks
  const [scenarioName, setScenarioName] = useState('Stres Suku Bunga BI +100bps & Depresiasi Rupiah');
  const [scenarioType, setScenarioType] = useState<'COMBINED' | 'MACRO' | 'COMPANY' | 'MARKET' | 'PORTFOLIO'>('COMBINED');
  const [biRateShiftBps, setBiRateShiftBps] = useState(100);
  const [usdIdrShockPct, setUsdIdrShockPct] = useState(5);
  const [ihsgShockPct, setIhsgShockPct] = useState(-10);
  const [revenueGrowthDeltaPct, setRevenueGrowthDeltaPct] = useState(-2.5);
  const [ebitMarginDeltaPct, setEbitMarginDeltaPct] = useState(-1.5);
  const [crisisCorrelationMultiplier, setCrisisCorrelationMultiplier] = useState(1.35);

  const [comparison, setComparison] = useState<DigitalTwinSimulationComparison | null>(null);

  const loadRegistry = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<DigitalTwinRegistryPayload>('/api/digital-twin');
      setRegistry(data);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Digital Twin registry.');
    } finally {
      setLoading(false);
    }
  };

  const runSimulation = async (targetSym = symbol, targetEntityType = entityType) => {
    setSimulating(true);
    try {
      const res = await apiFetch<{ comparison: DigitalTwinSimulationComparison }>('/api/digital-twin/simulate', {
        method: 'POST',
        body: JSON.stringify({
          symbol: targetSym,
          twinEntityType: targetEntityType,
          scenarioType,
          scenarioName,
          shocks: {
            biRateShiftBps,
            usdIdrShockPct,
            ihsgShockPct,
            revenueGrowthDeltaPct,
            ebitMarginDeltaPct,
            capexPctDelta: 0.5,
            terminalGrowthDeltaPct: -0.25,
            equityRiskPremiumDeltaPct: biRateShiftBps > 0 ? 0.5 : 0,
            advHaircutPct: ihsgShockPct < -5 ? 25 : 0,
            crisisCorrelationMultiplier,
          },
        }),
      });
      setComparison(res.comparison);
      await loadRegistry();
      notify('success', `Simulasi Digital Twin ${targetSym} selesai (${res.comparison.scenarios.length} skenario).`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan simulasi Digital Twin.');
    } finally {
      setSimulating(false);
    }
  };

  useEffect(() => {
    void loadRegistry();
    void runSimulation('BBCA', 'COMPANY');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSyncSnapshot = async () => {
    setSyncing(true);
    try {
      const targetEntityId = entityType === 'PORTFOLIO' ? 'ACTIVE_PORTFOLIO' : entityType === 'MARKET_REGIME' ? 'IDX_MACRO' : symbol;
      const res = await apiFetch<{ twin: TwinRow; snapshot: SnapshotRow }>('/api/digital-twin/sync', {
        method: 'POST',
        body: JSON.stringify({
          entityType,
          entityId: targetEntityId,
        }),
      });
      notify('success', `Snapshot immutable v${res.snapshot.version} tersimpan (Hash: ${res.snapshot.dataHash}).`);
      await loadRegistry();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat snapshot Digital Twin.');
    } finally {
      setSyncing(false);
    }
  };

  const valuationChartOption = useMemo(() => {
    if (!comparison) return {};
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 56, right: 24, top: 24, bottom: 56 },
      xAxis: {
        type: 'category',
        data: comparison.scenarios.map((s) => s.caseKind),
        axisLabel: { fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: 'IDR/Saham',
        axisLabel: { formatter: (v: number) => `${Math.round(v).toLocaleString('id-ID')}` },
      },
      series: [
        {
          name: 'Nilai Intrinsik Model',
          type: 'bar',
          data: comparison.scenarios.map((s) => ({
            value: Math.round(s.intrinsicValuePerShare ?? 0),
            itemStyle: {
              color:
                s.caseKind === 'BULL'
                  ? '#16A34A'
                  : s.caseKind === 'SEVERE_STRESS' || s.caseKind === 'BEAR'
                    ? '#EF4444'
                    : s.caseKind === 'USER_DEFINED'
                      ? '#F59E0B'
                      : '#3B82F6',
            },
          })),
        },
      ],
    };
  }, [comparison]);

  const tornadoChartOption = useMemo(() => {
    if (!comparison || comparison.tornadoSensitivities.length === 0) return {};
    const items = comparison.tornadoSensitivities;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 130, right: 32, top: 20, bottom: 32 },
      xAxis: {
        type: 'value',
        name: 'Spread Nilai (IDR)',
      },
      yAxis: {
        type: 'category',
        data: items.map((t) => t.driver),
        axisLabel: { fontSize: 10 },
      },
      series: [
        {
          name: 'Sensitivitas Tornado (IDR)',
          type: 'bar',
          data: items.map((t) => Math.round(t.spreadIdr)),
          itemStyle: { color: '#6366F1' },
        },
      ],
    };
  }, [comparison]);

  const scenarioCols: FinancialColumn<CompanyScenarioOutcome>[] = [
    {
      key: 'caseKind',
      label: 'Skenario',
      sticky: true,
      sortValue: (r) => r.caseKind,
      exportValue: (r) => `${r.caseKind} - ${r.name}`,
      render: (r) => (
        <div>
          <div className="font-mono font-semibold text-[var(--wt-blue)]">{r.caseKind}</div>
          <div className="text-[10.5px] text-[var(--wt-muted)] truncate max-w-[200px]">{r.name}</div>
        </div>
      ),
    },
    {
      key: 'estimationMode',
      label: 'Mode Estimasi',
      sortValue: (r) => r.estimationMode,
      render: (r) => (
        <StatusTextBadge
          label={r.estimationMode}
          tone={r.estimationMode === 'DETERMINISTIC' ? 'info' : 'warning'}
        />
      ),
    },
    {
      key: 'waccPct',
      label: 'WACC (%)',
      align: 'right',
      sortValue: (r) => r.waccPct,
      render: (r) => <span className="font-mono tabular-nums">{r.waccPct.toFixed(2)}%</span>,
    },
    {
      key: 'intrinsicValuePerShare',
      label: 'Nilai Wajar / Sh',
      align: 'right',
      sortValue: (r) => r.intrinsicValuePerShare ?? 0,
      render: (r) => (
        <span className="font-mono tabular-nums font-semibold">
          {r.intrinsicValuePerShare !== null ? formatIDR(r.intrinsicValuePerShare) : '—'}
        </span>
      ),
    },
    {
      key: 'marginOfSafetyPct',
      label: 'Margin of Safety',
      align: 'right',
      sortValue: (r) => r.marginOfSafetyPct ?? -999,
      render: (r) => {
        const v = r.marginOfSafetyPct;
        return (
          <span
            className={`font-mono tabular-nums font-semibold ${
              v === null
                ? 'text-[var(--wt-muted)]'
                : v >= 10
                  ? 'text-[#166534] dark:text-[#22C55E]'
                  : v >= 0
                    ? 'text-[#92400E] dark:text-[#F59E0B]'
                    : 'text-[#B91C1C] dark:text-[#F87171]'
            }`}
          >
            {v !== null ? formatPct(v) : '—'}
          </span>
        );
      },
    },
    {
      key: 'year5Revenue',
      label: 'Proyeksi Rev Y5',
      align: 'right',
      sortValue: (r) => r.year5Revenue ?? 0,
      render: (r) => (
        <span className="font-mono tabular-nums">{r.year5Revenue !== null ? formatCompactIDR(r.year5Revenue) : '—'}</span>
      ),
    },
    {
      key: 'drawdownRiskEstimatePct',
      label: 'Est. Drawdown (Stat.)',
      align: 'right',
      sortValue: (r) => r.drawdownRiskEstimatePct,
      render: (r) => (
        <span className="font-mono tabular-nums text-[#B91C1C] dark:text-[#F87171]">
          -{r.drawdownRiskEstimatePct.toFixed(1)}%
        </span>
      ),
    },
    {
      key: 'balanced',
      label: 'Neraca Balance',
      sortValue: (r) => (r.allYearsBalanced ? 'OK' : 'WARN'),
      render: (r) => (
        <StatusTextBadge
          label={r.allYearsBalanced ? 'BALANCED' : 'CHECK'}
          tone={r.allYearsBalanced ? 'positive' : 'negative'}
        />
      ),
    },
  ];

  const baseCase = comparison?.scenarios.find((s) => s.caseKind === 'BASE');
  const userCase = comparison?.scenarios.find((s) => s.caseKind === 'USER_DEFINED');

  return (
    <div className="space-y-4">
      <PageHeader
        title="Advanced Digital Twin & Scenario Intelligence"
        subtitle="Kembaran digital terversi untuk 7 tipe entitas (Emiten, Instrumen, Sektor, Rezim Makro, Portofolio, Strategi, Model) lengkap dengan simulasi shock deterministik vs statistik."
        meta={['M02 Digital Twin', 'Immutable Snapshots', `Baseline v${comparison?.baselineSnapshotVersion ?? 1}`]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="dt-entity-type" className="sr-only">
              Pilih tipe entitas Digital Twin
            </label>
            <select
              id="dt-entity-type"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as DigitalTwinEntityType)}
              className="wt-select"
            >
              {ENTITY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <label htmlFor="dt-symbol" className="sr-only">
              Pilih emiten fokus
            </label>
            <select
              id="dt-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="wt-select"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSyncSnapshot}
              disabled={syncing}
              className="wt-btn-secondary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Menyimpan...' : 'Buat Snapshot Immutable'}</span>
            </button>
          </div>
        }
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Twin Terdaftar', value: `${registry?.twins.length ?? 0}` },
          { label: 'Versi Snapshot', value: `${registry?.snapshots.length ?? 0}` },
          {
            label: 'Nilai Wajar Base Case',
            value: baseCase?.intrinsicValuePerShare ? formatIDR(baseCase.intrinsicValuePerShare) : '—',
          },
          {
            label: 'Nilai Wajar Skenario Kustom',
            value: userCase?.intrinsicValuePerShare ? formatIDR(userCase.intrinsicValuePerShare) : '—',
            tone: (userCase?.marginOfSafetyPct ?? 0) >= 0 ? 'positive' : 'warning',
          },
          {
            label: 'Transmisi Portofolio (Shock)',
            value:
              comparison?.portfolioTransmission != null
                ? formatPct(comparison.portfolioTransmission.portfolioImpactPct)
                : 'Belum ada holding',
            tone:
              (comparison?.portfolioTransmission?.portfolioImpactPct ?? 0) < -5
                ? 'negative'
                : 'neutral',
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel>
          <SectionHeader title="Builder Skenario Shock Terpadu" meta={['Non-Destructive Simulation']} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSimulation(symbol, entityType);
            }}
            className="wt-panel-pad space-y-2.5 text-xs"
          >
            <div>
              <label htmlFor="dt-scen-name" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Nama Skenario
              </label>
              <input
                id="dt-scen-name"
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                className="wt-input w-full"
              />
            </div>

            <div>
              <label htmlFor="dt-scen-type" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Domain Skenario
              </label>
              <select
                id="dt-scen-type"
                value={scenarioType}
                onChange={(e) => setScenarioType(e.target.value as typeof scenarioType)}
                className="wt-select w-full"
              >
                <option value="COMBINED">COMBINED (Makro + Perusahaan + Portofolio)</option>
                <option value="MACRO">MACRO (BI-Rate &amp; Kurs)</option>
                <option value="COMPANY">COMPANY (Pertumbuhan &amp; Margin)</option>
                <option value="MARKET">MARKET (IHSG &amp; Likuiditas)</option>
                <option value="PORTFOLIO">PORTFOLIO (Korelasi Krisis)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="dt-bi" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  BI-Rate Shift (bps)
                </label>
                <input
                  id="dt-bi"
                  type="number"
                  step="25"
                  value={biRateShiftBps}
                  onChange={(e) => setBiRateShiftBps(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="dt-fx" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  USD/IDR Shock (%)
                </label>
                <input
                  id="dt-fx"
                  type="number"
                  step="0.5"
                  value={usdIdrShockPct}
                  onChange={(e) => setUsdIdrShockPct(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="dt-ihsg" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  IHSG Market Shock (%)
                </label>
                <input
                  id="dt-ihsg"
                  type="number"
                  step="1"
                  value={ihsgShockPct}
                  onChange={(e) => setIhsgShockPct(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="dt-rev" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Delta Growth Rev (%)
                </label>
                <input
                  id="dt-rev"
                  type="number"
                  step="0.5"
                  value={revenueGrowthDeltaPct}
                  onChange={(e) => setRevenueGrowthDeltaPct(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="dt-ebit" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Delta Margin EBIT (%)
                </label>
                <input
                  id="dt-ebit"
                  type="number"
                  step="0.5"
                  value={ebitMarginDeltaPct}
                  onChange={(e) => setEbitMarginDeltaPct(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="dt-corr" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Pengali Korelasi Krisis
                </label>
                <input
                  id="dt-corr"
                  type="number"
                  step="0.05"
                  min="1"
                  max="2"
                  value={crisisCorrelationMultiplier}
                  onChange={(e) => setCrisisCorrelationMultiplier(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
            </div>

            <button type="submit" disabled={simulating} className="wt-btn-primary w-full !h-9">
              <Play className="w-3.5 h-3.5" />
              <span>{simulating ? 'Menjalankan Simulasi...' : 'Jalankan Simulasi 6 Skenario'}</span>
            </button>

            {comparison?.validationMetadata && (
              <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-1 text-[11px]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--wt-text)]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>Pemisahan Deterministik vs Statistik</span>
                </div>
                <p className="text-[var(--wt-muted)] leading-relaxed">
                  {comparison.validationMetadata.deterministicVsStatisticalNote}
                </p>
                <div className="font-mono text-[10px] text-[var(--wt-blue)]">
                  Hash Reproduktibilitas: {comparison.validationMetadata.reproducibleParamsHash}
                </div>
              </div>
            )}
          </form>
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionHeader
            title={`Perbandingan Nilai Intrinsik & Sensitivitas Tornado — ${comparison?.symbol ?? symbol}`}
            meta={['Base / Bull / Bear / Analogi Historis / Severe Stress / User Defined']}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3">
            <div>
              <div className="text-[11px] font-semibold text-[var(--wt-muted)] mb-1">
                Nilai Intrinsik per Saham Lintas Skenario (IDR)
              </div>
              <EChartBox
                option={valuationChartOption}
                height={260}
                empty={!comparison}
                testId="dt-valuation-bar-chart"
              />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-[var(--wt-muted)] mb-1">
                Tornado Sensitivity Drivers (Spread Nilai IDR)
              </div>
              <EChartBox
                option={tornadoChartOption}
                height={260}
                empty={!comparison || comparison.tornadoSensitivities.length === 0}
                testId="dt-tornado-chart"
              />
            </div>
          </div>
          {comparison?.validationMetadata?.limitations && (
            <div className="px-4 py-2.5 border-t border-[var(--wt-border)] text-[11px] text-[var(--wt-muted)] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>Keterbatasan Model: {comparison.validationMetadata.limitations.join(' · ')}</span>
            </div>
          )}
        </Panel>
      </div>

      <Panel>
        <SectionHeader
          title="Matriks Hasil Simulasi Digital Twin (3-Statement & CAPM WACC)"
          meta={[`${comparison?.scenarios.length ?? 0} Kasus`, 'Semua Identitas Neraca Terverifikasi']}
        />
        {simulating && !comparison ? (
          <TableSkeleton rows={6} cols={6} />
        ) : (
          <FinancialTable
            rows={comparison?.scenarios ?? []}
            columns={scenarioCols}
            rowKey={(r) => `${r.caseKind}-${r.name}`}
            exportFileName={`DigitalTwin_${comparison?.symbol ?? symbol}`}
            searchPlaceholder="Cari skenario..."
          />
        )}
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="Registri Kembaran Digital Terversi" meta={[`${registry?.twins.length ?? 0} Entitas`]} />
          {loading ? (
            <TableSkeleton rows={4} cols={3} />
          ) : (
            <div tabIndex={0} aria-label="Tabel registri kembaran digital" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2">Tipe</th>
                    <th className="text-left px-3 py-2">Entitas</th>
                    <th className="text-right px-3 py-2">Versi</th>
                    <th className="text-left px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(registry?.twins ?? []).map((t) => (
                    <tr key={t.id} className="wt-table-row">
                      <td className="px-3 py-2 font-mono text-[11px]">{t.entityType}</td>
                      <td className="px-3 py-2 font-medium">{t.name}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">v{t.currentVersion}</td>
                      <td className="px-3 py-2">
                        <StatusTextBadge label={t.validationStatus} tone="positive" />
                      </td>
                    </tr>
                  ))}
                  {(registry?.twins.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-[var(--wt-muted)]">
                        Belum ada snapshot twin tersimpan. Klik &ldquo;Buat Snapshot Immutable&rdquo; di kanan atas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <SectionHeader title="Riwayat Snapshot Immutable & Skenario Tersimpan" meta={[`${registry?.snapshots.length ?? 0} Snapshot`]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs max-h-72 overflow-y-auto">
            {(registry?.snapshots ?? []).map((s) => (
              <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="w-3.5 h-3.5 text-[var(--wt-blue)] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono font-semibold truncate">
                      Snapshot v{s.version} · {s.dataHash}
                    </div>
                    <div className="text-[10px] text-[var(--wt-muted)]">
                      {s.createdAt.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                </div>
                <StatusTextBadge label="IMMUTABLE" tone="info" />
              </div>
            ))}
            {(registry?.snapshots.length ?? 0) === 0 && (
              <div className="p-4 text-[var(--wt-muted)]">Belum ada riwayat snapshot.</div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
