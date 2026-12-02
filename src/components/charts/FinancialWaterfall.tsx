import React, { useMemo } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  exportChartDatasetCSV,
  getChartThemeTokens,
  type WaterfallStep,
} from '../../lib/chartEngine.ts';
import { formatCompactIDR } from '../../lib/finance.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface FinancialWaterfallProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  steps: WaterfallStep[];
  valueFormatter?: (value: number) => string;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  testId?: string;
}

export function FinancialWaterfall({
  title,
  subtitle,
  badgeText,
  steps,
  valueFormatter,
  height = 290,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Data waterfall bridge belum tersedia.',
  exportFilename = 'WealthTerminal_Waterfall',
  testId,
}: FinancialWaterfallProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const computed = useMemo(() => {
    let running = 0;
    const baseData: number[] = [];
    const positiveData: Array<number | string> = [];
    const negativeData: Array<number | string> = [];
    const totalData: Array<number | string> = [];

    for (const s of steps) {
      if (s.kind === 'start') {
        baseData.push(0);
        totalData.push(s.value);
        positiveData.push('-');
        negativeData.push('-');
        running = s.value;
      } else if (s.kind === 'total') {
        baseData.push(0);
        totalData.push(s.value);
        positiveData.push('-');
        negativeData.push('-');
        running = s.value;
      } else {
        if (s.value >= 0) {
          baseData.push(running);
          positiveData.push(s.value);
          negativeData.push('-');
          totalData.push('-');
          running += s.value;
        } else {
          const nextRunning = running + s.value;
          baseData.push(nextRunning);
          positiveData.push('-');
          negativeData.push(Math.abs(s.value));
          totalData.push('-');
          running = nextRunning;
        }
      }
    }
    return { baseData, positiveData, negativeData, totalData };
  }, [steps]);

  const fmtVal = (val: number) => (valueFormatter ? valueFormatter(val) : formatCompactIDR(val));

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 260,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [];
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? -1;
          const step = steps[idx];
          if (!step) return '';
          const sign = step.kind === 'delta' && step.value > 0 ? '+' : '';
          return `<b>${step.label}</b><br/>Nilai: ${sign}${fmtVal(step.value)}${step.meta ? `<br/>${step.meta}` : ''}`;
        },
      },
      legend: {
        top: 2,
        left: 0,
        data: ['Basis / Total', 'Kontribusi (+)', 'Kontribusi (-)'],
        textStyle: { color: tokens.muted, fontSize: 10 },
      },
      grid: {
        left: 60,
        right: 16,
        top: 32,
        bottom: steps.length > 6 ? 46 : 28,
      },
      xAxis: {
        type: 'category',
        data: steps.map((s) => s.label),
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: {
          color: tokens.muted,
          fontSize: 10,
          interval: 0,
          rotate: steps.length > 6 ? 20 : 0,
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: tokens.gridLine } },
        axisLabel: {
          color: tokens.muted,
          fontSize: 10,
          formatter: (v: number) => fmtVal(v),
        },
      },
      series: [
        {
          name: 'Base',
          type: 'bar',
          stack: 'waterfall',
          silent: true,
          itemStyle: { borderColor: 'transparent', color: 'transparent' },
          emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
          data: computed.baseData,
        },
        {
          name: 'Basis / Total',
          type: 'bar',
          stack: 'waterfall',
          barMaxWidth: 32,
          itemStyle: { color: tokens.primary, borderRadius: [3, 3, 0, 0] },
          data: computed.totalData,
        },
        {
          name: 'Kontribusi (+)',
          type: 'bar',
          stack: 'waterfall',
          barMaxWidth: 32,
          itemStyle: { color: tokens.positive, borderRadius: [3, 3, 0, 0] },
          data: computed.positiveData,
        },
        {
          name: 'Kontribusi (-)',
          type: 'bar',
          stack: 'waterfall',
          barMaxWidth: 32,
          itemStyle: { color: tokens.negative, borderRadius: [3, 3, 0, 0] },
          data: computed.negativeData,
        },
      ],
    };
  }, [steps, computed, tokens, valueFormatter]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={steps.length === 0}
      emptyMessage={emptyMessage}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Komponen', 'Tipe', 'Nilai', 'Keterangan'],
          steps.map((s) => [s.label, s.kind, s.value, s.meta ?? ''])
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
