import { normalCdf, normalPdf } from './quantModels.ts';

// ============================================================================
// MOD 06 — FIXED INCOME, SBN YIELD CURVE, BOND PRICING, DURATION & LADDER
// ============================================================================

export interface YieldCurvePoint {
  tenorYears: number;
  label: string;
  yieldPct: number;
}

export const DEFAULT_SBN_CURVE_POINTS: YieldCurvePoint[] = [
  { tenorYears: 0.25, label: '3M SPN', yieldPct: 5.75 },
  { tenorYears: 1, label: '1Y SBN', yieldPct: 6.15 },
  { tenorYears: 2, label: '2Y SBN', yieldPct: 6.32 },
  { tenorYears: 5, label: '5Y FR', yieldPct: 6.55 },
  { tenorYears: 10, label: '10Y FR', yieldPct: 6.78 },
  { tenorYears: 15, label: '15Y FR', yieldPct: 6.92 },
  { tenorYears: 20, label: '20Y FR', yieldPct: 7.02 },
  { tenorYears: 30, label: '30Y FR', yieldPct: 7.12 },
];

export const DEFAULT_UST_CURVE_POINTS: YieldCurvePoint[] = [
  { tenorYears: 0.25, label: '3M UST', yieldPct: 4.52 },
  { tenorYears: 1, label: '1Y UST', yieldPct: 4.31 },
  { tenorYears: 2, label: '2Y UST', yieldPct: 4.18 },
  { tenorYears: 5, label: '5Y UST', yieldPct: 4.12 },
  { tenorYears: 10, label: '10Y UST', yieldPct: 4.26 },
  { tenorYears: 20, label: '20Y UST', yieldPct: 4.54 },
  { tenorYears: 30, label: '30Y UST', yieldPct: 4.46 },
];

export function fitNelsonSiegelCurve(
  points: YieldCurvePoint[],
  lambda = 0.609
): {
  beta0: number;
  beta1: number;
  beta2: number;
  evaluated: Array<{ tenorYears: number; label: string; marketYieldPct: number | null; nelsonSiegelPct: number }>;
} {
  // Linear OLS fit of y(t) = b0 + b1 * ((1 - e^{-lt})/(lt)) + b2 * ((1 - e^{-lt})/(lt) - e^{-lt})
  const n = points.length;
  const rows = points.map((p) => {
    const t = Math.max(0.05, p.tenorYears);
    const lt = lambda * t;
    const f1 = (1 - Math.exp(-lt)) / lt;
    const f2 = f1 - Math.exp(-lt);
    return { x: [1, f1, f2], y: p.yieldPct };
  });

  // 3x3 normal equations
  const XtX = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const Xty = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let r = 0; r < n; r++) s += rows[r].x[i] * rows[r].x[j];
      XtX[i][j] = s + (i === j ? 1e-8 : 0);
    }
    let sy = 0;
    for (let r = 0; r < n; r++) sy += rows[r].x[i] * rows[r].y;
    Xty[i] = sy;
  }

  // Gaussian elimination 3x3
  const M = XtX.map((row, i) => [...row, Xty[i]]);
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    const d = M[col][col] || 1;
    for (let c = col; c <= 3; c++) M[col][c] /= d;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let c = col; c <= 3; c++) M[r][c] -= f * M[col][c];
    }
  }
  const beta0 = M[0][3];
  const beta1 = M[1][3];
  const beta2 = M[2][3];

  const evalTenors = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30];
  const ptMap = new Map(points.map((p) => [p.tenorYears, p.yieldPct]));
  const evaluated = evalTenors.map((t) => {
    const lt = lambda * t;
    const f1 = (1 - Math.exp(-lt)) / lt;
    const f2 = f1 - Math.exp(-lt);
    const ns = beta0 + beta1 * f1 + beta2 * f2;
    return {
      tenorYears: t,
      label: t < 1 ? `${Math.round(t * 12)}M` : `${t}Y`,
      marketYieldPct: ptMap.get(t) ?? null,
      nelsonSiegelPct: Number(ns.toFixed(3)),
    };
  });

  return {
    beta0: Number(beta0.toFixed(3)),
    beta1: Number(beta1.toFixed(3)),
    beta2: Number(beta2.toFixed(3)),
    evaluated,
  };
}

export interface BondInput {
  faceValue: number;
  couponRatePct: number;
  yearsToMaturity: number;
  frequency: 1 | 2 | 4; // 2 = semi-annual (standard SBN FR)
  yieldToMaturityPct: number;
  marketPriceOverride?: number | null;
  callPrice?: number | null;
  yearsToCall?: number | null;
  benchmarkYieldPct?: number; // e.g., SBN yield of matching tenor
}

export interface BondCashflowItem {
  period: number;
  year: number;
  cashflow: number;
  pv: number;
  weightPct: number;
}

export interface BondAnalyticsResult {
  dirtyPrice: number;
  cleanPricePctOfPar: number;
  currentYieldPct: number;
  ytmPct: number;
  ytcPct: number | null;
  macaulayDurationYears: number;
  modifiedDurationYears: number;
  effectiveDurationYears: number;
  convexity: number;
  dv01Per100Par: number;
  dv01FullFace: number;
  creditSpreadBps: number | null;
  priceAtMinus100bps: number;
  priceAtPlus100bps: number;
  cashflows: BondCashflowItem[];
}

export function priceBondFromYield(
  faceValue: number,
  couponRatePct: number,
  yearsToMaturity: number,
  frequency: 1 | 2 | 4,
  ytmPct: number
): number {
  const n = Math.max(1, Math.round(yearsToMaturity * frequency));
  const c = (faceValue * (couponRatePct / 100)) / frequency;
  const r = Math.max(-0.049, ytmPct / 100 / frequency);
  let pv = 0;
  for (let t = 1; t <= n; t++) {
    const cf = t === n ? c + faceValue : c;
    pv += cf / Math.pow(1 + r, t);
  }
  return pv;
}

export function solveBondYTM(
  faceValue: number,
  couponRatePct: number,
  yearsToMaturity: number,
  frequency: 1 | 2 | 4,
  targetPrice: number
): number {
  let lo = -2.0;
  let hi = 45.0;
  for (let i = 0; i < 65; i++) {
    const mid = (lo + hi) / 2;
    const p = priceBondFromYield(faceValue, couponRatePct, yearsToMaturity, frequency, mid);
    if (Math.abs(p - targetPrice) < 1e-5) return Number(mid.toFixed(4));
    if (p > targetPrice) lo = mid;
    else hi = mid;
  }
  return Number(((lo + hi) / 2).toFixed(4));
}

export function computeBondAnalytics(input: BondInput): BondAnalyticsResult {
  const face = Math.max(100, input.faceValue);
  const freq = input.frequency;
  const n = Math.max(1, Math.round(input.yearsToMaturity * freq));
  const c = (face * (input.couponRatePct / 100)) / freq;

  const ytmPct =
    input.marketPriceOverride && input.marketPriceOverride > 0
      ? solveBondYTM(face, input.couponRatePct, input.yearsToMaturity, freq, input.marketPriceOverride)
      : input.yieldToMaturityPct;

  const r = ytmPct / 100 / freq;
  const price = priceBondFromYield(face, input.couponRatePct, input.yearsToMaturity, freq, ytmPct);

  let macWeightedSum = 0;
  let convSum = 0;
  const cashflows: BondCashflowItem[] = [];

  for (let t = 1; t <= n; t++) {
    const cf = t === n ? c + face : c;
    const pv = cf / Math.pow(1 + r, t);
    const tYears = t / freq;
    macWeightedSum += tYears * pv;
    convSum += (pv * t * (t + 1)) / Math.pow(1 + r, 2);
    cashflows.push({
      period: t,
      year: Number(tYears.toFixed(2)),
      cashflow: Number(cf.toFixed(2)),
      pv: Number(pv.toFixed(2)),
      weightPct: Number(((pv / Math.max(1e-6, price)) * 100).toFixed(2)),
    });
  }

  const macDur = macWeightedSum / Math.max(1e-6, price);
  const modDur = macDur / (1 + r);
  const convexity = convSum / (Math.max(1e-6, price) * freq * freq);

  const dy = 0.0025; // 25 bps for effective duration
  const pDown = priceBondFromYield(face, input.couponRatePct, input.yearsToMaturity, freq, ytmPct - dy * 100);
  const pUp = priceBondFromYield(face, input.couponRatePct, input.yearsToMaturity, freq, ytmPct + dy * 100);
  const effDur = (pDown - pUp) / (2 * price * dy);

  const dv01FullFace = (modDur * price) / 10000;
  const dv01Per100 = (modDur * ((price / face) * 100)) / 10000;

  let ytcPct: number | null = null;
  if (input.callPrice && input.callPrice > 0 && input.yearsToCall && input.yearsToCall > 0 && input.yearsToCall < input.yearsToMaturity) {
    // Solve YTC using call price redemption at yearsToCall
    const nc = Math.max(1, Math.round(input.yearsToCall * freq));
    let lo = -2;
    let hi = 45;
    for (let i = 0; i < 55; i++) {
      const mid = (lo + hi) / 2;
      const rc = mid / 100 / freq;
      let pvc = 0;
      for (let t = 1; t <= nc; t++) {
        pvc += (t === nc ? c + input.callPrice : c) / Math.pow(1 + rc, t);
      }
      if (pvc > price) lo = mid;
      else hi = mid;
    }
    ytcPct = Number(((lo + hi) / 2).toFixed(3));
  }

  const priceMinus100 = priceBondFromYield(face, input.couponRatePct, input.yearsToMaturity, freq, ytmPct - 1.0);
  const pricePlus100 = priceBondFromYield(face, input.couponRatePct, input.yearsToMaturity, freq, ytmPct + 1.0);

  return {
    dirtyPrice: Number(price.toFixed(2)),
    cleanPricePctOfPar: Number(((price / face) * 100).toFixed(3)),
    currentYieldPct: Number((((face * (input.couponRatePct / 100)) / Math.max(1e-6, price)) * 100).toFixed(3)),
    ytmPct: Number(ytmPct.toFixed(3)),
    ytcPct,
    macaulayDurationYears: Number(macDur.toFixed(3)),
    modifiedDurationYears: Number(modDur.toFixed(3)),
    effectiveDurationYears: Number(effDur.toFixed(3)),
    convexity: Number(convexity.toFixed(2)),
    dv01Per100Par: Number(dv01Per100.toFixed(4)),
    dv01FullFace: Number(dv01FullFace.toFixed(2)),
    creditSpreadBps:
      input.benchmarkYieldPct !== undefined ? Math.round((ytmPct - input.benchmarkYieldPct) * 100) : null,
    priceAtMinus100bps: Number(priceMinus100.toFixed(2)),
    priceAtPlus100bps: Number(pricePlus100.toFixed(2)),
    cashflows,
  };
}

export interface BondLadderRung {
  maturityYear: number;
  principalAllocated: number;
  couponRatePct: number;
  yieldPct: number;
  annualCouponIncome: number;
  modifiedDuration: number;
}

export function buildBondLadderSchedule(params: {
  totalCapital: number;
  minYears: number;
  maxYears: number;
  curvePoints: YieldCurvePoint[];
}): {
  rungs: BondLadderRung[];
  blendedYieldPct: number;
  portfolioDurationYears: number;
  totalAnnualIncome: number;
} {
  const minY = Math.max(1, Math.round(params.minYears));
  const maxY = Math.max(minY, Math.min(20, Math.round(params.maxYears)));
  const count = maxY - minY + 1;
  const allocPerRung = params.totalCapital / count;

  const interpYield = (yr: number): number => {
    const sorted = [...params.curvePoints].sort((a, b) => a.tenorYears - b.tenorYears);
    if (sorted.length === 0) return 6.5;
    if (yr <= sorted[0].tenorYears) return sorted[0].yieldPct;
    if (yr >= sorted[sorted.length - 1].tenorYears) return sorted[sorted.length - 1].yieldPct;
    for (let i = 1; i < sorted.length; i++) {
      if (yr <= sorted[i].tenorYears) {
        const w = (yr - sorted[i - 1].tenorYears) / (sorted[i].tenorYears - sorted[i - 1].tenorYears);
        return sorted[i - 1].yieldPct + w * (sorted[i].yieldPct - sorted[i - 1].yieldPct);
      }
    }
    return sorted[sorted.length - 1].yieldPct;
  };

  const rungs: BondLadderRung[] = [];
  let sumYield = 0;
  let sumDur = 0;
  let sumInc = 0;

  for (let y = minY; y <= maxY; y++) {
    const yld = interpYield(y);
    const analytics = computeBondAnalytics({
      faceValue: allocPerRung,
      couponRatePct: yld,
      yearsToMaturity: y,
      frequency: 2,
      yieldToMaturityPct: yld,
    });
    const inc = allocPerRung * (yld / 100);
    sumYield += yld;
    sumDur += analytics.modifiedDurationYears;
    sumInc += inc;
    rungs.push({
      maturityYear: y,
      principalAllocated: Math.round(allocPerRung),
      couponRatePct: Number(yld.toFixed(2)),
      yieldPct: Number(yld.toFixed(2)),
      annualCouponIncome: Math.round(inc),
      modifiedDuration: analytics.modifiedDurationYears,
    });
  }

  return {
    rungs,
    blendedYieldPct: Number((sumYield / count).toFixed(2)),
    portfolioDurationYears: Number((sumDur / count).toFixed(2)),
    totalAnnualIncome: Math.round(sumInc),
  };
}

// ============================================================================
// MOD 15 — OPTIONS & DERIVATIVES ANALYTICS (BLACK-SCHOLES, CRR BINOMIAL, GREEKS, IV, STRATEGIES, FUTURES)
// ============================================================================

export type OptionType = 'CALL' | 'PUT';

export interface OptionInput {
  type: OptionType;
  spot: number;
  strike: number;
  timeYears: number; // T > 0
  riskFreeRatePct: number;
  dividendYieldPct: number;
  volatilityPct: number;
}

export interface OptionPricingResult {
  price: number;
  callPrice: number;
  putPrice: number;
  parityResidual: number; // C - P - (S*e^{-qT} - K*e^{-rT})
  intrinsicValue: number;
  timeValue: number;
  delta: number;
  gamma: number;
  thetaPerDay: number;
  vegaPer1PctIv: number;
  rhoPer1PctRate: number;
  d1: number;
  d2: number;
}

export function priceBlackScholesWithGreeks(input: OptionInput): OptionPricingResult {
  const S = Math.max(1e-4, input.spot);
  const K = Math.max(1e-4, input.strike);
  const T = Math.max(1e-5, input.timeYears);
  const r = input.riskFreeRatePct / 100;
  const q = input.dividendYieldPct / 100;
  const sigma = Math.max(1e-4, input.volatilityPct / 100);

  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  const discR = Math.exp(-r * T);
  const discQ = Math.exp(-q * T);

  const callPrice = S * discQ * normalCdf(d1) - K * discR * normalCdf(d2);
  const putPrice = K * discR * normalCdf(-d2) - S * discQ * normalCdf(-d1);
  const price = input.type === 'CALL' ? callPrice : putPrice;

  const intrinsicValue = input.type === 'CALL' ? Math.max(0, S - K) : Math.max(0, K - S);
  const timeValue = Math.max(0, price - intrinsicValue);

  const nd1 = normalPdf(d1);
  const delta = input.type === 'CALL' ? discQ * normalCdf(d1) : discQ * (normalCdf(d1) - 1);
  const gamma = (discQ * nd1) / (S * sigma * sqrtT);
  const vegaPer1Pct = (S * discQ * nd1 * sqrtT) / 100;

  const thetaCommon = -(S * discQ * nd1 * sigma) / (2 * sqrtT);
  const thetaAnnual =
    input.type === 'CALL'
      ? thetaCommon - r * K * discR * normalCdf(d2) + q * S * discQ * normalCdf(d1)
      : thetaCommon + r * K * discR * normalCdf(-d2) - q * S * discQ * normalCdf(-d1);
  const thetaPerDay = thetaAnnual / 365;

  const rhoPer1Pct =
    input.type === 'CALL'
      ? (K * T * discR * normalCdf(d2)) / 100
      : (-K * T * discR * normalCdf(-d2)) / 100;

  const parityResidual = callPrice - putPrice - (S * discQ - K * discR);

  return {
    price: Number(price.toFixed(4)),
    callPrice: Number(callPrice.toFixed(4)),
    putPrice: Number(putPrice.toFixed(4)),
    parityResidual: Number(parityResidual.toFixed(6)),
    intrinsicValue: Number(intrinsicValue.toFixed(4)),
    timeValue: Number(timeValue.toFixed(4)),
    delta: Number(delta.toFixed(4)),
    gamma: Number(gamma.toFixed(6)),
    thetaPerDay: Number(thetaPerDay.toFixed(4)),
    vegaPer1PctIv: Number(vegaPer1Pct.toFixed(4)),
    rhoPer1PctRate: Number(rhoPer1Pct.toFixed(4)),
    d1: Number(d1.toFixed(4)),
    d2: Number(d2.toFixed(4)),
  };
}

export function solveImpliedVolatility(params: {
  type: OptionType;
  marketOptionPrice: number;
  spot: number;
  strike: number;
  timeYears: number;
  riskFreeRatePct: number;
  dividendYieldPct: number;
}): { impliedVolPct: number | null; converged: boolean; reason?: string } {
  const target = params.marketOptionPrice;
  const intrinsic =
    params.type === 'CALL'
      ? Math.max(0, params.spot * Math.exp((-params.dividendYieldPct / 100) * params.timeYears) - params.strike * Math.exp((-params.riskFreeRatePct / 100) * params.timeYears))
      : Math.max(0, params.strike * Math.exp((-params.riskFreeRatePct / 100) * params.timeYears) - params.spot * Math.exp((-params.dividendYieldPct / 100) * params.timeYears));

  if (target <= intrinsic + 1e-4) {
    return {
      impliedVolPct: null,
      converged: false,
      reason: 'Harga opsi pasar di bawah nilai intrinsik (arbitrage boundary).',
    };
  }

  let lo = 0.5;
  let hi = 300;
  let sigma = 30;
  for (let i = 0; i < 50; i++) {
    const res = priceBlackScholesWithGreeks({
      type: params.type,
      spot: params.spot,
      strike: params.strike,
      timeYears: params.timeYears,
      riskFreeRatePct: params.riskFreeRatePct,
      dividendYieldPct: params.dividendYieldPct,
      volatilityPct: sigma,
    });
    const diff = res.price - target;
    if (Math.abs(diff) < 1e-4) {
      return { impliedVolPct: Number(sigma.toFixed(2)), converged: true };
    }
    if (diff > 0) hi = sigma;
    else lo = sigma;

    // Newton step if vega is well-behaved, else bisection
    const vegaRaw = res.vegaPer1PctIv; // change per 1% vol
    if (vegaRaw > 1e-5) {
      const candidate = sigma - diff / vegaRaw;
      sigma = candidate > lo && candidate < hi ? candidate : (lo + hi) / 2;
    } else {
      sigma = (lo + hi) / 2;
    }
  }
  return { impliedVolPct: Number(((lo + hi) / 2).toFixed(2)), converged: true };
}

export function priceBinomialTreeCRR(
  input: OptionInput & { steps: number; exerciseStyle: 'EUROPEAN' | 'AMERICAN' }
): { price: number; u: number; d: number; riskNeutralProb: number; earlyExercisePremium: number } {
  const N = Math.max(5, Math.min(200, Math.round(input.steps)));
  const T = Math.max(1e-4, input.timeYears);
  const dt = T / N;
  const r = input.riskFreeRatePct / 100;
  const q = input.dividendYieldPct / 100;
  const sigma = Math.max(1e-4, input.volatilityPct / 100);

  const u = Math.exp(sigma * Math.sqrt(dt));
  const d = 1 / u;
  const p = (Math.exp((r - q) * dt) - d) / (u - d);
  const disc = Math.exp(-r * dt);

  const evalTree = (american: boolean): number => {
    const vals = new Array(N + 1);
    for (let j = 0; j <= N; j++) {
      const sT = input.spot * Math.pow(u, N - j) * Math.pow(d, j);
      vals[j] = input.type === 'CALL' ? Math.max(0, sT - input.strike) : Math.max(0, input.strike - sT);
    }
    for (let step = N - 1; step >= 0; step--) {
      for (let j = 0; j <= step; j++) {
        const cont = disc * (p * vals[j] + (1 - p) * vals[j + 1]);
        if (american) {
          const sNode = input.spot * Math.pow(u, step - j) * Math.pow(d, j);
          const intr = input.type === 'CALL' ? Math.max(0, sNode - input.strike) : Math.max(0, input.strike - sNode);
          vals[j] = Math.max(cont, intr);
        } else {
          vals[j] = cont;
        }
      }
    }
    return vals[0];
  };

  const euro = evalTree(false);
  const amer = evalTree(true);
  const chosen = input.exerciseStyle === 'AMERICAN' ? amer : euro;

  return {
    price: Number(chosen.toFixed(4)),
    u: Number(u.toFixed(4)),
    d: Number(d.toFixed(4)),
    riskNeutralProb: Number(p.toFixed(4)),
    earlyExercisePremium: Number(Math.max(0, amer - euro).toFixed(4)),
  };
}

export interface OptionStrategyLeg {
  label: string;
  instrument: 'CALL' | 'PUT' | 'STOCK';
  side: 1 | -1; // +1 Long, -1 Short
  quantity: number;
  strike: number;
}

export type OptionStrategyPresetId =
  | 'LONG_CALL'
  | 'LONG_PUT'
  | 'COVERED_CALL'
  | 'BULL_CALL_SPREAD'
  | 'STRADDLE'
  | 'STRANGLE'
  | 'IRON_CONDOR';

export function buildOptionStrategyPreset(preset: OptionStrategyPresetId, spot: number): OptionStrategyLeg[] {
  const kAtm = Math.round(spot);
  const step = Math.max(10, Math.round(spot * 0.05));
  switch (preset) {
    case 'LONG_CALL':
      return [{ label: 'Long ATM Call', instrument: 'CALL', side: 1, quantity: 1, strike: kAtm }];
    case 'LONG_PUT':
      return [{ label: 'Long ATM Put', instrument: 'PUT', side: 1, quantity: 1, strike: kAtm }];
    case 'COVERED_CALL':
      return [
        { label: 'Long Saham Dasar', instrument: 'STOCK', side: 1, quantity: 1, strike: spot },
        { label: 'Short OTM Call', instrument: 'CALL', side: -1, quantity: 1, strike: kAtm + step },
      ];
    case 'BULL_CALL_SPREAD':
      return [
        { label: 'Long Lower Call', instrument: 'CALL', side: 1, quantity: 1, strike: kAtm },
        { label: 'Short Upper Call', instrument: 'CALL', side: -1, quantity: 1, strike: kAtm + step },
      ];
    case 'STRADDLE':
      return [
        { label: 'Long ATM Call', instrument: 'CALL', side: 1, quantity: 1, strike: kAtm },
        { label: 'Long ATM Put', instrument: 'PUT', side: 1, quantity: 1, strike: kAtm },
      ];
    case 'STRANGLE':
      return [
        { label: 'Long OTM Call', instrument: 'CALL', side: 1, quantity: 1, strike: kAtm + step },
        { label: 'Long OTM Put', instrument: 'PUT', side: 1, quantity: 1, strike: kAtm - step },
      ];
    case 'IRON_CONDOR':
      return [
        { label: 'Long Far Put', instrument: 'PUT', side: 1, quantity: 1, strike: kAtm - 2 * step },
        { label: 'Short Near Put', instrument: 'PUT', side: -1, quantity: 1, strike: kAtm - step },
        { label: 'Short Near Call', instrument: 'CALL', side: -1, quantity: 1, strike: kAtm + step },
        { label: 'Long Far Call', instrument: 'CALL', side: 1, quantity: 1, strike: kAtm + 2 * step },
      ];
  }
}

export function evaluateOptionStrategy(params: {
  legs: OptionStrategyLeg[];
  spot: number;
  timeYears: number;
  riskFreeRatePct: number;
  dividendYieldPct: number;
  volatilityPct: number;
}): {
  netPremiumCost: number;
  netDelta: number;
  netGamma: number;
  netThetaPerDay: number;
  netVegaPer1Pct: number;
  maxProfit: number;
  maxLoss: number;
  payoffCurve: Array<{ spotAtExpiry: number; payoff: number }>;
} {
  let netCost = 0;
  let netDelta = 0;
  let netGamma = 0;
  let netTheta = 0;
  let netVega = 0;

  const legCost = params.legs.map((leg) => {
    if (leg.instrument === 'STOCK') {
      netCost += leg.side * leg.quantity * params.spot;
      netDelta += leg.side * leg.quantity;
      return params.spot;
    }
    const g = priceBlackScholesWithGreeks({
      type: leg.instrument,
      spot: params.spot,
      strike: leg.strike,
      timeYears: params.timeYears,
      riskFreeRatePct: params.riskFreeRatePct,
      dividendYieldPct: params.dividendYieldPct,
      volatilityPct: params.volatilityPct,
    });
    netCost += leg.side * leg.quantity * g.price;
    netDelta += leg.side * leg.quantity * g.delta;
    netGamma += leg.side * leg.quantity * g.gamma;
    netTheta += leg.side * leg.quantity * g.thetaPerDay;
    netVega += leg.side * leg.quantity * g.vegaPer1PctIv;
    return g.price;
  });

  const minS = Math.max(1, params.spot * 0.65);
  const maxS = params.spot * 1.35;
  const pts = 41;
  const payoffCurve: Array<{ spotAtExpiry: number; payoff: number }> = [];
  let maxProfit = -Infinity;
  let maxLoss = Infinity;

  for (let i = 0; i < pts; i++) {
    const sExp = minS + ((maxS - minS) * i) / (pts - 1);
    let pnl = 0;
    params.legs.forEach((leg, idx) => {
      if (leg.instrument === 'STOCK') {
        pnl += leg.side * leg.quantity * (sExp - params.spot);
      } else {
        const intr = leg.instrument === 'CALL' ? Math.max(0, sExp - leg.strike) : Math.max(0, leg.strike - sExp);
        pnl += leg.side * leg.quantity * (intr - legCost[idx]);
      }
    });
    if (pnl > maxProfit) maxProfit = pnl;
    if (pnl < maxLoss) maxLoss = pnl;
    payoffCurve.push({ spotAtExpiry: Number(sExp.toFixed(1)), payoff: Number(pnl.toFixed(2)) });
  }

  return {
    netPremiumCost: Number(netCost.toFixed(2)),
    netDelta: Number(netDelta.toFixed(3)),
    netGamma: Number(netGamma.toFixed(5)),
    netThetaPerDay: Number(netTheta.toFixed(3)),
    netVegaPer1Pct: Number(netVega.toFixed(3)),
    maxProfit: Number(maxProfit.toFixed(2)),
    maxLoss: Number(maxLoss.toFixed(2)),
    payoffCurve,
  };
}

export function priceFuturesCostOfCarry(params: {
  spot: number;
  riskFreeRatePct: number;
  dividendOrConvenienceYieldPct: number;
  storageCostPct: number;
  timeYears: number;
}): {
  fairFuturesPrice: number;
  basisPointsAmount: number;
  annualizedImpliedCarryPct: number;
} {
  const carry =
    (params.riskFreeRatePct + params.storageCostPct - params.dividendOrConvenienceYieldPct) / 100;
  const fair = params.spot * Math.exp(carry * params.timeYears);
  return {
    fairFuturesPrice: Number(fair.toFixed(2)),
    basisPointsAmount: Number((fair - params.spot).toFixed(2)),
    annualizedImpliedCarryPct: Number((carry * 100).toFixed(2)),
  };
}

// ============================================================================
// MOD 19 — MACRO CYCLE CLOCK, TAYLOR RULE & SBN-UST SPREAD ANALYTICS
// ============================================================================

export function computeTaylorRulePolicyRate(params: {
  neutralRealRatePct: number; // r* e.g. 2.0%
  currentInflationPct: number; // pi e.g. 2.6%
  targetInflationPct: number; // pi* e.g. 2.5% (BI target)
  outputGapPct: number; // y - y* e.g. 0.2%
  actualPolicyRatePct: number; // BI Rate e.g. 6.0%
}): {
  impliedTaylorRatePct: number;
  stanceDeltaPct: number;
  stanceLabel: 'RESTRICTIVE (KETAT)' | 'NEUTRAL (NETRAL)' | 'ACCOMMODATIVE (LONGAR)';
} {
  // Original Taylor (1993): i = r* + pi + 0.5*(pi - pi*) + 0.5*(outputGap)
  const taylor =
    params.neutralRealRatePct +
    params.currentInflationPct +
    0.5 * (params.currentInflationPct - params.targetInflationPct) +
    0.5 * params.outputGapPct;
  const delta = params.actualPolicyRatePct - taylor;
  const stanceLabel =
    delta > 0.5 ? 'RESTRICTIVE (KETAT)' : delta < -0.5 ? 'ACCOMMODATIVE (LONGAR)' : 'NEUTRAL (NETRAL)';
  return {
    impliedTaylorRatePct: Number(taylor.toFixed(2)),
    stanceDeltaPct: Number(delta.toFixed(2)),
    stanceLabel,
  };
}

export function assessYieldCurveMacroSignals(
  sbnCurve: YieldCurvePoint[],
  ustCurve: YieldCurvePoint[]
): {
  sbn10y2yBps: number;
  ust10y2yBps: number;
  idUs10ySpreadBps: number;
  recessionWarningUst: boolean;
  cyclePhase: 'EKSPANSI AWAL' | 'EKSPANSI LANJUT' | 'PERLAMBATAN' | 'PEMULIHAN';
  summary: string;
} {
  const getY = (arr: YieldCurvePoint[], t: number) =>
    arr.find((p) => p.tenorYears === t)?.yieldPct ?? arr[0]?.yieldPct ?? 0;

  const sbn2 = getY(sbnCurve, 2);
  const sbn10 = getY(sbnCurve, 10);
  const ust2 = getY(ustCurve, 2);
  const ust10 = getY(ustCurve, 10);

  const sbnSlope = Math.round((sbn10 - sbn2) * 100);
  const ustSlope = Math.round((ust10 - ust2) * 100);
  const idUs10 = Math.round((sbn10 - ust10) * 100);
  const recessionWarningUst = ustSlope < 0;

  let cyclePhase: 'EKSPANSI AWAL' | 'EKSPANSI LANJUT' | 'PERLAMBATAN' | 'PEMULIHAN' = 'EKSPANSI AWAL';
  if (sbnSlope < 0 || ustSlope < -20) cyclePhase = 'PERLAMBATAN';
  else if (sbnSlope < 35) cyclePhase = 'EKSPANSI LANJUT';
  else if (idUs10 > 260) cyclePhase = 'PEMULIHAN';

  const summary =
    `Spread SBN 10Y–2Y berada di ${sbnSlope >= 0 ? '+' : ''}${sbnSlope} bps dan spread obligasi RI–AS 10Y di ${idUs10 >= 0 ? '+' : ''}${idUs10} bps. ` +
    (recessionWarningUst
      ? 'Kurva UST 10Y–2Y terinversi, menandakan kewaspadaan perlambatan likuiditas global.'
      : 'Kurva UST bernilai positif normal; selisih imbal hasil ID–US tetap menjadi penyangga stabilitas kurs Rupiah.');

  return {
    sbn10y2yBps: sbnSlope,
    ust10y2yBps: ustSlope,
    idUs10ySpreadBps: idUs10,
    recessionWarningUst,
    cyclePhase,
    summary,
  };
}

// ============================================================================
// MOD 23 — ACADEMIC RESEARCH & FORMULA ENCYCLOPEDIA (27 DOMAINS)
// ============================================================================

export type AcademicCategory =
  | 'VALUASI_EKUITAS'
  | 'ASSET_PRICING'
  | 'RISIKO_PORTOFOLIO'
  | 'EKONOMETRIKA'
  | 'STOKASTIK_DERIVATIF'
  | 'OBLIGASI_MAKRO'
  | 'EKSPERIMENTAL';

export interface AcademicFormulaEntry {
  id: string;
  domainNumber: number;
  title: string;
  category: AcademicCategory;
  provenanceTag: 'DETERMINISTIC' | 'MODEL_BASED' | 'SIMULATED' | 'EXPERIMENTAL_RESEARCH';
  formulaDisplay: string;
  variablesLegend: Array<{ symbol: string; meaning: string; unit: string }>;
  plainExplanation: string;
  workedExample: string;
  assumptions: string[];
  limitations: string[];
  citation: string;
  calculatorPreset: 'CAPM' | 'BOND' | 'BLACK_SCHOLES' | 'GORDON_DDM' | 'KELLY_VAR' | 'TAYLOR_RULE';
}

export const ACADEMIC_MODEL_LIBRARY: AcademicFormulaEntry[] = [
  {
    id: 'dcf-fcff',
    domainNumber: 5,
    title: 'Discounted Cash Flow (DCF — FCFF 2-Stage)',
    category: 'VALUASI_EKUITAS',
    provenanceTag: 'DETERMINISTIC',
    formulaDisplay: 'EV = Σ_{t=1..5} [ FCF_0(1+g)^t / (1+WACC)^t ] + [ FCF_5(1+g_T) / ((WACC - g_T)(1+WACC)^5) ]',
    variablesLegend: [
      { symbol: 'FCF_0', meaning: 'Free Cash Flow tahunan terakhir', unit: 'IDR' },
      { symbol: 'g', meaning: 'Pertumbuhan FCF eksplisit 5 tahun', unit: '% p.a.' },
      { symbol: 'g_T', meaning: 'Terminal perpetual growth rate', unit: '% p.a.' },
      { symbol: 'WACC', meaning: 'Weighted Average Cost of Capital', unit: '% p.a.' },
    ],
    plainExplanation: 'Menghitung nilai perusahaan (Enterprise Value) sebagai nilai kini seluruh arus kas bebas masa depan lalu dikurangi Net Debt untuk memperoleh Equity Value per saham.',
    workedExample: 'Jika FCF_0 sebesar Rp10 triliun, pertumbuhan g = 8%, WACC = 10%, g_T = 4%, Net Debt sebesar -Rp15 triliun (Net Cash), dan jumlah saham beredar 100 miliar lembar, maka penjumlahan nilai kini arus kas 5 tahun (PV 5Y), nilai terminal, dan kas bersih akan menghasilkan nilai wajar intrinsik per saham.',
    assumptions: ['WACC > g_T secara ketat', 'Struktur modal jangka panjang relatif stabil', 'Perusahaan mampu mempertahankan ROIC di atas WACC selama fase pertumbuhan'],
    limitations: ['Sangat sensitif terhadap selisih (WACC - g_T)', 'Tidak cocok untuk emiten perbankan atau perusahaan dengan FCF negatif kronis'],
    citation: 'Damodaran, A. (2012). Investment Valuation: Tools and Techniques for Determining the Value of Any Asset.',
    calculatorPreset: 'GORDON_DDM',
  },
  {
    id: 'two-stage-ddm',
    domainNumber: 5,
    title: 'Two-Stage Dividend Discount Model (DDM)',
    category: 'VALUASI_EKUITAS',
    provenanceTag: 'DETERMINISTIC',
    formulaDisplay: 'P_0 = Σ_{t=1..n} [ D_0(1+g_1)^t / (1+K_e)^t ] + [ D_n(1+g_2) / ((K_e - g_2)(1+K_e)^n) ]',
    variablesLegend: [
      { symbol: 'D_0', meaning: 'Dividen per saham (DPS) tahun berjalan', unit: 'IDR/lembar' },
      { symbol: 'g_1', meaning: 'Pertumbuhan dividen fase ekspansi n tahun', unit: '% p.a.' },
      { symbol: 'g_2', meaning: 'Pertumbuhan dividen jangka panjang stabil', unit: '% p.a.' },
      { symbol: 'K_e', meaning: 'Cost of Equity', unit: '% p.a.' },
    ],
    plainExplanation: 'Ideal untuk emiten perbankan & dividen blue-chip BEI yang mengalami fase ekspansi awal sebelum masuk ke pertumbuhan dewasa.',
    workedExample: 'Jika dividen awal D_0 = Rp250 per lembar, pertumbuhan fase pertama g_1 = 10% selama 5 tahun, pertumbuhan stabil g_2 = 5%, dan Cost of Equity K_e = 11%, maka penjumlahan nilai kini Fase 1 dan nilai Terminal menghasilkan harga wajar ekuitas.',
    assumptions: ['K_e > g_2', 'Rasio pembagian dividen (payout ratio) berkelanjutan'],
    limitations: ['Mengabaikan nilai laba ditahan yang tidak dibagikan bila payout sangat kecil'],
    citation: 'Gordon, M. J. (1959) & Fuller, R. J., Hsia, C. C. (1984). Financial Analysts Journal.',
    calculatorPreset: 'GORDON_DDM',
  },
  {
    id: 'capm-sml',
    domainNumber: 7,
    title: 'Capital Asset Pricing Model (CAPM) & Jensen Alpha',
    category: 'ASSET_PRICING',
    provenanceTag: 'MODEL_BASED',
    formulaDisplay: 'E(R_i) = R_f + β_i (E(R_m) - R_f)   |   α_i = R_i - [R_f + β_i(R_m - R_f)]',
    variablesLegend: [
      { symbol: 'R_f', meaning: 'Imbal hasil bebas risiko (mis. SBN / BI Rate)', unit: '% p.a.' },
      { symbol: 'β_i', meaning: 'Cov(R_i, R_m) / Var(R_m) terhadap IHSG', unit: 'rasio' },
      { symbol: 'E(R_m) - R_f', meaning: 'Equity Risk Premium pasar ekuitas', unit: '% p.a.' },
      { symbol: 'α_i', meaning: 'Excess return di atas kompensasi risiko sistematis', unit: '% p.a.' },
    ],
    plainExplanation: 'Menentukan imbal hasil yang layak diminta investor atas risiko pasar sistematis suatu saham atau portofolio.',
    workedExample: 'Dengan R_f = 6.0%, E(R_m) = 11.5%, dan β = 1.15 pada BBCA: E(R) = 6.0% + 1.15 × (11.5% - 6.0%) = 12.33% p.a.',
    assumptions: ['Pasar kompetitif tanpa friksi pajak/transaksi', 'Beta konstan dalam horizon evaluasi', 'Investor memegang portofolio terdiversifikasi penuh'],
    limitations: ['Faktor tunggal gagal menjelaskan anomali size, value, dan momentum', 'Beta historis dapat bergeser saat krisis'],
    citation: 'Sharpe, W. F. (1964). Capital Asset Prices: A Theory of Market Equilibrium. Journal of Finance.',
    calculatorPreset: 'CAPM',
  },
  {
    id: 'fama-french-5f',
    domainNumber: 7,
    title: 'Fama-French 5-Factor & Carhart Momentum Regression',
    category: 'ASSET_PRICING',
    provenanceTag: 'MODEL_BASED',
    formulaDisplay: 'R_{i,t} - R_{f,t} = α_i + β_m(R_{m,t}-R_{f,t}) + s·SMB_t + h·HML_t + r·RMW_t + c·CMA_t + ε_t',
    variablesLegend: [
      { symbol: 'SMB', meaning: 'Small Minus Big (premi kapitalisasi kecil vs besar)', unit: '%/hari' },
      { symbol: 'HML', meaning: 'High Minus Low PBV (premi value vs growth)', unit: '%/hari' },
      { symbol: 'RMW', meaning: 'Robust Minus Weak (premi profitabilitas ROE)', unit: '%/hari' },
      { symbol: 'CMA', meaning: 'Conservative Minus Aggressive (investasi/leverage)', unit: '%/hari' },
    ],
    plainExplanation: 'Mengurai apakah kinerja suatu saham/portofolio berasal dari keahlian alpha murni atau eksposur gaya investasi (value, size, quality, momentum).',
    workedExample: 'Regresi OLS harian saham terhadap faktor long-short BEI menghasilkan koefisien sensitivitas faktor beserta t-stat signifikansinya.',
    assumptions: ['Faktor long-short dibangun dari emiten BEI yang tersedia di database aplikasi', 'Hubungan linier stabil selama jendela regresi'],
    limitations: ['Jumlah emiten di universe BEI lokal lebih ringkas dibanding database CRSP AS sehingga faktor merepresentasikan proksi empiris BEI'],
    citation: 'Fama, E. F. & French, K. R. (2015). A five-factor asset pricing model. Journal of Financial Economics.',
    calculatorPreset: 'CAPM',
  },
  {
    id: 'black-litterman',
    domainNumber: 9,
    title: 'Black-Litterman Posterior Asset Allocation',
    category: 'RISIKO_PORTOFOLIO',
    provenanceTag: 'MODEL_BASED',
    formulaDisplay: 'E[R] = [ (τΣ)^{-1} + P^T Ω^{-1} P ]^{-1} [ (τΣ)^{-1} Π + P^T Ω^{-1} Q ],   Π = δ Σ w_{mkt}',
    variablesLegend: [
      { symbol: 'Π', meaning: 'Implied equilibrium excess returns dari bobot pasar', unit: '% p.a.' },
      { symbol: 'P, Q', meaning: 'Matriks pandangan (views) & target return investor', unit: 'matriks' },
      { symbol: 'Ω', meaning: 'Matriks ketidakpastian/keyakinan atas setiap view', unit: 'varians' },
      { symbol: 'τ', meaning: 'Skalar bobot prior terhadap ketidakpastian mean (0.05)', unit: 'rasio' },
    ],
    plainExplanation: 'Menggabungkan bobot keseimbangan pasar sebagai titik awal netral dengan pandangan spesifik analis tanpa menghasilkan bobot ekstrem seperti Markowitz klasik.',
    workedExample: 'Jika bobot pasar BBCA menyiratkan return 10% namun analis yakin (+80% confidence) BBCA akan menghasilkan 14%, posterior return ditarik proporsional menuju 14%.',
    assumptions: ['Kovarians historis merepresentasikan risiko masa depan', 'Distribusi return mendekati Normal'],
    limitations: ['Sensitif terhadap kalibrasi τ dan tingkat keyakinan subyektif pada Ω'],
    citation: 'Black, F. & Litterman, R. (1992). Global Portfolio Optimization. Financial Analysts Journal.',
    calculatorPreset: 'KELLY_VAR',
  },
  {
    id: 'euler-var',
    domainNumber: 10,
    title: 'Euler Component VaR & Multi-Method Risk Decomposition',
    category: 'RISIKO_PORTOFOLIO',
    provenanceTag: 'MODEL_BASED',
    formulaDisplay: 'VaR_{norm} = -(μ_p - z_α σ_p),   MVaR_i = z_α · Cov(R_i, R_p)/σ_p,   CVaR_i = w_i · MVaR_i',
    variablesLegend: [
      { symbol: 'z_α', meaning: 'Kuantil normal (1.645 untuk 95%, 2.326 untuk 99%)', unit: 'z-score' },
      { symbol: 'MVaR_i', meaning: 'Marginal VaR emiten i per tambahan bobot', unit: '%' },
      { symbol: 'CVaR_i', meaning: 'Component VaR emiten i; Σ CVaR_i = Total VaR_p', unit: '%' },
    ],
    plainExplanation: 'Memecah risiko ekor (VaR) total portofolio hingga ke kontribusi masing-masing saham secara aditif tepat 100%.',
    workedExample: 'Sebuah saham berbobot 25% namun bervolatilitas tinggi & berkorelasi erat bisa menyumbang 42% total VaR portofolio.',
    assumptions: ['Komponen Euler parametrik mengasumsikan linearitas kovarians lokal'],
    limitations: ['Bandingkan selalu dengan Historical VaR & Expected Shortfall (CVaR) karena ekor pasar BEI bersifat fat-tail'],
    citation: 'Jorion, P. (2006). Value at Risk: The New Benchmark for Managing Financial Risk.',
    calculatorPreset: 'KELLY_VAR',
  },
  {
    id: 'garch-11',
    domainNumber: 12,
    title: 'GARCH(1,1) Time-Varying Conditional Volatility',
    category: 'EKONOMETRIKA',
    provenanceTag: 'MODEL_BASED',
    formulaDisplay: 'σ_t^2 = ω + α ε_{t-1}^2 + β σ_{t-1}^2   (Stasioner jika α + β < 1)',
    variablesLegend: [
      { symbol: 'ω', meaning: 'Konstanta varians dasar jangka panjang', unit: 'var harian' },
      { symbol: 'α', meaning: 'Sensitivitas terhadap kejutan return kemarin (ARCH)', unit: 'rasio' },
      { symbol: 'β', meaning: 'Persistensi volatilitas hari sebelumnya (GARCH)', unit: 'rasio' },
    ],
    plainExplanation: 'Menangkap fenomena volatility clustering di bursa saham: hari yang bergejolak cenderung diikuti oleh periode bergejolak pula.',
    workedExample: 'Jika α = 0,09 dan β = 0,88, maka nilai persistensi α + β = 0,97 menandakan bahwa lonjakan volatilitas IHSG membutuhkan waktu berminggu-minggu untuk kembali ke level normal.',
    assumptions: ['α >= 0, β >= 0, ω > 0, dan α + β < 1 agar varians tak bersyarat eksis'],
    limitations: ['GARCH standar bersifat simetris antara kejutan positif dan negatif (efek leverage tidak dibedakan)'],
    citation: 'Bollerslev, T. (1986). Generalized Autoregressive Conditional Heteroskedasticity. Journal of Econometrics.',
    calculatorPreset: 'KELLY_VAR',
  },
  {
    id: 'stochastic-sde',
    domainNumber: 13,
    title: 'Stochastic Differential Equations (GBM, OU, Merton Jump, Heston)',
    category: 'STOKASTIK_DERIVATIF',
    provenanceTag: 'SIMULATED',
    formulaDisplay: 'GBM: dS_t = μS_t dt + σS_t dW_t  |  OU: dX_t = κ(θ - X_t)dt + σdW_t',
    variablesLegend: [
      { symbol: 'μ', meaning: 'Drift / ekspektasi laju pertumbuhan tahunan', unit: '% p.a.' },
      { symbol: 'σ', meaning: 'Difusi / volatilitas tahunan', unit: '% p.a.' },
      { symbol: 'κ, θ', meaning: 'Kecepatan & target mean-reversion (OU/Vasicek)', unit: 'rasio, level' },
    ],
    plainExplanation: 'Menghasilkan ribuan skenario jalur acak harga aset, spread valuasi, atau suku bunga untuk memetakan sebaran kuantil hasil di masa depan.',
    workedExample: 'Simulasi GBM pada harga saham Rp9.000 per lembar dengan ekspektasi return μ = 10%, volatilitas σ = 22%, dan horizon T = 1 tahun menghasilkan sebaran proyeksi harga dari kuantil P5 hingga P95.',
    assumptions: ['Kenaikan gerak Brown bersifat independen (Markovian)'],
    limitations: ['Hasil berupa simulasi skenario sintetis (SIMULATED), bukan prediksi kepastian harga pasar'],
    citation: 'Glasserman, P. (2003). Monte Carlo Methods in Financial Engineering. Springer.',
    calculatorPreset: 'BLACK_SCHOLES',
  },
  {
    id: 'black-scholes-merton',
    domainNumber: 15,
    title: 'Black-Scholes-Merton Options & Greeks Model',
    category: 'STOKASTIK_DERIVATIF',
    provenanceTag: 'SIMULATED',
    formulaDisplay: 'C = S e^{-qT} N(d_1) - K e^{-rT} N(d_2),   d_{1,2} = [ln(S/K) + (r - q ± σ^2/2)T] / (σ√T)',
    variablesLegend: [
      { symbol: 'S, K', meaning: 'Harga spot aset dasar & harga strike', unit: 'IDR/USD' },
      { symbol: 'T', meaning: 'Sisa waktu hingga jatuh tempo', unit: 'tahun' },
      { symbol: 'σ', meaning: 'Implied / annualized volatility', unit: '% p.a.' },
      { symbol: 'Δ, Γ, Θ, ν', meaning: 'Sensitivitas harga opsi thd spot, delta, waktu, & vol', unit: 'Greeks' },
    ],
    plainExplanation: 'Menilai harga teoretis opsi Eropa Call/Put dan seluruh Greeks untuk manajemen lindung nilai (hedging) serta struktur strategi multi-leg.',
    workedExample: 'Dengan harga spot = 100, harga strike = 105, tenor T = 0,5 tahun, suku bunga bebas risiko r = 6%, dan volatilitas σ = 25%, model menghasilkan estimasi premi opsi Call/Put beserta verifikasi Put-Call Parity.',
    assumptions: ['Volatilitas & suku bunga konstan selama umur opsi', 'Tidak ada biaya transaksi & perdagangan kontinu', 'Opsi bergaya Eropa (gunakan CRR Binomial untuk American early exercise)'],
    limitations: ['Volatility smile di pasar nyata menyimpang dari asumsi distribusi log-normal konstan'],
    citation: 'Black, F. & Scholes, M. (1973); Merton, R. C. (1973). Journal of Political Economy.',
    calculatorPreset: 'BLACK_SCHOLES',
  },
  {
    id: 'bond-duration-convexity',
    domainNumber: 6,
    title: 'Bond Pricing, Duration (Mac/Mod/Eff), Convexity & DV01',
    category: 'OBLIGASI_MAKRO',
    provenanceTag: 'DETERMINISTIC',
    formulaDisplay: 'D_{mod} = D_{mac} / (1 + y/m),   ΔP/P ≈ -D_{mod} Δy + 0.5 · Convexity · (Δy)^2,   DV01 = D_{mod} · P / 10.000',
    variablesLegend: [
      { symbol: 'y, m', meaning: 'Yield to Maturity tahunan & frekuensi kupon/tahun', unit: '%, int' },
      { symbol: 'D_{mod}', meaning: 'Sensitivitas persentase harga per 1% perubahan yield', unit: 'tahun' },
      { symbol: 'DV01', meaning: 'Perubahan nilai nominal per kenaikan yield +1 bps (0.01%)', unit: 'IDR' },
    ],
    plainExplanation: 'Mengukur harga wajar obligasi pemerintah (SBN/FR) atau korporasi sekaligus risiko suku bunganya menggunakan aproksimasi orde kedua (Duration + Convexity).',
    workedExample: 'Obligasi SBN 10Y berkupon 6.75% pada YTM 6.75% memiliki D_mod ~ 7.1 tahun: kenaikan yield +100 bps menurunkan harga ~ -6.8% setelah efek positif konveksitas.',
    assumptions: ['Pergeseran kurva imbal hasil paralel untuk durasi standar', 'Bebas gagal bayar (default-free cashflows)'],
    limitations: ['Obligasi dengan fitur callable membutuhkan Effective Duration & YTC karena arus kas berubah saat suku bunga turun'],
    citation: 'Fabozzi, F. J. (2021). Bond Markets, Analysis, and Strategies.',
    calculatorPreset: 'BOND',
  },
  {
    id: 'taylor-rule-macro',
    domainNumber: 19,
    title: 'Taylor Rule Monetary Stance & Yield Curve Spread',
    category: 'OBLIGASI_MAKRO',
    provenanceTag: 'MODEL_BASED',
    formulaDisplay: 'i^* = r^* + π + 0.5(π - π^*) + 0.5(y - y^*)',
    variablesLegend: [
      { symbol: 'r^*', meaning: 'Suku bunga riil netral keseimbangan jangka panjang', unit: '% p.a.' },
      { symbol: 'π, π^*', meaning: 'Inflasi aktual IHK & sasaran inflasi Bank Indonesia', unit: '% p.a.' },
      { symbol: 'y - y^*', meaning: 'Output gap PDB aktual terhadap kapasitas potensial', unit: '%' },
    ],
    plainExplanation: 'Membandingkan posisi BI Rate aktual terhadap suku bunga rekomendasi Taylor Rule untuk menilai apakah kebijakan moneter sedang ketat (hawkish) atau longgar (dovish).',
    workedExample: 'Dengan suku bunga riil netral r* = 2,0%, inflasi aktual 2,6%, target inflasi 2,5%, dan output gap 0,2%, rekomendasi Taylor Rule i* berada di 4,75%. Jika BI-Rate aktual adalah 6,0%, maka kebijakan moneter berada di zona ketat (+125 bps).',
    assumptions: ['Bobot respons 0.5 terhadap deviasi inflasi dan output gap sesuai formulasi klasik Taylor (1993)'],
    limitations: ['Bank sentral pasar berkembang (emerging market seperti BI) juga menimbang stabilitas nilai tukar USD/IDR & arus modal asing selain Taylor Rule murni'],
    citation: 'Taylor, J. B. (1993). Discretion versus policy rules in practice. Carnegie-Rochester Conference Series.',
    calculatorPreset: 'TAYLOR_RULE',
  },
  {
    id: 'hurst-markov-bayes',
    domainNumber: 14,
    title: 'Experimental Lab: Bayesian Updating, 2-State HMM & Hurst Exponent',
    category: 'EKSPERIMENTAL',
    provenanceTag: 'EXPERIMENTAL_RESEARCH',
    formulaDisplay: 'E[R/S]_n ≈ c · n^H   (Fractal D = 2 - H)   |   P(S_t=j | R_{1..t}) ∝ f(R_t|S_t=j) Σ_i P_{ij} P(S_{t-1}=i)',
    variablesLegend: [
      { symbol: 'H', meaning: 'Hurst Exponent (>0.5 tren, ~0.5 random walk, <0.5 mean-reverting)', unit: '0..1' },
      { symbol: 'P_{ij}', meaning: 'Probabilitas transisi rezim Low-Vol ke High-Vol', unit: '0..1' },
    ],
    plainExplanation: 'Mengidentifikasi apakah pasar sedang berada pada rezim tenang vs bergejolak, menghitung persistensi memori jangka panjang, dan memperbarui estimasi return secara Bayesian.',
    workedExample: 'Estimasi Hamilton 2-State menunjukkan probabilitas High-Vol melonjak >75% saat IHSG mengalami koreksi tajam.',
    assumptions: ['Stasioneritas rezim dalam jendela evaluasi historis'],
    limitations: ['Eksperimental: estimator R/S Hurst & EM regime switching sangat sensitif terhadap panjang sampel; jangan dipakai sebagai sinyal trading otomatis'],
    citation: 'Hamilton, J. D. (1989) Econometrica; Peters, E. E. (1994) Fractal Market Analysis.',
    calculatorPreset: 'KELLY_VAR',
  },
];
