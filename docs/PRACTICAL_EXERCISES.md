# Phase 8 — Progressive Practical Exercises (Levels 1–5)

These hands-on IDX exercises guide learners from basic ledger math up to quantitative modeling, backtest auditing, and institutional portfolio governance inside WealthRio / WealthTerminal. Worked calculation keys follow each level.

---

## Level 1 — Market Foundations & Portfolio Ledger Accounting

1. **Workspace & Ledger Accuracy**:
   - Create a fresh workspace profile (`Investor Pemula`), deposit **Rp 50.000.000**, and execute two `BBCA` buys: `20 lots` @ Rp 9.000 (`0.15%` fee) and `30 lots` @ Rp 9.500 (`0.15%` fee). Compute the new Weighted Average Cost per share and remaining RDN cash.
2. **IDX Lot & Sell Tax Math**:
   - Sell `25 lots` of `BBCA` @ Rp 10.000 using the `0.25%` combined sell fee (`0.15%` broker + `0.10%` PPh final). Calculate Net Proceeds and Realized P&L under both `AVG_COST` and `FIFO`.

### Level 1 Key
- Buy 1: `2.000 × 9.000 × 1.0015 = Rp 18.027.000`; Buy 2: `3.000 × 9.500 × 1.0015 = Rp 28.542.750`.
- Total cost = `Rp 46.569.750` for `5.000` shares -> **`AvgCost = Rp 9.313,95`**. Cash left = **Rp 3.430.250**.
- Sale net proceeds (`2.500 × 10.000 × 0.9975`) = **Rp 24.937.500**.
- `AVG_COST` Realized P&L = `24.937.500 - (2.500 × 9.313,95)` = **+Rp 1.652.625**.
- `FIFO` Realized P&L uses `2.000` from Lot 1 (`18.027.000`) + `500` from Lot 2 (`4.757.125`) = `22.784.125` -> **+Rp 2.153.375**.

---

## Level 2 — Financial Statement Analysis & Intrinsic Valuation

1. **USD-Reporter Verification (`ADRO` / Commodity)**:
   - Inspect `/research` for `ADRO` after clicking Sync Financials. Why must USD-denominated cashflows be translated via `USDIDR=X` before computing `DCF` against `ADRO`'s IDR share price?
2. **Bank vs Non-Bank Model Selection**:
   - Open `/valuation` for `BBCA` and `TLKM`. Compare `DCF`, `Two-Stage DDM`, and `Residual Income`. Why does `Altman Z-Score` display `NOT_APPLICABLE_BANK` for `BBCA`, and why should `Residual Income` / `Two-Stage DDM` anchor bank valuation instead of unadjusted `FCF`?
3. **Reverse DCF Implied Growth**:
   - At `Price = Rp 3.100`, `FCF_0 = Rp 26T`, `NetDebt = Rp 38T`, `Shares = 99.06B`, `WACC = 10%`, `g_inf = 3.5%`, adjust 5Y growth until `DCF IV ≈ Price`. Is the market pricing aggressive or conservative growth?

### Level 2 Key
1. Equity trades in **IDR** on IDX; dividing unadjusted USD Enterprise Value by IDR share count understates intrinsic value by `~15,500x–16,000x`.
2. Bank customer deposits (*DPK*) count as liabilities, distorting working capital and `DER`; Net Income, ROE spread over $K_e$ (`Residual Income`), and dividends (`DDM`) measure true bank economic value.
3. Implied 5Y growth around `0%–1%` shows the market prices near-flat real cashflow growth, signaling moderate valuation cushion if actual FCF grows `4%–6%`.

---

## Level 3 — Technical Confluence, Breadth & Factor Screening

1. **Trend vs Mean-Reversion Filter**:
   - Open `/technical` for `BBRI`. Record `ADX(14)`, `RSI(14)`, and `Bollinger(20,2)` band width. Decide whether a trend-following (`MACD`) or oscillator (`RSI`) rule fits the current regime.
2. **Screener Quality Matrix**:
   - In `/screener`, filter `LQ45`, `ROE >= 15%`, `Piotroski >= 7`. Check why high-yield coal stocks may pass `Magic Formula` (`EY + ROC`) near cycle peaks (*cyclical earnings trap*).

### Level 3 Key
- `ADX > 25` validates trend entries (`MACD`/`SMA`); `ADX < 20` favors Bollinger/RSI fades.
- Trailing `PER` looks artificially low (`high Earnings Yield`) right at peak commodity prices before coal prices normalize—requiring normalized mid-cycle cashflow judgment.

---

## Level 4 — Risk Decomposition, Backtest Auditing & Econometrics

1. **Euler Risk Paradox**:
   - Build a portfolio with `70% BBCA` ($\sigma \approx 20\%$) and `30% High-Vol MidCap` ($\sigma \approx 65\%$, correlation $0.3$). Compute roughly why the `30%` sleeve drives `> 50%` of total portfolio risk.
2. **Jarque-Bera & Block Bootstrap**:
   - Open `/quant-lab`, inspect `Jarque-Bera p-value` and `GARCH(1,1) α+β` for `BMRI`. Explain why **21-Day Block Bootstrap** outperforms IID Normal Monte Carlo for risk budgeting.
3. **Backtest Bias Audit (`/backtest`)**:
   - Compare `SMA_CROSS` vs `QUALITY_DIVIDEND` over 5 years. Identify which run is free of fundamental look-ahead bias and why.

### Level 4 Key
1. Marginal variance scales with $w_i^2 \sigma_i^2$: $0.7^2(0.2)^2 = 0.0196$ vs $0.3^2(0.65)^2 = 0.0380$—the smaller `30%` allocation contributes almost double the standalone variance of the `70%` core!
2. `JB p < 0.05` rejects normality (fat tails) and high $\alpha + \beta > 0.90$ indicates persistent volatility clusters; 21D Block Bootstrap preserves both jointly.
3. `SMA_CROSS` uses strictly causal historical prices (`bar <= t`); `QUALITY_DIVIDEND` reads `ratioMap` from the latest DB snapshot in `quant.ts` (known fundamental look-ahead caveat).

---

## Level 5 — Fixed Income Immunization & Multi-Module Integration

1. **SBN DV01 Calculation (`/derivatives-bonds`)**:
   - Given a `Rp 500.000.000` nominal holding in 10Y SBN (`6.625%` semi-annual coupon, `YTM = 7.00%`, `Modified Duration ≈ 6.80`), compute the approximate IDR mark-to-market loss if Bank Indonesia hikes rates and SBN yields jump `+50 bps`.
2. **Smart Alert + IPS Governance**:
   - Configure a `WEIGHT_PCT > 30%` Smart Alert and `maxSingleStockPct = 25%` IPS mandate. Record a trade breaching `25%` and verify both the `/ws/notifications` push alert and the IPS `MELANGGAR` audit flag.

### Level 5 Key
- Clean bond value $\approx$ `Rp 486.7M`; `ΔP ≈ -ModDur × Δy × Value` = $-6.80 \times 0.005 \times 486.7\text{M} \approx \mathbf{-Rp\ 16.550.000}$ (partially cushioned by positive Convexity: $+\frac{1}{2}\text{Convexity}(\Delta y)^2$).
- Real-time alert evaluates inside `POST /api/transactions` and broadcasts over `/ws/notifications`, while IPS Panel recalculates single-stock ceiling violation instantly.
