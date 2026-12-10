# Page Rules: Markets, Screener & Sectors (`/markets`, `/stocks`, `/screener`, `/sectors`)

- **Rujukan Induk:** `MASTER.md`
- **Aturan Khusus:**
  1. **Screener Filter Bar:** Setiap `<select>` dan `<input>` wajib membawa `aria-label` eksplisit karena tata letak kompak tidak menampilkan label teks terpisah di atas setiap dropdown.
  2. **Tabel Lebar Multi-Kolom:** Kolom pertama (`Emiten` / `Symbol`) wajib memakai `.wt-sticky-col` agar tetap terlihat pada layar `< 1024px`.
  3. **Kontras Tautan Ticker:** Di tema gelap, tautan emiten wajib memakai `dark:text-[#8D9BFF]` (bukan `#6C7CFF`).
