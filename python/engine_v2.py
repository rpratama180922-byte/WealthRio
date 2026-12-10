#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Institutional Backtesting Engine v2
Pure Python 3.11+ execution engine supporting:
- Modes: SINGLE_ASSET, MULTI_ASSET, PORTFOLIO, BENCHMARK_COMPARE
- Declarative JSON Strategy DSL + Built-in Institutional Factor/Technical Strategies
- Execution Timing: NEXT_BAR_OPEN (strict anti-lookahead default) or SAME_BAR_CLOSE
- Order Types: MARKET, LIMIT, STOP with Gap Handling & Liquidity Volume Caps
- Risk Controls: Stop-Loss, Take-Profit, Trailing Stop, Max Holding Days, Partial Exit, Scaling, Cooldown
- 6 Position Sizing Modes + IDX 100-Share Lot Rounding + Configurable Costs/Taxes
- Strict Accounting Reconciliation: Initial + Contributions + Net Dividends + Realized Gross + Unrealized - Costs == Final Equity
"""

import math
import random
import statistics
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from data_pipeline import apply_corporate_action_adjustments, normalize_and_validate_bars, resample_ohlcv
from dsl_evaluator import DslSeriesEvaluator, validate_dsl_strategy
from indicators import atr_series, compute_indicator, rsi_series, sma_series
from quant_intelligence import (
    classify_market_regimes,
    compute_strategy_quality_score,
    generate_backtest_intelligence,
)

ENGINE_VERSION_V2 = "py-quant-2.1.0"


def _parse_date(s: str) -> datetime:
    return datetime.strptime(s[:10], "%Y-%m-%d")


def _is_eligible_at_date(asset: Dict[str, Any], dt_str: str, universe: str) -> bool:
    listing = asset.get("listingDate")
    delisting = asset.get("delistingDate")
    if listing and dt_str < listing:
        return False
    if delisting and dt_str >= delisting:
        return False
    if universe in ("LQ45", "IDX30", "IDX80", "BLUE_CHIP"):
        hist_windows = asset.get("historicalIndices") or []
        if hist_windows:
            matched = False
            for w in hist_windows:
                if w.get("index") == universe:
                    start = w.get("from", "1900-01-01")
                    end = w.get("to") or "2999-12-31"
                    if start <= dt_str <= end:
                        matched = True
                        break
            if not matched:
                return False
        else:
            membership = asset.get("indicesMembership") or []
            if universe not in membership:
                return False
    return True


def _resolve_fundamentals(asset: Dict[str, Any], dt_str: str) -> Dict[str, Any]:
    history = asset.get("fundamentalHistory") or []
    if history:
        eligible = [
            row
            for row in history
            if isinstance(row, dict) and str(row.get("publicationDate") or "") <= dt_str
        ]
        if eligible:
            eligible.sort(key=lambda r: str(r.get("publicationDate") or ""))
            return eligible[-1]
        return {}
    return asset.get("fundamentals") or {}


def _should_rebalance(idx: int, dt_str: str, prev_dt: Optional[str], freq: str) -> bool:
    if freq == "DAILY":
        return True
    if idx == 0:
        return True
    if freq == "NONE" or prev_dt is None:
        return False
    d1 = _parse_date(dt_str)
    d0 = _parse_date(prev_dt)
    if freq == "WEEKLY":
        return d1.isocalendar()[:2] != d0.isocalendar()[:2]
    if freq == "MONTHLY":
        return (d1.year, d1.month) != (d0.year, d0.month)
    if freq == "QUARTERLY":
        return (d1.year, (d1.month - 1) // 3) != (d0.year, (d0.month - 1) // 3)
    if freq == "SEMI_ANNUAL":
        return (d1.year, 0 if d1.month <= 6 else 1) != (d0.year, 0 if d0.month <= 6 else 1)
    if freq == "ANNUAL":
        return d1.year != d0.year
    return False


def _score_builtin_strategy(
    strategy_type: str,
    asset: Dict[str, Any],
    closes: List[float],
    custom_weights: Dict[str, float],
    params: Dict[str, Any],
    dt_str: str,
) -> Optional[float]:
    if len(closes) < 2:
        return None
    fund = _resolve_fundamentals(asset, dt_str)
    per = fund.get("per")
    pbv = fund.get("pbv")
    roe = fund.get("roePct")
    div_yield = fund.get("dividendYieldPct")
    net_margin = fund.get("netMarginPct")
    der = fund.get("der")

    if strategy_type in ("BUY_AND_HOLD", "EQUAL_WEIGHT", "PORTFOLIO_ALLOCATION"):
        return 1.0
    if strategy_type == "VALUE_INVESTING":
        if per is None or per <= 0 or pbv is None or pbv <= 0:
            return None
        return (100.0 / max(float(per), 1.0)) + (10.0 / max(float(pbv), 0.2))
    if strategy_type == "DIVIDEND_INVESTING":
        if div_yield is None or div_yield <= 0:
            return None
        return float(div_yield) + 0.05 * float(roe or 0.0)
    if strategy_type == "QUALITY_INVESTING":
        if roe is None:
            return None
        return float(roe) + float(net_margin or 0.0) - float(der or 1.0) * 3.0
    if strategy_type == "MOMENTUM":
        lb = int(params.get("lookback", 60) or 60)
        lb = min(len(closes) - 1, max(5, lb))
        if closes[-1 - lb] <= 0:
            return None
        return (closes[-1] / closes[-1 - lb] - 1.0) * 100.0
    if strategy_type == "MA_CROSSOVER":
        fast_p = int(params.get("fastPeriod", 20) or 20)
        slow_p = int(params.get("slowPeriod", 50) or 50)
        sf = sma_series(closes, min(fast_p, len(closes)))[-1]
        ss = sma_series(closes, min(slow_p, len(closes)))[-1]
        if sf is None or ss is None or ss <= 0 or sf <= ss:
            return None
        return ((sf / ss) - 1.0) * 100.0
    if strategy_type == "RSI_MEAN_REVERSION":
        rsi_p = int(params.get("rsiPeriod", 14) or 14)
        oversold = float(params.get("rsiOversold", 45.0) or 45.0)
        rv = rsi_series(closes, min(rsi_p, max(2, len(closes) - 1)))[-1]
        if rv is None or rv > oversold:
            return None
        return 100.0 - rv

    w_val = float(custom_weights.get("value", 0.35))
    w_mom = float(custom_weights.get("momentum", 0.30))
    w_qual = float(custom_weights.get("quality", 0.35))
    val_sc = (10.0 / max(float(per or 15.0), 1.0)) if (per and per > 0) else 0.0
    qual_sc = float(roe or 10.0) / 10.0
    lb = min(len(closes) - 1, 60)
    mom_sc = ((closes[-1] / closes[-1 - lb] - 1.0) * 10.0) if lb >= 5 else 0.0
    return w_val * val_sc + w_qual * qual_sc + w_mom * mom_sc


def _compute_curve_metrics(
    dates: List[str],
    equity_values: List[float],
    bench_values: List[float],
    risk_free_annual: float = 0.06,
) -> Dict[str, Any]:
    n = len(equity_values)
    if n < 2 or equity_values[0] <= 0:
        return {
            "totalReturnPct": 0.0,
            "cagrPct": 0.0,
            "annualReturnPct": 0.0,
            "benchmarkReturnPct": 0.0,
            "excessReturnPct": 0.0,
            "benchmarkCagrPct": 0.0,
            "volatilityPct": 0.0,
            "downsideDeviationPct": 0.0,
            "sharpeRatio": 0.0,
            "sortinoRatio": 0.0,
            "maxDrawdownPct": 0.0,
            "avgDrawdownPct": 0.0,
            "maxDrawdownDurationDays": 0,
            "calmarRatio": 0.0,
            "sterlingRatio": 0.0,
            "informationRatio": 0.0,
            "beta": 1.0,
            "alphaAnnualPct": 0.0,
            "ulcerIndex": 0.0,
            "var95Pct": 0.0,
            "var99Pct": 0.0,
            "cvar95Pct": 0.0,
            "tailRatio": 1.0,
            "dailyReturns": [],
            "benchReturns": [],
        }

    daily_rets: List[float] = []
    bench_rets: List[float] = []
    for i in range(1, n):
        pe = equity_values[i - 1]
        ce = equity_values[i]
        daily_rets.append((ce / pe - 1.0) if pe > 0 else 0.0)
        pb = bench_values[i - 1]
        cb = bench_values[i]
        bench_rets.append((cb / pb - 1.0) if pb > 0 else 0.0)

    total_ret = (equity_values[-1] / equity_values[0] - 1.0) * 100.0
    bench_ret = (bench_values[-1] / bench_values[0] - 1.0) * 100.0 if bench_values[0] > 0 else 0.0
    days = max(1, (_parse_date(dates[-1]) - _parse_date(dates[0])).days)
    years = max(days / 365.25, 1.0 / 252.0)
    cagr = ((equity_values[-1] / equity_values[0]) ** (1.0 / years) - 1.0) * 100.0 if equity_values[-1] > 0 else -100.0
    bench_cagr = (
        ((bench_values[-1] / bench_values[0]) ** (1.0 / years) - 1.0) * 100.0
        if bench_values[0] > 0 and bench_values[-1] > 0
        else 0.0
    )

    obs_per_year = max(12.0, len(daily_rets) / years)
    rf_period = risk_free_annual / obs_per_year
    mean_r = statistics.mean(daily_rets) if daily_rets else 0.0
    std_r = statistics.stdev(daily_rets) if len(daily_rets) >= 2 else 0.0
    ann_vol = std_r * math.sqrt(obs_per_year) * 100.0
    ann_ret = mean_r * obs_per_year * 100.0
    sharpe = ((mean_r - rf_period) / std_r) * math.sqrt(obs_per_year) if std_r > 1e-12 else 0.0

    downside = [min(0.0, r - rf_period) ** 2 for r in daily_rets]
    down_dev = math.sqrt(sum(downside) / max(1, len(downside)))
    ann_down_dev = down_dev * math.sqrt(obs_per_year) * 100.0
    sortino = ((mean_r - rf_period) / down_dev) * math.sqrt(obs_per_year) if down_dev > 1e-12 else 0.0

    # CAPM Beta, Alpha & Information Ratio vs Benchmark
    mean_b = statistics.mean(bench_rets) if bench_rets else 0.0
    var_b = sum((b - mean_b) ** 2 for b in bench_rets)
    cov_pb = sum((p - mean_r) * (b - mean_b) for p, b in zip(daily_rets, bench_rets))
    beta = (cov_pb / var_b) if var_b > 1e-12 else 1.0
    alpha_annual_pct = ((mean_r - rf_period) - beta * (mean_b - rf_period)) * obs_per_year * 100.0
    active_rets = [p - b for p, b in zip(daily_rets, bench_rets)]
    te_period = statistics.stdev(active_rets) if len(active_rets) >= 2 else 0.0
    info_ratio = (statistics.mean(active_rets) / te_period) * math.sqrt(obs_per_year) if te_period > 1e-12 else 0.0

    peak = equity_values[0]
    peak_date = dates[0]
    max_dd = 0.0
    max_dd_dur_days = 0
    dd_sq_sum = 0.0
    dd_series: List[float] = []
    for dt_s, v in zip(dates, equity_values):
        if v >= peak:
            peak = v
            peak_date = dt_s
        dd = ((v - peak) / peak) * 100.0 if peak > 0 else 0.0
        dd_series.append(dd)
        dd_sq_sum += dd * dd
        if dd < max_dd:
            max_dd = dd
        if dd < -1e-6:
            dur = max(0, (_parse_date(dt_s) - _parse_date(peak_date)).days)
            if dur > max_dd_dur_days:
                max_dd_dur_days = dur

    neg_dds = [abs(d) for d in dd_series if d < -1e-6]
    avg_dd_pct = -(sum(neg_dds) / len(neg_dds)) if neg_dds else 0.0
    ulcer = math.sqrt(dd_sq_sum / max(1, n))
    calmar = (cagr / abs(max_dd)) if abs(max_dd) > 1e-6 else 0.0
    sterling = ((cagr - risk_free_annual * 100.0) / max(1.0, abs(avg_dd_pct))) if neg_dds else calmar

    sorted_r = sorted(daily_rets)
    idx_5 = max(0, min(len(sorted_r) - 1, int(0.05 * len(sorted_r))))
    idx_1 = max(0, min(len(sorted_r) - 1, int(0.01 * len(sorted_r))))
    idx_95 = max(0, min(len(sorted_r) - 1, int(0.95 * len(sorted_r))))
    var95 = sorted_r[idx_5] * 100.0
    var99 = sorted_r[idx_1] * 100.0
    tail_losses = sorted_r[: idx_5 + 1]
    cvar95 = (sum(tail_losses) / len(tail_losses)) * 100.0 if tail_losses else var95
    tail_ratio = abs(sorted_r[idx_95] / sorted_r[idx_5]) if abs(sorted_r[idx_5]) > 1e-9 else 1.0

    return {
        "totalReturnPct": round(total_ret, 4),
        "cagrPct": round(cagr, 4),
        "annualReturnPct": round(ann_ret, 4),
        "benchmarkReturnPct": round(bench_ret, 4),
        "excessReturnPct": round(total_ret - bench_ret, 4),
        "benchmarkCagrPct": round(bench_cagr, 4),
        "volatilityPct": round(ann_vol, 4),
        "downsideDeviationPct": round(ann_down_dev, 4),
        "sharpeRatio": round(sharpe, 4),
        "sortinoRatio": round(sortino, 4),
        "maxDrawdownPct": round(max_dd, 4),
        "avgDrawdownPct": round(avg_dd_pct, 4),
        "maxDrawdownDurationDays": max_dd_dur_days,
        "calmarRatio": round(calmar, 4),
        "sterlingRatio": round(sterling, 4),
        "informationRatio": round(info_ratio, 4),
        "beta": round(beta, 4),
        "alphaAnnualPct": round(alpha_annual_pct, 4),
        "ulcerIndex": round(ulcer, 4),
        "var95Pct": round(var95, 4),
        "var99Pct": round(var99, 4),
        "cvar95Pct": round(cvar95, 4),
        "tailRatio": round(min(99.0, tail_ratio), 4),
        "dailyReturns": daily_rets,
        "benchReturns": bench_rets,
    }


def _correlation_matrix(series_by_sym: Dict[str, List[float]]) -> Dict[str, Any]:
    syms = sorted(series_by_sym.keys())[:10]
    if len(syms) < 2:
        return {"symbols": syms, "matrix": [[1.0]] if len(syms) == 1 else []}
    rets_map: Dict[str, List[float]] = {}
    min_len = 10**9
    for s in syms:
        px = series_by_sym[s]
        r = [(px[i] / px[i - 1] - 1.0) for i in range(1, len(px)) if px[i - 1] > 0]
        rets_map[s] = r
        min_len = min(min_len, len(r))
    if min_len < 3:
        return {"symbols": syms, "matrix": [[1.0 if i == j else 0.0 for j in range(len(syms))] for i in range(len(syms))]}

    mat: List[List[float]] = []
    for s1 in syms:
        row: List[float] = []
        a = rets_map[s1][-min_len:]
        ma = sum(a) / min_len
        va = sum((x - ma) ** 2 for x in a)
        for s2 in syms:
            if s1 == s2:
                row.append(1.0)
                continue
            b = rets_map[s2][-min_len:]
            mb = sum(b) / min_len
            vb = sum((y - mb) ** 2 for y in b)
            denom = math.sqrt(va * vb)
            cov = sum((x - ma) * (y - mb) for x, y in zip(a, b))
            row.append(round(cov / denom, 4) if denom > 1e-12 else 0.0)
        mat.append(row)
    return {"symbols": syms, "matrix": mat}


def run_advanced_backtest(payload: Dict[str, Any]) -> Dict[str, Any]:
    logs: List[Dict[str, str]] = []
    mode = str(payload.get("mode", "MULTI_ASSET")).upper()
    strategy_name = str(payload.get("name", "Simulasi Strategi Kuantitatif"))
    strategy_type = str(payload.get("strategyType", "DSL" if payload.get("strategyDsl") else "MOMENTUM")).upper()
    strategy_dsl = payload.get("strategyDsl")
    universe = str(payload.get("universe", "LQ45")).upper()
    timeframe = str(payload.get("timeframe", "1D")).upper()
    start_date = str(payload.get("startDate", "2024-01-02"))[:10]
    end_date = str(payload.get("endDate", "2026-11-30"))[:10]

    initial_capital = float(payload.get("initialCapital", 100_000_000))
    monthly_contribution = float(payload.get("monthlyContribution", 0.0))
    rebalance_freq = str(payload.get("rebalancingFrequency", "DAILY" if strategy_dsl else "MONTHLY")).upper()
    execution_timing = str(payload.get("executionTiming", "NEXT_BAR_OPEN")).upper()
    order_type = str(payload.get("orderType", "MARKET")).upper()
    limit_offset_pct = float(payload.get("limitOffsetPct", 0.005))  # 0.5% below close for limit buy

    max_positions = max(1, int(payload.get("maxPositions", 5)))
    position_sizing = str(payload.get("positionSizing", "PERCENT_EQUITY")).upper()
    fixed_amount = float(payload.get("fixedOrderAmount", initial_capital * 0.2))
    percent_equity = float(payload.get("percentEquity", 100.0 / max_positions)) / 100.0
    risk_per_trade_pct = float(payload.get("riskPerTradePct", 1.5)) / 100.0
    portfolio_alloc_mode = str(payload.get("allocationMethod", "EQUAL_WEIGHT")).upper()
    target_vol_pct = float(payload.get("targetVolatilityPct", 15.0))
    custom_weights = payload.get("customWeights") or {}
    portfolio_weights_map = {
        str(k).upper(): float(v)
        for k, v in (payload.get("portfolioWeights") or {}).items()
    }

    lot_size = max(1, int(payload.get("lotSize", 100)))
    max_volume_pct = float(payload.get("maxVolumeParticipationPct", 15.0)) / 100.0
    buy_fee_pct = float(payload.get("buyFeePct", 0.0015))
    sell_fee_pct = float(payload.get("sellFeePct", 0.0025))
    levy_pct = float(payload.get("levyPct", 0.0))
    slippage_pct = float(payload.get("slippagePct", 0.0010))
    spread_pct = float(payload.get("spreadPct", 0.0))
    dividend_tax_pct = float(payload.get("dividendTaxPct", 0.10))
    dividend_reinvest = bool(payload.get("dividendReinvestment", True))

    risk_cfg = payload.get("riskControls") or (strategy_dsl or {}).get("riskRules") or {}
    sl_pct = float(risk_cfg["stopLossPct"]) / 100.0 if risk_cfg.get("stopLossPct") else None
    tp_pct = float(risk_cfg["takeProfitPct"]) / 100.0 if risk_cfg.get("takeProfitPct") else None
    ts_pct = float(risk_cfg["trailingStopPct"]) / 100.0 if risk_cfg.get("trailingStopPct") else None
    max_hold_days = int(risk_cfg["maxHoldingDays"]) if risk_cfg.get("maxHoldingDays") else None
    partial_exit_pct = float(risk_cfg.get("partialExitPct", 0.0)) / 100.0
    partial_trigger_pct = float(risk_cfg.get("partialExitTriggerPct", 0.0)) / 100.0
    allow_scaling = bool(risk_cfg.get("allowScaling", False))
    max_scale_entries = max(1, int(risk_cfg.get("maxScaleEntries", 2)))
    cooldown_days = max(0, int(risk_cfg.get("reentryCooldownDays", 0)))

    strategy_params = payload.get("strategyParams") or {}
    walk_forward_split = float(payload.get("walkForwardSplit", 0.7))
    monte_carlo_runs = int(payload.get("monteCarloRuns", 500))
    seed = int(payload.get("seed", 42))

    if execution_timing == "SAME_BAR_CLOSE":
        logs.append({
            "level": "WARN",
            "message": "Mode SAME_BAR_CLOSE aktif: order dieksekusi di close bar yang sama dengan sinyal. Gunakan NEXT_BAR_OPEN untuk mitigasi look-ahead.",
        })
    else:
        logs.append({
            "level": "INFO",
            "message": f"Mode NEXT_BAR_OPEN aktif: sinyal dihitung di close(t), eksekusi disimulasikan pada open(t+1) dengan lot={lot_size}.",
        })

    # Validate DSL if provided
    if strategy_dsl:
        dsl_check = validate_dsl_strategy(strategy_dsl)
        if not dsl_check["valid"]:
            raise ValueError("DSL Strategi tidak valid: " + "; ".join(dsl_check["errors"]))
        for w in dsl_check.get("warnings", []):
            logs.append({"level": "WARN", "message": w})

    raw_assets = payload.get("assets") or []
    benchmark_prices = payload.get("benchmarkPrices") or []

    # Prepare normalized, resampled OHLCV bars per asset
    asset_by_symbol: Dict[str, Dict[str, Any]] = {}
    bars_by_symbol: Dict[str, Dict[str, Dict[str, Any]]] = {}
    ordered_bars_by_symbol: Dict[str, List[Dict[str, Any]]] = {}
    bar_idx_lookup: Dict[str, Dict[str, int]] = {}
    dsl_evaluators: Dict[str, DslSeriesEvaluator] = {}
    atr_map: Dict[str, List[Optional[float]]] = {}
    asset_div_map: Dict[str, Dict[str, float]] = defaultdict(dict)
    date_set = set()
    quality_notes: List[Dict[str, Any]] = []

    for a in raw_assets:
        sym = str(a["symbol"]).upper()
        asset_by_symbol[sym] = a
        norm = normalize_and_validate_bars(a.get("prices", []), symbol=sym)
        adj_bars = apply_corporate_action_adjustments(
            norm["bars"],
            splits=a.get("splits"),
            dividends=a.get("dividends"),
            adjust_dividends=bool(payload.get("adjustDividendsInPrices", False)),
        )
        # Filter window + keep prior warmup window if available
        resampled = resample_ohlcv(adj_bars, timeframe=timeframe)
        windowed = [b for b in resampled if b["date"] <= end_date]
        # Keep up to 260 bars before start_date as indicator warmup without trading before start_date
        pre_bars = [b for b in windowed if b["date"] < start_date][-260:]
        in_bars = [b for b in windowed if b["date"] >= start_date]
        full_series = pre_bars + in_bars
        if not in_bars:
            continue
        ordered_bars_by_symbol[sym] = full_series
        bars_by_symbol[sym] = {b["date"]: b for b in in_bars}
        bar_idx_lookup[sym] = {b["date"]: i for i, b in enumerate(full_series)}
        for b in in_bars:
            date_set.add(b["date"])

        atrs = atr_series(
            [b["high"] for b in full_series],
            [b["low"] for b in full_series],
            [b["close"] for b in full_series],
            14,
        )
        atr_map[sym] = atrs
        if strategy_dsl:
            init_fund = _resolve_fundamentals(a, start_date)
            dsl_evaluators[sym] = DslSeriesEvaluator(
                full_series,
                fundamentals=init_fund,
                fundamental_history=a.get("fundamentalHistory"),
            )

        for div in a.get("dividends", []):
            ex_d = str(div["exDate"])[:10]
            if start_date <= ex_d <= end_date:
                asset_div_map[sym][ex_d] = float(div["dps"])

        if norm["qualityReport"]["duplicatesRemoved"] > 0 or norm["qualityReport"]["ohlcIssuesFixedOrRejected"] > 0:
            quality_notes.append({"symbol": sym, **norm["qualityReport"]})

    bench_norm = normalize_and_validate_bars(benchmark_prices, symbol="BENCHMARK")
    bench_resampled = resample_ohlcv(bench_norm["bars"], timeframe=timeframe)
    bench_map: Dict[str, float] = {}
    for bp in bench_resampled:
        d = bp["date"]
        if start_date <= d <= end_date and bp["close"] > 0:
            bench_map[d] = bp["close"]
            date_set.add(d)

    dates = sorted(date_set)
    if len(dates) < 5:
        raise ValueError("Data historis OHLCV tidak mencukupi pada rentang tanggal yang dipilih (minimal 5 bar).")

    # Accounting State
    cash = initial_capital
    reserved_dividend_cash = 0.0
    total_extra_contributed = 0.0
    total_dividends_net = 0.0
    total_fees_paid = 0.0
    realized_gross_pnl = 0.0
    lot_rounding_skipped = 0
    liquidity_capped_trades = 0

    # Position Ledger: open lots per symbol for exact entry-exit pairing + MAE/MFE
    open_positions: Dict[str, Dict[str, Any]] = {}
    last_exit_idx: Dict[str, int] = {}
    pending_orders: List[Dict[str, Any]] = []

    trades_paired: List[Dict[str, Any]] = []
    executions: List[Dict[str, Any]] = []
    equity_curve: List[Dict[str, Any]] = []
    equity_values: List[float] = []
    bench_values: List[float] = []
    last_known_bar: Dict[str, Dict[str, Any]] = {}
    last_bench: Optional[float] = None
    first_bench: Optional[float] = None

    sector_pnl: Dict[str, float] = defaultdict(float)
    sector_weight_sum: Dict[str, float] = defaultdict(float)
    symbol_pnl: Dict[str, float] = defaultdict(float)
    total_traded_notional = 0.0
    peak_equity = initial_capital
    prev_date: Optional[str] = None
    last_contrib_ym: Optional[Tuple[int, int]] = None
    trade_seq = 0
    exposure_bars = 0

    def effective_buy_px(raw_px: float) -> float:
        return raw_px * (1.0 + slippage_pct + spread_pct * 0.5)

    def effective_sell_px(raw_px: float) -> float:
        return max(1.0, raw_px * (1.0 - slippage_pct - spread_pct * 0.5))

    def execute_buy(sym: str, raw_px: float, shares_req: int, dt_str: str, bar_vol: float, reason: str, stop_px: Optional[float] = None):
        nonlocal cash, total_fees_paid, total_traded_notional, lot_rounding_skipped, liquidity_capped_trades
        if shares_req <= 0 or raw_px <= 0:
            lot_rounding_skipped += 1
            return
        max_liq = int((bar_vol * max_volume_pct) // lot_size) * lot_size if bar_vol > 0 else shares_req
        if bar_vol > 0 and max_liq >= lot_size and shares_req > max_liq:
            liquidity_capped_trades += 1
            shares = max_liq
        else:
            shares = shares_req
        shares = (shares // lot_size) * lot_size
        if shares < lot_size:
            lot_rounding_skipped += 1
            return

        exec_px = effective_buy_px(raw_px)
        fee_rate = buy_fee_pct + levy_pct
        max_affordable_shares = int((cash / (exec_px * (1.0 + fee_rate))) // lot_size) * lot_size
        shares = min(shares, max_affordable_shares)
        if shares < lot_size:
            lot_rounding_skipped += 1
            return

        gross = shares * exec_px
        fee = gross * fee_rate
        total_out = gross + fee
        if total_out > cash + 1e-6:
            return

        cash -= total_out
        total_fees_paid += fee
        total_traded_notional += gross

        if sym in open_positions:
            pos = open_positions[sym]
            prev_sh = pos["shares"]
            new_sh = prev_sh + shares
            pos["avgEntryPrice"] = (pos["avgEntryPrice"] * prev_sh + gross) / new_sh
            pos["shares"] = new_sh
            pos["entryFeesRemaining"] += fee
            pos["scaleCount"] += 1
            pos["highWatermark"] = max(pos["highWatermark"], exec_px)
        else:
            open_positions[sym] = {
                "symbol": sym,
                "shares": shares,
                "avgEntryPrice": exec_px,
                "entryDate": dt_str,
                "entryIdx": current_idx,
                "entryFeesRemaining": fee,
                "highWatermark": exec_px,
                "lowWatermark": exec_px,
                "stopPrice": stop_px or (exec_px * (1.0 - sl_pct) if sl_pct else None),
                "takeProfitPrice": exec_px * (1.0 + tp_pct) if tp_pct else None,
                "partialTaken": False,
                "scaleCount": 1,
                "riskPerShare": (exec_px - stop_px) if (stop_px and exec_px > stop_px) else (exec_px * sl_pct if sl_pct else exec_px * 0.05),
            }

        executions.append({
            "date": dt_str,
            "symbol": sym,
            "side": "BUY",
            "units": shares,
            "price": round(exec_px, 2),
            "fee": round(fee, 2),
            "pnl": None,
            "reason": reason,
        })

    def execute_sell(sym: str, raw_px: float, shares_req: int, dt_str: str, reason: str, force_all: bool = False):
        nonlocal cash, total_fees_paid, realized_gross_pnl, total_traded_notional, trade_seq
        pos = open_positions.get(sym)
        if not pos or pos["shares"] <= 0 or raw_px <= 0:
            return
        shares = pos["shares"] if force_all else min(pos["shares"], (shares_req // lot_size) * lot_size)
        if shares <= 0:
            return

        exec_px = effective_sell_px(raw_px)
        fee_rate = sell_fee_pct + levy_pct
        gross_proceeds = shares * exec_px
        exit_fee = gross_proceeds * fee_rate
        net_proceeds = gross_proceeds - exit_fee

        prop_ratio = shares / pos["shares"]
        alloc_entry_fee = pos["entryFeesRemaining"] * prop_ratio
        pos["entryFeesRemaining"] -= alloc_entry_fee

        gross_pnl = (exec_px - pos["avgEntryPrice"]) * shares
        total_trade_fees = alloc_entry_fee + exit_fee
        net_pnl = gross_pnl - total_trade_fees
        ret_pct = ((exec_px / pos["avgEntryPrice"]) - 1.0) * 100.0 if pos["avgEntryPrice"] > 0 else 0.0
        hold_days = max(1, (_parse_date(dt_str) - _parse_date(pos["entryDate"])).days)
        risk_denom = pos["riskPerShare"] * shares
        r_mult = (net_pnl / risk_denom) if risk_denom > 1e-6 else 0.0
        mae_pct = ((pos["lowWatermark"] / pos["avgEntryPrice"]) - 1.0) * 100.0 if pos["avgEntryPrice"] > 0 else 0.0
        mfe_pct = ((pos["highWatermark"] / pos["avgEntryPrice"]) - 1.0) * 100.0 if pos["avgEntryPrice"] > 0 else 0.0

        cash += net_proceeds
        total_fees_paid += exit_fee
        realized_gross_pnl += gross_pnl
        total_traded_notional += gross_proceeds

        sec = asset_by_symbol[sym].get("sector", "Lainnya")
        sector_pnl[sec] += net_pnl
        symbol_pnl[sym] += net_pnl

        trade_seq += 1
        trades_paired.append({
            "tradeId": f"TRD-{trade_seq:04d}",
            "strategyName": strategy_name,
            "symbol": sym,
            "side": "LONG",
            "entryDate": pos["entryDate"],
            "exitDate": dt_str,
            "entryPrice": round(pos["avgEntryPrice"], 2),
            "exitPrice": round(exec_px, 2),
            "shares": shares,
            "lots": round(shares / lot_size, 2),
            "grossPnl": round(gross_pnl, 2),
            "fees": round(total_trade_fees, 2),
            "netPnl": round(net_pnl, 2),
            "returnPct": round(ret_pct, 2),
            "holdingDays": hold_days,
            "exitReason": reason,
            "rMultiple": round(r_mult, 2),
            "maePct": round(mae_pct, 2),
            "mfePct": round(mfe_pct, 2),
        })

        executions.append({
            "date": dt_str,
            "symbol": sym,
            "side": "SELL",
            "units": shares,
            "price": round(exec_px, 2),
            "fee": round(exit_fee, 2),
            "pnl": round(net_pnl, 2),
            "reason": reason,
        })

        pos["shares"] -= shares
        if pos["shares"] <= 0:
            del open_positions[sym]
            last_exit_idx[sym] = current_idx

    def compute_target_shares(sym: str, ref_px: float, total_nav: float, weight_override: Optional[float] = None) -> int:
        if ref_px <= 0 or total_nav <= 0:
            return 0
        if weight_override is not None:
            alloc_val = total_nav * weight_override * 0.992
            return int(alloc_val // (ref_px * lot_size)) * lot_size
        if position_sizing == "FIXED_AMOUNT":
            alloc_val = min(fixed_amount, cash * 0.98)
        elif position_sizing == "EQUAL_WEIGHT":
            alloc_val = (total_nav / max_positions) * 0.992
        elif position_sizing in ("RISK_BASED", "ATR_BASED"):
            idx_in_sym = bar_idx_lookup.get(sym, {}).get(current_date)
            atr_val = atr_map.get(sym, [None])[idx_in_sym] if idx_in_sym is not None else None
            stop_dist = (float(atr_val) * 2.0) if (position_sizing == "ATR_BASED" and atr_val) else (ref_px * (sl_pct or 0.05))
            stop_dist = max(stop_dist, ref_px * 0.01)
            risk_budget = total_nav * risk_per_trade_pct
            shares_raw = risk_budget / stop_dist
            alloc_val = min(shares_raw * ref_px, total_nav * 0.35)
        elif position_sizing == "KELLY":
            # Fractional quarter-Kelly bounded safely to 25% equity max
            alloc_val = total_nav * min(0.25, max(0.05, percent_equity * 0.5))
        else:  # PERCENT_EQUITY
            alloc_val = total_nav * min(1.0, max(0.02, percent_equity)) * 0.992
        return int(alloc_val // (ref_px * lot_size)) * lot_size

    for current_idx, current_date in enumerate(dates):
        d_obj = _parse_date(current_date)
        ym = (d_obj.year, d_obj.month)

        if current_idx > 0 and monthly_contribution > 0 and last_contrib_ym is not None and ym != last_contrib_ym:
            cash += monthly_contribution
            total_extra_contributed += monthly_contribution
        last_contrib_ym = ym

        # 1. Update today's OHLCV bars (without peeking into future)
        today_bars: Dict[str, Dict[str, Any]] = {}
        for sym, bmap in bars_by_symbol.items():
            if current_date in bmap:
                today_bars[sym] = bmap[current_date]
                last_known_bar[sym] = bmap[current_date]
        if current_date in bench_map:
            last_bench = bench_map[current_date]
        if first_bench is None and last_bench is not None:
            first_bench = last_bench

        # 2. Execute queued NEXT_BAR_OPEN / LIMIT / STOP orders using today's OHLCV
        if pending_orders:
            next_pending: List[Dict[str, Any]] = []
            for order in pending_orders:
                sym = order["symbol"]
                bar = today_bars.get(sym)
                if not bar:
                    continue
                if order["side"] == "SELL":
                    if sym in open_positions:
                        fill_px = bar["open"]
                        if order.get("orderType") == "LIMIT" and order.get("limitPrice"):
                            lp = order["limitPrice"]
                            if bar["open"] >= lp:
                                fill_px = bar["open"]
                            elif bar["high"] >= lp:
                                fill_px = lp
                            else:
                                next_pending.append(order)
                                continue
                        execute_sell(sym, fill_px, order["shares"], current_date, order["reason"], force_all=order.get("forceAll", False))
                elif order["side"] == "BUY":
                    if len(open_positions) >= max_positions and sym not in open_positions:
                        continue
                    fill_px = bar["open"]
                    otype = order.get("orderType", "MARKET")
                    if otype == "LIMIT":
                        lp = order.get("limitPrice", bar["open"] * (1.0 - limit_offset_pct))
                        if bar["open"] <= lp:
                            fill_px = bar["open"]
                        elif bar["low"] <= lp:
                            fill_px = lp
                        else:
                            ttl = int(order.get("ttl", 3)) - 1
                            if ttl > 0:
                                order["ttl"] = ttl
                                next_pending.append(order)
                            continue
                    elif otype == "STOP":
                        sp = order.get("stopEntryPrice", bar["open"] * 1.005)
                        if bar["open"] >= sp:
                            fill_px = bar["open"]
                        elif bar["high"] >= sp:
                            fill_px = sp
                        else:
                            ttl = int(order.get("ttl", 3)) - 1
                            if ttl > 0:
                                order["ttl"] = ttl
                                next_pending.append(order)
                            continue
                    elif otype == "STOP_LIMIT":
                        sp = order.get("stopEntryPrice", bar["open"] * 1.005)
                        lp = order.get("limitPrice", sp * (1.0 + max(0.003, limit_offset_pct)))
                        if bar["high"] >= sp:
                            if bar["open"] <= lp and bar["open"] >= sp:
                                fill_px = bar["open"]
                            elif bar["low"] <= lp:
                                fill_px = min(lp, max(sp, bar["open"]))
                            else:
                                ttl = int(order.get("ttl", 3)) - 1
                                if ttl > 0:
                                    order["ttl"] = ttl
                                    next_pending.append(order)
                                continue
                        else:
                            ttl = int(order.get("ttl", 3)) - 1
                            if ttl > 0:
                                order["ttl"] = ttl
                                next_pending.append(order)
                            continue
                    cur_eq = sum(p["shares"] * last_known_bar.get(s, {}).get("close", p["avgEntryPrice"]) for s, p in open_positions.items())
                    nav_now = cash + reserved_dividend_cash + cur_eq
                    shares_to_buy = order.get("shares") or compute_target_shares(sym, fill_px, nav_now, order.get("weightOverride"))
                    execute_buy(sym, fill_px, shares_to_buy, current_date, bar["volume"], order["reason"], stop_px=fill_px * (1.0 - sl_pct) if sl_pct else None)
            pending_orders = next_pending

        # 3. Cash dividends on ex-date
        for sym, pos in list(open_positions.items()):
            if pos["shares"] > 0 and current_date in asset_div_map[sym]:
                dps = asset_div_map[sym][current_date]
                net_div = pos["shares"] * dps * (1.0 - dividend_tax_pct)
                if dividend_reinvest:
                    cash += net_div
                else:
                    reserved_dividend_cash += net_div
                total_dividends_net += net_div
                sec = asset_by_symbol[sym].get("sector", "Lainnya")
                sector_pnl[sec] += net_div
                symbol_pnl[sym] += net_div

        # 4. Forced delisting liquidation
        for sym in list(open_positions.keys()):
            a = asset_by_symbol[sym]
            delist = a.get("delistingDate")
            bar = today_bars.get(sym) or last_known_bar.get(sym)
            if delist and current_date >= delist and bar:
                execute_sell(sym, bar["close"], open_positions[sym]["shares"], current_date, "DELISTED", force_all=True)
                logs.append({"level": "WARN", "message": f"{current_date}: Likuidasi paksa saham delisted {sym}."})

        # 5. Intraday Risk Checks (SL / TP / Trailing Stop / Partial Exit / Max Holding Days) with Gap Handling
        for sym in list(open_positions.keys()):
            bar = today_bars.get(sym)
            pos = open_positions.get(sym)
            if not bar or not pos:
                continue
            pos["highWatermark"] = max(pos["highWatermark"], bar["high"])
            pos["lowWatermark"] = min(pos["lowWatermark"], bar["low"])
            hold_days = (_parse_date(current_date) - _parse_date(pos["entryDate"])).days

            # Trailing stop level moves with highWatermark
            trail_stop = pos["highWatermark"] * (1.0 - ts_pct) if ts_pct else None
            hard_stop = pos["stopPrice"]
            eff_stop = max(x for x in [hard_stop, trail_stop] if x is not None) if (hard_stop is not None or trail_stop is not None) else None
            tp_lvl = pos["takeProfitPrice"]

            # Gap & intrabar priority: conservative — check stop first if gap open breaches stop
            if eff_stop is not None and bar["open"] <= eff_stop:
                execute_sell(sym, bar["open"], pos["shares"], current_date, "STOP_LOSS_GAP" if eff_stop == hard_stop else "TRAILING_STOP_GAP", force_all=True)
                continue
            if eff_stop is not None and bar["low"] <= eff_stop:
                reason = "STOP_LOSS" if eff_stop == hard_stop else "TRAILING_STOP"
                execute_sell(sym, eff_stop, pos["shares"], current_date, reason, force_all=True)
                continue

            if tp_lvl is not None and bar["open"] >= tp_lvl:
                execute_sell(sym, bar["open"], pos["shares"], current_date, "TAKE_PROFIT_GAP", force_all=True)
                continue
            if tp_lvl is not None and bar["high"] >= tp_lvl:
                execute_sell(sym, tp_lvl, pos["shares"], current_date, "TAKE_PROFIT", force_all=True)
                continue

            if partial_exit_pct > 0 and partial_trigger_pct > 0 and not pos["partialTaken"]:
                trig_px = pos["avgEntryPrice"] * (1.0 + partial_trigger_pct)
                if bar["high"] >= trig_px:
                    part_sh = int((pos["shares"] * partial_exit_pct) // lot_size) * lot_size
                    if part_sh >= lot_size and part_sh < pos["shares"]:
                        execute_sell(sym, max(bar["open"], trig_px), part_sh, current_date, "PARTIAL_EXIT", force_all=False)
                        if sym in open_positions:
                            open_positions[sym]["partialTaken"] = True

            if max_hold_days and hold_days >= max_hold_days:
                execute_sell(sym, bar["close"], pos["shares"], current_date, "MAX_HOLDING", force_all=True)

        # 6. Signal Evaluation at Close(t)
        orders_to_queue: List[Dict[str, Any]] = []

        if strategy_dsl:
            entry_rules = strategy_dsl.get("entryRules") or []
            exit_rules = strategy_dsl.get("exitRules") or []
            for sym, ev in dsl_evaluators.items():
                if not _is_eligible_at_date(asset_by_symbol[sym], current_date, universe):
                    continue
                if sym not in today_bars:
                    continue
                b_idx = bar_idx_lookup[sym].get(current_date)
                if b_idx is None:
                    continue
                # Check exit rules first for held symbols
                if sym in open_positions and exit_rules and ev.eval_rule_groups(exit_rules, b_idx):
                    orders_to_queue.append({
                        "symbol": sym,
                        "side": "SELL",
                        "shares": open_positions[sym]["shares"],
                        "forceAll": True,
                        "orderType": "MARKET",
                        "reason": "SIGNAL_EXIT",
                    })
                    continue

                # Check entry rules
                already_held = sym in open_positions
                can_scale = already_held and allow_scaling and open_positions[sym]["scaleCount"] < max_scale_entries
                in_cooldown = (sym in last_exit_idx) and ((current_idx - last_exit_idx[sym]) < cooldown_days)
                if (not already_held or can_scale) and not in_cooldown and ev.eval_rule_groups(entry_rules, b_idx):
                    close_px = today_bars[sym]["close"]
                    orders_to_queue.append({
                        "symbol": sym,
                        "side": "BUY",
                        "shares": None,
                        "orderType": order_type,
                        "limitPrice": close_px * (1.0 - limit_offset_pct) if order_type == "LIMIT" else None,
                        "stopEntryPrice": close_px * (1.0 + limit_offset_pct) if order_type == "STOP" else None,
                        "reason": "DSL_SCALING" if can_scale else "DSL_SIGNAL",
                    })

        elif _should_rebalance(current_idx, current_date, prev_date, rebalance_freq):
            # Built-in / Portfolio Allocation rebalance evaluation at Close(t)
            candidates: List[Tuple[str, float, float]] = []
            for sym, a in asset_by_symbol.items():
                if not _is_eligible_at_date(a, current_date, universe):
                    continue
                if sym not in today_bars and sym not in last_known_bar:
                    continue
                b_idx = bar_idx_lookup[sym].get(current_date)
                full_s = ordered_bars_by_symbol[sym]
                if b_idx is None:
                    closes_up_to_t = [b["close"] for b in full_s if b["date"] <= current_date]
                else:
                    closes_up_to_t = [b["close"] for b in full_s[: b_idx + 1]]

                sc = _score_builtin_strategy(strategy_type, a, closes_up_to_t, custom_weights, strategy_params, current_date)
                if sc is not None:
                    hist = closes_up_to_t[-21:]
                    vol = 0.02
                    if len(hist) >= 5:
                        rets = [(hist[k] / hist[k - 1] - 1.0) for k in range(1, len(hist)) if hist[k - 1] > 0]
                        if len(rets) >= 2:
                            vol = max(0.005, statistics.stdev(rets))
                    candidates.append((sym, sc, vol))

            candidates.sort(key=lambda x: x[1], reverse=True)
            selected = candidates[:max_positions]
            if selected:
                target_weights: Dict[str, float] = {}
                if portfolio_alloc_mode == "FIXED_ALLOCATION" and portfolio_weights_map:
                    tot_w = sum(portfolio_weights_map.get(c[0], 0.0) for c in selected)
                    for c in selected:
                        target_weights[c[0]] = (portfolio_weights_map.get(c[0], 0.0) / tot_w) if tot_w > 0 else (1.0 / len(selected))
                elif portfolio_alloc_mode in ("RISK_PARITY", "VOLATILITY_TARGETING") or position_sizing == "INV_VOL":
                    inv_vols = [1.0 / c[2] for c in selected]
                    tot_iv = sum(inv_vols)
                    scale = 1.0
                    if portfolio_alloc_mode == "VOLATILITY_TARGETING":
                        avg_ann_vol = statistics.mean([c[2] * math.sqrt(252) * 100.0 for c in selected])
                        scale = min(1.0, target_vol_pct / max(1.0, avg_ann_vol))
                    for c, iv in zip(selected, inv_vols):
                        target_weights[c[0]] = (iv / tot_iv) * scale
                elif position_sizing == "SCORE_WEIGHTED":
                    min_sc = min(c[1] for c in selected)
                    ps = [max(0.01, c[1] - min_sc + 1.0) for c in selected]
                    tot_ps = sum(ps)
                    for c, s_val in zip(selected, ps):
                        target_weights[c[0]] = s_val / tot_ps
                else:
                    for c in selected:
                        target_weights[c[0]] = 1.0 / len(selected)

                cur_eq = sum(p["shares"] * last_known_bar.get(s, {}).get("close", p["avgEntryPrice"]) for s, p in open_positions.items())
                nav_est = cash + cur_eq

                for sym, pos in open_positions.items():
                    px = last_known_bar.get(sym, {}).get("close", pos["avgEntryPrice"])
                    cur_val = pos["shares"] * px
                    tgt_val = nav_est * target_weights.get(sym, 0.0)
                    if sym not in target_weights:
                        orders_to_queue.append({"symbol": sym, "side": "SELL", "shares": pos["shares"], "forceAll": True, "orderType": "MARKET", "reason": "REBALANCE_EXIT"})
                    elif cur_val > tgt_val * 1.08:
                        diff_sh = int((cur_val - tgt_val) // (px * lot_size)) * lot_size
                        if diff_sh >= lot_size:
                            orders_to_queue.append({"symbol": sym, "side": "SELL", "shares": diff_sh, "forceAll": False, "orderType": "MARKET", "reason": "REBALANCE_TRIM"})

                for sym, w in target_weights.items():
                    px = last_known_bar.get(sym, {}).get("close", 0.0)
                    if px <= 0:
                        continue
                    cur_val = open_positions[sym]["shares"] * px if sym in open_positions else 0.0
                    tgt_val = nav_est * w
                    if tgt_val > cur_val * 1.05:
                        need_w = (tgt_val - cur_val) / nav_est if nav_est > 0 else 0.0
                        orders_to_queue.append({
                            "symbol": sym,
                            "side": "BUY",
                            "shares": None,
                            "weightOverride": need_w,
                            "orderType": order_type,
                            "reason": "REBALANCE_BUY",
                        })

        if orders_to_queue:
            if execution_timing == "SAME_BAR_CLOSE":
                for order in orders_to_queue:
                    sym = order["symbol"]
                    bar = today_bars.get(sym) or last_known_bar.get(sym)
                    if not bar:
                        continue
                    if order["side"] == "SELL":
                        execute_sell(sym, bar["close"], order["shares"], current_date, order["reason"], force_all=order.get("forceAll", False))
                    else:
                        if len(open_positions) >= max_positions and sym not in open_positions:
                            continue
                        cur_eq = sum(p["shares"] * last_known_bar.get(s, {}).get("close", p["avgEntryPrice"]) for s, p in open_positions.items())
                        sh = order.get("shares") or compute_target_shares(sym, bar["close"], cash + cur_eq, order.get("weightOverride"))
                        execute_buy(sym, bar["close"], sh, current_date, bar["volume"], order["reason"])
            else:
                pending_orders.extend(orders_to_queue)

        # 7. End-of-day mark-to-market valuation
        if open_positions:
            exposure_bars += 1
        equity_val = 0.0
        for sym, pos in open_positions.items():
            px = last_known_bar.get(sym, {}).get("close", pos["avgEntryPrice"])
            equity_val += pos["shares"] * px
        total_val = cash + reserved_dividend_cash + equity_val
        if total_val > peak_equity:
            peak_equity = total_val
        dd_pct = ((total_val - peak_equity) / peak_equity) * 100.0 if peak_equity > 0 else 0.0

        for sym, pos in open_positions.items():
            if total_val > 0:
                px = last_known_bar.get(sym, {}).get("close", pos["avgEntryPrice"])
                sec = asset_by_symbol[sym].get("sector", "Lainnya")
                sector_weight_sum[sec] += (pos["shares"] * px) / total_val

        b_norm = initial_capital * (last_bench / first_bench) if (first_bench and last_bench) else initial_capital
        equity_values.append(total_val)
        bench_values.append(b_norm)
        equity_curve.append({
            "date": current_date,
            "portfolioValue": round(total_val, 2),
            "benchmarkValue": round(b_norm, 2),
            "drawdownPct": round(dd_pct, 4),
            "cash": round(cash + reserved_dividend_cash, 2),
            "invested": round(equity_val, 2),
        })
        prev_date = current_date

    # Compute Unrealized P/L & Verify Accounting Reconciliation
    unrealized_pnl = 0.0
    final_market_value = 0.0
    final_positions: List[Dict[str, Any]] = []
    final_nav = equity_values[-1]
    for sym, pos in open_positions.items():
        px = last_known_bar.get(sym, {}).get("close", pos["avgEntryPrice"])
        mv = pos["shares"] * px
        unrl = (px - pos["avgEntryPrice"]) * pos["shares"]
        unrealized_pnl += unrl
        final_market_value += mv
        sec = asset_by_symbol[sym].get("sector", "Lainnya")
        sector_pnl[sec] += unrl
        symbol_pnl[sym] += unrl
        final_positions.append({
            "symbol": sym,
            "sector": sec,
            "units": pos["shares"],
            "avgEntryPrice": round(pos["avgEntryPrice"], 2),
            "markPrice": round(px, 2),
            "marketValue": round(mv, 2),
            "unrealizedPnl": round(unrl, 2),
            "weightPct": round((mv / final_nav) * 100.0, 2) if final_nav > 0 else 0.0,
        })
    final_positions.sort(key=lambda x: x["marketValue"], reverse=True)

    expected_equity = (
        initial_capital
        + total_extra_contributed
        + total_dividends_net
        + realized_gross_pnl
        + unrealized_pnl
        - total_fees_paid
    )
    reconciliation_diff = abs(final_nav - expected_equity)

    summary = _compute_curve_metrics(dates, equity_values, bench_values)
    daily_rets = summary.pop("dailyReturns", [])
    bench_rets = summary.pop("benchReturns", [])

    # Trade-level Performance Statistics (§3.1 Complete Set)
    wins = [t for t in trades_paired if t["netPnl"] >= 0]
    losses = [t for t in trades_paired if t["netPnl"] < 0]
    n_tr = len(trades_paired)
    win_rate = (len(wins) / n_tr) * 100.0 if n_tr else 0.0
    loss_rate = (len(losses) / n_tr) * 100.0 if n_tr else 0.0
    gp = sum(t["netPnl"] for t in wins)
    gl = abs(sum(t["netPnl"] for t in losses))
    net_profit_idr = final_nav - initial_capital - total_extra_contributed
    profit_factor = (gp / gl) if gl > 1e-6 else (99.0 if gp > 0 else 1.0)
    avg_win = (gp / len(wins)) if wins else 0.0
    avg_loss = (gl / len(losses)) if losses else 0.0
    avg_win_pct = statistics.mean([t["returnPct"] for t in wins]) if wins else 0.0
    avg_loss_pct = statistics.mean([t["returnPct"] for t in losses]) if losses else 0.0
    avg_trade_ret_pct = statistics.mean([t["returnPct"] for t in trades_paired]) if n_tr else 0.0
    payoff_ratio = (avg_win / avg_loss) if avg_loss > 1e-6 else (99.0 if avg_win > 0 else 0.0)
    expectancy = (sum(t["netPnl"] for t in trades_paired) / n_tr) if n_tr else 0.0
    avg_hold = (sum(t["holdingDays"] for t in trades_paired) / n_tr) if n_tr else 0.0

    # Expectancy 95% Confidence Interval & Distribution Moments
    tr_pnls = [t["netPnl"] for t in trades_paired]
    tr_rets = [t["returnPct"] for t in trades_paired]
    if n_tr >= 2:
        sd_pnl = statistics.stdev(tr_pnls)
        se_pnl = sd_pnl / math.sqrt(n_tr)
        ci_lower = expectancy - 1.96 * se_pnl
        ci_upper = expectancy + 1.96 * se_pnl
    else:
        ci_lower = expectancy
        ci_upper = expectancy

    skewness = 0.0
    kurtosis = 3.0
    ret_sample = tr_rets if len(tr_rets) >= 4 else [r * 100.0 for r in daily_rets]
    if len(ret_sample) >= 4:
        mu_s = statistics.mean(ret_sample)
        sd_s = statistics.stdev(ret_sample)
        if sd_s > 1e-9:
            n_s = len(ret_sample)
            skewness = sum(((x - mu_s) / sd_s) ** 3 for x in ret_sample) / n_s
            kurtosis = sum(((x - mu_s) / sd_s) ** 4 for x in ret_sample) / n_s

    # Profit Concentration (Top 1 / Top 3 / Top 10 trades share of positive profit pool)
    sorted_wins = sorted([t["netPnl"] for t in wins], reverse=True)
    pos_pool = sum(sorted_wins)
    conc_top1 = (sorted_wins[0] / pos_pool * 100.0) if (pos_pool > 0 and sorted_wins) else 0.0
    conc_top3 = (sum(sorted_wins[:3]) / pos_pool * 100.0) if (pos_pool > 0 and sorted_wins) else 0.0
    conc_top10 = (sum(sorted_wins[:10]) / pos_pool * 100.0) if (pos_pool > 0 and sorted_wins) else 0.0

    # Return distribution histogram bins (for paired trades or daily returns fallback)
    dist_bins: List[Dict[str, Any]] = []
    hist_src = tr_rets if len(tr_rets) >= 3 else [r * 100.0 for r in daily_rets]
    if hist_src:
        lo_r, hi_r = min(hist_src), max(hist_src)
        span_r = max(0.5, hi_r - lo_r)
        nbins = 10
        for b_i in range(nbins):
            b0 = lo_r + b_i * (span_r / nbins)
            b1 = lo_r + (b_i + 1) * (span_r / nbins)
            cnt = sum(1 for v in hist_src if (b0 <= v < b1) or (b_i == nbins - 1 and v == b1))
            dist_bins.append({
                "label": f"{b0:+.1f}%..{b1:+.1f}%",
                "rangeStartPct": round(b0, 2),
                "rangeEndPct": round(b1, 2),
                "count": cnt,
            })

    # Win/Loss Streaks
    max_w_streak = max_l_streak = cur_w = cur_l = 0
    for t in trades_paired:
        if t["netPnl"] >= 0:
            cur_w += 1
            cur_l = 0
            max_w_streak = max(max_w_streak, cur_w)
        else:
            cur_l += 1
            cur_w = 0
            max_l_streak = max(max_l_streak, cur_l)

    avg_nav = statistics.mean(equity_values) if equity_values else initial_capital
    turnover_pct = (total_traded_notional / avg_nav) * 100.0 if avg_nav > 0 else 0.0
    exposure_pct = (exposure_bars / len(dates)) * 100.0 if dates else 0.0
    recovery_factor = ((final_nav - initial_capital) / (abs(summary["maxDrawdownPct"]) / 100.0 * peak_equity)) if abs(summary["maxDrawdownPct"]) > 1e-6 else 0.0

    # Monthly & Annual Returns
    month_groups: Dict[Tuple[int, int], List[float]] = defaultdict(list)
    year_groups: Dict[int, List[Tuple[float, float]]] = defaultdict(list)
    for dt_s, ev, bv in zip(dates, equity_values, bench_values):
        do = _parse_date(dt_s)
        month_groups[(do.year, do.month)].append(ev)
        year_groups[do.year].append((ev, bv))

    monthly_returns: List[Dict[str, Any]] = []
    prev_m: Optional[float] = None
    for ym in sorted(month_groups.keys()):
        vals = month_groups[ym]
        sv = prev_m if prev_m is not None else vals[0]
        monthly_returns.append({
            "year": ym[0],
            "month": ym[1],
            "returnPct": round(((vals[-1] / sv) - 1.0) * 100.0 if sv > 0 else 0.0, 2),
        })
        prev_m = vals[-1]

    annual_returns: List[Dict[str, Any]] = []
    prev_y: Optional[Tuple[float, float]] = None
    for yr in sorted(year_groups.keys()):
        pairs = year_groups[yr]
        se = prev_y[0] if prev_y else pairs[0][0]
        sb = prev_y[1] if prev_y else pairs[0][1]
        annual_returns.append({
            "year": yr,
            "portfolioPct": round(((pairs[-1][0] / se) - 1.0) * 100.0 if se > 0 else 0.0, 2),
            "benchmarkPct": round(((pairs[-1][1] / sb) - 1.0) * 100.0 if sb > 0 else 0.0, 2),
        })
        prev_y = pairs[-1]

    # Rolling 20-bar Volatility & Sharpe
    rolling_metrics: List[Dict[str, Any]] = []
    win_len = min(20, max(5, len(daily_rets) // 4))
    if len(daily_rets) >= win_len:
        for i in range(win_len, len(daily_rets) + 1):
            sl = daily_rets[i - win_len : i]
            m = statistics.mean(sl)
            s = statistics.stdev(sl) if len(sl) >= 2 else 0.0
            rolling_metrics.append({
                "date": dates[i],
                "rollingVolatilityPct": round(s * math.sqrt(252) * 100.0, 2),
                "rollingSharpe": round(((m - 0.06 / 252.0) / s) * math.sqrt(252) if s > 1e-10 else 0.0, 2),
            })

    # Quick Walk-Forward split summary
    split_idx = max(2, min(len(dates) - 2, int(len(dates) * walk_forward_split)))
    is_m = _compute_curve_metrics(dates[:split_idx], equity_values[:split_idx], bench_values[:split_idx])
    oos_m = _compute_curve_metrics(dates[split_idx:], equity_values[split_idx:], bench_values[split_idx:])

    # Quick Monte Carlo bootstrap on daily returns
    rng = random.Random(seed)
    mc_finals: List[float] = []
    if daily_rets:
        horizon = len(daily_rets)
        for _ in range(max(100, min(monte_carlo_runs, 1000))):
            val = initial_capital
            for _s in range(horizon):
                val *= 1.0 + rng.choice(daily_rets)
            mc_finals.append(val)
        mc_finals.sort()
        p10 = mc_finals[int(0.10 * len(mc_finals))]
        p50 = mc_finals[int(0.50 * len(mc_finals))]
        p90 = mc_finals[int(0.90 * len(mc_finals)) - 1]
        prob_loss = (sum(1 for v in mc_finals if v < initial_capital) / len(mc_finals)) * 100.0
    else:
        p10 = p50 = p90 = initial_capital
        prob_loss = 0.0

    # Sector & Symbol Attribution + Correlation Matrix
    sector_contribution = [
        {
            "sector": sec,
            "contributionPct": round((sector_pnl[sec] / initial_capital) * 100.0, 2),
            "avgWeightPct": round((sector_weight_sum[sec] / len(dates)) * 100.0, 2),
        }
        for sec in sorted(set(list(sector_pnl.keys()) + list(sector_weight_sum.keys())))
    ]
    asset_attribution = [
        {
            "symbol": sym,
            "sector": asset_by_symbol[sym].get("sector", "Lainnya"),
            "netPnl": round(pnl_v, 2),
            "contributionPct": round((pnl_v / initial_capital) * 100.0, 2),
        }
        for sym, pnl_v in sorted(symbol_pnl.items(), key=lambda kv: kv[1], reverse=True)
    ]
    corr_input = {
        sym: [b["close"] for b in ordered_bars_by_symbol[sym] if start_date <= b["date"] <= end_date]
        for sym in list(ordered_bars_by_symbol.keys())[:8]
    }
    correlation = _correlation_matrix(corr_input)

    # Market Regime Classification & Strategy Regime Attribution
    bench_window_bars = [b for b in bench_resampled if start_date <= b["date"] <= end_date]
    fallback_bars = next(iter(ordered_bars_by_symbol.values()), [])
    fallback_in_window = [b for b in fallback_bars if start_date <= b["date"] <= end_date]
    regime_analysis = classify_market_regimes(fallback_in_window, benchmark_bars=bench_window_bars)
    date_to_regime = {pt["date"]: pt["regime"] for pt in regime_analysis.get("timeline", [])}

    regime_ret_buckets: Dict[str, List[float]] = defaultdict(list)
    regime_bench_buckets: Dict[str, List[float]] = defaultdict(list)
    for idx_r in range(1, len(dates)):
        dt_r = dates[idx_r]
        reg_name = date_to_regime.get(dt_r, "Sideways")
        regime_ret_buckets[reg_name].append(daily_rets[idx_r - 1])
        regime_bench_buckets[reg_name].append(bench_rets[idx_r - 1])

    regime_breakdown: List[Dict[str, Any]] = []
    tot_reg_days = max(1, len(daily_rets))
    for reg_name, r_list in sorted(regime_ret_buckets.items(), key=lambda kv: len(kv[1]), reverse=True):
        cum_p = 1.0
        for r in r_list:
            cum_p *= (1.0 + r)
        cum_b = 1.0
        for r in regime_bench_buckets[reg_name]:
            cum_b *= (1.0 + r)
        ann_vol_reg = (statistics.stdev(r_list) * math.sqrt(252.0) * 100.0) if len(r_list) >= 2 else 0.0
        mean_r_reg = statistics.mean(r_list) if r_list else 0.0
        sd_r_reg = statistics.stdev(r_list) if len(r_list) >= 2 else 0.0
        rf_daily = 0.06 / 252.0
        sharpe_reg = ((mean_r_reg - rf_daily) / sd_r_reg * math.sqrt(252.0)) if sd_r_reg > 1e-9 else 0.0
        regime_breakdown.append({
            "regime": reg_name,
            "bars": len(r_list),
            "pctTime": round((len(r_list) / tot_reg_days) * 100.0, 1),
            "returnPct": round((cum_p - 1.0) * 100.0, 2),
            "benchmarkReturnPct": round((cum_b - 1.0) * 100.0, 2),
            "avgDailyReturnPct": round(mean_r_reg * 100.0, 3),
            "sharpeRatio": round(sharpe_reg, 2),
            "volatilityPct": round(ann_vol_reg, 2),
        })

    final_metrics = {
        **summary,
        "netProfitIdr": round(net_profit_idr, 2),
        "grossProfitIdr": round(gp, 2),
        "grossLossIdr": round(-gl, 2),
        "winRatePct": round(win_rate, 2),
        "lossRatePct": round(loss_rate, 2),
        "profitFactor": round(min(profit_factor, 99.99), 2),
        "payoffRatio": round(min(payoff_ratio, 99.99), 2),
        "expectancyIdr": round(expectancy, 2),
        "expectancyCiLowerIdr": round(ci_lower, 2),
        "expectancyCiUpperIdr": round(ci_upper, 2),
        "avgWinIdr": round(avg_win, 2),
        "avgLossIdr": round(-avg_loss, 2),
        "avgWinPct": round(avg_win_pct, 2),
        "avgLossPct": round(avg_loss_pct, 2),
        "avgTradeReturnPct": round(avg_trade_ret_pct, 2),
        "avgHoldingDays": round(avg_hold, 1),
        "maxWinStreak": max_w_streak,
        "maxLossStreak": max_l_streak,
        "numTrades": n_tr,
        "numExecutions": len(executions),
        "turnoverPct": round(turnover_pct, 2),
        "exposureTimePct": round(exposure_pct, 2),
        "recoveryFactor": round(recovery_factor, 2),
        "returnSkewness": round(skewness, 3),
        "returnKurtosis": round(kurtosis, 3),
        "profitConcentrationTop1Pct": round(conc_top1, 2),
        "profitConcentrationTop3Pct": round(conc_top3, 2),
        "profitConcentrationTop10Pct": round(conc_top10, 2),
        "returnDistributionBins": dist_bins,
        "lotRoundingSkippedCount": lot_rounding_skipped,
        "liquidityCappedTrades": liquidity_capped_trades,
        "lotSize": lot_size,
        "finalValue": round(final_nav, 2),
        "totalContributed": round(initial_capital + total_extra_contributed, 2),
        "totalFeesPaid": round(total_fees_paid, 2),
        "totalDividendsNet": round(total_dividends_net, 2),
    }

    reconciliation_obj = {
        "initialCapital": round(initial_capital, 4),
        "extraContributed": round(total_extra_contributed, 4),
        "netDividends": round(total_dividends_net, 4),
        "realizedGrossPnl": round(realized_gross_pnl, 4),
        "unrealizedPnl": round(unrealized_pnl, 4),
        "totalFeesPaid": round(total_fees_paid, 4),
        "finalCash": round(cash + reserved_dividend_cash, 4),
        "finalMarketValue": round(final_market_value, 4),
        "finalEquity": round(final_nav, 4),
        "expectedEquity": round(expected_equity, 4),
        "reconciliationDiff": round(reconciliation_diff, 6),
        "reconciled": reconciliation_diff < 1.0,
    }
    wf_summary = {
        "splitDate": dates[split_idx],
        "inSampleReturnPct": is_m["totalReturnPct"],
        "outOfSampleReturnPct": oos_m["totalReturnPct"],
        "inSampleSharpe": is_m["sharpeRatio"],
        "outOfSampleSharpe": oos_m["sharpeRatio"],
    }
    mc_summary = {
        "runs": len(mc_finals),
        "p10FinalValue": round(p10, 2),
        "p50FinalValue": round(p50, 2),
        "p90FinalValue": round(p90, 2),
        "probLossPct": round(prob_loss, 2),
    }

    decision_intel = compute_strategy_quality_score(
        metrics=final_metrics,
        walk_forward=wf_summary,
        monte_carlo=mc_summary,
        trades=trades_paired,
        execution_timing=execution_timing,
        quality_issues=quality_notes,
    )
    insight_engine = generate_backtest_intelligence(
        strategy_name=strategy_name,
        strategy_type=strategy_type,
        universe=universe,
        timeframe=timeframe,
        start_date=start_date,
        end_date=end_date,
        execution_timing=execution_timing,
        metrics=final_metrics,
        reconciliation=reconciliation_obj,
        equity_curve=equity_curve,
        monthly_returns=monthly_returns,
        rolling_metrics=rolling_metrics,
        trades=trades_paired,
        sector_contribution=sector_contribution,
        walk_forward=wf_summary,
        monte_carlo=mc_summary,
        regime_info=regime_analysis,
        regime_breakdown=regime_breakdown,
        quality_score=decision_intel,
        quality_issues=quality_notes,
    )

    logs.append({
        "level": "INFO",
        "message": (
            f"Simulasi selesai: {len(dates)} bar ({timeframe}), {n_tr} paired trades, "
            f"Return {summary['totalReturnPct']:.2f}% vs Benchmark {summary['benchmarkReturnPct']:.2f}% | "
            f"Skor Kualitas {decision_intel['overallScore']}/100 ({decision_intel['classification']}) | "
            f"Selisih rekonsiliasi: Rp{reconciliation_diff:,.4f}."
        ),
    })

    return {
        "engineVersion": ENGINE_VERSION_V2,
        "mode": mode,
        "timeframe": timeframe,
        "executionTiming": execution_timing,
        "metrics": final_metrics,
        "reconciliation": reconciliation_obj,
        "equityCurve": equity_curve,
        "monthlyReturns": monthly_returns,
        "annualReturns": annual_returns,
        "rollingMetrics": rolling_metrics,
        "sectorContribution": sector_contribution,
        "assetAttribution": asset_attribution,
        "correlationMatrix": correlation,
        "pairedTrades": trades_paired,
        "trades": executions,
        "finalPositions": final_positions,
        "walkForward": wf_summary,
        "monteCarlo": mc_summary,
        "regimeAnalysis": regime_analysis,
        "regimeBreakdown": regime_breakdown,
        "decisionIntelligence": decision_intel,
        "insightEngine": insight_engine,
        "dataQualityIssues": quality_notes,
        "logs": logs,
        "methodologyNotes": {
            "observedHistoricalPrices": True,
            "simulatedOrderExecution": True,
            "executionTiming": execution_timing,
            "dividendReinvestment": dividend_reinvest,
            "pointInTimeFundamentalsUsed": any(bool(a.get("fundamentalHistory")) for a in raw_assets),
            "estimatedBeiFeesAndSlippage": {
                "buyFeePct": round(buy_fee_pct * 100.0, 4),
                "sellFeePct": round(sell_fee_pct * 100.0, 4),
                "slippagePct": round(slippage_pct * 100.0, 4),
                "lotSize": lot_size,
            },
        },
        "disclaimer": "Simulasi historis berbasis data OHLCV historis bukan jaminan kinerja masa depan. Hasil telah memperhitungkan biaya transaksi, pajak, slippage, dan aturan lot BEI.",
    }
