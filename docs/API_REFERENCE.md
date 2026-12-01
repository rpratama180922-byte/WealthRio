# API & WebSocket Reference

All REST routes are mounted under `/api` in `server.ts`, backed by Express 4 routers (`healthRouter`, `marketRouter`, `portfolioRouter`, `quantRouter`), and paired with the real-time WebSocket endpoint `/ws/notifications`.

---

## 1. Request Headers & Authentication Context (`src/middleware/auth.ts`)

| Header | Required | Behavior |
|---|---|---|
| `X-Workspace-User` | Recommended (Workspace Mode) | Sanitized by `workspaceUsers.ts`; resolves or auto-creates isolated user row `ws:<id>@user.wealthterminal.local` via `getOrCreateWorkspaceUser()`. |
| `X-Workspace-Name` | Optional | Display name applied on creation/sync of the workspace profile. |
| `Authorization: Bearer <token>` | Optional (Firebase Mode) | When Firebase Admin credentials exist, verifies Firebase ID token and optionally checks `AUTHORIZED_USER_EMAIL`. |
| `Content-Type: application/json` | Required on mutations | JSON body limit is `4mb`. |

---

## 2. Health & Infrastructure (`src/server/routes/health.ts`)

| Method & Path | Auth | Description & Response Shape |
|---|---|---|
| `GET /api/health` | Public | Liveness check `{ status: "ok", service: "WealthTerminal", timestamp }`. |
| `GET /api/health/db` | Public | Probes `SELECT 1 AS ok` against Cloud SQL PostgreSQL; returns `{ connected, engine, latencyMs, checkedAt }` or `503`. |

---

## 3. Market Data, Fundamentals & Macro (`src/server/routes/market.ts`)

| Method & Path | Auth | Description & Key Payload / Response |
|---|---|---|
| `GET /api/market/overview` | Public | Triggers `ensureLivePricesFresh()`. Returns IDX indices (`^JKSE`, `LQ45`, `IDX30`) with 60-bar sparklines, `usdIdr`, `topGainers`, `topLosers`, `mostActive`, and freshness telemetry (`latestDate`, `isStale`, `daysOld`, `lastSyncedAt`). |
| `GET /api/market/indices/:symbol/history` | Public | Returns full daily OHLCV history (`bars[]`) for `:symbol` (e.g., `%5EJKSE`, `LQ45`, `IDX30`). |
| `GET /api/market/stocks` | Public | Returns complete IDX stock universe enriched with latest price, 52W high/low, 30D/90D ADV, latest `financialRatios`, live trailing `dividendYieldPct`, computed technicals (`sma20`, `sma50`, `sma200`, `rsi14`, `macd`, `momentum20dPct`), and empirical 1Y `beta1y` vs IHSG. |
| `GET /api/market/stocks/:symbol` | Public | Full single-stock dossier: profile, sector/industry, shareholders, OHLCV history, `ensureAssetFinancialsLive` annual financial statements (`INCOME_STATEMENT`, `BALANCE_SHEET`, `CASH_FLOW`), multi-year ratios, dividend history, and corporate actions. |
| `POST /api/market/stocks/:symbol/financials/sync` | Public | Forces fresh Yahoo Finance `/ws/fundamentals-timeseries` + QuoteSummary ingestion for `:symbol`. |
| `GET /api/market/dividends` | Public | Lists IDX dividend history with calculated trailing yield vs live stock prices. |
| `GET /api/market/sectors` | Public | Aggregates IDX-IC sectors with constituent count, total market cap, equal/cap-weighted daily & period return, avg PER, PBV, ROE. |
| `GET /api/market/data-ops` | Public | Returns data providers, recent `data_sync_jobs`, `data_sync_logs`, and `data_quality_issues`. |
| `POST /api/market/sync` | Public | Executes `DataSynchronizationService.syncAllMarketData()` manually and returns sync summary. |
| `GET /api/market/economic-calendar` | Public | Returns Indonesian macro calendar anchored around `latestDate`, enriched with live sector `changePct` for impacted sectors. |
| `GET /api/market/global-macro` | Public | Fetches live delayed Yahoo quotes (`^GSPC`, `^TNX`, `GC=F`, `BZ=F`, `MTF=F`, `DX-Y.NYB`, `USDIDR=X`). |
| `GET /api/market/global-correlations` | Public | Computes 6-month empirical Pearson daily return correlations between global macro assets and `^JKSE` (IHSG). |

---

## 4. Portfolio, Ledger, Alerts, Workspace & Governance (`src/server/routes/portfolio.ts`)

| Method & Path | Auth | Description & Key Payload / Response |
|---|---|---|
| `POST /api/workspace/init` | Public/Header | Explicitly initializes or provisions workspace user + starter portfolio. |
| `PATCH /api/workspace/profile` | `requireAuth` | Updates `displayName` for active workspace user. |
| `GET /api/portfolios` | `requireAuth` | Lists user portfolios with full reconciled `summary` (`holdings`, `cashBalance`, `totalValue`, `unrealizedPnl`, `realizedPnl`, `xirrPct`, `twrPct`, `cagrPct`, `riskMetrics`, `dailyHistory`), accounts, transactions, and target allocations. |
| `POST /api/portfolios` | `requireAuth` | Creates portfolio (`name`, `strategyType`, `costBasisMethod`, `benchmarkSymbol`, `initialCashIdr`). Optionally seeds initial `DEPOSIT`. |
| `DELETE /api/portfolios/:id` | `requireAuth` | Deletes user-owned portfolio (prevents orphan error cleanly). |
| `PUT /api/portfolios/:id/targets` | `requireAuth` | Replaces `portfolio_targets` array (`[{ symbol, targetWeightPct }]`). |
| `POST /api/accounts` | `requireAuth` | Adds an RDN / broker sub-account to a user portfolio. |
| `POST /api/transactions` | `requireAuth` | Validates IDX transaction (`Zod` + `validateTransactionInput`), persists row, evaluates smart alert rules, and pushes any triggered alert via `/ws/notifications`. |
| `DELETE /api/transactions/:id` | `requireAuth` | Deletes user-owned ledger transaction and recalculates state. |
| `GET /api/watchlists` | `requireAuth` | Lists user watchlists with constituent items & live market pricing. |
| `POST /api/watchlists/:id/items` | `requireAuth` | Adds ticker (`symbol`, `targetBuyPrice`, `targetSellPrice`, `notes`) to watchlist. |
| `DELETE /api/watchlists/:id/items/:itemId` | `requireAuth` | Removes ticker from watchlist. |
| `POST /api/alerts` | `requireAuth` | Creates legacy ticker price alert. |
| `DELETE /api/alerts/:id` | `requireAuth` | Deletes legacy alert. |
| `GET /api/screeners` | `requireAuth` | Lists saved `custom_screeners` presets. |
| `POST /api/screeners` | `requireAuth` | Saves named screener filter preset (`name`, `filtersJson`). |
| `GET /api/journal` | `requireAuth` | Returns user's `investment_theses` and `research_notes`. |
| `POST /api/journal/theses` | `requireAuth` | Creates structured thesis (`symbol`, `stance`, `targetPrice`, `bullCase`, `bearCase`, `horizon`). |
| `POST /api/journal/notes` | `requireAuth` | Saves research note (`title`, `symbol`, `contentMd`, `tags`). |
| `GET /api/settings` | `requireAuth` | Fetches `user_settings` & `user_preferences`. |
| `PATCH /api/settings` | `requireAuth` | Updates `costBasisMethod`, IDX fee/tax defaults (`defaultBuyFeePct`, `defaultSellFeePct`, `dividendTaxPct`), and risk ceilings. |
| `GET /api/backup/export` | `requireAuth` | Exports complete JSON backup of user's portfolios, accounts, transactions, watchlists, theses, notes, alerts, and settings. |
| `GET /api/portfolio-alerts` | `requireAuth` | Returns `rules[]`, `notifications[]`, and `unreadCount`. |
| `POST /api/portfolio-alerts` | `requireAuth` | Creates smart portfolio rule (`ruleType`, `symbol`, `threshold`, `severity`, `cooldownMinutes`). |
| `PATCH /api/portfolio-alerts/:id` | `requireAuth` | Updates or toggles (`isEnabled`) smart rule. |
| `DELETE /api/portfolio-alerts/:id` | `requireAuth` | Deletes smart rule. |
| `POST /api/portfolio-alerts/evaluate` | `requireAuth` | Forces live evaluation across user rules, inserts notifications, and broadcasts over WS. |
| `POST /api/portfolio-alerts/preview-evaluate` | Public | Stateless rule evaluation preview without persisting notifications. |
| `PATCH /api/portfolio-notifications/:id/read` | `requireAuth` | Marks single notification read. |
| `POST /api/portfolio-notifications/read-all` | `requireAuth` | Marks all user notifications read. |
| `DELETE /api/portfolio-notifications/:id` | `requireAuth` | Deletes notification item. |

---

## 5. Backtesting & AI Financial Intelligence (`src/server/routes/quant.ts`)

| Method & Path | Auth | Description & Key Payload / Response |
|---|---|---|
| `POST /api/backtest/run` | `optionalAuth` | Validates strategy config (`strategyCode`, `universe`, `startDate`, `endDate`, `initialCapital`, `params`), builds IDX asset bars + dividend + latest ratio payload, executes `python3 python/backtester.py`, persists results if user authenticated, and returns metrics + equity curve + trades + logs. |
| `GET /api/backtests` | `requireAuth` | Lists user's historical backtest runs joined with `backtest_metrics`. |
| `GET /api/backtests/:id` | `requireAuth` | Returns detailed equity curve, trades, final positions, and logs for run `:id`. |
| `POST /api/ai/narrative` | `optionalAuth` | Generates AI stock narrative memo (`symbol`, financial ratios, valuation, technicals) via `gemini-4-hydrogen` / fallback. |
| `GET /api/ai/daily-brief` | `optionalAuth` | Returns 30m cached Indonesian Daily Intelligence Brief with macro regime, market movers, and portfolio tie-in (supports `?refresh=true`). |
| `POST /api/ai/daily-brief` | `optionalAuth` | Accepts active portfolio holdings override and refreshes Daily Brief with Google Search Grounding + RSS. |
| `POST /api/ai/multi-perspective` | `optionalAuth` | Runs 6-lens investment council (`Value`, `Growth`, `Quant`, `Macro`, `Risk`, `IDX Flow` + `Adversarial Devil's Advocate`) for target symbol/portfolio. |
| `POST /api/ai/copilot` | `optionalAuth` | Contextual financial Q&A (`question`, `symbol`, `portfolioSummary`) returning structured 4-section answer. |
| `GET /api/ai/market-intelligence-summary` | `optionalAuth` | Returns 15m cached persuasive IDX news + sentiment summary (`?portfolioId=&refresh=`). |
| `POST /api/ai/market-intelligence-summary` | `optionalAuth` | Accepts current portfolio holdings list, runs Google News RSS + Gemini `googleSearch` grounding, and returns sentiment, per-holding impact (`POSITIF`/`NETRAL`/`WASPADA`), strategy actions & verified source URLs. |

---

## 6. WebSocket Protocol (`/ws/notifications`)

- **Connection URL**: `ws[s]://<host>/ws/notifications?userId=<users.id>` (fallback anonymous channel if no `userId`).
- **Server Push Events**:
  - `CONNECTED`: Initial handshake confirmation `{ type: "CONNECTED", timestamp }`.
  - `PORTFOLIO_ALERT`: Emitted by `broadcastNotification(userId, payload)` when `evaluatePortfolioAlertRules` triggers on transaction mutation or manual evaluation (`{ type: "PORTFOLIO_ALERT", notification: { id, title, message, severity, symbol, createdAt } }`).
- **Error Handling Convention**: HTTP errors always return `{ error: "<CODE>", message: "<Localized explanation>" }` (`400`, `401`, `403`, `404`, `500`, `503`).
