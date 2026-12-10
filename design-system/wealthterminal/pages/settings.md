# Page Rules: Settings (`/settings`)

- **Rujukan Induk:** `MASTER.md`
- **Dominan Bisnis:** Konfigurasi tampilan terminal (`theme`, `density`, `fontScale`, `surface`), tarif broker/pajak default BEI, preset strategi, dan pengaturan notifikasi alert real-time.
- **Aturan Khusus (Page Extensions):**
  1. Perubahan tema (`light`/`dark`), kepadatan (`compact`/`default`/`comfortable`), dan skala huruf (`small`/`medium`/`large`) wajib langsung memutakhirkan atribut pada elemen `<html>` (`class="dark"`, `data-density`, `data-font-scale`, `data-surface`) agar konsisten dengan token Layer 2.
  2. Seluruh tombol sakelar (`Switch` / segmented selector) harus memiliki label teks atau `aria-label` eksplisit serta status `aria-checked` / `aria-pressed` yang jelas.
  3. Zona aksi destruktif (reset data/preferensi) wajib dipisahkan secara visual dengan batas bahaya dan konfirmasi sadar tanpa menggunakan `window.alert`.
