# Page Rules: Portfolio & Holdings (`/portfolio`, `/holdings`, `/watchlist`)

- **Rujukan Induk:** `MASTER.md`
- **Dominan Bisnis:** Pencatatan ledger transaksi BEI (unit Lot = 100 lembar), biaya broker beli/jual + pajak dividen RDN, serta pemantauan alokasi dan P/L *realized/unrealized*.
- **Aturan Khusus (Page Extensions):**
  1. `TransactionModal` wajib menyediakan kalkulasi estimasi *gross*, biaya sekuritas otomatis, dan pemblokiran penutupan `Escape` / klik backdrop selama `submitting === true`.
  2. Tabel kepemilikan (`Holdings`) harus menempelkan kolom Ticker (`.wt-sticky-col`) saat digulir horizontal di mobile, serta memformat seluruh nominal dengan `formatIDR` / `formatCompactIDR` + `tabular-nums`.
  3. Setiap input harga/lot numerik wajib mempertahankan `aria-label` deskriptif dan perataan kanan.
