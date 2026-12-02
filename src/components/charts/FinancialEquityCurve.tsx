import React, { useMemo, useState } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  downsampleLTTB,
  exportChartDatasetCSV,
  getChartThemeTokens,
} from '../../lib/chartEngine.ts';
import { formatCompactIDR } from '../../lib/finance.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export type EquityRangeKey = '1M' | '3M' | '6M' | '1Y' | 'ALL';

export interface EquityPointInput {
  date: string;
  portfolioValue: number;
  benchmarkValue?: number | null;
}

export interface FinancialEquityCurveProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  points: EquityPointInput[];
  portfolioLabel?: string;
  benchmarkLabel?: string;
  defaultDisplayMode?: 'NAV' | 'RETURN_PCT';
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  testId?: string;
}

function sliceByEquityRange(points: EquityPointInput[], range: EquityRangeKey): EquityPointInput[] {
  if (points.length === 0 || range === 'ALL') return points;
  const latest = Date.parse(`${points[points.length - 1].date}T00:00:00Z`);
  if (!Number.isFinite(latest)) return points;
  const d = new Date(latest);
  if (range === '1M') d.setUTCMonth(d.getUTCMonth() - 1);
  else if (range === '3M') d.setUTCMonth(d.getUTCMonth() - 3);
  else if (range === '6M') d.setUTCMonth(d.getUTCMonth() - 6);
  else if (range === '1Y') d.setUTCFullYear(d.getUTCFullYear() - 1);
  const cutoff = d.toISOString().slice(0, 10);
  const sliced = points.filter((p) => p.date >= cutoff);
  return sliced.length >= 2 ? sliced : points.slice(-Math.min(points.length, 20));
}

export function FinancialEquityCurve({
  title,
  subtitle,
  badgeText,
  points,
  portfolioLabel = 'Portofolio',
  benchmarkLabel = 'IHSG Benchmark',
  defaultDisplayMode = 'RETURN_PCT',
  height = 300,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Belum ada riwayat kurva ekuitas yang dapat diplot.',
  exportFilename = 'WealthTerminal_EquityCurve',
  testId,
}: FinancialEquityCurveProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const [range, setRange] = useState<EquityRangeKey>('ALL');
  const [displayMode, setDisplayMode] = useState<'NAV' | 'RETURN_PCT'>(defaultDisplayMode);
  const [zoomEnabled, setZoomEnabled] = useState(false);

  const ranged = useMemo(() => sliceByEquityRange(points, range), [points, range]);

  const normalizedSeries = useMemo(() => {
    if (ranged.length === 0) return [];
    const basePort = ranged[0].portfolioValue || 1;
    const firstBench = ranged.find((p) => typeof p.benchmarkValue === 'number' && p.benchmarkValue > 0)?.benchmarkValue ?? null;

    const raw = ranged.map((p) => {
      const portVal =
        displayMode === 'RETURN_PCT'
          ? Number((((p.portfolioValue / basePort) - 1) * 100).toFixed(2))
          : Math.round(p.portfolioValue);
      const benchVal =
        firstBench && typeof p.benchmarkValue === 'number' && p.benchmarkValue > 0
          ? displayMode === 'RETURN_PCT'
            ? Number((((p.benchmarkValue / firstBench) - 1) * 100).toFixed(2))
            : Math.round((p.benchmarkValue / firstBench) * basePort)
          : null;
      return {
        date: p.date,
        portVal,
        benchVal,
      };
    });

    if (raw.length <= 500) return raw;
    return downsampleLTTB(
      raw,
      500,
      (_, i) => i,
      (item) => item.portVal
    );
  }, [ranged, displayMode]);

  const hasBenchmark = normalizedSeries.some((p) => p.benchVal !== null);

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 280,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross', lineStyle: { color: tokens.border } },
      },
      legend: {
        top: 2,
        left: 0,
        textStyle: { color: tokens.muted, fontSize: 10.5 },
      },
      grid: {
        left: 60,
        right: 18,
        top: 32,
        bottom: zoomEnabled ? 52 : 28,
      },
      xAxis: {
        type: 'category',
        data: normalizedSeries.map((p) => p.date),
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: tokens.gridLine } },
        axisLabel: {
          color: tokens.muted,
          fontSize: 10,
          formatter: (v: number) =>
            displayMode === 'RETURN_PCT' ? `${v.toFixed(1)}%` : formatCompactIDR(v),
        },
      },
      dataZoom: zoomEnabled
        ? [
            { type: 'inside', xAxisIndex: 0 },
            { type: 'slider', xAxisIndex: 0, height: 18, bottom: 6, borderColor: tokens.border },
          ]
        : undefined,
      series: [
        {
          name: portfolioLabel,
          type: 'line',
          showSymbol: false,
          lineStyle: { width: 2.2, color: tokens.primary },
          itemStyle: { color: tokens.primary },
          areaStyle: { color: tokens.primary, opacity: 0.12 },
          data: normalizedSeries.map((p) => p.portVal),
        },
        ...(hasBenchmark
          ? [
              {
                name: benchmarkLabel,
                type: 'line' as const,
                showSymbol: false,
                lineStyle: { width: 1.6, type: 'dashed' as const, color: tokens.warning },
                itemStyle: { color: tokens.warning },
                data: normalizedSeries.map((p) => p.benchVal),
              },
            ]
          : []),
      ],
    };
  }, [normalizedSeries, tokens, zoomEnabled, displayMode, portfolioLabel, benchmarkLabel, hasBenchmark]);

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
      timeframeOptions={(['1M', '3M', '6M', '1Y', 'ALL'] as EquityRangeKey[]).map((tf) => ({
        key: tf,
        label: tf,
        active: range === tf,
        onClick: () => setRange(tf),
      }))}
      chartTypeOptions={[
        {
          key: 'RETURN_PCT',
          label: 'Return %',
          active: displayMode === 'RETURN_PCT',
          onClick: () => setDisplayMode('RETURN_PCT'),
        },
        {
          key: 'NAV',
          label: 'Nilai IDR',
          active: displayMode === 'NAV',
          onClick: () => setDisplayMode('NAV'),
        },
      ]}
      showZoomToggle
      zoomEnabled={zoomEnabled}
      onToggleZoom={() => setZoomEnabled((v) => !v)}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Tanggal', portfolioLabel, benchmarkLabel],
          normalizedSeries.map((p) => [p.date, p.portVal, p.benchVal ?? ''])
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
