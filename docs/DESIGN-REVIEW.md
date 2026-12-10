# DESIGN-REVIEW.md — Laporan Kritik Desain, Audit UI/UX Pro Max & Scorecard WealthTerminal

> Dokumen ini mencatat hasil audit terpadu **UI/UX Pro Max (`v1.0.0`)** dan **Impeccable Design Engineering** pada codebase aktual **WealthTerminal / WealthRio** setelah remediasi menyeluruh fase A, B, dan C.
>
> **Prinsip Kejujuran Verifikasi:** Seluruh metrik berikut membedakan secara tegas antara:
> 1. **Verified in Headless Chromium (`chrome-headless-shell`):** Uji nyata pada **12 rute inti × 2 tema (`Light` & `Dark`) = 24 audit `axe-core` (`wcag2a`, `wcag2aa`, `wcag21aa`)**, **12 rute × 8 breakpoint (`360px`–`1920px`) = 96 pemeriksaan overflow & gambar**, uji `preview.html` Light/Dark, serta simulasi keyboard interaktif (`Ctrl+K`, `NotificationDrawer`, `TransactionModal`).
> 2. **Static & Unit Verification:** `compile_applet` (Vite build), `lint_applet` (`tsc --noEmit`), dan `tsx --test` / `unittest`.
> 3. **Not Verified / Blocked:** Binary `Firefox` / `WebKit`, `lighthouse` CLI, dan uji pembaca layar manual (`NVDA`/`VoiceOver`) tidak tersedia di container ini.

---

## 1. Ringkasan Eksekutif (UI/UX Pro Max Upgrade)
WealthTerminal telah dinaikkan ke standar **Persistent 3-Layer Design System** (`Layer 1 Primitives → Layer 2 Semantic → Layer 3 Component Tokens`) yang selaras 1:1 antara `src/index.css` dan `/design-system/wealthterminal/` (`MASTER.md` 22 bagian, `tokens.css`, `tokens.json`, `preview.html`, dan 6 file `pages/*.md`).

Selama audit **UI/UX Pro Max**, pengujian nyata Headless Chromium + `axe-core` pada Light & Dark mode di seluruh 12 rute mengungkap temuan kontras Light mode dan celah keyboard/form yang sebelumnya terlewat oleh audit 4-rute awal. Seluruh temuan yang terdeteksi telah **diperbaiki langsung di kode sumber** dan **diverifikasi ulang menjadi 0 pelanggaran**:
1. **Perbaikan Kontras Mode Terang & Gelap (WCAG 2.1 AA):**
   - `EngineStatusIndicator.tsx`: warna `#22C55E` / `#F87171` / `#FBBF24` yang sebelumnya hanya cocok untuk mode gelap (`2.27:1` di atas `#FFFFFF`) ditingkatkan ke pasangan dual-theme `#166534` / `#B91C1C` / `#92400E` pada Light mode (`>= 6.0:1`).
   - `src/index.css` & `tokens.css`: `--wt-cyan` di Light mode digelapkan dari `#0891B2` (`3.68:1`) menjadi `#0E7490` (`5.36:1` di atas `#FFFFFF`).
   - `ChartShell.tsx`, `QuantLabChrome.tsx`, `AnalyticalViewsBar.tsx`, `StrategyLibraryPage.tsx`, `BacktestingDashboardPage.tsx`, `StrategyBuilderPage.tsx`, dan `MarketDataAndIndicatorsPages.tsx`: tombol/badge aktif di atas latar tinted `bg-[var(--wt-blue)]/10..12` dinaikkan ke `text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]` (`#1D4ED8`, rasio `>= 5.26:1`).
   - Sebelumnya juga telah diperbaiki **19 titik** `dark:text-[#6C7CFF]` → `dark:text-[#8D9BFF]` (`6.34:1`) serta kontras badge Light/Dark pada `design-system/wealthterminal/preview.html`.
2. **Aksesibilitas Formulir & Keyboard Dialog:**
   - Menambahkan `aria-label` eksplisit pada 2 `<textarea>` tanpa nama terakses (`PhysicsDiagnosticsAndJournalTab.tsx` dan `StrategyBuilderPage.tsx`), melengkapi 7 `<input>` numerik yang diperbaiki sebelumnya.
   - Menambahkan penutupan tombol `Escape` (dan backdrop outside-click yang aman) pada 3 dialog/drawer: `NotificationDrawer.tsx`, `TransactionModal.tsx` (tetap terkunci saat `submitting === true`), dan `QuantResearchReportModal.tsx`.
3. **Hasil Uji Browser Nyata Pasca-Perbaikan (Headless Chromium):**
   - **`axe-core` WCAG 2.0/2.1 AA:** **24 / 24 pemeriksaan rute-tema LULUS (`0` pelanggaran)** di Light dan Dark mode + `preview.html` Light & Dark (`0` pelanggaran).
   - **Responsive Matrix (`360px`, `375px`, `390px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px`):** **96 / 96 pemeriksaan LULUS (`0` horizontal overflow > 2px, `0` gambar rusak, `0` pageErrors)**.
   - **Keyboard Interactive QA:** `CommandPaletteModal` (`Ctrl+K` → `Escape`), `NotificationDrawer` (klik → `Escape`), dan `TransactionModal` (klik `"Catat Transaksi"` → `Escape`) semuanya terbuka (`1`) dan tertutup sempurna (`0`).

---

## 2. Daftar Temuan P0–P3 & Status Remediasi

| ID | Prioritas | Kategori | Lokasi / Cakupan | Deskripsi & Status |
|---|---|---|---|---|
| **UI-01** | **P1** | Light/Dark Color Contrast | `EngineStatusIndicator`, `src/index.css` (`--wt-cyan`), `ChartShell`, `QuantLabChrome`, `AnalyticalViewsBar`, 4 halaman Quant + 19 titik `dark:text-[#8D9BFF]` + `preview.html` | Elemen Light mode (`#22C55E`, `#0891B2`, `#2563EB` di tinted bg) & Dark mode (`#6C7CFF`) gagal `4.5:1`. **Status: RESOLVED (Verified: 24/24 `axe-core` = 0 violations)**. |
| **UI-02** | **P1** | Form Accessibility (`label` / `aria-label`) | `PhysicsDiagnosticsAndJournalTab.tsx`, `StrategyBuilderPage.tsx` (`<textarea>`), `BacktestPages.tsx`, `PhysicsSurgeEnginePage.tsx` (`<input>`) | 2 `<textarea>` dan 7 `<input>` tanpa nama terakses. **Status: RESOLVED (`0` `axe-core` form-name violations)**. |
| **UI-03** | **P1** | Modal & Overlay Keyboard UX | `NotificationDrawer.tsx`, `TransactionModal.tsx`, `QuantResearchReportModal.tsx`, `TerminalPrimitives.tsx`, `EngineStatusIndicator.tsx` | 3 modal/drawer belum menutup dengan tombol `Escape`. **Status: RESOLVED (Chromium interactive `Escape` verified)**. |
| **UI-04** | **P2** | Persistent 3-Layer Design System | `/design-system/wealthterminal/` (`MASTER.md`, `tokens.css`, `tokens.json`, `preview.html`, 6 `pages/*.md`), `/PRODUCT.md`, `/DESIGN.md` | Ditingkatkan menjadi arsitektur token 3-lapis ketat (`Primitive → Semantic → Component`), 22 bagian `MASTER.md`, 10 state di `preview.html`, dan page overrides lengkap (`dashboard`, `portfolio`, `markets`, `quant-lab`, `audit-engine`, `settings`). **Status: RESOLVED**. |
| **UI-05** | **P2** | Stress Rate-Limiting on Rapid Burst Crawls | Backend API rate-limiter (`429 Too Many Requests`) | Ketika skrip crawl menyapu >96 navigasi halaman berurutan dalam <90 detik, permintaan berlebih mendapat HTTP `429` sesuai proteksi rate-limit server (`0` `pageErrors`, `0` uncaught JS errors). **Catatan Operasional:** Normal untuk proteksi API; di UI produksi tetap wajar. |
| **UI-06** | **P2** | Non-Chromium Browsers, Lighthouse CLI & Screen Reader | Firefox, WebKit, `lighthouse` CLI, NVDA/VoiceOver | Binary Firefox/WebKit, `lighthouse` CLI, dan operator screen reader manual belum tersedia di container. **Status: BLOCKED / NOT TESTED**. |

---

## 3. Matriks QA UI/UX Pro Max (Section 27 Verification Gate)

| Area Pengujian | Cakupan Terukur | Metode | Hasil |
|---|---|---|---|
| **TypeScript & Vite Build** | Seluruh proyek frontend & server (`npm run build`, `tsc --noEmit`) | `compile_applet` & `lint_applet` | **PASS** (0 error) |
| **WCAG 2.1 AA (`axe-core`)** | 12 rute × Light & Dark (`24` audit) + `preview.html` Light & Dark | Headless Chromium + `axe-core` | **PASS** (`0` violations) |
| **Responsive Layout & Overflow** | 12 rute × 8 breakpoint (`360, 375, 390, 768, 1024, 1280, 1440, 1920`) = `96` checks | Headless Chromium DOM measure | **PASS** (`0` overflow > 2px, `0` broken images) |
| **Keyboard & Modal Lifecycle** | Command Palette (`Ctrl+K`/`Esc`), Notification Drawer, Transaction Modal | Headless Chromium interaction | **PASS** (open=`1`, after `Esc`=`0`) |
| **Reduced Motion Compliance** | `@media (prefers-reduced-motion: reduce)` & `[data-motion="reduced"]` | CSS rule + DOM inspection | **PASS** |
| **Cross-Browser (Firefox / WebKit)** | Rendering lintas mesin Gecko & WebKit | — | **BLOCKED** (binary tidak terpasang) |
| **Manual Screen Reader & Lighthouse** | NVDA / VoiceOver & `lighthouse` CLI | — | **NOT TESTED** (alat/human QA tidak tersedia) |

---

## 4. Penilaian UI/UX Pro Max Framework (Skala 0–100)

| Dimension | Weight | Score (0–100) | Weighted | Bukti & Catatan Verifikasi |
|---|---:|---:|---:|---|
| Visual Quality | 15% | 92 | 13.80 | Dual-Theme Light/Dark rapi; `0` broken images & `0` kontras gagal di seluruh 12 rute utama. |
| UX and Usability | 15% | 90 | 13.50 | Navigasi terstruktur, Command Palette `Ctrl+K`, ekspor CSV/Excel/PDF, dan multi-portfolio ledger BEI. |
| Design Consistency | 15% | 93 | 13.95 | Arsitektur token 3-lapis (`Primitive → Semantic → Component`) 1:1 di `index.css`, `tokens.css`, `tokens.json`, `MASTER.md`, & `preview.html`. |
| Accessibility | 15% | 91 | 13.65 | `24/24` scan `axe-core` Light & Dark (`0` violations) + `Escape` seluruh modal/drawer + label form lengkap; ditahan di `91` karena NVDA/VoiceOver manual belum dijalankan. |
| Responsive Design | 10% | 92 | 9.20 | `96/96` pengecekan viewport (`360px`–`1920px`) bebas horizontal overflow; Firefox/WebKit `BLOCKED`. |
| Component Architecture | 10% | 91 | 9.10 | Primitif UI modular (`TerminalPrimitives`, `ChartShell`, `QuantLabChrome`) mendukung 10 state dan 3 kepadatan. |
| Performance | 10% | 86 | 8.60 | Lazy route splitting + OHLC downsampling terverifikasi; formal `lighthouse` CLI belum dijalankan (`Not Verified`). |
| Functional Integrity | 10% | 93 | 9.30 | Unit & integration tests (`tsx --test` + Python `unittest`) serta UWSAE self-audit berjalan sehat tanpa regresi. |
| **Total / Overall Score** | **100%** | — | **91.10 / 100** | **Klasifikasi: Exemplary (90–100)** *(Seluruh 12 rute & 8 breakpoint lulus di Chromium + `axe-core`; Firefox/WebKit, Lighthouse CLI & manual screen reader tercatat jujur sebagai `Blocked / Not Verified`)*. |

---

## 5. Rencana Tindak Lanjut Lingkungan CI/CD
1. Pasang engine `firefox` dan `webkit` (`npx playwright install firefox webkit`) beserta `lighthouse` CLI di runner CI untuk melengkapi matriks lintas-mesin non-Chromium dan skor formal Web Vitals.
2. Jadwalkan uji navigasi pembaca layar manual (NVDA / VoiceOver) oleh human QA pada alur transaksi BEI, Strategy Builder DSL, dan UWSAE Explorer agar seluruh kolom QA menjadi `PASS`.
