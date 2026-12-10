import React, { useEffect, useId, useRef, useState } from 'react';
import type mermaidType from 'mermaid';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileImage,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

let mermaidInitializedTheme: 'light' | 'dark' | null = null;
let cachedMermaidPromise: Promise<typeof mermaidType> | null = null;

async function getMermaidApi(): Promise<typeof mermaidType> {
  if (!cachedMermaidPromise) {
    cachedMermaidPromise = import('mermaid')
      .then((mod) => mod.default)
      .catch((err) => {
        cachedMermaidPromise = null;
        throw err;
      });
  }
  return cachedMermaidPromise;
}

function ensureMermaidConfigured(mermaidApi: typeof mermaidType, isDark: boolean) {
  const mode = isDark ? 'dark' : 'light';
  if (mermaidInitializedTheme === mode) return;
  mermaidApi.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: isDark ? 'dark' : 'base',
    fontFamily: '"Plus Jakarta Sans", "Manrope", system-ui, sans-serif',
    flowchart: {
      htmlLabels: false,
      useMaxWidth: true,
      curve: 'basis',
      padding: 14,
      nodeSpacing: 36,
      rankSpacing: 44,
    },
    themeVariables: isDark
      ? {
          darkMode: true,
          background: '#0F131D',
          primaryColor: '#1B2338',
          primaryTextColor: '#F1F5F9',
          primaryBorderColor: '#4DB1FF',
          secondaryColor: '#142621',
          secondaryTextColor: '#E2E8F0',
          secondaryBorderColor: '#22C55E',
          tertiaryColor: '#1E2433',
          tertiaryTextColor: '#E2E8F0',
          lineColor: '#4DB1FF',
          textColor: '#F1F5F9',
          mainBkg: '#141824',
          nodeBorder: '#4DB1FF',
          clusterBkg: '#111622',
          clusterBorder: '#2D374E',
          edgeLabelBackground: '#141824',
          fontSize: '13px',
        }
      : {
          darkMode: false,
          background: '#FFFFFF',
          primaryColor: '#EEF2FF',
          primaryTextColor: '#0F172A',
          primaryBorderColor: '#0064D9',
          secondaryColor: '#ECFDF5',
          secondaryTextColor: '#064E3B',
          secondaryBorderColor: '#059669',
          tertiaryColor: '#F8FAFC',
          tertiaryTextColor: '#0F172A',
          lineColor: '#0064D9',
          textColor: '#0F172A',
          mainBkg: '#FFFFFF',
          nodeBorder: '#0064D9',
          clusterBkg: '#F8FAFC',
          clusterBorder: '#CBD5E1',
          edgeLabelBackground: '#FFFFFF',
          fontSize: '13px',
        },
  });
  mermaidInitializedTheme = mode;
}

export function MermaidDiagramCanvas({
  diagramId,
  title,
  code,
  exportBaseName,
}: {
  diagramId: string;
  title: string;
  code: string;
  exportBaseName: string;
}) {
  const reactUniqueId = useId().replace(/[:]/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [showSource, setShowSource] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [exportingPng, setExportingPng] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function renderDiagram() {
      try {
        setRenderError(null);
        const mermaidApi = await getMermaidApi();
        if (cancelled) return;
        ensureMermaidConfigured(mermaidApi, isDark);
        const renderKey = `mmd_${diagramId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${reactUniqueId}_${
          isDark ? 'd' : 'l'
        }_${retryToken}`;
        const { svg } = await mermaidApi.render(renderKey, code);
        if (cancelled) return;
        setSvgMarkup(svg);

        if (containerRef.current) {
          const xmlDoc = new DOMParser().parseFromString(svg, 'image/svg+xml');
          let svgEl: Element | null =
            xmlDoc.documentElement?.nodeName.toLowerCase() === 'svg'
              ? xmlDoc.documentElement
              : null;

          if (!svgEl) {
            const htmlDoc = new DOMParser().parseFromString(svg, 'text/html');
            svgEl = htmlDoc.body.querySelector('svg');
          }

          if (svgEl) {
            svgEl.setAttribute('role', 'img');
            svgEl.setAttribute('aria-label', `Diagram Mermaid: ${title}`);
            svgEl.removeAttribute('width');
            (svgEl as SVGElement).style.width = 'auto';
            (svgEl as SVGElement).style.maxWidth = '100%';
            (svgEl as SVGElement).style.height = 'auto';
            (svgEl as SVGElement).style.maxHeight = '620px';
            (svgEl as SVGElement).style.display = 'block';
            const imported = document.importNode(svgEl, true);
            containerRef.current.replaceChildren(imported);
          } else {
            setRenderError('Elemen SVG hasil render Mermaid tidak valid.');
          }
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Gagal merender diagram Mermaid.');
        }
      }
    }
    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, diagramId, isDark, reactUniqueId, retryToken, title]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportBaseName}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = async () => {
    if (!containerRef.current) return;
    const svgEl = containerRef.current.querySelector('svg');
    if (!svgEl) return;

    setExportingPng(true);
    try {
      const cloned = svgEl.cloneNode(true) as SVGSVGElement;
      const viewBox = cloned.viewBox?.baseVal;
      const bbox = svgEl.getBoundingClientRect();
      const width = Math.max(800, Math.round(viewBox?.width || bbox.width || 1200));
      const height = Math.max(420, Math.round(viewBox?.height || bbox.height || 680));

      cloned.setAttribute('width', String(width));
      cloned.setAttribute('height', String(height));
      cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

      const serialized = new XMLSerializer().serializeToString(cloned);
      const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            const scale = 2;
            const canvas = document.createElement('canvas');
            canvas.width = width * scale;
            canvas.height = height * scale;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas context unavailable'));
              return;
            }
            ctx.fillStyle = isDark ? '#0F131D' : '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0, width, height);

            const pngUrl = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `${exportBaseName}_Mermaid.png`;
            a.click();
            resolve();
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = () => reject(new Error('SVG rasterization failed'));
        img.src = svgUrl;
      });
    } catch {
      handleDownloadSvg();
    } finally {
      setExportingPng(false);
    }
  };

  return (
    <div
      className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] overflow-hidden"
      data-testid={`mermaid-canvas-${diagramId}`}
    >
      {/* Toolbar */}
      <div className="px-3 py-2 border-b border-[var(--wt-border)] bg-[var(--wt-surface)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--wt-muted)]">
          <span>Mermaid Live Vector Render</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
            aria-label={`Perkecil diagram ${title}`}
            className="wt-btn-secondary !h-7 !px-2 text-[11px]"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label={`Reset zoom diagram ${title}`}
            className="wt-btn-secondary !h-7 !px-2 text-[11px]"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.75, Number((z + 0.15).toFixed(2))))}
            aria-label={`Perbesar diagram ${title}`}
            className="wt-btn-secondary !h-7 !px-2 text-[11px]"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showSource ? 'Tutup Kode' : 'Kode Mermaid'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Tersalin' : 'Salin .mmd'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSvg}
            disabled={!svgMarkup}
            className="wt-btn-secondary !h-7 !px-2.5 text-[11px] disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>SVG</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={!svgMarkup || exportingPng}
            className="wt-btn-primary !h-7 !px-2.5 text-[11px] disabled:opacity-50"
          >
            <FileImage className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exportingPng ? 'Merender...' : 'Render PNG'}</span>
          </button>
        </div>
      </div>

      {/* Rendered SVG Canvas */}
      <div className="p-3 sm:p-5 overflow-x-auto bg-white dark:bg-[#0F131D]">
        {renderError ? (
          <div className="p-4 rounded border border-[#DC2626]/40 bg-[#DC2626]/5 text-xs text-[#B91C1C] dark:text-[#F87171] flex flex-wrap items-center justify-between gap-2">
            <span>Gagal merender diagram Mermaid: {renderError}</span>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Muat Ulang Diagram</span>
            </button>
          </div>
        ) : (
          <div
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
            className="transition-transform duration-150 min-w-[540px]"
          >
            <div ref={containerRef} className="flex justify-center" />
          </div>
        )}
      </div>

      {/* Optional Mermaid Source Code Drawer */}
      {showSource && (
        <div className="border-t border-[var(--wt-border)] bg-[var(--wt-surface)] p-3">
          <div className="text-[10.5px] font-semibold text-[var(--wt-muted)] mb-1.5">
            Definisi Sintaks Mermaid (.mmd)
          </div>
          <pre className="p-3 rounded-md border border-[var(--wt-border)] bg-[var(--wt-bg)] text-[11px] font-mono text-[var(--wt-text)] overflow-x-auto leading-relaxed">
            {code}
          </pre>
        </div>
      )}
    </div>
  );
}
