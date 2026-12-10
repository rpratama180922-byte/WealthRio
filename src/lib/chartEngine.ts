import { exportToCSV } from './exporters.ts';

export type ChartThemeMode = 'dark' | 'light';

export interface ChartThemeTokens {
  mode: ChartThemeMode;
  bg: string;
  panel: string;
  elevated: string;
  border: string;
  gridLine: string;
  primary: string;
  cyan: string;
  positive: string;
  negative: string;
  warning: string;
  purple: string;
  text: string;
  muted: string;
  palette: string[];
}

export function getChartThemeTokens(mode: ChartThemeMode): ChartThemeTokens {
  if (mode === 'dark') {
    return {
      mode: 'dark',
      bg: '#0B1120',
      panel: '#151F30',
      elevated: '#111827',
      border: '#273449',
      gridLine: '#1E293B',
      primary: '#3B82F6',
      cyan: '#22D3EE',
      positive: '#16A34A',
      negative: '#EF4444',
      warning: '#F59E0B',
      purple: '#A78BFA',
      text: '#E5E7EB',
      muted: '#94A3B8',
      palette: ['#3B82F6', '#F59E0B', '#16A34A', '#22D3EE', '#EF4444', '#A78BFA', '#EC4899'],
    };
  }
  return {
    mode: 'light',
    bg: '#F5F7FA',
    panel: '#FFFFFF',
    elevated: '#F1F5F9',
    border: '#E2E7F0',
    gridLine: '#EEF2F6',
    primary: '#2563EB',
    cyan: '#0891B2',
    positive: '#16A34A',
    negative: '#DC2626',
    warning: '#D97706',
    purple: '#7C3AED',
    text: '#0F172A',
    muted: '#475569',
    palette: ['#2563EB', '#D97706', '#16A34A', '#0891B2', '#DC2626', '#7C3AED', '#DB2777'],
  };
}

/**
 * Largest-Triangle-Three-Buckets (LTTB) downsampling for large numeric series.
 * Preserves first/last points and visual peaks/troughs without distorting trend shape.
 */
export function downsampleLTTB<T>(
  data: T[],
  threshold: number,
  getX: (item: T, index: number) => number,
  getY: (item: T, index: number) => number
): T[] {
  const len = data.length;
  if (threshold >= len || threshold <= 2 || len <= 2) {
    return data.slice();
  }

  const sampled: T[] = [];
  const every = (len - 2) / (threshold - 2);
  let a = 0;
  sampled.push(data[a]);

  for (let i = 0; i < threshold - 2; i++) {
    let avgRangeStart = Math.floor((i + 1) * every) + 1;
    let avgRangeEnd = Math.floor((i + 2) * every) + 1;
    avgRangeEnd = avgRangeEnd < len ? avgRangeEnd : len;
    if (avgRangeStart >= len) avgRangeStart = len - 1;

    let avgX = 0;
    let avgY = 0;
    const avgRangeLength = Math.max(1, avgRangeEnd - avgRangeStart);
    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += getX(data[j], j);
      avgY += getY(data[j], j);
    }
    avgX /= avgRangeLength;
    avgY /= avgRangeLength;

    let rangeOffs = Math.floor(i * every) + 1;
    const rangeTo = Math.min(len - 1, Math.floor((i + 1) * every) + 1);

    const pointAX = getX(data[a], a);
    const pointAY = getY(data[a], a);

    let maxArea = -1;
    let nextA = rangeOffs;

    for (; rangeOffs < rangeTo; rangeOffs++) {
      const area = Math.abs(
        (pointAX - avgX) * (getY(data[rangeOffs], rangeOffs) - pointAY) -
          (pointAX - getX(data[rangeOffs], rangeOffs)) * (avgY - pointAY)
      );
      if (area > maxArea) {
        maxArea = area;
        nextA = rangeOffs;
      }
    }

    sampled.push(data[nextA]);
    a = nextA;
  }

  sampled.push(data[len - 1]);
  return sampled;
}

export function downsampleTimeSeries<T extends { date?: string; value: number }>(
  series: T[],
  maxPoints = 600
): T[] {
  return downsampleLTTB(
    series,
    maxPoints,
    (_, idx) => idx,
    (item) => (Number.isFinite(item.value) ? item.value : 0)
  );
}

/**
 * Bucket-aggregates large OHLCV arrays when exceeding maxBars while preserving
 * exact bucket Open, max High, min Low, last Close, and summed Volume.
 */
export function downsampleOHLC<
  T extends { date: string; open: number; high: number; low: number; close: number; volume?: number },
>(bars: T[], maxBars = 1200): T[] {
  if (bars.length <= maxBars || maxBars < 10) return bars;
  const bucketSize = Math.ceil(bars.length / maxBars);
  const out: T[] = [];
  for (let i = 0; i < bars.length; i += bucketSize) {
    const slice = bars.slice(i, i + bucketSize);
    if (slice.length === 0) continue;
    const first = slice[0];
    const last = slice[slice.length - 1];
    let high = first.high;
    let low = first.low;
    let vol = 0;
    for (const b of slice) {
      if (b.high > high) high = b.high;
      if (b.low < low) low = b.low;
      vol += b.volume ?? 0;
    }
    out.push({
      ...last,
      date: last.date,
      open: first.open,
      high,
      low,
      close: last.close,
      volume: vol,
    });
  }
  return out;
}

export function exportChartDatasetCSV(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  exportToCSV(filename, headers, rows);
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

export function downloadSvgString(svgMarkup: string, filename: string) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  link.click();
  URL.revokeObjectURL(url);
}

/* ============================================================================
 * Power BI-style Saved Analytical Views (Local Persistence)
 * ========================================================================== */

export type AnalyticalViewScope = 'markets' | 'sectors' | 'portfolio' | 'valuation' | 'risk' | 'quant';

export interface SavedAnalyticalView {
  id: string;
  scope: AnalyticalViewScope;
  name: string;
  createdAt: string;
  filters: {
    selectedSector?: string;
    selectedTickers?: string[];
    timeframe?: string;
    metric?: string;
    indexFilter?: string;
    capTier?: string;
  };
}

const SAVED_VIEWS_KEY = 'wt_saved_analytical_views_v1';

export function loadSavedAnalyticalViews(
  scope?: AnalyticalViewScope,
  storage?: Pick<Storage, 'getItem'> | null
): SavedAnalyticalView[] {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(SAVED_VIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (v): v is SavedAnalyticalView =>
        Boolean(v && typeof v === 'object' && typeof v.id === 'string' && typeof v.name === 'string')
    );
    return scope ? valid.filter((v) => v.scope === scope) : valid;
  } catch {
    return [];
  }
}

export function saveAnalyticalView(
  view: Omit<SavedAnalyticalView, 'id' | 'createdAt'> & { id?: string },
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): SavedAnalyticalView[] {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const existing = loadSavedAnalyticalViews(undefined, store);
  const entry: SavedAnalyticalView = {
    id: view.id ?? `view_${Date.now().toString(36)}`,
    scope: view.scope,
    name: view.name.trim() || 'Tampilan Analitik',
    createdAt: new Date().toISOString(),
    filters: view.filters,
  };
  const next = [entry, ...existing.filter((v) => v.id !== entry.id)].slice(0, 24);
  if (store) {
    try {
      store.setItem(SAVED_VIEWS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next.filter((v) => v.scope === view.scope);
}

export function deleteAnalyticalView(
  id: string,
  scope?: AnalyticalViewScope,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): SavedAnalyticalView[] {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const existing = loadSavedAnalyticalViews(undefined, store);
  const next = existing.filter((v) => v.id !== id);
  if (store) {
    try {
      store.setItem(SAVED_VIEWS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return scope ? next.filter((v) => v.scope === scope) : next;
}

/* ============================================================================
 * Financial Visualization Data Builders
 * ========================================================================== */

export interface WaterfallStep {
  label: string;
  value: number;
  kind: 'start' | 'delta' | 'total';
  meta?: string;
}

export function buildPortfolioAttributionWaterfall(
  holdings: Array<{
    symbol: string;
    costBasisValue?: number;
    marketValue: number | null;
    unrealizedPnl: number | null;
  }>,
  cashBalance = 0,
  realizedPnl = 0,
  dividendIncome = 0,
  maxItems = 8
): WaterfallStep[] {
  const active = holdings
    .filter((h) => h.marketValue !== null && h.unrealizedPnl !== null)
    .map((h) => ({
      symbol: h.symbol,
      pnl: h.unrealizedPnl ?? 0,
      cost: Math.max(0, (h.marketValue ?? 0) - (h.unrealizedPnl ?? 0)),
    }));

  const totalCost = active.reduce((s, h) => s + h.cost, 0) + Math.max(0, cashBalance);
  const sorted = [...active].sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl));
  const top = sorted.slice(0, maxItems);
  const rest = sorted.slice(maxItems);
  const restPnl = rest.reduce((s, h) => s + h.pnl, 0);

  const steps: WaterfallStep[] = [
    { label: 'Modal + Kas', value: Math.round(totalCost), kind: 'start', meta: 'Basis Investasi' },
  ];

  for (const h of top) {
    steps.push({
      label: h.symbol,
      value: Math.round(h.pnl),
      kind: 'delta',
      meta: 'Unrealized P/L',
    });
  }

  if (rest.length > 0 && Math.abs(restPnl) > 0) {
    steps.push({
      label: `Lainnya (${rest.length})`,
      value: Math.round(restPnl),
      kind: 'delta',
      meta: 'Gabungan emiten minor',
    });
  }

  if (Math.abs(realizedPnl) > 0) {
    steps.push({ label: 'Realized P/L', value: Math.round(realizedPnl), kind: 'delta', meta: 'Keuntungan terealisasi' });
  }
  if (Math.abs(dividendIncome) > 0) {
    steps.push({ label: 'Dividen', value: Math.round(dividendIncome), kind: 'delta', meta: 'Pendapatan dividen' });
  }

  const endingTotal = steps.reduce((s, step) => s + step.value, 0);
  steps.push({ label: 'Nilai Total', value: Math.round(endingTotal), kind: 'total', meta: 'NAV Portofolio' });
  return steps;
}

export function buildDcfValuationBridge(params: {
  pvStage1: number;
  pvTerminal: number;
  cashAndEquivalents: number;
  totalDebt: number;
}): WaterfallStep[] {
  const enterpriseValue = params.pvStage1 + params.pvTerminal;
  const equityValue = enterpriseValue + params.cashAndEquivalents - params.totalDebt;
  return [
    { label: 'PV FCF Eksplisit', value: Math.round(params.pvStage1), kind: 'start', meta: 'Stage 1 Cash Flow' },
    { label: 'PV Terminal', value: Math.round(params.pvTerminal), kind: 'delta', meta: 'Terminal Value' },
    { label: 'Enterprise Value', value: Math.round(enterpriseValue), kind: 'total', meta: 'EV Total' },
    { label: '+ Kas & Setara', value: Math.round(params.cashAndEquivalents), kind: 'delta', meta: 'Penambahan Kas' },
    { label: '- Total Utang', value: -Math.round(Math.abs(params.totalDebt)), kind: 'delta', meta: 'Pengurangan Utang' },
    { label: 'Equity Value', value: Math.round(equityValue), kind: 'total', meta: 'Nilai Intrinsik Ekuitas' },
  ];
}

export interface MonthlyReturnMatrix {
  years: string[];
  months: string[];
  cells: Array<[number, number, number]>;
  min: number;
  max: number;
}

const MONTH_LABELS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];

export function buildMonthlyReturnMatrix(
  entries: Array<{ year: number; month: number; returnPct: number }>
): MonthlyReturnMatrix {
  if (entries.length === 0) {
    return { years: [], months: MONTH_LABELS_ID, cells: [], min: -10, max: 10 };
  }
  const uniqueYears = Array.from(new Set(entries.map((e) => e.year))).sort((a, b) => a - b);
  const yearIndex = new Map(uniqueYears.map((y, idx) => [y, idx]));
  const cells: Array<[number, number, number]> = [];
  let min = 0;
  let max = 0;

  for (const e of entries) {
    const yIdx = yearIndex.get(e.year);
    const mIdx = e.month - 1;
    if (yIdx === undefined || mIdx < 0 || mIdx > 11) continue;
    const val = Number(e.returnPct.toFixed(2));
    cells.push([mIdx, yIdx, val]);
    if (val < min) min = val;
    if (val > max) max = val;
  }

  return {
    years: uniqueYears.map(String),
    months: MONTH_LABELS_ID,
    cells,
    min: Number(Math.min(min, -1).toFixed(2)),
    max: Number(Math.max(max, 1).toFixed(2)),
  };
}

export interface HistogramBin {
  label: string;
  start: number;
  end: number;
  midpoint: number;
  count: number;
  frequencyPct: number;
}

export function buildHistogramBins(values: number[], binCount = 16): HistogramBin[] {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) return [];
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  if (max === min) {
    return [
      {
        label: min.toFixed(2),
        start: min,
        end: max,
        midpoint: min,
        count: clean.length,
        frequencyPct: 100,
      },
    ];
  }
  const safeBins = Math.max(4, Math.min(40, binCount));
  const step = (max - min) / safeBins;
  const counts = new Array<number>(safeBins).fill(0);
  for (const v of clean) {
    let idx = Math.floor((v - min) / step);
    if (idx >= safeBins) idx = safeBins - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }
  return counts.map((count, i) => {
    const start = min + i * step;
    const end = start + step;
    const midpoint = (start + end) / 2;
    return {
      label: `${midpoint.toFixed(1)}%`,
      start,
      end,
      midpoint,
      count,
      frequencyPct: Number(((count / clean.length) * 100).toFixed(2)),
    };
  });
}

export interface VarDistributionBin extends HistogramBin {
  zone: 'tail99' | 'tail95' | 'normal';
}

export function buildVarLossDistribution(
  dailyReturnsPct: number[],
  var95LossPct: number,
  var99LossPct?: number,
  binCount = 24
): VarDistributionBin[] {
  const bins = buildHistogramBins(dailyReturnsPct, binCount);
  const thresh95 = -Math.abs(var95LossPct);
  const thresh99 = var99LossPct !== undefined ? -Math.abs(var99LossPct) : thresh95 * 1.35;
  return bins.map((b) => ({
    ...b,
    zone: b.midpoint <= thresh99 ? 'tail99' : b.midpoint <= thresh95 ? 'tail95' : 'normal',
  }));
}
