# Phase 8 — Level 5 Capstone Final Project: Institutional IDX Mandate

## Project Brief

You are appointed **Lead Portfolio Strategist** for a new **Rp 1.000.000.000 (Rp 1 Miliar)** Indonesian Multi-Asset Equity Mandate inside WealthRio / WealthTerminal. Your deliverable is an end-to-end, reproducible, IPS-compliant portfolio, valuation dossier, systematic backtest, and stress-tested risk report built strictly using live and verified platform modules.

---

## Stage 1 — Workspace, Policy Mandate (IPS) & Accounting Setup

1. Create a dedicated workspace user (`Capstone_Fund_IDX`) via the top header switcher.
2. In `/settings`, configure **Cost Basis Method = `FIFO`**, IDX Buy Fee = `0.15%`, Sell Fee + PPh Final = `0.25%`, Dividend Tax = `10%`.
3. Create a portfolio (`Mandat Ekuitas Inti BEI`) with `Rp 1.000.000.000` initial `DEPOSIT`.
4. In `/portfolio` -> **IPS Monitor**, codify and save your policy:
   - Horizon: `10` years | Risk Tolerance: `Moderat`
   - Equity Target: `85%` | Min RDN Cash Buffer: `15%`
   - Max Single Stock: `25%` | Max Sector: `40%` | Max Annualized Volatility: `22%`
   - *(Optional Variant)* Enable `ISSI Syariah Only` and verify every candidate complies.

---

## Stage 2 — Fundamental Screening, Valuation & Thesis Commitment

1. Open `/screener`: build a composite shortlist of `6–8` liquid IDX candidates balancing Quality, Value, and Income (`LQ45`/`IDX30`, `ROE >= 14%`, `Piotroski >= 6`).
2. For at least **3 shortlisted names** (including **1 Bank** e.g. `BBCA`/`BMRI` and **2 Non-Banks** e.g. `TLKM`/`ASII`/`ICBP`):
   - Sync live annual statements in `/research` (`POST /financials/sync`).
   - Run **Two-Stage DDM + Residual Income** for the Bank, and **5Y DCF + Reverse DCF + Graham** for the Non-Banks in `/valuation`.
   - Generate and save each company's **Fundamental Narrative (`BELI`/`TAHAN`/`JUAL`)** + formal **Bull/Bear Thesis** into `/journal`.

---

## Stage 3 — Quantitative Validation & Systematic Backtesting

1. Open `/quant-lab` for your top 2 holdings:
   - Document `Jarque-Bera` normality, `ADF` stationarity, `GARCH(1,1)` persistence, and `Hurst` exponent (`Mean-Reverting` vs `Trending`).
   - Generate a `QuantNarrativePanel` brief and save it to `/journal`.
2. Open `/backtest`:
   - Execute `SMA_CROSS` and `RSI_REVERSION` across `LQ45` (accounting for `0.15%` buy, `0.25%` sell, `15 bps` slippage, `100`-share lots).
   - Compare CAGR, Sharpe, MaxDD, Win Rate, Profit Factor, and total fee drag vs IHSG benchmark.
   - Explicitly document in your report why technical backtests avoid the `ratioMap` latest-period fundamental look-ahead caveat.

---

## Stage 4 — Execution, Risk Optimization, Stress Testing & Smart Alerts

1. Allocate capital across your chosen `5–6` stocks using `TransactionModal` (honoring 100-share IDX lots and keeping `~15%` cash buffer) and set target weights in `/portfolio`.
2. Open `/risk`:
   - Compare Equal Weight vs **Risk Parity** vs **Black-Litterman** (encode at least 2 explicit return views with confidence levels).
   - Inspect **Euler Component VaR**: verify no single position accounts for `> 35%` of total tail risk.
   - Run **6 Stress Scenarios** (especially `BI-Rate +200 bps` & `USD/IDR +15%`) and confirm **10% ADV Liquidity Tier** (`Tier 1/2` only—zero `Tier 3` bottlenecks).
   - Verify **IPS Audit Status = `PATUH`** across all rules.
3. Configure **2 Smart Alerts** (`WEIGHT_PCT` breach & `VAR_95` ceiling) and run evaluation.

---

## Stage 5 — Grounded AI Critique & Institutional Dossier Export

1. On `/dashboard`, refresh **Market Intelligence Summary (Search Grounding)** and check holding-level news sentiment (`POSITIF`/`NETRAL`/`WASPADA`).
2. On `/research`, run the **Multi-Perspective Council (6-Lens + Adversarial)** on your largest position and summarize the Devil's Advocate counter-argument.
3. In `/reports` + `/settings`, export:
   - Printable Institutional Dossier / Markdown (`.md`) + PDF (`exportPortfolioPDF`) + 4-Sheet Excel Workbook (`.xlsx`) + Full Workspace JSON Backup (`/api/backup/export`).

---

## Evaluation Rubric (`100` Points)

| Criterion | Weight | Pass Standard |
|---|---|---|
| **Ledger, IPS & Tax Integrity** | `20 pts` | Zero short violations, `100`-lot precision, `100%` IPS `PATUH`, proper FIFO/IDX fee accounting |
| **Fundamental & Valuation Rigor** | `25 pts` | Correct Bank (`DDM`/`Residual Income`) vs Non-Bank (`DCF`/`Reverse DCF`) pairing + written bull/bear theses |
| **Quant, Backtest & Bias Awareness** | `20 pts` | Accurate `JB`/`GARCH`/`Hurst` interpretation + honest treatment of backtest friction & `ratioMap` caveat |
| **Risk, Optimization & Stress Resilience** | `20 pts` | Balanced Euler Component VaR, ADV exit `< 5` days, documented Black-Litterman views & stress drawdowns |
| **AI Synthesis & Critical Debiasing** | `15 pts` | Grounded news citation check + coherent response to Adversarial Devil's Advocate critique |
