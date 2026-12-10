# Checklist Implementasi WealthRio Phase 3 — Institutional-Grade Investment Decision Intelligence

Dokumen ini mencatat status terverifikasi setiap modul, batasan, jaminan tata kelola, dan integrasi Phase 3 pada WealthTerminal / WealthRio.

## Ringkasan Eksekutif (§27.2 Matrix)

| Kode | Nama Modul | Status | Rute UI / Endpoint API | Keterangan & Batasan |
| --- | --- | --- | --- | --- |
| **M01** | Decision Workspace, Multi-Domain Overview & Watchlist | `TERPASANG` | `/decision-hub`, `GET /api/intelligence/overview` | Menyajikan ringkasan 5 domain aktif, watchlist riset, dan ruang kerja keputusan terstruktur 8 langkah + 8 alternatif aksi. |
| **M02** | Advanced Digital Twin & Scenario Intelligence Engine | `TERPASANG` | `/digital-twin`, `/api/digital-twins/*` | Menggunakan `computeCapmWacc`, `buildIntegratedThreeStatementModel`, dan `computeCorrelatedStressAndMacroTransmission`; mendukung 6 skenario & sensitivitas tornado. |
| **M03** | Institutional Investment Knowledge Graph | `TERPASANG` | `/knowledge-graph`, `/api/knowledge-graph/*` | Mendukung 19 tipe entitas, 22 tipe relasi, provenance penuh, validitas temporal (`validFrom`/`validTo`), serta penelusuran BFS 1–4 hop. |
| **M04** | Autonomous Institutional Research Assistant + Firewall | `TERPASANG DENGAN KETERBATASAN` | `/research-assistant`, `/api/research-workflows`, `/api/research-assistant/execute` | 10 template workflow riset, 15 bagian laporan terstruktur, rubrik keyakinan terbuka, & firewall sanitasi prompt injection aktif. Sintesis LLM opsional via `GEMINI_API_KEY`; otomatis fallback ke mesin deterministik bila kunci API tidak dikonfigurasi. |
| **M05** | Immutable Decision Attribution Ledger & 7-Dim Scorecard | `TERPASANG` | `/decision-hub` (Tab Ledger & Scorecard), `/api/decisions/*` | Guardrail transisi status ketat (`DRAFT -> READY_FOR_REVIEW -> APPROVED -> ACTIVE -> CLOSED -> ARCHIVED`), SHA-256 snapshot immutable, atribusi 5 dimensi, & scorecard berbobot 7 dimensi. |
| **M06** | Predictive Risk Surveillance & Anomaly Detectors | `TERPASANG` | `/risk-surveillance`, `/api/surveillance/*` | 4 detektor statistik (Rolling Z-Score, Robust MAD Z-Score, EWMA Volatility, Mean-Shift Change-Point), threshold kustom, alert acknowledgement, & proyeksi drawdown probabilistik. |
| **M07** | Model Risk Management (MRM) & 18-Model Registry | `TERPASANG` | `/model-registry`, `/api/model-registry/*` | Menginventarisasi 18 model dengan 16 field Model Card, engine validasi per kategori, serta status siklus hidup (`APPROVED`, `EXPERIMENTAL`, `DEGRADED`, `RETIRED`). |
| **M08** | Multi-Module Institutional Reporting | `TERPASANG` | `/reports`, `/api/reports/institutional` | 7 tipe laporan institusional dengan pemilihan bagian dinamis, peringatan bagian yang belum tersedia, & ekspor PDF, XLSX, CSV, JSON, dan HTML ter-escape. |
| **M09** | Cross-Module Intelligence Orchestration | `TERPASANG` | `/learning-feedback`, `/api/orchestration/run` | Mengorkestrasi pipeline M02 -> M03 -> M04 -> M06 -> M07 secara berurutan dengan jejak durasi dan status setiap tahap. |
| **M10** | Continuous Learning Feedback Approval Loop | `TERPASANG` | `/learning-feedback`, `/api/learning-feedback/*` | Klasifikasi 12 taksonomi kesalahan; rekomendasi pembelajaran tidak pernah mengubah parameter model atau asumsi secara otomatis tanpa persetujuan eksplisit analis. |

## Jaminan Tata Kelola & Keamanan Domain

- **Tidak Ada Auto-Trading**: Seluruh modul Phase 3 hanya menghasilkan rekomendasi riset, analisis skenario, dan catatan keputusan (`HOLD`, `WATCHLIST`, `PROCEED`, dll.) tanpa eksekusi order broker otomatis.
- **Tidak Ada Mutasi Otomatis oleh AI**: `M10` hanya membuat antrean rekomendasi dengan status `PENDING_APPROVAL`; perubahan model wajib melalui persetujuan analis dan pencatatan pada `M07`.
- **Auth & Isolasi Data (`TERPASANG DENGAN KETERBATASAN`)**: Rute Phase 3 menerapkan middleware `requireAuth` serta isolasi lintas-pengguna (`userId`). Dalam mode pengembangan (`REQUIRE_STRICT_AUTH=false`), aplikasi menerima header `X-Workspace-User` sebagai kenyamanan lokal tanpa token Firebase ID; mode produksi penuh wajib menyetel `REQUIRE_STRICT_AUTH=true`.
- **Persistence Fallback**: Apabila `DATABASE_URL` / Cloud SQL belum aktif di lingkungan eksekusi, `src/db/mockDb.ts` menyediakan penyimpanan in-memory yang mendaftarkan seluruh 15 tabel Phase 3 (`digitalTwins`, `knowledgeNodes`, `investmentDecisions`, dll.) sehingga pengujian lokal tetap berjalan deterministik, namun data tidak bertahan lintas restart server kecuali PostgreSQL/Cloud SQL dikonfigurasi.
