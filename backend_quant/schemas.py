from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class StrategyRuleOperand(BaseModel):
    kind: str = Field(..., description="PRICE | INDICATOR | CONSTANT | FUNDAMENTAL")
    field: Optional[str] = None
    indicator: Optional[str] = None
    params: Optional[Dict[str, Any]] = None
    value: Optional[float] = None
    shift: int = Field(0, ge=0, le=252)


class StrategyCondition(BaseModel):
    left: StrategyRuleOperand
    operator: str
    right: Optional[StrategyRuleOperand] = None
    upper: Optional[StrategyRuleOperand] = None


class StrategyRuleGroup(BaseModel):
    id: Optional[str] = None
    logic: str = Field("AND", pattern="^(AND|OR|NOT)$")
    conditions: List[StrategyCondition] = Field(default_factory=list)


class StrategyDslSchema(BaseModel):
    name: str
    entryRules: List[StrategyRuleGroup] = Field(default_factory=list)
    exitRules: List[StrategyRuleGroup] = Field(default_factory=list)
    riskRules: Dict[str, Any] = Field(default_factory=dict)


class BacktestV1Request(BaseModel):
    name: str = "Simulasi Strategi Kuantitatif"
    mode: str = "MULTI_ASSET"
    strategyType: str = "MOMENTUM"
    strategyDsl: Optional[StrategyDslSchema] = None
    universe: str = "LQ45"
    customSymbols: Optional[List[str]] = None
    timeframe: str = "1D"
    startDate: str = "2024-01-02"
    endDate: str = "2026-11-30"
    initialCapital: float = Field(100_000_000, ge=1_000_000)
    executionTiming: str = "NEXT_BAR_OPEN"
    orderType: str = "MARKET"
    positionSizing: str = "PERCENT_EQUITY"
    lotSize: int = Field(100, ge=1)
    buyFeePct: float = Field(0.0015, ge=0, le=0.05)
    sellFeePct: float = Field(0.0025, ge=0, le=0.05)
    slippagePct: float = Field(0.001, ge=0, le=0.05)
    riskControls: Optional[Dict[str, Any]] = None
    strategyParams: Optional[Dict[str, Any]] = None
    seed: int = 42


class OptimizationRequest(BaseModel):
    method: str = "GRID"
    objectiveMetric: str = "SHARPE_RATIO"
    maxCombinations: int = Field(64, ge=4, le=250)
    paramGrid: Dict[str, Any]
    backtestPayload: Dict[str, Any]


class WalkForwardRequest(BaseModel):
    windowMode: str = "ROLLING"
    foldsCount: int = Field(4, ge=2, le=8)
    objectiveMetric: str = "SHARPE_RATIO"
    paramGrid: Dict[str, Any]
    backtestPayload: Dict[str, Any]


class MonteCarloRequest(BaseModel):
    method: str = "TRADE_BOOTSTRAP"
    iterations: int = Field(1000, ge=100, le=10000)
    initialCapital: float = Field(100_000_000, ge=1_000_000)
    ruinThresholdPct: float = Field(30.0, ge=5.0, le=95.0)
    seed: int = 42
    tradeReturnsPct: Optional[List[float]] = None
    dailyReturns: Optional[List[float]] = None
