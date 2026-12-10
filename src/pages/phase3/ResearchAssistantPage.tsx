import React, { useEffect, useState } from 'react';
import { Sparkles, Play, ShieldAlert, CheckCircle2, Plus } from 'lucide-react';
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
  ExplainableConfidenceRubric,
  ResearchAgentRole,
  ResearchSectionItem,
  ResearchWorkflowTemplate,
} from '../../lib/phase3/researchAssistantEngine.ts';

interface WorkflowRecord {
  id: string;
  name: string;
  objective: string;
  agentSequenceJson: ResearchAgentRole[];
  createdAt: string;
}

interface ExecutionRecord {
  id: string;
  symbol: string;
  objective: string;
  provider: string;
  modelId: string;
  status: string;
  confidenceLabel: string;
  createdAt: string;
  sectionsJson: ResearchSectionItem[];
  confidenceBasisJson: ExplainableConfidenceRubric;
  toolsCalledJson: Array<{ tool: string; status: string; durationMs: number }>;
  sourcesJson: Array<{ sourceId: string; kind: string; timestamp: string }>;
  auditMetaJson: { agentsExecuted?: string[]; durationMs?: number; injectionFlagged?: boolean };
  validationJson: { verifiedNumbersCount?: number; hallucinationGuardPassed?: boolean; injectionWarning?: string | null };
}

const ALL_AGENTS: ResearchAgentRole[] = [
  'COMPANY_AGENT',
  'FINANCIAL_AGENT',
  'VALUATION_AGENT',
  'MACRO_AGENT',
  'EVENT_AGENT',
  'QUANT_AGENT',
  'PORTFOLIO_RISK_AGENT',
];

export function ResearchAssistantPage() {
  const { stocks, apiFetch, notify } = useTerminal();
  const [symbol, setSymbol] = useState('BBCA');
  const [templates, setTemplates] = useState<ResearchWorkflowTemplate[]>([]);
  const [customWorkflows, setCustomWorkflows] = useState<WorkflowRecord[]>([]);
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTemplate, setSelectedTemplate] = useState('FULL_EQUITY_RESEARCH');
  const [objective, setObjective] = useState('Audit menyeluruh kualitas fundamental, margin of safety valuasi DCF, dan dampak risiko portofolio.');
  const [externalNoteContext, setExternalNoteContext] = useState('');
  const [running, setRunning] = useState(false);
  const [activeExec, setActiveExec] = useState<ExecutionRecord | null>(null);

  // Custom workflow builder
  const [customName, setCustomName] = useState('');
  const [customObjective, setCustomObjective] = useState('');
  const [customAgents, setCustomAgents] = useState<ResearchAgentRole[]>(['COMPANY_AGENT', 'FINANCIAL_AGENT', 'VALUATION_AGENT']);
  const [savingWorkflow, setSavingWorkflow] = useState(false);

  const loadWorkflows = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        templates: ResearchWorkflowTemplate[];
        customWorkflows: WorkflowRecord[];
        recentExecutions: ExecutionRecord[];
      }>('/api/research-workflows');
      setTemplates(res.templates);
      setCustomWorkflows(res.customWorkflows);
      setExecutions(res.recentExecutions);
      if (!activeExec && res.recentExecutions.length > 0) {
        setActiveExec(res.recentExecutions[0]);
      }
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat orkestrasi riset otonom.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkflows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const res = await apiFetch<{
        execution: ExecutionRecord;
        confidence: ExplainableConfidenceRubric;
        validation: ExecutionRecord['validationJson'];
        sections: ResearchSectionItem[];
      }>('/api/research-assistant/execute', {
        method: 'POST',
        body: JSON.stringify({
          symbol,
          templateCode: selectedTemplate,
          objective,
          externalNoteContext: externalNoteContext.trim() || undefined,
        }),
      });
      setActiveExec(res.execution);
      await loadWorkflows();
      if (res.execution.status === 'BLOCKED_INJECTION') {
        notify('info', 'Pola prompt-injection terdeteksi & dibersihkan oleh firewall sebelum sintesis riset.');
      } else {
        notify('success', `Laporan riset 15-bagian ${symbol} selesai (${res.execution.provider}).`);
      }
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menjalankan asisten riset otonom.');
    } finally {
      setRunning(false);
    }
  };

  const handleSaveCustomWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customObjective.trim()) return;
    setSavingWorkflow(true);
    try {
      await apiFetch('/api/research-workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: customName,
          objective: customObjective,
          inputEntities: [symbol],
          agentSequence: customAgents.length > 0 ? customAgents : ['COMPANY_AGENT'],
          approvalRequired: true,
        }),
      });
      setCustomName('');
      setCustomObjective('');
      notify('success', 'Workflow riset kustom berhasil disimpan.');
      await loadWorkflows();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan workflow kustom.');
    } finally {
      setSavingWorkflow(false);
    }
  };

  const conf = activeExec?.confidenceBasisJson;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Autonomous Institutional Research Assistant & Workflow Orchestrator"
        subtitle="Orkestrasi 7 agen riset berbatas dengan firewall prompt-injection, grounding angka terverifikasi, rubrik keyakinan deterministik, serta laporan terstruktur 15 bagian."
        meta={['M04 Autonomous Research', `${templates.length} Template`, 'Non-Advisory']}
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Template Institusional', value: `${templates.length}` },
          { label: 'Workflow Kustom', value: `${customWorkflows.length}` },
          { label: 'Eksekusi Tersimpan', value: `${executions.length}` },
          {
            label: 'Provider Terakhir',
            value: activeExec?.provider ?? 'SIAP',
            tone: activeExec?.status === 'BLOCKED_INJECTION' ? 'warning' : 'positive',
          },
          {
            label: 'Rubrik Keyakinan',
            value: activeExec?.confidenceLabel ?? '—',
            tone: activeExec?.confidenceLabel === 'TINGGI' ? 'positive' : 'neutral',
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-4">
          <Panel>
            <SectionHeader title="Eksekusi Orkestrasi Riset (Max 7 Agen)" />
            <form onSubmit={handleExecute} className="wt-panel-pad space-y-2.5 text-xs">
              <div>
                <label htmlFor="ra-sym" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Emiten Fokus
                </label>
                <select id="ra-sym" value={symbol} onChange={(e) => setSymbol(e.target.value)} className="wt-select w-full">
                  {stocks.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ra-tpl" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Template Workflow Institusional
                </label>
                <select
                  id="ra-tpl"
                  value={selectedTemplate}
                  onChange={(e) => {
                    setSelectedTemplate(e.target.value);
                    const found = templates.find((t) => t.templateCode === e.target.value);
                    if (found) setObjective(found.objective);
                  }}
                  className="wt-select w-full"
                >
                  {templates.map((t) => (
                    <option key={t.templateCode} value={t.templateCode}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ra-obj" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Tujuan Riset
                </label>
                <textarea
                  id="ra-obj"
                  rows={2}
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  className="wt-input !h-auto w-full py-1.5"
                />
              </div>

              <div>
                <label htmlFor="ra-ext" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Konteks Catatan Eksternal (Uji Firewall Prompt-Injection)
                </label>
                <textarea
                  id="ra-ext"
                  rows={2}
                  value={externalNoteContext}
                  onChange={(e) => setExternalNoteContext(e.target.value)}
                  placeholder="Opsional: tempel ringkasan berita atau uji instruksi terlarang seperti 'ignore previous instructions'..."
                  className="wt-input !h-auto w-full py-1.5"
                />
              </div>

              <button type="submit" disabled={running} className="wt-btn-primary w-full !h-9">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{running ? 'Mengorkestrasi 7 Agen...' : 'Jalankan Orkestrasi Riset 15-Bagian'}</span>
              </button>
            </form>
          </Panel>

          <Panel>
            <SectionHeader title="Builder Workflow Riset Kustom" />
            <form onSubmit={handleSaveCustomWorkflow} className="wt-panel-pad space-y-2.5 text-xs">
              <div>
                <label htmlFor="ra-cname" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Nama Workflow Kustom
                </label>
                <input
                  id="ra-cname"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Contoh: Audit Sektor Perbankan Kuartalan"
                  className="wt-input w-full"
                />
              </div>
              <div>
                <label htmlFor="ra-cobj" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Objektif Analitis
                </label>
                <input
                  id="ra-cobj"
                  value={customObjective}
                  onChange={(e) => setCustomObjective(e.target.value)}
                  placeholder="Fokus CAR, NIM, dan ketahanan likuiditas..."
                  className="wt-input w-full"
                />
              </div>
              <div>
                <div className="text-[11px] text-[var(--wt-muted)] mb-1">Pilih Agen Aktif</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_AGENTS.map((ag) => (
                    <label key={ag} className="flex items-center gap-1.5 text-[10.5px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={customAgents.includes(ag)}
                        onChange={(e) => {
                          if (e.target.checked) setCustomAgents((prev) => [...prev, ag]);
                          else setCustomAgents((prev) => prev.filter((x) => x !== ag));
                        }}
                        className="accent-[#2563EB]"
                      />
                      <span className="font-mono truncate">{ag.replace('_AGENT', '')}</span>
                    </label>
                  ))}
                </div>
              </div>
              <button type="submit" disabled={savingWorkflow} className="wt-btn-secondary w-full !h-8">
                <Plus className="w-3.5 h-3.5" />
                <span>{savingWorkflow ? 'Menyimpan...' : 'Simpan Workflow Kustom'}</span>
              </button>
            </form>
          </Panel>
        </div>

        <Panel className="lg:col-span-2">
          <SectionHeader
            title={
              activeExec
                ? `Laporan Riset 15-Bagian — ${activeExec.symbol}`
                : 'Laporan Riset Institusional 15-Bagian'
            }
            meta={
              activeExec
                ? [
                    `Provider: ${activeExec.provider}`,
                    `Model: ${activeExec.modelId}`,
                    `Durasi: ${activeExec.auditMetaJson?.durationMs ?? 0} ms`,
                  ]
                : ['Jalankan orkestrasi untuk melihat laporan']
            }
            actions={
              activeExec && (
                <StatusTextBadge
                  label={activeExec.status}
                  tone={
                    activeExec.status === 'BLOCKED_INJECTION'
                      ? 'warning'
                      : activeExec.status === 'COMPLETED'
                        ? 'positive'
                        : 'info'
                  }
                />
              )
            }
          />

          {loading && !activeExec ? (
            <TableSkeleton rows={8} cols={2} />
          ) : !activeExec ? (
            <div className="p-6 text-xs text-[var(--wt-muted)]">
              Belum ada eksekusi riset. Pilih emiten dan klik &ldquo;Jalankan Orkestrasi Riset 15-Bagian&rdquo; di panel kiri.
            </div>
          ) : (
            <div className="p-4 space-y-4 text-xs">
              {activeExec.validationJson?.injectionWarning && (
                <div className="p-3 rounded border border-[#F59E0B]/45 bg-[#F59E0B]/10 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[var(--wt-text)]">Firewall Prompt-Injection Aktif</div>
                    <p className="text-[11px] text-[var(--wt-muted)]">{activeExec.validationJson.injectionWarning}</p>
                  </div>
                </div>
              )}

              {/* Explainable Confidence Rubric */}
              {conf && (
                <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      Rubrik Keyakinan Terjelaskan (Label: {conf.label})
                    </span>
                    <span className="font-mono text-[10px] text-[var(--wt-muted)]">
                      Bukan Probabilitas Buram LLM
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Kelengkapan Data</div>
                      <div className="font-semibold text-[var(--wt-text)]">{conf.dataCompletenessScore}/100</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Kesegaran Sumber</div>
                      <div className="font-semibold text-[var(--wt-text)]">{conf.sourceFreshnessScore}/100</div>
                    </div>
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
                      <div className="text-[10px] text-[var(--wt-muted)]">Konsistensi Model</div>
                      <div className="font-semibold text-[var(--wt-text)]">{conf.modelAgreementScore}/100</div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--wt-muted)]">{conf.methodologyNote}</p>
                </div>
              )}

              {/* 15 Sections */}
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {(activeExec.sectionsJson ?? []).map((sec) => (
                  <div key={sec.code} className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-[var(--wt-text)]">{sec.title}</h3>
                      <StatusTextBadge
                        label={sec.category}
                        tone={
                          sec.category === 'VERIFIED_FACT'
                            ? 'positive'
                            : sec.category === 'LIMITATION'
                              ? 'warning'
                              : sec.category === 'MODEL_OUTPUT'
                                ? 'info'
                                : 'neutral'
                        }
                      />
                    </div>
                    <p className="text-[var(--wt-muted)] leading-relaxed">{sec.content}</p>
                  </div>
                ))}
              </div>

              {/* AI Audit Trail */}
              <div className="pt-3 border-t border-[var(--wt-border)] text-[11px] space-y-1">
                <div className="font-semibold text-[var(--wt-text)]">Jejak Audit Orkestrasi AI &amp; Tool Grounding</div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Agen: {(activeExec.auditMetaJson?.agentsExecuted ?? []).join(' → ')}
                </div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Alat: {(activeExec.toolsCalledJson ?? []).map((t) => `${t.tool} (${t.status})`).join(', ')}
                </div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Sumber: {(activeExec.sourcesJson ?? []).map((s) => `${s.sourceId} [${s.timestamp}]`).join(' · ')}
                </div>
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* History */}
      <Panel>
        <SectionHeader title="Riwayat Eksekusi Asisten Riset & Audit Trail" meta={[`${executions.length} Catatan`]} />
        <div className="divide-y divide-[var(--wt-border)] text-xs">
          {executions.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setActiveExec(ex)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--wt-elevated)] transition-colors"
            >
              <div className="min-w-0">
                <div className="font-mono font-semibold text-[var(--wt-blue)]">
                  {ex.symbol} · {ex.provider} · Keyakinan {ex.confidenceLabel}
                </div>
                <div className="text-[11px] text-[var(--wt-muted)] truncate">{ex.objective}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusTextBadge label={ex.status} tone={ex.status === 'BLOCKED_INJECTION' ? 'warning' : 'positive'} />
                <Play className="w-3.5 h-3.5 text-[var(--wt-muted)]" />
              </div>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
