import math
import unittest
from datetime import datetime, timedelta

from indicators import INDICATOR_DEFINITIONS, compute_indicator
from data_pipeline import normalize_and_validate_bars, parse_ohlcv_csv, resample_ohlcv
from dsl_evaluator import validate_dsl_strategy, DslSeriesEvaluator
from engine_v2 import run_advanced_backtest
from analytics_v2 import (
    run_optimization,
    run_walk_forward_analysis,
    run_monte_carlo_analysis,
    run_stress_tests,
    run_strategy_comparison,
    run_market_regime_analysis,
)


def make_synthetic_ohlcv(n=140, start_price=5000.0, trend=12.0, volume=25_000_000):
    base = datetime(2025, 1, 2)
    bars = []
    px = start_price
    for i in range(n):
        d = (base + timedelta(days=i)).strftime("%Y-%m-%d")
        osc = math.sin(i * 0.35) * 140.0
        open_p = round(max(100.0, px + osc * 0.4), 2)
        close_p = round(max(100.0, px + trend + osc), 2)
        high_p = round(max(open_p, close_p) + 60.0, 2)
        low_p = round(max(50.0, min(open_p, close_p) - 55.0), 2)
        bars.append({
            "date": d,
            "open": open_p,
            "high": high_p,
            "low": low_p,
            "close": close_p,
            "adjClose": close_p,
            "volume": volume,
        })
        px += trend
    return bars


class TestQuantEngineV2(unittest.TestCase):
    def setUp(self):
        self.bars = make_synthetic_ohlcv(140, 5000.0, 15.0)
        self.bars_b = make_synthetic_ohlcv(140, 8000.0, 10.0)
        self.dates = [b["date"] for b in self.bars]
        self.assets = [
            {
                "symbol": "BBCA",
                "sector": "Keuangan",
                "listingDate": "2000-05-31",
                "indicesMembership": ["LQ45", "IDX30"],
                "dividends": [{"exDate": self.dates[70], "dps": 150.0}],
                "splits": [],
                "prices": self.bars,
            },
            {
                "symbol": "TLKM",
                "sector": "Infrastruktur",
                "listingDate": "1995-11-14",
                "indicesMembership": ["LQ45", "IDX30"],
                "dividends": [],
                "splits": [],
                "prices": self.bars_b,
            },
        ]
        self.bench = [{"date": b["date"], "open": b["open"], "high": b["high"], "low": b["low"], "close": 7000 + i * 5, "volume": 100_000_000} for i, b in enumerate(self.bars)]

    def test_all_39_indicators_compute_and_respect_warmup(self):
        self.assertEqual(len(INDICATOR_DEFINITIONS), 43)
        for ind in INDICATOR_DEFINITIONS:
            res = compute_indicator(self.bars, ind["code"], ind["defaultParams"])
            self.assertEqual(res["barsCount"], len(self.bars))
            self.assertGreaterEqual(res["warmupPeriod"], 0)
            self.assertTrue(len(res["series"]) >= 1)
            for _k, arr in res["series"].items():
                self.assertEqual(len(arr), len(self.bars))
                self.assertIsNotNone(arr[-1], f"{ind['code']} should produce valid final values")

    def test_dsl_validation_rejects_lookahead_shift(self):
        bad = {
            "name": "Lookahead Test",
            "entryRules": [{
                "id": "g1",
                "logic": "AND",
                "conditions": [{
                    "id": "c1",
                    "left": {"kind": "PRICE", "field": "close", "shift": -1},
                    "operator": ">",
                    "right": {"kind": "PRICE", "field": "close", "shift": 0},
                }],
            }],
            "exitRules": [],
            "riskRules": {"stopLossPct": 5},
        }
        chk = validate_dsl_strategy(bad)
        self.assertFalse(chk["valid"])
        self.assertTrue(any("look-ahead" in e.lower() or "shift" in e.lower() for e in chk["errors"]))

    def test_accounting_reconciliation_and_idx_lot_rules(self):
        dsl = {
            "name": "EMA Cross + Partial Exit + Dividend",
            "entryRules": [{
                "id": "e1",
                "logic": "AND",
                "conditions": [{
                    "id": "c1",
                    "left": {"kind": "INDICATOR", "indicator": "EMA", "field": "value", "params": {"period": 8}, "shift": 0},
                    "operator": ">",
                    "right": {"kind": "INDICATOR", "indicator": "EMA", "field": "value", "params": {"period": 21}, "shift": 0},
                }],
            }],
            "exitRules": [{
                "id": "x1",
                "logic": "OR",
                "conditions": [{
                    "id": "c2",
                    "left": {"kind": "INDICATOR", "indicator": "EMA", "field": "value", "params": {"period": 8}, "shift": 0},
                    "operator": "CROSS_BELOW",
                    "right": {"kind": "INDICATOR", "indicator": "EMA", "field": "value", "params": {"period": 21}, "shift": 0},
                }],
            }],
            "riskRules": {"stopLossPct": 4, "takeProfitPct": 12, "partialExitPct": 50, "partialExitTriggerPct": 6},
        }
        res = run_advanced_backtest({
            "name": "Reconciliation Test",
            "mode": "MULTI_ASSET",
            "strategyDsl": dsl,
            "universe": "LQ45",
            "startDate": self.dates[0],
            "endDate": self.dates[-1],
            "initialCapital": 100_000_000,
            "monthlyContribution": 2_000_000,
            "executionTiming": "NEXT_BAR_OPEN",
            "lotSize": 100,
            "buyFeePct": 0.0015,
            "sellFeePct": 0.0025,
            "slippagePct": 0.001,
            "assets": self.assets,
            "benchmarkPrices": self.bench,
        })
        rec = res["reconciliation"]
        self.assertTrue(rec["reconciled"], f"Reconciliation failed: diff={rec['reconciliationDiff']}")
        self.assertLess(rec["reconciliationDiff"], 0.05)
        for t in res["pairedTrades"]:
            self.assertEqual(t["shares"] % 100, 0)
            self.assertGreater(t["fees"], 0)

    def test_gap_past_stop_loss_fills_at_open_price(self):
        gap_bars = make_synthetic_ohlcv(40, 5000.0, 0.0)
        # Day 22 gaps sharply down -25% at open after entry
        for i in range(10, 22):
            gap_bars[i]["close"] = 5100.0 + i * 20
            gap_bars[i]["high"] = gap_bars[i]["close"] + 30
            gap_bars[i]["low"] = gap_bars[i]["close"] - 20
            gap_bars[i]["open"] = gap_bars[i]["close"] - 10
        gap_bars[22]["open"] = 3600.0
        gap_bars[22]["high"] = 3650.0
        gap_bars[22]["low"] = 3500.0
        gap_bars[22]["close"] = 3550.0

        dsl = {
            "name": "Gap Stop Test",
            "entryRules": [{
                "id": "e1",
                "logic": "AND",
                "conditions": [{
                    "id": "c1",
                    "left": {"kind": "PRICE", "field": "close", "shift": 0},
                    "operator": ">",
                    "right": {"kind": "CONSTANT", "value": 5150},
                }],
            }],
            "exitRules": [],
            "riskRules": {"stopLossPct": 5},
        }
        res = run_advanced_backtest({
            "strategyDsl": dsl,
            "universe": "CUSTOM",
            "customSymbols": ["GAP"],
            "startDate": gap_bars[0]["date"],
            "endDate": gap_bars[-1]["date"],
            "initialCapital": 100_000_000,
            "executionTiming": "NEXT_BAR_OPEN",
            "slippagePct": 0.0,
            "assets": [{"symbol": "GAP", "sector": "Test", "listingDate": "2010-01-01", "prices": gap_bars}],
            "benchmarkPrices": self.bench[:40],
        })
        gap_exits = [t for t in res["pairedTrades"] if "STOP_LOSS" in t["exitReason"]]
        self.assertTrue(len(gap_exits) >= 1)
        self.assertLessEqual(gap_exits[0]["exitPrice"], 3650.0)

    def test_csv_parser_and_resampling(self):
        csv_text = "date,open,high,low,close,volume\n" + "\n".join(
            f"{b['date']},{b['open']},{b['high']},{b['low']},{b['close']},{b['volume']}" for b in self.bars[:30]
        )
        parsed = parse_ohlcv_csv(csv_text, symbol="BBCA")
        self.assertEqual(len(parsed["bars"]), 30)
        weekly = resample_ohlcv(parsed["bars"], timeframe="1W")
        self.assertTrue(3 <= len(weekly) <= 10)

    def test_optimization_walk_forward_and_monte_carlo(self):
        opt = run_optimization({
            "method": "GRID",
            "objectiveMetric": "SHARPE_RATIO",
            "maxCombinations": 9,
            "paramGrid": {"fastPeriod": [6, 10, 14], "slowPeriod": [22, 30, 40]},
            "backtestPayload": {
                "strategyType": "MA_CROSSOVER",
                "universe": "LQ45",
                "startDate": self.dates[0],
                "endDate": self.dates[-1],
                "initialCapital": 100_000_000,
                "assets": self.assets,
                "benchmarkPrices": self.bench,
            },
        })
        self.assertIsNotNone(opt["best"])
        self.assertIsNotNone(opt["heatmap"])

        wf = run_walk_forward_analysis({
            "windowMode": "ROLLING",
            "foldsCount": 3,
            "objectiveMetric": "SHARPE_RATIO",
            "paramGrid": {"fastPeriod": [8, 12], "slowPeriod": [24, 34]},
            "backtestPayload": {
                "strategyType": "MA_CROSSOVER",
                "universe": "LQ45",
                "startDate": self.dates[0],
                "endDate": self.dates[-1],
                "initialCapital": 100_000_000,
                "assets": self.assets,
                "benchmarkPrices": self.bench,
            },
        })
        self.assertGreaterEqual(wf["foldsCount"], 2)
        self.assertIn(wf["summary"]["overfittingRisk"], ("LOW", "MODERATE", "HIGH"))

        mc = run_monte_carlo_analysis({
            "method": "TRADE_BOOTSTRAP",
            "iterations": 200,
            "initialCapital": 100_000_000,
            "ruinThresholdPct": 30,
            "seed": 42,
            "tradeReturnsPct": [3.5, -2.1, 4.8, -1.5, 2.2, 6.1, -3.0, 1.9],
        })
        self.assertEqual(mc["iterations"], 200)
        self.assertEqual(len(mc["fanChart"]), 8)
        self.assertGreater(mc["percentiles"]["p95"], mc["percentiles"]["p5"])

    def test_nan_inf_rejection_and_nested_mtf_dsl(self):
        norm = normalize_and_validate_bars([
            {"date": "2025-01-02", "open": 1000, "high": 1050, "low": 980, "close": float("nan"), "volume": 10000},
            {"date": "2025-01-03", "open": 1000, "high": 1050, "low": 980, "close": 1020, "volume": 10000},
        ], symbol="TEST")
        self.assertEqual(len(norm["bars"]), 1)

        nested_dsl = {
            "name": "Nested MTF Combo",
            "entryRules": [{
                "id": "root",
                "logic": "AND",
                "groups": [{
                    "id": "sub1",
                    "logic": "OR",
                    "conditions": [{
                        "id": "c1",
                        "left": {"kind": "INDICATOR", "indicator": "RSI", "field": "value", "params": {"period": 14}, "timeframe": "1D"},
                        "operator": "BETWEEN",
                        "right": {"kind": "CONSTANT", "value": 30},
                        "upper": {"kind": "CONSTANT", "value": 75},
                    }],
                }],
                "conditions": [{
                    "id": "c2",
                    "left": {"kind": "INDICATOR", "indicator": "EMA", "field": "value", "params": {"period": 8}, "timeframe": "1W"},
                    "operator": ">",
                    "right": {"kind": "INDICATOR", "indicator": "SMA", "field": "value", "params": {"period": 20}, "timeframe": "1W"},
                }],
            }],
            "exitRules": [],
            "riskRules": {"stopLossPct": 5},
        }
        chk = validate_dsl_strategy(nested_dsl)
        self.assertTrue(chk["valid"], f"Nested DSL should be valid: {chk['errors']}")
        ev = DslSeriesEvaluator(self.bars)
        sigs = [ev.eval_rule_groups(nested_dsl["entryRules"], i) for i in range(len(self.bars))]
        self.assertEqual(len(sigs), len(self.bars))

    def test_intelligence_quality_score_regime_stress_comparison_and_genetic(self):
        bt = run_advanced_backtest({
            "name": "Intelligence & 3.1 Test",
            "mode": "MULTI_ASSET",
            "strategyType": "MA_CROSSOVER",
            "universe": "LQ45",
            "startDate": self.dates[0],
            "endDate": self.dates[-1],
            "initialCapital": 100_000_000,
            "assets": self.assets,
            "benchmarkPrices": self.bench,
        })
        self.assertIn("decisionIntelligence", bt)
        self.assertIn("overallScore", bt["decisionIntelligence"])
        self.assertEqual(len(bt["decisionIntelligence"]["dimensions"]), 8)
        self.assertIn("insightEngine", bt)
        self.assertIn("layer1", bt["insightEngine"])
        self.assertIn("layer2", bt["insightEngine"])
        self.assertIn("regimeBreakdown", bt)
        self.assertIn("beta", bt["metrics"])
        self.assertIn("returnSkewness", bt["metrics"])

        reg = run_market_regime_analysis({
            "symbol": "^JKSE",
            "timeframe": "1D",
            "startDate": self.dates[0],
            "endDate": self.dates[-1],
            "assets": self.assets,
            "benchmarkPrices": self.bench,
        })
        self.assertIn("currentRegime", reg)
        self.assertTrue(len(reg["distribution"]) >= 1)
        self.assertIn("insightEngine", reg)

        st = run_stress_tests({
            "backtestPayload": {
                "strategyType": "MA_CROSSOVER",
                "universe": "LQ45",
                "startDate": self.dates[0],
                "endDate": self.dates[-1],
                "initialCapital": 100_000_000,
                "assets": self.assets,
                "benchmarkPrices": self.bench,
            }
        })
        self.assertEqual(len(st["scenarios"]), 8)
        self.assertIn("passCount", st)

        cmp = run_strategy_comparison({
            "universe": "LQ45",
            "startDate": self.dates[0],
            "endDate": self.dates[-1],
            "initialCapital": 100_000_000,
            "assets": self.assets,
            "benchmarkPrices": self.bench,
            "strategies": [
                {"name": "MA Fast", "strategyType": "MA_CROSSOVER"},
                {"name": "Momentum", "strategyType": "MOMENTUM"},
            ],
        })
        self.assertEqual(len(cmp["strategies"]), 2)
        self.assertTrue(len(cmp["equitySeries"]) > 10)

        gen_opt = run_optimization({
            "method": "GENETIC",
            "objectiveMetric": "SHARPE_RATIO",
            "maxCombinations": 8,
            "paramGrid": {"fastPeriod": [6, 10, 14], "slowPeriod": [22, 30, 40]},
            "backtestPayload": {
                "strategyType": "MA_CROSSOVER",
                "universe": "LQ45",
                "startDate": self.dates[0],
                "endDate": self.dates[-1],
                "initialCapital": 100_000_000,
                "assets": self.assets,
                "benchmarkPrices": self.bench,
            },
        })
        self.assertIsNotNone(gen_opt["best"])
        self.assertIn("robustnessZone", gen_opt)


if __name__ == "__main__":
    unittest.main()
