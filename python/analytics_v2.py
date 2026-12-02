#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Optimization, Walk-Forward & Monte Carlo Engine
"""

import copy
import itertools
import math
import random
import statistics
from typing import Any, Dict, List, Optional, Tuple

from engine_v2 import run_advanced_backtest


def _score_objective(metrics: Dict[str, Any], objective: str) -> float:
    sharpe = float(metrics.get("sharpeRatio", 0.0))
    cagr = float(metrics.get("cagrPct", 0.0))
    calmar = float(metrics.get("calmarRatio", 0.0))
    sortino = float(metrics.get("sortinoRatio", 0.0))
    max_dd = abs(float(metrics.get("maxDrawdownPct", 0.0)))
    pf = float(metrics.get("profitFactor", 1.0))

    obj = str(objective or "SHARPE_RATIO").upper()
    if obj == "CAGR":
        return cagr
    if obj == "CALMAR_RATIO":
        return calmar
    if obj == "SORTINO_RATIO":
        return sortino
    if obj == "PROFIT_FACTOR":
        return pf
    if obj == "MULTI_OBJECTIVE":
        # Weighted composite balancing risk-adjusted return, growth, and drawdown penalty
        return 0.45 * sharpe + 0.30 * (cagr / 15.0) + 0.25 * min(calmar, 5.0) - (0.02 * max(0.0, max_dd - 20.0))
    return sharpe


def _apply_params_to_payload(base_payload: Dict[str, Any], combo: Dict[str, Any]) -> Dict[str, Any]:
    p = copy.deepcopy(base_payload)
    sp = dict(p.get("strategyParams") or {})
    rc = dict(p.get("riskControls") or {})
    dsl = copy.deepcopy(p.get("strategyDsl")) if p.get("strategyDsl") else None

    for k, v in combo.items():
        if k in ("stopLossPct", "takeProfitPct", "trailingStopPct", "maxHoldingDays"):
            rc[k] = v
        elif k in ("maxPositions", "percentEquity"):
            p[k] = v
        else:
            sp[k] = v
            # Also propagate period parameters into DSL indicators if matching placeholder keys exist
            if dsl:
                for grp_key in ("entryRules", "exitRules"):
                    for grp in dsl.get(grp_key) or []:
                        for cond in grp.get("conditions") or []:
                            for side_key in ("left", "right"):
                                op = cond.get(side_key)
                                if isinstance(op, dict) and op.get("kind") == "INDICATOR":
                                    if k == "fastPeriod" and op.get("paramAlias") == "fastPeriod":
                                        op.setdefault("params", {})["period"] = v
                                    elif k == "slowPeriod" and op.get("paramAlias") == "slowPeriod":
                                        op.setdefault("params", {})["period"] = v
                                    elif k in (op.get("params") or {}):
                                        op["params"][k] = v
    p["strategyParams"] = sp
    p["riskControls"] = rc
    if dsl:
        p["strategyDsl"] = dsl
    return p


def _expand_param_grid(param_grid: Dict[str, Any]) -> Dict[str, List[Any]]:
    expanded: Dict[str, List[Any]] = {}
    for k, spec in param_grid.items():
        if isinstance(spec, list):
            expanded[k] = spec
        elif isinstance(spec, dict):
            lo = float(spec.get("min", 5))
            hi = float(spec.get("max", 30))
            step = max(0.01, float(spec.get("step", 5)))
            is_int = bool(spec.get("isInt", float(step).is_integer() and float(lo).is_integer()))
            vals: List[Any] = []
            cur = lo
            while cur <= hi + 1e-9 and len(vals) < 40:
                vals.append(int(round(cur)) if is_int else round(cur, 4))
                cur += step
            expanded[k] = vals or [lo]
    return expanded


def run_optimization(payload: Dict[str, Any]) -> Dict[str, Any]:
    method = str(payload.get("method", "GRID")).upper()
    objective = str(payload.get("objectiveMetric", "SHARPE_RATIO")).upper()
    max_combos = max(4, min(250, int(payload.get("maxCombinations", 64))))
    seed = int(payload.get("seed", 42))
    param_grid = _expand_param_grid(payload.get("paramGrid") or {"fastPeriod": [10, 15, 20], "slowPeriod": [30, 50, 70]})

    keys = list(param_grid.keys())
    value_lists = [param_grid[k] for k in keys]
    all_combos = [dict(zip(keys, vals)) for vals in itertools.product(*value_lists)]

    # Filter obvious invalid fast >= slow pairs when both exist
    if "fastPeriod" in keys and "slowPeriod" in keys:
        filtered = [c for c in all_combos if float(c["fastPeriod"]) < float(c["slowPeriod"])]
        if filtered:
            all_combos = filtered

    rng = random.Random(seed)
    candidates: List[Dict[str, Any]] = []
    if method == "RANDOM":
        candidates = rng.sample(all_combos, min(len(all_combos), max_combos))
    elif method == "BAYESIAN":
        # Two-stage adaptive surrogate search: explore initial subset, then refine around top neighborhood
        init_n = min(len(all_combos), max(8, max_combos // 2))
        explored = rng.sample(all_combos, init_n)
        candidates.extend(explored)
    else:
        candidates = all_combos[:max_combos]

    base_bt = dict(payload.get("backtestPayload") or payload)
    # Disable nested MC during optimization for speed
    base_bt["monteCarloRuns"] = 50

    evaluated: List[Dict[str, Any]] = []
    seen_keys = set()

    def eval_combo(combo: Dict[str, Any]) -> Dict[str, Any]:
        c_key = tuple((k, combo[k]) for k in sorted(combo.keys()))
        if c_key in seen_keys:
            return next(x for x in evaluated if tuple((k, x["params"][k]) for k in sorted(combo.keys())) == c_key)
        seen_keys.add(c_key)
        run_p = _apply_params_to_payload(base_bt, combo)
        res = run_advanced_backtest(run_p)
        m = res["metrics"]
        sc = _score_objective(m, objective)
        row = {
            "params": combo,
            "score": round(sc, 4),
            "totalReturnPct": m["totalReturnPct"],
            "cagrPct": m["cagrPct"],
            "sharpeRatio": m["sharpeRatio"],
            "sortinoRatio": m["sortinoRatio"],
            "calmarRatio": m["calmarRatio"],
            "maxDrawdownPct": m["maxDrawdownPct"],
            "winRatePct": m["winRatePct"],
            "profitFactor": m["profitFactor"],
            "numTrades": m["numTrades"],
        }
        evaluated.append(row)
        return row

    for c in candidates:
        eval_combo(c)

    if method == "BAYESIAN" and len(evaluated) < max_combos and len(all_combos) > len(evaluated):
        top_seeds = sorted(evaluated, key=lambda x: x["score"], reverse=True)[:3]
        remaining = [c for c in all_combos if tuple((k, c[k]) for k in sorted(c.keys())) not in seen_keys]
        # Score remaining combos by proximity to top explored seeds
        def proximity(c: Dict[str, Any]) -> float:
            best_d = 1e9
            for s in top_seeds:
                dist = 0.0
                for k in keys:
                    span = max(1e-6, float(max(param_grid[k])) - float(min(param_grid[k])))
                    dist += abs(float(c[k]) - float(s["params"][k])) / span
                best_d = min(best_d, dist)
            return best_d

        remaining.sort(key=proximity)
        budget = max_combos - len(evaluated)
        for c in remaining[:budget]:
            eval_combo(c)

    evaluated.sort(key=lambda x: x["score"], reverse=True)
    best = evaluated[0] if evaluated else None

    # Build 2D heatmap payload from first 2 grid parameters
    heatmap: Optional[Dict[str, Any]] = None
    if len(keys) >= 2:
        x_key, y_key = keys[0], keys[1]
        x_vals = sorted(set(str(r["params"][x_key]) for r in evaluated), key=lambda s: float(s))
        y_vals = sorted(set(str(r["params"][y_key]) for r in evaluated), key=lambda s: float(s))
        cells = []
        for r in evaluated:
            xi = x_vals.index(str(r["params"][x_key]))
            yi = y_vals.index(str(r["params"][y_key]))
            cells.append([xi, yi, r["score"]])
        heatmap = {"xParam": x_key, "yParam": y_key, "xLabels": x_vals, "yLabels": y_vals, "cells": cells}

    # Sensitivity around best for primary parameter
    sensitivity: List[Dict[str, Any]] = []
    if keys and best:
        p0 = keys[0]
        grouped: Dict[str, List[float]] = {}
        for r in evaluated:
            grouped.setdefault(str(r["params"][p0]), []).append(r["score"])
        for val_str in sorted(grouped.keys(), key=lambda s: float(s)):
            sensitivity.append({
                "paramValue": val_str,
                "avgScore": round(statistics.mean(grouped[val_str]), 4),
                "maxScore": round(max(grouped[val_str]), 4),
            })

    return {
        "method": method,
        "objectiveMetric": objective,
        "totalPossibleCombinations": len(all_combos),
        "candidatesEvaluated": len(evaluated),
        "best": best,
        "results": evaluated,
        "heatmap": heatmap,
        "sensitivity": sensitivity,
    }


def run_walk_forward_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    window_mode = str(payload.get("windowMode", "ROLLING")).upper()
    folds_count = max(2, min(8, int(payload.get("foldsCount", 4))))
    objective = str(payload.get("objectiveMetric", "SHARPE_RATIO")).upper()
    param_grid = _expand_param_grid(payload.get("paramGrid") or {"fastPeriod": [10, 15, 20], "slowPeriod": [35, 50]})
    base_bt = dict(payload.get("backtestPayload") or payload)
    base_bt["monteCarloRuns"] = 50

    # Collect sorted union of trading dates across assets
    date_set = set()
    for a in base_bt.get("assets") or []:
        for p in a.get("prices") or []:
            d = str(p["date"])[:10]
            if base_bt.get("startDate", "1900-01-01") <= d <= base_bt.get("endDate", "2999-12-31"):
                date_set.add(d)
    dates = sorted(date_set)
    if len(dates) < folds_count * 15:
        raise ValueError("Rentang tanggal tidak mencukupi untuk analisis Walk-Forward multi-fold (butuh lebih banyak bar).")

    keys = list(param_grid.keys())
    combos = [dict(zip(keys, vals)) for vals in itertools.product(*[param_grid[k] for k in keys])]
    if "fastPeriod" in keys and "slowPeriod" in keys:
        combos = [c for c in combos if float(c["fastPeriod"]) < float(c["slowPeriod"])] or combos
    combos = combos[:24]

    n = len(dates)
    oos_chunk = max(8, int(n * 0.45) // folds_count)
    folds_result: List[Dict[str, Any]] = []
    chosen_param_signatures: List[str] = []

    for f_idx in range(folds_count):
        oos_end_idx = n - (folds_count - 1 - f_idx) * oos_chunk - 1
        oos_start_idx = max(12, oos_end_idx - oos_chunk + 1)
        val_len = max(6, int(oos_chunk * 0.5))
        val_end_idx = oos_start_idx - 1
        val_start_idx = max(6, val_end_idx - val_len + 1)
        is_end_idx = val_start_idx - 1
        is_start_idx = 0 if window_mode == "EXPANDING" else max(0, is_end_idx - max(25, oos_chunk * 2))

        if is_end_idx - is_start_idx < 8 or val_end_idx <= val_start_idx or oos_end_idx <= oos_start_idx:
            continue

        is_start, is_end = dates[is_start_idx], dates[is_end_idx]
        val_start, val_end = dates[val_start_idx], dates[val_end_idx]
        oos_start, oos_end = dates[oos_start_idx], dates[oos_end_idx]

        # 1. Optimize on In-Sample
        best_combo = combos[0]
        best_is_score = -1e9
        best_is_metrics: Dict[str, Any] = {}
        for c in combos:
            p_is = _apply_params_to_payload({**base_bt, "startDate": is_start, "endDate": is_end}, c)
            try:
                res_is = run_advanced_backtest(p_is)
                sc = _score_objective(res_is["metrics"], objective)
                if sc > best_is_score:
                    best_is_score = sc
                    best_combo = c
                    best_is_metrics = res_is["metrics"]
            except Exception:
                continue

        # 2. Validate on Validation window + Test on Out-of-Sample window
        p_val = _apply_params_to_payload({**base_bt, "startDate": val_start, "endDate": val_end}, best_combo)
        p_oos = _apply_params_to_payload({**base_bt, "startDate": oos_start, "endDate": oos_end}, best_combo)
        res_val = run_advanced_backtest(p_val)
        res_oos = run_advanced_backtest(p_oos)

        sig = "|".join(f"{k}={best_combo[k]}" for k in sorted(best_combo.keys()))
        chosen_param_signatures.append(sig)

        folds_result.append({
            "fold": f_idx + 1,
            "inSamplePeriod": f"{is_start} s/d {is_end}",
            "validationPeriod": f"{val_start} s/d {val_end}",
            "outOfSamplePeriod": f"{oos_start} s/d {oos_end}",
            "optimalParams": best_combo,
            "inSampleReturnPct": best_is_metrics.get("totalReturnPct", 0.0),
            "inSampleSharpe": best_is_metrics.get("sharpeRatio", 0.0),
            "validationReturnPct": res_val["metrics"]["totalReturnPct"],
            "validationSharpe": res_val["metrics"]["sharpeRatio"],
            "outOfSampleReturnPct": res_oos["metrics"]["totalReturnPct"],
            "outOfSampleSharpe": res_oos["metrics"]["sharpeRatio"],
            "outOfSampleMaxDDPct": res_oos["metrics"]["maxDrawdownPct"],
        })

    if not folds_result:
        raise ValueError("Tidak ada fold Walk-Forward yang valid pada rentang data ini.")

    avg_is_ret = statistics.mean(f["inSampleReturnPct"] for f in folds_result)
    avg_oos_ret = statistics.mean(f["outOfSampleReturnPct"] for f in folds_result)
    avg_is_sh = statistics.mean(f["inSampleSharpe"] for f in folds_result)
    avg_oos_sh = statistics.mean(f["outOfSampleSharpe"] for f in folds_result)

    # Parameter stability: frequency of modal parameter signature across folds
    unique_sigs = len(set(chosen_param_signatures))
    stability_pct = (1.0 - (unique_sigs - 1) / max(1, len(folds_result))) * 100.0
    degradation = (avg_is_sh - avg_oos_sh) / max(0.1, abs(avg_is_sh)) if avg_is_sh > 0 else 0.0

    overfit_risk = "LOW"
    warnings: List[str] = []
    if avg_oos_sh < 0.2 or degradation > 0.55:
        overfit_risk = "HIGH"
        warnings.append("Indikasi overfitting tinggi: kinerja Out-of-Sample turun signifikan dibanding In-Sample.")
    elif degradation > 0.30 or stability_pct < 50.0:
        overfit_risk = "MODERATE"
        warnings.append("Stabilitas parameter moderat; periksa sensitivitas parameter sebelum live deployment.")

    return {
        "windowMode": window_mode,
        "objectiveMetric": objective,
        "foldsCount": len(folds_result),
        "folds": folds_result,
        "summary": {
            "avgInSampleReturnPct": round(avg_is_ret, 2),
            "avgOutOfSampleReturnPct": round(avg_oos_ret, 2),
            "avgInSampleSharpe": round(avg_is_sh, 3),
            "avgOutOfSampleSharpe": round(avg_oos_sh, 3),
            "parameterStabilityPct": round(stability_pct, 1),
            "efficiencyRatio": round(avg_oos_sh / max(0.05, avg_is_sh), 3) if avg_is_sh > 0 else 0.0,
            "overfittingRisk": overfit_risk,
            "warnings": warnings,
        },
    }


def run_monte_carlo_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    method = str(payload.get("method", "TRADE_BOOTSTRAP")).upper()
    iterations = max(100, min(10_000, int(payload.get("iterations", 1000))))
    seed = int(payload.get("seed", 42))
    initial_capital = float(payload.get("initialCapital", 100_000_000))
    ruin_threshold_pct = float(payload.get("ruinThresholdPct", 30.0))

    trade_returns_pct: List[float] = [float(x) for x in (payload.get("tradeReturnsPct") or [])]
    daily_returns: List[float] = [float(x) for x in (payload.get("dailyReturns") or [])]

    if method == "TRADE_BOOTSTRAP" and len(trade_returns_pct) >= 2:
        sample_pool = [r / 100.0 for r in trade_returns_pct]
        horizon = int(payload.get("horizonSteps") or len(sample_pool))
    elif daily_returns:
        sample_pool = daily_returns
        horizon = int(payload.get("horizonSteps") or len(sample_pool))
        method = "RETURN_BOOTSTRAP"
    elif trade_returns_pct:
        sample_pool = [r / 100.0 for r in trade_returns_pct]
        horizon = max(10, len(sample_pool))
    else:
        raise ValueError("Simulasi Monte Carlo membutuhkan riwayat trade atau daily returns dari backtest.")

    rng = random.Random(seed)
    checkpoints = 24
    step_indices = sorted(set(max(0, min(horizon - 1, int(round(i * (horizon - 1) / (checkpoints - 1))))) for i in range(checkpoints)))

    final_equities: List[float] = []
    max_drawdowns: List[float] = []
    paths_at_step: List[List[float]] = [[] for _ in step_indices]
    ruin_count = 0
    ruin_equity_floor = initial_capital * (1.0 - ruin_threshold_pct / 100.0)

    for _ in range(iterations):
        eq = initial_capital
        peak = eq
        worst_dd = 0.0
        hit_ruin = False
        step_ptr = 0
        for t in range(horizon):
            r = rng.choice(sample_pool)
            eq = max(1.0, eq * (1.0 + r))
            if eq > peak:
                peak = eq
            dd = ((eq - peak) / peak) * 100.0
            if dd < worst_dd:
                worst_dd = dd
            if eq <= ruin_equity_floor:
                hit_ruin = True
            while step_ptr < len(step_indices) and t == step_indices[step_ptr]:
                paths_at_step[step_ptr].append(eq)
                step_ptr += 1

        final_equities.append(eq)
        max_drawdowns.append(abs(worst_dd))
        if hit_ruin:
            ruin_count += 1

    final_equities.sort()
    max_drawdowns.sort()

    def pct_val(arr: List[float], q: float) -> float:
        idx = max(0, min(len(arr) - 1, int(q * (len(arr) - 1))))
        return round(arr[idx], 2)

    fan_chart: List[Dict[str, Any]] = []
    for k, s_idx in enumerate(step_indices):
        col = sorted(paths_at_step[k])
        fan_chart.append({
            "step": s_idx + 1,
            "p5": pct_val(col, 0.05),
            "p25": pct_val(col, 0.25),
            "p50": pct_val(col, 0.50),
            "p75": pct_val(col, 0.75),
            "p95": pct_val(col, 0.95),
        })

    prob_loss = (sum(1 for v in final_equities if v < initial_capital) / iterations) * 100.0
    prob_dd_10 = (sum(1 for d in max_drawdowns if d >= 10.0) / iterations) * 100.0
    prob_dd_20 = (sum(1 for d in max_drawdowns if d >= 20.0) / iterations) * 100.0
    prob_dd_30 = (sum(1 for d in max_drawdowns if d >= 30.0) / iterations) * 100.0
    risk_of_ruin = (ruin_count / iterations) * 100.0

    # Histogram buckets (12 bins)
    lo_f, hi_f = final_equities[0], final_equities[-1]
    span = max(1.0, hi_f - lo_f)
    bins = 12
    hist = []
    for b in range(bins):
        b_lo = lo_f + b * (span / bins)
        b_hi = lo_f + (b + 1) * (span / bins)
        cnt = sum(1 for v in final_equities if (b_lo <= v < b_hi) or (b == bins - 1 and v == b_hi))
        hist.append({"rangeStart": round(b_lo, 0), "rangeEnd": round(b_hi, 0), "count": cnt})

    return {
        "method": method,
        "iterations": iterations,
        "horizonSteps": horizon,
        "initialCapital": initial_capital,
        "ruinThresholdPct": ruin_threshold_pct,
        "percentiles": {
            "p5": pct_val(final_equities, 0.05),
            "p25": pct_val(final_equities, 0.25),
            "p50": pct_val(final_equities, 0.50),
            "p75": pct_val(final_equities, 0.75),
            "p95": pct_val(final_equities, 0.95),
        },
        "drawdownStats": {
            "medianMaxDDPct": pct_val(max_drawdowns, 0.50),
            "p95MaxDDPct": pct_val(max_drawdowns, 0.95),
            "probDD10Pct": round(prob_dd_10, 2),
            "probDD20Pct": round(prob_dd_20, 2),
            "probDD30Pct": round(prob_dd_30, 2),
        },
        "probLossPct": round(prob_loss, 2),
        "riskOfRuinPct": round(risk_of_ruin, 2),
        "fanChart": fan_chart,
        "histogram": hist,
        "caveat": (
            "Asumsi Bootstrap i.i.d.: pengacakan ulang sampel historis mengasumsikan independensi antar-observasi; "
            "rezim korelasi krisis atau autokorelasi volatilitas dapat menghasilkan ekor risiko lebih lebar di pasar riil."
        ),
    }
