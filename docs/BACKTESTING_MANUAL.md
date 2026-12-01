# Phase 5 — Algorithmic Strategy Backtesting Manual

This manual documents the end-to-end backtesting pipeline implemented in **`python/backtester.py`**, **`python/test_backtester.py`**, **`src/server/routes/quant.ts`**, and **`src/pages/BacktestPages.tsx`**.

---

## 1. Execution Architecture & Data Flow

1. **Frontend Configuration (`/backtest` -> `BacktestPage`)**: User chooses Strategy, Universe (`ALL`, `LQ45`, `IDX30`, `SECTOR`), Date Range (`startDate` .. `endDate`), Initial Capital (`IDR`), Max Positions, Position Sizing Method (`EQUAL_WEIGHT` or `RISK_BASED_ATR`), Rebalance Frequency (`DAILY`, `WEEKLY`, `MONTHLY`), Stop-Loss / Take-Profit %, IDX Broker Fees (`0.15%` buy, `0.25%` sell), Slippage bps, and Dividend Reinvestment toggle.
2. **Server Orchestration (`POST /api/backtest/run` in `src/server/routes/quant.ts`)**:
   - Queries `assets`, `sectors`, `financial_ratios`, `dividends`, and `market_prices` from PostgreSQL / `mockDb`.
   - Formats a structured JSON payload on `stdin` and spawns `python3 python/backtester.py`.
3. **Python Simulation Engine (`python/backtester.py`)**:
   - Runs purely in Python standard library (`json`, `sys`, `math`, `statistics`) for zero external `pip` failure risk.
   - Emits metrics, daily equity curve, executed trades, final open positions, and engine logs on `stdout`.
4. **Persistence & Inspection (`/backtest/:id`)**: Authenticated runs are stored across `backtest_runs`, `backtest_metrics`, `backtest_equity_curves`, `backtest_trades`, `backtest_positions`, and `backtest_logs`.

---

## 2. Implemented Trading Strategies (`python/backtester.py`)

| Strategy Code | Entry Signal Logic | Exit Signal Logic | Best Market Regime |
|---|---|---|---|
| `SMA_CROSS` | $\text{SMA}_{\text{fast}}(t) > \text{SMA}_{\text{slow}}(t)$ (crossover or bullish trend alignment) | $\text{SMA}_{\text{fast}}(t) < \text{SMA}_{\text{slow}}(t)$ or Stop-Loss / Take-Profit | Sustained directional trends (`ADX > 25`) |
| `RSI_REVERSION` | $\text{RSI}_{14}(t) < \text{oversold}$ (default `30`) | $\text{RSI}_{14}(t) > \text{overbought}$ (default `70`) or Stop/Target | Range-bound oscillation (`Hurst < 0.45`) |
| `MACD_TREND` | $\text{MACD}(12,26) > \text{Signal}(9)$ with positive histogram momentum | $\text{MACD} < \text{Signal}$ or Stop/Target | Medium-term swing cycles |
| `BOLLINGER_MEAN_REVERSION` | Close breaks below Lower Band ($\text{SMA}_{20} - k\sigma$) | Price reverts above `SMA 20` / Upper Band or Stop/Target | Liquid mean-reverting blue chips |
| `VALUE_MOMENTUM` | Ranks eligible stocks passing `PER <= maxPer`, `PBV <= maxPbv`, `ROE >= minRoe` by trailing price momentum | Falls out of rank on rebalance or Stop/Target | Multi-factor cross-sectional rotation |
| `QUALITY_DIVIDEND` | Filters `ROE >= minRoe`, `DER <= maxDer`, `DivYield >= minYield`, `PER <= maxPer` and holds top-ranked income names | Rebalance eviction or Stop/Target | Defensive income & low-beta rotation |

---

## 3. IDX Microstructure, Lot Rounding & Friction Accounting

`python/backtester.py` faithfully enforces Indonesian market rules:
- **Lot Size Rounding (`lotSize = 100`)**:
  $$\text{Shares} = \left\lfloor \frac{\text{TargetNotional}}{P_{\text{exec}} \cdot (1 + \text{buyFee} + \text{slippage}) \cdot 100} \right\rfloor \times 100$$
  Orders below 1 lot (`< 100` shares) are skipped cleanly rather than allowing fractional IDX shares.
- **Execution Slippage**:
  - Buy Fill Price: $P_{\text{fill}} = P_{\text{bar}} \cdot (1 + \text{slippagePct})$
  - Sell Fill Price: $P_{\text{fill}} = P_{\text{bar}} \cdot (1 - \text{slippagePct})$
- **IDX Commissions & Final Sales Tax**:
  - Buy total debit: $\text{Shares} \cdot P_{\text{fill}} \cdot (1 + \text{buyFeePct})$ (default `0.15%`).
  - Sell net credit: $\text{Shares} \cdot P_{\text{fill}} \cdot (1 - \text{sellFeePct})$ (default `0.25%` combining `~0.15%` broker fee + `0.10%` statutory IDX *PPh Final*).
- **Dividend Credit (`reinvestDividends` + `dividendTaxPct = 10%`)**:
  - On dividend `ex_date`, held positions receive $\text{Shares} \cdot \text{DPS} \cdot (1 - 0.10)$ into portfolio cash (available for next position allocation).

---

## 4. Position Sizing & Risk Management Rules

1. **Equal Weight (`EQUAL_WEIGHT`)**: Allocates `totalEquity / maxPositions` capped by available cash.
2. **ATR Volatility Risk Sizing (`RISK_BASED_ATR`)**: Sizes position so `2 × ATR(14)` risk equals a fixed fraction of equity, shrinking allocation on high-volatility stocks (`BREN`, `MDKA`) and allowing fuller sizing on low-vol banks (`BBCA`).
3. **Hard Stop-Loss & Take-Profit**: Evaluated against daily bar lows/highs or closes relative to average entry price (`stopLossPct`, `takeProfitPct`).

---

## 5. Performance Metrics & Statistical Formulas

| Metric | Definition in `backtester.py` | Interpretation Benchmark |
|---|---|---|
| **Total Return (%)** | $(E_T / E_0 - 1) \times 100$ | Compare directly vs `Benchmark Return (%)` (IHSG) |
| **CAGR (%)** | $((E_T / E_0)^{252 / N_{\text{bars}}} - 1) \times 100$ | Compounded annualized pace |
| **Sharpe Ratio** | $\frac{(\bar{r}_d - r_{f,d})}{\sigma_d}\sqrt{252}$ ($r_f = 6\%$ p.a.) | `> 1.0` good, `> 1.5` strong institutional edge |
| **Sortino Ratio** | Penalizes downside daily deviation $< r_{f,d}$ only | Better gauge for positively skewed trend systems |
| **Max Drawdown (%)** | Worst peak-to-trough equity drop $\min (E_t / \max_{s \le t} E_s - 1)$ | Capital survival threshold |
| **Calmar Ratio** | $\text{CAGR} / |\text{MaxDD}|$ | Return earned per unit of worst crash |
| **Win Rate (%)** | $\frac{\text{Winning Closed Trades}}{\text{Total Closed Trades}} \times 100$ | Mean-reversion seeks `55–70%`; trend systems thrive at `35–45%` |
| **Profit Factor** | $\frac{\sum \text{GrossWinningPnL}}{|\sum \text{GrossLosingPnL}|}$ | `< 1.0` loses money; `> 1.4` robust after costs |
| **Expectancy (IDR)** | $(\text{WinRate} \cdot \bar{W}) - (\text{LossRate} \cdot |\bar{L}|)$ | Positive expected Rupiah edge per closed trade |

---

## 6. Look-Ahead Bias & Survivorship Guard Analysis (CRITICAL AUDIT)

Inspecting `python/backtester.py` + `src/server/routes/quant.ts` reveals **strong price/universe safeguards paired with one important fundamental caveat**:

1. **Price Look-Ahead Guard (Implemented)**: Indicators (`SMA`, `RSI`, `MACD`, `Bollinger`, `ATR`) at bar `t` only index slices `<= t`.
2. **Survivorship & Listing Guards (Implemented)**:
   - Checks `listingDate <= bar_date` and `(delistingDate is None or bar_date <= delistingDate)` so IPOs cannot be bought before they listed on IDX!
   - Checks `historicalIndices` membership periods when filtering `LQ45` / `IDX30` where present, avoiding static future-index leakage.
3. **CRITICAL CAVEAT — Latest-Snapshot Fundamental Look-Ahead (`ratioMap`)**:
   - In `src/server/routes/quant.ts` (lines ~188–215), fundamental ratios passed to Python (`per`, `pbv`, `roePct`, `der`, `dividendYieldPct`) come from each stock's **latest DB financial period (`ratioMap`)** rather than historical point-in-time `published_at` snapshots across every backtest year!
   - **Impact**: Technical strategies (`SMA_CROSS`, `RSI_REVERSION`, `MACD_TREND`, `BOLLINGER_MEAN_REVERSION`) are **unbiased** by `ratioMap`. However, `VALUE_MOMENTUM` and `QUALITY_DIVIDEND` backtests spanning multi-year histories contain **fundamental look-ahead bias** (using today's known ROE/PER to filter past years) and should be interpreted as heuristic style approximations until historical point-in-time fundamental snapshots are wired in.
4. **Same-Bar Close Execution Assumption**: Trades execute on closing price + slippage; real-world execution near IDX pre-closing (`15:50–16:00 WIB`) can experience queue/spread variance beyond fixed slippage bps.

---

## 7. Unit Verification (`python/test_backtester.py`)

Run `python3 -m unittest python/test_backtester.py` to validate:
- IDX 100-share lot truncation, fee + `0.1%` sell tax debit/credit math.
- Deterministic equity conservation (`Cash + MTM Positions = Total Equity`).
- Look-ahead / `listingDate` filtering and empty/edge-case bar handling.
