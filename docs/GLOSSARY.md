# Phase 8 — Bilingual Financial, Quantitative & System Glossary

Authoritative bilingual (**English / Bahasa Indonesia / IDX Context**) definitions cross-referenced to their verified modules in WealthRio / WealthTerminal.

| Term | Indonesian / IDX Context | Definition & Terminal Module |
|---|---|---|
| **ADV (Average Daily Value)** | Nilai Transaksi Harian Rata-Rata (30D/90D) | Average IDR turnover (`Price × Volume`); used in `wealthIntelligence.ts` to compute 10% participation exit days (`Tier 1/2/3`). |
| **ADF Test (Augmented Dickey-Fuller)** | Uji Stasioneritas Deret Waktu | Unit-root test on $\Delta y_t = c + \gamma y_{t-1} + \phi \Delta y_{t-1} + \varepsilon_t$ (`/quant-lab`, `quantModels.ts`). |
| **ADX (Average Directional Index)** | Indeks Kekuatan Tren | Wilder 14-day trend strength (`> 25` trending, `< 20` ranging) paired with `+DI/-DI` (`/technical`, `quantIndicators.ts`). |
| **Altman Z-Score** | Skor Kebangkrutan Altman | 5-ratio distress gauge (`>2.99 SAFE`, `1.81–2.99 GREY`, `<1.81 DISTRESS`); auto-disabled (`NOT_APPLICABLE_BANK`) for IDX banks (`/screener`, `quantModels.ts`). |
| **APV (Adjusted Present Value)** | Nilai Sekarang Disesuaikan | Separates unlevered firm value ($K_u$) from interest tax shield and financial distress cost (`/valuation`, `quantModels.ts`). |
| **ARA / ARB** | *Auto Rejection Atas / Bawah* | IDX daily symmetric/asymmetric price-limit rules creating tail gap risks modeled via Merton Jump-Diffusion (`/quant-lab`). |
| **Black-Litterman** | Model Alokasi Bayesian Black-Litterman | Combines cap-weighted equilibrium prior $\Pi = \delta\Sigma w$ with confidence-weighted investor views $Q$ (`/risk`, `PortfolioOptimizerPanel.tsx`). |
| **Block Bootstrap (21-Day)** | *Bootstrap Blok Non-Parametrik* | Resamples 21-trading-day multi-asset blocks preserving joint fat tails & vol clustering (`/quant-lab`, `quantExpansion.ts`). |
| **Brinson-Fachler Attribution** | Atribusi Kinerja Sektoral | Decomposes active return vs IHSG into Allocation, Selection, and Interaction effects (`PortfolioQuantDesk.tsx`). |
| **CAPM / SML** | *Capital Asset Pricing Model* | $E[R_i] = R_f + \beta_i(E[R_m] - R_f)$; deviations define **Jensen's Alpha** (`/academy`, `quantModels.ts`). |
| **Coast FI** | Dana Kemandirian *Coast* | Invested corpus today that compounds to full Financial Independence target by retirement without new savings (`InstitutionalDepthPanels.tsx`). |
| **Component VaR (Euler)** | Kontribusi VaR Marjinal/Komponen | $w_i \cdot \text{MVaR}_i$ summing exactly to portfolio VaR (`/risk`, `quantModels.ts`). |
| **CVaR (Expected Shortfall)** | Rata-Rata Kerugian Ekor (*Tail Loss*) | Conditional mean loss across worst $\alpha\%$ days beyond VaR (`/risk`, `finance.ts`). |
| **DCF / Reverse DCF** | Arus Kas Terdiskonto | Discounts 5Y FCF + terminal value at WACC; Reverse DCF solves implied market-priced FCF growth (`/valuation`, `finance.ts`, `quantExpansion.ts`). |
| **DDM (Gordon / Two-Stage)** | Model Diskonto Dividen | Values dividend payers ($D_1 / (K_e - g)$); ideal for IDX banks (`/valuation`, `quantModels.ts`). |
| **DPK (Dana Pihak Ketiga)** | Customer Bank Deposits | Bank customer liabilities; explains why high `DER` (`6–8x`) is normal on `BBCA`/`BBRI`/`BMRI` (`/screener`). |
| **DV01** | *Dollar Value of 1 Basis Point* | IDR bond price sensitivity for a `0.01%` (`1 bps`) yield shift (`/derivatives-bonds`, `institutionalAnalytics.ts`). |
| **GARCH(1,1)** | Volatilitas Bersyarat Autoregresif | $\sigma_t^2 = \omega + \alpha \varepsilon_{t-1}^2 + \beta \sigma_{t-1}^2$ capturing volatility clustering (`/quant-lab`, `quantModels.ts`). |
| **HHI (Herfindahl Index)** | Indeks Konsentrasi Portofolio | $\sum w_i^2$; Effective N $= 1/\text{HHI}$ measures true diversification (`/portfolio`, `portfolioXRay.ts`). |
| **HMETD (Rights Issue)** | *Hak Memesan Efek Terlebih Dahulu* | Preemptive share subscription increasing cost-adjusted units in `reconcileLedger` (`finance.ts`). |
| **Hurst Exponent ($H$)** | Eksponen Persistensi Hurst | $R/S$ scaling exponent: `<0.45` mean-reverting, `~0.5` random walk, `>0.55` trending (`/quant-lab`, `quantExpansion.ts`). |
| **IDX-IC** | *IDX Industrial Classification* | Official 11-sector Indonesian exchange classification powering Sector Analytics & D3 Heatmaps (`/sectors`). |
| **IHSG (`^JKSE`)** | *Indeks Harga Saham Gabungan* | Jakarta Composite Index; primary market benchmark across Beta, OLS, Brinson & Backtests. |
| **IPS** | *Investment Policy Statement* | User-defined portfolio rules (caps, cash buffer, Syariah, max vol) audited live (`InstitutionalDepthPanels.tsx`). |
| **ISSI / JII** | *Indeks Saham Syariah Indonesia* | Shariah-compliant IDX equity universe filterable in `/screener` and `/risk` IPS (`assets.is_syariah`). |
| **Jarque-Bera (JB)** | Uji Normalitas Momen ke-3 & ke-4 | Tests skewness & excess kurtosis against $\chi^2_2$; rejects normality when $p < 0.05$ (`/quant-lab`, `quantModels.ts`). |
| **KL Divergence ($D_{KL}$)** | Divergensi Kullback-Leibler | Measures recent return regime shift vs baseline historical distribution (`/quant-lab`, `quantExpansion.ts`). |
| **Lot (IDX Board Lot)** | Satuan Perdagangan BEI (`100` lembar) | Standard IDX regular-market order increment enforced in `computeRebalancePlan` & `python/backtester.py`. |
| **LQ45 / IDX30** | Indeks Saham Terlikuid BEI | 45 and 30 most liquid high-cap IDX stocks used as backtest & screener universes. |
| **Magic Formula** | Rumus Ajaib Greenblatt | Cross-sectional average rank of Earnings Yield ($1/\text{PER}$) & Return on Capital (`ROIC`/`ROE`) (`/screener`). |
| **mockDb** | *Failover JSON Penyimpanan Lokal* | Transparent `.data/wealthterminal-mockdb.json` Drizzle proxy active when PostgreSQL is offline (`src/db/mockDb.ts`). |
| **Nelson-Siegel Curve** | Kurva Imbal Hasil Parametrik | 3-factor SBN/UST term structure yield curve fitting level, slope & curvature (`institutionalAnalytics.ts`). |
| **Piotroski F-Score** | Skor Kualitas Fundamental `0–9` | 9-signal profitability, leverage & efficiency test (`/screener`, `quantModels.ts`). |
| **PPh Final Penjualan (`0.1%`)** | Pajak Penghasilan Final Transaksi Jual | Statutory `0.10%` IDX equity sales tax bundled into default `0.25%` sell fee (`user_settings`, `backtester.py`). |
| **RDN** | *Rekening Dana Nasabah* | Segregated Indonesian investor brokerage settlement cash bank account (`investment_accounts`). |
| **Risk Parity** | Paritas Risiko | Optimizes weights so every asset contributes equally to total portfolio variance (`PortfolioOptimizerPanel.tsx`). |
| **SBN (FR / ORI / SR)** | *Surat Berharga Negara* | Indonesian sovereign fixed/retail bonds benchmarked in `/derivatives-bonds` (`REFERENCE_BENCHMARK`). |
| **TWR vs XIRR** | *Time-Weighted vs Money-Weighted Return* | `TWR` strips cashflow timing to measure pure asset skill; `XIRR` measures personal investor Rupiah timing return (`finance.ts`). |
| **Ulcer Index** | Indeks Kedalaman & Durasi Drawdown | Root-mean-square percentage drawdown emphasizing sustained underwater pain (`quantModels.ts`). |
