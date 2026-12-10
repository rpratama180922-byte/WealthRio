import React, { useEffect, useState } from 'react';
import { Workflow, Play, CheckCircle2, XCircle, Plus, ShieldAlert } from 'lucide-react';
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
  LearningErrorClassification,
  LearningFeedbackSource,
} from '../../lib/phase3/modelGovernanceAndLearning.ts';

interface PipelineStep {
  step: number;
  stage: string;
  module: string;
  status: string;
  detail: string;
}

interface PipelineRunRow {
  id: string;
  triggerEventType: string;
  entitySymbol: string;
  stepsJson: PipelineStep[];
  summaryJson: {
    affectedNodesCount?: number;
    scenarioFairValue?: number | null;
    portfolioImpactPct?: number | null;
  };
  status: string;
  createdAt: string;
}

interface FeedbackItemRow {
  id: string;
  sourceType: LearningFeedbackSource;
  entitySymbol: string;
  errorCategory: LearningErrorClassification;
  forecastSummary: string;
  actualSummary: string;
  rootCauseNote: string;
  recommendedAction: string;
  targetArea: string;
  approvalStatus: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'APPLIED';
  createdAt: string;
}

const TRIGGER_TYPES = [
  'MACRO_RATE_HIKE',
  'FX_SHOCK',
  'CORPORATE_EARNINGS',
  'COMMODITY_SHOCK',
  'RISK_BREACH',
] as const;

const FEEDBACK_SOURCES: LearningFeedbackSource[] = [
  'DECISION_OUTCOME',
  'VALUATION_VS_ACTUAL',
  'EARNINGS_VS_ACTUAL',
  'REGIME_FORECAST',
  'RISK_FORECAST',
  'STRATEGY_BACKTEST_VS_LIVE',
  'QUANT_SIGNAL',
  'RESEARCH_MEMO',
  'USER_OVERRIDE',
  'RISK_ALERT_FP',
];

const ERROR_CATEGORIES: LearningErrorClassification[] = [
  'DATA_ERROR',
  'DATA_TIMING_ERROR',
  'INCORRECT_ASSUMPTION',
  'MODEL_SPECIFICATION_ERROR',
  'PARAMETER_SENSITIVITY',
  'FORECAST_ERROR',
  'REGIME_CHANGE',
  'EXECUTION_ASSUMPTION_ERROR',
  'RESEARCH_INTERPRETATION_ERROR',
  'INCOMPLETE_EVIDENCE',
  'UNEXPECTED_EVENT',
  'USER_DECISION_DEVIATION',
];

export function LearningAndOrchestrationPage() {
  const { stocks, apiFetch, notify } = useTerminal();
  const [runs, setRuns] = useState<PipelineRunRow[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItemRow[]>([]);
  const [loading, setLoading] = useState(true);

  // M09 trigger simulator
  const [triggerType, setTriggerType] = useState<(typeof TRIGGER_TYPES)[number]>('MACRO_RATE_HIKE');
  const [triggerSym, setTriggerSym] = useState('BBCA');
  const [runningPipeline, setRunningPipeline] = useState(false);

  // M10 learning form
  const [sourceType, setSourceType] = useState<LearningFeedbackSource>('DECISION_OUTCOME');
  const [fbSym, setFbSym] = useState('BBCA');
  const [errorCategory, setErrorCategory] = useState<LearningErrorClassification>('INCORRECT_ASSUMPTION');
  const [forecastSummary, setForecastSummary] = useState('Proyeksi margin EBIT 35% bertahan tanpa kenaikan biaya dana');
  const [actualSummary, setActualSummary] = useState('Realisasi CoF naik 35 bps sehingga margin terkompresi ke 33.4%');
  const [rootCauseNote, setRootCauseNote] = useState('Sensitivitas suku bunga deposito jangka pendek belum dimodelkan secara dinamis.');
  const [submittingFb, setSubmittingFb] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pipeRes, fbRes] = await Promise.all([
        apiFetch<{ runs: PipelineRunRow[] }>('/api/intelligence/orchestrate'),
        apiFetch<{ items: FeedbackItemRow[] }>('/api/learning-feedback'),
      ]);
      setRuns(pipeRes.runs);
      setFeedbackItems(fbRes.items);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat orkestrasi & learning loop.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRunOrchestration = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunningPipeline(true);
    try {
      await apiFetch('/api/intelligence/orchestrate', {
        method: 'POST',
        body: JSON.stringify({ triggerEventType: triggerType, symbol: triggerSym }),
      });
      notify('success', `Pipeline lintas-modul (${triggerType} · ${triggerSym}) selesai dalam 5 tahap.`);
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan pipeline orkestrasi.');
    } finally {
      setRunningPipeline(false);
    }
  };

  const handleCreateFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFb(true);
    try {
      await apiFetch('/api/learning-feedback', {
        method: 'POST',
        body: JSON.stringify({
          sourceType,
          entitySymbol: fbSym,
          errorCategory,
          forecastSummary,
          actualSummary,
          rootCauseNote,
        }),
      });
      notify('success', 'Observasi Continuous Learning dicatat dengan status PENDING_REVIEW (persetujuan manusia wajib).');
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal mencatat observasi learning.');
    } finally {
      setSubmittingFb(false);
    }
  };

  const handleApproval = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      await apiFetch(`/api/learning-feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ approvalStatus: status }),
      });
      notify('success', `Rekomendasi pembelajaran ditandai sebagai ${status}.`);
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status persetujuan.');
    }
  };

  const latestRun = runs[0] ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cross-Module Intelligence Orchestration & Continuous Learning Loop"
        subtitle="Orkestrasi event-driven 5-tahap lintas Knowledge Graph, Digital Twin, Risk Surveillance, dan Decision Brief (M09) serta umpan balik pembelajaran terkendali manusia (M10)."
        meta={['M09 Orchestration', 'M10 Continuous Learning', 'Human Approval Gate']}
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Pipeline Lintas-Modul', value: `${runs.length}` },
          { label: 'Observasi Learning', value: `${feedbackItems.length}` },
          {
            label: 'Menunggu Persetujuan',
            value: `${feedbackItems.filter((f) => f.approvalStatus === 'PENDING_REVIEW').length}`,
            tone: 'warning',
          },
          {
            label: 'Disetujui Komite',
            value: `${feedbackItems.filter((f) => f.approvalStatus === 'APPROVED' || f.approvalStatus === 'APPLIED').length}`,
            tone: 'positive',
          },
          { label: 'Auto-Mutasi Model', value: 'DIBLOKIR (Aman)', tone: 'positive' },
        ]}
      />

      {/* M09 Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel>
          <SectionHeader title="M09 Simulator Pipeline Orkestrasi Event" meta={['5-Step Traceable Flow']} />
          <form onSubmit={handleRunOrchestration} className="wt-panel-pad space-y-2.5 text-xs">
            <div>
              <label htmlFor="m09-trig" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Peristiwa Pemicu (Trigger Event)
              </label>
              <select
                id="m09-trig"
                value={triggerType}
                onChange={(e) => setTriggerType(e.target.value as (typeof TRIGGER_TYPES)[number])}
                className="wt-select w-full"
              >
                {TRIGGER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m09-sym" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Emiten Fokus Dampak
              </label>
              <select id="m09-sym" value={triggerSym} onChange={(e) => setTriggerSym(e.target.value)} className="wt-select w-full">
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" disabled={runningPipeline} className="wt-btn-primary w-full !h-9">
              <Play className="w-3.5 h-3.5" />
              <span>{runningPipeline ? 'Mengorkestrasi 5 Tahap...' : 'Picu Pipeline Lintas Modul'}</span>
            </button>
          </form>
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionHeader
            title={
              latestRun
                ? `Jejak Eksekusi Pipeline Terbaru — ${latestRun.triggerEventType} (${latestRun.entitySymbol})`
                : 'Alur Orkestrasi Lintas Modul (M09)'
            }
            meta={latestRun ? [`Dampak Graf: ${latestRun.summaryJson?.affectedNodesCount ?? 0} Simpul`] : []}
          />
          {loading ? (
            <TableSkeleton rows={5} cols={3} />
          ) : !latestRun ? (
            <div className="p-5 text-xs text-[var(--wt-muted)]">
              Klik &ldquo;Picu Pipeline Lintas Modul&rdquo; untuk menjalankan alur Event → Knowledge Graph → Digital Twin → Risk Surveillance → Decision Brief.
            </div>
          ) : (
            <div className="p-4 space-y-2 text-xs">
              {latestRun.stepsJson.map((st) => (
                <div key={st.step} className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Workflow className="w-4 h-4 text-[var(--wt-blue)] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[var(--wt-text)]">
                        Tahap {st.step}: {st.stage}{' '}
                        <span className="font-mono text-[10.5px] text-[var(--wt-blue)]">({st.module})</span>
                      </div>
                      <p className="text-[11px] text-[var(--wt-muted)] mt-0.5">{st.detail}</p>
                    </div>
                  </div>
                  <StatusTextBadge label={st.status} tone="positive" />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* M10 Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel>
          <SectionHeader title="M10 Rekam Deviasi & Pembelajaran (10 Sumber × 12 Klasifikasi)" />
          <form onSubmit={handleCreateFeedback} className="wt-panel-pad space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="m10-src" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Sumber Umpan Balik
                </label>
                <select
                  id="m10-src"
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as LearningFeedbackSource)}
                  className="wt-select w-full"
                >
                  {FEEDBACK_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="m10-sym" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Emiten / Entitas
                </label>
                <select id="m10-sym" value={fbSym} onChange={(e) => setFbSym(e.target.value)} className="wt-select w-full">
                  {stocks.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="m10-err" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Klasifikasi Error (12 Tipe)
              </label>
              <select
                id="m10-err"
                value={errorCategory}
                onChange={(e) => setErrorCategory(e.target.value as LearningErrorClassification)}
                className="wt-select w-full"
              >
                {ERROR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="m10-fc" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Ringkasan Proyeksi Awal
              </label>
              <input id="m10-fc" required value={forecastSummary} onChange={(e) => setForecastSummary(e.target.value)} className="wt-input w-full" />
            </div>
            <div>
              <label htmlFor="m10-act" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Ringkasan Realisasi Aktual
              </label>
              <input id="m10-act" required value={actualSummary} onChange={(e) => setActualSummary(e.target.value)} className="wt-input w-full" />
            </div>
            <div>
              <label htmlFor="m10-rc" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Analisis Akar Masalah
              </label>
              <textarea id="m10-rc" required rows={2} value={rootCauseNote} onChange={(e) => setRootCauseNote(e.target.value)} className="wt-input !h-auto w-full py-1.5" />
            </div>

            <div className="p-2 rounded border border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[10.5px] flex items-start gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>Rekomendasi tidak pernah memodifikasi model produksi atau asumsi secara otomatis tanpa persetujuan.</span>
            </div>

            <button type="submit" disabled={submittingFb} className="wt-btn-primary w-full !h-9">
              <Plus className="w-3.5 h-3.5" />
              <span>{submittingFb ? 'Mengirim...' : 'Ajukan ke Antrean Persetujuan'}</span>
            </button>
          </form>
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionHeader title="Antrean Persetujuan Perbaikan Model & Proses Riset (M10)" meta={[`${feedbackItems.length} Item`]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs max-h-[540px] overflow-y-auto">
            {feedbackItems.length === 0 ? (
              <div className="p-5 text-[var(--wt-muted)]">Belum ada catatan umpan balik pembelajaran pada workspace ini.</div>
            ) : (
              feedbackItems.map((item) => (
                <div key={item.id} className="p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono font-semibold text-[var(--wt-blue)]">
                      {item.entitySymbol} · {item.sourceType} · {item.errorCategory}
                    </div>
                    <StatusTextBadge
                      label={item.approvalStatus}
                      tone={
                        item.approvalStatus === 'APPROVED' || item.approvalStatus === 'APPLIED'
                          ? 'positive'
                          : item.approvalStatus === 'REJECTED'
                            ? 'negative'
                            : 'warning'
                      }
                    />
                  </div>
                  <div className="text-[11px] text-[var(--wt-muted)]">
                    <strong>Proyeksi:</strong> {item.forecastSummary} | <strong>Aktual:</strong> {item.actualSummary}
                  </div>
                  <div className="text-[11px] text-[var(--wt-text)]">
                    <strong>Rekomendasi Sistem ({item.targetArea}):</strong> {item.recommendedAction}
                  </div>
                  {item.approvalStatus === 'PENDING_REVIEW' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleApproval(item.id, 'APPROVED')}
                        className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Setujui Perbaikan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApproval(item.id, 'REJECTED')}
                        className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
