import React, { useState } from 'react';
import {
  Download,
  Maximize2,
  Minimize2,
  RotateCcw,
  Grid3X3,
  Eye,
  Crosshair,
  ZoomIn,
} from 'lucide-react';
import { useIsMobileViewport } from '../../lib/responsiveTerminal.ts';

export interface ChartToolbarAction {
  key: string;
  label: string;
  active?: boolean;
  onClick: () => void;
}

export interface ChartShellProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  showLegendToggle?: boolean;
  showLegend?: boolean;
  onToggleLegend?: () => void;
  showGridToggle?: boolean;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  showCrosshairToggle?: boolean;
  showCrosshair?: boolean;
  onToggleCrosshair?: () => void;
  showZoomToggle?: boolean;
  zoomEnabled?: boolean;
  onToggleZoom?: () => void;
  onResetZoom?: () => void;
  onExportPng?: () => void;
  onExportSvg?: () => void;
  onExportCsv?: () => void;
  allowFullscreen?: boolean;
  chartTypeOptions?: ChartToolbarAction[];
  timeframeOptions?: ChartToolbarAction[];
  extraControls?: React.ReactNode;
  children: (ctx: { isFullscreen: boolean; effectiveHeight: number }) => React.ReactNode;
  className?: string;
  testId?: string;
}

export function ChartShell({
  title,
  subtitle,
  badgeText,
  height = 300,
  mobileHeight,
  loading = false,
  error = null,
  empty = false,
  emptyMessage = 'Belum ada data grafik untuk ditampilkan.',
  onRetry,
  showLegendToggle = false,
  showLegend = true,
  onToggleLegend,
  showGridToggle = false,
  showGrid = true,
  onToggleGrid,
  showCrosshairToggle = false,
  showCrosshair = true,
  onToggleCrosshair,
  showZoomToggle = false,
  zoomEnabled = false,
  onToggleZoom,
  onResetZoom,
  onExportPng,
  onExportSvg,
  onExportCsv,
  allowFullscreen = true,
  chartTypeOptions,
  timeframeOptions,
  extraControls,
  children,
  className = '',
  testId,
}: ChartShellProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isMobile = useIsMobileViewport(768);

  const adaptiveHeight = isMobile
    ? mobileHeight ?? (height >= 320 ? 235 : Math.max(190, Math.round(height * 0.78)))
    : height;

  const fullHeight =
    typeof window !== 'undefined' ? Math.max(360, window.innerHeight - 120) : 560;

  const renderToolbar = (fullscreenMode: boolean) => {
    const hasToolbarControls =
      Boolean(chartTypeOptions?.length) ||
      Boolean(timeframeOptions?.length) ||
      Boolean(extraControls) ||
      showLegendToggle ||
      showGridToggle ||
      showCrosshairToggle ||
      showZoomToggle ||
      Boolean(onResetZoom) ||
      Boolean(onExportPng) ||
      Boolean(onExportSvg) ||
      Boolean(onExportCsv) ||
      allowFullscreen;

    if (!title && !subtitle && !hasToolbarControls) return null;

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--wt-border)]/70">
        {(title || subtitle) && (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h3 className="font-heading text-xs sm:text-sm font-semibold text-[var(--wt-text)] truncate">
                  {title}
                </h3>
              )}
              {badgeText && (
                <span className="font-mono text-[10px] text-[var(--wt-cyan)] whitespace-nowrap">
                  · {badgeText}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[11px] text-[var(--wt-muted)] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          {timeframeOptions && timeframeOptions.length > 0 && (
            <div className="inline-flex items-center p-0.5 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)] gap-0.5">
              {timeframeOptions.map((tf) => (
                <button
                  key={tf.key}
                  type="button"
                  aria-pressed={Boolean(tf.active)}
                  onClick={tf.onClick}
                  className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2 rounded font-mono text-[10px] transition-colors whitespace-nowrap shrink-0 ${
                    tf.active
                      ? 'bg-[var(--wt-blue-fill)] text-white font-semibold'
                      : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          )}

          {chartTypeOptions && chartTypeOptions.length > 0 && (
            <div className="inline-flex items-center p-0.5 rounded bg-[var(--wt-bg)] border border-[var(--wt-border)] gap-0.5">
              {chartTypeOptions.map((ct) => (
                <button
                  key={ct.key}
                  type="button"
                  aria-pressed={Boolean(ct.active)}
                  onClick={ct.onClick}
                  className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2 rounded text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    ct.active
                      ? 'bg-[var(--wt-blue-fill)] text-white'
                      : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                  }`}
                >
                  {ct.label}
                </button>
              ))}
            </div>
          )}

          {extraControls}

          {showLegendToggle && onToggleLegend && (
            <button
              type="button"
              aria-pressed={showLegend}
              onClick={onToggleLegend}
              title="Tampilkan / Sembunyikan Legenda"
              className={`h-6 px-1.5 rounded border text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                showLegend
                  ? 'border-[var(--wt-blue)]/50 bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span className="hidden sm:inline">Legenda</span>
            </button>
          )}

          {showGridToggle && onToggleGrid && (
            <button
              type="button"
              aria-pressed={showGrid}
              onClick={onToggleGrid}
              title="Tampilkan / Sembunyikan Grid"
              className={`h-6 px-1.5 rounded border text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                showGrid
                  ? 'border-[var(--wt-blue)]/50 bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              <Grid3X3 className="w-3 h-3" />
              <span className="hidden sm:inline">Grid</span>
            </button>
          )}

          {showCrosshairToggle && onToggleCrosshair && (
            <button
              type="button"
              aria-pressed={showCrosshair}
              onClick={onToggleCrosshair}
              title="Crosshair / Tooltip Pointer"
              className={`h-6 px-1.5 rounded border text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                showCrosshair
                  ? 'border-[var(--wt-blue)]/50 bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span className="hidden md:inline">Crosshair</span>
            </button>
          )}

          {showZoomToggle && onToggleZoom && (
            <button
              type="button"
              aria-pressed={zoomEnabled}
              onClick={onToggleZoom}
              title="Aktifkan Slider Zoom"
              className={`h-6 px-1.5 rounded border text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                zoomEnabled
                  ? 'border-[var(--wt-blue)]/50 bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              <ZoomIn className="w-3 h-3" />
              <span className="hidden sm:inline">Zoom</span>
            </button>
          )}

          {onResetZoom && (
            <button
              type="button"
              onClick={onResetZoom}
              title="Reset Zoom"
              className="h-6 px-1.5 rounded border border-[var(--wt-border)] text-[10px] text-[var(--wt-muted)] hover:text-[var(--wt-text)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              title="Ekspor Data CSV"
              className="h-6 px-1.5 rounded border border-[var(--wt-border)] font-mono text-[10px] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] whitespace-nowrap shrink-0"
            >
              CSV
            </button>
          )}

          {onExportSvg && (
            <button
              type="button"
              onClick={onExportSvg}
              title="Ekspor Vektor SVG"
              className="h-6 px-1.5 rounded border border-[var(--wt-border)] font-mono text-[10px] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] whitespace-nowrap shrink-0"
            >
              SVG
            </button>
          )}

          {onExportPng && (
            <button
              type="button"
              onClick={onExportPng}
              title="Ekspor Gambar PNG"
              className="h-6 w-6 flex items-center justify-center rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] shrink-0"
            >
              <Download className="w-3 h-3" />
            </button>
          )}

          {allowFullscreen && (
            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              title={fullscreenMode ? 'Tutup Layar Penuh' : 'Layar Penuh'}
              aria-label={fullscreenMode ? 'Tutup Layar Penuh' : 'Buka Layar Penuh'}
              className="h-6 w-6 flex items-center justify-center rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] shrink-0"
            >
              {fullscreenMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderContent = (fullscreenMode: boolean) => {
    const h = fullscreenMode ? fullHeight : adaptiveHeight;

    if (loading) {
      return (
        <div
          role="status"
          aria-busy="true"
          aria-label="Memuat visualisasi data"
          style={{ height: `${h}px` }}
          className="w-full rounded bg-[var(--wt-elevated)]/40 animate-pulse flex items-center justify-center text-[11px] font-mono text-[var(--wt-muted)]"
        >
          Memuat visualisasi data...
        </div>
      );
    }

    if (error) {
      return (
        <div
          style={{ height: `${h}px` }}
          className="w-full rounded border border-[var(--wt-negative)]/30 bg-[var(--wt-negative)]/5 flex flex-col items-center justify-center gap-2 px-4 text-center"
        >
          <p className="text-xs text-[var(--wt-negative)]">{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
              Muat Ulang
            </button>
          )}
        </div>
      );
    }

    if (empty) {
      return (
        <div
          style={{ height: `${h}px` }}
          className="w-full rounded border border-dashed border-[var(--wt-border)] flex items-center justify-center px-4 text-center text-xs text-[var(--wt-muted)]"
        >
          {emptyMessage}
        </div>
      );
    }

    return children({ isFullscreen: fullscreenMode, effectiveHeight: h });
  };

  return (
    <>
      <div data-testid={testId} className={`space-y-2 min-w-0 ${className}`}>
        {renderToolbar(false)}
        {renderContent(false)}
      </div>

      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--wt-bg)] p-3 sm:p-5 flex flex-col gap-3 wt-safe-top wt-safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Visualisasi Layar Penuh'}
        >
          {renderToolbar(true)}
          <div className="flex-1 min-h-0">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
}
