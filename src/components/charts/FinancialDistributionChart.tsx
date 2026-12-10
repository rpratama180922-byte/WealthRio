import React, { useMemo } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  buildHistogramBins,
  exportChartDatasetCSV,
  getChartThemeTokens,
} from '../../lib/chartEngine.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface FinancialDistributionChartProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  values: number[];
  binCount?: number;
  xSuffix?: string;
  seriesLabel?: string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  testId?: string;
}

export function FinancialDistributionChart({
  title,
  subtitle,
  badgeText,
  values,
  binCount = 16,
  xSuffix = '%',
  seriesLabel = 'Frekuensi',
  height = 260,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Data distribusi sampel belum mencukupi.',
  exportFilename = 'WealthTerminal_Distribution',
  testId,
}: FinancialDistributionChartProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const bins = useMemo(() => buildHistogramBins(values, binCount), [values, binCount]);

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 260,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [];
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? -1;
          const b = bins[idx];
          if (!b) return '';
          return `Rentang: ${b.start.toFixed(2)}${xSuffix} .. ${b.end.toFixed(2)}${xSuffix}<br/>Jumlah: ${b.count} (${b.frequencyPct}%)`;
        },
      },
      grid: { left: 46, right: 16, top: 18, bottom: 32 },
      xAxis: {
        type: 'category',
        data: bins.map((b) => `${b.midpoint.toFixed(1)}${xSuffix}`),
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: tokens.gridLine } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      series: [
        {
          name: seriesLabel,
          type: 'bar',
          barMaxWidth: 26,
          data: bins.map((b) => ({
            value: b.count,
            itemStyle: {
              color: b.midpoint >= 0 ? tokens.positive : tokens.negative,
              opacity: 0.85,
              borderRadius: [3, 3, 0, 0],
            },
          })),
        },
      ],
    };
  }, [bins, tokens, xSuffix, seriesLabel]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={bins.length === 0}
      emptyMessage={emptyMessage}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Bin_Start', 'Bin_End', 'Midpoint', 'Count', 'Frequency_%'],
          bins.map((b) => [b.start.toFixed(3), b.end.toFixed(3), b.midpoint.toFixed(3), b.count, b.frequencyPct])
        )
      }
      testId={testId}
    >
      {({ effectiveHeight }) => (
        <EChartBox
          option={option}
          height={effectiveHeight}
          allowFullscreen={false}
          allowSvgExport
          exportFilename={exportFilename}
        />
      )}
    </ChartShell>
  );
}
