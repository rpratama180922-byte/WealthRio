import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { Play, RotateCcw, Upload, RefreshCw } from 'lucide-react';
import { MetricStrip, Panel, SectionHeader, StatusTextBadge } from '../ui/TerminalPrimitives.tsx';
import { formatIDR, formatPct } from '../../lib/finance.ts';
import type {
  PhysicsDiagnosticsResponse,
  PhysicsSignalJournalItem,
  PhysicsStrategyEval,
} from './physicsTypes.ts';

export function PhysicsStrategiesAndBacktestView({
  symbol,
  strategies,
  backtestResult,
  runningBacktest,
  onRunBacktest,
}: {
  symbol: string;
  strategies: PhysicsStrategyEval[];
  backtestResult: Record<string, unknown> | null;
  runningBacktest: boolean;
  onRunBacktest: (holdingBars: number, minMspi: number) => void;
}) {
  const [holdingBars, setHoldingBars] = useState(3);
  const [minMspi, setMinMspi] = useState(60);

  const metrics = (backtestResult?.metrics as Record<string, number> | undefined) ?? null;
  const equityCurve = Array.isArray(backtestResult?.equityCurve)
    ? (backtestResult.equityCurve as Array<{ date: string; portfolioValue: number; benchmarkValue: number }>)
    : [];

  return (
    <div className="space-y-3">
      {/* On-Demand Physics Backtest Runner */}
      <Panel className="p-3 space-y-3">
        <SectionHeader
          title={`Backtest Simulasi Physics Surge — ${symbol}`}
          meta={['Eksekusi Next-Bar Open + Biaya BEI (0.15% Beli / 0.25% Jual) + Slippage']}
          actions={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1">
                <span className="text-[var(--wt-muted)]">Hold (Bar):</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={holdingBars}
                  aria-label="Hold period dalam bar"
                  onChange={(e) => setHoldingBars(Math.max(1, Math.min(10, Number(e.target.value) || 3)))}
                  className="wt-input !h-7 w-14 font-mono text-xs"
                />
              </label>
              <label className="inline-flex items-center gap-1">
                <span className="text-[var(--wt-muted)]">Min MSPI:</span>
                <input
                  type="number"
                  min={40}
                  max={90}
                  value={minMspi}
                  aria-label="Minimum skor MSPI"
                  onChange={(e) => setMinMspi(Math.max(40, Math.min(90, Number(e.target.value) || 60)))}
                  className="wt-input !h-7 w-16 font-mono text-xs"
                />
              </label>
              <button
                type="button"
                data-testid="run-physics-backtest-btn"
                onClick={() => onRunBacktest(holdingBars, minMspi)}
                disabled={runningBacktest}
                className="wt-btn-primary !h-7.5 !px-3 text-xs"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{runningBacktest ? 'Menjalankan...' : 'Jalankan Backtest Fisika'}</span>
              </button>
            </div>
          }
        />

        {metrics && (
          <MetricStrip
            columns={4}
            items={[
              {
                label: 'Total Return Net',
                value: formatPct(metrics.totalReturnPct ?? 0),
                tone: (metrics.totalReturnPct ?? 0) >= 0 ? 'positive' : 'negative',
                subValue: `Modal Akhir ${formatIDR(Number(backtestResult?.finalCapital ?? 0))}`,
              },
              {
                label: 'Excess vs Buy & Hold',
                value: formatPct(metrics.excessReturnPct ?? 0),
                tone: (metrics.excessReturnPct ?? 0) >= 0 ? 'positive' : 'negative',
                subValue: `Benchmark ${formatPct(metrics.benchmarkReturnPct ?? 0)}`,
              },
              {
                label: 'Win Rate / Profit Factor',
                value: `${(metrics.winRatePct ?? 0).toFixed(1)}% · PF ${(metrics.profitFactor ?? 0).toFixed(2)}`,
                tone: (metrics.profitFactor ?? 0) >= 1.2 ? 'positive' : 'neutral',
                subValue: `${metrics.numTrades ?? 0} trade tereksekusi`,
              },
              {
                label: 'Max Drawdown',
                value: `-${(metrics.maxDrawdownPct ?? 0).toFixed(2)}%`,
                tone: 'warning',
              },
            ]}
          />
        )}

        {equityCurve.length > 0 && (
          <div className="h-[220px] w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equityCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5, 10)} tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={65} tickFormatter={(v) => `${Math.round(Number(v) / 1e6)}Jt`} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="portfolioValue" name="Physics Strategy (IDR)" stroke="#16A34A" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="benchmarkValue" name={`Buy & Hold ${symbol}`} stroke="#64748B" dot={false} strokeWidth={1.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      {/* 12 Named Strategy Blueprints */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title={`Evaluasi 12 Strategi Fisika Pasar — ${symbol}`}
          meta={['Diuji historis pada transisi bar aktual']}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--wt-border)] bg-[var(--wt-surface)] text-[var(--wt-muted)] text-[10.5px]">
                <th className="py-2 px-3 text-left">Kode &amp; Strategi</th>
                <th className="py-2 px-3 text-center">Aktif Sekarang</th>
                <th className="py-2 px-3 text-right font-mono">Suitability</th>
                <th className="py-2 px-3 text-right font-mono">Trade Hist.</th>
                <th className="py-2 px-3 text-right font-mono">Win Rate</th>
                <th className="py-2 px-3 text-right font-mono">Avg Net Ret</th>
                <th className="py-2 px-3 text-right font-mono">Profit Factor</th>
                <th className="py-2 px-3 text-left">Gaya Eksekusi</th>
              </tr>
            </thead>
            <tbody>
              {strategies.map((s) => (
                <tr key={s.code} className="border-b last:border-b-0 border-[var(--wt-border)] hover:bg-[var(--wt-elevated)]/40">
                  <td className="py-2 px-3">
                    <div className="font-medium text-[var(--wt-text)]">
                      <span className="font-mono text-[var(--wt-blue)] mr-1.5">{s.code}</span>
                      {s.name}
                    </div>
                    <div className="text-[10.5px] text-[var(--wt-muted)]">{s.description}</div>
                  </td>
                  <td className="py-2 px-3 text-center">
                    <StatusTextBadge label={s.activeNow ? 'TRIGGERED' : 'STANDBY'} tone={s.activeNow ? 'positive' : 'neutral'} />
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold">{s.suitabilityScore.toFixed(1)}</td>
                  <td className="py-2 px-3 text-right font-mono">{s.historicalTrades}</td>
                  <td className="py-2 px-3 text-right font-mono">{s.winRatePct.toFixed(1)}%</td>
                  <td className={`py-2 px-3 text-right font-mono ${s.avgNetReturnPct >= 0 ? 'text-[#16A34A]' : 'text-[#EF4444]'}`}>
                    {s.avgNetReturnPct >= 0 ? '+' : ''}
                    {s.avgNetReturnPct.toFixed(2)}%
                  </td>
                  <td className="py-2 px-3 text-right font-mono">{s.profitFactor.toFixed(2)}</td>
                  <td className="py-2 px-3 font-mono text-[10.5px]">{s.recommendedStyle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export function PhysicsModelDiagnosticsView({
  diagnostics,
  retraining,
  onRetrain,
  onRollback,
}: {
  diagnostics: PhysicsDiagnosticsResponse | null;
  retraining: boolean;
  onRetrain: () => void;
  onRollback: (runId: string) => void;
}) {
  if (!diagnostics) {
    return (
      <Panel className="p-4 text-xs text-[var(--wt-muted)]">
        Memuat diagnostik model walk-forward E1–E6...
      </Panel>
    );
  }

  return (
    <div className="space-y-3">
      <Panel className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-heading font-semibold">
                Model Aktif: <span className="font-mono text-[var(--wt-blue)]">{diagnostics.modelVersionId}</span>
              </span>
              <StatusTextBadge
                label={diagnostics.validationGatePassed ? 'VALIDATION GATE PASSED' : 'RESEARCH ONLY'}
                tone={diagnostics.validationGatePassed ? 'positive' : 'warning'}
              />
            </div>
            <div className="text-[11px] text-[var(--wt-muted)]">
              {diagnostics.validationGateNote} ({diagnostics.totalSamples} sampel purged walk-forward dari {diagnostics.stocksEvaluated.length} emiten).
            </div>
          </div>
          <button
            type="button"
            data-testid="retrain-physics-model-btn"
            onClick={onRetrain}
            disabled={retraining}
            className="wt-btn-primary !h-8 !px-3 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            <span>{retraining ? 'Melatih Ulang...' : 'Latih Ulang & Validasi Gate'}</span>
          </button>
        </div>
      </Panel>

      {/* Ablation Table E1..E6 */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Perbandingan Ablation Model E1–E6 (Purged Out-of-Sample Walk-Forward)"
          meta={[`Horison ${diagnostics.horizonBars} bar · Target +${diagnostics.targetPct}%`]}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[var(--wt-border)] bg-[var(--wt-surface)] text-[var(--wt-muted)] text-[10.5px]">
                <th className="py-2 px-3 text-left font-sans">Varian Model</th>
                <th className="py-2 px-3 text-right">Precision</th>
                <th className="py-2 px-3 text-right">Prec@20%</th>
                <th className="py-2 px-3 text-right">PR-AUC</th>
                <th className="py-2 px-3 text-right">Brier Score</th>
                <th className="py-2 px-3 text-right">Cal Error (ECE)</th>
                <th className="py-2 px-3 text-right">FPR</th>
                <th className="py-2 px-3 text-right">Coverage</th>
                <th className="py-2 px-3 text-right">Exp Net Ret</th>
              </tr>
            </thead>
            <tbody>
              {diagnostics.ablationComparison.map((m) => (
                <tr key={m.code} className="border-b last:border-b-0 border-[var(--wt-border)]">
                  <td className="py-2 px-3 font-sans font-medium text-[var(--wt-text)]">{m.name}</td>
                  <td className="py-2 px-3 text-right">{(m.precision * 100).toFixed(1)}%</td>
                  <td className="py-2 px-3 text-right">{(m.precisionAtK * 100).toFixed(1)}%</td>
                  <td className="py-2 px-3 text-right">{m.prAuc.toFixed(3)}</td>
                  <td className="py-2 px-3 text-right font-semibold">{m.brierScore.toFixed(4)}</td>
                  <td className="py-2 px-3 text-right">{m.calibrationError.toFixed(4)}</td>
                  <td className="py-2 px-3 text-right">{(m.falsePositiveRate * 100).toFixed(1)}%</td>
                  <td className="py-2 px-3 text-right">{(m.signalCoverage * 100).toFixed(1)}%</td>
                  <td className={`py-2 px-3 text-right font-semibold ${m.expectedNetReturnPct >= 0 ? 'text-[#16A34A]' : 'text-[#EF4444]'}`}>
                    {m.expectedNetReturnPct >= 0 ? '+' : ''}
                    {m.expectedNetReturnPct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Reliability Curve & Drift Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-3">
          <SectionHeader title="Kurva Kalibrasi Probabilitas (Observed vs Predicted)" />
          <div className="h-[200px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={diagnostics.calibrationCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis dataKey="bin" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} unit="%" />
                <Tooltip />
                <Legend />
                <Bar dataKey="predictedAvgPct" name="Prediksi Rata-Rata (%)" fill="#3B82F6" />
                <Bar dataKey="observedRatePct" name="Kejadian Aktual (%)" fill="#16A34A" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-3 overflow-hidden">
          <SectionHeader title="Feature Drift Monitor (Early vs Recent Split)" />
          <div className="overflow-x-auto pt-1">
            <table className="w-full text-xs border-collapse font-mono">
              <thead>
                <tr className="border-b border-[var(--wt-border)] text-[var(--wt-muted)] text-[10.5px]">
                  <th className="py-1.5 px-2 text-left font-sans">Fitur</th>
                  <th className="py-1.5 px-2 text-right">Z-Shift</th>
                  <th className="py-1.5 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {diagnostics.featureDrift.slice(0, 8).map((d) => (
                  <tr key={d.feature} className="border-b last:border-b-0 border-[var(--wt-border)]">
                    <td className="py-1.5 px-2 font-sans">{d.label}</td>
                    <td className="py-1.5 px-2 text-right">{d.zShift.toFixed(3)}</td>
                    <td className="py-1.5 px-2 text-right">
                      <StatusTextBadge
                        label={d.status}
                        tone={d.status === 'STABLE' ? 'positive' : d.status === 'MODERATE' ? 'warning' : 'negative'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Saved Versions & Rollback */}
      {diagnostics.savedVersions && diagnostics.savedVersions.length > 0 && (
        <Panel className="overflow-hidden">
          <SectionHeader title="Riwayat Versi Model & Rollback" />
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono">
              <thead>
                <tr className="border-b border-[var(--wt-border)] bg-[var(--wt-surface)] text-[var(--wt-muted)] text-[10.5px]">
                  <th className="py-2 px-3 text-left">Version ID</th>
                  <th className="py-2 px-3 text-right">Brier</th>
                  <th className="py-2 px-3 text-right">Precision</th>
                  <th className="py-2 px-3 text-center">Gate</th>
                  <th className="py-2 px-3 text-center">Status</th>
                  <th className="py-2 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {diagnostics.savedVersions.map((v) => (
                  <tr key={v.id} className="border-b last:border-b-0 border-[var(--wt-border)]">
                    <td className="py-2 px-3">{v.modelVersionId}</td>
                    <td className="py-2 px-3 text-right">{v.brierScore.toFixed(4)}</td>
                    <td className="py-2 px-3 text-right">{(v.precisionScore * 100).toFixed(1)}%</td>
                    <td className="py-2 px-3 text-center">{v.validationGatePassed ? 'PASS' : 'FAIL'}</td>
                    <td className="py-2 px-3 text-center">
                      <StatusTextBadge label={v.isActive ? 'ACTIVE' : 'ARCHIVED'} tone={v.isActive ? 'positive' : 'neutral'} />
                    </td>
                    <td className="py-2 px-3 text-right">
                      {!v.isActive && (
                        <button
                          type="button"
                          onClick={() => onRollback(v.id)}
                          className="wt-btn-secondary !h-6.5 !px-2 text-[10.5px]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

export function PhysicsSignalJournalAndImportView({
  signals,
  summary,
  symbol,
  evaluatingSignals,
  onEvaluateSignals,
  onImportTierData,
}: {
  signals: PhysicsSignalJournalItem[];
  summary: { totalRecorded: number; openCount: number; evaluatedCount: number; hitRatePct: number | null };
  symbol: string;
  evaluatingSignals: boolean;
  onEvaluateSignals: () => void;
  onImportTierData: (tier: 'INTRADAY_5M' | 'ORDER_FLOW_L2', csvText: string) => Promise<void>;
}) {
  const [tier, setTier] = useState<'INTRADAY_5M' | 'ORDER_FLOW_L2'>('INTRADAY_5M');
  const [csvText, setCsvText] = useState(
    'timestamp,open,high,low,close,volume\n2026-12-04T09:00:00+07:00,9800,9850,9775,9825,1250000'
  );
  const [importing, setImporting] = useState(false);

  return (
    <div className="space-y-3">
      {/* Signal Journal */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Signal Journal — Riwayat Sinyal Prediksi & Evaluasi Aktual"
          meta={[
            `Total Tercatat: ${summary.totalRecorded}`,
            `Open: ${summary.openCount}`,
            `Hit Rate: ${summary.hitRatePct !== null ? `${summary.hitRatePct}%` : '—'}`,
          ]}
          actions={
            <button
              type="button"
              onClick={onEvaluateSignals}
              disabled={evaluatingSignals}
              className="wt-btn-secondary !h-7.5 !px-2.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${evaluatingSignals ? 'animate-spin' : ''}`} />
              <span>Evaluasi Sinyal Open</span>
            </button>
          }
        />
        {signals.length === 0 ? (
          <div className="p-4 text-xs text-[var(--wt-muted)]">
            Belum ada sinyal yang dicatat. Buka tab Stock Deep Dive lalu klik <strong>Catat Sinyal ke Journal</strong> untuk melacak performa prediksi secara objektif.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--wt-border)] bg-[var(--wt-surface)] text-[var(--wt-muted)] text-[10.5px]">
                  <th className="py-2 px-3 text-left">Emiten</th>
                  <th className="py-2 px-3 text-left">Sinyal &amp; Rejim</th>
                  <th className="py-2 px-3 text-right">MCI / MSPI</th>
                  <th className="py-2 px-3 text-right">Prob ({signals[0]?.horizonKey})</th>
                  <th className="py-2 px-3 text-right">Entry / SL / TP1</th>
                  <th className="py-2 px-3 text-center">Outcome</th>
                  <th className="py-2 px-3 text-right">Realized Net</th>
                </tr>
              </thead>
              <tbody>
                {signals.map((s) => (
                  <tr key={s.id} className="border-b last:border-b-0 border-[var(--wt-border)]">
                    <td className="py-2 px-3 font-semibold text-[var(--wt-blue)]">{s.symbol}</td>
                    <td className="py-2 px-3 font-sans">{s.signalState} · {s.regime}</td>
                    <td className="py-2 px-3 text-right">{s.mci.toFixed(1)} / {s.mspi.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right">{s.calibratedProbPct.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-right">
                      {formatIDR(s.entryPrice)} / {formatIDR(s.stopLoss)} / {formatIDR(s.takeProfit1)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <StatusTextBadge
                        label={s.outcomeStatus}
                        tone={s.outcomeStatus === 'HIT_TARGET' ? 'positive' : s.outcomeStatus === 'STOPPED_OUT' ? 'negative' : 'neutral'}
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      {s.realizedReturnPct !== null ? `${s.realizedReturnPct >= 0 ? '+' : ''}${s.realizedReturnPct.toFixed(2)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Tier 2-4 CSV Importer */}
      <Panel className="p-3 space-y-2.5 text-xs">
        <SectionHeader
          title={`Impor Data Tier 2–4 untuk ${symbol} (Intraday 5m / Order Flow L2)`}
          meta={['Hanya impor data nyata; tidak ada data mikrostruktur sintetis']}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={tier}
            aria-label="Pilih tipe data impor Tier 2-4"
            onChange={(e) => {
              const next = e.target.value as 'INTRADAY_5M' | 'ORDER_FLOW_L2';
              setTier(next);
              setCsvText(
                next === 'INTRADAY_5M'
                  ? 'timestamp,open,high,low,close,volume\n2026-12-04T09:00:00+07:00,9800,9850,9775,9825,1250000'
                  : 'bid_volume,ask_volume,buy_initiated_volume,sell_initiated_volume,bid_price,ask_price\n140000,80000,320000,190000,9800,9825'
              );
            }}
            className="wt-select !h-8 text-xs"
          >
            <option value="INTRADAY_5M">Tier-2 Intraday 5m (OHLCV)</option>
            <option value="ORDER_FLOW_L2">Tier-3/4 Order Flow &amp; L2 Book</option>
          </select>
          <button
            type="button"
            disabled={importing}
            onClick={async () => {
              setImporting(true);
              try {
                await onImportTierData(tier, csvText);
              } finally {
                setImporting(false);
              }
            }}
            className="wt-btn-primary !h-8 !px-3 text-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importing ? 'Mengimpor...' : `Impor ke ${symbol}`}</span>
          </button>
        </div>
        <textarea
          rows={4}
          aria-label={`Data CSV ${tier} untuk ${symbol}`}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="wt-input w-full !h-auto py-2 font-mono text-[11px]"
        />
      </Panel>
    </div>
  );
}
