export type UiDensity = 'compact' | 'default' | 'comfortable';
export type UiFontScale = 'small' | 'medium' | 'large';
export type UiSurfaceStyle = 'terminal' | 'glass';

export type DashboardWidgetId =
  | 'macroStrip'
  | 'marketIntelligenceSummary'
  | 'executiveIntelligence'
  | 'dailyBrief'
  | 'primaryAnalytics'
  | 'allocation'
  | 'watchlistWidget'
  | 'marketBreadth'
  | 'recentTransactions'
  | 'riskSummary'
  | 'economicCalendar'
  | 'marketHeatmap'
  | 'contributors';

export type DashboardPresetId =
  | 'MARKET_MONITOR'
  | 'PORTFOLIO_MONITOR'
  | 'FUNDAMENTAL_RESEARCH'
  | 'QUANT_RESEARCH'
  | 'TRADING_BACKTESTING'
  | 'RISK_MANAGEMENT';

export type WidgetColSpan = 4 | 6 | 8 | 12;

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  label: string;
  description: string;
  visible: boolean;
  colSpan: WidgetColSpan;
  order: number;
}

export interface ChartIndicatorPreset {
  id: string;
  name: string;
  indicators: string[];
  chartType: 'candlestick' | 'ohlc' | 'line' | 'area';
  showVwap: boolean;
  showVolume: boolean;
}

export interface TerminalUiPreferences {
  interface: {
    density: UiDensity;
    fontScale: UiFontScale;
    sidebarCollapsed: boolean;
    stickyHeader: boolean;
    reducedMotion: boolean;
    showSecondaryInfo: boolean;
    showEmptyWidgets: boolean;
    surfaceStyle: UiSurfaceStyle;
  };
  dashboard: {
    showMarketOverview: boolean;
    showPortfolioKpis: boolean;
    showWatchlist: boolean;
    showMarketBreadth: boolean;
    showTopGainersLosers: boolean;
    showPortfolioAllocation: boolean;
    showRecentTransactions: boolean;
    showAiInsights: boolean;
    showRiskSummary: boolean;
    activePreset: DashboardPresetId;
    widgets: DashboardWidgetConfig[];
  };
  charts: {
    showVolume: boolean;
    showGrid: boolean;
    showCrosshair: boolean;
    showIndicators: boolean;
    autoScale: boolean;
    syncCrosshair: boolean;
    savedPresets: ChartIndicatorPreset[];
  };
  notifications: {
    enabled: boolean;
    sound: boolean;
    desktop: boolean;
    priceAlerts: boolean;
    portfolioAlerts: boolean;
    technicalAlerts: boolean;
    fundamentalAlerts: boolean;
    dividendAlerts: boolean;
    backtestAlerts: boolean;
    systemAlerts: boolean;
    quietHoursEnabled: boolean;
    quietHoursStart: string; // HH:mm
    quietHoursEnd: string;   // HH:mm
  };
}

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  {
    id: 'macroStrip',
    label: 'Strip Makro & Kurs',
    description: 'IHSG, LQ45, USD/IDR, BI Rate & inflasi',
    visible: true,
    colSpan: 12,
    order: 0,
  },
  {
    id: 'marketIntelligenceSummary',
    label: 'Ringkasan Intelijen Pasar',
    description: 'Sentimen berita IDX & dampak portofolio (Search Grounding)',
    visible: true,
    colSpan: 12,
    order: 1,
  },
  {
    id: 'executiveIntelligence',
    label: 'Intelijen Eksekutif & Risiko',
    description: 'Skor kesehatan, likuiditas RDN & ringkasan aksi',
    visible: true,
    colSpan: 12,
    order: 2,
  },
  {
    id: 'primaryAnalytics',
    label: 'Grafik Utama & Harga Emiten',
    description: 'Kurva ekuitas vs IHSG atau grafik teknikal emiten',
    visible: true,
    colSpan: 8,
    order: 3,
  },
  {
    id: 'allocation',
    label: 'Alokasi Sektor & Aset',
    description: 'Komposisi bobot sektor portofolio aktif',
    visible: true,
    colSpan: 4,
    order: 4,
  },
  {
    id: 'watchlistWidget',
    label: 'Pantauan Watchlist',
    description: 'Emiten watchlist dengan target beli & perubahan harian',
    visible: true,
    colSpan: 6,
    order: 5,
  },
  {
    id: 'marketBreadth',
    label: 'Breadth & Top Movers BEI',
    description: 'Rasio naik/turun pasar, top gainers & top losers',
    visible: true,
    colSpan: 6,
    order: 6,
  },
  {
    id: 'recentTransactions',
    label: 'Transaksi Terbaru',
    description: 'Mutasi eksekusi beli, jual, dividen & kas RDN terakhir',
    visible: true,
    colSpan: 6,
    order: 7,
  },
  {
    id: 'riskSummary',
    label: 'Ringkasan Risiko & Konsentrasi',
    description: 'Drawdown, batas volatilitas & konsentrasi saham/sektor',
    visible: true,
    colSpan: 6,
    order: 8,
  },
  {
    id: 'dailyBrief',
    label: 'Agenda & Brief Harian',
    description: 'Checklist prioritas pasar dan aksi korporasi hari ini',
    visible: true,
    colSpan: 6,
    order: 9,
  },
  {
    id: 'economicCalendar',
    label: 'Kalender Ekonomi & Dividen',
    description: 'Jadwal makro BI, FOMC, RDG & cum-date BEI',
    visible: true,
    colSpan: 6,
    order: 10,
  },
  {
    id: 'marketHeatmap',
    label: 'Heatmap Kapitalisasi BEI',
    description: 'Peta panas pergerakan sektor dan emiten utama',
    visible: true,
    colSpan: 12,
    order: 11,
  },
  {
    id: 'contributors',
    label: 'Ledger Kontribusi & Movers',
    description: 'Tabel posisi kepemilikan & kontributor imbal hasil',
    visible: true,
    colSpan: 12,
    order: 12,
  },
];

export const DASHBOARD_PRESET_DEFINITIONS: Record<
  DashboardPresetId,
  {
    label: string;
    description: string;
    visibleWidgets: DashboardWidgetId[];
    spans?: Partial<Record<DashboardWidgetId, WidgetColSpan>>;
  }
> = {
  MARKET_MONITOR: {
    label: 'Market Monitor',
    description: 'Fokus sentimen BEI, breadth, movers, dan heatmap sektoral',
    visibleWidgets: [
      'macroStrip',
      'marketIntelligenceSummary',
      'marketBreadth',
      'marketHeatmap',
      'watchlistWidget',
      'economicCalendar',
      'contributors',
    ],
    spans: { marketBreadth: 6, watchlistWidget: 6 },
  },
  PORTFOLIO_MONITOR: {
    label: 'Portfolio Monitor',
    description: 'Pantau nilai ekuitas, alokasi, transaksi terbaru & kontributor',
    visibleWidgets: [
      'macroStrip',
      'executiveIntelligence',
      'primaryAnalytics',
      'allocation',
      'recentTransactions',
      'riskSummary',
      'watchlistWidget',
      'contributors',
    ],
    spans: { primaryAnalytics: 8, allocation: 4, recentTransactions: 6, riskSummary: 6 },
  },
  FUNDAMENTAL_RESEARCH: {
    label: 'Fundamental Research',
    description: 'Ringkasan emiten, brief harian, kalender dividen & watchlist',
    visibleWidgets: [
      'macroStrip',
      'marketIntelligenceSummary',
      'watchlistWidget',
      'dailyBrief',
      'economicCalendar',
      'allocation',
      'contributors',
    ],
    spans: { watchlistWidget: 6, dailyBrief: 6, economicCalendar: 6, allocation: 6 },
  },
  QUANT_RESEARCH: {
    label: 'Quantitative Research',
    description: 'Kurva ekuitas, metrik risiko, heatmap sektor & kontributor',
    visibleWidgets: [
      'macroStrip',
      'executiveIntelligence',
      'primaryAnalytics',
      'riskSummary',
      'marketHeatmap',
      'contributors',
    ],
    spans: { primaryAnalytics: 8, riskSummary: 4 },
  },
  TRADING_BACKTESTING: {
    label: 'Trading & Backtesting',
    description: 'Grafik harga aktif, breadth pasar, watchlist & transaksi cepat',
    visibleWidgets: [
      'macroStrip',
      'primaryAnalytics',
      'watchlistWidget',
      'marketBreadth',
      'recentTransactions',
      'contributors',
    ],
    spans: { primaryAnalytics: 8, watchlistWidget: 4, marketBreadth: 6, recentTransactions: 6 },
  },
  RISK_MANAGEMENT: {
    label: 'Risk Management',
    description: 'Drawdown, konsentrasi posisi, alokasi sektor & brief kepatuhan',
    visibleWidgets: [
      'macroStrip',
      'executiveIntelligence',
      'riskSummary',
      'allocation',
      'primaryAnalytics',
      'dailyBrief',
      'contributors',
    ],
    spans: { riskSummary: 6, allocation: 6, primaryAnalytics: 12 },
  },
};

export const DEFAULT_UI_PREFERENCES: TerminalUiPreferences = {
  interface: {
    density: 'compact',
    fontScale: 'medium',
    sidebarCollapsed: false,
    stickyHeader: true,
    reducedMotion: false,
    showSecondaryInfo: true,
    showEmptyWidgets: true,
    surfaceStyle: 'terminal',
  },
  dashboard: {
    showMarketOverview: true,
    showPortfolioKpis: true,
    showWatchlist: true,
    showMarketBreadth: true,
    showTopGainersLosers: true,
    showPortfolioAllocation: true,
    showRecentTransactions: true,
    showAiInsights: true,
    showRiskSummary: true,
    activePreset: 'PORTFOLIO_MONITOR',
    widgets: DEFAULT_DASHBOARD_WIDGETS.map((w) => ({ ...w })),
  },
  charts: {
    showVolume: true,
    showGrid: true,
    showCrosshair: true,
    showIndicators: true,
    autoScale: true,
    syncCrosshair: true,
    savedPresets: [
      {
        id: 'preset-trend',
        name: 'Trend Institutional (SMA20/50 + Vol)',
        indicators: ['SMA20', 'SMA50', 'MACD'],
        chartType: 'candlestick',
        showVwap: true,
        showVolume: true,
      },
      {
        id: 'preset-swing',
        name: 'Swing Mean-Reversion (BB + RSI)',
        indicators: ['BB', 'RSI'],
        chartType: 'candlestick',
        showVwap: false,
        showVolume: true,
      },
    ],
  },
  notifications: {
    enabled: true,
    sound: false,
    desktop: false,
    priceAlerts: true,
    portfolioAlerts: true,
    technicalAlerts: true,
    fundamentalAlerts: true,
    dividendAlerts: true,
    backtestAlerts: true,
    systemAlerts: true,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
  },
};

export function normalizeDashboardWidgets(raw: unknown): DashboardWidgetConfig[] {
  const byId = new Map<DashboardWidgetId, DashboardWidgetConfig>();
  for (const def of DEFAULT_DASHBOARD_WIDGETS) {
    byId.set(def.id, { ...def });
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const id = r.id as DashboardWidgetId;
      const base = byId.get(id);
      if (!base) continue;
      const colSpan = r.colSpan === 4 || r.colSpan === 6 || r.colSpan === 8 || r.colSpan === 12 ? r.colSpan : base.colSpan;
      byId.set(id, {
        ...base,
        visible: typeof r.visible === 'boolean' ? r.visible : base.visible,
        colSpan,
        order: typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : base.order,
      });
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => a.order - b.order)
    .map((w, idx) => ({ ...w, order: idx }));
}

export function normalizeUiPreferences(raw: unknown): TerminalUiPreferences {
  const base = DEFAULT_UI_PREFERENCES;
  if (!raw || typeof raw !== 'object') {
    return {
      interface: { ...base.interface },
      dashboard: { ...base.dashboard, widgets: base.dashboard.widgets.map((w) => ({ ...w })) },
      charts: { ...base.charts, savedPresets: [...base.charts.savedPresets] },
      notifications: { ...base.notifications },
    };
  }
  const obj = raw as Record<string, unknown>;
  const iface = (obj.interface && typeof obj.interface === 'object' ? obj.interface : {}) as Record<string, unknown>;
  const dash = (obj.dashboard && typeof obj.dashboard === 'object' ? obj.dashboard : {}) as Record<string, unknown>;
  const charts = (obj.charts && typeof obj.charts === 'object' ? obj.charts : {}) as Record<string, unknown>;
  const notif = (obj.notifications && typeof obj.notifications === 'object' ? obj.notifications : {}) as Record<string, unknown>;

  const density: UiDensity =
    iface.density === 'compact' || iface.density === 'default' || iface.density === 'comfortable'
      ? iface.density
      : base.interface.density;
  const fontScale: UiFontScale =
    iface.fontScale === 'small' || iface.fontScale === 'medium' || iface.fontScale === 'large'
      ? iface.fontScale
      : base.interface.fontScale;
  const surfaceStyle: UiSurfaceStyle =
    iface.surfaceStyle === 'terminal' || iface.surfaceStyle === 'glass'
      ? iface.surfaceStyle
      : base.interface.surfaceStyle;
  const activePreset: DashboardPresetId =
    typeof dash.activePreset === 'string' && dash.activePreset in DASHBOARD_PRESET_DEFINITIONS
      ? (dash.activePreset as DashboardPresetId)
      : base.dashboard.activePreset;

  const savedPresets: ChartIndicatorPreset[] = Array.isArray(charts.savedPresets)
    ? charts.savedPresets
        .filter((p): p is ChartIndicatorPreset => Boolean(p && typeof p === 'object' && typeof (p as ChartIndicatorPreset).name === 'string'))
        .slice(0, 12)
    : base.charts.savedPresets;

  return {
    interface: {
      density,
      fontScale,
      sidebarCollapsed: typeof iface.sidebarCollapsed === 'boolean' ? iface.sidebarCollapsed : base.interface.sidebarCollapsed,
      stickyHeader: typeof iface.stickyHeader === 'boolean' ? iface.stickyHeader : base.interface.stickyHeader,
      reducedMotion: typeof iface.reducedMotion === 'boolean' ? iface.reducedMotion : base.interface.reducedMotion,
      showSecondaryInfo: typeof iface.showSecondaryInfo === 'boolean' ? iface.showSecondaryInfo : base.interface.showSecondaryInfo,
      showEmptyWidgets: typeof iface.showEmptyWidgets === 'boolean' ? iface.showEmptyWidgets : base.interface.showEmptyWidgets,
      surfaceStyle,
    },
    dashboard: {
      showMarketOverview: typeof dash.showMarketOverview === 'boolean' ? dash.showMarketOverview : base.dashboard.showMarketOverview,
      showPortfolioKpis: typeof dash.showPortfolioKpis === 'boolean' ? dash.showPortfolioKpis : base.dashboard.showPortfolioKpis,
      showWatchlist: typeof dash.showWatchlist === 'boolean' ? dash.showWatchlist : base.dashboard.showWatchlist,
      showMarketBreadth: typeof dash.showMarketBreadth === 'boolean' ? dash.showMarketBreadth : base.dashboard.showMarketBreadth,
      showTopGainersLosers: typeof dash.showTopGainersLosers === 'boolean' ? dash.showTopGainersLosers : base.dashboard.showTopGainersLosers,
      showPortfolioAllocation: typeof dash.showPortfolioAllocation === 'boolean' ? dash.showPortfolioAllocation : base.dashboard.showPortfolioAllocation,
      showRecentTransactions: typeof dash.showRecentTransactions === 'boolean' ? dash.showRecentTransactions : base.dashboard.showRecentTransactions,
      showAiInsights: typeof dash.showAiInsights === 'boolean' ? dash.showAiInsights : base.dashboard.showAiInsights,
      showRiskSummary: typeof dash.showRiskSummary === 'boolean' ? dash.showRiskSummary : base.dashboard.showRiskSummary,
      activePreset,
      widgets: normalizeDashboardWidgets(dash.widgets),
    },
    charts: {
      showVolume: typeof charts.showVolume === 'boolean' ? charts.showVolume : base.charts.showVolume,
      showGrid: typeof charts.showGrid === 'boolean' ? charts.showGrid : base.charts.showGrid,
      showCrosshair: typeof charts.showCrosshair === 'boolean' ? charts.showCrosshair : base.charts.showCrosshair,
      showIndicators: typeof charts.showIndicators === 'boolean' ? charts.showIndicators : base.charts.showIndicators,
      autoScale: typeof charts.autoScale === 'boolean' ? charts.autoScale : base.charts.autoScale,
      syncCrosshair: typeof charts.syncCrosshair === 'boolean' ? charts.syncCrosshair : base.charts.syncCrosshair,
      savedPresets,
    },
    notifications: {
      enabled: typeof notif.enabled === 'boolean' ? notif.enabled : base.notifications.enabled,
      sound: typeof notif.sound === 'boolean' ? notif.sound : base.notifications.sound,
      desktop: typeof notif.desktop === 'boolean' ? notif.desktop : base.notifications.desktop,
      priceAlerts: typeof notif.priceAlerts === 'boolean' ? notif.priceAlerts : base.notifications.priceAlerts,
      portfolioAlerts: typeof notif.portfolioAlerts === 'boolean' ? notif.portfolioAlerts : base.notifications.portfolioAlerts,
      technicalAlerts: typeof notif.technicalAlerts === 'boolean' ? notif.technicalAlerts : base.notifications.technicalAlerts,
      fundamentalAlerts: typeof notif.fundamentalAlerts === 'boolean' ? notif.fundamentalAlerts : base.notifications.fundamentalAlerts,
      dividendAlerts: typeof notif.dividendAlerts === 'boolean' ? notif.dividendAlerts : base.notifications.dividendAlerts,
      backtestAlerts: typeof notif.backtestAlerts === 'boolean' ? notif.backtestAlerts : base.notifications.backtestAlerts,
      systemAlerts: typeof notif.systemAlerts === 'boolean' ? notif.systemAlerts : base.notifications.systemAlerts,
      quietHoursEnabled: typeof notif.quietHoursEnabled === 'boolean' ? notif.quietHoursEnabled : base.notifications.quietHoursEnabled,
      quietHoursStart: typeof notif.quietHoursStart === 'string' && /^\d{2}:\d{2}$/.test(notif.quietHoursStart) ? notif.quietHoursStart : base.notifications.quietHoursStart,
      quietHoursEnd: typeof notif.quietHoursEnd === 'string' && /^\d{2}:\d{2}$/.test(notif.quietHoursEnd) ? notif.quietHoursEnd : base.notifications.quietHoursEnd,
    },
  };
}

export function applyDashboardPreset(
  current: TerminalUiPreferences,
  presetId: DashboardPresetId
): TerminalUiPreferences {
  const def = DASHBOARD_PRESET_DEFINITIONS[presetId];
  if (!def) return current;
  const visibleSet = new Set(def.visibleWidgets);
  const widgets = DEFAULT_DASHBOARD_WIDGETS.map((w, idx) => ({
    ...w,
    visible: visibleSet.has(w.id),
    colSpan: def.spans?.[w.id] ?? w.colSpan,
    order: idx,
  }));
  return {
    ...current,
    dashboard: {
      ...current.dashboard,
      activePreset: presetId,
      widgets,
    },
  };
}

export function isWithinQuietHours(
  startHHMM: string,
  endHHMM: string,
  now: Date = new Date()
): boolean {
  const parseMinutes = (hhmm: string): number | null => {
    const parts = hhmm.split(':');
    if (parts.length !== 2) return null;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  };
  const start = parseMinutes(startHHMM);
  const end = parseMinutes(endHHMM);
  if (start === null || end === null || start === end) return false;
  const currentMins = now.getHours() * 60 + now.getMinutes();
  if (start < end) {
    return currentMins >= start && currentMins < end;
  }
  // Overnight quiet window, e.g., 22:00 -> 07:00
  return currentMins >= start || currentMins < end;
}

export function fuzzyMatchScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 1;
  if (t === q) return 100;
  if (t.startsWith(q)) return 85;
  const idx = t.indexOf(q);
  if (idx >= 0) return Math.max(40, 75 - idx);
  // Subsequence fuzzy check
  let qi = 0;
  let score = 0;
  let lastMatch = -1;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      score += lastMatch === ti - 1 ? 8 : 3;
      lastMatch = ti;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}
