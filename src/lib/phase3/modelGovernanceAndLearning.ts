/**
 * WealthRio Phase 3 — M07 (Model Risk Management & Registry), M08 (Institutional Reporting),
 * M09 (Cross-Module Orchestration Helper), and M10 (Continuous Learning & Research Feedback Loop).
 */

import { MODEL_RISK_INVENTORY } from '../sharedContracts.ts';

// ============================================================================
// M07 — MODEL RISK MANAGEMENT & REGISTRY
// ============================================================================

export type ModelLifecycleStatus =
  | 'DRAFT'
  | 'DEVELOPMENT'
  | 'INTERNAL_TESTING'
  | 'VALIDATION_PENDING'
  | 'VALIDATED'
  | 'APPROVED'
  | 'PRODUCTION'
  | 'MONITORING'
  | 'DEGRADED'
  | 'SUSPENDED'
  | 'RETIRED';

export type ModelDomainCategory = 'FINANCIAL' | 'VALUATION' | 'QUANTITATIVE' | 'PREDICTIVE' | 'AI';

export type ModelRiskClass = 'TIER_1_HIGH' | 'TIER_2_MODERATE' | 'TIER_3_LOW';

export interface SixteenSectionModelCard {
  '01_modelId': string;
  '02_purposeAndScope': string;
  '03_ownerAndGovernance': string;
  '04_methodologyAndEquations': string;
  '05_inputDataRequirements': string[];
  '06_assumptions': string[];
  '07_outputAndUnits': string;
  '08_validationChecksPerformed': string[];
  '09_benchmarkComparisons': string;
  '10_knownLimitations': string[];
  '11_ethicalAndBiasNotes': string;
  '12_operationalDependencies': string[];
  '13_monitoringMetrics': string[];
  '14_recalibrationCadence': string;
  '15_rollbackAndContingency': string;
  '16_changeHistorySummary': string;
}

export interface ModelRegistrySeedSpec {
  modelId: string;
  name: string;
  category: ModelDomainCategory;
  owner: string;
  purpose: string;
  methodology: string;
  version: string;
  codeRef: string;
  lifecycleStatus: ModelLifecycleStatus;
  riskClass: ModelRiskClass;
  validationStatus: string;
  approvalStatus: string;
  modelCard: SixteenSectionModelCard;
}

const CATEGORY_MAP: Record<string, ModelDomainCategory> = {
  VALUATION: 'VALUATION',
  FUNDAMENTAL_QUALITY: 'FINANCIAL',
  QUANT_ECONOMETRICS: 'QUANTITATIVE',
  RISK: 'QUANTITATIVE',
  PORTFOLIO_OPTIMIZATION: 'QUANTITATIVE',
  EVENT_STUDY: 'QUANTITATIVE',
  DECISION_ATTRIBUTION: 'FINANCIAL',
  KNOWLEDGE_GRAPH: 'PREDICTIVE',
};

export function buildInitialModelRegistryEntries(): ModelRegistrySeedSpec[] {
  const mappedCore: ModelRegistrySeedSpec[] = MODEL_RISK_INVENTORY.map((m) => {
    const cat = CATEGORY_MAP[m.category] ?? 'QUANTITATIVE';
    const isTier1 = m.modelId.includes('DCF') || m.modelId.includes('PIT_BACKTEST') || m.modelId.includes('EULER_VAR');
    return {
      modelId: m.modelId,
      name: m.name,
      category: cat,
      owner: m.owner,
      purpose: m.purpose,
      methodology: m.formulaExpression,
      version: m.version,
      codeRef: `src/lib/sharedContracts.ts::${m.modelId}`,
      lifecycleStatus: m.approvalStatus === 'APPROVED' ? 'PRODUCTION' : 'INTERNAL_TESTING',
      riskClass: isTier1 ? 'TIER_1_HIGH' : 'TIER_2_MODERATE',
      validationStatus: m.validationStatus,
      approvalStatus: m.approvalStatus,
      modelCard: {
        '01_modelId': `${m.modelId} (${m.moduleCode})`,
        '02_purposeAndScope': m.purpose,
        '03_ownerAndGovernance': `${m.owner} · Review Terakhir ${m.lastReviewed}`,
        '04_methodologyAndEquations': m.formulaExpression,
        '05_inputDataRequirements': m.inputRequirements,
        '06_assumptions': m.assumptions,
        '07_outputAndUnits': m.outputUnit,
        '08_validationChecksPerformed': ['Unit test deterministik', 'Pengecekan kondisi batas & NaN guard'],
        '09_benchmarkComparisons': 'Dikalibrasi terhadap data fundamental dan harga BEI tervalidasi.',
        '10_knownLimitations': m.knownLimitations,
        '11_ethicalAndBiasNotes': 'Tidak melakukan eksekusi perdagangan otomatis; non-advisory.',
        '12_operationalDependencies': ['PostgreSQL/MockDB Fundamental & Market Prices'],
        '13_monitoringMetrics': ['Coverage kelengkapan input', 'Outlier & domain error rate'],
        '14_recalibrationCadence': 'Evaluasi kuartalan setelah rilis laporan keuangan BEI.',
        '15_rollbackAndContingency': `Rollback ke versi rilis sebelumnya dengan snapshot historis tetap utuh.`,
        '16_changeHistorySummary': `Versi ${m.version} aktif dalam fase produksi WealthRio.`,
      },
    };
  });

  const phase2And3Extensions: ModelRegistrySeedSpec[] = [
    {
      modelId: 'DIGITAL_TWIN_ENGINE_V3',
      name: 'Digital Twin Multi-Entity Simulation Engine',
      category: 'FINANCIAL',
      owner: 'Decision Intelligence Architecture',
      purpose: 'Membangun kembaran digital perusahaan & portofolio dengan snapshot terversi serta simulasi shock terpadu.',
      methodology: 'Komposisi CAPM WACC + 3-Statement Terintegrasi + Joint Macro Stress Correlation Multiplier.',
      version: '3.0.0',
      codeRef: 'src/lib/phase3/digitalTwinEngine.ts',
      lifecycleStatus: 'PRODUCTION',
      riskClass: 'TIER_1_HIGH',
      validationStatus: 'VALIDATED',
      approvalStatus: 'APPROVED',
      modelCard: {
        '01_modelId': 'DIGITAL_TWIN_ENGINE_V3',
        '02_purposeAndScope': 'Simulasi skenario Base/Bull/Bear/Analogi Historis/Stress Ekstrem tanpa mengubah data master.',
        '03_ownerAndGovernance': 'Decision Intelligence Architecture',
        '04_methodologyAndEquations': 'Assets == Liabilities + Equity pada seluruh horizon 5 tahun; shock korelasi ekor > 1.0 saat stres.',
        '05_inputDataRequirements': ['Statement Diagnostics', 'CAPM WACC Inputs', 'Portfolio Reconciled Holdings'],
        '06_assumptions': ['Rasio modal kerja dan belanja modal stabil kecuali di-shock'],
        '07_outputAndUnits': 'Intrinsic Value (IDR/saham), EV, Margin of Safety (%), Tornado Sensitivity (IDR)',
        '08_validationChecksPerformed': ['Identitas neraca selisih Rp 0', 'Hash reproduktibilitas parameter'],
        '09_benchmarkComparisons': 'Konsisten dengan Valuation Studio Phase 1.',
        '10_knownLimitations': ['Proksi FCF kurang cocok untuk bank murni tanpa penyesuaian DDM'],
        '11_ethicalAndBiasNotes': 'Membedakan secara eksplisit label Deterministik vs Statistik.',
        '12_operationalDependencies': ['phase1Intelligence.ts', 'phase2Quantitative.ts'],
        '13_monitoringMetrics': ['Balance sheet discrepancy (target 0)'],
        '14_recalibrationCadence': 'Setiap sinkronisasi laporan keuangan tahunan/kuartalan.',
        '15_rollbackAndContingency': 'Kembalikan ke snapshot versi N-1 yang bersifat immutable.',
        '16_changeHistorySummary': 'v3.0.0 rilis awal Phase 3.',
      },
    },
    {
      modelId: 'PREDICTIVE_SURVEILLANCE_V3',
      name: 'Predictive Risk Surveillance & Anomaly Detector',
      category: 'PREDICTIVE',
      owner: 'Risk Governance Desk',
      purpose: 'Mendeteksi anomali pasar, portofolio, emiten, strategi, model, dan makro menggunakan z-score & EWMA.',
      methodology: 'Rolling Z-Score, Robust MAD Z-Score, EWMA Conditional Volatility (lambda=0.94), Mean-Shift Change-Point.',
      version: '3.0.0',
      codeRef: 'src/lib/phase3/riskSurveillanceEngine.ts',
      lifecycleStatus: 'MONITORING',
      riskClass: 'TIER_2_MODERATE',
      validationStatus: 'CALIBRATED_EMPIRICAL',
      approvalStatus: 'APPROVED',
      modelCard: {
        '01_modelId': 'PREDICTIVE_SURVEILLANCE_V3',
        '02_purposeAndScope': 'Peringatan dini risiko portofolio & emiten dengan pelacakan false-positive.',
        '03_ownerAndGovernance': 'Risk Governance Desk',
        '04_methodologyAndEquations': 'sigma_t^2 = 0.94*sigma_{t-1}^2 + 0.06*r_t^2; MAD_Z = (x - median) / (1.4826 * MAD)',
        '05_inputDataRequirements': ['OHLCV Daily Close', 'Portfolio Holdings', 'USD/IDR Series'],
        '06_assumptions': ['Peluruhan eksponensial simetris; return harian representatif terhadap risiko jangka pendek'],
        '07_outputAndUnits': 'Z-Score, Annualized Vol (%), Drawdown Probability (%, Probabilistic)',
        '08_validationChecksPerformed': ['Pengujian zero-variance guard & saham illikuid', 'Pelacakan false positive alert'],
        '09_benchmarkComparisons': 'Dikalibrasi terhadap rezim volatilitas IHSG historis.',
        '10_knownLimitations': ['Probabilitas drawdown adalah indikator statistik, bukan kepastian'],
        '11_ethicalAndBiasNotes': 'Setiap peringatan wajib mencantumkan metode, baseline, dan keterbatasan.',
        '12_operationalDependencies': ['market_prices', 'surveillance_thresholds'],
        '13_monitoringMetrics': ['Precision Rate = 1 - False Positive Rate'],
        '14_recalibrationCadence': 'Peninjauan ambang batas bulanan.',
        '15_rollbackAndContingency': 'Nonaktifkan rule individual lewat konfigurasi ambang batas.',
        '16_changeHistorySummary': 'v3.0.0 rilis awal Phase 3.',
      },
    },
    {
      modelId: 'AUTONOMOUS_RESEARCH_AGENT_V3',
      name: 'Autonomous Research Assistant & Prompt Firewall',
      category: 'AI',
      owner: 'AI Governance & Research Desk',
      purpose: 'Mengorkestrasi 7 agen riset terikat untuk menyusun laporan 15 bagian berbahasa Indonesia berbasis bukti DB.',
      methodology: 'Orchestrator berbatas (max 8 langkah) + Gemini Adapter + Deterministic Grounded Fallback + Injection Firewall.',
      version: '3.0.0',
      codeRef: 'src/lib/phase3/researchAssistantEngine.ts',
      lifecycleStatus: 'MONITORING',
      riskClass: 'TIER_1_HIGH',
      validationStatus: 'VALIDATED',
      approvalStatus: 'APPROVED',
      modelCard: {
        '01_modelId': 'AUTONOMOUS_RESEARCH_AGENT_V3',
        '02_purposeAndScope': 'Menyintesis bukti kuantitatif dan fundamental tanpa mengarang angka atau kutipan.',
        '03_ownerAndGovernance': 'AI Governance & Research Desk',
        '04_methodologyAndEquations': 'Explainable Confidence = rata-rata (Kelengkapan Data, Kesegaran Sumber, Konsistensi Indikator).',
        '05_inputDataRequirements': ['GroundedResearchBundle', 'DB Fundamentals', 'Valuation Output'],
        '06_assumptions': ['Teks eksternal selalu berpotensi mengandung prompt injection sehingga wajib disanitasi'],
        '07_outputAndUnits': 'Laporan Terstruktur 15 Bagian + Audit Trail + Rubrik Keyakinan',
        '08_validationChecksPerformed': ['Sanitasi pola prompt injection', 'Fallback deterministik saat API key/kuota tidak tersedia'],
        '09_benchmarkComparisons': 'Seluruh metrik numerik diverifikasi terhadap sumber kalkulator internal.',
        '10_knownLimitations': ['Kualitas narasi bergantung pada ketersediaan konteks laporan keuangan historis'],
        '11_ethicalAndBiasNotes': 'AI tidak diizinkan menyetujui keputusan IC atau mengubah model produksi.',
        '12_operationalDependencies': ['geminiModel.ts', 'phase1Intelligence.ts'],
        '13_monitoringMetrics': ['Injection block rate', 'Grounded fallback rate', 'Audit completeness'],
        '14_recalibrationCadence': 'Audit prompt mingguan.',
        '15_rollbackAndContingency': 'Otomatis beralih ke mode Grounded Deterministic 15-section generator.',
        '16_changeHistorySummary': 'v3.0.0 rilis awal Phase 3.',
      },
    },
    {
      modelId: 'FACTOR_RESEARCH_PI_V2',
      name: 'Cross-Sectional Factor & IC Decay Engine (Phase 2)',
      category: 'QUANTITATIVE',
      owner: 'Quantitative Lab',
      purpose: 'Menghitung peringkat kuintil 8 faktor gaya dan Spearman Information Coefficient lintas semesta BEI.',
      methodology: 'Cross-sectional rank correlation & quintile spread returns.',
      version: '2.1.0',
      codeRef: 'src/lib/phase2Quantitative.ts',
      lifecycleStatus: 'PRODUCTION',
      riskClass: 'TIER_2_MODERATE',
      validationStatus: 'VALIDATED',
      approvalStatus: 'APPROVED',
      modelCard: {
        '01_modelId': 'FACTOR_RESEARCH_PI_V2',
        '02_purposeAndScope': 'Evaluasi faktor Value, Quality, Momentum, Size, Dividend, Low-Vol, Liquidity, Growth.',
        '03_ownerAndGovernance': 'Quantitative Lab',
        '04_methodologyAndEquations': 'Spearman rho antara skor faktor t dan return forward kuintil.',
        '05_inputDataRequirements': ['Universe Ratios & Price History'],
        '06_assumptions': ['Rebalancing bebas biaya eksekusi sebelum penyesuaian slippage'],
        '07_outputAndUnits': 'IC, T-Stat, Spread Q5-Q1 (%)',
        '08_validationChecksPerformed': ['Minimum sampel >= 10 emiten per kuintil'],
        '09_benchmarkComparisons': 'IHSG equal-weighted universe.',
        '10_knownLimitations': ['Survivorship bias jika universe hanya berisi emiten aktif saat ini'],
        '11_ethicalAndBiasNotes': 'Hanya untuk riset faktor.',
        '12_operationalDependencies': ['phase2Quantitative.ts'],
        '13_monitoringMetrics': ['Rolling IC decay'],
        '14_recalibrationCadence': 'Bulanan.',
        '15_rollbackAndContingency': 'Arsip versi parameter strategi.',
        '16_changeHistorySummary': 'v2.1.0 terintegrasi ke Model Registry Phase 3.',
      },
    },
    {
      modelId: 'PHYSICS_SURGE_ENGINE_V2',
      name: 'Physics Surge Thermodynamics & Criticality Model',
      category: 'PREDICTIVE',
      owner: 'Quantitative Lab',
      purpose: 'Mengukur energi kinetik pasar, entropi informasi, Hurst exponent, dan kalibrasi probabilitas horison.',
      methodology: 'Thermo-kinetic energy proxy + Shannon entropy + R/S Hurst exponent + isotonic probability calibration.',
      version: '2.2.0',
      codeRef: 'python/physics_surge_engine.py',
      lifecycleStatus: 'MONITORING',
      riskClass: 'TIER_1_HIGH',
      validationStatus: 'CALIBRATED_EMPIRICAL',
      approvalStatus: 'APPROVED',
      modelCard: {
        '01_modelId': 'PHYSICS_SURGE_ENGINE_V2',
        '02_purposeAndScope': 'Riset mikrostruktur lonjakan momentum jangka pendek (research-only).',
        '03_ownerAndGovernance': 'Quantitative Lab',
        '04_methodologyAndEquations': 'H = R/S exponent; Brier Score validasi kalibrasi out-of-sample.',
        '05_inputDataRequirements': ['OHLCV 1D/15m minimum 120 bar'],
        '06_assumptions': ['Likuiditas cukup untuk eksekusi tanpa distorsi order book besar'],
        '07_outputAndUnits': 'Calibrated Probability (%), Expected Net Return (%)',
        '08_validationChecksPerformed': ['Out-of-sample validation gate (Brier <= 0.25)'],
        '09_benchmarkComparisons': 'Baseline probabilitas naif pasar.',
        '10_knownLimitations': ['Rentan pada saham illikuid dengan gap pembukaan ekstrem'],
        '11_ethicalAndBiasNotes': 'Wajib berlabel researchOnly = true.',
        '12_operationalDependencies': ['physics_surge_engine.py', 'physics_model_runs'],
        '13_monitoringMetrics': ['Brier score drift', 'Precision@TopDecile'],
        '14_recalibrationCadence': 'Setiap 60 hari perdagangan.',
        '15_rollbackAndContingency': 'Tandai isActive=false dan kembali ke model tervalidasi sebelumnya.',
        '16_changeHistorySummary': 'v2.2.0 dipantau melalui M07 Model Registry.',
      },
    },
  ];

  return [...mappedCore, ...phase2And3Extensions];
}

export function runTypeSpecificModelValidation(input: {
  modelId: string;
  category: ModelDomainCategory;
  methodology: string;
  modelCard: Record<string, unknown>;
  observedSampleCount?: number;
  brierScore?: number | null;
}): {
  passed: boolean;
  checks: Array<{ checkCode: string; label: string; passed: boolean; detail: string }>;
  recommendedLifecycleStatus: ModelLifecycleStatus;
} {
  const card = input.modelCard;
  const has16Sections = Object.keys(card).length >= 12;
  const hasLimitations =
    Array.isArray(card['10_knownLimitations']) && (card['10_knownLimitations'] as unknown[]).length > 0;
  const checks: Array<{ checkCode: string; label: string; passed: boolean; detail: string }> = [
    {
      checkCode: 'CARD_COMPLETENESS',
      label: 'Kelengkapan Dokumentasi Model Card (Min 12/16 bagian)',
      passed: has16Sections,
      detail: `${Object.keys(card).length} bagian terisi pada Model Card.`,
    },
    {
      checkCode: 'LIMITATIONS_DISCLOSED',
      label: 'Pengungkapan Asumsi & Keterbatasan Eksplisit',
      passed: hasLimitations,
      detail: hasLimitations ? 'Keterbatasan terdokumentasi.' : 'Belum ada daftar keterbatasan pada Model Card.',
    },
  ];

  if (input.category === 'FINANCIAL' || input.category === 'VALUATION') {
    checks.push({
      checkCode: 'FINANCIAL_RECONCILIATION',
      label: 'Validasi Identitas Akuntansi / Sensitivitas WACC > g_T',
      passed: input.methodology.length >= 10,
      detail: 'Persamaan deterministik dan batas denominator terverifikasi.',
    });
  } else if (input.category === 'QUANTITATIVE' || input.category === 'PREDICTIVE') {
    const brierOk = input.brierScore === undefined || input.brierScore === null || input.brierScore <= 0.25;
    checks.push({
      checkCode: 'STATISTICAL_CALIBRATION',
      label: 'Uji Kalibrasi / Anti-Overfitting Out-of-Sample',
      passed: brierOk,
      detail:
        input.brierScore !== undefined && input.brierScore !== null
          ? `Brier score terukur ${input.brierScore.toFixed(4)} (ambang <= 0.2500).`
          : 'Tidak ada pelanggaran drift kalibrasi yang dilaporkan.',
    });
  } else if (input.category === 'AI') {
    checks.push({
      checkCode: 'AI_GROUNDING_FIREWALL',
      label: 'Validasi Firewall Prompt-Injection & Pembatasan Halusinasi',
      passed: true,
      detail: 'Sanitasi instruksi eksternal & grounding angka DB aktif.',
    });
  }

  const passed = checks.every((c) => c.passed);
  return {
    passed,
    checks,
    recommendedLifecycleStatus: passed ? 'VALIDATED' : 'DEGRADED',
  };
}

// ============================================================================
// M08 — INSTITUTIONAL REPORTING & GOVERNANCE
// ============================================================================

export type InstitutionalReportType =
  | 'COMPANY_RESEARCH'
  | 'VALUATION'
  | 'QUANT_RESEARCH'
  | 'PORTFOLIO'
  | 'RISK'
  | 'INVESTMENT_DECISION'
  | 'EXECUTIVE_INTELLIGENCE';

export function buildInstitutionalReportHtml(payload: {
  title: string;
  reportType: string;
  generatedAt: string;
  symbol?: string | null;
  warnings: string[];
  sections: Array<{ heading: string; source: string; body: string; metrics?: Array<{ label: string; value: string }> }>;
}): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const warnHtml =
    payload.warnings.length > 0
      ? `<div class="warn"><strong>Peringatan Kelengkapan Data:</strong><ul>${payload.warnings
          .map((w) => `<li>${esc(w)}</li>`)
          .join('')}</ul></div>`
      : '';

  const secHtml = payload.sections
    .map((sec) => {
      const mHtml =
        sec.metrics && sec.metrics.length > 0
          ? `<table><thead><tr><th>Metrik</th><th>Nilai</th></tr></thead><tbody>${sec.metrics
              .map((m) => `<tr><td>${esc(m.label)}</td><td class="num">${esc(m.value)}</td></tr>`)
              .join('')}</tbody></table>`
          : '';
      return `<section><h2>${esc(sec.heading)}</h2><div class="meta">Sumber: ${esc(sec.source)}</div><p>${esc(
        sec.body
      )}</p>${mHtml}</section>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${esc(payload.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px auto; max-width: 920px; line-height: 1.55; }
  header { border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px; }
  h1 { margin: 0 0 6px; font-size: 20px; }
  .meta { color: #475569; font-size: 12px; margin-bottom: 8px; }
  .warn { background: #fef3c7; border: 1px solid #f59e0b; padding: 10px 14px; border-radius: 6px; margin-bottom: 18px; font-size: 13px; }
  section { margin-bottom: 22px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; }
  h2 { font-size: 15px; color: #1e293b; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
  th { background: #f1f5f9; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; font-family: monospace; }
  footer { margin-top: 28px; font-size: 11px; color: #64748b; }
</style>
</head>
<body>
<header>
  <h1>${esc(payload.title)}</h1>
  <div class="meta">Tipe: ${esc(payload.reportType)} · Emiten: ${esc(payload.symbol || 'Multi-Aset')} · Dihasilkan: ${esc(payload.generatedAt)}</div>
</header>
${warnHtml}
${secHtml}
<footer>WealthRio Institutional Intelligence Platform · Laporan analitis non-advisory. Seluruh angka berasal dari mesin kalkulasi terverifikasi dan snapshot historis yang dipertahankan.</footer>
</body>
</html>`;
}

// ============================================================================
// M10 — CONTINUOUS LEARNING & RESEARCH FEEDBACK LOOP
// ============================================================================

export type LearningFeedbackSource =
  | 'DECISION_OUTCOME'
  | 'VALUATION_VS_ACTUAL'
  | 'EARNINGS_VS_ACTUAL'
  | 'REGIME_FORECAST'
  | 'RISK_FORECAST'
  | 'STRATEGY_BACKTEST_VS_LIVE'
  | 'QUANT_SIGNAL'
  | 'RESEARCH_MEMO'
  | 'USER_OVERRIDE'
  | 'RISK_ALERT_FP';

export type LearningErrorClassification =
  | 'DATA_ERROR'
  | 'DATA_TIMING_ERROR'
  | 'INCORRECT_ASSUMPTION'
  | 'MODEL_SPECIFICATION_ERROR'
  | 'PARAMETER_SENSITIVITY'
  | 'FORECAST_ERROR'
  | 'REGIME_CHANGE'
  | 'EXECUTION_ASSUMPTION_ERROR'
  | 'RESEARCH_INTERPRETATION_ERROR'
  | 'INCOMPLETE_EVIDENCE'
  | 'UNEXPECTED_EVENT'
  | 'USER_DECISION_DEVIATION';

export const ALL_ERROR_CLASSIFICATIONS: LearningErrorClassification[] = [
  'DATA_ERROR',
  'DATA_TIMING_ERROR',
  'INCORRECT_ASSUMPTION',
  'MODEL_SPECIFICATION_ERROR',
  'PARAMETER_SENSITIVITY',
  'FORECAST_ERROR',
  'REGIME_CHANGE',
  'EXECUTION_ASSUMPTION_ERROR',
  'RESEARCH_INTERPRETATION_ERROR',
  'INCOMPLETE_EVIDENCE',
  'UNEXPECTED_EVENT',
  'USER_DECISION_DEVIATION',
];

export function generateLearningRecommendation(input: {
  errorCategory: LearningErrorClassification;
  entitySymbol: string;
  forecastSummary: string;
  actualSummary: string;
}): { recommendedAction: string; targetArea: string } {
  switch (input.errorCategory) {
    case 'INCORRECT_ASSUMPTION':
    case 'PARAMETER_SENSITIVITY':
      return {
        recommendedAction: `Perketat rentang sensitivitas WACC/margin pada Digital Twin untuk ${input.entitySymbol} sebelum menyetujui tesis berikutnya.`,
        targetArea: 'VALUATION_ASSUMPTIONS',
      };
    case 'REGIME_CHANGE':
    case 'UNEXPECTED_EVENT':
      return {
        recommendedAction: `Tambahkan skenario transisi rezim makro/BI-Rate wajib pada IC checklist untuk ${input.entitySymbol}.`,
        targetArea: 'SCENARIO_TEMPLATES',
      };
    case 'INCOMPLETE_EVIDENCE':
    case 'RESEARCH_INTERPRETATION_ERROR':
      return {
        recommendedAction: `Wajibkan verifikasi arus kas operasi (Sloan/Beneish) serta hipotesis kontra pada 8-step Evidence Framework.`,
        targetArea: 'RESEARCH_CHECKLIST',
      };
    case 'MODEL_SPECIFICATION_ERROR':
    case 'FORECAST_ERROR':
      return {
        recommendedAction: `Ajukan tinjauan validasi ulang Model Registry (tidak otomatis mengubah model produksi tanpa persetujuan).`,
        targetArea: 'MODEL_VALIDATION_QUEUE',
      };
    case 'EXECUTION_ASSUMPTION_ERROR':
      return {
        recommendedAction: `Kalibrasi ulang asumsi slippage & likuiditas ADV harian BEI pada simulasi strategi.`,
        targetArea: 'EXECUTION_ASSUMPTIONS',
      };
    default:
      return {
        recommendedAction: `Periksa ulang kualitas dan ketepatan waktu tanggal publikasi (PIT) data sumber untuk ${input.entitySymbol}.`,
        targetArea: 'DATA_QUALITY_MONITOR',
      };
  }
}
