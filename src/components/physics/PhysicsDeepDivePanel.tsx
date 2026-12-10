import React, { useMemo } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
  ReferenceLine,
} from 'recharts';
import { BookmarkPlus, ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  LightweightPriceChart,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { PhysicsStockAnalysis } from './physicsTypes.ts';

function signalTone(state: string): 'positive' | 'warning' | 'negative' | 'neutral' {
  if (state === 'HIGH_CONVICTION' || state === 'CONFIRMED') return 'positive';
  if (state === 'PRE_SURGE' || state === 'WATCH') return 'warning';
  if (state === 'INVALIDATED') return 'negative';
  return 'neutral';
}

export function PhysicsDeepDivePanel({
  analysis,
  recordingSignal,
  onRecordSignal,
}: {
  analysis: PhysicsStockAnalysis;
  recordingSignal: boolean;
  onRecordSignal: () => void;
}) {
  const { pillars, regime, prediction, signal, insights, dataAvailability, chartSeries } = analysis;

  const lwBars = useMemo(
    () =>
      chartSeries.map((c) => ({
        date: c.date.slice(0, 10),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      })),
    [chartSeries]
  );

  const radarData = useMemo(
    () => [
      {
        pillar: 'Energy',
        score: Math.round(Math.max(0, Math.min(100, (pillars.thermodynamics.energyZScore + 2) * 20))),
      },
      {
        pillar: 'Criticality',
        score: Math.round(pillars.criticalPhenomena.criticalityScore * 100),
      },
      {
        pillar: 'CLV Proxy',
        score: Math.round(((pillars.statisticalMechanics.ohlcvProxies.closeLocationValue + 1) / 2) * 100),
      },
      {
        pillar: 'Resilience',
        score: Math.round(pillars.fluidDynamics.ohlcvProxies.liquidityResilienceScore * 100),
      },
      {
        pillar: 'Wave Sync',
        score: Math.round(pillars.wavePhysics.waveSynchronizationScore * 100),
      },
      {
        pillar: 'Order (1-H)',
        score: Math.round((1 - pillars.informationTheory.shannonEntropy) * 100),
      },
    ],
    [pillars]
  );

  const h120 = prediction.matrix[3] ?? prediction.matrix[0];

  return (
    <div className="space-y-3">
      {/* Data Tier Availability Disclosure */}
      <Panel className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <StatusTextBadge
              label={dataAvailability.researchOnly ? 'RESEARCH MODE · DAILY OHLCV' : 'INTRADAY + OHLCV'}
              tone={dataAvailability.researchOnly ? 'warning' : 'positive'}
            />
            <span className="font-mono text-[11px] text-[var(--wt-muted)]">
              Tier-1 OHLCV: <strong>{dataAvailability.tier1_ohlcv.barsCount} bars</strong> · Tier-2 Intraday:{' '}
              <strong>{dataAvailability.tier2_intraday.status}</strong> · Tier-3 Trades:{' '}
              <strong>{dataAvailability.tier3_trades.status}</strong> · Tier-4 L2:{' '}
              <strong>{dataAvailability.tier4_orderbook.status}</strong>
            </span>
          </div>
          <button
            type="button"
            data-testid="record-physics-signal-btn"
            onClick={onRecordSignal}
            disabled={recordingSignal}
            className="wt-btn-primary !h-7.5 !px-3 text-[11px]"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>{recordingSignal ? 'Menyimpan...' : 'Catat Sinyal ke Journal'}</span>
          </button>
        </div>
      </Panel>

      {/* Core Physics Indices & Signal KPI Strip */}
      <MetricStrip
        columns={5}
        items={[
          {
            label: `${analysis.symbol} · Harga Terakhir`,
            value: formatIDR(analysis.lastPrice),
            subValue: `${formatPct(analysis.changePct)} · ${analysis.lastDate.slice(0, 10)}`,
            tone: analysis.changePct >= 0 ? 'positive' : 'negative',
          },
          {
            label: 'MCI (Criticality Index)',
            value: `${analysis.mci.toFixed(1)} / 100`,
            tone: analysis.mci >= 60 ? 'warning' : 'neutral',
            subValue: `CS=${pillars.criticalPhenomena.criticalityScore.toFixed(2)}`,
          },
          {
            label: 'MSPI (Surge Pressure)',
            value: `${analysis.mspi.toFixed(1)} / 100`,
            tone: analysis.mspi >= 65 ? 'positive' : 'neutral',
            subValue: pillars.thermodynamics.energyState,
          },
          {
            label: 'Rejim & Status Sinyal',
            value: signal.signalState,
            tone: signalTone(signal.signalState),
            subValue: `${regime.currentRegime} (${regime.durationBars} bar)`,
          },
          {
            label: `Prob Surge +2% (${h120?.horizonKey ?? '120m'})`,
            value: `${(h120?.calibratedProb2Pct ?? 0).toFixed(1)}%`,
            tone: (h120?.expectedNetReturn2Pct ?? 0) > 0 ? 'positive' : 'neutral',
            subValue: `Net Exp ${(h120?.expectedNetReturn2Pct ?? 0) >= 0 ? '+' : ''}${(h120?.expectedNetReturn2Pct ?? 0).toFixed(2)}%`,
          },
        ]}
      />

      {/* Price Chart + Physics Radar & Time-Series */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <Panel className="xl:col-span-7 overflow-hidden">
          <SectionHeader
            title={`Grafik Harga & Struktur ${analysis.symbol}`}
            meta={[analysis.name, analysis.sector, `SL Rp ${signal.riskPlan.stopLoss.toLocaleString('id-ID')}`]}
          />
          <div className="p-2.5 space-y-2.5">
            {lwBars.length > 0 && <LightweightPriceChart bars={lwBars} height={260} />}
            <div className="h-[155px] w-full">
              <div className="text-[10.5px] font-mono text-[var(--wt-muted)] mb-1">
                Dinamika Historis MCI (Biru) vs MSPI (Hijau) — Bebas Look-Ahead
              </div>
              <ResponsiveContainer width="100%" height={135}>
                <AreaChart data={chartSeries.slice(-60)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5, 10)} tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} width={30} />
                  <Tooltip />
                  <ReferenceLine y={60} stroke="#F59E0B" strokeDasharray="3 3" />
                  <Area type="monotone" dataKey="mci" name="MCI" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.14} />
                  <Area type="monotone" dataKey="mspi" name="MSPI" stroke="#16A34A" fill="#16A34A" fillOpacity={0.18} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-5 overflow-hidden">
          <SectionHeader
            title="Physics Radar & Atribusi Fitur Lokal"
            meta={['6 Sumbu Utama + Kontribusi Log-Odds Model E6']}
          />
          <div className="p-2.5 space-y-2.5">
            <div className="h-[195px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="rgba(148,163,184,0.25)" />
                  <PolarAngleAxis dataKey="pillar" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9 }} />
                  <Radar name={analysis.symbol} dataKey="score" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.32} />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            <div className="border-t border-[var(--wt-border)] pt-2">
              <div className="text-[10.5px] font-mono text-[var(--wt-muted)] mb-1">
                Kontribusi Fitur Dominan (SHAP-Like Additive Attribution)
              </div>
              <div className="h-[175px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={prediction.featureContributions.slice(0, 6)} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                    <XAxis type="number" tick={{ fontSize: 9 }} />
                    <YAxis type="category" dataKey="label" width={125} tick={{ fontSize: 9.5 }} />
                    <Tooltip />
                    <Bar dataKey="contribution" name="Kontribusi Log-Odds">
                      {prediction.featureContributions.slice(0, 6).map((item, idx) => (
                        <Cell key={idx} fill={item.contribution >= 0 ? '#16A34A' : '#EF4444'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </Panel>
      </div>

      {/* Multi-Horizon Probability Matrix */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Multi-Horizon Surge Probability Matrix (Kalibrasi Walk-Forward)"
          meta={[
            prediction.researchOnly ? 'Mode Riset: Skala Struktural OHLCV' : 'Intraday 5m Langsung',
            `OOS Brier: ${(prediction.oosValidationSummary?.brierScore ?? 0.25).toFixed(3)}`,
            `OOS Precision: ${((prediction.oosValidationSummary?.precision ?? 0) * 100).toFixed(1)}%`,
          ]}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[var(--wt-border)] bg-[var(--wt-surface)] text-[var(--wt-muted)] text-[10.5px]">
                <th className="py-2 px-3 text-left font-sans">Horison</th>
                <th className="py-2 px-3 text-right">Micro (+1%)</th>
                <th className="py-2 px-3 text-right">Moderate (+2%)</th>
                <th className="py-2 px-3 text-right">Major (+3%)</th>
                <th className="py-2 px-3 text-right">Strong (+5%)</th>
                <th className="py-2 px-3 text-right">Exp. Net Return (+2%)</th>
                <th className="py-2 px-3 text-right">OOS Brier</th>
              </tr>
            </thead>
            <tbody>
              {prediction.matrix.map((row) => {
                const t1 = row.targets['+1%'];
                const t2 = row.targets['+2%'];
                const t3 = row.targets['+3%'];
                const t5 = row.targets['+5%'];
                return (
                  <tr key={row.horizonKey} className="border-b last:border-b-0 border-[var(--wt-border)] hover:bg-[var(--wt-elevated)]/40">
                    <td className="py-2 px-3 font-sans font-medium text-[var(--wt-text)]">
                      {row.horizonLabel} <span className="font-mono text-[10px] text-[var(--wt-muted)]">({row.horizonKey})</span>
                    </td>
                    <td className="py-2 px-3 text-right">{t1?.probabilityPct.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-right font-semibold text-[var(--wt-blue)]">
                      {t2?.probabilityPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right">{t3?.probabilityPct.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-right">{t5?.probabilityPct.toFixed(1)}%</td>
                    <td
                      className={`py-2 px-3 text-right font-semibold ${
                        row.expectedNetReturn2Pct >= 0 ? 'text-[#16A34A]' : 'text-[#EF4444]'
                      }`}
                    >
                      {row.expectedNetReturn2Pct >= 0 ? '+' : ''}
                      {row.expectedNetReturn2Pct.toFixed(2)}%
                    </td>
                    <td className="py-2 px-3 text-right text-[var(--wt-muted)]">{row.oosBrierScore.toFixed(3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* 8 Computational Pillars Breakdown */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="8 Pilar Komputasi Fisika Pasar & Ketersediaan Data Aktual"
          meta={['Setiap metrik Tier 2–4 melapor status jujur saat feed belum tersedia']}
        />
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5 text-xs">
          {/* 1. Thermodynamics */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">1. Termodinamika Energi</span>
              <StatusTextBadge label={pillars.thermodynamics.energyState} tone="neutral" />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between"><span>Market Energy (E)</span><strong className="text-[var(--wt-text)]">{pillars.thermodynamics.marketEnergy.toFixed(2)}</strong></div>
              <div className="flex justify-between"><span>Velocity (V_E)</span><strong className="text-[var(--wt-text)]">{pillars.thermodynamics.energyVelocity.toFixed(2)}</strong></div>
              <div className="flex justify-between"><span>Accel (A_E)</span><strong className="text-[var(--wt-text)]">{pillars.thermodynamics.energyAcceleration.toFixed(2)}</strong></div>
              <div className="flex justify-between"><span>Relative Vol (RV)</span><strong className="text-[var(--wt-text)]">{pillars.thermodynamics.relativeVolume.toFixed(2)}x</strong></div>
            </div>
          </div>

          {/* 2. Statistical Mechanics */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">2. Mekanika Statistik</span>
              <StatusTextBadge
                label={pillars.statisticalMechanics.tier3Data.status}
                tone={pillars.statisticalMechanics.tier3Data.status === 'AVAILABLE' ? 'positive' : 'warning'}
              />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between">
                <span>True OFI (Tier-3)</span>
                <strong className="text-[var(--wt-text)]">
                  {pillars.statisticalMechanics.tier3Data.orderFlowImbalance !== null
                    ? pillars.statisticalMechanics.tier3Data.orderFlowImbalance.toFixed(3)
                    : 'INSUFFICIENT_DATA'}
                </strong>
              </div>
              <div className="flex justify-between"><span>CLV (OHLCV Proxy)</span><strong className="text-[var(--wt-text)]">{pillars.statisticalMechanics.ohlcvProxies.closeLocationValue.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>Accum Proxy Z</span><strong className="text-[var(--wt-text)]">{pillars.statisticalMechanics.ohlcvProxies.accumulationPressureZ.toFixed(2)}</strong></div>
            </div>
          </div>

          {/* 3. Critical Phenomena */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">3. Fenomena Kritis</span>
              <StatusTextBadge
                label={pillars.criticalPhenomena.phaseTransitionDetected ? 'PHASE SHIFT' : 'MONITOR'}
                tone={pillars.criticalPhenomena.phaseTransitionDetected ? 'positive' : 'neutral'}
              />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between"><span>Criticality (CS)</span><strong className="text-[var(--wt-text)]">{pillars.criticalPhenomena.criticalityScore.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>ΔCriticality</span><strong className="text-[var(--wt-text)]">{pillars.criticalPhenomena.deltaCriticality.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>CR / PRC Pct</span><strong className="text-[var(--wt-text)]">{pillars.criticalPhenomena.compressionPercentile.toFixed(0)}% / {pillars.criticalPhenomena.rangePercentile.toFixed(0)}%</strong></div>
              <div className="flex justify-between"><span>Durasi Kompresi</span><strong className="text-[var(--wt-text)]">{pillars.criticalPhenomena.compressionDurationBars} bar</strong></div>
            </div>
          </div>

          {/* 4. Fluid Dynamics */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">4. Dinamika Fluida</span>
              <StatusTextBadge
                label={pillars.fluidDynamics.orderBook.status}
                tone={pillars.fluidDynamics.orderBook.status === 'AVAILABLE' ? 'positive' : 'warning'}
              />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between">
                <span>L2 OBI (Tier-4)</span>
                <strong className="text-[var(--wt-text)]">
                  {pillars.fluidDynamics.orderBook.orderBookImbalance !== null
                    ? pillars.fluidDynamics.orderBook.orderBookImbalance.toFixed(3)
                    : 'UNAVAILABLE'}
                </strong>
              </div>
              <div className="flex justify-between"><span>Liq. Pressure Proxy</span><strong className="text-[var(--wt-text)]">{pillars.fluidDynamics.ohlcvProxies.liquidityPressureProxy.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>Depth Resilience</span><strong className="text-[var(--wt-text)]">{pillars.fluidDynamics.ohlcvProxies.liquidityResilienceScore.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>Amihud Impact</span><strong className="text-[var(--wt-text)]">{pillars.fluidDynamics.ohlcvProxies.amihudIlliquidity.toFixed(5)}</strong></div>
            </div>
          </div>

          {/* 5. Wave Physics */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">5. Fisika Gelombang</span>
              <StatusTextBadge label={`SNR ${pillars.wavePhysics.snr.toFixed(2)}`} tone="neutral" />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between"><span>Dominant Cycle</span><strong className="text-[var(--wt-text)]">{pillars.wavePhysics.dominantCyclePeriod ?? '—'} bar</strong></div>
              <div className="flex justify-between"><span>Wave Sync</span><strong className="text-[var(--wt-text)]">{pillars.wavePhysics.waveSynchronizationScore.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>Trend Wavelet %</span><strong className="text-[var(--wt-text)]">{pillars.wavePhysics.waveletEnergyDistribution.approxTrendPct.toFixed(1)}%</strong></div>
            </div>
          </div>

          {/* 6. Nonlinear & Chaos */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">6. Dinamika Nonlinier</span>
              <StatusTextBadge
                label={pillars.nonlinearDynamics.hurstExponent && pillars.nonlinearDynamics.hurstExponent > 0.54 ? 'PERSISTENT' : 'MIXED'}
                tone="neutral"
              />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between"><span>Hurst (R/S)</span><strong className="text-[var(--wt-text)]">{pillars.nonlinearDynamics.hurstExponent ?? 'INSUFFICIENT'}</strong></div>
              <div className="flex justify-between"><span>Fractal Dim (D)</span><strong className="text-[var(--wt-text)]">{pillars.nonlinearDynamics.fractalDimension ?? '—'}</strong></div>
              <div className="flex justify-between"><span>Vol Clustering</span><strong className="text-[var(--wt-text)]">{pillars.nonlinearDynamics.volatilityClustering.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>Lyapunov</span><strong className="text-[var(--wt-text)]">{pillars.nonlinearDynamics.lyapunovStatus}</strong></div>
            </div>
          </div>

          {/* 7. Information Theory */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">7. Teori Informasi</span>
              <StatusTextBadge
                label={pillars.informationTheory.entropyAnomaly ? 'ORDERING' : 'NORMAL'}
                tone={pillars.informationTheory.entropyAnomaly ? 'positive' : 'neutral'}
              />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between"><span>Shannon Entropy</span><strong className="text-[var(--wt-text)]">{pillars.informationTheory.shannonEntropy.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>Volume Entropy</span><strong className="text-[var(--wt-text)]">{pillars.informationTheory.volumeEntropy.toFixed(3)}</strong></div>
              <div className="flex justify-between"><span>ΔEntropy (5B)</span><strong className="text-[var(--wt-text)]">{pillars.informationTheory.entropyChange5 >= 0 ? '+' : ''}{pillars.informationTheory.entropyChange5.toFixed(3)}</strong></div>
            </div>
          </div>

          {/* 8. Hawkes Process */}
          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-heading font-semibold">8. Proses Hawkes</span>
              <StatusTextBadge
                label={pillars.hawkesProcess.status}
                tone={pillars.hawkesProcess.status === 'AVAILABLE' ? 'positive' : 'warning'}
              />
            </div>
            <div className="font-mono text-[11px] space-y-0.5 text-[var(--wt-muted)]">
              <div className="flex justify-between">
                <span>Intensity λ(t)</span>
                <strong className="text-[var(--wt-text)]">
                  {pillars.hawkesProcess.lambdaIntensity !== null ? pillars.hawkesProcess.lambdaIntensity.toFixed(3) : 'INSUFFICIENT_DATA'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Branching (α/β)</span>
                <strong className="text-[var(--wt-text)]">
                  {pillars.hawkesProcess.branchingRatio !== null ? pillars.hawkesProcess.branchingRatio.toFixed(3) : '—'}
                </strong>
              </div>
              <div className="text-[10px] leading-tight pt-0.5">{pillars.hawkesProcess.note}</div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Signal Explanation, Risk Plan & Market Regime */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-3 space-y-2 text-xs">
          <SectionHeader
            title="Precision-First Signal Plan & Execution Feasibility"
            meta={[signal.recommendedStyle, `R:R ${signal.riskPlan.riskRewardRatio}:1`]}
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums pt-1">
            <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
              <div className="text-[10px] text-[var(--wt-muted)] font-sans">Zona Entry</div>
              <div className="font-semibold">{formatIDR(signal.riskPlan.entryZoneLow)}–{formatIDR(signal.riskPlan.entryZoneHigh)}</div>
            </div>
            <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
              <div className="text-[10px] text-[var(--wt-muted)] font-sans">Stop-Loss</div>
              <div className="font-semibold text-[#EF4444]">{formatIDR(signal.riskPlan.stopLoss)}</div>
            </div>
            <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
              <div className="text-[10px] text-[var(--wt-muted)] font-sans">TP 1 / TP 2</div>
              <div className="font-semibold text-[#16A34A]">{formatIDR(signal.riskPlan.takeProfit1)} / {formatIDR(signal.riskPlan.takeProfit2)}</div>
            </div>
            <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
              <div className="text-[10px] text-[var(--wt-muted)] font-sans">Turnover 20H</div>
              <div className="font-semibold">{formatCompactIDR(signal.executionFeasibility.avgDailyTurnoverIdr)}</div>
            </div>
          </div>
          <div className="space-y-1 text-[11.5px] leading-relaxed">
            <div><strong>Mengapa Terdeteksi:</strong> {signal.explanation.whyDetected}</div>
            <div><strong>Konfirmasi Pemicu:</strong> {signal.explanation.whatConfirms}</div>
            <div><strong>Batas Invalidasi:</strong> {signal.explanation.whatInvalidates}</div>
          </div>
        </Panel>

        <Panel className="p-3 space-y-2 text-xs">
          <SectionHeader
            title={`Market Regime & Transisi Fase (${regime.currentRegime})`}
            meta={[`Durasi ${regime.durationBars} bar`, `P(Transisi) ${(regime.transitionProbability * 100).toFixed(1)}%`]}
          />
          <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-[var(--wt-text)]">
            {regime.mainCharacteristics.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
          <div className="pt-1 border-t border-[var(--wt-border)] text-[11px]">
            <div className="text-[var(--wt-muted)] mb-1 font-mono">Probabilitas Transisi Historis dari {regime.currentRegime}:</div>
            <div className="flex flex-wrap gap-2 font-mono">
              {Object.entries(regime.transitionMatrixFromCurrent).slice(0, 5).map(([st, pr]) => (
                <span key={st} className="px-2 py-0.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
                  → {st}: {(pr * 100).toFixed(1)}%
                </span>
              ))}
            </div>
          </div>
          <div className="text-[11px] text-[var(--wt-muted)]">
            <strong>Invalidasi Rejim:</strong> {regime.invalidationCondition}
          </div>
        </Panel>
      </div>

      {/* MANDATORY INDONESIAN INTEGRATED ANALYTICAL CONCLUSION */}
      <Panel emphasis="blue" className="overflow-hidden" testId="physics-analytical-conclusion">
        <SectionHeader
          title={`Kesimpulan Analitis Terintegrasi — ${analysis.symbol} (${insights.finalConclusion.finalDecision})`}
          meta={['Descriptive → Diagnostic → Predictive → Prescriptive → Risk → Final Decision']}
        />
        <div className="p-3.5 space-y-3 text-xs leading-relaxed">
          <div className="p-2.5 rounded border border-[var(--wt-blue)]/35 bg-[var(--wt-blue)]/8 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-heading font-semibold text-[var(--wt-text)]">
              {insights.finalConclusion.finalDecision === 'NO TRADE' ? (
                <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
              )}
              <span>{insights.finalConclusion.executiveConclusion}</span>
            </div>
            <StatusTextBadge
              label={insights.finalConclusion.finalDecision}
              tone={
                insights.finalConclusion.finalDecision.includes('CONFIRMED') ||
                insights.finalConclusion.finalDecision.includes('HIGH')
                  ? 'positive'
                  : insights.finalConclusion.finalDecision.includes('NO TRADE')
                    ? 'negative'
                    : 'warning'
              }
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
              <div className="font-heading font-semibold text-[var(--wt-blue)]">1. DESCRIPTIVE (Kondisi Aktual)</div>
              <p className="text-[var(--wt-text)]">{insights.descriptive}</p>
            </div>
            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
              <div className="font-heading font-semibold text-[var(--wt-blue)]">2. DIAGNOSTIC (Penyebab & Gaya Pendorong)</div>
              <p className="text-[var(--wt-text)]">{insights.diagnostic}</p>
            </div>
            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
              <div className="font-heading font-semibold text-[var(--wt-blue)]">3. PREDICTIVE (Proyeksi Terkalibrasi)</div>
              <p className="text-[var(--wt-text)]">{insights.predictive}</p>
            </div>
            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
              <div className="font-heading font-semibold text-[var(--wt-blue)]">5. RISK ASSESSMENT &amp; INVALIDATION</div>
              <p className="text-[var(--wt-text)]">{insights.riskAssessment}</p>
            </div>
          </div>

          <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1.5">
            <div className="font-heading font-semibold text-[var(--wt-blue)]">4. PRESCRIPTIVE (Opsi Strategi Eksekusi)</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11.5px]">
              <div>{insights.prescriptive.conservative}</div>
              <div>{insights.prescriptive.balanced}</div>
              <div>{insights.prescriptive.aggressive}</div>
              <div>{insights.prescriptive.noTrade}</div>
            </div>
          </div>

          <div className="p-2.5 rounded border border-[var(--wt-border-strong)] bg-[var(--wt-navy)]/50 space-y-1 text-[11.5px]">
            <div className="flex items-center gap-1.5 font-heading font-semibold">
              <ShieldCheck className="w-4 h-4 text-[var(--wt-blue)]" />
              <span>6. FINAL STRATEGIC CONCLUSION</span>
            </div>
            <div><strong>Struktur Pasar:</strong> {insights.finalConclusion.marketStructure}</div>
            <div><strong>Interpretasi Fisika:</strong> {insights.finalConclusion.physicsInterpretation}</div>
            <div><strong>Prospek Prediktif:</strong> {insights.finalConclusion.predictiveOutlook}</div>
            <div><strong>Risiko &amp; Invalidasi:</strong> {insights.finalConclusion.riskAndInvalidation}</div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
