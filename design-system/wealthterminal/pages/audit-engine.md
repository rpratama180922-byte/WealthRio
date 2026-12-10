# Page Rules: Universal Web System Audit Engine (`/system-audit`)

- **Rujukan Induk:** `MASTER.md`
- **Pengecualian Terdokumentasi atas `MASTER.md`:**
  1. **Telemetry & Log Diizinkan:** Berbeda dengan halaman investasi pengguna biasa, halaman `/system-audit` (dan `/data-center`) secara sah menampilkan *Live Execution Terminal Log*, durasi eksekusi (`ms`), stack detector, dan ringkasan kesiapan produksi sebagai fungsi inti alat audit teknis.
  2. **Status Kejujuran Sistem:** Status `BLOCKED` (ketika Chromium/CLI eksternal absen) dan `NOT_TESTED` wajib selalu ditampilkan eksplisit menggunakan `StatusTextBadge` dan tidak boleh disamarkan sebagai `PASS`.
  3. **Kontrol Akordion:** Seluruh baris modul, daftar temuan, dan 18 bagian laporan wajib menyertakan `aria-expanded` pada tombol pembukanya.
