#!/usr/bin/env python3
"""
Optional FastAPI Service Wrapper for WealthRio Physics-Inspired Stock Surge Prediction Engine.
Cleanly mounts Pydantic schemas & /api/physics/* endpoints when fastapi/pydantic are installed,
while remaining import-safe in stdlib-only runtimes.
"""

from typing import Any, Dict, List, Optional

from physics_surge_engine import (
    ENGINE_VERSION,
    analyze_stock_physics,
    run_ablation_and_diagnostics,
    run_physics_backtest,
    scan_universe_physics,
)

try:
    from fastapi import APIRouter, HTTPException
    from pydantic import BaseModel, Field

    class PhysicsStockPayload(BaseModel):
        symbol: str = Field(..., min_length=1)
        asset: Dict[str, Any]
        intradayBars: List[Dict[str, Any]] = []
        orderFlowSnapshots: List[Dict[str, Any]] = []
        tradeEvents: List[Dict[str, Any]] = []

    class PhysicsUniversePayload(BaseModel):
        assets: List[Dict[str, Any]]
        intradayBySymbol: Dict[str, List[Dict[str, Any]]] = {}
        orderFlowBySymbol: Dict[str, List[Dict[str, Any]]] = {}
        filters: Dict[str, Any] = {}

    class PhysicsBacktestPayload(BaseModel):
        symbol: Optional[str] = None
        assets: List[Dict[str, Any]]
        holdingBars: int = 3
        minMspi: float = 60.0
        initialCapital: float = 100_000_000.0

    router = APIRouter(prefix="/api/physics", tags=["physics-surge"])

    @router.get("/health")
    def physics_health():
        return {"status": "ok", "engineVersion": ENGINE_VERSION, "mode": "fastapi"}

    @router.post("/scanner")
    def physics_scanner(body: PhysicsUniversePayload):
        return scan_universe_physics(body.model_dump())

    @router.post("/stock")
    def physics_stock(body: PhysicsStockPayload):
        try:
            return analyze_stock_physics(body.model_dump())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @router.post("/models/diagnostics")
    def physics_diagnostics(body: PhysicsUniversePayload):
        return run_ablation_and_diagnostics(body.model_dump())

    @router.post("/backtest/run")
    def physics_backtest(body: PhysicsBacktestPayload):
        try:
            return run_physics_backtest(body.model_dump())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    FASTAPI_AVAILABLE = True
except ImportError:
    router = None
    FASTAPI_AVAILABLE = False
