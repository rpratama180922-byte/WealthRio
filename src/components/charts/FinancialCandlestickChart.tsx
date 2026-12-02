import React from 'react';
import type { ChartRangeKey } from '../../lib/responsiveTerminal.ts';
import { LightweightPriceChart, type LWBar } from '../ui/TerminalPrimitives.tsx';

export interface FinancialCandlestickChartProps {
  title?: string;
  subtitle?: string;
  bars: LWBar[];
  chartType?: 'candlestick' | 'ohlc' | 'line' | 'area';
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  overlays?: {
    sma20?: Array<number | null>;
    sma50?: Array<number | null>;
    sma200?: Array<number | null>;
    bbUpper?: Array<number | null>;
    bbLower?: Array<number | null>;
    vwap?: Array<number | null>;
  };
  horizontalLines?: Array<{ price: number; label: string; color: string }>;
  comparisonSeries?: Array<{
    symbol: string;
    color: string;
    bars: Array<{ date: string; close: number }>;
  }>;
  showControls?: boolean;
  allowModeToggle?: boolean;
  defaultRange?: ChartRangeKey;
  syncGroupId?: string;
  exportFilename?: string;
  testId?: string;
}

export function FinancialCandlestickChart({
  title,
  subtitle,
  bars,
  chartType = 'candlestick',
  height = 380,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Data harga historis OHLCV belum tersedia.',
  overlays,
  horizontalLines,
  comparisonSeries,
  showControls = true,
  allowModeToggle = true,
  defaultRange = '6M',
  syncGroupId = 'primary',
  exportFilename,
  testId,
}: FinancialCandlestickChartProps) {
  if (loading) {
    return (
      <div
        style={{ height: `${height}px` }}
        className="w-full rounded bg-[var(--wt-elevated)]/40 animate-pulse flex items-center justify-center text-[11px] font-mono text-[var(--wt-muted)]"
      >
        Memuat grafik harga candlestick...
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{ height: `${height}px` }}
        className="w-full rounded border border-[var(--wt-negative)]/30 bg-[var(--wt-negative)]/5 flex items-center justify-center px-4 text-xs text-[var(--wt-negative)]"
      >
        {error}
      </div>
    );
  }

  if (bars.length === 0) {
    return (
      <div
        style={{ height: `${height}px` }}
        className="w-full rounded border border-dashed border-[var(--wt-border)] flex items-center justify-center px-4 text-xs text-[var(--wt-muted)]"
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-2 min-w-0">
      {(title || subtitle) && (
        <div className="min-w-0">
          {title && (
            <h3 className="font-heading text-xs sm:text-sm font-semibold text-[var(--wt-text)] truncate">
              {title}
            </h3>
          )}
          {subtitle && (
            <p className="text-[11px] text-[var(--wt-muted)] truncate">{subtitle}</p>
          )}
        </div>
      )}
      <LightweightPriceChart
        bars={bars}
        chartType={chartType}
        height={height}
        mobileHeight={mobileHeight}
        overlays={overlays}
        horizontalLines={horizontalLines}
        comparisonSeries={comparisonSeries}
        showControls={showControls}
        allowModeToggle={allowModeToggle}
        defaultRange={defaultRange}
        syncGroupId={syncGroupId}
        exportFilename={exportFilename}
        testId={testId}
      />
    </div>
  );
}
