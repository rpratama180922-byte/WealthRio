# Phase 3 — Complete Feature Learning Manual

Every verified analytical and operational module in WealthRio / WealthTerminal is documented below using a uniform **A–H instructional framework** with realistic **Indonesian Stock Exchange (IDX / BEI)** worked examples.

---

## Module 1: Multi-User Portfolio Ledger, Cost Basis (`AVG_COST` / `FIFO`) & Performance (`XIRR` / `TWR`)

### A. Feature Overview
- **Name**: Multi-User Portfolio Ledger & Performance Engine (`/portfolio`, `/holdings`, `/transactions`).
- **Purpose & Business Value**: Tracks cash deposits, withdrawals, IDX 100-lot equity trades, commissions, final taxes, dividends, splits, and rights issues under strict per-user workspace isolation, separating **investor timing luck (`XIRR`)** from **pure manager skill (`TWR`)**.
- **Access & Relationships**: Accessed via `/portfolio`, `/holdings`, `/transactions`, and the global `+ Transaksi` modal; feeds Risk, X-Ray, Brinson Attribution, Tax Drag, IPS, and AI Briefs.

### B. Theoretical Foundation
Double-entry investment accounting combined with **GIPS Time-Weighted Return (TWR)** and **Money-Weighted Return (MWRR/XIRR)**; **FIFO** vs **Weighted Average Cost** tax-lot accounting.

### C. Mathematical Methodology
- **Buy Cost Basis**: $C_{\text{total}} = q P + F + T$, $\text{AvgCost}_{\text{new}} = \frac{Q_{\text{old}}\text{AvgCost}_{\text{old}} + C_{\text{total}}}{Q_{\text{old}} + q}$.
- **XIRR**: $\sum \frac{CF_i}{(1+\text{XIRR})^{(d_i-d_0)/365}} = 0$ solved via safeguarded Newton-Raphson.
- **TWR**: $\prod_{t=1}^T \left(\frac{V_t}{V_{t-1} + CF_t}\right) - 1$ neutralizing external deposits/withdrawals.

### D. Technical Implementation
- **Source**: `src/lib/finance.ts` (`reconcileLedger`, `computeXIRR`, `computeTWR`, `computeCAGR`), `src/pages/PortfolioPages.tsx`, `src/components/portfolio/TransactionModal.tsx`.
- **API & DB**: `GET/POST/DELETE /api/portfolios`, `POST/DELETE /api/transactions`, `PUT /api/portfolios/:id/targets`; tables `portfolios`, `investment_accounts`, `transactions`, `portfolio_targets`.

### E. Practical Example (IDX `BBCA`)
1. **Jan 2**: Deposit Rp 100.000.000 (`DEPOSIT`).
2. **Jan 3**: Buy 50 lots (`5.000` shares) `BBCA` @ Rp 9.000 + `0.15%` fee (Rp 67.500) -> Cost = Rp 45.067.500 (`AvgCost` = **Rp 9.013,50**), Cash = Rp 54.932.500.
3. **Mar 15**: Buy 50 lots (`5.000` shares) `BBCA` @ Rp 9.800 + `0.15%` fee (Rp 73.500) -> Total Cost = Rp 94.141.000, Combined `AvgCost` = **Rp 9.414,10** (`10.000` shares).
4. **Jun 30**: Sell 40 lots (`4.000` shares) @ Rp 10.200 minus `0.25%` sell fee+PPh (Rp 102.000) -> Net Proceeds = Rp 40.698.000. Under `AVG_COST`, Cost Sold = `4.000 × 9.414,10 = Rp 37.656.400`, Realized Gain = **+Rp 3.041.600**. Under `FIFO`, Cost Sold = `4.000 × 9.013,50 = Rp 36.054.000`, Realized Gain = **+Rp 4.644.000**.

### F. Interpretation
If `TWR > IHSG` while `XIRR < TWR`, your stock selection beat the index, but you added capital near market peaks (timing drag).

### G. Limitations & Biases
IDX personal equity sales are taxed via **0.1% final withholding tax on gross proceeds** regardless of gain/loss; FIFO vs Average Cost therefore alters **accounting P&L** rather than statutory IDX final sell tax, though FIFO/AvgCost remains critical for corporate books and foreign tax reporting.

### H. Practical Exercises
- **Beginner**: Record a 10-lot `BBRI` purchase at Rp 4.800 with `0.15%` fee and verify effective `AvgCost = Rp 4.807,20`.
- **Intermediate**: Add a Rp 50M mid-quarter deposit before a -5% market dip and compare `TWR` vs `XIRR`.
- **Advanced**: Reconcile a `1:2` Stock Split followed by partial `FIFO` vs `AVG_COST` liquidation and explain the retained basis difference.

---

## Module 2: IDX Live Market Overview, Breadth & Treemap Heatmaps

### A. Feature Overview
Displays IHSG (`^JKSE`), `LQ45`, `IDX30`, `USD/IDR`, Top Gainers/Losers, Most Active by turnover, Market Breadth, and D3 Squarified Heatmaps (`/dashboard`, `/markets`, `/sectors`).

### B. Theoretical Foundation
Market Microstructure liquidity (turnover concentration), Cross-Sectional Breadth (`Advance-Decline Line`, `McClellan Oscillator`, `% > SMA50/200`), and Sector Rotation.

### C. Mathematical Methodology
- **McClellan Oscillator**: $\text{EMA}_{19}(\text{Adv} - \text{Dec}) - \text{EMA}_{39}(\text{Adv} - \text{Dec})$.
- **Sector Return**: Weighted or equal mean daily percentage return grouped by IDX-IC sector.

### D. Technical Implementation
- **Source**: `src/pages/MarketPages.tsx`, `src/pages/DividendsAndSectorsPages.tsx`, `src/components/market/MarketHeatmap.tsx`, `SectorDistributionHeatmap.tsx`, `src/lib/quantIndicators.ts` (`computeMarketBreadth`).
- **API & DB**: `GET /api/market/overview`, `GET /api/market/stocks`, `GET /api/market/sectors`, `POST /api/market/sync`; `assets`, `market_prices`, `index_prices`, `sectors`.

### E. Practical Example
If `IHSG` gains `+0.9%` driven solely by `BBCA` (`+2.4%`) and `BREN` (`+4.0%`), while 35 of 50 tracked liquid IDX tickers decline, `McClellan Oscillator` drops negative—revealing narrow mega-cap breadth divergence.

### F. Interpretation
Broad bull markets show rising `A/D Line` and `> 60%` constituents above `SMA 50`; narrow rallies risk swift mean reversion.

### G. Limitations & Biases
Yahoo Finance `.JK` feeds can delay slightly intraday, and breadth computed across the curated `~50+` seeded/synced IDX universe is a liquid large/mid-cap subset rather than all 900+ listed IDX issuers.

### H. Practical Exercises
- **Beginner**: Locate today's highest IDR turnover stock (`Most Active`) on `/markets`.
- **Intermediate**: Compare Financial vs Energy sector performance on `/sectors` alongside `USD/IDR` moves.
- **Advanced**: Identify a bearish breadth divergence between `IHSG` and `% > SMA50` across a 60-day window.

---

## Module 3: Multi-Factor Equity Screener & Institutional Quality Scores

### A. Feature Overview
Filters and ranks IDX stocks across Valuation, Profitability, Solvency, Technicals, Syariah (`ISSI`), Index membership (`LQ45`/`IDX30`), **Piotroski F-Score**, **Altman Z-Score**, and **Greenblatt Magic Formula** (`/screener`).

### B. Theoretical Foundation
Cross-sectional Factor Investing, Piotroski (2000) financial strength scoring, Altman (1968) bankruptcy Z-score, and Greenblatt (2005) Earnings Yield + Return on Capital ranking.

### C. Mathematical Methodology
- **Piotroski F-Score (`0..9`)**: 9 binary tests across ROA, FCF, Profit Growth, Accrual Quality (`FCF>0 & ROE>0`), Leverage cap, Current Ratio, EPS growth, GPM, Revenue growth.
- **Magic Formula**: $100 - \frac{(\text{Rank}_{EY} + \text{Rank}_{ROC})/2 - 1}{N - 1}\times 100$.

### D. Technical Implementation
- **Source**: `src/pages/ScreenerPage.tsx`, `src/lib/quantModels.ts` (`computeFundamentalScoresForStock`, `computeUniverseFundamentalScores`), `src/lib/exporters.ts`.
- **API & DB**: `GET /api/market/stocks`, `GET/POST /api/screeners`; `custom_screeners`, `financial_ratios`.

### E. Practical Example (`ASII` vs `BBCA`)
- `ASII`: Non-bank industrial -> eligible for Altman Z-Score (e.g., `Z = 3.18 -> SAFE`), `PER = 7.4x` (`EY = 13.5%`), `ROE = 16.5%` -> high Magic Formula percentile.
- `BBCA`: Financial sector -> `altmanZone = NOT_APPLICABLE_BANK` because customer deposits (`DPK`) artificially inflate liability ratios under manufacturing Z-score formulas.

### F. Interpretation
F-Score `>= 7` identifies improving fundamentals; Z-Score `< 1.81` warns of balance-sheet stress (non-banks only).

### G. Limitations & Biases
Because annual historical statement series vary per issuer, Piotroski & Altman implementations use **latest published ratio proxies** rather than strict year-over-year delta regressions across every historical line item.

### H. Practical Exercises
- **Beginner**: Filter `LQ45` + `Syariah` + `ROE > 15%` and save a custom screener preset.
- **Intermediate**: Export filtered results to `.xlsx` and inspect Piotroski breakdown failures.
- **Advanced**: Explain why comparing `DER = 6.0` on `BMRI` against `DER = 0.8` on `TLKM` requires sector adjustment.

---

## Module 4: Financial Statements, Multi-Model Equity Valuation & Fundamental Narrative

### A. Feature Overview
Ingests annual Income Statement, Balance Sheet & Cash Flow (`USD` converted to `IDR`), computes ratios, runs **5-Year DCF, Reverse DCF, Gordon & Two-Stage DDM, APV, Owner Earnings, Residual Income, Graham**, football-field sensitivity grids, and the **Fundamental Narrative Advisor** (`/research`, `/valuation`).

### B. Theoretical Foundation
Present Value of Cash Flows (Williams 1938; Damodaran DCF), Modigliani-Miller Adjusted Present Value, Residual Income (Ohlson 1995), and Margin of Safety (Graham & Dodd).

### C. Mathematical Methodology
- **DCF**: $EV = \sum_{t=1}^5 \frac{\text{FCF}_0(1+g)^t}{(1+\text{WACC})^t} + \frac{\text{FCF}_5(1+g_\infty)/(\text{WACC}-g_\infty)}{(1+\text{WACC})^5}$, $IV = (EV - \text{NetDebt})/\text{Shares}$.
- **Reverse DCF**: Bisection solving $\text{DCF}(g^*) = P_{\text{mkt}}$.
- **Graham**: $\sqrt{22.5 \times \text{EPS} \times \text{BVPS}}$.

### D. Technical Implementation
- **Source**: `src/pages/ResearchAndValuationPages.tsx`, `src/lib/finance.ts`, `quantModels.ts`, `quantExpansion.ts`, `institutionalAnalytics.ts`, `fundamentalNarrative.ts`, `FundamentalNarrativePanel.tsx`.
- **API & DB**: `GET /api/market/stocks/:symbol`, `POST /api/market/stocks/:symbol/financials/sync`; `financial_statements`, `financial_statement_items`, `financial_ratios`.

### E. Practical Example (`TLKM` DCF)
- Suppose `FCF_0 = Rp 26T`, `Shares = 99.06B`, `NetDebt = Rp 38T`, `g = 5%`, `g_inf = 3.5%`, `WACC = 10.0%`, `Price = Rp 3.100`:
  - Projected PV(FCF 1–5) $\approx$ Rp 113T; PV(Terminal Value) $\approx$ Rp 312T -> $EV \approx$ Rp 425T -> Equity Value = Rp 387T -> **Intrinsic Value $\approx$ Rp 3.907/share** (+20.7% Margin of Safety).

### F. Interpretation
Use **DCF / Owner Earnings** for non-financial cash generators (`TLKM`, `ICBP`, `UNTR`), **Two-Stage DDM / Residual Income** for banks (`BBCA`, `BBRI`, `BMRI`) where debt is raw material and FCF is distorted.

### G. Limitations & Biases
Terminal Value often represents `65%–80%` of DCF value—a `1%` error in `WACC` or $g_\infty$ swings valuation by `20%+`; always check the interactive WACC $\times g_\infty$ sensitivity matrix and Reverse-DCF implied growth.

### H. Practical Exercises
- **Beginner**: Run `POST /financials/sync` on `ADRO` and verify automatic USD-to-IDR conversion.
- **Intermediate**: Use Reverse DCF on `BBCA` to determine what 5Y growth rate the current market price demands.
- **Advanced**: Cross-compare `Two-Stage DDM` vs `Residual Income` fair value for `BBRI` and generate a Narrative Journal note.

---

## Module 5: Interactive Technical Analysis Workbench (`/technical`)

### A. Feature Overview
Interactive OHLCV TradingView Lightweight Chart with 4 series styles, multi-overlay indicators (`SMA`, `EMA`, `BB`, `VWAP`, `Ichimoku`, `PSAR`, `Donchian`, `Keltner`), 10+ sub-panel oscillators (`RSI`, `MACD`, `Stochastic`, `ADX`, `ATR`, `MFI`, `CMF`, `CCI`, `ROC`, `TRIX`, `Williams %R`, `OBV`, `Aroon`, `Z-Score`), and Fibonacci Retracement.

### B. Theoretical Foundation
Trend Following, Mean Reversion, Volatility Breakout, Volume-Confirmed Flow, and Wilder (1978) Directional Movement.

### C. Mathematical Methodology
See `FORMULA_REFERENCE.md` Section 3 (exact Wilder smoothing for `RSI`/`ATR`/`ADX`, population SD for Bollinger Bands, cumulative `TP × V` for VWAP).

### D. Technical Implementation
- **Source**: `src/pages/TechnicalPage.tsx`, `src/lib/finance.ts`, `src/lib/quantIndicators.ts`, `LightweightPriceChart` (`TerminalPrimitives.tsx`).

### E. Practical Example (`BBRI` Mean-Reversion Setup)
When `BBRI` drops `-8%` in 10 sessions, closing below Lower Bollinger Band (`20,2`), `RSI(14) = 24.5` (`< 30`), while `Z-Score = -2.3` and `MFI(14)` turns up above `25`, confluence signals tactical oversold exhaustion rather than catching a blind falling knife (`ADX` falling from peak confirms fading downtrend).

### F. Interpretation
Separate **Trending Regimes (`ADX > 25`)**—favoring MACD/SMA/Ichimoku—from **Ranging Regimes (`ADX < 20`)**—favoring RSI/Bollinger/Stochastic.

### G. Limitations & Biases
All technical indicators lag price by construction; over-stacking correlated momentum oscillators (`RSI + Stochastic + Williams %R`) creates an illusion of multiple independent confirmations (*multicollinearity*).

### H. Practical Exercises
- **Beginner**: Plot `BBCA` with `SMA 20`, `SMA 50`, and `RSI(14)` to spot Golden Crosses.
- **Intermediate**: Add `ATR(14)` to calculate a `2 × ATR` stop-loss distance below entry.
- **Advanced**: Contrast `OBV` vs `CMF(20)` on a high-volume breakout in `BMRI` to detect accumulation vs distribution.

---

## Module 6: Dividend Tracker & IDX-IC Sector Rotation (`/dividends`, `/sectors`)

### A. Feature Overview
Tracks historical & upcoming IDX dividend payouts, trailing yields vs live price, payout growth, and IDX-IC sector treemaps/valuation comparisons.

### B. Theoretical Foundation
Income Investing (Dividend Yield & Sustainability), Sector Business-Cycle Rotation (Financials vs Energy/Basic Materials vs Consumer Cyclicals/Non-Cyclicals).

### C. Mathematical Methodology
$$\text{Trailing Div Yield}_i = \frac{\sum \text{DPS}_{i,\text{latestFY}}}{P_{i,\text{live}}} \times 100\%$$
Note: Cash yield received by domestic individual IDX investors carries a `10%` statutory tax default (`dividendTaxPct = 0.10`).

### D. Technical Implementation
- **Source**: `src/pages/DividendsAndSectorsPages.tsx`, `src/components/market/SectorDistributionHeatmap.tsx`, `src/server/routes/market.ts`.

### E. Practical Example (`ITMG` / `PTBA` vs `BBCA`)
`PTBA` paying `Rp 397/share` at `Rp 2.750` delivers `14.4%` gross (`13.0%` net after 10% tax), but coal cyclicality risks a dividend cut + ex-date gap-down, whereas `BBCA` at `2.9%` yield grows dividends consistently alongside `>20%` ROE.

### F. Interpretation
Evaluate yield alongside `FCF` coverage and `DER` to avoid **dividend yield traps** caused by collapsing share prices.

### G. Limitations & Biases
TTM yield divides *last* fiscal year's payout by *today's* price—commodity windfall dividends (`ADRO`, `ITMG`, `PTBA`) often drop sharply the following year when coal benchmarks normalize.

### H. Practical Exercises
- **Beginner**: Rank top 5 `LQ45` dividend payers on `/dividends`.
- **Intermediate**: Calculate net after-tax dividend cashflow on 100 lots of `BBRI`.
- **Advanced**: Pair `/sectors` valuation spreads with `EconomicCalendar` BI-Rate shifts to design a rate-cut sector tilt.

---

## Module 7: Portfolio Risk Management, Optimization & Governance (`/risk`, `/portfolio`)

### A. Feature Overview
Measures VaR/CVaR (Historical, Parametric, Monte Carlo), **Euler Component VaR**, Rolling 30D/90D Volatility, 6 Stress Scenarios, 10% ADV Liquidity Exit Runway, Markowitz Efficient Frontier / MinVar / MaxSharpe / Risk Parity / **Black-Litterman**, Financial Independence, Tax Drag, **IPS Compliance Monitor**, and **Real-time Smart Alerts (`/ws/notifications`)**.

### B. Theoretical Foundation
Markowitz (1952) MPT, Sharpe (1964), Black-Litterman (1992), Artzner et al. Coherent Risk (`CVaR`), Euler Homogeneous Risk Allocation, and CFA IPS Governance.

### C. Mathematical Methodology
See `FORMULA_REFERENCE.md` Sections 2 & 7; detailed step-by-step proofs in `RISK_MANAGEMENT.md`.

### D. Technical Implementation
- **Source**: `src/pages/RiskPage.tsx`, `src/components/risk/*`, `src/components/intelligence/*`, `src/components/portfolio/*`, `src/lib/{analytics,quantModels,quantExpansion,wealthIntelligence,volatility}.ts`, `src/server/services/portfolioAlertEngine.ts`.

### E. Practical Example
A portfolio holding `50% BBCA`, `30% TLKM`, `20% BREN`: even though `BREN` is only `20%` of capital, if its annualized vol is `68%` vs `BBCA`'s `21%`, **Euler Component VaR** typically reveals `BREN` contributes **`> 45%` of total portfolio tail risk**, justifying Black-Litterman capping or Risk Parity rebalancing.

### F. Interpretation
Monitor **Component VaR % vs Weight %**—whenever risk share exceeds capital share by `> 1.5x`, position sizing is uncompensated unless conviction/alpha justifies it.

### G. Limitations & Biases
Historical variance-covariance matrices assume stable correlations; during systemic panics (e.g., March 2020 COVID shock), equity correlations spike toward `1.0`—which is why deterministic **Stress Tests** must supplement Gaussian VaR.

### H. Practical Exercises
- **Beginner**: Compute 10% ADV days-to-exit for your holdings under Liquidity Resilience.
- **Intermediate**: Configure a `WEIGHT_PCT > 30%` Smart Alert rule and test `/portfolio-alerts/preview-evaluate`.
- **Advanced**: Apply a `+15%` bullish Black-Litterman view on `BMRI` at `65%` confidence and inspect posterior weight shifts.

---

## Module 8: Quantitative & Statistical Research Lab (`/quant-lab`)

### A. Feature Overview
Provides Empirical Econometrics (`Jarque-Bera`, `Q-Q`, `ACF/PACF + Ljung-Box`, `ADF`, `OLS vs IHSG`, `GARCH(1,1)`, `PCA`), Stochastic SDE Simulator (`GBM`, `ABM`, `OU`, `Vasicek`, `Merton Jump`, `Heston`), Multivariate Cholesky & 21-Day Block Bootstrap Monte Carlo, Experimental Lab (`Bayesian Updater`, `2-State Markov EM`, `Shannon Entropy/KL`, `Hurst R/S`), and `QuantNarrativePanel`.

### B. Theoretical Foundation
Time-series econometrics (Box-Jenkins, Engle ARCH/GARCH, Dickey-Fuller), Ito Stochastic Calculus, Non-parametric Block Bootstrap, Hidden Markov Regime Filtering, and Econophysics (Hurst).

### C. Mathematical Methodology
See `FORMULA_REFERENCE.md` Section 5 and full walkthrough in `QUANTITATIVE_ANALYSIS.md`.

### D. Technical Implementation
- **Source**: `src/pages/QuantLabPage.tsx`, `src/lib/{quantModels,quantExpansion,quantNarrative}.ts`, `src/components/quant/QuantNarrativePanel.tsx`.

### E. Practical Example (`BBRI` Econometrics)
Running `BBRI` daily returns commonly yields `Excess Kurtosis > 4.0`, `Jarque-Bera p < 0.001` (rejecting normality -> fat tails), `ADF` price level non-stationary vs return series strongly stationary (`tau < -10`), and `GARCH(1,1)` $\alpha + \beta \approx 0.94$ showing high volatility persistence.

### F. Interpretation
Fat tails (`JB p < 0.05`) invalidate pure Normal VaR; use **21-Day Block Bootstrap** rather than IID Normal Monte Carlo to preserve volatility clustering!

### G. Limitations & Biases
Experimental Lab signals (`Markov Regime`, `Hurst R/S`) are explicitly labeled `EXPERIMENTAL_RESEARCH`—overfitting short lookback samples (`< 250` bars) produces unstable regime transitions.

### H. Practical Exercises
- **Beginner**: Compare price-level `ADF` vs daily-return `ADF` on `BBCA`.
- **Intermediate**: Contrast `GBM` vs `Merton Jump-Diffusion` 5th percentile downside paths.
- **Advanced**: Generate a `QuantNarrativePanel` brief and audit whether the recommended portfolio action aligns with `Hurst` persistence vs mean reversion.

---

## Module 9: Python Institutional Strategy Backtester (`/backtest`)

### A. Feature Overview
Runs historical simulations over IDX equities using 6 strategies (`SMA_CROSS`, `RSI_REVERSION`, `MACD_TREND`, `BOLLINGER_MEAN_REVERSION`, `VALUE_MOMENTUM`, `QUALITY_DIVIDEND`) across `ALL`, `LQ45`, `IDX30`, or `SECTOR` universes, enforced in `100`-share lots with IDX commissions, PPh final tax, slippage, dividend tax, and persisted run inspection.

### B. Theoretical Foundation
Systematic Rule-Based Strategy Validation, Risk-Adjusted Performance (`Sharpe`, `Sortino`, `Calmar`), and Execution Friction Analysis.

### C. Mathematical Methodology
Full fill rules, equity accounting, Profit Factor, Expectancy, and lot sizing documented in `BACKTESTING_MANUAL.md`.

### D. Technical Implementation
- **Source**: `python/backtester.py`, `python/test_backtester.py`, `src/server/routes/quant.ts`, `src/pages/BacktestPages.tsx`.

### E. Practical Example (`SMA_CROSS` 20/50 on `LQ45`)
`Rp 100.000.000` initial capital, max `5` concurrent positions (`~20%` each), `100`-share IDX lot rounding, `0.15%` buy fee, `0.25%` sell fee+tax, `0.10%` slippage. Even if `18%` gross return is earned, `80` round-trip trades incur `~4.8%` cumulative friction—showing why turnover discipline determines net alpha.

### F. Interpretation
Require `Profit Factor > 1.3`, reasonable trade count (`>= 20`), and benchmark-beating `Sharpe` & lower `MaxDD` than `IHSG` before treating any rule as viable.

### G. Limitations & Biases (CRITICAL)
Price bars enforce strict look-ahead & `listingDate`/`delistingDate`/`historicalIndices` survivorship checks, **but** `src/server/routes/quant.ts` currently injects `ratioMap` from each asset's **latest DB financial period**—meaning `VALUE_MOMENTUM` and `QUALITY_DIVIDEND` suffer from fundamental look-ahead bias unless evaluated cautiously.

### H. Practical Exercises
- **Beginner**: Run `SMA_CROSS` vs `RSI_REVERSION` on `IDX30` and compare trade counts & fees paid.
- **Intermediate**: Double slippage from `10 bps` to `30 bps` and observe Sharpe degradation.
- **Advanced**: Write a walk-forward out-of-sample protocol testing parameters on 2022–2023 and validating untouched on 2024–2025.

---

## Module 10: Fixed Income (SBN) & Derivatives Workbench (`/derivatives-bonds`)

### A. Feature Overview
Interactive Fixed Income (Nelson-Siegel Yield Curve, SBN/Corporate Bond Pricer, Macaulay/Modified Duration, Convexity, DV01, Maturity Ladder) and Derivatives (Black-Scholes-Merton + 5 Greeks, CRR Binomial American/European Tree, Newton-Raphson Implied Vol, Multi-Leg Strategy Payoff, Cost-of-Carry Futures).

### B. Theoretical Foundation
Term Structure Modeling (Nelson-Siegel 1987), Fixed-Income Duration/Convexity Immunization, Option Pricing (Black-Scholes-Merton 1973; Cox-Ross-Rubinstein 1979).

### C. Mathematical Methodology
See `FORMULA_REFERENCE.md` Section 6.

### D. Technical Implementation
- **Source**: `src/pages/FixedIncomeDerivativesPage.tsx`, `src/lib/institutionalAnalytics.ts`.

### E. Practical Example (Indonesian SBN `FR0096` / `FR0100`)
Suppose 10-year `FR` bond pays `6.625%` semi-annual coupon, Face = `Rp 100.000.000`, `YTM = 6.95%`:
- **Clean Price** drops to **~97.68% of Par** (`Rp 97.68M`), `Modified Duration ≈ 6.85 years`, `DV01 ≈ Rp 66.900` per `1 bps` yield rise.

### F. Interpretation
Use `DV01` and `Convexity` to size duration risk against Bank Indonesia rate cycles; use Multi-Leg Payoffs (`Covered Call`, `Protective Put`, `Bull Call Spread`) to understand convexity and theta decay conceptually.

### G. Limitations & Biases
Explicitly marked **`REFERENCE_BENCHMARK` / `MODEL_BASED` / `SIMULATED`**—yield curves and option calculators do not pull live PHEI SBN orderbooks or listed IDX equity options (IDX lacks an active single-stock options market).

### H. Practical Exercises
- **Beginner**: Increase SBN YTM from `6.5%` to `7.5%` on a 10-year bond and verify price drop using `Modified Duration + Convexity`.
- **Intermediate**: Solve Implied Volatility for an ATM call priced at `8%` of spot with `T = 0.25`.
- **Advanced**: Construct a 5-rung equal SBN ladder (`2Y, 4Y, 6Y, 8Y, 10Y`) and compare its portfolio DV01 against a 10Y bullet bond.

---

## Module 11: Academic Research & Asset Pricing Lab (`/academy`)

### A. Feature Overview
Connects empirical IDX stock & portfolio returns to **CAPM Security Market Line (SML)**, **Fama-French 3-Factor, Carhart 4-Factor, Fama-French 5-Factor OLS Regressions**, and **Residual Income / Owner Earnings / Graham** sandboxes (`/academy`).

### B. Theoretical Foundation
CAPM (Sharpe 1964), Fama-French (1993, 2015), Carhart (1997), Ohlson Residual Income.

### C. Mathematical Methodology
Excess return OLS: $R_{i,t} - R_{f,t} = \alpha + \beta_M(R_{m,t}-R_{f,t}) + \beta_s\text{SMB}_t + \beta_v\text{HML}_t + \beta_w\text{WML}_t + \dots + \varepsilon_t$.

### D. Technical Implementation
- **Source**: `src/pages/AcademicResearchLabPage.tsx`, `src/lib/quantModels.ts` (`computeCAPMSecurityMarketLine`, `runEmpiricalIDXFactorRegression`), `src/lib/institutionalAnalytics.ts`.

### E. Practical Example
Regressing a Value-tilted portfolio (`ASII`, `ITMG`, `BMRI`) under `FF3` shows positive significant `HML` loading (`t > 2.0`), explaining why apparent CAPM alpha disappears once value risk exposure is priced.

### F. Interpretation
Check `t-Stat >= 1.96` (`p < 0.05`) and `Adjusted R²`—statistically insignificant `alpha` means factor exposures explain return without genuine idiosyncratic skill.

### G. Limitations & Biases
Cross-sectional `SMB/HML/WML/RMW/CMA` factors are constructed live from the active IDX universe when `>= 4` deep matched histories exist, falling back to deterministic IHSG volatility-linked factor proxies if history is shallow.

### H. Practical Exercises
- **Beginner**: Locate stocks plotting above the CAPM Security Market Line (positive Jensen's Alpha).
- **Intermediate**: Run `CAPM` vs `FF5` on `BBCA` and observe how `R²` changes.
- **Advanced**: Evaluate whether a Momentum tilt (`WML`) explains your portfolio's trailing outperformance.

---

## Module 12: AI Financial Intelligence, Grounded Market Briefs & Deterministic Advisors

### A. Feature Overview
Pairs server-side **Gemini AI** (`DailyIntelligenceBrief`, `MarketIntelligenceSummary` with Google Search Grounding + News RSS, `AI Stock Narrative`, `Multi-Perspective 6-Lens + Adversarial Council`, `AI Copilot`) with zero-latency **Deterministic Client Narrative Engines** (`QuantNarrativePanel`, `FundamentalNarrativePanel`).

### B. Theoretical Foundation
Behavioral Sentiment Analysis, Multi-Discipline Investment Committee Governance (Devil's Advocate debiasing), and Rule-Based Expert Decision Trees.

### C. Mathematical Methodology
No stochastic weight optimization inside LLM prompts; deterministic engines apply strict numerical threshold trees (e.g., `MoS >= 20%`, `F-Score >= 7`, `JB p < 0.05`, `Hurst > 0.55`).

### D. Technical Implementation
- **Source**: `src/server/routes/quant.ts`, `src/components/dashboard/{DailyIntelligenceBrief,MarketIntelligenceSummary}.tsx`, `src/components/research/{ResearchCommandPanels,FundamentalNarrativePanel}.tsx`, `src/components/quant/QuantNarrativePanel.tsx`, `src/lib/{dailyBrief,marketIntelligenceSummary,fundamentalNarrative,quantNarrative}.ts`.

### E. Practical Example
Asking `MarketIntelligenceSummary` about a portfolio holding `BBRI (40%)` and `ADRO (25%)` on a BI-Rate hold + thermal coal rally fetches live Indonesian news via Google Search Grounding + RSS, summarizes macro tone persuasively, tags `ADRO` `POSITIF` and `BBRI` `NETRAL/WASPADA`, and proposes rebalancing trim/hold rules.

### F. Interpretation
Use **Gemini AI** for unstructured news synthesis and adversarial blind-spot discovery; verify every quantitative number directly against the deterministic terminal tables.

### G. Limitations & Biases
LLMs require `GEMINI_API_KEY` and can hallucinate outside grounded citations; when unavailable, server routes degrade cleanly to deterministic rule-based Indonesian summaries.

### H. Practical Exercises
- **Beginner**: Refresh `Market Intelligence Summary` and click a verified source link to cross-check sentiment.
- **Intermediate**: Trigger `Multi-Perspective Council` on `TLKM` and read the Adversarial Devil's Advocate counter-thesis.
- **Advanced**: Save a `FundamentalNarrativePanel` recommendation to `JournalPage` alongside a bull/bear thesis.

---

## Module 13: Watchlists, Theses, Journal, Reports & Data Center (`/watchlists`, `/journal`, `/reports`, `/data-center`, `/settings`)

### A. Feature Overview
Complete workflow loop: Watchlists with target buy/sell alerts, Research Journal & Investment Theses, Institutional Printable/Markdown/PDF/4-Sheet Excel/CSV/JSON Reports, Data Sync & Quality Audit Console, and Accounting/Tax/Risk Settings.

### B. Theoretical Foundation
Behavioral Finance (pre-commitment theses combat hindsight & confirmation bias), GIPS-inspired reporting transparency, and Data Quality Governance.

### C. Mathematical Methodology
Watchlist distance-to-target %: $(P_{\text{target}} / P_{\text{live}} - 1) \times 100\%$; Data Staleness checks in business days.

### D. Technical Implementation
- **Source**: `src/pages/WorkspaceToolsPages.tsx`, `src/components/reports/InstitutionalReportPrintPanel.tsx`, `src/lib/exporters.ts`, `src/server/routes/{portfolio,market}.ts`.

### E. Practical Example
Pre-committing a `TLKM` thesis on `/journal` (`Buy target Rp 2.950`, `Bear trigger: Telkomsel ARPU < Rp 42k`) prevents panic selling during noise and creates a verifiable audit trail.

### F. Interpretation
Use `/data-center` before trusting unusual screener/backtest spikes—inspect `data_quality_issues` for outlier warnings first.

### G. Limitations & Biases
PDF/Excel exports capture point-in-time browser state; JSON full backup (`/api/backup/export`) preserves user workspace state safely across environments.

### H. Practical Exercises
- **Beginner**: Export a 4-sheet `.xlsx` portfolio workbook from `/reports`.
- **Intermediate**: Run `POST /api/market/sync` from `/data-center` and verify job completion timestamp.
- **Advanced**: Switch `costBasisMethod` in `/settings` from `AVG_COST` to `FIFO` and export a full JSON workspace snapshot.
