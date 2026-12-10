# Phase 7 — AI Financial Intelligence & Deterministic Narrative Systems

WealthRio / WealthTerminal integrates **two strictly distinct narrative architectures**:
1. **Server-Side Grounded Generative AI (`@google/genai`)** for unstructured macro news synthesis, multi-lens investment committee debates, and interactive portfolio Q&A.
2. **Client-Side Deterministic Rule-Based Narrative Engines** for zero-latency, hallucination-free translation of financial statements, valuations, and quantitative metrics into persuasive Bahasa Indonesia + technical English decision memos.

---

## 1. Server-Side Gemini AI Architecture (`src/server/routes/quant.ts`)

### 1.1 SDK, Model Routing & Security Boundaries
- **Package**: `@google/genai` (`GoogleGenAI`), initialized strictly server-side using `process.env.GEMINI_API_KEY`. No API keys are ever exposed in the client bundle.
- **Primary Model**: `gemini-4-hydrogen` (configured with `ThinkingLevel.LOW`, `temperature: 0.3–0.4`).
- **Automatic Fallback Model**: `gemini-3.1-flash-lite` (`ThinkingLevel.MINIMAL`) invoked automatically with jittered retry when primary returns `429`, `503`, `404`, or transient latency failures.
- **Resilient Zero-Key Mode**: If `GEMINI_API_KEY` is unconfigured or all retries fail, routes return deterministic rule-based Indonesian summaries built cleanly from database metrics without throwing unhandled `500` errors.

### 1.2 Endpoint Catalog & Caching Mechanics

| Endpoint | Component | Grounding & Context | Cache / Deduplication | Output Schema |
|---|---|---|---|---|
| `GET/POST /api/ai/daily-brief` | `DailyIntelligenceBrief.tsx` | DB IHSG/LQ45/USDIDR + Top Movers + Portfolio Holdings + Google News RSS + Gemini `googleSearch` | **30-minute TTL** `cachedDailyBriefs` Map + `inFlightDailyBriefs` deduplication | Macro tone, IDX narrative, sector focus, portfolio watchpoints & citations |
| `GET/POST /api/ai/market-intelligence-summary` | `MarketIntelligenceSummary.tsx` | IDX market RSS + holding-specific ticker RSS + portfolio weights + Gemini `googleSearch` | **15-minute TTL** `cachedMarketIntelSummaries` Map + in-flight dedup | Persuasive Indonesian daily brief, per-holding impact (`POSITIF`/`NETRAL`/`WASPADA`), strategy actions & verified source URLs |
| `POST /api/ai/narrative` | `ResearchCommandPanels.tsx` | Target ticker ratios, financial growth, technical RSI/MACD/SMA, ticker RSS headlines | On-demand | Single-stock executive narrative report |
| `POST /api/ai/multi-perspective` | `ResearchCommandPanels.tsx` | Ticker + portfolio data | On-demand | **6 Analytical Lenses** (`Value`, `Growth`, `Quant`, `Macro`, `Risk`, `IDX Flow`) + **Adversarial Devil's Advocate** critique |
| `POST /api/ai/copilot` | `ResearchCommandPanels.tsx` | User question + active portfolio & ticker context | On-demand | Structured 4-section answer (`Inti Jawaban`, `Bukti Data`, `Risiko & Batasan`, `Langkah Konkret`) |

---

## 2. Client-Side Deterministic Narrative Engines (Zero-LLM)

Unlike Gemini routes, these engines run `100%` locally in TypeScript without external API calls or LLM stochasticity:

### 2.1 Fundamental & Valuation Narrative (`src/lib/fundamentalNarrative.ts`, `FundamentalNarrativePanel.tsx`)
- **Inputs**: Parsed Annual **Income Statement** (Revenue, GPM, OPM, NPM, Growth), **Balance Sheet** (Cash, Debt, Equity, Current Ratio, DER), **Cash Flow** (OCF, CapEx, FCF, Quality `FCF/NI`), **DCF**, **Two-Stage DDM**, and user portfolio exposure to the ticker.
- **4-Stage Synthesis**:
  1. **Descriptive**: Summarizes profitability, balance-sheet solvency, cash conversion, and intrinsic fair values.
  2. **Diagnostic**: Explains business-model drivers (e.g., margin expansion vs working-capital drain vs interest burden; explains why Bank `DER` is operational deposits).
  3. **Valuation & Business Impact**: Reconciles market price against DCF/DDM Margin of Safety and evaluates business franchise durability.
  4. **Prescriptive Verdict (`BELI` / `TAHAN` / `JUAL`)**: Computes composite fundamental/valuation verdict, position sizing guidance, and concrete impact if added/trimmed in the active portfolio—with 1-click export to Markdown or `/journal`.

### 2.2 Quantitative Lab Narrative (`src/lib/quantNarrative.ts`, `QuantNarrativePanel.tsx`)
- **Inputs**: Econometrics (`Jarque-Bera`, `ADF`, `ACF/Ljung-Box`, `OLS vs IHSG`, `GARCH(1,1)`, `PCA`), Stochastic `P5/P50/P95` projections, Multivariate Block Bootstrap MC, Experimental (`Bayesian win probability`, `Markov Regime`, `Entropy/KL`, `Hurst R/S`), and current portfolio weight.
- **4-Stage Synthesis**: Translates complex statistical outputs (`alpha + beta` persistence, `H < 0.45` mean-reversion vs `H > 0.55` trend, `KL > 0.25` regime shift) into persuasive Indonesian+English action choices (e.g., *tighten stops*, *switch to mean-reversion*, *cap position weight*, *hedge beta*) and shows expected portfolio volatility/tail impact.

---

## 3. Governance & Limitations of AI Outputs

1. **Non-Deterministic Framing**: Even with `googleSearch` grounding, Gemini may synthesize news angles optimistically or conflate stale articles if headlines overlap; always click grounded URLs in `MarketIntelligenceSummary` to verify publication dates.
2. **Strict Separation from Quantitative Truth**: LLM endpoints **never calculate VaR, XIRR, DCF, or lot sizes**—all numbers originate from verified server/client TypeScript engines and are passed into prompts as read-only grounded context.
3. **Not Financial Advice**: All narrative panels serve as analytical decision-support copilots requiring human thesis validation (`/journal`) and IPS compliance checks (`/risk`).
