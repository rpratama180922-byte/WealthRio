import type { QuantChartBar } from '../components/quant/QuantMultiPaneChart.tsx';

export interface ComputedIndicatorOutput {
  code: string;
  params: Record<string, number>;
  warmupPeriod: number;
  barsCount: number;
  series: Record<string, Array<number | null>>;
}

export function mergeBarsWithIndicators(
  bars: QuantChartBar[],
  indicators: ComputedIndicatorOutput[] = []
): QuantChartBar[] {
  if (!bars || bars.length === 0) return [];
  const merged = bars.map((b) => ({ ...b }));

  for (const ind of indicators) {
    const code = ind.code.toUpperCase();
    const s = ind.series || {};
    for (let i = 0; i < merged.length; i++) {
      const row = merged[i];
      if (code === 'SMA') row.sma20 = s.value?.[i] ?? null;
      else if (code === 'EMA') row.ema20 = s.value?.[i] ?? null;
      else if (code === 'VWAP') row.vwap = s.value?.[i] ?? null;
      else if (code === 'RSI') row.rsi = s.value?.[i] ?? null;
      else if (code === 'ATR') row.atr = s.value?.[i] ?? null;
      else if (code === 'KALMAN_PRICE') row.kalman = s.value?.[i] ?? null;
      else if (code === 'MACD') {
        row.macd = s.macd?.[i] ?? null;
        row.macdSignal = s.signal?.[i] ?? null;
        row.macdHist = s.histogram?.[i] ?? null;
      } else if (code === 'STOCHASTIC') {
        row.stochK = s.k?.[i] ?? null;
        row.stochD = s.d?.[i] ?? null;
      } else if (code === 'BOLLINGER') {
        row.bbUpper = s.upper?.[i] ?? null;
        row.bbMiddle = s.middle?.[i] ?? null;
        row.bbLower = s.lower?.[i] ?? null;
      } else if (code === 'KELTNER') {
        row.keltnerUpper = s.upper?.[i] ?? null;
        row.keltnerMiddle = s.middle?.[i] ?? null;
        row.keltnerLower = s.lower?.[i] ?? null;
      } else if (code === 'SUPERTREND') {
        row.supertrend = s.supertrend?.[i] ?? null;
      } else if (code === 'DONCHIAN') {
        row.donchianUpper = s.upper?.[i] ?? null;
        row.donchianLower = s.lower?.[i] ?? null;
      } else if (code === 'PSAR') {
        row.psar = s.psar?.[i] ?? null;
      } else if (code === 'ICHIMOKU') {
        row.ichimokuTenkan = s.tenkan?.[i] ?? null;
        row.ichimokuKijun = s.kijun?.[i] ?? null;
        row.ichimokuSenkouA = s.senkou_a?.[i] ?? null;
        row.ichimokuSenkouB = s.senkou_b?.[i] ?? null;
      }
      // Generic dynamic mapping for custom explorer overlays/subpanes (all 39 indicators)
      for (const [k, arr] of Object.entries(s)) {
        row[`ind_${code}_${k}`] = arr?.[i] ?? null;
      }
    }
  }

  return merged;
}
