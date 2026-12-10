#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Optimization (Grid/Random/Bayesian/Genetic),
Walk-Forward, Monte Carlo (with Cost/Slippage/Size Stress), 8-Scenario Stress Testing,
Side-by-Side Strategy Comparison & Adaptive 10-Regime Intelligence.
"""

import copy
import itertools
import math
import random
import statistics
from typing import Any, Dict, List, Optional, Tuple

from data_pipeline import normalize_and_validate_bars, resample_ohlcv
from engine_v2 import run_advanced_backtest
from quant_intelligence import classify_market_regimes, generate_analytics_insight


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
        return 0.45 * sharpe + 0.30 * (cagr / 15.0) + 0.25 * min(calmar, 5.0) - (0.02 * max(0.0, max_dd - 20.0))
    return sharpe


def _apply_params_to_payload(base_payload: Dict[str, Any], combo: Dict[str, Any]) -> Dict[str, Any]:
    p = copy.deepcopy(base_payload)
    sp = dict(p.get("strategyParams") or {})
    rc = dict(p.get("riskControls") or {})
    dsl = copy.deepcopy(p.get("strategyDsl")) if p.get("strategyDsl") else None

    def bind_group(grp: Dict[str, Any], key: str, val: Any):
        for cond in grp.get("conditions") or []:
            right_op = cond.get("right")
            left_op = cond.get("left")
            # Bind threshold constants if alias matches
            if isinstance(right_op, dict) and right_op.get("kind") == "CONSTANT":
                if right_op.get("paramAlias") == key:
                    right_op["value"] = val
                elif key in ("rsiOversold", "oversold") and isinstance(left_op, dict) and left_op.get("indicator") == "RSI" and str(cond.get("operator")) in ("<", "<="):
                    right_op["value"] = val
                elif key in ("rsiOverbought", "overbought") and isinstance(left_op, dict) and left_op.get("indicator") == "RSI" and str(cond.get("operator")) in (">", ">="):
                    right_op["value"] = val
                elif key in ("zscoreEntry", "zThreshold") and isinstance(left_op, dict) and left_op.get("indicator") == "ZSCORE":
                    right_op["value"] = val

            for side_key in ("left", "right", "upper"):
                op = cond.get(side_key)
                if not isinstance(op, dict) or op.get("kind") != "INDICATOR":
                    continue
                params_dict = op.setdefault("params", {})
                if op.get("paramAlias") == key:
                    if "period" in params_dict or not params_dict:
                        params_dict["period"] = val
                    elif "kPeriod" in params_dict:
                        params_dict["kPeriod"] = val
                elif key == "fastPeriod" and (op.get("paramAlias") == "fastPeriod" or str(op.get("indicator")) == "MACD"):
                    if str(op.get("indicator")) == "MACD":
                        params_dict["fast"] = val
                    else:
                        params_dict["period"] = val
                elif key == "slowPeriod" and (op.get("paramAlias") == "slowPeriod" or str(op.get("indicator")) == "MACD"):
                    if str(op.get("indicator")) == "MACD":
                        params_dict["slow"] = val
                    else:
                        params_dict["period"] = val
                elif key == "period" and "period" in params_dict and op.get("paramAlias") not in ("fastPeriod", "slowPeriod"):
                    params_dict["period"] = val
                elif key in params_dict:
                    params_dict[key] = val

        for sg in grp.get("groups") or []:
            bind_group(sg, key, val)

    for k, v in combo.items():
        if k in ("stopLossPct", "takeProfitPct", "trailingStopPct", "maxHoldingDays", "reentryCooldownDays"):
            rc[k] = v
        elif k in ("maxPositions", "percentEquity", "riskPerTradePct"):
            p[k] = v
        else:
            sp[k] = v
            if dsl:
                for grp_key in ("entryRules", "exitRules"):
                    for grp in dsl.get(grp_key) or []:
                        bind_group(grp, k, v)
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

    if "fastPeriod" in keys and "slowPeriod" in keys:
        filtered = [c for c in all_combos if float(c["fastPeriod"]) < float(c["slowPeriod"])]
        if filtered:
            all_combos = filtered

    rng = random.Random(seed)
    base_bt = dict(payload.get("backtestPayload") or payload)
    base_bt["monteCarloRuns"] = 50

    evaluated: List[Dict[str, Any]] = []
    seen_keys = set()

    def combo_sig(c: Dict[str, Any]) -> Tuple[Tuple[str, Any], ...]:
        return tuple((k, c[k]) for k in sorted(c.keys()))

    def eval_combo(combo: Dict[str, Any]) -> Dict[str, Any]:
        c_key = combo_sig(combo)
        if c_key in seen_keys:
            return next(x for x in evaluated if combo_sig(x["params"]) == c_key)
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

    if method == "GENETIC":
        pop_size = min(len(all_combos), max(8, min(16, max_combos // 3)))
        pop = rng.sample(all_combos, pop_size)
        for c in pop:
            eval_combo(c)
        generations = max(1, (max_combos - len(evaluated)) // max(2, pop_size // 2))
        for _gen in range(generations):
            if len(evaluated) >= max_combos or len(evaluated) >= len(all_combos):
                break
            ranked = sorted(evaluated, key=lambda x: x["score"], reverse=True)
            elites = [r["params"] for r in ranked[: max(3, pop_size // 3)]]
            children: List[Dict[str, Any]] = []
            while len(children) < max(4, pop_size // 2) and len(evaluated) + len(children) < max_combos:
                p1, p2 = rng.choice(elites), rng.choice(elites)
                child = {}
                for k in keys:
                    if rng.random() < 0.25:
                        child[k] = rng.choice(param_grid[k])
                    else:
                        child[k] = p1[k] if rng.random() < 0.5 else p2[k]
                if "fastPeriod" in keys and "slowPeriod" in keys and float(child["fastPeriod"]) >= float(child["slowPeriod"]):
                    continue
                if combo_sig(child) not in seen_keys:
                    children.append(child)
            if not children:
                rem = [c for c in all_combos if combo_sig(c) not in seen_keys]
                if not rem:
                    break
                children = rng.sample(rem, min(len(rem), 4))
            for ch in children:
                eval_combo(ch)
    elif method == "RANDOM":
        for c in rng.sample(all_combos, min(len(all_combos), max_combos)):
            eval_combo(c)
    elif method == "BAYESIAN":
        init_n = min(len(all_combos), max(8, max_combos // 2))
        for c in rng.sample(all_combos, init_n):
            eval_combo(c)
        if len(evaluated) < max_combos and len(all_combos) > len(evaluated):
            top_seeds = sorted(evaluated, key=lambda x: x["score"], reverse=True)[:3]
            remaining = [c for c in all_combos if combo_sig(c) not in seen_keys]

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
            for c in remaining[: max_combos - len(evaluated)]:
                eval_combo(c)
    else:
        for c in all_combos[:max_combos]:
            eval_combo(c)

    evaluated.sort(key=lambda x: x["score"], reverse=True)
    best = evaluated[0] if evaluated else None

    # Identify robust parameter plateau (top quartile / top 5 parameter span)
    top_slice = evaluated[: min(5, len(evaluated))]
    top5_scores = [r["score"] for r in top_slice]
    top5_avg = statistics.mean(top5_scores) if top5_scores else 0.0
    top5_std = statistics.stdev(top5_scores) if len(top5_scores) >= 2 else 0.0
    plateau_ranges = {}
    for k in keys:
        vals_k = [float(r["params"][k]) for r in top_slice if k in r["params"]]
        if vals_k:
            plateau_ranges[k] = {"min": min(vals_k), "max": max(vals_k)}
    range_desc = ", ".join(f"{k}: {v['min']}–{v['max']}" for k, v in plateau_ranges.items())
    peak_drop = (best["score"] - top5_avg) if best else 0.0
    overfit_risk = "HIGH" if (peak_drop > 0.6 or top5_std > 0.5) else ("MODERATE" if peak_drop > 0.25 else "LOW")
    robust_warning = (
        "Terdapat selisih curam antara kandidat puncak dan tetangganya — waspadai curve-fitting."
        if overfit_risk == "HIGH"
        else "Zona parameter teratas membentuk plateau yang relatif stabil."
        if overfit_risk == "LOW"
        else "Sensitivitas parameter tergolong moderat; konfirmasi dengan Walk-Forward."
    )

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

    out = {
        "method": method,
        "objectiveMetric": objective,
        "totalPossibleCombinations": len(all_combos),
        "candidatesEvaluated": len(evaluated),
        "best": best,
        "results": evaluated,
        "heatmap": heatmap,
        "sensitivity": sensitivity,
        "robustnessZone": {
            "recommendedRanges": plateau_ranges,
            "recommendedRangeSummary": range_desc or "N/A",
            "top5AvgScore": round(top5_avg, 4),
            "top5StdScore": round(top5_std, 4),
            "warning": robust_warning,
        },
        "overfittingRisk": overfit_risk,
    }
    out["insightEngine"] = generate_analytics_insight("OPTIMIZATION", out)
    return out


def run_walk_forward_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    window_mode = str(payload.get("windowMode", "ROLLING")).upper()
    folds_count = max(2, min(8, int(payload.get("foldsCount", 4))))
    objective = str(payload.get("objectiveMetric", "SHARPE_RATIO")).upper()
    param_grid = _expand_param_grid(payload.get("paramGrid") or {"fastPeriod": [10, 15, 20], "slowPeriod": [35, 50]})
    base_bt = dict(payload.get("backtestPayload") or payload)
    base_bt["monteCarloRuns"] = 50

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

    out = {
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
    out["insightEngine"] = generate_analytics_insight("WALK_FORWARD", out)
    return out


def run_monte_carlo_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    method = str(payload.get("method", "TRADE_BOOTSTRAP")).upper()
    iterations = max(100, min(10_000, int(payload.get("iterations", 1000))))
    seed = int(payload.get("seed", 42))
    initial_capital = float(payload.get("initialCapital", 100_000_000))
    ruin_threshold_pct = float(payload.get("ruinThresholdPct", 30.0))
    cost_stress_bps = float(payload.get("extraCostBps", 0.0)) / 10000.0
    pos_size_mult = max(0.2, min(2.0, float(payload.get("positionSizeMultiplier", 1.0))))

    trade_returns_pct: List[float] = [float(x) for x in (payload.get("tradeReturnsPct") or [])]
    daily_returns: List[float] = [float(x) for x in (payload.get("dailyReturns") or [])]

    if method in ("TRADE_BOOTSTRAP", "SEQUENCE_SHUFFLE") and len(trade_returns_pct) >= 2:
        sample_pool = [max(-0.95, (r / 100.0) * pos_size_mult - cost_stress_bps) for r in trade_returns_pct]
        horizon = int(payload.get("horizonSteps") or len(sample_pool))
    elif daily_returns:
        sample_pool = [max(-0.95, r * pos_size_mult - (cost_stress_bps * 0.15)) for r in daily_returns]
        horizon = int(payload.get("horizonSteps") or len(sample_pool))
        method = "RETURN_BOOTSTRAP"
    elif trade_returns_pct:
        sample_pool = [max(-0.95, (r / 100.0) * pos_size_mult - cost_stress_bps) for r in trade_returns_pct]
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
        seq = list(sample_pool) if method == "SEQUENCE_SHUFFLE" else []
        if method == "SEQUENCE_SHUFFLE":
            rng.shuffle(seq)
        for t in range(horizon):
            r = seq[t % len(seq)] if method == "SEQUENCE_SHUFFLE" else rng.choice(sample_pool)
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

    lo_f, hi_f = final_equities[0], final_equities[-1]
    span = max(1.0, hi_f - lo_f)
    bins = 12
    hist = []
    for b in range(bins):
        b_lo = lo_f + b * (span / bins)
        b_hi = lo_f + (b + 1) * (span / bins)
        cnt = sum(1 for v in final_equities if (b_lo <= v < b_hi) or (b == bins - 1 and v == b_hi))
        hist.append({"rangeStart": round(b_lo, 0), "rangeEnd": round(b_hi, 0), "count": cnt})

    out = {
        "method": method,
        "iterations": iterations,
        "horizonSteps": horizon,
        "initialCapital": initial_capital,
        "ruinThresholdPct": ruin_threshold_pct,
        "extraCostBps": round(cost_stress_bps * 10000.0, 1),
        "positionSizeMultiplier": pos_size_mult,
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
            "Asumsi Bootstrap / Shuffle mengandalkan distribusi sampel historis yang diamati "
            f"(stress biaya tambahan +{cost_stress_bps * 10000:.0f} bps, skala posisi {pos_size_mult:.2f}x); "
            "rezim korelasi krisis dapat menghasilkan ekor risiko lebih lebar di pasar riil."
        ),
    }
    out["insightEngine"] = generate_analytics_insight("MONTE_CARLO", out)
    return out


def run_stress_tests(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Executes the 8 required institutional Stress Testing Scenarios on actual OHLCV data
    under realistic BEI execution rules:
    1. Market Crash, 2. High Volatility, 3. Low Liquidity, 4. Bear Market,
    5. Sideways Market, 6. Gap Risk, 7. Consecutive Losses, 8. Transaction Cost Expansion.
    """
    base_bt = copy.deepcopy(payload.get("backtestPayload") or payload)
    base_bt["monteCarloRuns"] = 100
    baseline = run_advanced_backtest(base_bt)
    base_m = baseline["metrics"]

    def summarize_case(
        sc_id: str,
        label: str,
        hypothesis: str,
        sim_res: Optional[Dict[str, Any]],
        alt_return: Optional[float] = None,
        alt_dd: Optional[float] = None,
        alt_sharpe: Optional[float] = None,
    ) -> Dict[str, Any]:
        if sim_res is not None:
            m = sim_res["metrics"]
            ret = float(m["totalReturnPct"])
            dd = float(m["maxDrawdownPct"])
            sh = float(m["sharpeRatio"])
            pf = float(m["profitFactor"])
            fees = float(m["totalFeesPaid"])
        else:
            ret = float(alt_return or 0.0)
            dd = float(alt_dd or 0.0)
            sh = float(alt_sharpe or 0.0)
            pf = float(base_m["profitFactor"])
            fees = float(base_m["totalFeesPaid"])

        ret_delta = ret - float(base_m["totalReturnPct"])
        dd_abs = abs(dd)
        status = "PASS" if (dd_abs < 22.0 and ret > -12.0) else ("WATCH" if dd_abs < 32.0 else "FRAGILE")
        return {
            "scenarioId": sc_id,
            "scenarioName": label,
            "stressAssumption": hypothesis,
            "returnPct": round(ret, 2),
            "returnDeltaVsBaselinePct": round(ret_delta, 2),
            "maxDrawdownPct": round(dd, 2),
            "sharpeRatio": round(sh, 2),
            "profitFactor": round(pf, 2),
            "totalFeesPaid": round(fees, 2),
            "status": status,
        }

    scenarios: List[Dict[str, Any]] = []

    # 1. Market Crash (-18% shock compression over mid-window / crisis replay)
    crash_p = copy.deepcopy(base_bt)
    for a in crash_p.get("assets") or []:
        pxs = a.get("prices") or []
        mid = len(pxs) // 2
        for j in range(mid, min(len(pxs), mid + 15)):
            mult = 1.0 - 0.014 * (j - mid + 1)
            for fk in ("open", "high", "low", "close"):
                pxs[j][fk] = max(50.0, float(pxs[j][fk]) * mult)
        for j in range(min(len(pxs), mid + 15), len(pxs)):
            for fk in ("open", "high", "low", "close"):
                pxs[j][fk] = max(50.0, float(pxs[j][fk]) * 0.79)
    scenarios.append(summarize_case("MARKET_CRASH", "Market Crash (-21% Shock)", "Kejutan penurunan cepat -21% pada jendela tengah untuk menguji efektivitas stop-loss dan pengendalian tail risk.", run_advanced_backtest(crash_p)))

    # 2. High Volatility (widened intraday range +1.6x noise)
    hv_p = copy.deepcopy(base_bt)
    hv_p["slippagePct"] = float(hv_p.get("slippagePct", 0.001)) * 2.0
    for a in hv_p.get("assets") or []:
        for bar in a.get("prices") or []:
            c = float(bar["close"])
            bar["high"] = max(c, float(bar["high"]) * 1.022)
            bar["low"] = max(50.0, min(c, float(bar["low"]) * 0.978))
    scenarios.append(summarize_case("HIGH_VOLATILITY", "High Volatility (+2x Slippage & Range)", "Rentang High-Low melebar dan slippage naik 2x lipat.", run_advanced_backtest(hv_p)))

    # 3. Low Liquidity (75% drop in daily volume + 5% max participation + wider spread)
    ll_p = copy.deepcopy(base_bt)
    ll_p["maxVolumeParticipationPct"] = 5.0
    ll_p["spreadPct"] = 0.004
    for a in ll_p.get("assets") or []:
        for bar in a.get("prices") or []:
            bar["volume"] = max(1000.0, float(bar.get("volume", 100_000.0)) * 0.25)
    scenarios.append(summarize_case("LOW_LIQUIDITY", "Low Liquidity (Volume -75%, Spread 40 bps)", "Volume pasar turun 75%, batas partisipasi 5%, dan spread melebar menjadi 0.40%.", run_advanced_backtest(ll_p)))

    # 4. Bear Market (-0.08% daily drift drag across window)
    bear_p = copy.deepcopy(base_bt)
    for a in bear_p.get("assets") or []:
        pxs = a.get("prices") or []
        for idx_b, bar in enumerate(pxs):
            drag = (0.9991 ** idx_b)
            for fk in ("open", "high", "low", "close"):
                bar[fk] = max(50.0, float(bar[fk]) * drag)
    scenarios.append(summarize_case("BEAR_MARKET", "Bear Market Secular (-20%/thn Drift)", "Tren pasar turun berkepanjangan menguji apakah filter tren melindungi modal.", run_advanced_backtest(bear_p)))

    # 5. Sideways Market (detrended oscillation around window median)
    sw_p = copy.deepcopy(base_bt)
    for a in sw_p.get("assets") or []:
        pxs = a.get("prices") or []
        if pxs:
            anchor = float(pxs[0]["close"])
            for idx_b, bar in enumerate(pxs):
                wave = anchor * (1.0 + 0.045 * math.sin(idx_b * 0.45))
                ratio = wave / max(1.0, float(bar["close"]))
                for fk in ("open", "high", "low", "close"):
                    bar[fk] = max(50.0, float(bar[fk]) * ratio)
    scenarios.append(summarize_case("SIDEWAYS_MARKET", "Sideways Whipsaw Regime", "Harga berosilasi datar dalam rentang +-4.5% untuk menguji ketahanan terhadap sinyal whipsaw.", run_advanced_backtest(sw_p)))

    # 6. Gap Risk (-4.5% overnight gap down every 22 trading bars)
    gap_p = copy.deepcopy(base_bt)
    for a in gap_p.get("assets") or []:
        pxs = a.get("prices") or []
        cum_gap = 1.0
        for idx_b, bar in enumerate(pxs):
            if idx_b > 10 and idx_b % 25 == 0:
                bar["open"] = max(50.0, float(bar["open"]) * cum_gap * 0.955)
                bar["low"] = max(50.0, float(bar["low"]) * cum_gap * 0.945)
                bar["high"] = max(50.0, float(bar["high"]) * cum_gap * 0.97)
                bar["close"] = max(50.0, float(bar["close"]) * cum_gap * 0.96)
                cum_gap *= 0.985
            else:
                for fk in ("open", "high", "low", "close"):
                    bar[fk] = max(50.0, float(bar[fk]) * cum_gap)
    scenarios.append(summarize_case("GAP_RISK", "Overnight Gap-Down Risk (-4.5%)", "Simulasi gap pembukaan di bawah level stop-loss untuk mengukur selip eksekusi.", run_advanced_backtest(gap_p)))

    # 7. Consecutive Losses Stress (Monte Carlo adverse 6-loss clustering stress)
    tr_rets = [float(t["returnPct"]) for t in baseline.get("pairedTrades") or []]
    losses_only = sorted([r for r in tr_rets if r < 0])
    worst_losses = losses_only[:5] if losses_only else [-3.0, -4.0, -5.0]
    avg_worst_loss = statistics.mean(worst_losses) / 100.0
    consec_dd = ((1.0 + avg_worst_loss) ** 6 - 1.0) * 100.0
    scenarios.append(
        summarize_case(
            "CONSECUTIVE_LOSSES",
            "6 Consecutive Worst Losses Streak",
            f"Dampak 6 kerugian terburuk berturut-turut (rata-rata {avg_worst_loss*100:.2f}% per trade) terhadap ekuitas.",
            None,
            alt_return=float(base_m["totalReturnPct"]) + consec_dd * 0.65,
            alt_dd=min(float(base_m["maxDrawdownPct"]), consec_dd),
            alt_sharpe=float(base_m["sharpeRatio"]) * 0.6,
        )
    )

    # 8. Transaction Cost Expansion (2.5x Fees + 2.5x Slippage)
    fee_p = copy.deepcopy(base_bt)
    fee_p["buyFeePct"] = float(fee_p.get("buyFeePct", 0.0015)) * 2.5
    fee_p["sellFeePct"] = float(fee_p.get("sellFeePct", 0.0025)) * 2.5
    fee_p["slippagePct"] = float(fee_p.get("slippagePct", 0.0010)) * 2.5
    scenarios.append(summarize_case("COST_EXPANSION", "Transaction Cost Expansion (2.5x)", "Biaya broker beli/jual dan slippage naik 2.5x lipat.", run_advanced_backtest(fee_p)))

    pass_cnt = sum(1 for s in scenarios if s["status"] == "PASS")
    fragile = [s["scenarioName"] for s in scenarios if s["status"] == "FRAGILE"]
    worst_sc = min(scenarios, key=lambda s: s["returnPct"])

    insight = {
        "layer1": {
            "condition": f"Stress Testing menjalankan 8 skenario tekanan ekstrem terhadap baseline (Return {base_m['totalReturnPct']:+.2f}%, MaxDD {base_m['maxDrawdownPct']:.2f}%).",
            "keyFinding": f"{pass_cnt}/8 skenario berstatus PASS; skenario terberat adalah {worst_sc['scenarioName']} dengan return {worst_sc['returnPct']:+.2f}% dan MaxDD {worst_sc['maxDrawdownPct']:.2f}%.",
            "mainRisk": f"Kelemahan utama muncul pada: {', '.join(fragile) if fragile else 'Tidak ada skenario FRAGILE berat, tetap waspadai kombinasi volatilitas & gap.'}",
            "recommendation": "Turunkan ukuran posisi per transaksi atau aktifkan ATR Trailing Stop jika gap/crash mendorong MaxDD di atas 25%.",
        },
        "layer2": {
            "executiveSummary": f"Dari 8 pengujian ketahanan, strategi mempertahankan status PASS pada {pass_cnt} kondisi ekstrem. Penurunan terbesar terjadi pada {worst_sc['scenarioName']}.",
            "descriptive": "Tabel skenario memperlihatkan perubahan Return, Max Drawdown, Sharpe, dan biaya transaksi secara langsung terhadap skenario baseline.",
            "diagnostic": {
                "verifiedFacts": [f"{s['scenarioName']}: Return {s['returnPct']:+.2f}%, MaxDD {s['maxDrawdownPct']:.2f}%, Status {s['status']}" for s in scenarios],
                "plausibleHypotheses": ["Strategi dengan turnover tinggi lebih sensitif terhadap ekspansi biaya 2.5x dan likuiditas tipis dibanding strategi swing jangka menengah."],
            },
            "predictive": {
                "caveat": "Stress testing menguji skenario stres sintetis atas data historis untuk memetakan kerentanan struktural.",
                "bullish": {"label": "Ketahanan Kuat", "probabilityPct": 40, "projectedReturnRange": "Semua skenario > -15% DD", "trigger": "Risk budget <= 1.5% per trade.", "invalidation": "Gap melebihi 10%."},
                "base": {"label": "Sensitivitas Moderat", "probabilityPct": 40, "projectedReturnRange": "1–2 skenario WATCH", "trigger": "Biaya normal BEI.", "invalidation": "Krisis likuiditas berkepanjangan."},
                "bearish": {"label": "Rentan Ekor Risiko", "probabilityPct": 20, "projectedReturnRange": "MaxDD > 30% di Crash/Gap", "trigger": "Posisi terkonsentrasi tanpa trailing stop.", "invalidation": "Perlu de-leveraging."},
            },
            "prescriptive": [{"priority": "TINGGI", "action": "Perketat Batas Risiko Sebelum Live", "rationale": f"Skenario {worst_sc['scenarioName']} menekan MaxDD ke {worst_sc['maxDrawdownPct']:.2f}%.", "consequence": "Mengurangi return puncak sedikit tetapi menjaga kelangsungan modal."}],
            "strategicAlternatives": [],
            "nextBestExperiment": {"hypothesis": "Tambahkan volatility position scaling.", "method": "Ubah Position Sizing menjadi ATR_BASED dan jalankan ulang Stress Test.", "targetParameterOrRule": "positionSizing = ATR_BASED", "expectedOutcome": "Jumlah skenario PASS meningkat."},
            "methodology": "Setiap skenario memodifikasi struktur OHLCV, volume, atau biaya lalu menjalankan simulasi mesin backtest penuh.",
            "modelLimitations": ["Skenario stres bersifat deterministik berdasarkan parameter shock yang ditentukan."],
        },
    }

    return {
        "baseline": {
            "returnPct": base_m["totalReturnPct"],
            "maxDrawdownPct": base_m["maxDrawdownPct"],
            "sharpeRatio": base_m["sharpeRatio"],
            "profitFactor": base_m["profitFactor"],
        },
        "scenarios": scenarios,
        "passCount": pass_cnt,
        "insightEngine": insight,
    }


def run_strategy_comparison(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Side-by-side comparison of 2 to 5 strategies under identical OHLCV dates,
    universe, initial capital, execution timing, and transaction cost assumptions.
    """
    strategies = payload.get("strategies") or []
    if len(strategies) < 2:
        raise ValueError("Perbandingan strategi membutuhkan minimal 2 konfigurasi strategi.")
    strategies = strategies[:5]

    shared_cfg = {
        "universe": payload.get("universe", "LQ45"),
        "customSymbols": payload.get("customSymbols"),
        "sectorCode": payload.get("sectorCode"),
        "timeframe": payload.get("timeframe", "1D"),
        "startDate": payload.get("startDate", "2024-06-03"),
        "endDate": payload.get("endDate", "2026-11-24"),
        "initialCapital": float(payload.get("initialCapital", 100_000_000)),
        "executionTiming": payload.get("executionTiming", "NEXT_BAR_OPEN"),
        "buyFeePct": float(payload.get("buyFeePct", 0.0015)),
        "sellFeePct": float(payload.get("sellFeePct", 0.0025)),
        "slippagePct": float(payload.get("slippagePct", 0.0010)),
        "assets": payload.get("assets") or [],
        "benchmarkPrices": payload.get("benchmarkPrices") or [],
        "monteCarloRuns": 120,
    }

    entries: List[Dict[str, Any]] = []
    aligned_curves: Dict[str, Dict[str, float]] = {}
    date_order: List[str] = []

    for idx, st in enumerate(strategies):
        run_p = {
            **shared_cfg,
            "name": str(st.get("name", f"Strategi {idx + 1}")),
            "strategyType": str(st.get("strategyType", "DSL" if st.get("strategyDsl") else "MOMENTUM")),
            "strategyDsl": st.get("strategyDsl"),
            "strategyParams": st.get("strategyParams") or {},
            "riskControls": st.get("riskControls") or (st.get("strategyDsl") or {}).get("riskRules") or {},
            "maxPositions": int(st.get("maxPositions", 5)),
            "positionSizing": str(st.get("positionSizing", "PERCENT_EQUITY")),
            "allocationMethod": str(st.get("allocationMethod", "EQUAL_WEIGHT")),
        }
        res = run_advanced_backtest(run_p)
        m = res["metrics"]
        di = res["decisionIntelligence"]
        st_name = run_p["name"]
        entries.append({
            "name": st_name,
            "approach": str(st.get("approach", run_p["strategyType"])),
            "strategyType": run_p["strategyType"],
            "totalReturnPct": m["totalReturnPct"],
            "cagrPct": m["cagrPct"],
            "sharpeRatio": m["sharpeRatio"],
            "sortinoRatio": m["sortinoRatio"],
            "maxDrawdownPct": m["maxDrawdownPct"],
            "calmarRatio": m["calmarRatio"],
            "profitFactor": m["profitFactor"],
            "winRatePct": m["winRatePct"],
            "expectancyIdr": m["expectancyIdr"],
            "recoveryFactor": m["recoveryFactor"],
            "numTrades": m["numTrades"],
            "turnoverPct": m["turnoverPct"],
            "totalFeesPaid": m["totalFeesPaid"],
            "qualityScore": di["overallScore"],
            "classification": di["classification"],
            "recommendation": di["primaryRecommendation"]["category"],
            "stabilityNotes": f"OOS Sharpe {res['walkForward']['outOfSampleSharpe']:.2f}",
        })
        c_map = {pt["date"]: pt["portfolioValue"] for pt in res["equityCurve"]}
        aligned_curves[st_name] = c_map
        if not date_order:
            date_order = [pt["date"] for pt in res["equityCurve"]]

    equity_series = []
    for dt in date_order:
        row: Dict[str, Any] = {"date": dt}
        for ent in entries:
            nm = ent["name"]
            row[nm] = aligned_curves.get(nm, {}).get(dt, shared_cfg["initialCapital"])
        equity_series.append(row)

    winner_score = max(entries, key=lambda e: e["qualityScore"])
    winner_sharpe = max(entries, key=lambda e: e["sharpeRatio"])
    lowest_dd = min(entries, key=lambda e: abs(e["maxDrawdownPct"]))

    insight = {
        "layer1": {
            "condition": f"Eksperimen membandingkan {len(entries)} strategi secara berdampingan pada universe {shared_cfg['universe']} ({shared_cfg['startDate']} s/d {shared_cfg['endDate']}) dengan asumsi biaya & eksekusi identik.",
            "keyFinding": f"Skor Kualitas tertinggi diraih oleh {winner_score['name']} ({winner_score['qualityScore']:.1f}/100, {winner_score['classification']}), sementara risiko terendah dicatat {lowest_dd['name']} (MaxDD {lowest_dd['maxDrawdownPct']:.2f}%).",
            "mainRisk": "Strategi dengan frekuensi transaksi jauh lebih tinggi menanggung akumulasi fee BEI yang dapat menyamai selisih return kotor.",
            "recommendation": f"Prioritaskan {winner_score['name']} sebagai basis atau kombinasikan dengan {lowest_dd['name']} untuk meredam volatilitas portofolio.",
        },
        "layer2": {
            "executiveSummary": f"{winner_sharpe['name']} mencatat Sharpe terbaik ({winner_sharpe['sharpeRatio']:.2f}) dan {winner_score['name']} menempati peringkat teratas skor multi-dimensi ({winner_score['qualityScore']:.1f}/100).",
            "descriptive": "Semua strategi diuji dengan dataset harga, tanggal, modal awal, pembulatan lot BEI, dan biaya transaksi yang seragam.",
            "diagnostic": {
                "verifiedFacts": [
                    f"{e['name']}: CAGR {e['cagrPct']:+.2f}%, Sharpe {e['sharpeRatio']:.2f}, MaxDD {e['maxDrawdownPct']:.2f}%, Fee Rp{e['totalFeesPaid']:,.0f}, Skor {e['qualityScore']}/100"
                    for e in entries
                ],
                "plausibleHypotheses": [
                    "Perbedaan tajam antar strategi mencerminkan bagaimana setiap mekanisme menyikapi rezim trending vs sideways selama jendela uji."
                ],
            },
            "predictive": {
                "caveat": "Keunggulan historis relatif dapat bertukar posisi apabila rezim pasar berubah.",
                "bullish": {"label": "Sinergi Multi-Strategi", "probabilityPct": 42, "projectedReturnRange": "Penurunan korelasi drawdown", "trigger": "Gabungkan strategi tren + mean-reversion/smart-money.", "invalidation": "Korelasi krisis mendekati 1.0."},
                "base": {"label": "Dominasi Konsisten", "probabilityPct": 40, "projectedReturnRange": f"{winner_score['name']} tetap unggul", "trigger": "Struktur rezim stabil.", "invalidation": "Sharpe OOS tertinggal."},
                "bearish": {"label": "Rotasi Rezim", "probabilityPct": 18, "projectedReturnRange": "Strategi teratas melambat", "trigger": "Transisi mendadak.", "invalidation": "Evaluasi bulanan."},
            },
            "prescriptive": [{"priority": "TINGGI", "action": f"Lakukan Validasi Lanjut pada {winner_score['name']}", "rationale": "Skor kualitas dan retensi OOS terbaik di kelompok uji.", "consequence": "Menghindari bias seleksi sekadar dari CAGR tertinggi."}],
            "strategicAlternatives": [],
            "nextBestExperiment": {"hypothesis": "Kombinasi bobot 50/50 antara dua strategi dengan korelasi terendah meningkatkan Calmar Ratio.", "method": "Buka Strategy Builder -> Mode Kombinasi atau Portfolio Builder.", "targetParameterOrRule": f"{winner_score['name']} + {lowest_dd['name']}", "expectedOutcome": "Sharpe gabungan lebih stabil."},
            "methodology": "Evaluasi paralel menjalankan run_advanced_backtest identik untuk setiap kandidat.",
            "modelLimitations": ["Membandingkan banyak strategi pada dataset sama tetap mengandung risiko multiple-testing."],
        },
        "chartNarratives": {
            "comparisonCurve": f"Perbandingan kurva ekuitas menunjukkan {winner_score['name']} memimpin jalur penyeimbang pertumbuhan vs drawdown."
        },
    }

    return {
        "sharedConfig": {
            "universe": shared_cfg["universe"],
            "startDate": shared_cfg["startDate"],
            "endDate": shared_cfg["endDate"],
            "initialCapital": shared_cfg["initialCapital"],
            "executionTiming": shared_cfg["executionTiming"],
        },
        "strategies": entries,
        "equitySeries": equity_series,
        "insightEngine": insight,
    }


def run_market_regime_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    timeframe = str(payload.get("timeframe", "1D")).upper()
    start_date = str(payload.get("startDate", "2024-01-02"))[:10]
    end_date = str(payload.get("endDate", "2026-11-30"))[:10]
    bench_raw = payload.get("benchmarkPrices") or []
    assets = payload.get("assets") or []

    bench_norm = normalize_and_validate_bars(bench_raw, symbol="BENCHMARK")
    bench_res = [b for b in resample_ohlcv(bench_norm["bars"], timeframe=timeframe) if start_date <= b["date"] <= end_date]

    asset_bars: List[Dict[str, Any]] = []
    target_symbol = str(payload.get("symbol", "IHSG / BENCHMARK")).upper()
    if assets:
        chosen = next((a for a in assets if str(a.get("symbol", "")).upper() == target_symbol), assets[0])
        if chosen:
            norm = normalize_and_validate_bars(chosen.get("prices") or [], symbol=str(chosen.get("symbol", "")))
            asset_bars = [b for b in resample_ohlcv(norm["bars"], timeframe=timeframe) if start_date <= b["date"] <= end_date]

    use_bench = None if (payload.get("symbol") and asset_bars and target_symbol != "BENCHMARK" and target_symbol != "^JKSE") else bench_res
    regime_data = classify_market_regimes(asset_bars or bench_res, benchmark_bars=use_bench)

    cur = regime_data["currentRegime"]
    ci = regime_data.get("currentIndicators") or {}
    insight = {
        "layer1": {
            "condition": f"Klasifikasi regime aktif untuk {target_symbol} ({timeframe}) saat ini adalah '{cur}' (keyakinan {regime_data['confidencePct']}%).",
            "keyFinding": f"ADX {ci.get('adx', 0):.1f}, Volatilitas {ci.get('volatilityPct', 0):.1f}%/thn, Hurst {ci.get('hurst', 0.5):.2f}, Entropy {ci.get('entropy', 2.0):.2f} bit, HMM Calm {regime_data['hmmCalmProbPct']:.1f}%.",
            "mainRisk": f"Strategi berisiko saat ini: {', '.join(regime_data['riskyStrategies'])}.",
            "recommendation": f"Prioritaskan strategi: {', '.join(regime_data['suitableStrategies'])}.",
        },
        "layer2": {
            "executiveSummary": f"{regime_data['characteristics']} {regime_data['caveat']}",
            "descriptive": f"Distribusi historis menempatkan {regime_data['distribution'][0]['regime'] if regime_data['distribution'] else cur} sebagai kondisi paling sering muncul.",
            "diagnostic": {
                "verifiedFacts": regime_data["supportingIndicators"],
                "plausibleHypotheses": [
                    "Perubahan Hurst Exponent melintasi 0.50 atau lonjakan Change-Point Z-score >= 2.0 sering mendahului pergeseran fase tren vs konsolidasi."
                ],
            },
            "predictive": {
                "caveat": regime_data["caveat"],
                "bullish": {"label": "Kelanjutan Rezim Kondusif", "probabilityPct": int(round(regime_data["hmmCalmProbPct"])), "projectedReturnRange": "Struktur teratur", "trigger": " -> ".join(regime_data["confirmationChecklist"][:2]), "invalidation": regime_data["transitionTriggers"][0] if regime_data.get("transitionTriggers") else "Break support"},
                "base": {"label": "Konsolidasi / Transisi", "probabilityPct": 35, "projectedReturnRange": "Sideways / Rotasi", "trigger": "ADX melemah < 20.", "invalidation": "Breakout volume"},
                "bearish": {"label": "Peningkatan Stres / Volatilitas", "probabilityPct": int(round(regime_data["hmmStressProbPct"])), "projectedReturnRange": "Volatilitas naik", "trigger": regime_data["transitionTriggers"][0] if regime_data.get("transitionTriggers") else "Volume spike jual", "invalidation": "Volatilitas turun"},
            },
            "prescriptive": [{"priority": "TINGGI", "action": f"Sesuaikan Strategi untuk {cur}", "rationale": regime_data["characteristics"], "consequence": "Mengurangi paparan strategi yang berlawanan dengan struktur pasar."}],
            "strategicAlternatives": [],
            "nextBestExperiment": {"hypothesis": "Filter sinyal berdasarkan regime meningkatkan Sharpe.", "method": "Aktifkan kondisi ADX/Hurst/Entropy pada Strategy Builder.", "targetParameterOrRule": "Regime Gate Filter", "expectedOutcome": "Drawdown saat rezim ekstrem menurun."},
            "methodology": "Integrasi ADX, ATR, MA Slope, Historical Volatility, Hurst Exponent, Shannon Entropy, RVOL, Change-Point Z-test, dan 2-state HMM posterior.",
            "modelLimitations": [regime_data["caveat"]],
        },
        "chartNarratives": {
            "timeline": f"Timeline regime menyoroti perubahan fase {target_symbol} dengan puncak Change-Point Z-Score dan pergeseran probabilitas HMM.",
        },
    }
    regime_data["insightEngine"] = insight
    return regime_data
