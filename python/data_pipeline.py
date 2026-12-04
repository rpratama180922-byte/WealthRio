#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — OHLCV Market Data Pipeline
Handles resampling (1D -> 1W / 1M), data quality validation (duplicates, gaps,
OHLC consistency, extreme spikes), corporate action back-adjustments, and CSV parsing.
"""

import csv
import io
import math
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple


def _parse_date(d: str) -> datetime:
    return datetime.strptime(d[:10], "%Y-%m-%d")


def normalize_and_validate_bars(
    bars: List[Dict[str, Any]],
    symbol: str = "",
) -> Dict[str, Any]:
    """Sort chronologically, deduplicate by date, validate OHLCV integrity, and detect anomalies."""
    seen_dates = set()
    duplicates = 0
    invalid_ohlc = 0
    outliers: List[Dict[str, Any]] = []
    missing_gaps: List[Dict[str, Any]] = []
    cleaned: List[Dict[str, Any]] = []

    sorted_raw = sorted(bars, key=lambda b: str(b.get("date", ""))[:10])
    prev_bar: Optional[Dict[str, Any]] = None

    for row in sorted_raw:
        dt = str(row.get("date", ""))[:10]
        if not dt or len(dt) != 10:
            invalid_ohlc += 1
            continue
        if dt in seen_dates:
            duplicates += 1
            continue

        try:
            close = float(row.get("close", 0.0))
            open_p = float(row.get("open", close) or close)
            high = float(row.get("high", max(open_p, close)) or max(open_p, close))
            low = float(row.get("low", min(open_p, close)) or min(open_p, close))
            volume = float(row.get("volume", 0.0) or 0.0)
            adj_close = float(row.get("adjClose", close) or close)
        except (TypeError, ValueError):
            invalid_ohlc += 1
            continue

        if not all(math.isfinite(x) for x in (close, open_p, high, low, volume, adj_close)):
            invalid_ohlc += 1
            continue

        if close <= 0 or open_p <= 0 or high <= 0 or low <= 0:
            invalid_ohlc += 1
            continue

        # Repair minor high/low inversion cleanly while counting anomaly
        if high < max(open_p, close) or low > min(open_p, close) or high < low:
            invalid_ohlc += 1
            high = max(high, open_p, close)
            low = min(low, open_p, close)

        seen_dates.add(dt)

        if prev_bar is not None:
            gap_days = (_parse_date(dt) - _parse_date(prev_bar["date"])).days
            if gap_days > 5:  # More than long IDX holiday/weekend
                missing_gaps.append({"from": prev_bar["date"], "to": dt, "calendarDays": gap_days})
            ret_pct = ((close / prev_bar["close"]) - 1.0) * 100.0 if prev_bar["close"] > 0 else 0.0
            if abs(ret_pct) > 36.0:
                outliers.append({
                    "date": dt,
                    "prevClose": prev_bar["close"],
                    "close": close,
                    "dailyReturnPct": round(ret_pct, 2),
                })

        bar = {
            "date": dt,
            "open": round(open_p, 4),
            "high": round(high, 4),
            "low": round(low, 4),
            "close": round(close, 4),
            "adjClose": round(adj_close, 4),
            "volume": round(max(0.0, volume), 0),
        }
        cleaned.append(bar)
        prev_bar = bar

    return {
        "symbol": symbol,
        "bars": cleaned,
        "qualityReport": {
            "totalInput": len(bars),
            "acceptedBars": len(cleaned),
            "duplicatesRemoved": duplicates,
            "ohlcIssuesFixedOrRejected": invalid_ohlc,
            "missingGapSegments": missing_gaps[:25],
            "extremeMoveOutliers": outliers[:25],
            "dateRange": {
                "start": cleaned[0]["date"] if cleaned else None,
                "end": cleaned[-1]["date"] if cleaned else None,
            },
        },
    }


def apply_corporate_action_adjustments(
    bars: List[Dict[str, Any]],
    splits: Optional[List[Dict[str, Any]]] = None,
    dividends: Optional[List[Dict[str, Any]]] = None,
    adjust_dividends: bool = False,
) -> List[Dict[str, Any]]:
    """Apply backward-adjusted split factors (and optional dividend total-return adjustment) before ex-date."""
    if not bars or (not splits and not (adjust_dividends and dividends)):
        return bars

    adjusted = [dict(b) for b in bars]
    if splits:
        for sp in splits:
            ex_d = str(sp.get("effectiveDate") or sp.get("exDate") or "")[:10]
            ratio = float(sp.get("ratio", 1.0) or 1.0)
            if not ex_d or ratio <= 0 or abs(ratio - 1.0) < 1e-6:
                continue
            for b in adjusted:
                if b["date"] < ex_d:
                    b["open"] = round(b["open"] / ratio, 4)
                    b["high"] = round(b["high"] / ratio, 4)
                    b["low"] = round(b["low"] / ratio, 4)
                    b["close"] = round(b["close"] / ratio, 4)
                    b["adjClose"] = round(b["adjClose"] / ratio, 4)
                    b["volume"] = round(b["volume"] * ratio, 0)

    if adjust_dividends and dividends:
        for div in sorted(dividends, key=lambda d: str(d.get("exDate", "")), reverse=True):
            ex_d = str(div.get("exDate", ""))[:10]
            dps = float(div.get("dps", 0.0) or 0.0)
            if not ex_d or dps <= 0:
                continue
            # Find bar immediately before ex-date
            prior = [b for b in adjusted if b["date"] < ex_d]
            if not prior:
                continue
            ref_close = prior[-1]["close"]
            if ref_close <= dps:
                continue
            factor = (ref_close - dps) / ref_close
            for b in adjusted:
                if b["date"] < ex_d:
                    b["adjClose"] = round(b["adjClose"] * factor, 4)

    return adjusted


def resample_ohlcv(bars: List[Dict[str, Any]], timeframe: str = "1D") -> List[Dict[str, Any]]:
    """Resample 1D OHLCV bars to 1W (ISO week) or 1M (calendar month)."""
    tf = str(timeframe or "1D").upper().strip()
    if tf in ("1D", "D", "DAILY") or not bars:
        return bars

    buckets: Dict[Tuple[int, int], List[Dict[str, Any]]] = defaultdict(list)
    for b in bars:
        dt = _parse_date(b["date"])
        if tf in ("1W", "W", "WEEKLY"):
            iso = dt.isocalendar()
            key = (iso[0], iso[1])
        elif tf in ("1M", "M", "MONTHLY"):
            key = (dt.year, dt.month)
        else:
            key = (dt.year, dt.timetuple().tm_yday)
        buckets[key].append(b)

    out: List[Dict[str, Any]] = []
    for key in sorted(buckets.keys()):
        grp = buckets[key]
        out.append({
            "date": grp[-1]["date"],
            "open": grp[0]["open"],
            "high": max(x["high"] for x in grp),
            "low": min(x["low"] for x in grp),
            "close": grp[-1]["close"],
            "adjClose": grp[-1].get("adjClose", grp[-1]["close"]),
            "volume": sum(x.get("volume", 0.0) for x in grp),
        })
    return out


def parse_ohlcv_csv(csv_text: str, symbol: str = "") -> Dict[str, Any]:
    """Parse standard OHLCV CSV text safely and run data quality validation."""
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        raise ValueError("CSV tidak memiliki header kolom.")

    norm_fields = {f.strip().lower(): f for f in reader.fieldnames}
    date_col = norm_fields.get("date") or norm_fields.get("timestamp") or norm_fields.get("bar_date")
    close_col = norm_fields.get("close") or norm_fields.get("adj_close") or norm_fields.get("adj close")
    if not date_col or not close_col:
        raise ValueError("CSV minimal wajib memiliki kolom 'date' dan 'close'.")

    open_col = norm_fields.get("open")
    high_col = norm_fields.get("high")
    low_col = norm_fields.get("low")
    vol_col = norm_fields.get("volume")

    parsed: List[Dict[str, Any]] = []
    for row in reader:
        try:
            c = float(row[close_col])
            o = float(row[open_col]) if (open_col and row.get(open_col)) else c
            h = float(row[high_col]) if (high_col and row.get(high_col)) else max(o, c)
            l = float(row[low_col]) if (low_col and row.get(low_col)) else min(o, c)
            v = float(row[vol_col]) if (vol_col and row.get(vol_col)) else 0.0
            parsed.append({
                "date": str(row[date_col]).strip()[:10],
                "open": o,
                "high": h,
                "low": l,
                "close": c,
                "volume": v,
            })
        except (TypeError, ValueError):
            continue

    return normalize_and_validate_bars(parsed, symbol=symbol)
