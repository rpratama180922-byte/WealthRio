# WealthTerminal / WealthRio — Phase 1 Implementation Checklist & Evidence Audit

Dokumen ini mencatat status aktual (**TERPASANG & TERVERIFIKASI / PARSIAL / BELUM**) untuk seluruh ruang lingkup **Phase 1: Core Research Intelligence & Financial Analytics Foundation** (Sprint 0–8, Modules 01, 02, 03, 08, 09, Cross-Module Integration, dan Verification Gate).

---

## A. Fondasi Teknis, Kontrak Data & Keamanan (Sprint 0 & Sprint 1)

| Kode | Item Phase 1 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| P1-01 | Canonical Contracts (`FinancialDataPoint`, `MarketDataPoint`, `MacroDataPoint`) | **TERPASANG & TERVERIFIKASI** | `/src/lib/sharedContracts.ts` & `/src/lib/phase1Intelligence.ts` (`observation_date`, `publication_date`, `retrieved_at`, `source_id`, `data_status`) | — |
| P1-02 | Point-in-Time (PIT) Discipline pada Fundamental & Makro | **TERPASANG & TERVERIFIKASI** | `computeStatementDiagnostics` (`asOfDate` cutoff), `/api/v1/intelligence/research-context/:symbol?asOfDate=...`, `src/lib/phase1Intelligence.test.ts` | Memerlukan pengisian `publication_date` konsisten pada impor eksternal baru. |
| P1-03 | Data Validation & Reconciliation Service (`VALID`/`WARNING`/`INVALID`/`STALE`) | **TERPASANG & TERVERIFIKASI** | `DataValidationService` (`/src/services/marketData/validation.ts`), `computeStatementDiagnostics` (`A = L + E`, revenue non-negatif, freshness), `GET /api/market/data-ops` | — |
| P1-04 | Model Risk Registry & Formula Provenance | **TERPASANG & TERVERIFIKASI** | `MODEL_RISK_INVENTORY` (14 model) di `/src/lib/sharedContracts.ts`, `GET /api/v1/intelligence/contracts`, panel `/data-center` | — |
| P1-05 | Security Boundary & Strict Auth Enforcement | **TERPASANG (Opsional Strict)** | `REQUIRE_STRICT_AUTH` di `/src/middleware/auth.ts`, `validateRequest` & CORS di `server.ts` | Di lingkungan sandbox lokal, `X-Workspace-User` tetap aktif kecuali `REQUIRE_STRICT_AUTH=true`. |

---

## B. Module 01 — Investment Research Intelligence

| Kode | Item Phase 1 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M01-01 | Company Overview, Segmen Bisnis, Manajemen & Pemegang Saham | **TERPASANG & TERVERIFIKASI** | `StockDetailPage` (`/stocks/:symbol`), tabel `company_profiles` & `shareholders` di PostgreSQL | — |
| M01-02 | Business Model, Porter's Five Forces & Economic Moat 5-Dimensi | **TERPASANG & TERVERIFIKASI** | `evaluateCompanyMoatAndFiveForces` (`/src/lib/phase1Intelligence.ts`), UI `BusinessMoatAndDiagnosticsPanel` di `/research` tab `Bisnis, Moat & Diagnostik` | Skor Moat dihitung deterministik dari bukti historis; aspek kualitatif manajemen perlu riset tambahan. |
| M01-03 | Peer Comparison Matrix & Scatter | **TERPASANG & TERVERIFIKASI** | `ValuationPage` (`/valuation`) tabel peer & `FinancialScatterChart` (PER vs ROE) | — |
| M01-04 | Quality Checklist 13-Kriteria & Multi-Perspective 6 Lensa | **TERPASANG & TERVERIFIKASI** | `/src/components/research/ResearchCommandPanels.tsx` di `/research` | — |
| M01-05 | Laporan Analis 9-Bagian (A–I) & Financial Copilot | **TERPASANG & TERVERIFIKASI** | `/api/ai/narrative` & `/api/ai/chat` + UI `/research` | Bergantung pada ketersediaan kuota Gemini API; tersedia fallback deterministik saat kuota limit. |
| M01-06 | Thesis Lifecycle Tracker & Jurnal Keputusan | **TERPASANG & TERVERIFIKASI** | `/journal` (`JournalPage`), `/decision-hub` (`DecisionIntelligencePage`), tabel `investment_theses` | — |

---

## C. Module 02 — Advanced Financial Statement Intelligence

| Kode | Item Phase 1 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M02-01 | Laporan Keuangan Multi-Periode (IS, BS, CF) & Sinkronisasi Web | **TERPASANG & TERVERIFIKASI** | Tabel `financial_statements`, `financial_statement_items`, `POST /api/market/stocks/:symbol/financials/sync` | Data historis utama tahunan (4+ tahun); laporan kuartalan parsial bergantung pada ketersediaan Yahoo Fundamentals. |
| M02-02 | Common-Size Vertikal (`% Pendapatan / % Aset`) & Horizontal (`YoY %`) | **TERPASANG & TERVERIFIKASI** | `computeStatementDiagnostics` + tabel Common-Size di `/research` tab `Bisnis, Moat & Diagnostik` | — |
| M02-03 | Rekonsiliasi Neraca (`Total Aset = Liabilitas + Ekuitas`) | **TERPASANG & TERVERIFIKASI** | Aturan `DQ_BS_IDENTITY` di `computeStatementDiagnostics` & UI audit neraca | — |
| M02-04 | Solvabilitas, Likuiditas & Ohlson Distress Proxy (`Interest Coverage`, `Net Debt/EBITDA`, `Quick Ratio`, `Cash Ratio`) | **TERPASANG & TERVERIFIKASI** | `solvencyAndLiquidity` di `computeStatementDiagnostics` (dikecualikan otomatis untuk bank) | — |
| M02-05 | Piotroski F-Score, Altman Z-Score, Beneish M-Score, Sloan Accrual, 5-Factor DuPont & Working Capital CCC | **TERPASANG & TERVERIFIKASI** | `/src/lib/sharedContracts.ts` (`computeEarningsQualityAndWorkingCapital`), `/api/v1/intelligence/earnings-quality/:symbol`, UI `/research` tab `Kualitas Laba & Event Study` | — |

---

## D. Module 03 — Advanced Valuation Studio

| Kode | Item Phase 1 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M03-01 | Macro-Linked CAPM WACC Calculator (`Rf SBN 10Y`, `Beta`, `ERP`, `Kd`, `Tax`, `Bobot Utang`) | **TERPASANG & TERVERIFIKASI** | `computeCapmWacc` (`/src/lib/phase1Intelligence.ts`), UI `ThreeStatementForecastPanel` di `/valuation` dengan tombol satu-klik terapkan WACC & Ke | — |
| M03-02 | Integrated 5-Year Three-Statement Forecast (`IS · CF · BS`, `Assets == Liab + Equity` tepat Rp 0) | **TERPASANG & TERVERIFIKASI** | `buildIntegratedThreeStatementModel` + UI tabel 5 tahun proyeksi di `/valuation`, terverifikasi oleh unit test `discrepancy === 0` | Menggunakan penggerak operasional agregat (margin EBIT, D&A, CapEx, NWC % rev). |
| M03-03 | DCF Bull/Base/Bear, Matriks Sensitivitas 2D `WACC × TG`, & Waterfall Bridge | **TERPASANG & TERVERIFIKASI** | `ValuationPage` (`/valuation`) + `FinancialHeatmap` + `FinancialWaterfall` | — |
| M03-04 | Reverse DCF (`Implied 5Y Growth` vs Historis) | **TERPASANG & TERVERIFIKASI** | `calculateReverseDCF` (`/src/lib/quantExpansion.ts`) + panel `Ekspansi Model Valuasi Institusional` di `/valuation` | — |
| M03-05 | Gordon DDM, Two-Stage DDM, APV, Owner Earnings, Ohlson Residual Income, Graham Number & Football Field | **TERPASANG & TERVERIFIKASI** | `/valuation` + `EChartBox` Football Field | — |
| M03-06 | Keterhubungan Shock Skenario Makro → DCF WACC & Growth | **TERPASANG & TERVERIFIKASI** | Dropdown `Terapkan Shock Skenario Makro` di `/valuation` menarik skenario dari `/api/v1/intelligence/macro-regime` | — |

---

## E. Module 08 — Macro & Cross-Asset Intelligence

| Kode | Item Phase 1 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M08-01 | Global Equity Indices, USD/IDR & Commodities Feed + Korelasi Empiris vs IHSG | **TERPASANG & TERVERIFIKASI** | `GlobalMacroPulsePanel` (`/markets`), `/api/market/global-macro`, `/api/market/global-correlations` | Feed Yahoo Finance bersifat delayed ~15 menit. |
| M08-02 | Yield Curve SBN vs US Treasury (Nelson-Siegel Fit) & Taylor Rule Calculator | **TERPASANG & TERVERIFIKASI** | `GlobalMacroPulsePanel` tab `Yield Curve & Taylor`, `/src/lib/fixedIncomeAndDerivatives.ts` | Angka kurva SBN/UST menggunakan benchmark referensi interaktif (dapat diedit). |
| M08-03 | Rule-Based Economic Regime Classifier + Makro Provenance | **TERPASANG & TERVERIFIKASI** | `evaluateMacroRegimeAndScenarios`, `GET /api/v1/intelligence/macro-regime`, UI `/markets` tab `Regime & Transmisi` | — |
| M08-04 | Macro-to-Market 11 IDX-IC Sector Transmission Matrix & 5 Skenario Shock Makro | **TERPASANG & TERVERIFIKASI** | `sectorTransmissionMatrix` & `scenarios` di `GlobalMacroPulsePanel` tab `Regime & Transmisi` | — |
| M08-05 | Kalender Ekonomi Indonesia Terintegrasi Dampak Sektor | **TERPASANG & TERVERIFIKASI** | `/src/components/dashboard/EconomicCalendar.tsx`, `/api/market/economic-calendar` | — |

---

## F. Module 09 — Event-Driven Research

| Kode | Item Phase 1 | Status | Bukti Implementasi Aktual | Keterbatasan / Catatan |
|---|---|---|---|---|
| M09-01 | Jadwal Dividen Tunai (Cum/Ex/Payment Date), Net Yield (PPh Final 10%) & Yield on Cost | **TERPASANG & TERVERIFIKASI** | `DividendsPage` (`/dividends`), `/api/market/dividends` | — |
| M09-02 | Aksi Korporasi Non-Dividen (Stock Split, Rights Issue, Bonus) | **TERPASANG & TERVERIFIKASI** | `DividendsPage` (`/dividends`), tabel `corporate_actions` | — |
| M09-03 | Unified Event Intelligence Center (`CORPORATE`, `MACRO_REGULATORY`, `MARKET_ANOMALY`) + Portfolio Impact | **TERPASANG & TERVERIFIKASI** | `classifyUnifiedEvents`, `GET /api/v1/intelligence/events-center`, UI filter kategori & severitas di `/dividends` | Anomali harga/volume menggunakan ambang volatilitas harian >= 3% dari data harga penutupan terbaru. |
| M09-04 | OLS Market Model Event Study (Abnormal Return `AR`, Cumulative `CAR`, & `t-stat`) | **TERPASANG & TERVERIFIKASI** | `computeEventStudyCAR` (`/src/lib/sharedContracts.ts`), `POST /api/v1/intelligence/event-study`, deep-link langsung dari `/dividends` ke `/research?tab=forensics&symbol=...&eventDate=...` | — |

---

## G. Ringkasan Kesiapan Lintas-Modul & Phase Berikutnya

- **Cross-Module Integration Phase 1**: Selesai melalui `GET /api/v1/intelligence/research-context/:symbol`, integrasi skenario Makro → Lab Valuasi, dan integrasi Unified Event Center → Event Study OLS CAR.
- **Lingkup Phase 2 & 3 (Di luar batasan Phase 1, sudah tersedia fondasinya di codebase)**: Engine Backtest Python PIT (`/quant-lab`), Black-Litterman & Euler VaR/CVaR (`/portfolio`, `/risk`), 12-Role IC Decision Hub (`/decision-hub`), Knowledge Graph (`/data-center`), Smart Money Flow (`/smart-money`).
