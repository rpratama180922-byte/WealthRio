import React, { useEffect, useState } from 'react';
import { ShieldAlert, Sliders, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  PageHeader,
  Panel,
  SectionHeader,
  MetricStrip,
  StatusTextBadge,
  TableSkeleton,
} from '../../components/ui/TerminalPrimitives.tsx';
import type {
  AlertGovernanceStatus,
  AnomalyDetectionResult,
  ProbabilisticRiskOutlook,
  RiskCategory,
  SurveillanceSeverity,
  ThresholdRuleConfig,
} from '../../lib/phase3/riskSurveillanceEngine.ts';

interface CategorySnapshot {
  category: RiskCategory;
  metricCode: string;
  currentValue: number;
  severity: SurveillanceSeverity;
  detail: string;
}

interface SurveillanceAlertRow {
  id: string;
  category: RiskCategory;
  entitySymbol: string;
  metricCode: string;
  currentValue: string;
  thresholdValue: string;
  severity: SurveillanceSeverity;
  detectionMethod: string;
  sourceRef: string;
  explanation: string;
  recommendedInvestigation: string;
  status: AlertGovernanceStatus;
  assignedTo: string | null;
  falsePositive: boolean;
  createdAt: string;
}

interface SurveillancePayload {
  focusSymbol: string;
  categorySnapshots: CategorySnapshot[];
  anomalies: AnomalyDetectionResult[];
  probabilisticOutlook: ProbabilisticRiskOutlook;
  thresholds: ThresholdRuleConfig[];
  alerts: SurveillanceAlertRow[];
  governanceMetrics: {
    totalAlerts: number;
    openAlerts: number;
    falsePositiveCount: number;
    falsePositiveRatePct: number;
    precisionRatePct: number;
  };
}

function severityTone(sev: SurveillanceSeverity): 'positive' | 'warning' | 'negative' | 'info' | 'neutral' {
  if (sev === 'CRITICAL' || sev === 'HIGH') return 'negative';
  if (sev === 'MODERATE') return 'warning';
  if (sev === 'LOW') return 'positive';
  return 'neutral';
}

export function RiskSurveillancePage() {
  const { apiFetch, notify } = useTerminal();
  const [data, setData] = useState<SurveillancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [savingThreshCode, setSavingThreshCode] = useState<string | null>(null);
  const [threshEdits, setThreshEdits] = useState<Record<string, { moderate: number; high: number; critical: number; enabled: boolean }>>({});

  const loadSurveillance = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<SurveillancePayload>('/api/risk-surveillance');
      setData(res);
      const map: typeof threshEdits = {};
      for (const t of res.thresholds) {
        map[t.metricCode] = {
          moderate: t.moderateThreshold,
          high: t.highThreshold,
          critical: t.criticalThreshold,
          enabled: t.enabled,
        };
      }
      setThreshEdits(map);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Risk Surveillance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSurveillance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAlertStatus = async (alertId: string, nextStatus: AlertGovernanceStatus) => {
    setUpdatingId(alertId);
    try {
      await apiFetch(`/api/risk-surveillance/alerts/${alertId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          note: `Status diperbarui ke ${nextStatus} melalui Risk Surveillance Console.`,
        }),
      });
      notify('success', `Alert diperbarui ke status ${nextStatus}.`);
      await loadSurveillance();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status alert.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveThreshold = async (t: ThresholdRuleConfig) => {
    const edit = threshEdits[t.metricCode];
    if (!edit) return;
    setSavingThreshCode(t.metricCode);
    try {
      await apiFetch('/api/risk-surveillance/thresholds', {
        method: 'PUT',
        body: JSON.stringify({
          category: t.category,
          metricCode: t.metricCode,
          metricLabel: t.metricLabel,
          moderateThreshold: Number(edit.moderate),
          highThreshold: Number(edit.high),
          criticalThreshold: Number(edit.critical),
          enabled: edit.enabled,
          notes: t.notes,
        }),
      });
      notify('success', `Ambang batas ${t.metricCode} diperbarui.`);
      await loadSurveillance();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan threshold.');
    } finally {
      setSavingThreshCode(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Predictive Risk Surveillance & Early Warning Governance"
        subtitle="Pemantauan 6 domain risiko (Market, Portfolio, Company, Strategy, Model, Macro/Event), 4 detektor anomali statistik yang dapat dijelaskan, indikator probabilistik drawdown, dan tata kelola false-positive."
        meta={['M06 Risk Surveillance', `Fokus: ${data?.focusSymbol ?? 'BBCA'}`, 'Probabilistic Indicators Only']}
        actions={
          <button type="button" onClick={() => void loadSurveillance()} disabled={loading} className="wt-btn-secondary">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Pindai Ulang Anomali</span>
          </button>
        }
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Total Peringatan', value: `${data?.governanceMetrics.totalAlerts ?? 0}` },
          {
            label: 'Alert Terbuka',
            value: `${data?.governanceMetrics.openAlerts ?? 0}`,
            tone: (data?.governanceMetrics.openAlerts ?? 0) > 0 ? 'warning' : 'positive',
          },
          { label: 'Presisi Alert (1 - FP)', value: `${data?.governanceMetrics.precisionRatePct ?? 100}%`, tone: 'positive' },
          {
            label: 'Prob. Drawdown 30H (Stat.)',
            value: data ? `${data.probabilisticOutlook.drawdownProbability30dPct}%` : '—',
            tone: (data?.probabilisticOutlook.drawdownProbability30dPct ?? 0) >= 35 ? 'warning' : 'neutral',
          },
          {
            label: 'Risiko Likuiditas',
            value: data?.probabilisticOutlook.liquidityStressRisk ?? 'LOW',
          },
        ]}
      />

      {loading && !data ? (
        <TableSkeleton rows={6} cols={4} />
      ) : data ? (
        <>
          {/* 6-Category Risk Heatmap */}
          <Panel>
            <SectionHeader title="Matriks Status 6 Kategori Risiko Institusional" meta={['Market · Portfolio · Company · Strategy · Model · Macro/Event']} />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-3 sm:p-4 text-xs">
              {data.categorySnapshots.map((c) => (
                <div key={c.metricCode} className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[var(--wt-blue)]">{c.category}</span>
                    <StatusTextBadge label={c.severity} tone={severityTone(c.severity)} />
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-[var(--wt-text)]">
                    Nilai Terukur: {c.currentValue}
                  </div>
                  <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{c.detail}</p>
                </div>
              ))}
            </div>
          </Panel>

          {/* 4 Anomaly Detectors + Probabilistic Outlook */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Panel className="lg:col-span-2">
              <SectionHeader title={`Detektor Anomali Statistik Terjelaskan (${data.focusSymbol})`} meta={['Metode & Keterbatasan Eksplisit']} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 text-xs">
                {data.anomalies.map((an) => (
                  <div key={an.method} className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[var(--wt-text)]">{an.method}</span>
                      <StatusTextBadge label={an.isAnomaly ? `ANOMALI (${an.severity})` : 'NORMAL'} tone={an.isAnomaly ? 'negative' : 'positive'} />
                    </div>
                    <div className="font-mono text-[11px] text-[var(--wt-muted)] tabular-nums">
                      Statistik: <strong className="text-[var(--wt-text)]">{an.statisticValue}</strong> · Ambang: {an.thresholdTriggered} · Baseline: {an.baselineValue}
                    </div>
                    <p className="text-[11px] text-[var(--wt-text)]">{an.interpretation}</p>
                    <p className="text-[10.5px] text-[var(--wt-muted)] italic">Keterbatasan: {an.limitations}</p>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel>
              <SectionHeader title="Prospek Risiko Probabilistik" meta={['Probabilistic Indicator']} />
              <div className="wt-panel-pad space-y-3 text-xs">
                <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Volatilitas EWMA Tahunan</span>
                    <span className="font-mono font-semibold">{data.probabilisticOutlook.volatilityForecastPct}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Prob. Drawdown &gt;10% (30 Hari)</span>
                    <span className="font-mono font-semibold text-[#F59E0B]">{data.probabilisticOutlook.drawdownProbability30dPct}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Stres Likuiditas Keluar</span>
                    <StatusTextBadge label={data.probabilisticOutlook.liquidityStressRisk} tone={data.probabilisticOutlook.liquidityStressRisk === 'LOW' ? 'positive' : 'warning'} />
                  </div>
                </div>
                {data.probabilisticOutlook.distressProxyWarning && (
                  <div className="p-2.5 rounded border border-[#EF4444]/35 bg-[#EF4444]/10 text-[#B91C1C] dark:text-[#F87171] text-[11px]">
                    {data.probabilisticOutlook.distressProxyWarning}
                  </div>
                )}
                <div className="p-2.5 rounded border border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[11px] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <span>{data.probabilisticOutlook.probabilisticDisclaimer}</span>
                </div>
              </div>
            </Panel>
          </div>

          {/* Alert Governance Queue */}
          <Panel>
            <SectionHeader
              title="Antrean Tata Kelola Peringatan Risiko & Pelacakan False Positive"
              meta={[`${data.alerts.length} Alert`, `FP Rate: ${data.governanceMetrics.falsePositiveRatePct}%`]}
            />
            <div tabIndex={0} aria-label="Tabel tata kelola peringatan risiko" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2">Kategori / Entitas</th>
                    <th className="text-left px-3 py-2">Metrik &amp; Penjelasan</th>
                    <th className="text-left px-3 py-2">Severity &amp; Status</th>
                    <th className="text-left px-3 py-2">Aksi Tata Kelola</th>
                  </tr>
                </thead>
                <tbody>
                  {data.alerts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[var(--wt-muted)]">
                        <CheckCircle2 className="w-4 h-4 inline mr-1.5 text-[#16A34A]" />
                        Tidak ada pelanggaran ambang batas risiko aktif pada pemindaian terkini.
                      </td>
                    </tr>
                  ) : (
                    data.alerts.map((al) => (
                      <tr key={al.id} className="wt-table-row">
                        <td className="px-3 py-2.5 font-mono">
                          <div className="font-semibold text-[var(--wt-blue)]">{al.category}</div>
                          <div className="text-[11px]">{al.entitySymbol}</div>
                        </td>
                        <td className="px-3 py-2.5 max-w-md">
                          <div className="font-mono text-[11px] font-semibold">
                            {al.metricCode}: {al.currentValue} (Ambang: {al.thresholdValue})
                          </div>
                          <div className="text-[11px] text-[var(--wt-muted)]">{al.explanation}</div>
                        </td>
                        <td className="px-3 py-2.5 space-y-1">
                          <StatusTextBadge label={al.severity} tone={severityTone(al.severity)} />{' '}
                          <StatusTextBadge label={al.status} tone={al.status === 'RESOLVED' ? 'positive' : al.status === 'FALSE_POSITIVE' ? 'neutral' : 'warning'} />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {(['ACKNOWLEDGED', 'ESCALATED', 'FALSE_POSITIVE', 'RESOLVED'] as AlertGovernanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={updatingId === al.id || al.status === st}
                                onClick={() => void handleAlertStatus(al.id, st)}
                                className="wt-btn-secondary !h-6 !px-1.5 text-[10px] font-mono disabled:opacity-40"
                              >
                                {st === 'FALSE_POSITIVE' ? 'False Positive' : st}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Threshold Configuration */}
          <Panel>
            <SectionHeader title="Konfigurasi Ambang Batas Peringatan (Adjustable Thresholds)" meta={[`${data.thresholds.length} Aturan`]} />
            <div tabIndex={0} aria-label="Tabel konfigurasi ambang batas risiko" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-3 py-2">Kategori &amp; Aturan</th>
                    <th className="text-right px-3 py-2">Moderate</th>
                    <th className="text-right px-3 py-2">High</th>
                    <th className="text-right px-3 py-2">Critical</th>
                    <th className="text-left px-3 py-2">Aktif</th>
                    <th className="text-left px-3 py-2">Simpan</th>
                  </tr>
                </thead>
                <tbody>
                  {data.thresholds.map((t) => {
                    const ed = threshEdits[t.metricCode] ?? {
                      moderate: t.moderateThreshold,
                      high: t.highThreshold,
                      critical: t.criticalThreshold,
                      enabled: t.enabled,
                    };
                    return (
                      <tr key={t.metricCode} className="wt-table-row">
                        <td className="px-3 py-2">
                          <div className="font-mono font-semibold text-[var(--wt-blue)]">
                            {t.category} · {t.metricCode}
                          </div>
                          <div className="text-[11px] text-[var(--wt-muted)]">{t.metricLabel}</div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="0.1"
                            aria-label={`Ambang moderate ${t.metricCode}`}
                            value={ed.moderate}
                            onChange={(e) =>
                              setThreshEdits((prev) => ({ ...prev, [t.metricCode]: { ...ed, moderate: Number(e.target.value) } }))
                            }
                            className="wt-input !h-7 w-20 text-right font-mono"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="0.1"
                            aria-label={`Ambang high ${t.metricCode}`}
                            value={ed.high}
                            onChange={(e) =>
                              setThreshEdits((prev) => ({ ...prev, [t.metricCode]: { ...ed, high: Number(e.target.value) } }))
                            }
                            className="wt-input !h-7 w-20 text-right font-mono"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="0.1"
                            aria-label={`Ambang critical ${t.metricCode}`}
                            value={ed.critical}
                            onChange={(e) =>
                              setThreshEdits((prev) => ({ ...prev, [t.metricCode]: { ...ed, critical: Number(e.target.value) } }))
                            }
                            className="wt-input !h-7 w-20 text-right font-mono"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Aktifkan aturan ${t.metricCode}`}
                            checked={ed.enabled}
                            onChange={(e) =>
                              setThreshEdits((prev) => ({ ...prev, [t.metricCode]: { ...ed, enabled: e.target.checked } }))
                            }
                            className="w-4 h-4 accent-[#2563EB]"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            disabled={savingThreshCode === t.metricCode}
                            onClick={() => void handleSaveThreshold(t)}
                            className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                          >
                            <Sliders className="w-3 h-3" />
                            <span>{savingThreshCode === t.metricCode ? '...' : 'Simpan'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
