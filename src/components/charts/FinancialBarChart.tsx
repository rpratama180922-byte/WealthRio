import React, { useMemo, useState } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { exportChartDatasetCSV, getChartThemeTokens } from '../../lib/chartEngine.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface BarSeriesInput {
  name: string;
  values: Array<number | null>;
  color?: string;
  stack?: string;
  colorBySign?: boolean;
}

export interface FinancialBarChartProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  categories: string[];
  series: BarSeriesInput[];
  horizontal?: boolean;
  highlightCategory?: string | null;
  valueSuffix?: string;
  valueFormatter?: (value: number) => string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  onBarClick?: (params: { category: string; seriesName: string; value: number; index: number }) => void;
  testId?: string;
}

export function FinancialBarChart({
  title,
  subtitle,
  badgeText,
  categories,
  series,
  horizontal = false,
  highlightCategory = null,
  valueSuffix = '',
  valueFormatter,
  height = 280,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Belum ada data kategori untuk grafik batang.',
  exportFilename = 'WealthTerminal_BarChart',
  onBarClick,
  testId,
}: FinancialBarChartProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);
  const [showLegend, setShowLegend] = useState(series.length > 1);
  const [showGrid, setShowGrid] = useState(true);

  const option = useMemo<EChartsCoreOption>(() => {
    const categoryAxis = {
      type: 'category' as const,
      data: categories,
      axisLine: { lineStyle: { color: tokens.border } },
      axisLabel: {
        color: tokens.muted,
        fontSize: 10,
        interval: 0,
        rotate: !horizontal && categories.length > 8 ? 24 : 0,
      },
    };
    const valueAxis = {
      type: 'value' as const,
      splitLine: { show: showGrid, lineStyle: { color: tokens.gridLine } },
      axisLabel: {
        color: tokens.muted,
        fontSize: 10,
        formatter: (v: number) => (valueFormatter ? valueFormatter(v) : `${v}${valueSuffix}`),
      },
    };

    return {
      animationDuration: 260,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      legend: showLegend
        ? {
            top: 2,
            left: 0,
            textStyle: { color: tokens.muted, fontSize: 10.5 },
          }
        : undefined,
      grid: {
        left: horizontal ? 116 : 52,
        right: 20,
        top: showLegend ? 32 : 16,
        bottom: !horizontal && categories.length > 8 ? 44 : 26,
      },
      xAxis: horizontal ? valueAxis : categoryAxis,
      yAxis: horizontal ? categoryAxis : valueAxis,
      series: series.map((s, sIdx) => {
        const baseColor = s.color ?? tokens.palette[sIdx % tokens.palette.length];
        return {
          name: s.name,
          type: 'bar',
          stack: s.stack,
          barMaxWidth: 26,
          data: s.values.map((val, cIdx) => {
            const cat = categories[cIdx];
            const isHighlighted = !highlightCategory || highlightCategory === cat;
            const num = val ?? 0;
            const resolvedColor = s.colorBySign
              ? num >= 0
                ? tokens.positive
                : tokens.negative
              : baseColor;
            return {
              value: val,
              itemStyle: {
                color: resolvedColor,
                opacity: isHighlighted ? 0.92 : 0.28,
                borderRadius: horizontal
                  ? num >= 0
                    ? [0, 3, 3, 0]
                    : [3, 0, 0, 3]
                  : num >= 0
                    ? [3, 3, 0, 0]
                    : [0, 0, 3, 3],
              },
            };
          }),
        };
      }),
    };
  }, [
    categories,
    series,
    horizontal,
    highlightCategory,
    tokens,
    showLegend,
    showGrid,
    valueFormatter,
    valueSuffix,
  ]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={categories.length === 0 || series.length === 0}
      emptyMessage={emptyMessage}
      showLegendToggle={series.length > 1}
      showLegend={showLegend}
      onToggleLegend={() => setShowLegend((v) => !v)}
      showGridToggle
      showGrid={showGrid}
      onToggleGrid={() => setShowGrid((v) => !v)}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Kategori', ...series.map((s) => s.name)],
          categories.map((cat, idx) => [cat, ...series.map((s) => s.values[idx] ?? '')])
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
            if (!onBarClick) return;
            const index = typeof p.dataIndex === 'number' ? p.dataIndex : -1;
            const category = categories[index];
            if (!category) return;
            const seriesName = typeof p.seriesName === 'string' ? p.seriesName : series[0]?.name ?? '';
            const rawVal =
              typeof p.value === 'object' && p.value !== null
                ? (p.value as { value?: number }).value
                : p.value;
            onBarClick({
              category,
              seriesName,
              value: Number(rawVal ?? 0),
              index,
            });
          }}
        />
      )}
    </ChartShell>
  );
}
