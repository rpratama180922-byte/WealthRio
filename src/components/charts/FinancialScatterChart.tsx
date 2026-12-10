import React, { useMemo, useState } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { exportChartDatasetCSV, getChartThemeTokens } from '../../lib/chartEngine.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface ScatterPointInput {
  id: string;
  label: string;
  x: number;
  y: number;
  size?: number;
  group?: string;
  color?: string;
  meta?: string;
}

export interface FinancialScatterChartProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  points: ScatterPointInput[];
  xLabel: string;
  yLabel: string;
  xSuffix?: string;
  ySuffix?: string;
  highlightId?: string | null;
  showZeroAxes?: boolean;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  onPointClick?: (point: ScatterPointInput) => void;
  testId?: string;
}

export function FinancialScatterChart({
  title,
  subtitle,
  badgeText,
  points,
  xLabel,
  yLabel,
  xSuffix = '',
  ySuffix = '',
  highlightId = null,
  showZeroAxes = true,
  height = 290,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Belum ada titik sebar (scatter) untuk divisualisasikan.',
  exportFilename = 'WealthTerminal_Scatter',
  onPointClick,
  testId,
}: FinancialScatterChartProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);
  const [showGrid, setShowGrid] = useState(true);

  const sizeRange = useMemo(() => {
    const sizes = points.map((p) => p.size ?? 1).filter((s) => Number.isFinite(s) && s > 0);
    if (sizes.length === 0) return { min: 1, max: 1 };
    return { min: Math.min(...sizes), max: Math.max(...sizes) };
  }, [points]);

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 260,
      tooltip: {
        trigger: 'item',
        formatter: (params: unknown) => {
          const d = (params as { data?: { raw?: ScatterPointInput } })?.data?.raw;
          if (!d) return '';
          return `<b>${d.label}</b>${d.group ? ` · ${d.group}` : ''}<br/>${xLabel}: ${d.x.toFixed(2)}${xSuffix}<br/>${yLabel}: ${d.y.toFixed(2)}${ySuffix}${d.meta ? `<br/>${d.meta}` : ''}`;
        },
      },
      grid: { left: 56, right: 24, top: 24, bottom: 40 },
      xAxis: {
        type: 'value',
        name: xLabel,
        nameLocation: 'middle',
        nameGap: 24,
        nameTextStyle: { color: tokens.muted, fontSize: 10 },
        splitLine: { show: showGrid, lineStyle: { color: tokens.gridLine } },
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10, formatter: `{value}${xSuffix}` },
      },
      yAxis: {
        type: 'value',
        name: yLabel,
        nameTextStyle: { color: tokens.muted, fontSize: 10 },
        splitLine: { show: showGrid, lineStyle: { color: tokens.gridLine } },
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10, formatter: `{value}${ySuffix}` },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: (val: unknown) => {
            const arr = val as number[];
            const s = arr?.[2] ?? 1;
            if (sizeRange.max <= sizeRange.min) return 14;
            const norm = (s - sizeRange.min) / (sizeRange.max - sizeRange.min);
            return Math.round(10 + Math.sqrt(Math.max(0, norm)) * 22);
          },
          label: {
            show: points.length <= 24,
            position: 'top',
            formatter: (params: unknown) => {
              const d = (params as { data?: { raw?: ScatterPointInput } })?.data?.raw;
              return d?.label ?? '';
            },
            color: tokens.text,
            fontSize: 10,
            fontFamily: '"JetBrains Mono", monospace',
          },
          markLine: showZeroAxes
            ? {
                silent: true,
                symbol: 'none',
                lineStyle: { type: 'dashed', color: tokens.border, width: 1 },
                data: [{ xAxis: 0 }, { yAxis: 0 }],
              }
            : undefined,
          data: points.map((pt, idx) => {
            const isHighlighted = !highlightId || highlightId === pt.id;
            const clr = pt.color ?? tokens.palette[idx % tokens.palette.length];
            return {
              value: [pt.x, pt.y, pt.size ?? 1],
              raw: pt,
              itemStyle: {
                color: clr,
                opacity: isHighlighted ? 0.88 : 0.25,
                borderColor: highlightId === pt.id ? '#F59E0B' : tokens.bg,
                borderWidth: highlightId === pt.id ? 2 : 1,
              },
            };
          }),
        },
      ],
    };
  }, [points, tokens, xLabel, yLabel, xSuffix, ySuffix, highlightId, showZeroAxes, showGrid, sizeRange]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={points.length === 0}
      emptyMessage={emptyMessage}
      showGridToggle
      showGrid={showGrid}
      onToggleGrid={() => setShowGrid((v) => !v)}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['ID', 'Label', 'Kelompok', xLabel, yLabel, 'Ukuran'],
          points.map((p) => [p.id, p.label, p.group ?? '', p.x, p.y, p.size ?? 1])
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
            if (!onPointClick) return;
            const raw = (p.data as { raw?: ScatterPointInput } | undefined)?.raw;
            if (raw) onPointClick(raw);
          }}
        />
      )}
    </ChartShell>
  );
}
