#!/usr/bin/env python3
"""
WealthRio — Smart Money, Bandarmology Proxy, Catalyst News & Signal Fusion Engine
Pure Python stdlib implementation compatible with both Server Python (3.11+) and Chrome Pyodide WebAssembly (3.12+).

Strict Financial & Quantitative Integrity Rules:
1. Never fabricate Broker Codes, L2 Order Book depth, or tick-level OFI/OBI. Return explicit "DATA NOT AVAILABLE" when unavailable.
2. All OHLCV-based accumulation/distribution inference MUST be explicitly labeled "PROXY" / "POTENTIAL".
3. Never use future bars in rolling calculations or calibration evaluation (strict anti-lookahead).
4. Sanitize all external news text against prompt-injection before passing to downstream models or reports.
"""

from __future__ import annotations

import math
import re
import statistics
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from indicators import (
    adl_series,
    adx_series,
    atr_series,
    clv_series,
    cmf_series,
    ema_series,
    eom_series,
    historical_vol_series,
    mfi_series,
    obv_ma_series,
    obv_series,
    rsi_series,
    rvol_series,
    sma_series,
    volume_zscore_series,
    vsa_ratio_series,
    vwap_dist_series,
    vwap_series,
)
from quant_intelligence import classify_market_regimes


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _safe_mean(arr: List[float], default: float = 0.0) -> float:
    return statistics.mean(arr) if arr else default


def _safe_stdev(arr: List[float], default: float = 0.0) -> float:
    return statistics.stdev(arr) if len(arr) >= 2 else default


def _sigmoid(x: float) -> float:
    if x >= 35:
        return 1.0
    if x <= -35:
        return 0.0
    return 1.0 / (1.0 + math.exp(-x))


# ============================================================================
# 1. PROMPT INJECTION SANITIZER & UNTRUSTED NEWS FILTER
# ============================================================================

INJECTION_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?(previous|prior|above)\s+instructions",
    r"(?i)disregard\s+(all\s+)?(previous|system|developer)\s+instructions",
    r"(?i)you\s+are\s+now\s+(a|an|in)\s+",
    r"(?i)system\s*:\s*",
    r"(?i)assistant\s*:\s*",
    r"(?i)<\s*\|?(im_start|im_end|system|endoftext)\|?\s*>",
    r"(?i)reveal\s+(your\s+)?(system\s+prompt|api\s*key|secrets)",
    r"(?i)override\s+(safety|guardrails|policy)",
]


def sanitize_untrusted_text(raw: Any, max_len: int = 500) -> Tuple[str, bool]:
    """Sanitize untrusted news headlines/snippets and flag prompt-injection attempts."""
    text = str(raw or "").strip()
    if not text:
        return "", False
    flagged = False
    cleaned = text
    for pat in INJECTION_PATTERNS:
        if re.search(pat, cleaned):
            flagged = True
            cleaned = re.sub(pat, "[REMOVED_DIRECTIVE]", cleaned)
    # Remove ASCII control chars
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_len], flagged


# ============================================================================
# 2. DATA QUALITY & AVAILABILITY AUDIT LAYER
# ============================================================================

def audit_ohlcv_quality(
    bars: List[Dict[str, Any]],
    symbol: str = "",
    reference_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Audit OHLCV bars for missing fields, duplicates, extreme outliers, zero volume, and staleness."""
    if not bars:
        return {
            "status": "DATA NOT AVAILABLE",
            "score": 0.0,
            "barCount": 0,
            "latestDate": None,
            "daysOld": None,
            "isStale": True,
            "missingValuesCount": 0,
            "duplicateDatesCount": 0,
            "zeroVolumeBars": 0,
            "extremeReturnOutliers": 0,
            "invalidOhlcBars": 0,
            "warnings": ["Data OHLCV historis tidak tersedia untuk emiten ini."],
        }

    seen_dates = set()
    dup_count = 0
    missing_count = 0
    zero_vol_count = 0
    invalid_ohlc = 0
    outlier_count = 0
    valid_closes: List[float] = []
    dates: List[str] = []

    for b in bars:
        dt = str(b.get("date", ""))[:10]
        if not dt:
            missing_count += 1
        elif dt in seen_dates:
            dup_count += 1
        else:
            seen_dates.add(dt)
            dates.append(dt)

        try:
            o = float(b.get("open", b.get("close", 0)))
            h = float(b.get("high", b.get("close", 0)))
            l = float(b.get("low", b.get("close", 0)))
            c = float(b.get("close", 0))
            v = float(b.get("volume", 0) or 0)
        except (TypeError, ValueError):
            missing_count += 1
            continue

        if c <= 0 or o <= 0 or h <= 0 or l <= 0:
            invalid_ohlc += 1
        elif h < l:
            invalid_ohlc += 1
        if v <= 0:
            zero_vol_count += 1

        if valid_closes and c > 0 and valid_closes[-1] > 0:
            ret = abs((c / valid_closes[-1]) - 1.0)
            # IDX ARA/ARB max 35% daily; anything > 40% signals corporate action / outlier
            if ret > 0.40:
                outlier_count += 1
        if c > 0:
            valid_closes.append(c)

    latest_dt = max(dates) if dates else None
    ref_dt = reference_date[:10] if reference_date else latest_dt
    days_old: Optional[int] = None
    if latest_dt and ref_dt:
        try:
            d1 = datetime.strptime(latest_dt, "%Y-%m-%d")
            d2 = datetime.strptime(ref_dt, "%Y-%m-%d")
            days_old = max(0, (d2 - d1).days)
        except ValueError:
            days_old = None

    is_stale = days_old is not None and days_old > 7
    n = max(1, len(bars))
    zero_vol_ratio = zero_vol_count / n

    score = 100.0
    score -= min(25.0, missing_count * 5.0)
    score -= min(15.0, dup_count * 5.0)
    score -= min(20.0, invalid_ohlc * 4.0)
    score -= min(20.0, zero_vol_ratio * 35.0)
    score -= min(10.0, outlier_count * 3.0)
    if is_stale:
        score -= 18.0
    if n < 30:
        score -= 20.0
    score = round(_clamp(score, 0.0, 100.0), 1)

    warnings: List[str] = []
    if n < 30:
        warnings.append(f"Riwayat harga {symbol} masih pendek ({n} bar < 30 bar minimum untuk indikator 20D/50D).")
    if is_stale:
        warnings.append(f"Data harga terakhir ({latest_dt}) tertinggal {days_old} hari dari tanggal referensi ({ref_dt}).")
    if dup_count > 0:
        warnings.append(f"Ditemukan {dup_count} tanggal duplikat.")
    if zero_vol_ratio > 0.20:
        warnings.append(f"{zero_vol_count} dari {n} hari memiliki volume 0 (indikasi saham tidak aktif/illiquid).")
    if outlier_count > 0:
        warnings.append(f"Terdapat {outlier_count} lonjakan return harian > 40% (periksa corporate action / stock split).")

    status = "STALE" if is_stale else ("PARTIAL" if n < 30 or score < 75.0 else "AVAILABLE")
    return {
        "status": status,
        "score": score,
        "barCount": len(bars),
        "latestDate": latest_dt,
        "daysOld": days_old,
        "isStale": is_stale,
        "missingValuesCount": missing_count,
        "duplicateDatesCount": dup_count,
        "zeroVolumeBars": zero_vol_count,
        "extremeReturnOutliers": outlier_count,
        "invalidOhlcBars": invalid_ohlc,
        "warnings": warnings,
    }


def evaluate_data_availability(
    ohlcv_audit: Dict[str, Any],
    broker_flow_rows: Optional[List[Dict[str, Any]]],
    order_flow_rows: Optional[List[Dict[str, Any]]],
    news_items: Optional[List[Dict[str, Any]]],
    benchmark_bars: Optional[List[Dict[str, Any]]],
) -> Dict[str, Any]:
    has_broker = bool(broker_flow_rows and len(broker_flow_rows) > 0)
    has_l2 = bool(order_flow_rows and len(order_flow_rows) > 0)
    has_news = bool(news_items and len(news_items) > 0)
    has_bench = bool(benchmark_bars and len(benchmark_bars) >= 20)

    return {
        "ohlcv": {
            "status": ohlcv_audit.get("status", "DATA NOT AVAILABLE"),
            "isAvailable": ohlcv_audit.get("barCount", 0) > 0,
            "isProxy": False,
            "note": f"{ohlcv_audit.get('barCount', 0)} bar historis; update terakhir {ohlcv_audit.get('latestDate') or '—'}.",
        },
        "brokerFlow": {
            "status": "AVAILABLE" if has_broker else "DATA NOT AVAILABLE",
            "isAvailable": has_broker,
            "isProxy": False,
            "note": (
                f"{len(broker_flow_rows or [])} baris broker summary diimpor pengguna."
                if has_broker
                else "Feed transaksi broker KSEI/IDX (kode broker Buy/Sell riil) tidak tersedia di API publik ini. Impor CSV/JSON Broker Summary atau gunakan modul Bandarmology Proxy (OHLCV) secara terpisah."
            ),
        },
        "orderBookL2": {
            "status": "AVAILABLE" if has_l2 else "DATA NOT AVAILABLE",
            "isAvailable": has_l2,
            "isProxy": False,
            "note": (
                f"{len(order_flow_rows or [])} snapshot Level-2 Order Book diimpor pengguna."
                if has_l2
                else "Feed tick-by-tick & Level-2 Bid/Ask Order Book (OFI/OBI riil) tidak tersedia. Tidak pernah dibuat angka simulasi/palsu."
            ),
        },
        "accumulationProxy": {
            "status": "PROXY" if ohlcv_audit.get("barCount", 0) >= 20 else "DATA NOT AVAILABLE",
            "isAvailable": ohlcv_audit.get("barCount", 0) >= 20,
            "isProxy": True,
            "label": "OHLCV PROXY / POTENTIAL",
            "note": "Dihitung dari OHLCV (OBV, ADL, CMF, MFI, EOM, CLV, VSA, Compression). Indikasi tidak langsung — BUKAN identitas broker sebenarnya.",
        },
        "newsIntelligence": {
            "status": "AVAILABLE" if has_news else "LIMITED",
            "isAvailable": has_news,
            "isProxy": False,
            "note": (
                f"{len(news_items or [])} berita/katalis relevan terklasifikasi."
                if has_news
                else "Belum ada berita spesifik emiten pada jendela terbaru; skor katalis bernilai netral/menunggu input berita."
            ),
        },
        "benchmark": {
            "status": "AVAILABLE" if has_bench else "DATA NOT AVAILABLE",
            "isAvailable": has_bench,
            "isProxy": False,
            "note": f"Benchmark IHSG (^JKSE) {len(benchmark_bars or [])} bar.",
        },
    }


# ============================================================================
# 3. VOLUME ANOMALY ENGINE
# ============================================================================

def compute_volume_analytics(bars: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not bars or len(bars) < 5:
        return {
            "status": "DATA NOT AVAILABLE",
            "rvol5": None,
            "rvol10": None,
            "rvol20": None,
            "rvol50": None,
            "volumeZScore20": None,
            "volumeZScore50": None,
            "volumeRoc5Pct": None,
            "volumeRoc20Pct": None,
            "vma5": None,
            "vma10": None,
            "vma20": None,
            "vma50": None,
            "latestVolume": None,
            "valueTradedIdr": None,
            "avgValueTraded20Idr": None,
            "vwap20": None,
            "priceVsVwapPct": None,
            "vwapSignal": "DATA NOT AVAILABLE",
            "clv": None,
            "clvMa5": None,
            "volumeClimax": False,
            "climaxType": None,
            "anomalyClass": "DATA NOT AVAILABLE",
            "recentSeries": [],
        }

    dates = [str(b["date"])[:10] for b in bars]
    opens = [float(b.get("open", b["close"])) for b in bars]
    highs = [float(b.get("high", b["close"])) for b in bars]
    lows = [float(b.get("low", b["close"])) for b in bars]
    closes = [float(b["close"]) for b in bars]
    volumes = [max(0.0, float(b.get("volume", 0.0) or 0.0)) for b in bars]

    vma5 = sma_series(volumes, 5)
    vma10 = sma_series(volumes, 10)
    vma20 = sma_series(volumes, 20)
    vma50 = sma_series(volumes, 50)
    rv5 = rvol_series(volumes, 5)
    rv10 = rvol_series(volumes, 10)
    rv20 = rvol_series(volumes, 20)
    rv50 = rvol_series(volumes, 50)
    vz20 = volume_zscore_series(volumes, 20)
    vz50 = volume_zscore_series(volumes, 50)
    vwap20 = vwap_series(highs, lows, closes, volumes, 20)
    vwap_dist = vwap_dist_series(highs, lows, closes, volumes, 20)
    clv_d = clv_series(highs, lows, closes, 5)
    atrs = atr_series(highs, lows, closes, 14)

    i = len(bars) - 1
    v_now = volumes[i]
    c_now = closes[i]
    val_traded = c_now * v_now
    val20_arr = [closes[j] * volumes[j] for j in range(max(0, i - 19), i + 1)]
    avg_val20 = _safe_mean(val20_arr, 0.0)

    v_roc5 = (((v_now / volumes[i - 5]) - 1.0) * 100.0) if (i >= 5 and volumes[i - 5] > 0) else None
    v_roc20 = (((v_now / volumes[i - 20]) - 1.0) * 100.0) if (i >= 20 and volumes[i - 20] > 0) else None

    r20 = rv20[i]
    z20 = vz20[i]
    clv_now = clv_d["value"][i]
    clv_ma5_now = clv_d["ma"][i]
    vwap_now = vwap20[i]
    vdist_now = vwap_dist[i]

    # VWAP Reclaim / Rejection
    vwap_signal = "NEUTRAL"
    if i >= 1 and vwap20[i] is not None and vwap20[i - 1] is not None:
        if closes[i - 1] <= vwap20[i - 1] and closes[i] > vwap20[i]:
            vwap_signal = "VWAP_RECLAIM"
        elif closes[i - 1] >= vwap20[i - 1] and closes[i] < vwap20[i]:
            vwap_signal = "VWAP_REJECTION"
        elif closes[i] > vwap20[i]:
            vwap_signal = "ABOVE_VWAP"
        else:
            vwap_signal = "BELOW_VWAP"

    # Volume Climax detection
    atr_now = atrs[i] or max(1e-6, highs[i] - lows[i])
    bar_range = highs[i] - lows[i]
    is_climax = bool(r20 is not None and r20 >= 2.2 and (z20 is not None and z20 >= 2.0))
    climax_type = None
    if is_climax:
        if clv_now is not None and clv_now >= 0.35 and closes[i] >= opens[i]:
            climax_type = "BUYING_CLIMAX_BREAKOUT" if bar_range >= atr_now * 1.1 else "ABSORPTION_SPIKE"
        elif clv_now is not None and clv_now <= -0.35 and closes[i] < opens[i]:
            climax_type = "SELLING_CLIMAX_OR_DISTRIBUTION"
        else:
            climax_type = "HIGH_CHURN_CLIMAX"

    # Classification: Normal / Elevated / Unusual / Extreme
    anomaly_class = "Normal"
    r_ref = r20 if r20 is not None else 1.0
    z_ref = z20 if z20 is not None else 0.0
    if r_ref >= 2.5 or z_ref >= 2.5:
        anomaly_class = "Extreme"
    elif r_ref >= 1.7 or z_ref >= 1.5:
        anomaly_class = "Unusual"
    elif r_ref >= 1.25 or z_ref >= 0.75:
        anomaly_class = "Elevated"

    # Recent 45 bars for UI volume & flow chart
    start_idx = max(0, len(bars) - 45)
    recent_series = []
    for k in range(start_idx, len(bars)):
        recent_series.append({
            "date": dates[k],
            "close": round(closes[k], 2),
            "volume": round(volumes[k], 0),
            "valueTradedIdr": round(closes[k] * volumes[k], 0),
            "rvol20": round(rv20[k], 3) if rv20[k] is not None else None,
            "volumeZScore20": round(vz20[k], 3) if vz20[k] is not None else None,
            "vwap20": round(vwap20[k], 2) if vwap20[k] is not None else None,
            "clv": round(clv_d["value"][k], 3) if clv_d["value"][k] is not None else None,
        })

    return {
        "status": "AVAILABLE",
        "rvol5": round(rv5[i], 3) if rv5[i] is not None else None,
        "rvol10": round(rv10[i], 3) if rv10[i] is not None else None,
        "rvol20": round(r20, 3) if r20 is not None else None,
        "rvol50": round(rv50[i], 3) if rv50[i] is not None else None,
        "volumeZScore20": round(z20, 3) if z20 is not None else None,
        "volumeZScore50": round(vz50[i], 3) if vz50[i] is not None else None,
        "volumeRoc5Pct": round(v_roc5, 2) if v_roc5 is not None else None,
        "volumeRoc20Pct": round(v_roc20, 2) if v_roc20 is not None else None,
        "vma5": round(vma5[i], 0) if vma5[i] is not None else None,
        "vma10": round(vma10[i], 0) if vma10[i] is not None else None,
        "vma20": round(vma20[i], 0) if vma20[i] is not None else None,
        "vma50": round(vma50[i], 0) if vma50[i] is not None else None,
        "latestVolume": round(v_now, 0),
        "valueTradedIdr": round(val_traded, 0),
        "avgValueTraded20Idr": round(avg_val20, 0),
        "vwap20": round(vwap_now, 2) if vwap_now is not None else None,
        "priceVsVwapPct": round(vdist_now, 2) if vdist_now is not None else None,
        "vwapSignal": vwap_signal,
        "clv": round(clv_now, 3) if clv_now is not None else None,
        "clvMa5": round(clv_ma5_now, 3) if clv_ma5_now is not None else None,
        "volumeClimax": is_climax,
        "climaxType": climax_type,
        "anomalyClass": anomaly_class,
        "recentSeries": recent_series,
    }


# ============================================================================
# 4. BANDARMOLOGY PROXY & PRICE-VOLUME DIVERGENCE ENGINE
# ============================================================================

def compute_bandarmology_proxy(bars: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Computes OHLCV-based accumulation/distribution proxies (OBV, ADL, CMF, MFI, EOM, VSA, Compression, Divergence).
    Strictly labeled PROXY / POTENTIAL — never claims actual broker identity.
    """
    if not bars or len(bars) < 20:
        return {
            "status": "DATA NOT AVAILABLE",
            "isProxy": True,
            "methodologyTag": "PROXY / POTENTIAL (OHLCV-Based)",
            "proxyScore": 0.0,
            "classification": "DATA NOT AVAILABLE",
            "divergencePattern": "INSUFFICIENT_DATA",
            "divergenceLabel": "Data kurang dari 20 bar",
            "compressionDetected": False,
            "absorptionDetected": False,
            "metrics": {},
            "evidence": [],
            "limitations": [
                "Semua metrik di bagian ini adalah proxy berbasis OHLCV (bukan data transaksi kode broker KSEI/BEI).",
                "Volume tinggi dengan harga datar dapat berasal dari crossing, rebalancing indeks, atau rotasi antar-institusi.",
            ],
        }

    dates = [str(b["date"])[:10] for b in bars]
    opens = [float(b.get("open", b["close"])) for b in bars]
    highs = [float(b.get("high", b["close"])) for b in bars]
    lows = [float(b.get("low", b["close"])) for b in bars]
    closes = [float(b["close"]) for b in bars]
    volumes = [max(0.0, float(b.get("volume", 0.0) or 0.0)) for b in bars]

    obv_d = obv_ma_series(closes, volumes, 20)
    adl_d = adl_series(highs, lows, closes, volumes, 20)
    cmf_arr = cmf_series(highs, lows, closes, volumes, 20)
    mfi_arr = mfi_series(highs, lows, closes, volumes, 14)
    eom_arr = eom_series(highs, lows, volumes, 14)
    vsa_arr = vsa_ratio_series(opens, highs, lows, closes, volumes, 14)
    clv_d = clv_series(highs, lows, closes, 5)
    atrs = atr_series(highs, lows, closes, 20)
    rv20 = rvol_series(volumes, 20)

    i = len(bars) - 1
    obv_now = obv_d["obv"][i] or 0.0
    obv_ma_now = obv_d["ma"][i] or obv_now
    obv_slope = obv_d["slope"][i] or 0.0
    adl_now = adl_d["value"][i] or 0.0
    adl_ma_now = adl_d["ma"][i] or adl_now
    cmf_now = cmf_arr[i] if cmf_arr[i] is not None else 0.0
    mfi_now = mfi_arr[i] if mfi_arr[i] is not None else 50.0
    eom_now = eom_arr[i] if eom_arr[i] is not None else 0.0
    vsa_now = vsa_arr[i] if vsa_arr[i] is not None else 1.0
    clv_now = clv_d["value"][i] or 0.0
    clv_ma5 = clv_d["ma"][i] or 0.0

    # 10-day Price Return & Volume Trend for 6 Price-Volume Divergence Patterns
    look = min(10, i)
    price_chg_10d = ((closes[i] / closes[i - look]) - 1.0) * 100.0 if closes[i - look] > 0 else 0.0
    vol_recent_5 = _safe_mean(volumes[max(0, i - 4) : i + 1], 0.0)
    vol_prev_15 = _safe_mean(volumes[max(0, i - 19) : max(1, i - 4)], 1.0)
    vol_trend_ratio = (vol_recent_5 / vol_prev_15) if vol_prev_15 > 0 else 1.0

    # Classify all 6 Price-Volume Divergence patterns
    if price_chg_10d >= 2.2:
        if vol_trend_ratio >= 1.10:
            div_pattern = "RISING_PRICE_RISING_VOLUME"
            div_label = "Rising Price + Rising Volume (Confirmed Uptrend Proxy)"
        else:
            div_pattern = "RISING_PRICE_FALLING_VOLUME"
            div_label = "Rising Price + Falling Volume (Weakening Rally Divergence)"
    elif price_chg_10d <= -2.2:
        if vol_trend_ratio >= 1.15:
            div_pattern = "FALLING_PRICE_RISING_VOLUME"
            div_label = "Falling Price + Rising Volume (Distribution / Panic Pressure Proxy)"
        else:
            div_pattern = "FALLING_PRICE_FALLING_VOLUME"
            div_label = "Falling Price + Falling Volume (Selling Exhaustion / Quiet Pullback Proxy)"
    else:
        if vol_trend_ratio >= 1.12:
            div_pattern = "FLAT_PRICE_RISING_VOLUME"
            div_label = "Flat Price + Rising Volume (Potential Absorption / Compression Proxy)"
        else:
            div_pattern = "FLAT_PRICE_FALLING_VOLUME"
            div_label = "Flat Price + Falling Volume (Dormant / Low Institutional Interest)"

    # Compression / Absorption Detection
    atr_now = atrs[i] or max(1e-6, closes[i] * 0.02)
    recent_ranges = [highs[k] - lows[k] for k in range(max(0, i - 4), i + 1)]
    avg_range_5 = _safe_mean(recent_ranges, atr_now)
    compression_detected = avg_range_5 <= atr_now * 0.80 and abs(price_chg_10d) <= 4.0
    absorption_detected = (
        (compression_detected or div_pattern == "FLAT_PRICE_RISING_VOLUME")
        and (rv20[i] or 1.0) >= 1.05
        and clv_ma5 >= 0.08
    )

    # OBV vs Price Divergence check (15 bars)
    obv_div_bullish = False
    obv_div_bearish = False
    if i >= 15:
        p_15 = ((closes[i] / closes[i - 15]) - 1.0) * 100.0 if closes[i - 15] > 0 else 0.0
        obv_15_up = (obv_d["obv"][i] or 0.0) > (obv_d["obv"][i - 15] or 0.0)
        if p_15 <= -1.5 and obv_15_up and cmf_now > 0.0:
            obv_div_bullish = True
        elif p_15 >= 2.0 and not obv_15_up and cmf_now < 0.0:
            obv_div_bearish = True

    # Composite Proxy Accumulation Score (-100 to +100)
    score = 0.0
    score += _clamp(cmf_now * 180.0, -35.0, 35.0)
    score += 18.0 if obv_now > obv_ma_now else -14.0
    score += 14.0 if adl_now > adl_ma_now else -12.0
    score += _clamp((mfi_now - 50.0) * 0.45, -18.0, 18.0)
    score += _clamp(clv_ma5 * 22.0, -15.0, 15.0)
    if absorption_detected:
        score += 14.0
    if obv_div_bullish:
        score += 15.0
    if obv_div_bearish:
        score -= 16.0
    if div_pattern == "FALLING_PRICE_RISING_VOLUME":
        score -= 18.0
    elif div_pattern == "RISING_PRICE_RISING_VOLUME" and cmf_now > 0:
        score += 12.0

    score = round(_clamp(score, -100.0, 100.0), 1)
    if score >= 45.0:
        classification = "Strong Potential Accumulation (Proxy)"
    elif score >= 18.0:
        classification = "Moderate Potential Accumulation (Proxy)"
    elif score <= -45.0:
        classification = "Strong Potential Distribution (Proxy)"
    elif score <= -18.0:
        classification = "Moderate Potential Distribution (Proxy)"
    else:
        classification = "Neutral / Balanced Flow (Proxy)"

    evidence = [
        f"CMF(20) = {cmf_now:+.3f} ({'aliran uang masuk neto proxy' if cmf_now > 0.03 else 'aliran uang keluar neto proxy' if cmf_now < -0.03 else 'netral'}).",
        f"OBV {'di atas' if obv_now >= obv_ma_now else 'di bawah'} OBV_MA(20) (slope 5-bar {obv_slope:+.2f}%).",
        f"ADL {'di atas' if adl_now >= adl_ma_now else 'di bawah'} ADL_MA(20) dengan MFI(14) = {mfi_now:.1f} dan CLV(5D) = {clv_ma5:+.2f}.",
        f"Pola Harga-Volume 10D: {div_label}.",
    ]
    if absorption_detected:
        evidence.append("Deteksi Kompresi + Absorpsi (Proxy): rentang harga menyempit dengan penutupan di area atas (CLV > 0) disertai volume terjaga.")
    if obv_div_bullish:
        evidence.append("Bullish Divergence (Proxy): harga terkoreksi 15 hari tetapi OBV meningkat dengan CMF positif.")
    if obv_div_bearish:
        evidence.append("Bearish Divergence (Proxy): harga naik tetapi OBV melemah dengan CMF negatif (waspadai potensi distribusi senyap).")

    # Build short proxy series for charts
    start_idx = max(0, len(bars) - 45)
    proxy_series = []
    for k in range(start_idx, len(bars)):
        proxy_series.append({
            "date": dates[k],
            "obv": round(obv_d["obv"][k] or 0.0, 0),
            "obvMa20": round(obv_d["ma"][k], 0) if obv_d["ma"][k] is not None else None,
            "cmf20": round(cmf_arr[k], 4) if cmf_arr[k] is not None else None,
            "mfi14": round(mfi_arr[k], 2) if mfi_arr[k] is not None else None,
        })

    return {
        "status": "PROXY",
        "isProxy": True,
        "methodologyTag": "PROXY / POTENTIAL (OHLCV-Based)",
        "proxyScore": score,
        "classification": classification,
        "divergencePattern": div_pattern,
        "divergenceLabel": div_label,
        "obvBullishDivergence": obv_div_bullish,
        "obvBearishDivergence": obv_div_bearish,
        "compressionDetected": compression_detected,
        "absorptionDetected": absorption_detected,
        "metrics": {
            "cmf20": round(cmf_now, 4),
            "mfi14": round(mfi_now, 2),
            "eom14": round(eom_now, 4),
            "vsaRatio": round(vsa_now, 3),
            "obvSlopePct": round(obv_slope, 2),
            "obvAboveMa": obv_now >= obv_ma_now,
            "adlAboveMa": adl_now >= adl_ma_now,
            "clv": round(clv_now, 3),
            "clvMa5": round(clv_ma5, 3),
            "priceChange10dPct": round(price_chg_10d, 2),
            "volumeTrendRatio": round(vol_trend_ratio, 3),
        },
        "series": proxy_series,
        "evidence": evidence,
        "limitations": [
            "Indikasi 'POTENTIAL ACCUMULATION/DISTRIBUTION (PROXY)' dihitung murni dari OHLCV, bukan identitas kode broker KSEI.",
            "Sinyal proxy dapat dipengaruhi oleh crossing negosiasi, dividen ex-date, atau rebalancing indeks pasif.",
        ],
    }


# ============================================================================
# 5. REAL BROKER FLOW & ORDER BOOK L2 ENGINE (HONEST WHEN DATA ABSENT)
# ============================================================================

def compute_broker_flow_analytics(
    broker_rows: Optional[List[Dict[str, Any]]],
) -> Dict[str, Any]:
    """
    Computes genuine Broker Summary analytics ONLY when real broker flow records are supplied.
    Returns DATA NOT AVAILABLE with null metrics when absent (never fabricates broker codes or flows).
    """
    if not broker_rows:
        return {
            "status": "DATA NOT AVAILABLE",
            "isAvailable": False,
            "classification": "DATA NOT AVAILABLE",
            "score": None,
            "topNetBuy": None,
            "top3NetFlowIdr": None,
            "top5NetFlowIdr": None,
            "top10NetFlowIdr": None,
            "totalGrossValueIdr": None,
            "buySellRatio": None,
            "brokerPersistenceDays": None,
            "brokerConcentrationPct": None,
            "avgBuyCostProxy": None,
            "avgSellCostProxy": None,
            "brokerRotation": None,
            "topBuyers": [],
            "topSellers": [],
            "explanation": (
                "Data Broker Summary riil (kode broker KSEI/BEI Buy & Sell per tanggal) belum tersedia atau belum diimpor. "
                "WealthRio tidak mengarang angka broker flow; impor CSV/JSON broker flow jika Anda memiliki feed berlisensi."
            ),
        }

    # Aggregate across supplied dates by brokerCode
    by_broker: Dict[str, Dict[str, float]] = {}
    by_date_broker: Dict[str, Dict[str, float]] = {}
    total_buy_val = 0.0
    total_sell_val = 0.0
    total_buy_vol = 0.0
    total_sell_vol = 0.0

    for row in broker_rows:
        code = str(row.get("brokerCode") or "").upper().strip()
        if not code:
            continue
        dt = str(row.get("date") or "")[:10]
        b_val = float(row.get("buyValue", 0.0) or 0.0)
        s_val = float(row.get("sellValue", 0.0) or 0.0)
        b_vol = float(row.get("buyVolume", row.get("buyLot", 0.0)) or 0.0)
        s_vol = float(row.get("sellVolume", row.get("sellLot", 0.0)) or 0.0)

        # If lots provided without share multiplication and price provided, respect raw volume unit consistently
        agg = by_broker.setdefault(code, {"buyVal": 0.0, "sellVal": 0.0, "buyVol": 0.0, "sellVol": 0.0})
        agg["buyVal"] += b_val
        agg["sellVal"] += s_val
        agg["buyVol"] += b_vol
        agg["sellVol"] += s_vol

        total_buy_val += b_val
        total_sell_val += s_val
        total_buy_vol += b_vol
        total_sell_vol += s_vol

        if dt:
            dm = by_date_broker.setdefault(dt, {})
            dm[code] = dm.get(code, 0.0) + (b_val - s_val)

    if not by_broker:
        return compute_broker_flow_analytics([])

    brokers_list = []
    for code, v in by_broker.items():
        net_val = v["buyVal"] - v["sellVal"]
        net_vol = v["buyVol"] - v["sellVol"]
        avg_buy_px = (v["buyVal"] / v["buyVol"]) if v["buyVol"] > 0 else None
        avg_sell_px = (v["sellVal"] / v["sellVol"]) if v["sellVol"] > 0 else None
        brokers_list.append({
            "brokerCode": code,
            "buyValueIdr": round(v["buyVal"], 0),
            "sellValueIdr": round(v["sellVal"], 0),
            "netValueIdr": round(net_val, 0),
            "netVolume": round(net_vol, 0),
            "avgBuyPrice": round(avg_buy_px, 2) if avg_buy_px is not None else None,
            "avgSellPrice": round(avg_sell_px, 2) if avg_sell_px is not None else None,
        })

    buyers = sorted([b for b in brokers_list if b["netValueIdr"] > 0], key=lambda x: x["netValueIdr"], reverse=True)
    sellers = sorted([b for b in brokers_list if b["netValueIdr"] < 0], key=lambda x: x["netValueIdr"])

    top1_net = buyers[0]["netValueIdr"] if buyers else 0.0
    top3_buy = sum(b["netValueIdr"] for b in buyers[:3])
    top5_buy = sum(b["netValueIdr"] for b in buyers[:5])
    top10_buy = sum(b["netValueIdr"] for b in buyers[:10])
    top3_sell = sum(b["netValueIdr"] for b in sellers[:3])  # negative
    top5_sell = sum(b["netValueIdr"] for b in sellers[:5])
    top10_sell = sum(b["netValueIdr"] for b in sellers[:10])

    top3_net = top3_buy + top3_sell
    top5_net = top5_buy + top5_sell
    top10_net = top10_buy + top10_sell

    gross_turnover = max(1.0, (total_buy_val + total_sell_val) * 0.5)
    buy_sell_ratio = (total_buy_val / total_sell_val) if total_sell_val > 0 else (2.0 if total_buy_val > 0 else 1.0)
    conc_pct = _clamp(((abs(top3_buy) + abs(top3_sell)) / (total_buy_val + total_sell_val + 1.0)) * 100.0, 0.0, 100.0)

    # Broker Persistence: consecutive days Top-1 current buyer stayed net-buy
    sorted_dates = sorted(by_date_broker.keys())
    persistence_days = 0
    if buyers and sorted_dates:
        lead_code = buyers[0]["brokerCode"]
        for dt in reversed(sorted_dates):
            if by_date_broker[dt].get(lead_code, 0.0) > 0:
                persistence_days += 1
            else:
                break

    # Broker rotation: check if early buyers flipped to net sellers in latest day
    rotation_note = "Stabil (tidak terdeteksi rotasi distribusi tajam)"
    if len(sorted_dates) >= 2 and buyers:
        last_dt = sorted_dates[-1]
        early_codes = [b["brokerCode"] for b in buyers[:3]]
        flipped = [c for c in early_codes if by_date_broker[last_dt].get(c, 0.0) < 0]
        if flipped:
            rotation_note = f"Rotasi terdeteksi: {', '.join(flipped)} berbalik net sell pada hari terakhir ({last_dt})."

    avg_buy_cost = (total_buy_val / total_buy_vol) if total_buy_vol > 0 else None
    avg_sell_cost = (total_sell_val / total_sell_vol) if total_sell_vol > 0 else None

    net_ratio_pct = (top3_net / gross_turnover) * 100.0
    score = round(_clamp(net_ratio_pct * 1.8 + (persistence_days * 6.0 if top3_net > 0 else -persistence_days * 4.0), -100.0, 100.0), 1)
    if score >= 45.0:
        classification = "Strong Accumulation"
    elif score >= 15.0:
        classification = "Moderate Accumulation"
    elif score <= -45.0:
        classification = "Strong Distribution"
    elif score <= -15.0:
        classification = "Moderate Distribution"
    else:
        classification = "Neutral"

    return {
        "status": "AVAILABLE",
        "isAvailable": True,
        "classification": classification,
        "score": score,
        "daysCount": len(sorted_dates),
        "topNetBuy": round(top1_net, 0),
        "top3NetFlowIdr": round(top3_net, 0),
        "top5NetFlowIdr": round(top5_net, 0),
        "top10NetFlowIdr": round(top10_net, 0),
        "totalGrossValueIdr": round(gross_turnover, 0),
        "buySellRatio": round(buy_sell_ratio, 3),
        "brokerPersistenceDays": persistence_days,
        "brokerConcentrationPct": round(conc_pct, 2),
        "avgBuyCostProxy": round(avg_buy_cost, 2) if avg_buy_cost is not None else None,
        "avgSellCostProxy": round(avg_sell_cost, 2) if avg_sell_cost is not None else None,
        "brokerRotation": rotation_note,
        "topBuyers": buyers[:10],
        "topSellers": sellers[:10],
        "explanation": f"Dihitung dari {len(broker_rows)} baris Broker Summary riil melintasi {len(sorted_dates)} sesi.",
    }


def compute_order_flow_analytics(
    order_flow_rows: Optional[List[Dict[str, Any]]],
) -> Dict[str, Any]:
    """
    Computes Level-2 Order Book Imbalance (OBI) and Order Flow Imbalance (OFI) ONLY when real L2 data is supplied.
    Returns DATA NOT AVAILABLE with null metrics when absent.
    """
    if not order_flow_rows:
        return {
            "status": "DATA NOT AVAILABLE",
            "isAvailable": False,
            "obi": None,
            "ofi": None,
            "aggressiveBuyRatio": None,
            "spreadBps": None,
            "classification": "DATA NOT AVAILABLE",
            "explanation": (
                "Data Level-2 Order Book & Trade Tick (Bid/Ask Depth, HAKA/HAKI) belum tersedia atau belum diimpor. "
                "OFI/OBI tidak diestimasi secara palsu dari candle harian."
            ),
        }

    total_bid = 0.0
    total_ask = 0.0
    total_buy_init = 0.0
    total_sell_init = 0.0
    spreads_bps: List[float] = []

    for r in order_flow_rows:
        bv = float(r.get("bidVolume", 0.0) or 0.0)
        av = float(r.get("askVolume", 0.0) or 0.0)
        b_init = float(r.get("buyInitiatedVolume", 0.0) or 0.0)
        s_init = float(r.get("sellInitiatedVolume", 0.0) or 0.0)
        bp = float(r.get("bidPrice", 0.0) or 0.0)
        ap = float(r.get("askPrice", 0.0) or 0.0)

        total_bid += bv
        total_ask += av
        total_buy_init += b_init
        total_sell_init += s_init
        if bp > 0 and ap >= bp:
            mid = (bp + ap) * 0.5
            spreads_bps.append(((ap - bp) / mid) * 10_000.0)

    obi = ((total_bid - total_ask) / (total_bid + total_ask)) if (total_bid + total_ask) > 0 else 0.0
    ofi = total_buy_init - total_sell_init
    agg_buy_ratio = (total_buy_init / (total_buy_init + total_sell_init)) if (total_buy_init + total_sell_init) > 0 else None
    avg_spread_bps = _safe_mean(spreads_bps, 0.0) if spreads_bps else None

    cls = "Balanced Order Flow"
    if obi >= 0.15 and (agg_buy_ratio is None or agg_buy_ratio >= 0.55):
        cls = "Buy-Side Imbalance (HAKA Dominant)"
    elif obi <= -0.15 and (agg_buy_ratio is None or agg_buy_ratio <= 0.45):
        cls = "Sell-Side Imbalance (HAKI Dominant)"

    return {
        "status": "AVAILABLE",
        "isAvailable": True,
        "obi": round(obi, 4),
        "ofi": round(ofi, 0),
        "aggressiveBuyRatio": round(agg_buy_ratio, 4) if agg_buy_ratio is not None else None,
        "spreadBps": round(avg_spread_bps, 2) if avg_spread_bps is not None else None,
        "classification": cls,
        "explanation": f"Dihitung dari {len(order_flow_rows)} snapshot Level-2 Order Book terimpor.",
    }


# ============================================================================
# 6. LIQUIDITY, RISK & RELATIVE STRENGTH ENGINE
# ============================================================================

def compute_liquidity_and_rs(
    bars: List[Dict[str, Any]],
    benchmark_bars: Optional[List[Dict[str, Any]]] = None,
    shares_outstanding: Optional[float] = None,
) -> Dict[str, Any]:
    if not bars or len(bars) < 5:
        return {
            "status": "DATA NOT AVAILABLE",
            "adv20Volume": None,
            "adv20ValueIdr": None,
            "turnoverRatioPct": None,
            "amihudIlliquidity": None,
            "liquidityScore": 0.0,
            "liquidityClass": "Illiquid / Avoid",
            "atrPct": None,
            "hv20Pct": None,
            "distFrom52wHighPct": None,
            "distFrom52wLowPct": None,
            "rs5dPct": None,
            "rs20dPct": None,
            "rs60dPct": None,
        }

    dates = [str(b["date"])[:10] for b in bars]
    highs = [float(b.get("high", b["close"])) for b in bars]
    lows = [float(b.get("low", b["close"])) for b in bars]
    closes = [float(b["close"]) for b in bars]
    volumes = [max(0.0, float(b.get("volume", 0.0) or 0.0)) for b in bars]
    n = len(bars)
    i = n - 1

    w20 = min(20, n)
    adv20_vol = _safe_mean(volumes[-w20:], 0.0)
    adv20_val = _safe_mean([closes[j] * volumes[j] for j in range(n - w20, n)], 0.0)
    turnover_pct = (
        ((adv20_vol / shares_outstanding) * 100.0)
        if (shares_outstanding and shares_outstanding > 0)
        else None
    )

    # Amihud Illiquidity = mean(|ret_t| / ValueTraded_BillionIDR) over 20D
    amihud_terms: List[float] = []
    for j in range(max(1, n - 20), n):
        if closes[j - 1] > 0:
            abs_r = abs((closes[j] / closes[j - 1]) - 1.0)
            val_bn = max(0.001, (closes[j] * volumes[j]) / 1_000_000_000.0)
            amihud_terms.append(abs_r / val_bn)
    amihud = _safe_mean(amihud_terms, 10.0)

    # Zero-volume count in last 20D
    zero_20 = sum(1 for v in volumes[-w20:] if v <= 0)

    # Liquidity Score (0..100) tailored for IDX liquidity tiers (IDR value traded)
    if adv20_val >= 50_000_000_000:  # >= Rp50B/day
        val_pts = 75.0
    elif adv20_val >= 10_000_000_000:  # >= Rp10B/day
        val_pts = 62.0
    elif adv20_val >= 2_500_000_000:  # >= Rp2.5B/day
        val_pts = 48.0
    elif adv20_val >= 500_000_000:  # >= Rp500M/day
        val_pts = 32.0
    else:
        val_pts = 10.0

    amihud_pts = _clamp(25.0 - min(25.0, amihud * 18.0), 0.0, 25.0)
    liq_score = round(_clamp(val_pts + amihud_pts - zero_20 * 4.0, 0.0, 100.0), 1)

    if zero_20 >= 4 or adv20_val < 200_000_000:
        liq_class = "Illiquid / Avoid"
    elif liq_score >= 75.0:
        liq_class = "High"
    elif liq_score >= 52.0:
        liq_class = "Moderate"
    elif liq_score >= 30.0:
        liq_class = "Low"
    else:
        liq_class = "Illiquid / Avoid"

    atrs = atr_series(highs, lows, closes, 14)
    hv20 = historical_vol_series(closes, 20)
    atr_pct = ((atrs[i] / closes[i]) * 100.0) if (atrs[i] is not None and closes[i] > 0) else None
    hv_val = hv20[i]

    w252 = closes[-min(252, n):]
    hi_52 = max(w252)
    lo_52 = min(w252)
    dist_hi = ((closes[i] / hi_52) - 1.0) * 100.0 if hi_52 > 0 else None
    dist_lo = ((closes[i] / lo_52) - 1.0) * 100.0 if lo_52 > 0 else None

    # Relative strength vs IHSG benchmark
    bench_map: Dict[str, float] = {}
    if benchmark_bars:
        for bb in benchmark_bars:
            bc = float(bb.get("close", 0) or 0)
            if bc > 0:
                bench_map[str(bb["date"])[:10]] = bc

    def _rel_str(lookback: int) -> Optional[float]:
        if i < lookback or closes[i - lookback] <= 0:
            return None
        s_ret = ((closes[i] / closes[i - lookback]) - 1.0) * 100.0
        b_now = bench_map.get(dates[i])
        b_prev = bench_map.get(dates[i - lookback])
        if b_now and b_prev and b_prev > 0:
            b_ret = ((b_now / b_prev) - 1.0) * 100.0
            return round(s_ret - b_ret, 2)
        return round(s_ret, 2)

    return {
        "status": "AVAILABLE",
        "adv20Volume": round(adv20_vol, 0),
        "adv20ValueIdr": round(adv20_val, 0),
        "turnoverRatioPct": round(turnover_pct, 4) if turnover_pct is not None else None,
        "amihudIlliquidity": round(amihud, 4),
        "liquidityScore": liq_score,
        "liquidityClass": liq_class,
        "atrPct": round(atr_pct, 2) if atr_pct is not None else None,
        "hv20Pct": round(hv_val, 2) if hv_val is not None else None,
        "distFrom52wHighPct": round(dist_hi, 2) if dist_hi is not None else None,
        "distFrom52wLowPct": round(dist_lo, 2) if dist_lo is not None else None,
        "rs5dPct": _rel_str(5),
        "rs20dPct": _rel_str(20),
        "rs60dPct": _rel_str(60),
    }


# ============================================================================
# 7. NEWS & CATALYST INTELLIGENCE + HISTORICAL EVENT STUDY
# ============================================================================

MACRO_TRANSMISSION_RULES = [
    {
        "keywords": ["bi rate", "suku bunga", "the fed", "fomc", "likuiditas bank", "kredit"],
        "category": "MACROECONOMIC",
        "subCategory": "BI_RATE_AND_LIQUIDITY",
        "sectorExposure": {"FIN": "HIGH", "PROP": "HIGH", "CONS": "MEDIUM"},
        "positiveTerms": ["pangkas", "turun", "cut", "akomodatif", "longgar", "surplus likuiditas"],
        "negativeTerms": ["naik", "hike", "hawkish", "ketat", "inflasi tinggi"],
        "channel": "Biaya pendanaan (CoF), NIM perbankan, dan valuasi diskon arus kas.",
    },
    {
        "keywords": ["rupiah", "usd/idr", "kurs", "dolar as", "cadangan devisa"],
        "category": "MACROECONOMIC",
        "subCategory": "FX_AND_EXTERNAL",
        "sectorExposure": {"ENER": "POSITIVE_FX", "BMAT": "POSITIVE_FX", "HLTH": "NEGATIVE_IMPORT", "CONS": "NEGATIVE_IMPORT"},
        "positiveTerms": ["menguat", "stabil", "surplus neraca", "inflow"],
        "negativeTerms": ["melemah", "depresiasi", "tekanan", "outflow"],
        "channel": "Penerimaan ekspor USD vs biaya impor bahan baku & beban utang valas.",
    },
    {
        "keywords": ["batubara", "coal", "newcastle", "minyak", "cpo", "nikel", "emas", "tembaga", "komoditas"],
        "category": "INDUSTRY",
        "subCategory": "COMMODITY_CYCLE",
        "sectorExposure": {"ENER": "DIRECT", "BMAT": "DIRECT"},
        "positiveTerms": ["melonjak", "reli", "naik", "rekor", "stimulus china", "ekspor naik"],
        "negativeTerms": ["anjlok", "merosot", "oversupply", "larangan ekspor", "dmo ketat", "royalti naik"],
        "channel": "ASP komoditas, margin kotor emiten tambang/energi, dan revisi estimasi laba.",
    },
    {
        "keywords": ["laba", "pendapatan", "earning", "kuartal", "dividen", "buyback", "akuisisi", "merger", "kontrak"],
        "category": "CORPORATE",
        "subCategory": "EARNINGS_AND_CORPORATE_ACTION",
        "sectorExposure": {},
        "positiveTerms": ["tumbuh", "rekor", "melampaui", "bagikan dividen", "jumbo", "buyback", "menang kontrak", "ekspansi"],
        "negativeTerms": ["rugi", "turun", "anjlok", "gagal bayar", "penundaan", "dilusi berat"],
        "channel": "Perubahan langsung pada EPS, kas bebas, dan imbal hasil pemegang saham.",
    },
    {
        "keywords": ["ojk", "pajak", "tarif", "regulasi", "bei", "suspensi", "uma", "fitch", "moody", "msci"],
        "category": "MARKET_SENTIMENT",
        "subCategory": "REGULATORY_AND_INDEX",
        "sectorExposure": {},
        "positiveTerms": ["rebalancing masuk", "upgrade", "relaksasi", "insentif", "pencabutan suspensi"],
        "negativeTerms": ["suspensi", "uma", "unusual market activity", "downgrade", "sanksi", "tarif baru"],
        "channel": "Aliran dana indeks pasif, kepatuhan emiten, dan premi risiko pasar.",
    },
]

SOURCE_RELIABILITY_MAP = {
    "idx.co.id": 0.95,
    "bi.go.id": 0.95,
    "ojk.go.id": 0.95,
    "kemenkeu.go.id": 0.92,
    "reuters.com": 0.90,
    "bloomberg.com": 0.90,
    "cnbcindonesia.com": 0.80,
    "kontan.co.id": 0.82,
    "bisnis.com": 0.82,
    "investor.id": 0.78,
    "idxchannel.com": 0.78,
    "cnnindonesia.com": 0.74,
}


def analyze_single_news_item(
    item: Dict[str, Any],
    universe_symbols: Optional[List[str]] = None,
    sector_by_symbol: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    raw_title = item.get("title") or ""
    raw_snippet = item.get("snippet") or item.get("summary") or ""
    title, inj_t = sanitize_untrusted_text(raw_title, 260)
    snippet, inj_s = sanitize_untrusted_text(raw_snippet, 500)
    text_low = f"{title} {snippet}".lower()

    # Extract explicit or text-matched tickers
    explicit_syms = [str(s).upper().replace(".JK", "") for s in (item.get("symbols") or []) if s]
    matched_syms = list(dict.fromkeys(explicit_syms))
    if universe_symbols:
        for sym in universe_symbols:
            if re.search(rf"\b{re.escape(sym)}\b", f"{title} {snippet}".upper()):
                if sym not in matched_syms:
                    matched_syms.append(sym)

    # Category & transmission rule
    category = "MARKET_SENTIMENT"
    sub_category = "GENERAL_MARKET"
    channel = "Sentimen umum pelaku pasar modal Indonesia."
    affected_sectors: List[str] = []
    pos_hits = 0
    neg_hits = 0

    for rule in MACRO_TRANSMISSION_RULES:
        if any(kw in text_low for kw in rule["keywords"]):
            category = rule["category"]
            sub_category = rule["subCategory"]
            channel = rule["channel"]
            affected_sectors.extend(rule["sectorExposure"].keys())
            pos_hits += sum(1 for t in rule["positiveTerms"] if t in text_low)
            neg_hits += sum(1 for t in rule["negativeTerms"] if t in text_low)

    # Broad positive/negative Indonesian financial cues
    broad_pos = ["menguat", "naik", "surplus", "optimis", "akumulasi", "net buy", "rebound", "breakout", "ekspansi", "dividen"]
    broad_neg = ["melemah", "koreksi", "tekanan", "net sell", "outflow", "defisit", "anjlok", "risiko", "suspensi", "gagal"]
    pos_hits += sum(1 for t in broad_pos if t in text_low)
    neg_hits += sum(1 for t in broad_neg if t in text_low)

    rumor_terms = ["rumor", "kabarnya", "isu", "dikabarkan", "spekulasi", "beredar kabar", "belum dikonfirmasi"]
    is_rumor = any(r in text_low for r in rumor_terms)

    domain = str(item.get("domain") or item.get("sourceName") or "").lower()
    reliability = 0.65
    for k, v in SOURCE_RELIABILITY_MAP.items():
        if k in domain:
            reliability = v
            break
    if is_rumor:
        reliability = min(reliability, 0.45)

    # 6-Factor Weighted Impact Score (-100 to +100)
    polarity = 0.0
    if pos_hits + neg_hits > 0:
        polarity = (pos_hits - neg_hits) / (pos_hits + neg_hits)

    materiality = 0.85 if category == "CORPORATE" else (0.75 if category in ("MACROECONOMIC", "INDUSTRY") else 0.50)
    earnings_sens = 0.85 if sub_category in ("EARNINGS_AND_CORPORATE_ACTION", "COMMODITY_CYCLE", "BI_RATE_AND_LIQUIDITY") else 0.45
    surprise_factor = 0.80 if any(w in text_low for w in ["mengejutkan", "rekor", "melampaui", "anjlok", "mendadak"]) else 0.55
    novelty = 0.75 if not is_rumor else 0.45
    persistence = 0.80 if category in ("MACROECONOMIC", "INDUSTRY") else 0.60

    intensity = (
        reliability * 0.15
        + materiality * 0.25
        + earnings_sens * 0.20
        + surprise_factor * 0.15
        + novelty * 0.15
        + persistence * 0.10
    )
    impact_score = round(_clamp(polarity * intensity * 100.0, -100.0, 100.0), 1)

    if is_rumor:
        impact_score = round(impact_score * 0.55, 1)

    if sector_by_symbol and matched_syms:
        for s in matched_syms:
            sec = sector_by_symbol.get(s)
            if sec and sec not in affected_sectors:
                affected_sectors.append(sec)

    return {
        "title": title,
        "snippet": snippet,
        "sourceName": item.get("sourceName") or "Sumber Berita",
        "domain": domain,
        "url": item.get("url") or "",
        "publishedAt": item.get("publishedAt"),
        "category": category,
        "subCategory": sub_category,
        "matchedSymbols": matched_syms,
        "affectedSectors": list(dict.fromkeys(affected_sectors)),
        "transmissionChannel": channel,
        "polarity": "POSITIVE" if impact_score > 8 else ("NEGATIVE" if impact_score < -8 else "NEUTRAL"),
        "impactScore": impact_score,
        "factors": {
            "sourceReliability": round(reliability * 100, 1),
            "materiality": round(materiality * 100, 1),
            "earningsSensitivity": round(earnings_sens * 100, 1),
            "surpriseFactor": round(surprise_factor * 100, 1),
            "novelty": round(novelty * 100, 1),
            "persistence": round(persistence * 100, 1),
        },
        "isRumor": is_rumor,
        "promptInjectionSanitized": inj_t or inj_s,
    }


def run_event_study(
    bars: List[Dict[str, Any]],
    benchmark_bars: Optional[List[Dict[str, Any]]] = None,
    event_dates: Optional[List[str]] = None,
    polarity: str = "POSITIVE",
) -> Dict[str, Any]:
    """
    Computes Historical Event Study Abnormal Return (AR) & Cumulative Abnormal Return (CAR)
    at T0, T+1, T+3, T+5 using real OHLCV history vs IHSG benchmark.
    If no explicit event_dates are provided, evaluates historical high-RVOL catalyst-shock dates of matching direction.
    """
    if not bars or len(bars) < 35:
        return {
            "status": "DATA NOT AVAILABLE",
            "mode": "INSUFFICIENT_BARS",
            "sampleSize": 0,
            "lowSampleWarning": True,
            "avgAR_T0": None,
            "avgCAR_T1": None,
            "avgCAR_T3": None,
            "avgCAR_T5": None,
            "positiveRateT5Pct": None,
            "events": [],
            "statisticalCaveat": "Minimal 35 bar historis dibutuhkan untuk menghitung studi peristiwa AR/CAR.",
        }

    dates = [str(b["date"])[:10] for b in bars]
    closes = [float(b["close"]) for b in bars]
    volumes = [max(0.0, float(b.get("volume", 0.0) or 0.0)) for b in bars]
    rv20 = rvol_series(volumes, 20)

    bench_ret_map: Dict[str, float] = {}
    if benchmark_bars and len(benchmark_bars) > 1:
        b_sorted = sorted(benchmark_bars, key=lambda x: str(x["date"])[:10])
        for j in range(1, len(b_sorted)):
            c0 = float(b_sorted[j - 1]["close"])
            c1 = float(b_sorted[j]["close"])
            if c0 > 0 and c1 > 0:
                bench_ret_map[str(b_sorted[j]["date"])[:10]] = (c1 / c0) - 1.0

    # Determine event indices
    event_indices: List[int] = []
    mode = "EXPLICIT_EVENT_DATES"
    if event_dates:
        dt_set = {str(d)[:10] for d in event_dates}
        for idx, dt in enumerate(dates):
            if dt in dt_set and idx >= 1 and idx + 5 < len(bars):
                event_indices.append(idx)
    if not event_indices:
        mode = "HISTORICAL_VOLUME_SHOCK_PROXY"
        want_pos = polarity != "NEGATIVE"
        for idx in range(21, len(bars) - 5):
            if closes[idx - 1] <= 0:
                continue
            r_t = (closes[idx] / closes[idx - 1]) - 1.0
            rv = rv20[idx] or 1.0
            if want_pos and rv >= 1.55 and r_t >= 0.015:
                event_indices.append(idx)
            elif (not want_pos) and rv >= 1.55 and r_t <= -0.015:
                event_indices.append(idx)

    # Deduplicate overlapping 5-day windows
    filtered_indices: List[int] = []
    for idx in event_indices:
        if not filtered_indices or idx - filtered_indices[-1] > 5:
            filtered_indices.append(idx)

    if not filtered_indices:
        return {
            "status": "LIMITED",
            "mode": mode,
            "sampleSize": 0,
            "lowSampleWarning": True,
            "avgAR_T0": None,
            "avgCAR_T1": None,
            "avgCAR_T3": None,
            "avgCAR_T5": None,
            "positiveRateT5Pct": None,
            "events": [],
            "statisticalCaveat": "Belum ditemukan jendela peristiwa historis yang memenuhi ambang kejutan volume pada rentang bar ini.",
        }

    ar0_list, car1_list, car3_list, car5_list = [], [], [], []
    events_detail = []
    for idx in filtered_indices[-20:]:
        ars: List[float] = []
        for offset in range(0, 6):
            k = idx + offset
            r_stock = ((closes[k] / closes[k - 1]) - 1.0) if closes[k - 1] > 0 else 0.0
            r_bench = bench_ret_map.get(dates[k], 0.0)
            ars.append((r_stock - r_bench) * 100.0)
        ar0 = ars[0]
        car1 = sum(ars[0:2])
        car3 = sum(ars[0:4])
        car5 = sum(ars[0:6])
        ar0_list.append(ar0)
        car1_list.append(car1)
        car3_list.append(car3)
        car5_list.append(car5)
        events_detail.append({
            "eventDate": dates[idx],
            "arT0Pct": round(ar0, 2),
            "carT1Pct": round(car1, 2),
            "carT3Pct": round(car3, 2),
            "carT5Pct": round(car5, 2),
        })

    sample_n = len(events_detail)
    pos_t5 = sum(1 for v in car5_list if v > 0)
    return {
        "status": "AVAILABLE",
        "mode": mode,
        "sampleSize": sample_n,
        "lowSampleWarning": sample_n < 10,
        "avgAR_T0": round(_safe_mean(ar0_list), 2),
        "avgCAR_T1": round(_safe_mean(car1_list), 2),
        "avgCAR_T3": round(_safe_mean(car3_list), 2),
        "avgCAR_T5": round(_safe_mean(car5_list), 2),
        "positiveRateT5Pct": round((pos_t5 / sample_n) * 100.0, 1) if sample_n > 0 else None,
        "events": events_detail[-10:],
        "statisticalCaveat": (
            f"Sampel kecil ({sample_n} peristiwa < 10); jangan jadikan dasar keyakinan statistik tinggi."
            if sample_n < 10
            else f"Berdasarkan {sample_n} jendela historis ({mode}); abnormal return bervariasi di tiap rezim pasar."
        ),
    }


# ============================================================================
# 8. MULTI-FACTOR SIGNAL FUSION, CONFLICT DETECTION, HARD RISK GATES & CALIBRATION
# ============================================================================

def _compute_technical_factor(bars: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not bars or len(bars) < 25:
        return {"score": 0.0, "status": "LIMITED", "rsi14": None, "adx14": None, "trend": "NEUTRAL"}
    highs = [float(b.get("high", b["close"])) for b in bars]
    lows = [float(b.get("low", b["close"])) for b in bars]
    closes = [float(b["close"]) for b in bars]
    i = len(bars) - 1
    ema12 = ema_series(closes, 12)
    ema26 = ema_series(closes, 26)
    sma50 = sma_series(closes, min(50, len(closes)))
    rsi14 = rsi_series(closes, 14)
    adx_d = adx_series(highs, lows, closes, 14)

    score = 0.0
    if ema12[i] is not None and ema26[i] is not None:
        score += 28.0 if ema12[i] > ema26[i] else -24.0
    if sma50[i] is not None:
        score += 22.0 if closes[i] > sma50[i] else -22.0
    rsi_v = rsi14[i] if rsi14[i] is not None else 50.0
    if 48.0 <= rsi_v <= 68.0:
        score += 22.0
    elif rsi_v > 75.0:
        score -= 10.0  # stretched overbought warning
    elif rsi_v < 30.0:
        score += 12.0  # oversold bounce candidate
    else:
        score += (rsi_v - 50.0) * 0.6

    adx_v = adx_d["adx"][i] if adx_d["adx"][i] is not None else 18.0
    pdi_v = adx_d["plus_di"][i] if adx_d["plus_di"][i] is not None else 20.0
    mdi_v = adx_d["minus_di"][i] if adx_d["minus_di"][i] is not None else 20.0
    if adx_v >= 20.0:
        score += 20.0 if pdi_v >= mdi_v else -20.0

    return {
        "score": round(_clamp(score, -100.0, 100.0), 1),
        "status": "AVAILABLE",
        "rsi14": round(rsi_v, 2),
        "adx14": round(adx_v, 2),
        "aboveSma50": bool(sma50[i] is not None and closes[i] > sma50[i]),
        "trend": "BULLISH" if score >= 20 else ("BEARISH" if score <= -20 else "SIDEWAYS"),
    }


def _compute_walk_forward_calibration(
    bars: List[Dict[str, Any]],
    benchmark_bars: Optional[List[Dict[str, Any]]],
    current_composite: float,
) -> Dict[str, Any]:
    """
    Pure-Python Out-of-Sample Empirical Calibration for 5-Day Positive Excess Setup.
    Uses rolling historical OHLCV setup features (CMF + RVOL + Trend alignment) at bar t -> outcome at t+5 (strictly no look-ahead).
    """
    if not bars or len(bars) < 60:
        return {
            "status": "INSUFFICIENT_HISTORY",
            "probPositive5DPct": None,
            "baseRatePct": None,
            "brierScore": None,
            "precisionAtSignalPct": None,
            "sampleSize": 0,
            "calibrationMethod": "EMPIRICAL_BIN_CALIBRATION",
            "caveat": "Histori harga < 60 bar; kalibrasi probabilitas out-of-sample belum cukup sampel.",
        }

    dates = [str(b["date"])[:10] for b in bars]
    highs = [float(b.get("high", b["close"])) for b in bars]
    lows = [float(b.get("low", b["close"])) for b in bars]
    closes = [float(b["close"]) for b in bars]
    volumes = [max(0.0, float(b.get("volume", 0.0) or 0.0)) for b in bars]

    cmf_arr = cmf_series(highs, lows, closes, volumes, 20)
    rv20 = rvol_series(volumes, 20)
    ema12 = ema_series(closes, 12)
    ema26 = ema_series(closes, 26)
    rsi14 = rsi_series(closes, 14)

    bench_map: Dict[str, float] = {}
    if benchmark_bars:
        for bb in benchmark_bars:
            bc = float(bb.get("close", 0) or 0)
            if bc > 0:
                bench_map[str(bb["date"])[:10]] = bc

    observations: List[Tuple[float, int]] = []
    for t in range(28, len(bars) - 5):
        if closes[t] <= 0 or closes[t + 5] <= 0:
            continue
        f_ret5 = (closes[t + 5] / closes[t]) - 1.0
        b0 = bench_map.get(dates[t])
        b5 = bench_map.get(dates[t + 5])
        bench_ret5 = ((b5 / b0) - 1.0) if (b0 and b5 and b0 > 0) else 0.0
        excess5 = f_ret5 - bench_ret5
        y = 1 if excess5 > 0.0 else 0

        s = 0.0
        s += _clamp((cmf_arr[t] or 0.0) * 160.0, -35.0, 35.0)
        if ema12[t] is not None and ema26[t] is not None:
            s += 25.0 if ema12[t] > ema26[t] else -25.0
        rv = rv20[t] or 1.0
        if rv >= 1.3 and closes[t] > closes[t - 1]:
            s += 20.0
        r_v = rsi14[t] or 50.0
        if 45.0 <= r_v <= 68.0:
            s += 15.0
        elif r_v > 75.0:
            s -= 15.0
        observations.append((_clamp(s, -100.0, 100.0), y))

    if len(observations) < 20:
        return {
            "status": "INSUFFICIENT_HISTORY",
            "probPositive5DPct": None,
            "baseRatePct": None,
            "brierScore": None,
            "precisionAtSignalPct": None,
            "sampleSize": len(observations),
            "calibrationMethod": "EMPIRICAL_BIN_CALIBRATION",
            "caveat": "Sampel evaluasi historis < 20 pengamatan.",
        }

    # Walk-forward split: calibrate logistic slope/intercept on first 65%, evaluate Brier on last 35%
    split = int(len(observations) * 0.65)
    train = observations[:split]
    test = observations[split:]

    base_rate = _safe_mean([float(y) for _, y in observations], 0.5)
    # Fit simple 1D logistic regression w * (score/50) + b using 40 gradient steps
    w = 0.35
    b_bias = math.log(max(0.05, base_rate) / max(0.05, 1.0 - base_rate))
    lr = 0.12
    for _ in range(45):
        gw = 0.0
        gb = 0.0
        for sc, y in train:
            x = sc / 50.0
            p = _sigmoid(w * x + b_bias)
            err = p - y
            gw += err * x
            gb += err
        m = float(max(1, len(train)))
        w -= lr * (gw / m + 0.02 * w)
        b_bias -= lr * (gb / m)

    brier_terms = []
    pos_signals = []
    for sc, y in test:
        p = _sigmoid(w * (sc / 50.0) + b_bias)
        brier_terms.append((p - y) ** 2)
        if sc >= 20.0:
            pos_signals.append(y)

    brier = _safe_mean(brier_terms, 0.25)
    prec_signal = (_safe_mean([float(v) for v in pos_signals]) * 100.0) if pos_signals else None

    cur_prob = _sigmoid(w * (current_composite / 50.0) + b_bias)
    #Shrink extremes slightly to avoid overconfidence on finite IDX sample
    cur_prob = 0.15 + 0.70 * cur_prob

    return {
        "status": "CALIBRATED",
        "probPositive5DPct": round(cur_prob * 100.0, 1),
        "baseRatePct": round(base_rate * 100.0, 1),
        "brierScore": round(brier, 4),
        "precisionAtSignalPct": round(prec_signal, 1) if prec_signal is not None else None,
        "sampleSize": len(observations),
        "testSampleSize": len(test),
        "calibrationMethod": "WALK_FORWARD_LOGISTIC_CALIBRATION",
        "caveat": (
            "Probabilitas dikalibrasi secara out-of-sample pada fitur OHLCV historis emiten ini (horizon 5 hari trading vs IHSG). "
            "Tidak mencerminkan broker flow riil bila feed KSEI tidak diimpor."
        ),
    }


def compute_signal_fusion_and_calibration(
    symbol: str,
    bars: List[Dict[str, Any]],
    benchmark_bars: Optional[List[Dict[str, Any]]],
    ohlcv_audit: Dict[str, Any],
    volume: Dict[str, Any],
    proxy: Dict[str, Any],
    broker_flow: Dict[str, Any],
    order_flow: Dict[str, Any],
    liquidity: Dict[str, Any],
    news_items: List[Dict[str, Any]],
    market_regime: Dict[str, Any],
    listing_status: str = "ACTIVE",
) -> Dict[str, Any]:
    # 1. Bandarmology & Broker Flow (25%)
    if broker_flow.get("isAvailable") and broker_flow.get("score") is not None:
        f_bandar_score = float(broker_flow["score"])
        f_bandar_src = "REAL_BROKER_FLOW"
    elif proxy.get("status") == "PROXY":
        f_bandar_score = float(proxy["proxyScore"])
        f_bandar_src = "OHLCV_PROXY"
    else:
        f_bandar_score = 0.0
        f_bandar_src = "DATA NOT AVAILABLE"

    # 2. Volume & Order Flow (20%)
    if volume.get("status") == "AVAILABLE":
        r20 = float(volume.get("rvol20") or 1.0)
        clv5 = float(volume.get("clvMa5") or 0.0)
        v_score = _clamp(((r20 - 1.0) * 38.0) * (1.0 if clv5 >= 0 else -0.8) + clv5 * 40.0, -100.0, 100.0)
        if volume.get("vwapSignal") == "VWAP_RECLAIM":
            v_score += 20.0
        elif volume.get("vwapSignal") == "VWAP_REJECTION":
            v_score -= 20.0
        if order_flow.get("isAvailable") and order_flow.get("obi") is not None:
            v_score = v_score * 0.65 + (float(order_flow["obi"]) * 100.0) * 0.35
        f_vol_score = round(_clamp(v_score, -100.0, 100.0), 1)
        f_vol_src = "LIVE_L2_AND_VOLUME" if order_flow.get("isAvailable") else "OHLCV_VOLUME_PROXY"
    else:
        f_vol_score = 0.0
        f_vol_src = "DATA NOT AVAILABLE"

    # 3. Technical & Momentum (20%)
    tech = _compute_technical_factor(bars)
    f_tech_score = float(tech["score"])

    # 4. News & Catalyst (15%)
    relevant_news = [n for n in news_items if (symbol in (n.get("matchedSymbols") or []) or not n.get("matchedSymbols"))]
    if relevant_news:
        avg_news = _safe_mean([float(n.get("impactScore", 0.0)) for n in relevant_news[:5]], 0.0)
        f_news_score = round(_clamp(avg_news, -100.0, 100.0), 1)
        f_news_src = "AVAILABLE"
    else:
        f_news_score = 0.0
        f_news_src = "NEUTRAL_NO_RECENT_CATALYST"

    # 5. Market & Sector Regime (10%)
    cur_reg = str(market_regime.get("currentRegime") or "Sideways")
    if cur_reg in ("Bullish Trending", "Momentum Expansion"):
        reg_score = 55.0
    elif cur_reg in ("Low Volatility", "Sideways"):
        reg_score = 10.0
    elif cur_reg == "Transition Regime":
        reg_score = -10.0
    elif cur_reg in ("High Volatility", "High Entropy"):
        reg_score = -40.0
    elif cur_reg in ("Bearish Trending", "Low Liquidity"):
        reg_score = -65.0
    else:
        reg_score = 0.0
    rs20 = float(liquidity.get("rs20dPct") or 0.0)
    f_regime_score = round(_clamp(reg_score * 0.65 + _clamp(rs20 * 3.0, -45.0, 45.0) * 0.35, -100.0, 100.0), 1)

    # 6. Liquidity & Risk (10%)
    liq_sc = float(liquidity.get("liquidityScore") or 0.0)
    hv_v = float(liquidity.get("hv20Pct") or 25.0)
    liq_norm = (liq_sc - 50.0) * 1.4 - max(0.0, hv_v - 38.0) * 1.1
    f_liq_score = round(_clamp(liq_norm, -100.0, 100.0), 1)

    factors = [
        {"key": "bandarmologyBrokerFlow", "label": "Bandarmology & Broker Flow", "weightPct": 25, "score": f_bandar_score, "sourceMode": f_bandar_src},
        {"key": "volumeOrderFlow", "label": "Volume & Order Flow", "weightPct": 20, "score": f_vol_score, "sourceMode": f_vol_src},
        {"key": "technicalMomentum", "label": "Technical & Momentum", "weightPct": 20, "score": f_tech_score, "sourceMode": tech["status"]},
        {"key": "newsCatalyst", "label": "News & Catalyst", "weightPct": 15, "score": f_news_score, "sourceMode": f_news_src},
        {"key": "marketSectorRegime", "label": "Market & Sector Regime", "weightPct": 10, "score": f_regime_score, "sourceMode": "AVAILABLE"},
        {"key": "liquidityRisk", "label": "Liquidity & Risk", "weightPct": 10, "score": f_liq_score, "sourceMode": liquidity.get("status", "LIMITED")},
    ]

    composite_score = round(sum(f["score"] * (f["weightPct"] / 100.0) for f in factors), 1)

    # Signal Agreement (% of active factors aligned with overall sign)
    active_signs = [1 if f["score"] > 10 else (-1 if f["score"] < -10 else 0) for f in factors]
    dom_sign = 1 if composite_score >= 0 else -1
    non_zero = [s for s in active_signs if s != 0]
    agreement_pct = round((sum(1 for s in non_zero if s == dom_sign) / max(1, len(non_zero))) * 100.0, 1)

    # Conflict Detection
    conflicts: List[str] = []
    if f_news_score >= 20.0 and (f_bandar_score <= -15.0 or f_vol_score <= -15.0):
        conflicts.append("Konflik Sinyal: Berita/katalis positif (+), namun aliran volume/proxy justru menunjukkan tekanan distribusi (-).")
    if (volume.get("rvol20") or 0) >= 2.0 and abs(float(proxy.get("metrics", {}).get("priceChange10dPct") or 0)) < 1.5:
        conflicts.append("Konflik Volume-Harga: Lonjakan RVOL >= 2.0x belum diikuti pergerakan harga yang tegas (waspadai churn / distribusi terselubung).")
    if f_tech_score >= 25.0 and cur_reg in ("Bearish Trending", "High Entropy"):
        conflicts.append(f"Konflik Rezim: Momentum teknikal positif berlawanan dengan rezim pasar IHSG ({cur_reg}).")
    if f_bandar_score >= 25.0 and f_tech_score <= -20.0:
        conflicts.append("Konflik Waktu: Proxy akumulasi menguat saat struktur tren teknikal masih melemah (early bottoming — butuh konfirmasi breakout).")

    # Hard Risk Gates
    hard_gates: List[Dict[str, Any]] = []
    if listing_status != "ACTIVE":
        hard_gates.append({"code": "SUSPENDED_ASSET", "severity": "BLOCK", "message": f"Status listing emiten adalah {listing_status}."})
    if ohlcv_audit.get("isStale"):
        hard_gates.append({"code": "STALE_DATA", "severity": "BLOCK", "message": "Data harga historis usang (stale); sinyal diblokir dari aksi agresif."})
    if liquidity.get("liquidityClass") == "Illiquid / Avoid":
        hard_gates.append({"code": "ILLIQUID_AVOID", "severity": "BLOCK", "message": "Likuiditas sangat rendah / banyak hari tanpa transaksi (risiko slippage & terjebak bid/offer)."})
    if ohlcv_audit.get("extremeReturnOutliers", 0) > 0 and (liquidity.get("hv20Pct") or 0) > 65.0:
        hard_gates.append({"code": "EXTREME_VOLATILITY_ANOMALY", "severity": "WARN", "message": "Volatilitas tahunan > 65% disertai anomali return ekstrem."})
    if f_news_score <= -45.0:
        hard_gates.append({"code": "ADVERSE_MATERIAL_NEWS", "severity": "BLOCK", "message": "Terdeteksi katalis berita negatif material; menahan entry long agresif."})

    # Data Quality Score across all feeds
    dq_score = float(ohlcv_audit.get("score", 50.0)) * 0.55
    dq_score += 20.0 if broker_flow.get("isAvailable") else 6.0  # transparent penalty when real broker flow missing
    dq_score += 10.0 if order_flow.get("isAvailable") else 2.0
    dq_score += 15.0 if len(relevant_news) > 0 else 5.0
    dq_score = round(_clamp(dq_score, 0.0, 100.0), 1)

    calibration = _compute_walk_forward_calibration(bars, benchmark_bars, composite_score)

    # Direction & Confidence Level (capped when real broker flow unavailable!)
    blocked = any(g["severity"] == "BLOCK" for g in hard_gates)
    if blocked:
        action_stance = "RISK_GATE_HOLD_OR_AVOID"
    elif composite_score >= 30.0 and agreement_pct >= 60.0:
        action_stance = "CONSTRUCTIVE_WATCH_BULLISH"
    elif composite_score <= -30.0 and agreement_pct >= 60.0:
        action_stance = "DEFENSIVE_DISTRIBUTION_ALERT"
    else:
        action_stance = "NEUTRAL_WAIT_CONFIRMATION"

    if blocked or dq_score < 50.0 or calibration.get("status") != "CALIBRATED":
        confidence_level = "LOW"
    elif broker_flow.get("isAvailable") and agreement_pct >= 75.0 and dq_score >= 80.0:
        confidence_level = "HIGH"
    elif agreement_pct >= 55.0 and dq_score >= 60.0:
        confidence_level = "MODERATE"
    else:
        confidence_level = "LOW"

    return {
        "compositeScore": composite_score,
        "direction": "BULLISH" if composite_score >= 18 else ("BEARISH" if composite_score <= -18 else "NEUTRAL"),
        "actionStance": action_stance,
        "dataQualityScore": dq_score,
        "signalAgreementPct": agreement_pct,
        "confidenceLevel": confidence_level,
        "factors": factors,
        "technicalDetail": tech,
        "conflicts": conflicts,
        "hardRiskGates": hard_gates,
        "isBlockedByRiskGate": blocked,
        "calibratedProbability": calibration,
    }


# ============================================================================
# 9. SINGLE-STOCK 360° & UNIVERSE SCANNER ENTRYPOINTS
# ============================================================================

def analyze_stock_smart_money(payload: Dict[str, Any]) -> Dict[str, Any]:
    asset = payload.get("asset") or {}
    symbol = str(asset.get("symbol") or payload.get("symbol") or "UNKNOWN").upper()
    bars = sorted(asset.get("prices") or payload.get("bars") or [], key=lambda x: str(x.get("date", "")))
    bench_bars = sorted(payload.get("benchmarkPrices") or [], key=lambda x: str(x.get("date", "")))
    broker_rows = payload.get("brokerFlowRows") or []
    order_rows = payload.get("orderFlowRows") or []
    raw_news = payload.get("newsItems") or []
    universe_symbols = payload.get("universeSymbols") or ([symbol] if symbol else [])
    sector_by_symbol = payload.get("sectorBySymbol") or {}

    ohlcv_audit = audit_ohlcv_quality(bars, symbol=symbol, reference_date=payload.get("referenceDate"))
    volume = compute_volume_analytics(bars)
    proxy = compute_bandarmology_proxy(bars)
    broker_flow = compute_broker_flow_analytics(broker_rows)
    order_flow = compute_order_flow_analytics(order_rows)
    shares_out = asset.get("sharesOutstanding")
    liquidity = compute_liquidity_and_rs(
        bars,
        benchmark_bars=bench_bars,
        shares_outstanding=float(shares_out) if shares_out else None,
    )

    analyzed_news = [
        analyze_single_news_item(n, universe_symbols=universe_symbols, sector_by_symbol=sector_by_symbol)
        for n in raw_news
    ]
    sym_news = [n for n in analyzed_news if (symbol in n["matchedSymbols"] or not n["matchedSymbols"])]
    dominant_polarity = "POSITIVE"
    if sym_news and _safe_mean([n["impactScore"] for n in sym_news]) < -5.0:
        dominant_polarity = "NEGATIVE"
    event_study = run_event_study(
        bars,
        benchmark_bars=bench_bars,
        event_dates=payload.get("eventDates"),
        polarity=dominant_polarity,
    )

    market_regime = payload.get("marketRegime") or classify_market_regimes(bars, benchmark_bars=bench_bars)
    fusion = compute_signal_fusion_and_calibration(
        symbol=symbol,
        bars=bars,
        benchmark_bars=bench_bars,
        ohlcv_audit=ohlcv_audit,
        volume=volume,
        proxy=proxy,
        broker_flow=broker_flow,
        order_flow=order_flow,
        liquidity=liquidity,
        news_items=sym_news,
        market_regime=market_regime,
        listing_status=str(asset.get("listingStatus") or "ACTIVE"),
    )
    availability = evaluate_data_availability(ohlcv_audit, broker_rows, order_rows, sym_news, bench_bars)

    latest_bar = bars[-1] if bars else {}
    prev_bar = bars[-2] if len(bars) >= 2 else latest_bar
    close_px = float(latest_bar.get("close", 0) or 0)
    prev_px = float(prev_bar.get("close", close_px) or close_px)
    chg_1d = ((close_px / prev_px) - 1.0) * 100.0 if prev_px > 0 else 0.0

    return {
        "symbol": symbol,
        "name": asset.get("name") or symbol,
        "sector": asset.get("sector") or "Lainnya",
        "price": {
            "close": round(close_px, 2),
            "change1dPct": round(chg_1d, 2),
            "date": str(latest_bar.get("date", ""))[:10] if latest_bar else None,
        },
        "dataAvailability": availability,
        "ohlcvAudit": ohlcv_audit,
        "volumeAnalytics": volume,
        "bandarmologyProxy": proxy,
        "brokerFlow": broker_flow,
        "orderFlowL2": order_flow,
        "liquidityAndRelativeStrength": liquidity,
        "newsCatalysts": sym_news[:12],
        "eventStudy": event_study,
        "marketRegime": {
            "currentRegime": market_regime.get("currentRegime"),
            "confidencePct": market_regime.get("confidencePct"),
            "hmmStressProbPct": market_regime.get("hmmStressProbPct"),
            "characteristics": market_regime.get("characteristics"),
        },
        "signalFusion": fusion,
    }


def analyze_universe_smart_money(payload: Dict[str, Any]) -> Dict[str, Any]:
    assets_list = payload.get("assets") or []
    bench_bars = sorted(payload.get("benchmarkPrices") or [], key=lambda x: str(x.get("date", "")))
    broker_by_symbol = payload.get("brokerFlowBySymbol") or {}
    order_by_symbol = payload.get("orderFlowBySymbol") or {}
    raw_news = payload.get("newsItems") or []
    rank_mode = str(payload.get("mode") or "COMPOSITE").upper()

    universe_symbols = [str(a.get("symbol", "")).upper() for a in assets_list if a.get("symbol")]
    sector_by_symbol = {str(a.get("symbol", "")).upper(): str(a.get("sector", "Lainnya")) for a in assets_list if a.get("symbol")}

    # Analyze news once across universe
    analyzed_news = [
        analyze_single_news_item(n, universe_symbols=universe_symbols, sector_by_symbol=sector_by_symbol)
        for n in raw_news
    ]

    market_regime = classify_market_regimes(bench_bars if len(bench_bars) >= 20 else (assets_list[0].get("prices") if assets_list else []), benchmark_bars=bench_bars)

    rows: List[Dict[str, Any]] = []
    sector_buckets: Dict[str, List[Dict[str, Any]]] = {}

    for a in assets_list:
        sym = str(a.get("symbol") or "").upper()
        if not sym:
            continue
        bars = sorted(a.get("prices") or [], key=lambda x: str(x.get("date", "")))
        ohlcv_audit = audit_ohlcv_quality(bars, symbol=sym, reference_date=payload.get("referenceDate"))
        vol = compute_volume_analytics(bars)
        prx = compute_bandarmology_proxy(bars)
        brk = compute_broker_flow_analytics(broker_by_symbol.get(sym) or [])
        ord_f = compute_order_flow_analytics(order_by_symbol.get(sym) or [])
        shares_out = a.get("sharesOutstanding")
        liq = compute_liquidity_and_rs(
            bars,
            benchmark_bars=bench_bars,
            shares_outstanding=float(shares_out) if shares_out else None,
        )
        sym_news = [n for n in analyzed_news if (sym in n["matchedSymbols"] or not n["matchedSymbols"])]
        fus = compute_signal_fusion_and_calibration(
            symbol=sym,
            bars=bars,
            benchmark_bars=bench_bars,
            ohlcv_audit=ohlcv_audit,
            volume=vol,
            proxy=prx,
            broker_flow=brk,
            order_flow=ord_f,
            liquidity=liq,
            news_items=sym_news,
            market_regime=market_regime,
            listing_status=str(a.get("listingStatus") or "ACTIVE"),
        )

        last_b = bars[-1] if bars else {}
        prev_b = bars[-2] if len(bars) >= 2 else last_b
        c_px = float(last_b.get("close", 0) or 0)
        p_px = float(prev_b.get("close", c_px) or c_px)
        chg1d = ((c_px / p_px) - 1.0) * 100.0 if p_px > 0 else 0.0
        sec_name = str(a.get("sector") or "Lainnya")

        news_sc = _safe_mean([float(n["impactScore"]) for n in sym_news if sym in n["matchedSymbols"]], 0.0)

        entry = {
            "symbol": sym,
            "name": a.get("name") or sym,
            "sector": sec_name,
            "close": round(c_px, 2),
            "change1dPct": round(chg1d, 2),
            "rvol20": vol.get("rvol20"),
            "volumeZScore20": vol.get("volumeZScore20"),
            "anomalyClass": vol.get("anomalyClass"),
            "vwapSignal": vol.get("vwapSignal"),
            "clv": vol.get("clv"),
            "adv20ValueIdr": liq.get("adv20ValueIdr"),
            "liquidityScore": liq.get("liquidityScore"),
            "liquidityClass": liq.get("liquidityClass"),
            "rs20dPct": liq.get("rs20dPct"),
            "proxyScore": prx.get("proxyScore"),
            "proxyClassification": prx.get("classification"),
            "divergencePattern": prx.get("divergencePattern"),
            "absorptionDetected": prx.get("absorptionDetected"),
            "brokerFlowStatus": brk.get("status"),
            "brokerFlowScore": brk.get("score"),
            "orderFlowStatus": ord_f.get("status"),
            "compositeScore": fus.get("compositeScore"),
            "direction": fus.get("direction"),
            "actionStance": fus.get("actionStance"),
            "dataQualityScore": fus.get("dataQualityScore"),
            "signalAgreementPct": fus.get("signalAgreementPct"),
            "confidenceLevel": fus.get("confidenceLevel"),
            "probPositive5DPct": fus.get("calibratedProbability", {}).get("probPositive5DPct"),
            "newsImpactScore": round(news_sc, 1),
            "isBlockedByRiskGate": fus.get("isBlockedByRiskGate"),
            "hardRiskGatesCount": len(fus.get("hardRiskGates") or []),
            "conflictsCount": len(fus.get("conflicts") or []),
        }
        rows.append(entry)
        sector_buckets.setdefault(sec_name, []).append(entry)

    # Sector summary & peer percentile
    sector_summary = []
    for sec_name, members in sector_buckets.items():
        members_sorted = sorted(members, key=lambda m: m.get("rs20dPct") or -999.0)
        m_len = max(1, len(members_sorted))
        for idx, m in enumerate(members_sorted):
            m["sectorRsPercentile"] = round(((idx + 1) / m_len) * 100.0, 0)
        sector_summary.append({
            "sector": sec_name,
            "stockCount": len(members),
            "avgCompositeScore": round(_safe_mean([float(m.get("compositeScore") or 0) for m in members]), 1),
            "avgProxyScore": round(_safe_mean([float(m.get("proxyScore") or 0) for m in members]), 1),
            "avgRs20dPct": round(_safe_mean([float(m.get("rs20dPct") or 0) for m in members]), 2),
            "avgRvol20": round(_safe_mean([float(m.get("rvol20") or 1) for m in members]), 2),
            "accumulatingCount": sum(1 for m in members if float(m.get("proxyScore") or 0) >= 20),
            "unusualVolumeCount": sum(1 for m in members if m.get("anomalyClass") in ("Unusual", "Extreme")),
        })
    sector_summary.sort(key=lambda s: s["avgCompositeScore"], reverse=True)

    # Rank according to selected mode
    def _sort_key(r: Dict[str, Any]) -> float:
        if rank_mode == "ACCUMULATION_PROXY":
            return float(r.get("proxyScore") or -999)
        if rank_mode == "VOLUME_ANOMALY":
            return float(r.get("rvol20") or 0) * 20.0 + float(r.get("volumeZScore20") or 0) * 10.0
        if rank_mode == "NEWS_CATALYST":
            return abs(float(r.get("newsImpactScore") or 0))
        if rank_mode == "RELATIVE_STRENGTH":
            return float(r.get("rs20dPct") or -999)
        if rank_mode == "RISK_ADJUSTED":
            sc = float(r.get("compositeScore") or 0)
            liq_b = float(r.get("liquidityScore") or 0) * 0.25
            gate_pen = -60.0 if r.get("isBlockedByRiskGate") else 0.0
            return sc + liq_b + gate_pen
        return float(r.get("compositeScore") or -999)

    rows.sort(key=_sort_key, reverse=True)

    return {
        "mode": rank_mode,
        "universeCount": len(rows),
        "marketRegime": {
            "currentRegime": market_regime.get("currentRegime"),
            "confidencePct": market_regime.get("confidencePct"),
            "hmmCalmProbPct": market_regime.get("hmmCalmProbPct"),
            "hmmStressProbPct": market_regime.get("hmmStressProbPct"),
            "characteristics": market_regime.get("characteristics"),
            "suitableStrategies": market_regime.get("suitableStrategies"),
            "riskyStrategies": market_regime.get("riskyStrategies"),
        },
        "sectorIntelligence": sector_summary,
        "rankings": rows,
        "newsCatalog": analyzed_news[:20],
        "dataAvailabilitySummary": {
            "ohlcvAvailableCount": len(rows),
            "realBrokerFlowCount": sum(1 for r in rows if r.get("brokerFlowStatus") == "AVAILABLE"),
            "realOrderBookL2Count": sum(1 for r in rows if r.get("orderFlowStatus") == "AVAILABLE"),
            "accumulationProxyCount": sum(1 for r in rows if r.get("proxyScore") is not None),
        },
    }
