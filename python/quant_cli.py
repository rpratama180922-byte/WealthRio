#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Unified CLI Entrypoint for Node/Express Bridge
Accepts JSON on stdin with { "action": "...", "payload": { ... } } and emits JSON on stdout.
"""

import json
import sys
from typing import Any, Dict

from analytics_v2 import (
    run_market_regime_analysis,
    run_monte_carlo_analysis,
    run_optimization,
    run_strategy_comparison,
    run_stress_tests,
    run_walk_forward_analysis,
)
from data_pipeline import normalize_and_validate_bars, parse_ohlcv_csv, resample_ohlcv
from dsl_evaluator import validate_dsl_strategy
from engine_v2 import run_advanced_backtest
from indicators import INDICATOR_DEFINITIONS, compute_indicator
from smart_money_lab import (
    analyze_single_news_item,
    analyze_stock_smart_money,
    analyze_universe_smart_money,
    run_event_study,
)
from physics_surge_engine import (
    analyze_stock_physics,
    run_ablation_and_diagnostics,
    run_physics_backtest,
    scan_universe_physics,
)


def dispatch(action: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    act = str(action or "").lower().strip()
    if act == "backtest_v2":
        return run_advanced_backtest(payload)
    if act == "indicators_catalog":
        return {"indicators": INDICATOR_DEFINITIONS}
    if act == "compute_indicators":
        bars = payload.get("bars") or []
        tf = payload.get("timeframe", "1D")
        norm = normalize_and_validate_bars(bars, symbol=str(payload.get("symbol", "")))
        resampled = resample_ohlcv(norm["bars"], timeframe=tf)
        requests = payload.get("indicators") or [{"code": "SMA", "params": {"period": 20}}]
        outputs = [compute_indicator(resampled, r["code"], r.get("params")) for r in requests]
        return {
            "symbol": payload.get("symbol", ""),
            "timeframe": tf,
            "bars": resampled,
            "qualityReport": norm["qualityReport"],
            "indicators": outputs,
        }
    if act == "validate_dsl":
        return validate_dsl_strategy(payload)
    if act == "optimize":
        return run_optimization(payload)
    if act == "walk_forward":
        return run_walk_forward_analysis(payload)
    if act == "monte_carlo":
        return run_monte_carlo_analysis(payload)
    if act == "stress_test":
        return run_stress_tests(payload)
    if act == "compare_strategies":
        return run_strategy_comparison(payload)
    if act == "market_regime":
        return run_market_regime_analysis(payload)
    if act == "parse_csv":
        res = parse_ohlcv_csv(str(payload.get("csv", "")), symbol=str(payload.get("symbol", "")))
        if payload.get("timeframe") and payload["timeframe"] != "1D":
            res["bars"] = resample_ohlcv(res["bars"], timeframe=payload["timeframe"])
        return res
    if act == "smart_money_universe":
        return analyze_universe_smart_money(payload)
    if act == "smart_money_stock":
        return analyze_stock_smart_money(payload)
    if act == "analyze_news":
        items = payload.get("newsItems")
        universe_symbols = payload.get("universeSymbols")
        sector_by_symbol = payload.get("sectorBySymbol")
        if isinstance(items, list):
            return {
                "items": [
                    analyze_single_news_item(
                        it,
                        universe_symbols=universe_symbols,
                        sector_by_symbol=sector_by_symbol,
                    )
                    for it in items
                ]
            }
        return analyze_single_news_item(
            payload,
            universe_symbols=universe_symbols,
            sector_by_symbol=sector_by_symbol,
        )
    if act == "event_study":
        return run_event_study(
            bars=payload.get("bars") or [],
            benchmark_bars=payload.get("benchmarkPrices"),
            event_dates=payload.get("eventDates"),
            polarity=str(payload.get("polarity") or "POSITIVE"),
        )
    if act == "physics_scanner":
        return scan_universe_physics(payload)
    if act == "physics_stock":
        return analyze_stock_physics(payload)
    if act == "physics_diagnostics":
        return run_ablation_and_diagnostics(payload)
    if act == "physics_backtest":
        return run_physics_backtest(payload)
    raise ValueError(f"Aksi quant_cli tidak dikenal: {action}")


def main():
    raw = sys.stdin.read()
    if not raw.strip():
        print(json.dumps({"error": "Empty stdin JSON payload"}))
        sys.exit(1)
    req = json.loads(raw)
    action = req.get("action", "backtest_v2")
    payload = req.get("payload") if "payload" in req else req
    out = dispatch(action, payload)
    print(json.dumps(out))


if __name__ == "__main__":
    main()
