# Phase 5 — Quantitative Analysis & Stochastic Modeling Manual

This manual documents every quantitative indicator, econometric test, stochastic process, optimization engine, and deterministic quant narrative implemented across `src/lib/finance.ts`, `src/lib/quantIndicators.ts`, `src/lib/quantModels.ts`, `src/lib/quantExpansion.ts`, `src/lib/quantNarrative.ts`, and `src/pages/QuantLabPage.tsx`.

---

## 1. Technical & Breadth Engine (`finance.ts` & `quantIndicators.ts`)

### Verified Indicator Catalog (`18+` Algorithms)
1. **Trend Overlays**: `SMA(N)`, `EMA(N)`, `VWMA(N)`, `VWAP`, `Ichimoku Cloud (9, 26, 52)`, `Parabolic SAR`, `Linear Regression Channel (±2σ)`, `Donchian Channel`, `Keltner Channel`.
2. **Momentum & Oscillators**: `RSI(14)`, `MACD(12,26,9)`, `Stochastic(14,3)`, `Williams %R(14)`, `CCI(20)`, `ROC`, `TRIX(15)`, `Momentum`, `Aroon Up/Down`, `Return Z-Score`.
3. **Volatility & Volume Flow**: `Bollinger Bands(20,2)`, `ATR(14)`, `ADX(14) +DI/-DI`, `OBV`, `MFI(14)`, `CMF(20)`.
4. **Market Breadth (`computeMarketBreadth`)**: Computes cross-sectional Advances, Declines, Unchanged, cumulative **Advance-Decline Line**, **McClellan Oscillator** ($\text{EMA}_{19}-\text{EMA}_{39}$ of net advances), and percentage of universe above `SMA50` & `SMA200`.

---

## 2. Empirical Econometrics (`/quant-lab` -> Econometrics Tab)

All tests operate strictly on real historical daily log/simple returns from `market_prices` (`LIVE / EMPIRICAL`):

| Model | Implementation | Null Hypothesis ($H_0$) / Output | Practical IDX Use Case |
|---|---|---|---|
| **Descriptive Stats & Jarque-Bera** | `computeDescriptiveAndJarqueBera` (`quantModels.ts`) | $H_0$: Normal distribution ($\text{JB} \sim \chi^2_2$). Outputs Skewness, Excess Kurtosis, 16-bin Histogram vs Normal curve, 60-pt Q-Q plot | Proves IDX equities exhibit **fat tails** (`Excess Kurtosis > 3`, `p < 0.05`)—warning that Normal VaR underestimates crash risk. |
| **ADF Stationarity Test** | `computeADFStationarityTest` (`quantModels.ts`) | $H_0$: Unit root ($\gamma = 0$, non-stationary). Tests against `-2.88` 5% critical $\tau$ | Price levels fail stationarity (`tau > -2.88`); daily returns pass (`tau << -2.88`). Critical before pairs trading or OLS. |
| **ACF / PACF & Ljung-Box Q** | `computeACFPACF` (`quantModels.ts`) | $H_0$: Zero serial autocorrelation up to lag $m$. Outputs Bar Correlogram & $Q(m)$ p-value | Detects short-term momentum or bid-ask bounce serial correlation in less liquid mid-caps. |
| **OLS Regression vs IHSG** | `computeOLSRegression` (`quantModels.ts`) | $R_i = \alpha + \beta R_{\text{IHSG}} + \varepsilon$. Outputs $\alpha$ ann%, $\beta$, $R^2$, t-stats & residual volatility | Separates systematic IDX market risk ($\beta$) from firm-specific idiosyncratic variance ($1 - R^2$). |
| **GARCH(1,1)** | `computeGARCH11` (`quantModels.ts`) | $\sigma_t^2 = \omega + \alpha \varepsilon_{t-1}^2 + \beta \sigma_{t-1}^2$ ($\alpha+\beta < 1$). Outputs persistence $\alpha+\beta$ & unconditional vol | Models **volatility clustering** on IDX stocks after earnings shocks or BI-Rate surprises. |
| **PCA Factor Decomposition** | `computeReturnPCA` (`quantModels.ts`) | Jacobi eigendecomposition of cross-stock covariance/correlation matrix | Quantifies how much universe variance is driven by **PC1 (broad IHSG macro factor)** vs **PC2/PC3 (sector/style rotation)**. |

---

## 3. Stochastic Process Simulator (`SIMULATED` Badge)

Implemented in `simulateStochasticProcess` (`quantModels.ts`) with deterministic `createSeededRng(seed)` so educators/analysts get reproducible multi-path fan charts (`P5 / P25 / P50 / P75 / P95`):
1. **Geometric Brownian Motion (GBM)**: $dS = \mu S\,dt + \sigma S\,dW$ — constant drift & lognormal prices.
2. **Arithmetic Brownian Motion (ABM)**: $dx = \mu\,dt + \sigma\,dW$ — additive price/spread diffusion.
3. **Ornstein-Uhlenbeck (OU)**: $dx = \kappa(\theta - x)dt + \sigma\,dW$ — mean-reverting valuation spreads / pairs.
4. **Vasicek Short-Rate**: Same OU structure parameterized in interest-rate percentage points for BI-Rate / SBN yield paths.
5. **Merton Jump-Diffusion**: GBM augmented with Poisson intensity $\lambda$ and lognormal jump shocks $(\mu_J, \sigma_J)$ — realistic for IDX ARA/ARB gap risk!
6. **Heston Stochastic Volatility**: Coupled price + variance process $dv = \kappa(\theta - v)dt + \xi\sqrt{v}\,dW_v$ with negative leverage correlation $\rho < 0$ generating skewed crash tails.

---

## 4. Multivariate Monte Carlo: Cholesky vs. 21-Day Block Bootstrap (`quantExpansion.ts`)

Implemented in `runMultivariateMonteCarlo`:
- **Parametric Correlated Cholesky**: Decomposes empirical asset covariance $\Sigma = L L^\top$ (`choleskyDecompose`) and draws correlated daily returns $R_t = \mu + L Z_t$. Preserves linear correlations but assumes Gaussian tails.
- **21-Day Non-Parametric Block Bootstrap**: Resamples contiguous **21-trading-day (~1-month) historical blocks** across all portfolio assets simultaneously!
  - *Why Superior for IDX*: Automatically preserves **joint fat tails, crisis correlation spikes, skewness, and GARCH volatility clustering** without assuming normality.

---

## 5. Experimental Quantitative Research Lab (`EXPERIMENTAL_RESEARCH`)

Implemented in `quantExpansion.ts`:
- **Bayesian Return Direction Updater (`runBayesianUpdater`)**: Conjugate Beta-Binomial win-probability update and Normal-Normal posterior return mean given prior assumptions + observed empirical IDX days.
- **2-State Gaussian Markov Regime Model (`runTwoStateMarkovEM`)**: Expectation-Maximization (EM) fitting `Bull / Low-Vol` vs `Bear / High-Vol` hidden regimes with learned transition matrix $P_{ij}$ and stationary probabilities.
- **Shannon Entropy & KL Divergence (`computeEntropyAndKL`)**: Discretizes return distributions into histogram bins to track regime disorder ($H$) and recent-window distributional shift ($D_{KL}(P_{\text{recent}} \| Q_{\text{baseline}})$).
- **Hurst Exponent (`computeHurstExponent`)**: Log-log Rescaled Range ($R/S$) regression slope across sub-window scales:
  - $H < 0.45$: Mean-reverting regime (supports Bollinger/RSI strategies).
  - $H \approx 0.50$: Random walk (weak directional edge).
  - $H > 0.55$: Persistent trending regime (supports SMA/Momentum strategies).

---

## 6. Portfolio Optimization & Black-Litterman (`PortfolioOptimizerPanel.tsx`)

- **4 Systematic Modes (`optimizePortfolioWeights`)**:
  1. `Equal Weight` ($1/N$)
  2. `Minimum Variance` (minimizes $w^\top \Sigma w$)
  3. `Maximum Sharpe` (maximizes $(w^\top \mu - r_f)/\sqrt{w^\top \Sigma w}$)
  4. `Risk Parity` (equalizes marginal risk contributions $w_i (\Sigma w)_i$ so no single high-beta stock dominates risk)
- **Black-Litterman (`computeBlackLittermanPosterior`)**: Blends market-cap implied equilibrium returns $\Pi = \delta \Sigma w_{\text{mkt}}$ with investor subjective views ($Q$, confidence $\in [10\%, 95\%]$ mapped inversely into $\Omega$) to avoid unstable Markowitz corner portfolios.

---

## 7. Deterministic Quant Narrative Engine (`quantNarrative.ts`)

`QuantNarrativePanel` transforms the active Quant Lab results and user portfolio weights into a structured Indonesian+English technical report covering:
1. **Descriptive Readout** (exact metrics: `JB`, `ADF`, `GARCH α+β`, `Hurst H`, `Markov state`).
2. **Diagnostic Why** (tail risk, persistence, regime transitions, PCA concentration).
3. **Predictive Outlook** (horizon percentiles, volatility forecast, regime continuation probabilities).
4. **Prescriptive Action & Portfolio Impact** (concrete options—e.g., trim concentrated high-vol holding, rotate to trend vs mean-reversion rule—with estimated portfolio volatility/drawdown impact), exportable as Markdown or saved directly to `/journal`.
