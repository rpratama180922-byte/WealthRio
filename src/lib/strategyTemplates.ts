export type DslLogicalOperator = 'AND' | 'OR' | 'NOT';

export type DslComparisonOperator =
  | '>'
  | '<'
  | '>='
  | '<='
  | '=='
  | '!='
  | 'CROSS_ABOVE'
  | 'CROSS_BELOW'
  | 'BETWEEN'
  | 'OUTSIDE'
  | 'RISING'
  | 'FALLING';

export interface DslOperand {
  kind: 'PRICE' | 'INDICATOR' | 'CONSTANT' | 'FUNDAMENTAL';
  field?: string;
  indicator?: string;
  params?: Record<string, number>;
  paramAlias?: string;
  value?: number;
  shift?: number;
}

export interface DslCondition {
  id: string;
  left: DslOperand;
  operator: DslComparisonOperator;
  right?: DslOperand;
  upper?: DslOperand;
}

export interface DslRuleGroup {
  id: string;
  logic: DslLogicalOperator;
  conditions: DslCondition[];
}

export interface StrategyRiskRules {
  stopLossPct?: number | null;
  takeProfitPct?: number | null;
  trailingStopPct?: number | null;
  maxHoldingDays?: number | null;
  partialExitPct?: number | null;
  partialExitTriggerPct?: number | null;
  allowScaling?: boolean;
  maxScaleEntries?: number;
  reentryCooldownDays?: number;
}

export interface StrategyDslDefinition {
  id?: string;
  slug: string;
  name: string;
  category: 'TREND' | 'MOMENTUM' | 'MEAN_REVERSION' | 'VOLATILITY' | 'VOLUME' | 'MULTI_FACTOR';
  universeDefault: 'LQ45' | 'IDX30' | 'IDX80' | 'BLUE_CHIP' | 'ALL_IDX' | 'CUSTOM';
  timeframe: '1D' | '1W' | '1M';
  description: string;
  entryRules: DslRuleGroup[];
  exitRules: DslRuleGroup[];
  riskRules: StrategyRiskRules;
  defaultParams: Array<{
    key: string;
    label: string;
    defaultValue: number;
    min: number;
    max: number;
    step: number;
  }>;
  isTemplate?: boolean;
  version?: number;
}

export const STRATEGY_LIBRARY_TEMPLATES: StrategyDslDefinition[] = [
  {
    slug: 'tpl-ma-crossover-idx',
    name: 'Moving Average Crossover (EMA 12 / EMA 26)',
    category: 'TREND',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description:
      'Menangkap perubahan tren naik saat EMA cepat memotong ke atas EMA lambat dan keluar saat momentum berbalik.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, paramAlias: 'fastPeriod', shift: 0 },
            operator: 'CROSS_ABOVE',
            right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, paramAlias: 'slowPeriod', shift: 0 },
          },
          {
            id: 'c2',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '>',
            right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, paramAlias: 'fastPeriod', shift: 0 },
            operator: 'CROSS_BELOW',
            right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, paramAlias: 'slowPeriod', shift: 0 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 18, trailingStopPct: 5, maxHoldingDays: 60 },
    defaultParams: [
      { key: 'fastPeriod', label: 'EMA Cepat', defaultValue: 12, min: 5, max: 50, step: 1 },
      { key: 'slowPeriod', label: 'EMA Lambat', defaultValue: 26, min: 15, max: 150, step: 1 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-rsi-mean-reversion',
    name: 'RSI Mean Reversion (Oversold Bounce)',
    category: 'MEAN_REVERSION',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description:
      'Membeli saham likuid saat RSI(14) masuk zona jenuh jual (<35) dan harga mulai memantul, lalu profit-taking di zona netral-overbought.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 },
            operator: '<',
            right: { kind: 'CONSTANT', value: 35 },
          },
          {
            id: 'c2',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '>',
            right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 200 }, shift: 0 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 },
            operator: '>',
            right: { kind: 'CONSTANT', value: 65 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 12, maxHoldingDays: 25 },
    defaultParams: [
      { key: 'period', label: 'Periode RSI', defaultValue: 14, min: 5, max: 30, step: 1 },
      { key: 'stopLossPct', label: 'Stop Loss (%)', defaultValue: 5, min: 2, max: 15, step: 1 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-bb-reversion',
    name: 'Bollinger Bands Mean Reversion',
    category: 'MEAN_REVERSION',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Entry saat harga menutup di bawah Lower Bollinger Band dan exit ketika kembali menyentuh Middle Band (SMA 20).',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '<',
            right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'lower', params: { period: 20, stdDev: 2 }, shift: 0 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 },
            operator: '<',
            right: { kind: 'CONSTANT', value: 45 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '>=',
            right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'middle', params: { period: 20, stdDev: 2 }, shift: 0 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 14, maxHoldingDays: 20 },
    defaultParams: [
      { key: 'period', label: 'Periode BB', defaultValue: 20, min: 10, max: 50, step: 5 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-macd-momentum',
    name: 'MACD Momentum & Histogram Surge',
    category: 'MOMENTUM',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mengikuti akselerasi momentum ketika garis MACD memotong ke atas Signal Line dengan konfirmasi histogram naik.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'INDICATOR', indicator: 'MACD', field: 'macd', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
            operator: 'CROSS_ABOVE',
            right: { kind: 'INDICATOR', indicator: 'MACD', field: 'signal', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'MACD', field: 'histogram', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
            operator: 'RISING',
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'INDICATOR', indicator: 'MACD', field: 'macd', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
            operator: 'CROSS_BELOW',
            right: { kind: 'INDICATOR', indicator: 'MACD', field: 'signal', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, takeProfitPct: 20, trailingStopPct: 6 },
    defaultParams: [
      { key: 'stopLossPct', label: 'Stop Loss (%)', defaultValue: 7, min: 3, max: 15, step: 1 },
      { key: 'takeProfitPct', label: 'Take Profit (%)', defaultValue: 20, min: 8, max: 40, step: 2 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-donchian-breakout',
    name: 'Donchian Channel Breakout (Turtle System)',
    category: 'TREND',
    universeDefault: 'BLUE_CHIP',
    timeframe: '1D',
    description: 'Breakout harga menembus batas atas Donchian 20-hari dengan proteksi exit jika menyentuh Donchian Lower 10-hari.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '>',
            right: { kind: 'INDICATOR', indicator: 'DONCHIAN', field: 'upper', params: { period: 20 }, shift: 1 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 },
            operator: '>=',
            right: { kind: 'CONSTANT', value: 1.2 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '<',
            right: { kind: 'INDICATOR', indicator: 'DONCHIAN', field: 'lower', params: { period: 10 }, shift: 1 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 8, trailingStopPct: 7 },
    defaultParams: [
      { key: 'period', label: 'Lookback Breakout', defaultValue: 20, min: 10, max: 60, step: 5 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-supertrend-follower',
    name: 'Supertrend + ADX Regime Filter',
    category: 'TREND',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mengikuti tren ATR Supertrend hanya saat kekuatan tren ADX > 20 untuk menghindari whipsaw di pasar sideways.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 3 }, shift: 0 },
            operator: '==',
            right: { kind: 'CONSTANT', value: 1 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 },
            operator: '>',
            right: { kind: 'CONSTANT', value: 20 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 3 }, shift: 0 },
            operator: '==',
            right: { kind: 'CONSTANT', value: -1 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, trailingStopPct: 5 },
    defaultParams: [
      { key: 'period', label: 'Supertrend ATR', defaultValue: 10, min: 5, max: 30, step: 1 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-vwap-pullback',
    name: 'VWAP Pullback Institutional Accumulation',
    category: 'VOLUME',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Membeli pullback harga di sekitar VWAP 20-hari selama tren jangka menengah positif dan aliran dana MFI masih sehat.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: 'CROSS_ABOVE',
            right: { kind: 'INDICATOR', indicator: 'VWAP', field: 'value', params: { period: 20 }, shift: 0 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'MFI', field: 'value', params: { period: 14 }, shift: 0 },
            operator: 'BETWEEN',
            right: { kind: 'CONSTANT', value: 40 },
            upper: { kind: 'CONSTANT', value: 75 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: 'CROSS_BELOW',
            right: { kind: 'INDICATOR', indicator: 'VWAP', field: 'value', params: { period: 20 }, shift: 0 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 15, maxHoldingDays: 35 },
    defaultParams: [
      { key: 'period', label: 'Jendela VWAP', defaultValue: 20, min: 10, max: 60, step: 5 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-vol-breakout-atr',
    name: 'Volatility Squeeze Breakout (BB + Keltner)',
    category: 'VOLATILITY',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mendeteksi ekspansi harga keluar dari pita atas Bollinger dengan lonjakan volume relatif (RVOL >= 1.4x).',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '>',
            right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'upper', params: { period: 20, stdDev: 2 }, shift: 0 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 },
            operator: '>=',
            right: { kind: 'CONSTANT', value: 1.4 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '<',
            right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 22, trailingStopPct: 6 },
    defaultParams: [
      { key: 'stopLossPct', label: 'Stop Loss (%)', defaultValue: 6, min: 3, max: 15, step: 1 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-dual-momentum',
    name: 'Dual Momentum (ROC + Trend SMA50)',
    category: 'MOMENTUM',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menggabungkan momentum absolut (ROC 20 hari > 2%) dengan filter tren jangka menengah SMA(50).',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 20 }, shift: 0 },
            operator: '>',
            right: { kind: 'CONSTANT', value: 2 },
          },
          {
            id: 'c2',
            left: { kind: 'PRICE', field: 'close', shift: 0 },
            operator: '>',
            right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 20 }, shift: 0 },
            operator: '<',
            right: { kind: 'CONSTANT', value: -2 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, takeProfitPct: 20, maxHoldingDays: 45 },
    defaultParams: [
      { key: 'period', label: 'Periode ROC', defaultValue: 20, min: 5, max: 60, step: 5 },
    ],
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-stochastic-swing',
    name: 'Stochastic Oscillator + Quality Value Filter',
    category: 'MULTI_FACTOR',
    universeDefault: 'BLUE_CHIP',
    timeframe: '1D',
    description: 'Menyaring emiten berkualitas (ROE > 12%, PER < 25) lalu mengeksekusi entry saat Stochastic %K memotong ke atas %D di area bawah 35.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          {
            id: 'c1',
            left: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'k', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 },
            operator: 'CROSS_ABOVE',
            right: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'd', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 },
          },
          {
            id: 'c2',
            left: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'k', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 },
            operator: '<',
            right: { kind: 'CONSTANT', value: 40 },
          },
          {
            id: 'c3',
            left: { kind: 'FUNDAMENTAL', field: 'roePct' },
            operator: '>=',
            right: { kind: 'CONSTANT', value: 12 },
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          {
            id: 'x1',
            left: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'k', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 },
            operator: '>',
            right: { kind: 'CONSTANT', value: 80 },
          },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 15, maxHoldingDays: 30 },
    defaultParams: [
      { key: 'kPeriod', label: 'Periode %K', defaultValue: 14, min: 5, max: 30, step: 1 },
    ],
    isTemplate: true,
    version: 1,
  },
];
