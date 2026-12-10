# Page Rules: Dashboard (`/dashboard`)

- **Rujukan Induk:** `MASTER.md`
- **Grid & Widget Customizer:** Mendukung 3 preset (`executive`, `quant`, `compact`) dan pengaturan ulang visibilitas/urutan/colSpan widget secara persisten di `localStorage` & backend user preferences.
- **Aturan Khusus (Page Extensions):**
  1. Strip makro & ringkasan intelijen pasar diletakkan di bagian atas tanpa menenggelamkan grafik *Equity Curve vs IHSG*.
  2. Tab workspace (`Executive Overview`, `Factor Matrix`, `Portfolio Quant Desk`) menggunakan `SegmentedControl` standar.
  3. Seluruh angka IDR di KPI Hero dan tabel kepemilikan wajib menggunakan `formatIDR` / `formatCompactIDR` + `tabular-nums`.
