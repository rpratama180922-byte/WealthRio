# Arsitektur Sistem WealthRio Phase 3

## 1. Lapisan Data & Skema (PostgreSQL / Drizzle ORM + In-Memory Mock Fallback)

15 tabel baru ditambahkan ke `/src/db/schema.ts`, `/drizzle/0003_phase3_tables.sql`, dan `/src/db/mockDb.ts`:

- **M02 Digital Twin**: `digital_twins`, `digital_twin_snapshots`, `digital_twin_scenarios`
- **M03 Knowledge Graph**: `knowledge_nodes`, `knowledge_edges`
- **M04 Research Assistant**: `research_workflows`, `research_executions`
- **M05 Decision Attribution**: `investment_decisions`, `decision_revisions`
- **M06 Risk Surveillance**: `surveillance_thresholds`, `surveillance_alerts`
- **M07 Model Registry**: `model_registry_entries`
- **M08 Reporting**: `institutional_report_runs`
- **M09 & M10 Orchestration & Learning**: `intelligence_pipeline_runs`, `learning_feedback_items`

## 2. Mesin Domain Deterministik (`/src/lib/phase3/`)

1. **`digitalTwinEngine.ts` (M02)**
   - Mengomposisi mesin Phase 1 (`computeCapmWacc`, `buildIntegratedThreeStatementModel`, `evaluateCompanyMoatAndFiveForces`) dan Phase 2 (`computeCorrelatedStressAndMacroTransmission`).
   - Membedakan mode estimasi `DETERMINISTIC` (`BASE`, `BULL`, `BEAR`, `USER_DEFINED`) dan `STATISTICAL` (`HISTORICAL_ANALOGUE`, `SEVERE_STRESS`), serta menghitung analisis sensitivitas tornado dan hash parameter reproduktif (`dt-...`).
2. **`knowledgeGraphEngine.ts` (M03)**
   - Memelihara 19 tipe entitas dan 22 tipe relasi dengan atribut provenance (`sourceRef`, `evidence`, `confidence`, `verificationStatus`, `causationType`) serta validitas temporal (`validFrom`, `validTo`, `status`).
   - Menjamin fakta historis (`HISTORICAL`) tetap muncul pada kueri *point-in-time* sesuai jendela waktunya sementara `INVALIDATED` dikecualikan kecuali diminta secara eksplisit (`includeHistorical: true`).
3. **`researchAssistantEngine.ts` (M04)**
   - Firewall `sanitizeRetrievedEvidence()` mendeteksi serta menetralkan pola prompt-injection dan tag HTML/skrip berbahaya sebelum masuk ke proses sintesis.
   - Menghasilkan 15 bagian laporan terstruktur dengan pemisahan epistemik dan rubrik skor keyakinan terbuka (`TINGGI`, `SEDANG`, `RENDAH`).
4. **`decisionAttributionEngine.ts` (M05)**
   - Menjaga transisi status berurutan, menghasilkan hash SHA-256 immutable untuk snapshot awal saat keputusan disetujui/diaktifkan, menghitung atribusi 5 dimensi (kuantitatif, kualitas asumsi, eksekusi proses, kualitas hasil, klasifikasi kuadran), serta menghitung skor komposit 7 dimensi dengan bobot yang dapat dikonfigurasi.
5. **`riskSurveillanceEngine.ts` (M06)**
   - Menjalankan 4 detektor anomali independen (Rolling Z-Score, Robust MAD Z-Score, EWMA Volatility Spike, Mean-Shift Change-Point) dan membentuk prospek drawdown probabilistik dengan penafian risiko eksplisit.
6. **`modelGovernanceAndLearning.ts` (M07, M08, M10)**
   - Mendefinisikan katalog awal 18 model (masing-masing dengan 16 field Model Card lengkap), engine validasi spesifik per tipe model, builder laporan HTML dengan escaping XSS ketat, serta generator rekomendasi pembelajaran 12 kategori kesalahan.

## 3. Lapisan API & Antarmuka

- **Backend**: `/src/server/routes/phase3.ts` terpasang di `/server.ts`, seluruhnya dilindungi middleware `requireAuth` serta validasi payload `zod`.
- **Frontend**: 6 halaman baru di `/src/pages/phase3/` ditambah peningkatan `/src/pages/DecisionIntelligencePage.tsx` (M01 + M05) dan `/src/pages/WorkspaceToolsPages.tsx` (M08), seluruhnya di-lazy-load di `/src/App.tsx` dengan navigasi khusus pada sidebar grup **Intelijen Keputusan (Phase 3)**.
