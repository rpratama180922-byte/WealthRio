import React, { useMemo } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { exportChartDatasetCSV, getChartThemeTokens } from '../../lib/chartEngine.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface FinancialHeatmapProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  xLabels: string[];
  yLabels: string[];
  /** [xIndex, yIndex, value] */
  cells: Array<[number, number, number]>;
  min?: number;
  max?: number;
  valueSuffix?: string;
  valueFormatter?: (value: number) => string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  onCellClick?: (cell: { xLabel: string; yLabel: string; value: number }) => void;
  testId?: string;
}

export function FinancialHeatmap({
  title,
  subtitle,
  badgeText,
  xLabels,
  yLabels,
  cells,
  min,
  max,
  valueSuffix = '',
  valueFormatter,
  height = 290,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Data matriks heatmap belum tersedia.',
  exportFilename = 'WealthTerminal_Heatmap',
  onCellClick,
  testId,
}: FinancialHeatmapProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const { minVal, maxVal } = useMemo(() => {
    if (typeof min === 'number' && typeof max === 'number') {
      return { minVal: min, maxVal: max };
    }
    const vals = cells.map((c) => c[2]).filter((v) => Number.isFinite(v));
    if (vals.length === 0) return { minVal: -10, maxVal: 10 };
    return {
      minVal: min ?? Math.min(...vals),
      maxVal: max ?? Math.max(...vals),
    };
  }, [cells, min, max]);

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 260,
      tooltip: {
        position: 'top',
        formatter: (params: unknown) => {
          const d = (params as { data?: [number, number, number] })?.data;
          if (!d) return '';
          const xl = xLabels[d[0]] ?? '';
          const yl = yLabels[d[1]] ?? '';
          const formatted = valueFormatter ? valueFormatter(d[2]) : `${d[2].toFixed(2)}${valueSuffix}`;
          return `${yl} × ${xl}<br/><b>${formatted}</b>`;
        },
      },
      grid: {
        left: 62,
        right: 18,
        top: 16,
        bottom: 42,
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        splitArea: { show: true, areaStyle: { color: ['transparent', 'transparent'] } },
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      yAxis: {
        type: 'category',
        data: yLabels,
        splitArea: { show: true, areaStyle: { color: ['transparent', 'transparent'] } },
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      visualMap: {
        min: minVal,
        max: maxVal,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        itemWidth: 10,
        itemHeight: 110,
        textStyle: { color: tokens.muted, fontSize: 10 },
        inRange: {
          color: ['#DC2626', '#7F1D1D', tokens.elevated, '#14532D', '#16A34A'],
        },
      },
      series: [
        {
          name: title ?? 'Heatmap',
          type: 'heatmap',
          data: cells,
          label: {
            show: cells.length <= 80,
            fontSize: 10,
            fontFamily: '"JetBrains Mono", monospace',
            color: tokens.text,
            formatter: (params: unknown) => {
              const d = (params as { data?: [number, number, number] })?.data;
              if (!d) return '';
              return valueFormatter ? valueFormatter(d[2]) : `${d[2].toFixed(1)}${valueSuffix}`;
            },
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 6,
              shadowColor: 'rgba(0,0,0,0.35)',
            },
          },
        },
      ],
    };
  }, [xLabels, yLabels, cells, minVal, maxVal, tokens, valueFormatter, valueSuffix, title]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={cells.length === 0}
      emptyMessage={emptyMessage}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Y', 'X', 'Value'],
          cells.map(([xi, yi, v]) => [yLabels[yi] ?? '', xLabels[xi] ?? '', v])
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
          onChartClick={(p) => {
            if (!onCellClick) return;
            const d = p.data as [number, number, number] | undefined;
            if (!d) return;
            onCellClick({
              xLabel: xLabels[d[0]] ?? '',
              yLabel: yLabels[d[1]] ?? '',
              value: d[2],
            });
          }}
        />
      )}
    </ChartShell>
  );
}
