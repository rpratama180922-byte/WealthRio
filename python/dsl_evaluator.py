#!/usr/bin/env python3
"""
WealthTerminal Quantitative Lab — Declarative Strategy JSON DSL Validator & Evaluator
Zero eval()/exec(). Strictly validates operands, parameters, anti-lookahead shifts,
logical contradictions, and SL/TP risk bounds before simulation.
"""

from typing import Any, Dict, List, Optional, Tuple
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


def _operand_signature(op: Dict[str, Any]) -> str:
    kind = str(op.get("kind", "")).upper()
    if kind == "INDICATOR":
        code = str(op.get("indicator", "")).upper()
        field = str(op.get("field", "value")).lower()
        params = op.get("params") or {}
        p_key = ",".join(f"{k}={params[k]}" for k in sorted(params.keys()))
        shift = int(op.get("shift", 0) or 0)
        return f"IND:{code}.{field}({p_key})[{shift}]"
    if kind == "PRICE":
        return f"PX:{str(op.get('field', 'close')).lower()}[{int(op.get('shift', 0) or 0)}]"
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

    def validate_group(group: Any, idx: int, kind_label: str):
        if not isinstance(group, dict):
            errors.append(f"{kind_label} #{idx+1}: Grup aturan harus berupa objek JSON.")
            return
        logic = str(group.get("logic", "AND")).upper()
        if logic not in ("AND", "OR", "NOT"):
            errors.append(f"{kind_label} #{idx+1}: Operator logika '{logic}' tidak valid (gunakan AND/OR/NOT).")
        conds = group.get("conditions") or []
        if not isinstance(conds, list) or len(conds) == 0:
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
    """Precomputes indicator series per symbol once, then evaluates bar-t rules strictly without look-ahead."""

    def __init__(self, bars: List[Dict[str, Any]], fundamentals: Optional[Dict[str, Any]] = None):
        self.bars = bars
        self.fundamentals = fundamentals or {}
        self._cache: Dict[str, List[Optional[float]]] = {}

    def _get_indicator_series(self, code: str, field: str, params: Dict[str, Any]) -> List[Optional[float]]:
        p_key = ",".join(f"{k}={params[k]}" for k in sorted(params.keys()))
        cache_key = f"{code}|{field}|{p_key}"
        if cache_key not in self._cache:
            res = compute_indicator(self.bars, code, params)
            series_map = res["series"]
            resolved_field = field if field in series_map else next(iter(series_map.keys()))
            self._cache[cache_key] = series_map[resolved_field]
        return self._cache[cache_key]

    def resolve_operand(self, op: Dict[str, Any], bar_idx: int) -> Optional[float]:
        kind = str(op.get("kind", "")).upper()
        shift = max(0, int(op.get("shift", 0) or 0))
        t_idx = bar_idx - shift
        if t_idx < 0 or t_idx >= len(self.bars):
            return None

        if kind == "CONSTANT":
            v = op.get("value")
            return float(v) if isinstance(v, (int, float)) else None

        if kind == "PRICE":
            field = str(op.get("field", "close")).lower()
            if field not in PRICE_FIELDS:
                return None
            return float(self.bars[t_idx].get(field, self.bars[t_idx]["close"]))

        if kind == "FUNDAMENTAL":
            field = str(op.get("field", ""))
            v = self.fundamentals.get(field)
            return float(v) if isinstance(v, (int, float)) else None

        if kind == "INDICATOR":
            code = str(op.get("indicator", "")).upper()
            params = op.get("params") or {}
            defn = KNOWN_INDICATORS.get(code)
            default_field = defn["fields"][0] if defn else "value"
            field = str(op.get("field") or default_field)
            arr = self._get_indicator_series(code, field, params)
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

    def eval_rule_groups(self, groups: List[Dict[str, Any]], bar_idx: int) -> bool:
        if not groups:
            return False
        # Multiple groups are combined via OR across groups, and each group uses its internal logic (AND/OR/NOT)
        for group in groups:
            conds = group.get("conditions") or []
            if not conds:
                continue
            logic = str(group.get("logic", "AND")).upper()
            results = [self.eval_condition(c, bar_idx) for c in conds]
            if logic == "AND" and all(results):
                return True
            if logic == "OR" and any(results):
                return True
            if logic == "NOT" and not any(results):
                return True
        return False
