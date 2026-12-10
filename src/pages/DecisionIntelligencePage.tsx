import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  GitFork,
  Scale,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Download,
  Lock,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  Panel,
  SectionHeader,
  PageHeader,
  MetricStrip,
  SegmentedControl,
  EChartBox,
  StatusTextBadge,
  TableSkeleton,
} from '../components/ui/TerminalPrimitives.tsx';
import { exportToCSV } from '../lib/exporters.ts';
import { formatCompactIDR } from '../lib/finance.ts';
import type {
  FinancialKnowledgeGraphResult,
  CommitteeRoleView,
  DecisionAttributionResult,
} from '../lib/sharedContracts.ts';
import {
  DEFAULT_SCORECARD_WEIGHTS,
  computeWeightedDecisionScorecard,
  type DecisionAlternative,
  type DecisionLifecycleStatus,
  type DecisionQualityScorecardConfig,
  type FiveDimensionAttribution,
  type ImmutableDecisionSnapshot,
  type StructuredEvidenceFramework,
} from '../lib/phase3/decisionAttributionEngine.ts';

interface DecisionsPayload {
  focusSymbol: string;
  committeeMatrix: CommitteeRoleView[];
  decisions: DecisionAttributionResult[];
}

interface WatchlistAlertItem {
  alertId: string;
  category: string;
  severity: string;
  trigger: string;
  entity: string;
  timestamp: string;
  source: string;
  evidence: string;
  confidence: string;
  recommendedInvestigation: string;
  resolutionStatus: string;
}

interface DecisionLedgerV3Row {
  id: string;
  symbol: string;
  decisionType: string;
  alternativeChosen: DecisionAlternative;
  status: DecisionLifecycleStatus;
  horizon: string;
  targetPriceNum: number | null;
  expectedReturnPctNum: number;
  expectedDownsidePctNum: number;
  confidenceLevel: string;
  confidencePct: number;
  thesisStatement: string;
  decidedAt: string;
  initialSnapshotJson: ImmutableDecisionSnapshot;
  evidenceFrameworkJson: StructuredEvidenceFramework;
  fiveDimensionAttribution: FiveDimensionAttribution;
  scorecardJson: {
    weightedCompositeScore: number;
    dimensions: Array<{ key: string; label: string; score: number; weightPct: number; weightedContribution: number }>;
  };
  outcomeJson: { realizedReturnPct?: number; benchmarkReturnPct?: number };
  revisions: Array<{ id: string; revisionType: string; fromStatus: string | null; toStatus: string; note: string; createdAt: string }>;
}

interface AttributionV3Payload {
  focusSymbol: string;
  unifiedOverview: {
    marketRegime: string;
    portfolioTotalValueIdr: number;
    portfolioCashIdr: number;
    holdingsCount: number;
    activeDecisionsCount: number;
    openWatchlistItems: number;
  };
  watchlist: WatchlistAlertItem[];
  decisions: DecisionLedgerV3Row[];
  defaultScorecardWeights: DecisionQualityScorecardConfig;
}

const NODE_COLORS: Record<string, string> = {
  PORTFOLIO: '#0070F2',
  COMPANY: '#1FD195',
  SECTOR: '#22D3EE',
  CONTROLLER: '#E5A93B',
  THESIS: '#A855F7',
  MACRO_FACTOR: '#F05A66',
};

const DECISION_ALTERNATIVES: Array<{ value: DecisionAlternative; label: string }> = [
  { value: 'PROCEED', label: 'PROCEED (Lanjutkan Rencana)' },
  { value: 'CONDUCT_MORE_RESEARCH', label: 'CONDUCT_MORE_RESEARCH (Riset Tambahan)' },
  { value: 'WAIT_FOR_CATALYST', label: 'WAIT_FOR_CATALYST (Tunggu Katalis)' },
  { value: 'REASSESS_VALUATION', label: 'REASSESS_VALUATION (Uji Ulang Valuasi)' },
  { value: 'REDUCE_EXPOSURE', label: 'REDUCE_EXPOSURE (Kurangi Eksposur)' },
  { value: 'INCREASE_MONITORING', label: 'INCREASE_MONITORING (Tingkatkan Pantauan)' },
  { value: 'REJECT', label: 'REJECT (Tolak Ide)' },
  { value: 'PLACE_UNDER_REVIEW', label: 'PLACE_UNDER_REVIEW (Tinjau Ulang)' },
];

const LIFECYCLE_STATUSES: DecisionLifecycleStatus[] = [
  'DRAFT',
  'UNDER_RESEARCH',
  'READY_FOR_REVIEW',
  'APPROVED',
  'REJECTED',
  'ACTIVE',
  'UNDER_REVIEW',
  'INVALIDATED',
  'CLOSED',
  'ARCHIVED',
];

export function DecisionIntelligencePage() {
  const { stocks, apiFetch, notify } = useTerminal();
  const [activeTab, setActiveTab] = useState<'workspace' | 'ledger' | 'committee' | 'graph'>('workspace');
  const [focusSymbol, setFocusSymbol] = useState('BBCA');

  const [v3Data, setV3Data] = useState<AttributionV3Payload | null>(null);
  const [v3Loading, setV3Loading] = useState(true);

  const [graphData, setGraphData] = useState<FinancialKnowledgeGraphResult | null>(null);
  const [graphLoading, setGraphLoading] = useState(true);

  const [decisionsData, setDecisionsData] = useState<DecisionsPayload | null>(null);
  const [decisionsLoading, setDecisionsLoading] = useState(true);

  // M01 8-Step Decision Workspace Form State
  const [v3DecisionType, setV3DecisionType] = useState<'BUY' | 'SELL' | 'HOLD' | 'TRIM' | 'REBALANCE' | 'WATCH'>('BUY');
  const [v3Alternative, setV3Alternative] = useState<DecisionAlternative>('PROCEED');
  const [v3Status, setV3Status] = useState<'DRAFT' | 'UNDER_RESEARCH' | 'READY_FOR_REVIEW' | 'APPROVED' | 'REJECTED' | 'ACTIVE'>('READY_FOR_REVIEW');
  const [v3Horizon, setV3Horizon] = useState<'1W' | '1M' | '3M' | '6M' | '12M'>('6M');
  const [v3TargetPrice, setV3TargetPrice] = useState('11200');
  const [v3ExpectedReturnPct, setV3ExpectedReturnPct] = useState('18');
  const [v3ThesisStatement, setV3ThesisStatement] = useState(
    'Pertumbuhan CASA dan efisiensi beban provisi menopang ROE di atas rata-rata sektor perbankan.'
  );
  const [efWhatHappened, setEfWhatHappened] = useState('Laba bersih kuartalan tumbuh positif dengan kualitas CFO/NI > 1.0x.');
  const [efWhyItHappened, setEfWhyItHappened] = useState('Pertumbuhan kredit selektif & biaya dana murah stabil.');
  const [efSoWhat, setEfSoWhat] = useState('Nilai intrinsik 3-statement berada di atas harga pasar saat ini.');
  const [efAlternativeExp, setEfAlternativeExp] = useState('Kenaikan suku bunga acuan dapat menekan margin bunga bersih sementara.');
  const [efRisk, setEfRisk] = useState('Koreksi IHSG atau arus keluar dana asing memicu kompresi valuasi.');
  const [efEvidence, setEfEvidence] = useState('Laporan Keuangan FY teraudit + CAPM WACC + Earnings Quality Beneish.');
  const [efConfidenceExp, setEfConfidenceExp] = useState('Data historis lengkap namun tetap sensitif terhadap asumsi BI-Rate.');
  const [efNextStep, setEfNextStep] = useState('Tinjau posisi kuartalan dan patuhi batas konsentrasi 25% IPS.');
  const [submittingV3, setSubmittingV3] = useState(false);

  // M05 Configurable 7-Dim Scorecard Weights
  const [weights, setWeights] = useState<DecisionQualityScorecardConfig>(DEFAULT_SCORECARD_WEIGHTS);
  const [selectedLedgerId, setSelectedLedgerId] = useState<string>('');
  const [transitionTo, setTransitionTo] = useState<DecisionLifecycleStatus>('ACTIVE');
  const [realizedInput, setRealizedInput] = useState('');
  const [revisionNote, setRevisionNote] = useState('Tinjauan berkala Komite Investasi & pembaruan realisasi kinerja.');
  const [updatingLedger, setUpdatingLedger] = useState(false);

  // Legacy Committee Form
  const [action, setAction] = useState<'BUY' | 'HOLD' | 'TRIM' | 'SELL' | 'WATCH'>('BUY');
  const [conviction, setConviction] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
  const [horizon, setHorizon] = useState('1-3 Tahun');
  const [targetPrice, setTargetPrice] = useState('11200');
  const [processScore, setProcessScore] = useState('82');
  const [expectedReturnPct, setExpectedReturnPct] = useState('16');
  const [realizedReturnPct, setRealizedReturnPct] = useState('');
  const [rationale, setRationale] = useState('Kualitas laba terkonfirmasi CFO/NI >= 1.0x dengan valuasi relatif wajar di sektor.');
  const [riskFactors, setRiskFactors] = useState('Kenaikan suku bunga acuan & pelemahan daya beli atau arus keluar modal asing.');
  const [submitting, setSubmitting] = useState(false);

  const loadV3Data = async (sym = focusSymbol) => {
    setV3Loading(true);
    try {
      const res = await apiFetch<AttributionV3Payload>(
        `/api/decision-attribution?symbol=${encodeURIComponent(sym)}`
      );
      setV3Data(res);
      if (res.decisions.length > 0 && !selectedLedgerId) {
        setSelectedLedgerId(res.decisions[0].id);
      }
    } catch {
      setV3Data(null);
    } finally {
      setV3Loading(false);
    }
  };

  const loadGraph = async () => {
    setGraphLoading(true);
    try {
      const g = await apiFetch<FinancialKnowledgeGraphResult>('/api/v1/intelligence/knowledge-graph');
      setGraphData(g);
    } catch {
      try {
        const g = await fetchJson<FinancialKnowledgeGraphResult>('/api/v1/intelligence/knowledge-graph');
        setGraphData(g);
      } catch {
        setGraphData(null);
      }
    } finally {
      setGraphLoading(false);
    }
  };

  const loadDecisions = async (sym = focusSymbol) => {
    setDecisionsLoading(true);
    try {
      const d = await apiFetch<DecisionsPayload>(
        `/api/v1/intelligence/decisions?symbol=${encodeURIComponent(sym)}`
      );
      setDecisionsData(d);
    } catch {
      try {
        const d = await fetchJson<DecisionsPayload>(
          `/api/v1/intelligence/decisions?symbol=${encodeURIComponent(sym)}`
        );
        setDecisionsData(d);
      } catch {
        setDecisionsData(null);
      }
    } finally {
      setDecisionsLoading(false);
    }
  };

  useEffect(() => {
    void loadGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadDecisions(focusSymbol);
    void loadV3Data(focusSymbol);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSymbol]);

  const handleSubmitV3Decision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingV3(true);
    try {
      await apiFetch('/api/decision-attribution', {
        method: 'POST',
        body: JSON.stringify({
          symbol: focusSymbol,
          decisionType: v3DecisionType,
          alternativeChosen: v3Alternative,
          status: v3Status,
          horizon: v3Horizon,
          targetPrice: Number(v3TargetPrice) || 1000,
          expectedReturnPct: Number(v3ExpectedReturnPct) || 15,
          thesisStatement: v3ThesisStatement,
          evidenceFramework: {
            whatHappened: efWhatHappened,
            whyItHappened: efWhyItHappened,
            soWhat: efSoWhat,
            alternativeExplanation: efAlternativeExp,
            risk: efRisk,
            evidence: efEvidence,
            confidenceExplanation: efConfidenceExp,
            nextStep: efNextStep,
            userAssumptions: [`Ekspektasi return ${v3ExpectedReturnPct}% dalam ${v3Horizon}`],
          },
          scorecardWeights: weights,
        }),
      });
      notify('success', `Keputusan terstruktur ${v3DecisionType} (${v3Alternative}) untuk ${focusSymbol} dikunci di Decision Ledger.`);
      await Promise.all([loadV3Data(focusSymbol), loadGraph()]);
      setActiveTab('ledger');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal merekam keputusan ke Decision Ledger.');
    } finally {
      setSubmittingV3(false);
    }
  };

  const handlePatchLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLedger) return;
    setUpdatingLedger(true);
    try {
      await apiFetch(`/api/decision-attribution/${selectedLedger.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          toStatus: transitionTo,
          realizedReturnPct: realizedInput.trim() !== '' ? Number(realizedInput) : undefined,
          note: revisionNote,
          scorecardWeights: weights,
        }),
      });
      notify('success', `Status keputusan ${selectedLedger.symbol} diperbarui ke ${transitionTo} (snapshot awal tetap immutable).`);
      await loadV3Data(focusSymbol);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui lifecycle keputusan.');
    } finally {
      setUpdatingLedger(false);
    }
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/intelligence/decisions', {
        method: 'POST',
        body: JSON.stringify({
          symbol: focusSymbol,
          action,
          conviction,
          horizon,
          targetPrice: Number(targetPrice) || 1000,
          processScore: Number(processScore) || 75,
          expectedReturnPct: Number(expectedReturnPct) || 15,
          realizedReturnPct: realizedReturnPct.trim() === '' ? null : Number(realizedReturnPct),
          rationale,
          riskFactors,
        }),
      });
      notify('success', `Keputusan Komite Investasi ${action} ${focusSymbol} dicatat & disebarkan ke Domain Event Bus.`);
      await Promise.all([loadDecisions(focusSymbol), loadGraph()]);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal mencatat keputusan komite investasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedLedger = useMemo(() => {
    const list = v3Data?.decisions ?? [];
    return list.find((d) => d.id === selectedLedgerId) ?? list[0] ?? null;
  }, [v3Data, selectedLedgerId]);

  const liveScorecard = useMemo(() => {
    if (!selectedLedger) return null;
    return computeWeightedDecisionScorecard({
      evidenceFramework: selectedLedger.evidenceFrameworkJson,
      snapshot: selectedLedger.initialSnapshotJson,
      realizedReturnPct: selectedLedger.outcomeJson?.realizedReturnPct ?? null,
      expectedReturnPct: selectedLedger.expectedReturnPctNum,
      alternativeChosen: selectedLedger.alternativeChosen,
      weights,
    });
  }, [selectedLedger, weights]);

  const graphOption = useMemo(() => {
    if (!graphData || graphData.nodes.length === 0) return {};
    const kinds = ['PORTFOLIO', 'COMPANY', 'SECTOR', 'CONTROLLER', 'THESIS', 'MACRO_FACTOR'];
    return {
      tooltip: {
        trigger: 'item',
        formatter: (params: { dataType?: string; data?: { label?: string; kind?: string; relation?: string; name?: string } }) => {
          if (params.dataType === 'edge' && params.data) {
            return `${params.data.relation ?? 'RELASI'} · ${params.data.label ?? ''}`;
          }
          if (params.data) {
            return `<strong>${params.data.name ?? ''}</strong><br/>Tipe: ${params.data.kind ?? ''}`;
          }
          return '';
        },
      },
      legend: {
        data: kinds,
        bottom: 0,
        textStyle: { fontSize: 10 },
      },
      series: [
        {
          type: 'graph',
          layout: 'force',
          roam: true,
          draggable: true,
          categories: kinds.map((k) => ({ name: k, itemStyle: { color: NODE_COLORS[k] } })),
          force: { repulsion: 220, edgeLength: [60, 130], gravity: 0.08 },
          label: { show: true, position: 'right', fontSize: 10 },
          edgeSymbol: ['none', 'arrow'],
          edgeSymbolSize: [4, 7],
          data: graphData.nodes.map((n) => ({
            id: n.id,
            name: n.label,
            kind: n.kind,
            category: kinds.indexOf(n.kind),
            symbolSize: n.weight,
            itemStyle: { color: NODE_COLORS[n.kind] ?? '#64748B' },
          })),
          links: graphData.edges.map((e) => ({
            source: e.source,
            target: e.target,
            relation: e.relation,
            label: e.label,
            lineStyle: { opacity: 0.55, width: Math.max(1, Math.min(4, e.weightPct / 10)), curveness: 0.1 },
          })),
        },
      ],
    };
  }, [graphData]);

  const exportDecisionsCsv = () => {
    if (!decisionsData || decisionsData.decisions.length === 0) return;
    exportToCSV(
      'WealthRio_Decision_Attribution',
      ['Tanggal', 'Kode', 'Aksi', 'Keyakinan', 'SkorProses', 'ExpectedPct', 'RealizedPct', 'AlphaVsIHSG', 'Kuadran', 'Pembelajaran'],
      decisionsData.decisions.map((d) => [
        d.decisionDate,
        d.symbol,
        d.action,
        d.conviction,
        d.processScore,
        d.expectedReturnPct,
        d.realizedReturnPct ?? '',
        d.alphaVsBenchmarkPct ?? '',
        d.quadrantLabel,
        d.learningTakeaway,
      ])
    );
    notify('success', 'CSV Decision Attribution berhasil diunduh.');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Institutional Decision Intelligence, Attribution Ledger & Knowledge Hub"
        subtitle="Workspace terpadu 5 domain (M01), 8-Step Evidence Framework, Immutable Decision Ledger 10-Status & Scorecard 7-Dimensi (M05), Komite 12-Peran, serta Peta Contagion."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="dh-sym" className="sr-only">
              Pilih emiten fokus komite
            </label>
            <select
              id="dh-sym"
              aria-label="Pilih emiten fokus komite investasi"
              value={focusSymbol}
              onChange={(e) => setFocusSymbol(e.target.value)}
              className="wt-select"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
            <SegmentedControl
              value={activeTab}
              onChange={setActiveTab}
              ariaLabel="Mode Decision Intelligence Hub"
              options={[
                { value: 'workspace', label: 'M01 Workspace & Watchlist' },
                { value: 'ledger', label: 'M05 Decision Ledger' },
                { value: 'committee', label: 'Komite 12-Peran' },
                { value: 'graph', label: 'Graf Contagion' },
              ]}
            />
          </div>
        }
      />

      {activeTab === 'workspace' && (
        <div className="space-y-4" data-testid="m01-decision-workspace-tab">
          {v3Loading && !v3Data ? (
            <TableSkeleton rows={6} cols={4} />
          ) : v3Data ? (
            <>
              <MetricStrip
                columns={5}
                items={[
                  { label: 'Rezim Makro Saat Ini', value: v3Data.unifiedOverview.marketRegime },
                  { label: 'Ekuitas Portofolio', value: formatCompactIDR(v3Data.unifiedOverview.portfolioTotalValueIdr) },
                  { label: 'Posisi Aktif', value: `${v3Data.unifiedOverview.holdingsCount} Emiten` },
                  { label: 'Keputusan Aktif', value: `${v3Data.unifiedOverview.activeDecisionsCount}`, tone: 'positive' },
                  {
                    label: 'Alert Decision Watchlist',
                    value: `${v3Data.unifiedOverview.openWatchlistItems}`,
                    tone: v3Data.unifiedOverview.openWatchlistItems > 0 ? 'warning' : 'positive',
                  },
                ]}
              />

              {/* Decision Watchlist */}
              <Panel>
                <SectionHeader
                  title="Decision Watchlist Terpadu (Market, Portfolio, Company, Model Alerts)"
                  meta={[`${v3Data.watchlist.length} Pemicu Memerlukan Tinjauan`]}
                  actions={
                    <Link to="/risk-surveillance" className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                      <span>Risk Surveillance</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  }
                />
                <div tabIndex={0} aria-label="Tabel decision watchlist" className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="wt-table-head">
                        <th className="text-left px-3 py-2">Kategori / Entitas</th>
                        <th className="text-left px-3 py-2">Pemicu &amp; Bukti</th>
                        <th className="text-left px-3 py-2">Keyakinan</th>
                        <th className="text-left px-3 py-2">Tindakan Disarankan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v3Data.watchlist.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-5 text-center text-[var(--wt-muted)]">
                            <CheckCircle2 className="w-4 h-4 inline mr-1.5 text-[#16A34A]" />
                            Tidak ada alert watchlist kritis. Seluruh posisi &amp; model dalam batas toleransi.
                          </td>
                        </tr>
                      ) : (
                        v3Data.watchlist.map((w) => (
                          <tr key={w.alertId} className="wt-table-row">
                            <td className="px-3 py-2.5 font-mono">
                              <div className="font-semibold text-[var(--wt-blue)]">{w.category}</div>
                              <div>{w.entity}</div>
                            </td>
                            <td className="px-3 py-2.5 max-w-md">
                              <div className="font-semibold">{w.trigger}</div>
                              <div className="text-[11px] text-[var(--wt-muted)]">{w.evidence}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <StatusTextBadge label={`${w.severity} · ${w.confidence}`} tone={w.severity === 'CRITICAL' || w.severity === 'HIGH' ? 'negative' : 'warning'} />
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-[var(--wt-text)]">{w.recommendedInvestigation}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Panel>

              {/* 8-Part Decision Workspace Form */}
              <Panel>
                <SectionHeader
                  title={`Workspace Keputusan Investasi 8-Langkah & 8 Alternatif — ${focusSymbol}`}
                  meta={['Epistemic Separation', 'Snapshot Awal Terkunci (Immutable)']}
                />
                <form onSubmit={handleSubmitV3Decision} className="wt-panel-pad space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    <div>
                      <label htmlFor="v3-dtype" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                        Arah Keputusan
                      </label>
                      <select
                        id="v3-dtype"
                        value={v3DecisionType}
                        onChange={(e) => setV3DecisionType(e.target.value as typeof v3DecisionType)}
                        className="wt-select w-full"
                      >
                        {['BUY', 'HOLD', 'TRIM', 'SELL', 'REBALANCE', 'WATCH'].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="v3-alt" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                        Alternatif Keputusan (8 Opsi)
                      </label>
                      <select
                        id="v3-alt"
                        value={v3Alternative}
                        onChange={(e) => setV3Alternative(e.target.value as DecisionAlternative)}
                        className="wt-select w-full"
                      >
                        {DECISION_ALTERNATIVES.map((a) => (
                          <option key={a.value} value={a.value}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="v3-status" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                        Status Awal Lifecycle
                      </label>
                      <select
                        id="v3-status"
                        value={v3Status}
                        onChange={(e) => setV3Status(e.target.value as typeof v3Status)}
                        className="wt-select w-full"
                      >
                        {['DRAFT', 'UNDER_RESEARCH', 'READY_FOR_REVIEW', 'APPROVED', 'ACTIVE', 'REJECTED'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="v3-target" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                        Target Harga (IDR)
                      </label>
                      <input
                        id="v3-target"
                        type="number"
                        value={v3TargetPrice}
                        onChange={(e) => setV3TargetPrice(e.target.value)}
                        className="wt-input w-full font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="v3-ret" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                        Expected Return (%) / Horizon
                      </label>
                      <div className="flex gap-1">
                        <input
                          id="v3-ret"
                          type="number"
                          value={v3ExpectedReturnPct}
                          onChange={(e) => setV3ExpectedReturnPct(e.target.value)}
                          className="wt-input flex-1 font-mono"
                        />
                        <select
                          aria-label="Horizon evaluasi keputusan"
                          value={v3Horizon}
                          onChange={(e) => setV3Horizon(e.target.value as typeof v3Horizon)}
                          className="wt-select w-20"
                        >
                          {['1W', '1M', '3M', '6M', '12M'].map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="v3-thesis" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                      Pernyataan Tesis Inti
                    </label>
                    <input
                      id="v3-thesis"
                      required
                      value={v3ThesisStatement}
                      onChange={(e) => setV3ThesisStatement(e.target.value)}
                      className="wt-input w-full"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {[
                      { id: 'ef-1', label: '1. What Happened (Fakta Terjadi)', val: efWhatHappened, set: setEfWhatHappened },
                      { id: 'ef-2', label: '2. Why It Happened (Penyebab)', val: efWhyItHappened, set: setEfWhyItHappened },
                      { id: 'ef-3', label: '3. So What (Implikasi)', val: efSoWhat, set: setEfSoWhat },
                      { id: 'ef-4', label: '4. Alternative Explanation', val: efAlternativeExp, set: setEfAlternativeExp },
                      { id: 'ef-5', label: '5. Risk & Invalidasi Tesis', val: efRisk, set: setEfRisk },
                      { id: 'ef-6', label: '6. Evidence & Sumber Terverifikasi', val: efEvidence, set: setEfEvidence },
                      { id: 'ef-7', label: '7. Confidence Explanation', val: efConfidenceExp, set: setEfConfidenceExp },
                      { id: 'ef-8', label: '8. Next Step (Langkah Tindak Lanjut)', val: efNextStep, set: setEfNextStep },
                    ].map((f) => (
                      <div key={f.id}>
                        <label htmlFor={f.id} className="block text-[10.5px] font-medium text-[var(--wt-muted)] mb-1">
                          {f.label}
                        </label>
                        <textarea
                          id={f.id}
                          required
                          rows={2}
                          value={f.val}
                          onChange={(e) => f.set(e.target.value)}
                          className="wt-input !h-auto w-full py-1.5 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>

                  <button type="submit" disabled={submittingV3} className="wt-btn-primary !h-9">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{submittingV3 ? 'Mengunci Snapshot & Menyimpan...' : 'Rekam Keputusan & Kunci Immutable Snapshot'}</span>
                  </button>
                </form>
              </Panel>
            </>
          ) : null}
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="space-y-4" data-testid="m05-decision-ledger-tab">
          {v3Loading && !v3Data ? (
            <TableSkeleton rows={6} cols={4} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Ledger List */}
              <Panel>
                <SectionHeader title="Decision Ledger (Immutable Snapshots)" meta={[`${v3Data?.decisions.length ?? 0} Keputusan`]} />
                <div className="divide-y divide-[var(--wt-border)] max-h-[620px] overflow-y-auto text-xs">
                  {(v3Data?.decisions ?? []).length === 0 ? (
                    <div className="p-4 text-[var(--wt-muted)]">
                      Belum ada keputusan di Decision Ledger Phase 3. Buat keputusan pertama pada tab &ldquo;M01 Workspace &amp; Watchlist&rdquo;.
                    </div>
                  ) : (
                    (v3Data?.decisions ?? []).map((d) => {
                      const active = selectedLedger?.id === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setSelectedLedgerId(d.id);
                            setTransitionTo(d.status);
                          }}
                          className={`w-full px-3.5 py-2.5 text-left transition-colors ${
                            active ? 'bg-[var(--wt-blue)]/10 border-l-2 border-l-[var(--wt-blue)]' : 'hover:bg-[var(--wt-elevated)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[var(--wt-blue)]">
                              {d.symbol} · {d.decisionType}
                            </span>
                            <StatusTextBadge label={d.status} tone={d.status === 'ACTIVE' || d.status === 'APPROVED' ? 'positive' : d.status === 'INVALIDATED' ? 'negative' : 'info'} />
                          </div>
                          <div className="text-[11px] font-medium text-[var(--wt-text)] mt-0.5 truncate">{d.alternativeChosen}</div>
                          <div className="font-mono text-[10px] text-[var(--wt-muted)] mt-0.5">
                            Hash: {d.initialSnapshotJson?.snapshotHash ?? 'locked'} · Scorecard: {d.scorecardJson?.weightedCompositeScore ?? 0}/100
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </Panel>

              {/* Selected Decision Detail: 5-Dim Attribution + 7-Dim Scorecard + Transition Guard */}
              <div className="lg:col-span-2 space-y-4">
                {selectedLedger ? (
                  <>
                    <Panel>
                      <SectionHeader
                        title={`Atribusi 5-Dimensi & Snapshot Terkunci — ${selectedLedger.symbol}`}
                        meta={[
                          `Snapshot Hash: ${selectedLedger.initialSnapshotJson?.snapshotHash ?? '—'}`,
                          `Status: ${selectedLedger.status}`,
                        ]}
                        actions={<StatusTextBadge label="SNAPSHOT IMMUTABLE" tone="info" />}
                      />
                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                          <div className="font-semibold text-[var(--wt-blue)]">1. Thesis Attribution</div>
                          <div className="font-mono text-[11px] mt-0.5">{selectedLedger.fiveDimensionAttribution.thesisAttribution.status}</div>
                          <p className="text-[11px] text-[var(--wt-muted)] mt-1">{selectedLedger.fiveDimensionAttribution.thesisAttribution.catalystsRealizedNote}</p>
                        </div>
                        <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                          <div className="font-semibold text-[var(--wt-blue)]">2. Valuation Attribution</div>
                          <div className="font-mono text-[11px] mt-0.5">
                            Konvergensi: {selectedLedger.fiveDimensionAttribution.valuationAttribution.valuationGapClosedPct ?? '—'}%
                          </div>
                          <p className="text-[11px] text-[var(--wt-muted)] mt-1">{selectedLedger.fiveDimensionAttribution.valuationAttribution.note}</p>
                        </div>
                        <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                          <div className="font-semibold text-[var(--wt-blue)]">3. Quantitative Attribution</div>
                          <div className="font-mono text-[11px] mt-0.5">
                            Alpha vs IHSG: {selectedLedger.fiveDimensionAttribution.quantitativeAttribution.excessVsBenchmarkPct ?? 'Menunggu'}%
                          </div>
                          <p className="text-[11px] text-[var(--wt-muted)] mt-1">{selectedLedger.fiveDimensionAttribution.quantitativeAttribution.trackingErrorNote}</p>
                        </div>
                        <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                          <div className="font-semibold text-[var(--wt-blue)]">4. Portfolio &amp; 5. Macro Attribution</div>
                          <div className="font-mono text-[11px] mt-0.5">
                            Bobot Entry: {selectedLedger.fiveDimensionAttribution.portfolioAttribution.weightAtEntryPct.toFixed(2)}%
                          </div>
                          <p className="text-[11px] text-[var(--wt-muted)] mt-1">{selectedLedger.fiveDimensionAttribution.macroEventAttribution.regimeShiftImpactNote}</p>
                        </div>
                      </div>
                    </Panel>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Configurable 7-Dim Scorecard */}
                      <Panel>
                        <SectionHeader
                          title="Scorecard Kualitas Keputusan (7-Dimensi Berbobot)"
                          meta={[`Skor Komposit: ${liveScorecard?.weightedCompositeScore ?? 0}/100`]}
                        />
                        <div className="p-3.5 space-y-2 text-xs">
                          <div className="text-[10.5px] text-[var(--wt-muted)]">
                            Sesuaikan bobot dimensi (bukan skor keterampilan universal tunggal):
                          </div>
                          {[
                            { key: 'researchCompletenessWeight' as const, label: 'Kelengkapan Riset' },
                            { key: 'evidenceSupportWeight' as const, label: 'Dukungan Bukti' },
                            { key: 'valuationDisciplineWeight' as const, label: 'Disiplin Valuasi' },
                            { key: 'riskAwarenessWeight' as const, label: 'Kesadaran Risiko' },
                            { key: 'assumptionClarityWeight' as const, label: 'Kejelasan Asumsi' },
                            { key: 'executionDisciplineWeight' as const, label: 'Disiplin Sizing' },
                            { key: 'outcomeAlignmentWeight' as const, label: 'Keselarasan Outcome' },
                          ].map((wItem) => (
                            <div key={wItem.key} className="flex items-center justify-between gap-2">
                              <label htmlFor={`sc-${wItem.key}`} className="text-[11px] truncate">
                                {wItem.label}
                              </label>
                              <input
                                id={`sc-${wItem.key}`}
                                type="number"
                                min="0"
                                max="50"
                                value={weights[wItem.key]}
                                onChange={(e) => setWeights((prev) => ({ ...prev, [wItem.key]: Number(e.target.value) }))}
                                className="wt-input !h-7 w-16 text-right font-mono"
                              />
                            </div>
                          ))}
                          {liveScorecard && (
                            <div className="pt-2 border-t border-[var(--wt-border)] space-y-1">
                              {liveScorecard.dimensions.map((d) => (
                                <div key={d.key} className="flex justify-between font-mono text-[10.5px]">
                                  <span className="truncate">{d.label}</span>
                                  <span>
                                    {d.score}/100 (w={d.weightPct}%)
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </Panel>

                      {/* 10-Status Lifecycle Transition & Outcome */}
                      <Panel>
                        <SectionHeader title="Transisi Status Lifecycle & Rekam Realisasi" />
                        <form onSubmit={handlePatchLedger} className="wt-panel-pad space-y-2.5 text-xs">
                          <div>
                            <label htmlFor="ld-status" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                              Transisi Status (10 Lifecycle States)
                            </label>
                            <select
                              id="ld-status"
                              value={transitionTo}
                              onChange={(e) => setTransitionTo(e.target.value as DecisionLifecycleStatus)}
                              className="wt-select w-full"
                            >
                              {LIFECYCLE_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="ld-real" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                              Realized Return (%) (Opsional)
                            </label>
                            <input
                              id="ld-real"
                              type="number"
                              step="0.1"
                              placeholder="Kosongkan jika masih berjalan"
                              value={realizedInput}
                              onChange={(e) => setRealizedInput(e.target.value)}
                              className="wt-input w-full font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="ld-note" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                              Catatan Revisi (Jejak Audit)
                            </label>
                            <textarea
                              id="ld-note"
                              required
                              rows={2}
                              value={revisionNote}
                              onChange={(e) => setRevisionNote(e.target.value)}
                              className="wt-input !h-auto w-full py-1.5"
                            />
                          </div>
                          <button type="submit" disabled={updatingLedger} className="wt-btn-primary w-full !h-8">
                            <Sliders className="w-3.5 h-3.5" />
                            <span>{updatingLedger ? 'Menyimpan...' : 'Terapkan Transisi & Simpan Revisi'}</span>
                          </button>

                          <div className="pt-2 border-t border-[var(--wt-border)] space-y-1 max-h-36 overflow-y-auto">
                            <div className="text-[10.5px] font-semibold text-[var(--wt-muted)]">Riwayat Revisi:</div>
                            {(selectedLedger.revisions ?? []).map((rv) => (
                              <div key={rv.id} className="text-[10.5px] font-mono text-[var(--wt-muted)]">
                                • {rv.fromStatus ?? 'INIT'} → {rv.toStatus}: {rv.note}
                              </div>
                            ))}
                          </div>
                        </form>
                      </Panel>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'graph' && (
        <div className="space-y-4" data-testid="knowledge-graph-tab">
          {graphLoading ? (
            <TableSkeleton rows={6} cols={4} />
          ) : graphData ? (
            <>
              <MetricStrip
                columns={5}
                items={[
                  { label: 'Emiten Terpetakan', value: `${graphData.stats.companyCount}` },
                  { label: 'Sektor IDX-IC', value: `${graphData.stats.sectorCount}` },
                  { label: 'Pengendali (>= 5%)', value: `${graphData.stats.controllerCount}` },
                  { label: 'Tesis Aktif Terhubung', value: `${graphData.stats.thesisCount}` },
                  {
                    label: 'Peringatan Konsentrasi',
                    value: `${graphData.contagionAlerts.length}`,
                    tone: graphData.contagionAlerts.some((a) => a.severity === 'HIGH') ? 'warning' : 'positive',
                  },
                ]}
              />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <Panel className="lg:col-span-2">
                  <SectionHeader
                    title="Peta Relasi Entitas Keuangan (Contagion Ringkas)"
                    meta={[`${graphData.nodes.length} Simpul`, `${graphData.edges.length} Relasi`]}
                    actions={
                      <Link to="/knowledge-graph" className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                        <span>Buka Knowledge Graph Temporal (M03)</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    }
                  />
                  <div className="p-3">
                    <EChartBox option={graphOption} height={410} testId="financial-knowledge-graph-chart" />
                  </div>
                </Panel>

                <Panel>
                  <SectionHeader
                    title="Deteksi Risiko Konsentrasi & Contagion"
                    meta={['Pengendali & Sektor Bersama']}
                  />
                  <div className="p-3 sm:p-4 space-y-2.5 text-xs">
                    {graphData.contagionAlerts.length === 0 ? (
                      <div className="flex items-start gap-2 text-[#065F46] dark:text-[#1FD195]">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>Tidak ditemukan konsentrasi sektor &gt;30% atau pengendali bersama yang berisiko tinggi pada portofolio aktif.</span>
                      </div>
                    ) : (
                      graphData.contagionAlerts.map((al) => (
                        <div
                          key={al.hubId}
                          className="p-2.5 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F8FAFC] dark:bg-[#0D111A] space-y-1"
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="inline-flex items-center gap-1.5 text-[#0F172A] dark:text-[#F1F5F9]">
                              <AlertTriangle
                                className={`w-3.5 h-3.5 ${
                                  al.severity === 'HIGH'
                                    ? 'text-[#B91C1C] dark:text-[#F05A66]'
                                    : 'text-[#92400E] dark:text-[#E5A93B]'
                                }`}
                              />
                              {al.hubLabel}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--wt-blue)]">
                              {al.combinedPortfolioWeightPct.toFixed(1)}%
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569] dark:text-[#8C95AA]">{al.explanation}</p>
                        </div>
                      ))
                    )}
                    <div className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B] text-[10px] text-[#475569] dark:text-[#8C95AA]">
                      <GitFork className="w-3.5 h-3.5 inline mr-1" />
                      Graf disusun secara dinamis dari posisi portofolio aktif, daftar pemegang saham pengendali, sektor IDX-IC, dan tesis riset Anda.
                    </div>
                  </div>
                </Panel>
              </div>
            </>
          ) : null}
        </div>
      )}

      {activeTab === 'committee' && (
        <div className="space-y-4" data-testid="committee-attribution-tab">
          {decisionsLoading ? (
            <TableSkeleton rows={6} cols={4} />
          ) : decisionsData ? (
            <>
              <Panel>
                <SectionHeader
                  title={`Matriks Debat Komite Investasi 12-Peran — ${decisionsData.focusSymbol}`}
                  meta={['Module 10.2–10.3', 'Multi-Disiplin Institusional']}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-3 sm:p-4 text-xs">
                  {decisionsData.committeeMatrix.map((role) => (
                    <div
                      key={role.roleCode}
                      className="p-3 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F8FAFC] dark:bg-[#0D111A] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{role.roleTitle}</span>
                        <span
                          className={`font-mono text-[10px] font-bold ${
                            role.stance === 'APPROVE'
                              ? 'text-[#065F46] dark:text-[#1FD195]'
                              : role.stance === 'CAUTION'
                                ? 'text-[#B91C1C] dark:text-[#F05A66]'
                                : 'text-[#92400E] dark:text-[#E5A93B]'
                          }`}
                        >
                          {role.stance}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-[var(--wt-blue)]">{role.focusDomain}</div>
                      <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">{role.rationale}</p>
                    </div>
                  ))}
                </div>
              </Panel>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <Panel>
                  <SectionHeader title={`Catat Keputusan Komite (${focusSymbol})`} />
                  <form onSubmit={handleSubmitDecision} className="p-4 space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ic-action" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                          Aksi Keputusan
                        </label>
                        <select
                          id="ic-action"
                          value={action}
                          onChange={(e) => setAction(e.target.value as typeof action)}
                          className="wt-select w-full"
                        >
                          <option value="BUY">BUY / AKUMULASI</option>
                          <option value="HOLD">HOLD / PERTAHANKAN</option>
                          <option value="TRIM">TRIM / KURANGI</option>
                          <option value="SELL">SELL / KELUAR</option>
                          <option value="WATCH">WATCH / PANTAU</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ic-conv" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                          Keyakinan (Conviction)
                        </label>
                        <select
                          id="ic-conv"
                          value={conviction}
                          onChange={(e) => setConviction(e.target.value as typeof conviction)}
                          className="wt-select w-full"
                        >
                          <option value="HIGH">HIGH</option>
                          <option value="MEDIUM">MEDIUM</option>
                          <option value="LOW">LOW</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ic-target" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                          Target Harga (IDR)
                        </label>
                        <input
                          id="ic-target"
                          type="number"
                          value={targetPrice}
                          onChange={(e) => setTargetPrice(e.target.value)}
                          className="wt-input w-full font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="ic-proc" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                          Skor Proses Riset (0-100)
                        </label>
                        <input
                          id="ic-proc"
                          type="number"
                          min="0"
                          max="100"
                          value={processScore}
                          onChange={(e) => setProcessScore(e.target.value)}
                          className="wt-input w-full font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ic-exp" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                          Expected Return (%)
                        </label>
                        <input
                          id="ic-exp"
                          type="number"
                          step="0.5"
                          value={expectedReturnPct}
                          onChange={(e) => setExpectedReturnPct(e.target.value)}
                          className="wt-input w-full font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="ic-real" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                          Realized % (Opsional)
                        </label>
                        <input
                          id="ic-real"
                          type="number"
                          step="0.5"
                          placeholder="Auto / isi manual"
                          value={realizedReturnPct}
                          onChange={(e) => setRealizedReturnPct(e.target.value)}
                          className="wt-input w-full font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="ic-horizon" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Horizon Keputusan
                      </label>
                      <input
                        id="ic-horizon"
                        type="text"
                        value={horizon}
                        onChange={(e) => setHorizon(e.target.value)}
                        className="wt-input w-full"
                      />
                    </div>

                    <div>
                      <label htmlFor="ic-rat" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Rasional &amp; Bukti Utama
                      </label>
                      <textarea
                        id="ic-rat"
                        rows={2}
                        value={rationale}
                        onChange={(e) => setRationale(e.target.value)}
                        className="wt-input !h-auto w-full py-1.5"
                      />
                    </div>

                    <div>
                      <label htmlFor="ic-risk" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                        Risiko &amp; Pemicu Pembatalan Tesis
                      </label>
                      <textarea
                        id="ic-risk"
                        rows={2}
                        value={riskFactors}
                        onChange={(e) => setRiskFactors(e.target.value)}
                        className="wt-input !h-auto w-full py-1.5"
                      />
                    </div>

                    <button type="submit" disabled={submitting} className="wt-btn-primary w-full !h-9">
                      <Plus className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Menyimpan...' : 'Setujui & Rekam Keputusan IC'}</span>
                    </button>
                  </form>
                </Panel>

                <Panel className="lg:col-span-2">
                  <SectionHeader
                    title="Registri Keputusan & Atribusi 4-Kuadran"
                    meta={[`${decisionsData.decisions.length} Keputusan Tercatat`]}
                    actions={
                      <button
                        type="button"
                        onClick={exportDecisionsCsv}
                        className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Ekspor CSV</span>
                      </button>
                    }
                  />
                  <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-xs">
                    {decisionsData.decisions.length === 0 ? (
                      <div className="p-4 text-[#475569] dark:text-[#8C95AA]">
                        Belum ada keputusan tercatat pada workspace ini.
                      </div>
                    ) : (
                      decisionsData.decisions.map((d) => (
                        <div key={d.decisionId} className="p-3 sm:p-4 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              <span className="text-[var(--wt-blue)]">{d.symbol}</span> · {d.action} · {d.conviction} · Proses {d.processScore}/100
                            </div>
                            <span
                              className={`font-mono text-[10px] font-bold ${
                                d.quadrant === 'CORRECT_PROCESS_POSITIVE_OUTCOME'
                                  ? 'text-[#065F46] dark:text-[#1FD195]'
                                  : d.quadrant === 'WEAK_PROCESS_NEGATIVE_OUTCOME'
                                    ? 'text-[#B91C1C] dark:text-[#F05A66]'
                                    : 'text-[#92400E] dark:text-[#E5A93B]'
                              }`}
                            >
                              {d.quadrantLabel}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-4 font-mono text-[11px] tabular-nums text-[#475569] dark:text-[#8C95AA]">
                            <span>Tgl: {d.decisionDate}</span>
                            <span>Expected: {d.expectedReturnPct.toFixed(1)}%</span>
                            <span>Realized: {d.realizedReturnPct !== null ? `${d.realizedReturnPct.toFixed(1)}%` : 'Menunggu'}</span>
                            <span>Alpha vs IHSG: {d.alphaVsBenchmarkPct !== null ? `${d.alphaVsBenchmarkPct.toFixed(1)}%` : '—'}</span>
                          </div>
                          <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1]">{d.learningTakeaway}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2.5 border-t border-[#E2E7F0] dark:border-[#232A3B] text-[10px] text-[#475569] dark:text-[#8C95AA] flex items-center gap-2">
                    <Scale className="w-3.5 h-3.5 shrink-0 text-[var(--wt-blue)]" />
                    <span>
                      Atribusi 4-Kuadran membedakan kualitas proses riset (Proses &gt;= 65/100) dari keberuntungan outcome jangka pendek relatif terhadap IHSG (^JKSE).
                    </span>
                  </div>
                </Panel>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
