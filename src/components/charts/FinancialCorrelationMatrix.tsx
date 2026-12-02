import React, { useMemo } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { exportChartDatasetCSV, getChartThemeTokens } from '../../lib/chartEngine.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface FinancialCorrelationMatrixProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  symbols: string[];
  matrix: number[][];
  mode?: 'CORR' | 'COV';
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  onSelectPair?: (pair: { rowSymbol: string; colSymbol: string; value: number }) => void;
  testId?: string;
}

export function FinancialCorrelationMatrix({
  title,
  subtitle,
  badgeText,
  symbols,
  matrix,
  mode = 'CORR',
  height = 310,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Matriks korelasi membutuhkan minimal 2 instrumen aktif.',
  exportFilename = 'WealthTerminal_CorrelationMatrix',
  onSelectPair,
  testId,
}: FinancialCorrelationMatrixProps) {
  const { theme } = useTerminal();
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const { cells, minVal, maxVal } = useMemo(() => {
    const out: Array<[number, number, number]> = [];
    let min = mode === 'CORR' ? -1 : 0;
    let max = mode === 'CORR' ? 1 : 0;
    for (let i = 0; i < symbols.length; i++) {
      for (let j = 0; j < symbols.length; j++) {
        const val = matrix[i]?.[j] ?? 0;
        const rounded = mode === 'CORR' ? Number(val.toFixed(2)) : Number(val.toFixed(4));
        out.push([j, i, rounded]);
        if (mode === 'COV') {
          if (rounded < min) min = rounded;
          if (rounded > max) max = rounded;
        }
      }
    }
    if (mode === 'COV' && max <= min) {
      max = min + 0.01;
    }
    return { cells: out, minVal: min, maxVal: max };
  }, [symbols, matrix, mode]);

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      animationDuration: 240,
      tooltip: {
        position: 'top',
        formatter: (params: unknown) => {
          const d = (params as { data?: [number, number, number] })?.data;
          if (!d) return '';
          const colSym = symbols[d[0]] ?? '';
          const rowSym = symbols[d[1]] ?? '';
          const label = mode === 'CORR' ? 'Korelasi (ρ)' : 'Kovarians';
          return `<b>${rowSym} ↔ ${colSym}</b><br/>${label}: ${mode === 'CORR' ? d[2].toFixed(2) : d[2].toFixed(4)}`;
        },
      },
      grid: { left: 60, right: 20, top: 14, bottom: 48 },
      xAxis: {
        type: 'category',
        data: symbols,
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      yAxis: {
        type: 'category',
        data: symbols,
        axisLine: { lineStyle: { color: tokens.border } },
        axisLabel: { color: tokens.muted, fontSize: 10 },
      },
      visualMap: {
        min: minVal,
        max: maxVal,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        itemWidth: 10,
        itemHeight: 110,
        textStyle: { color: tokens.muted, fontSize: 10 },
        inRange: {
          color: mode === 'CORR'
            ? ['#EF4444', tokens.elevated, '#3B82F6']
            : [tokens.elevated, '#3B82F6', '#22D3EE'],
        },
      },
      series: [
        {
          type: 'heatmap',
          data: cells,
          label: {
            show: symbols.length <= 10,
            color: tokens.text,
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 10,
            formatter: (params: unknown) => {
              const d = (params as { data?: [number, number, number] })?.data;
              if (!d) return '';
              return mode === 'CORR' ? d[2].toFixed(2) : d[2].toFixed(3);
            },
          },
        },
      ],
    };
  }, [symbols, cells, minVal, maxVal, mode, tokens]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={symbols.length < 2}
      emptyMessage={emptyMessage}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['Emiten', ...symbols],
          symbols.map((sym, i) => [sym, ...(matrix[i] ?? []).map((v) => Number(v.toFixed(4)))])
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
            if (!onSelectPair) return;
            const d = p.data as [number, number, number] | undefined;
            if (!d) return;
            onSelectPair({
              colSymbol: symbols[d[0]] ?? '',
              rowSymbol: symbols[d[1]] ?? '',
              value: d[2],
            });
          }}
        />
      )}
    </ChartShell>
  );
}
