# Phase 1 — Complete Repository Audit (WealthRio / WealthTerminal IDX)

This audit catalogs every verified file, page, navigation menu, visualization, financial engine, quantitative algorithm, API route, database table, external data feed, AI pipeline, Python script, and export utility present in the repository.

---

## 1. Repository Structure Overview

| Path | Role | Verified File Count / Key Files |
|---|---|---|
| `/` | Root config & runtime | `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `metadata.json`, `.env.example`, `server.ts`, `firebase-applet-config.json` |
| `/drizzle/` | SQL migrations & views/RLS | `0002_views_and_rls.sql` |
| `/python/` | Institutional quant backtester | `backtester.py`, `test_backtester.py` |
| `/src/pages/` | Top-level route views | `13` page files serving `26` `<Route>` entries in `src/App.tsx` |
| `/src/components/` | Modular UI & analytical cards | `23` feature components across `dashboard/`, `intelligence/`, `layout/`, `market/`, `portfolio/`, `quant/`, `reports/`, `research/`, `risk/`, `ui/` |
| `/src/context/` | Global state & workspace isolation | `TerminalContext.tsx` |
| `/src/db/` | Database connection, schema & failover | `schema.ts` (`72` tables), `index.ts`, `mockDb.ts`, `users.ts`, `drizzle.config.ts` |
| `/src/middleware/` | Auth & workspace header resolution | `auth.ts` |
| `/src/server/` | Express routers, alert engine & tests | `routes/{health,market,portfolio,quant}.ts`, `services/portfolioAlertEngine.ts`, `integration.test.ts` |
| `/src/services/marketData/` | Market ingestion, seed & validation | `providers.ts`, `syncService.ts`, `seedCatalog.ts`, `types.ts`, `validation.ts`, `validation.test.ts` |
| `/src/lib/` | Pure financial, quant, narrative & utility modules | `22` implementation files + `19` unit test files (`*.test.ts`) |
| `/docs/` | Technical & learning documentation | Existing (`ARCHITECTURE_AND_FORMULAS.md`, `INVESTOS_EXPANSION_AUDIT_AND_PLAN.md`) + Phase 1–8 suite |

---

## 2. Tech Stack & Dependencies (`package.json`)

| Category | Packages | Purpose in Codebase |
|---|---|---|
| **Frontend Core** | `react@^19.0.0`, `react-dom@^19.0.0`, `react-router-dom@^7.13.1`, `lucide-react@^0.546.0` | SPA shell, declarative routing, financial/terminal icons |
| **Charts & Visualization** | `lightweight-charts@^5.1.0`, `echarts@^6.0.0`, `recharts@^3.8.1`, `d3@^7.9.0` | Candlesticks/OHLCV, scatter/fan/frontier plots, rolling vol lines, D3 treemaps |
| **Backend & Realtime** | `express@^4.21.2`, `ws@^8.19.0`, `cors@^2.8.6`, `dotenv@^17.3.1`, `tsx@^4.21.0` | Express API + Vite dev middleware + `/ws/notifications` WebSocket |
| **Database & Validation** | `drizzle-orm@^0.45.1`, `pg@^8.20.0`, `drizzle-kit@^0.31.10`, `zod@^4.3.6` | PostgreSQL ORM, connection pool, runtime payload validation |
| **AI & Auth** | `@google/genai@^1.29.0`, `firebase@^12.11.0`, `firebase-admin@^13.7.0` | Server-side Gemini Intelligence + optional Firebase Auth integration |
| **Exports** | `xlsx@^0.18.5`, `jspdf@^4.2.1`, `jspdf-autotable@^5.0.7` | 4-sheet Excel workbooks & institutional PDF reports |
| **Testing & Tooling** | `vite@^6.2.0`, `@tailwindcss/vite@^4.1.14`, `typescript@~5.8.2`, `playwright@^1.58.2` | Build, CSS, static check (`tsc --noEmit`), E2E browser testing |

---

## 3. Application Pages & Routing (`src/App.tsx`)

Total `<Route>` definitions: **26** (`1` root redirect, `24` explicit paths including `3` parameterized routes, `1` wildcard `*` fallback).

| Route Path | Page Component | Source File | Access Group |
|---|---|---|---|
| `/` | Redirect `<Navigate to="/dashboard" replace />` | `src/App.tsx` | Root |
| `/dashboard` | `DashboardPage` | `src/pages/DashboardPage.tsx` | Utama |
| `/portfolio` | `PortfolioOverviewPage` | `src/pages/PortfolioPages.tsx` | Utama |
| `/portfolio/:id` | `PortfolioOverviewPage` (scoped ID) | `src/pages/PortfolioPages.tsx` | Parameterized |
| `/holdings` | `HoldingsPage` | `src/pages/PortfolioPages.tsx` | Utama |
| `/transactions` | `TransactionsPage` | `src/pages/PortfolioPages.tsx` | Utama |
| `/markets` | `MarketsPage` | `src/pages/MarketPages.tsx` | Pasar & Analisis |
| `/stocks` | `StockDetailPage` | `src/pages/MarketPages.tsx` | Pasar & Analisis |
| `/stocks/:symbol` | `StockDetailPage` (scoped ticker) | `src/pages/MarketPages.tsx` | Parameterized |
| `/screener` | `ScreenerPage` | `src/pages/ScreenerPage.tsx` | Pasar & Analisis |
| `/dividends` | `DividendsPage` | `src/pages/DividendsAndSectorsPages.tsx` | Pasar & Analisis |
| `/sectors` | `SectorsPage` | `src/pages/DividendsAndSectorsPages.tsx` | Pasar & Analisis |
| `/research` | `ResearchPage` | `src/pages/ResearchAndValuationPages.tsx` | Riset & Kuantitatif |
| `/valuation` | `ValuationPage` | `src/pages/ResearchAndValuationPages.tsx` | Riset & Kuantitatif |
| `/technical` | `TechnicalPage` | `src/pages/TechnicalPage.tsx` | Riset & Kuantitatif |
| `/risk` | `RiskPage` | `src/pages/RiskPage.tsx` | Riset & Kuantitatif |
| `/backtest` | `BacktestPage` | `src/pages/BacktestPages.tsx` | Riset & Kuantitatif |
| `/backtest/:id` | `BacktestDetailPage` (run details) | `src/pages/BacktestPages.tsx` | Parameterized |
| `/quant-lab` | `QuantLabPage` | `src/pages/QuantLabPage.tsx` | Riset & Kuantitatif |
| `/derivatives-bonds` | `FixedIncomeDerivativesPage` | `src/pages/FixedIncomeDerivativesPage.tsx` | Riset & Kuantitatif |
| `/academy` | `AcademicResearchLabPage` | `src/pages/AcademicResearchLabPage.tsx` | Riset & Kuantitatif |
| `/watchlists` | `WatchlistsPage` | `src/pages/WorkspaceToolsPages.tsx` | Alat & Tata Kelola |
| `/journal` | `JournalPage` | `src/pages/WorkspaceToolsPages.tsx` | Alat & Tata Kelola |
| `/reports` | `ReportsPage` | `src/pages/WorkspaceToolsPages.tsx` | Alat & Tata Kelola |
| `/data-center` | `DataCenterPage` | `src/pages/WorkspaceToolsPages.tsx` | Alat & Tata Kelola |
| `/settings` | `SettingsPage` | `src/pages/WorkspaceToolsPages.tsx` | Alat & Tata Kelola |
| `*` | Fallback `<Navigate to="/dashboard" replace />` | `src/App.tsx` | Catch-all |

---

## 4. Navigation Architecture (`src/components/layout/TerminalShell.tsx`)

- **Sidebar Collapsible Groups (`NAV_GROUPS`, 4 groups, 22 links)**:
  1. `Utama` (4): Ringkasan (`/dashboard`), Portofolio (`/portfolio`), Kepemilikan (`/holdings`), Transaksi (`/transactions`).
  2. `Pasar & Analisis` (5): Pasar BEI (`/markets`), Emiten (`/stocks`), Screener (`/screener`), Dividen (`/dividends`), Sektor (`/sectors`).
  3. `Riset & Kuantitatif` (8): Riset Fundamental (`/research`), Valuasi (`/valuation`), Teknikal (`/technical`), Analisis Risiko (`/risk`), Backtest Strategi (`/backtest`), Lab Kuantitatif (`/quant-lab`), Obligasi & Derivatif (`/derivatives-bonds`), Lab Akademik (`/academy`).
  4. `Alat & Tata Kelola` (5): Watchlist (`/watchlists`), Jurnal Riset (`/journal`), Laporan (`/reports`), Data & Sinkronisasi (`/data-center`), Pengaturan (`/settings`).
- **Top Header Bar**:
  - Active Workspace User selector + Add/Switch Profile modal (`workspaceUsers.ts`, headers `X-Workspace-User`, `X-Workspace-Name`).
  - Global Ticker Search / Command Jump (`Ctrl/⌘ + K`).
  - Active Portfolio Selector dropdown.
  - Notification Bell Popover (shows unread alert count, `/ws/notifications` live WebSocket status, quick mark-read).
  - Global `+ Transaksi` CTA button opening `TransactionModal`.
  - Theme toggle (Dark / Light).
- **Mobile Bottom Navigation (`MOBILE_PRIMARY_ROUTES`)**:
  - Fixed 5-button bar (`Home` -> `/dashboard`, `Pasar` -> `/markets`, `Watchlist` -> `/watchlists`, `Portofolio` -> `/portfolio`, plus `Lainnya` drawer toggle exposing all 22 routes).

---

## 5. Charts & Data Visualizations Inventory

| Library | Component / Wrapper | Where Rendered | Chart Types & Visuals |
|---|---|---|---|
| **TradingView Lightweight Charts v5** | `LightweightPriceChart` (`TerminalPrimitives.tsx`) | `MarketPages.tsx`, `TechnicalPage.tsx` | Candlestick, OHLC Bar, Line, Area + Volume Histogram + SMA 20/50/200 + Bollinger Bands + VWAP + Entry/Target/Stop Price Lines |
| **Apache ECharts v6** | `EChartBox` (`TerminalPrimitives.tsx`) | `DashboardPage.tsx`, `PortfolioPages.tsx`, `ResearchAndValuationPages.tsx`, `RiskPage.tsx`, `BacktestPages.tsx`, `QuantLabPage.tsx`, `FixedIncomeDerivativesPage.tsx`, `AcademicResearchLabPage.tsx`, `PortfolioOptimizerPanel.tsx`, `AssetAllocationXRay.tsx`, `PortfolioQuantDesk.tsx` | Portfolio vs IHSG line, Benchmark cumulative chart, Monte Carlo fan percentile lines, Efficient Frontier scatter, Correlation Heatmap, CAPM SML scatter, Histogram vs Normal PDF, Q-Q plot, ACF/PACF bar charts, GARCH conditional vol, Stochastic fan paths, Yield Curve + Nelson-Siegel, Black-Scholes payoff, Multi-leg payoff diagram, Financial revenue/net income bars |
| **Recharts v3** | `VolatilityAnalysisCard` (`src/components/risk/VolatilityAnalysisCard.tsx`) | `RiskPage.tsx` | Rolling 30D & 90D Annualized Volatility + IHSG comparison line (`ComposedChart`) |
| **D3.js v7** | `MarketHeatmap.tsx`, `SectorDistributionHeatmap.tsx` | `DashboardPage.tsx`, `MarketPages.tsx`, `DividendsAndSectorsPages.tsx` | Squarified `d3.treemap` with color-intensity return scale and IDX-IC sector grouping |
| **Custom SVG** | `TerminalPrimitives.tsx` | Across pages & tables | `MiniSparkline`, `ArcScoreGauge`, `RangeTrackBar` (52-week price range & target progress bars) |

---

## 6. Financial Calculations & Quantitative Modules (`src/lib/`)

| Module | Primary Algorithms & Functions | Consumers |
|---|---|---|
| `finance.ts` | `reconcileLedger` (`AVG_COST`/`FIFO`), `computeXIRR`, `computeTWR`, `computeCAGR`, `computeMaxDrawdown`, `computeRiskMetrics` (Hist VaR 95/99, CVaR, Sharpe, Sortino, Beta), `computeSMA`, `computeEMA`, `computeRSI`, `computeMACD`, `computeBollingerBands`, `computeATR`, `computeStochastic`, `computeOBV`, `computeFibonacciLevels`, `calculateDCF`, `calculateDDM`, `computeRebalancePlan`, `sanitizeNumber` | `portfolio.ts`, `market.ts`, `PortfolioPages.tsx`, `RiskPage.tsx`, `TechnicalPage.tsx`, `ResearchAndValuationPages.tsx` |
| `quantIndicators.ts` | `18` technical indicators: `ADX (+DI/-DI)`, `Williams %R`, `CCI`, `MFI`, `CMF`, `VWAP`, `ROC`, `TRIX`, `Parabolic SAR`, `Ichimoku Cloud`, `Donchian Channel`, `Keltner Channel`, `Aroon Up/Down`, `VWMA`, `Linear Regression Channel`, `Z-Score`, `Momentum`, plus `computeMarketBreadth` (A/D Line, McClellan Oscillator, % > SMA50/200) | `TechnicalPage.tsx`, `MarketPages.tsx` |
| `quantModels.ts` | `computeFundamentalScoresForStock` (Piotroski F-Score, Altman Z-Score, Magic Formula), `calculateTwoStageDDM`, `calculateAPVValuation`, `computeCAPMSecurityMarketLine`, `runEmpiricalIDXFactorRegression` (CAPM/FF3/Carhart4/FF5), `computeBlackLittermanPosterior`, `computeEulerAndMultiMethodVaR`, `computeExtendedRiskMetrics` (Ulcer Index, Omega, M², Capture Ratios), `computeDescriptiveAndJarqueBera`, `computeADFStationarityTest`, `computeOLSRegression`, `computeACFPACF` (+ Ljung-Box Q), `computeGARCH11`, `computeReturnPCA`, `simulateStochasticProcess` (GBM/ABM/OU/Vasicek/Merton Jump/Heston) | `QuantLabPage.tsx`, `AcademicResearchLabPage.tsx`, `RiskPage.tsx`, `ResearchAndValuationPages.tsx`, `PortfolioOptimizerPanel.tsx` |
| `quantExpansion.ts` | `computeReverseDCF`, `runBayesianUpdater`, `runTwoStateMarkovEM`, `computeEntropyAndKL`, `computeHurstExponent`, `runMultivariateMonteCarlo` (Cholesky + 21D Block Bootstrap), `runBrinsonAttribution`, `optimizePortfolioWeights` (Equal, Min Var, Max Sharpe, Risk Parity), `evaluateFactorPortfolio`, `deriveSectorTiltAnalysis` | `QuantLabPage.tsx`, `PortfolioQuantDesk.tsx`, `PortfolioOptimizerPanel.tsx`, `InteractiveFactorMatrix.tsx`, `ResearchAndValuationPages.tsx` |
| `analytics.ts` | `runAssetMonteCarlo`, `runMultiAssetMonteCarlo`, `computeCorrelationMatrix`, `computeEfficientFrontier`, `runPortfolioStressTest` (6 presets + custom), `computePortfolioHealthScore` | `RiskPage.tsx`, `PortfolioPages.tsx` |
| `institutionalAnalytics.ts` | Fixed Income: `generateYieldCurveComparison` (Nelson-Siegel), `priceFixedRateBond`, `calculateBondDurationAndConvexity`, `buildBondLadder`, `calculateTaylorRule`; Options & Futures: `priceBlackScholes`, `priceBinomialCRR`, `solveImpliedVolatility`, `computeOptionStrategyPayoff`, `priceFuturesCostOfCarry`; Extended Valuation: `calculateOwnerEarnings`, `calculateResidualIncome`, `calculateGrahamIntrinsicValue`, `generateValuationRangeMatrix`, `deriveQualityChecks` | `FixedIncomeDerivativesPage.tsx`, `GlobalMacroPulsePanel.tsx`, `ResearchAndValuationPages.tsx`, `AcademicResearchLabPage.tsx` |
| `wealthIntelligence.ts` | `evaluateLiquidityResilience` (`Tier 1/2/3`, 10% ADV exit days), `projectFinancialIndependence` (FI Corpus, Coast FI, Savings Target, Success/Shortfall), `computeTaxAwareWealth` (IDX `0.1%` sell PPh final + `10%` dividend tax + fee drag + cash drag), `evaluateIpsCompliance` (IPS policy vs live holdings/risk) | `InstitutionalDepthPanels.tsx`, `PortfolioIntelligencePanels.tsx`, `PortfolioPages.tsx`, `RiskPage.tsx` |
| `portfolioXRay.ts` | Asset Class & IDX-IC Sector X-Ray, Concentration HHI/Effective-N, Cash Drag bps, Cost vs Value gap | `AssetAllocationXRay.tsx`, `PortfolioPages.tsx` |
| `volatility.ts` | `buildVolatilityComparison` (Rolling 30D & 90D Annualized Portfolio vs IHSG Volatility) | `VolatilityAnalysisCard.tsx`, `RiskPage.tsx` |
| `quantNarrative.ts` | Deterministic rule-based descriptive -> diagnostic -> predictive -> prescriptive Indonesian+EN narrative engine for Quant Lab | `QuantNarrativePanel.tsx`, `QuantLabPage.tsx` |
| `fundamentalNarrative.ts` | Deterministic rule-based narrative advisor for Income Statement, Balance Sheet, Cash Flow, DCF & DDM -> `BELI` / `TAHAN` / `JUAL` | `FundamentalNarrativePanel.tsx`, `ResearchAndValuationPages.tsx` |
| `dailyBrief.ts` & `marketIntelligenceSummary.ts` | Client types, deterministic fallback summary builders, portfolio impact mapper | `DailyIntelligenceBrief.tsx`, `MarketIntelligenceSummary.tsx`, `DashboardPage.tsx` |
| `economicCalendar.ts` | Relative macro schedule anchored to DB `latestDate` + sector performance enrichment | `EconomicCalendar.tsx`, `market.ts` |
| `portfolioAlerts.ts` | Client alert rule types, rule validation, preview evaluation payload formatting | `PortfolioAlertsPanel.tsx`, `portfolioAlertEngine.ts` |
| `heatmap.ts` & `sectorHeatmap.ts` | Treemap hierarchy, color gradient scale, sector rollup helpers | `MarketHeatmap.tsx`, `SectorDistributionHeatmap.tsx` |
| `exporters.ts` | CSV (`exportToCSV`), 4-sheet Excel (`exportPortfolioExcel`), Generic multi-sheet Excel (`exportWorkbookSheets`), Institutional PDF (`exportPortfolioPDF`) | `PortfolioPages.tsx`, `ScreenerPage.tsx`, `InstitutionalReportPrintPanel.tsx` |
| `apiClient.ts` | Typed `fetchJson` injecting `X-Workspace-User` / `X-Workspace-Name` headers + optional Firebase Bearer token | `TerminalContext.tsx`, all pages |
| `workspaceUsers.ts` | Client profile management (`localStorage` keys `wt_workspace_users_v1`, `wt_active_workspace_user_v1`) | `TerminalShell.tsx`, `TerminalContext.tsx` |

---

## 7. Backend Routes, Python & Database Inventory

- **Express Routers (`server.ts` mounting under `/api`)**:
  - `healthRouter` (`2` endpoints): `/api/health`, `/api/health/db`.
  - `marketRouter` (`12` endpoints): `/api/market/overview`, `/indices/:symbol/history`, `/stocks`, `/stocks/:symbol`, `/stocks/:symbol/financials/sync`, `/dividends`, `/sectors`, `/data-ops`, `/sync`, `/economic-calendar`, `/global-macro`, `/global-correlations`.
  - `portfolioRouter` (`24` endpoints): Portfolios CRUD + targets (`4`), Accounts (`1`), Transactions (`2`), Watchlists (`3`), Legacy Alerts (`2`), Screeners (`2`), Journal/Theses (`3`), Settings & Backup (`3`), Smart Portfolio Alerts & Notifications (`8`), Workspace User Init/Profile (`2`).
  - `quantRouter` (`8` endpoints): Backtest run/list/detail (`3`), AI Narrative (`1`), Daily Brief GET/POST (`2`), Multi-Perspective (`1`), Copilot (`1`), Market Intelligence Summary GET/POST (`2`).
  - **WebSocket**: `/ws/notifications` in `server.ts` using `ws.WebSocketServer` keyed by authenticated/workspace `userId`.
- **Database Schema (`src/db/schema.ts`)**: **72** `pgTable` definitions across 12 logical sections, `2` PostgreSQL views (`v_portfolio_holdings`, `v_portfolio_summary`), and `RLS` on `6` user tables (`drizzle/0002_views_and_rls.sql`), plus transparent failover to `.data/wealthterminal-mockdb.json` (`src/db/mockDb.ts`).
- **Python Subprocess Engine (`/python/`)**:
  - `python/backtester.py` (~538 lines): Pure-stdlib Python 3 backtest simulator called via `child_process.spawn('python3', ...)` from `POST /api/backtest/run`. Includes unit suite `python/test_backtester.py`.
- **External Data Providers**:
  - Yahoo Finance Chart API v8 (`https://query1.finance.yahoo.com/v8/finance/chart/...`), Fundamentals Timeseries v1 (`/ws/fundamentals-timeseries/v1/finance/timeseries/...`), Quote Summary v10 (`assetProfile`, `majorHoldersBreakdown`), Google News RSS (`https://news.google.com/rss/search?...`), and Gemini API (`@google/genai` with `googleSearch` tool).

---

## 8. Test Suite Inventory

The repository includes **19 TypeScript unit/integration test files** runnable via Node/TSX (`src/lib/*.test.ts`, `src/services/marketData/validation.test.ts`, `src/server/integration.test.ts`) plus **`python/test_backtester.py`** (`unittest`).
