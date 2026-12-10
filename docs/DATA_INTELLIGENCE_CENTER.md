# WealthRio — Institutional Data Intelligence Center

## 1. Initial Repository Audit & Gap Analysis

Before designing and implementing the **Institutional Data Intelligence Center**, a full inspection of the WealthRio database schema, API routes, ingestion services, and client modules identified the following baseline state:

| Area | Classification | Findings & Action Taken |
|---|---|---|
| Canonical Market & Financial Tables (`assets`, `market_prices`, `market_bars`, `financial_statements`, `financial_ratios`) | **Existing & Reusable** | Retained as canonical PostgreSQL tables in `src/db/schema.ts` rather than creating duplicate price/statement stores. |
| Drizzle ORM + Dual Persistence (`src/db/index.ts`, `src/db/mockDb.ts`) | **Existing & Incomplete** | Added 14 new governance tables in `src/db/schema.ts`, generated `drizzle/0004_data_intelligence_center.sql`, registered all new + 4 previously missing tables in `mockDb.ts`, and added relational operators (`<=`, `>=`, `<`, `>`, `!=`) plus `mockDb.transaction(...)`. |
| Market Data Feed Validation (`src/services/marketData/validation.ts`) | **Existing & Incomplete** | Kept existing feed checks and introduced shared institutional quarantine rules (`qualityEngine.ts`), preventing `INVALID` / `QUARANTINED` rows from entering `market_prices`. |
| Duplicated Daily OHLCV Stores (`market_prices` vs `market_bars`) | **Duplicated / Conflicting** | Built **Submodule 10 (Data Reconciliation Center)** to continuously reconcile `market_prices` against `market_bars` and surface deviations across consuming modules. |
| Point-in-Time Anti-Lookahead Ledger | **Missing** | Created `data_point_in_time_versions` and `filterPointInTimeRecords(asOf)` enforcing strict `availableAt <= asOf` filtering for backtesting and statement queries. |
| Backward Corporate Action Factor Engine | **Missing** | Implemented deterministic multi-event adjustment (`STOCK_SPLIT`, `REVERSE_SPLIT`, `CASH_DIVIDEND`, `STOCK_DIVIDEND`, `BONUS_SHARES`, `RIGHTS_ISSUE` TERP) in `corporateActionEngine.ts` while preserving unadjusted raw OHLCV series. |
| End-to-End Lineage, Freshness SLAs & Field Revision Audit | **Missing** | Added `data_lineage_records`, `dataset_registry`, `dataset_versions`, and `data_revision_history`. |
| Verified Backup Snapshots & DR Restore Testing | **Missing** | Implemented `backupRecoveryService.ts` creating SHA-256 sealed logical snapshots and non-destructive schema/checksum verification runs, explicitly distinguishing `POSTGRESQL` vs `MOCK_MEMORY`. |
| Dataset-Level RBAC & Governance Policies | **Missing** | Added `data_access_policies` enforcing scope checks (`READ`, `INGEST`, `EXPORT`, `QUARANTINE_RESOLVE`, `BACKUP_RESTORE`, `POLICY_ADMIN`) and `audit_logs` tracking. |

---

## 2. Seventeen-Submodule Architecture (`/data-intelligence/:submodule`)

All 17 submodules are mounted under the dedicated navigation group **`INSTITUTIONAL DATA INTELLIGENCE CENTER`** in the terminal sidebar and powered by `/api/v1/data-center/*`:

1. `01` **Data Operations Overview** (`overview`) — Executive 6-KPI telemetry, pipeline status stages, freshness SLA table, quarantine exceptions rail, and dataset provenance explorer.
2. `02` **Data Source Registry** (`sources`) — Central catalog of providers, coverage, historical bounds, license restrictions, and credential-free integration configs.
3. `03` **Market Data Provider Management** (`providers`) — Priority ordering (`P1..Pn`), fallback feed routing, enable/disable toggles, and zero fabricated data policy.
4. `04` **Financial Statement Repository** (`financial-statements`) — Income statement, balance sheet, and cash flow repository with publication date gating and audited restatement submission (`Assets = L + E` guard).
5. `05` **Historical OHLCV Repository** (`historical-ohlcv`) — Raw unadjusted OHLCV alongside corporate-action-adjusted price/volume series and cumulative adjustment factors.
6. `06` **Intraday Data Repository** (`intraday`) — Session bar storage (`intraday_prices`) without synthetic tick fabrication.
7. `07` **Corporate Action Adjustment Engine** (`corporate-actions`) — Preview and persistent application of splits, reverse splits, dividends, bonus shares, and TERP rights issues.
8. `08` **Data Normalization Engine** (`normalization`) — Canonical `.JK` ticker stripping, ISO date normalization, currency standardization, and schema validation preview.
9. `09` **Data Quality & Validation** (`quality`) — Configurable rules (`VALID`, `WARNING`, `INVALID`, `STALE`, `QUARANTINED`), toggle controls, and governance officer quarantine resolution queue.
10. `10` **Data Reconciliation Center** (`reconciliation`) — Cross-source verification between canonical `market_prices` and Quant Lab `market_bars` with configurable `%` tolerance.
11. `11` **Point-in-Time Data Management** (`point-in-time`) — Interactive time-travel query proving strict `availableAt <= asOf` filtering and blocked future count reporting.
12. `12` **Data Lineage & Provenance** (`lineage`) — Source-to-canonical-to-consumer DAG chains with SHA-256 integrity digests.
13. `13` **Data Freshness Monitoring** (`freshness`) — Live classification (`REAL_TIME`, `DELAYED`, `RECENTLY_UPDATED`, `STALE`, `UNAVAILABLE`) and editable SLA thresholds.
14. `14` **Data Revision History** (`revisions`) — Immutable field-level restatement and corporate action factor audit ledger.
15. `15` **Data Import & Export** (`import-export`) — Quarantine-gated JSON OHLCV batch ingestion plus CSV injection-sanitized downloads.
16. `16` **Data Backup & Recovery** (`backup-recovery`) — Logical snapshot generator, SHA-256 verification seal, non-destructive restore integrity tests, and DR CLI runbook.
17. `17` **Data Access Governance** (`access-governance`) — Role-based permission scopes (`INSTITUTIONAL_ADMIN`, `QUANT_RESEARCHER`, `PORTFOLIO_ANALYST`, `VIEWER`), PII masking toggles, and strict audit policies.

---

## 3. Data Pipeline & Lineage Architecture

```mermaid
flowchart LR
  SRC["01 External / Internal Sources<br/>(IDX, Yahoo .JK, CSV/JSON)"] --> NORM["02 Normalization Engine<br/>(Ticker, ISO Date, Currency)"]
  NORM --> QGATE{"03 Quality & Quarantine Gate<br/>(OHLC Envelope, +Price, No Dupes)"}
  QGATE -- "QUARANTINED / INVALID" --> QQUEUE["Quarantine Queue<br/>(data_quality_results)"]
  QGATE -- "VALID / WARNING" --> CA["04 Corporate Action Engine<br/>(Splits, Dividends, TERP)"]
  CA --> CANON["05 Canonical PostgreSQL Tables<br/>(market_prices, financial_statements)"]
  CANON --> PIT["06 Point-in-Time Ledger<br/>(availableAt <= asOf)"]
  PIT --> CONS["07 Consuming Modules<br/>(Markets, Quant Lab, Intelligence, Risk, Reports)"]
  CANON --> RECON["Cross-Source Reconciliation<br/>(market_prices vs market_bars)"]
  CANON --> BKP["SHA-256 Backup & Restore Verify<br/>(.data/backups + pg_dump DR)"]
```

---

## 4. Database Schema Additions (`drizzle/0004_data_intelligence_center.sql`)

Fourteen normalized governance tables added in Section 15 of `src/db/schema.ts`:
- `data_sources`, `dataset_registry`, `dataset_versions`
- `data_ingestion_jobs`, `data_quality_rules`, `data_quality_results`
- `data_reconciliation_runs`, `data_point_in_time_versions`, `data_revision_history`
- `data_lineage_records`, `corporate_action_adjustments`, `data_access_policies`
- `backup_records`, `recovery_test_records`

---

## 5. Disaster Recovery (DR) Runbook

- **RPO Target**: 60 minutes (scheduled snapshots or pre-release captures).
- **RTO Target**: 15 minutes for verified logical snapshot restoration.
- **Honest Runtime Storage Behavior**:
  - When `DATABASE_URL` or `SQL_HOST` is configured, backups snapshot live PostgreSQL tables via Drizzle and report `storageBackend = POSTGRESQL`.
  - When running in local/sandbox preview without PostgreSQL credentials, the engine transparently labels snapshots as `storageBackend = MOCK_MEMORY` and warns operators that production PostgreSQL DR requires configuring `DATABASE_URL` / `SQL_HOST`.
- **Production PostgreSQL Commands**:
  ```bash
  # Create binary custom-format PostgreSQL dump
  pg_dump --format=custom --no-owner --file=wealthrio_$(date +%Y%m%d).dump "$DATABASE_URL"

  # Verify archive integrity and migrate governance schema before restore
  pg_restore --list wealthrio_backup.dump
  psql "$DATABASE_URL" -f drizzle/0004_data_intelligence_center.sql
  ```

---

## 6. Authoritative API Endpoints (`/api/v1/data-center`)

| Method & Path | Purpose | Auth / RBAC |
|---|---|---|
| `GET /overview` | Unified dashboard KPIs, sources, datasets, jobs, rules, findings & revisions | `optionalAuth` |
| `GET /sources`, `POST /sources`, `PATCH /sources/:sourceCode` | Manage provider registry, priority & fallback | `optionalAuth` / `requireAuth` |
| `GET /datasets` | Governed dataset catalog & immutable version hashes | `optionalAuth` |
| `GET /financial-statements/:symbol` | Canonical 3-statement data + PiT versions (`?asOf=`) | `optionalAuth` |
| `POST /financial-statements/revision` | Quality-gated restatement ingestion + revision diff log | `requireAuth` |
| `GET /ohlcv/:symbol` | Raw + backward corporate-action-adjusted daily bars | `optionalAuth` |
| `GET /intraday` | Intraday bars repository | `optionalAuth` |
| `POST /corporate-actions/adjust` | Preview or persist split/dividend/bonus/TERP adjustment | `requireAuth` |
| `POST /normalize/preview` | Dry-run normalization & OHLC validation sandbox | `optionalAuth` |
| `GET /quality`, `PATCH /quality/rules/:ruleCode` | Inspect & toggle validation rules | `optionalAuth` / `requireAuth` |
| `PATCH /quality/results/:id/resolve` | Resolve quarantined findings | `requireAuth` + `QUARANTINE_RESOLVE` |
| `GET /reconciliation`, `POST /reconciliation/run` | Cross-source reconciliation engine | `optionalAuth` / `requireAuth` |
| `GET /point-in-time/query` | Strict `availableAt <= asOf` anti-lookahead query | `optionalAuth` |
| `GET /lineage`, `GET /revisions` | End-to-end lineage chains & field revision history | `optionalAuth` |
| `GET /freshness`, `PATCH /freshness/:datasetCode` | Freshness SLA monitoring & thresholds | `optionalAuth` / `requireAuth` |
| `POST /import`, `GET /export` | Quarantine-gated OHLCV ingest & CSV/JSON export | `requireAuth` + `INGEST` / `EXPORT` |
| `GET /backups`, `POST /backups`, `POST /backups/:id/restore-test` | Backup snapshots & SHA-256 restore integrity tests | `requireAuth` + `BACKUP_RESTORE` |
| `GET /access-policies`, `PUT /access-policies/:policyCode` | Manage RBAC dataset policies & PII masking | `requireAuth` + `POLICY_ADMIN` |
