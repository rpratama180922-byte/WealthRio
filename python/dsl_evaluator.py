#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Declarative Strategy JSON DSL Validator & Evaluator
Zero eval()/exec(). Strictly validates operands, parameters, anti-lookahead shifts,
point-in-time multi-timeframe alignment, nested logical groups, logical contradictions,
and SL/TP risk bounds before simulation.
"""

from bisect import bisect_right
from typing import Any, Dict, List, Optional, Tuple

from data_pipeline import resample_ohlcv
from indicators import INDICATOR_DEFINITIONS, compute_indicator


SUPPORTED_OPERATORS = {
    ">",
    "<",
    ">=",
    "<=",
    "==",
    "!=",
    "CROSS_ABOVE",
    "CROSS_BELOW",
    "BETWEEN",
    "OUTSIDE",
    "RISING",
    "FALLING",
}

KNOWN_INDICATORS = {d["code"]: d for d in INDICATOR_DEFINITIONS}
PRICE_FIELDS = {"open", "high", "low", "close", "volume"}
FUNDAMENTAL_FIELDS = {"per", "pbv", "roePct", "dividendYieldPct", "netMarginPct", "der"}
SUPPORTED_TIMEFRAMES = {"1D", "1W", "1M"}


def _operand_signature(op: Dict[str, Any]) -> str:
    kind = str(op.get("kind", "")).upper()
    tf = str(op.get("timeframe", "1D")).upper()
    if kind == "INDICATOR":
        code = str(op.get("indicator", "")).upper()
        field = str(op.get("field", "value")).lower()
        params = op.get("params") or {}
        p_key = ",".join(f"{k}={params[k]}" for k in sorted(params.keys()))
        shift = int(op.get("shift", 0) or 0)
        return f"IND:{code}.{field}({p_key})[{tf}][{shift}]"
    if kind == "PRICE":
        return f"PX:{str(op.get('field', 'close')).lower()}[{tf}][{int(op.get('shift', 0) or 0)}]"
    if kind == "FUNDAMENTAL":
        return f"FUND:{str(op.get('field', 'per'))}"
    if kind == "CONSTANT":
        return f"CONST:{op.get('value')}"
    return f"UNK:{kind}"


def validate_dsl_strategy(strategy_dsl: Dict[str, Any]) -> Dict[str, Any]:
    errors: List[str] = []
    warnings: List[str] = []
    max_warmup = 0

    entry_groups = strategy_dsl.get("entryRules") or []
    exit_groups = strategy_dsl.get("exitRules") or []
    risk_rules = strategy_dsl.get("riskRules") or {}

    if not entry_groups:
        errors.append("Strategi wajib memiliki minimal satu aturan Entry (ENTRY_LONG).")

    def validate_operand(op: Any, ctx_label: str):
        nonlocal max_warmup
        if not isinstance(op, dict):
            errors.append(f"{ctx_label}: Operand harus berupa objek JSON.")
            return
        kind = str(op.get("kind", "")).upper()
        shift = op.get("shift", 0)
        if shift is not None:
            try:
                s_int = int(shift)
                if s_int < 0:
                    errors.append(
                        f"{ctx_label}: Offset negatif ({s_int}) dilarang karena menyebabkan look-ahead bias (mengintip bar masa depan)."
                    )
                if s_int > 252:
                    warnings.append(f"{ctx_label}: Shift {s_int} bar cukup panjang dan membutuhkan warmup besar.")
            except (TypeError, ValueError):
                errors.append(f"{ctx_label}: Shift bar harus berupa integer non-negatif.")

        tf = op.get("timeframe")
        if tf is not None and str(tf).upper() not in SUPPORTED_TIMEFRAMES:
            errors.append(f"{ctx_label}: Timeframe '{tf}' tidak didukung (gunakan 1D, 1W, atau 1M).")

        if kind == "PRICE":
            field = str(op.get("field", "")).lower()
            if field not in PRICE_FIELDS:
                errors.append(f"{ctx_label}: Field harga '{field}' tidak dikenal (pilih open/high/low/close/volume).")
        elif kind == "CONSTANT":
            val = op.get("value")
            if val is None or not isinstance(val, (int, float)):
                errors.append(f"{ctx_label}: Nilai CONSTANT wajib berupa angka.")
        elif kind == "FUNDAMENTAL":
            field = str(op.get("field", ""))
            if field not in FUNDAMENTAL_FIELDS:
                errors.append(f"{ctx_label}: Field fundamental '{field}' tidak didukung.")
        elif kind == "INDICATOR":
            code = str(op.get("indicator", "")).upper()
            if code not in KNOWN_INDICATORS:
                errors.append(f"{ctx_label}: Indikator '{code}' belum terdaftar pada mesin backend.")
                return
            defn = KNOWN_INDICATORS[code]
            field = str(op.get("field") or defn["fields"][0])
            if field not in defn["fields"]:
                errors.append(f"{ctx_label}: Output '{field}' tidak tersedia pada indikator {code} ({defn['fields']}).")
            params = op.get("params") or {}
            if not isinstance(params, dict):
                errors.append(f"{ctx_label}: Parameter indikator harus objek JSON.")
                return
            for pk, pv in params.items():
                if not isinstance(pv, (int, float)) or pv <= 0:
                    errors.append(f"{ctx_label}: Parameter {code}.{pk} harus angka positif (> 0).")
            p_est = int(params.get("period", params.get("slow", params.get("kPeriod", params.get("senkou_b", 20)))) or 20)
            max_warmup = max(max_warmup, p_est + int(op.get("shift", 0) or 0))
        else:
            errors.append(f"{ctx_label}: Jenis operand '{kind}' tidak valid.")

    def check_contradictions(conditions: List[Dict[str, Any]], logic: str, group_label: str):
        if logic != "AND":
            return
        bounds: Dict[str, Tuple[Optional[float], Optional[float]]] = {}
        for cond in conditions:
            left = cond.get("left") or {}
            right = cond.get("right") or {}
            op = str(cond.get("operator", ""))
            if str(right.get("kind", "")).upper() == "CONSTANT" and isinstance(right.get("value"), (int, float)):
                sig = _operand_signature(left)
                val = float(right["value"])
                lo, hi = bounds.get(sig, (None, None))
                if op in (">", ">="):
                    lo = val if lo is None else max(lo, val)
                elif op in ("<", "<="):
                    hi = val if hi is None else min(hi, val)
                bounds[sig] = (lo, hi)
        for sig, (lo, hi) in bounds.items():
            if lo is not None and hi is not None and lo >= hi:
                errors.append(
                    f"{group_label}: Kontradiksi logika AND pada {sig} (batas bawah {lo} >= batas atas {hi})."
                )

    def validate_group(group: Any, idx: int, kind_label: str, depth: int = 0):
        if depth > 4:
            errors.append(f"{kind_label} #{idx+1}: Kedalaman nested condition melebihi batas (maks 4 tingkat).")
            return
        if not isinstance(group, dict):
            errors.append(f"{kind_label} #{idx+1}: Grup aturan harus berupa objek JSON.")
            return
        logic = str(group.get("logic", "AND")).upper()
        if logic not in ("AND", "OR", "NOT"):
            errors.append(f"{kind_label} #{idx+1}: Operator logika '{logic}' tidak valid (gunakan AND/OR/NOT).")
        conds = group.get("conditions") or []
        subgroups = group.get("groups") or []
        if (not isinstance(conds, list) or len(conds) == 0) and (not isinstance(subgroups, list) or len(subgroups) == 0):
            warnings.append(f"{kind_label} #{idx+1}: Grup aturan tidak memiliki kondisi.")
            return
        for c_idx, cond in enumerate(conds):
            ctx = f"{kind_label} #{idx+1}.{c_idx+1}"
            op_code = str(cond.get("operator", "")).upper()
            if op_code not in SUPPORTED_OPERATORS:
                errors.append(f"{ctx}: Operator perbandingan '{op_code}' tidak didukung.")
            validate_operand(cond.get("left"), f"{ctx} (Kiri)")
            if op_code not in ("RISING", "FALLING"):
                validate_operand(cond.get("right"), f"{ctx} (Kanan)")
            if op_code in ("BETWEEN", "OUTSIDE"):
                if cond.get("upper") is None:
                    errors.append(f"{ctx}: Operator {op_code} membutuhkan batas atas ('upper').")
                else:
                    validate_operand(cond.get("upper"), f"{ctx} (Upper)")
        check_contradictions(conds, logic, f"{kind_label} #{idx+1}")
        for s_idx, sg in enumerate(subgroups):
            validate_group(sg, s_idx, f"{kind_label} #{idx+1}.Sub", depth + 1)

    for i, g in enumerate(entry_groups):
        validate_group(g, i, "Entry Rule")
    for i, g in enumerate(exit_groups):
        validate_group(g, i, "Exit Rule")

    sl = risk_rules.get("stopLossPct")
    tp = risk_rules.get("takeProfitPct")
    ts = risk_rules.get("trailingStopPct")
    if sl is not None and (not isinstance(sl, (int, float)) or sl <= 0 or sl >= 95):
        errors.append("Stop Loss (%) harus berada di antara 0.1% dan 95%.")
    if tp is not None and (not isinstance(tp, (int, float)) or tp <= 0 or tp > 1000):
        errors.append("Take Profit (%) harus bernilai positif (0.1% - 1000%).")
    if ts is not None and (not isinstance(ts, (int, float)) or ts <= 0 or ts >= 95):
        errors.append("Trailing Stop (%) harus berada di antara 0.1% dan 95%.")
    if sl and tp and float(tp) <= float(sl) * 0.25:
        warnings.append("Take Profit sangat kecil dibanding Stop Loss (Risk:Reward < 0.25x).")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "estimatedWarmupBars": max_warmup,
    }


class DslSeriesEvaluator:
    """Precomputes indicator series per symbol and timeframe once, then evaluates bar-t rules strictly without look-ahead."""

    def __init__(
        self,
        bars: List[Dict[str, Any]],
        fundamentals: Optional[Dict[str, Any]] = None,
        fundamental_history: Optional[List[Dict[str, Any]]] = None,
    ):
        self.bars = bars
        self.fundamentals = fundamentals or {}
        self.fundamental_history = sorted(
            [r for r in (fundamental_history or []) if isinstance(r, dict)],
            key=lambda r: str(r.get("publicationDate") or ""),
        )
        self._cache: Dict[str, List[Optional[float]]] = {}
        self._tf_bars: Dict[str, List[Dict[str, Any]]] = {"1D": bars}
        self._tf_dates: Dict[str, List[str]] = {"1D": [str(b["date"])[:10] for b in bars]}

    def _get_tf_bars(self, tf: str) -> Tuple[List[Dict[str, Any]], List[str]]:
        t_key = str(tf or "1D").upper()
        if t_key not in SUPPORTED_TIMEFRAMES:
            t_key = "1D"
        if t_key not in self._tf_bars:
            res = resample_ohlcv(self.bars, timeframe=t_key)
            self._tf_bars[t_key] = res
            self._tf_dates[t_key] = [str(b["date"])[:10] for b in res]
        return self._tf_bars[t_key], self._tf_dates[t_key]

    def _resolve_tf_index(self, bar_idx: int, tf: str, shift: int) -> Tuple[List[Dict[str, Any]], int]:
        t_key = str(tf or "1D").upper()
        if t_key == "1D" or t_key not in SUPPORTED_TIMEFRAMES:
            return self.bars, bar_idx - shift
        tf_bars, tf_dates = self._get_tf_bars(t_key)
        if not tf_bars or bar_idx < 0 or bar_idx >= len(self.bars):
            return tf_bars, -1
        dt = str(self.bars[bar_idx]["date"])[:10]
        # Strictly point-in-time: only use higher-timeframe bars whose closing date <= current daily date
        pos = bisect_right(tf_dates, dt) - 1
        return tf_bars, pos - shift

    def _get_indicator_series(self, code: str, field: str, params: Dict[str, Any], tf: str = "1D") -> List[Optional[float]]:
        t_key = str(tf or "1D").upper()
        p_key = ",".join(f"{k}={params[k]}" for k in sorted(params.keys()))
        cache_key = f"{t_key}|{code}|{field}|{p_key}"
        if cache_key not in self._cache:
            tf_bars, _ = self._get_tf_bars(t_key)
            res = compute_indicator(tf_bars, code, params)
            series_map = res["series"]
            resolved_field = field if field in series_map else next(iter(series_map.keys()))
            self._cache[cache_key] = series_map[resolved_field]
        return self._cache[cache_key]

    def _resolve_pit_fundamental(self, bar_idx: int, field: str) -> Optional[float]:
        if self.fundamental_history and 0 <= bar_idx < len(self.bars):
            dt = str(self.bars[bar_idx]["date"])[:10]
            eligible = [r for r in self.fundamental_history if str(r.get("publicationDate") or "") <= dt]
            if eligible:
                v = eligible[-1].get(field)
                return float(v) if isinstance(v, (int, float)) else None
            return None
        v = self.fundamentals.get(field)
        return float(v) if isinstance(v, (int, float)) else None

    def resolve_operand(self, op: Dict[str, Any], bar_idx: int) -> Optional[float]:
        kind = str(op.get("kind", "")).upper()
        shift = max(0, int(op.get("shift", 0) or 0))
        tf = str(op.get("timeframe", "1D")).upper()

        if kind == "CONSTANT":
            v = op.get("value")
            return float(v) if isinstance(v, (int, float)) else None

        if kind == "FUNDAMENTAL":
            field = str(op.get("field", ""))
            return self._resolve_pit_fundamental(bar_idx, field)

        tf_bars, t_idx = self._resolve_tf_index(bar_idx, tf, shift)
        if t_idx < 0 or t_idx >= len(tf_bars):
            return None

        if kind == "PRICE":
            field = str(op.get("field", "close")).lower()
            if field not in PRICE_FIELDS:
                return None
            return float(tf_bars[t_idx].get(field, tf_bars[t_idx]["close"]))

        if kind == "INDICATOR":
            code = str(op.get("indicator", "")).upper()
            params = op.get("params") or {}
            defn = KNOWN_INDICATORS.get(code)
            default_field = defn["fields"][0] if defn else "value"
            field = str(op.get("field") or default_field)
            arr = self._get_indicator_series(code, field, params, tf=tf)
            return arr[t_idx] if t_idx < len(arr) else None

        return None

    def eval_condition(self, cond: Dict[str, Any], bar_idx: int) -> bool:
        op_code = str(cond.get("operator", "")).upper()
        left_op = cond.get("left") or {}
        right_op = cond.get("right") or {}

        l_now = self.resolve_operand(left_op, bar_idx)
        if l_now is None:
            return False

        if op_code == "RISING":
            l_prev = self.resolve_operand(left_op, bar_idx - 1)
            return l_prev is not None and l_now > l_prev
        if op_code == "FALLING":
            l_prev = self.resolve_operand(left_op, bar_idx - 1)
            return l_prev is not None and l_now < l_prev

        r_now = self.resolve_operand(right_op, bar_idx)
        if r_now is None:
            return False

        if op_code == ">":
            return l_now > r_now
        if op_code == "<":
            return l_now < r_now
        if op_code == ">=":
            return l_now >= r_now
        if op_code == "<=":
            return l_now <= r_now
        if op_code == "==":
            return abs(l_now - r_now) < 1e-6
        if op_code == "!=":
            return abs(l_now - r_now) >= 1e-6

        if op_code in ("CROSS_ABOVE", "CROSS_BELOW"):
            if bar_idx < 1:
                return False
            l_prev = self.resolve_operand(left_op, bar_idx - 1)
            r_prev = self.resolve_operand(right_op, bar_idx - 1)
            if l_prev is None or r_prev is None:
                return False
            if op_code == "CROSS_ABOVE":
                return l_prev <= r_prev and l_now > r_now
            return l_prev >= r_prev and l_now < r_now

        if op_code in ("BETWEEN", "OUTSIDE"):
            u_now = self.resolve_operand(cond.get("upper") or {}, bar_idx)
            if u_now is None:
                return False
            lo, hi = min(r_now, u_now), max(r_now, u_now)
            inside = lo <= l_now <= hi
            return inside if op_code == "BETWEEN" else (not inside)

        return False

    def eval_single_group(self, group: Dict[str, Any], bar_idx: int) -> bool:
        conds = group.get("conditions") or []
        subgroups = group.get("groups") or []
        results = [self.eval_condition(c, bar_idx) for c in conds]
        results.extend(self.eval_single_group(sg, bar_idx) for sg in subgroups)
        if not results:
            return False
        logic = str(group.get("logic", "AND")).upper()
        if logic == "AND":
            return all(results)
        if logic == "OR":
            return any(results)
        if logic == "NOT":
            return not any(results)
        return False

    def eval_rule_groups(self, groups: List[Dict[str, Any]], bar_idx: int) -> bool:
        if not groups:
            return False
        # Multiple top-level groups are combined via OR across groups
        for group in groups:
            if self.eval_single_group(group, bar_idx):
                return True
        return False
