import React, { useMemo } from 'react';
import type { EChartsCoreOption } from '../../lib/echartsLoader.ts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { exportChartDatasetCSV, getChartThemeTokens } from '../../lib/chartEngine.ts';
import { formatCompactIDR, formatPct } from '../../lib/finance.ts';
import { EChartBox } from '../ui/TerminalPrimitives.tsx';
import { ChartShell } from './ChartShell.tsx';

export interface TreemapNodeInput {
  id: string;
  name: string;
  value: number;
  changePct: number;
  meta?: string;
  children?: TreemapNodeInput[];
}

export interface FinancialTreemapProps {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  nodes: TreemapNodeInput[];
  selectedNodeId?: string | null;
  height?: number;
  mobileHeight?: number;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  exportFilename?: string;
  onSelectNode?: (node: { id: string; name: string; value: number; changePct: number }) => void;
  testId?: string;
}

function colorForChange(pct: number, isDark: boolean): string {
  if (pct >= 2.5) return '#15803D';
  if (pct >= 0.75) return '#16A34A';
  if (pct > 0) return isDark ? '#166534' : '#4ADE80';
  if (pct <= -2.5) return '#B91C1C';
  if (pct <= -0.75) return '#EF4444';
  if (pct < 0) return isDark ? '#7F1D1D' : '#F87171';
  return isDark ? '#334155' : '#94A3B8';
}

export function FinancialTreemap({
  title,
  subtitle,
  badgeText,
  nodes,
  selectedNodeId = null,
  height = 310,
  mobileHeight,
  loading = false,
  error = null,
  emptyMessage = 'Data hierarki treemap belum tersedia.',
  exportFilename = 'WealthTerminal_Treemap',
  onSelectNode,
  testId,
}: FinancialTreemapProps) {
  const { theme } = useTerminal();
  const isDark = theme === 'dark';
  const tokens = useMemo(() => getChartThemeTokens(theme), [theme]);

  const option = useMemo<EChartsCoreOption>(() => {
    const mapNode = (n: TreemapNodeInput): Record<string, unknown> => {
      const isSelected = Boolean(selectedNodeId && selectedNodeId === n.id);
      return {
        name: n.name,
        id: n.id,
        value: Math.max(1, n.value),
        changePct: n.changePct,
        meta: n.meta,
        itemStyle: {
          color: colorForChange(n.changePct, isDark),
          borderColor: isSelected ? '#F59E0B' : tokens.bg,
          borderWidth: isSelected ? 2.5 : 1.5,
          opacity: selectedNodeId && !isSelected ? 0.45 : 1,
        },
        children: n.children?.map(mapNode),
      };
    };

    return {
      animationDuration: 260,
      tooltip: {
        formatter: (params: unknown) => {
          const data = (params as { data?: { name?: string; value?: number; changePct?: number; meta?: string } })?.data;
          if (!data) return '';
          const pctStr = typeof data.changePct === 'number' ? formatPct(data.changePct) : '0.00%';
          const capStr = typeof data.value === 'number' ? formatCompactIDR(data.value) : '-';
          return `<b>${data.name}</b><br/>Kapitalisasi: ${capStr}<br/>Perubahan: ${pctStr}${data.meta ? `<br/>${data.meta}` : ''}`;
        },
      },
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          left: 2,
          right: 2,
          top: 4,
          bottom: 4,
          label: {
            show: true,
            color: '#FFFFFF',
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 11,
            formatter: (params: unknown) => {
              const data = (params as { data?: { name?: string; changePct?: number } })?.data;
              if (!data) return '';
              const pct = typeof data.changePct === 'number' ? formatPct(data.changePct) : '';
              return `${data.name}\n${pct}`;
            },
          },
          data: nodes.map(mapNode),
        },
      ],
    };
  }, [nodes, selectedNodeId, isDark, tokens.bg]);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      badgeText={badgeText}
      height={height}
      mobileHeight={mobileHeight}
      loading={loading}
      error={error}
      empty={nodes.length === 0}
      emptyMessage={emptyMessage}
      onExportCsv={() =>
        exportChartDatasetCSV(
          exportFilename,
          ['ID', 'Nama', 'Nilai', 'Perubahan_%'],
          nodes.map((n) => [n.id, n.name, n.value, n.changePct])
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
            if (!onSelectNode) return;
            const d = p.data as { id?: string; name?: string; value?: number; changePct?: number } | undefined;
            if (!d?.id || !d?.name) return;
            onSelectNode({
              id: d.id,
              name: d.name,
              value: Number(d.value ?? 0),
              changePct: Number(d.changePct ?? 0),
            });
          }}
        />
      )}
    </ChartShell>
  );
}
