import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { BellPlus, FlaskConical, GitBranch, ShieldAlert, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  LightweightPriceChart,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
  type LWBar,
} from '../ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { SmartMoneyStockAnalysis } from './smartMoneyTypes.ts';

interface SmartMoneyStock360TabProps {
  symbol: string;
  availableSymbols: Array<{ symbol: string; name: string }>;
  onSelectSymbol: (sym: string) => void;
  stockAnalysis: SmartMoneyStockAnalysis | null;
  priceBars: LWBar[];
  loading: boolean;
  onCreateAlert: (payload: {
    symbol: string;
    conditionType: 'PRICE_ABOVE' | 'PRICE_BELOW' | 'RVOL_ABOVE' | 'PROXY_ACCUM_SCORE';
    thresholdValue: number;
  }) => Promise<void>;
  onNavigateBacktest: (sym: string) => void;
  onNavigateBuilder: (sym: string) => void;
}

export function SmartMoneyStock360Tab({
  symbol,
  availableSymbols,
  onSelectSymbol,
  stockAnalysis,
  priceBars,
  loading,
  onCreateAlert,
  onNavigateBacktest,
  onNavigateBuilder,
}: SmartMoneyStock360TabProps) {
  const [alertCondition, setAlertCondition] = useState<'PRICE_ABOVE' | 'PRICE_BELOW' | 'RVOL_ABOVE' | 'PROXY_ACCUM_SCORE'>('RVOL_ABOVE');
  const [alertThreshold, setAlertThreshold] = useState<string>('1.8');
  const [savingAlert, setSavingAlert] = useState(false);

  const fusion = stockAnalysis?.signalFusion;
  const vol = stockAnalysis?.volumeAnalytics;
  const proxy = stockAnalysis?.bandarmologyProxy;
  const liq = stockAnalysis?.liquidityAndRelativeStrength;
  const calib = fusion?.calibratedProbability;

  const vwapSeriesOverlay = useMemo(() => {
    if (!priceBars.length) return undefined;
    // Compute rolling 20-bar VWAP inline so chart aligns bar-for-bar
    const out: Array<number | null> = [];
    for (let i = 0; i < priceBars.length; i++) {
      const start = Math.max(0, i - 19);
      let pv = 0;
      let vv = 0;
      for (let j = start; j <= i; j++) {
        const b = priceBars[j];
        const typical = (b.high + b.low + b.close) / 3;
        const v = Math.max(0, b.volume ?? 0);
        pv += typical * v;
        vv += v;
      }
      out.push(vv > 0 ? Number((pv / vv).toFixed(2)) : null);
    }
    return out;
  }, [priceBars]);

  const factorChartData = useMemo(() => {
    if (!fusion?.factors) return [];
    return fusion.factors.map((f) => ({
      name: `${f.label} (${f.weightPct}%)`,
      score: f.score,
      sourceMode: f.sourceMode,
    }));
  }, [fusion]);

  const handleSaveAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(alertThreshold);
    if (!Number.isFinite(val)) return;
    setSavingAlert(true);
    try {
      await onCreateAlert({
        symbol,
        conditionType: alertCondition,
        thresholdValue: val,
      });
    } finally {
      setSavingAlert(false);
    }
  };

  if (loading && !stockAnalysis) {
    return (
      <Panel className="p-6 text-center text-xs font-mono text-[var(--wt-muted)]">
        Menghitung analisis 360° Smart Money untuk {symbol}...
      </Panel>
    );
  }

  if (!stockAnalysis || !fusion || !vol || !proxy || !liq) {
    return (
      <Panel className="p-6 text-center text-xs text-[var(--wt-muted)]">
        Pilih emiten BEI untuk melihat analisis 360° Smart Money &amp; Catalyst.
      </Panel>
    );
  }

  const directionTone =
    fusion.direction === 'BULLISH'
      ? 'positive'
      : fusion.direction === 'BEARISH'
        ? 'negative'
        : 'neutral';

  return (
    <div className="space-y-3 min-w-0">
      {/* Top Action & Ticker Switcher Strip */}
      <Panel className="wt-panel-pad">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label htmlFor="sm-stock360-select" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--wt-muted)]">
              Emiten 360°
            </label>
            <select
              id="sm-stock360-select"
              value={symbol}
              onChange={(e) => onSelectSymbol(e.target.value)}
              className="wt-select !h-8 font-mono font-semibold"
            >
              {availableSymbols.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
            <span className="font-mono tabular-nums text-xs font-semibold text-[var(--wt-text)]">
              {formatIDR(stockAnalysis.price.close)}
            </span>
            <span
              className={`font-mono tabular-nums text-xs font-semibold ${
                stockAnalysis.price.change1dPct >= 0
                  ? 'text-[#166534] dark:text-[#22C55E]'
                  : 'text-[#B91C1C] dark:text-[#F87171]'
              }`}
            >
              {formatPct(stockAnalysis.price.change1dPct)}
            </span>
            <StatusTextBadge label={fusion.direction} tone={directionTone} />
            <StatusTextBadge
              label={stockAnalysis.brokerFlow.isAvailable ? 'BROKER: RIIL' : 'BROKER: DATA NOT AVAILABLE'}
              tone={stockAnalysis.brokerFlow.isAvailable ? 'positive' : 'warning'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigateBacktest(symbol)}
              className="wt-btn-secondary !h-8 whitespace-nowrap shrink-0"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Backtest di Quant Lab</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateBuilder(symbol)}
              className="wt-btn-primary !h-8 whitespace-nowrap shrink-0"
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Uji di Strategy Builder</span>
            </button>
          </div>
        </div>
      </Panel>

      {/* Core KPI Strip */}
      <MetricStrip
        columns={6}
        items={[
          {
            label: 'Skor Komposit',
            value: `${fusion.compositeScore.toFixed(1)}`,
            subValue: `${fusion.actionStance}`,
            tone: fusion.compositeScore >= 18 ? 'positive' : fusion.compositeScore <= -18 ? 'negative' : 'neutral',
          },
          {
            label: 'Keyakinan / Quality',
            value: `${fusion.confidenceLevel}`,
            subValue: `DQ ${fusion.dataQualityScore.toFixed(1)}/100 · Agree ${fusion.signalAgreementPct.toFixed(0)}%`,
            tone: fusion.confidenceLevel === 'HIGH' ? 'positive' : fusion.confidenceLevel === 'LOW' ? 'warning' : 'neutral',
          },
          {
            label: 'Bandarmology Proxy',
            value: proxy.proxyScore !== null ? `${proxy.proxyScore.toFixed(1)}` : '—',
            subValue: `${proxy.classification} [PROXY]`,
            tone: (proxy.proxyScore ?? 0) >= 20 ? 'positive' : (proxy.proxyScore ?? 0) <= -20 ? 'negative' : 'neutral',
          },
          {
            label: 'RVOL(20) & Anomali',
            value: vol.rvol20 !== null ? `${vol.rvol20.toFixed(2)}x` : '—',
            subValue: `Z ${vol.volumeZScore20?.toFixed(2) ?? '—'} · ${vol.anomalyClass}`,
            tone: (vol.rvol20 ?? 1) >= 1.7 ? 'warning' : 'neutral',
          },
          {
            label: 'Prob. 5D > IHSG (OOS)',
            value: calib?.status === 'CALIBRATED' && calib.probPositive5DPct !== null ? `${calib.probPositive5DPct.toFixed(1)}%` : 'DATA NOT AVAILABLE',
            subValue: calib?.brierScore !== null && calib?.brierScore !== undefined ? `Brier ${calib.brierScore.toFixed(4)} · Base ${calib.baseRatePct?.toFixed(1)}%` : (calib?.caveat ?? 'Sampel < 60'),
            tone: (calib?.probPositive5DPct ?? 50) >= 55 ? 'positive' : 'neutral',
          },
          {
            label: 'Likuiditas & RS(20D)',
            value: `${liq.liquidityScore.toFixed(0)}/100`,
            subValue: `ADV ${formatCompactIDR(liq.adv20ValueIdr)} · RS ${formatPct(liq.rs20dPct)}`,
            tone: liq.liquidityClass === 'Illiquid / Avoid' ? 'negative' : 'neutral',
          },
        ]}
      />

      {/* Price + VWAP Chart & 6-Factor Signal Fusion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
        <Panel className="lg:col-span-7 overflow-hidden">
          <SectionHeader
            title={`Harga, Volume & VWAP(20) — ${symbol}`}
            meta={[
              `VWAP(20): ${vol.vwap20 !== null ? formatIDR(vol.vwap20) : '—'} (${vol.vwapSignal})`,
              `CLV(1D): ${vol.clv !== null ? vol.clv.toFixed(3) : '—'}`,
            ]}
            actions={
              <div className="flex items-center gap-1.5">
                {stockAnalysis.price.close > 0 && vol.vwap20 ? (
                  <span className="font-mono text-[10px] text-[var(--wt-muted)]">
                    Dist VWAP: {formatPct(vol.priceVsVwapPct)}
                  </span>
                ) : null}
              </div>
            }
          />
          <div className="p-2.5 sm:p-3">
            {priceBars.length > 0 ? (
              <LightweightPriceChart
                bars={priceBars}
                height={330}
                mobileHeight={240}
                defaultRange="3M"
                allowModeToggle
                overlays={{ vwap: vwapSeriesOverlay }}
                horizontalLines={
                  vol.vwap20
                    ? [{ price: vol.vwap20, label: 'VWAP20', color: '#EC4899' }]
                    : []
                }
                exportFilename={`WealthRio_SmartMoney_${symbol}`}
              />
            ) : (
              <div className="h-[260px] flex items-center justify-center text-xs font-mono text-[var(--wt-muted)]">
                Bar OHLCV tidak tersedia untuk chart.
              </div>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-5 overflow-hidden flex flex-col">
          <SectionHeader
            title="Dekomposisi 6-Pilar Signal Fusion"
            meta={[`Komposit ${fusion.compositeScore.toFixed(1)}`, `RSI14 ${fusion.technicalDetail.rsi14 ?? '—'} · ADX14 ${fusion.technicalDetail.adx14 ?? '—'}`]}
          />
          <div className="p-3 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
            <div className="w-full h-[220px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={factorChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" horizontal={false} />
                  <XAxis type="number" domain={[-100, 100]} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={145}
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                  />
                  <Tooltip
                    formatter={(val) => [`${Number(val ?? 0).toFixed(1)}`, 'Skor Pilar']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #334155',
                      borderRadius: 6,
                      fontSize: 11,
                      color: '#F1F5F9',
                    }}
                  />
                  <ReferenceLine x={0} stroke="#64748B" strokeWidth={1} />
                  <Bar dataKey="score" radius={[2, 2, 2, 2]} barSize={14}>
                    {factorChartData.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={entry.score >= 15 ? '#16A34A' : entry.score <= -15 ? '#EF4444' : '#64748B'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-1 border-t border-[var(--wt-border)] pt-2">
              {fusion.factors.map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--wt-muted)] truncate">{f.label}</span>
                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                    <span className="text-[10px] text-[var(--wt-muted)]">[{f.sourceMode}]</span>
                    <span
                      className={`font-semibold w-12 text-right ${
                        f.score >= 15
                          ? 'text-[#166534] dark:text-[#22C55E]'
                          : f.score <= -15
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : 'text-[var(--wt-text)]'
                      }`}
                    >
                      {f.score > 0 ? '+' : ''}{f.score.toFixed(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {/* Risk Gates, Signal Conflicts, Liquidity Audit & Quick Alert Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
        <Panel className="lg:col-span-4 overflow-hidden">
          <SectionHeader
            title="Hard Risk Gates & Konflik Sinyal"
            meta={[`${fusion.hardRiskGates.length} Gate`, `${fusion.conflicts.length} Konflik`]}
          />
          <div className="wt-panel-pad space-y-2.5 text-xs">
            {fusion.hardRiskGates.length === 0 ? (
              <div className="flex items-start gap-2 p-2.5 rounded border border-[#16A34A]/30 bg-[#16A34A]/8 text-[#166534] dark:text-[#22C55E]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Seluruh Hard Risk Gate lolos (likuiditas, kesegaran OHLCV, dan status listing aman).</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {fusion.hardRiskGates.map((g) => (
                  <div
                    key={g.code}
                    className={`p-2 rounded border text-[11px] flex items-start gap-2 ${
                      g.severity === 'BLOCK'
                        ? 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#B91C1C] dark:text-[#F87171]'
                        : 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#92400E] dark:text-[#F59E0B]'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-mono font-semibold">[{g.severity}] {g.code}</div>
                      <div>{g.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-[var(--wt-border)] pt-2 space-y-1.5">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--wt-muted)]">
                Deteksi Konflik Lintas Pilar
              </div>
              {fusion.conflicts.length === 0 ? (
                <p className="text-[11px] text-[var(--wt-muted)]">
                  Tidak ada konflik struktural mayor antar-faktor.
                </p>
              ) : (
                fusion.conflicts.map((c, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-[11px] text-[#92400E] dark:text-[#F59E0B]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{c}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </Panel>

        <Panel className="lg:col-span-4 overflow-hidden">
          <SectionHeader
            title="Likuiditas Amihud, Volatilitas & RS"
            meta={[`Audit OHLCV: ${stockAnalysis.ohlcvAudit.score.toFixed(0)}/100`]}
          />
          <div className="wt-panel-pad space-y-1.5 text-xs">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono tabular-nums text-[11px]">
              <div className="text-[var(--wt-muted)]">ADV(20) Nilai</div>
              <div className="text-right font-semibold">{formatCompactIDR(liq.adv20ValueIdr)}</div>
              <div className="text-[var(--wt-muted)]">Amihud Illiquidity</div>
              <div className="text-right font-semibold">{liq.amihudIlliquidity?.toFixed(5) ?? '—'}</div>
              <div className="text-[var(--wt-muted)]">Kelas Likuiditas</div>
              <div className="text-right font-semibold">{liq.liquidityClass}</div>
              <div className="text-[var(--wt-muted)]">ATR(14) / HV(20)</div>
              <div className="text-right font-semibold">
                {liq.atrPct !== null ? `${liq.atrPct.toFixed(2)}%` : '—'} / {liq.hv20Pct !== null ? `${liq.hv20Pct.toFixed(1)}%` : '—'}
              </div>
              <div className="text-[var(--wt-muted)]">RS vs IHSG (5D/20D/60D)</div>
              <div className="text-right font-semibold">
                {formatPct(liq.rs5dPct)} / {formatPct(liq.rs20dPct)} / {formatPct(liq.rs60dPct)}
              </div>
              <div className="text-[var(--wt-muted)]">Jarak 52W High</div>
              <div className="text-right font-semibold">{formatPct(liq.distFrom52wHighPct)}</div>
              <div className="text-[var(--wt-muted)]">Brier Score (OOS)</div>
              <div className="text-right font-semibold">
                {calib?.brierScore !== null && calib?.brierScore !== undefined ? calib.brierScore.toFixed(4) : 'DATA NOT AVAILABLE'}
              </div>
              <div className="text-[var(--wt-muted)]">Precision@Signal</div>
              <div className="text-right font-semibold">
                {calib?.precisionAtSignalPct !== null && calib?.precisionAtSignalPct !== undefined ? `${calib.precisionAtSignalPct.toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="lg:col-span-4 overflow-hidden">
          <SectionHeader
            title="Aktifkan Smart Alert Anomali / Harga"
            meta={[`Emiten: ${symbol}`]}
          />
          <form onSubmit={handleSaveAlert} className="wt-panel-pad space-y-2.5 text-xs">
            <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">
              Pantau pergerakan {symbol} dengan alert otomatis di pusat notifikasi WealthRio saat kondisi pemicu terpenuhi.
            </p>
            <div>
              <label htmlFor="sm-alert-cond" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                Kondisi Pemicu
              </label>
              <select
                id="sm-alert-cond"
                value={alertCondition}
                onChange={(e) => {
                  const next = e.target.value as typeof alertCondition;
                  setAlertCondition(next);
                  if (next === 'PRICE_ABOVE' || next === 'PRICE_BELOW') {
                    setAlertThreshold(String(Math.round(stockAnalysis.price.close || 1000)));
                  } else if (next === 'RVOL_ABOVE') {
                    setAlertThreshold('1.8');
                  } else {
                    setAlertThreshold('35');
                  }
                }}
                className="wt-select w-full !h-8"
              >
                <option value="RVOL_ABOVE">Lonjakan RVOL(20) &ge; Ambang</option>
                <option value="PRICE_ABOVE">Harga Penutupan &ge; Target (IDR)</option>
                <option value="PRICE_BELOW">Harga Penutupan &le; Stop-Loss (IDR)</option>
                <option value="PROXY_ACCUM_SCORE">Skor Akumulasi Proxy &ge; Ambang</option>
              </select>
            </div>
            <div>
              <label htmlFor="sm-alert-val" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                Nilai Ambang ({alertCondition.startsWith('PRICE') ? 'IDR' : alertCondition === 'RVOL_ABOVE' ? 'RVOL x' : 'Skor'})
              </label>
              <input
                id="sm-alert-val"
                type="number"
                step="any"
                required
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
                className="wt-input w-full !h-8 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={savingAlert}
              className="wt-btn-primary w-full !h-8 whitespace-nowrap"
            >
              <BellPlus className="w-3.5 h-3.5" />
              <span>{savingAlert ? 'Menyimpan...' : `Aktifkan Alert ${symbol}`}</span>
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
