# PRODUCT.md — WealthTerminal (WealthRio)

> Dokumen konteks produk ini disusun langsung dari inspeksi terverifikasi atas repositori `WealthTerminal` (`metadata.json`, `package.json`, `server.ts`, `src/App.tsx`, `src/db/schema.ts`, `src/components/layout/TerminalShell.tsx`, dan modul backend Python/Express).

---

## 1. Gambaran Umum Produk
**WealthTerminal** (juga disebut **WealthRio** pada modul audit) adalah **Platform Intelijen Investasi Pribadi untuk Pasar Modal Indonesia (BEI / IDX)** yang menggabungkan analitik portofolio multi-akun, riset fundamental & teknikal, simulasi multi-industri, backtesting kuantitatif berbasis Python, riset aliran dana institusional (*Smart Money Lab*), mesin prediksi *Physics Surge*, kalkulator derivatif/obligasi, modul pembelajaran terstruktur, serta **Universal Web System Audit Engine (UWSAE)** dalam satu terminal web dual-theme (*Light* dan *Dark*).

### Visi Inti & Nilai Diferensiasi
- **Fokus Pasar Modal Indonesia (IDX / BEI):** Satuan lot 100 saham, pajak final dividen Indonesia (default `10%`), biaya sekuritas beli/jual terpisah (`0.15%` beli / `0.25%` jual), indeks `^JKSE` (IHSG) & `^JKLQ45`, serta klasifikasi 11 sektor **IDX-IC**.
- **Single Source of Truth Berbasis Fakta:** Perhitungan kuantitatif dieksekusi oleh mesin deterministik TypeScript & Python (`python/`), dipadukan dengan narasi AI *server-side* Gemini (`@google/genai`) yang dikunci ketat pada data database.
- **Keterbukaan Sistem & Audit Mandiri:** Dilengkapi modul **Arsitektur & Workflow** (`/architecture-workflows`) serta **System Audit Engine (UWSAE)** (`/system-audit`) yang mengeksekusi pemeriksaan nyata atas kualitas kode, API, keamanan, performa, aksesibilitas, dan kesiapan deploy.

---

## 2. Tujuan Bisnis & Sasaran Operasional
1. **Akurasi Pencatatan & Konsolidasi Kekayaan:** Mengelola portofolio ritel/semi-institusional dengan metode *Average Cost* maupun *FIFO*, pencatatan transaksi (`BUY`, `SELL`, `DEPOSIT`, `WITHDRAWAL`, `DIVIDEND`, `STOCK_SPLIT`, `RIGHTS_ISSUE`), dan saldo kas RDN.
2. **Keputusan Berbasis Data & Disiplin Risiko:** Menyediakan valuasi intrinsik (DCF & DDM dengan *Margin of Safety*), *factor scoring* (Piotroski F-Score, Altman Z-Score, Magic Formula), metrik risiko (VaR 95/99%, CVaR, HHI, Beta, Max Drawdown), dan sistem peringatan portofolio (*real-time alert rules*).
3. **Validasi Strategi Sebelum Eksekusi:** Memungkinkan investor menguji strategi melalui Python Backtester (`next-bar open`, *slippage*, biaya transaksi), *Walk-Forward Analysis*, *Grid/Random Optimization*, dan simulasi *Monte Carlo* sebelum menerapkannya pada modal riil.
4. **Edukasi & Transparansi Metodologi:** Menggabungkan *Lab Akademik*, *Modul Pembelajaran* interaktif dengan kuis, serta dokumentasi arsitektur visual sehingga pengguna memahami rumus dan asumsi di balik setiap angka.

---

## 3. Target Pengguna & Persona Utama

| Persona | Profil & Konteks | Kebutuhan Utama di WealthTerminal | Rute Utama |
|---|---|---|---|
| **1. Investor Aktif / Wealth Builder Indonesia** | Investor individu yang memiliki 1–3 RDN/sekuritas (Stockbit, Mirae Asset, Mandiri Sekuritas, IPOT) dengan horizon 1–5 tahun. | Memantau nilai portofolio vs IHSG, arus kas dividen neto, alokasi sektor, serta alert harga/P&L. | `/dashboard`, `/portfolio`, `/holdings`, `/transactions`, `/dividends`, `/watchlists` |
| **2. Analis Fundamental & Value Investor** | Pengambil keputusan jangka menengah-panjang yang menyaring emiten murah berkualitas di BEI. | *Screener* multi-kondisi (PER, PBV, ROE, Piotroski, Altman), model DCF bear/base/bull, analisis peer, dan tesis investasi. | `/screener`, `/valuation`, `/research`, `/sectors`, `/stocks/:symbol`, `/journal` |
| **3. Peneliti Kuantitatif & Trader Sistematis** | Pengguna yang merancang strategi berbasis aturan DSL, indikator teknikal, aliran broker, dan probabilitas statistik. | Backtest Python, optimasi parameter, *Walk-Forward*, *Monte Carlo*, *Smart Money Lab*, dan *Physics Surge Engine*. | `/quant-lab/*`, `/backtest`, `/smart-money-lab`, `/technical`, `/risk`, `/derivatives-bonds` |
| **4. Engineer / Maintainer Sistem** | Pengelola aplikasi dan arsitektur yang memastikan integritas data, keamanan, dan kesiapan rilis. | Memantau status sinkronisasi data, kesehatan database & Python engine, diagram arsitektur, dan skor audit UWSAE. | `/data-center`, `/architecture-workflows`, `/system-audit`, `/settings` |

---

## 4. Perjalanan Pengguna Utama (Core User Journeys)
1. **Onboarding & Sinkronisasi Pasar Harian:** Membuka `/dashboard` -> memilih atau membuat akun ruang kerja (*workspace user*) di *top bar* -> memeriksa kesegaran data pasar (`IHSG`, *Market Strip*, *Engine Status Indicator*) -> menjalankan sinkronisasi data bila perlu -> meninjau *Executive Summary* & *Daily Intelligence Brief*.
2. **Pencatatan Transaksi & Pemantauan Portofolio:** Menambah transaksi beli/jual atau dividen via modal transaksi atau `/transactions` -> memeriksa pembaruan posisi di `/holdings` & `/portfolio` -> menetapkan target bobot serta aturan alert di `/portfolio` atau `/watchlists`.
3. **Riset Emiten End-to-End:** Memfilter kandidat di `/screener` -> membuka `/stocks/:symbol` untuk melihat grafik harga & fundamental -> menguji asumsi DCF di `/valuation` -> mendokumentasikan tesis di `/journal` atau menghasilkan ringkasan AI berbasis data di `/research`.
4. **Riset Kuantitatif & Pengujian Strategi:** Menyusun aturan strategi DSL di `/quant-lab/strategy-builder` atau memilih template di `/quant-lab/strategy-library` -> menjalankan backtest Python di `/quant-lab/backtesting` atau `/backtest` -> memvalidasi ketahanan di `/quant-lab/walk-forward` dan `/quant-lab/monte-carlo` -> membandingkan eksperimen di `/quant-lab/experiments`.
5. **Audit Sistem & Penjaminan Mutu:** Membuka `/system-audit` -> memilih 10 modul audit atau *Full Audit* -> memantau progres & terminal log -> menginspeksi *Findings Center* (Risk = Likelihood × Impact) -> mengekspor laporan 18 bagian (HTML/JSON/CSV).

---

## 5. Peta Fitur & Rute Terverifikasi (`src/App.tsx` & `TerminalShell.tsx`)

### A. Ringkasan & Portofolio
- `/dashboard` — Dasbor eksekutif modular dengan *customizable widget layout*, *Equity vs IHSG*, *Factor Matrix*, *Quant Desk*, *Economic Calendar*, dan *Daily Intelligence Brief*.
- `/portfolio` & `/portfolio/:id` — Manajemen portofolio, target alokasi, dan *Portfolio Alerts Panel*.
- `/portfolio-simulation` — Simulasi portofolio multi-industri BEI beserta jadwal dividen proforma.
- `/holdings` — Rincian posisi aktif, harga rata-rata, bobot, dan P/L belum terealisasi.
- `/transactions` — Buku besar transaksi dan arus kas RDN.

### B. Pasar & Emiten BEI
- `/markets` — Ringkasan pasar BEI, indeks utama, *top movers*, dan *sector heatmap*.
- `/stocks` & `/stocks/:symbol` — Direktori emiten dan terminal detail saham individual.
- `/screener` — Penyaring emiten dengan logika AND/OR, ekspresi kustom deterministik, dan skor kualitas.
- `/dividends` & `/sectors` — Kalender dividen, aksi korporasi (stock split, rights issue), dan rotasi 11 sektor IDX-IC.

### C. Riset & Kuantitatif + Quantitative Lab
- `/smart-money-lab` & `/smart-money-lab/:symbol` — Analisis *broker flow*, *order flow imbalance*, *catalyst news scoring*, dan laporan 5-level.
- `/research`, `/valuation`, `/technical`, `/risk`, `/backtest`, `/quant-lab`, `/derivatives-bonds`, `/academy`, `/learning`.
- `/quant-lab/*` (15 sub-modul): `physics-surge`, `backtesting`, `strategy-builder`, `strategy-library`, `experiments`, `market-regime`, `market-data`, `indicators`, `optimization`, `walk-forward`, `monte-carlo`, `portfolio`, `trade-journal`, `performance`, `risk`.

### D. Arsitektur & Operasi
- `/architecture-workflows` — Dokumentasi arsitektur & diagram workflow interaktif (Mermaid & infografis).
- `/watchlists`, `/journal`, `/reports`, `/data-center`, `/system-audit`, `/settings`.

---

## 6. Spesifikasi Platform, Kendala Teknis & Batasan Desain

| Kategori | Spesifikasi Terverifikasi |
|---|---|
| **Frontend Stack** | React `19.0.1`, React Router `7.18.7`, TypeScript `7.0.2`, Vite `8.3.0`, Tailwind CSS `4.3.3` (`@tailwindcss/vite`). |
| **Visualisasi Data** | `lightweight-charts`, `echarts`, `recharts`, `d3`, `plotly.js-dist-min`, `mermaid`, `lucide-react`, `motion`. |
| **Backend & API** | Express `4.21.2` (`server.ts`, port `3000`) dengan router `/api/market`, `/api/v1` (Quant v1), `/api/smart-money`, `/api/physics`, `/api/audit`, `/api/health`, `/api/*` (portfolio, simulation, quant), serta WebSocket notifikasi (`ws`). |
| **Data & Persistensi** | Drizzle ORM (`0.45.4`) + PostgreSQL (`pg`) mencakup **87 tabel** pada `src/db/schema.ts` dengan *fallback* otomatis ke Snapshot JSON persisten (`.data/`) ketika `DATABASE_URL` / `SQL_HOST` tidak dikonfigurasi. |
| **Komputasi Kuantitatif** | Subproses Python (`python/engine_v2.py`, `backtester.py`, `analytics_v2.py`, `physics_surge_engine.py`, `smart_money_lab.py`, `dsl_evaluator.py`, dll.) dipanggil melalui `pythonQuantRunner.ts`. |
| **AI Server-Side** | `@google/genai` diakses secara eksklusif dari sisi server melalui `GEMINI_API_KEY` (tidak ada input API key di UI). |
| **Kendala Keamanan** | Header keamanan pada `/api/*` (`X-Content-Type-Options: nosniff`, `CSP` memblokir `unsafe-eval`, `HSTS`, `Referrer-Policy`), validasi input Zod, CORS allowlist, *rate limiter* `360 req/menit`, dan evaluator DSL deterministik tanpa `eval()`. |
| **Kendala Lingkungan Saat Ini** | Binary headless browser (Chromium/Firefox/WebKit) serta CLI eksternal (`ruff`, `bandit`, `lighthouse`, `k6`) tidak terpasang di container runtime ini; pengujian browser dinamis dan *live DOM axe-core* dilaporkan secara jujur sebagai `BLOCKED` oleh UWSAE. |
| **Kendala Desain & UX** | Wajib mendukung **Dual-Theme** (`html` & `html.dark`), Bahasa Indonesia profesional dengan terminologi pasar modal/kuantitatif standar, `tabular-nums` pada seluruh angka finansial, target sentuh mobile `>= 44px` pada kontrol utama, dan tidak boleh menampilkan telemetry/log sistem internal pada UI pengguna biasa (kecuali modul operasional `/data-center`, `/system-audit`, dan indikator status mesin terdedikasi). |
