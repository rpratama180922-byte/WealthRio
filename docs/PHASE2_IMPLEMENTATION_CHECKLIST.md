# WealthTerminal / WealthRio — Phase 2 Implementation Checklist & Evidence Audit

Dokumen ini mencatat status aktual (**TERPASANG & TERVERIFIKASI / PARSIAL / BELUM**) untuk seluruh ruang lingkup **Phase 2: Quantitative Intelligence, Strategy Research, Portfolio Management & Risk Analytics** (Waves 0–6, Modules 04, 05, 06, 07, Security & Governance, Cross-Module Integration, serta Verification Gate).

---

## A. Wave 0 & Wave 1 — Quantitative Research Intelligence (Module 04)

| Kode | Item Phase 2 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M04-01 | Market Data Research Engine, Data Snapshot Hashing & IDX Market Rules | **TERPASANG & TERVERIFIKASI** | `IDX_MARKET_RULES`, `resolveIdxFraksiHarga`, `roundToIdxTick` (`/src/lib/phase2Quantitative.ts`), `GET /api/v1/phase2/idx-rules`, SHA-256 `dataHash` & snapshot hash di `/api/v1/experiments` & `/api/v1/quant/backtests` | Data historis harga bersumber dari Yahoo Finance / database lokal BEI; tick/lump sum menyesuaikan 5 tier fraksi harga BEI 2024+. |
| M04-02 | Indicator Engine (Technical Indicators & Python Service) | **TERPASANG & TERVERIFIKASI** | `/python/engine_v2.py` (`RSI`, `EMA`, `SMA`, `MACD`, `Bollinger`, `ATR`, `ADX`, `OBV`, `Z-Score`, `Rolling Beta/Sharpe`), `GET /api/v1/indicators/catalog` & `/indicators/:symbol` | — |
| M04-03 | Cross-Sectional Fundamental & Price Factor Engine (PIT Guard) | **TERPASANG & TERVERIFIKASI** | `computeCrossSectionalFactorResearch` (6 faktor: `VALUE`, `QUALITY`, `MOMENTUM`, `LOW_VOLATILITY`, `DIVIDEND_YIELD`, `MULTI_FACTOR_COMPOSITE`), Rank IC (Spearman), ICIR, Hit Rate, Quintiles Q1–Q5, Monotonicity, Turnover, PIT `publicationDate` guard, `/api/v1/phase2/factor-research`, halaman `/quant-lab/factor-research` | Menggunakan rasio fundamental tahunan/kuartalan PIT yang tersedia di PostgreSQL (`financial_ratios`). |
| M04-04 | Quantitative Signal Monitor (Rule-Based + Trigger/Invalidation/Expiration) | **TERPASANG & TERVERIFIKASI** | `generateQuantSignalMonitor` (`/src/lib/phase2Quantitative.ts`), `GET /api/v1/phase2/signals`, tab Signal Monitor di `/quant-lab/factor-research` (`LONG`/`WATCH`/`REDUCE`/`FLAT`, `strength 0–100` bukan klaim probabilitas, trigger, invalidation, expiration) | Tidak mengeksekusi order live ke broker sekuritas (signal research & watchlist only). |
| M04-05 | Strategy DSL & Visual Strategy Builder (anti-lookahead validator) | **TERPASANG & TERVERIFIKASI** | `/src/pages/quant/StrategyBuilderPage.tsx`, `/src/lib/strategyTemplates.ts`, `POST /api/v1/strategies/validate` (penolakan field masa depan/lookahead), `POST /api/v1/strategies/from-hypothesis` | — |
| M04-06 | Persistent Research Experiments Registry & Experiment Comparison | **TERPASANG & TERVERIFIKASI** | Tabel PostgreSQL `research_experiments` (`/src/db/schema.ts`), endpoint `GET/POST/PATCH/DELETE /api/v1/experiments` + `POST /api/v1/experiments/:id/duplicate` (`/src/server/routes/phase2.ts`), UI CRUD & Duplikasi di `/quant-lab/experiments`, serta `POST /api/v1/experiments/compare` | — |
| M04-07 | Event-Driven / Regime & Quantitative Research Notes | **TERPASANG & TERVERIFIKASI** | `/quant-lab/regime`, `/api/v1/market-regime`, serta AI Quantitative Copilot terikat calculation output (`/api/ai/copilot`) | AI Copilot memerlukan kuota Gemini API aktif atau jatuh ke penjelasan deterministik. |

---

## B. Wave 2 & Wave 3 — Strategy Backtesting & Robustness Engine (Module 05)

| Kode | Item Phase 2 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M05-01 | Historical OHLCV Data Pipeline, Corporate Actions & PIT Guard | **TERPASANG & TERVERIFIKASI** | `/python/engine_v2.py` (anti lookahead `NEXT_BAR_OPEN`, suspensi & zero-volume guard), `/src/server/routes/quantV1.ts`, integrasi `/api/v1/intelligence/research-context/:symbol?asOfDate=...` | Data saham *delisted* historis penuh BEI masih **Parsial** (mengandalkan aset terdaftar di database; keterbatasan ini diungkapkan eksplisit pada UI & laporan). |
| M05-02 | Execution Simulator (Market, Limit, Stop, Stop-Limit, Lot BEI, Fraksi Harga, Biaya & Pajak) | **TERPASANG & TERVERIFIKASI** | Dukungan `MARKET`, `LIMIT`, `STOP`, dan `STOP_LIMIT` di `/python/engine_v2.py`, schema validasi di `/src/server/routes/quantV1.ts`, dropdown `orderType` di `/quant-lab/backtesting` & `QuantLabContext.tsx`, serta rounding lot 100 & fraksi harga BEI + fee beli/jual & PPh final 0,1% | Tidak menggunakan *Level-2 tick-by-tick order book*; simulasi intrabar menggunakan aturan konservatif OHLC harian. |
| M05-03 | Trade Execution Ledger & Accounting Reconciliation (Discrepancy = Rp 0) | **TERPASANG & TERVERIFIKASI** | Tabel `backtest_trades`, `backtest_positions`, `backtest_equity_curves`, pemeriksaan rekonsiliasi otomatis `Cash + MarketValue = InitialCapital + NetDividends + Realized + Unrealized - Fees` | — |
| M05-04 | Backtesting Performance, Drawdown & Benchmark Analytics | **TERPASANG & TERVERIFIKASI** | Total Return, CAGR, Sharpe, Sortino, Calmar, Sterling, Information Ratio, Profit Factor, Expectancy + 95% CI, Top-N Concentration, Ulcer Index, Tail Ratio, VaR/CVaR, Skewness, Kurtosis di `/quant-lab/backtesting` & `/quant-lab/diagnostics` | — |
| M05-05 | Robustness Testing (Walk-Forward OOS, Parameter Sensitivity, Monte Carlo Reshuffle/Block Bootstrap, Stress Test) | **TERPASANG & TERVERIFIKASI** | `/quant-lab/walk-forward`, `/quant-lab/monte-carlo`, `/quant-lab/optimization`, `/quant-lab/experiments` | White's Reality Check & Hansen SPA Test tidak diklaim karena digantikan secara valid oleh PSR, DSR & PBO CSCV. |
| M05-06 | Statistical Overfitting Audit Engine (PSR, DSR, PBO & Sample Adequacy) | **TERPASANG & TERVERIFIKASI** | `computeBacktestOverfittingMetrics` (`/src/lib/phase2Quantitative.ts`), `POST /api/v1/phase2/overfitting-audit`, panel Audit Anti-Overfitting live di `OptimizationPage` & `WalkForwardPage` | PBO membutuhkan minimal 2 kandidat/fold; bila observasi < 60 bar, sistem otomatis melabeli `INSUFFICIENT_SAMPLE` dan menolak kelulusan. |
| M05-07 | Standardized 20-Section Quantitative Research Report (UI Modal, XLSX, PDF) | **TERPASANG & TERVERIFIKASI** | `build20SectionResearchReport` (`/src/lib/quantResearchReport.ts`), `QuantResearchReportModal.tsx` (Bagian 19: PSR/DSR/PBO Anti-Overfitting; Bagian 20: Reproducibility Manifest & Aturan BEI), ekspor Excel (`3_Laporan_20_Bagian`) & PDF | — |

---

## C. Wave 4 — Portfolio Management & Optimization (Module 06)

| Kode | Item Phase 2 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M06-01 | Multi-Portfolio Workspace & Reconciled Transaction Ledger | **TERPASANG & TERVERIFIKASI** | `/portfolio` & `/portfolio/:id`, `reconcilePortfolioLedger` (`AVG_COST` & `FIFO`), transaksi Buy/Sell/Dividend/Deposit/Withdrawal/Split/Rights/Bonus | Pencatatan dan simulasi internal (bukan eksekusi real-time order routing broker). |
| M06-02 | TWR vs MWR/IRR, Brinson Attribution & Allocation Analytics | **TERPASANG & TERVERIFIKASI** | `PortfolioDetailPage` (`/portfolio/:id`), pemisahan eksplisit TWR & XIRR/MWR, Brinson Allocation/Selection/Interaction, alokasi aset/sektor/saham/risiko | Portofolio non-ekuitas internasional/multi-mata uang masih fokus dominan aset IDR/BEI. |
| M06-03 | Institutional Portfolio Optimization Engine (10 MV/Risk Allocators + Black-Litterman = 11 Strategi) | **TERPASANG & TERVERIFIKASI** | `computePortfolioOptimization` (`/src/lib/quantExpansion.ts`) mendukung `CURRENT`, `MIN_VARIANCE`, `MAX_SHARPE`, `CAPPED_MAX_SHARPE`, `ERC_RISK_PARITY`, `RISK_PARITY`, `MAX_DIVERSIFICATION`, `MIN_CORRELATION`, `TARGET_VOLATILITY`, `EQUAL_WEIGHT` + Black-Litterman; metrik `diversificationRatio` & `effectiveBets` tampil di `PortfolioOptimizerPanel.tsx` (`/risk`) | Estimasi kovarians sampel dapat sensitif bila riwayat harga < 60 hari bursa. |
| M06-04 | Portfolio Rebalancing Simulator (Threshold Band & Calendar Monthly/Quarterly Cadence) | **TERPASANG & TERVERIFIKASI** | Selector mode rebalance (`THRESHOLD_BAND`, `CALENDAR_MONTHLY`, `CALENDAR_QUARTERLY`) dengan estimasi fee, pajak, drift, dan proposal beli/jual simulatif di `PortfolioDetailPage` (`/portfolio/:id`) | Fase 2 sengaja membatasi pada proposal & simulasi rebalancing sesuai §6.7 (tanpa auto-order live). |
| M06-05 | Multi-Strategy Portfolio Aggregator (No Double-Counting Capital) | **TERPASANG & TERVERIFIKASI** | `aggregateMultiStrategyPortfolios` (`/src/lib/phase2Quantitative.ts`), `POST /api/v1/phase2/portfolio/multi-strategy`, UI panel di `/quant-lab/portfolio` (gabungan bobot normalisasi 100%, kurva ekuitas gabungan, korelasi antar strategi, & diversification benefit) | Memerlukan minimal 2 riwayat `backtest_runs` tersimpan di PostgreSQL milik workspace pengguna. |
| M06-06 | Cross-Module Link to Phase 1 Investment Research Context | **TERPASANG & TERVERIFIKASI** | Panel Inspeksi Riset Fundamental & Makro Fase 1 di `PortfolioDetailPage` (`/portfolio/:id`) terhubung ke `/api/v1/intelligence/research-context/:symbol`, `/research`, dan `/valuation` | — |

---

## D. Wave 5 & Wave 6 — Portfolio Risk Intelligence & Hardening (Module 07)

| Kode | Item Phase 2 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M07-01 | Multi-Method VaR/CVaR (Historical, Parametric, Monte Carlo), Euler Decomposition & Drawdown | **TERPASANG & TERVERIFIKASI** | `/risk` (`RiskPage.tsx`), Plotly VaR tail distribution, kurva drawdown & time-under-water, 30D/90D rolling volatility, Euler Marginal & Component VaR | — |
| M07-02 | Concentration, Liquidity Tiers & Days-to-Exit Engine | **TERPASANG & TERVERIFIKASI** | HHI Concentration, Top-1/Top-3 weights, Days-to-Liquidate berbasis ADV partisipasi maks 20% di `RiskPage.tsx` & `InstitutionalDepthPanels.tsx` | — |
| M07-03 | Factor Risk Model (CAPM, FF3, Carhart-4, FF5 Empirical OLS Regression) | **TERPASANG & TERVERIFIKASI** | Multi-factor empirical regression table (Beta loading, t-stat, p-value, R², residual vol) di `RiskPage.tsx` | Faktor SMB/HML/UMD dibangun secara internal dari cross-section emiten BEI di database (bukan data komersial luar). |
| M07-04 | Multi-Shock Correlated Stress Testing & Macro-Regime Synchronization | **TERPASANG & TERVERIFIKASI** | `computeCorrelatedStressAndMacroTransmission` (`/src/lib/phase2Quantitative.ts`), `POST /api/v1/phase2/risk/correlated-stress`, simulator interaktif tersinkron dengan `/api/v1/intelligence/macro-regime` (`ihsgShockPct`, `usdIdrShockPct`, `biRateShiftBps`, `advHaircutPct`, `crisisCorrelationMultiplier`) di `RiskPage.tsx` | — |
| M07-05 | Configurable 6-Rule Risk Limits & Alert Severity Engine (`OK`/`WATCH`/`WARNING`/`CRITICAL`) | **TERPASANG & TERVERIFIKASI** | `evaluatePortfolioRiskLimits` (`/src/lib/phase2Quantitative.ts`), `POST /api/v1/phase2/risk/limits-evaluation`, panel evaluasi limit risiko interaktif di `RiskPage.tsx` (Volatilitas, Single Stock, Sektor, Max DD, VaR 95%, Likuiditas DTL) | — |
| M07-06 | Persistent Risk Snapshots History (PostgreSQL) & 12-Part Structured Risk Report + CSV | **TERPASANG & TERVERIFIKASI** | Tabel `risk_snapshots`, `GET/POST /api/v1/phase2/risk/snapshots`, `build12PartRiskIntelligenceReport`, UI simpan snapshot, tabel riwayat & ekspor CSV 12-bagian di `RiskPage.tsx` | — |

---

## E. Security, Governance, Tests & Verification Gate

| Kode | Item Phase 2 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| SEC-01 | Authenticated Routes & Cross-User Workspace Isolation (`req.dbUser!.id`) | **TERPASANG & TERVERIFIKASI** | Seluruh route sensitif Phase 2 (`/api/v1/experiments*`, `/api/v1/phase2/portfolio/multi-strategy`, `/api/v1/phase2/risk/*`) memakai `requireAuth` + filter `eq(..., req.dbUser!.id)`; penggunaan `apiFetch` di frontend diperbaiki sehingga 0 error `401`; negative test membuktikan unauthenticated -> `401` dan cross-user UUID -> `404` | Di mode development lokal tanpa Firebase auth, `REQUIRE_STRICT_AUTH` default `false` (dapat diaktifkan ke `true` pada env produksi). |
| QA-01 | Unit Tests (TypeScript & Python), Build & Lint Gate | **TERPASANG & TERVERIFIKASI** | `npx tsx --test src/lib/*.test.ts` -> **137/137 lulus**; `npx tsx --test src/server/quantV1.test.ts` -> **6/6 lulus**; `python3 -m unittest` -> **22/22 lulus**; `npm run lint` (`tsc --noEmit`) & `compile_applet` -> **0 error** | — |
| QA-02 | Live API Smoke & Headless Browser + `axe-core` WCAG Audit | **TERPASANG & TERVERIFIKASI** | `13/13` live endpoint checks PASS; Playwright + `axe-core` across `7` route Phase 2 × `3` viewport (Desktop Dark, Desktop Light, Mobile Dark `390×844`): **0 horizontal overflow, 0 critical/serious axe violations, 0 console/page errors, 0 HTTP ≥ 400** | — |
