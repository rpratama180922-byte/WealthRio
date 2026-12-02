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

export interface LineSeriesInput {
  name: string;
  values: Array<number | null>;
  color?: string;
  dashed?: boolean;
  areaFill?: boolean;
  yAxisIndex?: number;
}

export interface FinancialLineChartProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  labels: string[];
  series: LineSeriesInput[];
  yAxisSuffix?: string;
  yAxisFormatter?: (value: number) => string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  allowZoom?: boolean;
  downsampleThreshold?: number;
  exportFilename?: string;
  onPointClick?: (params: { label: string; seriesName: string; value: number }) => void;
  testId?: string;
}

export function FinancialLineChart({
  title,
  subtitle,
  badgeText,
  labels,
  series,
  yAxisSuffix = '',
  yAxisFormatter,
  height = 290,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Belum ada data deret waktu untuk ditampilkan.',
  allowZoom = true,
  downsampleThreshold = 600,
  exportFilename = 'WealthTerminal_LineChart',
  onPointClick,
  testId,
}: FinancialLineChartProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const [showLegend, setShowLegend] = useState(series.length > 1);
  const [showGrid, setShowGrid] = useState(true);
  const [zoomEnabled, setZoomEnabled] = useState(false);
  const [zoomKey, setZoomKey] = useState(0);

  const sampledData = useMemo(() => {
    if (labels.length <= downsampleThreshold || series.length === 0) {
      return { labels, series };
    }
    const indexed = labels.map((label, idx) => ({
      idx,
      label,
      val: series[0]?.values[idx] ?? 0,
    }));
    const kept = downsampleLTTB(
      indexed,
      downsampleThreshold,
      (p) => p.idx,
      (p) => (typeof p.val === 'number' && Number.isFinite(p.val) ? p.val : 0)
    );
    return {
      labels: kept.map((k) => k.label),
      series: series.map((s) => ({
        ...s,
        values: kept.map((k) => s.values[k.idx] ?? null),
      })),
    };
  }, [labels, series, downsampleThreshold]);

  const option = useMemo<EChartsCoreOption>(() => {
    const hasSecondaryAxis = sampledData.series.some((s) => s.yAxisIndex === 1);
    return {
      animationDuration: 280,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross', lineStyle: { color: tokens.border } },
      },
      legend: showLegend
        ? {
            top: 2,
            left: 0,
            textStyle: { color: tokens.muted, fontSize: 10.5 },
          }
        : undefined,
      grid: {
        left: 52,
        right: hasSecondaryAxis ? 52 : 18,
        top: showLegend ? 32 : 18,
        bottom: zoomEnabled ? 54 : 28,
      },
      xAxis: {
        type: 'category',
        data: sampledData.labels,
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      yAxis: hasSecondaryAxis
        ? [
            {
              type: 'value',
              splitLine: { show: showGrid, lineStyle: { color: tokens.gridLine } },
              axisLabel: {
                color: tokens.muted,
                fontSize: 10,
                formatter: (v: number) =>
                  yAxisFormatter ? yAxisFormatter(v) : `${v}${yAxisSuffix}`,
              },
            },
            {
              type: 'value',
              splitLine: { show: false },
              axisLabel: { color: tokens.muted, fontSize: 10 },
            },
          ]
        : {
            type: 'value',
            splitLine: { show: showGrid, lineStyle: { color: tokens.gridLine } },
            axisLabel: {
              color: tokens.muted,
              fontSize: 10,
              formatter: (v: number) =>
                yAxisFormatter ? yAxisFormatter(v) : `${v}${yAxisSuffix}`,
            },
          },
      dataZoom: zoomEnabled
        ? [
            { type: 'inside', xAxisIndex: 0 },
            {
              type: 'slider',
              xAxisIndex: 0,
              height: 18,
              bottom: 6,
              borderColor: tokens.border,
              textStyle: { color: tokens.muted, fontSize: 10 },
            },
          ]
        : undefined,
      series: sampledData.series.map((s, idx) => {
        const clr = s.color ?? tokens.palette[idx % tokens.palette.length];
        return {
          name: s.name,
          type: 'line',
          yAxisIndex: s.yAxisIndex ?? 0,
          showSymbol: sampledData.labels.length <= 30,
          symbolSize: 5,
          smooth: false,
          lineStyle: {
            width: 2,
            color: clr,
            type: s.dashed ? 'dashed' : 'solid',
          },
          itemStyle: { color: clr },
          areaStyle: s.areaFill ? { color: clr, opacity: 0.14 } : undefined,
          data: s.values,
        };
      }),
    };
  }, [sampledData, tokens, showLegend, showGrid, zoomEnabled, yAxisSuffix, yAxisFormatter, zoomKey]);

  const handleExportCsv = () => {
    const headers = ['Periode', ...series.map((s) => s.name)];
    const rows = labels.map((lbl, i) => [lbl, ...series.map((s) => s.values[i] ?? '')]);
    exportChartDatasetCSV(exportFilename, headers, rows);
  };

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={labels.length === 0 || series.length === 0}
      emptyMessage={emptyMessage}
      showLegendToggle={series.length > 1}
      showLegend={showLegend}
      onToggleLegend={() => setShowLegend((v) => !v)}
      showGridToggle
      showGrid={showGrid}
      onToggleGrid={() => setShowGrid((v) => !v)}
      showZoomToggle={allowZoom}
      zoomEnabled={zoomEnabled}
      onToggleZoom={() => setZoomEnabled((v) => !v)}
      onResetZoom={allowZoom ? () => setZoomKey((k) => k + 1) : undefined}
      onExportCsv={handleExportCsv}
      testId={testId}
    >
      {({ effectiveHeight }) => (
        <EChartBox
          key={zoomKey}
          option={option}
          height={effectiveHeight}
          allowFullscreen={false}
          allowSvgExport
          exportFilename={exportFilename}
          onChartClick={(p) => {
            if (!onPointClick) return;
            const idx = typeof p.dataIndex === 'number' ? p.dataIndex : -1;
            const sName = typeof p.seriesName === 'string' ? p.seriesName : '';
            const val = typeof p.value === 'number' ? p.value : Number(p.value);
            if (idx >= 0 && sampledData.labels[idx] && Number.isFinite(val)) {
              onPointClick({ label: sampledData.labels[idx], seriesName: sName, value: val });
            }
          }}
        />
      )}
    </ChartShell>
  );
}
