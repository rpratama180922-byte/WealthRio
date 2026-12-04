import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Data, Layout, Config, PlotlyHTMLElement } from 'plotly.js-dist-min';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { getChartThemeTokens, downloadSvgString } from '../../lib/chartEngine.ts';
import { ChartShell } from './ChartShell.tsx';

type PlotlyModule = typeof import('plotly.js-dist-min');

let plotlyLoader: Promise<PlotlyModule> | null = null;
function loadPlotly(): Promise<PlotlyModule> {
  if (!plotlyLoader) {
    plotlyLoader = import('plotly.js-dist-min');
  }
  return plotlyLoader;
}

export interface PlotlyChartBoxProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  data: Data[];
  layout?: Partial<Layout>;
  config?: Partial<Config>;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  exportFilename?: string;
  onExportCsv?: () => void;
  onPointClick?: (point: { x?: unknown; y?: unknown; z?: unknown; text?: string; pointIndex?: number }) => void;
  testId?: string;
}

export function PlotlyChartBox({
  title,
  subtitle,
  badgeText = 'Plotly Quant Engine',
  data,
  layout,
  config,
  height = 330,
  mobileHeight,
  loading = false,
  error = null,
  empty = false,
  emptyMessage = 'Data kuantitatif tidak tersedia untuk divisualisasikan.',
  exportFilename = 'WealthTerminal_Quant_Plotly',
  onExportCsv,
  onPointClick,
  testId,
}: PlotlyChartBoxProps) {
  const { theme } = useTerminal();
  const isDark = theme === 'dark';
  const tokens = useMemo(() => getChartThemeTokens(isDark ? 'dark' : 'light'), [isDark]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullContainerRef = useRef<HTMLDivElement | null>(null);
  const plotlyRef = useRef<PlotlyModule | null>(null);
  const onClickRef = useRef(onPointClick);

  const [showLegend, setShowLegend] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    onClickRef.current = onPointClick;
  }, [onPointClick]);

  const themedLayout = useMemo<Partial<Layout>>(() => {
    const baseAxis = {
      gridcolor: showGrid ? tokens.gridLine : 'transparent',
      zerolinecolor: tokens.border,
      linecolor: tokens.border,
      tickfont: {
        color: tokens.muted,
        family: '"JetBrains Mono", monospace',
        size: 10,
      },
      title: {
        font: {
          color: tokens.muted,
          family: '"Plus Jakarta Sans", sans-serif',
          size: 11,
        },
      },
    };

    const rawLayout = (layout ?? {}) as Record<string, unknown>;
    const mergedScene = rawLayout.scene
      ? {
          bgcolor: 'rgba(0,0,0,0)',
          xaxis: {
            gridcolor: tokens.border,
            backgroundcolor: 'rgba(0,0,0,0)',
            color: tokens.muted,
            ...((rawLayout.scene as Record<string, unknown>).xaxis as Record<string, unknown> | undefined),
          },
          yaxis: {
            gridcolor: tokens.border,
            backgroundcolor: 'rgba(0,0,0,0)',
            color: tokens.muted,
            ...((rawLayout.scene as Record<string, unknown>).yaxis as Record<string, unknown> | undefined),
          },
          zaxis: {
            gridcolor: tokens.border,
            backgroundcolor: 'rgba(0,0,0,0)',
            color: tokens.muted,
            ...((rawLayout.scene as Record<string, unknown>).zaxis as Record<string, unknown> | undefined),
          },
          ...(rawLayout.scene as Record<string, unknown>),
        }
      : undefined;

    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;

    return {
      autosize: true,
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      showlegend: showLegend,
      font: {
        color: tokens.text,
        family: '"Plus Jakarta Sans", sans-serif',
        size: isNarrow ? 10 : 11,
      },
      legend: {
        orientation: 'h',
        y: 1.12,
        x: 0,
        font: { color: tokens.muted, size: isNarrow ? 9.5 : 10 },
        bgcolor: 'rgba(0,0,0,0)',
      },
      hoverlabel: {
        bgcolor: tokens.elevated,
        bordercolor: tokens.border,
        font: { color: tokens.text, family: '"JetBrains Mono", monospace', size: 11 },
      },
      margin: isNarrow ? { t: 24, r: 10, b: 36, l: 38 } : { t: 28, r: 16, b: 42, l: 50 },
      xaxis: { ...baseAxis, ...(rawLayout.xaxis as Record<string, unknown> | undefined) },
      yaxis: { ...baseAxis, ...(rawLayout.yaxis as Record<string, unknown> | undefined) },
      ...layout,
      ...(mergedScene ? { scene: mergedScene as Layout['scene'] } : {}),
    };
  }, [layout, tokens, showLegend, showGrid]);

  const mergedConfig = useMemo<Partial<Config>>(
    () => ({
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d', 'sendChartToCloud'],
      ...config,
    }),
    [config]
  );

  useEffect(() => {
    if (loading || error || empty || data.length === 0) return;
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    let obs: ResizeObserver | null = null;
    let attachedEl: PlotlyHTMLElement | null = null;

    loadPlotly()
      .then(async (Plotly) => {
        if (cancelled || !el) return;
        plotlyRef.current = Plotly;
        await Plotly.react(el, data, { ...themedLayout, datarevision: revision }, mergedConfig);
        attachedEl = el as unknown as PlotlyHTMLElement;
        if (typeof attachedEl.on === 'function') {
          attachedEl.on('plotly_click', (ev: unknown) => {
            const first = (ev as { points?: Array<Record<string, unknown>> })?.points?.[0];
            if (first && onClickRef.current) {
              onClickRef.current({
                x: first.x,
                y: first.y,
                z: first.z,
                text: typeof first.text === 'string' ? first.text : undefined,
                pointIndex: typeof first.pointIndex === 'number' ? first.pointIndex : undefined,
              });
            }
          });
        }
        obs = new ResizeObserver(() => {
          if (cancelled || !el.isConnected || el.offsetParent === null || el.clientWidth <= 0 || el.clientHeight <= 0) {
            return;
          }
          try {
            Plotly.Plots.resize(el);
          } catch {
            // ignore transient resize errors during unmount/tab transitions
          }
        });
        obs.observe(el);
        setRenderError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Gagal memuat Plotly engine.');
        }
      });

    return () => {
      cancelled = true;
      obs?.disconnect();
      if (plotlyRef.current && el) {
        try {
          plotlyRef.current.purge(el);
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [data, themedLayout, mergedConfig, loading, error, empty, revision]);

  const handleExportPng = async () => {
    const target = fullContainerRef.current ?? containerRef.current;
    if (!target || !plotlyRef.current) return;
    try {
      await plotlyRef.current.downloadImage(target, {
        format: 'png',
        filename: `${exportFilename}_${new Date().toISOString().slice(0, 10)}`,
        width: 1200,
        height: 700,
      });
    } catch {
      // ignore export failure
    }
  };

  const handleExportSvg = async () => {
    const target = fullContainerRef.current ?? containerRef.current;
    if (!target || !plotlyRef.current) return;
    try {
      const svgUrl = await plotlyRef.current.toImage(target, {
        format: 'svg',
        width: 1200,
        height: 700,
      });
      if (svgUrl.startsWith('data:image/svg+xml')) {
        const raw = decodeURIComponent(svgUrl.split(',')[1] ?? '');
        downloadSvgString(raw, `${exportFilename}_${new Date().toISOString().slice(0, 10)}.svg`);
      }
    } catch {
      // ignore export failure
    }
  };

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error ?? renderError}
      empty={empty || data.length === 0}
      emptyMessage={emptyMessage}
      showLegendToggle
      showLegend={showLegend}
      onToggleLegend={() => setShowLegend((v) => !v)}
      showGridToggle
      showGrid={showGrid}
      onToggleGrid={() => setShowGrid((v) => !v)}
      onResetZoom={() => setRevision((r) => r + 1)}
      onExportPng={() => {
        void handleExportPng();
      }}
      onExportSvg={() => {
        void handleExportSvg();
      }}
      onExportCsv={onExportCsv}
      testId={testId}
    >
      {({ isFullscreen, effectiveHeight }) => (
        <PlotlyCanvas
          isFullscreen={isFullscreen}
          effectiveHeight={effectiveHeight}
          normalRef={containerRef}
          fullRef={fullContainerRef}
          data={data}
          layout={themedLayout}
          config={mergedConfig}
        />
      )}
    </ChartShell>
  );
}

function PlotlyCanvas({
  isFullscreen,
  effectiveHeight,
  normalRef,
  fullRef,
  data,
  layout,
  config,
}: {
  isFullscreen: boolean;
  effectiveHeight: number;
  normalRef: React.RefObject<HTMLDivElement | null>;
  fullRef: React.RefObject<HTMLDivElement | null>;
  data: Data[];
  layout: Partial<Layout>;
  config: Partial<Config>;
}) {
  useEffect(() => {
    if (!isFullscreen || !fullRef.current) return;
    const el = fullRef.current;
    let cancelled = false;
    let mod: PlotlyModule | null = null;
    loadPlotly().then((Plotly) => {
      if (cancelled || !el) return;
      mod = Plotly;
      void Plotly.react(el, data, layout, config);
    });
    return () => {
      cancelled = true;
      if (mod && el) {
        try {
          mod.purge(el);
        } catch {
          // ignore
        }
      }
    };
  }, [isFullscreen, fullRef, data, layout, config]);

  if (isFullscreen) {
    return <div ref={fullRef} style={{ width: '100%', height: `${effectiveHeight}px` }} />;
  }
  return <div ref={normalRef} style={{ width: '100%', height: `${effectiveHeight}px` }} />;
}
