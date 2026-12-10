"""
WealthTerminal Quantitative Lab — Standalone FastAPI Microservice Wrapper
Delegates to shared pure-Python core engines (/python) and supports async job dispatch
when deployed alongside Redis/PostgreSQL workers.
"""

import os
import sys
import uuid
from typing import Any, Dict

from fastapi import BackgroundTasks, FastAPI, HTTPException

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PY_DIR = os.path.join(ROOT_DIR, "python")
if PY_DIR not in sys.path:
    sys.path.insert(0, PY_DIR)

from analytics_v2 import run_monte_carlo_analysis, run_optimization, run_walk_forward_analysis
from dsl_evaluator import validate_dsl_strategy
from engine_v2 import run_advanced_backtest
from indicators import INDICATOR_DEFINITIONS, compute_indicator
from schemas import BacktestV1Request, MonteCarloRequest, OptimizationRequest, StrategyDslSchema, WalkForwardRequest

app = FastAPI(title="WealthTerminal Quantitative Backtesting API", version="2.0.0")
_JOB_STORE: Dict[str, Dict[str, Any]] = {}


def _execute_backtest_job(run_id: str, payload: Dict[str, Any]):
    try:
        _JOB_STORE[run_id]["status"] = "RUNNING"
        result = run_advanced_backtest(payload)
        _JOB_STORE[run_id] = {"runId": run_id, "status": "COMPLETED", "result": result}
    except Exception as exc:
        _JOB_STORE[run_id] = {"runId": run_id, "status": "FAILED", "error": str(exc)}


@app.get("/api/v1/health")
def health():
    return {"status": "ok", "engine": "py-quant-2.0.0"}


@app.get("/api/v1/indicators/catalog")
def indicators_catalog():
    return {"indicators": INDICATOR_DEFINITIONS}


@app.post("/api/v1/indicators/compute")
def indicators_compute(body: Dict[str, Any]):
    try:
        bars = body.get("bars") or []
        req_inds = body.get("indicators") or []
        return {
            "symbol": body.get("symbol", ""),
            "indicators": [compute_indicator(bars, item["code"], item.get("params")) for item in req_inds],
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/strategies/validate")
def validate_strategy(body: StrategyDslSchema):
    return validate_dsl_strategy(body.model_dump())


@app.post("/api/v1/backtest/run")
def run_backtest_v1(body: BacktestV1Request, background_tasks: BackgroundTasks, async_mode: bool = False):
    payload = body.model_dump()
    if async_mode:
        run_id = str(uuid.uuid4())
        _JOB_STORE[run_id] = {"runId": run_id, "status": "QUEUED"}
        background_tasks.add_task(_execute_backtest_job, run_id, payload)
        return {"runId": run_id, "status": "QUEUED"}
    try:
        return run_advanced_backtest(payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/backtest/{run_id}")
def get_backtest_v1(run_id: str):
    if run_id not in _JOB_STORE:
        raise HTTPException(status_code=404, detail="Backtest run not found")
    return _JOB_STORE[run_id]


@app.post("/api/v1/optimization/run")
def run_opt_v1(body: OptimizationRequest):
    try:
        return run_optimization(body.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/walk-forward/run")
def run_wf_v1(body: WalkForwardRequest):
    try:
        return run_walk_forward_analysis(body.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/monte-carlo/run")
def run_mc_v1(body: MonteCarloRequest):
    try:
        return run_monte_carlo_analysis(body.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
