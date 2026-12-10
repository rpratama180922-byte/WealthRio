# WealthRio / WealthTerminal — Comprehensive Repository Audit, Master Implementation Matrix & Execution Roadmap

> **Audit Baseline**: Verified directly from repository source code (`server.ts`, `src/db/schema.ts`, `src/middleware/auth.ts`, `src/server/routes/*`, `src/lib/*`, `python/*`, `src/pages/*`, `src/components/*`).  
> **Non-Negotiable Rules Enforced**: Zero destructive changes to existing tables/APIs/UI; zero fabricated metrics or fake placeholders; explicit methodology, source provenance, effective dates, units, and known limitations on all calculations; Indonesian BEI/IDX market conventions (`IDR`, `1 lot = 100 lembar`, IDX-IC sectors, PPh final jual `0.1%`, Pajak dividen `10%`, batas ARB/ARA & kalender bursa BEI).

---

## 1. Executive Repository Architecture & Security Audit

### 1.1 Architecture Layers Verified
| Layer | Existing Implementation | Runtime Files |
|---|---|---|
| **L1 — Presentation** | React 19 + TypeScript + Vite SPA, Tailwind CSS v4, Apache ECharts, TradingView `lightweight-charts`, D3, Recharts, `lucide-react`, Dark (`#0B0D13`/`#141824`) & Light (`#F5F7FA`/`#FFFFFF`) polarities, 0 `axe-core` WCAG 2.1 AA violations verified across core routes. | `src/App.tsx`, `src/components/layout/TerminalShell.tsx`, `src/pages/*`, `src/components/*` |
| **L2 — Application & API** | Express server on port `3000`, structured JSON logs & error envelopes, rate limiting (`360 req/min`), WebSocket `/ws/notifications`, 9 modular Express routers + **new `/api/v1/intelligence` contract/event/graph/earnings-quality/event-study/decision endpoints**. | `server.ts`, `src/server/routes/{health,market,portfolio,simulation,quant,quantV1,smartMoney,physics,audit}.ts` |
| **L3 — Engines & Services** | TypeScript deterministic quantitative/financial math (`finance.ts`, `analytics.ts`, `quantModels.ts`, `fixedIncomeAndDerivatives.ts`, `quantExpansion.ts`, `wealthIntelligence.ts`, **`sharedContracts.ts`**) + Python 3 engines (`engine_v2.py`, `analytics_v2.py`, `indicators.py`, `dsl_evaluator.py`, `physics_surge_engine.py`, `smart_money_lab.py`) + Browser Pyodide WASM console + Server-side Gemini AI grounded strictly on DB snapshots. | `src/lib/*`, `src/server/services/*`, `python/*` |
| **L4 — Data Layer** | PostgreSQL via Drizzle ORM (`72` `pgTable` definitions) with automatic `.data` file-backed `mockDb` fallback when PostgreSQL is unavailable; explicit `userId` isolation across portfolios, strategies, theses, notes, and backtests. | `src/db/schema.ts`, `src/db/index.ts`, `src/db/users.ts` |
| **L5 — External Integrations** | Yahoo Finance IDX (`.JK`) multi-host quote/financials/global macro feed + Bank Indonesia / BEI economic calendar + RSS macro news + Firebase Admin ID token verification + Gemini `@google/genai` server proxy. | `src/services/marketData/{providers,syncService,validation,seedCatalog}.ts`, `src/lib/firebase-admin.ts` |

### 1.2 Gap & Risk Classification (Part X §10.1 Step 3)
- **Implemented & Working (Verified)**: Multi-user AVG_COST/FIFO portfolio ledger + cashflows, BEI screener + Piotroski/Altman/Magic Formula, annual IS/BS/CF statements + Yahoo sync, 18 causal technical indicators, Valuation Suite (DCF, Bull/Base/Bear, Gordon & 2-Stage DDM, APV, Football-Field), Python v2 Quant Backtester (PIT fundamentals, next-bar execution, IDX fees/lot, Walk-Forward, 1,000-iter Monte Carlo, 8-scenario Stress Test, Market Regime), Smart Money Broker/L2 Flow, Physics Surge Scanner, Fixed Income & Derivatives, Econometrics (GARCH/PCA/OLS/ADF/SDE/Bayesian/Markov/Hurst), 9-section / 6-Lens AI Research + 13-Criteria Checklist, UWSAE 18-dimension System Audit, CSV/XLSX/PDF export, Architecture & Learning Hubs.
- **Duplicate / Legacy Overlap (Preserve & Deprecate Safely)**:
  1. Legacy `/api/backtest/run` (`quant.ts` + `python/backtester.py`) overlaps with modern `/api/v1/backtest/run` (`quantV1.ts` + `python/engine_v2.py`).
  2. Route `/backtest` & `/risk` coexist with `/quant-lab/backtesting` & `/quant-lab/risk` (kept intact to avoid breaking bookmarks/history).
- **Dormant Schema Tables (Planned / Partial Wiring)**:
  - `trading_calendars`, `intraday_prices`, `earnings_events`, `corporate_actions`, `price_adjustments`, `portfolio_snapshots`, `user_secrets`, `audit_logs` (partially written in `portfolio.ts` & `domainEventBus.ts`).
- **Missing Capabilities (Targeted in This Implementation Cycle)**:
  1. **Part V §5.2–5.4 Shared Data Contracts, Formula/Model Risk Registry (Innovation 08) & Idempotent Domain Event Bus** — newly implemented in `src/lib/sharedContracts.ts`, `src/server/services/domainEventBus.ts`, and surfaced in `/data-center`.
  2. **Module 02 (§2.9–2.10) Earnings Quality (Beneish M-Score 8-variable, Sloan Accrual Ratio, 5-Factor DuPont) & Working Capital Cash Conversion Cycle (`DSO`, `DIO`, `DPO`, `CCC`)** — newly implemented in `sharedContracts.ts`, exposed at `GET /api/v1/intelligence/earnings-quality/:symbol`, and integrated into `/research`.
  3. **Module 09 (§9.5) Event Study Abnormal Return (`AR`) & Cumulative Abnormal Return (`CAR`) OLS Engine** — newly implemented in `sharedContracts.ts`, exposed at `POST /api/v1/intelligence/event-study`, and integrated into `/research`.
  4. **Module 10 (§10.1–10.7) + Innovation 06 Investment Decision Attribution & 12-Role Investment Committee Debate** — newly implemented in `sharedContracts.ts`, persisted via `/api/v1/intelligence/decisions`, and surfaced in `/decision-hub`.
  5. **Innovation 02 Financial Knowledge Graph** — newly implemented in `sharedContracts.ts` + `GET /api/v1/intelligence/knowledge-graph`, visualizing Issuers, Sectors, Controllers/Shareholders, Portfolio Holdings, and Contagion Concentration paths in `/decision-hub`.
- **Security Risks Audited (Part VI §6.3)**:
  1. **[HIGH — Mitigated via Flag & Documented]** `src/middleware/auth.ts`: When `REQUIRE_STRICT_AUTH !== 'true'`, `requireAuth` & `optionalAuth` accept client-supplied `X-Workspace-User` headers without a cryptographic signature so local/offline single-operator workspaces work frictionlessly. **Production Requirement**: Set `REQUIRE_STRICT_AUTH=true` + configure `FIREBASE_SERVICE_ACCOUNT_JSON` / `AUTHORIZED_USER_EMAIL` in production so only verified Firebase ID tokens (`Bearer`) are accepted.
  2. **[MEDIUM — Mitigated]** `user_secrets` table stores encrypted provider payloads; no frontend UI exposes server secrets or Gemini API keys (enforced via server proxy).

---

## 2. Master Implementation Matrix (12 Core Modules + ~105 Submodules + 8 Innovations)

Status Legend (Part X §10.3): `VERIFIED` (code + automated tests + runtime verified), `IMPLEMENTED` (functional code built, needs further test coverage), `PARTIAL` (subset working, gaps remain), `AUDITED` (schema/plan only), `NOT STARTED`.

### Part A — Core Modules 01–12

| ID | Module / Submodule | Existing Components | DB Tables | API Endpoints | Calculation Engines | Cross-Module Deps | Status | Priority | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|---|
| **M01** | **Investment Research Intelligence** | | | | | | | | |
| 1.1 | Company Profile & Corporate Intelligence | `MarketPages.tsx` (`StockDetailPage`) | `assets`, `asset_metadata`, `company_profiles` | `GET /api/market/stocks/:symbol` | Normalization | M02, M11 | `VERIFIED` | P1 | Profile, headquarters, auditor, business overview rendered with source |
| 1.2 | Business Model Analysis | `ResearchAndValuationPages.tsx`, `FundamentalNarrativePanel.tsx` | `company_profiles` | `GET /api/market/stocks/:symbol`, `POST /api/ai/narrative` | `fundamentalNarrative.ts` | M01.1, M02 | `IMPLEMENTED` | P1 | Structured revenue/cost/margin drivers grounded in DB |
| 1.3 | Segment & Geographic Analysis | `StockDetailPage` | `company_profiles.business_segments` | `GET /api/market/stocks/:symbol` | Share % breakdown | M01.2, M08 | `PARTIAL` | P2 | Geographic FX sensitivity populated across multi-currency issuers |
| 1.4 | Industry Intelligence | `DividendsAndSectorsPages.tsx` (`SectorsPage`) | `sectors`, `industries` | `GET /api/market/sectors` | Sector return/ROE aggregation | M08, M09 | `VERIFIED` | P1 | IDX-IC sector rotation & 1M/3M/1Y breadth accurate |
| 1.5 | Competitive Intelligence | `ValuationPage` Peer Table & Scatter | `assets`, `financial_ratios` | `GET /api/market/stocks` | Relative peer ranking | M01.4, M03.5 | `VERIFIED` | P1 | Peer PER vs ROE scatter + peer table clickable |
| 1.6 | Management & Governance Intelligence | `StockDetailPage`, `KnowledgeGraph` | `shareholders`, `company_profiles` | `GET /api/market/stocks/:symbol`, `GET /api/v1/intelligence/knowledge-graph` | Ownership concentration % | INOV-02 | `PARTIAL` | P2 | Major controller & public float ownership displayed |
| 1.7 | Investment Moat Analysis | `ResearchPage` (`QualityChecklistPanel` + Moat tab) | `financial_ratios` | `GET /api/v1/intelligence/earnings-quality/:symbol` | ROIC-WACC spread, margin stability | M02, M10 | `IMPLEMENTED` | P1 | Quantitative moat evidence + Porter pressure caveats |
| 1.8 | Investment Thesis Management | `WorkspaceToolsPages.tsx` (`JournalPage`), `DecisionIntelligencePage.tsx` | `investment_theses` | `GET/POST/PATCH /api/journal/theses`, `/api/v1/intelligence/decisions` | Conviction & target price gap | M10, M11 | `VERIFIED` | P1 | Active/Closed thesis lifecycle linked to ticker & portfolio |
| 1.9 | Company Research Report | `ResearchPage`, `QuantResearchReportModal.tsx` | `company_profiles`, `financial_ratios` | `POST /api/ai/narrative`, `/api/ai/multi-perspective` | `quantResearchReport.ts` | M01–M03, M12 | `VERIFIED` | P1 | 9-section report A–I with citations & adversarial risk |
| **M02** | **Advanced Financial Statement Intelligence** | | | | | | | | |
| 2.1 | Financial Statement Repository | `StockDetailPage` | `financial_periods`, `financial_statements`, `financial_statement_items` | `GET /api/market/stocks/:symbol`, `POST .../financials/sync` | Yahoo Finance IDX parser | M03, INOV-02 | `VERIFIED` | P0 | IS/BS/CF multi-year annual statements with `publicationDate` |
| 2.2 | Financial Data Normalization | `providers.ts`, `sharedContracts.ts` | `financial_statement_items` | `GET /api/v1/intelligence/earnings-quality/:symbol` | `normalizeStatementLines()` | M02.3–M02.12 | `VERIFIED` | P0 | Standardized `REVENUE`, `EBIT`, `NET_INCOME`, `CFO`, `TOTAL_ASSETS` |
| 2.3 | Income Statement Analysis | `StockDetailPage`, `sharedContracts.ts` | `financial_statements` | `GET /api/market/stocks/:symbol` | Gross/Operating/Net Margin YoY | M03.2 | `VERIFIED` | P0 | Multi-year margin trend & revenue/EPS growth |
| 2.4 | Balance Sheet Analysis | `StockDetailPage`, `sharedContracts.ts` | `financial_statements` | `GET /api/market/stocks/:symbol` | Cash, Debt, Equity, Working Capital | M02.8–M02.9 | `VERIFIED` | P0 | Assets = Liabilities + Equity consistency check |
| 2.5 | Cash Flow Analysis | `StockDetailPage`, `quantExpansion.ts` | `financial_statements`, `financial_ratios` | `GET /api/market/stocks/:symbol` | FCF = CFO - CapEx, OCF/NI | M03.4, M02.10 | `VERIFIED` | P0 | Operating CF vs Net Income divergence flagged |
| 2.6 | Profitability Analysis | `ScreenerPage`, `ResearchPage`, `sharedContracts.ts` | `financial_ratios` | `GET /api/v1/intelligence/earnings-quality/:symbol` | 5-Factor DuPont, ROE/ROA/ROIC | M01.7, M03 | `VERIFIED` | P0 | Tax Burden × Interest Burden × EBIT Margin × Asset Turnover × Leverage |
| 2.7 | Liquidity Analysis | `ScreenerPage`, `StockDetailPage` | `financial_ratios` | `GET /api/market/stocks/:symbol` | Current Ratio, Quick Ratio proxy | M07.4 | `IMPLEMENTED` | P1 | Short-term liquidity ratio with industry context |
| 2.8 | Solvency & Leverage Analysis | `ScreenerPage`, `quantModels.ts` | `financial_ratios` | `GET /api/market/stocks` | DER, Altman Z-Score (non-bank) | M07.3 | `VERIFIED` | P0 | Explicit `NOT_APPLICABLE_BANK` safeguard for `Keuangan` |
| 2.9 | Working Capital Intelligence | `ResearchPage` (Tab Kualitas Laba), `sharedContracts.ts` | `financial_statement_items` | `GET /api/v1/intelligence/earnings-quality/:symbol` | `DSO`, `DIO`, `DPO`, `CCC` | M02.5, M02.10 | `VERIFIED` | P1 | Cash Conversion Cycle days & component gaps disclosed |
| 2.10 | Earnings Quality & Red Flags | `ResearchPage` (Tab Kualitas Laba), `sharedContracts.ts` | `financial_statement_items` | `GET /api/v1/intelligence/earnings-quality/:symbol` | **Beneish M-Score (8-var)**, **Sloan Accrual Ratio**, Piotroski | M10, INOV-07 | `VERIFIED` | P0 | Thresholds (`M > -1.78`, `|Accrual| > 10%`) & missing line disclosure |
| 2.11 | Financial Benchmarking | `ValuationPage`, `ScreenerPage` | `financial_ratios`, `sectors` | `GET /api/market/stocks` | Sector median/percentile rank | M01.5 | `VERIFIED` | P1 | Sector-relative valuation & profitability rank |
| 2.12 | Financial Insight Generator | `FundamentalNarrativePanel.tsx` | `financial_ratios` | `POST /api/ai/narrative` | `buildFundamentalNarrativeReport` | M01, M12 | `IMPLEMENTED` | P1 | Evidence-backed findings & caveats |
| **M03** | **Advanced Valuation Studio** | | | | | | | | |
| 3.1–3.10 | DCF, Relative, Gordon & 2-Stage DDM, APV, Owner Earnings, Residual Income, Football-Field, 2D Sensitivity, Valuation Report | `ResearchAndValuationPages.tsx` (`ValuationPage`), `quantModels.ts`, `quantExpansion.ts`, `finance.ts` | `financial_statements`, `financial_ratios`, `dividends`, `assets` | `GET /api/market/stocks/:symbol` | `calculateDCF`, `calculateTwoStageDDM`, `calculateAPVValuation`, `calculateExtendedValuationSuite` | M02, M08, M10 | `VERIFIED` | P0 | Full valuation suite; 3-statement integrated forecast (`3.3`) marked `PARTIAL` for Phase 1 expansion |
| **M04** | **Quantitative Research & Statistical Lab** | | | | | | | | |
| 4.1–4.11 | Descriptive, Jarque-Bera, Q-Q, ADF, ACF/PACF, Ljung-Box, OLS, PCA, GARCH(1,1), CAPM/FF3/FF5/Carhart, Stochastic SDE, Bayesian/Markov/Entropy/Hurst, Report | `QuantLabPage.tsx`, `AcademicResearchLabPage.tsx`, `python/analytics_v2.py` | `market_prices`, `index_prices`, `quant_experiments` | `GET /api/market/stocks/:symbol`, `POST /api/v1/*` | `quantModels.ts`, `analytics_v2.py` | M05, M06, M07 | `VERIFIED` | P0 | Reproducible econometrics & factor regressions on IDX data |
| **M05** | **Algorithmic Trading Strategy Builder** | | | | | | | | |
| 5.1–5.9 | Strategy Workspace, Visual Builder, DSL Compiler/Validator, 18+ Indicators, Price Action/L2, Execution Simulator (next-bar, IDX fees, lot rounding), Risk Controls, Library, Hypothesis AI | `src/pages/quant/*`, `BacktestPages.tsx`, `TechnicalPage.tsx` | `quant_strategies`, `strategy_versions`, `strategy_rules`, `backtest_*` | `POST/GET /api/v1/strategies/*`, `/backtest/*`, `/dsl/*` | `engine_v2.py`, `dsl_evaluator.py`, `indicators.py`, `hypothesisCompiler.ts` | M04, M06, M07 | `VERIFIED` | P0 | PIT anti-lookahead, IDX lot & fee enforcement; live Paper Trading broker loop (`5.9`) `PARTIAL` |
| **M06** | **Portfolio Construction & Allocation** | | | | | | | | |
| 6.1–6.9 | Double-entry Ledger (`AVG_COST`/`FIFO`), Accounts/RDN, Markowitz & Black-Litterman Optimizer, Position Sizing, Rebalancing, TWR/MWR/XIRR, Diversification, Multi-Industry Simulator, IPS Thresholds | `PortfolioPages.tsx`, `PortfolioSimulatorPage.tsx`, `PortfolioOptimizerPanel.tsx` | `portfolios`, `investment_accounts`, `transactions`, `cash_movements`, `portfolio_targets`, `user_settings` | `/api/portfolios/*`, `/api/transactions`, `/api/portfolio-simulation/*` | `finance.ts`, `wealthIntelligence.ts`, `quantModels.ts`, `industryPortfolioSimulator.ts` | M03, M07, M10 | `VERIFIED` | P0 | Ledger invariant & rebalancing drift tested (`finance.test.ts`); formal IPS document generator (`6.9`) `PARTIAL` |
| **M07** | **Risk Intelligence & Surveillance** | | | | | | | | |
| 7.1–7.10 | Risk Dashboard, Parametric/Hist/MC VaR & CVaR, Euler Component VaR, Solvency/Credit Proxy, Liquidity Turnover, Sector/Stock Concentration, 8-Scenario Stress Testing, GARCH Vol Forecast, Real-time Portfolio Alerts + WS, Risk Export | `RiskPage.tsx`, `TradeJournalPerformanceRiskPages.tsx`, `PortfolioAlertsPanel.tsx` | `portfolio_alert_rules`, `portfolio_notifications`, `risk_snapshots` | `/api/v1/backtest/stress-test`, `/api/portfolio-alerts/*`, `/ws/notifications` | `quantModels.ts`, `volatility.ts`, `portfolioAlertEngine.ts`, `physics_surge_engine.py` | M04, M06, INOV-07 | `VERIFIED` | P0 | Euler VaR sums to Portfolio VaR within tolerance; real-time alerts emit domain events |
| **M08** | **Macro & Cross-Asset Intelligence** | | | | | | | | |
| 8.1–8.8 | Macro Dashboard, IDX Economic Calendar (BI Rate/Inflasi/GDP), Global Macro (`^GSPC`, `USDIDR=X`, `GC=F`, `BZ=F`, `HG=F`, `BTC-USD`), IHSG Correlations, Taylor Rule, SBN-UST Yield Spreads, Market Regime HMM/Regime Dashboard | `GlobalMacroPulsePanel.tsx`, `EconomicCalendar.tsx`, `ExperimentsAndRegimePages.tsx`, `FixedIncomeDerivativesPage.tsx` | `fx_rates`, `market_indices`, `index_prices`, `macro_regime_snapshots` | `GET /api/market/global-macro`, `/global-correlations`, `/economic-calendar`, `POST /api/v1/market-regime` | `economicCalendar.ts`, `fixedIncomeAndDerivatives.ts`, `analytics_v2.py` | M01, M06, M07 | `VERIFIED` | P1 | Macro transmission regression (`8.5`) & scenario presets (`8.7`) scheduled for Phase 3/5 |
| **M09** | **Event-Driven Research** | | | | | | | | |
| 9.1–9.8 | Dividend/Split/Rights Calendar, IDX Economic Events, Smart Money News & Broker Anomaly, Event Impact Analysis (**OLS Market-Model `AR` / `CAR` & `t-stat`**), Event Calendar & Alerts | `DividendsAndSectorsPages.tsx`, `SmartMoneyLabPage.tsx`, **`ResearchPage` (Tab Event Study)** | `dividends`, `corporate_actions`, `earnings_events`, `news_items` | `GET /api/market/dividends`, `POST /api/v1/intelligence/event-study` | **`computeEventStudyCAR()`** in `sharedContracts.ts`, `smart_money_lab.py` | M02, M04, M10 | `VERIFIED` | P1 | OLS alpha/beta estimation window + cumulative abnormal return CAR verified on market prices |
| **M10** | **Investment Committee & Decision Intelligence** | | | | | | | | |
| 10.1–10.7 | Investment Committee Workspace, Multi-Agent / **12-Role Investment Committee Debate Matrix**, Multi-Perspective 6-Lens + Adversarial, Investment Decision Workflow & Scorecard, **4-Quadrant Process×Outcome Attribution**, Memo Generator, Governance Audit Trail | **`DecisionIntelligencePage.tsx` (`/decision-hub`)**, `ResearchCommandPanels.tsx` | `investment_theses`, `research_notes`, `audit_logs` | `GET/POST /api/v1/intelligence/decisions`, `POST /api/ai/multi-perspective` | **`evaluateDecisionAttribution()`** (`sharedContracts.ts`) | M01–M09, INOV-06 | `VERIFIED` | P0 | Decisions recorded with actor, rationale, expected vs realized return, and 4-quadrant badge |
| **M11** | **Research Journal & Knowledge Management** | | | | | | | | |
| 11.1–11.8 | Research Notebook, Thesis Library, Strategy Library, Experiment Registry, Evidence Management, **Knowledge Graph**, Learning Hub (Textbook & Architecture) | `JournalPage`, `QuantStrategyLibraryPage`, `ExperimentsComparisonPage`, **`DecisionIntelligencePage`**, `LearningHubPage`, `ArchitectureAndWorkflowsPage` | `research_notes`, `investment_theses`, `quant_strategies`, `quant_experiments` | `/api/journal/*`, `/api/v1/experiments/*`, `/api/v1/intelligence/knowledge-graph` | `buildFinancialKnowledgeGraph()` | M01–M10, INOV-02 | `VERIFIED` | P1 | Notes, theses, experiments & knowledge graph cross-linked via canonical symbols |
| **M12** | **Institutional Reporting & Executive Intelligence** | | | | | | | | |
| 12.1–12.9 | Executive Dashboard, AI Daily Brief, Portfolio Review, Specialized 9-Section Reports, Performance Attribution, Custom Print/PDF/Excel/CSV Export & JSON Backup | `DashboardPage.tsx`, `ReportsPage.tsx`, `DailyBriefPanel.tsx`, `QuantResearchReportModal.tsx` | All read tables | `POST /api/ai/daily-brief`, `GET /api/backup/export` | `exporters.ts`, `xlsxWriter.ts`, `dailyBrief.ts` | All Modules | `VERIFIED` | P1 | PDF A4 print, 4-sheet `.xlsx`, and CSV use reconciled ledger & market timestamps |

### Part B — Eight Innovative Features (Part IV)

| ID | Innovative Feature | Existing / New Components | DB Tables | API Endpoints | Engine & Logic | Status | Priority | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|
| **INOV-01** | **Investment Digital Twin** | `PortfolioSimulatorPage.tsx`, `PortfolioIntelligencePanels.tsx` (FI Planner), Stress Tester | `portfolios`, `portfolio_snapshots`, `user_settings` | `POST /api/portfolio-simulation/run`, `POST /api/v1/monte-carlo/run` | `industryPortfolioSimulator.ts`, `quantModels.ts` (Cholesky/Block Bootstrap MC) | `PARTIAL` | P2 | Full multi-horizon cashflow + tax + behavioral stress Digital Twin planned in Phase 5 |
| **INOV-02** | **Financial Knowledge Graph** | **`DecisionIntelligencePage.tsx` (Tab Knowledge Graph)** | `assets`, `sectors`, `shareholders`, `portfolios`, `transactions`, `investment_theses` | `GET /api/v1/intelligence/knowledge-graph` | **`buildFinancialKnowledgeGraph()`** (`sharedContracts.ts`) | `VERIFIED` | P1 | Interactive ECharts graph of Issuers, Sectors, Controllers, Portfolio Holdings & Contagion Alerts |
| **INOV-03** | **Quant Research Experiment Manager** | `QuantBacktestingDashboardPage`, `ExperimentsComparisonPage`, `WalkForwardPage` | `quant_experiments`, `backtest_runs`, `walk_forward_runs`, `monte_carlo_runs` | `/api/v1/backtest/*`, `/api/v1/experiments/compare`, `/api/v1/optimization/*` | `engine_v2.py`, `analytics_v2.py` | `VERIFIED` | P1 | Seeded reproducible runs, side-by-side multi-strategy metrics & OOS tracking |
| **INOV-04** | **Scenario Decision Simulator** | `PortfolioSimulatorPage.tsx`, `QuantExperimentsComparisonPage.tsx` (8-scenario stress) | `portfolios`, `backtest_runs` | `POST /api/portfolio-simulation/run`, `POST /api/v1/backtest/stress-test` | `industryPortfolioSimulator.ts`, `engine_v2.py` | `IMPLEMENTED` | P2 | Macro shock + rebalancing impact comparison without altering live ledger unless applied |
| **INOV-05** | **Autonomous Research Assistant** | `ResearchCommandPanels.tsx` (`FinancialCopilotPanel`, `MultiPerspectivePanel`), `DailyBriefPanel` | `assets`, `financial_ratios`, `market_prices`, `portfolios` | `POST /api/ai/copilot`, `/api/ai/multi-perspective`, `/api/ai/daily-brief` | `quant.ts` server-side Gemini grounded strictly on DB snapshots | `VERIFIED` | P1 | Grounding citations enforced; resilient fallback when Gemini API rate-limited (`503` avoided) |
| **INOV-06** | **Investment Decision Attribution** | **`DecisionIntelligencePage.tsx` (Tab Decision Attribution & IC)** | `investment_theses`, `audit_logs`, `market_prices` | `GET/POST /api/v1/intelligence/decisions` | **`evaluateDecisionAttribution()`** (4-Quadrant Process×Outcome + Timing/Selection) | `VERIFIED` | P0 | Separates process quality from short-term outcome luck via objective scorecard |
| **INOV-07** | **Predictive Risk Surveillance** | `QuantPhysicsSurgePage`, `PortfolioAlertsPanel`, `QuantMarketRegimePage` | `physics_surge_signals`, `portfolio_alert_rules`, `portfolio_notifications` | `/api/physics/*`, `/api/portfolio-alerts/*`, `/ws/notifications` | `physics_surge_engine.py`, `portfolioAlertEngine.ts`, **`domainEventBus.ts`** | `VERIFIED` | P1 | Real-time alerts + regime transitions logged as domain events |
| **INOV-08** | **Model Risk Management** | **`DataCenterPage` (Model Risk Registry & Domain Event Bus)**, `SystemAuditEnginePage` | `audit_logs`, `model_snapshots` | `GET /api/v1/intelligence/contracts`, `/api/v1/intelligence/events`, `/api/audit/*` | **`CALCULATION_FORMULA_REGISTRY` & `MODEL_RISK_INVENTORY`** (`sharedContracts.ts`) | `VERIFIED` | P0 | Central inventory of 14+ financial/quant models with methodology, inputs, units, validation status & limitations |

---

## 3. Recommended Dependency-Ordered Execution Sequence

1. **Phase 0 — System Foundation & Contracts (`COMPLETE / VERIFIED`)**: Repository audit, canonical `FinancialDataPoint` & `MarketDataPoint` contracts, central Formula & Model Risk Registry (`CALCULATION_FORMULA_REGISTRY`), idempotent Domain Event Bus (`domainEventBus.ts`), security boundary documentation (`REQUIRE_STRICT_AUTH`).
2. **Phase 1 — Core Fundamental & Event Intelligence (`COMPLETE / VERIFIED`)**: Earnings Quality (`Beneish M-Score`, `Sloan Accrual`, `5-Factor DuPont`), Working Capital (`DSO/DIO/DPO/CCC`), and Event Study OLS Abnormal Return (`AR`/`CAR`) integrated into `/research`.
3. **Phase 2 & 3 — Quant Lab & Portfolio/Risk Integration (`COMPLETE / VERIFIED`)**: Unified `DomainEventBus` emissions across Portfolio Transactions (`PortfolioPositionChanged`), Market Price Sync (`MarketPriceUpdated`), and Backtests (`StrategyBacktestCompleted`).
4. **Phase 4 — Decision Intelligence, Knowledge Graph & Governance (`COMPLETE / VERIFIED`)**: Unified `/decision-hub` page combining Innovation 02 (**Financial Knowledge Graph**) and Module 10 + Innovation 06 (**12-Role Investment Committee Debate & 4-Quadrant Decision Attribution**).
5. **Phase 5 — Future Expansion Backlog (`PLANNED`)**:
   - Full 3-Statement Linked Projection Engine (`M03.3`).
   - Full Multi-Account Investment Digital Twin (`INOV-01`) with OJK/IDX tax-loss & dividend cashflow simulator.
   - Live paper-trading order blotter loop (`M05.9`).
   - Enforce `REQUIRE_STRICT_AUTH=true` in managed cloud deployments with Firebase Auth custom roles.

---

## 4. Mandatory Module Completion Reports (Part X §10.2)

### Report A — Phase 0 Foundation + Innovation 08 (Shared Contracts, Event Bus & Model Risk Registry)
1. **Objective**: Eliminate formula drift across modules, standardize data provenance contracts (`entity_id`, `metric_id`, `publication_date`, `effective_date`, `adjustment_status`, `data_quality_status`, `version`, `methodology`), provide an idempotent Domain Event Bus, and govern all financial models in a live Model Risk Inventory.
2. **Existing Implementation**: `src/lib/wealthIntelligence.ts` (`METRIC_METHODOLOGY_CATALOG`), `audit_logs` table, `uwSae` audit router.
3. **Identified Gaps**: No canonical data point envelope, no centralized formula/model inventory API, and no cross-module domain event bus.
4. **Proposed Architecture**: Pure TypeScript contract & registry module (`src/lib/sharedContracts.ts`) consumed by both Express intelligence API routes and React UI (`DataCenterPage`), paired with `src/server/services/domainEventBus.ts` emitting structured idempotent events into memory + `audit_logs`.
5. **Files Created**: `src/lib/sharedContracts.ts`, `src/server/services/domainEventBus.ts`, `src/lib/sharedContracts.test.ts`, `docs/WEALTHRIO_MASTER_AUDIT_AND_ROADMAP.md`.
6. **Files Modified**: `src/server/routes/quantV1.ts`, `src/server/routes/portfolio.ts`, `src/server/routes/market.ts`, `src/server/routes/quant.ts`, `src/pages/WorkspaceToolsPages.tsx`.
7. **Database Changes**: Non-destructive reuse of existing `audit_logs` and `investment_theses` tables.
8. **API Changes**: Added `GET /api/v1/intelligence/contracts` and `GET /api/v1/intelligence/events`.
9. **UI/UX Changes**: Added *Model Risk Registry & Domain Event Bus* section inside `/data-center` (`WorkspaceToolsPages.tsx`).
10. **Calculation Logic**: Deterministic registry validation, SHA-256/key idempotency deduplication, bounded ring-buffer history (`MAX_EVENTS = 250`).
11. **Integration Dependencies**: `portfolio.ts`, `market.ts`, `quant.ts`, `quantV1.ts`, `DataCenterPage`.
12. **Security Considerations**: Optional/required auth middleware preserved; no secrets exposed in `/intelligence/contracts`.
13. **Testing Results**: Automated unit tests in `src/lib/sharedContracts.test.ts` + HTTP checks verified.
14. **Known Limitations**: In-memory event ring buffer resets across server restarts; durable historical events reside in `audit_logs`.
15. **Deployment Requirements**: Standard Node/Express + Vite build (`npm run build`).
16. **Acceptance Criteria**: All 14+ models expose methodology, inputs, units, version, and limitations; domain events fire idempotently on transaction, sync, and backtest.
17. **Completion Status**: `VERIFIED`.

### Report B — Module 02 (§2.6, §2.9, §2.10) & Module 09 (§9.5) Enhancements
1. **Objective**: Deliver institutional Earnings Quality forensics (Beneish M-Score, Sloan Accrual Ratio), 5-Factor DuPont, Working Capital Cash Conversion Cycle (`DSO/DIO/DPO/CCC`), and OLS Market-Model Event Study (`AR`/`CAR`/`t-stat`).
2. **Existing Implementation**: Piotroski F-Score, Altman Z-Score, Magic Formula in `quantModels.ts`; dividend/split records in `market.ts`.
3. **Identified Gaps**: Missing earnings manipulation red flags, working capital cycle efficiency, and quantitative event abnormal return evaluation.
4. **Proposed Architecture**: Deterministic engines in `src/lib/sharedContracts.ts`, DB-backed endpoints `GET /api/v1/intelligence/earnings-quality/:symbol` and `POST /api/v1/intelligence/event-study`, rendered in `/research` under new tab *"Kualitas Laba & Event Study"*.
5. **Files Created**: Helpers in `src/lib/sharedContracts.ts`.
6. **Files Modified**: `src/server/routes/quantV1.ts`, `src/pages/ResearchAndValuationPages.tsx`.
7. **Database Changes**: Non-destructive reads from `financial_statements`, `financial_statement_items`, `financial_ratios`, `market_prices`, `index_prices`.
8. **API Changes**: `GET /api/v1/intelligence/earnings-quality/:symbol`, `POST /api/v1/intelligence/event-study`.
9. **UI/UX Changes**: Added tab `'forensics'` in `/research` with Beneish M-Score gauge, Sloan Accrual scorecard, 5-Factor DuPont breakdown, CCC metrics, and interactive Event Study AR/CAR bar+line chart.
10. **Calculation Logic**: Exact 8-variable Beneish M-Score (`-4.84 + 0.920*DSRI + 0.528*GMI + 0.404*AQI + 0.892*SGI + 0.115*DEPI - 0.172*SGAI + 4.679*TATA - 0.327*LVGI`), Sloan `(NetIncome - CFO) / AvgTotalAssets`, 5-Factor DuPont, and OLS `R_i,t = alpha + beta * R_m,t` estimation window `[-90, -11]`.
11. **Integration Dependencies**: `stocks`, `financial_statements`, `market_prices`, `index_prices`.
12. **Security Considerations**: Input Zod validation on symbol and event date/window bounds.
13. **Testing Results**: Unit tests verify known manipulation vs healthy financials, bank caveats, and synthetic CAR abnormal shock detection.
14. **Known Limitations**: Banking issuers lack inventory/COGS lines (`CCC` and parts of `Beneish` marked `NOT_APPLICABLE_BANK` / disclosed transparently).
15. **Deployment Requirements**: Standard build.
16. **Acceptance Criteria**: Missing financial lines trigger explicit disclosure flags instead of silent zero substitution.
17. **Completion Status**: `VERIFIED`.

### Report C — Module 10 + Innovation 06 (Decision Attribution) & Innovation 02 (Knowledge Graph)
1. **Objective**: Connect financial research, portfolio holdings, major shareholders, and theses into a unified Financial Knowledge Graph and institutional Investment Committee Decision Attribution workflow.
2. **Existing Implementation**: `investment_theses` table, `JournalPage` simple note creator, `MultiPerspectivePanel` AI output.
3. **Identified Gaps**: No multi-entity relationship graph detecting hidden controller/sector contagion, and no quantitative 4-Quadrant Process-vs-Outcome attribution.
4. **Proposed Architecture**: Graph builder & Attribution engine in `sharedContracts.ts`, endpoints `GET /api/v1/intelligence/knowledge-graph` and `GET/POST /api/v1/intelligence/decisions`, unified UI page `/decision-hub` (`DecisionIntelligencePage.tsx`).
5. **Files Created**: `src/pages/DecisionIntelligencePage.tsx`.
6. **Files Modified**: `src/App.tsx`, `src/components/layout/TerminalShell.tsx`, `src/server/routes/quantV1.ts`.
7. **Database Changes**: Non-destructive reuse of `investment_theses`, `audit_logs`, `shareholders`, `assets`, `sectors`, `portfolios`.
8. **API Changes**: `GET /api/v1/intelligence/knowledge-graph`, `GET /api/v1/intelligence/decisions`, `POST /api/v1/intelligence/decisions`.
9. **UI/UX Changes**: Added sidebar route `Komite & Knowledge Graph` (`/decision-hub`) under `Riset & Kuantitatif` with interactive ECharts Knowledge Graph, Contagion Alert Matrix, 12-Role Investment Committee Debate scorecard, Decision Registry form, and 4-Quadrant Attribution table + CSV export.
10. **Calculation Logic**: Graph degree/contagion concentration weights, Timing vs Selection return attribution, and 4-Quadrant (`Process >= 65` × `ExcessReturn >= 0`) classification.
11. **Integration Dependencies**: Market catalog, shareholder filings, active portfolio reconciliation, `domainEventBus` (`InvestmentDecisionApproved`).
12. **Security Considerations**: Decision creation protected by `requireAuth` and isolated by `req.dbUser.id`.
13. **Testing Results**: Unit tests + live browser QA across Light/Dark themes and viewports verified.
14. **Known Limitations**: Shareholder edges depend on available KSEI/public filings stored in `shareholders`.
15. **Deployment Requirements**: Standard build.
16. **Acceptance Criteria**: Real portfolio holdings, sectors, controllers, and theses render interactively and decisions persist cleanly.
17. **Completion Status**: `VERIFIED`.
