# WealthRio System Atlas — Architectural & Verification Audit Report

Dokumen ini merupakan laporan rekonsiliasi arsitektur dan audit verifikasi langsung (*read-only FS & AST introspection*) atas ekosistem **WealthRio / WealthTerminal**. Tidak ada kredensial, API key, token, ataupun nilai *environment variable* rahasia yang dimuat di dalam laporan ini.

## 1. Metrik Rekonsiliasi Live (Terhitung Otomatis)

- **Total Berkas Dipindai**: **315** berkas sumber, skema, pengujian, Python, dan dokumentasi
- **Katalog Modul Kanonik**: **28 modul** (**240 submodul**)
  - Core Product: `M01`–`M12` (12 modul)
  - Phase 3 Institutional Intelligence: `P3-M01`–`P3-M10` (10 modul)
  - Platform & Quant Core (Discovered): `CORE-PHYSICS`, `CORE-BONDS`, `CORE-AUDIT`, `CORE-AUTH`, `CORE-DATA`, `CORE-ATLAS` (6 modul)
- **Distribusi Status Submodul (Jujur & Berbasis Bukti)**:
  - `VERIFIED`: **213** submodul (memiliki engine, integrasi API/UI, dan test suite lulus)
  - `PARTIALLY_VERIFIED`: **15** submodul
  - `IMPLEMENTED`: **1** submodul
  - `DEGRADED`: **6** submodul (berfungsi via fallback deterministik/lokal karena konfigurasi produksi opsional)
  - `PLANNED`: **5** submodul (`M01.03`, `M03.04`, `M05.15`, `M05.16`, `M06.19`)
- **Cakupan Rute, API & Basis Data**:
  - **UI Routes**: **56 / 57** rute React Router terpetakan ke modul
  - **Express API Endpoints**: **183 / 183** endpoint terpetakan dan diaudit mode otentikasi/Zod-nya
  - **PostgreSQL / Drizzle Tables**: **102 tabel** didefinisikan di `src/db/schema.ts` (**101 tabel** terpetakan ke pemilik modul eksplisit)
  - **End-to-End Workflows**: **10 workflow (`WF-001`–`WF-010`)**, masing-masing terdiri dari 5 tahap terstruktur + diagram *Flowchart* & *Sequence Swimlane* Mermaid
  - **Model & Mesin Kuantitatif/AI**: **22 model** terdaftar di Model Registry & Model Risk Inventory
  - **Integrasi Eksternal & Sistem**: **7 integrasi** (`INT-POSTGRES-DRIZZLE`, `INT-FIREBASE-AUTH`, `INT-GEMINI-AI`, `INT-YAHOO-MARKET`, `INT-PYTHON-QUANT`, `INT-KSEI-CSV`, `INT-WS-ALERTS`)
  - **Modul Python Kuantitatif**: **17 berkas** (`quant_cli.py`, `backtester.py`, `engine_v2.py`, `dsl_evaluator.py`, `physics_surge_engine.py`, `smart_money_lab.py`, dll.)
  - **Dokumen Teknis**: **27 berkas** `.md`

## 2. Hasil Verifikasi Otomatis Terakhir

Seluruh pengujian dijalankan langsung terhadap kode terbaru dan seluruhnya lulus tanpa error:

- `npx tsc --noEmit` — **LULUS** (0 kesalahan TypeScript)
- `npx tsx --test src/lib/*.test.ts` — **145 / 145 LULUS** (termasuk `systemAtlasCatalog.test.ts` yang memverifikasi seluruh 28 modul, keberadaan berkas di disk, 10 lapisan, 11 views, dan `WF-001`–`WF-010`)
- `npx tsx --test src/server/*.test.ts` — **44 / 44 LULUS** (termasuk `systemAtlas.test.ts` untuk penegakan 401, snapshot live, 404, Change Impact, persistensi anotasi di `audit_logs`, ekspor `.md`/`.json` bebas rahasia, dan resync)
- `python3 -m unittest discover -s python -p 'test_*.py'` — **22 / 22 LULUS** (Python `3.11.2`)
- **Total Pengujian Lulus**: **211 / 211 test cases** lintas **41 test files** + produksi Vite build (`npm run build`) dan lint (`npm run lint`) sukses.

## 3. Batasan Jujur & Daftar Periksa Kesiapan Produksi

1. **Autentikasi Ketat (`REQUIRE_STRICT_AUTH`)**: Pada mode pratinjau default (`REQUIRE_STRICT_AUTH != true`), middleware `src/middleware/auth.ts` menerima header `X-Workspace-User` untuk kemudahan pengujian lokal. Setel `REQUIRE_STRICT_AUTH=true` sebelum deployment publik agar semua rute terproteksi mewajibkan Firebase ID Token (`Authorization: Bearer <token>`).
2. **Persistensi PostgreSQL vs MockDb Fallback**: Tanpa `DATABASE_URL` atau `SQL_HOST`, `src/db/index.ts` beralih ke `src/db/mockDb.ts` (`.data` lokal) yang tidak mencakup seluruh 102 tabel secara durable lintas-kontainer. Gunakan PostgreSQL terkelola dan jalankan migrasi `drizzle/` untuk produksi penuh.
3. **Kunci AI Server-Side (`GEMINI_API_KEY`)**: Bila kunci tidak aktif atau terkena kuota/503, AI Daily Brief dan Research Assistant secara otomatis beralih ke mode `GROUNDED_DETERMINISTIC` berbahasa Indonesia tanpa angka fabrikasi. Kunci API hanya dibaca di server dan tidak pernah dikirim ke browser.
4. **Antrean In-Process Tunggal**: Tracker job Quant v2 dan kontrol PAUSE/RESUME UWSAE dijalankan di memori proses Node.js tunggal; pertimbangkan worker terpisah jika melakukan penskalaan horizontal multi-instance.

## 4. Rute & Endpoint System Atlas

- **Frontend Routes**: `/system-atlas` dan `/system-atlas/:section` (15 seksi `00`–`14`, pencarian global instan, graf arsitektur interaktif, kalkulator Change Impact, ERD Drizzle, dan ekspor `.md`/`.json`).
- **Backend Endpoints** (`/api/system-atlas/*`, seluruhnya dilindungi `requireAuth`):
  - `GET /api/system-atlas/snapshot`
  - `POST /api/system-atlas/sync`
  - `GET /api/system-atlas/overview`
  - `GET /api/system-atlas/modules` & `GET /api/system-atlas/modules/:moduleId`
  - `GET /api/system-atlas/dependencies/impact/:componentId`
  - `POST /api/system-atlas/annotations`
  - `GET /api/system-atlas/export?format=md|json`
