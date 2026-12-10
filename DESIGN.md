# DESIGN.md — Sistem Desain & Arsitektur UI WealthTerminal

> Dokumen desain ini merangkum token aktual, hierarki tipografi, pola tata letak, dan standar aksesibilitas yang diimplementasikan di `src/index.css`, `src/components/ui/TerminalPrimitives.tsx`, dan `src/components/layout/TerminalShell.tsx`.

---

## 1. Filosofi Desain & Arah Estetika
WealthTerminal menganut pendekatan **Institutional Financial Terminal & Editorial Precision**:
- **Kepadatan Informasi Terkendali:** Tampilan padat namun lapang bernapas (*crisp hairlines*, pembagian kolom terukur, dan penyesuaian kepadatan `compact` / `standard` / `comfortable`).
- **Dual-Theme Tanpa Kompromi:** Tema terang (`Light`) memakai kanvas alabaster dingin yang tajam untuk pembacaan siang hari; tema gelap (`Dark`) memakai *deep obsidian slate* (`#090D16` hingga `#151F30`) yang mencegah silau pada sesi riset malam.
- **Angka Adalah Warga Kelas Satu:** Seluruh harga, return, rasio, bobot, dan nominal IDR memakai `JetBrains Mono` dengan `font-variant-numeric: tabular-nums` agar kolom angka selalu sejajar vertikal.

---

## 2. Sistem Warna & Kontras (Dual-Theme)

### A. Permukaan & Teks (`src/index.css`)

| Token CSS | Light Mode | Dark Mode (`html.dark`) | Peran Semantik |
|---|---|---|---|
| `--wt-bg` | `#F4F6FA` | `#090D16` | Kanvas latar belakang utama aplikasi |
| `--wt-surface` | `#FFFFFF` | `#151F30` | Permukaan kartu, panel, dan baris tabel |
| `--wt-elevated` | `#F8FAFC` | `#1C283D` | Permukaan terangkat, hover, popover, header kontrol |
| `--wt-text` | `#0F172A` | `#F1F5F9` | Teks primer & angka utama (kontras > 12:1) |
| `--wt-muted` | `#475569` | `#A5B2C6` | Label sekunder, metadata, caption (memenuhi WCAG AA) |
| `--wt-border` | `#E2E7F0` | `#232A3B` | Garis pemisah tipis (*hairline 1px*) |
| `--wt-border-strong` | `#CBD5E1` | `#323C54` | Batas input, tombol sekunder, header sub-panel |

### B. Aksen Primer & Semantik Pasar

| Token / Kelas | Light Mode | Dark Mode | Catatan Aksesibilitas (WCAG AA) |
|---|---|---|---|
| `--wt-blue` / Primary Link | `#3744D6` / `#4F5FEF` | `#60A5FA` / `#8D9BFF` | **Wajib gunakan `#8D9BFF` (6.34:1) atau `#60A5FA` (6.4:1)** pada teks kecil di atas `#151F30`. Hindari `#6C7CFF` untuk teks kecil (hanya 4.30:1); `#6C7CFF` hanya dipakai sebagai aksen grafis/garis/isi tombol solid putih. |
| `--wt-green` (Gain / Pass) | `#065F46` (teks) / `#059669` | `#1FD195` | Konsisten untuk return positif, profit, dan status `PASS` |
| `--wt-red` (Loss / Fail) | `#B91C1C` (teks) / `#D63C49` | `#F05A66` | Konsisten untuk drawdown, rugi, dan status `FAIL`/`CRITICAL` |
| `--wt-amber` (Warning / Hold) | `#92400E` (teks) / `#B45309` | `#E5A93B` | Konsisten untuk peringatan risiko, `WARNING`, dan status netral waspada |

### C. Mode Permukaan (*Surface Style*)
- **`solid` (`data-wt-surface="solid"`):** Latar solid ber-border presisi; ideal untuk pembacaan tabel cepat dan perangkat berdaya rendah.
- **`glass` (`data-wt-surface="glass"`):** Efek kaca terkurasi (`backdrop-filter: blur(10px)` pada panel dan `blur(18px)` pada header/overlay) dengan batas translusen. Kelas `.wt-glass-strong` menjaga keterbacaan menu & drawer di atas grafik padat.

---

## 3. Tipografi & Skala Teks

### Keluarga Font (`src/index.css`)
- **Heading (`--font-heading`):** `'Poppins', 'Plus Jakarta Sans', system-ui, sans-serif` — tegas untuk judul terminal, sub-panel, dan angka KPI hero.
- **Body (`--font-sans`):** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif` — terbaca jernih pada label tabel, narasi riset, dan form.
- **Mono / Angka (`--font-mono`):** `'JetBrains Mono', ui-monospace, monospace` — selalu dipasangkan dengan kelas utilitas `.tabular-nums` (`.font-mono.tabular-nums`).

### Dukungan Skala Font Dinamis (`data-wt-scale`)
- `compact`: `13px` root
- `standard` (default): `14px` root
- `large`: `15.5px` root

### Skala Kepadatan UI (`data-wt-density`)
Mengontrol variabel CSS `--wt-page-gap`, `--wt-section-gap`, `--wt-card-pad`, `--wt-header-pad-x`, `--wt-header-pad-y`, `--wt-ctrl-h`, `--wt-row-py`, dan `--wt-table-text`:
- `compact`: Gap `0.75rem`, padding kartu `0.75rem`, tinggi kontrol `1.875rem` (`30px`).
- `standard`: Gap `1rem`, padding kartu `0.875rem`, tinggi kontrol `2rem` (`32px`).
- `comfortable`: Gap `1.25rem`, padding kartu `1.125rem`, tinggi kontrol `2.25rem` (`36px`).

---

## 4. Tata Letak Shell & Responsivitas (`TerminalShell.tsx`)

- **Desktop (`>= 1024px`):** Sidebar kiri persisten dapat diciutkan (`232px` terbuka / `60px` *collapsed*) + Top Header bar tetap (`search` emiten cepat, indikator status mesin, toggle tema, pemilih portofolio aktif, profil akun workspace, notifikasi, dan tombol `Cmd/Ctrl+K` Command Palette).
- **Tablet & Mobile (`< 1024px`):** Sidebar berubah menjadi drawer *off-canvas* + **Bottom Navigation Bar** tetap (4 rute utama: `Dasbor`, `Pasar`, `Watchlist`, `Portofolio` + tombol `Menu`) dengan `safe-area-inset-bottom`.
- **Sticky First Column Tabel:** Kelas `.wt-sticky-col` menjaga kolom simbol emiten tetap menempel di kiri saat tabel lebar digulir horizontal pada layar sempit.

---

## 5. Katalog Primitif UI (`src/components/ui/TerminalPrimitives.tsx`)

1. **`Panel` & `SectionHeader`:** Kontainer dasar `.wt-panel` dengan header terstruktur (`title`, `subtitle`, `meta`, `actions`) dan dukungan tombol bantu metodologi (`MethodologyPopover`).
2. **`MetricStrip` & `KpiCard`:** Strip ringkasan metrik multi-kolom dengan garis pembagi halus (`divide-x`) serta badge delta tren.
3. **`SegmentedControl`:** Pemilih mode/periode ringkas (`1M`, `3M`, `1Y`, `ALL`, tab mode) dengan status fokus jelas.
4. **`FinancialTable`:** Tabel institusional lengkap dengan pencarian lokal, pengurutan multi-kolom, menu visibilitas kolom (`.wt-glass-strong` dengan penutupan `Escape` & *click-outside*), ekspor CSV, dan dukungan kolom sticky.
5. **`NominalInput`:** Input angka lokal Indonesia (`1.000.000,50`) dengan penjagaan posisi kursor dan clamping min/max.
6. **Visualisasi Khusus:** `LightweightPriceChart` (OHLCV Candlestick & Volume), `EChartBox` (grafik ekuitas, heatmap, drawdown, kurva distribusi), `RangeTrackBar` (posisi harga 52W/fair-value), `ArcScoreGauge` (skor kesehatan & kuantitatif), `EmptyState`, dan `TableSkeleton`.

---

## 6. Standar Grafik & Aksesibilitas

### Hierarki Pemilihan Library Grafik
- **Chart Harga & OHLCV:** TradingView `lightweight-charts` (wajib sinkron warna grid/axis dengan tema aktif).
- **Analitik Portofolio, Distribusi & Heatmap:** `echarts` (`EChartBox`) atau `recharts` dengan tooltip terformat IDR/persentase.
- **Diagram Alur & Arsitektur:** `mermaid` (dengan kontras label adaptif tema).

### Daftar Periksa Aksesibilitas Wajib
- Setiap `<select>`, `<input>`, dan tombol ikon-only wajib memiliki `aria-label`, `aria-labelledby`, atau `<label htmlFor>` yang terhubung.
- Tombol akordion / menu dropdown wajib menyertakan `aria-expanded` dan mendukung penutupan via tombol `Escape` serta klik di luar area menu.
- Indikator status warna tidak boleh berdiri sendiri tanpa label teks (menggunakan `StatusTextBadge` atau ikon eksplisit).
- Cincin fokus keyboard (`focus-visible:ring-2`) selalu aktif pada kontrol interaktif.

---

## 7. Anti-Pattern yang Dilarang
1. **Dilarang memakai teks `#6C7CFF` di atas latar gelap `#151F30` atau `#090D16`** untuk teks kecil/tautan karena rasio kontrasnya hanya ~`4.30:1` (< `4.5:1`). Gunakan `dark:text-[#8D9BFF]` atau `text-[var(--wt-blue)]`.
2. **Dilarang membungkus angka finansial tanpa `font-mono tabular-nums`**, agar kolom tabel dan strip metrik tidak bergeser saat data berubah.
3. **Dilarang menanamkan *raw expression eval*** pada filter/screener atau menampilkan log/telemetry sistem internal di halaman pengguna non-operasional.
4. **Dilarang membuat tabel penuh tombol aksi berulang**; pertahankan kepadatan bersih dengan menu/drawer terkurasi dan ekspor terstandar.
