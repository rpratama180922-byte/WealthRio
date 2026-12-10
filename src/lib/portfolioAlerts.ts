export type AlertRuleDirection = 'DROP_BELOW' | 'TARGET_PROFIT_ABOVE';
export type AlertRuleMetric = 'PRICE' | 'PNL_PCT';
export type AlertSeverity = 'warning' | 'positive';

export type NotificationCategory =
  | 'MARKET'
  | 'PORTFOLIO'
  | 'TECHNICAL'
  | 'FUNDAMENTAL'
  | 'DIVIDEND'
  | 'BACKTEST'
  | 'SYSTEM';

export type NotificationPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface PortfolioAlertRule {
  id: string;
  portfolioId: string;
  symbol: string;
  direction: AlertRuleDirection;
  metric: AlertRuleMetric;
  thresholdValue: number;
  cooldownMinutes: number;
  isActive: boolean;
  lastTriggeredAt: string | null;
  lastEvaluatedAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface PortfolioNotificationEvent {
  id: string;
  portfolioId: string;
  ruleId: string;
  symbol: string;
  direction: AlertRuleDirection;
  metric: AlertRuleMetric;
  thresholdValue: number;
  observedPrice: number;
  observedPnlPct: number | null;
  severity: AlertSeverity;
  category?: NotificationCategory;
  priority?: NotificationPriority;
  dedupeKey?: string;
  actionRoute?: string;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  triggeredAt: string;
}

export interface HoldingAlertSnapshot {
  symbol: string;
  assetName?: string;
  units: number;
  avgCost: number;
  marketPrice: number | null;
  unrealizedPnl: number | null;
  unrealizedPnlPct: number | null;
}

export interface SingleRuleEvaluationResult {
  triggered: boolean;
  reason: 'INACTIVE' | 'NO_POSITION' | 'MISSING_PRICE' | 'MISSING_PNL' | 'COOLDOWN' | 'NOT_MET' | 'TRIGGERED';
  observedValue: number | null;
  notification?: PortfolioNotificationEvent;
}

function formatRupiahPlain(val: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(val))}`;
}

function formatPctPlain(val: number): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export function inferNotificationCategory(n: Pick<PortfolioNotificationEvent, 'category' | 'metric' | 'symbol' | 'ruleId'>): NotificationCategory {
  if (n.category) return n.category;
  if (n.ruleId.startsWith('sys-')) return 'SYSTEM';
  if (n.ruleId.startsWith('bt-')) return 'BACKTEST';
  if (n.ruleId.startsWith('tech-')) return 'TECHNICAL';
  if (n.ruleId.startsWith('mkt-')) return 'MARKET';
  if (n.ruleId.startsWith('div-')) return 'DIVIDEND';
  if (n.ruleId.startsWith('fund-')) return 'FUNDAMENTAL';
  return 'PORTFOLIO';
}

export function inferNotificationPriority(n: Pick<PortfolioNotificationEvent, 'priority' | 'severity' | 'direction' | 'observedPnlPct'>): NotificationPriority {
  if (n.priority) return n.priority;
  if (n.severity === 'warning' && (n.observedPnlPct ?? 0) <= -12) return 'CRITICAL';
  if (n.severity === 'warning') return 'HIGH';
  return 'MEDIUM';
}

export function isAlertConditionMet(
  direction: AlertRuleDirection,
  observedValue: number,
  thresholdValue: number
): boolean {
  if (!Number.isFinite(observedValue) || !Number.isFinite(thresholdValue)) return false;
  if (direction === 'DROP_BELOW') {
    return observedValue <= thresholdValue;
  }
  return observedValue >= thresholdValue;
}

export function evaluateHoldingAlertRule(
  rule: PortfolioAlertRule,
  holding: HoldingAlertSnapshot | undefined,
  nowMs: number = Date.now(),
  createId: () => string = () => `notif-${nowMs}-${Math.random().toString(36).slice(2, 8)}`
): SingleRuleEvaluationResult {
  if (!rule.isActive) {
    return { triggered: false, reason: 'INACTIVE', observedValue: null };
  }
  if (!holding || holding.units <= 0) {
    return { triggered: false, reason: 'NO_POSITION', observedValue: null };
  }
  if (holding.marketPrice === null || !Number.isFinite(holding.marketPrice) || holding.marketPrice <= 0) {
    return { triggered: false, reason: 'MISSING_PRICE', observedValue: null };
  }

  const observedValue = rule.metric === 'PRICE' ? holding.marketPrice : holding.unrealizedPnlPct;

  if (observedValue === null || !Number.isFinite(observedValue)) {
    return { triggered: false, reason: 'MISSING_PNL', observedValue: null };
  }

  const conditionMet = isAlertConditionMet(rule.direction, observedValue, rule.thresholdValue);
  if (!conditionMet) {
    return { triggered: false, reason: 'NOT_MET', observedValue };
  }

  if (rule.lastTriggeredAt) {
    const lastMs = new Date(rule.lastTriggeredAt).getTime();
    const cooldownMs = Math.max(0, rule.cooldownMinutes) * 60_000;
    if (Number.isFinite(lastMs) && cooldownMs > 0 && nowMs - lastMs < cooldownMs) {
      return { triggered: false, reason: 'COOLDOWN', observedValue };
    }
  }

  const triggeredAt = new Date(nowMs).toISOString();
  const severity: AlertSeverity = rule.direction === 'TARGET_PROFIT_ABOVE' ? 'positive' : 'warning';
  const symbol = rule.symbol.toUpperCase();

  let title: string;
  let message: string;

  if (rule.direction === 'DROP_BELOW') {
    if (rule.metric === 'PRICE') {
      title = `Batas Penurunan ${symbol} Terlewati`;
      message = `Harga ${symbol} saat ini ${formatRupiahPlain(holding.marketPrice)} telah menyentuh atau turun di bawah ambang batas ${formatRupiahPlain(rule.thresholdValue)}.`;
    } else {
      title = `Stop-Loss P/L ${symbol} Terpicu`;
      message = `Unrealized P/L ${symbol} saat ini ${formatPctPlain(observedValue)} (${formatRupiahPlain(holding.marketPrice)}) melewati batas penurunan ${formatPctPlain(rule.thresholdValue)}.`;
    }
  } else {
    if (rule.metric === 'PRICE') {
      title = `Target Profit Harga ${symbol} Tercapai`;
      message = `Harga ${symbol} mencapai ${formatRupiahPlain(holding.marketPrice)} dan melampaui target profit ${formatRupiahPlain(rule.thresholdValue)}.`;
    } else {
      title = `Target Profit P/L ${symbol} Tercapai`;
      message = `Unrealized P/L ${symbol} mencapai ${formatPctPlain(observedValue)} (${formatRupiahPlain(holding.marketPrice)}) dan memenuhi target profit ${formatPctPlain(rule.thresholdValue)}.`;
    }
  }

  return {
    triggered: true,
    reason: 'TRIGGERED',
    observedValue,
    notification: {
      id: createId(),
      portfolioId: rule.portfolioId,
      ruleId: rule.id,
      symbol,
      direction: rule.direction,
      metric: rule.metric,
      thresholdValue: rule.thresholdValue,
      observedPrice: holding.marketPrice,
      observedPnlPct: holding.unrealizedPnlPct,
      severity,
      category: 'PORTFOLIO',
      priority: severity === 'warning' ? 'HIGH' : 'MEDIUM',
      actionRoute: `/stocks/${symbol}`,
      title,
      message,
      isRead: false,
      readAt: null,
      triggeredAt,
    },
  };
}

export function evaluatePortfolioAlertRules(
  rules: PortfolioAlertRule[],
  holdings: HoldingAlertSnapshot[],
  nowMs: number = Date.now(),
  createId?: () => string
): {
  notifications: PortfolioNotificationEvent[];
  updatedRules: PortfolioAlertRule[];
  triggeredRuleIds: string[];
} {
  const holdingBySymbol = new Map<string, HoldingAlertSnapshot>();
  for (const h of holdings) {
    holdingBySymbol.set(h.symbol.toUpperCase(), h);
  }

  const nowIso = new Date(nowMs).toISOString();
  const notifications: PortfolioNotificationEvent[] = [];
  const triggeredRuleIds: string[] = [];

  const updatedRules = rules.map((rule) => {
    const holding = holdingBySymbol.get(rule.symbol.toUpperCase());
    const result = evaluateHoldingAlertRule(rule, holding, nowMs, createId);

    if (result.triggered && result.notification) {
      notifications.push(result.notification);
      triggeredRuleIds.push(rule.id);
      return {
        ...rule,
        lastTriggeredAt: nowIso,
        lastEvaluatedAt: nowIso,
      };
    }

    return {
      ...rule,
      lastEvaluatedAt: nowIso,
    };
  });

  return { notifications, updatedRules, triggeredRuleIds };
}

export function computeRuleProximity(
  rule: Pick<PortfolioAlertRule, 'direction' | 'metric' | 'thresholdValue'>,
  holding: HoldingAlertSnapshot | undefined
): {
  currentValue: number | null;
  delta: number | null;
  deltaPct: number | null;
  isConditionMet: boolean;
} {
  if (!holding || holding.units <= 0 || holding.marketPrice === null || holding.marketPrice <= 0) {
    return { currentValue: null, delta: null, deltaPct: null, isConditionMet: false };
  }

  const currentValue = rule.metric === 'PRICE' ? holding.marketPrice : holding.unrealizedPnlPct;
  if (currentValue === null || !Number.isFinite(currentValue)) {
    return { currentValue: null, delta: null, deltaPct: null, isConditionMet: false };
  }

  const met = isAlertConditionMet(rule.direction, currentValue, rule.thresholdValue);
  const delta = rule.thresholdValue - currentValue;
  const deltaPct =
    rule.metric === 'PRICE' && currentValue > 0
      ? ((rule.thresholdValue - currentValue) / currentValue) * 100
      : delta;

  return {
    currentValue,
    delta,
    deltaPct,
    isConditionMet: met,
  };
}

export interface SmartSignalInput {
  portfolioId: string;
  holdings: Array<{
    symbol: string;
    weightPct: number | null;
    marketPrice: number;
    unrealizedPnlPct: number | null;
  }>;
  targets: Array<{ symbol: string; targetWeightPct: number }>;
  riskMaxSingleStockPct: number;
  stocks: Array<{
    symbol: string;
    close: number;
    changePct: number;
    technicals: {
      rsi14: number | null;
      goldenCross: boolean;
      deathCross: boolean;
      volumeBreakout: boolean;
    };
  }>;
  watchlistSymbols: string[];
  cooldownMemory: Record<string, number>;
  nowMs?: number;
  cooldownMinutes?: number;
}

export function evaluateSmartTerminalSignals(input: SmartSignalInput): {
  events: PortfolioNotificationEvent[];
  updatedCooldownMemory: Record<string, number>;
} {
  const nowMs = input.nowMs ?? Date.now();
  const cooldownMs = Math.max(15, input.cooldownMinutes ?? 180) * 60_000;
  const nextCooldown: Record<string, number> = { ...input.cooldownMemory };
  const events: PortfolioNotificationEvent[] = [];

  const stockMap = new Map(input.stocks.map((s) => [s.symbol.toUpperCase(), s]));
  const heldSet = new Set(input.holdings.map((h) => h.symbol.toUpperCase()));
  const focusSymbols = Array.from(
    new Set([
      ...input.holdings.map((h) => h.symbol.toUpperCase()),
      ...input.watchlistSymbols.map((s) => s.toUpperCase()),
    ])
  );

  const pushIfReady = (
    dedupeKey: string,
    evt: Omit<PortfolioNotificationEvent, 'id' | 'dedupeKey' | 'isRead' | 'readAt' | 'triggeredAt'>
  ) => {
    const lastSent = nextCooldown[dedupeKey];
    if (typeof lastSent === 'number' && nowMs - lastSent < cooldownMs) return;
    nextCooldown[dedupeKey] = nowMs;
    events.push({
      ...evt,
      id: `smart-${dedupeKey}-${nowMs}`,
      dedupeKey,
      isRead: false,
      readAt: null,
      triggeredAt: new Date(nowMs).toISOString(),
    });
  };

  // 1. Price Move, Volume Breakout & Technical Signals on Focus Symbols
  for (const sym of focusSymbols) {
    const st = stockMap.get(sym);
    if (!st) continue;

    if (Math.abs(st.changePct) >= 4.0) {
      pushIfReady(`mkt-move-${sym}`, {
        portfolioId: input.portfolioId,
        ruleId: `mkt-move-${sym}`,
        symbol: sym,
        direction: st.changePct >= 0 ? 'TARGET_PROFIT_ABOVE' : 'DROP_BELOW',
        metric: 'PRICE',
        thresholdValue: 4,
        observedPrice: st.close,
        observedPnlPct: st.changePct,
        severity: st.changePct >= 0 ? 'positive' : 'warning',
        category: 'MARKET',
        priority: Math.abs(st.changePct) >= 7 ? 'HIGH' : 'MEDIUM',
        actionRoute: `/stocks/${sym}`,
        title: `Pergerakan Harian Signifikan ${sym} (${formatPctPlain(st.changePct)})`,
        message: `${sym} bergerak ${formatPctPlain(st.changePct)} ke ${formatRupiahPlain(st.close)} hari ini.`,
      });
    }

    if (st.technicals.volumeBreakout) {
      pushIfReady(`tech-vol-${sym}`, {
        portfolioId: input.portfolioId,
        ruleId: `tech-vol-${sym}`,
        symbol: sym,
        direction: 'TARGET_PROFIT_ABOVE',
        metric: 'PRICE',
        thresholdValue: st.close,
        observedPrice: st.close,
        observedPnlPct: st.changePct,
        severity: st.changePct >= 0 ? 'positive' : 'warning',
        category: 'TECHNICAL',
        priority: 'MEDIUM',
        actionRoute: `/technical?symbol=${sym}`,
        title: `Lonjakan Volume Abnormal ${sym}`,
        message: `Volume perdagangan ${sym} menembus rata-rata historis pada harga ${formatRupiahPlain(st.close)}.`,
      });
    }

    if (st.technicals.rsi14 !== null && (st.technicals.rsi14 >= 72 || st.technicals.rsi14 <= 28)) {
      const overbought = st.technicals.rsi14 >= 72;
      pushIfReady(`tech-rsi-${sym}`, {
        portfolioId: input.portfolioId,
        ruleId: `tech-rsi-${sym}`,
        symbol: sym,
        direction: overbought ? 'TARGET_PROFIT_ABOVE' : 'DROP_BELOW',
        metric: 'PRICE',
        thresholdValue: overbought ? 72 : 28,
        observedPrice: st.close,
        observedPnlPct: st.technicals.rsi14,
        severity: overbought ? 'warning' : 'positive',
        category: 'TECHNICAL',
        priority: 'MEDIUM',
        actionRoute: `/technical?symbol=${sym}`,
        title: `RSI(14) ${sym} ${overbought ? 'Overbought' : 'Oversold'} (${st.technicals.rsi14.toFixed(1)})`,
        message: `Indikator momentum RSI(14) ${sym} berada di area ${overbought ? 'jenuh beli' : 'jenuh jual'}.`,
      });
    }

    if (st.technicals.goldenCross || st.technicals.deathCross) {
      const isGolden = st.technicals.goldenCross;
      pushIfReady(`tech-ma-${sym}-${isGolden ? 'gc' : 'dc'}`, {
        portfolioId: input.portfolioId,
        ruleId: `tech-ma-${sym}`,
        symbol: sym,
        direction: isGolden ? 'TARGET_PROFIT_ABOVE' : 'DROP_BELOW',
        metric: 'PRICE',
        thresholdValue: st.close,
        observedPrice: st.close,
        observedPnlPct: st.changePct,
        severity: isGolden ? 'positive' : 'warning',
        category: 'TECHNICAL',
        priority: 'HIGH',
        actionRoute: `/technical?symbol=${sym}`,
        title: `${isGolden ? 'Golden Cross' : 'Death Cross'} Terdeteksi pada ${sym}`,
        message: `Moving Average jangka pendek ${sym} memotong ke ${isGolden ? 'atas' : 'bawah'} tren menengah di ${formatRupiahPlain(st.close)}.`,
      });
    }
  }

  // 2. Concentration & Allocation Drift Checks
  const targetMap = new Map(input.targets.map((t) => [t.symbol.toUpperCase(), t.targetWeightPct]));
  for (const h of input.holdings) {
    const sym = h.symbol.toUpperCase();
    const w = h.weightPct ?? 0;
    if (w > input.riskMaxSingleStockPct) {
      pushIfReady(`port-conc-${sym}`, {
        portfolioId: input.portfolioId,
        ruleId: `port-conc-${sym}`,
        symbol: sym,
        direction: 'TARGET_PROFIT_ABOVE',
        metric: 'PNL_PCT',
        thresholdValue: input.riskMaxSingleStockPct,
        observedPrice: h.marketPrice,
        observedPnlPct: w,
        severity: 'warning',
        category: 'PORTFOLIO',
        priority: 'HIGH',
        actionRoute: `/risk`,
        title: `Risiko Konsentrasi ${sym} (${w.toFixed(1)}%)`,
        message: `Bobot ${sym} sebesar ${w.toFixed(1)}% melampaui batas maksimal per saham ${input.riskMaxSingleStockPct.toFixed(0)}%.`,
      });
    }

    const targetW = targetMap.get(sym);
    if (typeof targetW === 'number' && Math.abs(w - targetW) >= 5) {
      pushIfReady(`port-drift-${sym}`, {
        portfolioId: input.portfolioId,
        ruleId: `port-drift-${sym}`,
        symbol: sym,
        direction: w > targetW ? 'TARGET_PROFIT_ABOVE' : 'DROP_BELOW',
        metric: 'PNL_PCT',
        thresholdValue: targetW,
        observedPrice: h.marketPrice,
        observedPnlPct: w - targetW,
        severity: 'warning',
        category: 'PORTFOLIO',
        priority: 'LOW',
        actionRoute: `/portfolio/${input.portfolioId}`,
        title: `Deviasi Alokasi ${sym} (${(w - targetW >= 0 ? '+' : '') + (w - targetW).toFixed(1)}%)`,
        message: `Bobot aktual ${sym} (${w.toFixed(1)}%) bergeser dari target rebalancing ${targetW.toFixed(1)}%.`,
      });
    }
  }

  // Check if any held symbol dropped hard intraday
  for (const sym of heldSet) {
    const st = stockMap.get(sym);
    if (st && st.changePct <= -6.5) {
      pushIfReady(`port-shock-${sym}`, {
        portfolioId: input.portfolioId,
        ruleId: `port-shock-${sym}`,
        symbol: sym,
        direction: 'DROP_BELOW',
        metric: 'PRICE',
        thresholdValue: -6.5,
        observedPrice: st.close,
        observedPnlPct: st.changePct,
        severity: 'warning',
        category: 'PORTFOLIO',
        priority: 'CRITICAL',
        actionRoute: `/stocks/${sym}`,
        title: `Peringatan Volatilitas Tinggi ${sym} (${formatPctPlain(st.changePct)})`,
        message: `Posisi portofolio ${sym} mengalami tekanan harian tajam ke ${formatRupiahPlain(st.close)}.`,
      });
    }
  }

  return { events, updatedCooldownMemory: nextCooldown };
}
