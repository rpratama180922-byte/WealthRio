#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Technical Indicator Engine (Single Source of Truth)
Supports Trend, Momentum, Volatility, and Volume indicators with strict anti-lookahead
semantics and explicit warmup period calculation.
"""

import math
from typing import Any, Dict, List, Optional, Tuple


INDICATOR_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "code": "SMA",
        "name": "Simple Moving Average (SMA)",
        "category": "TREND",
        "overlay": True,
        "formula": "SMA_t = (1/N) * sum(Close_{t-N+1..t})",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "EMA",
        "name": "Exponential Moving Average (EMA)",
        "category": "TREND",
        "overlay": True,
        "formula": "EMA_t = Close_t * k + EMA_{t-1} * (1 - k), k = 2/(N+1)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "WMA",
        "name": "Weighted Moving Average (WMA)",
        "category": "TREND",
        "overlay": True,
        "formula": "WMA_t = sum(j * Close_{t-N+j}) / (N*(N+1)/2)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "VWMA",
        "name": "Volume-Weighted Moving Average (VWMA)",
        "category": "TREND",
        "overlay": True,
        "formula": "VWMA_t = sum(Close_i * Volume_i) / sum(Volume_i)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "ADX",
        "name": "Average Directional Index (ADX / +DI / -DI)",
        "category": "TREND",
        "overlay": False,
        "formula": "DX = 100 * |+DI - -DI| / (+DI + -DI); ADX = Wilder(DX, N)",
        "defaultParams": {"period": 14},
        "fields": ["adx", "plus_di", "minus_di"],
    },
    {
        "code": "SUPERTREND",
        "name": "Supertrend",
        "category": "TREND",
        "overlay": True,
        "formula": "HL2 +/- Multiplier * ATR(N) trailing band",
        "defaultParams": {"period": 10, "multiplier": 3.0},
        "fields": ["supertrend", "direction"],
    },
    {
        "code": "DONCHIAN",
        "name": "Donchian Channels",
        "category": "TREND",
        "overlay": True,
        "formula": "Upper = max(High_N), Lower = min(Low_N), Mid = (Upper+Lower)/2",
        "defaultParams": {"period": 20},
        "fields": ["upper", "middle", "lower"],
    },
    {
        "code": "ICHIMOKU",
        "name": "Ichimoku Cloud",
        "category": "TREND",
        "overlay": True,
        "formula": "Tenkan(9), Kijun(26), Senkou A/B (shifted forward 26)",
        "defaultParams": {"tenkan": 9, "kijun": 26, "senkou_b": 52},
        "fields": ["tenkan", "kijun", "senkou_a", "senkou_b"],
    },
    {
        "code": "PSAR",
        "name": "Parabolic SAR",
        "category": "TREND",
        "overlay": True,
        "formula": "SAR_{t+1} = SAR_t + AF * (EP - SAR_t)",
        "defaultParams": {"step": 0.02, "max_step": 0.2},
        "fields": ["psar", "trend"],
    },
    {
        "code": "RSI",
        "name": "Relative Strength Index (RSI)",
        "category": "MOMENTUM",
        "overlay": False,
        "formula": "RSI = 100 - 100 / (1 + AvgGain(N)/AvgLoss(N))",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "MACD",
        "name": "MACD (12, 26, 9)",
        "category": "MOMENTUM",
        "overlay": False,
        "formula": "MACD = EMA(Fast)-EMA(Slow); Signal = EMA(MACD, Sig)",
        "defaultParams": {"fast": 12, "slow": 26, "signal": 9},
        "fields": ["macd", "signal", "histogram"],
    },
    {
        "code": "STOCHASTIC",
        "name": "Stochastic Oscillator (%K / %D)",
        "category": "MOMENTUM",
        "overlay": False,
        "formula": "%K = 100*(Close-Low_N)/(High_N-Low_N); %D = SMA(%K, D)",
        "defaultParams": {"kPeriod": 14, "dPeriod": 3},
        "fields": ["k", "d"],
    },
    {
        "code": "CCI",
        "name": "Commodity Channel Index (CCI)",
        "category": "MOMENTUM",
        "overlay": False,
        "formula": "CCI = (TP - SMA(TP, N)) / (0.015 * MeanDev(TP, N))",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "WILLIAMS_R",
        "name": "Williams %R",
        "category": "MOMENTUM",
        "overlay": False,
        "formula": "%R = -100 * (High_N - Close) / (High_N - Low_N)",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "ROC",
        "name": "Rate of Change (ROC)",
        "category": "MOMENTUM",
        "overlay": False,
        "formula": "ROC_t = ((Close_t - Close_{t-N}) / Close_{t-N}) * 100",
        "defaultParams": {"period": 12},
        "fields": ["value"],
    },
    {
        "code": "ATR",
        "name": "Average True Range (ATR)",
        "category": "VOLATILITY",
        "overlay": False,
        "formula": "TR = max(H-L, |H-C_{t-1}|, |L-C_{t-1}|); ATR = Wilder(TR, N)",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "BOLLINGER",
        "name": "Bollinger Bands (BB)",
        "category": "VOLATILITY",
        "overlay": True,
        "formula": "Mid = SMA(N); Upper/Lower = Mid +/- k * StdDev(N)",
        "defaultParams": {"period": 20, "stdDev": 2.0},
        "fields": ["upper", "middle", "lower", "bandwidth"],
    },
    {
        "code": "KELTNER",
        "name": "Keltner Channels",
        "category": "VOLATILITY",
        "overlay": True,
        "formula": "Mid = EMA(N); Upper/Lower = Mid +/- M * ATR(N)",
        "defaultParams": {"period": 20, "multiplier": 2.0},
        "fields": ["upper", "middle", "lower"],
    },
    {
        "code": "HISTORICAL_VOL",
        "name": "Historical Volatility (Annualized %)",
        "category": "VOLATILITY",
        "overlay": False,
        "formula": "HV = StdDev(ln(C_t/C_{t-1}), N) * sqrt(252) * 100",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "STDDEV",
        "name": "Rolling Standard Deviation",
        "category": "VOLATILITY",
        "overlay": False,
        "formula": "StdDev(Close, N)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "OBV",
        "name": "On-Balance Volume (OBV)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "OBV_t = OBV_{t-1} + sign(Close_t - Close_{t-1}) * Volume_t",
        "defaultParams": {},
        "fields": ["value"],
    },
    {
        "code": "VWAP",
        "name": "Rolling VWAP",
        "category": "VOLUME",
        "overlay": True,
        "formula": "VWAP_t = sum(TP_i * Vol_i) / sum(Vol_i)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "VMA",
        "name": "Volume Moving Average (VMA)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "VMA_t = SMA(Volume, N)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "RVOL",
        "name": "Relative Volume Spike (RVOL)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "RVOL_t = Volume_t / VMA_{t-1}(N)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "MFI",
        "name": "Money Flow Index (MFI)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "MFI = 100 - 100 / (1 + PosMF(N)/NegMF(N))",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "ADL",
        "name": "Accumulation / Distribution Line (A/D)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "ADL_t = ADL_{t-1} + ((2C - H - L)/(H - L)) * Vol_t",
        "defaultParams": {"period": 20},
        "fields": ["value", "ma"],
    },
    {
        "code": "CMF",
        "name": "Chaikin Money Flow (CMF)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "CMF_t = sum(MFM_i * Vol_i, N) / sum(Vol_i, N)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "OBV_MA",
        "name": "OBV & Moving Average Signal",
        "category": "VOLUME",
        "overlay": False,
        "formula": "OBV_t dan SMA(OBV, N) + Ratio Deviasi",
        "defaultParams": {"period": 20},
        "fields": ["obv", "ma", "slope"],
    },
    {
        "code": "VSA_RATIO",
        "name": "VSA Effort-vs-Result Ratio",
        "category": "VOLUME",
        "overlay": False,
        "formula": "VSA = RVOL_t / max(0.2, |Close_t - Open_t| / ATR(N))",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "ZSCORE",
        "name": "Rolling Price Z-Score (Mean Reversion)",
        "category": "STATISTICAL",
        "overlay": False,
        "formula": "Z_t = (Close_t - SMA_t(N)) / StdDev_t(N)",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "KALMAN_PRICE",
        "name": "Kalman-Smoothed Trend & Residual",
        "category": "STATISTICAL",
        "overlay": True,
        "formula": "K_t = K_{t-1} + G_t * (Close_t - K_{t-1})",
        "defaultParams": {"period": 20},
        "fields": ["value", "residual_pct"],
    },
    {
        "code": "AUTOCORR",
        "name": "Lag-1 Return Autocorrelation",
        "category": "STATISTICAL",
        "overlay": False,
        "formula": "Corr(r_t, r_{t-1}) pada jendela N bar",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "VELOCITY",
        "name": "Price Velocity (Newtonian Momentum %)",
        "category": "PHYSICS",
        "overlay": False,
        "formula": "v_t = ((Close_t - Close_{t-N}) / Close_{t-N}) / N * 100",
        "defaultParams": {"period": 10},
        "fields": ["value"],
    },
    {
        "code": "ACCELERATION",
        "name": "Price Acceleration (Second Derivative)",
        "category": "PHYSICS",
        "overlay": False,
        "formula": "a_t = Velocity_t - Velocity_{t-N}",
        "defaultParams": {"period": 10},
        "fields": ["value"],
    },
    {
        "code": "PARKINSON_VOL",
        "name": "Parkinson High-Low Volatility (%)",
        "category": "VOLATILITY",
        "overlay": False,
        "formula": "sqrt((1 / (4*N*ln(2))) * sum(ln(H/L)^2)) * sqrt(252)*100",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "VOLATILITY_RATIO",
        "name": "ATR Compression / Expansion Ratio",
        "category": "VOLATILITY",
        "overlay": False,
        "formula": "VolRatio = ATR(N_short) / ATR(N_long)",
        "defaultParams": {"period": 10},
        "fields": ["value"],
    },
    {
        "code": "ENTROPY",
        "name": "Shannon Entropy (Market Disorder Bits)",
        "category": "INFORMATION",
        "overlay": False,
        "formula": "H = -sum(p_i * log2(p_i)) atas bin return jendela N",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "HURST",
        "name": "Hurst Exponent (R/S Fractal Persistence)",
        "category": "INFORMATION",
        "overlay": False,
        "formula": "H = log(R/S) / log(N) (>0.55 Trending, <0.45 Mean-Reverting)",
        "defaultParams": {"period": 40},
        "fields": ["value"],
    },
    {
        "code": "SNR",
        "name": "Trend Signal-to-Noise Ratio (SNR)",
        "category": "INFORMATION",
        "overlay": False,
        "formula": "SNR = |Close_t - Close_{t-N}| / sum(|Close_i - Close_{i-1}|)",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "CLV",
        "name": "Closing Location Value (CLV Proxy)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "CLV = ((Close - Low) - (High - Close)) / (High - Low)",
        "defaultParams": {"period": 5},
        "fields": ["value", "ma"],
    },
    {
        "code": "VOL_ZSCORE",
        "name": "Volume Z-Score (Anomaly Detector)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "VolZ = (Volume_t - VMA_{t-1}(N)) / StdDev(Volume_{t-N..t-1})",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
    {
        "code": "EOM",
        "name": "Ease of Movement (Arms EOM)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "EOM = SMA(((H+L)/2 - (H_{t-1}+L_{t-1})/2) / (Vol / (H-L)), N)",
        "defaultParams": {"period": 14},
        "fields": ["value"],
    },
    {
        "code": "VWAP_DIST",
        "name": "Price Distance from Rolling VWAP (%)",
        "category": "VOLUME",
        "overlay": False,
        "formula": "VWAP_Dist% = ((Close - VWAP(N)) / VWAP(N)) * 100",
        "defaultParams": {"period": 20},
        "fields": ["value"],
    },
]


def _clamp_int(val: Any, default: int, lo: int = 1, hi: int = 500) -> int:
    try:
        v = int(round(float(val)))
        return max(lo, min(hi, v))
    except (TypeError, ValueError):
        return default


def _clamp_float(val: Any, default: float, lo: float = 0.001, hi: float = 100.0) -> float:
    try:
        v = float(val)
        if not math.isfinite(v):
            return default
        return max(lo, min(hi, v))
    except (TypeError, ValueError):
        return default


def sma_series(values: List[float], period: int) -> List[Optional[float]]:
    n = len(values)
    out: List[Optional[float]] = [None] * n
    if period <= 0 or n < period:
        return out
    rolling = sum(values[:period])
    out[period - 1] = rolling / period
    for i in range(period, n):
        rolling += values[i] - values[i - period]
        out[i] = rolling / period
    return out


def ema_series(values: List[float], period: int) -> List[Optional[float]]:
    n = len(values)
    out: List[Optional[float]] = [None] * n
    if period <= 0 or n < period:
        return out
    k = 2.0 / (period + 1.0)
    seed = sum(values[:period]) / period
    out[period - 1] = seed
    prev = seed
    for i in range(period, n):
        prev = values[i] * k + prev * (1.0 - k)
        out[i] = prev
    return out


def wma_series(values: List[float], period: int) -> List[Optional[float]]:
    n = len(values)
    out: List[Optional[float]] = [None] * n
    if period <= 0 or n < period:
        return out
    denom = period * (period + 1) / 2.0
    for i in range(period - 1, n):
        acc = 0.0
        for j in range(period):
            acc += (j + 1) * values[i - period + 1 + j]
        out[i] = acc / denom
    return out


def vwma_series(closes: List[float], volumes: List[float], period: int) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if period <= 0 or n < period:
        return out
    for i in range(period - 1, n):
        pv = 0.0
        vs = 0.0
        for j in range(i - period + 1, i + 1):
            v = max(0.0, volumes[j])
            pv += closes[j] * v
            vs += v
        out[i] = (pv / vs) if vs > 0 else closes[i]
    return out


def rsi_series(closes: List[float], period: int = 14) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if period <= 1 or n <= period:
        return out
    gains = 0.0
    losses = 0.0
    for i in range(1, period + 1):
        diff = closes[i] - closes[i - 1]
        if diff >= 0:
            gains += diff
        else:
            losses += abs(diff)
    avg_gain = gains / period
    avg_loss = losses / period
    out[period] = 100.0 if avg_loss == 0 else (100.0 - 100.0 / (1.0 + avg_gain / avg_loss))
    for i in range(period + 1, n):
        diff = closes[i] - closes[i - 1]
        g = diff if diff > 0 else 0.0
        l = abs(diff) if diff < 0 else 0.0
        avg_gain = (avg_gain * (period - 1) + g) / period
        avg_loss = (avg_loss * (period - 1) + l) / period
        out[i] = 100.0 if avg_loss == 0 else (100.0 - 100.0 / (1.0 + avg_gain / avg_loss))
    return out


def macd_series(
    closes: List[float], fast: int = 12, slow: int = 26, signal: int = 9
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    ef = ema_series(closes, fast)
    es = ema_series(closes, slow)
    macd_line: List[Optional[float]] = [None] * n
    valid_vals: List[float] = []
    valid_idxs: List[int] = []
    for i in range(n):
        if ef[i] is not None and es[i] is not None:
            v = ef[i] - es[i]  # type: ignore[operator]
            macd_line[i] = v
            valid_vals.append(v)
            valid_idxs.append(i)
    sig_line: List[Optional[float]] = [None] * n
    hist_line: List[Optional[float]] = [None] * n
    sig_compact = ema_series(valid_vals, signal)
    for k, idx in enumerate(valid_idxs):
        if sig_compact[k] is not None and macd_line[idx] is not None:
            sig_line[idx] = sig_compact[k]
            hist_line[idx] = macd_line[idx] - sig_compact[k]  # type: ignore[operator]
    return {"macd": macd_line, "signal": sig_line, "histogram": hist_line}


def atr_series(
    highs: List[float], lows: List[float], closes: List[float], period: int = 14
) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if period <= 1 or n <= period:
        return out
    trs: List[float] = [highs[0] - lows[0]]
    for i in range(1, n):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)
    first = sum(trs[1 : period + 1]) / period
    out[period] = first
    prev = first
    for i in range(period + 1, n):
        prev = (prev * (period - 1) + trs[i]) / period
        out[i] = prev
    return out


def adx_series(
    highs: List[float], lows: List[float], closes: List[float], period: int = 14
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    adx_out: List[Optional[float]] = [None] * n
    pdi_out: List[Optional[float]] = [None] * n
    mdi_out: List[Optional[float]] = [None] * n
    if n < period * 2 + 1:
        return {"adx": adx_out, "plus_di": pdi_out, "minus_di": mdi_out}

    tr_list: List[float] = [0.0] * n
    pdm_list: List[float] = [0.0] * n
    mdm_list: List[float] = [0.0] * n
    for i in range(1, n):
        up_move = highs[i] - highs[i - 1]
        down_move = lows[i - 1] - lows[i]
        pdm_list[i] = up_move if (up_move > down_move and up_move > 0) else 0.0
        mdm_list[i] = down_move if (down_move > up_move and down_move > 0) else 0.0
        tr_list[i] = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )

    tr_sm = sum(tr_list[1 : period + 1])
    pdm_sm = sum(pdm_list[1 : period + 1])
    mdm_sm = sum(mdm_list[1 : period + 1])
    dx_list: List[Optional[float]] = [None] * n

    for i in range(period, n):
        if i > period:
            tr_sm = tr_sm - (tr_sm / period) + tr_list[i]
            pdm_sm = pdm_sm - (pdm_sm / period) + pdm_list[i]
            mdm_sm = mdm_sm - (mdm_sm / period) + mdm_list[i]
        pdi = (100.0 * pdm_sm / tr_sm) if tr_sm > 0 else 0.0
        mdi = (100.0 * mdm_sm / tr_sm) if tr_sm > 0 else 0.0
        pdi_out[i] = pdi
        mdi_out[i] = mdi
        denom = pdi + mdi
        dx_list[i] = (100.0 * abs(pdi - mdi) / denom) if denom > 0 else 0.0

    start_adx = period * 2 - 1
    dx_vals = [dx_list[k] for k in range(period, start_adx + 1) if dx_list[k] is not None]
    if len(dx_vals) == period:
        adx_val = sum(dx_vals) / period  # type: ignore[arg-type]
        adx_out[start_adx] = adx_val
        for i in range(start_adx + 1, n):
            dx = dx_list[i] or 0.0
            adx_val = (adx_val * (period - 1) + dx) / period
            adx_out[i] = adx_val

    return {"adx": adx_out, "plus_di": pdi_out, "minus_di": mdi_out}


def supertrend_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    period: int = 10,
    multiplier: float = 3.0,
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    st_out: List[Optional[float]] = [None] * n
    dir_out: List[Optional[float]] = [None] * n
    atrs = atr_series(highs, lows, closes, period)
    final_upper: List[float] = [0.0] * n
    final_lower: List[float] = [0.0] * n
    trend = 1.0

    for i in range(n):
        atr_v = atrs[i]
        if atr_v is None:
            continue
        hl2 = (highs[i] + lows[i]) / 2.0
        basic_upper = hl2 + multiplier * atr_v
        basic_lower = hl2 - multiplier * atr_v
        if i == 0 or atrs[i - 1] is None:
            final_upper[i] = basic_upper
            final_lower[i] = basic_lower
            trend = 1.0 if closes[i] >= basic_lower else -1.0
        else:
            final_upper[i] = (
                basic_upper
                if (basic_upper < final_upper[i - 1] or closes[i - 1] > final_upper[i - 1])
                else final_upper[i - 1]
            )
            final_lower[i] = (
                basic_lower
                if (basic_lower > final_lower[i - 1] or closes[i - 1] < final_lower[i - 1])
                else final_lower[i - 1]
            )
            if trend == 1.0 and closes[i] < final_lower[i]:
                trend = -1.0
            elif trend == -1.0 and closes[i] > final_upper[i]:
                trend = 1.0
        dir_out[i] = trend
        st_out[i] = final_lower[i] if trend == 1.0 else final_upper[i]

    return {"supertrend": st_out, "direction": dir_out}


def donchian_series(
    highs: List[float], lows: List[float], period: int = 20
) -> Dict[str, List[Optional[float]]]:
    n = len(highs)
    upper: List[Optional[float]] = [None] * n
    lower: List[Optional[float]] = [None] * n
    mid: List[Optional[float]] = [None] * n
    if n < period or period <= 0:
        return {"upper": upper, "middle": mid, "lower": lower}
    for i in range(period - 1, n):
        hi = max(highs[i - period + 1 : i + 1])
        lo = min(lows[i - period + 1 : i + 1])
        upper[i] = hi
        lower[i] = lo
        mid[i] = (hi + lo) / 2.0
    return {"upper": upper, "middle": mid, "lower": lower}


def ichimoku_series(
    highs: List[float],
    lows: List[float],
    tenkan_p: int = 9,
    kijun_p: int = 26,
    senkou_b_p: int = 52,
) -> Dict[str, List[Optional[float]]]:
    n = len(highs)
    tenkan: List[Optional[float]] = [None] * n
    kijun: List[Optional[float]] = [None] * n
    senkou_a: List[Optional[float]] = [None] * n
    senkou_b: List[Optional[float]] = [None] * n

    for i in range(n):
        if i >= tenkan_p - 1:
            tenkan[i] = (max(highs[i - tenkan_p + 1 : i + 1]) + min(lows[i - tenkan_p + 1 : i + 1])) / 2.0
        if i >= kijun_p - 1:
            kijun[i] = (max(highs[i - kijun_p + 1 : i + 1]) + min(lows[i - kijun_p + 1 : i + 1])) / 2.0
        # Evaluate cloud aligned without look-ahead (at bar i, compare against cloud formed kijun_p bars earlier)
        src_idx = i - kijun_p
        if src_idx >= 0 and tenkan[src_idx] is not None and kijun[src_idx] is not None:
            senkou_a[i] = (tenkan[src_idx] + kijun[src_idx]) / 2.0  # type: ignore[operator]
        if src_idx >= senkou_b_p - 1:
            senkou_b[i] = (
                max(highs[src_idx - senkou_b_p + 1 : src_idx + 1])
                + min(lows[src_idx - senkou_b_p + 1 : src_idx + 1])
            ) / 2.0

    return {"tenkan": tenkan, "kijun": kijun, "senkou_a": senkou_a, "senkou_b": senkou_b}


def psar_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    step: float = 0.02,
    max_step: float = 0.2,
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    psar_out: List[Optional[float]] = [None] * n
    trend_out: List[Optional[float]] = [None] * n
    if n < 2:
        return {"psar": psar_out, "trend": trend_out}

    bull = closes[1] >= closes[0]
    af = step
    ep = highs[0] if bull else lows[0]
    sar = lows[0] if bull else highs[0]
    psar_out[0] = sar
    trend_out[0] = 1.0 if bull else -1.0

    for i in range(1, n):
        sar = sar + af * (ep - sar)
        if bull:
            if i >= 2:
                sar = min(sar, lows[i - 1], lows[i - 2])
            else:
                sar = min(sar, lows[i - 1])
            if lows[i] < sar:
                bull = False
                sar = ep
                ep = lows[i]
                af = step
            else:
                if highs[i] > ep:
                    ep = highs[i]
                    af = min(max_step, af + step)
        else:
            if i >= 2:
                sar = max(sar, highs[i - 1], highs[i - 2])
            else:
                sar = max(sar, highs[i - 1])
            if highs[i] > sar:
                bull = True
                sar = ep
                ep = highs[i]
                af = step
            else:
                if lows[i] < ep:
                    ep = lows[i]
                    af = min(max_step, af + step)
        psar_out[i] = sar
        trend_out[i] = 1.0 if bull else -1.0

    return {"psar": psar_out, "trend": trend_out}


def bollinger_series(
    closes: List[float], period: int = 20, std_dev: float = 2.0
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    mid = sma_series(closes, period)
    upper: List[Optional[float]] = [None] * n
    lower: List[Optional[float]] = [None] * n
    bw: List[Optional[float]] = [None] * n
    for i in range(period - 1, n):
        m = mid[i]
        if m is None:
            continue
        window = closes[i - period + 1 : i + 1]
        var = sum((x - m) ** 2 for x in window) / period
        sd = math.sqrt(var)
        upper[i] = m + std_dev * sd
        lower[i] = m - std_dev * sd
        bw[i] = ((upper[i] - lower[i]) / m) * 100.0 if m > 0 else 0.0  # type: ignore[operator]
    return {"upper": upper, "middle": mid, "lower": lower, "bandwidth": bw}


def keltner_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    period: int = 20,
    multiplier: float = 2.0,
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    mid = ema_series(closes, period)
    atrs = atr_series(highs, lows, closes, period)
    upper: List[Optional[float]] = [None] * n
    lower: List[Optional[float]] = [None] * n
    for i in range(n):
        if mid[i] is not None and atrs[i] is not None:
            upper[i] = mid[i] + multiplier * atrs[i]  # type: ignore[operator]
            lower[i] = mid[i] - multiplier * atrs[i]  # type: ignore[operator]
    return {"upper": upper, "middle": mid, "lower": lower}


def stochastic_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    k_period: int = 14,
    d_period: int = 3,
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    k_line: List[Optional[float]] = [None] * n
    for i in range(k_period - 1, n):
        hi = max(highs[i - k_period + 1 : i + 1])
        lo = min(lows[i - k_period + 1 : i + 1])
        k_line[i] = ((closes[i] - lo) / (hi - lo)) * 100.0 if hi > lo else 50.0
    d_line: List[Optional[float]] = [None] * n
    for i in range(k_period - 1 + d_period - 1, n):
        vals = [k_line[j] for j in range(i - d_period + 1, i + 1) if k_line[j] is not None]
        if len(vals) == d_period:
            d_line[i] = sum(vals) / d_period  # type: ignore[arg-type]
    return {"k": k_line, "d": d_line}


def cci_series(
    highs: List[float], lows: List[float], closes: List[float], period: int = 20
) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    tp = [(highs[i] + lows[i] + closes[i]) / 3.0 for i in range(n)]
    tp_sma = sma_series(tp, period)
    for i in range(period - 1, n):
        m = tp_sma[i]
        if m is None:
            continue
        md = sum(abs(tp[j] - m) for j in range(i - period + 1, i + 1)) / period
        out[i] = (tp[i] - m) / (0.015 * md) if md > 1e-12 else 0.0
    return out


def williams_r_series(
    highs: List[float], lows: List[float], closes: List[float], period: int = 14
) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    for i in range(period - 1, n):
        hi = max(highs[i - period + 1 : i + 1])
        lo = min(lows[i - period + 1 : i + 1])
        out[i] = (-100.0 * (hi - closes[i]) / (hi - lo)) if hi > lo else -50.0
    return out


def roc_series(closes: List[float], period: int = 12) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    for i in range(period, n):
        prev = closes[i - period]
        out[i] = ((closes[i] - prev) / prev) * 100.0 if prev > 0 else 0.0
    return out


def historical_vol_series(closes: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    log_rets: List[Optional[float]] = [None] * n
    for i in range(1, n):
        if closes[i] > 0 and closes[i - 1] > 0:
            log_rets[i] = math.log(closes[i] / closes[i - 1])
    for i in range(period, n):
        win = [log_rets[j] for j in range(i - period + 1, i + 1) if log_rets[j] is not None]
        if len(win) >= 2:
            m = sum(win) / len(win)  # type: ignore[arg-type]
            var = sum((x - m) ** 2 for x in win) / (len(win) - 1)  # type: ignore[operator]
            out[i] = math.sqrt(var) * math.sqrt(252.0) * 100.0
    return out


def stddev_series(closes: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    for i in range(period - 1, n):
        win = closes[i - period + 1 : i + 1]
        m = sum(win) / period
        var = sum((x - m) ** 2 for x in win) / max(1, period - 1)
        out[i] = math.sqrt(var)
    return out


def obv_series(closes: List[float], volumes: List[float]) -> List[Optional[float]]:
    n = len(closes)
    if n == 0:
        return []
    out: List[Optional[float]] = [0.0] * n
    cur = 0.0
    for i in range(1, n):
        if closes[i] > closes[i - 1]:
            cur += volumes[i]
        elif closes[i] < closes[i - 1]:
            cur -= volumes[i]
        out[i] = cur
    return out


def vwap_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    volumes: List[float],
    period: int = 20,
) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    tp = [(highs[i] + lows[i] + closes[i]) / 3.0 for i in range(n)]
    for i in range(period - 1, n):
        pv = 0.0
        vs = 0.0
        for j in range(i - period + 1, i + 1):
            v = max(0.0, volumes[j])
            pv += tp[j] * v
            vs += v
        out[i] = (pv / vs) if vs > 0 else tp[i]
    return out


def rvol_series(volumes: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(volumes)
    vma = sma_series(volumes, period)
    out: List[Optional[float]] = [None] * n
    for i in range(period, n):
        base = vma[i - 1]
        out[i] = (volumes[i] / base) if (base and base > 0) else 1.0
    return out


def mfi_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    volumes: List[float],
    period: int = 14,
) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if n <= period:
        return out
    tp = [(highs[i] + lows[i] + closes[i]) / 3.0 for i in range(n)]
    pos_mf = [0.0] * n
    neg_mf = [0.0] * n
    for i in range(1, n):
        raw_mf = tp[i] * max(0.0, volumes[i])
        if tp[i] > tp[i - 1]:
            pos_mf[i] = raw_mf
        elif tp[i] < tp[i - 1]:
            neg_mf[i] = raw_mf
    for i in range(period, n):
        p_sum = sum(pos_mf[i - period + 1 : i + 1])
        n_sum = sum(neg_mf[i - period + 1 : i + 1])
        if n_sum <= 1e-12:
            out[i] = 100.0
        else:
            mfr = p_sum / n_sum
            out[i] = 100.0 - (100.0 / (1.0 + mfr))
    return out


def adl_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    volumes: List[float],
    period: int = 20,
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    adl: List[Optional[float]] = [0.0] * n
    cum = 0.0
    for i in range(n):
        rng = highs[i] - lows[i]
        mfm = (((closes[i] - lows[i]) - (highs[i] - closes[i])) / rng) if rng > 1e-12 else 0.0
        cum += mfm * max(0.0, volumes[i])
        adl[i] = cum
    ma = sma_series([float(x or 0.0) for x in adl], period)
    return {"value": adl, "ma": ma}


def cmf_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    volumes: List[float],
    period: int = 20,
) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if n < period:
        return out
    mfv = [0.0] * n
    for i in range(n):
        rng = highs[i] - lows[i]
        mfm = (((closes[i] - lows[i]) - (highs[i] - closes[i])) / rng) if rng > 1e-12 else 0.0
        mfv[i] = mfm * max(0.0, volumes[i])
    for i in range(period - 1, n):
        vs = sum(max(0.0, volumes[j]) for j in range(i - period + 1, i + 1))
        out[i] = (sum(mfv[i - period + 1 : i + 1]) / vs) if vs > 0 else 0.0
    return out


def obv_ma_series(closes: List[float], volumes: List[float], period: int = 20) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    obv_raw = obv_series(closes, volumes)
    obv_num = [float(x or 0.0) for x in obv_raw]
    ma = sma_series(obv_num, period)
    slope: List[Optional[float]] = [None] * n
    for i in range(period, n):
        prev = obv_num[i - min(5, period)]
        denom = abs(prev) if abs(prev) > 1.0 else max(1.0, volumes[i])
        slope[i] = ((obv_num[i] - prev) / denom) * 100.0
    return {"obv": obv_raw, "ma": ma, "slope": slope}


def vsa_ratio_series(
    opens: List[float],
    highs: List[float],
    lows: List[float],
    closes: List[float],
    volumes: List[float],
    period: int = 14,
) -> List[Optional[float]]:
    n = len(closes)
    rvol = rvol_series(volumes, max(5, period))
    atrs = atr_series(highs, lows, closes, period)
    out: List[Optional[float]] = [None] * n
    for i in range(period, n):
        rv = rvol[i]
        av = atrs[i]
        if rv is None or av is None or av <= 1e-9:
            continue
        spread = abs(closes[i] - opens[i])
        norm_spread = max(0.25, spread / av)
        out[i] = rv / norm_spread
    return out


def zscore_series(closes: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(closes)
    sma = sma_series(closes, period)
    sd = stddev_series(closes, period)
    out: List[Optional[float]] = [None] * n
    for i in range(period - 1, n):
        m = sma[i]
        s = sd[i]
        if m is not None and s is not None:
            out[i] = ((closes[i] - m) / s) if s > 1e-9 else 0.0
    return out


def kalman_price_series(closes: List[float], period: int = 20) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    vals: List[Optional[float]] = [None] * n
    res_pct: List[Optional[float]] = [None] * n
    if n == 0:
        return {"value": vals, "residual_pct": res_pct}
    q = 1.0 / max(4.0, float(period) * 2.5)
    r = 1.0
    x_est = closes[0]
    p_cov = 1.0
    for i in range(n):
        p_pred = p_cov + q
        k_gain = p_pred / (p_pred + r)
        x_est = x_est + k_gain * (closes[i] - x_est)
        p_cov = (1.0 - k_gain) * p_pred
        vals[i] = x_est
        res_pct[i] = ((closes[i] / x_est) - 1.0) * 100.0 if x_est > 1e-9 else 0.0
    return {"value": vals, "residual_pct": res_pct}


def autocorr_series(closes: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if n < period + 3:
        return out
    rets = [((closes[i] / closes[i - 1]) - 1.0) if closes[i - 1] > 0 else 0.0 for i in range(1, n)]
    for i in range(period + 1, n):
        w = rets[i - period : i]
        x = w[:-1]
        y = w[1:]
        if len(x) < 4:
            continue
        mx = sum(x) / len(x)
        my = sum(y) / len(y)
        vx = sum((v - mx) ** 2 for v in x)
        vy = sum((v - my) ** 2 for v in y)
        denom = math.sqrt(vx * vy)
        out[i] = (sum((a - mx) * (b - my) for a, b in zip(x, y)) / denom) if denom > 1e-12 else 0.0
    return out


def velocity_series(closes: List[float], period: int = 10) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    p = max(1, period)
    for i in range(p, n):
        if closes[i - p] > 0:
            out[i] = (((closes[i] / closes[i - p]) - 1.0) / p) * 100.0
    return out


def acceleration_series(closes: List[float], period: int = 10) -> List[Optional[float]]:
    n = len(closes)
    vel = velocity_series(closes, period)
    out: List[Optional[float]] = [None] * n
    p = max(1, period)
    for i in range(p * 2, n):
        if vel[i] is not None and vel[i - p] is not None:
            out[i] = vel[i] - vel[i - p]
    return out


def parkinson_vol_series(highs: List[float], lows: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(highs)
    out: List[Optional[float]] = [None] * n
    if n < period:
        return out
    sq_logs = [
        (math.log(max(highs[i], 1e-6) / max(lows[i], 1e-6)) ** 2) if (highs[i] > 0 and lows[i] > 0 and highs[i] >= lows[i]) else 0.0
        for i in range(n)
    ]
    denom = 4.0 * period * math.log(2.0)
    for i in range(period - 1, n):
        s = sum(sq_logs[i - period + 1 : i + 1])
        out[i] = math.sqrt(max(0.0, s / denom)) * math.sqrt(252.0) * 100.0
    return out


def volatility_ratio_series(highs: List[float], lows: List[float], closes: List[float], period: int = 10) -> List[Optional[float]]:
    n = len(closes)
    short_atr = atr_series(highs, lows, closes, max(2, period))
    long_atr = atr_series(highs, lows, closes, max(5, period * 3))
    out: List[Optional[float]] = [None] * n
    for i in range(n):
        if short_atr[i] is not None and long_atr[i] is not None and long_atr[i] > 1e-9:
            out[i] = short_atr[i] / long_atr[i]
    return out


def shannon_entropy_series(closes: List[float], period: int = 20, bins: int = 6) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    if n <= period + 1:
        return out
    rets = [((closes[i] / closes[i - 1]) - 1.0) if closes[i - 1] > 0 else 0.0 for i in range(1, n)]
    for i in range(period, n):
        window = rets[i - period : i]
        lo, hi = min(window), max(window)
        if hi - lo <= 1e-12:
            out[i] = 0.0
            continue
        counts = [0] * bins
        for r in window:
            idx = int(((r - lo) / (hi - lo)) * (bins - 1))
            idx = max(0, min(bins - 1, idx))
            counts[idx] += 1
        ent = 0.0
        total = float(len(window))
        for c in counts:
            if c > 0:
                p = c / total
                ent -= p * math.log2(p)
        # Normalized to [0, 1] or raw bits — return raw bits (max ~ 2.585 for 6 bins)
        out[i] = ent
    return out


def hurst_exponent_series(closes: List[float], period: int = 40) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    p = max(16, period)
    if n <= p + 1:
        return out
    rets = [math.log(closes[i] / closes[i - 1]) if (closes[i] > 0 and closes[i - 1] > 0) else 0.0 for i in range(1, n)]
    for i in range(p, n):
        w = rets[i - p : i]
        mean_w = sum(w) / len(w)
        dev = [r - mean_w for r in w]
        cum = []
        acc = 0.0
        for d in dev:
            acc += d
            cum.append(acc)
        r_span = max(cum) - min(cum)
        var = sum(d * d for d in dev) / max(1, len(dev))
        s = math.sqrt(var)
        if s > 1e-12 and r_span > 1e-12:
            h = math.log(r_span / s) / math.log(len(w))
            out[i] = max(0.05, min(0.95, h))
        else:
            out[i] = 0.5
    return out


def snr_series(closes: List[float], period: int = 14) -> List[Optional[float]]:
    n = len(closes)
    out: List[Optional[float]] = [None] * n
    p = max(2, period)
    for i in range(p, n):
        displacement = abs(closes[i] - closes[i - p])
        path = sum(abs(closes[j] - closes[j - 1]) for j in range(i - p + 1, i + 1))
        out[i] = (displacement / path) if path > 1e-12 else 0.0
    return out


def clv_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    period: int = 5,
) -> Dict[str, List[Optional[float]]]:
    n = len(closes)
    vals: List[Optional[float]] = [0.0] * n
    num_vals: List[float] = [0.0] * n
    for i in range(n):
        rng = highs[i] - lows[i]
        c = (((closes[i] - lows[i]) - (highs[i] - closes[i])) / rng) if rng > 1e-12 else 0.0
        c = max(-1.0, min(1.0, c))
        vals[i] = c
        num_vals[i] = c
    ma = sma_series(num_vals, max(1, period))
    return {"value": vals, "ma": ma}


def volume_zscore_series(volumes: List[float], period: int = 20) -> List[Optional[float]]:
    n = len(volumes)
    out: List[Optional[float]] = [None] * n
    p = max(5, period)
    for i in range(p, n):
        window = [max(0.0, v) for v in volumes[i - p : i]]
        mean_v = sum(window) / p
        var = sum((v - mean_v) ** 2 for v in window) / max(1, p - 1)
        sd = math.sqrt(var)
        cur = max(0.0, volumes[i])
        if sd > 1e-9:
            out[i] = (cur - mean_v) / sd
        else:
            out[i] = 0.0 if abs(cur - mean_v) <= 1e-9 else 3.0
    return out


def eom_series(
    highs: List[float],
    lows: List[float],
    volumes: List[float],
    period: int = 14,
) -> List[Optional[float]]:
    n = len(highs)
    out: List[Optional[float]] = [None] * n
    if n < period + 2:
        return out
    raw_eom: List[float] = [0.0] * n
    for i in range(1, n):
        mid_now = (highs[i] + lows[i]) * 0.5
        mid_prev = (highs[i - 1] + lows[i - 1]) * 0.5
        dm = mid_now - mid_prev
        rng = highs[i] - lows[i]
        vol = max(1.0, volumes[i]) / 1_000_000.0
        box_ratio = (vol / rng) if rng > 1e-9 else 0.0
        raw_eom[i] = (dm / box_ratio) if box_ratio > 1e-12 else 0.0
    return sma_series(raw_eom, max(2, period))


def vwap_dist_series(
    highs: List[float],
    lows: List[float],
    closes: List[float],
    volumes: List[float],
    period: int = 20,
) -> List[Optional[float]]:
    vwap = vwap_series(highs, lows, closes, volumes, period)
    out: List[Optional[float]] = [None] * len(closes)
    for i, vw in enumerate(vwap):
        if vw is not None and vw > 1e-9:
            out[i] = ((closes[i] - vw) / vw) * 100.0
    return out


def compute_indicator(
    bars: List[Dict[str, Any]],
    code: str,
    params: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Compute any supported indicator on OHLCV bars ordered chronologically."""
    params = params or {}
    c_code = str(code or "").upper().strip()
    opens = [float(b.get("open", b["close"])) for b in bars]
    highs = [float(b.get("high", b["close"])) for b in bars]
    lows = [float(b.get("low", b["close"])) for b in bars]
    closes = [float(b["close"]) for b in bars]
    volumes = [float(b.get("volume", 0.0)) for b in bars]

    series: Dict[str, List[Optional[float]]] = {}
    warmup = 0

    if c_code == "SMA":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = {"value": sma_series(closes, p)}
        warmup = p - 1
    elif c_code == "EMA":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = {"value": ema_series(closes, p)}
        warmup = p - 1
    elif c_code == "WMA":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = {"value": wma_series(closes, p)}
        warmup = p - 1
    elif c_code == "VWMA":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = {"value": vwma_series(closes, volumes, p)}
        warmup = p - 1
    elif c_code == "ADX":
        p = _clamp_int(params.get("period"), 14, 2, 100)
        series = adx_series(highs, lows, closes, p)
        warmup = p * 2 - 1
    elif c_code == "SUPERTREND":
        p = _clamp_int(params.get("period"), 10, 2, 100)
        m = _clamp_float(params.get("multiplier"), 3.0, 0.5, 10.0)
        series = supertrend_series(highs, lows, closes, p, m)
        warmup = p
    elif c_code == "DONCHIAN":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = donchian_series(highs, lows, p)
        warmup = p - 1
    elif c_code == "ICHIMOKU":
        t = _clamp_int(params.get("tenkan"), 9, 2, 100)
        k = _clamp_int(params.get("kijun"), 26, 5, 150)
        sb = _clamp_int(params.get("senkou_b"), 52, 10, 250)
        series = ichimoku_series(highs, lows, t, k, sb)
        warmup = sb + k - 1
    elif c_code == "PSAR":
        st = _clamp_float(params.get("step"), 0.02, 0.005, 0.2)
        mx = _clamp_float(params.get("max_step"), 0.2, 0.05, 0.5)
        series = psar_series(highs, lows, closes, st, mx)
        warmup = 2
    elif c_code == "RSI":
        p = _clamp_int(params.get("period"), 14, 2, 100)
        series = {"value": rsi_series(closes, p)}
        warmup = p
    elif c_code == "MACD":
        f = _clamp_int(params.get("fast"), 12, 2, 100)
        s = _clamp_int(params.get("slow"), 26, 5, 200)
        sig = _clamp_int(params.get("signal"), 9, 2, 60)
        series = macd_series(closes, f, s, sig)
        warmup = s + sig - 2
    elif c_code == "STOCHASTIC":
        kp = _clamp_int(params.get("kPeriod", params.get("period")), 14, 2, 100)
        dp = _clamp_int(params.get("dPeriod"), 3, 1, 30)
        series = stochastic_series(highs, lows, closes, kp, dp)
        warmup = kp + dp - 2
    elif c_code == "CCI":
        p = _clamp_int(params.get("period"), 20, 2, 100)
        series = {"value": cci_series(highs, lows, closes, p)}
        warmup = p - 1
    elif c_code == "WILLIAMS_R":
        p = _clamp_int(params.get("period"), 14, 2, 100)
        series = {"value": williams_r_series(highs, lows, closes, p)}
        warmup = p - 1
    elif c_code == "ROC":
        p = _clamp_int(params.get("period"), 12, 1, 252)
        series = {"value": roc_series(closes, p)}
        warmup = p
    elif c_code == "ATR":
        p = _clamp_int(params.get("period"), 14, 2, 100)
        series = {"value": atr_series(highs, lows, closes, p)}
        warmup = p
    elif c_code == "BOLLINGER":
        p = _clamp_int(params.get("period"), 20, 2, 200)
        sd = _clamp_float(params.get("stdDev"), 2.0, 0.5, 5.0)
        series = bollinger_series(closes, p, sd)
        warmup = p - 1
    elif c_code == "KELTNER":
        p = _clamp_int(params.get("period"), 20, 2, 200)
        m = _clamp_float(params.get("multiplier"), 2.0, 0.5, 6.0)
        series = keltner_series(highs, lows, closes, p, m)
        warmup = p
    elif c_code == "HISTORICAL_VOL":
        p = _clamp_int(params.get("period"), 20, 2, 252)
        series = {"value": historical_vol_series(closes, p)}
        warmup = p
    elif c_code == "STDDEV":
        p = _clamp_int(params.get("period"), 20, 2, 252)
        series = {"value": stddev_series(closes, p)}
        warmup = p - 1
    elif c_code == "OBV":
        series = {"value": obv_series(closes, volumes)}
        warmup = 1
    elif c_code == "VWAP":
        p = _clamp_int(params.get("period"), 20, 2, 252)
        series = {"value": vwap_series(highs, lows, closes, volumes, p)}
        warmup = p - 1
    elif c_code == "VMA":
        p = _clamp_int(params.get("period"), 20, 2, 252)
        series = {"value": sma_series(volumes, p)}
        warmup = p - 1
    elif c_code == "RVOL":
        p = _clamp_int(params.get("period"), 20, 2, 252)
        series = {"value": rvol_series(volumes, p)}
        warmup = p
    elif c_code == "MFI":
        p = _clamp_int(params.get("period"), 14, 2, 100)
        series = {"value": mfi_series(highs, lows, closes, volumes, p)}
        warmup = p
    elif c_code == "ADL":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = adl_series(highs, lows, closes, volumes, p)
        warmup = p - 1
    elif c_code == "CMF":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = {"value": cmf_series(highs, lows, closes, volumes, p)}
        warmup = p - 1
    elif c_code == "OBV_MA":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = obv_ma_series(closes, volumes, p)
        warmup = p
    elif c_code == "VSA_RATIO":
        p = _clamp_int(params.get("period"), 14, 3, 100)
        series = {"value": vsa_ratio_series(opens, highs, lows, closes, volumes, p)}
        warmup = p
    elif c_code == "ZSCORE":
        p = _clamp_int(params.get("period"), 20, 3, 250)
        series = {"value": zscore_series(closes, p)}
        warmup = p - 1
    elif c_code == "KALMAN_PRICE":
        p = _clamp_int(params.get("period"), 20, 3, 250)
        series = kalman_price_series(closes, p)
        warmup = 2
    elif c_code == "AUTOCORR":
        p = _clamp_int(params.get("period"), 20, 6, 250)
        series = {"value": autocorr_series(closes, p)}
        warmup = p + 1
    elif c_code == "VELOCITY":
        p = _clamp_int(params.get("period"), 10, 1, 120)
        series = {"value": velocity_series(closes, p)}
        warmup = p
    elif c_code == "ACCELERATION":
        p = _clamp_int(params.get("period"), 10, 1, 100)
        series = {"value": acceleration_series(closes, p)}
        warmup = p * 2
    elif c_code == "PARKINSON_VOL":
        p = _clamp_int(params.get("period"), 20, 2, 250)
        series = {"value": parkinson_vol_series(highs, lows, p)}
        warmup = p - 1
    elif c_code == "VOLATILITY_RATIO":
        p = _clamp_int(params.get("period"), 10, 2, 80)
        series = {"value": volatility_ratio_series(highs, lows, closes, p)}
        warmup = p * 3
    elif c_code == "ENTROPY":
        p = _clamp_int(params.get("period"), 20, 6, 250)
        series = {"value": shannon_entropy_series(closes, p)}
        warmup = p
    elif c_code == "HURST":
        p = _clamp_int(params.get("period"), 40, 16, 250)
        series = {"value": hurst_exponent_series(closes, p)}
        warmup = p
    elif c_code == "SNR":
        p = _clamp_int(params.get("period"), 14, 2, 120)
        series = {"value": snr_series(closes, p)}
        warmup = p
    elif c_code == "CLV":
        p = _clamp_int(params.get("period"), 5, 1, 60)
        series = clv_series(highs, lows, closes, p)
        warmup = p - 1
    elif c_code == "VOL_ZSCORE":
        p = _clamp_int(params.get("period"), 20, 5, 250)
        series = {"value": volume_zscore_series(volumes, p)}
        warmup = p
    elif c_code == "EOM":
        p = _clamp_int(params.get("period"), 14, 2, 120)
        series = {"value": eom_series(highs, lows, volumes, p)}
        warmup = p
    elif c_code == "VWAP_DIST":
        p = _clamp_int(params.get("period"), 20, 2, 252)
        series = {"value": vwap_dist_series(highs, lows, closes, volumes, p)}
        warmup = p - 1
    else:
        raise ValueError(f"Indikator tidak dikenal: {code}")

    return {
        "code": c_code,
        "params": params,
        "warmupPeriod": warmup,
        "barsCount": len(bars),
        "series": {
            k: [round(v, 6) if v is not None else None for v in arr]
            for k, arr in series.items()
        },
    }

