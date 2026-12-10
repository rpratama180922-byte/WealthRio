# InvestOS / WealthTerminal — 27-Module Expansion Audit & Execution Plan

> Generated for Phase 1 & Phase 2 of the Investment & Portfolio Intelligence Expansion.
> Principle: **Extend, Don't Duplicate. Improve, Don't Break. Validate, Don't Assume. Integrate, Don't Rewrite.**

---

## 1. Repository Architecture Summary

- **Frontend**: React 19 + TypeScript + Vite (`src/App.tsx`, `src/pages/*`, `src/components/*`), styled with Tailwind CSS v4 (`Plus Jakarta Sans` + `JetBrains Mono`, `tabular-nums` discipline, light `#F5F7FA`/`#FFFFFF` and dark `#0B0D13`/`#141824` polarity).
- **Charts & Visualization**: Apache ECharts (`EChartBox`), TradingView `lightweight-charts` (`LightweightPriceChart`), D3 (`d3`), Recharts.
- **Backend**: Express (`server.ts`, `src/server/routes/{health,market,portfolio,quant}.ts`), Drizzle ORM + PostgreSQL (`src/db/schema.ts`, 57 tables) with graceful local `mockDb` fallback and `X-Workspace-User` multi-user workspace isolation.
- **Quant & Market Services**:
  - `src/lib/{finance,analytics,institutionalAnalytics,quantExpansion,wealthIntelligence,volatility,quantIndicators}.ts`
  - `src/services/marketData/{providers,syncService,validation,seedCatalog}.ts`
  - `python/backtester.py` (PIT universe, anti-lookahead, Walk-Forward OOS, Monte Carlo Bootstrap).

---

## 2. 27-Module Feature Audit Matrix

| # | Module | Status Before | Plan Action | Target Files |
|---|---|---|---|---|
| 01 | Market Overview & Breadth | **Complete** | Preserve existing IHSG/Indices/Breadth/Calendar | `MarketPages.tsx`, `EconomicCalendar.tsx` |
| 02 | Equity Screener | **Incomplete** | Add **Piotroski F-Score**, **Altman Z-Score** (with Bank/Financial caveat), **Magic Formula**, & Risk-Return/Valuation Scatter | `quantModels.ts`, `ScreenerPage.tsx` |
| 03 | Fundamental Statements & Ratios | **Complete** | Preserve annual IS/BS/CF & Yahoo IDX sync | `MarketPages.tsx`, `providers.ts` |
| 04 | Technical & Quant Workbench | **Complete** | Preserve 18 causal indicators & OHLC chart | `TechnicalPage.tsx`, `quantIndicators.ts` |
| 05 | Intrinsic Valuation Suite | **Incomplete** | Add **Two-Stage DDM**, **APV / SOTP**, **Valuation Football-Field Range Chart**, color-coded sensitivity heatmap | `quantModels.ts`, `ResearchAndValuationPages.tsx` |
| 06 | Fixed Income & Bond Analytics | **Missing** | Build Yield Curve (Nelson-Siegel / Linear), Bond Pricer, YTM/YTC, Macaulay/Modified/Effective Duration, Convexity, DV01, Credit Spread, Bond Ladder | `fixedIncomeAndDerivatives.ts`, `FixedIncomeDerivativesPage.tsx` |
| 07 | Asset Pricing Models | **Missing** | Build CAPM, SML & CML Scatter, Jensen Alpha, Treynor-Black, Empirical IDX Fama-French 3F/5F & Carhart 4F Regression | `quantModels.ts`, `RiskPage.tsx`, `AcademicResearchLabPage.tsx` |
| 08 | Multi-User Portfolio Ledger | **Complete** | Preserve double-entry AVG_COST/FIFO ledger, TWR/CAGR/XIRR | `PortfolioPages.tsx`, `portfolio.ts` |
| 09 | Portfolio Optimization | **Incomplete** | Add **Black-Litterman View Blending** & Covariance Matrix toggle inside optimizer | `quantModels.ts`, `PortfolioOptimizerPanel.tsx` |
| 10 | Risk & VaR Decomposition | **Incomplete** | Add **Euler Component & Marginal VaR**, Parametric Normal vs Monte Carlo vs Historical VaR/CVaR | `quantModels.ts`, `RiskPage.tsx` |
| 11 | Extended Risk-Adjusted Metrics | **Incomplete** | Add **Ulcer Index**, **Omega Ratio**, **M² (Modigliani)**, **Up/Down Capture Ratios** | `quantModels.ts`, `RiskPage.tsx` |
| 12 | Statistical Analysis & Econometrics | **Missing** | Build Descriptive Stats + **Jarque-Bera**, **ADF Stationarity**, **ACF/PACF + Ljung-Box**, **OLS Residuals**, **Q-Q Plot**, **PCA Scree & Loadings**, **GARCH(1,1)** | `quantModels.ts`, `QuantLabPage.tsx` |
| 13 | Stochastic Process Simulator | **Missing** | Build interactive **GBM**, **ABM**, **Ornstein-Uhlenbeck**, **Vasicek**, **Merton Jump Diffusion**, **Heston** with paths, terminal histogram, & fan bands (`SIMULATED`) | `quantModels.ts`, `QuantLabPage.tsx` |
| 14 | Advanced Quant & Experimental | **Missing** | Build **Bayesian Conjugate/MH Estimation**, **2-State Markov Regime Switching**, **Shannon Entropy & KL Divergence**, **Hurst R/S & Fractal Dimension** (`EXPERIMENTAL_RESEARCH`) | `quantModels.ts`, `QuantLabPage.tsx` |
| 15 | Options & Derivatives Analytics | **Missing** | Build **Black-Scholes-Merton**, **CRR Binomial Tree**, Full **Greeks + Curves**, **IV Solver**, **Multi-Leg Strategy Payoff Builder**, **Futures Cost-of-Carry** | `fixedIncomeAndDerivatives.ts`, `FixedIncomeDerivativesPage.tsx` |
| 16 | Multivariate Portfolio Monte Carlo | **Missing** | Build **Cholesky Correlated MC** + **Block Bootstrap**, P10–P90 Fan Chart, Goal/Ruin Probability, Tornado Sensitivity, Stress Matrix | `quantModels.ts`, `QuantLabPage.tsx` |
| 17 | Strategy Backtesting Engine | **Complete** | Preserve Python PIT backtester & 10 strategies | `backtester.py`, `BacktestPages.tsx` |
| 18 | Walk-Forward & Bootstrap MC | **Complete** | Preserve OOS & bootstrap validation | `backtester.py`, `BacktestPages.tsx` |
| 19 | Macro & Yield Cycle Analytics | **Incomplete** | Add **Taylor Rule Rate**, **SBN vs UST Yield Curve Spreads & Recession Signal** (explicitly `REFERENCE_BENCHMARK / USER_ADJUSTABLE`), Macro Cycle Clock | `fixedIncomeAndDerivatives.ts`, `GlobalMacroPulsePanel.tsx` |
| 20 | Global Market & FX/Exposure | **Incomplete** | Add `BTC-USD` & `HG=F` Copper, Global Correlation vs IHSG (`/api/market/global-correlations`), Portfolio Geographic/FX Revenue Exposure chart | `market.ts`, `GlobalMacroPulsePanel.tsx` |
| 21 | Gemini AI Research & Copilot | **Complete** | Preserve 9-section Narrative, 6-Lens, Daily Brief, Copilot | `quant.ts`, `ResearchCommandPanels.tsx` |
| 22 | Portfolio Health & Alerts | **Complete** | Preserve Health Scorecards & Alert Engine | `PortfolioAlertsPanel.tsx`, `portfolioAlertEngine.ts` |
| 23 | Academic Research & Formula Lab | **Missing** | Build searchable **27-Domain Formula Encyclopedia**, Symbol Legend, Live Calculator wired to IDX stocks/portfolio, Worked Examples, Citations, Save-to-Journal | `fixedIncomeAndDerivatives.ts`, `AcademicResearchLabPage.tsx` |
| 24 | FI Planner & Wealth Projection | **Complete** | Preserve P10/P50/P90 FI planner | `institutionalAnalytics.ts`, `PortfolioIntelligencePanels.tsx` |
| 25 | Dividend Cashflow & YoC | **Complete** | Preserve dividend calendar & Net Yield/YoC | `DividendsAndSectorsPages.tsx` |
| 26 | Data Ops, Universe Auditor & Docs | **Incomplete** | Link Academic Formula Lab & expand `METRIC_METHODOLOGY_CATALOG` | `wealthIntelligence.ts`, `TerminalShell.tsx` |
| 27 | Export, Backup & Reporting | **Complete** | Preserve CSV/XLSX/PDF exports & JSON workspace backup | `exporters.ts`, `WorkspaceToolsPages.tsx` |

---

## 3. Data Provenance & Integrity Contract

1. **Real Market & Ledger Data (`LIVE_YAHOO` / `DATABASE_SYNC`)**: IDX prices, fundamentals, dividends, global macro (`^GSPC`, `USDIDR=X`, `GC=F`, `BTC-USD`, `HG=F`, etc.), and user portfolio holdings. Missing feeds return `UNAVAILABLE` without synthetic fallback numbers.
2. **Model-Derived Estimates (`MODEL_BASED`)**: CAPM/Fama-French factor regressions (explicitly using IDX stock universe empirical factor proxies), Black-Litterman posterior weights, GARCH(1,1), PCA, Euler VaR.
3. **Simulated & Reference Outputs (`SIMULATED` / `REFERENCE_BENCHMARK`)**: Stochastic process paths, Multivariate Monte Carlo trajectories, Options/Fixed-Income hypothetical pricing, and SBN/UST benchmark yield curve points (clearly marked as editable reference curves when live bond feeds are unavailable).
4. **Experimental Models (`EXPERIMENTAL_RESEARCH`)**: Bayesian posterior sampling, 2-State Markov Regime Switching, Shannon Entropy / KL Divergence, Hurst R/S Exponent — accompanied by sample-size warnings and mathematical limitations.

---

## 4. Navigation Integration Plan

Preserve existing clean 4-group sidebar in `TerminalShell.tsx`, extending **Riset & Kuantitatif** with 3 lazy-loaded routes:
- `/quant-lab` — **Lab Kuantitatif & Stokastik** (Econometrics & GARCH/PCA, Stochastic Simulator, Experimental Models, Portfolio Monte Carlo)
- `/derivatives-bonds` — **Obligasi & Derivatif** (Fixed Income & SBN Curve, Options & Payoff Builder, Futures Cost-of-Carry)
- `/academy` — **Lab Riset Akademik** (Interactive 27-Domain Formula Library, Live Stock/Portfolio Calculators, Save-to-Journal)

Existing routes enhanced cleanly in place:
- `/screener` (`ScreenerPage.tsx`)
- `/valuation` (`ResearchAndValuationPages.tsx`)
- `/risk` (`RiskPage.tsx`, `PortfolioOptimizerPanel.tsx`)
- `/markets` (`GlobalMacroPulsePanel.tsx`)

---

## 5. Final Implementation & Verification Summary

- **Pure Quantitative & Financial Math Modules**:
  - `src/lib/quantModels.ts`: Piotroski F-Score, Altman Z-Score (`NOT_APPLICABLE_BANK` safeguard for `Keuangan`), Magic Formula ranking, Two-Stage DDM, APV, CAPM SML & empirical IDX Fama-French/Carhart OLS factor regressions, Black-Litterman posterior blending, Euler Component VaR + Multi-Method VaR, Ulcer Index / Omega / M² / Capture Ratios, Descriptive Stats + Jarque-Bera + Q-Q Plot, ADF Stationarity, ACF/PACF + Ljung-Box Q, OLS Residuals, PCA Eigen-Decomposition, GARCH(1,1) Quasi-MLE, 6 Stochastic SDEs (`SIMULATED`), Bayesian / 2-State Markov / Entropy / Hurst (`EXPERIMENTAL_RESEARCH`), and Multivariate Cholesky & 21-Day Block Bootstrap Monte Carlo (`SIMULATED`).
  - `src/lib/fixedIncomeAndDerivatives.ts`: Nelson-Siegel yield curve fitter, deterministic bond pricing / YTM / YTC / Duration (Macaulay, Modified, Effective) / Convexity / DV01, Bond Ladder builder, Black-Scholes-Merton + Greeks + Put-Call Parity + Newton-Raphson IV solver, CRR Binomial European/American tree, 7 multi-leg option strategy payoff presets, Futures Cost-of-Carry, Taylor Rule monetary stance, SBN-UST curve macro signals, and 12-entry structured `ACADEMIC_MODEL_LIBRARY`.
  - `src/lib/wealthIntelligence.ts`: Extended `METRIC_METHODOLOGY_CATALOG` with `piotroski_altman`, `capm_ff5`, `euler_var`, `garch_11`, and `bond_duration`.
- **Upgraded Existing Pages & Routes**: `/screener`, `/valuation`, `/risk`, `/markets` (+ `/api/market/global-correlations` & `HG=F` / `BTC-USD`).
- **New Lazy-Loaded Pages & Navigation**: `/quant-lab` (`QuantLabPage.tsx`), `/derivatives-bonds` (`FixedIncomeDerivativesPage.tsx`), `/academy` (`AcademicResearchLabPage.tsx`) wired in `App.tsx` and `TerminalShell.tsx`.
- **Automated Verification**: TypeScript `tsc --noEmit`, production Vite bundle (`compile_applet`), full TS unit & Express integration test suite (`npx tsx --test`), and Python `unittest` suite all executed cleanly.

