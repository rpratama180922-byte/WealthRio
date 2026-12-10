import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Zap } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import {
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
  TableSkeleton,
  type FinancialColumn,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatIDR, formatPct } from '../../lib/finance.ts';
import type {
  PhysicsDiagnosticsResponse,
  PhysicsScannerResponse,
  PhysicsScannerRow,
  PhysicsSignalJournalItem,
  PhysicsStockAnalysis,
} from '../../components/physics/physicsTypes.ts';
import { PhysicsDeepDivePanel } from '../../components/physics/PhysicsDeepDivePanel.tsx';
import {
  PhysicsModelDiagnosticsView,
  PhysicsSignalJournalAndImportView,
  PhysicsStrategiesAndBacktestView,
} from '../../components/physics/PhysicsDiagnosticsAndJournalTab.tsx';

type PhysicsTab = 'SCANNER' | 'DEEP_DIVE' | 'STRATEGIES' | 'DIAGNOSTICS' | 'JOURNAL';

const TAB_OPTIONS: Array<{ value: PhysicsTab; label: string }> = [
  { value: 'SCANNER', label: 'IDX Surge Scanner' },
  { value: 'DEEP_DIVE', label: 'Stock Deep Dive & Insights' },
  { value: 'STRATEGIES', label: '12 Strategies & Backtest' },
  { value: 'DIAGNOSTICS', label: 'Model Diagnostics (E1–E6)' },
  { value: 'JOURNAL', label: 'Signal Journal & Data Tiers' },
];

export function PhysicsSurgeEnginePage() {
  const { apiFetch, notify } = useTerminal();
  const { activeSymbol, setActiveSymbol } = useQuantLab();

  const [tab, setTab] = useState<PhysicsTab>('SCANNER');
  const [horizon, setHorizon] = useState<string>('120m');
  const [targetPct, setTargetPct] = useState<number>(2);
  const [regimeFilter, setRegimeFilter] = useState<string>('');
  const [signalFilter, setSignalFilter] = useState<string>('');
  const [minMspi, setMinMspi] = useState<number>(0);

  const [scanner, setScanner] = useState<PhysicsScannerResponse | null>(null);
  const [loadingScanner, setLoadingScanner] = useState<boolean>(true);

  const [stockAnalysis, setStockAnalysis] = useState<PhysicsStockAnalysis | null>(null);
  const [loadingStock, setLoadingStock] = useState<boolean>(false);

  const [diagnostics, setDiagnostics] = useState<PhysicsDiagnosticsResponse | null>(null);
  const [retraining, setRetraining] = useState<boolean>(false);

  const [backtestResult, setBacktestResult] = useState<Record<string, unknown> | null>(null);
  const [runningBacktest, setRunningBacktest] = useState<boolean>(false);

  const [signals, setSignals] = useState<PhysicsSignalJournalItem[]>([]);
  const [signalSummary, setSignalSummary] = useState<{
    totalRecorded: number;
    openCount: number;
    evaluatedCount: number;
    hitRatePct: number | null;
  }>({ totalRecorded: 0, openCount: 0, evaluatedCount: 0, hitRatePct: null });
  const [recordingSignal, setRecordingSignal] = useState<boolean>(false);
  const [evaluatingSignals, setEvaluatingSignals] = useState<boolean>(false);

  const loadScanner = useCallback(async () => {
    setLoadingScanner(true);
    try {
      const qs = new URLSearchParams({
        horizon,
        targetPct: String(targetPct),
        minMspi: String(minMspi),
      });
      if (regimeFilter) qs.set('regime', regimeFilter);
      if (signalFilter) qs.set('signalState', signalFilter);
      const data = await apiFetch<PhysicsScannerResponse>(`/api/physics/scanner?${qs.toString()}`);
      setScanner(data);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Physics IDX Surge Scanner.');
    } finally {
      setLoadingScanner(false);
    }
  }, [apiFetch, horizon, minMspi, notify, regimeFilter, signalFilter, targetPct]);

  const loadStockDeepDive = useCallback(
    async (sym: string) => {
      if (!sym) return;
      setLoadingStock(true);
      try {
        const data = await apiFetch<PhysicsStockAnalysis>(`/api/physics/stock/${encodeURIComponent(sym)}`);
        setStockAnalysis(data);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : `Gagal menganalisis ${sym}.`);
      } finally {
        setLoadingStock(false);
      }
    },
    [apiFetch, notify]
  );

  const loadDiagnostics = useCallback(async () => {
    try {
      const data = await apiFetch<PhysicsDiagnosticsResponse>('/api/physics/models/diagnostics');
      setDiagnostics(data);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat diagnostik model.');
    }
  }, [apiFetch, notify]);

  const loadSignals = useCallback(async () => {
    try {
      const res = await apiFetch<{
        summary: { totalRecorded: number; openCount: number; evaluatedCount: number; hitRatePct: number | null };
        items: PhysicsSignalJournalItem[];
      }>('/api/physics/signals/history');
      setSignals(res.items ?? []);
      if (res.summary) setSignalSummary(res.summary);
    } catch {
      // ignore on anonymous or empty initial load
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadScanner();
  }, [loadScanner]);

  useEffect(() => {
    if (tab === 'DEEP_DIVE' || tab === 'STRATEGIES') {
      void loadStockDeepDive(activeSymbol || 'BBCA');
    } else if (tab === 'DIAGNOSTICS') {
      void loadDiagnostics();
    } else if (tab === 'JOURNAL') {
      void loadSignals();
    }
  }, [tab, activeSymbol, loadStockDeepDive, loadDiagnostics, loadSignals]);

  const handleRecordSignal = async () => {
    if (!stockAnalysis) return;
    setRecordingSignal(true);
    try {
      const h120 = stockAnalysis.prediction.matrix[3] ?? stockAnalysis.prediction.matrix[0];
      await apiFetch('/api/physics/signals/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: stockAnalysis.symbol,
          horizonKey: h120?.horizonKey ?? '120m',
          targetPct: 2.0,
          signalState: stockAnalysis.signal.signalState,
          regime: stockAnalysis.regime.currentRegime,
          mci: stockAnalysis.mci,
          mspi: stockAnalysis.mspi,
          calibratedProbPct: h120?.calibratedProb2Pct ?? 0,
          expectedNetReturnPct: h120?.expectedNetReturn2Pct ?? 0,
          entryPrice: stockAnalysis.lastPrice,
          stopLoss: stockAnalysis.signal.riskPlan.stopLoss,
          takeProfit1: stockAnalysis.signal.riskPlan.takeProfit1,
          takeProfit2: stockAnalysis.signal.riskPlan.takeProfit2,
          recommendedStyle: stockAnalysis.signal.recommendedStyle,
          dataBasis: stockAnalysis.dataAvailability.dataBasis,
          researchOnly: stockAnalysis.dataAvailability.researchOnly,
        }),
      });
      notify('success', `Sinyal ${stockAnalysis.symbol} berhasil dicatat ke Signal Journal.`);
      await loadSignals();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mencatat sinyal.');
    } finally {
      setRecordingSignal(false);
    }
  };

  const handleRunBacktest = async (holdingBars: number, minMspiThreshold: number) => {
    setRunningBacktest(true);
    try {
      const res = await apiFetch<Record<string, unknown>>('/api/physics/backtest/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: activeSymbol || 'BBCA',
          holdingBars,
          minMspi: minMspiThreshold,
          initialCapital: 100_000_000,
        }),
      });
      setBacktestResult(res);
      notify('success', `Backtest Physics Engine ${activeSymbol || 'BBCA'} selesai.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan backtest fisika.');
    } finally {
      setRunningBacktest(false);
    }
  };

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const res = await apiFetch<{ activated: boolean; diagnostics: PhysicsDiagnosticsResponse }>(
        '/api/physics/models/retrain',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ horizonBars: 3, targetPct: 2.0 }),
        }
      );
      setDiagnostics(res.diagnostics);
      await loadDiagnostics();
      notify(
        res.activated ? 'success' : 'info',
        res.activated
          ? 'Model E6 berhasil dilatih ulang, lolos gate validasi, dan diaktifkan.'
          : 'Retrain selesai — mode riset dipertahankan sesuai gate validasi Brier.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal melatih ulang model.');
    } finally {
      setRetraining(false);
    }
  };

  const handleRollback = async (runId: string) => {
    try {
      await apiFetch('/api/physics/models/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId }),
      });
      notify('success', 'Versi model berhasil di-rollback.');
      await loadDiagnostics();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal rollback model.');
    }
  };

  const handleEvaluateSignals = async () => {
    setEvaluatingSignals(true);
    try {
      const res = await apiFetch<{ updatedCount: number }>('/api/physics/signals/evaluate', { method: 'POST' });
      await loadSignals();
      notify('info', `Evaluasi selesai (${res.updatedCount} sinyal diperbarui terhadap harga terkini).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengevaluasi sinyal.');
    } finally {
      setEvaluatingSignals(false);
    }
  };

  const handleImportTierData = async (tier: 'INTRADAY_5M' | 'ORDER_FLOW_L2', csvText: string) => {
    try {
      const res = await apiFetch<{ accepted: number }>('/api/physics/data/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: activeSymbol || 'BBCA', tier, csvText }),
      });
      notify('success', `Berhasil mengimpor ${res.accepted} baris ${tier} untuk ${activeSymbol || 'BBCA'}.`);
      await loadStockDeepDive(activeSymbol || 'BBCA');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor data.');
    }
  };

  const scannerColumns: Array<FinancialColumn<PhysicsScannerRow>> = useMemo(
    () => [
      {
        key: 'symbol',
        label: 'Emiten',
        sticky: true,
        sortValue: (r) => r.symbol,
        render: (r) => (
          <div>
            <div className="font-mono font-semibold text-[var(--wt-blue)]">{r.symbol}</div>
            <div className="text-[10.5px] text-[var(--wt-muted)] truncate max-w-[140px]">{r.sector}</div>
          </div>
        ),
      },
      {
        key: 'close',
        label: 'Harga',
        align: 'right',
        sortValue: (r) => r.close,
        render: (r) => (
          <div className="font-mono tabular-nums">
            <div>{formatIDR(r.close)}</div>
            <div className={`text-[10.5px] ${r.changePct >= 0 ? 'text-[#16A34A]' : 'text-[#EF4444]'}`}>
              {formatPct(r.changePct)}
            </div>
          </div>
        ),
      },
      {
        key: 'mci',
        label: 'MCI',
        align: 'right',
        sortValue: (r) => r.mci,
        render: (r) => <span className="font-mono font-semibold">{r.mci.toFixed(1)}</span>,
      },
      {
        key: 'mspi',
        label: 'MSPI',
        align: 'right',
        sortValue: (r) => r.mspi,
        render: (r) => (
          <span className={`font-mono font-semibold ${r.mspi >= 65 ? 'text-[#16A34A]' : ''}`}>
            {r.mspi.toFixed(1)}
          </span>
        ),
      },
      {
        key: 'calibratedProbPct',
        label: `Prob (${horizon})`,
        align: 'right',
        sortValue: (r) => r.calibratedProbPct,
        render: (r) => (
          <div className="font-mono tabular-nums">
            <span className="font-semibold text-[var(--wt-blue)]">{r.calibratedProbPct.toFixed(1)}%</span>
            <div className="text-[10px] text-[var(--wt-muted)]">
              Net {r.expectedNetReturnPct >= 0 ? '+' : ''}
              {r.expectedNetReturnPct.toFixed(2)}%
            </div>
          </div>
        ),
      },
      {
        key: 'signalState',
        label: 'Sinyal',
        sortValue: (r) => r.signalState,
        render: (r) => (
          <StatusTextBadge
            label={r.signalState}
            tone={
              r.signalState === 'HIGH_CONVICTION' || r.signalState === 'CONFIRMED'
                ? 'positive'
                : r.signalState === 'PRE_SURGE' || r.signalState === 'WATCH'
                  ? 'warning'
                  : r.signalState === 'INVALIDATED'
                    ? 'negative'
                    : 'neutral'
            }
          />
        ),
      },
      {
        key: 'regime',
        label: 'Rejim Fisika',
        sortValue: (r) => r.regime,
        render: (r) => (
          <div>
            <div className="font-medium">{r.regime}</div>
            <div className="text-[10px] font-mono text-[var(--wt-muted)]">
              CS {r.criticalityScore.toFixed(2)} · RV {r.relativeVolume.toFixed(2)}x
            </div>
          </div>
        ),
      },
      {
        key: 'entropy',
        label: 'Entropi / Hurst',
        align: 'right',
        defaultVisible: true,
        sortValue: (r) => r.entropy,
        render: (r) => (
          <div className="font-mono text-[11px]">
            <div>H={r.entropy.toFixed(2)}</div>
            <div className="text-[10px] text-[var(--wt-muted)]">Hurst={r.hurst !== null ? r.hurst.toFixed(2) : '—'}</div>
          </div>
        ),
      },
    ],
    [horizon]
  );

  return (
    <div className="space-y-3.5" data-testid="physics-surge-page">
      <QuantLabChrome
        title="Physics-Inspired Stock Surge Prediction Engine"
        subtitle="Intelijen kuantitatif multi-pilar berbasis termodinamika energi pasar, fenomena kritis, entropi Shannon, spektrum gelombang, dan kalibrasi probabilitas walk-forward."
        actions={
          <button
            type="button"
            onClick={() => {
              if (tab === 'SCANNER') void loadScanner();
              else if (tab === 'DEEP_DIVE' || tab === 'STRATEGIES') void loadStockDeepDive(activeSymbol || 'BBCA');
              else if (tab === 'DIAGNOSTICS') void loadDiagnostics();
              else void loadSignals();
            }}
            className="wt-btn-secondary !h-8 !px-2.5 text-[11px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingScanner || loadingStock ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<PhysicsTab>
          ariaLabel="Pilih tampilan Physics Surge Engine"
          value={tab}
          onChange={setTab}
          options={TAB_OPTIONS}
        />
      </div>

      {/* TAB 1: GLOBAL MARKET PHYSICS OVERVIEW & IDX SURGE SCANNER */}
      {tab === 'SCANNER' && (
        <div className="space-y-3">
          {scanner && (
            <>
              <MetricStrip
                columns={4}
                items={[
                  {
                    label: 'Universe Dipindai',
                    value: `${scanner.universeCount} Emiten BEI`,
                    subValue: scanner.overview.researchOnly ? 'Mode Riset OHLCV Harian' : 'Hybrid Intraday + OHLCV',
                  },
                  {
                    label: 'Rata-Rata MCI / MSPI',
                    value: `${scanner.overview.avgMci.toFixed(1)} / ${scanner.overview.avgMspi.toFixed(1)}`,
                    tone: scanner.overview.avgMspi >= 55 ? 'positive' : 'neutral',
                    subValue: `Entropi pasar ${scanner.overview.avgEntropy.toFixed(3)}`,
                  },
                  {
                    label: 'Zona Kritikalitas Tinggi',
                    value: `${scanner.overview.highCriticalityCount} Saham`,
                    tone: scanner.overview.highCriticalityCount > 0 ? 'warning' : 'neutral',
                    subValue: 'MCI >= 58 (Kompresi Kritis)',
                  },
                  {
                    label: 'Sinyal Actionable',
                    value: `${scanner.overview.actionableSignalsCount} Setup`,
                    tone: scanner.overview.actionableSignalsCount > 0 ? 'positive' : 'neutral',
                    subValue: `Horison ${scanner.horizonKey} · Target ${scanner.targetLabel}`,
                  },
                ]}
              />

              {/* Sector Heatmap & Top Surge Candidates */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <Panel className="lg:col-span-7 p-3">
                  <SectionHeader title="Peta Tekanan Energi & MSPI per Sektor BEI" />
                  <div className="h-[210px] pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scanner.overview.sectorHeatmap.slice(0, 8)} layout="vertical" margin={{ left: 8, right: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <YAxis type="category" dataKey="sector" width={120} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="avgMspi" name="Rata-rata MSPI">
                          {scanner.overview.sectorHeatmap.slice(0, 8).map((sec, idx) => (
                            <Cell key={idx} fill={sec.avgMspi >= 60 ? '#16A34A' : sec.avgMspi >= 50 ? '#3B82F6' : '#64748B'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>

                <Panel className="lg:col-span-5 p-3 space-y-2">
                  <SectionHeader
                    title="Top Kandidat Surge (Klik untuk Deep Dive)"
                    meta={[`Horison ${horizon}`, `Target ${scanner.targetLabel}`]}
                  />
                  <div className="space-y-1.5">
                    {scanner.topOpportunities.slice(0, 5).map((opp) => (
                      <button
                        key={opp.symbol}
                        type="button"
                        onClick={() => {
                          setActiveSymbol(opp.symbol);
                          setTab('DEEP_DIVE');
                        }}
                        className="w-full p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] hover:border-[var(--wt-blue)]/50 transition-colors flex items-center justify-between gap-2 text-left text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Zap className="w-3.5 h-3.5 text-[var(--wt-blue)] shrink-0" />
                            <span className="font-mono font-semibold text-[var(--wt-blue)]">{opp.symbol}</span>
                            <StatusTextBadge
                              label={opp.signalState}
                              tone={opp.signalState === 'HIGH_CONVICTION' || opp.signalState === 'CONFIRMED' ? 'positive' : 'warning'}
                            />
                          </div>
                          <div className="text-[10.5px] text-[var(--wt-muted)] truncate">
                            {opp.regime} · MCI {opp.mci.toFixed(1)} · MSPI {opp.mspi.toFixed(1)} · RV {opp.relativeVolume.toFixed(2)}x
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div className="font-semibold text-[#16A34A]">{opp.calibratedProbPct.toFixed(1)}%</div>
                          <div className="text-[10px] text-[var(--wt-muted)]">{formatIDR(opp.close)}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </Panel>
              </div>
            </>
          )}

          {/* Scanner Filter Bar */}
          <Panel className="p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={horizon}
                onChange={(e) => setHorizon(e.target.value)}
                aria-label="Pilih horison fisika"
                className="wt-select !h-8 text-xs"
              >
                <option value="15m">Horison 15m</option>
                <option value="30m">Horison 30m</option>
                <option value="60m">Horison 60m</option>
                <option value="120m">Horison 120m</option>
                <option value="240m">Horison 240m</option>
              </select>
              <select
                value={targetPct}
                onChange={(e) => setTargetPct(Number(e.target.value))}
                aria-label="Pilih target kenaikan harga"
                className="wt-select !h-8 text-xs"
              >
                <option value={1}>Target Micro +1%</option>
                <option value={2}>Target Moderate +2%</option>
                <option value={3}>Target Major +3%</option>
                <option value={5}>Target Strong +5%</option>
              </select>
              <select
                value={regimeFilter}
                onChange={(e) => setRegimeFilter(e.target.value)}
                aria-label="Filter rejim fisika"
                className="wt-select !h-8 text-xs"
              >
                <option value="">Semua Rejim Fisika</option>
                <option value="Pre-Surge">Pre-Surge</option>
                <option value="Criticality">Criticality</option>
                <option value="Expansion">Expansion</option>
                <option value="Accumulation">Accumulation</option>
                <option value="Compression">Compression</option>
                <option value="Dormant">Dormant</option>
              </select>
              <select
                value={signalFilter}
                onChange={(e) => setSignalFilter(e.target.value)}
                aria-label="Filter status sinyal"
                className="wt-select !h-8 text-xs"
              >
                <option value="">Semua Status Sinyal</option>
                <option value="HIGH_CONVICTION">HIGH_CONVICTION</option>
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="PRE_SURGE">PRE_SURGE</option>
                <option value="WATCH">WATCH</option>
              </select>
              <label className="inline-flex items-center gap-1.5 ml-auto font-mono text-[11px]">
                <span className="text-[var(--wt-muted)]">Min MSPI:</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={minMspi}
                  aria-label="Filter Minimal MSPI"
                  onChange={(e) => setMinMspi(Number(e.target.value) || 0)}
                  className="wt-input !h-8 w-16 font-mono text-xs"
                />
              </label>
            </div>
          </Panel>

          {/* Scanner Results Table */}
          {loadingScanner && !scanner ? (
            <Panel className="p-3"><TableSkeleton rows={8} cols={6} /></Panel>
          ) : (
            <FinancialTable
              rows={scanner?.rankings ?? []}
              columns={scannerColumns}
              rowKey={(r) => r.symbol}
              searchPlaceholder="Cari emiten atau sektor..."
              searchFilter={(r, q) =>
                r.symbol.toLowerCase().includes(q) ||
                r.name.toLowerCase().includes(q) ||
                r.sector.toLowerCase().includes(q)
              }
              exportFileName={`physics-surge-scanner-${horizon}`}
              initialSortKey="mspi"
              onRowClick={(r) => {
                setActiveSymbol(r.symbol);
                setTab('DEEP_DIVE');
              }}
              testId="physics-scanner-table"
            />
          )}
        </div>
      )}

      {/* TAB 2: STOCK DEEP DIVE, 8 PILLARS, PROBABILITY MATRIX & INDONESIAN CONCLUSION */}
      {tab === 'DEEP_DIVE' && (
        loadingStock && !stockAnalysis ? (
          <Panel className="p-3"><TableSkeleton rows={8} cols={4} /></Panel>
        ) : stockAnalysis ? (
          <PhysicsDeepDivePanel
            analysis={stockAnalysis}
            recordingSignal={recordingSignal}
            onRecordSignal={handleRecordSignal}
          />
        ) : null
      )}

      {/* TAB 3: 12 STRATEGIES & PHYSICS BACKTEST */}
      {tab === 'STRATEGIES' && (
        <PhysicsStrategiesAndBacktestView
          symbol={activeSymbol || 'BBCA'}
          strategies={stockAnalysis?.strategies ?? []}
          backtestResult={backtestResult}
          runningBacktest={runningBacktest}
          onRunBacktest={handleRunBacktest}
        />
      )}

      {/* TAB 4: MODEL DIAGNOSTICS (E1-E6 ABLATION, CALIBRATION, DRIFT & ROLLBACK) */}
      {tab === 'DIAGNOSTICS' && (
        <PhysicsModelDiagnosticsView
          diagnostics={diagnostics}
          retraining={retraining}
          onRetrain={handleRetrain}
          onRollback={handleRollback}
        />
      )}

      {/* TAB 5: SIGNAL JOURNAL & TIER 2-4 DATA IMPORTER */}
      {tab === 'JOURNAL' && (
        <PhysicsSignalJournalAndImportView
          signals={signals}
          summary={signalSummary}
          symbol={activeSymbol || 'BBCA'}
          evaluatingSignals={evaluatingSignals}
          onEvaluateSignals={handleEvaluateSignals}
          onImportTierData={handleImportTierData}
        />
      )}
    </div>
  );
}
