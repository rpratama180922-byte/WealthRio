#!/usr/bin/env python3
"""
Unit & Quantitative Integrity Tests for WealthRio Physics-Inspired Stock Surge Prediction Engine.
Runnable via `python3 -m unittest python/test_physics_surge_engine.py` (or `pytest`).
"""

import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from physics_surge_engine import (  # noqa: E402
    analyze_stock_physics,
    assess_data_availability,
    classify_physics_regime,
    compute_causal_feature_series,
    run_ablation_and_diagnostics,
    run_physics_backtest,
    scan_universe_physics,
)
from quant_cli import dispatch  # noqa: E402


def make_synthetic_bars(n: int = 140, compression_at_end: bool = True):
    bars = []
    px = 5000.0
    for i in range(n):
        date_str = f"2026-{(i // 28) + 1:02d}-{(i % 28) + 1:02d}"
        if compression_at_end and i >= n - 18 and i < n - 3:
            # Volatility & price compression phase
            drift = 0.0005 if i % 2 == 0 else -0.0004
            spread = 0.004
            vol = 9_000_000.0
        elif compression_at_end and i >= n - 3:
            # Pre-surge volume & directional expansion
            drift = 0.018
            spread = 0.022
            vol = 28_000_000.0
        else:
            drift = 0.004 * math.sin(i * 0.25) + 0.001
            spread = 0.015
            vol = 12_000_000.0 + (i % 7) * 800_000.0
        o = px
        c = px * (1.0 + drift)
        h = max(o, c) * (1.0 + spread * 0.6)
        l = min(o, c) * (1.0 - spread * 0.4)
        bars.append(
            {
                "date": date_str,
                "open": round(o, 2),
                "high": round(h, 2),
                "low": round(l, 2),
                "close": round(c, 2),
                "volume": vol,
            }
        )
        px = c
    return bars


class PhysicsSurgeEngineTests(unittest.TestCase):
    def test_honest_data_tier_unavailability(self):
        bars = make_synthetic_bars(90)
        avail = assess_data_availability(bars, intraday_bars=None, order_flow_rows=None, trade_events=None)
        self.assertEqual(avail["tier1_ohlcv"]["status"], "AVAILABLE")
        self.assertEqual(avail["tier2_intraday"]["status"], "UNAVAILABLE")
        self.assertEqual(avail["tier3_trades"]["status"], "INSUFFICIENT_DATA")
        self.assertEqual(avail["tier4_orderbook"]["status"], "UNAVAILABLE")
        self.assertTrue(avail["researchOnly"])

        feat = compute_causal_feature_series(bars)
        p = feat["pillars"]
        self.assertEqual(p["statisticalMechanics"]["tier3Data"]["status"], "INSUFFICIENT_DATA")
        self.assertIsNone(p["statisticalMechanics"]["tier3Data"]["orderFlowImbalance"])
        self.assertEqual(p["fluidDynamics"]["orderBook"]["status"], "UNAVAILABLE")
        self.assertIsNone(p["fluidDynamics"]["orderBook"]["orderBookImbalance"])
        self.assertEqual(p["hawkesProcess"]["status"], "INSUFFICIENT_DATA")
        self.assertIsNone(p["hawkesProcess"]["lambdaIntensity"])

    def test_tier3_and_tier4_and_hawkes_when_provided(self):
        bars = make_synthetic_bars(90)
        order_flow = [
            {
                "bidVolume": 150_000,
                "askVolume": 60_000,
                "buyInitiatedVolume": 420_000,
                "sellInitiatedVolume": 180_000,
                "bidPrice": 5200,
                "askPrice": 5225,
            }
        ]
        trade_events = [{"timestampSec": 1700000000 + i * (1.2 if i > 10 else 5.0)} for i in range(30)]
        feat = compute_causal_feature_series(bars, order_flow_rows=order_flow, trade_events=trade_events)
        p = feat["pillars"]
        self.assertEqual(p["statisticalMechanics"]["tier3Data"]["status"], "AVAILABLE")
        self.assertGreater(p["statisticalMechanics"]["tier3Data"]["orderFlowImbalance"], 0.0)
        self.assertEqual(p["fluidDynamics"]["orderBook"]["status"], "AVAILABLE")
        self.assertGreater(p["fluidDynamics"]["orderBook"]["orderBookImbalance"], 0.0)
        self.assertEqual(p["hawkesProcess"]["status"], "AVAILABLE")
        self.assertIsNotNone(p["hawkesProcess"]["lambdaIntensity"])
        self.assertGreater(p["hawkesProcess"]["branchingRatio"], 0.0)

    def test_causal_zero_lookahead_invariance(self):
        """Appending future bars MUST NOT alter historical feature values at earlier index t."""
        bars = make_synthetic_bars(100)
        feat_short = compute_causal_feature_series(bars[:75])
        feat_full = compute_causal_feature_series(bars)
        idx = 70
        r_short = feat_short["series"][idx]
        r_full = feat_full["series"][idx]
        for key in ("energy", "energyZ", "criticalityScore", "entropy", "clv", "rv"):
            self.assertAlmostEqual(r_short[key], r_full[key], places=6, msg=f"Look-ahead leak in {key}")

    def test_full_stock_analysis_and_indonesian_insights(self):
        bars = make_synthetic_bars(130, compression_at_end=True)
        out = analyze_stock_physics(
            {
                "asset": {"symbol": "BBCA", "name": "Bank Central Asia Tbk", "sector": "Keuangan", "prices": bars}
            }
        )
        self.assertEqual(out["symbol"], "BBCA")
        self.assertGreaterEqual(out["mci"], 0.0)
        self.assertLessEqual(out["mci"], 100.0)
        self.assertGreaterEqual(out["mspi"], 0.0)
        self.assertLessEqual(out["mspi"], 100.0)
        self.assertEqual(len(out["prediction"]["matrix"]), 5)
        self.assertEqual(len(out["strategies"]), 12)
        insights = out["insights"]
        for sec in ("descriptive", "diagnostic", "predictive", "prescriptive", "riskAssessment", "finalConclusion"):
            self.assertIn(sec, insights)
        self.assertIn(
            insights["finalConclusion"]["finalDecision"],
            {"STRONG WATCHLIST", "PRE-SURGE OPPORTUNITY", "CONFIRMED SURGE", "HIGH-CONVICTION SETUP", "WAIT FOR CONFIRMATION", "NO TRADE"},
        )

    def test_scanner_diagnostics_backtest_and_cli_dispatch(self):
        assets = [
            {"symbol": "BBCA", "name": "BCA", "sector": "Keuangan", "prices": make_synthetic_bars(110, True)},
            {"symbol": "TLKM", "name": "Telkom", "sector": "Infrastruktur", "prices": make_synthetic_bars(110, False)},
        ]
        scan = dispatch("physics_scanner", {"assets": assets, "filters": {"horizon": "120m", "targetPct": 2.0}})
        self.assertEqual(scan["universeCount"], 2)
        self.assertEqual(len(scan["rankings"]), 2)

        diag = run_ablation_and_diagnostics({"assets": assets, "horizonBars": 3, "targetPct": 2.0})
        self.assertEqual(len(diag["ablationComparison"]), 6)
        self.assertEqual([a["code"] for a in diag["ablationComparison"]], ["E1", "E2", "E3", "E4", "E5", "E6"])

        bt = run_physics_backtest({"symbol": "BBCA", "assets": assets, "holdingBars": 3, "minMspi": 55.0})
        self.assertIn("equityCurve", bt)
        self.assertGreater(len(bt["equityCurve"]), 10)


if __name__ == "__main__":
    unittest.main()
