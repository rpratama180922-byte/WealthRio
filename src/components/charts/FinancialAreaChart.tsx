import React, { useMemo, useState } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  downsampleLTTB,
  exportChartDatasetCSV,
  getChartThemeTokens,
} from '../../lib/chartEngine.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface FinancialAreaChartProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  labels: string[];
  values: Array<number | null>;
  seriesName?: string;
  tone?: 'primary' | 'positive' | 'negative' | 'warning';
  yAxisSuffix?: string;
  yAxisFormatter?: (value: number) => string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  testId?: string;
}

export function FinancialAreaChart({
  title,
  subtitle,
  badgeText,
  labels,
  values,
  seriesName = 'Nilai',
  tone = 'primary',
  yAxisSuffix = '',
  yAxisFormatter,
  height = 240,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Belum ada data area untuk ditampilkan.',
  exportFilename = 'WealthTerminal_AreaChart',
  testId,
}: FinancialAreaChartProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);
  const [showGrid, setShowGrid] = useState(true);
  const [zoomEnabled, setZoomEnabled] = useState(false);

  const sampled = useMemo(() => {
    if (labels.length <= 600) {
      return { labels, values };
    }
    const pts = labels.map((label, idx) => ({
      idx,
      label,
      val: values[idx] ?? 0,
    }));
    const kept = downsampleLTTB(
      pts,
      600,
      (p) => p.idx,
      (p) => (typeof p.val === 'number' && Number.isFinite(p.val) ? p.val : 0)
    );
    return {
      labels: kept.map((k) => k.label),
      values: kept.map((k) => values[k.idx] ?? null),
    };
  }, [labels, values]);

  const accentColor =
    tone === 'negative'
      ? tokens.negative
      : tone === 'positive'
        ? tokens.positive
        : tone === 'warning'
          ? tokens.warning
          : tokens.primary;

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 260,
      tooltip: { trigger: 'axis' },
      grid: {
        left: 52,
        right: 16,
        top: 16,
        bottom: zoomEnabled ? 50 : 26,
      },
      xAxis: {
        type: 'category',
        data: sampled.labels,
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        splitLine: { show: showGrid, lineStyle: { color: tokens.gridLine } },
        axisLabel: {
          color: tokens.muted,
          fontSize: 10,
          formatter: (v: number) => (yAxisFormatter ? yAxisFormatter(v) : `${v}${yAxisSuffix}`),
        },
      },
      dataZoom: zoomEnabled
        ? [
            { type: 'inside', xAxisIndex: 0 },
            {
              type: 'slider',
              xAxisIndex: 0,
              height: 16,
              bottom: 6,
              borderColor: tokens.border,
            },
          ]
        : undefined,
      series: [
        {
          name: seriesName,
          type: 'line',
          showSymbol: false,
          lineStyle: { width: 1.8, color: accentColor },
          itemStyle: { color: accentColor },
          areaStyle: {
            color: accentColor,
            opacity: tone === 'negative' ? 0.22 : 0.16,
          },
          data: sampled.values,
        },
      ],
    };
  }, [sampled, tokens, showGrid, zoomEnabled, seriesName, accentColor, tone, yAxisFormatter, yAxisSuffix]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={labels.length === 0 || values.length === 0}
      emptyMessage={emptyMessage}
      showGridToggle
      showGrid={showGrid}
      onToggleGrid={() => setShowGrid((v) => !v)}
      showZoomToggle
      zoomEnabled={zoomEnabled}
      onToggleZoom={() => setZoomEnabled((v) => !v)}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Periode', seriesName],
          labels.map((lbl, i) => [lbl, values[i] ?? ''])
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
