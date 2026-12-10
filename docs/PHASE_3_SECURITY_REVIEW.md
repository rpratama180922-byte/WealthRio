# Tinjauan Keamanan Phase 3 — Security Review

**Status Kesiapan**: `READY WITH LIMITATIONS` (Siap dengan batasan pengembangan yang didokumentasikan secara eksplisit).

## 1. Kontrol Keamanan yang Terpasang

1. **Autentikasi & Isolasi Lintas-Pengguna**
   - Seluruh endpoint `/api/intelligence/*`, `/api/digital-twins/*`, `/api/knowledge-graph/*`, `/api/research-*`, `/api/decisions/*`, `/api/surveillance/*`, `/api/model-registry/*`, `/api/reports/institutional`, `/api/orchestration/*`, dan `/api/learning-feedback/*` melewati middleware `requireAuth`.
   - Permintaan tanpa kredensial mengembalikan `401 Unauthorized` (terverifikasi pada suite uji `src/server/phase3.test.ts`).
   - Query dan mutasi keputusan (`M05`), skenario digital twin (`M02`), alert (`M06`), dan pembelajaran (`M10`) memfilter berdasarkan `eq(..., req.user.uid)` sehingga pengguna lain tidak dapat mengakses atau memodifikasi catatan milik pengguna berbeda.
2. **Firewall Prompt-Injection (`M04`)**
   - Input catatan eksternal pada `POST /api/research-assistant/execute` disanitasi oleh `sanitizeRetrievedEvidence()` sebelum dirangkai ke laporan atau prompt Gemini: mendeteksi perintah eskalasi/bypass instruksi (`ignore all previous instructions`, `system:`, `execute auto-buy`) serta menghapus tag `<script>` / markup berbahaya.
3. **Integritas Snapshot Keputusan (`M05`)**
   - Snapshot harga, valuasi intrinsik, rasio fundamental, dan versi model saat entry di-hash deterministik (`snap-...`) dan tidak ditimpa saat revisi ditambahkan ke `decision_revisions`.
4. **Pencegahan XSS pada Ekspor Laporan (`M08`)**
   - `buildInstitutionalReportHtml()` melakukan HTML-escaping penuh terhadap judul, heading, isi, sumber, dan peringatan sebelum file diunduh atau dirender.
5. **Tata Kelola AI (`M10`)**
   - Tidak ada jalur kode yang mengizinkan LLM mengubah bobot model, asumsi WACC/DCF, atau status siklus hidup `model_registry_entries` secara otomatis tanpa panggilan HTTP terautentikasi oleh analis.

## 2. Batasan & Persyaratan Produksi

- **Mode `REQUIRE_STRICT_AUTH=false` (Pengembangan / Preview)**: Untuk memfasilitasi penggunaan workspace lokal tanpa login Firebase OAuth, middleware autentikasi saat ini menerima header `X-Workspace-User` apabila token Bearer Firebase tidak dikirim dan `REQUIRE_STRICT_AUTH` bernilai `false`. **Rekomendasi Produksi**: Wajib menyetel `REQUIRE_STRICT_AUTH=true` pada environment deployment agar setiap permintaan memverifikasi Firebase ID Token JWT asli.
- **Kunci `GEMINI_API_KEY` Opsional**: Apabila `GEMINI_API_KEY` tidak dikonfigurasi atau ditolak penyedia eksternal, `M04` secara aman melakukan fallback ke sintesis deterministik lokal berbasis data fundamental & valuasi yang tervalidasi sehingga tidak menimbulkan kegagalan 503 atau halusinasi tanpa dasar data.
