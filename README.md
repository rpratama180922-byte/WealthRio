# WealthRio (WealthTerminal IDX) — System Documentation & Financial Learning Hub

> **Institutional-Grade Indonesian Equity (IDX / BEI), Portfolio Ledger, Quantitative Analytics, Backtesting & AI Financial Intelligence System**

Welcome to the complete technical documentation and multidisciplinary financial learning curriculum for **WealthRio** (codebase service name: `WealthTerminal`, package `wealthterminal-idx`, imported from `rpratama180922-byte/WEALTHMANAGEMENT22`). Every architecture diagram, database entity, API contract, mathematical formula, quantitative algorithm, and learning exercise in this suite has been verified directly against the actual TypeScript, React, Express, Drizzle ORM, PostgreSQL, and Python source files in this repository.

---

## System Identity & Verified Capabilities

- **Target Market**: Indonesia Stock Exchange (IDX / Bursa Efek Indonesia), trading in `IDR` with 100-share board lots, `Asia/Jakarta` timestamps, and IDX-specific brokerage commission, `0.1%` final sales tax (*PPh Final*), and `10%` dividend tax defaults.
- **Frontend**: React 19 + TypeScript + Vite 6 + Tailwind CSS 4 SPA (`26` router paths, `13` page modules, `22` sidebar links, adaptive 4-tab + drawer mobile navigation), pairing **TradingView Lightweight Charts v5**, **Apache ECharts**, **Recharts**, and **D3.js** treemaps.
- **Backend**: Node.js + Express 4 (`server.ts`) with REST routes (`/api/*`), WebSocket push (`/ws/notifications`), Python 3 subprocess execution (`python/backtester.py`), and Gemini AI SDK (`@google/genai`) with Google Search Grounding + Google News RSS.
- **Database & Failover**: PostgreSQL (`pg` + Drizzle ORM) defining **72 `pgTable` schemas**, `2` analytical SQL views, and Row-Level Security (`RLS`) policies across `6` user-scoped tables — backed by a transparent JSON file failover (`src/db/mockDb.ts`) whenever PostgreSQL is unavailable.
- **Quantitative & Wealth Engines**: Multi-method ledger reconciliation (`AVG_COST` / `FIFO`, `XIRR`, `TWR`, `CAGR`), `18` technical indicators, DCF / Reverse DCF / Gordon & Two-Stage DDM / APV / Owner Earnings / Residual Income / Graham valuation models, Piotroski F-Score / Altman Z-Score / Magic Formula, Econometrics (`JB`, `ADF`, `ACF/PACF`, `OLS`, `GARCH(1,1)`, `PCA`), Stochastic SDEs (`GBM`, `ABM`, `OU`, `Vasicek`, `Merton Jump`, `Heston`), Markowitz / Risk Parity / Black-Litterman optimization, Euler Component VaR, Brinson-Fachler attribution, SBN / Fixed Income & Black-Scholes / CRR Options pricing, and both **AI LLM** and **Deterministic Rule-Based** narrative advisors.

---

## Complete Documentation & Curriculum Index

### Phase 1 & 2 — Audit, Feature Classification & Architecture

| # | Document | Focus | Link |
|---|---|---|---|
| 1 | **Repository Audit** | Complete directory, page, menu, chart, function, API, DB, Python, AI, and export audit | [`docs/REPOSITORY_AUDIT.md`](./docs/REPOSITORY_AUDIT.md) |
| 2 | **Feature Inventory** | Every verified feature & subfeature classified by implementation status (`Fully implemented` .. `Mock/Simulated`) | [`docs/FEATURE_INVENTORY.md`](./docs/FEATURE_INVENTORY.md) |
| 3 | **System Architecture** | Frontend, Backend, API, DB, Ingestion, Python, AI, Auth, Deployment & **7 Mermaid Diagrams** | [`docs/SYSTEM_ARCHITECTURE.md`](./docs/SYSTEM_ARCHITECTURE.md) |

### Data, Persistence, APIs & Formulas (Reference Specifications)

| # | Document | Focus | Link |
|---|---|---|---|
| 4 | **Data Architecture** | Yahoo Finance IDX ingestion, fundamentals timeseries FX conversion, `Asia/Jakarta` normalization, validation & quality audit | [`docs/DATA_ARCHITECTURE.md`](./docs/DATA_ARCHITECTURE.md) |
| 5 | **Database Reference** | All **72** `pgTable` definitions, `2` SQL views, RLS policies, `NUMERIC` precision & `mockDb` behavior | [`docs/DATABASE_REFERENCE.md`](./docs/DATABASE_REFERENCE.md) |
| 6 | **API Reference** | All Express REST endpoints (`/api/health`, `/api/workspace`, `/api/market`, `/api/portfolios`, `/api/quant`, `/api/ai`) & `/ws/notifications` | [`docs/API_REFERENCE.md`](./docs/API_REFERENCE.md) |
| 7 | **Formula Reference** | Complete mathematical equations, variables, units & exact file/function mappings across all engines | [`docs/FORMULA_REFERENCE.md`](./docs/FORMULA_REFERENCE.md) |

### Phase 3, 4, 5, 6 & 7 — Multidisciplinary Learning System

| # | Document | Focus | Link |
|---|---|---|---|
| 8 | **Feature Learning Manual** | Every verified feature in A–H pedagogical depth (Overview, Theory, Math, Code, IDX Example, Interpretation, Limits, Exercises) | [`docs/FEATURE_LEARNING_MANUAL.md`](./docs/FEATURE_LEARNING_MANUAL.md) |
| 9 | **Financial Theory Curriculum** | All 20 finance, quant, risk, macro & AI topics mapped strictly to verified features | [`docs/FINANCIAL_THEORY.md`](./docs/FINANCIAL_THEORY.md) |
| 10 | **Quantitative Analysis Guide** | Indicators, Econometrics (`JB`, `ADF`, `GARCH`, `PCA`), Stochastic SDEs, Experimental Lab, Block Bootstrap MC | [`docs/QUANTITATIVE_ANALYSIS.md`](./docs/QUANTITATIVE_ANALYSIS.md) |
| 11 | **Backtesting Manual** | `python/backtester.py` + `POST /api/backtest/run`: IDX 100-lot rounding, taxes/fees, slippage, look-ahead & `ratioMap` caveats | [`docs/BACKTESTING_MANUAL.md`](./docs/BACKTESTING_MANUAL.md) |
| 12 | **Risk Management Manual** | Historical/Parametric/MC VaR, CVaR, Euler Decomposition, Liquidity ADV Exit, 6 Stress Scenarios, IPS & Alerts | [`docs/RISK_MANAGEMENT.md`](./docs/RISK_MANAGEMENT.md) |
| 13 | **AI Financial Intelligence** | Gemini (`gemini-4-hydrogen` / `gemini-3.1-flash-lite`) Grounded Briefs & Copilot vs. Deterministic Rule-Based Narratives | [`docs/AI_FINANCIAL_INTELLIGENCE.md`](./docs/AI_FINANCIAL_INTELLIGENCE.md) |

### Phase 8 — Glossary, Practice & Capstone

| # | Document | Focus | Link |
|---|---|---|---|
| 14 | **Financial & Technical Glossary** | Authoritative bilingual (EN/ID/IDX) terminology cross-referenced to terminal modules | [`docs/GLOSSARY.md`](./docs/GLOSSARY.md) |
| 15 | **Practical Exercises** | Progressive Levels 1–5 quantitative, valuation, portfolio & backtesting exercises with worked IDX keys | [`docs/PRACTICAL_EXERCISES.md`](./docs/PRACTICAL_EXERCISES.md) |
| 16 | **Capstone Final Project** | Level 5 end-to-end Indonesian Equity Portfolio Mandate integrating all platform modules | [`docs/FINAL_PROJECT.md`](./docs/FINAL_PROJECT.md) |

---

## Verified Quick-Start Commands (`package.json`)

```bash
npm install               # Install Node/TypeScript & Electron dependencies
npm run dev               # Start Express + Vite web dev server on port 3000 via tsx server.ts
npm run lint              # Run TypeScript static typecheck (tsc --noEmit)
npm run build             # Build production Vite client bundle into dist/
npm run build:server      # Bundle Express backend into dist-electron/server.mjs for desktop packaging
npm run start             # Run production Express web server (node server.ts)
npm run electron:dev      # Start web dev server + launch Electron Desktop in development mode
npm run electron          # Launch Electron Desktop using built production bundle (dist/ + dist-electron/)
npm run electron:build    # Build web + embedded server + package installer for current OS
npm run electron:build:win   # Package Windows NSIS installer + Portable executable
npm run electron:build:mac   # Package macOS DMG + ZIP
npm run electron:build:linux # Package Linux AppImage + DEB
npm run electron:publish  # Build & publish installer + auto-update metadata to GitHub Releases
```

---

## Desktop Application Architecture (Electron + GitHub Auto-Update)

WealthRio runs natively as a cross-platform Desktop Application (Windows, macOS, Linux) powered by **Electron**, **electron-builder**, and **electron-updater** while keeping 100% of the existing web features, UI, routing, Python Quant Engine, and database layers intact.

### Desktop Directory Structure

- `electron/main.js` — Main Process: single-instance lock, hardened `BrowserWindow`, embedded local Express backend via `utilityProcess.fork` on loopback `127.0.0.1`, navigation/popup restrictions, offline fallback screen, and graceful shutdown.
- `electron/preload.js` — Sandboxed Preload script (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) exposing controlled `window.desktopAPI` via `contextBridge` with memory-safe listener cleanup.
- `electron/ipc-handlers.js` — Origin-validated IPC handlers (`app:get-version`, `app:get-info`, `updater:*`, `backend:*`, allowlisted `app:open-external`).
- `electron/menu.js` — Native `File`, `Edit`, `View`, and `Help` (`Check for Updates`, `View Changelog`, `About Application`, `Visit GitHub Repository`) menus.
- `electron/updater.js` — GitHub Releases update service using `electron-updater` with explicit user confirmation (`autoDownload: false`, `autoInstallOnAppQuit: false`), real-time download progress, cancellation (`CancellationToken`), and offline-safe error handling.
- `scripts/build-server.mjs` — Bundles `server.ts` into `dist-electron/server.mjs` + `dist-electron/build-meta.json` using `esbuild`.
- `electron-builder.yml` — Multi-platform packaging (Windows NSIS + Portable, macOS DMG + ZIP, Linux AppImage + DEB) and GitHub Releases publisher (`shoesre7-wq/WealthRio`).
- `.github/workflows/release.yml` — Automated release pipeline triggered by semantic version Git tags (`v*.*.*`).

### Local Data Persistence & Update Layer Separation

- **Persistent User Data**: Packaged desktop builds store local `.data` snapshots and backups inside the OS user data directory (`%APPDATA%\WealthRio\data` on Windows, `~/Library/Application Support/WealthRio/data` on macOS, `~/.config/WealthRio/data` on Linux) via `WEALTHRIO_DATA_DIR`. Updating or reinstalling the desktop app never deletes local portfolios or databases.
- **Optional Runtime Environment**: To configure optional `GEMINI_API_KEY`, `DATABASE_URL`, or `PYTHON_BIN` in a packaged desktop installation, create a `.env` file inside your OS `userData` folder (`%APPDATA%\WealthRio\.env`). Never bake `.env` secrets into installers.
- **Separated Update Layers**:
  1. **Desktop Application Update** — Electron shell + bundled frontend + embedded Express server distributed via GitHub Releases (`electron-updater`).
  2. **Backend/API Update** — Bundled locally; external/Cloud Run API deployments remain independently managed.
  3. **Database Schema Migration** — External PostgreSQL schemas (`DATABASE_URL`) are migrated explicitly via Drizzle ORM, never wiped by desktop updates.
  4. **Frontend Application Update** — Packaged cleanly with each semantic release tag.

### Creating a GitHub Release & Triggering Auto-Update

Auto-updates are delivered **only** when a semantic version release is published to GitHub Releases with update metadata (`latest.yml`, `latest-mac.yml`, `latest-linux.yml`) — a normal `git push` does **not** publish a desktop update.

1. Bump the version in `package.json` (e.g. `1.0.0` -> `1.0.1` for PATCH, `1.1.0` for MINOR, `2.0.0` for MAJOR):
   ```bash
   npm version patch --no-git-tag-version
   ```
2. Commit and push to `main`:
   ```bash
   git add package.json package-lock.json
   git commit -m "chore(release): bump desktop version to v1.0.1"
   git push origin main
   ```
3. Create and push the matching semantic Git tag:
   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```
4. GitHub Actions (`.github/workflows/release.yml`) automatically verifies TypeScript/Vite/server builds, compiles Windows/macOS/Linux installers + `latest*.yml` metadata, and publishes the GitHub Release using `secrets.GITHUB_TOKEN`.
5. Existing desktop users open **Help → Check for Updates** (or click the **Update Center** button in the top bar / Settings), review the changelog, click **Download Update**, monitor real-time progress, and click **Restart and Install**.

> **Note on Existing Architecture Notes**: Pre-existing repository files [`docs/ARCHITECTURE_AND_FORMULAS.md`](./docs/ARCHITECTURE_AND_FORMULAS.md) and [`docs/INVESTOS_EXPANSION_AUDIT_AND_PLAN.md`](./docs/INVESTOS_EXPANSION_AUDIT_AND_PLAN.md) remain preserved alongside this complete Phase 1–8 documentation suite. Where historical notes differ (such as schema table count: the current schema defines **72** `pgTable` tables rather than 57), this suite reflects the live audited codebase.
