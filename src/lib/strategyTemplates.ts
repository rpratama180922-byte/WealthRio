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
  timeframe?: '1D' | '1W' | '1M';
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
  groups?: DslRuleGroup[];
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

export type StrategyDiscipline =
  | 'TREND_MOMENTUM'
  | 'PHYSICS_ENTROPY'
  | 'SMART_MONEY_PROXY'
  | 'MICROSTRUCTURE_BEHAVIORAL'
  | 'ECONOMETRIC_STAT'
  | 'MULTI_FACTOR_HYBRID';

export interface ScientificStrategyMeta {
  discipline: StrategyDiscipline;
  scientificFoundation: string;
  marketHypothesis: string;
  variablesUsed: string[];
  entryLogicSummary: string;
  exitLogicSummary: string;
  positionSizingGuidance: string;
  riskManagementGuidance: string;
  regimeCompatibility: string;
  expectedBehavior: string;
  knownLimitations: string;
  isProxyBased?: boolean;
  isCombinationBlueprint?: boolean;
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
  scientificMeta?: ScientificStrategyMeta;
  dataDependencies?: {
    requiresRealBrokerFlow?: boolean;
    requiresOrderBookL2?: boolean;
    usesOhlcvProxy?: boolean;
    requiredFeeds?: string[];
    fallbackProxySlug?: string;
    dependencyNote?: string;
  };
  isTemplate?: boolean;
  version?: number;
}

export interface IndicatorSpec {
  code: string;
  label: string;
  category: 'TREND' | 'MOMENTUM' | 'VOLATILITY' | 'VOLUME' | 'STATISTICAL' | 'PHYSICS' | 'INFORMATION';
  overlay: boolean;
  defaultParams: Record<string, number>;
  fields: string[];
}

export const INDICATOR_SPECS: IndicatorSpec[] = [
  { code: 'SMA', label: 'SMA (Simple MA)', category: 'TREND', overlay: true, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'EMA', label: 'EMA (Exponential MA)', category: 'TREND', overlay: true, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'WMA', label: 'WMA (Weighted MA)', category: 'TREND', overlay: true, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'VWMA', label: 'VWMA (Volume-Weighted MA)', category: 'TREND', overlay: true, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'ADX', label: 'ADX (+DI/-DI Trend)', category: 'TREND', overlay: false, defaultParams: { period: 14 }, fields: ['adx', 'plus_di', 'minus_di'] },
  { code: 'SUPERTREND', label: 'Supertrend (ATR Trailing)', category: 'TREND', overlay: true, defaultParams: { period: 10, multiplier: 3 }, fields: ['supertrend', 'direction'] },
  { code: 'DONCHIAN', label: 'Donchian Channel', category: 'TREND', overlay: true, defaultParams: { period: 20 }, fields: ['upper', 'middle', 'lower'] },
  { code: 'ICHIMOKU', label: 'Ichimoku Cloud', category: 'TREND', overlay: true, defaultParams: { tenkan: 9, kijun: 26, senkou_b: 52 }, fields: ['tenkan', 'kijun', 'senkou_a', 'senkou_b'] },
  { code: 'PSAR', label: 'Parabolic SAR', category: 'TREND', overlay: true, defaultParams: { step: 0.02, max_step: 0.2 }, fields: ['psar', 'trend'] },
  { code: 'RSI', label: 'RSI (Relative Strength)', category: 'MOMENTUM', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
  { code: 'MACD', label: 'MACD (12/26/9)', category: 'MOMENTUM', overlay: false, defaultParams: { fast: 12, slow: 26, signal: 9 }, fields: ['macd', 'signal', 'histogram'] },
  { code: 'STOCHASTIC', label: 'Stochastic (%K/%D)', category: 'MOMENTUM', overlay: false, defaultParams: { kPeriod: 14, dPeriod: 3 }, fields: ['k', 'd'] },
  { code: 'CCI', label: 'CCI (Commodity Channel)', category: 'MOMENTUM', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'WILLIAMS_R', label: 'Williams %R', category: 'MOMENTUM', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
  { code: 'ROC', label: 'ROC (Rate of Change)', category: 'MOMENTUM', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'ATR', label: 'ATR (Average True Range)', category: 'VOLATILITY', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
  { code: 'BOLLINGER', label: 'Bollinger Bands', category: 'VOLATILITY', overlay: true, defaultParams: { period: 20, stdDev: 2 }, fields: ['upper', 'middle', 'lower', 'bandwidth'] },
  { code: 'KELTNER', label: 'Keltner Channels', category: 'VOLATILITY', overlay: true, defaultParams: { period: 20, multiplier: 2 }, fields: ['upper', 'middle', 'lower'] },
  { code: 'HISTORICAL_VOL', label: 'Historical Volatility (%)', category: 'VOLATILITY', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'STDDEV', label: 'Rolling StdDev', category: 'VOLATILITY', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'PARKINSON_VOL', label: 'Parkinson High-Low Vol (%)', category: 'VOLATILITY', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'VOLATILITY_RATIO', label: 'Vol Compression Ratio (ATR)', category: 'VOLATILITY', overlay: false, defaultParams: { period: 10 }, fields: ['value'] },
  { code: 'OBV', label: 'OBV (On-Balance Volume)', category: 'VOLUME', overlay: false, defaultParams: {}, fields: ['value'] },
  { code: 'VWAP', label: 'Rolling VWAP', category: 'VOLUME', overlay: true, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'VMA', label: 'VMA (Volume MA)', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'RVOL', label: 'RVOL (Relative Volume)', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'MFI', label: 'MFI (Money Flow Index)', category: 'VOLUME', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
  { code: 'ADL', label: 'A/D Line (Accumulation Proxy)', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['value', 'ma'] },
  { code: 'CMF', label: 'CMF (Chaikin Money Flow Proxy)', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'OBV_MA', label: 'OBV vs MA & Slope Proxy', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['obv', 'ma', 'slope'] },
  { code: 'VSA_RATIO', label: 'VSA Effort-vs-Result Ratio', category: 'VOLUME', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
  { code: 'CLV', label: 'CLV (Closing Location Value)', category: 'VOLUME', overlay: false, defaultParams: { period: 5 }, fields: ['value', 'ma'] },
  { code: 'VOL_ZSCORE', label: 'Volume Z-Score (Anomaly)', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'EOM', label: 'Ease of Movement (EOM)', category: 'VOLUME', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
  { code: 'VWAP_DIST', label: 'Distance from VWAP (%)', category: 'VOLUME', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'ZSCORE', label: 'Price Z-Score (Mean Reversion)', category: 'STATISTICAL', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'KALMAN_PRICE', label: 'Kalman-Smoothed Trend', category: 'STATISTICAL', overlay: true, defaultParams: { period: 20 }, fields: ['value', 'residual_pct'] },
  { code: 'AUTOCORR', label: 'Lag-1 Return Autocorrelation', category: 'STATISTICAL', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'VELOCITY', label: 'Price Velocity (Physics)', category: 'PHYSICS', overlay: false, defaultParams: { period: 10 }, fields: ['value'] },
  { code: 'ACCELERATION', label: 'Price Acceleration (2nd Deriv)', category: 'PHYSICS', overlay: false, defaultParams: { period: 10 }, fields: ['value'] },
  { code: 'ENTROPY', label: 'Shannon Entropy (Bits)', category: 'INFORMATION', overlay: false, defaultParams: { period: 20 }, fields: ['value'] },
  { code: 'HURST', label: 'Hurst Exponent (Fractal R/S)', category: 'INFORMATION', overlay: false, defaultParams: { period: 40 }, fields: ['value'] },
  { code: 'SNR', label: 'Trend Signal-to-Noise Ratio', category: 'INFORMATION', overlay: false, defaultParams: { period: 14 }, fields: ['value'] },
];

export const DISCIPLINE_LABELS: Record<StrategyDiscipline, string> = {
  TREND_MOMENTUM: 'Trend & Momentum',
  PHYSICS_ENTROPY: 'Fisika, Entropi & Fraktal',
  SMART_MONEY_PROXY: 'Smart Money & Wyckoff Proxy',
  MICROSTRUCTURE_BEHAVIORAL: 'Mikrostruktur & Behavioral',
  ECONOMETRIC_STAT: 'Ekonometrika & Statistik',
  MULTI_FACTOR_HYBRID: 'Multi-Faktor & Kombinasi',
};

export const STRATEGY_LIBRARY_TEMPLATES: StrategyDslDefinition[] = [
  // =========================================================================
  // CORE QUANTITATIVE & CLASSICAL (ENRICHED WITH 13-POINT SCIENTIFIC META)
  // =========================================================================
  {
    slug: 'tpl-ma-crossover-idx',
    name: 'Moving Average Crossover (EMA 12 / EMA 26)',
    category: 'TREND',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description:
      'Menangkap perubahan tren naik saat EMA cepat memotong ke atas EMA lambat di atas tren utama SMA(50).',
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
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Low-Pass Exponential Filtering (Signal Processing & Dual Moving Average Crossover)',
      marketHypothesis: 'Tren harga saham likuid BEI memiliki persistensi autokorelasi jangka menengah akibat masuknya dana institusi secara bertahap.',
      variablesUsed: ['EMA(12)', 'EMA(26)', 'SMA(50)', 'Close'],
      entryLogicSummary: 'EMA(12) memotong ke atas EMA(26) saat harga penutupan berada di atas SMA(50).',
      exitLogicSummary: 'EMA(12) memotong ke bawah EMA(26) atau pemicu SL 6% / Trailing Stop 5% / Max Hold 60 hari.',
      positionSizingGuidance: 'Alokasi equal-weight atau volatility-adjusted 1–1.5% risiko per trade.',
      riskManagementGuidance: 'Stop loss 6% membatasi false breakout saat transisi dari tren naik ke konsolidasi.',
      regimeCompatibility: 'Unggul di Bullish Trending dan Momentum Expansion; melemah di Sideways dan High Entropy.',
      expectedBehavior: 'Win rate moderat (38–48%) dengan payoff ratio asimetris positif (>1.8x) pada tren berkelanjutan.',
      knownLimitations: 'Lagging alami saat pembalikan V-shape tajam dan rentan whipsaw di pasar datar berkepanjangan.',
    },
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
      'Membeli saham likuid saat RSI(14) masuk zona jenuh jual (<35) di atas tren mayor SMA(200), lalu profit-taking di zona netral.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 35 } },
          { id: 'c2', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 200 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 65 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 12, maxHoldingDays: 25 },
    defaultParams: [
      { key: 'period', label: 'Periode RSI', defaultValue: 14, min: 5, max: 30, step: 1 },
      { key: 'stopLossPct', label: 'Stop Loss (%)', defaultValue: 5, min: 2, max: 15, step: 1 },
    ],
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Short-Term Return Reversal & Bounded Momentum Oscillation (Wilder RSI)',
      marketHypothesis: 'Tekanan jual jangka pendek yang berlebihan pada saham berfundamental sehat dalam tren jangka panjang cenderung memicu mean-reversion.',
      variablesUsed: ['RSI(14)', 'SMA(200)', 'Close'],
      entryLogicSummary: 'RSI(14) < 35 sementara Close > SMA(200) sebagai filter agar tidak menangkap pisau jatuh pada tren turun struktural.',
      exitLogicSummary: 'RSI(14) > 65 atau menyentuh SL 5% / TP 12% / holding maksimal 25 hari bursa.',
      positionSizingGuidance: 'Ukuran posisi tetap 8–12% ekuitas per posisi pada emiten IDX30 likuid.',
      riskManagementGuidance: 'Stop loss ketat 5% wajib karena sinyal oversold dapat berlanjut menjadi crash jika terjadi berita negatif emiten.',
      regimeCompatibility: 'Optimal pada Sideways dan Pullback di dalam Bullish Trending; berisiko pada Bearish Trending struktural.',
      expectedBehavior: 'Win rate tinggi (55–68%) dengan durasi holding pendek 5–15 hari.',
      knownLimitations: 'Frekuensi sinyal berkurang saat bull run kuat karena RSI jarang turun di bawah 35.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-bb-reversion',
    name: 'Bollinger Bands Mean Reversion',
    category: 'MEAN_REVERSION',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Entry saat harga menutup di bawah Lower Bollinger Band dengan RSI < 45 dan exit ketika kembali menyentuh Middle Band (SMA 20).',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'lower', params: { period: 20, stdDev: 2 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 45 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>=', right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'middle', params: { period: 20, stdDev: 2 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 14, maxHoldingDays: 20 },
    defaultParams: [{ key: 'period', label: 'Periode BB', defaultValue: 20, min: 10, max: 50, step: 5 }],
    scientificMeta: {
      discipline: 'ECONOMETRIC_STAT',
      scientificFoundation: 'Parametric 2-Sigma Volatility Envelope Reversion',
      marketHypothesis: 'Deviasi harga di bawah 2 standar deviasi rolling 20 hari menandakan kondisi statistik ekstrem yang cenderung kembali menuju rata-rata (SMA 20).',
      variablesUsed: ['Bollinger Lower(20,2)', 'Bollinger Middle(20,2)', 'RSI(14)', 'Close'],
      entryLogicSummary: 'Close < Lower Bollinger Band sekaligus RSI(14) < 45.',
      exitLogicSummary: 'Close >= Middle Band atau SL 5% / TP 14% / Max Hold 20 hari.',
      positionSizingGuidance: 'Konservatif 5–10% per emiten agar tahan terhadap ekspansi volatilitas mendadak.',
      riskManagementGuidance: 'Stop loss 5% mencegah kerugian besar saat terjadi "walking the lower band" pada tren turun tajam.',
      regimeCompatibility: 'Cocok di Sideways dan Low-to-Moderate Volatility; rentan saat Bearish Trending atau High Volatility.',
      expectedBehavior: 'Rata-rata holding singkat dengan profit konsisten saat pasar berkonsolidasi.',
      knownLimitations: 'Asumsi distribusi normal return harga tidak selalu berlaku pada tail event BEI.',
    },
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
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'MACD', field: 'macd', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'INDICATOR', indicator: 'MACD', field: 'signal', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'MACD', field: 'histogram', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 }, operator: 'RISING' },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'MACD', field: 'macd', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'MACD', field: 'signal', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, takeProfitPct: 20, trailingStopPct: 6 },
    defaultParams: [
      { key: 'stopLossPct', label: 'Stop Loss (%)', defaultValue: 7, min: 3, max: 15, step: 1 },
      { key: 'takeProfitPct', label: 'Take Profit (%)', defaultValue: 20, min: 8, max: 40, step: 2 },
    ],
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Dual-EMA Oscillator & Second-Order Histogram Derivative',
      marketHypothesis: 'Peningkatan selisih EMA cepat dan lambat menandai pergantian gaya dorong momentum dari netral ke ekspansif.',
      variablesUsed: ['MACD(12,26,9)', 'Signal', 'Histogram'],
      entryLogicSummary: 'MACD memotong ke atas Signal disertai kemiringan Histogram naik.',
      exitLogicSummary: 'MACD memotong ke bawah Signal atau SL 7% / TP 20% / Trailing 6%.',
      positionSizingGuidance: 'Alokasi standar 10–15% per posisi pada saham berkapitalisasi menengah-besar.',
      riskManagementGuidance: 'Trailing stop 6% mengunci profit ketika momentum mulai kehilangan dorongan sebelum crossover turun.',
      regimeCompatibility: 'Efektif pada Momentum Expansion dan Bullish Trending; rawan sinyal palsu di Sideways sempit.',
      expectedBehavior: 'Payoff ratio seimbang dengan durasi swing 2–5 minggu.',
      knownLimitations: 'Sensitif terhadap noise harga tanpa filter volume atau rezim tren.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-donchian-breakout',
    name: 'Donchian Channel Breakout (Turtle System)',
    category: 'TREND',
    universeDefault: 'BLUE_CHIP',
    timeframe: '1D',
    description: 'Breakout harga menembus batas atas Donchian 20-hari terkonfirmasi lonjakan volume relatif (RVOL >= 1.2x).',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'DONCHIAN', field: 'upper', params: { period: 20 }, shift: 1 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.2 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'DONCHIAN', field: 'lower', params: { period: 10 }, shift: 1 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 8, trailingStopPct: 7 },
    defaultParams: [{ key: 'period', label: 'Lookback Breakout', defaultValue: 20, min: 10, max: 60, step: 5 }],
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Richard Dennis Turtle Price-Channel Extreme Breakout + Relative Liquidity Confirmation',
      marketHypothesis: 'Penembusan tertinggi 20 hari dengan dukungan partisipasi volume >= 1.2x rata-rata menandakan awal ekspansi tren baru.',
      variablesUsed: ['Donchian Upper(20, t-1)', 'Donchian Lower(10, t-1)', 'RVOL(20)', 'Close'],
      entryLogicSummary: 'Close > Donchian Upper(20, shift=1) dan RVOL(20) >= 1.2.',
      exitLogicSummary: 'Close < Donchian Lower(10, shift=1) atau SL 8% / Trailing 7%.',
      positionSizingGuidance: 'ATR-risk sizing 1% ekuitas per breakout trade.',
      riskManagementGuidance: 'Exit asimetris 10 hari melindungi akumulasi laba di tren panjang.',
      regimeCompatibility: 'Sangat kuat di Bullish Trending dan Momentum Expansion; sering tertipu bull-trap saat Transition Regime.',
      expectedBehavior: 'Win rate rendah-moderat (35–42%) namun outlier winners mendominasi total profit.',
      knownLimitations: 'Slippage entry bisa membesar saat breakout memicu antrean beli atau batas ARA/ARB.',
    },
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
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 3 }, shift: 0 }, operator: '==', right: { kind: 'CONSTANT', value: 1 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 20 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 3 }, shift: 0 }, operator: '==', right: { kind: 'CONSTANT', value: -1 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, trailingStopPct: 5 },
    defaultParams: [{ key: 'period', label: 'Supertrend ATR', defaultValue: 10, min: 5, max: 30, step: 1 }],
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Volatility-Adaptive Trailing Envelope (ATR Supertrend) + Directional Strength (ADX)',
      marketHypothesis: 'Mengombinasikan trailing berbasis ATR dengan ambang ADX > 20 menyaring sinyal tren di pasar ber-noise tinggi.',
      variablesUsed: ['Supertrend(10,3)', 'ADX(14)'],
      entryLogicSummary: 'Arah Supertrend == +1 dan ADX(14) > 20.',
      exitLogicSummary: 'Arah Supertrend berbalik menjadi -1 atau SL 7% / Trailing 5%.',
      positionSizingGuidance: 'Sesuaikan bobot berdasarkan ATR relatif agar volatilitas per posisi seragam.',
      riskManagementGuidance: 'Supertrend secara otomatis menaikkan lantai keluar saat tren menguat.',
      regimeCompatibility: 'Ideal di Bullish Trending dan Low-to-Normal Volatility; pasif saat Sideways.',
      expectedBehavior: 'Drawdown lebih terkendali dibanding MA crossover murni.',
      knownLimitations: 'ADX > 20 terkadang lambat mengonfirmasi awal tren baru yang cepat.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-vwap-pullback',
    name: 'VWAP Pullback Institutional Proxy',
    category: 'VOLUME',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Membeli pullback harga yang menembus kembali ke atas VWAP 20-hari selama aliran dana MFI berada di zona sehat 40–75.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'INDICATOR', indicator: 'VWAP', field: 'value', params: { period: 20 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'MFI', field: 'value', params: { period: 14 }, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 40 }, upper: { kind: 'CONSTANT', value: 75 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'VWAP', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 15, maxHoldingDays: 35 },
    defaultParams: [{ key: 'period', label: 'Jendela VWAP', defaultValue: 20, min: 10, max: 60, step: 5 }],
    scientificMeta: {
      discipline: 'SMART_MONEY_PROXY',
      scientificFoundation: 'Volume-Weighted Equilibrium Reclaim + Money Flow Confirmation (OHLCV Proxy)',
      marketHypothesis: 'Pelaku besar menggunakan VWAP sebagai benchmark eksekusi; pantulan harga di atas VWAP dengan MFI sehat mengindikasikan dukungan akumulasi.',
      variablesUsed: ['Rolling VWAP(20)', 'MFI(14)', 'Close'],
      entryLogicSummary: 'Close cross above VWAP(20) dan MFI(14) di antara 40 hingga 75.',
      exitLogicSummary: 'Close cross below VWAP(20) atau SL 5% / TP 15% / Max Hold 35 hari.',
      positionSizingGuidance: 'Porsi moderat 10% di emiten IDX30 dengan nilai transaksi harian tinggi.',
      riskManagementGuidance: 'Stop loss 5% mencegah terseret saat VWAP berubah menjadi resistance dinamis.',
      regimeCompatibility: 'Efektif di Bullish Trending dan Pullback; kurang akurat saat Low Liquidity.',
      expectedBehavior: 'Entry dekat titik keseimbangan volume dengan rasio R:R 1:3.',
      knownLimitations: 'Proxy berbasis OHLCV harian — tidak merepresentasikan broker summary atau order book institusional aktual.',
      isProxyBased: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-vol-breakout-atr',
    name: 'Volatility Squeeze Breakout (BB + RVOL)',
    category: 'VOLATILITY',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mendeteksi ekspansi harga keluar dari pita atas Bollinger dengan lonjakan volume relatif (RVOL >= 1.4x).',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'upper', params: { period: 20, stdDev: 2 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.4 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 22, trailingStopPct: 6 },
    defaultParams: [{ key: 'stopLossPct', label: 'Stop Loss (%)', defaultValue: 6, min: 3, max: 15, step: 1 }],
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Volatility Compression-to-Expansion Regime Transition',
      marketHypothesis: 'Pelepasan energi dari kompresi volatilitas yang diikuti ledakan volume sering memulai fase ekspansi arah baru.',
      variablesUsed: ['Bollinger Upper(20,2)', 'RVOL(20)', 'EMA(20)'],
      entryLogicSummary: 'Close > Upper Bollinger Band dan RVOL(20) >= 1.4.',
      exitLogicSummary: 'Close < EMA(20) atau SL 6% / TP 22% / Trailing 6%.',
      positionSizingGuidance: 'Kurangi ukuran posisi jika ATR% berada pada kuartil atas historis.',
      riskManagementGuidance: 'Trailing 6% menangkap kelanjutan tren setelah breakout ekstrem.',
      regimeCompatibility: 'Sangat baik di transisi dari Low Volatility ke Momentum Expansion.',
      expectedBehavior: 'Ekspektasi profit besar pada fase breakout awal, namun rawan false breakout di puncak pasar.',
      knownLimitations: 'Entry saat sudah melampaui Upper Band dapat mengakibatkan entry harga yang terlanjur naik tinggi.',
    },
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
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 2 } },
          { id: 'c2', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -2 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, takeProfitPct: 20, maxHoldingDays: 45 },
    defaultParams: [{ key: 'period', label: 'Periode ROC', defaultValue: 20, min: 5, max: 60, step: 5 }],
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Absolute & Trend-Filtered Cross-Sectional Momentum (Gary Antonacci Adaptation)',
      marketHypothesis: 'Saham dengan pengembalian 20-hari positif kuat di atas rata-rata 50-hari cenderung melanjutkan outperform jangka menengah.',
      variablesUsed: ['ROC(20)', 'SMA(50)', 'Close'],
      entryLogicSummary: 'ROC(20) > +2% dan Close > SMA(50).',
      exitLogicSummary: 'ROC(20) < -2% atau SL 7% / TP 20% / Max Hold 45 hari.',
      positionSizingGuidance: 'Rotasi modal merata ke maksimal 5 saham dengan momentum tertinggi.',
      riskManagementGuidance: 'Ambang keluar ROC < -2% menghindari bertahan terlalu lama saat rotasi sektor terjadi.',
      regimeCompatibility: 'Unggul di Bullish Trending dan rotasi sektoral sehat; rentan di pasar bergejolak cepat.',
      expectedBehavior: 'Menangkap pemenang tren menengah dengan turnover sedang.',
      knownLimitations: 'Momentum crash dapat terjadi saat pembalikan makro mendadak.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-stochastic-swing',
    name: 'Stochastic Oscillator + Quality Value Filter',
    category: 'MULTI_FACTOR',
    universeDefault: 'BLUE_CHIP',
    timeframe: '1D',
    description: 'Menyaring emiten berkualitas (ROE >= 12% point-in-time) lalu mengeksekusi entry saat Stochastic %K memotong ke atas %D di area < 40.',
    entryRules: [
      {
        id: 'ent-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'k', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'd', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'k', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 40 } },
          { id: 'c3', left: { kind: 'FUNDAMENTAL', field: 'roePct' }, operator: '>=', right: { kind: 'CONSTANT', value: 12 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'STOCHASTIC', field: 'k', params: { kPeriod: 14, dPeriod: 3 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 80 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 15, maxHoldingDays: 30 },
    defaultParams: [{ key: 'kPeriod', label: 'Periode %K', defaultValue: 14, min: 5, max: 30, step: 1 }],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Fundamental Quality Factor + Short-Term Mean-Reversion Timing (Point-in-Time)',
      marketHypothesis: 'Menggabungkan kualitas profitabilitas emiten (ROE >= 12% bebas look-ahead) dengan sinyal osilator teknikal meningkatkan ekspektasi win rate.',
      variablesUsed: ['Stochastic %K(14,3)', 'Stochastic %D', 'Fundamental ROE% (Point-in-Time)'],
      entryLogicSummary: 'ROE >= 12% pada tanggal bar, %K cross above %D saat %K < 40.',
      exitLogicSummary: '%K > 80 atau SL 5% / TP 15% / Max Hold 30 hari.',
      positionSizingGuidance: 'Alokasi 10% per saham blue-chip berkualitas.',
      riskManagementGuidance: 'Filter ROE menghindarkan emiten bermasalah profitabilitas struktural.',
      regimeCompatibility: 'Baik di Sideways dan Bullish Trending; rentan saat krisis likuiditas pasar menyeluruh.',
      expectedBehavior: 'Frekuensi transaksi seimbang dengan ketahanan fundamental.',
      knownLimitations: 'Fundamental tahunan/kuartalan bereaksi lebih lambat dibanding gejolak harga harian.',
    },
    isTemplate: true,
    version: 1,
  },

  // =========================================================================
  // CATEGORY A: PHYSICS, ENTROPY & FRACTAL STRATEGIES
  // =========================================================================
  {
    slug: 'tpl-physics-newtonian-momentum',
    name: 'Newtonian Price Velocity & Acceleration Model',
    category: 'MOMENTUM',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mengadopsi mekanika kinematika: entry saat kecepatan harga (Velocity) positif dan akselerasi (turunan kedua) sedang menguat.',
    entryRules: [
      {
        id: 'ent-phys-1',
        logic: 'AND',
        conditions: [
          { id: 'p1', left: { kind: 'INDICATOR', indicator: 'VELOCITY', field: 'value', params: { period: 10 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.15 } },
          { id: 'p2', left: { kind: 'INDICATOR', indicator: 'ACCELERATION', field: 'value', params: { period: 10 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0 } },
          { id: 'p3', left: { kind: 'INDICATOR', indicator: 'SNR', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0.28 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-phys-1',
        logic: 'OR',
        conditions: [
          { id: 'px1', left: { kind: 'INDICATOR', indicator: 'VELOCITY', field: 'value', params: { period: 10 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
          { id: 'px2', left: { kind: 'INDICATOR', indicator: 'ACCELERATION', field: 'value', params: { period: 10 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.25 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 22, trailingStopPct: 5, maxHoldingDays: 35 },
    defaultParams: [{ key: 'period', label: 'Periode Kinematika', defaultValue: 10, min: 5, max: 30, step: 1 }],
    scientificMeta: {
      discipline: 'PHYSICS_ENTROPY',
      scientificFoundation: 'Kinematika Harga (Turunan Pertama = Velocity, Turunan Kedua = Acceleration) + Signal-to-Noise Ratio',
      marketHypothesis: 'Dalam analogi hukum inersia Newton, aset yang memiliki kecepatan naik positif dengan percepatan positif dan SNR tinggi memiliki probabilitas kelanjutan lintasan lebih tinggi.',
      variablesUsed: ['Velocity(10)', 'Acceleration(10)', 'SNR(14)'],
      entryLogicSummary: 'Velocity(10) > 0.15%/hari, Acceleration(10) > 0, dan Trend SNR(14) >= 0.28.',
      exitLogicSummary: 'Kecepatan berbalik negatif (< -0.05) atau deselerasi tajam (< -0.25), serta trailing stop 5%.',
      positionSizingGuidance: 'Volatility-scaled 1% risiko dengan maksimal 6 posisi aktif.',
      riskManagementGuidance: 'Exit dini saat percepatan turun tajam menangkap kelelahan momentum sebelum pembalikan penuh.',
      regimeCompatibility: 'Optimal di Momentum Expansion dan Bullish Trending; menghindari Low SNR / High Entropy.',
      expectedBehavior: 'Masuk di awal akselerasi tren dan keluar lebih cepat dibanding MA crossover biasa.',
      knownLimitations: 'Turunan kedua sensitif terhadap gap harga mendadak dan dapat memicu exit dini saat konsolidasi singkat.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-physics-entropy-hurst-trend',
    name: 'Shannon Entropy & Hurst Persistence Filter',
    category: 'TREND',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Hanya mengeksekusi tren EMA saat pasar terstruktur (Entropy < 2.25 bits) dan ber-persistensi fraktal (Hurst > 0.54).',
    entryRules: [
      {
        id: 'ent-info-1',
        logic: 'AND',
        conditions: [
          { id: 'i1', left: { kind: 'INDICATOR', indicator: 'HURST', field: 'value', params: { period: 40 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.54 } },
          { id: 'i2', left: { kind: 'INDICATOR', indicator: 'ENTROPY', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 2.25 } },
          { id: 'i3', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-info-1',
        logic: 'OR',
        conditions: [
          { id: 'ix1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 } },
          { id: 'ix2', left: { kind: 'INDICATOR', indicator: 'HURST', field: 'value', params: { period: 40 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 0.45 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, trailingStopPct: 6, maxHoldingDays: 50 },
    defaultParams: [{ key: 'period', label: 'Jendela Entropi', defaultValue: 20, min: 10, max: 40, step: 5 }],
    scientificMeta: {
      discipline: 'PHYSICS_ENTROPY',
      scientificFoundation: 'Teori Informasi Shannon (Entropi Distribusi Return) & Geometri Fraktal Rescaled Range (Hurst Exponent)',
      marketHypothesis: 'Pasar tidak bergerak acak setiap saat; ketika Shannon Entropy rendah (ketertiban arah) dan Hurst > 0.54 (memori jangka panjang positif), strategi trend-following memperoleh keunggulan statistik.',
      variablesUsed: ['Hurst(40)', 'Entropy(20)', 'EMA(20)', 'Close'],
      entryLogicSummary: 'Hurst(40) > 0.54, Entropy(20) < 2.25 bit, dan Close > EMA(20).',
      exitLogicSummary: 'Close < EMA(20) atau Hurst turun di bawah 0.45 (transisi ke mean-reversion/acak).',
      positionSizingGuidance: 'Alokasi 12–15% pada rezim terstruktur dengan diversifikasi lintas sektor.',
      riskManagementGuidance: 'Secara otomatis menahan kas saat pasar berada pada rezim High Entropy / acak.',
      regimeCompatibility: 'Sangat selektif hanya aktif pada rezim Bullish Trending terstruktur dan menghindari High Entropy.',
      expectedBehavior: 'Frekuensi trade lebih sedikit tetapi dengan rasio Sharpe lebih tinggi akibat penyaringan noise.',
      knownLimitations: 'Estimasi R/S Hurst pada jendela 40 bar memiliki varians estimasi cukup lebar pada sampel kecil.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-physics-vol-energy-squeeze',
    name: 'Volatility Energy Squeeze & Compression Release',
    category: 'VOLATILITY',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menangkap pelepasan energi potensial saat rasio volatilitas pendek/panjang mulai mengembang dari fase kompresi Keltner/Bollinger.',
    entryRules: [
      {
        id: 'ent-sq-1',
        logic: 'AND',
        conditions: [
          { id: 'sq1', left: { kind: 'INDICATOR', indicator: 'VOLATILITY_RATIO', field: 'value', params: { period: 10 }, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 0.72 }, upper: { kind: 'CONSTANT', value: 1.12 } },
          { id: 'sq2', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'KELTNER', field: 'upper', params: { period: 20, multiplier: 1.5 }, shift: 0 } },
          { id: 'sq3', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.25 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-sq-1',
        logic: 'OR',
        conditions: [
          { id: 'sqx1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'KELTNER', field: 'middle', params: { period: 20, multiplier: 1.5 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5.5, takeProfitPct: 20, trailingStopPct: 5.5 },
    defaultParams: [{ key: 'period', label: 'Periode Keltner', defaultValue: 20, min: 10, max: 40, step: 5 }],
    scientificMeta: {
      discipline: 'PHYSICS_ENTROPY',
      scientificFoundation: 'Termodinamika Kompresi Energi Volatilitas & Keltner Breakout',
      marketHypothesis: 'Periode volatilitas tertekan (Volatility Ratio rendah) menyimpan energi arah yang saat dilepaskan ke atas Keltner Upper dengan volume relatif >1.25x menghasilkan pergerakan impulsif.',
      variablesUsed: ['Volatility Ratio(10)', 'Keltner Upper(20,1.5)', 'Keltner Middle', 'RVOL(20)'],
      entryLogicSummary: 'Volatility Ratio di [0.72, 1.12], Close > Keltner Upper, dan RVOL >= 1.25.',
      exitLogicSummary: 'Close < Keltner Middle atau SL 5.5% / Trailing 5.5%.',
      positionSizingGuidance: 'Ukuran posisi 10% per sinyal breakout dengan batas eksposur sektor 30%.',
      riskManagementGuidance: 'Stop loss 5.5% segera memotong kegagalan ekspansi (head-fake breakout).',
      regimeCompatibility: 'Unggul di Low Volatility → Momentum Expansion; kurang efektif saat volatilitas sudah ekstrem.',
      expectedBehavior: 'Menangkap awal gelombang tren besar sesudah konsolidasi ketat.',
      knownLimitations: 'False breakout dapat terjadi menjelang pengumuman suku bunga BI atau rilis laporan keuangan.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-physics-fractal-mtf',
    name: 'Fractal Multi-Timeframe Alignment (1W + 1D)',
    category: 'TREND',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Menyelaraskan tren mingguan (1W EMA 10 > EMA 26 bebas look-ahead) dengan pemicu pullback harian (1D RSI < 48 & Close > EMA 20).',
    entryRules: [
      {
        id: 'ent-mtf-1',
        logic: 'AND',
        conditions: [
          { id: 'mtf1', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 10 }, timeframe: '1W', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, timeframe: '1W', shift: 0 } },
          { id: 'mtf2', left: { kind: 'PRICE', field: 'close', timeframe: '1D', shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, timeframe: '1D', shift: 0 } },
          { id: 'mtf3', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, timeframe: '1D', shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 42 }, upper: { kind: 'CONSTANT', value: 68 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-mtf-1',
        logic: 'OR',
        conditions: [
          { id: 'mtfx1', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 10 }, timeframe: '1W', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, timeframe: '1W', shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 7, takeProfitPct: 25, trailingStopPct: 6, maxHoldingDays: 75 },
    defaultParams: [{ key: 'period', label: 'EMA Trigger Harian', defaultValue: 20, min: 10, max: 50, step: 5 }],
    scientificMeta: {
      discipline: 'PHYSICS_ENTROPY',
      scientificFoundation: 'Multi-Scale Fractal Alignment (Resampled Weekly Point-in-Time <= Daily Bar Date)',
      marketHypothesis: 'Keselarasan tren lintas skala waktu (mingguan bullish, harian memantul) mengurangi noise perdagangan harian tanpa kebocoran data masa depan.',
      variablesUsed: ['EMA(10, 1W)', 'EMA(26, 1W)', 'EMA(20, 1D)', 'RSI(14, 1D)'],
      entryLogicSummary: 'Mingguan EMA(10) > EMA(26) sekaligus Harian Close cross above EMA(20) dengan RSI 42–68.',
      exitLogicSummary: 'Struktur mingguan berbalik negatif atau SL 7% / Trailing 6%.',
      positionSizingGuidance: 'Posisi inti 12–15% untuk swing multi-minggu pada saham IDX30.',
      riskManagementGuidance: 'Penyelarasan point-in-time memastikan bar mingguan hanya terbaca setelah minggu berjalan selesai/tersedia.',
      regimeCompatibility: 'Sangat baik di Bullish Trending berkelanjutan; menghindari koreksi dalam jangka panjang.',
      expectedBehavior: 'Holding period lebih panjang (3–10 minggu) dengan turnover dan biaya transaksi lebih rendah.',
      knownLimitations: 'Sinyal mingguan bereaksi lebih lambat saat tren makro berbalik mendadak.',
    },
    isTemplate: true,
    version: 1,
  },

  // =========================================================================
  // CATEGORY B: SMART MONEY & WYCKOFF / VSA PROXY STRATEGIES (TRANSPARENT)
  // =========================================================================
  {
    slug: 'tpl-smart-money-obv-proxy',
    name: 'Smart Money OBV Accumulation Proxy',
    category: 'VOLUME',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Proxy akumulasi berbasis OHLCV: mendeteksi ketika OBV melampaui MA-20 dengan kemiringan positif saat harga mulai menembus SMA(20).',
    entryRules: [
      {
        id: 'ent-obv-1',
        logic: 'AND',
        conditions: [
          { id: 'ob1', left: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'obv', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'ma', params: { period: 20 }, shift: 0 } },
          { id: 'ob2', left: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'slope', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0 } },
          { id: 'ob3', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-obv-1',
        logic: 'OR',
        conditions: [
          { id: 'obx1', left: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'obv', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'ma', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 18, trailingStopPct: 5 },
    defaultParams: [{ key: 'period', label: 'Periode OBV MA', defaultValue: 20, min: 10, max: 50, step: 5 }],
    scientificMeta: {
      discipline: 'SMART_MONEY_PROXY',
      scientificFoundation: 'Granville On-Balance Volume Flow & Accumulation Slope Proxy (OHLCV)',
      marketHypothesis: 'Volume kumulatif yang naik mendahului atau mengonfirmasi penguatan harga mencerminkan ketimpangan beli bersih yang persisten.',
      variablesUsed: ['OBV_MA(20).obv', 'OBV_MA(20).ma', 'OBV_MA(20).slope', 'SMA(20)'],
      entryLogicSummary: 'OBV > OBV_MA(20), slope OBV positif, dan Close > SMA(20).',
      exitLogicSummary: 'OBV turun di bawah OBV_MA(20) atau SL 6% / Trailing 5%.',
      positionSizingGuidance: 'Alokasi 10% pada saham berkapitalisasi besar dengan volume stabil.',
      riskManagementGuidance: 'Exit berbasis aliran volume mencegah bertahan saat terjadi distribusi terselubung.',
      regimeCompatibility: 'Baik di fase akumulasi menuju Bullish Trending; rentan di Low Liquidity bervolume acak.',
      expectedBehavior: 'Menangkap dorongan tren awal yang didukung partisipasi volume.',
      knownLimitations: 'Proxy berbasis OHLCV harian — tidak dapat membedakan crossing broker/nego atau net foreign buy aktual.',
      isProxyBased: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-smart-money-wyckoff-vsa',
    name: 'Wyckoff Accumulation & VSA Effort Proxy',
    category: 'VOLUME',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mengaproksimasi prinsip Wyckoff/VSA melalui Chaikin Money Flow > 0.05, A/D Line di atas MA, dan rasio VSA Effort-vs-Result.',
    entryRules: [
      {
        id: 'ent-vsa-1',
        logic: 'AND',
        conditions: [
          { id: 'vsa1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.05 } },
          { id: 'vsa2', left: { kind: 'INDICATOR', indicator: 'ADL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'ADL', field: 'ma', params: { period: 20 }, shift: 0 } },
          { id: 'vsa3', left: { kind: 'INDICATOR', indicator: 'VSA_RATIO', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0.9 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-vsa-1',
        logic: 'OR',
        conditions: [
          { id: 'vsax1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 18, trailingStopPct: 5, maxHoldingDays: 45 },
    defaultParams: [{ key: 'period', label: 'Jendela CMF/ADL', defaultValue: 20, min: 10, max: 40, step: 5 }],
    scientificMeta: {
      discipline: 'SMART_MONEY_PROXY',
      scientificFoundation: 'Wyckoff Volume Spread Analysis (VSA) + Chaikin Money Flow & Accumulation/Distribution Proxy',
      marketHypothesis: 'Ketika penutupan bar konsisten berada di bagian atas rentang High-Low dengan volume di atas rata-rata (CMF > 0.05 dan ADL > ADL_MA), terjadi penyerapan suplai (absorption proxy).',
      variablesUsed: ['CMF(20)', 'ADL(20)', 'ADL_MA(20)', 'VSA_RATIO(14)'],
      entryLogicSummary: 'CMF(20) > 0.05, ADL > ADL_MA, dan VSA Effort-vs-Result >= 0.9.',
      exitLogicSummary: 'CMF(20) < -0.05 (indikasi distribusi proxy) atau SL 6% / Trailing 5%.',
      positionSizingGuidance: 'Posisi 10% pada saham LQ45 likuid untuk meminimalkan distorsi spread.',
      riskManagementGuidance: 'Stop loss 6% membatasi risiko jika fase akumulasi berubah menjadi markdown lanjutan.',
      regimeCompatibility: 'Efektif di Sideways-to-Bullish Transition dan Momentum Expansion.',
      expectedBehavior: 'Menangkap transisi mark-up pasca konsolidasi dengan konfirmasi tekanan beli intrabar.',
      knownLimitations: 'Proxy berbasis OHLCV harian (CLV & range); tidak memiliki data tick order-flow maupun broker summary resmi.',
      isProxyBased: true,
    },
    isTemplate: true,
    version: 1,
  },

  // =========================================================================
  // CATEGORY C, D, E: MICROSTRUCTURE, BEHAVIORAL & GAME THEORY PROXIES
  // =========================================================================
  {
    slug: 'tpl-behavioral-panic-reversal',
    name: 'Behavioral Overreaction & Panic Reversal',
    category: 'MEAN_REVERSION',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Menangkap overreaksi pelaku pasar (Williams %R < -85, Z-Score < -1.6) dengan konfirmasi likuiditas RVOL >= 1.3x pada saham berkualitas.',
    entryRules: [
      {
        id: 'ent-beh-1',
        logic: 'AND',
        conditions: [
          { id: 'b1', left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -1.6 } },
          { id: 'b2', left: { kind: 'INDICATOR', indicator: 'WILLIAMS_R', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -85 } },
          { id: 'b3', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.3 } },
          { id: 'b4', left: { kind: 'FUNDAMENTAL', field: 'roePct' }, operator: '>=', right: { kind: 'CONSTANT', value: 10 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-beh-1',
        logic: 'OR',
        conditions: [
          { id: 'bx1', left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 14, maxHoldingDays: 18 },
    defaultParams: [{ key: 'period', label: 'Jendela Z-Score', defaultValue: 20, min: 10, max: 40, step: 5 }],
    scientificMeta: {
      discipline: 'MICROSTRUCTURE_BEHAVIORAL',
      scientificFoundation: 'Behavioral Finance Overreaction Hypothesis (De Bondt & Thaler) + Volume Capitulation Proxy',
      marketHypothesis: 'Kepanikan jual jangka pendek menyebabkan harga emiten berfundamental kuat jatuh melampaui nilai keseimbangan statistik sementara.',
      variablesUsed: ['Z-Score(20)', 'Williams %R(14)', 'RVOL(20)', 'ROE% (Point-in-Time)'],
      entryLogicSummary: 'Z-Score < -1.6, Williams %R < -85, lonjakan RVOL >= 1.3x, dan ROE >= 10%.',
      exitLogicSummary: 'Harga kembali ke keseimbangan Z-Score >= 0 atau SL 5% / Max Hold 18 hari.',
      positionSizingGuidance: 'Posisi kecil 6–8% per sinyal untuk mengelola risiko lanjutan sell-off.',
      riskManagementGuidance: 'Stop loss ketat 5% dan batas waktu 18 hari mencegah dead-cat bounce.',
      regimeCompatibility: 'Unggul di High Volatility rebound dan Sideways; berbahaya di awal Bearish Trending.',
      expectedBehavior: 'Rebound tajam dalam 3–12 hari bursa saat tekanan jual habis.',
      knownLimitations: 'Menggunakan RVOL sebagai proxy kapitulasi (bukan order-book bid-ask depth atau sentiment feed aktual).',
      isProxyBased: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-microstructure-liquidity-asymmetric',
    name: 'Microstructure Liquidity & Asymmetric Participation',
    category: 'MULTI_FACTOR',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Filter game-theory/mikrostruktur: menghindari pasar illiquid & crowded dengan membatasi RVOL di rentang asimetris 1.1–2.8x di atas VWAP.',
    entryRules: [
      {
        id: 'ent-mic-1',
        logic: 'AND',
        conditions: [
          { id: 'm1', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 1.1 }, upper: { kind: 'CONSTANT', value: 2.8 } },
          { id: 'm2', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'VWAP', field: 'value', params: { period: 20 }, shift: 0 } },
          { id: 'm3', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.02 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-mic-1',
        logic: 'OR',
        conditions: [
          { id: 'mx1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'VWAP', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5.5, takeProfitPct: 16, trailingStopPct: 5, maxHoldingDays: 30 },
    defaultParams: [{ key: 'period', label: 'Jendela VWAP/RVOL', defaultValue: 20, min: 10, max: 40, step: 5 }],
    scientificMeta: {
      discipline: 'MICROSTRUCTURE_BEHAVIORAL',
      scientificFoundation: 'Asymmetric Liquidity Participation & Crowding Avoidance (OHLCV Microstructure Proxy)',
      marketHypothesis: 'Volume terlalu rendah menandakan kurangnya partisipasi institusi, sedangkan lonjakan RVOL ekstrem (>3x) sering menandai euforia ritel/crowded exit; zona 1.1–2.8x di atas VWAP mencerminkan aliran sehat.',
      variablesUsed: ['RVOL(20)', 'VWAP(20)', 'CMF(20)', 'Close'],
      entryLogicSummary: 'RVOL antara 1.1x–2.8x, Close > VWAP(20), dan CMF > 0.02.',
      exitLogicSummary: 'Close < VWAP(20) atau SL 5.5% / Trailing 5%.',
      positionSizingGuidance: 'Alokasi 10% dengan batas maksimal partisipasi volume harian 10% di simulator.',
      riskManagementGuidance: 'Menghindari saham illiquid agar dampak pasar (slippage) tetap terkendali.',
      regimeCompatibility: 'Baik di Normal-to-Bullish Market; otomatis selektif saat Low Liquidity.',
      expectedBehavior: 'Kualitas eksekusi stabil dan slippage lebih rendah.',
      knownLimitations: 'Proxy likuiditas OHLCV — tidak mengukur lebar bid-ask spread atau antrean level-2 aktual.',
      isProxyBased: true,
    },
    isTemplate: true,
    version: 1,
  },

  // =========================================================================
  // CATEGORY F: ECONOMETRIC & STATISTICAL MODELS
  // =========================================================================
  {
    slug: 'tpl-econometric-zscore-stat',
    name: 'Econometric Z-Score & Autocorrelation Reversion',
    category: 'MEAN_REVERSION',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menjalankan mean-reversion Z-Score (< -1.5) hanya saat autokorelasi lag-1 negatif (< 0.05) untuk memverifikasi perilaku antipersisten.',
    entryRules: [
      {
        id: 'ent-eco-1',
        logic: 'AND',
        conditions: [
          { id: 'e1', left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -1.5 } },
          { id: 'e2', left: { kind: 'INDICATOR', indicator: 'AUTOCORR', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 0.05 } },
          { id: 'e3', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 100 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-eco-1',
        logic: 'OR',
        conditions: [
          { id: 'ex1', left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0.2 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 12, maxHoldingDays: 20 },
    defaultParams: [{ key: 'period', label: 'Jendela Statistik', defaultValue: 20, min: 10, max: 60, step: 5 }],
    scientificMeta: {
      discipline: 'ECONOMETRIC_STAT',
      scientificFoundation: 'Ornstein-Uhlenbeck Mean Reversion + Lag-1 Return Autocorrelation Regime Check',
      marketHypothesis: 'Strategi Z-Score hanya valid ketika struktur deret waktu tidak sedang mengalami autokorelasi tren positif kuat (Autocorr < 0.05).',
      variablesUsed: ['Z-Score(20)', 'Autocorrelation(20)', 'SMA(100)', 'Close'],
      entryLogicSummary: 'Z-Score < -1.5, Autocorr < 0.05, dan Close > SMA(100).',
      exitLogicSummary: 'Z-Score >= +0.2 atau SL 5% / TP 12% / Max Hold 20 hari.',
      positionSizingGuidance: 'Posisi merata 8–10% dengan diversifikasi beberapa sektor.',
      riskManagementGuidance: 'Filter autokorelasi mencegah entry counter-trend saat tren turun ber-autokorelasi tinggi.',
      regimeCompatibility: 'Sangat baik di Sideways dan Pullback sehat; lemah di Bearish Trending kuat.',
      expectedBehavior: 'Expectancy positif terukur dengan rata-rata holding 6–14 hari.',
      knownLimitations: 'Stasioneritas mean dan varians harga saham selalu berubah seiring waktu (regime shifts).',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-econometric-kalman-trend',
    name: 'Kalman Filter Adaptive State-Space Trend',
    category: 'TREND',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menggunakan estimasi state-space Kalman Filter untuk memisahkan sinyal tren sejati dari noise harga harian dengan penyesuaian gain adaptif.',
    entryRules: [
      {
        id: 'ent-kal-1',
        logic: 'AND',
        conditions: [
          { id: 'k1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'INDICATOR', indicator: 'KALMAN_PRICE', field: 'value', params: { period: 20 }, shift: 0 } },
          { id: 'k2', left: { kind: 'INDICATOR', indicator: 'KALMAN_PRICE', field: 'value', params: { period: 20 }, shift: 0 }, operator: 'RISING' },
          { id: 'k3', left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 18 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-kal-1',
        logic: 'OR',
        conditions: [
          { id: 'kx1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'KALMAN_PRICE', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, trailingStopPct: 5, maxHoldingDays: 55 },
    defaultParams: [{ key: 'period', label: 'Skala Kalman', defaultValue: 20, min: 10, max: 60, step: 5 }],
    scientificMeta: {
      discipline: 'ECONOMETRIC_STAT',
      scientificFoundation: '1D Kalman State-Space Filtering (Optimal Recursive Noise Smoothing)',
      marketHypothesis: 'Kalman filter mengoptimalkan bobot pembaruan tren berdasarkan rasio varians sinyal terhadap noise pengukuran sehingga lebih responsif tanpa whipsaw berlebihan.',
      variablesUsed: ['Kalman Price(20)', 'ADX(14)', 'Close'],
      entryLogicSummary: 'Close cross above Kalman Price saat garis Kalman menanjak dan ADX(14) >= 18.',
      exitLogicSummary: 'Close cross below Kalman Price atau SL 6% / Trailing 5%.',
      positionSizingGuidance: 'Alokasi 12% per sinyal pada emiten LQ45 likuid.',
      riskManagementGuidance: 'Trailing stop 5% melindungi keuntungan bila terjadi kejutan volatilitas.',
      regimeCompatibility: 'Unggul di Bullish Trending dan Transition yang mulus; kurang efektif di Sideways sempit.',
      expectedBehavior: 'Respons lebih halus dan lag lebih kecil daripada SMA/EMA dengan jendela setara.',
      knownLimitations: 'Asumsi noise observasi konstan dalam satu jendela membuat estimasi tetap dapat terlambat saat gap pembukaan ekstrem.',
    },
    isTemplate: true,
    version: 1,
  },

  // =========================================================================
  // CATEGORY H & §8: MULTI-DISCIPLINE COMBINATION BLUEPRINTS
  // =========================================================================
  {
    slug: 'tpl-combo-trend-smart-money',
    name: '[Kombinasi] Trend Following + Smart Money OBV/CMF',
    category: 'MULTI_FACTOR',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menggabungkan EMA(12/26) Crossover dengan konfirmasi proxy aliran dana institusional (CMF > 0 dan OBV > OBV_MA).',
    entryRules: [
      {
        id: 'ent-cts-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.03 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'obv', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'ma', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-cts-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0 } },
          { id: 'x2', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.06 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 22, trailingStopPct: 5.5, maxHoldingDays: 60 },
    defaultParams: [
      { key: 'fastPeriod', label: 'EMA Cepat', defaultValue: 12, min: 5, max: 30, step: 1 },
      { key: 'slowPeriod', label: 'EMA Lambat', defaultValue: 26, min: 15, max: 80, step: 1 },
    ],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Dual-Domain Confirmation: Exponential Trend + Volume Accumulation Proxy',
      marketHypothesis: 'Menyaring sinyal trend-following klasik dengan akumulasi volume bersih mengurangi false breakout di pasar BEI.',
      variablesUsed: ['EMA(12)', 'EMA(26)', 'CMF(20)', 'OBV_MA(20)'],
      entryLogicSummary: 'EMA(12) > EMA(26) terkonfirmasi CMF > 0.03 dan OBV > OBV_MA(20).',
      exitLogicSummary: 'Death cross EMA(12/26), CMF turun < -0.06, atau SL 6% / Trailing 5.5%.',
      positionSizingGuidance: '10–12% per posisi dengan maksimal 5 saham aktif.',
      riskManagementGuidance: 'Exit ganda berbasis tren dan arus uang memangkas drawdown saat distribusi dini.',
      regimeCompatibility: 'Sangat baik di Bullish Trending dan Momentum Expansion.',
      expectedBehavior: 'Profit factor lebih stabil daripada EMA crossover tunggal dengan drawdown lebih rendah.',
      knownLimitations: 'Proxy OBV/CMF berasal dari OHLCV harian (bukan broker summary real-time).',
      isProxyBased: true,
      isCombinationBlueprint: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-combo-momentum-vol-compression',
    name: '[Kombinasi] Momentum ROC + Volatility Compression',
    category: 'MULTI_FACTOR',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Entry saat akselerasi ROC(14) > 1.5% muncul tepat setelah fase kompresi volatilitas (Volatility Ratio <= 1.05) + ADX > 18.',
    entryRules: [
      {
        id: 'ent-mvc-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VOLATILITY_RATIO', field: 'value', params: { period: 10 }, shift: 0 }, operator: '<=', right: { kind: 'CONSTANT', value: 1.05 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 1.5 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 18 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-mvc-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -2 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5.5, takeProfitPct: 20, trailingStopPct: 5, maxHoldingDays: 40 },
    defaultParams: [{ key: 'period', label: 'Periode ROC', defaultValue: 14, min: 7, max: 30, step: 1 }],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Pre-Expansion Volatility Squeeze + Momentum Ignition',
      marketHypothesis: 'Momentum yang menyala dari basis volatilitas sempit memiliki rasio reward-to-risk jauh lebih baik ketimbang mengejar reli yang sudah terlalu melebar.',
      variablesUsed: ['Volatility Ratio(10)', 'ROC(14)', 'ADX(14)'],
      entryLogicSummary: 'Vol Ratio <= 1.05, ROC(14) > 1.5%, dan ADX(14) > 18.',
      exitLogicSummary: 'ROC(14) < -2% atau SL 5.5% / Trailing 5%.',
      positionSizingGuidance: 'Alokasi 10% per posisi.',
      riskManagementGuidance: 'Stop loss ketat dimungkinkan karena entry dilakukan dekat zona kompresi.',
      regimeCompatibility: 'Unggul saat transisi Low Volatility menuju Bullish Trending.',
      expectedBehavior: 'Rasio risk-reward menarik dengan eksposur minimal pada pucuk euforia.',
      knownLimitations: 'Dapat tertinggal pada reli cepat yang langsung dibuka dengan gap volatilitas tinggi.',
      isCombinationBlueprint: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-combo-wyckoff-rsi-divergence',
    name: '[Kombinasi] Wyckoff CMF + RSI Oversold Recovery',
    category: 'MULTI_FACTOR',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Menangkap pembalikan dari area jenuh jual (RSI naik dari <45) yang disertai aliran uang CMF positif dan VSA absorption proxy.',
    entryRules: [
      {
        id: 'ent-wrd-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 30 }, upper: { kind: 'CONSTANT', value: 52 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: 'RISING' },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.02 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-wrd-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 72 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 16, maxHoldingDays: 30 },
    defaultParams: [{ key: 'period', label: 'Periode RSI', defaultValue: 14, min: 7, max: 25, step: 1 }],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Wyckoff Absorption Proxy (CMF > 0) + Momentum Recovery Divergence',
      marketHypothesis: 'Ketika harga masih berada di area pemulihan (RSI 30–52 dan menanjak) namun tekanan beli intrabar CMF sudah positif, akumulasi bertahap sedang berlangsung.',
      variablesUsed: ['RSI(14)', 'CMF(20)'],
      entryLogicSummary: 'RSI 30–52 menanjak dan CMF(20) > 0.02.',
      exitLogicSummary: 'RSI > 72 atau SL 5% / TP 16% / Max Hold 30 hari.',
      positionSizingGuidance: 'Posisi 10% pada saham IDX30 dengan kontrol likuiditas.',
      riskManagementGuidance: 'Stop loss 5% menjaga disiplin bila tekanan jual baru kembali menekan harga.',
      regimeCompatibility: 'Baik di Sideways, Pullback, dan akhir Bearish Transition.',
      expectedBehavior: 'Entry lebih awal sebelum breakout resmi terjadi dengan konfirmasi aliran uang.',
      knownLimitations: 'CMF adalah indikator proxy OHLCV harian dan dapat terdistorsi oleh gap pembukaan.',
      isProxyBased: true,
      isCombinationBlueprint: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-combo-entropy-mean-reversion',
    name: '[Kombinasi] Entropy Filter + Statistical Mean Reversion',
    category: 'MEAN_REVERSION',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menjalankan Z-Score Mean Reversion (< -1.4) hanya saat Hurst < 0.52 (antipersisten) dan Entropy tidak ekstrem (< 2.45).',
    entryRules: [
      {
        id: 'ent-emr-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -1.4 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'HURST', field: 'value', params: { period: 40 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 0.52 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'ENTROPY', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 2.45 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-emr-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0.1 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 12, maxHoldingDays: 20 },
    defaultParams: [{ key: 'period', label: 'Periode Z-Score', defaultValue: 20, min: 10, max: 40, step: 5 }],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Information-Theoretic Regime Gating + Parametric Z-Score Reversion',
      marketHypothesis: 'Mean reversion hanya menguntungkan bila deret waktu bersifat antipersisten (Hurst < 0.52) dan tidak berada di tengah kekacauan entropi ekstrem.',
      variablesUsed: ['Z-Score(20)', 'Hurst(40)', 'Entropy(20)'],
      entryLogicSummary: 'Z-Score < -1.4, Hurst < 0.52, dan Entropy < 2.45.',
      exitLogicSummary: 'Z-Score >= 0.1 atau SL 5% / Max Hold 20 hari.',
      positionSizingGuidance: 'Posisi 8% per transaksi agar tetap aman saat volatilitas tiba-tiba naik.',
      riskManagementGuidance: 'Memblokir mean-reversion secara otomatis ketika pasar memasuki tren satu arah persisten.',
      regimeCompatibility: 'Sangat cocok di Sideways; terproteksi dari Bearish Trending persisten.',
      expectedBehavior: 'Win rate tinggi dengan drawdown jauh lebih rendah dari Bollinger/RSI tanpa filter.',
      knownLimitations: 'Estimasi Hurst jendela pendek bisa berfluktuasi saat perubahan struktur mendadak.',
      isCombinationBlueprint: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-combo-institutional-breakout-atr',
    name: '[Kombinasi] Institutional Breakout + ATR Risk Guard',
    category: 'TREND',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Breakout Donchian(20) dengan dukungan RVOL >= 1.3x, CMF > 0, serta sistem exit trailing Supertrend ATR untuk proteksi keuntungan.',
    entryRules: [
      {
        id: 'ent-iba-1',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'DONCHIAN', field: 'upper', params: { period: 20 }, shift: 1 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.3 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-iba-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 2.5 }, shift: 0 }, operator: '==', right: { kind: 'CONSTANT', value: -1 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6.5, trailingStopPct: 6, partialExitPct: 35, partialExitTriggerPct: 12 },
    defaultParams: [{ key: 'period', label: 'Breakout Period', defaultValue: 20, min: 10, max: 50, step: 5 }],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Price-Channel Breakout + Volume Flow Confirmation + ATR Dynamic Trailing Guard',
      marketHypothesis: 'Breakout harga tertinggi 20 hari dengan dukungan arus uang positif dan exit berbasis volatilitas ATR memaksimalkan tangkapan tren besar.',
      variablesUsed: ['Donchian Upper(20)', 'RVOL(20)', 'CMF(20)', 'Supertrend(10,2.5)'],
      entryLogicSummary: 'Close > Donchian Upper(20, t-1), RVOL >= 1.3x, CMF > 0.',
      exitLogicSummary: 'Supertrend berbalik -1, partial profit-taking 35% di +12%, dan trailing stop 6%.',
      positionSizingGuidance: 'ATR-adjusted sizing 1% risiko ekuitas per posisi.',
      riskManagementGuidance: 'Partial exit mengunci laba realistis tanpa kehilangan peluang lanjutan reli.',
      regimeCompatibility: 'Unggul di Bullish Trending dan Momentum Expansion.',
      expectedBehavior: 'Profil ekuitas bertingkat dengan tail-gain positif dan risiko terukur.',
      knownLimitations: 'CMF adalah proxy berbasis OHLCV dan breakout tetap rentan terhadap gap pasar global.',
      isProxyBased: true,
      isCombinationBlueprint: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-combo-regime-adaptive-hybrid',
    name: '[Kombinasi] Regime-Adaptive Hybrid (Trend OR Reversion)',
    category: 'MULTI_FACTOR',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Arsitektur multi-rezim menggunakan sub-grup OR bersarang: mengikuti tren saat ADX >= 22 ATAU melakukan mean-reversion saat ADX < 20 & RSI < 34.',
    entryRules: [
      {
        id: 'ent-rah-root',
        logic: 'OR',
        conditions: [],
        groups: [
          {
            id: 'ent-rah-trend',
            logic: 'AND',
            conditions: [
              { id: 't1', left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 22 } },
              { id: 't2', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0 } },
            ],
          },
          {
            id: 'ent-rah-rev',
            logic: 'AND',
            conditions: [
              { id: 'r1', left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 20 } },
              { id: 'r2', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 34 } },
              { id: 'r3', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 150 }, shift: 0 } },
            ],
          },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-rah-1',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0 } },
          { id: 'x2', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 74 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 6, takeProfitPct: 18, trailingStopPct: 5.5, maxHoldingDays: 45 },
    defaultParams: [
      { key: 'fastPeriod', label: 'EMA Cepat', defaultValue: 12, min: 5, max: 30, step: 1 },
      { key: 'slowPeriod', label: 'EMA Lambat', defaultValue: 26, min: 15, max: 80, step: 1 },
    ],
    scientificMeta: {
      discipline: 'MULTI_FACTOR_HYBRID',
      scientificFoundation: 'Regime-Switching Dual-Engine Strategy (Nested Boolean Logic)',
      marketHypothesis: 'Mengalihkan logika eksekusi antara mesin Trend Following saat ADX tinggi (>=22) dan mesin Mean Reversion saat ADX rendah (<20) menstabilkan kurva ekuitas lintas siklus pasar.',
      variablesUsed: ['ADX(14)', 'EMA(12/26)', 'RSI(14)', 'SMA(150)'],
      entryLogicSummary: '(ADX >= 22 AND EMA 12 cross above 26) OR (ADX < 20 AND RSI < 34 AND Close > SMA 150).',
      exitLogicSummary: 'EMA 12 cross below 26, RSI > 74, atau SL 6% / Trailing 5.5%.',
      positionSizingGuidance: 'Alokasi 10% merata antar sinyal lintas rezim.',
      riskManagementGuidance: 'Stop loss 6% membatasi kerugian saat rezim berpindah secara tiba-tiba.',
      regimeCompatibility: 'Adaptif untuk Bullish Trending maupun Sideways; proteksi SL aktif pada Bearish Trending.',
      expectedBehavior: 'Mempertahankan aktivitas produktif baik saat pasar trending maupun konsolidasi.',
      knownLimitations: 'Lebih kompleks secara parameter; membutuhkan validasi Walk-Forward OOS secara berkala.',
      isCombinationBlueprint: true,
    },
    isTemplate: true,
    version: 1,
  },

  // =========================================================================
  // IDX SMART MONEY LAB: 15 SHORT-TERM, BANDARMOLOGY PROXY & CATALYST TEMPLATES
  // =========================================================================
  {
    slug: 'tpl-idx-bandar-accum-proxy',
    name: '[IDX Bandarmology Proxy] Quiet Institutional Accumulation',
    category: 'VOLUME',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mendeteksi potensi akumulasi diam-diam berbasis OHLCV saat CMF(20) > 0.05, OBV > OBV_MA(20), dan CLV(5D) positif.',
    entryRules: [
      {
        id: 'ent-idx-bap',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.05 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'obv', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'ma', params: { period: 20 }, shift: 0 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'ma', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.1 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-bap',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 14, trailingStopPct: 4.5, maxHoldingDays: 20 },
    defaultParams: [{ key: 'period', label: 'Periode CMF', defaultValue: 20, min: 10, max: 40, step: 2 }],
    dataDependencies: { usesOhlcvProxy: true, requiredFeeds: ['OHLCV'] },
    scientificMeta: {
      discipline: 'SMART_MONEY_PROXY',
      scientificFoundation: 'Chaikin Money Flow + On-Balance Volume + Closing Location Value (OHLCV Proxy)',
      marketHypothesis: 'Akumulasi bertahap meninggalkan jejak penutupan di area atas rentang harian dengan dukungan volume.',
      variablesUsed: ['CMF(20)', 'OBV_MA(20)', 'CLV(5)'],
      entryLogicSummary: 'CMF(20) > 0.05 AND OBV > OBV_MA(20) AND CLV_MA(5) > 0.10.',
      exitLogicSummary: 'CMF(20) < -0.05 atau SL 5% / Trailing 4.5% / Max Hold 20 hari.',
      positionSizingGuidance: 'Alokasi 10% per posisi dengan batasan likuiditas ADV20.',
      riskManagementGuidance: 'Stop loss 5% menjaga disiplin bila fase akumulasi gagal menahan support.',
      regimeCompatibility: 'Baik di Sideways dan awal Bullish Trending.',
      expectedBehavior: 'Menangkap fase transisi akumulasi menuju markup pendek.',
      knownLimitations: 'Menggunakan OHLCV Proxy, bukan identitas kode broker KSEI riil.',
      isProxyBased: true,
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-volume-breakout',
    name: '[IDX Volume Anomaly] RVOL & Z-Score Breakout',
    category: 'VOLUME',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Breakout jangka pendek ketika RVOL >= 1.6x, Volume Z-Score >= 1.5, CLV > 0.25, dan harga berada di atas EMA(20).',
    entryRules: [
      {
        id: 'ent-idx-vbo',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.6 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'VOL_ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.5 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.25 } },
          { id: 'c4', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-vbo',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 12, trailingStopPct: 4, maxHoldingDays: 12 },
    defaultParams: [{ key: 'period', label: 'Periode Volume', defaultValue: 20, min: 10, max: 50, step: 5 }],
    dataDependencies: { usesOhlcvProxy: false, requiredFeeds: ['OHLCV'] },
    scientificMeta: {
      discipline: 'TREND_MOMENTUM',
      scientificFoundation: 'Abnormal Volume Participation Breakout + Closing Control Confirmation',
      marketHypothesis: 'Lonjakan RVOL dengan penutupan dekat high memicu kelanjutan momentum jangka pendek 3–10 hari.',
      variablesUsed: ['RVOL(20)', 'VOL_ZSCORE(20)', 'CLV', 'EMA(20)'],
      entryLogicSummary: 'RVOL >= 1.6x AND VOL_ZSCORE >= 1.5 AND CLV > 0.25 AND Close > EMA(20).',
      exitLogicSummary: 'Close cross below EMA(20) atau SL 4.5% / TP 12% / Max Hold 12 hari.',
      positionSizingGuidance: '10% modal per breakout.',
      riskManagementGuidance: 'Holding pendek (12 hari) mencegah modal terkunci pasca-lonjakan volume.',
      regimeCompatibility: 'Unggul di Momentum Expansion & Bullish Trending.',
      expectedBehavior: 'Frekuensi lebih selektif dengan ekspansi momentum awal.',
      knownLimitations: 'Rentan reversal cepat bila lonjakan volume dipicu rumor sesaat.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-vwap-reclaim',
    name: '[IDX Short-Term] VWAP Reclaim + Volume Surge',
    category: 'MOMENTUM',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Menangkap momentum ketika harga menembus kembali ke atas Rolling VWAP(20) (VWAP_DIST CROSS_ABOVE 0) disertai RVOL >= 1.25x.',
    entryRules: [
      {
        id: 'ent-idx-vwrec',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 }, operator: 'CROSS_ABOVE', right: { kind: 'CONSTANT', value: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.25 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-vwrec',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'CONSTANT', value: -0.5 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4, takeProfitPct: 10, trailingStopPct: 3.5, maxHoldingDays: 15 },
    defaultParams: [{ key: 'period', label: 'Periode VWAP', defaultValue: 20, min: 10, max: 40, step: 5 }],
    dataDependencies: { requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-vwap-rejection-meanrev',
    name: '[IDX Short-Term] VWAP Deep Discount Mean Reversion',
    category: 'MEAN_REVERSION',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Membeli pantulan jangka pendek ketika harga terdiskon > 4.5% di bawah VWAP(20) tetapi candle ditutup kuat (CLV > 0.25).',
    entryRules: [
      {
        id: 'ent-idx-vwmr',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -4.5 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.25 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-vwmr',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0.5 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 9, maxHoldingDays: 10 },
    defaultParams: [{ key: 'period', label: 'Periode VWAP', defaultValue: 20, min: 10, max: 30, step: 5 }],
    dataDependencies: { requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-smart-money-div-proxy',
    name: '[IDX Bandarmology Proxy] Smart Money Bullish Divergence',
    category: 'VOLUME',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mencari saham dengan struktur pemulihan RSI(14) saat A/D Line berada di atas MA(20) dan CMF positif [PROXY].',
    entryRules: [
      {
        id: 'ent-idx-smdiv',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'ADL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'ADL', field: 'ma', params: { period: 20 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.03 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 32 }, upper: { kind: 'CONSTANT', value: 52 } },
          { id: 'c4', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: 'RISING' },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-smdiv',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 70 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 14, maxHoldingDays: 22 },
    defaultParams: [{ key: 'period', label: 'Periode ADL', defaultValue: 20, min: 10, max: 40, step: 5 }],
    dataDependencies: { usesOhlcvProxy: true, requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-compression-absorption',
    name: '[IDX Bandarmology Proxy] Compression & Absorption Breakout',
    category: 'VOLATILITY',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menangkap awal ekspansi setelah kompresi volatilitas (Volatility Ratio <= 0.95) dengan CLV > 0.30 dan RVOL >= 1.2x [PROXY].',
    entryRules: [
      {
        id: 'ent-idx-comp',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VOLATILITY_RATIO', field: 'value', params: { period: 10 }, shift: 0 }, operator: '<=', right: { kind: 'CONSTANT', value: 0.95 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.3 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.2 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-comp',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 15, trailingStopPct: 4.5, maxHoldingDays: 20 },
    defaultParams: [{ key: 'period', label: 'Vol Period', defaultValue: 10, min: 5, max: 20, step: 1 }],
    dataDependencies: { usesOhlcvProxy: true, requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-volume-climax-reversal',
    name: '[IDX Volume Anomaly] Selling Climax Capitulation Bounce',
    category: 'MEAN_REVERSION',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Mengambil peluang pantulan saat terjadi volume climax (VOL_ZSCORE >= 2.1) pada RSI jenuh jual (<36) namun penutupan mulai membaik (CLV > 0.1).',
    entryRules: [
      {
        id: 'ent-idx-vcl',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VOL_ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 2.1 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 36 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.1 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-vcl',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 58 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 11, maxHoldingDays: 10 },
    defaultParams: [{ key: 'period', label: 'Z-Score Period', defaultValue: 20, min: 10, max: 40, step: 5 }],
    dataDependencies: { requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-vsa-effort-result',
    name: '[IDX Bandarmology Proxy] VSA Effort-vs-Result Accumulation',
    category: 'VOLUME',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Memanfaatkan rasio Volume Spread Analysis (VSA_RATIO >= 1.1) disertai CMF positif di atas SMA(50) [PROXY].',
    entryRules: [
      {
        id: 'ent-idx-vsa',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VSA_RATIO', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.1 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.02 } },
          { id: 'c3', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-vsa',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5.5, takeProfitPct: 16, maxHoldingDays: 25 },
    defaultParams: [{ key: 'period', label: 'VSA Period', defaultValue: 14, min: 7, max: 30, step: 1 }],
    dataDependencies: { usesOhlcvProxy: true, requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-eom-low-friction',
    name: '[IDX Short-Term] Ease of Movement Low-Friction Uptrend',
    category: 'MOMENTUM',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Menyaring saham yang naik dengan hambatan suplai kecil (EOM(14) > 0) terkonfirmasi EMA(12) > EMA(26).',
    entryRules: [
      {
        id: 'ent-idx-eom',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'EOM', field: 'value', params: { period: 14 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-eom',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'EOM', field: 'value', params: { period: 14 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.5 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5, takeProfitPct: 15, trailingStopPct: 4.5, maxHoldingDays: 25 },
    defaultParams: [{ key: 'period', label: 'EOM Period', defaultValue: 14, min: 7, max: 30, step: 1 }],
    dataDependencies: { requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-bollinger-vol-squeeze',
    name: '[IDX Short-Term] Bollinger Squeeze + Volume Z-Score Ignition',
    category: 'VOLATILITY',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Entry saat lebar pita Bollinger menyempit (< 12%) lalu muncul ledakan Volume Z-Score >= 1.4 di atas EMA(20).',
    entryRules: [
      {
        id: 'ent-idx-bbsq',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'bandwidth', params: { period: 20, stdDev: 2 }, shift: 1 }, operator: '<', right: { kind: 'CONSTANT', value: 12 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'VOL_ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.4 } },
          { id: 'c3', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-bbsq',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'middle', params: { period: 20, stdDev: 2 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 14, maxHoldingDays: 18 },
    defaultParams: [{ key: 'period', label: 'BB Period', defaultValue: 20, min: 10, max: 40, step: 5 }],
    dataDependencies: { requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-rs-sector-leader',
    name: '[IDX Short-Term] Sector Leader Relative Momentum',
    category: 'MOMENTUM',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Fokus pada pemimpin tren dengan ROC(20) > 4%, ADX >= 22, dan OBV berada di atas rata-rata OBV_MA(20).',
    entryRules: [
      {
        id: 'ent-idx-rslead',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 4 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 22 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'obv', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'ma', params: { period: 20 }, shift: 0 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-rslead',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'ROC', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -1 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 5.5, trailingStopPct: 5, maxHoldingDays: 25 },
    defaultParams: [{ key: 'period', label: 'ROC Period', defaultValue: 20, min: 10, max: 40, step: 5 }],
    dataDependencies: { usesOhlcvProxy: true, requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-quiet-pullback-ema20',
    name: '[IDX Short-Term] Quiet-Volume Pullback to EMA20',
    category: 'TREND',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Entry saat tren menengah kuat (EMA20 > SMA50) namun mengalami pullback sehat dengan volume tenang (RVOL <= 0.85) dan RSI 42–58.',
    entryRules: [
      {
        id: 'ent-idx-qpb',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<=', right: { kind: 'CONSTANT', value: 0.85 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 42 }, upper: { kind: 'CONSTANT', value: 58 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-qpb',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'PRICE', field: 'close', shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 12, maxHoldingDays: 18 },
    defaultParams: [{ key: 'period', label: 'EMA Period', defaultValue: 20, min: 10, max: 35, step: 5 }],
    dataDependencies: { requiredFeeds: ['OHLCV'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-news-catalyst-proxy',
    name: '[IDX Catalyst Setup] Event-Driven Volume Shock Proxy',
    category: 'MULTI_FACTOR',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Memodelkan respons event katalis T0..T+5 via kejutan RVOL >= 1.75x + VWAP Reclaim + CLV > 0.20 (kombina­sikan dengan konfirmasi berita di Smart Money Lab).',
    entryRules: [
      {
        id: 'ent-idx-cat',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.75 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.2 } },
          { id: 'c3', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.2 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-cat',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -1 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 11, maxHoldingDays: 5 },
    defaultParams: [{ key: 'period', label: 'RVOL Period', defaultValue: 20, min: 10, max: 30, step: 5 }],
    dataDependencies: { usesOhlcvProxy: true, requiredFeeds: ['OHLCV', 'NEWS_CATALYST_PROXY'] },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-broker-persistence-real',
    name: '[IDX Real Broker Flow] Top-3 Broker Persistence Momentum',
    category: 'MULTI_FACTOR',
    universeDefault: 'LQ45',
    timeframe: '1D',
    description: 'Membutuhkan DATA BROKER SUMMARY RIIL KSEI terimpor (Top-3 Net Buy persisten >= 3 hari). Diblokir otomatis bila data broker belum diimpor.',
    entryRules: [
      {
        id: 'ent-idx-brk-real',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.05 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.3 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-brk-real',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 4.5, takeProfitPct: 12, maxHoldingDays: 10 },
    defaultParams: [{ key: 'period', label: 'Confirm Window', defaultValue: 20, min: 5, max: 30, step: 5 }],
    dataDependencies: {
      requiresRealBrokerFlow: true,
      requiredFeeds: ['REAL_KSEI_BROKER_FLOW', 'OHLCV'],
      fallbackProxySlug: 'tpl-idx-bandar-accum-proxy',
      dependencyNote: 'Membutuhkan dataset Broker Summary KSEI riil terimpor. Jika belum ada, gunakan versi OHLCV Proxy.',
    },
    isTemplate: true,
    version: 1,
  },
  {
    slug: 'tpl-idx-l2-imbalance-haka',
    name: '[IDX Order Book L2] HAKA Imbalance Intraday Breakout',
    category: 'VOLUME',
    universeDefault: 'IDX30',
    timeframe: '1D',
    description: 'Membutuhkan DATA LEVEL-2 ORDER BOOK (OBI/OFI Bid-Ask HAKA) terimpor. Diblokir otomatis bila snapshot L2 belum tersedia.',
    entryRules: [
      {
        id: 'ent-idx-l2-real',
        logic: 'AND',
        conditions: [
          { id: 'c1', left: { kind: 'INDICATOR', indicator: 'VOL_ZSCORE', field: 'value', params: { period: 20 }, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.5 } },
          { id: 'c2', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.3 } },
        ],
      },
    ],
    exitRules: [
      {
        id: 'ext-idx-l2-real',
        logic: 'OR',
        conditions: [
          { id: 'x1', left: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.3 } },
        ],
      },
    ],
    riskRules: { stopLossPct: 3.5, takeProfitPct: 9, maxHoldingDays: 5 },
    defaultParams: [{ key: 'period', label: 'Z-Score Window', defaultValue: 20, min: 10, max: 30, step: 5 }],
    dataDependencies: {
      requiresOrderBookL2: true,
      requiredFeeds: ['REAL_ORDERBOOK_L2', 'OHLCV'],
      fallbackProxySlug: 'tpl-idx-volume-breakout',
      dependencyNote: 'Membutuhkan snapshot Order Book L2 Bid/Ask HAKA/HAKI terimpor. Gunakan Volume Breakout Proxy sebagai alternatif OHLCV.',
    },
    isTemplate: true,
    version: 1,
  },
];
