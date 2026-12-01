# Complete Financial & Quantitative Formula Reference

Every equation below is bound directly to its verified implementation in `src/lib/` or `python/backtester.py`.

---

## 1. Portfolio Accounting, Ledger & Return Metrics (`src/lib/finance.ts`)

### 1.1 Cost Basis & Realized P&L (`reconcileLedger`)
Let transaction $t$ have shares $q_t > 0$, unit price $P_t$, fee $F_t$, tax $T_t$.
- **Acquisition (`BUY`, `RIGHTS_ISSUE`, `TRANSFER_IN`)**:
  $$\text{TotalCost}_t = q_t P_t + F_t + T_t, \qquad c_{\text{unit},t} = \frac{\text{TotalCost}_t}{q_t}$$
  $$\text{AvgCost}_{\text{new}} = \frac{Q_{\text{prev}}\text{AvgCost}_{\text{prev}} + \text{TotalCost}_t}{Q_{\text{prev}} + q_t}$$
- **Disposition (`SELL`, `TRANSFER_OUT`)**:
  $$\text{NetProceeds}_t = q_t P_t - F_t - T_t$$
  - Under `AVG_COST`: $\text{CostSold}_t = q_t \cdot \text{AvgCost}$.
  - Under `FIFO`: $\text{CostSold}_t = \sum_{k} \min(q_{\text{rem}}, q_{\text{lot},k}) \cdot c_{\text{lot},k}$ dequeued oldest-first.
  - Realized P&L (`SELL` only): $\text{RealizedPnL}_t = \text{NetProceeds}_t - \text{CostSold}_t$.
- **Split / Reverse Split / Bonus (`ratio` $R$)**: $Q_{\text{new}} = Q \cdot R$, $\text{AvgCost}_{\text{new}} = \text{AvgCost} / R$.

### 1.2 Money-Weighted Return — XIRR (`computeXIRR`)
Solves NPV $= 0$ over dated cashflows $(C_i, d_i)$ using safeguarded Newton-Raphson (bisection fallback over $[-0.99, 50]$):
$$\sum_{i=0}^{n} \frac{C_i}{(1 + \text{XIRR})^{(d_i - d_0)/365}} = 0$$

### 1.3 Time-Weighted Return — TWR (`computeTWR`) & CAGR (`computeCAGR`)
- Daily sub-period return neutralizing external cashflow $CF_t$:
  $$r_t = \frac{V_t - (V_{t-1} + CF_t)}{V_{t-1} + CF_t}, \qquad \text{TWR} = \prod_{t=1}^{T}(1 + r_t) - 1$$
- Compound Annual Growth Rate over $N$ calendar days:
  $$\text{CAGR} = \left(\frac{V_{\text{end}}}{V_{\text{start}}}\right)^{365/N} - 1$$

### 1.4 IDX Rebalancing (`computeRebalancePlan`, $L = 100$ shares/lot)
$$\text{TargetVal}_i = w_i^{\text{target}} V_{\text{port}}, \qquad \Delta_i = \text{TargetVal}_i - V_i, \qquad \text{Lots}_i = \left\lfloor \frac{|\Delta_i|}{P_i \cdot 100} \right\rfloor$$

---

## 2. Portfolio Risk, Attribution & Optimization

### 2.1 Core Risk Metrics (`computeRiskMetrics`, `src/lib/finance.ts`)
- **Annualized Volatility**: $\sigma_{\text{ann}} = \sqrt{252} \cdot \sqrt{\frac{1}{n-1}\sum_{t=1}^n (r_t - \bar{r})^2}$
- **Sharpe Ratio**: $\text{Sharpe} = \frac{\bar{r}_{\text{ann}} - r_f}{\sigma_{\text{ann}}}$ ($r_f = 6\%$ default BI/SBN proxy)
- **Sortino Ratio**: $\text{Sortino} = \frac{\bar{r}_{\text{ann}} - r_f}{\sigma_{\text{down,ann}}}$, where $\sigma_{\text{down}} = \sqrt{252 \cdot \frac{1}{n}\sum \min(0, r_t - r_{f,\text{daily}})^2}$
- **Maximum Drawdown**: $\text{MaxDD} = \min_{t} \left(\frac{V_t}{\max_{s \le t} V_s} - 1\right)$
- **Historical VaR ($\alpha \in \{5\%, 1\%\}$) & CVaR**:
  $$\text{VaR}_{1-\alpha} = \text{Quantile}_{\alpha}(r), \qquad \text{CVaR}_{1-\alpha} = \mathbb{E}[r \mid r \le \text{VaR}_{1-\alpha}]$$
- **Beta vs IHSG**: $\beta = \frac{\text{Cov}(r_p, r_m)}{\text{Var}(r_m)}$

### 2.2 Euler Component VaR & Extended Metrics (`src/lib/quantModels.ts`)
- **Marginal VaR**: $\text{MVaR}_i = -z_{1-\alpha} \cdot \frac{\text{Cov}(R_i, R_p)}{\sigma_p}$
- **Component VaR**: $\text{CVaR}^{\text{comp}}_i = w_i \cdot \text{MVaR}_i$, preserving exact Euler additivity $\sum_i \text{CVaR}^{\text{comp}}_i = -z_{1-\alpha}\sigma_p$.
- **Ulcer Index**: $\text{UI} = \sqrt{\frac{1}{T}\sum_{t=1}^T \text{DD}_t^2}$
- **Omega Ratio**: $\Omega(\theta) = \frac{\sum \max(r_t - \theta, 0)}{\sum \max(\theta - r_t, 0)}$ ($\theta = r_f / 252$)
- **Modigliani $M^2$**: $M^2 = r_f + \text{Sharpe}_p \cdot \sigma_{\text{bench}}$
- **Upside / Downside Capture**: Ratio of compounded portfolio return to compounded benchmark return across days where $r_{m,t} > 0$ (or $r_{m,t} < 0$).

### 2.3 Brinson-Fachler Attribution (`runBrinsonAttribution`, `src/lib/quantExpansion.ts`)
For sector $k$ with portfolio weight $w_{p,k}$, benchmark weight $w_{b,k}$, returns $R_{p,k}, R_{b,k}$ and total benchmark return $R_B$:
$$\text{Allocation}_k = (w_{p,k} - w_{b,k})(R_{b,k} - R_B), \quad \text{Selection}_k = w_{b,k}(R_{p,k} - R_{b,k}), \quad \text{Interaction}_k = (w_{p,k} - w_{b,k})(R_{p,k} - R_{b,k})$$

### 2.4 Optimization & Black-Litterman (`optimizePortfolioWeights` & `computeBlackLittermanPosterior`)
- **Min Variance / Max Sharpe**: Solved over annualized covariance $\Sigma$ via Monte Carlo simplex frontier & Newton/gradient optimization; **Risk Parity** equalizes risk budgets $w_i (\Sigma w)_i / (w^\top \Sigma w) = 1/N$.
- **Black-Litterman Equilibrium Prior**: $\Pi = \delta \Sigma w_{\text{mkt}}$ ($\delta = 2.5$ default, $\tau = 0.05$).
- **Black-Litterman Posterior Excess Return**:
  $$\mathbb{E}[R_{\text{post}}] = \left[(\tau\Sigma)^{-1} + P^\top \Omega^{-1} P\right]^{-1}\left[(\tau\Sigma)^{-1}\Pi + P^\top \Omega^{-1} Q\right], \qquad \omega_{ii} = \tau \sigma_i^2 \frac{1 - \text{conf}_i}{\text{conf}_i}$$

---

## 3. Technical Indicators (`finance.ts` & `quantIndicators.ts`)

| Indicator | Formula Summary | File |
|---|---|---|
| **SMA ($N$)** | $\frac{1}{N}\sum_{k=0}^{N-1} C_{t-k}$ | `finance.ts` |
| **EMA ($N$)** | $k \cdot C_t + (1 - k)\text{EMA}_{t-1}$, $k = \frac{2}{N+1}$ | `finance.ts` |
| **RSI ($14$)** | $100 - \frac{100}{1 + \text{AvgGain}_t/\text{AvgLoss}_t}$ (Wilder smoothing) | `finance.ts` |
| **MACD ($12,26,9$)** | $\text{EMA}_{12} - \text{EMA}_{26}$; $\text{Signal} = \text{EMA}_9(\text{MACD})$; $\text{Hist} = \text{MACD} - \text{Signal}$ | `finance.ts` |
| **Bollinger Bands ($20,2$)** | $\text{SMA}_{20} \pm 2\sigma_{20}$ (population SD) | `finance.ts` |
| **ATR ($14$)** | Wilder smoothing of $\text{TR}_t = \max(H_t - L_t, |H_t - C_{t-1}|, |L_t - C_{t-1}|)$ | `finance.ts` |
| **Stochastic ($14,3$)** | $\%K = 100\frac{C_t - L_{14}}{H_{14} - L_{14}}$; $\%D = \text{SMA}_3(\%K)$ | `finance.ts` |
| **OBV** | Cumulative signed volume $\text{OBV}_{t-1} + \text{sgn}(C_t - C_{t-1})V_t$ | `finance.ts` |
| **ADX ($14$)** | Wilder smoothed $+DI = 100\frac{+DM}{\text{ATR}}, -DI = 100\frac{-DM}{\text{ATR}}$, $\text{DX} = 100\frac{|+DI - -DI|}{+DI + -DI}$ | `quantIndicators.ts` |
| **Williams %R ($14$)** | $-100 \frac{H_{14} - C_t}{H_{14} - L_{14}}$ | `quantIndicators.ts` |
| **CCI ($20$)** | $\frac{TP_t - \text{SMA}_{20}(TP)}{0.015 \cdot \text{MeanDev}_{20}(TP)}$, $TP = \frac{H+L+C}{3}$ | `quantIndicators.ts` |
| **MFI ($14$)** | Volume-weighted RSI on $TP_t \cdot V_t$ money flow | `quantIndicators.ts` |
| **CMF ($20$)** | $\frac{\sum_{20} \frac{(C-L)-(H-C)}{H-L} V_t}{\sum_{20} V_t}$ | `quantIndicators.ts` |
| **VWAP** | $\frac{\sum TP_i V_i}{\sum V_i}$ | `quantIndicators.ts` |
| **TRIX ($15$)** | 1-day % ROC of triple-smoothed $\text{EMA}(\text{EMA}(\text{EMA}(C)))$ | `quantIndicators.ts` |
| **Ichimoku ($9,26,52$)** | Tenkan $(H_9+L_9)/2$, Kijun $(H_{26}+L_{26})/2$, Span A/B shifted forward 26 bars | `quantIndicators.ts` |
| **Keltner / Donchian** | $\text{EMA}_{20} \pm m \cdot \text{ATR}_{10}$ / $[L_N, H_N]$ | `quantIndicators.ts` |
| **Market Breadth** | Cumulative A/D Line, McClellan Osc ($\text{EMA}_{19}(\text{NetAdv}) - \text{EMA}_{39}(\text{NetAdv})$), `% > SMA50/200` | `quantIndicators.ts` |

---

## 4. Equity Valuation & Quality Scores

- **5-Year DCF (`calculateDCF`)**:
  $$EV = \sum_{t=1}^{5} \frac{\text{FCF}_0(1+g)^t}{(1+\text{WACC})^t} + \frac{\text{FCF}_5(1+g_\infty)/(\text{WACC}-g_\infty)}{(1+\text{WACC})^5}, \qquad IV_{\text{share}} = \frac{EV - \text{NetDebt}}{\text{Shares}}$$
- **Reverse DCF (`computeReverseDCF`, `quantExpansion.ts`)**: Bisection root-finder solving $\text{DCF}(g^*) = P_{\text{mkt}}$ for implied 5-year FCF growth rate $g^*$.
- **Gordon & Two-Stage DDM**:
  $$V_{\text{Gordon}} = \frac{D_0(1+g)}{K_e - g}, \qquad V_{\text{2Stage}} = \sum_{t=1}^{H} \frac{D_0(1+g_h)^t}{(1+K_e)^t} + \frac{D_H(1+g_s)/(K_e - g_s)}{(1+K_e)^H}$$
- **APV (`calculateAPVValuation`)**: $V_{\text{firm}} = EV_{\text{unlev}}(K_u) + \text{Debt} \cdot \tau - p_{\text{distress}} c_{\text{distress}} EV_{\text{unlev}}$.
- **Owner Earnings (`calculateOwnerEarnings`, `institutionalAnalytics.ts`)**: $\text{OCF} - \text{MaintCapEx}$; **Residual Income**: $BV_0 + \sum \frac{(ROE - K_e)BV_{t-1}}{(1+K_e)^t}$; **Graham**: $\sqrt{22.5 \cdot \text{EPS} \cdot \text{BVPS}}$.
- **Piotroski F-Score / Altman Z-Score / Magic Formula (`quantModels.ts`)**: 9-point profitability/leverage/efficiency checklist; 5-ratio Z-score (`SAFE > 2.99`, `GREY 1.81–2.99`, `DISTRESS < 1.81`, excluded for Banks); Greenblatt cross-sectional rank average of Earnings Yield ($1/\text{PER}$) and ROIC/ROE.

---

## 5. Econometrics, Stochastic Processes & Experimental Quant (`quantModels.ts`, `quantExpansion.ts`)

- **Jarque-Bera Normality**: $\text{JB} = \frac{n}{6}\left(S^2 + \frac{(K-3)^2}{4}\right)$, $p = e^{-\text{JB}/2}$ ($\chi^2_2$).
- **ADF Stationarity**: OLS on $\Delta y_t = c + \gamma y_{t-1} + \phi \Delta y_{t-1} + \varepsilon_t$; $\tau = \hat{\gamma}/\text{SE}(\hat{\gamma})$ vs `-2.88` 5% critical value.
- **Ljung-Box Q**: $Q(m) = n(n+2)\sum_{k=1}^m \frac{\hat{\rho}_k^2}{n-k}$.
- **GARCH(1,1)**: $\sigma_t^2 = \omega + \alpha \varepsilon_{t-1}^2 + \beta \sigma_{t-1}^2$ ($\alpha + \beta < 1$, grid/likelihood calibrated).
- **PCA**: Symmetric covariance Jacobi eigenvalue decomposition extracting eigenvectors & cumulative explained variance ratio.
- **Stochastic SDEs (`simulateStochasticProcess`)**: Euler/exact discretizations of **GBM** ($dS = \mu S\,dt + \sigma S\,dW$), **ABM**, **Ornstein-Uhlenbeck** ($dx = \kappa(\theta - x)dt + \sigma dW$), **Vasicek**, **Merton Jump-Diffusion** (Poisson jumps), **Heston Stochastic Volatility** ($dv = \kappa(\theta - v)dt + \xi\sqrt{v}dW_v$ with correlated Wiener shocks $\rho$).
- **Experimental (`quantExpansion.ts`)**: **Bayesian Beta-Binomial & Normal Conjugate**, **2-State Gaussian Markov EM (HMM)**, **Shannon Entropy** $H = -\sum p_i \ln p_i$ & **KL Divergence** $D_{KL}(P\|Q)$, **Hurst Exponent** via Rescaled Range ($R/S \propto n^H$).

---

## 6. Fixed Income, Derivatives & Macro (`institutionalAnalytics.ts`)

- **Nelson-Siegel Yield Curve**: $y(m) = \beta_0 + \beta_1 \frac{1 - e^{-m/\lambda}}{m/\lambda} + \beta_2 \left(\frac{1 - e^{-m/\lambda}}{m/\lambda} - e^{-m/\lambda}\right)$.
- **Bond Pricing, Macaulay/Modified Duration, Convexity & DV01**:
  $$P = \sum_{t=1}^{N} \frac{C/f}{(1+y/f)^t} + \frac{F}{(1+y/f)^N}, \quad D_{\text{mod}} = \frac{D_{\text{Mac}}}{1+y/f}, \quad \text{DV01} = \frac{D_{\text{mod}} \cdot P}{10000}$$
- **Black-Scholes-Merton & CRR Binomial & IV**: Continuous dividend yield $q$ BSM with full analytical $\Delta, \Gamma, \nu, \Theta, \rho$; CRR tree ($u = e^{\sigma\sqrt{\Delta t}}$, $d = 1/u$) supporting American early exercise; Newton-Raphson Implied Volatility using Vega derivative.
- **Futures Cost-of-Carry**: $F = S \cdot e^{(r + u - q)T}$.
- **Taylor Rule**: $i^* = r^* + \pi + 0.5(\pi - \pi^*) + 0.5 y_{\text{gap}}$.

---

## 7. Wealth Tax, Liquidity & FI (`wealthIntelligence.ts`)

- **IDX Sell Tax & Dividend Tax**: Net Sell Drag $= \text{BrokerSell} + 0.001$ PPh Final; Dividend Net $= D_{\text{gross}}(1 - 0.10)$.
- **10% ADV Days-to-Exit**: $\text{Days}_i = \frac{V_{\text{pos},i}}{0.10 \cdot \text{ADV}_{30D,i}}$ (`Tier 1 <= 1d`, `Tier 2 <= 5d`, `Tier 3 > 5d`).
- **FI Corpus & Coast FI**: $\text{Corpus} = \frac{12 \cdot \text{Expense}}{\text{SWR}}$, $\text{CoastFI} = \frac{\text{Corpus}}{(1 + r_{\text{real}})^T}$.
