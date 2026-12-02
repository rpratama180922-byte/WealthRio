export type LearningTrackId =
  | 'PORTFOLIO_LEDGER'
  | 'FUNDAMENTAL_VALUATION'
  | 'TECHNICAL_BACKTEST'
  | 'QUANT_RISK'
  | 'FIXED_INCOME_AI';

export type ProvenanceStatus =
  | 'LIVE'
  | 'MODEL_BASED'
  | 'SIMULATED'
  | 'REFERENCE_BENCHMARK'
  | 'EXPERIMENTAL_RESEARCH';

export interface LearningTrack {
  id: LearningTrackId;
  label: string;
  description: string;
  targetLevel: string;
}

export interface LearningQuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LearningModule {
  id: string;
  code: string;
  track: LearningTrackId;
  title: string;
  subtitle: string;
  route: string;
  routeLabel: string;
  provenance: ProvenanceStatus;
  overview: string;
  theory: string;
  formula: string;
  variables: string;
  sourceFiles: string[];
  apiEndpoints: string[];
  dbTables: string[];
  idxExampleTitle: string;
  idxExampleSteps: string[];
  interpretation: string;
  limitations: string;
  quiz: LearningQuizQuestion;
}

export interface TheoryTopicItem {
  number: number;
  topic: string;
  theorySummary: string;
  verifiedModule: string;
  route: string;
  provenance: ProvenanceStatus;
  note: string;
}

export interface PracticeExerciseItem {
  id: string;
  level: 1 | 2 | 3 | 4 | 5;
  levelTitle: string;
  title: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  workedSolution: string;
  relatedRoute: string;
}

export interface CapstoneStageItem {
  id: string;
  stageNumber: number;
  title: string;
  objective: string;
  tasks: string[];
  route: string;
  routeLabel: string;
}

export interface GlossaryEntry {
  term: string;
  category: 'IDX_MARKET' | 'VALUATION' | 'QUANT_RISK' | 'SYSTEM';
  indonesian: string;
  definition: string;
  route: string;
}

export const LEARNING_TRACKS: LearningTrack[] = [
  {
    id: 'PORTFOLIO_LEDGER',
    label: 'Portofolio & Ledger',
    description: 'Akuntansi investasi BEI (AVG_COST/FIFO), XIRR vs TWR, Brinson, Pajak & IPS.',
    targetLevel: 'Dasar — Menengah',
  },
  {
    id: 'FUNDAMENTAL_VALUATION',
    label: 'Fundamental & Valuasi',
    description: 'Piotroski, Altman Z, Magic Formula, DCF, Reverse DCF, Two-Stage DDM & Residual Income.',
    targetLevel: 'Menengah',
  },
  {
    id: 'TECHNICAL_BACKTEST',
    label: 'Teknikal & Backtest',
    description: '18+ indikator teknikal, Market Breadth, dan mesin simulasi Python 100-lot BEI.',
    targetLevel: 'Menengah — Lanjut',
  },
  {
    id: 'QUANT_RISK',
    label: 'Kuantitatif & Risiko',
    description: 'Ekonometrika (JB, ADF, GARCH, PCA), SDE, Block Bootstrap, Euler VaR & Black-Litterman.',
    targetLevel: 'Lanjut / Institusional',
  },
  {
    id: 'FIXED_INCOME_AI',
    label: 'SBN, Derivatif & AI',
    description: 'Nelson-Siegel SBN, DV01, Black-Scholes, CAPM/FF5 & AI Grounded Market Intelligence.',
    targetLevel: 'Spesialis',
  },
];

export const LEARNING_MODULES: LearningModule[] = [
  {
    id: 'ledger-xirr-twr',
    code: '01',
    track: 'PORTFOLIO_LEDGER',
    title: 'Ledger Multi-User, Basis Biaya & XIRR vs TWR',
    subtitle: 'Memisahkan keterampilan alokasi aset dari efek waktu arus kas masuk/keluar',
    route: '/portfolio',
    routeLabel: 'Buka Portofolio',
    provenance: 'LIVE',
    overview:
      'Mencatat BUY, SELL, DEPOSIT, WITHDRAWAL, DIVIDEND, STOCK_SPLIT, dan HMETD secara kronologis per workspace user dengan aturan lot 100 saham BEI.',
    theory:
      'Double-Entry Investment Accounting, GIPS Time-Weighted Return (TWR), serta Money-Weighted Return (MWRR/XIRR).',
    formula:
      'C_unit = (q·P + Fee + Tax) / q  |  ∑ CF_i / (1 + XIRR)^((d_i - d_0)/365) = 0  |  TWR = ∏(V_t / (V_{t-1} + CF_t)) - 1',
    variables:
      'q: jumlah lembar saham (kelipatan 100); P: harga eksekusi IDR; CF_t: setoran/penarikan eksternal; V_t: nilai portofolio harian.',
    sourceFiles: ['src/lib/finance.ts (reconcileLedger, computeXIRR, computeTWR)', 'src/pages/PortfolioPages.tsx'],
    apiEndpoints: ['GET /api/portfolios', 'POST /api/transactions'],
    dbTables: ['portfolios', 'transactions', 'investment_accounts', 'portfolio_targets'],
    idxExampleTitle: 'Simulasi BBCA: AVG_COST vs FIFO (Pajak & Fee BEI)',
    idxExampleSteps: [
      'Membeli 50 lot (5.000 lembar) saham BBCA pada harga Rp9.000 per lembar dengan fee 0,15% sebesar Rp67.500. Total modal yang dikeluarkan adalah Rp45.067.500, sehingga harga beli rata-rata menjadi Rp9.013,50 per lembar.',
      'Membeli tambahan 50 lot pada harga Rp9.800 per lembar dengan fee 0,15% sebesar Rp73.500. Total kepemilikan menjadi 100 lot (10.000 lembar), dengan harga rata-rata gabungan (AvgCost) sebesar Rp9.414,10 per lembar.',
      'Menjual 40 lot (4.000 lembar) pada harga Rp10.200 per lembar. Setelah dikurangi fee transaksi dan PPh final sebesar 0,25% (Rp102.000), hasil penjualan bersih yang diterima sebesar Rp40.698.000.',
      'Keuntungan dari penjualan saham (Realized P&L) berbeda berdasarkan metode perhitungan. Dengan metode AVG_COST, keuntungan sebesar Rp3.041.600, sedangkan metode FIFO menghasilkan keuntungan Rp4.644.000 karena saham yang dibeli lebih awal pada harga Rp9.013,50 dianggap terjual terlebih dahulu.',
    ],
    interpretation:
      'Jika TWR mengalahkan IHSG tetapi XIRR lebih rendah dari TWR, pemilihan saham Anda unggul namun waktu top-up modal terjadi di pucuk harga.',
    limitations:
      'Penjualan saham perorangan di BEI dikenakan PPh Final 0,1% dari nilai bruto penjualan terlepas dari untung/rugi, sehingga FIFO vs AVG_COST memengaruhi pelaporan laba akuntansi.',
    quiz: {
      prompt: 'Mengapa investor ritel wajib membandingkan TWR dengan XIRR ketika rutin melakukan top-up modal bulanan?',
      options: [
        'TWR menetralkan waktu top-up untuk mengukur skill strategi, sedangkan XIRR mengukur imbal hasil aktual atas Rupiah tertimbang waktu.',
        'XIRR selalu lebih tinggi dari TWR saat pasar sedang turun tajam.',
        'TWR hanya menghitung dividen tanpa menghitung capital gain.',
      ],
      correctIndex: 0,
      explanation:
        'TWR (Time-Weighted Return) memecah sub-periode setiap kali ada arus kas eksternal sehingga bebas bias timing deposit, cocok dibandingkan dengan IHSG.',
    },
  },
  {
    id: 'brinson-xray-ips',
    code: '02',
    track: 'PORTFOLIO_LEDGER',
    title: 'X-Ray Konsentrasi, Brinson Attribution & Tata Kelola IPS',
    subtitle: 'Mengukur HHI, efek alokasi vs seleksi sektoral, serta audit kepatuhan kebijakan',
    route: '/portfolio',
    routeLabel: 'Audit X-Ray & IPS',
    provenance: 'MODEL_BASED',
    overview:
      'Mengubah daftar kepemilikan menjadi peta risiko konsentrasi (HHI), atribusi Brinson-Fachler terhadap IHSG, serta audit otomatis Investment Policy Statement (IPS).',
    theory:
      'Herfindahl-Hirschman Index (HHI), Brinson-Fachler Performance Attribution (1985), dan CFA Institutional IPS Governance.',
    formula:
      'HHI = ∑ w_i²  |  Effective N = 1 / HHI  |  Alloc_k = (w_{p,k} - w_{b,k})(R_{b,k} - R_B)  |  Select_k = w_{b,k}(R_{p,k} - R_{b,k})',
    variables:
      'w_i: bobot emiten; w_{p,k}/w_{b,k}: bobot sektor portofolio vs benchmark; R_{p,k}/R_{b,k}: return sektor.',
    sourceFiles: ['src/lib/portfolioXRay.ts', 'src/lib/quantExpansion.ts (runBrinsonAttribution)', 'src/lib/wealthIntelligence.ts'],
    apiEndpoints: ['GET /api/portfolios', 'GET /api/market/sectors'],
    dbTables: ['portfolios', 'sectors', 'user_settings'],
    idxExampleTitle: 'Audit Konsentrasi 3 Saham Bank Besar',
    idxExampleSteps: [
      'Sebuah portofolio berisi 45% saham BBCA, 35% saham BBRI, dan 20% saham BMRI yang seluruhnya berada di dalam satu sektor Keuangan.',
      'Perhitungan konsentrasi menghasilkan nilai HHI sebesar 0,45² + 0,35² + 0,20² = 0,365, sehingga jumlah saham efektif (Effective N) hanya setara dengan 2,74 saham independen.',
      'Apabila kebijakan IPS membatasi maksimal 25% untuk satu saham dan maksimal 40% untuk satu sektor, panel IPS akan otomatis menandai portofolio ini dengan status MELANGGAR.',
    ],
    interpretation:
      'Effective N yang jauh lebih kecil dari jumlah saham berarti bobot terlalu menumpuk di 1–2 emiten; Selection Effect positif membuktikan riset emiten lebih baik daripada bobot sektor.',
    limitations:
      'Mandat IPS dan input Financial Independence saat ini tersimpan di localStorage browser per portofolio.',
    quiz: {
      prompt: 'Dalam atribusi Brinson-Fachler, komponen mana yang menunjukkan keunggulan pemilihan saham di dalam sektor?',
      options: ['Allocation Effect', 'Selection Effect', 'Cash Drag Basis Points'],
      correctIndex: 1,
      explanation:
        'Selection Effect = w_{b,k} × (R_{p,k} - R_{b,k}) mengukur kelebihan return saham yang dipilih dibanding rata-rata sektornya di benchmark.',
    },
  },
  {
    id: 'market-breadth-heatmap',
    code: '03',
    track: 'TECHNICAL_BACKTEST',
    title: 'Breadth Pasar BEI, Sektor IDX-IC & Peta Panas D3',
    subtitle: 'Membaca kesehatan reli IHSG melalui A/D Line, McClellan Oscillator & treemap',
    route: '/markets',
    routeLabel: 'Buka Pasar BEI',
    provenance: 'LIVE',
    overview:
      'Menyinkronkan data harian IDX dari Yahoo Finance v8, memvalidasi anomali harga, serta memvisualisasikan rotasi kapitalisasi & sektor IDX-IC.',
    theory:
      'Market Breadth Divergence, McClellan Oscillator, dan klasifikasi industri resmi Bursa Efek Indonesia (IDX-IC).',
    formula:
      'McClellan = EMA_19(Adv - Dec) - EMA_39(Adv - Dec)  |  % > SMA50 = Count(Close > SMA50) / N × 100%',
    variables:
      'Adv: saham naik harian; Dec: saham turun; SMA50: rata-rata bergerak 50 hari.',
    sourceFiles: ['src/lib/quantIndicators.ts (computeMarketBreadth)', 'src/components/market/MarketHeatmap.tsx'],
    apiEndpoints: ['GET /api/market/overview', 'GET /api/market/stocks', 'GET /api/market/sectors'],
    dbTables: ['assets', 'sectors', 'market_prices', 'index_prices', 'data_quality_issues'],
    idxExampleTitle: 'Mendeteksi Reli IHSG Semu',
    idxExampleSteps: [
      'Indeks IHSG menguat +0,85% dalam sehari terutama karena didorong oleh kenaikan dua emiten berkapitalisasi besar, yaitu BBCA (+2,3%) dan BREN (+4,0%).',
      'Namun, indikator A/D Breadth justru mencatat hanya 14 saham yang menguat berbanding 34 saham yang melemah, disertai penurunan persentase saham di atas SMA50 menjadi 36%.',
      'Sementara itu, McClellan Oscillator menukik ke wilayah negatif yang menjadi indikasi reli sempit dan berisiko tinggi mengalami koreksi.',
    ],
    interpretation:
      'Reli pasar yang sehat ditandai konfirmasi naiknya IHSG bersamaan dengan A/D Line dan >60% konstituen di atas SMA50.',
    limitations:
      'Breadth dihitung pada semesta ~50+ emiten likuid pilihan terminal, bukan keseluruhan 900+ saham tercatat BEI.',
    quiz: {
      prompt: 'Apa sinyal utama ketika IHSG mencetak puncak baru sementara % saham di atas SMA50 turun tajam?',
      options: [
        'Divergensi breadth negatif — reli hanya ditopang segelintir saham berkapitalisasi besar.',
        'Sinyal beli agresif tanpa manajemen risiko.',
        'Bukti bahwa seluruh sektor IDX-IC sedang menguat serempak.',
      ],
      correctIndex: 0,
      explanation:
        'Ketika indeks menguat tetapi mayoritas konstituen melemah di bawah SMA50, partisipasi pasar menyempit dan risiko pembalikan meningkat.',
    },
  },
  {
    id: 'screener-quality',
    code: '04',
    track: 'FUNDAMENTAL_VALUATION',
    title: 'Screener Multi-Faktor: Piotroski, Altman Z & Magic Formula',
    subtitle: 'Menyaring emiten berkualitas tinggi vs jebakan nilai (value trap) di BEI',
    route: '/screener',
    routeLabel: 'Buka Screener',
    provenance: 'MODEL_BASED',
    overview:
      'Menggabungkan rasio valuasi, profitabilitas, solvabilitas, status Syariah (ISSI), serta tiga skor kualitas akademik lintas semesta BEI.',
    theory:
      'Piotroski F-Score (2000), Altman Z-Score (1968), dan Greenblatt Magic Formula (Earnings Yield + Return on Capital).',
    formula:
      'F-Score ∈ [0..9]  |  Z = 1.2X1 + 1.4X2 + 3.3X3 + 0.6X4 + 1.0X5  |  EY = 1 / PER',
    variables:
      'X1..X5: proksi modal kerja, laba ditahan, EBIT/Aset, MVE/Utang, perputaran aset.',
    sourceFiles: ['src/lib/quantModels.ts (computeFundamentalScoresForStock)', 'src/pages/ScreenerPage.tsx'],
    apiEndpoints: ['GET /api/market/stocks', 'GET/POST /api/screeners'],
    dbTables: ['financial_ratios', 'custom_screeners'],
    idxExampleTitle: 'Perbandingan ASII vs BBCA pada Skor Altman Z',
    idxExampleSteps: [
      'Pada saham ASII di sektor manufaktur dan otomotif, rasio modal kerja serta tingkat utangnya tergolong wajar sehingga menghasilkan nilai Altman Z-Score sekitar 3,18 dan masuk ke dalam zona aman (SAFE, di atas 2,99).',
      'Sebaliknya, pada saham perbankan seperti BBCA, struktur kewajibannya didominasi oleh Dana Pihak Ketiga (DPK) milik nasabah.',
      'Oleh karena itu, sistem secara otomatis menetapkan status NOT_APPLICABLE_BANK untuk BBCA agar struktur dana simpanan nasabah tersebut tidak disalahartikan sebagai risiko kebangkrutan.',
    ],
    interpretation:
      'F-Score ≥ 7 menandakan momentum fundamental solid; Magic Formula memadukan harga murah (PER rendah) dengan efisiensi modal tinggi (ROIC/ROE tinggi).',
    limitations:
      'Piotroski & Altman di screener menggunakan proksi dari rasio laporan tahunan terbaru, sehingga tetap perlu diverifikasi dengan arus kas historis.',
    quiz: {
      prompt: 'Mengapa skor Altman Z-Score dinonaktifkan (NOT_APPLICABLE_BANK) untuk saham perbankan seperti BBCA dan BBRI?',
      options: [
        'Karena dana simpanan nasabah (DPK) tercatat sebagai liabilitas sehingga mendistorsi rasio leverage manufaktur.',
        'Karena bank tidak menerbitkan laporan laba rugi tahunan.',
        'Karena saham perbankan tidak memiliki kapitalisasi pasar.',
      ],
      correctIndex: 0,
      explanation:
        'Model Altman Z asli dirancang untuk perusahaan manufaktur; bagi bank, DPK adalah bahan baku bisnis, bukan utang korporasi bermasalah.',
    },
  },
  {
    id: 'valuation-dcf-ddm',
    code: '05',
    track: 'FUNDAMENTAL_VALUATION',
    title: 'Laporan Keuangan Live, DCF, Reverse DCF & Two-Stage DDM',
    subtitle: 'Menghitung nilai intrinsik, Margin of Safety, dan konversi otomatis laporan keuangan USD ke IDR',
    route: '/valuation',
    routeLabel: 'Buka Lab Valuasi',
    provenance: 'MODEL_BASED',
    overview:
      'Menarik laporan Laba Rugi, Neraca, dan Arus Kas tahunan live (mengonversi emiten pelapor USD memakai kurs USD/IDR), lalu menghitung DCF, Reverse DCF, Two-Stage DDM, APV, Owner Earnings, dan Residual Income.',
    theory:
      'Discounted Cash Flow, Gordon / Two-Stage Dividend Discount Model, Modigliani-Miller APV, dan Ohlson Residual Income.',
    formula:
      'EV = ∑ FCF_0(1+g)^t / (1+WACC)^t + [FCF_5(1+g_∞)/(WACC - g_∞)] / (1+WACC)^5  |  IV = (EV - NetDebt) / Shares',
    variables:
      'FCF_0: Free Cash Flow tahunan; WACC: biaya modal rata-rata tertimbang; g_∞: pertumbuhan terminal.',
    sourceFiles: ['src/lib/finance.ts (calculateDCF)', 'src/lib/quantExpansion.ts (computeReverseDCF)', 'src/lib/fundamentalNarrative.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol', 'POST /api/market/stocks/:symbol/financials/sync'],
    dbTables: ['financial_periods', 'financial_statements', 'financial_statement_items', 'fx_rates'],
    idxExampleTitle: 'Valuasi TLKM (DCF) vs BMRI (Two-Stage DDM)',
    idxExampleSteps: [
      'Pada saham non-bank seperti TLKM, dengan Free Cash Flow sebesar Rp26 triliun, utang bersih (Net Debt) Rp38 triliun, jumlah saham 99,06 miliar lembar, asumsi pertumbuhan 5%, WACC 10%, dan pertumbuhan terminal 3,5%, model DCF menghasilkan nilai intrinsik wajar sekitar Rp3.907 per lembar. Dibandingkan harga pasar Rp3.100 per lembar, terdapat Margin of Safety sebesar +20,7%.',
      'Untuk emiten pelapor dolar AS seperti ADRO atau ITMG, fitur sinkronisasi otomatis mengalikan angka laporan keuangan USD dengan kurs USD/IDR agar estimasi valuasi per saham tetap akurat dalam satuan Rupiah.',
      'Untuk emiten perbankan seperti BMRI, gunakan model Two-Stage DDM dan Residual Income karena arus kas bebas (FCF) bank cenderung berfluktuasi mengikuti siklus penyaluran kredit.',
    ],
    interpretation:
      'Reverse DCF mengungkap pertumbuhan laba berapa persen yang sudah tersirat di harga pasar saat ini; pilih saham dengan Margin of Safety ≥ 15–20%.',
    limitations:
      'Terminal Value kerap menyumbang 65–80% total nilai DCF—perubahan 1% pada WACC atau g_∞ menggeser nilai wajar secara signifikan.',
    quiz: {
      prompt: 'Model valuasi mana yang paling sesuai untuk menilai saham perbankan BEI seperti BBCA atau BBRI?',
      options: [
        'Two-Stage DDM dan Residual Income',
        'DCF berbasis perubahan modal kerja manufaktur saja',
        'Harga Spot Komoditas Batu Bara',
      ],
      correctIndex: 0,
      explanation:
        'Untuk bank, modal kerja adalah aset finansial & DPK, sehingga dividen (DDM) dan imbal hasil ekuitas di atas Cost of Equity (Residual Income) lebih tepat.',
    },
  },
  {
    id: 'technical-workbench',
    code: '06',
    track: 'TECHNICAL_BACKTEST',
    title: 'Workbench Teknikal: 18+ Indikator & TradingView Charts',
    subtitle: 'Membedakan sinyal tren (ADX/MACD/Ichimoku) vs osilator mean-reversion (RSI/BB)',
    route: '/technical',
    routeLabel: 'Buka Teknikal',
    provenance: 'LIVE',
    overview:
      'Menampilkan grafik Candlestick/OHLC/Line/Area interaktif dengan SMA/EMA, Bollinger Bands, VWAP, Ichimoku, PSAR, ADX, ATR, MFI, CMF, OBV, dan Fibonacci.',
    theory:
      'Wilder Directional Movement (ADX/RSI/ATR), Volatility Bands, dan Volume-Weighted Accumulation.',
    formula:
      'RSI = 100 - 100 / (1 + AvgGain/AvgLoss)  |  BB = SMA_20 ± 2σ_20  |  TR = max(H-L, |H-C_{-1}|, |L-C_{-1}|)',
    variables:
      'H, L, C: High, Low, Close harian; σ_20: standar deviasi 20 hari.',
    sourceFiles: ['src/pages/TechnicalPage.tsx', 'src/lib/quantIndicators.ts', 'src/lib/finance.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol'],
    dbTables: ['market_prices'],
    idxExampleTitle: 'Setup Mean-Reversion BBRI dengan Konfluensi Volume',
    idxExampleSteps: [
      'Harga saham BBRI menembus batas bawah Lower Bollinger Band (20,2) dengan indikator RSI(14) berada di level 24,5 (di bawah 30) dan Z-Score sebesar -2,2.',
      'Selanjutnya, periksa indikator ADX(14). Apabila garisnya mulai melandai dari puncak sementara MFI(14) berbalik naik, kondisi tersebut menandakan tekanan jual jenuh sudah terkonfirmasi oleh aliran uang masuk.',
      'Gunakan jarak 2 × ATR(14) di bawah area support sebagai batas stop-loss yang objektif dan terukur.',
    ],
    interpretation:
      'Gunakan indikator tren saat ADX > 25 dan hindari memakai 3 osilator serupa sekaligus (RSI + Stochastic + Williams %R) karena memberi konfirmasi semu.',
    limitations:
      'Seluruh indikator teknikal bersifat lagging (terlambat) karena dihitung dari data harga dan volume historis.',
    quiz: {
      prompt: 'Fungsi utama indikator ATR(14) bagi manajer risiko dan trader sistematis adalah:',
      options: [
        'Mengukur rentang volatilitas harga aktual untuk penentuan jarak stop-loss dan position sizing.',
        'Memprediksi laba bersih kuartal depan secara eksak.',
        'Menggantikan kebutuhan laporan arus kas.',
      ],
      correctIndex: 0,
      explanation:
        'Average True Range (ATR) mengukur volatilitas absolut harian (termasuk gap pembukaan) sehingga ukuran posisi bisa diperkecil saat saham bergejolak.',
    },
  },
  {
    id: 'python-backtester',
    code: '07',
    track: 'TECHNICAL_BACKTEST',
    title: 'Backtester Institusional Python & Audit Bias Riset',
    subtitle: 'Simulasi 100-lot BEI, PPh Final 0,1%, slippage, dan kewaspadaan look-ahead fundamental',
    route: '/backtest',
    routeLabel: 'Buka Backtest',
    provenance: 'MODEL_BASED',
    overview:
      'Mesin simulasi Python standar-library (python/backtester.py) menguji 6 strategi pada semesta ALL/LQ45/IDX30 dengan biaya riil BEI serta pemeriksaan listing/delisting.',
    theory:
      'Systematic Algorithmic Backtesting, Execution Friction Analysis, Expectancy & Profit Factor.',
    formula:
      'Lots = floor(Budget / (P_fill·(1+fee+slip)·100))  |  PF = ∑ Win / |∑ Loss|  |  Expectancy = P(W)·AvgW - P(L)·AvgL',
    variables:
      'P_fill: harga bar ± slippage; fee jual default 0,25% (broker + PPh Final 0,1%).',
    sourceFiles: ['python/backtester.py', 'python/test_backtester.py', 'src/server/routes/quant.ts', 'src/pages/BacktestPages.tsx'],
    apiEndpoints: ['POST /api/backtest/run', 'GET /api/backtests', 'GET /api/backtests/:id'],
    dbTables: ['backtest_runs', 'backtest_metrics', 'backtest_equity_curves', 'backtest_trades', 'backtest_positions'],
    idxExampleTitle: 'Uji Sensitivitas Biaya pada SMA_CROSS LQ45',
    idxExampleSteps: [
      'Simulasi dimulai dengan modal awal sebesar Rp100 juta, alokasi maksimal 5 saham (20% per posisi), dan pembulatan transaksi mengikuti aturan standar 1 lot sama dengan 100 lembar.',
      'Dengan memperhitungkan fee beli sebesar 0,15%, fee jual sebesar 0,25% (termasuk PPh final 0,1%), serta slippage sebesar 10 bps, setiap transaksi beli-jual bolak-balik akan mengurangi hasil sekitar 0,60% per rotasi.',
      'Akibatnya, strategi dengan frekuensi perdagangan yang terlalu tinggi sering kali tergerus oleh biaya transaksi meskipun Profit Factor kotornya tampak positif.',
    ],
    interpretation:
      'Cari strategi dengan Profit Factor > 1,4, jumlah trade cukup (≥ 20), dan Sharpe/MaxDD lebih unggul daripada IHSG.',
    limitations:
      'PERINGATAN KRITIS: Harga sudah dilindungi filter tanggal listing/delisting dan look-ahead harga, TETAPI backend quant.ts saat ini memasok ratioMap dari periode keuangan TERBARU — sehingga strategi VALUE_MOMENTUM dan QUALITY_DIVIDEND mengandung bias look-ahead fundamental pada uji multi-tahun.',
    quiz: {
      prompt: 'Strategi mana di Backtester yang aman dari bias look-ahead rasio fundamental terbaru (ratioMap)?',
      options: [
        'SMA_CROSS, RSI_REVERSION, MACD_TREND, dan BOLLINGER_MEAN_REVERSION',
        'Hanya QUALITY_DIVIDEND',
        'Semua strategi memakai masa depan tanpa batasan harga',
      ],
      correctIndex: 0,
      explanation:
        'Strategi berbasis harga/teknikal murni hanya membaca bar OHLCV historis hingga tanggal t, sedangkan strategi berbasis ratioMap membaca snapshot rasio terbaru di DB.',
    },
  },
  {
    id: 'quant-econometrics',
    code: '08',
    track: 'QUANT_RISK',
    title: 'Ekonometrika Empiris: Jarque-Bera, ADF, GARCH(1,1) & PCA',
    subtitle: 'Membuktikan fat-tails, stasioneritas, klaster volatilitas & faktor utama IHSG',
    route: '/quant-lab',
    routeLabel: 'Buka Lab Kuant',
    provenance: 'LIVE',
    overview:
      'Menjalankan uji statistik langsung pada return historis aktual saham BEI: momen distribusi, Q-Q plot, korelogram ACF/PACF + Ljung-Box Q, ADF, OLS vs IHSG, GARCH(1,1), dan PCA.',
    theory:
      'Time-Series Econometrics (Engle ARCH/GARCH, Dickey-Fuller Unit Root, Ljung-Box Autocorrelation, Principal Component Analysis).',
    formula:
      'JB = (n/6)[S² + (K-3)²/4]  |  σ²_t = ω + α·ε²_{t-1} + β·σ²_{t-1}  |  Δy_t = c + γ·y_{t-1} + φ·Δy_{t-1} + ε_t',
    variables:
      'S: skewness; K: kurtosis; α+β: persistensi volatilitas GARCH (<1); τ: t-statistik ADF vs kritis -2,88.',
    sourceFiles: ['src/lib/quantModels.ts', 'src/pages/QuantLabPage.tsx', 'src/lib/quantNarrative.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol', 'GET /api/market/indices/^JKSE/history'],
    dbTables: ['market_prices', 'index_prices'],
    idxExampleTitle: 'Diagnosa Ekonometrika Saham BBRI',
    idxExampleSteps: [
      'Imbal hasil harian saham BBRI umumnya menunjukkan nilai Excess Kurtosis di atas 4 dan nilai p-value Jarque-Bera di bawah 0,001, yang membuktikan bahwa sebaran return memiliki ekor tebal (fat tails).',
      'Uji Augmented Dickey-Fuller (ADF) pada level harga mentah gagal menolak unit root (non-stasioner), tetapi uji ADF pada return harian terbukti sangat stasioner dengan nilai statistik di bawah -10.',
      'Pemodelan GARCH(1,1) menghasilkan nilai persistensi α + β sekitar 0,94, yang menandakan bahwa lonjakan volatilitas cenderung bertahan selama beberapa hari berturut-turut.',
    ],
    interpretation:
      'Jika JB p < 0,05, VaR Normal standar terlalu optimistis; gunakan 21-Day Block Bootstrap atau Stress Test untuk anggaran risiko.',
    limitations:
      'Sampel < 120 hari perdagangan menghasilkan estimasi GARCH dan PCA yang kurang stabil.',
    quiz: {
      prompt: 'Apa implikasi praktis ketika uji Jarque-Bera pada return saham menghasilkan p-value < 0,001 dengan Excess Kurtosis = +5,2?',
      options: [
        'Distribusi return tidak normal (fat tails), sehingga risiko penurunan ekstrem jauh lebih sering daripada asumsi kurva lonceng Normal.',
        'Saham dijamin naik terus tanpa volatilitas.',
        'Data harga pasti stasioner pada level harga mentah.',
      ],
      correctIndex: 0,
      explanation:
        'Excess Kurtosis positif tinggi & JB p < 0,05 menolak normalitas—lonjakan maupun kejatuhan ekstrem terjadi jauh lebih sering daripada prediksi Gaussian.',
    },
  },
  {
    id: 'stochastic-bootstrap-exp',
    code: '09',
    track: 'QUANT_RISK',
    title: 'Stokastik SDE, Block Bootstrap & Lab Eksperimental (HMM/Hurst)',
    subtitle: 'Simulasi GBM, Merton Jump, Heston Vol, Bayesian & Regresi Rezim',
    route: '/quant-lab',
    routeLabel: 'Simulasi Lab Kuant',
    provenance: 'SIMULATED',
    overview:
      'Membandingkan 6 proses Ito SDE (GBM, ABM, OU, Vasicek, Merton Jump, Heston), Monte Carlo multi-aset (Cholesky vs 21-Day Block Bootstrap), serta Lab Eksperimental (Bayes, 2-State Markov EM, Entropy/KL, Hurst R/S).',
    theory:
      'Stochastic Differential Equations, Non-Parametric Block Bootstrap, Hidden Markov EM, Shannon Entropy, dan Rescaled Range Hurst Exponent.',
    formula:
      'GBM: dS = μSdt + σSdW  |  H ∈ (0,1): R/S ∝ n^H  |  D_KL(P||Q) = ∑ P(i) ln(P(i)/Q(i))',
    variables:
      'H < 0,45 mean-reverting; H > 0,55 trending persisten; λ: intensitas lompatan harga (ARA/ARB proxy).',
    sourceFiles: ['src/lib/quantModels.ts (simulateStochasticProcess)', 'src/lib/quantExpansion.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol'],
    dbTables: ['market_prices'],
    idxExampleTitle: 'Cholesky Normal vs 21-Day Block Bootstrap',
    idxExampleSteps: [
      'Model Cholesky mengasumsikan hubungan korelasi linier dan guncangan harian mengikuti distribusi normal (Gaussian) yang seragam.',
      'Sebaliknya, metode 21-Day Block Bootstrap mengambil blok data selama 21 hari perdagangan berurutan secara langsung dari riwayat historis emiten di dalam portofolio.',
      'Dengan cara tersebut, proyeksi risiko penurunan (P5 downside) pada Block Bootstrap secara otomatis mempertahankan fenomena lonjakan korelasi saat krisis dan pengelompokan volatilitas yang nyata.',
    ],
    interpretation:
      'Gunakan Merton Jump / Heston untuk memvisualisasikan risiko gap (ARA/ARB/shock makro) dan Hurst Exponent untuk memilih antara strategi trend-following vs mean-reversion.',
    limitations:
      'Seluruh jalur SDE berstatus SIMULATED dan modul Markov/Bayes/Entropy/Hurst berstatus EXPERIMENTAL_RESEARCH—rentan overfitting pada horizon pendek.',
    quiz: {
      prompt: 'Mengapa 21-Day Block Bootstrap lebih unggul dari Monte Carlo Normal standar untuk proyeksi risiko portofolio BEI?',
      options: [
        'Karena mempertahankan autokorelasi volatilitas, kemiringan (skewness), fat tails, serta lonjakan korelasi krisis secara bersamaan.',
        'Karena menghilangkan seluruh kemungkinan kerugian dari simulasi.',
        'Karena hanya mengambil satu angka rata-rata tanpa varians.',
      ],
      correctIndex: 0,
      explanation:
        'Dengan menyampling blok 21 hari historis utuh lintas aset, struktur dependensi non-linier dan pengelompokan volatilitas tetap terjaga.',
    },
  },
  {
    id: 'risk-euler-optimizer',
    code: '10',
    track: 'QUANT_RISK',
    title: 'Analitik Risiko: Euler Component VaR, ADV Likuiditas & Black-Litterman',
    subtitle: 'Mengurai penyumbang risiko tersembunyi, stres historis & alokasi Risk Parity',
    route: '/risk',
    routeLabel: 'Buka Analitik Risiko',
    provenance: 'MODEL_BASED',
    overview:
      'Menghitung VaR/CVaR (Historical, Parametric, MC), dekomposisi Euler Component VaR, 6 skenario stress test, hari keluar 10% ADV, optimasi Markowitz/Risk Parity, dan model Black-Litterman.',
    theory:
      'Euler Homogeneous Risk Allocation, Artzner Coherent CVaR, Risk Parity, dan Black-Litterman Bayesian Equilibrium (1992).',
    formula:
      'CVaR_i = w_i · (-z · Cov(R_i, R_p) / σ_p)  |  DaysExit = Value_i / (0.10 · ADV_30D)  |  Π = δΣw_mkt',
    variables:
      'CVaR_i: porsi VaR portofolio yang disumbangkan posisi i; ADV_30D: rata-rata nilai transaksi harian 30 hari.',
    sourceFiles: ['src/pages/RiskPage.tsx', 'src/lib/quantModels.ts', 'src/lib/analytics.ts', 'src/components/risk/PortfolioOptimizerPanel.tsx'],
    apiEndpoints: ['GET /api/portfolios', 'GET /api/market/stocks', 'POST /api/portfolio-alerts/evaluate'],
    dbTables: ['market_statistics', 'portfolio_alert_rules', 'portfolio_notifications'],
    idxExampleTitle: 'Paradoks Risiko Bobot Kecil Volatilitas Tinggi',
    idxExampleSteps: [
      'Sebuah portofolio memiliki komposisi 80% saham BBCA dengan volatilitas 20% dan 20% saham siklikal bervolatilitas tinggi sebesar 65%.',
      'Meskipun bobot modal saham siklikal tersebut hanya 20%, perhitungan Euler Component VaR menunjukkan bahwa posisi tersebut menyumbang lebih dari 48% total risiko ekor portofolio.',
      'Dengan menerapkan optimasi Risk Parity atau Black-Litterman berpandangan moderat, bobot saham bervolatilitas ekstrem otomatis dipangkas demi menghasilkan rasio Sharpe yang lebih seimbang.',
    ],
    interpretation:
      'Jika % Component VaR sebuah saham melebihi 1,5× bobot modalnya, pastikan ekspektasi alpha-nya sepadan atau terapkan batas Smart Alert WEIGHT_PCT / VAR_95.',
    limitations:
      'Matriks kovarians historis dapat berubah mendadak saat krisis sistemik; selalu padukan dengan Stress Test dan batas likuiditas Tier 1/2 (<5 hari ADV).',
    quiz: {
      prompt: 'Berapa batas partisipasi volume harian yang digunakan modul Liquidity Resilience untuk menghitung Days-to-Exit?',
      options: ['10% dari ADV 30 hari', '100% dari seluruh volume harian pasar', '0,1% dari kapitalisasi pasar'],
      correctIndex: 0,
      explanation:
        'Asumsi institusional konservatif membatasi eksekusi maksimal 10% Average Daily Value (ADV_30D) agar likuidasi tidak memicu market impact berlebihan.',
    },
  },
  {
    id: 'fixed-income-options',
    code: '11',
    track: 'FIXED_INCOME_AI',
    title: 'Obligasi SBN, Nelson-Siegel, Black-Scholes & CAPM / FF5',
    subtitle: 'Mengukur DV01 SBN, sensitivitas Greeks opsi, dan regresi multi-faktor BEI',
    route: '/derivatives-bonds',
    routeLabel: 'Buka Obligasi & Derivatif',
    provenance: 'REFERENCE_BENCHMARK',
    overview:
      'Menyediakan kalkulator kurva imbal hasil Nelson-Siegel SBN vs UST, harga obligasi kupon tetap, Durasi/Konveksitas/DV01, Bond Ladder, Black-Scholes + 5 Greeks, CRR Binomial, IV Solver, serta Lab Akademik CAPM/FF5.',
    theory:
      'Nelson-Siegel Term Structure (1987), Macaulay/Modified Duration, Black-Scholes-Merton (1973), dan Fama-French 5-Factor (2015).',
    formula:
      'DV01 = (ModDur · P) / 10.000  |  ΔP/P ≈ -ModDur·Δy + 0.5·Conv·(Δy)²  |  F = S·e^((r+u-q)T)',
    variables:
      'ModDur: durasi termodifikasi; y: Yield-to-Maturity (YTM); Δ, Γ, ν, Θ, ρ: sensitivitas harga opsi.',
    sourceFiles: ['src/pages/FixedIncomeDerivativesPage.tsx', 'src/pages/AcademicResearchLabPage.tsx', 'src/lib/institutionalAnalytics.ts'],
    apiEndpoints: ['GET /api/market/global-macro', 'GET /api/market/indices/^JKSE/history'],
    dbTables: ['index_prices', 'market_prices'],
    idxExampleTitle: 'Sensitivitas SBN Seri FR Tenor 10 Tahun terhadap Kenaikan Yield',
    idxExampleSteps: [
      'Obligasi SBN dengan nilai nominal Rp500 juta, kupon 6,625%, dan tingkat imbal hasil (YTM) 7,00% memiliki harga pasar bersih sekitar Rp486,7 juta dengan Modified Duration sekitar 6,80 tahun.',
      'Apabila kenaikan suku bunga BI-Rate memicu naiknya yield SBN sebesar +50 bps (+0,005), perkiraan penurunan nilai pasarnya adalah sekitar -6,80 × 0,005 × Rp486,7 juta, yaitu turun sekitar Rp16,55 juta.',
      'Efek konveksitas positif pada obligasi akan sedikit meredam penurunan harga aktual dibandingkan perkiraan garis lurus (aproksimasi linear) tersebut.',
    ],
    interpretation:
      'Bandingkan bond ladder bertenor bertahap vs obligasi bullet 10Y untuk menyeimbangkan arus kupon dan DV01; gunakan Lab Akademik (/academy) untuk mengecek apakah alpha saham berasal dari faktor SMB/HML.',
    limitations:
      'Kurva SBN berlabel REFERENCE_BENCHMARK dan kalkulator derivatif berlabel MODEL_BASED / SIMULATED (tidak terhubung orderbook PHEI atau bursa opsi saham tunggal).',
    quiz: {
      prompt: 'Jika Modified Duration sebuah SBN adalah 7,0 tahun dan imbal hasil (YTM) turun 100 bps (1,00%), bagaimana estimasi perubahan harganya?',
      options: ['Harga obligasi naik sekitar +7,0% (+ penyesuaian konveksitas positif)', 'Harga obligasi turun -7,0%', 'Harga obligasi tetap 0%'],
      correctIndex: 0,
      explanation:
        'Harga obligasi bergerak berlawanan dengan imbal hasil: ΔP/P ≈ -ModDur × (-0,01) = +7,0%, ditambah efek konveksitas positif.',
    },
  },
  {
    id: 'ai-intelligence-narratives',
    code: '12',
    track: 'FIXED_INCOME_AI',
    title: 'AI Grounded Market Intelligence vs Mesin Naratif Deterministik',
    subtitle: 'Membedakan sintesis berita Search Grounding Gemini dari aturan deterministik bebas halusinasi',
    route: '/dashboard',
    routeLabel: 'Lihat AI Intelligence',
    provenance: 'MODEL_BASED',
    overview:
      'Memadukan endpoint AI server-side (@google/genai gemini-4-hydrogen / fallback gemini-3.1-flash-lite + Google News RSS + googleSearch grounding) dengan dua mesin naratif deterministik client-side (quantNarrative.ts & fundamentalNarrative.ts).',
    theory:
      'Retrieval & Search-Grounded Financial Synthesis, Multi-Perspective Adversarial Debiasing, dan Deterministic Decision-Tree Advisory.',
    formula:
      'AI Prompts = ReadOnly(DB Metrics + RSS + Search Grounding)  |  Narrative Deterministik = f(Thresholds: MoS, F-Score, JB, Hurst)',
    variables:
      'TTL Cache: 30 menit (Daily Brief), 15 menit (Market Intelligence Summary).',
    sourceFiles: [
      'src/server/routes/quant.ts',
      'src/components/dashboard/MarketIntelligenceSummary.tsx',
      'src/components/research/FundamentalNarrativePanel.tsx',
      'src/components/quant/QuantNarrativePanel.tsx',
    ],
    apiEndpoints: [
      'GET/POST /api/ai/market-intelligence-summary',
      'GET/POST /api/ai/daily-brief',
      'POST /api/ai/multi-perspective',
      'POST /api/ai/copilot',
    ],
    dbTables: ['research_notes', 'investment_theses'],
    idxExampleTitle: 'Audit Berita Sentimen & Devil’s Advocate Portofolio',
    idxExampleSteps: [
      'Panel Market Intelligence Summary menarik berita terkini seputar BEI dan emiten yang Anda miliki (misalnya BBRI dan ADRO), lalu merangkum sentimennya serta melabeli dampaknya sebagai POSITIF, NETRAL, atau WASPADA lengkap dengan tautan sumber.',
      'Fitur Multi-Perspective Council menganalisis tesis investasi melalui 6 sudut pandang (Value, Growth, Quant, Macro, Risk, dan IDX Flow) ditambah lensa Adversarial Devil’s Advocate untuk menguji asumsi optimistis Anda.',
      'Sementara itu, panel Fundamental Narrative menghitung rekomendasi BELI, TAHAN, atau JUAL secara langsung di browser berdasarkan angka laporan keuangan tanpa risiko halusinasi model AI.',
    ],
    interpretation:
      'Gunakan AI LLM untuk membaca konteks berita tak terstruktur dan mencari blind-spot tesis, namun verifikasi seluruh angka valuasi & risiko terhadap tabel deterministik terminal.',
    limitations:
      'Endpoint AI memerlukan GEMINI_API_KEY di server (otomatis jatuh ke ringkasan deterministik yang bersih jika kuota habis atau kunci belum disetel).',
    quiz: {
      prompt: 'Mengapa perhitungan angka VaR, DCF, dan XIRR tidak pernah diserahkan ke prompt LLM di WealthTerminal?',
      options: [
        'Agar seluruh metrik finansial bersifat 100% deterministik, eksak, dan bebas halusinasi; AI hanya menafsirkan angka yang sudah dihitung sistem.',
        'Karena LLM tidak bisa membaca teks Bahasa Indonesia.',
        'Karena browser memblokir fungsi matematika JavaScript.',
      ],
      correctIndex: 0,
      explanation:
        'Memisahkan perhitungan numerik ke engine TypeScript/Python menjaga integritas matematis, sementara LLM berfokus pada sintesis berita dan penalaran lintas perspektif.',
    },
  },
];

export const THEORY_CURRICULUM_TOPICS: TheoryTopicItem[] = [
  { number: 1, topic: 'Pasar Keuangan & Mikrostruktur', theorySummary: 'Lot 100 saham BEI, sesi reguler WIB, turnover likuiditas & batas ARA/ARB.', verifiedModule: 'Pasar BEI & Liquidity Tier', route: '/markets', provenance: 'LIVE', note: 'Data IDX disinkronkan via Yahoo Finance v8 & baseline katalog.' },
  { number: 2, topic: 'Pasar Ekuitas (IHSG & Indeks)', theorySummary: 'Konstituen ^JKSE, LQ45, IDX30, sektor IDX-IC, ISSI Syariah & aksi korporasi.', verifiedModule: 'Pasar, Sektor & Dividen', route: '/sectors', provenance: 'LIVE', note: 'Mendukung filter Syariah & penyesuaian stock split/rights issue.' },
  { number: 3, topic: 'Pendapatan Tetap (Fixed Income)', theorySummary: 'Harga bersih obligasi, YTM, Durasi Macaulay/Modifikasi, Konveksitas, DV01, Nelson-Siegel.', verifiedModule: 'Obligasi SBN & Kurva Makro', route: '/derivatives-bonds', provenance: 'REFERENCE_BENCHMARK', note: 'Kurva SBN memakai titik acuan benchmark yang dapat diedit pengguna.' },
  { number: 4, topic: 'Analisis Fundamental Kuantitatif', theorySummary: 'Skor kekuatan keuangan Piotroski F-Score, Altman Z-Score & Greenblatt Magic Formula.', verifiedModule: 'Screener Multi-Faktor', route: '/screener', provenance: 'MODEL_BASED', note: 'Altman Z otomatis nonaktif untuk sektor Perbankan/Keuangan.' },
  { number: 5, topic: 'Analisis Laporan Keuangan', theorySummary: 'Laba Rugi, Neraca, Arus Kas, kualitas akrual (FCF/NI), serta translasi mata uang USD ke IDR.', verifiedModule: 'Riset Emiten & Narrative', route: '/research', provenance: 'LIVE', note: 'Laporan tahunan live ditarik via Yahoo Fundamentals Timeseries.' },
  { number: 6, topic: 'Valuasi Ekuitas Intrinsik', theorySummary: '5Y DCF, Reverse DCF, Gordon/Two-Stage DDM, APV, Owner Earnings, Residual Income & Graham.', verifiedModule: 'Lab Valuasi Multi-Model', route: '/valuation', provenance: 'MODEL_BASED', note: 'Dilengkapi matriks sensitivitas WACC × g terminal & football field.' },
  { number: 7, topic: 'Manajemen Portofolio & Akuntansi', theorySummary: 'AVG_COST vs FIFO, XIRR vs TWR, rebalancing lot 100, atribusi Brinson & IPS.', verifiedModule: 'Portofolio, Transaksi & IPS', route: '/portfolio', provenance: 'LIVE', note: 'Terisolasi penuh per Workspace User & mendukung target bobot DB.' },
  { number: 8, topic: 'Modern Portfolio Theory (MPT)', theorySummary: 'Efficient Frontier Mean-Variance, Min Variance, Max Sharpe & korelasi lintas aset.', verifiedModule: 'Optimizer Portofolio', route: '/risk', provenance: 'MODEL_BASED', note: 'Dihitung dari matriks kovarians return harian empiris emiten.' },
  { number: 9, topic: 'CAPM & Asset Pricing Multi-Faktor', theorySummary: 'Security Market Line, Jensen Alpha, Fama-French 3F/5F (SMB, HML, RMW, CMA) & Carhart 4F.', verifiedModule: 'Lab Akademik Asset Pricing', route: '/academy', provenance: 'MODEL_BASED', note: 'Faktor dibangun dari semesta BEI (atau proksi IHSG saat histori pendek).' },
  { number: 10, topic: 'Analisis Teknikal & Breadth', theorySummary: '18+ indikator (SMA/EMA/MACD/RSI/BB/ADX/ATR/Ichimoku/CMF/VWAP) + A/D & McClellan.', verifiedModule: 'Workbench Teknikal', route: '/technical', provenance: 'LIVE', note: 'Menggunakan TradingView Lightweight Charts v5 interaktif.' },
  { number: 11, topic: 'Keuangan Kuantitatif & Stokastik', theorySummary: 'Ito SDE (GBM, ABM, OU, Vasicek, Merton Jump, Heston), Black-Scholes, CRR & Black-Litterman.', verifiedModule: 'Lab Kuantitatif & Derivatif', route: '/quant-lab', provenance: 'SIMULATED', note: 'Jalur stokastik & opsi berlabel SIMULATED / MODEL_BASED.' },
  { number: 12, topic: 'Analisis Deret Waktu (Time-Series)', theorySummary: 'Stasioneritas ADF, autokorelasi ACF/PACF, Ljung-Box Q, GARCH(1,1) & Hurst R/S.', verifiedModule: 'Tab Ekonometrika Lab Kuant', route: '/quant-lab', provenance: 'LIVE', note: 'Menguji sifat statistik riil saham sebelum membangun strategi.' },
  { number: 13, topic: 'Pemodelan Statistik & Eksperimental', theorySummary: 'Jarque-Bera, Q-Q plot, OLS, PCA, Bayesian updater, 2-State Markov EM & Entropy/KL.', verifiedModule: 'Ekonometrika & Lab Eksperimental', route: '/quant-lab', provenance: 'EXPERIMENTAL_RESEARCH', note: 'Uji regime & informasi diberi label eksperimental agar hati-hati.' },
  { number: 14, topic: 'Perdagangan Algoritmik Sistematis', theorySummary: 'Aturan masuk/keluar mekanis (SMA Cross, RSI, MACD, Bollinger, Factor Rank) & Risk ATR sizing.', verifiedModule: 'Backtest Strategi Python', route: '/backtest', provenance: 'MODEL_BASED', note: 'Dieksekusi melalui python/backtester.py pure-stdlib.' },
  { number: 15, topic: 'Integritas Backtest & Bias Riset', theorySummary: 'Biaya transaksi BEI (0,15% / 0,25%), slippage, survivorship listing & audit look-ahead.', verifiedModule: 'Detail & Log Backtest', route: '/backtest', provenance: 'MODEL_BASED', note: 'Perhatikan caveat ratioMap snapshot terbaru pada strategi fundamental.' },
  { number: 16, topic: 'Manajemen Risiko Institusional', theorySummary: 'Hist/Param/MC VaR, CVaR, Euler Component VaR, Ulcer, Omega, Stress Test & 10% ADV.', verifiedModule: 'Analitik Risiko & Smart Alerts', route: '/risk', provenance: 'MODEL_BASED', note: 'Peringatan real-time disiarkan lewat WebSocket /ws/notifications.' },
  { number: 17, topic: 'Optimasi Alokasi & Risk Parity', theorySummary: 'Equal Weight, Min Variance, Max Sharpe, Equal Risk Contribution & Black-Litterman Views.', verifiedModule: 'Panel Optimizer Risiko', route: '/risk', provenance: 'MODEL_BASED', note: 'Membantu menghindari bobot ekstrem Markowitz murni.' },
  { number: 18, topic: 'Keuangan Perilaku (Behavioral Finance)', theorySummary: 'Dokumentasi tesis Bull/Bear sebelum eksekusi, Watchlist target & Devil’s Advocate AI.', verifiedModule: 'Jurnal Investasi & Watchlist', route: '/journal', provenance: 'LIVE', note: 'Mengurangi bias konfirmasi dan keputusan panik emosional.' },
  { number: 19, topic: 'Analisis Makroekonomi & Kurs', theorySummary: 'BI-Rate & Taylor Rule, sensitivitas USD/IDR, yield US 10Y, batu bara/emas & korelasi IHSG 6M.', verifiedModule: 'Global Macro Pulse & Kalender', route: '/markets', provenance: 'LIVE', note: 'Kalender ekonomi memadukan jadwal acuan dengan return sektor aktual.' },
  { number: 20, topic: 'Kecerdasan Buatan Riset Finansial', theorySummary: 'Search-grounded daily brief (Google Search + RSS) vs naratif deterministik bebas halusinasi.', verifiedModule: 'Market Intelligence & Riset AI', route: '/dashboard', provenance: 'MODEL_BASED', note: 'Didukung gemini-4-hydrogen dengan fallback otomatis ke ringkasan deterministik.' },
];

export const PRACTICE_EXERCISES: PracticeExerciseItem[] = [
  {
    id: 'ex-lvl1-ledger',
    level: 1,
    levelTitle: 'Level 1 · Akuntansi Portofolio',
    title: 'Menghitung Avg Cost & Realized P&L FIFO vs AVG_COST di BEI',
    prompt:
      'Anda melakukan deposit sebesar Rp50 juta. Pertama, Anda membeli 20 lot (2.000 lembar) saham BBCA pada harga Rp9.000 per lembar dengan fee beli 0,15%. Kedua, Anda membeli tambahan 30 lot (3.000 lembar) pada harga Rp9.500 per lembar dengan fee beli 0,15%. Terakhir, Anda menjual 25 lot (2.500 lembar) pada harga Rp10.000 per lembar dengan potongan fee jual dan PPh final sebesar 0,25%. Berapakah keuntungan terealisasi (Realized P&L) dengan metode FIFO?',
    options: ['+Rp2.153.375', '+Rp1.652.625', '+Rp2.500.000'],
    correctIndex: 0,
    workedSolution:
      '1. Pembelian pertama (Lot 1): 2.000 lembar × Rp9.000 × (1 + 0,15%) mengeluarkan total modal Rp18.027.000, sehingga harga rata-ratanya menjadi Rp9.013,50 per lembar. 2. Pembelian kedua (Lot 2): 3.000 lembar × Rp9.500 × (1 + 0,15%) mengeluarkan modal Rp28.542.750, dengan harga rata-rata Rp9.514,25 per lembar. 3. Penjualan 25 lot (2.500 lembar) pada harga Rp10.000 dikurangi biaya 0,25% menghasilkan penerimaan bersih sebesar Rp24.937.500. 4. Dengan metode FIFO, modal penjualan diambil dari 2.000 lembar Lot 1 (Rp18.027.000) ditambah 500 lembar Lot 2 (Rp4.757.125), sehingga total modal terjual adalah Rp22.784.125 dan keuntungan bersihnya sebesar +Rp2.153.375 (sedangkan metode AVG_COST menghasilkan +Rp1.652.625).',
    relatedRoute: '/transactions',
  },
  {
    id: 'ex-lvl2-valuation',
    level: 2,
    levelTitle: 'Level 2 · Fundamental & Valuasi',
    title: 'Pemilihan Model Valuasi Bank vs Non-Bank & Konversi USD',
    prompt:
      'Saat menganalisis emiten batu bara pelapor USD (seperti ADRO/ITMG) dibanding bank besar (BBCA), manakah pernyataan paling akurat?',
    options: [
      'Laporan USD wajib dikonversi dengan USD/IDR sebelum DCF agar sebanding dengan harga saham IDR; sedangkan bank lebih tepat dinilai memakai Two-Stage DDM / Residual Income.',
      'Bank harus dinilai dengan Altman Z-Score dan DER rendah di bawah 1,0x.',
      'Laporan USD dapat langsung dibagi jumlah saham tanpa konversi kurs karena rasio PER otomatis sama.',
    ],
    correctIndex: 0,
    workedSolution:
      'Harga saham di BEI berdenominasi IDR, sehingga FCF atau ekuitas USD yang tidak dikalikan kurs USD/IDR akan meremehkan nilai intrinsik ~15.500–16.000 kali. Untuk bank, DPK adalah liabilitas operasional sehingga DDM & Residual Income jauh lebih relevan daripada FCF standar.',
    relatedRoute: '/valuation',
  },
  {
    id: 'ex-lvl3-technical',
    level: 3,
    levelTitle: 'Level 3 · Teknikal & Factor Screening',
    title: 'Membaca Regime ADX vs Jebakan Value Komoditas',
    prompt:
      'Sebuah saham komoditas memiliki PER 3,5x dan Dividend Yield 16% setelah harga batu bara mencetak rekor tertinggi, sementara ADX(14) = 14. Bagaimana sikap analis yang disiplin?',
    options: [
      'Waspadai cyclical earnings trap pada PER rendah puncak siklus, dan gunakan strategi osilator/hati-hati karena ADX < 20 menandakan pasar tidak sedang trending kuat.',
      'Anggap dividen 16% terjamin abadi selamanya tanpa mengecek siklus harga komoditas.',
      'Masuk penuh memakai strategi MACD Trend agresif karena ADX rendah menandakan tren sangat kuat.',
    ],
    correctIndex: 0,
    workedSolution:
      'Emiten komoditas siklikal sering tampak paling "murah" secara trailing PER tepat di puncak laba sebelum harga komoditas turun. Di sisi teknikal, ADX < 20 menunjukkan absennya tren terarah.',
    relatedRoute: '/technical',
  },
  {
    id: 'ex-lvl4-quant',
    level: 4,
    levelTitle: 'Level 4 · Ekonometrika, Euler VaR & Backtest',
    title: 'Paradoks Risiko Bobot Kecil & Audit Backtest Python',
    prompt:
      'Portofolio berisi 70% BBCA (vol 20%) dan 30% saham high-beta (vol 65%), dan hasil backtest menunjukkan QUALITY_DIVIDEND menang jauh di 2021–2025. Apa dua temuan wajib analis?',
    options: [
      'Posisi 30% menyumbang >50% varians/Euler Component VaR karena risiko berskala kuadrat volatilitas, dan QUALITY_DIVIDEND perlu diwaspadai karena ratioMap DB memakai snapshot rasio terbaru.',
      'Posisi 30% pasti hanya menyumbang 30% risiko portofolio, dan QUALITY_DIVIDEND bebas seluruh bias historis.',
      'Jarque-Bera p < 0,001 membuktikan VaR Normal sudah sempurna untuk portofolio tersebut.',
    ],
    correctIndex: 0,
    workedSolution:
      'Kontribusi varians mandiri berskala (w·σ)²: 0,7²·0,2² = 0,0196 dibanding 0,3²·0,65² = 0,0380 (hampir 2× lipat!). Pada backtest, strategi teknikal (SMA/RSI/MACD) bersih dari look-ahead fundamental ratioMap.',
    relatedRoute: '/risk',
  },
  {
    id: 'ex-lvl5-sbn',
    level: 5,
    levelTitle: 'Level 5 · SBN Fixed Income & IPS Governance',
    title: 'Menghitung Dampak Kenaikan Yield +50 bps pada Obligasi SBN FR',
    prompt:
      'Anda memegang obligasi SBN senilai Rp500 juta dengan Modified Duration 6,80 tahun. Jika imbal hasil (YTM) pasar naik mendadak sebesar +50 bps (+0,50%), berapakah perkiraan penurunan nilai pasar linear obligasi tersebut?',
    options: ['-Rp17.000.000 (-3,40%)', '+Rp17.000.000 (+3,40%)', '-Rp3.400.000 (-0,68%)'],
    correctIndex: 0,
    workedSolution:
      'Berdasarkan aproksimasi linear durasi (ΔP ≈ -ModDur × Δy × Nilai), perhitungannya adalah -6,80 × 0,0050 × Rp500.000.000 sehingga nilainya turun sebesar -Rp17.000.000 (-3,40%). Pada kondisi pasar nyata, penurunan ini sedikit diredam oleh efek konveksitas positif obligasi.',
    relatedRoute: '/derivatives-bonds',
  },
];

export const CAPSTONE_STAGES: CapstoneStageItem[] = [
  {
    stageNumber: 1,
    id: 'cap-1',
    title: 'Mandat IPS & Konfigurasi Akuntansi BEI',
    objective: 'Tetapkan profil Workspace baru, metode FIFO, fee BEI (0,15% / 0,25%), serta batas risiko IPS.',
    tasks: [
      'Buat user workspace baru dengan modal awal sebesar Rp1.000.000.000.',
      'Aktifkan costBasisMethod FIFO & pajak dividen 10% di Pengaturan.',
      'Simpan aturan IPS (Maks 1 Saham 25%, Min Kas 15%, Plafon Vol 22%) di Portofolio.',
    ],
    route: '/settings',
    routeLabel: 'Atur Akun & Fee',
  },
  {
    stageNumber: 2,
    id: 'cap-2',
    title: 'Screener Kualitas, Valuasi & Komitmen Tesis',
    objective: 'Saring 6–8 saham LQ45/ISSI, hitung nilai intrinsik sesuai sektor, dan kunci tesis di Jurnal.',
    tasks: [
      'Filter kandidat LQ45 dengan ROE ≥ 14% dan Piotroski F-Score ≥ 6 di Screener.',
      'Nilai minimal 1 Bank (Two-Stage DDM / Residual Income) & 2 Non-Bank (5Y DCF + Reverse DCF).',
      'Simpan analisis Naratif Fundamental & Bull/Bear Thesis ke Jurnal Investasi.',
    ],
    route: '/valuation',
    routeLabel: 'Jalankan Valuasi',
  },
  {
    stageNumber: 3,
    id: 'cap-3',
    title: 'Validasi Ekonometrika & Backtest Bebas Bias',
    objective: 'Uji sifat deret waktu return dan bandingkan sistem teknikal Python dengan tolok ukur IHSG.',
    tasks: [
      'Periksa Jarque-Bera, GARCH(1,1) α+β, dan Hurst Exponent saham inti di Lab Kuant.',
      'Jalankan backtest SMA_CROSS vs RSI_REVERSION pada LQ45 dengan slippage 15 bps.',
      'Catat mengapa strategi teknikal terbebas dari bias look-ahead ratioMap.',
    ],
    route: '/backtest',
    routeLabel: 'Uji Backtest',
  },
  {
    stageNumber: 4,
    id: 'cap-4',
    title: 'Eksekusi Lot 100, Optimasi Risk Parity & Smart Alerts',
    objective: 'Alokasikan modal riil, seimbangkan Euler VaR, cek 6 Stress Test, dan pasang Alert otomatis.',
    tasks: [
      'Catat transaksi BUY kelipatan 100 lembar dengan tetap menjaga kas RDN ~15%.',
      'Bandingkan Equal Weight vs Risk Parity & Black-Litterman; pastikan tak ada posisi >35% Euler Risk.',
      'Pastikan seluruh posisi lolos Tier 1/2 (<5 hari 10% ADV) dan IPS berstatus PATUH.',
    ],
    route: '/risk',
    routeLabel: 'Audit Risiko & BL',
  },
  {
    stageNumber: 5,
    id: 'cap-5',
    title: 'Sintesis AI Search Grounding & Dossier Institusional',
    objective: 'Tantang tesis dengan Devil’s Advocate AI dan ekspor laporan lengkap multi-format.',
    tasks: [
      'Segarkan Market Intelligence Summary di Dasbor dan cek tautan berita sumber berita BEI.',
      'Jalankan Multi-Perspective Council (6 Lensa + Adversarial) pada posisi terbesar.',
      'Ekspor Laporan PDF, Excel 4-Sheet, Markdown Dossier & Backup JSON.',
    ],
    route: '/reports',
    routeLabel: 'Pusat Laporan',
  },
];

export const IDX_GLOSSARY_TERMS: GlossaryEntry[] = [
  { term: 'ADV (30D / 90D)', category: 'IDX_MARKET', indonesian: 'Nilai Transaksi Harian Rata-Rata', definition: 'Rata-rata nilai transaksi Rupiah harian; terminal memakai 10% ADV untuk menghitung hari keluar likuiditas aman (Tier 1/2/3).', route: '/risk' },
  { term: 'ADF Test', category: 'QUANT_RISK', indonesian: 'Uji Stasioneritas Augmented Dickey-Fuller', definition: 'Uji ekonometrika untuk memastikan apakah deret waktu return stasioner (tanpa unit root) dibanding level harga mentah.', route: '/quant-lab' },
  { term: 'ARA / ARB', category: 'IDX_MARKET', indonesian: 'Auto Rejection Atas / Bawah', definition: 'Batas persentase kenaikan/penurunan harga harian saham di BEI yang menciptakan risiko lompatan gap (dimodelkan di Merton Jump).', route: '/quant-lab' },
  { term: 'Black-Litterman', category: 'QUANT_RISK', indonesian: 'Model Alokasi Bayesian Black-Litterman', definition: 'Menggabungkan prior keseimbangan pasar (Π = δΣw) dengan pandangan return eksplisit analis dan tingkat keyakinannya.', route: '/risk' },
  { term: 'Block Bootstrap (21D)', category: 'QUANT_RISK', indonesian: 'Resampling Blok 21 Hari Trading', definition: 'Metode Monte Carlo non-parametrik mengambil blok historis 21 hari berurutan agar fat tails dan klaster volatilitas tetap terjaga.', route: '/quant-lab' },
  { term: 'Brinson-Fachler', category: 'VALUATION', indonesian: 'Atribusi Kinerja Sektoral', definition: 'Memecah selisih return terhadap IHSG menjadi efek Alokasi Sektor, Seleksi Saham, dan Interaksi.', route: '/dashboard' },
  { term: 'DCF & Reverse DCF', category: 'VALUATION', indonesian: 'Arus Kas Terdiskonto', definition: 'Menghitung nilai wajar dari PV FCF 5 tahun + Terminal Value; Reverse DCF memecahkan pertumbuhan yang sudah dihargai pasar.', route: '/valuation' },
  { term: 'DPK (Bank)', category: 'IDX_MARKET', indonesian: 'Dana Pihak Ketiga Nasabah', definition: 'Simpanan giro/tabungan/deposito nasabah bank; alasan rasio DER 6–8x normal pada bank besar BEI dan Altman Z dinonaktifkan.', route: '/screener' },
  { term: 'DV01 & Modified Duration', category: 'VALUATION', indonesian: 'Sensitivitas Harga Obligasi SBN', definition: 'DV01 mengukur perubahan nilai Rupiah obligasi untuk setiap pergeseran yield 1 basis poin (0,01%).', route: '/derivatives-bonds' },
  { term: 'Euler Component VaR', category: 'QUANT_RISK', indonesian: 'Dekomposisi Kontribusi VaR', definition: 'Memecah total VaR portofolio secara aditif eksak menjadi kontribusi risiko per emiten.', route: '/risk' },
  { term: 'GARCH(1,1)', category: 'QUANT_RISK', indonesian: 'Volatilitas Bersyarat Autoregresif', definition: 'Model varians waktu-nyata σ²_t = ω + α·ε²_{t-1} + β·σ²_{t-1} untuk menangkap pengelompokan volatilitas pasar.', route: '/quant-lab' },
  { term: 'HMETD (Rights Issue)', category: 'IDX_MARKET', indonesian: 'Hak Memesan Efek Terlebih Dahulu', definition: 'Penambahan saham baru oleh emiten BEI kepada pemegang saham lama yang menyesuaikan total unit dan average cost di ledger.', route: '/transactions' },
  { term: 'Hurst Exponent (H)', category: 'QUANT_RISK', indonesian: 'Eksponen Persistensi R/S', definition: 'H < 0,45 menandakan sifat mean-reverting, ~0,50 acak (random walk), dan > 0,55 tren persisten.', route: '/quant-lab' },
  { term: 'IPS', category: 'SYSTEM', indonesian: 'Investment Policy Statement', definition: 'Mandat tata kelola portofolio pribadi (batas saham, sektor, kas minimum, Syariah ISSI, plafon volatilitas) yang diaudit live.', route: '/portfolio' },
  { term: 'Jarque-Bera (JB)', category: 'QUANT_RISK', indonesian: 'Uji Normalitas Skewness & Kurtosis', definition: 'Uji χ² dua derajat kebebasan; nilai p < 0,05 menandakan distribusi return berekor tebal (tidak normal).', route: '/quant-lab' },
  { term: 'Lot BEI (100 lembar)', category: 'IDX_MARKET', indonesian: 'Satuan Perdagangan Standar BEI', definition: 'Order saham reguler BEI wajib dalam kelipatan 100 lembar; dipatuhi oleh Rebalancer dan Backtester Python.', route: '/backtest' },
  { term: 'mockDb Failover', category: 'SYSTEM', indonesian: 'Penyimpanan JSON Cadangan Lokal', definition: 'Proxy Drizzle otomatis (.data/wealthterminal-mockdb.json) bila koneksi PostgreSQL tidak tersedia agar terminal tetap jalan.', route: '/data-center' },
  { term: 'PPh Final Jual (0,1%)', category: 'IDX_MARKET', indonesian: 'Pajak Penjualan Saham BEI', definition: 'Pajak penghasilan final 0,1% dari nilai transaksi penjualan kotor saham yang tergabung dalam default sell fee 0,25%.', route: '/settings' },
  { term: 'Piotroski F-Score', category: 'VALUATION', indonesian: 'Skor Kesehatan Fundamental 0–9', definition: 'Sembilan pemeriksaan biner atas profitabilitas, arus kas, leverage, dan pertumbuhan penjualan/margin.', route: '/screener' },
  { term: 'TWR vs XIRR', category: 'VALUATION', indonesian: 'Imbal Hasil Tertimbang Waktu vs Uang', definition: 'TWR mengukur performa strategi murni bebas efek setoran; XIRR mengukur imbal hasil aktual atas arus kas investor.', route: '/portfolio' },
] as GlossaryEntry[];
