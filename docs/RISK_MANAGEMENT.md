# Phase 6 — Portfolio Risk Management & Governance Manual

This manual documents every risk analytics, tail-loss decomposition, stress testing, liquidity resilience, policy governance (`IPS`), and real-time alert capability implemented across `src/pages/RiskPage.tsx`, `src/lib/{finance,analytics,quantModels,wealthIntelligence,volatility}.ts`, `src/components/risk/*`, `src/components/intelligence/*`, and `src/server/services/portfolioAlertEngine.ts`.

---

## 1. Multi-Method Value at Risk (VaR) & Expected Shortfall (CVaR)

Implemented in `computeRiskMetrics` (`finance.ts`) and `computeEulerAndMultiMethodVaR` (`quantModels.ts`):

| Method | Exact Computation | When Preferred on IDX |
|---|---|---|
| **Historical VaR (95% / 99%)** | Empirical 5th or 1st percentile of historical daily portfolio return distribution (`percentile(sorted, 5)`). | Captures real IDX empirical skewness & non-normal gaps without parametric assumptions. |
| **Parametric Normal VaR** | $\mu_p - z_{1-\alpha}\sigma_p$ ($z_{95} = 1.64485$, $z_{99} = 2.32635$). | Fast baseline benchmark; understates crash tails when `Jarque-Bera p < 0.05`. |
| **Monte Carlo 1-Day VaR** | `2,000` seeded draws (`seed = 42095`) from $\mathcal{N}(\mu_p, \sigma_p^2)$. | Cross-check sensitivity under simulated Gaussian shocks. |
| **Historical CVaR (Expected Shortfall)** | Average return across all historical days $\le \text{VaR}_{1-\alpha}$ (fallback $1.18 \times \text{VaR}$ if sample `< 5` tail points). | Coherent tail-risk measure quantifying *how bad* losses get once a 1-in-20 crash breaches VaR. |

---

## 2. Euler Component VaR Risk Attribution (`quantModels.ts`)

Capital weights often disguise true risk concentration. `computeEulerAndMultiMethodVaR` decomposes total parametric VaR additively across positions:

1. **Marginal VaR**: $\text{MVaR}_i = -z_{1-\alpha}\frac{\text{Cov}(R_i, R_p)}{\sigma_p}$
2. **Component VaR**: $\text{CVaR}^{\text{comp}}_i = w_i \cdot \text{MVaR}_i$
3. **Percentage Contribution**: $\%\text{Risk}_i = \frac{|\text{CVaR}^{\text{comp}}_i|}{\sum_j |\text{CVaR}^{\text{comp}}_j|} \times 100\%$

Because $\sum_i w_i \text{Cov}(R_i, R_p) = \text{Var}(R_p)$, Euler Component VaRs sum exactly to total portfolio VaR. High-beta commodity or mid-cap momentum names (`BREN`, `MDKA`, `GOTO`) regularly consume `2x–3x` more risk budget than their Rupiah weight implies.

---

## 3. Rolling Volatility, Downside Ratios & Health Score

- **Rolling 30D & 90D Annualized Volatility (`volatility.ts`, `VolatilityAnalysisCard.tsx`)**: Plots portfolio vs `^JKSE` rolling $\sqrt{252}\sigma$ over time to identify volatility regime shifts before drawdowns compound.
- **Extended Tail Metrics (`computeExtendedRiskMetrics`)**:
  - **Ulcer Index**: $\sqrt{\frac{1}{T}\sum \text{DD}_t^2}$ (punishes *both* depth and duration of drawdowns).
  - **Omega Ratio**: Gain-to-loss probability-weighted ratio above $r_f/252$.
  - **Modigliani $M^2$**: Benchmark-volatility-adjusted return $r_f + \text{Sharpe}_p \sigma_{\text{IHSG}}$.
  - **Upside / Downside Capture**: Compounded participation on positive vs negative IHSG sessions.
- **Portfolio Health Score (`computePortfolioHealthScore`, `analytics.ts`)**: `0–100` composite auditing HHI concentration, single-stock cap (`25%`), sector diversification, cash buffer adequacy, and fee/tax drag.

---

## 4. Stress Testing Framework (`runPortfolioStressTest`, `analytics.ts`)

Stress tests apply deterministic **beta-scaled shocks** alongside explicit sector vulnerability overrides (`Perbankan`, `Energi`, `Teknologi`, `Properti`, `Barang Baku`) across **6 Historical / Macro Presets + Custom Scenario**:

1. **Krisis Moneter Asia 1998** (Severe IHSG crash, currency collapse, banking systemic shock)
2. **Global Financial Crisis 2008** (Foreign outflow across IDX blue chips & commodities)
3. **COVID-19 March 2020 Crash** (Rapid `-30%+` IDX liquidity freeze)
4. **BI-Rate +200 bps Hawkish Shock** (Rate-sensitive banks/property pressure)
5. **USD/IDR +15% Rupiah Depreciation** (FX debt pressure vs USD-earning coal/commodity cushion)
6. **Commodity Supercycle Bust (-25%)** (Sharp shock to Energy/Mining exporters)

---

## 5. Liquidity Resilience & 10% ADV Exit Runway (`wealthIntelligence.ts`)

`evaluateLiquidityResilience` prevents hidden illiquidity traps on IDX mid/small-caps:
- Computes 30-day Average Daily Value traded ($\text{ADV}_{30D}$ IDR) per ticker from `market_statistics`.
- Assumes prudent institutional participation of **10% of daily volume** (`0.10 × ADV`) without blowing out bid-ask spreads:
  $$\text{Days to Exit}_i = \frac{\text{Market Value}_i}{0.10 \times \text{ADV}_{30D,i}}$$
- **Liquidity Tiering**:
  - `Tier 1` ($\le 1.0$ day): Core liquid blue-chips (`BBCA`, `BBRI`, `BMRI`, `TLKM`).
  - `Tier 2` ($1.0 < d \le 5.0$ days): Moderate mid-cap positions requiring multi-day VWAP execution.
  - `Tier 3` ($> 5.0$ days): Illiquid concentration risk—flagged if forced liquidation or redemption occurs.
- Calculates **Liquid Runway Months** (`Cash + Tier 1`) against user monthly cash needs and short-term obligations.

---

## 6. Investment Policy Statement (IPS) Governance Monitor (`InstitutionalDepthPanels.tsx`)

The IPS engine audits live portfolio holdings and risk metrics against explicit user-authored mandates (stored per portfolio in `localStorage`):
- **Single-Stock Ceiling** (`maxSingleStockPct`), **Sector Ceiling** (`maxSectorPct`), **Minimum RDN Cash Buffer** (`minCashPct`), **Equity Target Band** (`±rebalanceThresholdPct`), **Syariah-Only (`ISSI`) Filter**, and **Annualized Volatility Ceiling** (`maxVolatilityPct`).
- Outputs live row-by-row compliance (`PATUH` vs `MELANGGAR` vs `PERLU DATA`) plus breach count.

---

## 7. Real-Time Smart Alerts & WebSocket Push (`portfolioAlertEngine.ts` + `server.ts`)

- **Supported Rule Types**: `PRICE_ABOVE`, `PRICE_BELOW`, `PNL_PCT`, `WEIGHT_PCT`, `DAILY_CHANGE_PCT`, `VAR_95`.
- **Cooldown & Trigger Lifecycle**:
  1. Triggered automatically on `POST /api/transactions` or manually via `POST /api/portfolio-alerts/evaluate` (also testable statelessly via `POST /api/portfolio-alerts/preview-evaluate`).
  2. Respects `cooldownMinutes` to avoid alert flooding.
  3. Persists notification rows to `portfolio_notifications` and immediately pushes JSON events over `/ws/notifications?userId=...` to the active browser session (`TerminalContext.tsx`).
