import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Play, History, FileCheck2 } from 'lucide-react';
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
  ModelDomainCategory,
  ModelLifecycleStatus,
  SixteenSectionModelCard,
} from '../../lib/phase3/modelGovernanceAndLearning.ts';

interface ModelRegistryRow {
  id: string;
  modelId: string;
  name: string;
  category: ModelDomainCategory;
  owner: string;
  purpose: string;
  methodology: string;
  version: string;
  codeRef: string;
  lifecycleStatus: ModelLifecycleStatus;
  riskClass: string;
  validationStatus: string;
  approvalStatus: string;
  modelCardJson: Partial<SixteenSectionModelCard>;
  validationHistoryJson: Array<Record<string, unknown>>;
  changeLogJson: Array<Record<string, unknown>>;
  lastReviewDate: string | null;
  nextReviewDate: string | null;
}

const LIFECYCLE_STATES: ModelLifecycleStatus[] = [
  'DRAFT',
  'DEVELOPMENT',
  'INTERNAL_TESTING',
  'VALIDATION_PENDING',
  'VALIDATED',
  'APPROVED',
  'PRODUCTION',
  'MONITORING',
  'DEGRADED',
  'SUSPENDED',
  'RETIRED',
];

const CARD_SECTIONS: Array<{ key: keyof SixteenSectionModelCard; label: string }> = [
  { key: '01_modelId', label: '01. Model ID & Kode' },
  { key: '02_purposeAndScope', label: '02. Tujuan & Ruang Lingkup' },
  { key: '03_ownerAndGovernance', label: '03. Pemilik & Tata Kelola' },
  { key: '04_methodologyAndEquations', label: '04. Metodologi & Persamaan' },
  { key: '05_inputDataRequirements', label: '05. Kebutuhan Data Input' },
  { key: '06_assumptions', label: '06. Asumsi Inti' },
  { key: '07_outputAndUnits', label: '07. Output & Satuan' },
  { key: '08_validationChecksPerformed', label: '08. Uji Validasi Dijalankan' },
  { key: '09_benchmarkComparisons', label: '09. Pembandingan Benchmark' },
  { key: '10_knownLimitations', label: '10. Keterbatasan Diketahui' },
  { key: '11_ethicalAndBiasNotes', label: '11. Etika & Catatan Bias' },
  { key: '12_operationalDependencies', label: '12. Ketergantungan Operasional' },
  { key: '13_monitoringMetrics', label: '13. Metrik Pemantauan' },
  { key: '14_recalibrationCadence', label: '14. Jadwal Kalibrasi Ulang' },
  { key: '15_rollbackAndContingency', label: '15. Prosedur Rollback & Kontinjensi' },
  { key: '16_changeHistorySummary', label: '16. Ringkasan Riwayat Perubahan' },
];

export function ModelRegistryPage() {
  const { apiFetch, notify } = useTerminal();
  const [models, setModels] = useState<ModelRegistryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [validating, setValidating] = useState(false);

  // Lifecycle transition state
  const [nextStatus, setNextStatus] = useState<ModelLifecycleStatus>('VALIDATED');
  const [nextVersion, setNextVersion] = useState('');
  const [changeNote, setChangeNote] = useState('Validasi berkala selesai dan memenuhi standar kualitas data BEI.');
  const [savingLifecycle, setSavingLifecycle] = useState(false);

  const loadRegistry = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ totalModels: number; models: ModelRegistryRow[] }>('/api/model-registry');
      setModels(res.models);
      if (!selectedModelId && res.models.length > 0) {
        setSelectedModelId(res.models[0].modelId);
        setNextStatus(res.models[0].lifecycleStatus);
        setNextVersion(res.models[0].version);
      }
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Model Registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRegistry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredModels = useMemo(() => {
    if (categoryFilter === 'ALL') return models;
    return models.filter((m) => m.category === categoryFilter);
  }, [models, categoryFilter]);

  const activeModel = useMemo(
    () => models.find((m) => m.modelId === selectedModelId) ?? filteredModels[0] ?? null,
    [models, selectedModelId, filteredModels]
  );

  const handleValidate = async (modelId: string) => {
    setValidating(true);
    try {
      const res = await apiFetch<{
        model: ModelRegistryRow;
        validationResult: { passed: boolean; checks: Array<{ checkCode: string; label: string; passed: boolean; detail: string }> };
      }>(`/api/model-registry/${encodeURIComponent(modelId)}/validate`, {
        method: 'POST',
        body: '{}',
      });
      notify(
        res.validationResult.passed ? 'success' : 'info',
        `Validasi ${modelId}: ${res.validationResult.passed ? 'LOLOS' : 'PERLU TINJAUAN'} (${res.validationResult.checks.length} uji).`
      );
      await loadRegistry();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan Validation Engine.');
    } finally {
      setValidating(false);
    }
  };

  const handleLifecycleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModel) return;
    setSavingLifecycle(true);
    try {
      await apiFetch(`/api/model-registry/${encodeURIComponent(activeModel.modelId)}/lifecycle`, {
        method: 'PATCH',
        body: JSON.stringify({
          lifecycleStatus: nextStatus,
          version: nextVersion.trim() || undefined,
          changeNote,
          rollbackVersionRef: activeModel.version,
        }),
      });
      notify('success', `Lifecycle ${activeModel.modelId} diperbarui ke ${nextStatus} (Rollback Ref: ${activeModel.version}).`);
      await loadRegistry();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui lifecycle model.');
    } finally {
      setSavingLifecycle(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Model Risk Management (MRM) & 18-Model Registry"
        subtitle="Tata kelola seluruh 18 model finansial, valuasi, kuantitatif, prediktif, dan AI lengkap dengan 16-Bagian Model Card, mesin validasi spesifik-tipe, 11 status lifecycle, serta jejak perubahan & rollback."
        meta={['M07 Model Governance', `${models.length} Model Terdaftar`, '16-Section Model Cards']}
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Total Model Terdaftar', value: `${models.length}` },
          {
            label: 'Production / Monitoring',
            value: `${models.filter((m) => m.lifecycleStatus === 'PRODUCTION' || m.lifecycleStatus === 'MONITORING').length}`,
            tone: 'positive',
          },
          {
            label: 'Tier-1 High Risk',
            value: `${models.filter((m) => m.riskClass === 'TIER_1_HIGH').length}`,
          },
          {
            label: 'Tervalidasi',
            value: `${models.filter((m) => m.validationStatus === 'VALIDATED' || m.validationStatus === 'CALIBRATED_EMPIRICAL').length}`,
            tone: 'positive',
          },
          {
            label: 'Degraded / Suspended',
            value: `${models.filter((m) => m.lifecycleStatus === 'DEGRADED' || m.lifecycleStatus === 'SUSPENDED').length}`,
            tone: models.some((m) => m.lifecycleStatus === 'DEGRADED') ? 'warning' : 'neutral',
          },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={7} cols={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Model List */}
          <Panel>
            <SectionHeader
              title="Inventaris Model Institusional"
              actions={
                <select
                  aria-label="Filter kategori model"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="wt-select !h-7 text-[11px]"
                >
                  <option value="ALL">Semua Kategori ({models.length})</option>
                  <option value="FINANCIAL">FINANCIAL</option>
                  <option value="VALUATION">VALUATION</option>
                  <option value="QUANTITATIVE">QUANTITATIVE</option>
                  <option value="PREDICTIVE">PREDICTIVE</option>
                  <option value="AI">AI</option>
                </select>
              }
            />
            <div className="divide-y divide-[var(--wt-border)] max-h-[680px] overflow-y-auto text-xs">
              {filteredModels.map((m) => {
                const selected = activeModel?.modelId === m.modelId;
                return (
                  <button
                    key={m.modelId}
                    type="button"
                    onClick={() => {
                      setSelectedModelId(m.modelId);
                      setNextStatus(m.lifecycleStatus);
                      setNextVersion(m.version);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left transition-colors ${
                      selected ? 'bg-[var(--wt-blue)]/10 border-l-2 border-l-[var(--wt-blue)]' : 'hover:bg-[var(--wt-elevated)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[var(--wt-blue)] truncate">{m.modelId}</span>
                      <StatusTextBadge
                        label={m.lifecycleStatus}
                        tone={
                          m.lifecycleStatus === 'PRODUCTION' || m.lifecycleStatus === 'VALIDATED'
                            ? 'positive'
                            : m.lifecycleStatus === 'DEGRADED' || m.lifecycleStatus === 'SUSPENDED'
                              ? 'negative'
                              : 'info'
                        }
                      />
                    </div>
                    <div className="font-medium text-[var(--wt-text)] mt-0.5 truncate">{m.name}</div>
                    <div className="text-[10.5px] font-mono text-[var(--wt-muted)] mt-0.5">
                      {m.category} · v{m.version} · {m.riskClass}
                    </div>
                  </button>
                );
              })}
            </div>
          </Panel>

          {/* Model Card Inspector + Validation + Lifecycle Controls */}
          <div className="lg:col-span-2 space-y-4">
            {activeModel && (
              <>
                <Panel>
                  <SectionHeader
                    title={`Model Card 16-Bagian — ${activeModel.modelId}`}
                    meta={[`v${activeModel.version}`, `Owner: ${activeModel.owner}`, `Code: ${activeModel.codeRef}`]}
                    actions={
                      <button
                        type="button"
                        disabled={validating}
                        onClick={() => void handleValidate(activeModel.modelId)}
                        className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                      >
                        <Play className="w-3 h-3" />
                        <span>{validating ? 'Memvalidasi...' : 'Jalankan Validation Engine'}</span>
                      </button>
                    }
                  />
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs max-h-[460px] overflow-y-auto">
                    {CARD_SECTIONS.map((sec) => {
                      const val = activeModel.modelCardJson?.[sec.key];
                      const rendered = Array.isArray(val) ? val.join(' · ') : String(val ?? 'Belum diisi');
                      return (
                        <div key={sec.key} className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                          <div className="font-mono text-[10.5px] font-semibold text-[var(--wt-blue)]">{sec.label}</div>
                          <div className="text-[11px] text-[var(--wt-text)] leading-relaxed">{rendered}</div>
                        </div>
                      );
                    })}
                  </div>
                </Panel>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Panel>
                    <SectionHeader title="Transisi Lifecycle & Referensi Rollback" />
                    <form onSubmit={handleLifecycleChange} className="wt-panel-pad space-y-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label htmlFor="mr-status" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                            Status Lifecycle Baru
                          </label>
                          <select
                            id="mr-status"
                            value={nextStatus}
                            onChange={(e) => setNextStatus(e.target.value as ModelLifecycleStatus)}
                            className="wt-select w-full"
                          >
                            {LIFECYCLE_STATES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="mr-ver" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                            Versi Rilis
                          </label>
                          <input
                            id="mr-ver"
                            value={nextVersion}
                            onChange={(e) => setNextVersion(e.target.value)}
                            className="wt-input w-full font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="mr-note" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                          Catatan Audit Perubahan
                        </label>
                        <textarea
                          id="mr-note"
                          required
                          rows={2}
                          value={changeNote}
                          onChange={(e) => setChangeNote(e.target.value)}
                          className="wt-input !h-auto w-full py-1.5"
                        />
                      </div>
                      <button type="submit" disabled={savingLifecycle} className="wt-btn-secondary w-full !h-8">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{savingLifecycle ? 'Menyimpan...' : 'Perbarui Status Tata Kelola'}</span>
                      </button>
                    </form>
                  </Panel>

                  <Panel>
                    <SectionHeader title="Log Validasi & Riwayat Perubahan" />
                    <div className="p-3 space-y-2 text-[11px] max-h-56 overflow-y-auto">
                      {(activeModel.validationHistoryJson ?? []).slice(-3).map((v, i) => (
                        <div key={`vh-${i}`} className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] flex items-start gap-2">
                          <FileCheck2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="font-mono font-semibold">
                              Validasi: {String(v.status ?? (v.passed ? 'PASSED' : 'REVIEW'))}
                            </div>
                            <div className="text-[10px] text-[var(--wt-muted)]">{String(v.date ?? '')}</div>
                          </div>
                        </div>
                      ))}
                      {(activeModel.changeLogJson ?? []).slice(-4).map((c, i) => (
                        <div key={`cl-${i}`} className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] flex items-start gap-2">
                          <History className="w-3.5 h-3.5 text-[var(--wt-blue)] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="font-mono text-[10.5px]">
                              {c.fromLifecycle ? `${String(c.fromLifecycle)} → ${String(c.toLifecycle)}` : `v${String(c.version ?? '')}`}
                              {c.rollbackRef ? ` (Rollback Ref: ${String(c.rollbackRef)})` : ''}
                            </div>
                            <div className="text-[var(--wt-muted)]">{String(c.note ?? c.summary ?? '')}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Panel>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
