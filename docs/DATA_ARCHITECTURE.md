# Data Architecture & Ingestion Pipeline

This document specifies how WealthRio / WealthTerminal acquires, normalizes, validates, stores, and serves Indonesian equity (IDX), macroeconomic, and portfolio data.

---

## 1. Data Source Hierarchy & Provenance Tags

The platform explicitly distinguishes live external feeds from reference benchmarks and stochastic/model-derived outputs:

| Source Tag in Codebase | Origin | Scope | Freshness / TTL |
|---|---|---|---|
| `YAHOO_FINANCE_IDX` | Yahoo Finance v8 Chart & Fundamentals Timeseries v1 + QuoteSummary v10 | IDX stock OHLCV (`.JK`), indices (`^JKSE`, `LQ45`, `IDX30`), `USDIDR=X` FX, annual financial statements & shareholding breakdown | Auto-synced when latest DB bar `> 4` hours old; manual trigger via `POST /api/market/sync` or `POST /api/market/stocks/:symbol/financials/sync` |
| `YAHOO_FINANCE_GLOBAL` | Yahoo Finance v8 delayed quote stream | Global macro indicators (`^GSPC`, `^TNX`, `BZ=F`, `GC=F`, `MTF=F`, `DX-Y.NYB`, `USDIDR=X`) | Live on-demand fetch in `GET /api/market/global-macro` |
| `IDX_REFERENCE_BASELINE` | Curated baseline catalog (`src/services/marketData/seedCatalog.ts`) | Seeded 50+ IDX tickers, 11 IDX-IC sectors, baseline multi-year financial ratios & fallback OHLCV | Bootstrapped by `ensureMarketMasterSeeded()` if Yahoo offline or cold boot |
| `REFERENCE_BENCHMARK` | Curated reference parameters | SBN & UST yield curve tenors, BI Rate benchmark, Taylor Rule policy inputs, Economic Calendar (`dayOffset` relative to `latestDate`) | User-editable in UI; Calendar enriched with live DB sector returns |
| `GOOGLE_SEARCH_GROUNDING` / `NEWS_RSS` | Google News RSS + Gemini `googleSearch` tool | Indonesian market & holding-specific news synthesis | 30m cache (Daily Brief), 15m cache (Market Intelligence Summary) |
| `MODEL_BASED` / `SIMULATED` | Client & Python numerical engines | DCF, Options BSM/CRR, Nelson-Siegel, Stochastic SDE paths, Monte Carlo horizons, Stress tests | Deterministic or seeded PRNG (`createSeededRng`) |

---

## 2. Bootstrapping & Live Synchronization Workflow (`syncService.ts`)

1. **Cold Boot Seeding (`ensureMarketMasterSeeded`)**:
   - Guarded by an in-memory promise lock to prevent duplicate parallel seeding.
   - Ensures `IDX` exchange (`lot_size = 100`, `currency = IDR`, `timezone = Asia/Jakarta`), `11` IDX-IC sectors, industries, assets (`BBCA`, `BBRI`, `BMRI`, `TLKM`, `ASII`, `ADRO`, etc.), `market_indices`, baseline `market_prices`, `index_prices`, `financial_periods`, `financial_statements`, `financial_ratios`, `dividends`, and `data_providers` (`YAHOO_IDX`, `IDX_SEED`) exist.
2. **Staleness Detection (`ensureLivePricesFresh`)**:
   - Inspects max `fetchedAt` and latest `priceDate` in `market_prices`.
   - When stale (`> 4` hours or missing latest Jakarta trading day), `DataSynchronizationService.syncAllMarketData()` runs incrementally, logging a row in `data_sync_jobs` (`RUNNING` -> `COMPLETED`/`PARTIAL`/`FAILED`) and step-by-step entries in `data_sync_logs`.
3. **Live Annual Financial Statement Sync (`ensureAssetFinancialsLive`)**:
   - Calls `YahooFinanceIDXProvider.fetchAnnualFinancials(yahooSymbol)` hitting `/ws/fundamentals-timeseries/v1/finance/timeseries/{symbol}` across **Income Statement** (`TotalRevenue`, `GrossProfit`, `OperatingIncome`, `NetIncome`, `EBIT`, `EBITDA`, `BasicEPS`, `DilutedEPS`), **Balance Sheet** (`TotalAssets`, `TotalLiabilitiesNetMinorityInterest`, `StockholdersEquity`, `CurrentAssets`, `CurrentLiabilities`, `TotalDebt`, `CashAndCashEquivalents`, `OrdinarySharesNumber`), and **Cash Flow** (`OperatingCashFlow`, `CapitalExpenditure`, `FreeCashFlow`, `CashDividendsPaid`).
   - **Currency Normalization**: Reads reporting currency metadata; if reported in `USD` (common among IDX coal/commodity/energy issuers such as `ADRO`, `ITMG`, `MDKA`, `PGAS`), multiplies monetary values by the matching fiscal-year `USDIDR=X` rate before persisting in `IDR`.
   - Automatically derives ratios (`PER`, `PBV`, `ROE`, `ROA`, `ROIC`, `DER`, `GPM`, `OPM`, `NPM`, `Current Ratio`, `Dividend Yield`, `Revenue Growth`, `Net Income Growth`, `EPS Growth`, `FCF`) into `financial_ratios`.

---

## 3. Timezone & Market Microstructure Normalization (`providers.ts` & `validation.ts`)

- **Jakarta Date Conversion**: Yahoo UNIX timestamps (`timestamp * 1000`) are formatted using `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })` to emit unambiguous `YYYY-MM-DD` dates matching IDX regular session closes.
- **Data Cleaning & Outlier Filtering (`DataValidationService`)**:
  - Filters null/NaN/zero/negative OHLC prices and non-trading weekend rows.
  - Ensures OHLC consistency (`high >= max(open, close)`, `low <= min(open, close)`).
  - Detects extreme single-day moves (`|close_t / close_{t-1} - 1| > 35%` without corporate split/bonus context) and writes warning records to `data_quality_issues` (`severity: WARNING/CRITICAL`, `issueType: PRICE_SPIKE` / `MISSING_BAR` / `STALE_FEED`) rather than silently corrupting analytics.
  - `checkStaleness(latestDate)` flags stale market data when age exceeds business-day thresholds (`> 3` calendar days across weekends).

---

## 4. Economic Calendar & Macro Pulse Hybrid Pattern

- **`economicCalendar.ts`**: Generates Indonesian macro events (`BI-Rate RDG`, `Inflasi BPS`, `Neraca Perdagangan`, `PDB Kuartalan`, `Rebalancing LQ45/IDX30`) via deterministic `dayOffset` relative to the DB `latestDate` (anchored cleanly so calendar dates stay relevant without hardcoded stale years), then queries `sectors` + `market_prices` in `GET /api/market/economic-calendar` to attach live actual sector return percentages alongside impacted sectors.
- **Global Macro Pulse (`/api/market/global-macro` & `/global-correlations`)**: Combines live Yahoo Finance quotes for global macro benchmarks (`^GSPC`, `^TNX`, `GC=F`, `BZ=F`, `MTF=F`, `DX-Y.NYB`, `USDIDR=X`) with empirical 6-month daily Pearson correlations computed against real historical `^JKSE` index bars.

---

## 5. Resilient Database Failover (`src/db/mockDb.ts`)

- When PostgreSQL cannot be reached (for example offline/local preview without Cloud SQL env vars), `src/db/index.ts` routes Drizzle operations through `mockDb.ts`, persisting JSON state in `.data/wealthterminal-mockdb.json`.
- On startup, `ensureMarketMasterSeeded()` populates the `mockDb` store identically so every page—Screener, Charts, Ledger, Quant Lab, Backtester, Alerts—remains functional while maintaining identical TypeScript shapes.
