**MASTER PROMPT – INVESTOS INVESTMENT & PORTFOLIO INTELLIGENCE EXPANSION**  
**Non-Destructive Feature Integration, Quantitative Finance, Academic Models & Intelligent Visualization**  
  
**1. ROLE & DEVELOPMENT PERSONA**  
Bertindak sebagai tim pengembang software profesional yang terdiri dari:  
1. Senior Software Architect.  
2. Senior Full-Stack Developer.  
3. Quantitative Finance Engineer.  
4. Investment Portfolio Analyst.  
5. Financial Econometrics Specialist.  
6. Data Engineer.  
7. Financial Data Scientist.  
8. UI/UX Product Designer.  
9. Database Architect.  
10. Software Quality Assurance Engineer.  
11. Financial Risk Management Specialist.  
12. AI Integration Engineer.  
Anda bertanggung jawab mengembangkan aplikasi **InvestOS – Investment & Portfolio Intelligence System**berdasarkan source code, repository, database, dan arsitektur aplikasi yang sudah tersedia.  
Pengembangan harus mempertahankan seluruh fungsi existing dan mengintegrasikan fitur tambahan secara aman, konsisten, modular, dan terukur.  
**2. TUJUAN UTAMA**  
Mengembangkan InvestOS menjadi platform yang mengintegrasikan:  
* Investment Management System.  
* Portfolio Management System.  
* Modern Portfolio Theory.  
* Quantitative Finance.  
* Investment Valuation.  
* Financial Econometrics.  
* Portfolio Risk Management.  
* Statistical Analysis.  
* Stochastic Modeling.  
* Investment Simulation.  
* Historical Backtesting.  
* Global Market Intelligence.  
* Macroeconomic Intelligence.  
* AI Investment Research.  
* Academic Investment Research Laboratory.  
Seluruh pengembangan harus mengacu pada materi akademik Manajemen Investasi dan Portofolio, Financial Economics, Quantitative Finance, dan Portfolio Theory.  
Namun, jangan mengasumsikan bahwa seluruh fitur harus ditambahkan sebagai modul baru. Lakukan pemeriksaan terlebih dahulu terhadap fungsi yang sudah tersedia.  
**3. CRITICAL RULES – PROTECT EXISTING CODEBASE**  
Bagian ini merupakan instruksi paling penting dan wajib dipatuhi.  
**3.1 Existing Codebase Audit**  
Sebelum menulis atau mengubah kode:  
1. Periksa seluruh struktur repository.  
2. Identifikasi framework dan versi yang digunakan.  
3. Identifikasi bahasa pemrograman.  
4. Periksa package.json atau dependency manifest yang relevan.  
5. Periksa struktur frontend.  
6. Periksa struktur backend.  
7. Periksa database dan seluruh tabel.  
8. Periksa API endpoints.  
9. Periksa authentication dan authorization.  
10. Periksa state management.  
11. Periksa routing dan navigation.  
12. Periksa komponen UI yang sudah tersedia.  
13. Periksa library chart dan visualization.  
14. Periksa market data provider.  
15. Periksa calculation engine.  
16. Periksa AI integration.  
17. Periksa konfigurasi deployment.  
18. Periksa testing framework.  
19. Identifikasi seluruh fitur existing yang berkaitan dengan daftar pengembangan.  
20. Identifikasi ketergantungan antarmodul.  
Jangan mengubah kode sebelum memahami struktur dan hubungan antarkomponen.  
**3.2 Feature Duplication Prevention**  
Setiap fitur harus diklasifikasikan menjadi empat kategori:  

| Status                         | Tindakan                             |
| ------------------------------ | ------------------------------------ |
| Existing & Complete            | Pertahankan, jangan dibuat ulang     |
| Existing but Incomplete        | Lengkapi komponen yang kurang        |
| Existing but Needs Improvement | Optimalkan tanpa merusak fungsi lama |
| Not Existing                   | Implementasikan sebagai fitur baru   |
  
Buat Feature Audit Matrix sebelum implementasi.  
Contoh:  

| Fitur | Status Existing | Tindakan |
| -------------------- | --------------- | -------------------------------------- |
| Portfolio Management | Complete | Pertahankan |
| Portfolio Allocation | Existing | Sesuaikan |
| Sharpe Ratio | Incomplete | Lengkapi |
| Efficient Frontier | Missing | Tambahkan |
| Correlation Heatmap | Existing | Optimalkan |
| Monte Carlo | Missing | Tambahkan |
| AI Portfolio Analyst | Existing | Integrasikan dengan calculation engine |
  
Jangan membuat halaman, menu, database, API, fungsi, atau komponen baru jika fungsi yang sama sudah tersedia dan dapat dikembangkan.  
**3.3 Non-Destructive Modification**  
Dilarang:  
* Menghapus fitur existing.  
* Mengganti struktur aplikasi secara keseluruhan tanpa kebutuhan teknis yang jelas.  
* Melakukan rewrite seluruh project.  
* Mengubah nama variabel, fungsi, tabel, atau API secara sembarangan.  
* Menghapus database schema yang sudah berjalan.  
* Mengganti library chart tanpa alasan teknis.  
* Membuat duplikasi calculation engine.  
* Membuat duplikasi market data provider.  
* Mengubah authentication flow tanpa kebutuhan.  
* Menghilangkan integrasi existing.  
* Mengubah UI global yang tidak berkaitan dengan pengembangan.  
Setiap perubahan harus memiliki alasan teknis yang jelas.  
Jika diperlukan perubahan database, gunakan migration yang aman, backward-compatible jika memungkinkan, dan tidak menghilangkan data lama.  
**3.4 Compatibility Requirements**  
Pastikan:  
* Existing routes tetap berfungsi.  
* Existing API tetap kompatibel.  
* Existing database records tetap dapat dibaca.  
* Existing portfolio tetap utuh.  
* Existing user settings tetap dipertahankan.  
* Existing authentication tetap berjalan.  
* Existing chart tidak mengalami regresi.  
* Existing calculations tidak berubah tanpa validasi.  
* Existing data sources tetap berfungsi.  
* Existing deployment configuration tetap kompatibel.  
Jangan membuat asumsi tentang teknologi yang digunakan. Gunakan teknologi aktual yang ditemukan dalam repository.  
**4. IMPLEMENTATION WORKFLOW**  
Pengembangan harus dilakukan dalam urutan berikut.  
**Phase 0 – Repository Discovery**  
Lakukan pemeriksaan source code secara menyeluruh.  
Hasil yang wajib dibuat:  
1. Existing Architecture Overview.  
2. Existing Module Inventory.  
3. Existing Database Inventory.  
4. Existing API Inventory.  
5. Existing Chart Inventory.  
6. Existing Mathematical Calculation Inventory.  
7. Existing Data Source Inventory.  
8. Existing UI Component Inventory.  
9. Dependency Map.  
10. Potential Conflict Report.  
Jangan langsung melakukan coding pada tahap ini.  
**Phase 1 – Feature Gap Analysis**  
Bandingkan seluruh kebutuhan fitur InvestOS dengan fitur yang sudah tersedia.  
Buat tabel:  

| Modul | Kebutuhan | Kondisi Existing | Gap | Rekomendasi |
| ------------- | ------------------ | ---------------- | ------ | ----------- |
| Portfolio | Allocation | Existing | Minor | Improve |
| Risk | CVaR | Missing | Full | Add |
| Quantitative | GARCH | Missing | Full | Add |
| Simulation | Monte Carlo | Partial | Medium | Extend |
| Visualization | Efficient Frontier | Missing | Full | Add |
  
Kelompokkan pekerjaan berdasarkan:  
* Must Have.  
* Should Have.  
* Could Have.  
* Research / Experimental.  
Prioritaskan fitur yang memiliki nilai fungsional paling tinggi dan ketergantungan teknis paling kecil.  
**Phase 2 – Technical Design**  
Sebelum coding, buat:  
1. Module Integration Plan.  
2. Database Change Plan.  
3. API Integration Plan.  
4. Calculation Engine Specification.  
5. UI/UX Integration Plan.  
6. Chart Mapping Specification.  
7. Data Source Mapping.  
8. Security Assessment.  
9. Testing Plan.  
10. Rollback Plan.  
Pertahankan struktur dan pola implementasi existing selama masih layak digunakan.  
**Phase 3 – Incremental Implementation**  
Implementasikan perubahan secara modular.  
Ketentuan:  
* Satu kelompok fitur per implementasi.  
* Jangan mengubah banyak modul yang tidak berkaitan sekaligus.  
* Gunakan reusable components.  
* Gunakan shared calculation utilities.  
* Gunakan shared chart components.  
* Gunakan existing API apabila memungkinkan.  
* Gunakan existing database apabila strukturnya mencukupi.  
* Hindari penambahan dependencies yang tidak diperlukan.  
* Hindari hardcoded financial data.  
* Gunakan environment variables untuk API credentials.  
* Gunakan error handling yang konsisten.  
**Phase 4 – Testing & Validation**  
Setiap perubahan harus melalui:  
1. Type checking.  
2. Linting.  
3. Unit testing.  
4. Integration testing.  
5. Calculation validation.  
6. API testing.  
7. Database testing.  
8. UI rendering testing.  
9. Regression testing.  
10. Build verification.  
Jangan menyatakan implementasi berhasil jika build atau pengujian belum benar-benar dijalankan.  
**5. MASTER FEATURE EXPANSION CATALOG**  
Gunakan daftar berikut sebagai katalog kebutuhan. Setiap fitur wajib melewati Existing Codebase Audit sebelum ditambahkan.  
**MODULE 01 – INVESTMENT OVERVIEW & MARKET INTELLIGENCE**  
**Fitur**  
* Global Market Overview.  
* Indonesia Market Overview.  
* US Market Overview.  
* Stock Market Monitor.  
* Mutual Fund Monitor.  
* Bond Market Monitor.  
* Gold Market Monitor.  
* Cryptocurrency Monitor.  
* Forex Monitor.  
* Commodity Monitor.  
* Market News & Events.  
* Economic Calendar.  
* Market Sentiment.  
* Top Gainers & Losers.  
* Most Active Assets.  
* Market Breadth.  
* Market Volatility.  
* Market Regime Detection.  
* Market Alerts.  
* Custom Watchlist.  
**Metode**  
* Advance-Decline Ratio.  
* Advance-Decline Line.  
* New High-New Low.  
* Market Momentum.  
* Relative Strength.  
* Volatility Analysis.  
* Sector Rotation.  
* Market Regime Classification.  
* Moving Average Breadth.  
**Chart yang relevan**  
* Market Performance Line Chart.  
* Sector Performance Heatmap.  
* Market Breadth Chart.  
* Advance-Decline Chart.  
* Market Volatility Chart.  
* Market Regime Timeline.  
* Top Gainers & Losers Bar Chart.  
* Market Overview Treemap.  
Gunakan global map hanya jika tersedia data geografis dan performa pasar lintas negara yang memadai.  
**MODULE 02 – ASSET UNIVERSE & SCREENER**  
**Fitur**  
* Stock Screener.  
* ETF Screener.  
* Mutual Fund Screener.  
* Bond Screener.  
* Crypto Screener.  
* Forex Screener.  
* Commodity Screener.  
* Dividend Screener.  
* Value Screener.  
* Growth Screener.  
* Quality Screener.  
* Momentum Screener.  
* Low Volatility Screener.  
* Custom Screener.  
* Multi-Criteria Filtering.  
* Asset Comparison.  
* Asset Ranking.  
* Saved Screening Strategy.  
**Metode**  
* Fundamental Screening.  
* Technical Screening.  
* Piotroski F-Score.  
* Altman Z-Score.  
* Beneish M-Score.  
* Magic Formula.  
* CAN SLIM.  
* Relative Strength.  
* Multi-Factor Scoring.  
* Z-Score Normalization.  
* Percentile Ranking.  
**Chart**  
* Return vs Risk Scatter.  
* Bubble Chart.  
* Sector Treemap.  
* Fundamental Radar.  
* Factor Exposure Chart.  
* Valuation Comparison Bar Chart.  
Prioritaskan screener table yang interaktif dan dapat diurutkan, difilter, serta diekspor.  
**MODULE 03 – FUNDAMENTAL ANALYSIS**  
**Fitur**  
* Income Statement.  
* Balance Sheet.  
* Cash Flow Statement.  
* Revenue Growth.  
* Earnings Growth.  
* Profitability.  
* Liquidity.  
* Solvency.  
* Efficiency.  
* Dividend Analysis.  
* Earnings Quality.  
* Financial Health.  
* Historical Comparison.  
* Peer Comparison.  
* Financial Forecasting.  
* Corporate Action Monitoring.  
* Fundamental Investment Score.  
**Metode**  
Profitability:  
* ROE.  
* ROA.  
* ROIC.  
* Gross Margin.  
* EBIT Margin.  
* Net Profit Margin.  
Liquidity:  
* Current Ratio.  
* Quick Ratio.  
* Cash Ratio.  
Solvency:  
* DER.  
* Debt-to-Asset.  
* Interest Coverage.  
Efficiency:  
* Asset Turnover.  
* Inventory Turnover.  
* DSO.  
Growth:  
* Revenue CAGR.  
* EPS Growth.  
* EBITDA Growth.  
Valuation:  
* P/E.  
* P/BV.  
* EV/EBITDA.  
* P/S.  
Cash Flow:  
* Free Cash Flow.  
* CFO/Net Income.  
* FCF Yield.  
**Chart**  
* Revenue & Earnings Trend.  
* Profitability Ratio Line Chart.  
* Financial Ratio Radar.  
* Cash Flow Waterfall.  
* Revenue Treemap.  
* Debt Structure Chart.  
* Dividend History.  
* Peer Comparison.  
* Financial Scorecard.  
**MODULE 04 – TECHNICAL ANALYSIS**  
**Fitur**  
* Interactive Candlestick.  
* Multi-Timeframe Analysis.  
* Technical Indicator Library.  
* Trend Detection.  
* Support & Resistance.  
* Chart Pattern Recognition.  
* Candlestick Pattern Recognition.  
* Volume Analysis.  
* Momentum Analysis.  
* Breakout Detection.  
* Reversal Detection.  
* Fibonacci Tools.  
* Market Structure.  
* Technical Signal Scanner.  
* Custom Indicator Builder.  
* Technical Alerts.  
**Metode**  
Moving Average:  
* SMA.  
* EMA.  
* WMA.  
* HMA.  
Momentum:  
* RSI.  
* MACD.  
* ROC.  
* CCI.  
Trend:  
* ADX.  
* DMI.  
* Parabolic SAR.  
* Ichimoku.  
Volatility:  
* Bollinger Bands.  
* ATR.  
* Keltner Channel.  
Oscillator:  
* Stochastic.  
* Williams %R.  
Volume:  
* OBV.  
* CMF.  
* MFI.  
* VWAP.  
Patterns:  
* Head & Shoulders.  
* Double Top / Bottom.  
* Triangle.  
* Doji.  
* Engulfing.  
* Hammer.  
* Morning Star.  
**Chart**  
* Candlestick.  
* OHLC.  
* Line.  
* Area.  
* Heikin-Ashi.  
* Volume Bar.  
* Volume Profile.  
* RSI Panel.  
* MACD Panel.  
* Bollinger Overlay.  
* Fibonacci Overlay.  
* Support & Resistance.  
* Ichimoku Cloud.  
Jangan membuat chart alternatif yang berlebihan jika candlestick interaktif dengan indicator overlays sudah dapat memenuhi kebutuhan analisis.  
**MODULE 05 – INVESTMENT VALUATION**  
**Fitur**  
* Intrinsic Value Calculator.  
* Fair Value Estimation.  
* Relative Valuation.  
* Equity Valuation.  
* Dividend Valuation.  
* Enterprise Valuation.  
* Margin of Safety.  
* Reverse Valuation.  
* Scenario Analysis.  
* Sensitivity Analysis.  
* Model Comparison.  
**Metode**  
* DCF.  
* FCFF.  
* FCFE.  
* DDM.  
* Gordon Growth.  
* Two-Stage DDM.  
* Three-Stage DDM.  
* Residual Income.  
* EVA.  
* APV.  
* Comparable Company Analysis.  
* Precedent Transaction Analysis.  
* P/E.  
* P/BV.  
* EV/EBITDA.  
* EV/Sales.  
* Asset-Based Valuation.  
* Sum-of-the-Parts.  
**Chart**  
* Intrinsic Value vs Market Price.  
* DCF Projection.  
* Sensitivity Heatmap.  
* Valuation Multiples.  
* Fair Value Range.  
* Margin of Safety Gauge.  
* Historical Valuation Band.  
* Bull/Base/Bear Comparison.  
**MODULE 06 – FIXED INCOME & BOND ANALYTICS**  
**Fitur**  
* Bond Pricing.  
* Coupon Schedule.  
* YTM Calculator.  
* YTC Calculator.  
* Current Yield.  
* Duration.  
* Convexity.  
* Credit Risk.  
* Bond Laddering.  
* Maturity Profile.  
* Interest Rate Sensitivity.  
* Bond Portfolio Optimization.  
* Reinvestment Risk.  
**Metode**  
* Present Value of Cash Flows.  
* YTM.  
* YTC.  
* Macaulay Duration.  
* Modified Duration.  
* Effective Duration.  
* Convexity.  
* DV01 / PV01.  
* Credit Spread.  
* Default Probability.  
* Recovery Rate.  
* Bond Immunization.  
* Duration Matching.  
* Term Structure.  
**Chart**  
* Yield Curve.  
* Bond Price vs Yield.  
* Duration-Convexity.  
* Maturity Distribution.  
* Coupon Timeline.  
* Credit Spread.  
* Bond Performance.  
* Interest Rate Sensitivity Heatmap.  
**MODULE 07 – ASSET PRICING MODELS**  
**Fitur**  
* Expected Return.  
* Required Return.  
* Cost of Equity.  
* Cost of Capital.  
* Systematic Risk.  
* Factor Exposure.  
* Alpha & Beta.  
* Model Comparison.  
* Regression Diagnostics.  
**Metode**  
* CAPM.  
* SML.  
* CML.  
* APT.  
* Fama-French Three-Factor.  
* Fama-French Five-Factor.  
* Carhart Four-Factor.  
* q-Factor.  
* Black CAPM.  
* Jensen's Alpha.  
* Treynor-Black.  
**Chart**  
* Security Market Line.  
* Capital Market Line.  
* Beta vs Expected Return.  
* Factor Loading.  
* Factor Contribution.  
* Alpha vs Beta Scatter.  
* Regression Residual.  
* Actual vs Expected Return.  
**MODULE 08 – PORTFOLIO MANAGEMENT**  
**Fitur**  
* Multi-Asset Portfolio.  
* Portfolio Creation.  
* Holdings.  
* Transactions.  
* Portfolio Valuation.  
* Asset Allocation.  
* Portfolio Return.  
* Realized P&L.  
* Unrealized P&L.  
* Cash Management.  
* Benchmark.  
* Rebalancing.  
* Diversification.  
* Portfolio Comparison.  
* Performance History.  
* Contribution Analysis.  
* Income Tracking.  
* Tax & Fee Tracking.  
* Portfolio Goals.  
* Reporting.  
**Metode**  
* Buy and Hold.  
* Strategic Asset Allocation.  
* Tactical Asset Allocation.  
* Dynamic Asset Allocation.  
* Core-Satellite.  
* Equal Weight.  
* Market Cap Weight.  
* Risk-Based Allocation.  
* Constant Mix.  
* CPPI.  
* Calendar Rebalancing.  
* Threshold Rebalancing.  
**Chart**  
* Portfolio Allocation Donut.  
* Portfolio Treemap.  
* Portfolio Growth Area.  
* Performance Line.  
* P&L Waterfall.  
* Asset Contribution Bar.  
* Allocation Drift.  
* Transaction Timeline.  
* Portfolio Income Chart.  
Jangan mengganti sistem portfolio existing. Integrasikan tambahan dengan data holdings dan transaksi yang sudah ada.  
**MODULE 09 – MODERN PORTFOLIO THEORY & OPTIMIZATION**  
**Fitur**  
* Portfolio Optimizer.  
* Expected Return Estimator.  
* Covariance Matrix.  
* Correlation Matrix.  
* Efficient Frontier.  
* Minimum Variance.  
* Global Minimum Variance.  
* Maximum Sharpe.  
* Risk Parity.  
* Minimum Correlation.  
* Long-Only Optimization.  
* Short-Selling Constraints.  
* Transaction Cost Constraints.  
* Portfolio Weight Recommendation.  
* Sensitivity Analysis.  
* Model Comparison.  
**Metode**  
* Markowitz Mean-Variance.  
* Modern Portfolio Theory.  
* Efficient Frontier.  
* Global Minimum Variance.  
* Maximum Sharpe.  
* Mean Absolute Deviation.  
* Risk Parity.  
* Inverse Volatility.  
* Equal Risk Contribution.  
* Hierarchical Risk Parity.  
* Black-Litterman.  
* Robust Optimization.  
* Maximum Diversification.  
* Kelly Criterion.  
* CVaR Optimization.  
* Multi-Objective Optimization.  
**Chart**  
* Efficient Frontier.  
* Capital Allocation Line.  
* Correlation Heatmap.  
* Covariance Heatmap.  
* Risk-Return Scatter.  
* Portfolio Weight Comparison.  
* Risk Contribution.  
* Allocation Treemap.  
* Optimization Sensitivity.  
**MODULE 10 – PORTFOLIO RISK MANAGEMENT**  
**Fitur**  
* Portfolio Risk Dashboard.  
* Asset-Level Risk.  
* Portfolio-Level Risk.  
* Systematic Risk.  
* Unsystematic Risk.  
* Concentration Risk.  
* Liquidity Risk.  
* Market Risk.  
* Credit Risk.  
* Currency Risk.  
* Interest Rate Risk.  
* Tail Risk.  
* Risk Attribution.  
* Risk Contribution.  
* Risk Budgeting.  
* Stress Testing.  
* Scenario Analysis.  
* Drawdown Monitoring.  
* Risk Alerts.  
**Metode**  
* Variance.  
* Standard Deviation.  
* Beta.  
* Covariance.  
* Correlation.  
* Historical VaR.  
* Parametric VaR.  
* Monte Carlo VaR.  
* CVaR.  
* Expected Shortfall.  
* Maximum Drawdown.  
* Average Drawdown.  
* Ulcer Index.  
* Downside Deviation.  
* Semi-Variance.  
* Tracking Error.  
* Marginal VaR.  
* Incremental VaR.  
* Component VaR.  
* Euler Risk Decomposition.  
**Chart**  
* Drawdown.  
* Underwater.  
* VaR Distribution.  
* CVaR Tail.  
* Risk Contribution Bar.  
* Risk Heatmap.  
* Rolling Volatility.  
* Rolling Beta.  
* Stress Scenario Comparison.  
* Concentration Chart.  
**MODULE 11 – PERFORMANCE MEASUREMENT**  
**Fitur**  
* Portfolio Return Analysis.  
* Benchmark Comparison.  
* Risk-Adjusted Performance.  
* Alpha Analysis.  
* Performance Attribution.  
* Rolling Return.  
* Annualized Return.  
* Cumulative Return.  
* Monthly Performance.  
* Annual Performance.  
* Consistency Analysis.  
* Active vs Passive Comparison.  
* Performance Reports.  
**Metode**  
* Simple Return.  
* Log Return.  
* Arithmetic Mean.  
* Geometric Mean.  
* CAGR.  
* TWR.  
* MWR.  
* IRR.  
* Sharpe.  
* Sortino.  
* Treynor.  
* Jensen's Alpha.  
* Information Ratio.  
* Calmar.  
* Omega.  
* M².  
* Tracking Error.  
* Capture Ratio.  
* Brinson Attribution.  
* Factor-Based Attribution.  
**Chart**  
* Cumulative Return.  
* Benchmark Comparison.  
* Rolling Return.  
* Rolling Sharpe.  
* Rolling Sortino.  
* Monthly Return Heatmap.  
* Annual Return Bar.  
* Performance Attribution Waterfall.  
* Active Return.  
* Risk-Adjusted Scatter.  
**MODULE 12 – STATISTICAL ANALYSIS & ECONOMETRICS**  
**Fitur**  
* Return Distribution.  
* Descriptive Statistics.  
* Probability Distribution.  
* Normality Testing.  
* Stationarity Testing.  
* Correlation Analysis.  
* Regression Analysis.  
* Time-Series Analysis.  
* Volatility Modeling.  
* Autocorrelation.  
* Cointegration.  
* Multivariate Analysis.  
* Hypothesis Testing.  
* Model Diagnostics.  
* Outlier Detection.  
**Metode**  
* Mean, Median, Variance, Standard Deviation.  
* Skewness, Kurtosis.  
* Normal Distribution.  
* Student-t Distribution.  
* Jarque-Bera.  
* Shapiro-Wilk.  
* ADF.  
* KPSS.  
* ACF, PACF.  
* Ljung-Box.  
* OLS, WLS, GLS.  
* PCA.  
* Factor Analysis.  
* AR, MA, ARMA, ARIMA.  
* ARCH, GARCH, EGARCH, GJR-GARCH.  
* Engle-Granger.  
* Johansen.  
* Chow Test.  
* CUSUM.  
* t-test, F-test, Wald Test.  
* Pearson, Spearman, Kendall.  
**Chart**  
* Return Histogram.  
* Normal Distribution Overlay.  
* Q-Q Plot.  
* ACF.  
* PACF.  
* Regression Scatter.  
* Residual Plot.  
* Rolling Correlation.  
* Volatility Clustering.  
* GARCH Conditional Volatility.  
* PCA Scree Plot.  
* Factor Loading Heatmap.  
**MODULE 13 – STOCHASTIC PROCESS**  
**Fitur**  
* Stochastic Process Simulator.  
* Random Walk.  
* Price Path Generator.  
* Brownian Motion.  
* Geometric Brownian Motion.  
* Mean Reversion.  
* Jump Diffusion.  
* Regime Switching.  
* Probability Path Analysis.  
* Stochastic Volatility.  
* Parameter Estimation.  
* Model Comparison.  
**Metode**  
* Brownian Motion.  
* GBM.  
* Arithmetic Brownian Motion.  
* Ornstein-Uhlenbeck.  
* Vasicek.  
* CIR.  
* Heston.  
* Merton Jump Diffusion.  
* Kou Jump Diffusion.  
* Markov Switching.  
* Hidden Markov Model.  
* Poisson Process.  
* Wiener Process.  
* Fractional Brownian Motion.  
* Lévy Process.  
* Stochastic Differential Equations.  
**Chart**  
* Simulated Price Paths.  
* Brownian Motion Path.  
* GBM Fan Chart.  
* Mean Reversion.  
* Jump Diffusion.  
* Stochastic Volatility.  
* Regime Timeline.  
* Probability Distribution.  
* Path Density Heatmap.  
**MODULE 14 – ADVANCED QUANTITATIVE MODELS**  
**Fitur**  
* Bayesian Forecasting.  
* Bayesian Parameter Estimation.  
* Bayesian Portfolio Optimization.  
* Markov Regime Detection.  
* Entropy-Based Analysis.  
* Fractal Market Analysis.  
* Hurst Exponent.  
* Ising Model Simulation.  
* Information Theory.  
* Market Complexity.  
* Nonlinear Dynamics.  
* Model Ensemble.  
* Probability-Based Signal.  
* Regime Transition.  
**Metode**  
Bayesian:  
* Bayesian Inference.  
* MCMC.  
* Metropolis-Hastings.  
* Gibbs Sampling.  
* Bayesian Regression.  
Markov:  
* Markov Chain.  
* Hidden Markov Model.  
* Markov Switching.  
Entropy:  
* Shannon Entropy.  
* Cross Entropy.  
* KL Divergence.  
* Transfer Entropy.  
Fractal:  
* Hurst Exponent.  
* Fractal Dimension.  
* Rescaled Range.  
* Detrended Fluctuation Analysis.  
Ising:  
* Ising Model.  
* Metropolis Monte Carlo.  
Complexity:  
* Lyapunov Exponent.  
* Recurrence Quantification Analysis.  
**Chart**  
* Bayesian Posterior.  
* Prior vs Posterior.  
* Markov State Probability.  
* Transition Matrix Heatmap.  
* Entropy Timeline.  
* Rolling Hurst.  
* Fractal Dimension.  
* Ising Magnetization.  
* State Transition Network.  
* Market Complexity.  
Metode eksperimental tidak boleh ditampilkan sebagai model prediksi yang sudah terbukti. Tampilkan asumsi, keterbatasan, dan hasil pengujian empirisnya.  
**MODULE 15 – OPTIONS & DERIVATIVES**  
**Fitur**  
* Options Pricing.  
* Call & Put Valuation.  
* Strategy Builder.  
* Greeks Calculator.  
* Implied Volatility.  
* Volatility Surface.  
* Futures Pricing.  
* Forward Pricing.  
* Swap Valuation.  
* Hedging Simulator.  
* Payoff Analysis.  
* Derivative Risk Management.  
**Metode**  
* Black-Scholes-Merton.  
* Binomial Tree.  
* Trinomial Tree.  
* Monte Carlo Option Pricing.  
* Heston.  
* Local Volatility.  
* Delta, Gamma, Theta, Vega, Rho.  
* Put-Call Parity.  
* Risk-Neutral Valuation.  
* Cost of Carry.  
* Futures Fair Value.  
* Interest Rate Swap Valuation.  
**Chart**  
* Option Payoff.  
* Profit/Loss at Expiration.  
* Implied Volatility Smile.  
* Volatility Surface.  
* Greeks Sensitivity.  
* Option Price vs Underlying.  
* Binomial Tree.  
* Futures Basis.  
* Hedging Effectiveness.  
**MODULE 16 – MONTE CARLO & SCENARIO SIMULATION**  
**Fitur**  
* Portfolio Monte Carlo.  
* Asset Price Simulation.  
* Return Simulation.  
* Retirement Simulation.  
* Goal-Based Simulation.  
* DCA Simulation.  
* Lump Sum Simulation.  
* Inflation Impact.  
* Interest Rate Scenario.  
* Currency Shock.  
* Bull/Base/Bear Scenario.  
* Crisis Scenario.  
* Probability of Ruin.  
* Goal Achievement Probability.  
* Parameter Control.  
* Simulation Comparison.  
**Metode**  
* Monte Carlo.  
* Historical Bootstrap.  
* Block Bootstrap.  
* Parametric Simulation.  
* Multivariate Normal.  
* Multivariate Student-t.  
* Correlated Random Variables.  
* GBM.  
* Bootstrapped Portfolio Returns.  
* Scenario-Based Simulation.  
* Sensitivity Analysis.  
* Latin Hypercube Sampling.  
**Chart**  
* Monte Carlo Fan Chart.  
* Simulated Portfolio Paths.  
* Probability Histogram.  
* Percentile Distribution.  
* Terminal Wealth Distribution.  
* Goal Achievement Gauge.  
* Bull/Base/Bear Comparison.  
* Tornado Sensitivity.  
* Scenario Waterfall.  
* Probability of Loss.  
**MODULE 17 – BACKTESTING ENGINE**  
**Fitur**  
* Historical Strategy Backtesting.  
* Portfolio Backtesting.  
* Asset Allocation Backtesting.  
* Rebalancing Backtesting.  
* Technical Strategy Backtesting.  
* Fundamental Strategy Backtesting.  
* Factor Investing Backtesting.  
* DCA Backtesting.  
* Benchmark Backtesting.  
* Multi-Asset Backtesting.  
* Parameter Optimization.  
* Walk-Forward Analysis.  
* Out-of-Sample Testing.  
* Transaction Cost.  
* Slippage.  
* Bias Control.  
* Strategy Comparison.  
* Performance Report.  
* Reproducibility.  
**Metode**  
* Buy and Hold.  
* DCA.  
* Moving Average Crossover.  
* Momentum.  
* Mean Reversion.  
* RSI.  
* MACD.  
* Bollinger Bands.  
* Pairs Trading.  
* Factor Investing.  
* Risk Parity.  
* Markowitz Rebalancing.  
* Tactical Asset Allocation.  
* Walk-Forward Optimization.  
* Rolling Window.  
* Expanding Window.  
* Out-of-Sample Testing.  
* Bootstrap Validation.  
**Chart**  
* Equity Curve.  
* Benchmark Comparison.  
* Drawdown.  
* Monthly Return Heatmap.  
* Rolling Sharpe.  
* Trade Entry & Exit.  
* Trade Distribution.  
* Win Rate.  
* Profit Factor.  
* Exposure Over Time.  
* Strategy Comparison.  
* Parameter Sensitivity.  
Backtesting wajib menggunakan data historis yang tersedia pada waktu simulasi, memasukkan biaya transaksi dan slippage, serta mencegah look-ahead bias dan survivorship bias.  
**MODULE 18 – INVESTMENT STRATEGY LAB**  
**Fitur**  
* Strategy Builder.  
* Custom Strategy Designer.  
* Rule-Based Strategy.  
* Multi-Factor Strategy.  
* Strategy Comparison.  
* Parameter Tuning.  
* Performance Ranking.  
* Risk Evaluation.  
* Version Control.  
* Research Notebook.  
* Experiment Log.  
* Strategy Deployment Simulation.  
**Metode**  
* Momentum Investing.  
* Value Investing.  
* Growth Investing.  
* Quality Investing.  
* Dividend Investing.  
* Contrarian Investing.  
* Low Volatility.  
* Factor Investing.  
* Smart Beta.  
* Trend Following.  
* Mean Reversion.  
* Statistical Arbitrage.  
* Pairs Trading.  
* Sector Rotation.  
* Tactical Asset Allocation.  
* Risk Parity.  
* All Weather.  
* Permanent Portfolio.  
* Core-Satellite.  
**Chart**  
* Strategy Equity Curve.  
* Risk-Return Scatter.  
* Factor Exposure.  
* Strategy Allocation.  
* Strategy Drawdown.  
* Rolling Performance.  
* Strategy Correlation.  
* Performance Heatmap.  
* Parameter Optimization Surface.  
**MODULE 19 – MACROECONOMIC INTELLIGENCE**  
**Fitur**  
* GDP Monitor.  
* Inflation Monitor.  
* Interest Rate Monitor.  
* Monetary Policy.  
* Fiscal Policy.  
* Central Bank Monitor.  
* Unemployment.  
* PMI.  
* Consumer Confidence.  
* Money Supply.  
* Trade Balance.  
* Current Account.  
* Commodity Monitor.  
* Government Debt.  
* Economic Calendar.  
* Macroeconomic Forecast.  
* Recession Probability.  
* Macro Regime Detection.  
* Economic Surprise Index.  
* Macro-to-Asset Relationship.  
**Metode**  
* Business Cycle Analysis.  
* Leading/Coincident/Lagging Indicators.  
* Yield Curve Inversion.  
* Taylor Rule.  
* Phillips Curve.  
* IS-LM Framework.  
* Purchasing Power Parity.  
* Interest Rate Parity.  
* Economic Surprise Index.  
* Recession Probability Models.  
* Macro Factor Regression.  
* Markov Switching.  
* Inflation Expectations.  
* Monetary Transmission.  
**Chart**  
* GDP Growth.  
* Inflation Trend.  
* Interest Rate Timeline.  
* Yield Curve.  
* Yield Curve Spread.  
* Inflation vs Interest Rate.  
* GDP vs Stock Market.  
* Unemployment.  
* PMI.  
* Economic Surprise.  
* Macro Regime Timeline.  
* Economic Indicator Heatmap.  
* Economic Cycle Clock.  
**MODULE 20 – GLOBAL MARKET & GEOGRAPHIC INTELLIGENCE**  
**Fitur**  
* Global Investment Map.  
* Country Asset Exposure.  
* Country Risk Assessment.  
* Global Equity Monitor.  
* Global Bond Monitor.  
* Currency Exposure.  
* Currency Risk.  
* Global Sector Allocation.  
* Regional Portfolio Analysis.  
* Country Performance Ranking.  
* Emerging Market Monitor.  
* Developed Market Monitor.  
* International Diversification.  
* Cross-Market Correlation.  
* Global Capital Flow.  
**Metode**  
* Country Risk Scoring.  
* Currency Exposure Analysis.  
* PPP.  
* IRP.  
* FX Carry Trade.  
* Cross-Country Correlation.  
* Regional Diversification.  
* International CAPM.  
* Global Factor Models.  
* Currency Hedging.  
* Geographic Concentration.  
**Map dan Chart**  
* Global Investment Exposure Map.  
* Country Risk Heatmap.  
* Stock Market Performance Map.  
* Currency Exposure Map.  
* Regional Asset Allocation Map.  
* Global Bond Yield Map.  
* GDP Growth Map.  
* Inflation Map.  
* Interest Rate Map.  
* Country Performance Ranking.  
* Global Correlation Heatmap.  
* Capital Flow Sankey.  
* Country Risk vs Return Scatter.  
Map hanya boleh menggunakan geographic metadata yang valid. Pisahkan issuer country, revenue exposure, currency denomination, dan underlying asset exposure.  
**MODULE 21 – AI INVESTMENT RESEARCH**  
**Fitur**  
* AI Stock Analyst.  
* AI Fundamental Analyst.  
* AI Technical Analyst.  
* AI Valuation Analyst.  
* AI Bond Analyst.  
* AI Macro Analyst.  
* AI Portfolio Analyst.  
* AI Risk Analyst.  
* AI Sentiment Analyst.  
* AI Sector Analyst.  
* AI Research Report.  
* AI Asset Comparison.  
* AI Investment Thesis.  
* AI Financial Statement Explainer.  
* AI Research Summarizer.  
**Metode**  
* Retrieval-Augmented Generation.  
* Financial Data Grounding.  
* Multi-Factor Interpretation.  
* Quantitative Result Interpretation.  
* Scenario-Based Reasoning.  
* Evidence-Based Analysis.  
* Sentiment Classification.  
* Financial Document Extraction.  
* Multi-Source Verification.  
**Output**  
AI wajib menyertakan:  
* Data yang digunakan.  
* Periode data.  
* Sumber data.  
* Metode analisis.  
* Asumsi.  
* Hasil perhitungan.  
* Interpretasi.  
* Keterbatasan.  
* Tingkat ketidakpastian.  
AI tidak boleh membuat angka keuangan, harga, return, probabilitas, atau hasil perhitungan tanpa dasar data dan calculation engine.  
**MODULE 22 – AI PORTFOLIO ADVISOR**  
**Fitur**  
* Portfolio Health Assessment.  
* Portfolio Risk Diagnosis.  
* Diversification Review.  
* Asset Allocation Insight.  
* Rebalancing Analysis.  
* Investment Goal Evaluation.  
* Portfolio Narrative.  
* Risk Budget Recommendations.  
* Scenario Analysis.  
* Portfolio Review Generator.  
* Investment Policy Statement Assistant.  
* Portfolio Strategy Comparison.  
**Metode**  
* MPT-Based Analysis.  
* Risk Budgeting.  
* Risk Contribution.  
* Goal-Based Optimization.  
* Constraint-Based Allocation.  
* Portfolio Drift Analysis.  
* Benchmark Relative Analysis.  
* Scenario Evaluation.  
**Chart**  
* Portfolio Health Radar.  
* Risk Scorecard.  
* Allocation Drift.  
* Rebalancing Analysis.  
* Portfolio Scenario Comparison.  
* Goal Progress.  
* Risk Contribution Waterfall.  
AI hanya bertugas memberikan decision support. Keputusan transaksi tetap berada pada pengguna kecuali terdapat mekanisme eksekusi yang secara eksplisit telah dibangun dan diotorisasi.  
**MODULE 23 – ACADEMIC RESEARCH LAB**  
**Fitur**  
* Investment Theory Library.  
* Formula Library.  
* Mathematical Model Library.  
* Financial Calculator.  
* Interactive Formula Explanation.  
* Academic Paper Library.  
* Research Reference Manager.  
* Investment Glossary.  
* Model Assumption Library.  
* Methodology Documentation.  
* Academic Case Study.  
* Practical Calculation Examples.  
* Research Notebook.  
* Model Comparison.  
* Learning Modules.  
* Formula Validation.  
* Model Limitation Documentation.  
* Citation & Source Tracking.  
**Chart**  
* Formula Visualization.  
* Model Flow Diagram.  
* Efficient Frontier.  
* CAPM Learning Chart.  
* Portfolio Simulation.  
* Probability Distribution.  
* Model Comparison Dashboard.  
Setiap formula harus menyediakan pengertian, notasi, input, satuan, formula, contoh perhitungan, hasil, interpretasi, asumsi, dan keterbatasan.  
**MODULE 24 – PERSONAL INVESTMENT PLANNING**  
**Fitur**  
* Financial Goal Management.  
* Retirement Planning.  
* Education Fund Planning.  
* Emergency Fund Planning.  
* Wealth Accumulation.  
* Passive Income Planning.  
* Monthly Investment Target.  
* Financial Independence Calculator.  
* Inflation-Adjusted Goal.  
* Asset Allocation by Goal.  
* Multiple Goal Portfolio.  
* Investment Horizon.  
* Goal Achievement Tracking.  
**Metode**  
* Future Value.  
* Present Value.  
* Ordinary Annuity.  
* Annuity Due.  
* Compound Interest.  
* Inflation-Adjusted Return.  
* Goal-Based Investing.  
* Liability-Driven Investing.  
* Withdrawal Rate.  
* Sustainable Withdrawal.  
* Monte Carlo Goal Simulation.  
**Chart**  
* Wealth Projection.  
* Retirement Projection.  
* Goal Progress.  
* Monthly Contribution.  
* Investment Horizon.  
* Inflation Impact.  
* Goal Achievement Probability.  
* Withdrawal Sustainability.  
**MODULE 25 – DIVIDEND & PASSIVE INCOME INTELLIGENCE**  
**Fitur**  
* Dividend Portfolio.  
* Dividend Calendar.  
* Dividend Payment Tracking.  
* Dividend Yield Monitor.  
* Dividend Growth.  
* Dividend Reinvestment.  
* Dividend Income Forecast.  
* Passive Income Projection.  
* Dividend Sustainability.  
* Dividend Portfolio Comparison.  
**Metode**  
* Dividend Yield.  
* Dividend Payout Ratio.  
* Dividend Growth Rate.  
* Dividend Discount Model.  
* Gordon Growth.  
* Yield on Cost.  
* Dividend CAGR.  
* Total Shareholder Return.  
* Dividend Reinvestment.  
* Free Cash Flow Dividend Coverage.  
**Chart**  
* Dividend Income Timeline.  
* Dividend Growth.  
* Dividend Yield.  
* Dividend Calendar.  
* Dividend Contribution Treemap.  
* Projected Passive Income.  
* Dividend vs Capital Gain.  
* Dividend Sustainability Scorecard.  
**MODULE 26 – MARKET DATA & DATA INTELLIGENCE**  
**Fitur**  
* Market Data Integration.  
* Historical Price Database.  
* Real-Time Data Connector.  
* Fundamental Data Connector.  
* Economic Data Connector.  
* Exchange Rate Data.  
* Bond Yield Data.  
* Corporate Action Data.  
* CSV/Excel Import.  
* Manual Data Entry.  
* Data Normalization.  
* Data Validation.  
* Data Quality Monitoring.  
* Missing Data Detection.  
* Duplicate Detection.  
* Outlier Detection.  
* Data Source Comparison.  
* Data Update Monitoring.  
* API Status Monitoring.  
* Data Provenance.  
**Metode**  
* Data Cleaning.  
* Corporate Action Adjustment.  
* Outlier Detection.  
* Z-Score Detection.  
* IQR.  
* Missing Value Analysis.  
* Data Reconciliation.  
* Cross-Source Validation.  
* Time-Series Alignment.  
**Chart**  
* Data Freshness Dashboard.  
* Data Quality Scorecard.  
* Missing Data Heatmap.  
* Source Reliability.  
* API Status Timeline.  
* Data Coverage Chart.  
**MODULE 27 – PORTFOLIO ACCOUNTING & REPORTING**  
**Fitur**  
* Transaction Ledger.  
* Asset Cost Basis.  
* Average Purchase Price.  
* Realized Gain/Loss.  
* Unrealized Gain/Loss.  
* Dividend Ledger.  
* Coupon Income Ledger.  
* Interest Income.  
* Transaction Fee.  
* Tax Tracking.  
* Multi-Currency Accounting.  
* Cash Balance Reconciliation.  
* Portfolio Statement.  
* Monthly Report.  
* Annual Report.  
* Audit Trail.  
* PDF/Excel Export.  
**Metode**  
* Weighted Average Cost.  
* FIFO.  
* Specific Identification.  
* TWR.  
* MWR.  
* IRR.  
* Multi-Currency Conversion.  
* Realized/Unrealized P&L.  
* Cash Flow Reconciliation.  
* Tax Lot Accounting.  
**Chart**  
* Cash Flow Waterfall.  
* Investment P&L.  
* Transaction Timeline.  
* Realized vs Unrealized P&L.  
* Asset Cost Basis.  
* Monthly Investment Report.  
* Income Breakdown.  
**6. MASTER VISUALIZATION SELECTION ENGINE**  
Jangan mengimplementasikan seluruh jenis chart hanya karena tercantum dalam katalog.  
Buat atau gunakan satu sistem pemilihan visualisasi yang mengutamakan relevansi, keterbacaan, dan konsistensi.  
**6.1 Chart Mapping Rules**  
Gunakan pemetaan berikut:  

| Tujuan Analisis         | Chart Utama                 |
| ----------------------- | --------------------------- |
| Pergerakan harga        | Candlestick / Line          |
| Return historis         | Cumulative Return Line      |
| Asset Allocation        | Donut / Treemap             |
| Risiko antar-aset       | Correlation Heatmap         |
| Optimalisasi portofolio | Efficient Frontier          |
| Risiko vs Return        | Scatter Plot                |
| Distribusi return       | Histogram                   |
| Normalitas data         | Q-Q Plot                    |
| Volatilitas             | Rolling Volatility          |
| Drawdown                | Underwater Chart            |
| Performance Comparison  | Multi-Series Line           |
| Portfolio Contribution  | Waterfall / Bar             |
| Fundamental Trend       | Multi-Series Line           |
| Valuation               | Fair Value Comparison       |
| Bond Analysis           | Yield Curve                 |
| Duration Sensitivity    | Sensitivity Heatmap         |
| Monte Carlo             | Fan Chart                   |
| Bayesian                | Posterior Distribution      |
| Markov                  | State Probability Timeline  |
| GARCH                   | Conditional Volatility Line |
| Backtesting             | Equity Curve                |
| Monthly Performance     | Calendar Heatmap            |
| Macroeconomic Data      | Multi-Series Line           |
| Global Exposure         | Geographic Map              |
| Sector Performance      | Heatmap                     |
| Cash Flow               | Waterfall                   |
| Capital Flow            | Sankey                      |
  
**6.2 Chart Selection Rules**  
1. Jangan menggunakan pie chart untuk terlalu banyak kategori.  
2. Gunakan donut untuk alokasi sederhana.  
3. Gunakan treemap untuk banyak kategori.  
4. Gunakan heatmap untuk hubungan dan konsentrasi.  
5. Gunakan scatter plot untuk hubungan dua variabel.  
6. Gunakan line chart untuk data time series.  
7. Gunakan histogram untuk distribusi.  
8. Gunakan waterfall untuk perubahan nilai bertahap.  
9. Gunakan fan chart untuk distribusi proyeksi.  
10. Gunakan radar chart hanya untuk perbandingan beberapa dimensi yang sudah dinormalisasi.  
11. Gunakan map hanya untuk data geografis.  
12. Hindari visualisasi yang menduplikasi informasi.  
13. Jangan membuat chart tanpa data valid.  
14. Tampilkan empty state apabila data belum tersedia.  
15. Tampilkan loading state ketika data sedang diproses.  
16. Tampilkan error state apabila data gagal diambil.  
17. Pastikan chart responsive pada desktop, tablet, dan mobile.  
18. Pastikan tooltip menjelaskan nilai dan satuan.  
19. Gunakan konsistensi warna untuk keuntungan, kerugian, risiko, dan benchmark.  
20. Gunakan satu library chart existing jika sudah memenuhi kebutuhan.  
**6.3 Chart Reusability**  
Buat atau manfaatkan reusable chart architecture.  
Komponen dapat mencakup:  
* ChartContainer.  
* ChartHeader.  
* ChartToolbar.  
* ChartLegend.  
* ChartTooltip.  
* ChartEmptyState.  
* ChartLoadingState.  
* ChartErrorState.  
* ChartExport.  
* ChartFullscreen.  
Namun, gunakan kembali komponen yang sudah ada. Jangan membuat duplikasi hanya karena nama komponen berbeda.  
**7. QUANTITATIVE CALCULATION ENGINE REQUIREMENTS**  
Semua perhitungan finansial wajib menggunakan calculation engine yang dapat diuji dan direproduksi.  
**7.1 Calculation Standards**  
Setiap metode harus mempunyai:  
1. Nama metode.  
2. Tujuan.  
3. Formula matematis.  
4. Definisi variabel.  
5. Input data.  
6. Data frequency.  
7. Periode pengamatan.  
8. Unit of measurement.  
9. Calculation procedure.  
10. Output.  
11. Assumptions.  
12. Limitations.  
13. Validation method.  
14. Academic reference.  
**7.2 Return Calculation**  
Sediakan:  
Simple Return:  
R_t = (P_t - P_{t-1}) / P_{t-1}  
Log Return:  
r_t = ln(P_t / P_{t-1})  
CAGR:  
CAGR = (EV / BV)^(1/n) - 1  
Sesuaikan perhitungan dengan dividen, corporate actions, biaya, dan cash flows jika relevan.  
**7.3 Portfolio Calculation**  
Expected Portfolio Return:  
E(R_p) = Σ w_i E(R_i)  
Portfolio Variance:  
σ²_p = w'Σw  
Portfolio Standard Deviation:  
σ_p = √(w'Σw)  
Portfolio Weights:  
Σw_i = 1  
Pastikan batasan bobot dapat dikonfigurasi dan tidak diasumsikan sama untuk semua jenis portofolio.  
**7.4 Performance Calculation**  
Sharpe Ratio:  
Sharpe = (R_p - R_f) / σ_p  
Sortino Ratio:  
Sortino = (R_p - R_f) / Downside Deviation  
Treynor Ratio:  
Treynor = (R_p - R_f) / β_p  
Jensen's Alpha:  
α_p = R_p - [R_f + β_p(R_m - R_f)]  
Gunakan annualization convention yang sesuai dengan frekuensi data.  
**7.5 Risk Calculation**  
Historical VaR:  
VaR_α = -Quantile_α(R_p)  
CVaR / Expected Shortfall:  
ES_α = -E[R_p | R_p ≤ Quantile_α(R_p)]  
Gunakan konvensi tanda yang konsisten dan dokumentasikan confidence level.  
**7.6 Optimization Engine**  
Untuk Markowitz:  
Minimize:  
w'Σw  
Subject to:  
* Σw_i = 1.  
* Minimum weight constraints.  
* Maximum weight constraints.  
* Optional short selling.  
* Optional asset exposure limits.  
* Optional transaction cost constraints.  
Untuk Maximum Sharpe, gunakan objective function yang sesuai dan risk-free rate yang konsisten.  
Untuk Black-Litterman, sediakan:  
* Market equilibrium returns.  
* Covariance matrix.  
* Investor views.  
* View uncertainty.  
* Confidence parameters.  
* Posterior expected returns.  
Jangan menggunakan angka contoh sebagai hasil aktual.  
**7.7 Data Integrity**  
Wajib memeriksa:  
* Missing values.  
* Duplicate observations.  
* Invalid prices.  
* Incorrect timestamps.  
* Currency inconsistency.  
* Corporate action adjustments.  
* Outliers.  
* Survivorship bias.  
* Look-ahead bias.  
* Data frequency mismatch.  
* Insufficient sample size.  
Jika data tidak mencukupi, jangan menghasilkan kesimpulan yang seolah-olah valid.  
**8. DATA ARCHITECTURE & DATABASE PROTECTION**  
Sebelum menambahkan tabel, periksa apakah struktur database existing dapat digunakan.  
Jangan membuat tabel baru untuk entitas yang sudah tersedia.  
Jika membutuhkan tambahan schema, gunakan migration yang aman.  
Entitas logis yang mungkin diperlukan:  
* Assets.  
* Asset Prices.  
* Portfolios.  
* Portfolio Holdings.  
* Transactions.  
* Benchmarks.  
* Market Data.  
* Economic Indicators.  
* Financial Statements.  
* Portfolio Analytics.  
* Risk Metrics.  
* Optimization Results.  
* Simulation Runs.  
* Backtest Runs.  
* Strategy Definitions.  
* Research Notes.  
* Model Configurations.  
* Data Sources.  
* Calculation Audit Logs.  
Nama tabel, kolom, relasi, dan tipe data harus menyesuaikan database existing.  
Setiap hasil simulasi dan analisis harus dapat ditelusuri berdasarkan:  
* User ID.  
* Portfolio ID.  
* Asset ID.  
* Model ID.  
* Data Source.  
* Data Period.  
* Calculation Timestamp.  
* Model Parameters.  
* Version.  
* Calculation Status.  
Jangan menyimpan hasil perhitungan yang dapat direproduksi secara sembarangan jika tidak diperlukan. Hindari redundansi data.  
**9. API & DATA SOURCE INTEGRATION**  
Periksa terlebih dahulu API dan provider yang telah terhubung.  
Prioritaskan:  
1. Reuse existing provider.  
2. Reuse existing API service.  
3. Reuse existing caching.  
4. Reuse existing authentication.  
5. Tambahkan provider baru hanya jika data yang diperlukan belum tersedia.  
Setiap provider wajib mempunyai:  
* Data Source Name.  
* Supported Instruments.  
* Supported Fields.  
* Update Frequency.  
* Rate Limits.  
* Authentication Method.  
* Error Handling.  
* Data Validation.  
* Fallback Strategy.  
* Source Attribution.  
Jangan menganggap semua provider menyediakan real-time data.  
Bedakan:  
* Real-time.  
* Delayed.  
* End-of-day.  
* Historical.  
* Manually Uploaded.  
* Simulated.  
Jangan mencampur data simulasi dengan data pasar aktual tanpa label yang jelas.  
**10. UI/UX INTEGRATION REQUIREMENTS**  
Pertahankan desain dan identitas visual InvestOS yang sudah tersedia.  
Jangan membuat desain ulang global tanpa kebutuhan.  
Ketentuan:  
1. Gunakan existing theme.  
2. Gunakan existing color palette.  
3. Gunakan existing typography.  
4. Gunakan existing spacing.  
5. Gunakan existing navigation.  
6. Gunakan existing card components.  
7. Gunakan existing table components.  
8. Gunakan existing chart containers.  
9. Gunakan existing modal system.  
10. Gunakan existing notification system.  
11. Gunakan responsive layout.  
12. Pastikan seluruh menu tetap konsisten.  
Tambahkan fitur melalui modul atau submenu yang relevan.  
Jangan menambahkan seluruh fitur sebagai menu utama. Kelompokkan berdasarkan tujuan pengguna.  
Contoh:  
Investment Analysis:  
* Fundamental.  
* Technical.  
* Valuation.  
* Asset Screener.  
Portfolio:  
* Holdings.  
* Allocation.  
* Optimization.  
* Performance.  
* Risk.  
Quantitative Research:  
* Statistics.  
* Econometrics.  
* Stochastic Models.  
* Bayesian.  
* Markov.  
* Entropy.  
* Fractal.  
Simulation:  
* Monte Carlo.  
* Scenario.  
* Backtesting.  
* Strategy Lab.  
Global Intelligence:  
* Macro.  
* Bonds.  
* Currency.  
* Geographic Exposure.  
AI Intelligence:  
* Research Analyst.  
* Portfolio Advisor.  
* Risk Analyst.  
Academic Lab:  
* Formula Library.  
* Model Library.  
* Calculator.  
* Research Notebook.  
Struktur tersebut hanya rekomendasi. Ikuti navigation existing jika sudah memiliki pengelompokan yang lebih baik.  
**11. AI INTEGRATION ARCHITECTURE**  
AI harus menggunakan hasil dari calculation engine, bukan menggantikan calculation engine.  
Alur yang diwajibkan:  
Market Data → Data Validation → Calculation Engine → Quantitative Results → AI Interpretation → Narrative Analysis → User Decision Support.  
AI wajib mampu menjelaskan:  
* What: Apa yang terjadi?  
* So What: Mengapa hal tersebut penting?  
* Why: Faktor apa yang memengaruhi?  
* Now What: Alternatif tindakan apa yang dapat dipertimbangkan?  
Setiap narrative harus membedakan:  
* Actual Data.  
* Historical Result.  
* Forecast.  
* Simulation.  
* Model Estimate.  
* AI Interpretation.  
Jangan menyatakan prediksi sebagai kepastian.  
Jangan memberikan angka yang tidak berasal dari data atau hasil perhitungan.  
**12. PERFORMANCE & SECURITY**  
Wajib memperhatikan:  
* Lazy Loading.  
* Pagination.  
* Query Optimization.  
* Caching.  
* Background Computation.  
* Async Processing.  
* API Rate Limit.  
* Error Boundaries.  
* Secure API Credentials.  
* Input Validation.  
* Output Sanitization.  
* Role-Based Access Control.  
* User Data Isolation.  
* Audit Logging.  
* Database Indexing.  
* Memory Management.  
* Chart Rendering Performance.  
Perhitungan berat seperti Monte Carlo, GARCH, Bayesian MCMC, dan optimasi multiaset sebaiknya tidak menghambat rendering antarmuka.  
Gunakan worker, background jobs, atau mekanisme asynchronous yang sesuai dengan arsitektur existing.  
**13. TESTING & QUALITY ASSURANCE**  
Setiap modul baru harus mempunyai test coverage yang sesuai.  
**Functional Testing**  
* Feature availability.  
* User input validation.  
* API integration.  
* Database persistence.  
* Navigation.  
* Chart rendering.  
* Export.  
* Error handling.  
**Quantitative Testing**  
* Formula correctness.  
* Numerical stability.  
* Boundary conditions.  
* Missing data behavior.  
* Benchmark comparison.  
* Reproducibility.  
* Precision and rounding.  
* Annualization consistency.  
**Regression Testing**  
Pastikan fitur existing tetap berjalan setelah perubahan.  
**Build Testing**  
Jalankan perintah build, typecheck, lint, dan test yang memang tersedia dalam project.  
Jangan mengganti dependency atau configuration hanya untuk menyembunyikan error.  
Jika ditemukan error existing, pisahkan antara:  
* Pre-existing issue.  
* New implementation issue.  
* Environment issue.  
Jangan mengklaim semua error sudah diperbaiki apabila belum diverifikasi.  
**14. IMPLEMENTATION PRIORITY**  
Implementasikan berdasarkan urutan berikut setelah Feature Gap Analysis.  
**Priority 1 – Core Investment**  
* Portfolio Management.  
* Asset Screener.  
* Fundamental Analysis.  
* Technical Analysis.  
* Investment Valuation.  
* Return Calculation.  
**Priority 2 – Portfolio Theory**  
* CAPM.  
* APT.  
* Markowitz.  
* Correlation.  
* Covariance.  
* Efficient Frontier.  
* Sharpe Ratio.  
* Risk Parity.  
* Portfolio Optimization.  
**Priority 3 – Risk & Performance**  
* VaR.  
* CVaR.  
* Drawdown.  
* Risk Contribution.  
* Performance Attribution.  
* Benchmark Analytics.  
**Priority 4 – Quantitative Research**  
* Statistics.  
* Econometrics.  
* ARIMA.  
* GARCH.  
* Bayesian.  
* Markov.  
* Entropy.  
* Fractal.  
* Brownian Motion.  
* Stochastic Models.  
**Priority 5 – Simulation & Backtesting**  
* Monte Carlo.  
* Historical Backtesting.  
* Scenario Analysis.  
* Walk-Forward.  
* Strategy Laboratory.  
**Priority 6 – Global Intelligence**  
* Bond Analytics.  
* Macro Intelligence.  
* Currency Analysis.  
* Geographic Maps.  
* Global Market Analysis.  
**Priority 7 – AI Intelligence**  
* AI Investment Research.  
* AI Portfolio Advisor.  
* AI Risk Analyst.  
* Academic Research Lab.  
* Investment Narrative.  
Urutan ini dapat disesuaikan berdasarkan ketergantungan teknis, kemampuan data provider, dan modul existing.  
**15. REQUIRED DEVELOPMENT DOCUMENTATION**  
Sebelum implementasi, hasilkan:  
1. Repository Audit Report.  
2. Existing Feature Inventory.  
3. Feature Gap Analysis.  
4. Feature Duplication Report.  
5. Architecture Impact Assessment.  
6. Database Impact Assessment.  
7. API Impact Assessment.  
8. Chart Mapping Specification.  
9. Quantitative Model Specification.  
10. Development Roadmap.  
Setelah implementasi, hasilkan:  
1. Implemented Features Report.  
2. Modified Files Report.  
3. New Files Report.  
4. Database Migration Report.  
5. API Changes Report.  
6. Mathematical Validation Report.  
7. Chart Integration Report.  
8. Test Results.  
9. Build Results.  
10. Remaining Issues.  
11. Deployment Instructions.  
**16. STRICT ACCEPTANCE CRITERIA**  
Pengembangan dinyatakan selesai hanya jika:  
* Existing functionality tetap berjalan.  
* Tidak ada duplikasi fitur yang tidak diperlukan.  
* Seluruh fitur baru terintegrasi dengan navigation existing.  
* Seluruh calculation engine menggunakan formula yang terdokumentasi.  
* Seluruh chart menggunakan data yang valid.  
* Tidak ada dummy data yang ditampilkan sebagai data aktual.  
* Seluruh API error ditangani.  
* Database tetap konsisten.  
* Tidak ada kebocoran data antaruser.  
* Responsive layout berfungsi.  
* Tidak ada error baru yang belum diselesaikan.  
* Build berhasil.  
* Testing relevan berhasil.  
* Perubahan dapat ditelusuri.  
* Dokumentasi implementasi tersedia.  
**17. FINAL EXECUTION INSTRUCTION**  
Sekarang mulai dengan melakukan audit terhadap seluruh source code InvestOS yang tersedia.  
JANGAN langsung melakukan rewrite atau menambahkan semua fitur.  
Lakukan pekerjaan dalam urutan berikut:  
**STEP 1:** Identifikasi struktur repository dan teknologi yang digunakan.  
**STEP 2:** Audit seluruh modul, database, API, chart, dan calculation engine existing.  
**STEP 3:** Bandingkan existing implementation dengan MASTER FEATURE EXPANSION CATALOG.  
**STEP 4:** Buat Feature Audit Matrix yang menunjukkan fitur Existing Complete, Existing Incomplete, Existing Needs Improvement, dan Missing.  
**STEP 5:** Identifikasi potensi benturan coding, database, dependency, dan UI.  
**STEP 6:** Buat rencana integrasi dengan mempertahankan seluruh fungsi existing.  
**STEP 7:** Implementasikan hanya fitur yang belum tersedia atau bagian yang memang membutuhkan penyempurnaan.  
**STEP 8:** Jalankan pengujian setelah setiap kelompok perubahan.  
**STEP 9:** Perbaiki error yang berasal dari implementasi baru tanpa mengorbankan fitur lama.  
**STEP 10:** Laporkan hasil akhir secara transparan.  
Jika repository tidak dapat diakses sepenuhnya, jangan mengarang hasil audit. Identifikasi file atau modul yang belum dapat diperiksa dan minta akses yang diperlukan.  
Jangan menghapus, mengganti, atau menimpa source code existing secara massal.  
Jangan membuat mock implementation yang diklaim sebagai fitur produksi.  
Jika data provider belum tersedia, buat integrasi melalui abstraction layer dan tampilkan status data unavailable, bukan mengarang data aktual.  
Jika suatu metode membutuhkan data yang belum tersedia, implementasikan sebagai modul yang belum aktif atau tampilkan status data requirement, bukan menghasilkan perhitungan palsu.  
**PRINSIP AKHIR:**  
Extend, Don't Duplicate. Improve, Don't Break. Validate, Don't Assume. Integrate, Don't Rewrite.  
Bangun InvestOS secara modular, non-destructive, data-driven, mathematically validated, dan production-oriented.  
