import type { StockSummary } from '../../context/TerminalContext.tsx';
import { computeFundamentalScoresForStock } from '../quantModels.ts';
import {
  evaluateCompanyMoatAndFiveForces,
  computeStatementDiagnostics,
  type StatementSnapshotInput,
  type RatioSnapshotInput,
} from '../phase1Intelligence.ts';
import {
  computeEarningsQualityAndWorkingCapital,
  type StatementPeriodSnapshot,
} from '../sharedContracts.ts';
import {
  DEFAULT_FUNDAMENTAL_WEIGHTS,
  type BusinessModelProfileOutput,
  type FundamentalDimensionDetail,
  type FundamentalDimensionWeight,
  type SegmentLineInput,
  type SegmentSummaryMetrics,
  type TransparentFundamentalScoreResult,
} from './types.ts';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeWeights(w?: Partial<FundamentalDimensionWeight>): FundamentalDimensionWeight {
  const merged: FundamentalDimensionWeight = {
    profitability: w?.profitability ?? DEFAULT_FUNDAMENTAL_WEIGHTS.profitability,
    growth: w?.growth ?? DEFAULT_FUNDAMENTAL_WEIGHTS.growth,
    balanceSheet: w?.balanceSheet ?? DEFAULT_FUNDAMENTAL_WEIGHTS.balanceSheet,
    cashFlow: w?.cashFlow ?? DEFAULT_FUNDAMENTAL_WEIGHTS.cashFlow,
    earningsQuality: w?.earningsQuality ?? DEFAULT_FUNDAMENTAL_WEIGHTS.earningsQuality,
    capitalEfficiency: w?.capitalEfficiency ?? DEFAULT_FUNDAMENTAL_WEIGHTS.capitalEfficiency,
    competitiveStrength: w?.competitiveStrength ?? DEFAULT_FUNDAMENTAL_WEIGHTS.competitiveStrength,
    governance: w?.governance ?? DEFAULT_FUNDAMENTAL_WEIGHTS.governance,
  };
  const sum = Object.values(merged).reduce((a, b) => a + Math.max(0, b), 0);
  if (sum <= 0) return { ...DEFAULT_FUNDAMENTAL_WEIGHTS };
  return {
    profitability: Number(((Math.max(0, merged.profitability) / sum) * 100).toFixed(2)),
    growth: Number(((Math.max(0, merged.growth) / sum) * 100).toFixed(2)),
    balanceSheet: Number(((Math.max(0, merged.balanceSheet) / sum) * 100).toFixed(2)),
    cashFlow: Number(((Math.max(0, merged.cashFlow) / sum) * 100).toFixed(2)),
    earningsQuality: Number(((Math.max(0, merged.earningsQuality) / sum) * 100).toFixed(2)),
    capitalEfficiency: Number(((Math.max(0, merged.capitalEfficiency) / sum) * 100).toFixed(2)),
    competitiveStrength: Number(((Math.max(0, merged.competitiveStrength) / sum) * 100).toFixed(2)),
    governance: Number(((Math.max(0, merged.governance) / sum) * 100).toFixed(2)),
  };
}

/**
 * 8-Dimension Transparent Fundamental Quality Scorecard.
 * Reuses Piotroski F, Altman Z (quantModels.ts), Moat 5-Forces (phase1Intelligence.ts),
 * and Beneish/Sloan/DuPont/CCC (sharedContracts.ts).
 */
export function computeTransparentFundamentalScorecard(input: {
  stock: StockSummary;
  ratiosHistory: RatioSnapshotInput[];
  statements: StatementSnapshotInput[];
  shareholders: Array<{ holderName: string; holderType: string; ownershipPct: number }>;
  auditor?: string | null;
  businessDescription?: string | null;
  marketCapIdr: number | null;
  customWeights?: Partial<FundamentalDimensionWeight>;
}): TransparentFundamentalScoreResult {
  const weights = normalizeWeights(input.customWeights);
  const warnings: string[] = [];
  const latestRatio =
    input.ratiosHistory.length > 0 ? input.ratiosHistory[input.ratiosHistory.length - 1] : null;
  const isFinancial = input.stock.sectorName.toLowerCase().includes('keuangan') ||
    input.stock.sectorName.toLowerCase().includes('bank');

  // Reuse existing Piotroski F & Altman Z engine
  const quantBase = computeFundamentalScoresForStock(input.stock);

  // Reuse existing Statement Diagnostics + Moat engine
  const moat = evaluateCompanyMoatAndFiveForces({
    symbol: input.stock.symbol,
    companyName: input.stock.name,
    sectorName: input.stock.sectorName,
    marketCapIdr: input.marketCapIdr,
    businessDescription: input.businessDescription ?? null,
    ratiosHistory: input.ratiosHistory,
  });

  // Reuse existing Earnings Quality engine
  const eqByYr = new Map<number, StatementPeriodSnapshot>();
  for (const st of input.statements) {
    const existing = eqByYr.get(st.fiscalYear) ?? {
      fiscalYear: st.fiscalYear,
      publicationDate: st.publicationDate ?? `${st.fiscalYear}-12-31`,
      items: {},
    };
    for (const it of st.items) {
      existing.items[it.lineCode] = it.amount;
    }
    eqByYr.set(st.fiscalYear, existing);
  }
  const eq = computeEarningsQualityAndWorkingCapital({
    symbol: input.stock.symbol,
    sectorName: input.stock.sectorName,
    periods: Array.from(eqByYr.values()),
    sourceProvider: input.statements[0]?.sourceProvider ?? 'POSTGRES_FUNDAMENTALS',
  });

  const diag = computeStatementDiagnostics({
    symbol: input.stock.symbol,
    sectorName: input.stock.sectorName,
    statements: input.statements,
  });

  if (input.statements.length === 0) {
    warnings.push('Laporan keuangan historis terperinci belum tersedia; beberapa metrik jatuh ke rasio ringkasan atau ditandai MISSING.');
  }

  // 1. Profitability
  const profInputs: Array<{ metric: string; value: string; source: string }> = [];
  const profMissing: string[] = [];
  const roe = latestRatio?.roePct ?? input.stock.ratios?.roePct ?? null;
  const npm = latestRatio?.netMarginPct ?? input.stock.ratios?.netMarginPct ?? null;
  const opm = latestRatio?.operatingMarginPct ?? input.stock.ratios?.operatingMarginPct ?? null;
  if (roe !== null) profInputs.push({ metric: 'ROE', value: `${roe.toFixed(2)}%`, source: 'financial_ratios' });
  else profMissing.push('ROE (%)');
  if (npm !== null) profInputs.push({ metric: 'Net Margin', value: `${npm.toFixed(2)}%`, source: 'financial_ratios' });
  else profMissing.push('Net Margin (%)');
  if (opm !== null) profInputs.push({ metric: 'Operating Margin', value: `${opm.toFixed(2)}%`, source: 'financial_ratios' });
  else if (!isFinancial) profMissing.push('Operating Margin (%)');

  let profRaw: number | null = null;
  if (roe !== null || npm !== null) {
    const roePart = roe !== null ? clamp((roe / 22) * 100, 5, 100) : 50;
    const npmPart = npm !== null ? clamp((npm / (isFinancial ? 30 : 20)) * 100, 5, 100) : 50;
    const opmPart = opm !== null ? clamp((opm / 25) * 100, 5, 100) : npmPart;
    profRaw = Number((roePart * 0.45 + npmPart * 0.35 + opmPart * 0.2).toFixed(1));
  }

  // 2. Growth
  const growthInputs: Array<{ metric: string; value: string; source: string }> = [];
  const growthMissing: string[] = [];
  const revG = latestRatio?.revenueGrowthPct ?? input.stock.ratios?.revenueGrowthPct ?? null;
  const niG = latestRatio?.netIncomeGrowthPct ?? input.stock.ratios?.netIncomeGrowthPct ?? null;
  if (revG !== null) growthInputs.push({ metric: 'Revenue Growth YoY', value: `${revG.toFixed(2)}%`, source: 'financial_ratios' });
  else growthMissing.push('Revenue Growth YoY (%)');
  if (niG !== null) growthInputs.push({ metric: 'Net Income Growth YoY', value: `${niG.toFixed(2)}%`, source: 'financial_ratios' });
  else growthMissing.push('Net Income Growth YoY (%)');

  let growthRaw: number | null = null;
  if (revG !== null || niG !== null) {
    const rg = revG !== null ? clamp(50 + revG * 2.4, 5, 100) : 50;
    const ng = niG !== null ? clamp(50 + niG * 2.0, 5, 100) : 50;
    growthRaw = Number(((rg + ng) / 2).toFixed(1));
  }

  // 3. Balance Sheet Strength
  const bsInputs: Array<{ metric: string; value: string; source: string }> = [];
  const bsMissing: string[] = [];
  const der = latestRatio?.der ?? input.stock.ratios?.der ?? null;
  const cr = latestRatio?.currentRatio ?? input.stock.ratios?.currentRatio ?? null;
  if (der !== null) bsInputs.push({ metric: 'DER', value: `${der.toFixed(2)}x`, source: 'financial_ratios' });
  else bsMissing.push('Debt-to-Equity (DER)');
  if (!isFinancial) {
    if (cr !== null) bsInputs.push({ metric: 'Current Ratio', value: `${cr.toFixed(2)}x`, source: 'financial_ratios' });
    else bsMissing.push('Current Ratio');
  } else {
    bsInputs.push({ metric: 'Regime Leverage Bank', value: 'DPK-Funded (Pengecualian CR/Altman)', source: 'sector_rule' });
  }
  if (quantBase.altmanZScore !== null) {
    bsInputs.push({ metric: 'Altman Z-Score', value: `${quantBase.altmanZScore.toFixed(2)} (${quantBase.altmanZone})`, source: 'quantModels' });
  }

  let bsRaw: number | null = null;
  if (der !== null) {
    const derScore = isFinancial
      ? clamp(100 - Math.max(0, der - 6) * 10, 35, 95)
      : clamp(100 - der * 35, 15, 100);
    const crScore = isFinancial ? 80 : cr !== null ? clamp((cr / 2) * 85, 20, 100) : 55;
    bsRaw = Number((derScore * 0.6 + crScore * 0.4).toFixed(1));
  }

  // 4. Cash Flow Quality
  const cfInputs: Array<{ metric: string; value: string; source: string }> = [];
  const cfMissing: string[] = [];
  const fcf = latestRatio?.freeCashFlow ?? input.stock.ratios?.freeCashFlow ?? null;
  const dy = latestRatio?.dividendYieldPct ?? input.stock.ratios?.dividendYieldPct ?? null;
  if (fcf !== null) cfInputs.push({ metric: 'Free Cash Flow', value: `Rp ${(fcf / 1e9).toFixed(1)} M`, source: 'financial_ratios' });
  else cfMissing.push('Free Cash Flow (FCF)');
  if (dy !== null) cfInputs.push({ metric: 'Dividend Yield', value: `${dy.toFixed(2)}%`, source: 'financial_ratios' });
  else cfMissing.push('Dividend Yield (%)');

  let cfRaw: number | null = null;
  if (fcf !== null || dy !== null) {
    const fcfScore = fcf !== null ? (fcf > 0 ? 84 : 30) : 50;
    const dyScore = dy !== null ? clamp(45 + dy * 7, 35, 96) : 50;
    cfRaw = Number((fcfScore * 0.65 + dyScore * 0.35).toFixed(1));
  }

  // 5. Earnings Quality (Beneish M, Sloan Accrual, Piotroski F, Balance identity check)
  const eqInputs: Array<{ metric: string; value: string; source: string }> = [];
  const eqMissing: string[] = [];
  if (quantBase.piotroskiFScore !== null) {
    eqInputs.push({ metric: 'Piotroski F-Score', value: `${quantBase.piotroskiFScore}/9`, source: 'quantModels' });
  } else {
    eqMissing.push('Piotroski F-Score');
  }
  if (eq.beneishMScore.score !== null) {
    eqInputs.push({ metric: 'Beneish M-Score', value: `${eq.beneishMScore.score} (${eq.beneishMScore.verdict})`, source: 'sharedContracts' });
  } else {
    eqInputs.push({ metric: 'Beneish M-Score', value: eq.beneishMScore.verdict, source: 'sharedContracts' });
  }
  if (eq.sloanAccrual.accrualRatioPct !== null) {
    eqInputs.push({ metric: 'Sloan Accrual', value: `${eq.sloanAccrual.accrualRatioPct.toFixed(2)}%`, source: 'sharedContracts' });
  }
  const hasBalanceErr = diag.validationChecks.some((c) => c.status === 'INVALID');

  let eqRaw: number | null = null;
  if (quantBase.piotroskiFScore !== null || eq.sloanAccrual.accrualRatioPct !== null) {
    let base = quantBase.piotroskiFScore !== null ? (quantBase.piotroskiFScore / 9) * 100 : 62;
    if (eq.beneishMScore.score !== null && eq.beneishMScore.score > -1.78 && !isFinancial) base -= 18;
    if (eq.sloanAccrual.accrualRatioPct !== null && Math.abs(eq.sloanAccrual.accrualRatioPct) > 10) base -= 12;
    if (hasBalanceErr) base -= 20;
    eqRaw = Number(clamp(base, 10, 100).toFixed(1));
  }

  // 6. Capital Efficiency (ROIC / ROA / DuPont Asset Turnover)
  const ceInputs: Array<{ metric: string; value: string; source: string }> = [];
  const ceMissing: string[] = [];
  const roic = latestRatio?.roicPct ?? input.stock.ratios?.roicPct ?? null;
  const roa = latestRatio?.roaPct ?? input.stock.ratios?.roaPct ?? null;
  if (roic !== null) ceInputs.push({ metric: 'ROIC', value: `${roic.toFixed(2)}%`, source: 'financial_ratios' });
  else ceMissing.push('ROIC (%)');
  if (roa !== null) ceInputs.push({ metric: 'ROA', value: `${roa.toFixed(2)}%`, source: 'financial_ratios' });
  else ceMissing.push('ROA (%)');

  let ceRaw: number | null = null;
  if (roic !== null || roa !== null || roe !== null) {
    const metricVal = roic ?? (roa !== null ? roa * 2.1 : roe ?? 10);
    ceRaw = Number(clamp((metricVal / 18) * 90, 15, 100).toFixed(1));
  }

  // 7. Competitive Strength (reuses Moat Engine)
  const compInputs = moat.moatDimensions.map((d) => ({
    metric: d.dimension,
    value: `${d.score}/${d.maxScore}`,
    source: 'phase1Intelligence:moat',
  }));
  const compRaw = Number(clamp(moat.totalMoatScore, 10, 100).toFixed(1));

  // 8. Governance & Ownership Quality
  const govInputs: Array<{ metric: string; value: string; source: string }> = [];
  const govMissing: string[] = [];
  const ctrl = input.shareholders.filter((s) => s.holderType === 'CONTROLLING' || s.holderType === 'GOVERNMENT');
  const pub = input.shareholders.find((s) => s.holderType === 'PUBLIC');
  const publicPct = pub?.ownershipPct ?? null;
  if (input.shareholders.length > 0) {
    govInputs.push({
      metric: 'Pemegang Saham Tercatat',
      value: `${input.shareholders.length} entitas (Pengendali: ${ctrl.map((c) => c.holderName).join(', ') || '—'})`,
      source: 'shareholders',
    });
  } else {
    govMissing.push('Data Pemegang Saham (>5%)');
  }
  if (publicPct !== null) {
    govInputs.push({ metric: 'Free Float Publik', value: `${publicPct.toFixed(2)}%`, source: 'shareholders' });
  } else {
    govMissing.push('Free Float (%)');
  }
  if (input.auditor) {
    govInputs.push({ metric: 'Auditor Independen', value: input.auditor, source: 'company_profiles' });
  } else {
    govMissing.push('Nama Auditor Independen');
  }

  let govRaw: number | null = null;
  if (input.shareholders.length > 0 || input.auditor) {
    let gScore = 60;
    if (input.auditor) gScore += 16;
    if (publicPct !== null && publicPct >= 15 && publicPct <= 75) gScore += 14;
    if (ctrl.length > 0) gScore += 6;
    govRaw = Number(clamp(gScore, 20, 98).toFixed(1));
  }

  const rawDims: Array<Omit<FundamentalDimensionDetail, 'weightedContribution'>> = [
    {
      key: 'profitability',
      label: 'Profitability & Margin Resilience',
      weightPct: weights.profitability,
      rawScore: profRaw,
      status: profRaw === null ? 'MISSING_DATA' : profMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: profRaw === null ? 'Data profitabilitas inti tidak tersedia.' : 'Mengukur ROE, Net Margin, dan daya tahan margin operasional.',
      inputsUsed: profInputs,
      missingFields: profMissing,
    },
    {
      key: 'growth',
      label: 'Revenue & Earnings Growth',
      weightPct: weights.growth,
      rawScore: growthRaw,
      status: growthRaw === null ? 'MISSING_DATA' : growthMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: growthRaw === null ? 'Data pertumbuhan YoY tidak tersedia.' : 'Mengukur ekspansi pendapatan dan konversi laba bersih YoY.',
      inputsUsed: growthInputs,
      missingFields: growthMissing,
    },
    {
      key: 'balanceSheet',
      label: 'Balance Sheet Strength',
      weightPct: weights.balanceSheet,
      rawScore: bsRaw,
      status: bsRaw === null ? 'MISSING_DATA' : bsMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: bsRaw === null ? 'Rasio solvabilitas tidak tersedia.' : 'Mengukur leverage (DER), likuiditas jangka pendek, dan Altman Z-Score.',
      inputsUsed: bsInputs,
      missingFields: bsMissing,
    },
    {
      key: 'cashFlow',
      label: 'Cash Flow & Capital Return',
      weightPct: weights.cashFlow,
      rawScore: cfRaw,
      status: cfRaw === null ? 'MISSING_DATA' : cfMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: cfRaw === null ? 'Data arus kas bebas tidak tersedia.' : 'Mengukur generasi Free Cash Flow positif dan disiplin imbal hasil dividen.',
      inputsUsed: cfInputs,
      missingFields: cfMissing,
    },
    {
      key: 'earningsQuality',
      label: 'Earnings & Accounting Quality',
      weightPct: weights.earningsQuality,
      rawScore: eqRaw,
      status: eqRaw === null ? 'MISSING_DATA' : eqMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: eqRaw === null ? 'Skor kualitas akrual belum dapat diukur.' : 'Kombinasi Piotroski F-Score, Beneish M-Score, Sloan Accrual, dan identitas neraca.',
      inputsUsed: eqInputs,
      missingFields: eqMissing,
    },
    {
      key: 'capitalEfficiency',
      label: 'Capital Efficiency (ROIC / ROA)',
      weightPct: weights.capitalEfficiency,
      rawScore: ceRaw,
      status: ceRaw === null ? 'MISSING_DATA' : ceMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: ceRaw === null ? 'ROIC/ROA belum tersedia.' : 'Efisiensi modal yang diinvestasikan relatif terhadap biaya modal.',
      inputsUsed: ceInputs,
      missingFields: ceMissing,
    },
    {
      key: 'competitiveStrength',
      label: 'Competitive Moat & Industry Position',
      weightPct: weights.competitiveStrength,
      rawScore: compRaw,
      status: 'MEASURED',
      explanation: `Berdasarkan analisis Economic Moat (${moat.moatRating}) & Porter Five Forces.`,
      inputsUsed: compInputs,
      missingFields: [],
    },
    {
      key: 'governance',
      label: 'Management & Corporate Governance',
      weightPct: weights.governance,
      rawScore: govRaw,
      status: govRaw === null ? 'MISSING_DATA' : govMissing.length > 0 ? 'PARTIAL' : 'MEASURED',
      explanation: govRaw === null ? 'Data pemegang saham/auditor belum lengkap.' : 'Transparansi auditor, kecukupan free-float, dan kejelasan pengendali.',
      inputsUsed: govInputs,
      missingFields: govMissing,
    },
  ];

  let measuredWeight = 0;
  let weightedSum = 0;
  const dimensions: FundamentalDimensionDetail[] = rawDims.map((d) => {
    if (d.rawScore !== null) {
      measuredWeight += d.weightPct;
      weightedSum += d.rawScore * (d.weightPct / 100);
    } else {
      warnings.push(`Dimensi ${d.label} (${d.weightPct}%) berstatus MISSING_DATA — bobot tidak diisi nilai fiktif.`);
    }
    return {
      ...d,
      weightedContribution: d.rawScore !== null ? Number(((d.rawScore * d.weightPct) / 100).toFixed(2)) : 0,
    };
  });

  const normalizedScore = measuredWeight > 0 ? Number(((weightedSum / measuredWeight) * 100).toFixed(2)) : 0;
  const ratingLabel: TransparentFundamentalScoreResult['ratingLabel'] =
    normalizedScore >= 80 ? 'ELITE' : normalizedScore >= 66 ? 'STRONG' : normalizedScore >= 48 ? 'AVERAGE' : 'WEAK';

  return {
    symbol: input.stock.symbol,
    totalScore: normalizedScore,
    ratingLabel,
    measuredWeightPct: Number(measuredWeight.toFixed(1)),
    weights,
    dimensions,
    piotroskiFScore: quantBase.piotroskiFScore,
    altmanZScore: quantBase.altmanZScore,
    altmanZone: quantBase.altmanZone,
    beneishMScore: eq.beneishMScore.score,
    beneishVerdict: eq.beneishMScore.verdict,
    sloanAccrual: eq.sloanAccrual.accrualRatioPct,
    sloanVerdict: eq.sloanAccrual.verdict,
    missingDataWarnings: warnings,
  };
}

/**
 * Generates deterministic Business Model Intelligence from DB profile, segments, and sector structure.
 */
export function buildBusinessModelIntelligence(input: {
  symbol: string;
  companyName: string;
  sectorName: string;
  overview: string | null;
  competitiveLandscape: string | null;
  businessSegments: Array<{ name: string; revenueSharePct: number }>;
  existingOverride?: Partial<BusinessModelProfileOutput> | null;
}): BusinessModelProfileOutput {
  const sec = input.sectorName.toLowerCase();
  const isBank = sec.includes('keuangan') || sec.includes('bank');
  const isTelecom = sec.includes('infrastruktur') || sec.includes('telko') || input.symbol === 'TLKM' || input.symbol === 'ISAT';
  const isConsumer = sec.includes('konsumer');
  const isEnergy = sec.includes('energi') || sec.includes('bahan baku');

  const topSeg = [...input.businessSegments].sort((a, b) => b.revenueSharePct - a.revenueSharePct)[0];
  const productsServices = input.businessSegments.length > 0
    ? input.businessSegments.map((s) => `${s.name} (${s.revenueSharePct.toFixed(1)}% kontribusi pendapatan)`)
    : ['Lini produk/jasa inti belum dirinci di profil perusahaan — gunakan segmen tahunan IDX.'];

  const revenueModel = isBank
    ? 'Net Interest Income (spread kredit vs beban bunga DPK CASA/Deposito) + Fee-Based Income transaksi & wealth management.'
    : isTelecom
      ? 'Pendapatan berulang (recurring ARPU) layanan data seluler, broadband fiber B2C, serta konektivitas & data center B2B.'
      : isConsumer
        ? 'Volume penjualan produk konsumsi bermerek & FMCG dengan kekuatan pricing power serta distribusi ritel nasional.'
        : isEnergy
          ? 'Penjualan komoditas terindeks harga acuan global/DMO dengan kontrak pasokan jangka panjang & efisiensi biaya ekstraksi.'
          : 'Penjualan produk & kontrak jasa operasional sektor riil berulang dan berbasis proyek.';

  const costStructure = isBank
    ? 'Beban bunga pendanaan (CoF), pencadangan kerugian kredit (CKPN / CoC), serta beban operasional TI & jaringan cabang.'
    : isTelecom
      ? 'Beban depresiasi infrastruktur BTS/fiber (CapEx-heavy), beban interkoneksi, spektrum frekuensi, dan pemeliharaan jaringan.'
      : isEnergy
        ? 'Strip ratio / biaya penambangan, bahan bakar, royalti pemerintah, dan logistik pengangkutan.'
        : 'Harga pokok penjualan (bahan baku & energi), biaya distribusi, serta beban pegawai dan pemasaran.';

  const customerSegments = isBank
    ? ['Nasabah Ritel & Transaksional (CASA)', 'Korporasi & Komersial', 'UMKM & Konsumer']
    : isTelecom
      ? ['Pelanggan Seluler Prabayar/Pascabayar', 'Rumah Tangga Fiber Fixed Broadband', 'Korporasi & Instansi Pemerintah']
      : ['Konsumen Ritel Domestik Indonesia', 'Distributor Modern Trade & General Trade', 'Ekspor Regional (jika ada)'];

  const geographicExposure = [
    {
      region: 'Indonesia (Domestik)',
      sharePct: isEnergy ? 42 : 92,
      note: isEnergy ? 'Eksposur DMO domestik beserta pasar ekspor Asia.' : 'Basis pendapatan mayoritas berasal dari perekonomian domestik Indonesia.',
    },
    {
      region: 'Ekspor / Internasional',
      sharePct: isEnergy ? 58 : 8,
      note: isEnergy ? 'Kontrak ekspor sensitif nilai tukar USD dan harga komoditas global.' : 'Kontribusi regional terbatas; periksa catatan segmen geografis LK tahunan.',
    },
  ];

  const distributionChannels = isBank
    ? ['Aplikasi Mobile & Digital Banking', 'Jaringan Kantor Cabang & ATM Nasional', 'Partnership Ekosistem Merchant/QRIS']
    : ['Jaringan Distributor Nasional & Modern Retail', 'Penjualan Langsung Korporasi (B2B)', 'Kanal E-Commerce & Digital'];

  const supplierDependencies = isBank
    ? 'Likuiditas DPK nasabah berbiaya murah (CASA) dan infrastruktur teknologi pembayaran/BI-FAST.'
    : isEnergy
      ? 'Kontraktor jasa tambang, ketersediaan alat berat, dan infrastruktur pelabuhan/tongkang.'
      : 'Pasokan bahan baku utama (sebagian sensitif kurs USD/IDR) dan efisiensi jaringan logistik.';

  const businessCycle: BusinessModelProfileOutput['businessCycle'] = isBank
    ? 'CYCLICAL_RATE_SENSITIVE'
    : isConsumer
      ? 'DEFENSIVE_STABLE'
      : isEnergy
        ? 'COMMODITY_CYCLICAL'
        : 'SECULAR_GROWTH';

  const concentrationNote = topSeg
    ? `Segmen terbesar (${topSeg.name}) menyumbang ${topSeg.revenueSharePct.toFixed(1)}% pendapatan; ${topSeg.revenueSharePct > 65 ? 'konsentrasi segmen tinggi perlu dipantau.' : 'diversifikasi antar lini tergolong berimbang.'}`
    : 'Data kontribusi segmen belum tersedia pada profil database — wajib dilengkapi dari laporan tahunan BEI.';

  const dataWarnings: string[] = [];
  if (!input.overview) {
    dataWarnings.push('Deskripsi bisnis profil perusahaan masih kosong di database.');
  }
  if (input.businessSegments.length === 0) {
    dataWarnings.push('Breakdown segmen bisnis historis belum tersedia di company_profiles; menggunakan inferensi sektor.');
  }

  const baseProfile: BusinessModelProfileOutput = {
    symbol: input.symbol,
    productsServices,
    revenueModel,
    costStructure,
    customerSegments,
    geographicExposure,
    distributionChannels,
    supplierDependencies,
    competitivePositioning: input.competitiveLandscape || `${input.companyName} beroperasi pada sektor ${input.sectorName} dengan skala kapitalisasi pasar besar di BEI.`,
    businessCycle,
    revenueConcentrationNote: concentrationNote,
    narrativeSummary:
      input.overview ||
      `${input.companyName} (${input.symbol}) bergerak di sektor ${input.sectorName}. ${revenueModel} ${concentrationNote}`,
    evidenceCategory: input.overview ? 'VERIFIED_FACT' : 'ANALYST_ASSUMPTION',
    dataWarnings,
  };

  if (input.existingOverride) {
    return {
      ...baseProfile,
      ...input.existingOverride,
      productsServices: input.existingOverride.productsServices?.length ? input.existingOverride.productsServices : baseProfile.productsServices,
      customerSegments: input.existingOverride.customerSegments?.length ? input.existingOverride.customerSegments : baseProfile.customerSegments,
      geographicExposure: input.existingOverride.geographicExposure?.length ? input.existingOverride.geographicExposure : baseProfile.geographicExposure,
      distributionChannels: input.existingOverride.distributionChannels?.length ? input.existingOverride.distributionChannels : baseProfile.distributionChannels,
      dataWarnings,
    };
  }

  return baseProfile;
}

/**
 * Computes Segment & Geographic aggregation metrics, HHI concentration, and data completeness warnings.
 */
export function summarizeSegmentAnalysis(rows: SegmentLineInput[]): SegmentSummaryMetrics {
  const warnings: string[] = [];
  if (rows.length === 0) {
    return {
      totalSegments: 0,
      latestFiscalYear: null,
      businessSegments: [],
      geographicSegments: [],
      herfindahlConcentrationIndex: null,
      fastestGrowingSegment: null,
      highestMarginSegment: null,
      shareSumPct: 0,
      warnings: ['Belum ada data segmen terstruktur. Tambahkan segmen dari laporan tahunan atau jalankan auto-seed profil BEI.'],
    };
  }

  const latestYr = rows.reduce((mx, r) => Math.max(mx, r.fiscalYear), 0);
  const latestRows = rows.filter((r) => r.fiscalYear === latestYr);
  const businessSegments = latestRows.filter((r) => r.segmentType === 'BUSINESS');
  const geographicSegments = latestRows.filter((r) => r.segmentType === 'GEOGRAPHIC');

  const shareSum = businessSegments.reduce((s, r) => s + r.revenueSharePct, 0);
  if (businessSegments.length > 0 && Math.abs(shareSum - 100) > 2) {
    warnings.push(`Total porsi pendapatan segmen bisnis (${shareSum.toFixed(1)}%) tidak tepat 100% (selisih eliminasi antar-segmen atau data tidak lengkap).`);
  }
  if (geographicSegments.length === 0) {
    warnings.push('Breakdown segmen geografis terperinci belum diinput; lengkapi pada tab Segments jika tersedia di CALK.');
  }

  const hhi = businessSegments.length > 0
    ? Math.round(businessSegments.reduce((s, r) => s + Math.pow(r.revenueSharePct, 2), 0))
    : null;

  const withGrowth = businessSegments.filter((s) => s.yoyGrowthPct !== null).sort((a, b) => (b.yoyGrowthPct ?? -999) - (a.yoyGrowthPct ?? -999));
  const withMargin = businessSegments.filter((s) => s.operatingMarginPct !== null).sort((a, b) => (b.operatingMarginPct ?? -999) - (a.operatingMarginPct ?? -999));

  return {
    totalSegments: latestRows.length,
    latestFiscalYear: latestYr || null,
    businessSegments,
    geographicSegments,
    herfindahlConcentrationIndex: hhi,
    fastestGrowingSegment: withGrowth[0]?.segmentName ?? null,
    highestMarginSegment: withMargin[0]?.segmentName ?? null,
    shareSumPct: Number(shareSum.toFixed(1)),
    warnings,
  };
}
