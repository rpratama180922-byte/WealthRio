# WealthRio — Institutional Research Workbench Architecture

## 1. Overview & Purpose

The **Institutional Research Workbench** (`/research-workbench` and `/research-workbench/:submodule`) unifies the end-to-end listed equity research lifecycle inside WealthRio:

`Company Intelligence → Business Model → Financial Statements → Industry → Management → Earnings Quality → Valuation → Risk → Catalyst → Investment Thesis → Research Report → Decision Hub Handoff`

All market bars and financial statements are read through the **Institutional Data Intelligence Center** (`governedDataService`) enforcing corporate-action adjustment and Point-in-Time (PiT) publication date boundaries (`asOfDate`).

---

## 2. Initial Repository Audit (Engine Reuse Matrix)

| Domain | Reused WealthRio Engine | Where Applied |
| :--- | :--- | :--- |
| Governed OHLCV & PiT Financials | `src/server/services/dataGovernance/governedDataService.ts` | Steps 1, 3, 7 & Workspace Header |
| Statement Diagnostics & 3-Statement Forecast | `src/lib/phase1Intelligence.ts` (`computeStatementDiagnostics`, `buildIntegratedThreeStatementModel`, `computeCapmWacc`) | Submodules 08, 11, 12 |
| Moat & Porter Five Forces + Macro Regime | `src/lib/phase1Intelligence.ts` (`evaluateCompanyMoatAndFiveForces`, `evaluateMacroRegimeAndScenarios`) | Submodules 06, 13 |
| Beneish M-Score, Sloan Accrual, DuPont, CCC | `src/lib/sharedContracts.ts` (`computeEarningsQualityAndWorkingCapital`) | Submodule 09 |
| DCF & Single-Stage DDM | `src/lib/finance.ts` (`calculateDCF`, `calculateDDM`) | Submodules 12, 13 |
| Two-Stage DDM & APV | `src/lib/quantModels.ts` (`calculateTwoStageDDM`, `calculateAPVValuation`) | Submodule 12 |
| Reverse DCF, Residual Income, Owner Earnings, Graham | `src/lib/quantExpansion.ts` (`calculateExtendedValuationSuite`) | Submodule 12 |
| Decision Ledger & Snapshots | `src/lib/phase3/decisionAttributionEngine.ts` + `investment_decisions` | Step 12 Decision Hub Handoff |

---

## 3. 12-Step Coordinated Research Pipeline

```mermaid
flowchart LR
  S1["01. Governed OHLCV & PiT Financials"] --> S2["02. Profile, Business Model & Segments"]
  S2 --> S3["03. Balance Sheet & Identity Checks"]
  S3 --> S4["04. Industry Moat & Peer Multiples"]
  S4 --> S5["05. 8-Dim Fundamental Scorecard"]
  S5 --> S6["06. Earnings Quality & Red Flags"]
  S6 --> S7["07. Multi-Model Valuation & Football Field"]
  S7 --> S8["08. Macro Regime, Catalysts & Risks"]
  S8 --> S9["09. Bull/Bear + Independent Adjudicator"]
  S9 --> S10["10. Investment Thesis & Evidence Links"]
  S10 --> S11["11. Immutable Research Snapshot"]
  S11 --> S12["12. Decision Hub Handoff"]
```

---

## 4. 20-Submodule Directory

1. **01 Overview** (`/research-workbench/overview`)
2. **02 Workspace** (`/research-workbench/workspace`)
3. **03 Profile** (`/research-workbench/profile`)
4. **04 Business Model** (`/research-workbench/business-model`)
5. **05 Segments** (`/research-workbench/segments`)
6. **06 Industry & Peers** (`/research-workbench/industry-peers`)
7. **07 Governance** (`/research-workbench/governance`)
8. **08 Financials** (`/research-workbench/financials`)
9. **09 Earnings Quality** (`/research-workbench/earnings-quality`)
10. **10 Fundamental Score** (`/research-workbench/fundamental-score`)
11. **11 Forecasting** (`/research-workbench/forecasting`)
12. **12 Valuation** (`/research-workbench/valuation`)
13. **13 Scenarios & Sensitivity** (`/research-workbench/scenarios`)
14. **14 Thesis Builder** (`/research-workbench/thesis`)
15. **15 Bull/Bear Debate** (`/research-workbench/debate`)
16. **16 Evidence Manager** (`/research-workbench/evidence`)
17. **17 Catalysts & Risks** (`/research-workbench/catalysts-risks`)
18. **18 Version Control** (`/research-workbench/versions`)
19. **19 Analyst Report Generator** (`/research-workbench/report`)
20. **20 History & Archive** (`/research-workbench/archive`)

---

## 5. Database Schema (`drizzle/0005_institutional_research_workbench.sql`)

13 dedicated tables scoped by `user_id` and linked to `research_workspaces(id)`:
- `research_workspaces`, `research_sections`, `company_research_snapshots`
- `business_model_assessments`, `segment_analysis`, `fundamental_scores`
- `valuation_model_runs`, `thesis_evidence`, `thesis_risks`, `catalyst_records`
- `research_debates`, `research_versions`, `analyst_report_versions`

---

## 6. REST API Endpoints (`/api/v1/research-workbench`)

All routes enforce `requireAuth`, Zod request validation, and user workspace isolation (`userId`):
- `GET /overview`
- `GET /workspace/:symbol`
- `POST /workspace/:symbol/run-workflow`
- `PUT /workspace/:symbol/business-model`
- `POST /workspace/:symbol/segments`
- `POST /workspace/:symbol/fundamental-score`
- `POST /workspace/:symbol/valuation/run`
- `PUT /workspace/:symbol/thesis`
- `POST /workspace/:symbol/debate/run`
- `POST /workspace/:symbol/evidence` & `PATCH /workspace/:symbol/evidence/:id`
- `POST /workspace/:symbol/catalysts-risks`
- `POST /workspace/:symbol/versions` & `PATCH /workspace/:symbol/versions/:versionId/approve`
- `POST /workspace/:symbol/report`
- `POST /workspace/:symbol/handoff-decision-hub`
