import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  GitBranch,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MermaidDiagramCanvas } from '../../../components/architecture/MermaidDiagramCanvas.tsx';
import { Panel, SectionHeader, SegmentedControl } from '../../../components/ui/TerminalPrimitives.tsx';
import type {
  ArchitectureLayerId,
  ArchitectureNodeSpec,
  ChangeImpactResult,
  SystemAtlasSnapshot,
  WorkflowStepSpec,
} from '../../../lib/systemAtlasTypes.ts';
import { ARCHITECTURE_VIEWS } from '../../../lib/systemAtlasWorkflowsAndArch.ts';
import { AtlasStatusBadge } from './atlasUiUtils.tsx';

// ============================================================================
// 03. SYSTEM ARCHITECTURE (10-Layer Interactive Map + 11 Views)
// ============================================================================
export function AtlasSectionArchitecture({
  snapshot,
  initialLayer,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  initialLayer?: string | null;
  onOpenModule: (moduleId: string) => void;
}) {
  const [viewId, setViewId] = useState<string>('HIGH_LEVEL');
  const [selectedLayerFilter, setSelectedLayerFilter] = useState<string>(initialLayer ?? 'ALL');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    snapshot.architectureNodes[0]?.nodeId ?? null
  );
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    if (initialLayer) setSelectedLayerFilter(initialLayer);
  }, [initialLayer]);

  const activeViewMeta = ARCHITECTURE_VIEWS.find((v) => v.id === viewId) ?? ARCHITECTURE_VIEWS[0];

  const visibleNodes = useMemo(() => {
    return snapshot.architectureNodes.filter((n) => {
      const inView = viewId === 'HIGH_LEVEL' || n.views.includes(viewId);
      const inLayer = selectedLayerFilter === 'ALL' || n.layer === selectedLayerFilter;
      return inView && inLayer;
    });
  }, [snapshot.architectureNodes, viewId, selectedLayerFilter]);

  const visibleNodeSet = useMemo(() => new Set(visibleNodes.map((n) => n.nodeId)), [visibleNodes]);

  const visibleEdges = useMemo(() => {
    return snapshot.architectureEdges.filter(
      (e) => visibleNodeSet.has(e.sourceNodeId) && visibleNodeSet.has(e.targetNodeId)
    );
  }, [snapshot.architectureEdges, visibleNodeSet]);

  const selectedNode: ArchitectureNodeSpec | null = useMemo(
    () => snapshot.architectureNodes.find((n) => n.nodeId === selectedNodeId) ?? null,
    [snapshot.architectureNodes, selectedNodeId]
  );

  // Compute coordinates on 10-layer grid SVG
  const nodePositions = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>();
    const activeLayers = snapshot.architectureLayers.filter((l) =>
      visibleNodes.some((n) => n.layer === l.layerId)
    );
    activeLayers.forEach((layer, rowIdx) => {
      const nodesInLayer = visibleNodes.filter((n) => n.layer === layer.layerId);
      const y = 44 + rowIdx * 92;
      nodesInLayer.forEach((node, colIdx) => {
        const span = 820 / Math.max(1, nodesInLayer.length);
        const x = 190 + span * colIdx + span / 2;
        pos.set(node.nodeId, { x, y });
      });
    });
    return { pos, height: Math.max(360, activeLayers.length * 92 + 40), activeLayers };
  }, [snapshot.architectureLayers, visibleNodes]);

  const relatedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return snapshot.architectureEdges.filter(
      (e) => e.sourceNodeId === selectedNode.nodeId || e.targetNodeId === selectedNode.nodeId
    );
  }, [snapshot.architectureEdges, selectedNode]);

  const connectedNodeSet = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    set.add(selectedNode.nodeId);
    relatedEdges.forEach((e) => {
      set.add(e.sourceNodeId);
      set.add(e.targetNodeId);
    });
    return set;
  }, [selectedNode, relatedEdges]);

  return (
    <div className="space-y-4">
      {/* Architecture View & Zoom Controls */}
      <Panel variant="default" className="p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih Sudut Pandang Arsitektur"
              value={viewId}
              onChange={(e) => setViewId(e.target.value)}
              className="wt-input text-xs font-medium"
            >
              {ARCHITECTURE_VIEWS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Lapisan Arsitektur"
              value={selectedLayerFilter}
              onChange={(e) => setSelectedLayerFilter(e.target.value)}
              className="wt-input text-xs"
            >
              <option value="ALL">Semua 10 Lapisan</option>
              {snapshot.architectureLayers.map((l) => (
                <option key={l.layerId} value={l.layerId}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] text-[var(--wt-muted)] tabular-nums mr-1">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Perkecil graf arsitektur"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
              className="wt-btn-secondary !h-7 !px-2"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom graf arsitektur"
              onClick={() => setZoom(1)}
              className="wt-btn-secondary !h-7 !px-2"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Perbesar graf arsitektur"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              className="wt-btn-secondary !h-7 !px-2"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="text-[11px] text-[var(--wt-muted)]">
          {activeViewMeta.description} · Menampilkan {visibleNodes.length} komponen & {visibleEdges.length} relasi aktif.
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Interactive Layered SVG Canvas */}
        <Panel className="xl:col-span-8 overflow-hidden">
          <SectionHeader
            title={`Kanvas Arsitektur · ${activeViewMeta.label}`}
            meta={['Klik node untuk highlight upstream/downstream']}
          />
          <div className="overflow-auto p-3 bg-[var(--wt-bg)] max-h-[680px]">
            <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left', minWidth: 960 }}>
              <svg
                viewBox={`0 0 1040 ${nodePositions.height}`}
                className="w-full h-auto"
                role="img"
                aria-label="Diagram Arsitektur Berlapis Wealth Management"
              >
                <defs>
                  <marker id="atlas-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
                  </marker>
                  <marker id="atlas-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#3B82F6" />
                  </marker>
                </defs>

                {/* Layer Swim-bands */}
                {nodePositions.activeLayers.map((layer, idx) => {
                  const yTop = 10 + idx * 92;
                  return (
                    <g key={layer.layerId}>
                      <rect
                        x={8}
                        y={yTop}
                        width={1024}
                        height={80}
                        rx={6}
                        fill="currentColor"
                        className="text-[var(--wt-surface)] opacity-85"
                        stroke="#334155"
                        strokeOpacity={0.35}
                      />
                      <text x={20} y={yTop + 28} fontSize="11" fontWeight="700" fill="#94A3B8">
                        {layer.name.split(' — ')[0]}
                      </text>
                      <text x={20} y={yTop + 46} fontSize="10" fill="#64748B">
                        {(layer.name.split(' — ')[1] ?? '').slice(0, 24)}
                      </text>
                    </g>
                  );
                })}

                {/* Edges */}
                {visibleEdges.map((edge) => {
                  const p1 = nodePositions.pos.get(edge.sourceNodeId);
                  const p2 = nodePositions.pos.get(edge.targetNodeId);
                  if (!p1 || !p2) return null;
                  const isHighlighted =
                    selectedNode &&
                    (edge.sourceNodeId === selectedNode.nodeId || edge.targetNodeId === selectedNode.nodeId);
                  const dimmed = selectedNode && !isHighlighted;
                  return (
                    <g key={edge.edgeId} opacity={dimmed ? 0.2 : 1}>
                      <path
                        d={`M ${p1.x} ${p1.y + 22} C ${p1.x} ${(p1.y + p2.y) / 2}, ${p2.x} ${(p1.y + p2.y) / 2}, ${p2.x} ${p2.y - 22}`}
                        fill="none"
                        stroke={isHighlighted ? '#3B82F6' : '#64748B'}
                        strokeWidth={isHighlighted ? 2 : 1.2}
                        markerEnd={isHighlighted ? 'url(#atlas-arrow-active)' : 'url(#atlas-arrow)'}
                      />
                      {isHighlighted && (
                        <text
                          x={(p1.x + p2.x) / 2}
                          y={(p1.y + p2.y) / 2}
                          fontSize="9"
                          fontWeight="600"
                          fill="#60A5FA"
                          textAnchor="middle"
                        >
                          {edge.relation}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {visibleNodes.map((node) => {
                  const pt = nodePositions.pos.get(node.nodeId);
                  if (!pt) return null;
                  const isSel = selectedNode?.nodeId === node.nodeId;
                  const isConn = connectedNodeSet.has(node.nodeId);
                  const dimmed = selectedNode && !isConn;
                  const stroke = isSel
                    ? '#3B82F6'
                    : node.status === 'DEGRADED'
                      ? '#F59E0B'
                      : isConn
                        ? '#60A5FA'
                        : '#475569';
                  return (
                    <g
                      key={node.nodeId}
                      transform={`translate(${pt.x - 108}, ${pt.y - 22})`}
                      onClick={() => setSelectedNodeId(node.nodeId)}
                      className="cursor-pointer"
                      opacity={dimmed ? 0.35 : 1}
                    >
                      <rect
                        width={216}
                        height={44}
                        rx={6}
                        fill={isSel ? '#1E3A8A' : '#0F172A'}
                        stroke={stroke}
                        strokeWidth={isSel ? 2 : 1.2}
                      />
                      <text x={10} y={18} fontSize="11" fontWeight="600" fill="#F8FAFC">
                        {node.label.slice(0, 31)}
                      </text>
                      <text x={10} y={33} fontSize="9.5" fill="#94A3B8">
                        {node.componentType.slice(0, 26)} · {node.status}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </Panel>

        {/* Component & Edge Inspector */}
        <Panel className="xl:col-span-4 p-4 space-y-3">
          {selectedNode ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--wt-border)]">
                <div>
                  <div className="font-mono text-[10.5px] text-[var(--wt-blue)] font-semibold">{selectedNode.layer}</div>
                  <h3 className="font-heading text-sm font-semibold text-[var(--wt-text)]">{selectedNode.label}</h3>
                  <div className="text-[11px] text-[var(--wt-muted)]">{selectedNode.componentType}</div>
                </div>
                <AtlasStatusBadge status={selectedNode.status} />
              </div>
              <p className="text-xs text-[var(--wt-text)] leading-relaxed">{selectedNode.description}</p>

              <div className="space-y-1.5 text-xs">
                <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">Source Files</div>
                {selectedNode.sourceFiles.map((f) => (
                  <div key={f} className="font-mono text-[11px] px-2 py-1 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)]">
                    {f}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">
                  Modul Pemilik ({selectedNode.moduleIds.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedNode.moduleIds.map((mid) => (
                    <button
                      key={mid}
                      type="button"
                      onClick={() => onOpenModule(mid)}
                      className="wt-btn-secondary !h-6 !px-2 font-mono text-[10.5px]"
                    >
                      {mid}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-2 border-t border-[var(--wt-border)]">
                <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">
                  Relasi Upstream / Downstream ({relatedEdges.length})
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {relatedEdges.map((edge) => {
                    const isOutgoing = edge.sourceNodeId === selectedNode.nodeId;
                    const peerId = isOutgoing ? edge.targetNodeId : edge.sourceNodeId;
                    const peerNode = snapshot.architectureNodes.find((n) => n.nodeId === peerId);
                    return (
                      <button
                        key={edge.edgeId}
                        type="button"
                        onClick={() => setSelectedNodeId(peerId)}
                        className="w-full text-left p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] hover:border-[var(--wt-blue)] space-y-0.5"
                      >
                        <div className="font-mono text-[10.5px] text-[var(--wt-blue)] font-semibold">
                          {isOutgoing ? `→ ${edge.relation} →` : `← ${edge.relation} ←`} {peerNode?.label ?? peerId}
                        </div>
                        <div className="text-[10.5px] text-[var(--wt-muted)]">{edge.protocolOrMechanism}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-[var(--wt-muted)]">Pilih komponen pada graf untuk melihat detail relasi.</div>
          )}
        </Panel>
      </div>
    </div>
  );
}

// ============================================================================
// 04. WORKFLOW INTELLIGENCE (WF-001 .. WF-010)
// ============================================================================
export function AtlasSectionWorkflows({
  snapshot,
  selectedWorkflowId,
  onSelectWorkflow,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  selectedWorkflowId: string;
  onSelectWorkflow: (wfId: string) => void;
  onOpenModule: (moduleId: string) => void;
}) {
  const [diagramMode, setDiagramMode] = useState<'FLOWCHART' | 'SWIMLANE'>('FLOWCHART');
  const activeWf = useMemo(
    () => snapshot.workflows.find((w) => w.workflowId === selectedWorkflowId) ?? snapshot.workflows[0],
    [snapshot.workflows, selectedWorkflowId]
  );
  const [selectedStepOrder, setSelectedStepOrder] = useState<number>(1);

  useEffect(() => {
    setSelectedStepOrder(1);
  }, [activeWf?.workflowId]);

  if (!activeWf) return null;
  const activeStep: WorkflowStepSpec =
    activeWf.steps.find((s) => s.stepOrder === selectedStepOrder) ?? activeWf.steps[0];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* Workflow Selector Sidebar */}
      <Panel className="xl:col-span-4 overflow-hidden">
        <SectionHeader title="Alur Kerja End-to-End (10 Workflows)" meta={[`${snapshot.workflows.length} terpetakan`]} />
        <div className="divide-y divide-[var(--wt-border)] max-h-[760px] overflow-y-auto">
          {snapshot.workflows.map((wf) => {
            const active = wf.workflowId === activeWf.workflowId;
            return (
              <button
                key={wf.workflowId}
                type="button"
                onClick={() => onSelectWorkflow(wf.workflowId)}
                className={`w-full text-left p-3 transition-colors space-y-1 ${
                  active ? 'bg-[var(--wt-blue)]/10 border-l-2 border-l-[var(--wt-blue)]' : 'hover:bg-[var(--wt-elevated)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[var(--wt-blue)]">{wf.workflowId}</span>
                  <AtlasStatusBadge status={wf.status} />
                </div>
                <div className="text-xs font-semibold text-[var(--wt-text)]">{wf.title}</div>
                <div className="text-[11px] text-[var(--wt-muted)] line-clamp-2">{wf.summary}</div>
                <div className="font-mono text-[10px] text-[var(--wt-muted)]">
                  {wf.steps.length} langkah · Modul: {wf.relatedModuleIds.join(', ')}
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      {/* Active Workflow Canvas & Step Inspector */}
      <div className="xl:col-span-8 space-y-4 min-w-0">
        <Panel className="p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--wt-blue)]">
                <span className="font-bold">{activeWf.workflowId}</span>
                <span className="text-[var(--wt-muted)]">·</span>
                <span className="text-[var(--wt-muted)]">{activeWf.category}</span>
              </div>
              <h2 className="font-heading text-base font-semibold text-[var(--wt-text)]">{activeWf.title}</h2>
              <p className="text-xs text-[var(--wt-muted)]">{activeWf.summary}</p>
            </div>
            <SegmentedControl
              ariaLabel="Mode Diagram Workflow"
              value={diagramMode}
              onChange={setDiagramMode}
              options={[
                { value: 'FLOWCHART', label: 'Flowchart' },
                { value: 'SWIMLANE', label: 'Swimlane' },
              ]}
            />
          </div>

          <MermaidDiagramCanvas
            diagramId={`atlas_${activeWf.workflowId}_${diagramMode}`}
            title={`${activeWf.workflowId} (${diagramMode})`}
            code={diagramMode === 'FLOWCHART' ? activeWf.flowchartMermaid : activeWf.swimlaneMermaid}
            exportBaseName={`WealthManagement_${activeWf.workflowId}_${diagramMode}`}
          />
        </Panel>

        {/* Step-by-Step Interactive Walkthrough */}
        <Panel className="p-4 space-y-3">
          <SectionHeader
            title="Step-by-Step End-to-End Explorer"
            meta={[`${activeWf.steps.length} tahap`, `Aktor: ${activeWf.swimlaneActors.join(' · ')}`]}
          />
          <div className="flex flex-wrap gap-1.5">
            {activeWf.steps.map((st) => {
              const sel = st.stepOrder === activeStep?.stepOrder;
              return (
                <button
                  key={st.stepId}
                  type="button"
                  onClick={() => setSelectedStepOrder(st.stepOrder)}
                  className={`px-2.5 py-1.5 rounded border text-xs font-medium transition-colors ${
                    sel
                      ? 'bg-[var(--wt-blue-fill)] text-white border-[var(--wt-blue)]'
                      : 'bg-[var(--wt-bg)] text-[var(--wt-text)] border-[var(--wt-border)] hover:border-[var(--wt-blue)]'
                  }`}
                >
                  <span className="font-mono font-bold mr-1">{st.stepOrder}.</span>
                  {st.title}
                </button>
              );
            })}
          </div>

          {activeStep && (
            <div className="p-3.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--wt-border)]">
                <div>
                  <span className="font-mono text-[11px] font-bold text-[var(--wt-blue)]">
                    Langkah {activeStep.stepOrder} · {activeStep.stepId} · Aktor: {activeStep.actor}
                  </span>
                  <h3 className="font-heading text-sm font-semibold text-[var(--wt-text)]">{activeStep.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenModule(activeStep.responsibleModuleId)}
                  className="wt-btn-secondary !h-7 !px-2.5 font-mono text-[11px]"
                >
                  Modul {activeStep.responsibleModuleId}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <StepKv label="Trigger" value={activeStep.trigger} />
                <StepKv label="User / System Action" value={activeStep.userAction} />
                <StepKv label="Input Data" value={activeStep.inputData} />
                <StepKv label="Expected Output" value={activeStep.output} />
                <StepKv label="Frontend Component" value={activeStep.frontendComponent ?? '—'} mono />
                <StepKv label="API Endpoint" value={activeStep.apiEndpoint ?? 'Internal / Non-HTTP'} mono />
                <StepKv label="Backend Service" value={activeStep.backendService ?? '—'} mono />
                <StepKv label="Computational / AI Engine" value={activeStep.engineRef ?? '—'} mono />
                <StepKv label="Database Read" value={activeStep.databaseRead.join(', ') || '—'} mono />
                <StepKv label="Database Write" value={activeStep.databaseWrite.join(', ') || '—'} mono />
                <StepKv label="Validation Rule" value={activeStep.validationRule} />
                <StepKv label="Error Handling & Failure Path" value={`${activeStep.errorHandling} | ${activeStep.failurePath}`} />
              </div>

              {activeStep.testReferences.length > 0 && (
                <div className="pt-1 font-mono text-[11px] text-[var(--wt-muted)]">
                  Test Refs: {activeStep.testReferences.join(', ')}
                </div>
              )}
            </div>
          )}

          {/* Guarantees & Failure Modes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
              <div className="text-[10.5px] font-semibold uppercase text-[#166534] dark:text-[#22C55E]">
                Validation Guarantees
              </div>
              <ul className="space-y-1 text-[11.5px] text-[var(--wt-text)]">
                {activeWf.validationGuarantees.map((g, i) => (
                  <li key={i}>· {g}</li>
                ))}
              </ul>
            </div>
            <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
              <div className="text-[10.5px] font-semibold uppercase text-[#92400E] dark:text-[#F59E0B]">
                Known Failure Modes
              </div>
              <ul className="space-y-1 text-[11.5px] text-[var(--wt-text)]">
                {activeWf.failureModes.map((f, i) => (
                  <li key={i}>· {f}</li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function StepKv({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="space-y-0.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--wt-muted)]">{label}</div>
      <div className={`text-[11.5px] text-[var(--wt-text)] break-words ${mono ? 'font-mono' : ''}`}>{value}</div>
    </div>
  );
}

// ============================================================================
// 05. MODULE DEPENDENCY GRAPH + CHANGE IMPACT ANALYSIS
// ============================================================================
export function AtlasSectionDependencies({
  snapshot,
  initialComponentId,
  onFetchImpact,
  onOpenModule,
}: {
  snapshot: SystemAtlasSnapshot;
  initialComponentId?: string | null;
  onFetchImpact: (componentId: string) => Promise<ChangeImpactResult | null>;
  onOpenModule: (moduleId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(initialComponentId || 'M06');
  const [impact, setImpact] = useState<ChangeImpactResult | null>(null);
  const [loadingImpact, setLoadingImpact] = useState(false);

  useEffect(() => {
    if (initialComponentId) setSelectedId(initialComponentId);
  }, [initialComponentId]);

  useEffect(() => {
    let active = true;
    setLoadingImpact(true);
    onFetchImpact(selectedId)
      .then((res) => {
        if (active && res) setImpact(res);
      })
      .finally(() => {
        if (active) setLoadingImpact(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, onFetchImpact]);

  const moduleNodes = useMemo(() => {
    const count = snapshot.modules.length;
    const cx = 420;
    const cy = 240;
    const rx = 340;
    const ry = 190;
    return snapshot.modules.map((m, idx) => {
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
      return {
        moduleId: m.moduleId,
        name: m.name,
        status: m.status,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      };
    });
  }, [snapshot.modules]);

  const posMap = useMemo(() => new Map(moduleNodes.map((n) => [n.moduleId, n])), [moduleNodes]);
  const directSet = useMemo(() => new Set(impact?.directlyAffectedModules ?? []), [impact]);
  const indirectSet = useMemo(() => new Set(impact?.indirectlyAffectedModules ?? []), [impact]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Interactive Module Graph */}
        <Panel className="xl:col-span-7 overflow-hidden">
          <SectionHeader
            title="Graf Dependensi Antar-Modul & Change Impact Highlight"
            meta={[
              `${snapshot.modules.length} modul`,
              `${snapshot.discoveryDiagnostics.moduleDependencies.length} relasi dependensi`,
            ]}
          />
          <div className="p-3 bg-[var(--wt-bg)] overflow-x-auto">
            <svg viewBox="0 0 840 480" className="w-full h-auto min-w-[640px]" role="img" aria-label="Graf Dependensi Modul Wealth Management">
              {snapshot.discoveryDiagnostics.moduleDependencies.map((edge, idx) => {
                const a = posMap.get(edge.fromModuleId);
                const b = posMap.get(edge.toModuleId);
                if (!a || !b) return null;
                const active = edge.fromModuleId === selectedId || edge.toModuleId === selectedId;
                return (
                  <line
                    key={`${edge.fromModuleId}-${edge.toModuleId}-${idx}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={active ? '#3B82F6' : '#475569'}
                    strokeOpacity={active ? 0.95 : 0.22}
                    strokeWidth={active ? 2 : 1}
                  />
                );
              })}
              {moduleNodes.map((n) => {
                const isRoot = n.moduleId === selectedId;
                const isDirect = directSet.has(n.moduleId);
                const isIndirect = indirectSet.has(n.moduleId);
                const fill = isRoot
                  ? '#2563EB'
                  : isDirect
                    ? '#D97706'
                    : isIndirect
                      ? '#475569'
                      : '#0F172A';
                const stroke = isRoot ? '#93C5FD' : isDirect ? '#FBBF24' : '#334155';
                return (
                  <g
                    key={n.moduleId}
                    transform={`translate(${n.x}, ${n.y})`}
                    onClick={() => setSelectedId(n.moduleId)}
                    className="cursor-pointer"
                  >
                    <circle r={isRoot ? 20 : 16} fill={fill} stroke={stroke} strokeWidth={isRoot ? 2.5 : 1.2} />
                    <text
                      y={4}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#F8FAFC"
                    >
                      {n.moduleId.replace('CORE-', '').replace('P3-', '3·')}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--wt-muted)] pt-2 border-t border-[var(--wt-border)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" /> Komponen Terpilih
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Terdampak Langsung (Direct)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#475569]" /> Terdampak Transitive (Indirect)
              </span>
            </div>
          </div>
        </Panel>

        {/* Change Impact Analyzer */}
        <Panel className="xl:col-span-5 p-4 space-y-3">
          <SectionHeader
            title="Change Impact Analysis"
            meta={[loadingImpact ? 'Menghitung dampak...' : `Target: ${selectedId}`]}
          />
          <div className="space-y-2">
            <label htmlFor="impact-component-select" className="text-[11px] font-semibold text-[var(--wt-muted)]">
              Pilih Modul, Tabel DB, atau Workflow untuk Simulasi Dampak Perubahan:
            </label>
            <select
              id="impact-component-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="wt-input w-full text-xs"
            >
              <optgroup label="Master Modules">
                {snapshot.modules.map((m) => (
                  <option key={m.moduleId} value={m.moduleId}>
                    {m.moduleId} — {m.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Workflows">
                {snapshot.workflows.map((w) => (
                  <option key={w.workflowId} value={w.workflowId}>
                    {w.workflowId} — {w.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Core Database Tables">
                {snapshot.tables.slice(0, 35).map((t) => (
                  <option key={t.tableName} value={t.tableName}>
                    table:{t.tableName}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {impact && (
            <div className="space-y-2.5 text-xs">
              <ImpactGroup
                title={`Modul Terdampak Langsung (${impact.directlyAffectedModules.length})`}
                items={impact.directlyAffectedModules}
                onClickItem={onOpenModule}
              />
              <ImpactGroup
                title={`Modul Terdampak Tidak Langsung (${impact.indirectlyAffectedModules.length})`}
                items={impact.indirectlyAffectedModules}
                onClickItem={onOpenModule}
              />
              <ImpactGroup title={`Workflow Terdampak (${impact.affectedWorkflows.length})`} items={impact.affectedWorkflows} />
              <ImpactGroup title={`API Terkait (${impact.affectedApis.length})`} items={impact.affectedApis} mono />
              <ImpactGroup title={`Tabel Database (${impact.affectedTables.length})`} items={impact.affectedTables} mono />
              <ImpactGroup title={`Test Suites Terkait (${impact.affectedTests.length})`} items={impact.affectedTests} mono />

              <div className="p-2.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/5 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase text-[#92400E] dark:text-[#F59E0B]">
                  Risiko Regresi Perubahan
                </div>
                {impact.regressionRisks.map((rk, i) => (
                  <div key={i} className="text-[11px] text-[var(--wt-text)]">· {rk}</div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Structural Code Health Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Panel className="p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--wt-text)]">
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[var(--wt-blue)]" aria-hidden="true" /> Circular Import Chains
            </span>
            <span className="font-mono">{snapshot.discoveryDiagnostics.circularChains.length}</span>
          </div>
          {snapshot.discoveryDiagnostics.circularChains.length === 0 ? (
            <div className="text-[11px] text-[#166534] dark:text-[#22C55E]">0 siklus import terdeteksi.</div>
          ) : (
            <ul className="space-y-1 text-[11px] font-mono text-[var(--wt-muted)] max-h-36 overflow-y-auto">
              {snapshot.discoveryDiagnostics.circularChains.map((c, idx) => (
                <li key={idx} className="break-all">{c.join(' -> ')}</li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--wt-text)]">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" /> Broken Relative Imports
            </span>
            <span className="font-mono">{snapshot.discoveryDiagnostics.brokenImports.length}</span>
          </div>
          {snapshot.discoveryDiagnostics.brokenImports.length === 0 ? (
            <div className="text-[11px] text-[#166534] dark:text-[#22C55E]">0 import relatif yang rusak.</div>
          ) : (
            <ul className="space-y-1 text-[11px] font-mono text-[#B91C1C] max-h-36 overflow-y-auto">
              {snapshot.discoveryDiagnostics.brokenImports.map((b, idx) => (
                <li key={idx}>{b.file} -&gt; {b.specifier}</li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--wt-text)]">
            <span className="inline-flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-[var(--wt-muted)]" aria-hidden="true" /> Static Orphan Candidates
            </span>
            <span className="font-mono">{snapshot.discoveryDiagnostics.orphanCandidates.length}</span>
          </div>
          <ul className="space-y-1 text-[11px] font-mono text-[var(--wt-muted)] max-h-36 overflow-y-auto">
            {snapshot.discoveryDiagnostics.orphanCandidates.slice(0, 20).map((f) => (
              <li key={f} className="truncate">{f}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function ImpactGroup({
  title,
  items,
  mono = false,
  onClickItem,
}: {
  title: string;
  items: string[];
  mono?: boolean;
  onClickItem?: (id: string) => void;
}) {
  return (
    <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
      <div className="text-[10.5px] font-semibold uppercase text-[var(--wt-muted)]">{title}</div>
      {items.length === 0 ? (
        <div className="text-[11px] text-[var(--wt-muted)]">Tidak ada.</div>
      ) : (
        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
          {items.map((item) =>
            onClickItem ? (
              <button
                key={item}
                type="button"
                onClick={() => onClickItem(item)}
                className="px-1.5 py-0.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] hover:border-[var(--wt-blue)] font-mono text-[10.5px] text-[var(--wt-blue)]"
              >
                {item}
              </button>
            ) : (
              <span
                key={item}
                className={`text-[11px] text-[var(--wt-text)] ${mono ? 'font-mono' : ''}`}
              >
                · {item}
              </span>
            )
          )}
        </div>
      )}
    </div>
  );
}
