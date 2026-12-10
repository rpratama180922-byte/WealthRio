import type { PortfolioRecord, StockSummary } from '../context/TerminalContext.tsx';
import { formatCompactIDR, formatIDR } from './finance.ts';
import type {
  AcfPacfResult,
  ADFStationarityResult,
  BayesianReturnResult,
  DescriptiveAndJarqueBeraResult,
  EntropyAndHurstResult,
  GARCH11Result,
  MarkovRegimeResult,
  MultivariateMCResult,
  OLSDiagnosticResult,
  PCADecompositionResult,
  StochasticSimResult,
} from './quantModels.ts';

export type StrategicPosture =
  | 'OFFENSIVE_ACCUMULATE'
  | 'BALANCED_HOLD'
  | 'DEFENSIVE_TRIM'
  | 'WAIT_CONFIRMATION';

export type DecisionOptionId =
  | 'ACCUMULATE_DCA'
  | 'REBALANCE_RISK_PARITY'
  | 'TRIM_TAKE_PROFIT'
  | 'DEFENSIVE_CASH_HEDGE';

export interface NarrativeStage {
  id: 'descriptive' | 'diagnostic' | 'predictive' | 'prescriptive';
  stepNumber: string;
  title: string;
  subtitle: string;
  headline: string;
  paragraphs: string[];
  evidenceMetrics: Array<{ label: string; value: string; tone?: 'neutral' | 'positive' | 'negative' | 'warning' }>;
  persuasiveTakeaway: string;
}

export interface PortfolioImpactSnapshot {
  assetWeightBeforePct: number;
  assetWeightAfterPct: number;
  cashWeightBeforePct: number;
  cashWeightAfterPct: number;
  estimatedTradeValueIdr: number;
  tradeDirection: 'BUY' | 'SELL' | 'REBALANCE' | 'HOLD';
  portfolioVolBeforePct: number;
  portfolioVolAfterPct: number;
  portfolioVolDeltaPct: number;
  portfolioBetaBefore: number;
  portfolioBetaAfter: number;
  portfolioExpReturnBeforePct: number;
  portfolioExpReturnAfterPct: number;
  goalProbBeforePct: number;
  goalProbAfterPct: number;
  ruinRiskBeforePct: number;
  ruinRiskAfterPct: number;
}

export interface QuantDecisionOption {
  id: DecisionOptionId;
  title: string;
  shortActionLabel: string;
  suitability: 'RECOMMENDED' | 'ALTERNATIVE' | 'CAUTIONARY';
  suitabilityLabel: string;
  rationale: string;
  executionPlan: string;
  riskTradeOff: string;
  impact: PortfolioImpactSnapshot;
}

export interface QuantNarrativeInput {
  symbol: string;
  stock: StockSummary | null;
  activePortfolio: PortfolioRecord | null;
  stocksUniverse: StockSummary[];
  basketHoldings: Array<{ symbol: string; weightPct: number }>;
  returnsBySymbol: Record<string, number[]>;
  jbStats: DescriptiveAndJarqueBeraResult | null;
  adfLogPrice: ADFStationarityResult | null;
  adfReturns: ADFStationarityResult | null;
  acfPacf: AcfPacfResult | null;
  olsResult: OLSDiagnosticResult | null;
  garchResult: GARCH11Result | null;
  pcaResult: PCADecompositionResult | null;
  stochSim: StochasticSimResult;
  bayesResult: BayesianReturnResult | null;
  markovResult: MarkovRegimeResult | null;
  entropyHurstResult: EntropyAndHurstResult | null;
  mcResult: MultivariateMCResult;
}

export interface QuantNarrativeReport {
  symbol: string;
  generatedAtIso: string;
  overallPosture: StrategicPosture;
  postureTitle: string;
  executiveHeadline: string;
  executiveSummary: string;
  recommendedOptionId: DecisionOptionId;
  hasPortfolioContext: boolean;
  portfolioName: string;
  portfolioTotalValueIdr: number;
  currentHoldingWeightPct: number;
  stages: NarrativeStage[];
  options: QuantDecisionOption[];
  provenanceDisclaimer: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

function computeBasketStats(
  weightsMap: Record<string, number>,
  returnsBySymbol: Record<string, number[]>,
  stocksUniverse: StockSummary[]
): { annualVolPct: number; beta: number; expectedReturnPct: number } {
  const entries = Object.entries(weightsMap).filter(([sym, w]) => sym !== '__CASH__' && w > 0);
  const totalEquityWeight = entries.reduce((s, [, w]) => s + w, 0);

  if (entries.length === 0 || totalEquityWeight <= 0) {
    return { annualVolPct: 0.5, beta: 0, expectedReturnPct: 5.5 }; // Cash / Money Market proxy
  }

  // Weighted Beta & Expected Return from stock metadata + empirical returns
  let weightedBeta = 0;
  let weightedExpRet = 0;
  const stockMap = new Map(stocksUniverse.map((s) => [s.symbol, s]));

  for (const [sym, wPct] of entries) {
    const w = wPct / 100;
    const st = stockMap.get(sym);
    const beta = st?.beta1y ?? 1.0;
    weightedBeta += w * beta;

    const rets = returnsBySymbol[sym];
    const annMean =
      rets && rets.length >= 15
        ? clamp((rets.reduce((s, r) => s + r, 0) / rets.length) * 252 * 100, -15, 28)
        : 6.0 + beta * 5.2;
    weightedExpRet += w * annMean;
  }

  const cashW = Math.max(0, 100 - totalEquityWeight) / 100;
  weightedExpRet += cashW * 5.2; // RDN / SBN money market yield proxy

  // Covariance-based portfolio volatility when daily return series exist
  const validSyms = entries.filter(([sym]) => (returnsBySymbol[sym]?.length ?? 0) >= 20);
  let annVolPct = Math.abs(weightedBeta) * 16.5;
  if (validSyms.length >= 1) {
    const minLen = Math.min(...validSyms.map(([sym]) => returnsBySymbol[sym].length));
    const portDaily: number[] = [];
    for (let t = 0; t < minLen; t++) {
      let r = 0;
      for (const [sym, wPct] of validSyms) {
        const arr = returnsBySymbol[sym];
        r += (wPct / 100) * arr[arr.length - minLen + t];
      }
      portDaily.push(r);
    }
    const meanD = portDaily.reduce((s, v) => s + v, 0) / Math.max(1, portDaily.length);
    const varD =
      portDaily.reduce((s, v) => s + (v - meanD) ** 2, 0) / Math.max(1, portDaily.length - 1);
    annVolPct = Math.sqrt(Math.max(1e-8, varD) * 252) * 100;
  }

  return {
    annualVolPct: round2(annVolPct),
    beta: round2(weightedBeta),
    expectedReturnPct: round2(weightedExpRet),
  };
}

export function buildQuantNarrativeReport(input: QuantNarrativeInput): QuantNarrativeReport {
  const {
    symbol,
    stock,
    activePortfolio,
    stocksUniverse,
    basketHoldings,
    returnsBySymbol,
    jbStats,
    adfReturns,
    acfPacf,
    olsResult,
    garchResult,
    pcaResult,
    stochSim,
    bayesResult,
    markovResult,
    entropyHurstResult,
    mcResult,
  } = input;

  const companyName = stock?.name ?? symbol;
  const hasPortfolioContext = Boolean(activePortfolio && activePortfolio.summary.totalValue > 0);
  const portfolioName = activePortfolio?.name ?? 'Portofolio Simulasi (Benchmark Basket)';
  const totalValueIdr =
    hasPortfolioContext && activePortfolio ? Math.round(activePortfolio.summary.totalValue) : 100_000_000;

  // Build baseline portfolio weight dictionary
  const baseWeights: Record<string, number> = {};
  let cashWeightPct = 0;

  if (hasPortfolioContext && activePortfolio) {
    const holdings = activePortfolio.summary.holdings;
    for (const h of holdings) {
      baseWeights[h.symbol] = Math.max(0, h.weightPct ?? 0);
    }
    const eqSum = Object.values(baseWeights).reduce((s, w) => s + w, 0);
    cashWeightPct = Math.max(0, round1(100 - eqSum));
  } else {
    for (const b of basketHoldings) {
      baseWeights[b.symbol] = Math.max(0, b.weightPct);
    }
    const eqSum = Object.values(baseWeights).reduce((s, w) => s + w, 0);
    cashWeightPct = Math.max(0, round1(100 - eqSum));
  }

  const currentAssetWeightPct = round1(baseWeights[symbol] ?? 0);

  // Signals synthesis
  const annRet = jbStats?.annualizedReturnPct ?? 0;
  const annVol = jbStats?.annualizedVolPct ?? 20;
  const condVol = garchResult?.currentConditionalAnnualVolPct ?? annVol;
  const uncondVol = garchResult?.unconditionalAnnualVolPct ?? annVol;
  const volSpikeRatio = uncondVol > 0 ? condVol / uncondVol : 1;

  const isHighVolRegime =
    markovResult?.currentRegimeLabel === 'BERGEJOLAK (HIGH-VOL)' || volSpikeRatio >= 1.22;
  const isFatTail = jbStats ? !jbStats.isNormalAt5Pct || jbStats.excessKurtosis > 1.8 : false;
  const hurst = entropyHurstResult?.hurstExponent ?? 0.5;
  const probPosBayes = bayesResult?.probPositiveReturnPct ?? 50;
  const postMeanBayes = bayesResult?.posteriorMeanAnnualPct ?? annRet;
  const mcGoalProb = mcResult.goalProbabilityPct;
  const mcRuinProb = mcResult.ruinBreachProbabilityPct;
  const pc1Share = pcaResult?.components[0]?.varianceExplainedPct ?? 50;
  const betaVsIhsg = olsResult?.beta ?? stock?.beta1y ?? 1.0;

  // Determine overall posture & recommended option
  let overallPosture: StrategicPosture = 'BALANCED_HOLD';
  let recommendedOptionId: DecisionOptionId = 'REBALANCE_RISK_PARITY';
  let postureTitle = 'Balanced Conviction · Volatility-Managed Hold';

  if (isHighVolRegime && (currentAssetWeightPct >= 18 || mcRuinProb >= 30)) {
    overallPosture = 'DEFENSIVE_TRIM';
    recommendedOptionId = 'TRIM_TAKE_PROFIT';
    postureTitle = 'Defensive Posture · Risk-Budget Trim & Cash Buffer';
  } else if (!isHighVolRegime && probPosBayes >= 58 && postMeanBayes > 7.5 && currentAssetWeightPct < 22) {
    overallPosture = 'OFFENSIVE_ACCUMULATE';
    recommendedOptionId = 'ACCUMULATE_DCA';
    postureTitle = 'Constructive Accumulation · Measured Sizing';
  } else if (isHighVolRegime && currentAssetWeightPct === 0) {
    overallPosture = 'WAIT_CONFIRMATION';
    recommendedOptionId = 'DEFENSIVE_CASH_HEDGE';
    postureTitle = 'Tactical Patience · Wait for Volatility Compression';
  }

  // --- STAGE 1: DESCRIPTIVE ANALYSIS ---
  const descParagraphs: string[] = [];
  if (jbStats) {
    const returnMood =
      annRet >= 10
        ? `mencetak kinerja positif solid sebesar ${annRet >= 0 ? '+' : ''}${annRet}% annualized return`
        : annRet >= 0
          ? `bergerak moderat positif di +${annRet}% annualized return`
          : `mengalami tekanan dengan annualized return ${annRet}%`;
    descParagraphs.push(
      `Secara historis (${jbStats.n} hari bursa terakhir), ${symbol} (${companyName}) ${returnMood} dengan daily mean ${jbStats.meanDailyPct}% dan realized volatility tahunan ${jbStats.annualizedVolPct}%. Rentang pergerakan harian ekstrem berada di ${jbStats.minPct}% (hari terburuk) hingga +${jbStats.maxPct}% (hari terbaik).`
    );
    descParagraphs.push(
      `Dari sisi bentuk distribusi, skewness tercatat di ${jbStats.skewness} dengan excess kurtosis ${jbStats.excessKurtosis} (${
        isFatTail
          ? 'menunjukkan fat-tails — artinya kejadian lonjakan atau koreksi tajam muncul lebih sering dibanding asumsi normal Gaussian'
          : 'relatif mendekati distribusi normal simetris'
      }). ${
        hasPortfolioContext
          ? `Di ${portfolioName}, porsi ${symbol} saat ini sebesar ${currentAssetWeightPct}% (${formatCompactIDR((totalValueIdr * currentAssetWeightPct) / 100)}) dengan penyangga kas RDN ${cashWeightPct}%.`
          : `Saat ini ${symbol} dianalisis sebagai kandidat universe BEI terhadap keranjang benchmark ${basketHoldings.map((b) => b.symbol).join(', ')}.`
      }`
    );
  } else {
    descParagraphs.push(
      `Data observasi harga ${symbol} masih terbatas (< 15 hari perdagangan), sehingga metrik deskriptif penuh belum terbentuk. Lakukan sinkronisasi pasar live terlebih dahulu agar pembacaan return dan volatilitas akurat.`
    );
  }

  // --- STAGE 2: DIAGNOSTIC ANALYSIS ---
  const diagParagraphs: string[] = [];
  if (jbStats || olsResult || garchResult) {
    const jbTxt = jbStats
      ? `Uji Jarque-Bera (${jbStats.jarqueBeraStat}, p=${jbStats.jarqueBeraPValue}) ${
          jbStats.isNormalAt5Pct
            ? 'menerima normalitas pada α=5%'
            : 'menolak distribusi normal — risiko ekor (tail risk) nyata dan tidak cukup diukur hanya dengan standar deviasi biasa'
        }`
      : '';
    const olsTxt = olsResult
      ? `Regresi OLS terhadap IHSG menghasilkan Beta = ${olsResult.beta} (t-stat ${olsResult.tStatSlope}) dengan R² = ${olsResult.rSquared}, yang berarti ${(olsResult.rSquared * 100).toFixed(0)}% varians ${symbol} digerakkan oleh faktor pasar IHSG dan sisanya bersifat idiosyncratic.`
      : '';
    diagParagraphs.push([jbTxt, olsTxt].filter(Boolean).join('. '));

    const garchTxt = garchResult
      ? `Model GARCH(1,1) mendeteksi conditional volatility saat ini di ${garchResult.currentConditionalAnnualVolPct}% vs rata-rata jangka panjang (unconditional vol) ${garchResult.unconditionalAnnualVolPct}% dengan persistensi (α+β) = ${garchResult.persistence}. ${
          volSpikeRatio >= 1.15
            ? 'Volatility clustering sedang aktif — gejolak hari-hari terakhir berpotensi berlanjut sebelum mereda perlahan.'
            : 'Kondisi volatilitas saat ini terkendali di sekitar atau di bawah baseline historisnya.'
        }`
      : '';
    const hurstMarkovTxt = markovResult
      ? `Secara eksperimental, filter 2-State Markov menempatkan ${symbol} pada rezim ${markovResult.currentRegimeLabel} (probabilitas high-vol ${markovResult.currentHighVolProbPct}%), sementara Hurst Exponent H = ${hurst.toFixed(2)} mengindikasikan struktur ${
          hurst > 0.56 ? 'trend persistence (momentum carry)' : hurst < 0.44 ? 'mean-reverting (cenderung memantul ke rata-rata)' : 'random walk efisien'
        }.`
      : '';
    const pcaTxt = pcaResult
      ? `Pada tingkat basket portofolio, Principal Component 1 (PC1) menyerap ${pc1Share}% varians total — ${
          pc1Share > 65
            ? 'sinyal bahwa aset-aset bergerak serempak (konsentrasi risiko faktor tinggi).'
            : 'diversifikasi antar-aset berjalan cukup sehat.'
        }`
      : '';
    diagParagraphs.push([garchTxt, hurstMarkovTxt, pcaTxt].filter(Boolean).join(' '));
  } else {
    diagParagraphs.push(
      'Diagnosa ekonometrika membutuhkan minimal 25–30 observasi return harian untuk menghitung GARCH(1,1), OLS Beta, ADF stationarity, dan 2-State Markov regime.'
    );
  }

  // --- STAGE 3: PREDICTIVE ANALYSIS ---
  const predParagraphs: string[] = [];
  const stochP5 = stochSim.p5Path[stochSim.p5Path.length - 1] ?? 0;
  const stochP50 = stochSim.p50Path[stochSim.p50Path.length - 1] ?? 0;
  const stochP95 = stochSim.p95Path[stochSim.p95Path.length - 1] ?? 0;

  if (bayesResult) {
    predParagraphs.push(
      `Dengan menggabungkan prior analyst (${bayesResult.priorMeanAnnualPct}% p.a.) dan data empiris ${symbol} melalui Bayesian conjugate updating, ekspektasi posterior return berada di ${bayesResult.posteriorMeanAnnualPct}% p.a. dengan 95% Credible Interval [${bayesResult.credibleInterval95Pct[0]}%, ${bayesResult.credibleInterval95Pct[1]}%] dan probabilitas imbal hasil positif ${bayesResult.probPositiveReturnPct}%.`
    );
  }
  predParagraphs.push(
    `Dalam skenario simulasi stokastik ${stochSim.process} (${stochSim.provenanceLabel}, horizon ${stochSim.timeAxisYears[stochSim.timeAxisYears.length - 1]} tahun), median jalur (P50) menuju ${stochP50.toLocaleString('id-ID')} dengan pita ketidakpastian P5–P95 di ${stochP5.toLocaleString('id-ID')} s.d. ${stochP95.toLocaleString('id-ID')} dan peluang berada di atas titik awal sebesar ${stochSim.probAboveInitialPct}%.`
  );
  predParagraphs.push(
    `Pada level keseluruhan portofolio lewat simulasi Multivariate Monte Carlo (${mcResult.method === 'CHOLESKY_PARAMETRIC' ? 'Cholesky Kovarians' : '21-Day Block Bootstrap'}), proyeksi median kekayaan nominal mencapai ${formatCompactIDR(mcResult.terminalMedianNominal)} (nilai riil pasca-inflasi ${formatCompactIDR(mcResult.terminalMedianReal)}). Peluang tercapainya target kekayaan saat ini adalah ${mcResult.goalProbabilityPct}%, dengan risiko menyentuh batas drawdown ekstrem sebesar ${mcResult.ruinBreachProbabilityPct}%.`
  );

  // --- STAGE 4: PRESCRIPTIVE ANALYSIS ---
  const prescParagraphs: string[] = [];
  if (overallPosture === 'DEFENSIVE_TRIM') {
    prescParagraphs.push(
      `Rekomendasi utama saat ini adalah pendekatan defensif terukur (Risk-Budget Trim). Rezim volatilitas ${symbol} sedang meningkat (${condVol}% annualized GARCH vol) atau risiko drawdown portofolio sudah menembus ${mcRuinProb}%. Memangkas eksposur secara bertahap dan menaikkan kas RDN memberi dry powder sekaligus meredam tail-risk tanpa harus keluar total dari aset berkualitas.`
    );
  } else if (overallPosture === 'OFFENSIVE_ACCUMULATE') {
    prescParagraphs.push(
      `Sinyal kuantitatif mendukung akumulasi terukur (Measured DCA) pada ${symbol}. Volatilitas terkendali di bawah lonjakan ekstrem, probabilitas Bayesian return positif cukup solid (${probPosBayes}%), dan penambahan porsi moderat (+4% bobot portofolio) tetap menjaga profil risiko portofolio tetap seimbang.`
    );
  } else if (overallPosture === 'WAIT_CONFIRMATION') {
    prescParagraphs.push(
      `Untuk saat ini, posisi terbaik adalah Tactical Patience (Wait & See) — tahan dulu eksekusi agresif ke ${symbol} selama rezim High-Vol masih aktif (${markovResult?.currentHighVolProbPct ?? 60}%). Biarkan conditional volatility GARCH kembali mendekati unconditional mean sebelum melakukan entry bertahap.`
    );
  } else {
    prescParagraphs.push(
      `Strategi optimal saat ini adalah Balanced Volatility-Parity Hold: pertahankan posisi inti namun jaga bobot per emiten di kisaran risk budget yang proporsional terhadap volatilitasnya. Bila ingin mengoptimalkan Sharpe jangka panjang, lakukan rebalancing ringan dari aset ber-volatilitas tinggi ke kas atau saham ber-korelasi rendah.`
    );
  }

  // --- BUILD 4 INTERACTIVE DECISION OPTIONS WITH REAL PORTFOLIO IMPACT ---
  const baseStats = computeBasketStats(baseWeights, returnsBySymbol, stocksUniverse);

  const buildOptionImpact = (
    nextWeightsInput: Record<string, number>,
    tradeDirection: PortfolioImpactSnapshot['tradeDirection'],
    deltaWeightPct: number
  ): PortfolioImpactSnapshot => {
    // Normalize if sum exceeds 100%
    const sumEq = Object.values(nextWeightsInput).reduce((s, v) => s + Math.max(0, v), 0);
    const scaledWeights: Record<string, number> = {};
    const scale = sumEq > 100 ? 100 / sumEq : 1;
    for (const [k, v] of Object.entries(nextWeightsInput)) {
      scaledWeights[k] = round1(Math.max(0, v) * scale);
    }
    const nextCashPct = round1(Math.max(0, 100 - Object.values(scaledWeights).reduce((s, v) => s + v, 0)));
    const nextAssetPct = round1(scaledWeights[symbol] ?? 0);
    const nextStats = computeBasketStats(scaledWeights, returnsBySymbol, stocksUniverse);

    const volDelta = round2(nextStats.annualVolPct - baseStats.annualVolPct);
    const expRetDelta = nextStats.expectedReturnPct - baseStats.expectedReturnPct;

    // Consistent analytical approximation of goal probability & ruin shift driven by real ΔReturn & ΔVol
    const goalShift = clamp(round1(expRetDelta * 1.45 - volDelta * 0.9), -18, 18);
    const ruinShift = clamp(round1(volDelta * 1.35 - (nextCashPct - cashWeightPct) * 0.35), -20, 20);

    return {
      assetWeightBeforePct: currentAssetWeightPct,
      assetWeightAfterPct: nextAssetPct,
      cashWeightBeforePct: cashWeightPct,
      cashWeightAfterPct: nextCashPct,
      estimatedTradeValueIdr: Math.round((Math.abs(deltaWeightPct) / 100) * totalValueIdr),
      tradeDirection,
      portfolioVolBeforePct: baseStats.annualVolPct,
      portfolioVolAfterPct: nextStats.annualVolPct,
      portfolioVolDeltaPct: volDelta,
      portfolioBetaBefore: baseStats.beta,
      portfolioBetaAfter: nextStats.beta,
      portfolioExpReturnBeforePct: baseStats.expectedReturnPct,
      portfolioExpReturnAfterPct: nextStats.expectedReturnPct,
      goalProbBeforePct: mcGoalProb,
      goalProbAfterPct: round1(clamp(mcGoalProb + goalShift, 1, 99)),
      ruinRiskBeforePct: mcRuinProb,
      ruinRiskAfterPct: round1(clamp(mcRuinProb + ruinShift, 1, 99)),
    };
  };

  // Option 1: Accumulate +4% (take from Cash first, else pro-rata from other holdings)
  const addDelta = 4.0;
  const weightsAccum = { ...baseWeights };
  if (cashWeightPct >= addDelta) {
    weightsAccum[symbol] = (weightsAccum[symbol] ?? 0) + addDelta;
  } else {
    const neededFromOther = addDelta - cashWeightPct;
    const otherSyms = Object.keys(weightsAccum).filter((s) => s !== symbol && weightsAccum[s] > 0);
    const otherSum = otherSyms.reduce((s, k) => s + weightsAccum[k], 0);
    if (otherSum > 0) {
      for (const k of otherSyms) {
        weightsAccum[k] = Math.max(0, weightsAccum[k] - (weightsAccum[k] / otherSum) * neededFromOther);
      }
    }
    weightsAccum[symbol] = (weightsAccum[symbol] ?? 0) + addDelta;
  }

  // Option 2: Rebalance Risk-Parity (inverse volatility across active basket)
  const weightsRP: Record<string, number> = {};
  const activeSyms = Array.from(new Set([...Object.keys(baseWeights).filter((k) => baseWeights[k] > 0), symbol]));
  const invVols = activeSyms.map((sym) => {
    const rets = returnsBySymbol[sym];
    let vol = 22;
    if (rets && rets.length >= 15) {
      const m = rets.reduce((s, v) => s + v, 0) / rets.length;
      const v = rets.reduce((s, x) => s + (x - m) ** 2, 0) / (rets.length - 1);
      vol = Math.max(8, Math.sqrt(v * 252) * 100);
    }
    return { sym, invVol: 1 / vol };
  });
  const invVolSum = invVols.reduce((s, x) => s + x.invVol, 0) || 1;
  const targetEquityPct = Math.max(70, 100 - Math.max(cashWeightPct, 10));
  for (const item of invVols) {
    weightsRP[item.sym] = round1((item.invVol / invVolSum) * targetEquityPct);
  }
  const rpDelta = Math.abs((weightsRP[symbol] ?? 0) - currentAssetWeightPct);

  // Option 3: Trim -4% (or exit up to half if weight < 8%) to Cash RDN
  const trimDelta = currentAssetWeightPct > 0 ? Math.min(currentAssetWeightPct, Math.max(3, round1(currentAssetWeightPct * 0.35))) : 0;
  const weightsTrim = { ...baseWeights };
  if (trimDelta > 0) {
    weightsTrim[symbol] = Math.max(0, (weightsTrim[symbol] ?? 0) - trimDelta);
  }

  // Option 4: Defensive Cash Buffer (Target 25% Cash RDN / SBN Short-End)
  const targetCashDef = Math.max(cashWeightPct, 25);
  const targetEqDef = 100 - targetCashDef;
  const currentEqSum = Object.values(baseWeights).reduce((s, v) => s + v, 0) || 1;
  const weightsDef: Record<string, number> = {};
  for (const [k, v] of Object.entries(baseWeights)) {
    weightsDef[k] = round1((v / currentEqSum) * targetEqDef);
  }
  const defTradeDelta = Math.abs(targetCashDef - cashWeightPct);

  const getSuitability = (id: DecisionOptionId): { s: QuantDecisionOption['suitability']; label: string } => {
    if (id === recommendedOptionId) return { s: 'RECOMMENDED', label: 'Paling Direkomendasikan' };
    if (
      (id === 'ACCUMULATE_DCA' && isHighVolRegime) ||
      (id === 'TRIM_TAKE_PROFIT' && !isHighVolRegime && probPosBayes >= 60)
    ) {
      return { s: 'CAUTIONARY', label: 'Perlu Kehati-hatian' };
    }
    return { s: 'ALTERNATIVE', label: 'Alternatif Taktis' };
  };

  const accSuit = getSuitability('ACCUMULATE_DCA');
  const rpSuit = getSuitability('REBALANCE_RISK_PARITY');
  const trimSuit = getSuitability('TRIM_TAKE_PROFIT');
  const defSuit = getSuitability('DEFENSIVE_CASH_HEDGE');

  const options: QuantDecisionOption[] = [
    {
      id: 'ACCUMULATE_DCA',
      title: `Akumulasi Bertahap ${symbol} (+${addDelta}% Bobot Portofolio)`,
      shortActionLabel: `Tambah +${addDelta}% via DCA`,
      suitability: accSuit.s,
      suitabilityLabel: accSuit.label,
      rationale: `Memanfaatkan potensi upside ${symbol} (Bayesian posterior ${postMeanBayes}% p.a., P(Return>0) ${probPosBayes}%) dengan menaikkan eksposur secara disiplin menggunakan kas RDN atau rotasi aset berkinerja lemah.`,
      executionPlan: `Alokasikan ${formatCompactIDR((addDelta / 100) * totalValueIdr)} dalam 2–3 kali cicilan (DCA) saat RSI intraday atau drawdown harian melemah.`,
      riskTradeOff: `Meningkatkan sensitivitas portofolio terhadap koreksi ${symbol} dan sedikit menurunkan penyangga kas likuid.`,
      impact: buildOptionImpact(weightsAccum, 'BUY', addDelta),
    },
    {
      id: 'REBALANCE_RISK_PARITY',
      title: 'Rebalance Inverse-Volatility (Risk Parity Basket)',
      shortActionLabel: 'Seimbangkan Bobot Risiko',
      suitability: rpSuit.s,
      suitabilityLabel: rpSuit.label,
      rationale: `Menyelaraskan bobot setiap saham berbanding terbalik dengan volatilitas aktualnya sehingga tidak ada satu saham pun yang mendominasi Value-at-Risk maupun PCA faktor risiko.`,
      executionPlan: `Atur ulang bobot ${symbol} ke ~${weightsRP[symbol] ?? 0}% (pergeseran ${rpDelta.toFixed(1)}% atau ${formatCompactIDR((rpDelta / 100) * totalValueIdr)}) dan jaga kas RDN minimal 10%.`,
      riskTradeOff: `Mengurangi konsentrasi pada saham pemenang jangka pendek demi kestabilan rasio Sharpe & penurunan drawdown.`,
      impact: buildOptionImpact(weightsRP, 'REBALANCE', rpDelta),
    },
    {
      id: 'TRIM_TAKE_PROFIT',
      title:
        trimDelta > 0
          ? `Trim / Take Profit Parsial ${symbol} (-${trimDelta}% ke Kas RDN)`
          : `Tahan Kas & Hindari Entry Agresif pada ${symbol}`,
      shortActionLabel: trimDelta > 0 ? `Pangkas -${trimDelta}% ke Kas` : 'Hold Kas / No New Entry',
      suitability: trimSuit.s,
      suitabilityLabel: trimSuit.label,
      rationale:
        trimDelta > 0
          ? `Mengamankan sebagian posisi saat rezim volatilitas tinggi atau kurtosis tebal, menggeser dana ke kas RDN / obligasi jangka pendek berimbal hasil stabil.`
          : `Karena portofolio belum memegang ${symbol}, keputusan defensif berarti menahan kas untuk menghindari entry di fase high-volatility clustering.`,
      executionPlan:
        trimDelta > 0
          ? `Jual parsial senilai ~${formatCompactIDR((trimDelta / 100) * totalValueIdr)} ke kas RDN tanpa melepas seluruh posisi inti.`
          : `Pertahankan kas RDN ${cashWeightPct}% hingga GARCH conditional volatility turun kembali di bawah ${uncondVol}%.`,
      riskTradeOff: `Mengurangi potensi profit jika ${symbol} langsung reli tajam (opportunity cost), tetapi memangkas risiko drawdown ekstrem.`,
      impact: buildOptionImpact(weightsTrim, trimDelta > 0 ? 'SELL' : 'HOLD', trimDelta),
    },
    {
      id: 'DEFENSIVE_CASH_HEDGE',
      title: 'Perkuat Penyangga Kas / SBN Pendek (Target ≥ 25% Cash Buffer)',
      shortActionLabel: 'Naikkan Kas Buffer ≥ 25%',
      suitability: defSuit.s,
      suitabilityLabel: defSuit.label,
      rationale: `Mengurangi eksposur ekuitas menyeluruh secara proporsional untuk meredam risiko ruin drawdown (${mcRuinProb}%) dan menciptakan fleksibilitas beli saat terjadi diskon pasar.`,
      executionPlan: `Naikkan porsi kas RDN / pasar uang dari ${cashWeightPct}% menjadi ${targetCashDef}% (rotasi pro-rata ~${formatCompactIDR((defTradeDelta / 100) * totalValueIdr)}).`,
      riskTradeOff: `Menekan expected return nominal jangka panjang bila pasar berada dalam tren bull berkepanjangan.`,
      impact: buildOptionImpact(weightsDef, defTradeDelta > 0.2 ? 'SELL' : 'HOLD', defTradeDelta),
    },
  ];

  // Put recommended option first for crisp scannability
  options.sort((a, b) => {
    if (a.id === recommendedOptionId) return -1;
    if (b.id === recommendedOptionId) return 1;
    return 0;
  });

  const recOpt = options[0];
  const executiveHeadline =
    overallPosture === 'OFFENSIVE_ACCUMULATE'
      ? `${symbol}: Momentum & Probabilitas Mendukung Akumulasi Terukur`
      : overallPosture === 'DEFENSIVE_TRIM'
        ? `${symbol}: Rezim Volatilitas Meningkat — Prioritaskan Proteksi Risk Budget`
        : overallPosture === 'WAIT_CONFIRMATION'
          ? `${symbol}: Tahan Entry Agresif Hingga Volatilitas GARCH Mereda`
          : `${symbol}: Pertahankan Keseimbangan Bobot Berbasis Volatilitas`;

  const executiveSummary =
    `${symbol} mencatat annualized volatility ${annVol}% (GARCH cond. ${condVol}%) dengan Beta ${betaVsIhsg} terhadap IHSG dan probabilitas Bayesian return positif ${probPosBayes}%. ` +
    `Opsi paling selaras untuk ${portfolioName} saat ini adalah "${recOpt.shortActionLabel}", yang diproyeksikan menggeser volatilitas portofolio dari ${recOpt.impact.portfolioVolBeforePct}% menjadi ${recOpt.impact.portfolioVolAfterPct}% dengan peluang target kekayaan ${recOpt.impact.goalProbAfterPct}%.`;

  const stages: NarrativeStage[] = [
    {
      id: 'descriptive',
      stepNumber: '01',
      title: 'Descriptive Analysis — Kondisi & Profil Statistik Aktual',
      subtitle: 'What happened in the observed market window & current portfolio allocation',
      headline: `${symbol} membukukan annualized return ${annRet >= 0 ? '+' : ''}${annRet}% dengan volatilitas ${annVol}%/thn.`,
      paragraphs: descParagraphs,
      evidenceMetrics: [
        {
          label: 'Annualized Return',
          value: `${annRet >= 0 ? '+' : ''}${annRet}%`,
          tone: annRet >= 0 ? 'positive' : 'negative',
        },
        {
          label: 'Realized Volatility',
          value: `${annVol}% p.a.`,
          tone: annVol > 32 ? 'warning' : 'neutral',
        },
        {
          label: 'Skew / Excess Kurtosis',
          value: jbStats ? `${jbStats.skewness} / ${jbStats.excessKurtosis}` : 'N/A',
          tone: isFatTail ? 'warning' : 'neutral',
        },
        {
          label: 'Bobot di Portofolio',
          value: hasPortfolioContext ? `${currentAssetWeightPct}% (${formatCompactIDR((totalValueIdr * currentAssetWeightPct) / 100)})` : '0% (Watchlist)',
        },
      ],
      persuasiveTakeaway: isFatTail
        ? 'Singkatnya, pergerakan harga historis tidak mengikuti kurva lonceng normal murni — ekor koreksi dan reli ekstrem muncul lebih sering sehingga sizing posisi wajib disiplin.'
        : 'Singkatnya, distribusi return tergolong cukup rapi dan simetris sehingga parameter risk-return klasik dapat bekerja relatif stabil.',
    },
    {
      id: 'diagnostic',
      stepNumber: '02',
      title: 'Diagnostic Analysis — Akar Penggerak, Beta & Rezim Volatilitas',
      subtitle: 'Why volatility clusters, how closely it tracks IHSG, and whether memory persists',
      headline: `Beta IHSG = ${betaVsIhsg} · GARCH Vol Bersyarat = ${condVol}% · Rezim Markov: ${markovResult?.currentRegimeLabel ?? 'N/A'}.`,
      paragraphs: diagParagraphs,
      evidenceMetrics: [
        {
          label: 'OLS Beta / R² vs IHSG',
          value: olsResult ? `β=${olsResult.beta} · R²=${olsResult.rSquared}` : 'N/A',
        },
        {
          label: 'GARCH(1,1) Cond. Vol',
          value: garchResult ? `${condVol}% (Pers. ${garchResult.persistence})` : 'N/A',
          tone: volSpikeRatio >= 1.2 ? 'warning' : 'positive',
        },
        {
          label: 'ADF Stationarity / Ljung-Box',
          value: adfReturns
            ? `${adfReturns.isStationary5Pct ? 'Return Stasioner' : 'Unit Root'} · ${acfPacf?.hasSignificantAutocorrelation ? 'Ada Autokorelasi' : 'White Noise'}`
            : 'N/A',
        },
        {
          label: 'Markov High-Vol / Hurst H',
          value: markovResult
            ? `${markovResult.currentHighVolProbPct}% High-Vol · H=${hurst.toFixed(2)}`
            : 'N/A',
          tone: isHighVolRegime ? 'warning' : 'positive',
        },
      ],
      persuasiveTakeaway: isHighVolRegime
        ? 'Intinya, fase volatility clustering sedang menyala — bukan waktu yang ideal untuk all-in sekaligus karena guncangan harian cenderung membawa lanjutan volatilitas.'
        : 'Intinya, tidak terlihat anomali turbulensi yang memicu kepanikan rezim; risiko saat ini mayoritas berasal dari pergerakan normal pasar.',
    },
    {
      id: 'predictive',
      stepNumber: '03',
      title: 'Predictive Analysis — Proyeksi Skenario, Probabilitas & Tail Risk',
      subtitle: 'Forward scenario envelopes across Bayesian, Stochastic SDE, and Multivariate Monte Carlo',
      headline: `Bayesian Posterior ${postMeanBayes}%/thn · Prob. Target Kekayaan ${mcGoalProb}% · Risiko Ruin ${mcRuinProb}%.`,
      paragraphs: predParagraphs,
      evidenceMetrics: [
        {
          label: 'Bayesian Posterior Return',
          value: bayesResult ? `${bayesResult.posteriorMeanAnnualPct}% p.a.` : 'N/A',
          tone: (bayesResult?.posteriorMeanAnnualPct ?? 0) > 6 ? 'positive' : 'warning',
        },
        {
          label: `SDE ${stochSim.process} Median`,
          value: `${stochP50.toLocaleString('id-ID')} (${stochSim.probAboveInitialPct}% ≥ S0)`,
        },
        {
          label: 'MC Median Kekayaan (Riil)',
          value: formatCompactIDR(mcResult.terminalMedianReal),
          tone: 'positive',
        },
        {
          label: 'Peluang Target / Risiko Ruin',
          value: `${mcGoalProb}% / ${mcRuinProb}%`,
          tone: mcRuinProb > 30 ? 'negative' : 'positive',
        },
      ],
      persuasiveTakeaway:
        mcRuinProb > 30
          ? 'Pesan prediktifnya jelas: tanpa perbaikan diversifikasi atau kas penyangga, probabilitas menyentuh drawdown dalam (> batas toleransi) cukup tinggi dalam jangka panjang.'
          : 'Pesan prediktifnya konstruktif: lintasan jangka panjang masih menjaga keseimbangan sehat antara pertumbuhan nilai riil dan ketahanan terhadap skenario stres.',
    },
    {
      id: 'prescriptive',
      stepNumber: '04',
      title: 'Prescriptive Analysis — Keputusan Strategis & Aksi Eksekusi',
      subtitle: 'Actionable portfolio recommendations calibrated to your risk budget',
      headline: `${postureTitle} — Pilihan Terbaik: ${recOpt.shortActionLabel}`,
      paragraphs: prescParagraphs,
      evidenceMetrics: [
        {
          label: 'Postur Rekomendasi',
          value: recOpt.shortActionLabel,
          tone: overallPosture === 'DEFENSIVE_TRIM' ? 'warning' : 'positive',
        },
        {
          label: 'Nilai Eksekusi Estimasi',
          value: formatCompactIDR(recOpt.impact.estimatedTradeValueIdr),
        },
        {
          label: 'Dampak Vol Portofolio',
          value: `${recOpt.impact.portfolioVolBeforePct}% → ${recOpt.impact.portfolioVolAfterPct}% (${recOpt.impact.portfolioVolDeltaPct >= 0 ? '+' : ''}${recOpt.impact.portfolioVolDeltaPct}%)`,
          tone: recOpt.impact.portfolioVolDeltaPct <= 0 ? 'positive' : 'warning',
        },
        {
          label: 'Peluang Target Pasca-Aksi',
          value: `${recOpt.impact.goalProbBeforePct}% → ${recOpt.impact.goalProbAfterPct}%`,
          tone: recOpt.impact.goalProbAfterPct >= recOpt.impact.goalProbBeforePct ? 'positive' : 'neutral',
        },
      ],
      persuasiveTakeaway: `Pilih salah satu dari 4 opsi strategi di bawah untuk langsung melihat simulasi dampak terukur terhadap bobot portofolio, volatilitas, beta, dan peluang tujuan finansial Anda.`,
    },
  ];

  return {
    symbol,
    generatedAtIso: new Date().toISOString(),
    overallPosture,
    postureTitle,
    executiveHeadline,
    executiveSummary,
    recommendedOptionId,
    hasPortfolioContext,
    portfolioName,
    portfolioTotalValueIdr: totalValueIdr,
    currentHoldingWeightPct: currentAssetWeightPct,
    stages,
    options,
    provenanceDisclaimer:
      'Narasi disintesis secara deterministik dari data historis harga & rasio BEI (MODEL_BASED), simulasi Monte Carlo/Stochastic (SIMULATED), dan model Bayesian/Markov/Hurst (EXPERIMENTAL_RESEARCH). Dampak portofolio adalah estimasi analitis sebelum biaya broker.',
  };
}

export function exportNarrativeAsMarkdown(report: QuantNarrativeReport, selectedOption?: QuantDecisionOption): string {
  const chosen = selectedOption ?? report.options[0];
  const lines: string[] = [
    `# Narrative Quant Analysis — ${report.symbol}`,
    `Portofolio: ${report.portfolioName} (${formatIDR(report.portfolioTotalValueIdr)})`,
    `Kesimpulan Utama: ${report.executiveHeadline}`,
    ``,
    report.executiveSummary,
    ``,
    ...report.stages.flatMap((st) => [
      `## ${st.stepNumber}. ${st.title}`,
      `**${st.headline}**`,
      ...st.paragraphs,
      `_Intisari: ${st.persuasiveTakeaway}_`,
      ``,
    ]),
    `## Pilihan Keputusan & Dampak Portofolio (${chosen.title})`,
    `- Rekomendasi: ${chosen.rationale}`,
    `- Rencana Eksekusi: ${chosen.executionPlan}`,
    `- Trade-off Risiko: ${chosen.riskTradeOff}`,
    `- Dampak Bobot ${report.symbol}: ${chosen.impact.assetWeightBeforePct}% -> ${chosen.impact.assetWeightAfterPct}%`,
    `- Dampak Kas RDN: ${chosen.impact.cashWeightBeforePct}% -> ${chosen.impact.cashWeightAfterPct}%`,
    `- Dampak Volatilitas Portofolio: ${chosen.impact.portfolioVolBeforePct}% -> ${chosen.impact.portfolioVolAfterPct}%`,
    `- Dampak Peluang Target Kekayaan: ${chosen.impact.goalProbBeforePct}% -> ${chosen.impact.goalProbAfterPct}%`,
    ``,
    `Catatan: ${report.provenanceDisclaimer}`,
  ];
  return lines.join('\n');
}
