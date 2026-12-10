import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACADEMIC_MODEL_LIBRARY,
  DEFAULT_SBN_CURVE_POINTS,
  DEFAULT_UST_CURVE_POINTS,
  assessYieldCurveMacroSignals,
  buildBondLadderSchedule,
  buildOptionStrategyPreset,
  computeBondAnalytics,
  computeTaylorRulePolicyRate,
  evaluateOptionStrategy,
  fitNelsonSiegelCurve,
  priceBinomialTreeCRR,
  priceBlackScholesWithGreeks,
  priceFuturesCostOfCarry,
  solveBondYTM,
  solveImpliedVolatility,
} from './fixedIncomeAndDerivatives.ts';

describe('fixedIncomeAndDerivatives — Fixed Income & Yield Curve', () => {
  it('roundtrips bond price and YTM accurately and computes duration, convexity, and DV01', () => {
    const analytics = computeBondAnalytics({
      faceValue: 100_000_000,
      couponRatePct: 7.0,
      yearsToMaturity: 10,
      frequency: 2,
      yieldToMaturityPct: 7.0,
      benchmarkYieldPct: 6.5,
    });

    // Par bond when coupon == YTM
    assert.ok(Math.abs(analytics.dirtyPrice - 100_000_000) < 500);
    assert.ok(Math.abs(analytics.cleanPricePctOfPar - 100) < 0.01);
    assert.equal(analytics.creditSpreadBps, 50);
    assert.ok(analytics.modifiedDurationYears > 6.5 && analytics.modifiedDurationYears < 7.5);
    assert.ok(analytics.dv01FullFace > 60_000 && analytics.dv01FullFace < 80_000);

    const solvedYtm = solveBondYTM(100_000_000, 7.0, 10, 2, analytics.dirtyPrice);
    assert.ok(Math.abs(solvedYtm - 7.0) < 0.005);
  });

  it('fits Nelson-Siegel yield curve and builds multi-rung bond ladder', () => {
    const ns = fitNelsonSiegelCurve(DEFAULT_SBN_CURVE_POINTS);
    assert.ok(ns.evaluated.length >= 10);
    assert.ok(ns.beta0 > 5 && ns.beta0 < 9);

    const ladder = buildBondLadderSchedule({
      totalCapital: 500_000_000,
      minYears: 1,
      maxYears: 5,
      curvePoints: DEFAULT_SBN_CURVE_POINTS,
    });
    assert.equal(ladder.rungs.length, 5);
    assert.ok(ladder.blendedYieldPct > 6.0 && ladder.portfolioDurationYears > 2.0);
  });
});

describe('fixedIncomeAndDerivatives — Options, IV, Binomial & Futures', () => {
  it('satisfies Put-Call Parity and Greek sign bounds in Black-Scholes', () => {
    const call = priceBlackScholesWithGreeks({
      type: 'CALL',
      spot: 9500,
      strike: 9600,
      timeYears: 0.5,
      riskFreeRatePct: 6.0,
      dividendYieldPct: 2.5,
      volatilityPct: 25,
    });
    const put = priceBlackScholesWithGreeks({
      type: 'PUT',
      spot: 9500,
      strike: 9600,
      timeYears: 0.5,
      riskFreeRatePct: 6.0,
      dividendYieldPct: 2.5,
      volatilityPct: 25,
    });

    assert.ok(Math.abs(call.parityResidual) < 1e-3);
    assert.ok(call.delta > 0 && call.delta < 1);
    assert.ok(put.delta < 0 && put.delta > -1);
    assert.ok(call.gamma > 0 && call.vegaPer1PctIv > 0);

    const iv = solveImpliedVolatility({
      type: 'CALL',
      marketOptionPrice: call.callPrice,
      spot: 9500,
      strike: 9600,
      timeYears: 0.5,
      riskFreeRatePct: 6.0,
      dividendYieldPct: 2.5,
    });
    assert.equal(iv.converged, true);
    assert.ok(Math.abs((iv.impliedVolPct ?? 0) - 25) < 0.15);
  });

  it('prices CRR American option >= European option and evaluates multi-leg strategies & futures', () => {
    const euroPut = priceBinomialTreeCRR({
      type: 'PUT',
      spot: 9000,
      strike: 9600,
      timeYears: 0.5,
      riskFreeRatePct: 6.5,
      dividendYieldPct: 0.5,
      volatilityPct: 24,
      steps: 40,
      exerciseStyle: 'EUROPEAN',
    });
    const amerPut = priceBinomialTreeCRR({
      type: 'PUT',
      spot: 9000,
      strike: 9600,
      timeYears: 0.5,
      riskFreeRatePct: 6.5,
      dividendYieldPct: 0.5,
      volatilityPct: 24,
      steps: 40,
      exerciseStyle: 'AMERICAN',
    });
    assert.ok(amerPut.price >= euroPut.price);

    const legs = buildOptionStrategyPreset('IRON_CONDOR', 10000);
    assert.equal(legs.length, 4);
    const evalRes = evaluateOptionStrategy({
      legs,
      spot: 10000,
      timeYears: 0.25,
      riskFreeRatePct: 6,
      dividendYieldPct: 2,
      volatilityPct: 22,
    });
    assert.equal(evalRes.payoffCurve.length, 41);

    const fut = priceFuturesCostOfCarry({
      spot: 7200,
      riskFreeRatePct: 6.0,
      dividendOrConvenienceYieldPct: 3.0,
      storageCostPct: 0,
      timeYears: 1,
    });
    assert.ok(fut.fairFuturesPrice > 7200);
  });
});

describe('fixedIncomeAndDerivatives — Taylor Rule, Macro Signals & Academy Library', () => {
  it('computes Taylor Rule policy stance and SBN-UST curve signals', () => {
    const tr = computeTaylorRulePolicyRate({
      neutralRealRatePct: 2.0,
      currentInflationPct: 2.6,
      targetInflationPct: 2.5,
      outputGapPct: 0.2,
      actualPolicyRatePct: 6.0,
    });
    assert.equal(tr.impliedTaylorRatePct, 4.75);
    assert.equal(tr.stanceLabel, 'RESTRICTIVE (KETAT)');

    const macro = assessYieldCurveMacroSignals(DEFAULT_SBN_CURVE_POINTS, DEFAULT_UST_CURVE_POINTS);
    assert.ok(macro.idUs10ySpreadBps > 200);
    assert.ok(ACADEMIC_MODEL_LIBRARY.length >= 12);
  });
});
