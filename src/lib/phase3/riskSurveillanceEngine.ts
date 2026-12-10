/**
 * WealthRio Phase 3 — M06: Predictive Risk Surveillance & Early Warning Engine
 * Covers 6 Risk Categories (Market, Portfolio, Company, Strategy, Model, Macro/Event),
 * interpretable statistical anomaly detection (Rolling Z-Score, Robust MAD Z-Score, EWMA Volatility, Change-Point Mean Shift),
 * configurable thresholds, and probabilistic warning indicators explicitly labeled as probabilistic.
 */

export type RiskCategory = 'MARKET' | 'PORTFOLIO' | 'COMPANY' | 'STRATEGY' | 'MODEL' | 'MACRO_EVENT';

export type SurveillanceSeverity = 'INFORMATIONAL' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export type AlertGovernanceStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'ASSIGNED'
  | 'ESCALATED'
  | 'FALSE_POSITIVE'
  | 'RESOLVED'
  | 'REOPENED';

export interface ThresholdRuleConfig {
  category: RiskCategory;
  metricCode: string;
  metricLabel: string;
  moderateThreshold: number;
  highThreshold: number;
  criticalThreshold: number;
  enabled: boolean;
  notes?: string;
}

export const DEFAULT_SURVEILLANCE_THRESHOLDS: ThresholdRuleConfig[] = [
  {
    category: 'MARKET',
    metricCode: 'MARKET_EWMA_VOL_ANNUAL_PCT',
    metricLabel: 'Lonjakan Volatilitas Pasar EWMA Tahunan (%)',
    moderateThreshold: 22,
    highThreshold: 30,
    criticalThreshold: 40,
    enabled: true,
    notes: 'Mengukur klaster volatilitas terkini pada IHSG dan konstituen likuid.',
  },
  {
    category: 'PORTFOLIO',
    metricCode: 'PORTFOLIO_CONCENTRATION_MAX_PCT',
    metricLabel: 'Konsentrasi Posisi Tunggal Portofolio (%)',
    moderateThreshold: 20,
    highThreshold: 25,
    criticalThreshold: 35,
    enabled: true,
    notes: 'Batas kewajaran Investment Policy Statement (IPS).',
  },
  {
    category: 'COMPANY',
    metricCode: 'EQUITY_PRICE_MAD_ZSCORE',
    metricLabel: 'Anomali Return Harian Robust Z-Score (MAD)',
    moderateThreshold: 2.0,
    highThreshold: 2.8,
    criticalThreshold: 3.5,
    enabled: true,
    notes: 'Tahan terhadap outlier historis dibandingkan standar deviasi biasa.',
  },
  {
    category: 'STRATEGY',
    metricCode: 'STRATEGY_DRAWDOWN_DEVIATION_PCT',
    metricLabel: 'Deviasi Drawdown Strategi Kuantitatif (%)',
    moderateThreshold: 8,
    highThreshold: 14,
    criticalThreshold: 20,
    enabled: true,
    notes: 'Memantau potensi pergeseran rezim dari ekspektasi backtest OOS.',
  },
  {
    category: 'MODEL',
    metricCode: 'MODEL_BRIER_DRIFT_SCORE',
    metricLabel: 'Drift Kalibrasi Model Prediktif (Brier Score)',
    moderateThreshold: 0.22,
    highThreshold: 0.26,
    criticalThreshold: 0.30,
    enabled: true,
    notes: 'Nilai Brier >= 0.25 menandakan degradasi akurasi probabilistik.',
  },
  {
    category: 'MACRO_EVENT',
    metricCode: 'USD_IDR_CHANGE_5D_PCT',
    metricLabel: 'Volatilitas Nilai Tukar USD/IDR 5-Hari (%)',
    moderateThreshold: 1.5,
    highThreshold: 2.5,
    criticalThreshold: 4.0,
    enabled: true,
    notes: 'Tekanan depresiasi Rupiah yang berdampak pada biaya impor & suku bunga.',
  },
];

export interface AnomalyDetectionResult {
  method: 'ROLLING_Z_SCORE' | 'ROBUST_MAD_Z_SCORE' | 'EWMA_VOLATILITY' | 'MEAN_SHIFT_CHANGE_POINT';
  featureName: string;
  latestValue: number;
  baselineValue: number;
  statisticValue: number;
  thresholdTriggered: number;
  isAnomaly: boolean;
  severity: SurveillanceSeverity;
  interpretation: string;
  limitations: string;
}

export function computeRollingZScore(series: number[], window = 20, zThreshold = 2.0): AnomalyDetectionResult | null {
  if (series.length < Math.max(8, window)) return null;
  const baselineSlice = series.slice(-window - 1, -1);
  if (baselineSlice.length < 5) return null;
  const mean = baselineSlice.reduce((s, x) => s + x, 0) / baselineSlice.length;
  const variance =
    baselineSlice.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, baselineSlice.length - 1);
  const std = Math.sqrt(variance);
  const latest = series[series.length - 1];
  const z = std > 1e-9 ? (latest - mean) / std : 0;
  const absZ = Math.abs(z);
  const severity: SurveillanceSeverity =
    absZ >= 3.5 ? 'CRITICAL' : absZ >= 2.8 ? 'HIGH' : absZ >= zThreshold ? 'MODERATE' : 'LOW';

  return {
    method: 'ROLLING_Z_SCORE',
    featureName: 'Daily Return / Observation Rolling Z-Score',
    latestValue: Number(latest.toFixed(4)),
    baselineValue: Number(mean.toFixed(4)),
    statisticValue: Number(z.toFixed(3)),
    thresholdTriggered: zThreshold,
    isAnomaly: absZ >= zThreshold,
    severity,
    interpretation:
      absZ >= zThreshold
        ? `Nilai terbaru (${latest.toFixed(3)}) menyimpang ${z.toFixed(2)}σ dari rata-rata ${baselineSlice.length} observasi terakhir.`
        : `Masih berada dalam pita normal (±${zThreshold}σ).`,
    limitations: 'Sensitif terhadap outlier ekstrem dalam window baseline serta asumsi simetri distribusi.',
  };
}

export function computeRobustMadZScore(series: number[], zThreshold = 2.5): AnomalyDetectionResult | null {
  if (series.length < 10) return null;
  const hist = [...series.slice(0, -1)].sort((a, b) => a - b);
  const latest = series[series.length - 1];
  const mid = Math.floor(hist.length / 2);
  const median = hist.length % 2 === 0 ? (hist[mid - 1] + hist[mid]) / 2 : hist[mid];
  const absDevs = hist.map((x) => Math.abs(x - median)).sort((a, b) => a - b);
  const madMid = Math.floor(absDevs.length / 2);
  const mad = absDevs.length % 2 === 0 ? (absDevs[madMid - 1] + absDevs[madMid]) / 2 : absDevs[madMid];
  const scaledMad = Math.max(1e-6, 1.4826 * mad);
  const robustZ = (latest - median) / scaledMad;
  const absZ = Math.abs(robustZ);
  const severity: SurveillanceSeverity =
    absZ >= 3.5 ? 'CRITICAL' : absZ >= 2.8 ? 'HIGH' : absZ >= zThreshold ? 'MODERATE' : 'LOW';

  return {
    method: 'ROBUST_MAD_Z_SCORE',
    featureName: 'Median Absolute Deviation (MAD) Z-Score',
    latestValue: Number(latest.toFixed(4)),
    baselineValue: Number(median.toFixed(4)),
    statisticValue: Number(robustZ.toFixed(3)),
    thresholdTriggered: zThreshold,
    isAnomaly: absZ >= zThreshold,
    severity,
    interpretation:
      absZ >= zThreshold
        ? `Deteksi Robust MAD Z = ${robustZ.toFixed(2)} melampaui ambang ${zThreshold} relatif terhadap median ${median.toFixed(4)}.`
        : `Tidak ada anomali robust MAD yang terdeteksi.`,
    limitations: 'Jika MAD mendekati nol pada saham tidak likuid (harga stagnan berhari-hari), lonjakan kecil dapat menghasilkan Z besar.',
  };
}

export function computeEwmaVolAnomaly(returns: number[], lambda = 0.94, annualThresholdPct = 28): AnomalyDetectionResult | null {
  if (returns.length < 15) return null;
  let ewmaVar = returns.slice(0, 10).reduce((s, r) => s + r * r, 0) / 10;
  for (let i = 10; i < returns.length; i++) {
    ewmaVar = lambda * ewmaVar + (1 - lambda) * returns[i] * returns[i];
  }
  const annualVolPct = Math.sqrt(Math.max(0, ewmaVar) * 252) * 100;
  const longRunVolPct =
    Math.sqrt((returns.reduce((s, r) => s + r * r, 0) / returns.length) * 252) * 100;
  const severity: SurveillanceSeverity =
    annualVolPct >= 42 ? 'CRITICAL' : annualVolPct >= annualThresholdPct ? 'HIGH' : annualVolPct >= 22 ? 'MODERATE' : 'LOW';

  return {
    method: 'EWMA_VOLATILITY',
    featureName: 'EWMA Conditional Volatility (lambda=0.94)',
    latestValue: Number(annualVolPct.toFixed(2)),
    baselineValue: Number(longRunVolPct.toFixed(2)),
    statisticValue: Number(annualVolPct.toFixed(2)),
    thresholdTriggered: annualThresholdPct,
    isAnomaly: annualVolPct >= annualThresholdPct,
    severity,
    interpretation: `Volatilitas bersyarat EWMA tahunan saat ini ${annualVolPct.toFixed(2)}% vs baseline historis ${longRunVolPct.toFixed(2)}%.`,
    limitations: 'Mengasumsikan peluruhan eksponensial simetris untuk guncangan naik dan turun.',
  };
}

export function detectMeanShiftChangePoint(series: number[], splitMin = 8): AnomalyDetectionResult | null {
  if (series.length < splitMin * 2) return null;
  const recent = series.slice(-splitMin);
  const prior = series.slice(-splitMin * 2, -splitMin);
  const meanRecent = recent.reduce((s, x) => s + x, 0) / recent.length;
  const meanPrior = prior.reduce((s, x) => s + x, 0) / prior.length;
  const pooledVar =
    (recent.reduce((s, x) => s + (x - meanRecent) ** 2, 0) +
      prior.reduce((s, x) => s + (x - meanPrior) ** 2, 0)) /
    Math.max(2, recent.length + prior.length - 2);
  const se = Math.sqrt(Math.max(1e-9, pooledVar) * (1 / recent.length + 1 / prior.length));
  const tStat = (meanRecent - meanPrior) / se;
  const absT = Math.abs(tStat);
  const severity: SurveillanceSeverity =
    absT >= 3.2 ? 'HIGH' : absT >= 2.2 ? 'MODERATE' : 'LOW';

  return {
    method: 'MEAN_SHIFT_CHANGE_POINT',
    featureName: 'Two-Window Structural Mean Shift (Welch-style)',
    latestValue: Number(meanRecent.toFixed(4)),
    baselineValue: Number(meanPrior.toFixed(4)),
    statisticValue: Number(tStat.toFixed(3)),
    thresholdTriggered: 2.2,
    isAnomaly: absT >= 2.2,
    severity,
    interpretation:
      absT >= 2.2
        ? `Pergeseran rata-rata terdeteksi (t = ${tStat.toFixed(2)}) antara jendela ${splitMin}-hari terbaru vs ${splitMin}-hari sebelumnya.`
        : `Struktur rata-rata stabil antara dua jendela waktu.`,
    limitations: 'Bukan uji kausalitas; hanya mengidentifikasi perubahan distribusi jangka pendek.',
  };
}

export interface ProbabilisticRiskOutlook {
  entitySymbol: string;
  volatilityForecastPct: number;
  drawdownProbability30dPct: number; // Explicitly probabilistic, never deterministic certainty
  liquidityStressRisk: 'LOW' | 'MODERATE' | 'HIGH';
  distressProxyWarning: string | null;
  probabilisticDisclaimer: string;
}

export function buildProbabilisticRiskOutlook(input: {
  entitySymbol: string;
  ewmaVolPct: number;
  maxHoldingWeightPct: number;
  der: number | null;
  currentRatio: number | null;
  daysToExit: number | null;
}): ProbabilisticRiskOutlook {
  const zDrawdown10 = 10 / Math.max(4, input.ewmaVolPct * Math.sqrt(30 / 252));
  // Logistic approximation of tail exceedance probability (bounded [3%, 78%])
  const rawProb = 1 / (1 + Math.exp(zDrawdown10 - 0.9));
  const drawdownProbPct = Number(Math.min(78, Math.max(3, rawProb * 100)).toFixed(1));

  const liquidityStressRisk: ProbabilisticRiskOutlook['liquidityStressRisk'] =
    input.daysToExit !== null && input.daysToExit > 4
      ? 'HIGH'
      : input.daysToExit !== null && input.daysToExit > 1.5
        ? 'MODERATE'
        : 'LOW';

  let distressProxyWarning: string | null = null;
  if (input.der !== null && input.der > 2.5 && (input.currentRatio === null || input.currentRatio < 1.1)) {
    distressProxyWarning = `Indikasi proksi leverage tinggi (DER ${input.der.toFixed(2)}x, Current Ratio ${input.currentRatio?.toFixed(2) ?? '—'}x).`;
  }

  return {
    entitySymbol: input.entitySymbol,
    volatilityForecastPct: Number(input.ewmaVolPct.toFixed(2)),
    drawdownProbability30dPct: drawdownProbPct,
    liquidityStressRisk,
    distressProxyWarning,
    probabilisticDisclaimer:
      'Estimasi probabilistik berbasis EWMA & heuristik dispersi historis — BUKAN kepastian masa depan ataupun saran perdagangan.',
  };
}

export function evaluateMetricSeverity(
  value: number,
  rule: ThresholdRuleConfig
): SurveillanceSeverity {
  if (!rule.enabled) return 'INFORMATIONAL';
  const absV = Math.abs(value);
  if (absV >= rule.criticalThreshold) return 'CRITICAL';
  if (absV >= rule.highThreshold) return 'HIGH';
  if (absV >= rule.moderateThreshold) return 'MODERATE';
  return 'LOW';
}
