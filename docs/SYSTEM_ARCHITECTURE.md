# Phase 2 — Complete System Architecture Documentation

This document describes the **actual implemented architecture** verified from `server.ts`, `src/`, `python/`, and `drizzle/`, followed by 7 Mermaid architecture diagrams and an explicit separation between current production behavior and proposed engineering improvements.

---

## 1. Frontend Architecture

- **Framework & Build**: React 19 SPA compiled by Vite 6 (`vite.config.ts`) with Tailwind CSS 4 (`@tailwindcss/vite`, `@import "tailwindcss";` in `src/index.css`) and `BrowserRouter` (`src/App.tsx`).
- **Central State (`src/context/TerminalContext.tsx`)**:
  - Hydrates and caches active **Workspace User** (`X-Workspace-User`, `X-Workspace-Name` persisted in `localStorage`), **Portfolio List**, **Active Portfolio ID**, **IDX Stock Universe** (`/api/market/stocks`), **Market Overview** (`/api/market/overview`), **User Settings**, **Watchlists**, **Smart Alert Rules**, and **Notifications**.
  - Opens a resilient reconnecting **WebSocket client** (`/ws/notifications?userId=...`) that appends incoming alert triggers into notification state and displays live toast feedback.
- **UI & Design Primitives (`src/components/ui/TerminalPrimitives.tsx`)**:
  - `PageHeader`, `Panel`, `SectionHeader`, `MetricStrip`, `KpiMetric`, `RangeTrackBar`, `ArcScoreGauge`, `SegmentedControl`, `AdaptiveColumnToggle`, `EmptyState`, `TableSkeleton`.
  - Responsive layout hooks (`responsiveTerminal.ts`) adapting dense financial tables and charts between desktop multi-column grids and mobile `< 768px` drawer/tab views.

---

## 2. Backend & API Architecture

- **Unified Entry Point (`server.ts`)**:
  - Creates an Express 4 application wrapped in `http.createServer(app)`.
  - Applies `cors()`, `express.json({ limit: '4mb' })`, and mounts **4 feature routers** under `/api`:
    1. `healthRouter` (`/api/health`, `/api/health/db`)
    2. `marketRouter` (`/api/market/*`)
    3. `portfolioRouter` (`/api/portfolios/*`, `/api/transactions/*`, `/api/watchlists/*`, `/api/journal/*`, `/api/settings`, `/api/backup/export`, `/api/portfolio-alerts/*`, `/api/portfolio-notifications/*`, `/api/workspace/*`, `/api/screeners`, `/api/alerts`, `/api/accounts`)
    4. `quantRouter` (`/api/backtest/*`, `/api/backtests/*`, `/api/ai/*`)
  - Installs a WebSocket server (`WebSocketServer` on path `/ws/notifications`) tracking active sockets per `userId` (`Map<string, Set<WebSocket>>`) and exposing `broadcastNotification(userId, payload)`.
  - **Environment Serving**:
    - In **Development** (`NODE_ENV !== 'production'`): creates Vite middleware (`middlewareMode: true`) so Vite serves TypeScript/React modules directly over the same port (`3000`).
    - In **Production** (`NODE_ENV === 'production'`): serves pre-built static assets from `dist/` and falls back to `dist/index.html` for client-side React Router paths.
  - Registers a structured `/api/*` 404 JSON guard before the SPA wildcard fallback.

---

## 3. Database Architecture & Failover Storage

- **Primary Engine**: Cloud SQL / PostgreSQL accessed via `pg.Pool` (`src/db/index.ts`, max `15` connections, SSL auto-enabled when `DB_HOST` is non-local or `DB_SSL=true`) + **Drizzle ORM** (`drizzle-orm/node-postgres`).
- **Schema Depth (`src/db/schema.ts`)**: **72** `pgTable` definitions covering users/settings, IDX market master data, portfolio ledger/accounts/snapshots, daily/intraday market prices & corporate actions, financial statements/ratios, watchlists/theses/alerts, backtest runs/trades/positions, data sync audit logs, and next-gen institutional quant/risk tables.
- **SQL Views & Row-Level Security (`drizzle/0002_views_and_rls.sql`)**:
  - `v_portfolio_holdings` and `v_portfolio_summary` aggregate transactions per user/portfolio/asset.
  - PostgreSQL RLS policies (`app.current_user_id`) enforce strict tenant isolation on `portfolios`, `investment_accounts`, `transactions`, `watchlists`, `research_notes`, and `alerts`.
- **Automatic Resilient Failover (`src/db/mockDb.ts` & `src/db/index.ts`)**:
  - `checkDbAvailable()` probes `SELECT id FROM assets LIMIT 1` (re-checked every `10s`).
  - If PostgreSQL is unreachable (`ENOTFOUND`, connection refused, missing tables), `db` transparently swaps to an in-memory Proxy backed by `.data/wealthterminal-mockdb.json` mimicking Drizzle query builders (`select`, `insert`, `update`, `delete`, `onConflictDoUpdate`, `returning`).
  - **Caveat**: `mockDb` is single-node JSON persistence intended for zero-config local previews/resilience; multi-instance production deployments require PostgreSQL.

---

## 4. Data Ingestion & Processing Pipeline

- **Startup Bootstrapping (`ensureMarketMasterSeeded`)**:
  - Called on server boot and guarded against concurrent runs. Seeds `IDX` exchange, `11` IDX-IC sectors, `50+` blue-chip & liquid IDX equities (`seedCatalog.ts`), `3` core indices (`^JKSE`, `LQ45`, `IDX30`), baseline OHLCV histories, and baseline financial ratios.
- **Live Market Sync (`ensureLivePricesFresh` & `DataSynchronizationService`)**:
  - Checks staleness (`> 4` hours since last `fetchedAt` or missing today's bar). Triggers background/on-demand Yahoo Finance v8 fetches (`BBCA.JK`, `BBRI.JK`, `^JKSE`, `USDIDR=X`, etc.).
  - **Normalization & Validation (`DataValidationService`)**: Normalizes timestamps to `Asia/Jakarta` calendar dates, removes weekend/null bars, repairs minor gaps, flags single-day anomalies (`> 35%` jump without split context) into `data_quality_issues`, and records `data_sync_jobs` + `data_sync_logs`.
- **Live Annual Financial Statements (`ensureAssetFinancialsLive`)**:
  - Queries Yahoo Finance `/ws/fundamentals-timeseries/v1/finance/timeseries` for annual Income Statement, Balance Sheet, and Cash Flow items + QuoteSummary (`assetProfile`, `majorHoldersBreakdown`).
  - Detects reporting currency (`USD` vs `IDR`) and multiplies USD statements by the corresponding fiscal-year `USDIDR=X` rate before upserting `financial_periods`, `financial_statements`, `financial_statement_items`, and recomputing `financial_ratios` (`ROE`, `ROA`, `ROIC`, `PER`, `PBV`, `DER`, `GPM`, `OPM`, `NPM`, `FCF`, `Current Ratio`, Growth rates).

---

## 5. Python Analytics Engine

- **Subprocess Bridge (`src/server/routes/quant.ts` -> `python/backtester.py`)**:
  - `POST /api/backtest/run` gathers universe prices, dividends, listing/delisting dates, historical index membership, and latest ratio records from PostgreSQL/`mockDb`, formats a JSON payload, and streams it over `stdin` to `python3 python/backtester.py`.
  - `python/backtester.py` uses pure Python standard library (`json`, `sys`, `math`, `statistics`)—requiring **zero** `pip` packages (`numpy`/`pandas` not required)—and enforces IDX 100-share lots, buy/sell broker fees, `0.1%` final sales tax, slippage, `10%` net dividend reinvestment/cash credit, T+0 signal -> next-bar or same-close deterministic execution with strict price look-ahead guards and survivorship checks.
  - Outputs metrics, daily equity curve, trade list, final positions, and structured execution logs via `stdout`, which Node persists to `backtest_*` tables.

---

## 6. AI Financial Intelligence Architecture

- **SDK & Model Routing (`src/server/routes/quant.ts`)**:
  - Uses `@google/genai` (`GoogleGenAI({ apiKey })`) strictly server-side using `process.env.GEMINI_API_KEY`.
  - **Primary model**: `gemini-4-hydrogen` (`ThinkingLevel.LOW`, `temperature: 0.3–0.4`).
  - **Automatic Fallback model**: `gemini-3.1-flash-lite` (`ThinkingLevel.MINIMAL`) triggered automatically on `429`, `503`, `404`, or quota/latency errors with jittered exponential backoff.
- **External Grounding & Context Feeds**:
  - Queries **Google News RSS** (Indonesia business/IDX & active portfolio ticker headlines) and attaches **Gemini Google Search Grounding** (`tools: [{ googleSearch: {} }]`) on Daily Brief and Market Intelligence Summary endpoints.
  - Results are cached in-memory with **30-minute TTL** (Daily Brief) and **15-minute TTL** (Market Intelligence Summary) plus request deduplication (`inFlight*` Maps).
- **Zero-API Deterministic Fallback & Client Engines**:
  - When `GEMINI_API_KEY` is absent or quota fails, backend AI endpoints return clean structured deterministic Indonesian analyses marked with source status rather than crashing.
  - Additionally, `quantNarrative.ts` and `fundamentalNarrative.ts` are **100% deterministic client-side rule engines** delivering instant structured recommendations with zero LLM latency.

---

## 7. Chart Rendering Architecture

| Chart Family | Engine | Key Implementation Notes |
|---|---|---|
| Price & Technical Indicators | `lightweight-charts` v5 | Custom `LightweightPriceChart` handles `ResizeObserver`, dark/light CSS token syncing, toggleable Candlesticks/OHLC/Area/Line, Volume histogram, SMA/BB/VWAP series, and horizontal price lines. |
| Statistical, Portfolio & Derivative Charts | `echarts` v6 | `EChartBox` normalizes mobile font sizes/axis ticks, exposes fullscreen expand modal, and clean instance disposal on unmount. |
| Rolling Volatility | `recharts` v3 | `VolatilityAnalysisCard` renders responsive 30D/90D rolling standard deviation lines vs IHSG. |
| Market & Sector Treemaps | `d3` v7 | `MarketHeatmap` & `SectorDistributionHeatmap` compute squarified treemap coordinates into interactive SVG/HTML nodes. |

---

## 8. Authentication, Workspace Isolation & Deployment

- **Dual Auth / Workspace Model (`src/middleware/auth.ts`)**:
  - **Active Primary Flow**: Multi-user isolated workspace via `X-Workspace-User` (e.g. `ws:investor_budi@user.wealthterminal.local`) and `X-Workspace-Name` headers resolved in `getOrCreateWorkspaceUser` (`src/db/users.ts`). Switching users in the UI immediately re-fetches `/api/portfolios`, `/api/watchlists`, `/api/journal`, `/api/settings`, `/api/portfolio-alerts`, and rebinds `/ws/notifications`.
  - **Optional Enterprise / Firebase Flow**: `auth.ts` also verifies `Authorization: Bearer <firebase_id_token>` via `firebase-admin` when Firebase credentials are provisioned, and supports optional `AUTHORIZED_USER_EMAIL` allowlisting.
- **Deployment & Error Handling**:
  - Server runs on port `3000` (`server.ts`, `"start": "node server.ts"` with `"build": "vite build"`).
  - Global Express error handling ensures structured JSON error payloads (`error`, `message`, HTTP `400/401/403/404/500/503`) without leaking raw stack traces in production responses.
  - Client `apiClient.ts` validates HTTP status and surfaces localized Indonesian error notifications via `TerminalContext`.

---

## 9. Architecture Diagrams (Mermaid)

### 9.1 System Context Diagram

```mermaid
flowchart LR
  Investor["Investor / Analis IDX (Browser)"] -->|HTTPS / WSS :3000| SPA["React 19 + Vite SPA"]
  SPA -->|REST + X-Workspace-User| Express["Express 4 API Server (server.ts)"]
  SPA -->|WebSocket /ws/notifications| Express
  Express -->|Drizzle ORM SQL| PG["Cloud SQL / PostgreSQL (72 Tables)"]
  Express -.->|Auto Failover| MockDB["JSON File Store (mockDb.ts)"]
  Express -->|stdin / stdout JSON| Py["Python 3 Backtester (python/backtester.py)"]
  Express -->|HTTPS Chart & Timeseries v1| Yahoo["Yahoo Finance API (IDX & Macro)"]
  Express -->|HTTPS RSS| News["Google News RSS (ID & Emiten)"]
  Express -->|@google/genai + googleSearch| Gemini["Gemini API (gemini-4-hydrogen / 3.1-flash-lite)"]
  Express -.->|Optional Bearer Verify| Firebase["Firebase Admin Auth"]
```

### 9.2 Component Diagram

```mermaid
flowchart TB
  subgraph Client ["Frontend SPA (src/)"]
    Shell["TerminalShell + Mobile Nav"]
    Ctx["TerminalContext (State + WS Client)"]
    Pages["13 Page Modules (26 Routes)"]
    Charts["Charts (LightweightCharts, ECharts, Recharts, D3)"]
    Lib["Client Engines (finance, quantModels, quantExpansion, institutionalAnalytics, wealthIntelligence)"]
    Narr["Deterministic Narratives (quantNarrative, fundamentalNarrative)"]
    Shell --> Pages
    Pages --> Ctx
    Pages --> Charts
    Pages --> Lib
    Pages --> Narr
  end

  subgraph Server ["Backend Node.js (server.ts & src/server/)"]
    Auth["Middleware (auth.ts: Workspace Header / Firebase Token)"]
    HealthR["healthRouter"]
    MarketR["marketRouter"]
    PortR["portfolioRouter"]
    QuantR["quantRouter"]
    AlertEng["portfolioAlertEngine + WS Hub"]
    SyncSvc["DataSynchronizationService + DataValidationService"]
    Auth --> MarketR
    Auth --> PortR
    Auth --> QuantR
    PortR --> AlertEng
    MarketR --> SyncSvc
  end

  subgraph DataAndCompute ["Persistence & Compute"]
    DB["PostgreSQL / Drizzle ORM / mockDb Proxy"]
    PythonBT["python/backtester.py"]
  end

  Ctx -->|"GET/POST/PATCH/DELETE /api/*"| Auth
  Ctx <-->|"WebSocket /ws/notifications"| AlertEng
  SyncSvc --> DB
  PortR --> DB
  QuantR --> DB
  QuantR --> PythonBT
```

### 9.3 Data Flow Diagram

```mermaid
flowchart LR
  YPrice["Yahoo Chart v8 (OHLCV + USDIDR)"] -->|Normalize Asia/Jakarta| Val["DataValidationService"]
  YFund["Yahoo Fundamentals Timeseries v1"] -->|FX Convert USD to IDR| RatioCalc["Ratio & Growth Calculator"]
  Val -->|Upsert Daily Bars & Flag Outliers| MarketDB["market_prices / index_prices / data_quality_issues"]
  RatioCalc -->|Upsert Annual Statements| FinDB["financial_statements / financial_ratios"]
  MarketDB --> MarketAPI["GET /api/market/stocks & :symbol"]
  FinDB --> MarketAPI
  UserTx["User Ledger Transactions"] --> PortDB["transactions / portfolios"]
  MarketDB --> PortAPI["GET /api/portfolios (reconcileLedger + XIRR + TWR)"]
  PortDB --> PortAPI
  MarketAPI --> QuantUI["Quant, Valuation, Risk & Screener UI"]
  PortAPI --> QuantUI
  MarketDB --> PyBT["python/backtester.py"]
  PortDB --> NewsPrompt["News RSS + Holdings Context"]
  NewsPrompt --> AIOut["Gemini Grounded Briefs & Summary"]
```

### 9.4 Database Entity-Relationship Diagram (Core Domain Groups)

```mermaid
erDiagram
  USERS ||--|| USER_SETTINGS : "has 1:1"
  USERS ||--|| USER_PREFERENCES : "has 1:1"
  USERS ||--o{ PORTFOLIOS : "owns"
  USERS ||--o{ WATCHLISTS : "owns"
  USERS ||--o{ INVESTMENT_THESES : "authors"
  USERS ||--o{ RESEARCH_NOTES : "writes"
  USERS ||--o{ PORTFOLIO_ALERT_RULES : "defines"
  USERS ||--o{ PORTFOLIO_NOTIFICATIONS : "receives"
  USERS ||--o{ BACKTEST_RUNS : "executes"

  EXCHANGES ||--o{ SECTORS : "groups"
  SECTORS ||--o{ INDUSTRIES : "subdivides"
  SECTORS ||--o{ ASSETS : "classifies"
  ASSETS ||--o{ MARKET_PRICES : "daily OHLCV"
  ASSETS ||--o{ FINANCIAL_STATEMENTS : "annual reports"
  ASSETS ||--o{ FINANCIAL_RATIOS : "derived ratios"
  ASSETS ||--o{ DIVIDENDS : "distributions"
  FINANCIAL_STATEMENTS ||--o{ FINANCIAL_STATEMENT_ITEMS : "line items"

  PORTFOLIOS ||--o{ INVESTMENT_ACCOUNTS : "contains RDN"
  PORTFOLIOS ||--o{ TRANSACTIONS : "ledger entries"
  PORTFOLIOS ||--o{ PORTFOLIO_TARGETS : "target weights"
  ASSETS ||--o{ TRANSACTIONS : "traded instrument"

  WATCHLISTS ||--o{ WATCHLIST_ITEMS : "tracks"
  ASSETS ||--o{ WATCHLIST_ITEMS : "referenced"

  STRATEGIES ||--o{ STRATEGY_VERSIONS : "versions"
  BACKTEST_RUNS ||--|| BACKTEST_METRICS : "summarized by"
  BACKTEST_RUNS ||--o{ BACKTEST_EQUITY_CURVES : "daily curve"
  BACKTEST_RUNS ||--o{ BACKTEST_TRADES : "executed fills"
```

### 9.5 API Request Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant UI as React Page / TerminalContext
  participant Client as apiClient.ts
  participant Auth as auth.ts (requireAuth / optionalAuth)
  participant Route as Express Router (market/portfolio/quant)
  participant Zod as Zod Schema Validator
  participant DB as Drizzle ORM (PG or mockDb)

  UI->>Client: fetchJson("/api/portfolios")
  Client->>Auth: HTTP Request + X-Workspace-User + Optional Bearer
  Auth->>DB: getOrCreateWorkspaceUser(uid, email, name)
  DB-->>Auth: req.dbUser (UUID)
  Auth->>Route: Forward authenticated request
  Route->>Zod: Validate body / params (when mutating)
  Zod-->>Route: Parsed payload or 400 VALIDATION_ERROR
  Route->>DB: Scoped query (WHERE user_id = req.dbUser.id)
  DB-->>Route: Rows + computed metrics
  Route-->>Client: JSON 200/201 or structured 4xx/5xx error
  Client-->>UI: Typed state update or localized toast error
```

### 9.6 Financial Calculation Lifecycle (Ledger + Valuation + Risk)

```mermaid
flowchart TD
  TxRows["transactions rows (Sorted by txDate, createdAt)"] --> ValTx["validateTransactionInput (units > 0, no unauthorized short)"]
  ValTx --> Method{"costBasisMethod"}
  Method -->|"AVG_COST"| Avg["Update Weighted Average Cost & Trim Lots"]
  Method -->|"FIFO"| Fifo["Consume Oldest FIFO Lots Chronologically"]
  Avg --> Reconciled["Reconciled Cash + Holdings + Realized P&L + Fees/Taxes"]
  Fifo --> Reconciled
  Reconciled --> Prices["Join Latest Verified IDX Close Prices"]
  Prices --> ValCurve["Build Historical Equity Series vs IHSG"]
  ValCurve --> Perf["Compute XIRR, TWR, CAGR, Sharpe, Sortino, VaR 95/99, CVaR, Beta"]
  Perf --> Intel["Feed Portfolio X-Ray, Euler VaR, Stress Tests, Brinson, Tax Drag & IPS"]
```

### 9.7 AI Request Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant Dash as Dashboard / Research UI
  participant Route as quantRouter (/api/ai/*)
  participant Cache as In-Memory TTL Cache (15m / 30m) + InFlight Map
  participant RSS as Google News RSS + DB Market/Portfolio Context
  participant GenAI as @google/genai (gemini-4-hydrogen)
  participant Fallback as Fallback (gemini-3.1-flash-lite / Deterministic Builder)

  Dash->>Route: GET or POST /api/ai/market-intelligence-summary
  Route->>Cache: Check key (userId + portfolioId + force)
  alt Cache Hit & Valid TTL
    Cache-->>Dash: Instant JSON response (cached: true)
  else Cache Miss or forceRefresh
    Route->>RSS: Fetch IDX + Active Holdings Headlines & Reconciled Holdings
    Route->>GenAI: Call gemini-4-hydrogen (+ googleSearch tool)
    alt Primary Model Succeeds
      GenAI-->>Route: Grounded Markdown/JSON + groundingMetadata URLs
    else Rate Limit / Error / Missing Key
      Route->>Fallback: Retry gemini-3.1-flash-lite or Deterministic Rule Summary
      Fallback-->>Route: Structured Indonesian Summary + caveats
    end
    Route->>Cache: Store payload with TTL expiry
    Route-->>Dash: Return response + Grounded Links + Impact Table
  end
```

---

## 10. Existing Implementation vs. Proposed Engineering Improvements

| Subsystem | Current Verified Implementation | Proposed Future Improvements (Not Yet Built) |
|---|---|---|
| **Database & Multi-Instance** | PostgreSQL (`72` tables) + single-process `.data/wealthterminal-mockdb.json` failover | Enforce PostgreSQL-only mode in multi-replica Cloud Run; execute Drizzle migrations in CI/CD before startup |
| **Point-in-Time Backtest Fundamentals** | `quant.ts` feeds latest DB `financial_ratios` per stock into `python/backtester.py` (`ratioMap`) | Pass quarterly/annual `financial_periods` keyed by `published_at` / filing lag (`+90d`) to eliminate fundamental look-ahead bias on `VALUE_MOMENTUM` and `QUALITY_DIVIDEND` |
| **IPS & FI Mandate Persistence** | Saved in browser `localStorage` (`wt_ips_*`, `wt_fi_*`) | Add dedicated API endpoints persisting IPS & FI profiles into `user_preferences` / `portfolio_targets` in PostgreSQL |
| **SBN Yield Curve & Options Market Data** | Editable `REFERENCE_BENCHMARK` SBN curves & theoretical `MODEL_BASED` options | Integrate official PHEI (IBPA) SBN closing yield feeds and BI JISDOR/BI-Rate API connectors |
| **Caching Layer (AI & Market Overview)** | Process-local `Map` caches (`30m` Brief, `15m` Market Intel) | Externalize cache to Redis / PostgreSQL (`audit_logs` or cache table) for cross-worker persistence |
| **Dormant Institutional Tables** | `research_experiments`, `risk_snapshots`, `optimization_runs`, `quant_strategies`, `intraday_prices` exist in schema | Expose CRUD endpoints & UI persistence buttons to archive Quant Lab runs and Efficient Frontier snapshots into these tables |
