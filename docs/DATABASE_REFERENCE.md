# Database Schema & Persistence Reference

WealthRio / WealthTerminal defines **72 `pgTable` schemas** in `src/db/schema.ts` managed via **Drizzle ORM** (`drizzle-orm/node-postgres`), complemented by **2 SQL views** and **Row-Level Security (RLS)** policies in `drizzle/0002_views_and_rls.sql`, plus an automatic JSON-backed failover (`src/db/mockDb.ts`).

---

## 1. Numeric Precision & Architectural Conventions

- **UUID Primary Keys**: Every table uses `uuid('id').defaultRandom().primaryKey()`.
- **Monetary & Quantity Exactness**: Shares (`NUMERIC(20,6)`), Prices (`NUMERIC(20,4)`), Cash/P&L (`NUMERIC(22,4)`), Fees/Taxes (`NUMERIC(10,6)`), Ratios & Returns (`NUMERIC(14,4)` / `NUMERIC(14,6)`), Shares Outstanding (`NUMERIC(22,0)`) — avoiding binary IEEE-754 rounding drift at the storage layer.
- **Audit Timestamps**: `timestamp(..., { withTimezone: true }).defaultNow().notNull()` across transactional, market, and system tables.

---

## 2. Complete 72-Table Inventory by Domain Group

### Group A — Users, Workspace & Preferences (`4` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 1 | `users` | `users` | Workspace & auth user identity (`uid` unique, `email`, `display_name`, `role`) |
| 2 | `user_settings` | `userSettings` | 1:1 with `users`; `base_currency` (`IDR`), `cost_basis_method` (`AVG_COST`/`FIFO`), IDX fee/tax defaults (`0.15%` buy, `0.25%` sell, `10%` div tax), risk caps |
| 3 | `user_preferences` | `userPreferences` | 1:1 with `users`; `theme`, `language`, `dashboard_layout` JSONB, `technical_configs` JSONB |
| 4 | `user_secrets` | `userSecrets` | Per-user encrypted provider credentials (`provider_code`, `encrypted_payload`) *(schema ready)* |

### Group B — IDX Market Master Data (`7` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 5 | `exchanges` | `exchanges` | Exchange metadata (`code: 'IDX'`, `timezone: 'Asia/Jakarta'`, `lot_size: 100`) |
| 6 | `sectors` | `sectors` | IDX-IC sector classification (`code`, `name`, `name_id`) |
| 7 | `industries` | `industries` | Sub-sector industries linked to `sectors.id` |
| 8 | `assets` | `assets` | Core security master (`symbol`, `yahoo_symbol`, `board`, `listing_date`, `delisting_date`, `listing_status`, `is_syariah`, `indices_membership` JSONB, `shares_outstanding`) |
| 9 | `asset_identifiers` | `assetIdentifiers` | Cross-mapping IDs (`ISIN`, `YAHOO`, `IDX`, `BLOOMBERG`) per `asset_id` |
| 10 | `asset_metadata` | `assetMetadata` | Website, HQ, headcount, `extra` JSONB 1:1 with `assets` |
| 11 | `trading_calendars` | `tradingCalendars` | Exchange holiday / session open-close calendar *(schema ready)* |

### Group C — Portfolio Management & Accounting Ledger (`8` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 12 | `portfolios` | `portfolios` | User portfolios (`user_id`, `name`, `strategy_type`, `cost_basis_method`, `benchmark_symbol`, `is_default`) |
| 13 | `investment_accounts` | `investmentAccounts` | RDN / broker sub-accounts under `portfolios` (`broker_name`, `account_number`) |
| 14 | `portfolio_assets` | `portfolioAssets` | Cached/indexed active asset slots per portfolio |
| 15 | `transactions` | `transactions` | Immutable financial ledger (`tx_type`: BUY, SELL, DEPOSIT, WITHDRAWAL, DIVIDEND, INTEREST, FEE, TAX, STOCK_SPLIT, REVERSE_SPLIT, BONUS_SHARES, RIGHTS_ISSUE, TRANSFER_IN/OUT) |
| 16 | `transaction_fees` | `transactionFees` | Itemized fee/levy breakdown linked to `transactions` (`BROKER_FEE`, `LEVY`, `PPH_FINAL`, `VAT`) |
| 17 | `cash_movements` | `cashMovements` | Dedicated RDN cash ledger movements |
| 18 | `holdings_snapshots` | `holdingsSnapshots` | Point-in-time per-holding position snapshots |
| 19 | `portfolio_snapshots` | `portfolioSnapshots` | Daily portfolio NAV, cost basis, cash & benchmark snapshot |

### Group D — Prices, Indices, FX & Adjustments (`7` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 20 | `market_prices` | `marketPrices` | Daily OHLCV + `adj_close` + `source_provider` keyed by `(asset_id, price_date)` |
| 21 | `intraday_prices` | `intradayPrices` | Sub-daily interval bars (`timeframe`, `bar_time`) *(schema ready)* |
| 22 | `market_indices` | `marketIndices` | Benchmark indices (`^JKSE`, `LQ45`, `IDX30`) |
| 23 | `index_prices` | `indexPrices` | Daily historical OHLCV for indices keyed by `(index_id, price_date)` |
| 24 | `fx_rates` | `fxRates` | FX pairs (`USD/IDR`) keyed by `(base_currency, quote_currency, rate_date)` |
| 25 | `market_statistics` | `marketStatistics` | Market cap, 52W high/low, beta, 30D/90D ADV liquidity metrics per `asset_id` |
| 26 | `price_adjustments` | `priceAdjustments` | Split/dividend adjustment factors per asset & date |

### Group E — Fundamental Statements, Profiles & Corporate Actions (`12` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 27 | `company_profiles` | `companyProfiles` | Company description, executives, auditors, corporate contact info |
| 28 | `financial_periods` | `financialPeriods` | Fiscal period registry (`fiscal_year`, `period_type`: FY/Q1..Q4, `currency`, `published_at`) |
| 29 | `financial_statements` | `financialStatements` | Statement headers (`INCOME_STATEMENT`, `BALANCE_SHEET`, `CASH_FLOW`) |
| 30 | `financial_statement_items` | `financialStatementItems` | Normalized account lines (`line_code`, `line_name`, `amount`, `display_order`) |
| 31 | `financial_ratios` | `financialRatios` | Derived ratios (`per`, `pbv`, `roe_pct`, `roa_pct`, `roic_pct`, `der`, `current_ratio`, `gross_margin_pct`, `operating_margin_pct`, `net_margin_pct`, `revenue_growth_pct`, `net_income_growth_pct`, `eps_growth_pct`, `free_cash_flow`, `dividend_yield_pct`) |
| 32 | `shareholders` | `shareholders` | Major shareholder ownership stakes (`name`, `holder_type`, `percentage`) |
| 33 | `earnings_events` | `earningsEvents` | Earnings release schedule & actual vs consensus EPS |
| 34 | `dividends` | `dividends` | Declared dividends (`fiscal_year`, `dps`, `ex_date`, `cum_date`, `payment_date`, `dividend_type`) |
| 35 | `dividend_payments` | `dividendPayments` | Portfolio-level dividend cash payouts received by user |
| 36 | `corporate_actions` | `corporateActions` | General corporate actions log (`RIGHTS_ISSUE`, `STOCK_SPLIT`, `BONUS`, `MERGER`) |
| 37 | `stock_splits` | `stockSplits` | Explicit split ratios (`numerator`, `denominator`, `ex_date`) |
| 38 | `rights_issues` | `rightsIssues` | HMETD / rights issue subscription terms |

### Group F — Watchlists, Research, Screeners & Smart Alerts (`9` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 39 | `watchlists` | `watchlists` | User watchlists (`user_id`, `name`) |
| 40 | `watchlist_items` | `watchlistItems` | Watchlist tickers + `target_buy_price`, `target_sell_price`, `notes` |
| 41 | `investment_theses` | `investmentTheses` | Structured bull/bear investment theses per asset (`conviction`, `horizon`, `status`) |
| 42 | `research_notes` | `researchNotes` | Freeform & saved narrative research notes (`title`, `content_md`, `tags` JSONB) |
| 43 | `custom_screeners` | `customScreeners` | Saved user screener filter presets (`filters_json`) |
| 44 | `alerts` | `alerts` | Legacy price/indicator alerts per user & asset |
| 45 | `portfolio_alert_rules` | `portfolioAlertRules` | Smart portfolio-level alert rules (`PRICE_ABOVE/BELOW`, `PNL_PCT`, `WEIGHT_PCT`, `DAILY_CHANGE_PCT`, `VAR_95`, `cooldown_minutes`) |
| 46 | `portfolio_notifications` | `portfolioNotifications` | Persisted triggered alert notifications (`severity`, `is_read`, `metrics_snapshot`) pushed via WS |
| 47 | `portfolio_targets` | `portfolioTargets` | Target allocation weight (%) & rebalancing thresholds per portfolio & asset |

### Group G — Quantitative Backtesting Engine (`9` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 48 | `benchmark_definitions` | `benchmarkDefinitions` | Custom/composite benchmark rules |
| 49 | `strategies` | `strategies` | Classic strategy definitions (`SMA_CROSS`, `RSI_REVERSION`, `MACD_TREND`, etc.) |
| 50 | `strategy_versions` | `strategyVersions` | Versioned JSON parameter & rule snapshots |
| 51 | `backtest_runs` | `backtestRuns` | Backtest job header (`universe`, `start_date`, `end_date`, `initial_capital`, `params_json`, `status`, `seed`) |
| 52 | `backtest_metrics` | `backtestMetrics` | 1:1 summary stats (`total_return_pct`, `cagr_pct`, `sharpe_ratio`, `sortino_ratio`, `calmar_ratio`, `max_drawdown_pct`, `win_rate_pct`, `profit_factor`, `expectancy`, `total_trades`, `benchmark_return_pct`, `alpha_pct`) |
| 53 | `backtest_equity_curves` | `backtestEquityCurves` | Daily equity, cash, invested value, drawdown % & benchmark value rows |
| 54 | `backtest_trades` | `backtestTrades` | Executed simulated trades (`side`, `trade_date`, `shares`, `price`, `fee_paid`, `tax_paid`, `realized_pnl`) |
| 55 | `backtest_positions` | `backtestPositions` | Final open positions at backtest end date |
| 56 | `backtest_logs` | `backtestLogs` | Engine execution log messages (`INFO`/`WARN`) |

### Group H — Data Operations, Sync Telemetry & Quality Audit (`7` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 57 | `data_providers` | `dataProviders` | Provider registry (`YAHOO_IDX`, `IDX_SEED`, etc.) |
| 58 | `provider_mappings` | `providerMappings` | External symbol mapping overrides |
| 59 | `data_sync_jobs` | `dataSyncJobs` | Sync job executions (`job_type`, `status`, `items_processed`, `started_at`, `finished_at`) |
| 60 | `data_sync_logs` | `dataSyncLogs` | Detailed sync log records per ticker/job |
| 61 | `data_quality_issues` | `dataQualityIssues` | Outlier spikes, missing bars, FX fallback alerts |
| 62 | `data_source_observations` | `dataSourceObservations` | Raw source validation telemetry snapshots |
| 63 | `audit_logs` | `auditLogs` | System/user security & mutation audit trail *(schema ready)* |

### Group I — Next-Gen Quant & Market Data Store (`9` tables)

| # | Table Name | Export Symbol | Purpose & Key Relationships |
|---|---|---|---|
| 64 | `market_data_sources` | `marketDataSources` | Multi-source normalized ingestion provider catalog |
| 65 | `market_instruments` | `marketInstruments` | Normalized instrument registry (`symbol`, `instrument_type`, `lot_size`) |
| 66 | `market_data_imports` | `marketDataImports` | CSV/external bar import batches (`rows_total`, `rows_accepted`, `rows_rejected`) |
| 67 | `market_bars` | `marketBars` | Normalized multi-timeframe OHLCV bars (`1d`, `1w`, `15m`, `trading_session`, `data_quality_status`) |
| 68 | `quant_strategies` | `quantStrategies` | Declarative rule-based strategy builder configs (`entry_rules`, `exit_rules`, `risk_rules`) |
| 69 | `strategy_parameters` | `strategyParameters` | Typed parameter bounds (`min_value`, `max_value`, `step_value`, `enum_values`) |
| 70 | `research_experiments` | `researchExperiments` | Reproducible experiment tracking (`hypothesis`, `seed`, `data_hash`, `metrics_snapshot`) |
| 71 | `risk_snapshots` | `riskSnapshots` | Stored VaR 95/99, CVaR, MaxDD, Sharpe, Beta, HHI & stress snapshots |
| 72 | `optimization_runs` | `optimizationRuns` | Grid/walk-forward strategy optimization job results (`best_params`, `best_score`) |

---

## 3. Analytical SQL Views & Row-Level Security (`drizzle/0002_views_and_rls.sql`)

- **Views**:
  - `v_portfolio_holdings`: Aggregates net units (`SUM` signed shares across `BUY`/`RIGHTS_ISSUE`/`TRANSFER_IN`/`BONUS_SHARES` minus `SELL`/`TRANSFER_OUT`) and cashflows by `(portfolio_id, user_id, asset_id, symbol)`.
  - `v_portfolio_summary`: Aggregates net external capital deposited vs withdrawn and transaction counts per portfolio.
- **Row-Level Security (RLS)**:
  - Enabled on `portfolios`, `investment_accounts`, `transactions`, `watchlists`, `research_notes`, and `alerts` with `USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)`.
- **Application-Layer Multi-Tenant Enforcement**: Because Drizzle executes queries through a shared `pg.Pool`, Express routes also explicitly enforce `WHERE user_id = req.dbUser.id` in `portfolio.ts` and `quant.ts` on every read/write/delete, guaranteeing isolation even when `mockDb` is active.
