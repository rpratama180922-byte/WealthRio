import React, { useEffect, useMemo, useState } from 'react';
import { Network, Plus, Download, Search, Clock } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  PageHeader,
  Panel,
  SectionHeader,
  MetricStrip,
  EChartBox,
  StatusTextBadge,
  TableSkeleton,
} from '../../components/ui/TerminalPrimitives.tsx';
import { exportJsonFile, exportToCSV } from '../../lib/exporters.ts';
import type {
  KgRelationType,
  TemporalKnowledgeEdge,
  TemporalKnowledgeGraphResult,
} from '../../lib/phase3/knowledgeGraphEngine.ts';

const NODE_COLORS: Record<string, string> = {
  COMPANY: '#16A34A',
  PORTFOLIO: '#2563EB',
  SECTOR: '#0891B2',
  INDUSTRY: '#06B6D4',
  SHAREHOLDER: '#D97706',
  EXECUTIVE: '#F59E0B',
  ECONOMIC_INDICATOR: '#DC2626',
  CURRENCY: '#E11D48',
  COMMODITY: '#B45309',
  MARKET_INDEX: '#4F46E5',
  DECISION_RECORD: '#9333EA',
  MODEL: '#6366F1',
  RISK_FACTOR: '#EF4444',
};

const RELATION_TYPES: KgRelationType[] = [
  'OWNS',
  'CONTROLLED_BY',
  'SUPPLIES',
  'CUSTOMER_OF',
  'COMPETES_WITH',
  'OPERATES_IN',
  'EXPOSED_TO',
  'INFLUENCED_BY',
  'AFFECTED_BY',
  'CORRELATED_WITH',
  'DEPENDS_ON',
  'BELONGS_TO',
  'INVALIDATES',
  'TRIGGERS',
];

export function KnowledgeGraphPage() {
  const { stocks, apiFetch, notify } = useTerminal();
  const [data, setData] = useState<TemporalKnowledgeGraphResult | null>(null);
  const [loading, setLoading] = useState(true);

  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [includeHistorical, setIncludeHistorical] = useState(true);
  const [minConfidence, setMinConfidence] = useState(0.5);
  const [maxHops, setMaxHops] = useState(2);
  const [focusSymbol, setFocusSymbol] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [relationFilter, setRelationFilter] = useState('');

  // Custom relation form
  const [srcSym, setSrcSym] = useState('BBCA');
  const [tgtSym, setTgtSym] = useState('USD_IDR');
  const [tgtType, setTgtType] = useState('CURRENCY');
  const [relType, setRelType] = useState<KgRelationType>('EXPOSED_TO');
  const [confidence, setConfidence] = useState(0.85);
  const [sourceRef, setSourceRef] = useState('Catatan Riset Internal Analis');
  const [evidence, setEvidence] = useState('Sensitivitas beban pendanaan valas & likuiditas antarbank terhadap pergerakan kurs USD/IDR.');
  const [validFrom, setValidFrom] = useState('2025-01-01');
  const [savingRel, setSavingRel] = useState(false);

  const loadGraph = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        asOfDate,
        includeHistorical: String(includeHistorical),
        minConfidence: String(minConfidence),
        maxHops: String(maxHops),
      });
      if (focusSymbol) params.set('rootNodeKey', `COMPANY:${focusSymbol}`);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (relationFilter) params.set('relation', relationFilter);

      const res = await apiFetch<TemporalKnowledgeGraphResult>(`/api/knowledge-graph?${params.toString()}`);
      setData(res);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Knowledge Graph.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asOfDate, includeHistorical, minConfidence, maxHops, focusSymbol, relationFilter]);

  const handleAddRelation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRel(true);
    try {
      await apiFetch('/api/knowledge-graph/relations', {
        method: 'POST',
        body: JSON.stringify({
          sourceSymbolOrKey: srcSym,
          sourceType: 'COMPANY',
          targetSymbolOrKey: tgtSym,
          targetType: tgtType,
          relationType: relType,
          confidence,
          sourceRef,
          evidence,
          validFrom,
          status: 'ACTIVE',
        }),
      });
      notify('success', `Relasi ${srcSym} -[${relType}]-> ${tgtSym} ditambahkan ke Knowledge Graph.`);
      await loadGraph();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan relasi Knowledge Graph.');
    } finally {
      setSavingRel(false);
    }
  };

  const chartOption = useMemo(() => {
    if (!data || data.nodes.length === 0) return {};
    const nodeTypes = Array.from(new Set(data.nodes.map((n) => n.nodeType)));
    return {
      tooltip: {
        trigger: 'item',
        formatter: (params: {
          dataType?: string;
          data?: { name?: string; nodeType?: string; relationType?: string; evidence?: string; confidence?: number; validFrom?: string };
        }) => {
          if (params.dataType === 'edge' && params.data) {
            return `<strong>${params.data.relationType}</strong> (Conf: ${Math.round((params.data.confidence ?? 0) * 100)}%)<br/>Valid Sejak: ${params.data.validFrom ?? '—'}<br/>${params.data.evidence ?? ''}`;
          }
          if (params.data) {
            return `<strong>${params.data.name ?? ''}</strong><br/>Tipe: ${params.data.nodeType ?? ''}`;
          }
          return '';
        },
      },
      legend: {
        type: 'scroll',
        data: nodeTypes,
        bottom: 0,
        textStyle: { fontSize: 10 },
      },
      series: [
        {
          type: 'graph',
          layout: 'force',
          roam: true,
          draggable: true,
          categories: nodeTypes.map((t) => ({ name: t, itemStyle: { color: NODE_COLORS[t] ?? '#64748B' } })),
          force: { repulsion: 190, edgeLength: [55, 130], gravity: 0.08 },
          label: { show: true, position: 'right', fontSize: 10 },
          edgeSymbol: ['none', 'arrow'],
          edgeSymbolSize: [4, 7],
          data: data.nodes.slice(0, 120).map((n) => ({
            id: n.nodeKey,
            name: n.label,
            nodeType: n.nodeType,
            category: nodeTypes.indexOf(n.nodeType),
            symbolSize: n.nodeType === 'PORTFOLIO' ? 28 : n.nodeType === 'COMPANY' ? 20 : 14,
            itemStyle: { color: NODE_COLORS[n.nodeType] ?? '#64748B' },
          })),
          links: data.edges.slice(0, 260).map((e) => ({
            source: e.sourceNodeKey,
            target: e.targetNodeKey,
            relationType: e.relationType,
            evidence: e.evidence,
            confidence: e.confidence,
            validFrom: e.validFrom,
            lineStyle: {
              opacity: e.status === 'HISTORICAL' ? 0.35 : 0.7,
              type: e.status === 'HISTORICAL' ? 'dashed' : 'solid',
              width: Math.max(1, e.confidence * 2.4),
              curveness: 0.1,
            },
          })),
        },
      ],
    };
  }, [data]);

  const handleExportCsv = () => {
    if (!data) return;
    exportToCSV(
      `KnowledgeGraph_${asOfDate}`,
      ['EdgeKey', 'Source', 'Relation', 'Target', 'Confidence', 'ValidFrom', 'ValidTo', 'Status', 'SourceRef', 'Evidence'],
      data.edges.map((e: TemporalKnowledgeEdge) => [
        e.edgeKey,
        e.sourceNodeKey,
        e.relationType,
        e.targetNodeKey,
        e.confidence,
        e.validFrom,
        e.validTo ?? 'ACTIVE',
        e.status,
        e.sourceRef,
        e.evidence,
      ])
    );
    notify('success', 'Relasi Knowledge Graph diekspor ke CSV.');
  };

  const handleExportJson = () => {
    if (!data) return;
    exportJsonFile(data, `KnowledgeGraph_${asOfDate}.json`);
    notify('success', 'Snapshot Knowledge Graph diekspor ke JSON.');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Institutional Investment Knowledge Graph"
        subtitle="Peta relasi temporal 19 tipe entitas & 22 tipe relasi (kepemilikan, rantai pasok, eksposur makro/komoditas, eksekutif, serta keputusan investasi) dengan pelacakan validitas historis."
        meta={['M03 Knowledge Graph', `As Of: ${data?.asOfDate ?? asOfDate}`, `${data?.nodes.length ?? 0} Simpul`]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleExportCsv} className="wt-btn-secondary">
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
            <button type="button" onClick={handleExportJson} className="wt-btn-secondary">
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor JSON</span>
            </button>
          </div>
        }
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Simpul Ditampilkan', value: `${data?.nodes.length ?? 0}` },
          { label: 'Relasi Ditampilkan', value: `${data?.edges.length ?? 0}` },
          { label: 'Total Simpul Semesta', value: `${data?.totalNodesAvailable ?? 0}` },
          { label: 'Wawasan Lintas-Entitas', value: `${data?.crossEntityInsights.length ?? 0}`, tone: 'positive' },
          { label: 'Mode Temporal', value: includeHistorical ? 'Dengan Historis' : 'Hanya Aktif' },
        ]}
      />

      {/* Filter Toolbar */}
      <Panel>
        <SectionHeader title="Filter Temporal, Multi-Hop & Provenance" />
        <div className="wt-panel-pad grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <div>
            <label htmlFor="kg-asof" className="block text-[10.5px] text-[var(--wt-muted)] mb-1">
              Tanggal Temporal (As Of)
            </label>
            <input
              id="kg-asof"
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="wt-input w-full font-mono"
            />
          </div>
          <div>
            <label htmlFor="kg-focus" className="block text-[10.5px] text-[var(--wt-muted)] mb-1">
              Fokus Entitas (Multi-Hop)
            </label>
            <select
              id="kg-focus"
              value={focusSymbol}
              onChange={(e) => setFocusSymbol(e.target.value)}
              className="wt-select w-full"
            >
              <option value="">Seluruh Graf Aktif</option>
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="kg-hops" className="block text-[10.5px] text-[var(--wt-muted)] mb-1">
              Kedalaman Hop (BFS)
            </label>
            <select
              id="kg-hops"
              value={maxHops}
              onChange={(e) => setMaxHops(Number(e.target.value))}
              className="wt-select w-full font-mono"
            >
              <option value={1}>1 Hop</option>
              <option value={2}>2 Hops</option>
              <option value={3}>3 Hops</option>
              <option value={4}>4 Hops</option>
            </select>
          </div>
          <div>
            <label htmlFor="kg-rel" className="block text-[10.5px] text-[var(--wt-muted)] mb-1">
              Filter Tipe Relasi
            </label>
            <select
              id="kg-rel"
              value={relationFilter}
              onChange={(e) => setRelationFilter(e.target.value)}
              className="wt-select w-full"
            >
              <option value="">Semua Relasi</option>
              {RELATION_TYPES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="kg-conf" className="block text-[10.5px] text-[var(--wt-muted)] mb-1">
              Min. Confidence ({Math.round(minConfidence * 100)}%)
            </label>
            <input
              id="kg-conf"
              type="range"
              min="0"
              max="0.95"
              step="0.05"
              value={minConfidence}
              onChange={(e) => setMinConfidence(Number(e.target.value))}
              className="w-full mt-2 accent-[#2563EB]"
            />
          </div>
          <div className="flex flex-col justify-end gap-1.5">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={includeHistorical}
                onChange={(e) => setIncludeHistorical(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB]"
              />
              <span>Pertahankan Relasi Historis</span>
            </label>
            <div className="flex gap-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari simpul/bukti..."
                aria-label="Cari simpul atau bukti Knowledge Graph"
                className="wt-input flex-1 !h-7 text-[11px]"
              />
              <button type="button" onClick={() => void loadGraph()} aria-label="Terapkan pencarian graf" className="wt-btn-primary !h-7 !px-2">
                <Search className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="lg:col-span-2">
          <SectionHeader
            title="Visualisasi Graf Entitas & Kausalitas Temporal"
            meta={['Drag, Zoom & Hover Bukti']}
          />
          <div className="p-3">
            {loading ? (
              <TableSkeleton rows={7} cols={3} />
            ) : (
              <EChartBox
                option={chartOption}
                height={430}
                empty={!data || data.nodes.length === 0}
                testId="phase3-knowledge-graph-chart"
              />
            )}
          </div>
        </Panel>

        <Panel>
          <SectionHeader title="Wawasan Analitis Lintas-Entitas" meta={['Multi-Hop Query']} />
          <div className="p-3 space-y-2.5 text-xs max-h-[450px] overflow-y-auto">
            {(data?.crossEntityInsights ?? []).map((ins) => (
              <div key={ins.queryId} className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-1">
                <div className="font-semibold text-[var(--wt-text)] flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-[var(--wt-blue)] shrink-0" />
                  <span>{ins.title}</span>
                </div>
                <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{ins.summary}</p>
                {ins.matchedSymbols.length > 0 && (
                  <div className="font-mono text-[10px] text-[var(--wt-blue)]">
                    Emiten Terdampak: {ins.matchedSymbols.join(', ')}
                  </div>
                )}
              </div>
            ))}
            {(data?.crossEntityInsights.length ?? 0) === 0 && (
              <p className="text-[var(--wt-muted)]">Sesuaikan filter tanggal atau confidence untuk melihat jalur lintas-entitas.</p>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel>
          <SectionHeader title="Tambah Relasi & Bukti Kustom" meta={['Provenance-Tracked']} />
          <form onSubmit={handleAddRelation} className="wt-panel-pad space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="kg-src" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Entitas Sumber
                </label>
                <input id="kg-src" required value={srcSym} onChange={(e) => setSrcSym(e.target.value)} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="kg-rel-add" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Tipe Relasi
                </label>
                <select id="kg-rel-add" value={relType} onChange={(e) => setRelType(e.target.value as KgRelationType)} className="wt-select w-full">
                  {RELATION_TYPES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="kg-tgt" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Entitas Target
                </label>
                <input id="kg-tgt" required value={tgtSym} onChange={(e) => setTgtSym(e.target.value)} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="kg-tgt-type" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Tipe Target
                </label>
                <select id="kg-tgt-type" value={tgtType} onChange={(e) => setTgtType(e.target.value)} className="wt-select w-full">
                  <option value="COMMODITY">COMMODITY</option>
                  <option value="CURRENCY">CURRENCY</option>
                  <option value="ECONOMIC_INDICATOR">ECONOMIC_INDICATOR</option>
                  <option value="COMPANY">COMPANY</option>
                  <option value="RISK_FACTOR">RISK_FACTOR</option>
                  <option value="EXECUTIVE">EXECUTIVE</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="kg-valid-from" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Berlaku Sejak (Valid From)
                </label>
                <input id="kg-valid-from" type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="kg-conf-add" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                  Confidence (0.1–1.0)
                </label>
                <input
                  id="kg-conf-add"
                  type="number"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                  className="wt-input w-full font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="kg-src-ref" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Referensi Sumber
              </label>
              <input id="kg-src-ref" required value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} className="wt-input w-full" />
            </div>

            <div>
              <label htmlFor="kg-ev" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Bukti / Penjelasan Kausal
              </label>
              <textarea id="kg-ev" required rows={2} value={evidence} onChange={(e) => setEvidence(e.target.value)} className="wt-input !h-auto w-full py-1.5" />
            </div>

            <button type="submit" disabled={savingRel} className="wt-btn-primary w-full !h-9">
              <Plus className="w-3.5 h-3.5" />
              <span>{savingRel ? 'Menyimpan...' : 'Simpan Relasi ke Knowledge Graph'}</span>
            </button>
          </form>
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionHeader title="Daftar Relasi Temporal & Jejak Bukti" meta={[`${data?.edges.length ?? 0} Relasi`]} />
          <div tabIndex={0} aria-label="Tabel relasi knowledge graph" className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-3 py-2">Sumber → Relasi → Target</th>
                  <th className="text-left px-3 py-2">Berlaku (Temporal)</th>
                  <th className="text-right px-3 py-2">Confidence</th>
                  <th className="text-left px-3 py-2">Status &amp; Bukti</th>
                </tr>
              </thead>
              <tbody>
                {(data?.edges ?? []).slice(0, 60).map((e) => (
                  <tr key={e.edgeKey} className="wt-table-row">
                    <td className="px-3 py-2 font-mono text-[11px]">
                      <span className="text-[var(--wt-text)]">{e.sourceNodeKey}</span>{' '}
                      <span className="text-[var(--wt-blue)] font-semibold">[{e.relationType}]</span>{' '}
                      <span className="text-[var(--wt-text)]">{e.targetNodeKey}</span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[10.5px] whitespace-nowrap">
                      <Clock className="w-3 h-3 inline mr-1 text-[var(--wt-muted)]" />
                      {e.validFrom} → {e.validTo ?? 'Aktif'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {(e.confidence * 100).toFixed(0)}%
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <StatusTextBadge label={e.status} tone={e.status === 'ACTIVE' ? 'positive' : 'warning'} />
                        <span className="text-[10px] font-mono text-[var(--wt-muted)]">{e.sourceRef}</span>
                      </div>
                      <div className="text-[11px] text-[var(--wt-muted)] max-w-md truncate">{e.evidence}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
