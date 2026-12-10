import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  ExternalLink,
  GitBranch,
  Layers,
  Loader2,
  Maximize2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import type { AuditDiscoveryResponse } from '../components/audit/auditTypes.ts';
import {
  MetricStrip,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
} from '../components/ui/TerminalPrimitives.tsx';
import { MermaidDiagramCanvas } from '../components/architecture/MermaidDiagramCanvas.tsx';
import {
  ALL_VISUAL_INFOGRAPHICS,
  FRAMEWORK_NODES,
  FRAMEWORK_TIERS,
  MERMAID_WORKFLOWS,
  TECH_STACK_OVERVIEW,
  type MermaidWorkflowSpec,
  type VisualBlueprintSpec,
} from '../data/architectureWorkflowDiagrams.ts';

type PageSubView = 'ALL' | 'AI_GENERATOR' | 'TECH_STACK' | 'MERMAID' | 'GALLERY';
type DiagramDisplayMode = 'MERMAID_SVG' | 'RENDERED_IMAGE';
type GalleryFilter = 'ALL' | VisualBlueprintSpec['category'];

type ArchitectureFocusArea =
  | 'FULL_SYSTEM'
  | 'PORTFOLIO_RISK'
  | 'RESEARCH_WORKBENCH'
  | 'QUANT_PHYSICS'
  | 'PHASE3_DECISION'
  | 'DATA_BACKUP_SECURITY';

interface FocusCatalogItem {
  id: ArchitectureFocusArea;
  title: string;
  subtitle: string;
  relatedRoute: string;
  relatedRouteLabel: string;
}

interface ArchitectureBlueprintResponse {
  appName: string;
  creator: string;
  generatedAt: string;
  metrics: {
    totalModules: number;
    totalSubmodules: number;
    totalUiRoutes: number;
    mappedUiRoutes: number;
    totalApiEndpoints: number;
    totalDbTables: number;
    totalModels: number;
    totalWorkflows: number;
    scannedFiles: number;
    pythonModules: number;
  };
  aiCapabilities: {
    geminiConfigured: boolean;
    externalLlmReady: boolean;
    canGenerateLive: boolean;
    activeProvider: string;
    activeProviderLabel: string;
    activeModel: string;
  };
  focusCatalog: FocusCatalogItem[];
}

interface GeneratedArchitectureResponse {
  generatedAt: string;
  focusArea: ArchitectureFocusArea;
  provider: string;
  modelUsed: string;
  result: {
    title: string;
    subtitle: string;
    narrativeParagraphs: string[];
    architecturalHighlights: string[];
    workflowSteps: Array<{
      step: number;
      title: string;
      actor: string;
      modulePath: string;
      description: string;
    }>;
    mermaidTitle: string;
    mermaidCode: string;
    secondaryMermaidTitle?: string;
    secondaryMermaidCode?: string;
  };
}

const DEFAULT_FOCUS_OPTIONS: FocusCatalogItem[] = [
  {
    id: 'FULL_SYSTEM',
    title: 'Ekosistem Menyeluruh Wealth Management',
    subtitle: 'Alur terpadu React Frontend, Express Gateway, Python Engine, Firestore, Drizzle ORM, dan Google Drive',
    relatedRoute: '/system-atlas',
    relatedRouteLabel: 'Buka System Atlas',
  },
  {
    id: 'PORTFOLIO_RISK',
    title: 'Portofolio, Buku Besar, Simulasi dan Risiko',
    subtitle: 'Transaksi BEI, Average Cost dan FIFO, valuasi XIRR/TWR, Monte Carlo, dan optimasi risiko',
    relatedRoute: '/portfolio',
    relatedRouteLabel: 'Buka Portofolio',
  },
  {
    id: 'RESEARCH_WORKBENCH',
    title: 'Research Workbench 20 Submodul dan Valuasi',
    subtitle: 'Screener, kualitas laba, three-statement forecast, DCF, dan debat tesis bullish melawan bearish',
    relatedRoute: '/research-workbench',
    relatedRouteLabel: 'Buka Research Workbench',
  },
  {
    id: 'QUANT_PHYSICS',
    title: 'Quantitative Lab 15 Submodul dan Physics Surge',
    subtitle: 'Strategy Builder DSL, Zero-Eval AST Sandbox, next-bar backtesting BEI, Walk-Forward, dan ekonofisika',
    relatedRoute: '/quant-lab/backtesting',
    relatedRouteLabel: 'Buka Quant Lab',
  },
  {
    id: 'PHASE3_DECISION',
    title: 'Intelijen Keputusan Phase 3 dan Tata Kelola',
    subtitle: 'Decision Workspace, Digital Twin, Knowledge Graph, Attribution Scorecard, Surveillance, dan Model Risk',
    relatedRoute: '/decision-hub',
    relatedRouteLabel: 'Buka Decision Hub',
  },
  {
    id: 'DATA_BACKUP_SECURITY',
    title: 'Data Intelligence 17 Submodul, PIN Gate dan Google Drive',
    subtitle: 'Audit kualitas data BEI, Domain Event Bus, Firebase Auth, PIN Gate lokal, serta backup penuh Google Drive',
    relatedRoute: '/data-center',
    relatedRouteLabel: 'Buka Data Intelligence',
  },
];

function accentBorderClass(accent: 'blue' | 'positive' | 'warning' | 'negative' | 'neutral'): string {
  if (accent === 'blue') return 'border-[var(--wt-blue)]/45';
  if (accent === 'positive') return 'border-[#16A34A]/45 dark:border-[#22C55E]/45';
  if (accent === 'warning') return 'border-[#D97706]/45 dark:border-[#F59E0B]/45';
  if (accent === 'negative') return 'border-[#DC2626]/45 dark:border-[#FF808B]/45';
  return 'border-[var(--wt-border)]';
}

function accentBadgeTone(
  accent: 'blue' | 'positive' | 'warning' | 'negative' | 'neutral'
): 'info' | 'positive' | 'warning' | 'negative' | 'neutral' {
  if (accent === 'blue') return 'info';
  if (accent === 'positive') return 'positive';
  if (accent === 'warning') return 'warning';
  if (accent === 'negative') return 'negative';
  return 'neutral';
}

export function ArchitectureAndWorkflowsPage() {
  const { apiFetch } = useTerminal();

  const [subView, setSubView] = useState<PageSubView>('ALL');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('ui-shell');
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(MERMAID_WORKFLOWS[0].id);
  const [showAllMermaid, setShowAllMermaid] = useState<boolean>(false);
  const [diagramModeMap, setDiagramModeMap] = useState<Record<string, DiagramDisplayMode>>({});
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('ALL');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [discovery, setDiscovery] = useState<AuditDiscoveryResponse | null>(null);

  // Live Blueprint & AI Architecture Generator state
  const [blueprint, setBlueprint] = useState<ArchitectureBlueprintResponse | null>(null);
  const [focusArea, setFocusArea] = useState<ArchitectureFocusArea>('FULL_SYSTEM');
  const [customQuestion, setCustomQuestion] = useState<string>('');
  const [aiGenerating, setAiGenerating] = useState<boolean>(false);
  const [aiError, setAiError] = useState<{ message: string; requiresSetup?: boolean } | null>(null);
  const [aiResult, setAiResult] = useState<GeneratedArchitectureResponse | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<AuditDiscoveryResponse>('/api/audit/discovery')
      .then((res) => {
        if (active) setDiscovery(res);
      })
      .catch(() => {
        // Non-blocking enrichment
      });

    apiFetch<ArchitectureBlueprintResponse>('/api/architecture/blueprint')
      .then((res) => {
        if (active) setBlueprint(res);
      })
      .catch(() => {
        // Non-blocking enrichment
      });

    return () => {
      active = false;
    };
  }, [apiFetch]);

  const handleGenerateAiArchitecture = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAiGenerating(true);
    setAiError(null);
    try {
      const response = await apiFetch<GeneratedArchitectureResponse>('/api/architecture/generate', {
        method: 'POST',
        body: JSON.stringify({
          focusArea,
          customQuestion: customQuestion.trim() || undefined,
        }),
      });
      setAiResult(response);
    } catch (err) {
      const errObj = err as Error & { status?: number; payload?: { error?: string; message?: string; requiresSetup?: boolean } };
      const msg =
        errObj?.payload?.message ||
        (err instanceof Error ? err.message : 'Gagal menghubungi layanan generator AI arsitektur.');
      const requiresSetup =
        Boolean(errObj?.payload?.requiresSetup) ||
        errObj?.payload?.error === 'AI_GENERATOR_UNAVAILABLE' ||
        /GEMINI_API_KEY|AI_GENERATOR_UNAVAILABLE/i.test(msg);
      setAiError({ message: msg, requiresSetup });
    } finally {
      setAiGenerating(false);
    }
  };

  const focusOptions = blueprint?.focusCatalog?.length ? blueprint.focusCatalog : DEFAULT_FOCUS_OPTIONS;
  const activeFocusMeta = focusOptions.find((f) => f.id === focusArea) ?? focusOptions[0];

  const selectedNode = useMemo(
    () => FRAMEWORK_NODES.find((n) => n.id === selectedNodeId) ?? FRAMEWORK_NODES[0],
    [selectedNodeId]
  );

  const visibleWorkflows = useMemo<MermaidWorkflowSpec[]>(() => {
    if (showAllMermaid) return MERMAID_WORKFLOWS;
    const found = MERMAID_WORKFLOWS.find((w) => w.id === selectedWorkflowId);
    return found ? [found] : [MERMAID_WORKFLOWS[0]];
  }, [selectedWorkflowId, showAllMermaid]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'ALL') return ALL_VISUAL_INFOGRAPHICS;
    return ALL_VISUAL_INFOGRAPHICS.filter((item) => item.category === galleryFilter);
  }, [galleryFilter]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
        setZoomed(false);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % ALL_VISUAL_INFOGRAPHICS.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + ALL_VISUAL_INFOGRAPHICS.length) % ALL_VISUAL_INFOGRAPHICS.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex]);

  const handleDownloadImage = (src: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = src;
    a.download = fileName;
    a.click();
  };

  const liveNodeEvidence = useMemo(() => {
    if (!discovery) return [];
    if (selectedNode.id === 'ui-shell') {
      return [`${discovery.uiRoutes.length} rute UI aktif`, ...discovery.uiRoutes.slice(0, 4)];
    }
    if (selectedNode.id === 'gw-express') {
      return [`${discovery.stack.apiRoutesCount} endpoint API Express`, ...discovery.stack.entryPoints];
    }
    if (selectedNode.id === 'cmp-python' || selectedNode.id === 'cmp-physics') {
      return [`${discovery.pythonFiles.length} modul Python terdeteksi`, ...discovery.pythonFiles.slice(0, 4)];
    }
    if (selectedNode.id === 'cmp-gemini') {
      return [`${discovery.modules.length} modul audit terdaftar`, ...discovery.modules.slice(0, 3).map((m) => m.name)];
    }
    if (selectedNode.id === 'data-drizzle') {
      return [`${discovery.dbTables.length} tabel skema Drizzle`, ...discovery.dbTables.slice(0, 4)];
    }
    if (selectedNode.id === 'data-firestore') {
      return ['Firebase Auth + Firestore', 'Google Drive OAuth Scope drive.file'];
    }
    return [
      `${discovery.stack.scannedFilesCount} file codebase dipindai`,
      ...Object.entries(discovery.stack.runtimeVersions)
        .slice(0, 2)
        .map(([k, v]) => `${k} ${v}`),
    ];
  }, [discovery, selectedNode.id]);

  const activeLightbox = lightboxIndex !== null ? ALL_VISUAL_INFOGRAPHICS[lightboxIndex] : null;

  return (
    <div className="space-y-4 pb-8" data-testid="architecture-workflows-page">
      <PageHeader
        title="Arsitektur Sistem, Workflow AI dan Diagram Mermaid Wealth Management"
        subtitle="Dokumentasi menyeluruh dan generator AI langsung untuk membedah cara kerja aplikasi Wealth Management ciptaan Rio Pratama, mulai dari antarmuka React Frontend, Express API Gateway, Python Quant Engine, Drizzle ORM, Cloud Firestore, hingga Google Drive Backup."
        meta={[
          'Created by Rio Pratama',
          `${MERMAID_WORKFLOWS.length} Diagram Mermaid Interaktif`,
          blueprint
            ? `${blueprint.metrics.totalModules} Modul dan ${blueprint.metrics.totalSubmodules} Submodul`
            : 'Arsitektur 4 Lapisan',
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubView('AI_GENERATOR')}
              className="wt-btn-primary !h-8 !px-3 text-xs"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Generator AI</span>
            </button>
            <Link to="/learning" className="wt-btn-secondary !h-8 !px-3 text-xs">
              <span>Buka Buku Ajar Sistem</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          value={subView}
          onChange={setSubView}
          ariaLabel="Navigasi Seksi Arsitektur dan Workflow"
          options={[
            { value: 'ALL', label: 'Semua (Lengkap)' },
            { value: 'AI_GENERATOR', label: 'Generator AI & Diagram Flow' },
            { value: 'TECH_STACK', label: 'Infografis Tech Stack' },
            { value: 'MERMAID', label: `Diagram Mermaid (${MERMAID_WORKFLOWS.length})` },
            { value: 'GALLERY', label: `Galeri Gambar (${ALL_VISUAL_INFOGRAPHICS.length})` },
          ]}
        />
        <span className="text-[11px] font-mono tabular-nums text-[var(--wt-muted)]">
          Ekspor SVG dan PNG tersedia pada setiap diagram Mermaid
        </span>
      </div>

      <MetricStrip
        columns={6}
        testId="architecture-overview-metrics"
        items={[
          {
            label: 'Frontend SPA',
            value: `${blueprint?.metrics.totalUiRoutes ?? discovery?.uiRoutes.length ?? 40}+ Rute`,
            subValue: 'React 19, Vite 8, ECharts',
            tone: 'neutral',
          },
          {
            label: 'API Gateway',
            value: `${blueprint?.metrics.totalApiEndpoints ?? discovery?.stack.apiRoutesCount ?? 80}+ Endpoint`,
            subValue: 'Express 4, Zod, CORS',
            tone: 'neutral',
          },
          {
            label: 'Python Compute',
            value: `${blueprint?.metrics.pythonModules ?? discovery?.stack.pythonModulesCount ?? 15} Modul`,
            subValue: 'AST DSL Zero-Eval, Physics',
            tone: 'positive',
          },
          {
            label: 'Cloud & DB Layer',
            value: 'Firestore + SQL + Drive',
            subValue: `${blueprint?.metrics.totalDbTables ?? discovery?.dbTables.length ?? 28} tabel Drizzle`,
            tone: 'positive',
          },
          {
            label: 'Mermaid Workflows',
            value: `${MERMAID_WORKFLOWS.length} Siklus`,
            subValue: 'Render SVG & Ekspor PNG',
            tone: 'neutral',
          },
          {
            label: 'Cakupan Modul',
            value: `${blueprint?.metrics.totalModules ?? 28} Modul`,
            subValue: `${blueprint?.metrics.totalSubmodules ?? 76} submodul terpetakan`,
            tone: 'neutral',
          },
        ]}
      />

      {/* SECTION 0: AI ARCHITECTURE & WORKFLOW EXPLANATION + MERMAID FLOW GENERATOR */}
      {(subView === 'ALL' || subView === 'AI_GENERATOR') && (
        <Panel testId="ai-architecture-generator-panel" emphasis="blue">
          <SectionHeader
            title="Generator AI Penjelasan Arsitektur, Cara Kerja dan Diagram Flow Mermaid"
            meta={[
              'Memindai modul, rute, database, dan mesin Python yang hidup di aplikasi ini',
              blueprint?.aiCapabilities.canGenerateLive
                ? `Mesin AI Siap: ${blueprint.aiCapabilities.activeModel}`
                : 'Membutuhkan GEMINI_API_KEY atau Penyedia LLM di Pengaturan',
            ]}
            actions={
              <Link to={activeFocusMeta.relatedRoute} className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                <span>{activeFocusMeta.relatedRouteLabel}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
            }
          />

          <div className="wt-panel-pad space-y-4">
            <p className="text-[13px] text-[var(--wt-text)] leading-[1.76]">
              Bagian ini memungkinkan AI membaca langsung inventori kode nyata Wealth Management yang mencakup modul portofolio, Research Workbench 20 submodul, Quantitative Lab 15 submodul, Data Intelligence 17 submodul, ekosistem Phase 3, serta integrasi backup Google Drive, lalu merangkai penjelasan berbahasa Indonesia yang sederhana, mengalir, persuasif, dan otomatis menggambar diagram flow Mermaid yang sesuai dengan fokus pilihan Anda.
            </p>

            {/* Focus Area Cards */}
            <form onSubmit={handleGenerateAiArchitecture} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {focusOptions.map((opt) => {
                  const isActive = opt.id === focusArea;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFocusArea(opt.id)}
                      aria-pressed={isActive}
                      data-testid={`ai-focus-${opt.id}`}
                      className={`text-left rounded-lg border p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)] ${
                        isActive
                          ? 'border-[var(--wt-blue)] bg-[var(--wt-blue-soft)]'
                          : 'border-[var(--wt-border)] bg-[var(--wt-bg)] hover:bg-[var(--wt-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[var(--wt-text)] leading-snug">
                          {opt.title}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-mono font-semibold text-[var(--wt-blue)] shrink-0">
                            DIPILIH
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--wt-muted)] mt-1 leading-relaxed">
                        {opt.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
                <div className="flex-1 space-y-1">
                  <label
                    htmlFor="ai-arch-custom-question"
                    className="block text-[11px] font-semibold text-[var(--wt-muted)]"
                  >
                    Pertanyaan Tambahan tentang Cara Kerja atau Integrasi Modul (Opsional)
                  </label>
                  <input
                    id="ai-arch-custom-question"
                    type="text"
                    value={customQuestion}
                    onChange={(e) => setCustomQuestion(e.target.value)}
                    placeholder="Contoh: Jelaskan bagaimana alur dari screener Research Workbench menuju simulasi Digital Twin dan backup Google Drive"
                    className="w-full h-9 px-3 rounded-md border border-[var(--wt-border)] bg-[var(--wt-bg)] text-xs text-[var(--wt-text)] placeholder:text-[var(--wt-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={aiGenerating}
                  data-testid="generate-ai-architecture-btn"
                  className="wt-btn-primary !h-9 !px-4 text-xs shrink-0 disabled:opacity-60"
                >
                  {aiGenerating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Menyusun Analisis AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Generate Penjelasan AI &amp; Diagram Flow</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Honest AI Availability / Upstream Error Notice */}
            {aiError && (
              <div
                role="alert"
                data-testid="ai-architecture-error"
                className="rounded-lg border border-[#D97706]/45 bg-[#D97706]/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[var(--wt-text)]">
                      {aiError.requiresSetup
                        ? 'Kunci AI Langsung Belum Aktif di Server atau Pengaturan'
                        : 'Gagal Menghasilkan Penjelasan AI'}
                    </div>
                    <p className="text-[12px] text-[var(--wt-text)] leading-relaxed">{aiError.message}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link to="/settings" className="wt-btn-secondary !h-8 !px-3 text-xs">
                    <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pengaturan AI</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleGenerateAiArchitecture()}
                    className="wt-btn-primary !h-8 !px-3 text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Coba Lagi</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live AI Result Output */}
            {aiResult && (
              <div
                data-testid="ai-architecture-result"
                className="rounded-lg border border-[var(--wt-blue)]/40 bg-[var(--wt-bg)] p-4 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--wt-border)]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusTextBadge label={`Hasil AI Real-Time (${aiResult.modelUsed})`} tone="positive" />
                      <span className="text-[11px] font-mono text-[var(--wt-muted)]">
                        {new Date(aiResult.generatedAt).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[var(--wt-text)] leading-snug">
                      {aiResult.result.title}
                    </h3>
                    <p className="text-[12.5px] text-[var(--wt-muted)] leading-relaxed">
                      {aiResult.result.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleGenerateAiArchitecture()}
                    disabled={aiGenerating}
                    className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Generate Ulang</span>
                  </button>
                </div>

                {/* Primary AI-Generated Mermaid Flow Diagram */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--wt-blue)]">
                    <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{aiResult.result.mermaidTitle}</span>
                  </div>
                  <MermaidDiagramCanvas
                    diagramId={`ai-arch-primary-${aiResult.focusArea}`}
                    title={aiResult.result.mermaidTitle}
                    code={aiResult.result.mermaidCode}
                    exportBaseName={`WealthManagement_AI_Flow_${aiResult.focusArea}`}
                  />
                </div>

                {/* Flowing Persuasive Narrative & Highlights */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 space-y-3 text-[13px] text-[var(--wt-text)] leading-[1.8]">
                    {aiResult.result.narrativeParagraphs.map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>

                  <div className="lg:col-span-5 space-y-3">
                    {aiResult.result.architecturalHighlights.length > 0 && (
                      <div className="rounded-lg border border-[var(--wt-blue)]/35 bg-[var(--wt-blue-soft)] p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--wt-blue)]">
                          <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Pilar Arsitektur Kunci</span>
                        </div>
                        <ul className="space-y-1.5 text-[12px] text-[var(--wt-text)] leading-relaxed">
                          {aiResult.result.architecturalHighlights.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E] shrink-0 mt-1" aria-hidden="true" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiResult.result.workflowSteps.length > 0 && (
                      <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--wt-text)]">
                          <Workflow className="w-3.5 h-3.5 text-[var(--wt-blue)]" aria-hidden="true" />
                          <span>Tahapan Alur Kerja Sistem</span>
                        </div>
                        <ol className="space-y-2">
                          {aiResult.result.workflowSteps.map((st) => (
                            <li
                              key={st.step}
                              className="rounded-md border border-[var(--wt-border)] bg-[var(--wt-bg)] p-2.5 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono font-semibold text-[var(--wt-blue)]">
                                  Langkah {st.step}: {st.title}
                                </span>
                                <StatusTextBadge label={st.actor} tone="info" />
                              </div>
                              <div className="text-[10.5px] font-mono text-[var(--wt-muted)] break-all">
                                {st.modulePath}
                              </div>
                              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">
                                {st.description}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                </div>

                {/* Optional Secondary AI-Generated Mermaid Flow Diagram */}
                {aiResult.result.secondaryMermaidCode && (
                  <div className="space-y-2 pt-2 border-t border-[var(--wt-border)]">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--wt-blue)]">
                      <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{aiResult.result.secondaryMermaidTitle || 'Diagram Alur Lanjutan'}</span>
                    </div>
                    <MermaidDiagramCanvas
                      diagramId={`ai-arch-secondary-${aiResult.focusArea}`}
                      title={aiResult.result.secondaryMermaidTitle || 'Diagram Alur Lanjutan'}
                      code={aiResult.result.secondaryMermaidCode}
                      exportBaseName={`WealthManagement_AI_Secondary_${aiResult.focusArea}`}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* SECTION 1: HIGH-LEVEL TECHNOLOGY STACK INFOGRAPHIC & INTEGRATION NARRATIVE */}
      {(subView === 'ALL' || subView === 'TECH_STACK') && (
        <>
          <Panel testId="tech-stack-infographic-panel" emphasis="blue">
            <SectionHeader
              title={TECH_STACK_OVERVIEW.headline}
              meta={[
                'Infografis Arsitektur 4 Lapisan',
                'Integrasi React Frontend, Express Gateway, Python Engine, Firestore, Drizzle ORM, dan Google Drive',
              ]}
              actions={
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxIndex(0);
                      setZoomed(false);
                    }}
                    className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                  >
                    <Maximize2 className="w-3 h-3" aria-hidden="true" />
                    <span>
                      Perbesar<span className="sr-only"> Infografis Tech Stack</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadImage(
                        TECH_STACK_OVERVIEW.featuredInfographicSrc,
                        TECH_STACK_OVERVIEW.featuredInfographicFileName
                      )
                    }
                    className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Unduh Infografis</span>
                  </button>
                </div>
              }
            />

            <div className="wt-panel-pad space-y-5">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                {/* Visual Infographic Canvas */}
                <div className="xl:col-span-7 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] overflow-hidden flex flex-col">
                  <div className="relative aspect-video bg-[#0B0D13] overflow-hidden group">
                    {!failedImages['featured-tech-stack'] ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxIndex(0);
                          setZoomed(false);
                        }}
                        className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]"
                      >
                        <img
                          src={TECH_STACK_OVERVIEW.featuredInfographicSrc}
                          alt="Infografis Arsitektur Teknologi Wealth Management: Integrasi React Frontend, Express API Gateway, Python Backend Engine, dan Cloud Firestore Data Layer"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, 'featured-tech-stack': true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.01]"
                        />
                        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F172A]/85 text-white text-[10.5px] font-medium border border-white/15">
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Perbesar Infografis<span className="sr-only"> Arsitektur Tech Stack</span>
                          </span>
                        </span>
                      </button>
                    ) : (
                      <div className="w-full h-full p-5 flex flex-col justify-between bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white">
                        <div className="text-xs font-mono text-[#4DB1FF]">
                          Wealth Management 4-Tier Architecture Blueprint (Created by Rio Pratama)
                        </div>
                        <div className="text-sm font-semibold">
                          React 19 Frontend → Express 4 Gateway → Python 3.11 Compute → Firestore, Drizzle &amp; Drive Backup
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="px-3.5 py-2.5 border-t border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wt-muted)]">
                    <span>
                      Aliran data searah melewati gerbang validasi sebelum menyentuh Python atau Database
                    </span>
                    <span className="font-mono">16:9 High-Resolution Architecture Infographic</span>
                  </div>
                </div>

                {/* Persuasive Narrative Explanation */}
                <div className="xl:col-span-5 flex flex-col justify-between gap-3">
                  <p className="text-[13px] text-[var(--wt-text)] leading-[1.76]">
                    {TECH_STACK_OVERVIEW.leadSummary}
                  </p>
                  <div className="space-y-3">
                    {TECH_STACK_OVERVIEW.keyNarratives.map((nar) => (
                      <div
                        key={nar.title}
                        className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3 space-y-1.5"
                      >
                        <h3 className="text-[12.5px] font-semibold text-[var(--wt-blue)] leading-snug">
                          {nar.title}
                        </h3>
                        <p className="text-[12px] text-[var(--wt-text)] leading-[1.7]">{nar.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Integration Bridges Matrix */}
              <div className="space-y-2">
                <h3 className="text-[13px] font-semibold text-[var(--wt-text)]">
                  Jembatan Integrasi dan Batas Keamanan Lintas Teknologi
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {TECH_STACK_OVERVIEW.integrationBridges.map((br) => (
                    <div
                      key={br.id}
                      className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-[var(--wt-text)]">
                        <span>{br.from}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--wt-blue)] shrink-0" aria-hidden="true" />
                        <span className="text-[var(--wt-blue)]">{br.to}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[var(--wt-muted)] bg-[var(--wt-surface)] border border-[var(--wt-border)] rounded px-2 py-1">
                        Protokol: {br.protocol}
                      </div>
                      <div className="text-[11.5px] text-[#065F46] dark:text-[#1FD195] leading-snug">
                        Kontrol Keamanan: {br.securityControl}
                      </div>
                      <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{br.whyItMatters}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          {/* Interactive 4-Tier Component Inspector */}
          <Panel testId="interactive-framework-panel">
            <SectionHeader
              title="Inspektor Interaktif Framework 4 Lapisan (React, Express, Python, Firestore & Drizzle)"
              meta={[
                'Klik blok komponen di kiri untuk melihat berkas kode sumber, jaminan keamanan, dan dependensi hulu hilir',
              ]}
            />
            <div className="wt-panel-pad grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              <div className="xl:col-span-8 space-y-2">
                {FRAMEWORK_TIERS.map((tier, tierIdx) => {
                  const nodes = FRAMEWORK_NODES.filter((n) => n.tier === tier.key);
                  return (
                    <React.Fragment key={tier.key}>
                      <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="text-[12px] font-semibold text-[var(--wt-text)]">
                            {tier.label}
                          </div>
                          <span className="text-[10.5px] font-mono text-[var(--wt-muted)]">
                            {nodes.length} subsistem
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--wt-muted)] leading-snug">{tier.description}</p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {nodes.map((node) => {
                            const isSelected = node.id === selectedNode.id;
                            return (
                              <button
                                key={node.id}
                                type="button"
                                onClick={() => setSelectedNodeId(node.id)}
                                aria-pressed={isSelected}
                                data-testid={`framework-node-${node.id}`}
                                className={`text-left rounded-md border p-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)] ${
                                  isSelected
                                    ? 'bg-[var(--wt-blue-soft)] border-[var(--wt-blue)]'
                                    : `bg-[var(--wt-surface)] hover:bg-[var(--wt-elevated)] ${accentBorderClass(node.accent)}`
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1.5">
                                  <span className="text-[11.5px] font-semibold text-[var(--wt-text)] leading-snug">
                                    {node.title}
                                  </span>
                                  {isSelected && (
                                    <span className="text-[9.5px] font-mono font-semibold text-[var(--wt-blue)] shrink-0">
                                      AKTIF
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-mono text-[var(--wt-muted)] mt-1 leading-snug">
                                  {node.subtitle}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {tierIdx < FRAMEWORK_TIERS.length - 1 && (
                        <div
                          aria-hidden="true"
                          className="flex items-center justify-center py-0.5 text-[10px] font-mono text-[var(--wt-muted)] gap-2"
                        >
                          <span className="h-px flex-1 bg-[var(--wt-border)]" />
                          <span>
                            {tierIdx === 0
                              ? 'HTTPS REST JSON + Firebase Bearer Token + Heartbeat useEngineStatus'
                              : tierIdx === 1
                                ? 'Zod-Validated Payload menuju Subproses Python, Gemini Proxy, dan UWSAE'
                                : 'Cloud Firestore Document Store, Drizzle ORM SQL, dan Google Drive Backup'}
                          </span>
                          <span className="h-px flex-1 bg-[var(--wt-border)]" />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              <aside
                aria-label="Inspektor Komponen Framework"
                className="xl:col-span-4 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3.5 space-y-3"
                data-testid="framework-node-inspector"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--wt-border)]">
                  <div>
                    <div className="text-[10.5px] font-mono text-[var(--wt-blue)]">
                      Inspektor Komponen ({selectedNode.tier})
                    </div>
                    <h3 className="text-[13.5px] font-semibold text-[var(--wt-text)] mt-0.5">
                      {selectedNode.title}
                    </h3>
                  </div>
                  <StatusTextBadge
                    label={selectedNode.tier}
                    tone={accentBadgeTone(selectedNode.accent)}
                  />
                </div>

                <p className="text-[12px] text-[var(--wt-text)] leading-relaxed">{selectedNode.roleSummary}</p>

                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold text-[var(--wt-muted)]">
                    Berkas dan Modul Sumber Utama
                  </div>
                  <div className="space-y-1">
                    {selectedNode.keyPaths.map((p) => (
                      <div
                        key={p}
                        className="text-[10.5px] font-mono text-[var(--wt-text)] bg-[var(--wt-surface)] border border-[var(--wt-border)] rounded px-2 py-1 break-all"
                      >
                        {p}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold text-[var(--wt-muted)]">
                    Jaminan Arsitektur dan Keamanan
                  </div>
                  <ul className="space-y-1">
                    {selectedNode.guarantees.map((g) => (
                      <li
                        key={g}
                        className="text-[11.5px] text-[var(--wt-text)] flex items-start gap-1.5 leading-snug"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--wt-border)]">
                  <div>
                    <div className="text-[10.5px] font-semibold text-[var(--wt-muted)]">Hulu (Upstream)</div>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--wt-text)]">
                      {selectedNode.upstream.map((u) => (
                        <li key={u}>{u}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[10.5px] font-semibold text-[var(--wt-muted)]">Hilir (Downstream)</div>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--wt-text)]">
                      {selectedNode.downstream.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {liveNodeEvidence.length > 0 && (
                  <div className="pt-2 border-t border-[var(--wt-border)] space-y-1">
                    <div className="text-[10.5px] font-semibold text-[var(--wt-muted)]">
                      Bukti Inventori Codebase Terdeteksi
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {liveNodeEvidence.map((item) => (
                        <span
                          key={item}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] text-[var(--wt-text)]"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </Panel>
        </>
      )}

      {/* SECTION 2: COMPREHENSIVE MERMAID DIAGRAMS & PERSUASIVE INDONESIAN WORKFLOW EXPLANATIONS */}
      {(subView === 'ALL' || subView === 'MERMAID') && (
        <section aria-label="Kumpulan Diagram Mermaid Workflow Inti" className="space-y-4">
          <Panel testId="mermaid-workflow-selector-panel">
            <SectionHeader
              title={`Diagram Mermaid Alur Kerja Inti dan Penjelasan Mendalam (${MERMAID_WORKFLOWS.length} Siklus Terpadu)`}
              meta={[
                'Portfolio Pipeline, Quant Backtest, Smart Money Cycle, Full-Stack Integration, Physics Surge, Research Phase 3, Data & Drive Backup, UWSAE Audit',
              ]}
              actions={
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAllMermaid((v) => !v)}
                    className={showAllMermaid ? 'wt-btn-primary !h-7 !px-2.5 text-[11px]' : 'wt-btn-secondary !h-7 !px-2.5 text-[11px]'}
                  >
                    <GitBranch className="w-3 h-3" aria-hidden="true" />
                    <span>{showAllMermaid ? 'Fokus 1 Diagram' : `Tampilkan Semua (${MERMAID_WORKFLOWS.length})`}</span>
                  </button>
                </div>
              }
            />
            {!showAllMermaid && (
              <div className="wt-panel-pad grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {MERMAID_WORKFLOWS.map((wf) => {
                  const active = wf.id === selectedWorkflowId;
                  return (
                    <button
                      key={wf.id}
                      type="button"
                      data-testid={`mermaid-selector-${wf.id}`}
                      onClick={() => setSelectedWorkflowId(wf.id)}
                      aria-pressed={active}
                      className={`text-left rounded-lg border p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)] ${
                        active
                          ? 'border-[var(--wt-blue)] bg-[var(--wt-blue-soft)]'
                          : 'border-[var(--wt-border)] bg-[var(--wt-bg)] hover:bg-[var(--wt-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-[var(--wt-blue)]">
                        <span>{wf.orderLabel}</span>
                        <span>{wf.category}</span>
                      </div>
                      <div className="text-[12px] font-semibold text-[var(--wt-text)] mt-1 leading-snug">
                        {wf.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>

          {visibleWorkflows.map((wf) => {
            const displayMode = diagramModeMap[wf.id] ?? 'MERMAID_SVG';
            const galleryIdx = ALL_VISUAL_INFOGRAPHICS.findIndex((g) => g.imageSrc === wf.renderedImageSrc);

            return (
              <Panel key={wf.id} testId={`mermaid-workflow-card-${wf.id}`}>
                <SectionHeader
                  title={`${wf.orderLabel}: ${wf.title}`}
                  meta={[
                    wf.badgeLabel,
                    wf.category,
                    `Estimasi ${wf.readingMinutes} menit baca`,
                  ]}
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SegmentedControl
                        value={displayMode}
                        onChange={(val) =>
                          setDiagramModeMap((prev) => ({
                            ...prev,
                            [wf.id]: val,
                          }))
                        }
                        ariaLabel={`Mode tampilan visual ${wf.title}`}
                        options={[
                          { value: 'MERMAID_SVG', label: 'Mermaid Live (SVG/PNG)' },
                          { value: 'RENDERED_IMAGE', label: 'Gambar Dokumentasi (16:9)' },
                        ]}
                      />
                      <Link
                        to={wf.relatedRoute}
                        className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                      >
                        <span>{wf.relatedRouteLabel}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </div>
                  }
                />

                <div className="wt-panel-pad space-y-5">
                  <p className="text-[12.5px] text-[var(--wt-muted)] leading-relaxed">{wf.subtitle}</p>

                  {/* Diagram Viewport (Live Mermaid SVG or Rendered 16:9 Infographic Image) */}
                  {displayMode === 'MERMAID_SVG' ? (
                    <MermaidDiagramCanvas
                      diagramId={wf.id}
                      title={wf.title}
                      code={wf.mermaidCode}
                      exportBaseName={wf.renderedFileName.replace(/\.(jpg|png|svg)$/i, '')}
                    />
                  ) : (
                    <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] overflow-hidden">
                      <div className="px-3 py-2 border-b border-[var(--wt-border)] bg-[var(--wt-surface)] flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-[var(--wt-muted)]">
                          Gambar Dokumentasi Resolusi Tinggi ({wf.renderedFileName})
                        </span>
                        <div className="flex items-center gap-1.5">
                          {galleryIdx >= 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setLightboxIndex(galleryIdx);
                                setZoomed(false);
                              }}
                              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                            >
                              <Maximize2 className="w-3 h-3" aria-hidden="true" />
                              <span>
                                Perbesar<span className="sr-only"> {wf.title}</span>
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDownloadImage(wf.renderedImageSrc, wf.renderedFileName)}
                            className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                          >
                            <Download className="w-3 h-3" aria-hidden="true" />
                            <span>Unduh JPG</span>
                          </button>
                        </div>
                      </div>
                      <div className="p-3 sm:p-4 flex justify-center bg-[#F8FAFC] dark:bg-[#0B0D13]">
                        <img
                          src={wf.renderedImageSrc}
                          alt={`Diagram Visual ${wf.title}`}
                          referrerPolicy="no-referrer"
                          className="w-full max-w-4xl rounded border border-[var(--wt-border)] object-contain"
                        />
                      </div>
                    </div>
                  )}

                  {/* Flowing Persuasive Indonesian Explanation */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div className="lg:col-span-7 space-y-3">
                      <h3 className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                        {wf.narrativeTitle}
                      </h3>
                      <div className="space-y-3 text-[13px] text-[var(--wt-text)] leading-[1.78]">
                        {wf.narrativeParagraphs.map((para, pIdx) => (
                          <p key={pIdx}>{para}</p>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-3">
                      <div className="rounded-lg border border-[var(--wt-blue)]/35 bg-[var(--wt-blue-soft)] p-3.5 space-y-1.5">
                        <div className="text-[11px] font-semibold text-[var(--wt-blue)]">
                          Intisari Arsitektur dan Jaminan Logika
                        </div>
                        <p className="text-[12px] text-[var(--wt-text)] leading-relaxed">
                          {wf.architecturalTakeaway}
                        </p>
                      </div>

                      <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--wt-text)]">
                          <Workflow className="w-3.5 h-3.5 text-[var(--wt-blue)]" aria-hidden="true" />
                          <span>Urutan Eksekusi Pipeline</span>
                        </div>
                        <ol className="space-y-2">
                          {wf.stages.map((st) => (
                            <li
                              key={st.step}
                              className={`rounded-md border bg-[var(--wt-surface)] p-2.5 space-y-1 ${accentBorderClass(
                                st.accent
                              )}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono font-semibold text-[var(--wt-blue)]">
                                  Tahap 0{st.step}: {st.title}
                                </span>
                                <StatusTextBadge label={st.actor} tone={accentBadgeTone(st.accent)} />
                              </div>
                              <div className="text-[10.5px] font-mono text-[var(--wt-muted)] break-all">
                                {st.modulePath}
                              </div>
                              <div className="text-[11px] text-[var(--wt-text)]">
                                <span className="font-semibold">Gerbang:</span> {st.gate}
                              </div>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  </div>

                  {/* Compact Specification Matrix Table */}
                  <div className="overflow-x-auto border border-[var(--wt-border)] rounded-lg">
                    <table className="w-full text-left border-collapse text-[11.5px]">
                      <thead className="bg-[var(--wt-elevated)] text-[var(--wt-muted)] border-b border-[var(--wt-border)]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Tahap</th>
                          <th className="py-2 px-3 font-semibold">Aktor / Subsistem</th>
                          <th className="py-2 px-3 font-semibold">Modul dan Berkas Kunci</th>
                          <th className="py-2 px-3 font-semibold">Gerbang Kontrol</th>
                          <th className="py-2 px-3 font-semibold">Keluaran Terverifikasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--wt-border)] bg-[var(--wt-surface)]">
                        {wf.stages.map((st) => (
                          <tr key={st.step} className="hover:bg-[var(--wt-elevated)]/60">
                            <td className="py-2 px-3 font-mono font-semibold text-[var(--wt-blue)] whitespace-nowrap">
                              0{st.step}: {st.title}
                            </td>
                            <td className="py-2 px-3 text-[var(--wt-text)] whitespace-nowrap">{st.actor}</td>
                            <td className="py-2 px-3 font-mono text-[10.5px] text-[var(--wt-muted)]">
                              {st.modulePath}
                            </td>
                            <td className="py-2 px-3 text-[var(--wt-text)]">{st.gate}</td>
                            <td className="py-2 px-3 text-[#065F46] dark:text-[#1FD195]">{st.output}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Panel>
            );
          })}
        </section>
      )}

      {/* SECTION 3: MERGED HIGH-RES VISUAL GALLERY (8 IMAGES FOR DOCUMENTATION) */}
      {(subView === 'ALL' || subView === 'GALLERY') && (
        <Panel testId="visual-blueprints-panel">
          <SectionHeader
            title={`Galeri Lengkap Gambar Dokumentasi, Infografis dan Workflow (${ALL_VISUAL_INFOGRAPHICS.length} Blueprint 16:9)`}
            meta={[
              'Gabungan infografis stack teknologi, diagram workflow Mermaid ter-render, dan blueprint sistem',
              'Klik gambar untuk pratinjau layar penuh atau unduh berkas JPG',
            ]}
            actions={
              <SegmentedControl
                value={galleryFilter}
                onChange={setGalleryFilter}
                ariaLabel="Filter Kategori Galeri Gambar"
                options={[
                  { value: 'ALL', label: `Semua (${ALL_VISUAL_INFOGRAPHICS.length})` },
                  { value: 'Infografis Stack', label: 'Infografis Stack' },
                  { value: 'Mermaid Workflow', label: 'Mermaid Workflow' },
                  { value: 'Framework & Audit', label: 'Framework & Audit' },
                ]}
              />
            }
          />
          <div className="wt-panel-pad grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredGallery.map((bp) => {
              const masterIndex = ALL_VISUAL_INFOGRAPHICS.findIndex((item) => item.id === bp.id);
              const isBroken = Boolean(failedImages[bp.id]);
              return (
                <article
                  key={bp.id}
                  data-testid={`blueprint-card-${bp.id}`}
                  className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-video bg-[var(--wt-elevated)] border-b border-[var(--wt-border)] overflow-hidden group">
                    {!isBroken ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxIndex(masterIndex);
                          setZoomed(false);
                        }}
                        className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]"
                      >
                        <img
                          src={bp.imageSrc}
                          alt={`${bp.title} (${bp.subtitle})`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [bp.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0F172A]/85 text-white text-[10px] font-medium border border-white/15">
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Perbesar<span className="sr-only"> {bp.title}</span>
                          </span>
                        </span>
                      </button>
                    ) : (
                      <div className="w-full h-full p-4 flex flex-col justify-between bg-gradient-to-br from-[#F8FAFC] to-[#E2E8F0] dark:from-[#0F172A] dark:to-[#1E293B]">
                        <div className="flex items-center justify-between">
                          <StatusTextBadge label={bp.category} tone="info" />
                          <Layers className="w-4 h-4 text-[var(--wt-blue)]" aria-hidden="true" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-[var(--wt-text)]">{bp.title}</div>
                          <p className="text-[11px] text-[var(--wt-muted)] mt-1">{bp.subtitle}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[13px] font-semibold text-[var(--wt-text)] leading-snug">
                          {bp.title}
                        </h3>
                        <StatusTextBadge
                          label={bp.category}
                          tone={
                            bp.category === 'Infografis Stack'
                              ? 'info'
                              : bp.category === 'Mermaid Workflow'
                                ? 'positive'
                                : 'neutral'
                          }
                        />
                      </div>
                      <p className="text-[11.5px] text-[var(--wt-muted)] leading-relaxed">{bp.subtitle}</p>
                      <ul className="space-y-1 pt-1">
                        {bp.highlights.map((item) => (
                          <li
                            key={item}
                            className="text-[11px] text-[var(--wt-text)] flex items-start gap-1.5 leading-snug"
                          >
                            <span aria-hidden="true" className="text-[var(--wt-blue)] font-mono mt-0.5">
                              •
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10.5px] text-[var(--wt-muted)]">{bp.scope}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxIndex(masterIndex);
                            setZoomed(false);
                          }}
                          className="wt-btn-secondary !h-7 !px-2 text-[11px]"
                        >
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadImage(bp.imageSrc, bp.fileName)}
                          className="wt-btn-secondary !h-7 !px-2 text-[11px]"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          <span>Unduh</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Attribution Footer */}
      <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wt-muted)]">
        <span className="font-medium text-[var(--wt-text)]">
          Wealth Management Architecture and Workflow Hub
        </span>
        <span className="font-semibold text-[var(--wt-blue)]">Created by Rio Pratama</span>
      </div>

      {/* Lightbox Modal for Full-Screen Infographic / Blueprint Inspection */}
      {activeLightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau diagram ${activeLightbox.title}`}
          data-testid="blueprint-lightbox-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => {
            setLightboxIndex(null);
            setZoomed(false);
          }}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] bg-[var(--wt-surface)] border border-[var(--wt-border)] rounded-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <StatusTextBadge label={activeLightbox.category} tone="info" />
                  <h3 className="text-[13px] sm:text-sm font-semibold text-[var(--wt-text)] truncate">
                    {activeLightbox.title}
                  </h3>
                </div>
                <p className="text-[11px] text-[var(--wt-muted)] truncate mt-0.5">{activeLightbox.subtitle}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null
                        ? 0
                        : (prev - 1 + ALL_VISUAL_INFOGRAPHICS.length) % ALL_VISUAL_INFOGRAPHICS.length
                    )
                  }
                  aria-label="Diagram sebelumnya"
                  className="wt-btn-secondary !h-7 !px-2 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % ALL_VISUAL_INFOGRAPHICS.length
                    )
                  }
                  aria-label="Diagram berikutnya"
                  className="wt-btn-secondary !h-7 !px-2 text-xs"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="wt-btn-secondary !h-7 !px-2.5 text-xs"
                >
                  {zoomed ? <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" /> : <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{zoomed ? 'Fit' : 'Zoom 150%'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadImage(activeLightbox.imageSrc, activeLightbox.fileName)}
                  className="wt-btn-primary !h-7 !px-2.5 text-xs"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unduh</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxIndex(null);
                    setZoomed(false);
                  }}
                  aria-label="Tutup pratinjau"
                  className="wt-btn-secondary !h-7 !px-2 text-xs"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[var(--wt-bg)] p-3 sm:p-4 flex items-center justify-center">
              <img
                src={activeLightbox.imageSrc}
                alt={activeLightbox.title}
                referrerPolicy="no-referrer"
                className={`rounded border border-[var(--wt-border)] transition-all duration-200 ${
                  zoomed ? 'w-[140%] max-w-none' : 'max-w-full max-h-[74vh] object-contain'
                }`}
              />
            </div>

            <div className="px-4 py-2 border-t border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[var(--wt-muted)]">
              <span>{activeLightbox.scope}</span>
              <span className="font-mono">
                {(lightboxIndex ?? 0) + 1} / {ALL_VISUAL_INFOGRAPHICS.length} · Gunakan panah kiri/kanan atau Esc
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
