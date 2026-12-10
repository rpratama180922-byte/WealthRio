import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadEChartsCore,
  type ECharts,
  type EChartsCoreOption,
  type EChartsRendererType,
} from '../../lib/echartsLoader.ts';
import { downsampleOHLC, downloadSvgString } from '../../lib/chartEngine.ts';
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
  BarSeries,
  ColorType,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  Columns3,
  Download,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  CHART_RANGE_OPTIONS,
  computeVWAP,
  getAdaptiveChartHeight,
  sliceBarsByRange,
  useIsMobileViewport,
  type ChartRangeKey,
} from '../../lib/responsiveTerminal.ts';
import { DEFAULT_UI_PREFERENCES, type TerminalUiPreferences } from '../../lib/uiPreferences.ts';
import { exportToCSV } from '../../lib/exporters.ts';

function useSafeUiPreferences(): TerminalUiPreferences {
  const ctx = useTerminal() as unknown as { uiPreferences?: TerminalUiPreferences };
  return ctx.uiPreferences ?? DEFAULT_UI_PREFERENCES;
}

export function PageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: string[];
  actions?: React.ReactNode;
}) {
  const uiPrefs = useSafeUiPreferences();
  const showSecondary = uiPrefs.interface.showSecondaryInfo;

  return (
    <div className="ui5-dynamic-header px-4 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="font-heading text-[16px] sm:text-[19px] lg:text-[21px] font-semibold tracking-tight text-[var(--wt-text)] text-balance leading-snug">
            {title}
          </h1>
          {showSecondary && meta && meta.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] sm:text-[11px] text-[var(--wt-muted)]">
              {meta.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--wt-elevated)] border border-[var(--wt-border)] font-mono tabular-nums text-[10.5px]"
                >
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
        {showSecondary && subtitle && (
          <p className="text-[11.5px] sm:text-[12.5px] text-[var(--wt-muted)] leading-snug max-w-3xl">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 min-w-0 w-full xl:w-auto max-w-full">
          {actions}
        </div>
      )}
    </div>
  );
}

export function Panel({
  children,
  className = '',
  testId,
  variant = 'glass',
  emphasis,
}: {
  children: React.ReactNode;
  className?: string;
  testId?: string;
  variant?: 'default' | 'glass' | 'bento';
  emphasis?: 'blue' | 'positive' | 'negative' | 'warning';
}) {
  const variantClass =
    variant === 'bento'
      ? 'wt-bento-tile'
      : variant === 'glass'
        ? 'wt-glass rounded-xl'
        : 'wt-surface rounded-xl';

  const emphasisClass =
    emphasis === 'blue'
      ? 'border-t-2 border-t-[var(--wt-blue-fill)]'
      : emphasis === 'positive'
        ? 'border-t-2 border-t-[var(--wt-positive)]'
        : emphasis === 'negative'
          ? 'border-t-2 border-t-[var(--wt-negative)]'
          : emphasis === 'warning'
            ? 'border-t-2 border-t-[var(--wt-warning)]'
            : '';

  return (
    <section
      data-testid={testId}
      className={`${variantClass} ${emphasisClass} min-w-0 ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: string[];
  actions?: React.ReactNode;
}) {
  const uiPrefs = useSafeUiPreferences();
  const showSecondary = uiPrefs.interface.showSecondaryInfo;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 wt-section-head border-b border-[var(--wt-border)]">
      <div className="min-w-0">
        <h2 className="font-heading text-[12.5px] sm:text-[13.5px] font-semibold tracking-tight text-[var(--wt-text)] leading-snug">
          {title}
        </h2>
        {showSecondary && meta && meta.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--wt-muted)] mt-0.5">
            {meta.map((item, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span className="font-mono tabular-nums">{item}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">{actions}</div>}
    </div>
  );
}

export interface MetricStripItem {
  label: string;
  value: string;
  subValue?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
}

export function MetricStrip({
  items,
  columns = 6,
  className = '',
  testId,
}: {
  items: MetricStripItem[];
  columns?: 3 | 4 | 5 | 6;
  className?: string;
  testId?: string;
}) {
  const colClasses =
    columns === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : columns === 4
        ? 'grid-cols-2 lg:grid-cols-4'
        : columns === 5
          ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6';

  return (
    <div
      data-testid={testId}
      className={`grid ${colClasses} gap-2.5 sm:gap-3 ${className}`}
    >
      {items.map((item) => {
        const toneClass =
          item.tone === 'positive'
            ? 'text-[var(--wt-positive)]'
            : item.tone === 'negative'
              ? 'text-[var(--wt-negative)]'
              : item.tone === 'warning'
                ? 'text-[var(--wt-warning)]'
                : 'text-[var(--wt-text)]';
        const indicatorClass =
          item.tone === 'positive'
            ? 'bg-[var(--wt-positive)]'
            : item.tone === 'negative'
              ? 'bg-[var(--wt-negative)]'
              : item.tone === 'warning'
                ? 'bg-[var(--wt-warning)]'
                : 'bg-[var(--wt-blue-fill)]';
        return (
          <div
            key={item.label}
            className="wt-bento-tile wt-panel-pad min-w-0 flex flex-col justify-between gap-1"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--wt-muted)] leading-snug truncate">
                {item.label}
              </div>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${indicatorClass}`} aria-hidden="true" />
            </div>
            <div
              className={`tabular-nums text-[13px] sm:text-[14.5px] font-bold mt-0.5 whitespace-nowrap truncate ${toneClass}`}
              title={item.value}
            >
              {item.value}
            </div>
            {item.subValue && (
              <div className="tabular-nums text-[10.5px] text-[var(--wt-muted)] leading-snug truncate" title={item.subValue}>
                {item.subValue}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function KpiMetric({
  label,
  value,
  subValue,
  tone = 'neutral',
  emphasis,
}: {
  label: string;
  value: string;
  subValue?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
  emphasis?: 'blue' | 'positive' | 'negative' | 'warning';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-[var(--wt-positive)]'
      : tone === 'negative'
        ? 'text-[var(--wt-negative)]'
        : tone === 'warning'
          ? 'text-[var(--wt-warning)]'
          : 'text-[var(--wt-text)]';

  const emphasisClass =
    emphasis === 'blue'
      ? 'border-t-2 border-t-[var(--wt-blue-fill)]'
      : emphasis === 'positive'
        ? 'border-t-2 border-t-[var(--wt-positive)]'
        : emphasis === 'negative'
          ? 'border-t-2 border-t-[var(--wt-negative)]'
          : emphasis === 'warning'
            ? 'border-t-2 border-t-[var(--wt-warning)]'
            : '';

  return (
    <div className={`wt-bento-tile wt-panel-pad min-w-0 ${emphasisClass}`}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--wt-muted)]">
        {label}
      </div>
      <div className={`tabular-nums text-[13.5px] sm:text-[15px] font-bold mt-0.5 whitespace-nowrap truncate ${toneClass}`} title={value}>
        {value}
      </div>
      {subValue && (
        <div className="tabular-nums text-[10.5px] text-[var(--wt-muted)] mt-0.5 truncate" title={subValue}>
          {subValue}
        </div>
      )}
    </div>
  );
}

export function StatusTextBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'positive' | 'negative' | 'warning' | 'info' | 'neutral';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-[#256F3A] dark:text-[#36C987] border-[#256F3A]/30 dark:border-[#36C987]/35 bg-[#256F3A]/10 dark:bg-[#36C987]/12'
      : tone === 'negative'
        ? 'text-[#AA0808] dark:text-[#FF6B72] border-[#AA0808]/30 dark:border-[#FF6B72]/35 bg-[#AA0808]/10 dark:bg-[#FF6B72]/12'
        : tone === 'warning'
          ? 'text-[#A04500] dark:text-[#F5B04D] border-[#C35500]/30 dark:border-[#F5B04D]/35 bg-[#C35500]/10 dark:bg-[#F5B04D]/12'
          : tone === 'info'
            ? 'text-[#0064D9] dark:text-[#4DB1FF] border-[#0070F2]/30 dark:border-[#4DB1FF]/35 bg-[#0070F2]/10 dark:bg-[#4DB1FF]/14'
            : 'text-[var(--wt-muted)] border-[var(--wt-border-strong)] bg-[var(--wt-elevated)]';
  const dotClass =
    tone === 'positive'
      ? 'bg-[#256F3A] dark:bg-[#36C987]'
      : tone === 'negative'
        ? 'bg-[#AA0808] dark:bg-[#FF6B72]'
        : tone === 'warning'
          ? 'bg-[#C35500] dark:bg-[#F5B04D]'
          : tone === 'info'
            ? 'bg-[#0070F2] dark:bg-[#4DB1FF]'
            : 'bg-[var(--wt-muted)]';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border tabular-nums text-[10.5px] font-semibold tracking-normal whitespace-nowrap ${toneClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
      {label}
    </span>
  );
}

export interface FinancialColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sticky?: boolean;
  defaultVisible?: boolean;
  sortValue?: (row: T) => string | number | null | undefined;
  exportValue?: (row: T) => string | number | null | undefined;
  render: (row: T) => React.ReactNode;
  headerClassName?: string;
  cellClassName?: string;
}

export function FinancialTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = 'Filter tabel...',
  searchFilter,
  exportFileName,
  emptyTitle = 'Belum ada data',
  emptyDescription = 'Sesuaikan filter atau tambahkan data terlebih dahulu.',
  initialSortKey,
  initialSortDir = 'desc',
  maxHeightClass = 'max-h-[460px]',
  onRowClick,
  testId,
}: {
  rows: T[];
  columns: FinancialColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  exportFileName?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  initialSortKey?: string;
  initialSortDir?: 'asc' | 'desc';
  maxHeightClass?: string;
  onRowClick?: (row: T) => void;
  testId?: string;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string>(initialSortKey ?? '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialSortDir);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuRef = React.useRef<HTMLDivElement | null>(null);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultVisible === false).map((c) => c.key))
  );

  React.useEffect(() => {
    if (!colMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [colMenuOpen]);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c.key)),
    [columns, hiddenCols]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    if (searchFilter) return rows.filter((r) => searchFilter(r, q));
    return rows.filter((r) =>
      columns.some((c) => {
        const val = c.exportValue ? c.exportValue(r) : c.sortValue ? c.sortValue(r) : '';
        return String(val ?? '').toLowerCase().includes(q);
      })
    );
  }, [rows, query, searchFilter, columns]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col || !col.sortValue) return filteredRows;
    const getVal = col.sortValue;
    return [...filteredRows].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      const sa = String(va).toLowerCase();
      const sb = String(vb).toLowerCase();
      return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
    });
  }, [filteredRows, sortKey, sortDir, columns]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const handleCsvExport = () => {
    if (!exportFileName) return;
    exportToCSV(
      exportFileName,
      visibleColumns.map((c) => c.label),
      sortedRows.map((row) =>
        visibleColumns.map((c) => {
          const val = c.exportValue ? c.exportValue(row) : c.sortValue ? c.sortValue(row) : '';
          return val ?? '';
        })
      )
    );
  };

  return (
    <div data-testid={testId} className="space-y-2 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="wt-input w-full pl-8"
          />
        </div>
        <div ref={colMenuRef} className="flex items-center gap-1.5 relative">
          <span className="font-mono text-[10.5px] text-[var(--wt-muted)] tabular-nums">
            {sortedRows.length} baris
          </span>
          <button
            type="button"
            onClick={() => setColMenuOpen((v) => !v)}
            className="wt-btn-secondary !px-2 !min-h-[34px] sm:!min-h-0"
            aria-label="Atur visibilitas kolom tabel"
            aria-expanded={colMenuOpen}
            aria-haspopup="menu"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Kolom</span>
          </button>
          {colMenuOpen && (
            <div
              role="menu"
              aria-label="Visibilitas Kolom"
              className="absolute right-0 top-9 z-30 w-52 rounded-lg wt-glass-strong border border-[var(--wt-border-strong)] p-2 shadow-xl space-y-1 text-xs"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--wt-muted)] px-1 pb-1 border-b border-[var(--wt-border)]">
                Visibilitas Kolom
              </div>
              {columns.map((c) => {
                const checked = !hiddenCols.has(c.key);
                return (
                  <label
                    key={c.key}
                    className="flex items-center gap-2 px-1.5 py-1.5 sm:py-1 rounded hover:bg-[var(--wt-elevated)] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setHiddenCols((prev) => {
                          const next = new Set(prev);
                          if (next.has(c.key)) next.delete(c.key);
                          else if (columns.length - next.size > 2) next.add(c.key);
                          return next;
                        });
                      }}
                    />
                    <span className="truncate text-[var(--wt-text)]">{c.label}</span>
                  </label>
                );
              })}
            </div>
          )}
          {exportFileName && (
            <button
              type="button"
              onClick={handleCsvExport}
              className="wt-btn-secondary !px-2 !min-h-[34px] sm:!min-h-0"
              title="Ekspor CSV"
            >
              <Download className="w-3 h-3" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          )}
        </div>
      </div>

      {sortedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className={`overflow-auto ${maxHeightClass} border-t border-[var(--wt-border)]`}>
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="wt-table-head">
                {visibleColumns.map((c) => {
                  const sortable = Boolean(c.sortValue);
                  const active = sortKey === c.key;
                  return (
                    <th
                      key={c.key}
                      className={`px-2.5 whitespace-nowrap ${
                        c.align === 'right' ? 'text-right' : 'text-left'
                      } ${c.sticky ? 'wt-sticky-col' : ''} ${c.headerClassName ?? ''}`}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          className={`inline-flex items-center gap-1 hover:text-[var(--wt-text)] transition-colors ${
                            c.align === 'right' ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <span>{c.label}</span>
                          {active ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="w-3 h-3 text-[var(--wt-blue)]" />
                            ) : (
                              <ArrowDown className="w-3 h-3 text-[var(--wt-blue)]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-45" />
                          )}
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`wt-table-row ${onRowClick ? 'cursor-pointer' : ''}`}
                >
                  {visibleColumns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-2.5 whitespace-nowrap ${
                        c.align === 'right' ? 'text-right' : 'text-left'
                      } ${c.sticky ? 'wt-sticky-col' : ''} ${c.cellClassName ?? ''}`}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Inline 52-Week / Price Range Track Slider */
export function RangeTrackBar({
  low,
  high,
  current,
  compact = false,
}: {
  low: number | null | undefined;
  high: number | null | undefined;
  current: number | null | undefined;
  compact?: boolean;
}) {
  if (
    low === null ||
    low === undefined ||
    high === null ||
    high === undefined ||
    current === null ||
    current === undefined ||
    high <= low
  ) {
    return <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">—</span>;
  }

  const ratio = Math.max(0, Math.min(1, (current - low) / (high - low)));
  const pct = (ratio * 100).toFixed(1);

  return (
    <div className={compact ? 'min-w-[88px] max-w-[116px]' : 'w-full min-w-[112px]'}>
      {!compact && (
        <div className="flex items-center justify-between font-mono tabular-nums text-[10px] text-[var(--wt-text)] mb-1">
          <span className="text-[var(--wt-muted)]">52W Range</span>
          <span className="font-semibold">{current.toLocaleString('id-ID')}</span>
        </div>
      )}
      <div className="relative h-3 flex items-center">
        <div className="w-full h-[3px] rounded-full bg-[var(--wt-border)]" />
        <div
          className="absolute left-0 h-[3px] rounded-full bg-gradient-to-r from-[#EF4444] via-[#F59E0B] to-[#16A34A]"
          style={{ width: `${pct}%` }}
        />
        <span
          className="absolute left-0 w-1 h-2.5 rounded-sm bg-[#EF4444]"
          aria-hidden="true"
        />
        <span
          className="absolute right-0 w-1 h-2.5 rounded-sm bg-[#16A34A]"
          aria-hidden="true"
        />
        <span
          className="absolute -translate-x-1/2 w-2 h-2 rounded-full bg-[var(--wt-text)] ring-2 ring-[var(--wt-surface)]"
          style={{ left: `${pct}%` }}
          title={`Posisi: ${pct}% dari rentang 52W (${low.toLocaleString('id-ID')} – ${high.toLocaleString('id-ID')})`}
        />
      </div>
      <div className="flex items-center justify-between font-mono tabular-nums text-[9.5px] text-[var(--wt-muted)] mt-0.5">
        <span>{low.toLocaleString('id-ID')}</span>
        <span>{high.toLocaleString('id-ID')}</span>
      </div>
    </div>
  );
}

/** Semi-Circle Arc Score Gauge */
export function ArcScoreGauge({
  score,
  max = 100,
  label,
  subLabel,
  accentColor,
}: {
  score: number | null;
  max?: number;
  label: string;
  subLabel?: string;
  accentColor?: string;
}) {
  const safeVal = score !== null && Number.isFinite(score) ? Math.max(0, Math.min(max, score)) : 0;
  const pct = max > 0 ? safeVal / max : 0;
  const strokeColor =
    accentColor ??
    (score === null
      ? '#64748B'
      : pct >= 0.75
        ? '#16A34A'
        : pct >= 0.5
          ? '#F59E0B'
          : '#EF4444');

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative w-[136px] h-[74px]">
        <svg viewBox="0 0 136 74" className="w-full h-full overflow-visible" aria-hidden="true">
          <path
            d="M 14 66 A 54 54 0 0 1 122 66"
            fill="none"
            className="stroke-[var(--wt-border)]"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M 14 66 A 54 54 0 0 1 122 66"
            fill="none"
            stroke={strokeColor}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={Math.PI * 54}
            strokeDashoffset={Math.PI * 54 * (1 - pct)}
            style={{ transition: 'stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0.5 flex items-baseline justify-center gap-0.5 leading-none">
          <span className="font-mono tabular-nums text-[22px] font-bold text-[var(--wt-text)]">
            {score !== null ? score : '—'}
          </span>
          {score !== null && (
            <span className="font-mono tabular-nums text-[10px] text-[var(--wt-muted)]">
              /{max}
            </span>
          )}
        </div>
      </div>
      <div className="mt-1.5 text-center leading-snug">
        <div className="text-[11px] font-medium text-[var(--wt-text)]">
          {label}
        </div>
        {subLabel && (
          <div className="font-mono tabular-nums text-[10px] text-[var(--wt-muted)] mt-0.5">
            {subLabel}
          </div>
        )}
      </div>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="wt-segmented"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[34px] sm:min-h-0 sm:h-6 px-2.5 text-[11px] rounded-md font-medium transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40 ${
              active
                ? 'bg-[var(--wt-blue-fill)] text-white shadow-xs font-semibold'
                : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)] hover:bg-[var(--wt-surface)]/70'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function AdaptiveColumnToggle({
  showAllColumns,
  onToggle,
  compactLabel = 'Kolom Ringkas',
  fullLabel = 'Semua Kolom',
}: {
  showAllColumns: boolean;
  onToggle: () => void;
  compactLabel?: string;
  fullLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={showAllColumns}
      className="lg:hidden wt-btn-secondary !h-7 !px-2 text-[10.5px]"
    >
      <Columns3 className="w-3 h-3 shrink-0" />
      <span>{showAllColumns ? compactLabel : fullLabel}</span>
    </button>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="px-6 py-10 text-center">
      <h3 className="font-heading text-sm font-semibold text-[var(--wt-text)]">{title}</h3>
      <p className="text-xs text-[var(--wt-muted)] mt-1.5 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 wt-btn-primary"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" className="p-4 space-y-2.5" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-5 rounded bg-[var(--wt-elevated)] animate-pulse" />
          ))}
        </div>
      ))}
    </div>
  );
}

function adaptEChartOptionForMobile(
  rawOption: EChartsCoreOption,
  isDark: boolean,
  isMobile: boolean
): EChartsCoreOption {
  const opt = { ...(rawOption as Record<string, unknown>) };
  const rawTooltip =
    opt.tooltip && typeof opt.tooltip === 'object'
      ? (opt.tooltip as Record<string, unknown>)
      : {};

  if (isMobile) {
    if (opt.grid && typeof opt.grid === 'object' && !Array.isArray(opt.grid)) {
      const g = { ...(opt.grid as Record<string, unknown>) };
      if (typeof g.left === 'number') {
        g.left = g.left >= 120 ? 96 : g.left >= 64 ? 46 : Math.max(32, g.left - 8);
      }
      if (typeof g.right === 'number') {
        g.right = g.right >= 40 ? 34 : Math.min(16, g.right);
      }
      if (typeof g.top === 'number') {
        g.top = Math.min(28, g.top);
      }
      opt.grid = g;
    }

    if (opt.legend && typeof opt.legend === 'object' && !Array.isArray(opt.legend)) {
      const leg = { ...(opt.legend as Record<string, unknown>) };
      leg.type = leg.type ?? 'scroll';
      leg.textStyle = {
        fontSize: 10,
        ...(typeof leg.textStyle === 'object' && leg.textStyle ? (leg.textStyle as Record<string, unknown>) : {}),
      };
      opt.legend = leg;
    }

    if (opt.xAxis && typeof opt.xAxis === 'object' && !Array.isArray(opt.xAxis)) {
      const xa = { ...(opt.xAxis as Record<string, unknown>) };
      xa.axisLabel = {
        fontSize: 10,
        ...(typeof xa.axisLabel === 'object' && xa.axisLabel ? (xa.axisLabel as Record<string, unknown>) : {}),
      };
      opt.xAxis = xa;
    }
  }

  return {
    backgroundColor: 'transparent',
    color: ['#3B82F6', '#F59E0B', '#16A34A', '#22D3EE', '#EF4444', '#A78BFA'],
    textStyle: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSize: isMobile ? 10 : 11,
      color: isDark ? '#94A3B8' : '#475569',
    },
    ...opt,
    tooltip: {
      confine: true,
      backgroundColor: isDark ? '#111827' : '#FFFFFF',
      borderColor: isDark ? '#273449' : '#CBD5E1',
      borderWidth: 1,
      padding: isMobile ? [6, 8] : [8, 10],
      textStyle: {
        color: isDark ? '#E5E7EB' : '#0F172A',
        fontFamily: '"JetBrains Mono", "Plus Jakarta Sans", monospace',
        fontSize: isMobile ? 10.5 : 11,
      },
      ...rawTooltip,
    },
  };
}

export function EChartBox({
  option,
  height = 280,
  mobileHeight,
  allowFullscreen = true,
  allowExport = true,
  allowSvgExport = false,
  renderer = 'canvas',
  loading = false,
  error = null,
  empty = false,
  emptyMessage = 'Belum ada data grafik untuk ditampilkan.',
  exportFilename,
  fullscreenTitle = 'Visualisasi Grafik Terminal',
  testId,
  onChartClick,
  onExportCsv,
  onRetry,
}: {
  option: EChartsCoreOption;
  height?: number;
  mobileHeight?: number;
  allowFullscreen?: boolean;
  allowExport?: boolean;
  allowSvgExport?: boolean;
  renderer?: EChartsRendererType;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  exportFilename?: string;
  fullscreenTitle?: string;
  testId?: string;
  onChartClick?: (params: Record<string, unknown>) => void;
  onExportCsv?: () => void;
  onRetry?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const fullChartRef = useRef<ECharts | null>(null);
  const onClickRef = useRef(onChartClick);
  const optionRef = useRef(option);
  const { theme } = useTerminal();
  const isMobile = useIsMobileViewport(768);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const effectiveHeight = getAdaptiveChartHeight(height, isMobile, mobileHeight);
  const isDark = theme === 'dark';

  useEffect(() => {
    onClickRef.current = onChartClick;
  }, [onChartClick]);

  useEffect(() => {
    optionRef.current = option;
  }, [option]);

  useEffect(() => {
    if (loading || error || empty || !containerRef.current) return;
    let cancelled = false;
    let obs: ResizeObserver | null = null;
    let chart: ECharts | null = null;

    const handleClick = (params: unknown) => {
      if (onClickRef.current && params && typeof params === 'object') {
        onClickRef.current(params as Record<string, unknown>);
      }
    };

    loadEChartsCore()
      .then((ec) => {
        if (cancelled || !containerRef.current) return;
        chart = ec.init(containerRef.current, isDark ? 'dark' : undefined, { renderer });
        chartRef.current = chart;
        chart.on('click', handleClick);
        chart.setOption(adaptEChartOptionForMobile(optionRef.current, isDark, isMobile), true);

        obs = new ResizeObserver(() => {
          chart?.resize();
        });
        obs.observe(containerRef.current);
        setEngineError(null);
        setEngineReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setEngineError(err instanceof Error ? err.message : 'Gagal memuat mesin grafik.');
        }
      });

    return () => {
      cancelled = true;
      setEngineReady(false);
      obs?.disconnect();
      if (chart) {
        chart.off('click', handleClick);
        chart.dispose();
      }
      chartRef.current = null;
    };
  }, [theme, renderer, loading, error, empty, isDark, isMobile]);

  useEffect(() => {
    if (!chartRef.current || !engineReady) return;
    chartRef.current.setOption(adaptEChartOptionForMobile(option, isDark, isMobile), true);
  }, [option, isDark, isMobile, engineReady]);

  useEffect(() => {
    if (!isFullscreen || !fullscreenContainerRef.current) return;
    let cancelled = false;
    let obs: ResizeObserver | null = null;
    let chart: ECharts | null = null;

    loadEChartsCore()
      .then((ec) => {
        if (cancelled || !fullscreenContainerRef.current) return;
        chart = ec.init(fullscreenContainerRef.current, isDark ? 'dark' : undefined, { renderer });
        fullChartRef.current = chart;
        chart.setOption(adaptEChartOptionForMobile(optionRef.current, isDark, false), true);
        obs = new ResizeObserver(() => {
          chart?.resize();
        });
        obs.observe(fullscreenContainerRef.current);
      })
      .catch(() => {
        // ignore fullscreen init error
      });

    return () => {
      cancelled = true;
      obs?.disconnect();
      chart?.dispose();
      fullChartRef.current = null;
    };
  }, [isFullscreen, theme, isDark, renderer]);

  useEffect(() => {
    if (!isFullscreen || !fullChartRef.current) return;
    fullChartRef.current.setOption(adaptEChartOptionForMobile(option, isDark, false), true);
  }, [isFullscreen, option, isDark]);

  const handleExportPng = () => {
    const instance = isFullscreen ? fullChartRef.current : chartRef.current;
    if (!instance) return;
    const dataUrl = instance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: isDark ? '#0B1120' : '#FFFFFF',
    });
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${exportFilename ?? 'WealthTerminal_Chart'}_${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
  };

  const handleExportSvg = async () => {
    const targetDom = isFullscreen ? fullscreenContainerRef.current : containerRef.current;
    if (!targetDom) return;
    const svgEl = targetDom.querySelector('svg');
    if (svgEl) {
      const serializer = new XMLSerializer();
      downloadSvgString(
        serializer.serializeToString(svgEl),
        `${exportFilename ?? 'WealthTerminal_Chart'}_${new Date().toISOString().slice(0, 10)}.svg`
      );
      return;
    }
    try {
      const ec = await loadEChartsCore();
      const tmp = document.createElement('div');
      tmp.style.width = `${targetDom.clientWidth || 720}px`;
      tmp.style.height = `${targetDom.clientHeight || effectiveHeight}px`;
      tmp.style.position = 'fixed';
      tmp.style.left = '-9999px';
      document.body.appendChild(tmp);
      const svgChart = ec.init(tmp, isDark ? 'dark' : undefined, { renderer: 'svg' });
      svgChart.setOption(adaptEChartOptionForMobile(option, isDark, false), true);
      const renderedSvg = tmp.querySelector('svg');
      if (renderedSvg) {
        downloadSvgString(
          new XMLSerializer().serializeToString(renderedSvg),
          `${exportFilename ?? 'WealthTerminal_Chart'}_${new Date().toISOString().slice(0, 10)}.svg`
        );
      }
      svgChart.dispose();
      document.body.removeChild(tmp);
    } catch {
      // ignore fallback svg errors
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Memuat visualisasi data"
        data-testid={testId}
        style={{ height: `${effectiveHeight}px` }}
        className="w-full rounded border border-[var(--wt-border)]/60 bg-[var(--wt-elevated)]/40 animate-pulse flex items-center justify-center text-[11px] font-mono text-[var(--wt-muted)]"
      >
        Memuat visualisasi data...
      </div>
    );
  }

  if (error || engineError) {
    return (
      <div
        data-testid={testId}
        style={{ height: `${effectiveHeight}px` }}
        className="w-full rounded border border-[var(--wt-negative)]/30 bg-[var(--wt-negative)]/5 flex flex-col items-center justify-center gap-2 px-4 text-center"
      >
        <p className="text-xs text-[var(--wt-negative)] font-medium">{error ?? engineError}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
            Muat Ulang Grafik
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div
        data-testid={testId}
        style={{ height: `${effectiveHeight}px` }}
        className="w-full rounded border border-dashed border-[var(--wt-border)] flex items-center justify-center px-4 text-center text-xs text-[var(--wt-muted)]"
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <>
      <div className="relative w-full min-w-0">
        {height >= 180 && (allowFullscreen || allowExport || allowSvgExport || Boolean(onExportCsv)) && (
          <div className="absolute right-1 top-0.5 z-10 flex items-center gap-1">
            {onExportCsv && (
              <button
                type="button"
                onClick={onExportCsv}
                aria-label="Ekspor data grafik CSV"
                title="Ekspor CSV"
                className="min-h-[30px] sm:min-h-0 sm:h-6 px-2 sm:px-1.5 flex items-center justify-center rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]/90 text-[10px] font-mono text-[var(--wt-muted)] hover:text-[var(--wt-blue)] transition-colors whitespace-nowrap shrink-0"
              >
                CSV
              </button>
            )}
            {allowSvgExport && (
              <button
                type="button"
                onClick={() => {
                  void handleExportSvg();
                }}
                aria-label="Ekspor grafik SVG"
                title="Ekspor SVG"
                className="min-h-[30px] sm:min-h-0 sm:h-6 px-2 sm:px-1.5 flex items-center justify-center rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]/90 text-[10px] font-mono text-[var(--wt-muted)] hover:text-[var(--wt-blue)] transition-colors whitespace-nowrap shrink-0"
              >
                SVG
              </button>
            )}
            {allowExport && (
              <button
                type="button"
                onClick={handleExportPng}
                aria-label="Ekspor grafik PNG"
                title="Ekspor PNG"
                className="w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]/90 text-[var(--wt-muted)] hover:text-[var(--wt-blue)] transition-colors shrink-0"
              >
                <Download className="w-3 h-3" />
              </button>
            )}
            {allowFullscreen && (
              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                aria-label="Perbesar grafik ke layar penuh"
                title="Layar Penuh"
                className="w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]/90 text-[var(--wt-muted)] hover:text-[var(--wt-blue)] transition-colors shrink-0"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
        <div
          ref={containerRef}
          data-testid={testId}
          style={{ width: '100%', height: `${effectiveHeight}px` }}
        />
      </div>

      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--wt-bg)] flex flex-col wt-safe-top wt-safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-label={fullscreenTitle}
        >
          <div className="h-12 px-4 flex items-center justify-between border-b border-[var(--wt-border)] shrink-0">
            <span className="font-heading text-xs sm:text-sm font-semibold text-[var(--wt-text)] truncate">
              {fullscreenTitle}
            </span>
            <div className="flex items-center gap-2">
              {onExportCsv && (
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="wt-btn-secondary !h-8 !px-2.5 whitespace-nowrap shrink-0"
                >
                  <span>Ekspor CSV</span>
                </button>
              )}
              {allowSvgExport && (
                <button
                  type="button"
                  onClick={() => {
                    void handleExportSvg();
                  }}
                  className="wt-btn-secondary !h-8 !px-2.5 whitespace-nowrap shrink-0"
                >
                  <span>Ekspor SVG</span>
                </button>
              )}
              {allowExport && (
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="wt-btn-secondary !h-8 !px-2.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor PNG</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                aria-label="Tutup mode layar penuh"
                className="wt-btn-secondary !h-8 !px-2.5 whitespace-nowrap shrink-0"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </button>
            </div>
          </div>
          <div className="flex-1 p-3 sm:p-5 min-h-0">
            <div ref={fullscreenContainerRef} className="w-full h-full" />
          </div>
        </div>
      )}
    </>
  );
}

export interface LWBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export function LightweightPriceChart({
  bars,
  chartType = 'candlestick',
  height = 380,
  mobileHeight,
  overlays = {},
  horizontalLines = [],
  comparisonSeries = [],
  showControls = true,
  allowModeToggle = false,
  defaultRange = 'ALL',
  syncGroupId = 'primary',
  exportFilename,
  testId,
}: {
  bars: LWBar[];
  chartType?: 'candlestick' | 'ohlc' | 'line' | 'area';
  height?: number;
  mobileHeight?: number;
  overlays?: {
    sma20?: Array<number | null>;
    sma50?: Array<number | null>;
    sma200?: Array<number | null>;
    bbUpper?: Array<number | null>;
    bbLower?: Array<number | null>;
    vwap?: Array<number | null>;
  };
  horizontalLines?: Array<{ price: number; label: string; color: string }>;
  comparisonSeries?: Array<{
    symbol: string;
    color: string;
    bars: Array<{ date: string; close: number }>;
  }>;
  showControls?: boolean;
  allowModeToggle?: boolean;
  defaultRange?: ChartRangeKey;
  syncGroupId?: string;
  exportFilename?: string;
  testId?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);
  const instanceIdRef = useRef(`lw-${Math.random().toString(36).slice(2, 8)}`);
  const { theme } = useTerminal();
  const uiPrefs = useSafeUiPreferences();
  const isMobile = useIsMobileViewport(768);

  const [range, setRange] = useState<ChartRangeKey>(defaultRange);
  const [localMode, setLocalMode] = useState<'candlestick' | 'line'>(
    chartType === 'line' || chartType === 'area' ? 'line' : 'candlestick'
  );
  const [showVwap, setShowVwap] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [crosshairBar, setCrosshairBar] = useState<LWBar | null>(null);
  const [syncedDate, setSyncedDate] = useState<string | null>(null);

  const effectiveChartType = allowModeToggle ? localMode : chartType;
  const chartPrefs = uiPrefs.charts;

  const { bars: rangedBarsRaw, startIndex } = useMemo(
    () => sliceBarsByRange(bars, range),
    [bars, range]
  );

  const rangedBars = useMemo(
    () => (rangedBarsRaw.length > 1500 ? downsampleOHLC(rangedBarsRaw, 1200) : rangedBarsRaw),
    [rangedBarsRaw]
  );

  const slicedOverlays = useMemo(() => {
    if (!chartPrefs.showIndicators) return {};
    const sliceArr = (arr?: Array<number | null>) => (arr ? arr.slice(startIndex) : undefined);
    return {
      sma20: sliceArr(overlays.sma20),
      sma50: sliceArr(overlays.sma50),
      sma200: sliceArr(overlays.sma200),
      bbUpper: sliceArr(overlays.bbUpper),
      bbLower: sliceArr(overlays.bbLower),
      vwap: overlays.vwap ? sliceArr(overlays.vwap) : showVwap ? computeVWAP(rangedBars) : undefined,
    };
  }, [overlays, startIndex, showVwap, rangedBars, chartPrefs.showIndicators]);

  const effectiveHeight = isFullscreen
    ? Math.max(300, typeof window !== 'undefined' ? window.innerHeight - 108 : 520)
    : getAdaptiveChartHeight(height, isMobile, mobileHeight);

  const hasVolumeData = useMemo(
    () => chartPrefs.showVolume && rangedBars.some((b) => (b.volume ?? 0) > 0),
    [rangedBars, chartPrefs.showVolume]
  );

  useEffect(() => {
    if (!chartPrefs.syncCrosshair || typeof window === 'undefined') return;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sourceId: string; syncGroupId: string; date: string | null }>).detail;
      if (!detail || detail.sourceId === instanceIdRef.current || detail.syncGroupId !== syncGroupId) return;
      setSyncedDate(detail.date);
    };
    window.addEventListener('wt:chart-crosshair', handler as EventListener);
    return () => window.removeEventListener('wt:chart-crosshair', handler as EventListener);
  }, [chartPrefs.syncCrosshair, syncGroupId]);

  useEffect(() => {
    if (!containerRef.current || rangedBars.length === 0) return;
    const isDark = theme === 'dark';

    const chart: IChartApi = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: effectiveHeight,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#151F30' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: isMobile ? 10 : 11,
      },
      grid: {
        vertLines: {
          visible: chartPrefs.showGrid,
          color: isDark ? '#1E293B' : '#EEF2F6',
        },
        horzLines: {
          visible: chartPrefs.showGrid,
          color: isDark ? '#1E293B' : '#EEF2F6',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? '#273449' : '#E2E7F0',
        autoScale: chartPrefs.autoScale,
      },
      timeScale: {
        borderColor: isDark ? '#273449' : '#E2E7F0',
        timeVisible: true,
      },
      crosshair: {
        mode: chartPrefs.showCrosshair ? 0 : 2,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: !isMobile || isFullscreen,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });
    chartInstanceRef.current = chart;

    let mainSeries;
    if (effectiveChartType === 'candlestick') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#16A34A',
        downColor: '#EF4444',
        borderVisible: false,
        wickUpColor: '#16A34A',
        wickDownColor: '#EF4444',
      });
      mainSeries.setData(
        rangedBars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (effectiveChartType === 'ohlc') {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: '#16A34A',
        downColor: '#EF4444',
      });
      mainSeries.setData(
        rangedBars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (effectiveChartType === 'area') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#3B82F6',
        topColor: isDark ? 'rgba(59, 130, 246, 0.25)' : 'rgba(37, 99, 235, 0.20)',
        bottomColor: 'rgba(59, 130, 246, 0.01)',
        lineWidth: 2,
      });
      mainSeries.setData(rangedBars.map((b) => ({ time: b.date as Time, value: b.close })));
    } else {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#3B82F6',
        lineWidth: 2,
      });
      mainSeries.setData(rangedBars.map((b) => ({ time: b.date as Time, value: b.close })));
    }

    for (const hl of horizontalLines) {
      mainSeries.createPriceLine({
        price: hl.price,
        color: hl.color,
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: hl.label,
      });
    }

    // Optional normalized comparison overlays (rebased to primary initial close)
    if (comparisonSeries.length > 0 && rangedBars.length > 0) {
      const baseClose = rangedBars[0].close || 1;
      const startDate = rangedBars[0].date;
      const endDate = rangedBars[rangedBars.length - 1].date;
      for (const comp of comparisonSeries) {
        const compBars = comp.bars.filter((b) => b.date >= startDate && b.date <= endDate);
        if (compBars.length < 2 || compBars[0].close <= 0) continue;
        const compBase = compBars[0].close;
        const s = chart.addSeries(LineSeries, {
          color: comp.color,
          lineWidth: 2,
          lineStyle: 1,
          title: comp.symbol,
          priceLineVisible: false,
        });
        s.setData(
          compBars.map((b) => ({
            time: b.date as Time,
            value: Number(((b.close / compBase) * baseClose).toFixed(2)),
          }))
        );
      }
    }

    if (hasVolumeData) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        rangedBars.map((b) => ({
          time: b.date as Time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? 'rgba(22, 163, 74, 0.35)' : 'rgba(239, 68, 68, 0.35)',
        }))
      );
    }

    const addOverlayLine = (arr: Array<number | null> | undefined, color: string) => {
      if (!arr) return;
      const s = chart.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      const pts = rangedBars
        .map((b, i) => (arr[i] !== null && arr[i] !== undefined ? { time: b.date as Time, value: arr[i] as number } : null))
        .filter((x): x is { time: Time; value: number } => x !== null);
      if (pts.length) s.setData(pts);
    };

    addOverlayLine(slicedOverlays.sma20, '#22D3EE');
    addOverlayLine(slicedOverlays.sma50, '#F59E0B');
    addOverlayLine(slicedOverlays.sma200, '#A78BFA');
    addOverlayLine(slicedOverlays.bbUpper, 'rgba(148, 163, 184, 0.55)');
    addOverlayLine(slicedOverlays.bbLower, 'rgba(148, 163, 184, 0.55)');
    addOverlayLine(slicedOverlays.vwap, '#EC4899');

    chart.timeScale().fitContent();

    const barMap = new Map(rangedBars.map((b) => [b.date, b]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setCrosshairBar(null);
        if (chartPrefs.syncCrosshair && typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('wt:chart-crosshair', {
              detail: { sourceId: instanceIdRef.current, syncGroupId, date: null },
            })
          );
        }
        return;
      }
      const key = typeof param.time === 'string' ? param.time : '';
      setCrosshairBar(barMap.get(key) ?? null);
      if (chartPrefs.syncCrosshair && typeof window !== 'undefined' && key) {
        window.dispatchEvent(
          new CustomEvent('wt:chart-crosshair', {
            detail: { sourceId: instanceIdRef.current, syncGroupId, date: key },
          })
        );
      }
    });

    const obs = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    obs.observe(containerRef.current);

    return () => {
      obs.disconnect();
      chartInstanceRef.current = null;
      chart.remove();
    };
  }, [
    rangedBars,
    effectiveChartType,
    effectiveHeight,
    theme,
    slicedOverlays,
    horizontalLines,
    comparisonSeries,
    hasVolumeData,
    isMobile,
    isFullscreen,
    chartPrefs.showGrid,
    chartPrefs.showCrosshair,
    chartPrefs.autoScale,
    chartPrefs.syncCrosshair,
    syncGroupId,
  ]);

  const activeBar = useMemo(() => {
    if (crosshairBar) return crosshairBar;
    if (syncedDate) {
      const match = rangedBars.find((b) => b.date === syncedDate);
      if (match) return match;
    }
    return rangedBars[rangedBars.length - 1] ?? null;
  }, [crosshairBar, syncedDate, rangedBars]);

  const handleExportChartPng = () => {
    const chart = chartInstanceRef.current;
    if (!chart) return;
    try {
      const canvas = chart.takeScreenshot();
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `${exportFilename ?? 'WealthTerminal_PriceChart'}_${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
    } catch {
      // ignore if canvas blocked
    }
  };

  const handleExportBarsCsv = () => {
    exportToCSV(
      `${exportFilename ?? 'WealthTerminal_OHLCV'}_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Open', 'High', 'Low', 'Close', 'Volume'],
      rangedBars.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume ?? 0])
    );
  };

  const chartBody = (
    <div className="space-y-1.5 min-w-0">
      {showControls && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
          <div
            role="group"
            aria-label="Rentang waktu grafik harga"
            className="inline-flex max-w-full overflow-x-auto wt-no-scrollbar items-center p-0.5 rounded-md bg-[var(--wt-bg)] border border-[var(--wt-border)] gap-0.5"
          >
            {CHART_RANGE_OPTIONS.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRange(opt.value)}
                  className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2 sm:px-2 rounded font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--wt-blue-fill)] text-white font-semibold'
                      : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {activeBar && (
              <div className="hidden md:flex items-center gap-2 font-mono tabular-nums text-[10.5px] text-[var(--wt-muted)] mr-1">
                <span>{activeBar.date}</span>
                <span>O:{activeBar.open.toLocaleString('id-ID')}</span>
                <span>H:{activeBar.high.toLocaleString('id-ID')}</span>
                <span>L:{activeBar.low.toLocaleString('id-ID')}</span>
                <span className="text-[var(--wt-text)] font-semibold">
                  C:{activeBar.close.toLocaleString('id-ID')}
                </span>
              </div>
            )}

            {allowModeToggle && (
              <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--wt-bg)] border border-[var(--wt-border)] gap-0.5">
                <button
                  type="button"
                  aria-pressed={localMode === 'candlestick'}
                  onClick={() => setLocalMode('candlestick')}
                  className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2 rounded font-medium text-[10px] transition-colors whitespace-nowrap shrink-0 ${
                    localMode === 'candlestick'
                      ? 'bg-[var(--wt-blue-fill)] text-white'
                      : 'text-[var(--wt-muted)]'
                  }`}
                >
                  Candlestick
                </button>
                <button
                  type="button"
                  aria-pressed={localMode === 'line'}
                  onClick={() => setLocalMode('line')}
                  className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2 rounded font-medium text-[10px] transition-colors whitespace-nowrap shrink-0 ${
                    localMode === 'line'
                      ? 'bg-[var(--wt-blue-fill)] text-white'
                      : 'text-[var(--wt-muted)]'
                  }`}
                >
                  Line
                </button>
              </div>
            )}

            {hasVolumeData && (
              <button
                type="button"
                aria-pressed={showVwap}
                onClick={() => setShowVwap((v) => !v)}
                className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2 rounded border font-mono text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showVwap
                    ? 'border-[#EC4899]/60 bg-[#EC4899]/10 text-[#EC4899]'
                    : 'border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                }`}
              >
                VWAP
              </button>
            )}

            <button
              type="button"
              onClick={handleExportBarsCsv}
              title="Ekspor OHLCV CSV"
              aria-label="Ekspor data harga CSV"
              className="min-h-[32px] sm:min-h-0 sm:h-6 px-2 sm:px-1.5 rounded border border-[var(--wt-border)] font-mono text-[10px] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] whitespace-nowrap shrink-0"
            >
              CSV
            </button>

            <button
              type="button"
              onClick={handleExportChartPng}
              title="Ekspor PNG"
              aria-label="Ekspor grafik ke PNG"
              className="w-8 h-8 sm:h-6 sm:w-6 flex items-center justify-center rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] shrink-0"
            >
              <Download className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => chartInstanceRef.current?.timeScale().fitContent()}
              title="Reset Zoom Grafik"
              aria-label="Reset zoom grafik"
              className="min-h-[32px] sm:min-h-0 sm:h-6 px-2 sm:px-1.5 rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Grafik Layar Penuh'}
              aria-label={isFullscreen ? 'Keluar layar penuh' : 'Buka grafik layar penuh'}
              className="w-8 h-8 sm:h-6 sm:w-6 flex items-center justify-center rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
            >
              {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
          </div>
        </div>
      )}

      {activeBar && (
        <div className="flex md:hidden items-center justify-between gap-2 font-mono tabular-nums text-[10px] text-[var(--wt-muted)] px-0.5">
          <span>{activeBar.date}</span>
          <span>
            O {activeBar.open.toLocaleString('id-ID')} · H {activeBar.high.toLocaleString('id-ID')} · L{' '}
            {activeBar.low.toLocaleString('id-ID')} ·{' '}
            <strong className="text-[var(--wt-text)]">
              C {activeBar.close.toLocaleString('id-ID')}
            </strong>
          </span>
        </div>
      )}

      <div
        ref={containerRef}
        data-testid={testId}
        className="w-full"
        style={{ height: `${effectiveHeight}px` }}
      />
    </div>
  );

  if (isFullscreen) {
    return (
      <div
        className="fixed inset-0 z-50 bg-[var(--wt-bg)] p-3 sm:p-5 flex flex-col wt-safe-top wt-safe-bottom"
        role="dialog"
        aria-modal="true"
        aria-label="Grafik Harga Layar Penuh"
      >
        <div className="flex-1 min-h-0">{chartBody}</div>
      </div>
    );
  }

  return chartBody;
}
