# MASTER.md — WealthTerminal Persistent Design System (v2.0)

> **Hierarki Kebenaran:** Dokumen ini adalah **Global Source of Truth (Layer 1)** untuk seluruh antarmuka **WealthTerminal / WealthRio** (`src/index.css` & `tokens.css`). Aturan di `pages/*.md` hanya memperluas spesifikasi halaman tanpa pernah melemahkan kontras WCAG 2.1 AA, keamanan keyboard, atau kepadatan institusional.

---

## 1. Visual Philosophy & Design Dials
- **Brand Identity:** Terminal Kekayaan & Investasi Kuantitatif Institusional (BEI / IDX, IDR).
- **Visual Metaphor:** *Precision Financial Cockpit* — permukaan bersih bertumpuk rendah (*terminal matte* bawaan, opsi *glass* terkendali), angka sejajar kolumnar, dan penonjolan semantik hanya pada sinyal harga/risiko/eksekusi.
- **Design Dials:**
  - **Design Variance (`3 / 10`):** Grid simetris 12-kolom modular yang dapat diprediksi oleh analis finansial; tanpa dekorasi asimetris yang mengganggu pemindaian angka.
  - **Motion Intensity (`2 / 10`):** Transisi mikro fungsional `150ms–200ms` (`cubic-bezier(0.16, 1, 0.3, 1)`), tanpa animasi dekoratif mengambang. Wajib menghormati `@media (prefers-reduced-motion: reduce)` dan `html[data-motion="reduced"]`.
  - **Information Density (`8 / 10`):** Kepadatan tinggi ala Bloomberg/Koyfin untuk memaksimalkan *signal-to-noise ratio*, dengan kontrol kepadatan adaptif (`compact` / `default` / `comfortable`).

---

## 2. Color System & Dual-Theme Architecture (3-Layer Token Chain)
Seluruh warna mengalir dari **Layer 1 Primitive (`--wt-prim-*`)** -> **Layer 2 Semantic (`--wt-*`)** -> **Layer 3 Component (`--wt-btn-*`, `--wt-input-*`, `--wt-card-*`)**:
- **Light Theme (`:root`):**
  - Canvas `--wt-bg`: `#F5F7FA` | Surface `--wt-surface`: `#FFFFFF` | Elevated `--wt-elevated`: `#F1F5F9`
  - Ink Primary `--wt-text`: `#0F172A` (>16:1) | Muted `--wt-muted`: `#475569` (~7.0:1)
  - Primary Action `--wt-blue` / `--wt-blue-fill`: `#2563EB` -> hover `#1D4ED8`
  - Accent Link Text `--wt-accent-text`: `#3744D6` (>6.5:1 di `#FFFFFF`)
  - Semantic Gain `--wt-positive`: `#166534` | Loss `--wt-negative`: `#DC2626` | Warning `--wt-warning`: `#D97706`
- **Dark Theme (`.dark` / `html.dark`):**
  - Canvas `--wt-bg`: `#0B1120` | Rail `--wt-navy`: `#111827` | Surface `--wt-surface`: `#151F30` | Elevated `--wt-elevated`: `#1B273B`
  - Ink Primary `--wt-text`: `#E5E7EB` (~13.1:1 di `#151F30`) | Muted `--wt-muted`: `#94A3B8` (~5.4:1)
  - Interactive Blue `--wt-blue`: `#60A5FA` | Indigo Text Link `--wt-accent-text`: `#8D9BFF` (`6.34:1` di `#151F30`; `#6C7CFF` **dilarang** untuk teks kecil di dark mode)
  - Semantic Gain `--wt-positive`: `#22C55E` | Loss `--wt-negative`: `#F87171` | Warning `--wt-warning`: `#F59E0B`

---

## 3. Typography System & Tabular Rules
- **Font Families:**
  - Heading (`h1`–`h4`, `.font-heading`): `Poppins`, fallback `Plus Jakarta Sans`.
  - Body UI: `Plus Jakarta Sans`, `-apple-system`, sans-serif.
  - Financial Numbers & Code (`.font-mono`, `.tabular-nums`): `JetBrains Mono` dengan `font-variant-numeric: tabular-nums`.
- **Skala Tipografi (`html[data-font-scale]`):** `small` (`14.5px`, `0.92`), `medium` (`16px`, `1`), `large` (`17.2px`, `1.08`).
- **Aturan Ketat Angka:** Setiap harga saham, NAV IDR, return `%`, Sharpe, Max Drawdown, p-value, dan stempel waktu **wajib** memakai `tabular-nums` dan perataan kanan di kolom tabel.

---

## 4. Layout System & Grid Architecture
- **Shell Utama (`TerminalLayout.tsx`):**
  - Sidebar Desktop (`lg` >= `1024px`): Lebar tetap `248px` (`--wt-sidebar-w: 15.5rem`) atau rail terlipat.
  - Top Command Bar (`--wt-header-h: 3.5rem`): Pencari cepat (`Ctrl+K`), indikator status mesin Python/API, sakelar tema & kepadatan, dan pusat notifikasi.
  - Kanvas Konten: Grid 12-kolom modular (`.wt-bento-grid`: 1 col mobile -> 6 col `>= 768px` -> 12 col `>= 1280px`).
  - Mobile Sticky Chrome: Tinggi total header + bottom nav bar tetap ringkas; `max-height: 620px` menonaktifkan header sticky (`.wt-sticky-header`) agar area konten >= 85% viewport.

---

## 5. Spacing & Density Matrix (`html[data-density]`)
| Token | `compact` | `default` | `comfortable` |
| --- | --- | --- | --- |
| `--density-scale` | `0.85` | `1` | `1.15` |
| `--card-padding` | `0.625rem` (10px) | `0.875rem` (14px) | `1.125rem` (18px) |
| `--control-height` | `1.75rem` (28px) | `2rem` (32px) | `2.25rem` (36px) |
| `--table-row-height` | `1.875rem` (30px) | `2.375rem` (38px) | `2.875rem` (46px) |
| `--table-cell-px` / `py` | `9px` / `5px` | `12px` / `8px` | `14px` / `11px` |

---

## 6. Elevation, Borders & Surface Modes
- **Mode Default (`html[data-surface="terminal"]` / `.wt-fx-matte`):** Permukaan padat tanpa blur dengan garis tipis `1px solid var(--wt-border)` untuk keterbacaan tabel berkecepatan tinggi.
- **Mode Glass (`.wt-glass`, `.wt-glass-strong`):** `backdrop-filter: blur(14px..18px) saturate(140%)` dengan bayangan halus `--wt-glass-shadow` (`z-index` bertingkat: `sticky col 10`, `grain 60` `pointer-events: none`, `drawer/modal 50-65`).

---

## 7. Border Radius & Containment
- Input & Tombol: `--wt-prim-radius-sm` (`6px` / `0.375rem`).
- Panel & Kartu: `--panel-radius` (`8px` / `0.5rem`).
- Modal Dialog: `8px–12px` (`rounded-lg`).
- Larangan keras: Jangan gunakan radius pil penuh (`9999px`) pada tombol aksi utama atau sel tabel agar tetap selaras dengan estetika terminal institusional.

---

## 8. Component Standards & 10 Interaction States
Setiap komponen interaktif (`Button`, `Input`, `Select`, `Textarea`, `Card`, `Table Row`, `Modal/Drawer`) wajib mendefinisikan status lengkap:
1. **Default:** Latar & border dari Layer 3 Component Token (`--wt-input-bg`, `--wt-btn-primary-bg`).
2. **Hover:** Peralihan halus 150ms ke `--wt-border-strong` atau `--wt-blue-hover`.
3. **Focus (`:focus-visible`):** Cincin fokus kontras tinggi `box-shadow: 0 0 0 2px var(--wt-surface), 0 0 0 4px var(--wt-blue)` (tombol) atau `0 0 0 2px color-mix(in srgb, var(--wt-blue) 22%, transparent)` (input).
4. **Active / Selected:** Penanda latar aktif terpadu (`SegmentedControl` / `NavLink`).
5. **Disabled:** `opacity: 0.5; cursor: not-allowed;` tanpa memicu aksi klik.
6. **Loading / Skeleton:** Placeholder shimmer lembut tanpa lompatan tata letak (*CLS < 0.05*).
7. **Empty State:** Penjelasan jelas + tombol CTA tindak lanjut (tidak pernah panel kosong bisu).
8. **Error / Alert Banner:** Border `--wt-negative` + ikon + pesan deskriptif berbahasa Indonesia yang dapat ditindaklanjuti.
9. **Success / Pass Badge:** Menggunakan `StatusTextBadge` semantik (`positive` / `warning` / `negative` / `info`).
10. **Overlay / Modal State:** `role="dialog"`, `aria-modal="true"`, `Escape` key handler, klik backdrop aman, serta `aria-expanded` pada pemicu popover.

---

## 9. Forms, Inputs & Label Integrity
- **Aturan Tanpa Kompromi:** Setiap `<input>`, `<select>`, dan `<textarea>` **wajib** memiliki nama terakses (*accessible name*) melalui `<label htmlFor>`, `aria-label`, atau `aria-labelledby`.
- Input numerik nominal BEI (`NominalInput`) wajib memformat ribuan dengan benar sambil menyinkronkan nilai mentah dan mempertahankan atribut `aria-label`.

---

## 10. Tables & Tabular Data (`FinancialTable`)
- Kolom ticker emiten menempel di sisi kiri (`.wt-sticky-col`) saat digulir horizontal pada viewport sempit.
- Header wajib membedakan diri (`background: var(--wt-elevated)`), mendukung penyortiran, pencarian, pemilih kolom (*column visibility popover* dengan `Escape` + outside click), dan ekspor CSV.
- Tidak ada pembungkusan (*wrap*) angka keuangan di sel tabel (`whitespace-nowrap tabular-nums text-right`).

---

## 11. Charts & Data Visualization Rules
- **Pemilihan Grafik:**
  - *Equity Curve vs IHSG*: Dual-line/area chart berskala kumulatif & drawdown.
  - *Alokasi Sektor IDX-IC*: Bar horizontal terurut (hindari pie chart > 5 irisan).
  - *Monte Carlo Fan & Distribusi Return*: Area kuantil (P5–P95) + histogram frekuensi.
  - *Heatmap Pasar*: Matriks 11 sektor dengan skala warna merah-netral-hijau yang dilengkapi label teks nilai `%`.
- **Aksesibilitas Grafik:** Tooltip menampilkan nilai IDR/`%` presisi; informasi penting tidak pernah hanya mengandalkan warna tanpa label angka/simbol.

---

## 12. Iconography & Visual Restraint
- Pustaka tunggal: `lucide-react` dengan ukuran seragam (`w-3.5 h-3.5` di tombol padat, `w-4 h-4` di navigasi/header, `w-5 h-5` di state kosong).
- Tombol ikon-saja wajib menyertakan `aria-label` deskriptif.

---

## 13. Motion & Micro-Interaction Guidelines
- Transisi standar: `150ms cubic-bezier(0.16, 1, 0.3, 1)` hanya untuk `border-color`, `background-color`, `color`, `box-shadow`, dan `opacity`.
- Dilarang menganimasikan `width`, `height`, `top`, `left` yang memicu *layout thrashing*.
- `@media (prefers-reduced-motion: reduce)` dan `html[data-motion="reduced"]` memotong durasi ke `0.01ms`.

---

## 14. Responsive Breakpoints & Viewport Coverage
Semua rute inti diuji secara berkala pada 8 lebar layar target:
- **Mobile:** `360px` (narrow budget), `375px` (iOS compact), `390px` (modern mobile).
- **Tablet:** `768px` (iPad portrait), `1024px` (iPad landscape / threshold `lg`).
- **Desktop:** `1280px` (laptop terminal), `1440px` (desktop standar), `1920px` (ultrawide monitor).
- **Zero Horizontal Overflow:** `document.documentElement.scrollWidth <= window.innerWidth` (`overflow-x: clip` pada `html, body`).

---

## 15. Accessibility Baseline (WCAG 2.1 Level AA)
- Kontras teks normal >= `4.5:1`; teks besar >= `3.0:1`; target sentuh utama mobile >= `44x44px` atau jarak aman `>= 8px`.
- Navigasi keyboard penuh: `Tab` urutan logis, `Ctrl+K` / `Cmd+K` membuka Command Palette, `Escape` menutup setiap modal, drawer, dan popover (`CommandPaletteModal`, `NotificationDrawer`, `TransactionModal`, `QuantResearchReportModal`, `FinancialTable` column menu, `EngineStatusIndicator`).

---

## 16. Language, Tone & Domain Terminology
- Bahasa utama antarmuka adalah **Bahasa Indonesia profesional sederhana yang mengalir**, sambil mempertahankan istilah teknis pasar modal & kuantitatif standar (`IHSG`, `IDX-IC`, `RDN`, `Lot`, `NAV`, `TWR`, `XIRR`, `Sharpe`, `Sortino`, `Max Drawdown`, `Walk-Forward`, `CVaR`, `Broker Summary`).

---

## 17. Navigation & Information Architecture
- Rute dikelompokkan logis di sidebar:
  1. *Core Wealth*: Dashboard, Portofolio & Akun, Holdings, Watchlist.
  2. *Market & Research*: Markets & IDX Heatmap, Screener Saham, Valuasi & Fundamental, Riset Emiten, Smart Money Lab.
  3. *Quant & Execution*: Strategy Builder, Physics Surge Lab, Quant Backtester, Arsitektur & Workflow.
  4. *Governance*: Audit Sistem (UWSAE), Pengaturan Terminal.

---

## 18. Feedback, Toast, Drawer & Modal Policy
- Modal form (`TransactionModal`) memblokir penutupan `Escape`/backdrop saat status `submitting === true` untuk mencegah kehilangan input tak sengaja.
- Drawer (`NotificationDrawer`) dan Laporan (`QuantResearchReportModal`) menutup seketika dengan `Escape` atau klik backdrop luar.

---

## 19. Performance & Asset Discipline
- Impor halaman berat menggunakan `React.lazy` dengan ErrorBoundary (`TerminalErrorBoundary`) dan fallback pemulihan.
- Tidak ada permintaan eksternal memblokir render awal selain font yang dideklarasikan rapi; tidak ada skrip evaluasi dinamis (`eval` / `new Function`) atau pelanggaran CSP.

---

## 20. Quality Assurance & Automated Verification Gates
- **Unit & Integration Tests:** `tsx --test` + Python `unittest` (domain kalkulasi finansial & engine quant).
- **Browser Visual & A11y QA:** Headless Chromium Playwright + `axe-core` (`wcag2a`, `wcag2aa`, `wcag21aa`) di kedua tema (`light` & `dark`) pada seluruh 8 breakpoint.
- **Self-Audit Terminal:** UWSAE 18-dimensi di `/system-audit`.

---

## 21. Page Overrides Registry (`pages/*.md`)
Dokumen ekstensi khusus halaman disimpan di `design-system/wealthterminal/pages/`:
- `dashboard.md` — Grid modular 12-kolom & widget customizer.
- `portfolio.md` — Ledger transaksi BEI, kalkulator fee/lot RDN, & modal transaksi.
- `markets.md` — Heatmap 11 sektor IDX-IC & screener multi-kolom lebar.
- `quant-lab.md` — Workbench 3-panel parameter DSL, grafik backtest/Monte Carlo, & logika fisika pasar.
- `audit-engine.md` — Dashboard UWSAE real-time & matriks risiko 5x5.
- `settings.md` — Konfigurasi tema, kepadatan, skala huruf, preset broker BEI, & preferensi alert.

---

## 22. Governance & Change Management
1. Setiap perubahan warna, radius, atau token kontrol **harus** diperbarui serentak di `src/index.css`, `tokens.css`, dan `tokens.json`.
2. Perubahan tata letak atau komponen baru wajib diverifikasi dengan `compile_applet`, `lint_applet`, dan Playwright Chromium + `axe-core` sebelum menutup tugas, lalu dicatat secara jujur di `/docs/DESIGN-REVIEW.md`.
