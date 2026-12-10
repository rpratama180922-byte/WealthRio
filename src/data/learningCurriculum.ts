export type LearningTrackId =
  | 'PORTFOLIO_LEDGER'
  | 'FUNDAMENTAL_VALUATION'
  | 'TECHNICAL_BACKTEST'
  | 'QUANT_RISK'
  | 'FIXED_INCOME_AI'
  | 'DATA_GOVERNANCE_PHASE3';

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
    label: 'Portofolio dan Ledger',
    description: 'Akuntansi investasi BEI AVG_COST dan FIFO, XIRR vs TWR, Brinson, IPS, dan Simulasi Multi-Industri.',
    targetLevel: 'Dasar hingga Menengah',
  },
  {
    id: 'FUNDAMENTAL_VALUATION',
    label: 'Fundamental dan Research',
    description: 'Screener multi-faktor, 20 submodul Research Workbench, Three-Statement Model, DCF, DDM, dan Residual Income.',
    targetLevel: 'Menengah',
  },
  {
    id: 'TECHNICAL_BACKTEST',
    label: 'Teknikal dan Quant Lab',
    description: 'Pasar BEI, Breadth, Smart Money Lab, 18+ indikator, dan 15 submodul Quantitative Lab berbasis Python AST.',
    targetLevel: 'Menengah hingga Lanjut',
  },
  {
    id: 'QUANT_RISK',
    label: 'Ekonofisika dan Risiko',
    description: 'Physics Surge Engine, Ekonometrika ADF GARCH PCA, Stokastik SDE, Block Bootstrap, Euler VaR, dan Black-Litterman.',
    targetLevel: 'Lanjut dan Institusional',
  },
  {
    id: 'FIXED_INCOME_AI',
    label: 'SBN, Akademi dan Laporan',
    description: 'Kurva SBN Nelson-Siegel, DV01, Black-Scholes, CAPM dan FF5, Jurnal Investasi, serta Pusat Laporan Institusional.',
    targetLevel: 'Spesialis',
  },
  {
    id: 'DATA_GOVERNANCE_PHASE3',
    label: 'Data, Phase 3 dan Audit',
    description: '17 submodul Data Intelligence, 7 modul Decision Intelligence Phase 3, Backup Google Drive, System Atlas, dan UWSAE.',
    targetLevel: 'Arsitektur dan Tata Kelola',
  },
];

export const LEARNING_MODULES: LearningModule[] = [
  {
    id: 'ledger-xirr-twr',
    code: '01',
    track: 'PORTFOLIO_LEDGER',
    title: 'Ledger Multi-User, Kepemilikan, Transaksi dan XIRR vs TWR',
    subtitle: 'Memisahkan keterampilan alokasi aset dari pengaruh waktu setoran dan penarikan modal',
    route: '/portfolio',
    routeLabel: 'Buka Portofolio',
    provenance: 'LIVE',
    overview:
      'Mencatat BUY, SELL, DEPOSIT, WITHDRAWAL, DIVIDEND, STOCK_SPLIT, dan HMETD secara kronologis per profil workspace di menu Portofolio, Kepemilikan, dan Transaksi sesuai aturan seratus lembar per lot BEI.',
    theory:
      'Double-Entry Investment Accounting, Time-Weighted Return berstandar GIPS, serta Money-Weighted Return atau XIRR.',
    formula:
      'C_unit = (q x P + Fee + Tax) / q, XIRR menyelesaikan jumlah arus kas diskonto sama dengan nol, TWR = perkalian pertumbuhan sub-periode dikurangi satu',
    variables:
      'q adalah jumlah lembar saham kelipatan seratus, P adalah harga eksekusi dalam Rupiah, CF_t adalah setoran atau penarikan eksternal, dan V_t adalah nilai portofolio.',
    sourceFiles: ['src/lib/finance.ts', 'src/pages/PortfolioPages.tsx'],
    apiEndpoints: ['GET /api/portfolios', 'POST /api/transactions'],
    dbTables: ['portfolios', 'transactions', 'investment_accounts', 'portfolio_targets'],
    idxExampleTitle: 'Simulasi BBCA AVG_COST dibanding FIFO dengan Fee dan Pajak BEI',
    idxExampleSteps: [
      'Anda membeli 50 lot atau 5.000 lembar saham BBCA pada harga Rp9.000 dengan biaya beli 0,15% sebesar Rp67.500, sehingga total modal keluar Rp45.067.500 dan harga rata-rata menjadi Rp9.013,50.',
      'Anda menambah 50 lot lagi pada harga Rp9.800 dengan biaya beli Rp73.500, sehingga total menjadi 100 lot dengan harga rata-rata gabungan Rp9.414,10 per lembar.',
      'Ketika menjual 40 lot pada harga Rp10.200 dikurangi biaya jual dan PPh final 0,25% sebesar Rp102.000, kas bersih yang masuk ke RDN adalah Rp40.698.000.',
      'Dengan metode AVG_COST keuntungan terealisasi tercatat Rp3.041.600, sedangkan metode FIFO mencatat Rp4.644.000 karena lot harga Rp9.013,50 dianggap terjual lebih dahulu.',
    ],
    interpretation:
      'Apabila TWR mengalahkan IHSG namun XIRR tertinggal di bawah TWR, berarti pilihan saham Anda sebenarnya tepat tetapi waktu penambahan modal sering terjadi saat harga sudah tinggi.',
    limitations:
      'Penjualan saham di BEI selalu dikenai PPh Final 0,1% dari nilai bruto penjualan baik saat untung maupun rugi sehingga pilihan metode akuntansi tetap memengaruhi pencatatan laba.',
    quiz: {
      prompt: 'Mengapa investor ritel perlu membandingkan TWR dengan XIRR saat rutin menambah modal bulanan?',
      options: [
        'TWR menetralkan waktu top-up untuk mengukur kualitas strategi, sedangkan XIRR mengukur imbal hasil riil atas uang yang tertanam.',
        'XIRR selalu lebih tinggi daripada TWR ketika harga pasar sedang turun tajam.',
        'TWR hanya menghitung dividen tunai tanpa memasukkan selisih harga beli dan jual.',
      ],
      correctIndex: 0,
      explanation:
        'Time-Weighted Return memutus pengaruh arus kas eksternal setiap kali ada setoran sehingga adil dibandingkan langsung dengan pergerakan indeks IHSG.',
    },
  },
  {
    id: 'brinson-xray-ips',
    code: '02',
    track: 'PORTFOLIO_LEDGER',
    title: 'X-Ray Konsentrasi, Brinson Attribution dan Tata Kelola IPS',
    subtitle: 'Mengukur Herfindahl-Hirschman Index, efek alokasi sektor, dan audit batas kebijakan pribadi',
    route: '/holdings',
    routeLabel: 'Buka Kepemilikan dan X-Ray',
    provenance: 'MODEL_BASED',
    overview:
      'Mengubah daftar posisi saham di halaman Portofolio dan Kepemilikan menjadi peta konsentrasi HHI, atribusi Brinson-Fachler terhadap IHSG, serta audit otomatis Investment Policy Statement.',
    theory:
      'Herfindahl-Hirschman Index, Brinson-Fachler Performance Attribution, dan tata kelola mandat Investment Policy Statement.',
    formula:
      'HHI = jumlah kuadrat bobot emiten, Effective N = 1 / HHI, Alloc_k = (w_p - w_b) x (R_b - R_total)',
    variables:
      'w_i adalah bobot emiten di portofolio, w_p dan w_b adalah bobot sektor portofolio terhadap tolok ukur, R_p dan R_b adalah imbal hasil masing-masing sektor.',
    sourceFiles: ['src/lib/portfolioXRay.ts', 'src/lib/quantExpansion.ts', 'src/components/portfolio/AssetAllocationXRay.tsx'],
    apiEndpoints: ['GET /api/portfolios', 'GET /api/market/sectors'],
    dbTables: ['portfolios', 'sectors', 'user_settings'],
    idxExampleTitle: 'Audit Konsentrasi Tiga Saham Perbankan Besar',
    idxExampleSteps: [
      'Misalkan portofolio berisi 45% saham BBCA, 35% saham BBRI, dan 20% saham BMRI yang semuanya berada di satu sektor Keuangan.',
      'Perhitungan konsentrasi menghasilkan nilai HHI sebesar 0,365 yang berarti jumlah saham efektif sebenarnya hanya setara 2,74 saham independen.',
      'Jika Anda memasang aturan IPS maksimal 25% per saham dan 40% per sektor, panel pengawasan otomatis memberi tanda peringatan agar Anda melakukan penyeimbangan ulang.',
    ],
    interpretation:
      'Nilai Effective N yang jauh lebih kecil dari jumlah baris saham menandakan dana terlalu menumpuk di satu atau dua emiten saja.',
    limitations:
      'Aturan IPS pribadi dan target perencanaan disimpan per profil pengguna di browser serta ikut tercadangkan saat memakai Backup JSON atau Google Drive.',
    quiz: {
      prompt: 'Dalam analisis atribusi Brinson-Fachler, komponen mana yang membuktikan keahlian memilih saham terbaik di dalam suatu sektor?',
      options: ['Selection Effect', 'Allocation Effect', 'Cash Drag Basis Points'],
      correctIndex: 0,
      explanation:
        'Selection Effect mengukur selisih kinerja saham yang Anda pilih dibandingkan rata-rata sektornya pada tolok ukur indeks.',
    },
  },
  {
    id: 'multi-industry-simulation-watchlist',
    code: '03',
    track: 'PORTFOLIO_LEDGER',
    title: 'Simulasi Portofolio Multi-Industri, Watchlist dan Smart Alerts WebSocket',
    subtitle: 'Merancang komposisi lintas sektor virtual serta mengaktifkan pemantauan harga dan risiko otomatis',
    route: '/portfolio-simulation',
    routeLabel: 'Buka Simulasi Multi-Industri',
    provenance: 'SIMULATED',
    overview:
      'Membangun skenario portofolio gabungan lintas industri BEI sebelum eksekusi nyata sekaligus memasang daftar pantauan di halaman Watchlist dengan notifikasi real-time berbasis WebSocket.',
    theory:
      'Cross-Sector Diversification, Paper Trading Ledger, dan Real-Time Threshold Surveillance.',
    formula:
      'Bobot Simulasi = Alokasi Industri i / Total Modal Simulasi, Peringatan aktif saat Harga atau VaR melewati Ambang Batas',
    variables:
      'Modal simulasi virtual dalam Rupiah, target bobot tiap sektor industri, serta ambang batas harga beli atau batas risiko.',
    sourceFiles: ['src/pages/PortfolioSimulatorPage.tsx', 'src/components/portfolio/PortfolioAlertsPanel.tsx', 'src/server/services/portfolioAlertEngine.ts'],
    apiEndpoints: ['GET /api/simulation/portfolios', 'POST /api/portfolio-alerts/evaluate'],
    dbTables: ['portfolio_alert_rules', 'portfolio_notifications', 'watchlists'],
    idxExampleTitle: 'Uji Komposisi Sektor Keuangan, Konsumer dan Energi sebelum Beli',
    idxExampleSteps: [
      'Di halaman Simulasi Multi-Industri, Anda mengalokasikan modal virtual ke sektor perbankan 40%, telekomunikasi 30%, dan energi 30%.',
      'Anda mengamati bagaimana gabungan saham tersebut menurunkan volatilitas harian dibanding menaruh seluruh dana di satu industri siklikal.',
      'Setelah yakin, Anda memasukkan kandidat harga masuk ke Watchlist sehingga WebSocket alert langsung memberi tahu ketika harga menyentuh area target.',
    ],
    interpretation:
      'Simulasi Multi-Industri melatih intuisi korelasi antarsektor tanpa risiko kehilangan uang sungguhan selama masa pengujian.',
    limitations:
      'Hasil simulasi virtual belum memperhitungkan kondisi antrean order book tipis apabila Anda berencana masuk dengan modal institusi besar.',
    quiz: {
      prompt: 'Apa keuntungan utama menggabungkan Simulasi Multi-Industri dengan Watchlist Smart Alerts?',
      options: [
        'Anda dapat menguji keseimbangan antarsektor terlebih dahulu lalu menunggu harga masuk secara disiplin lewat notifikasi real-time.',
        'Anda bisa mengeksekusi transaksi otomatis ke rekening sekuritas tanpa persetujuan.',
        'Semua saham komoditas otomatis dijamin selalu naik.',
      ],
      correctIndex: 0,
      explanation:
        'Simulasi menguji struktur diversifikasi secara aman, sedangkan Watchlist WebSocket menjaga disiplin menunggu titik harga yang telah direncanakan.',
    },
  },
  {
    id: 'dashboard-macro-markets-breadth',
    code: '04',
    track: 'TECHNICAL_BACKTEST',
    title: 'Dasbor Eksekutif, Pasar BEI, Sektor IDX-IC dan Market Breadth',
    subtitle: 'Membaca kesehatan reli IHSG, denyut makro global, kalender ekonomi, dividen, dan peta panas sektor',
    route: '/markets',
    routeLabel: 'Buka Pasar BEI',
    provenance: 'LIVE',
    overview:
      'Menyajikan ringkasan kekayaan di Dasbor, denyut makro BI-Rate dan USD terhadap IDR, Daftar Saham, Dividen dan Aksi Korporasi, Intelijen Sektor IDX-IC, serta statistik Market Breadth.',
    theory:
      'Market Breadth Divergence, McClellan Oscillator, Taylor Rule Macro Sensitivity, dan klasifikasi sebelas sektor IDX-IC.',
    formula:
      'McClellan = EMA 19 hari (Adv - Dec) dikurangi EMA 39 hari (Adv - Dec), Rasio Breadth = Persentase emiten di atas SMA 50',
    variables:
      'Adv adalah jumlah saham naik harian, Dec adalah saham turun, dan SMA50 adalah rata-rata harga penutupan lima puluh hari.',
    sourceFiles: ['src/pages/DashboardPage.tsx', 'src/pages/MarketsAndStocksPages.tsx', 'src/components/market/MarketHeatmap.tsx', 'src/components/market/GlobalMacroPulsePanel.tsx'],
    apiEndpoints: ['GET /api/market/overview', 'GET /api/market/stocks', 'GET /api/market/sectors', 'GET /api/market/global-macro'],
    dbTables: ['assets', 'sectors', 'market_prices', 'index_prices'],
    idxExampleTitle: 'Mendeteksi Reli IHSG Semu Saat Saham Mayoritas Turun',
    idxExampleSteps: [
      'IHSG tampak menguat 0,85% dalam satu hari karena lonjakan dua emiten berkapitalisasi raksasa.',
      'Saat membuka bagian Breadth di Pasar BEI, terlihat hanya 14 saham yang menguat dibanding 34 saham yang melemah dan persentase saham di atas SMA50 turun ke 36%.',
      'McClellan Oscillator ikut menukik negatif sehingga Anda sadar bahwa penguatan indeks tidak merata ke seluruh pasar.',
    ],
    interpretation:
      'Reli pasar yang sehat selalu ditandai konfirmasi naiknya IHSG bersama garis Advance Decline serta dominasi sektor pada peta panas IDX-IC.',
    limitations:
      'Statistik breadth dihitung dari semesta saham likuid pilihan di katalog aplikasi, bukan seluruh sembilan ratus emiten tercatat.',
    quiz: {
      prompt: 'Apa arti penting ketika IHSG mencetak rekor baru tetapi persentase saham di atas SMA50 justru merosot di bawah 40%?',
      options: [
        'Terjadi divergensi breadth negatif karena kenaikan hanya ditopang segelintir saham raksasa.',
        'Seluruh sektor IDX-IC sedang menguat serentak.',
        'Itu adalah tanda pasti pasar akan naik tanpa koreksi.',
      ],
      correctIndex: 0,
      explanation:
        'Divergensi breadth negatif menunjukkan partisipasi reli semakin sempit sehingga risiko pembalikan arah indeks meningkat.',
    },
  },
  {
    id: 'screener-quality',
    code: '05',
    track: 'FUNDAMENTAL_VALUATION',
    title: 'Screener Multi-Faktor Piotroski F-Score, Altman Z dan Magic Formula',
    subtitle: 'Menyaring emiten berkualitas tinggi sambil menghindari jebakan nilai di sektor siklikal dan bank',
    route: '/screener',
    routeLabel: 'Buka Screener',
    provenance: 'MODEL_BASED',
    overview:
      'Menyaring semesta emiten BEI berdasarkan rasio valuasi PER dan PBV, profitabilitas ROE, status Syariah ISSI, Piotroski F-Score, Altman Z-Score, dan peringkat Greenblatt Magic Formula.',
    theory:
      'Piotroski F-Score sembilan sinyal, Altman Z-Score kebangkrutan manufaktur, dan Greenblatt Magic Formula.',
    formula:
      'F-Score bernilai 0 sampai 9, Altman Z = 1.2 X1 + 1.4 X2 + 3.3 X3 + 0.6 X4 + 1.0 X5, Earnings Yield = 1 / PER',
    variables:
      'X1 hingga X5 mewakili rasio modal kerja, laba ditahan, laba operasional terhadap aset, nilai pasar terhadap utang, dan perputaran aset.',
    sourceFiles: ['src/lib/quantModels.ts', 'src/pages/ScreenerPage.tsx'],
    apiEndpoints: ['GET /api/market/stocks', 'GET /api/screeners'],
    dbTables: ['financial_ratios', 'custom_screeners'],
    idxExampleTitle: 'Perbedaan Membaca Skor Altman Z pada ASII dan BBCA',
    idxExampleSteps: [
      'Saham manufaktur dan otomotif seperti ASII memiliki struktur modal kerja dan rasio utang sehat sehingga menghasilkan Altman Z di atas 2,99 dan masuk zona aman.',
      'Pada bank besar seperti BBCA, struktur neraca didominasi Dana Pihak Ketiga milik nasabah yang secara akuntansi dicatat sebagai liabilitas.',
      'Karena itu aplikasi otomatis menonaktifkan Altman Z untuk emiten bank menjadi status khusus agar dana simpanan nasabah tidak dikira utang bermasalah.',
    ],
    interpretation:
      'Nilai F-Score tujuh ke atas menunjukkan perbaikan fundamental yang solid, sementara Magic Formula membantu menemukan bisnis efisien yang masih dihargai murah.',
    limitations:
      'Penyaringan rasio cepat memakai angka laporan tahunan terbaru di database sehingga tetap perlu diverifikasi di Research Workbench.',
    quiz: {
      prompt: 'Mengapa skor Altman Z-Score dinonaktifkan otomatis untuk saham perbankan BEI seperti BBCA atau BBRI?',
      options: [
        'Karena dana simpanan nasabah DPK dicatat sebagai liabilitas sehingga mendistorsi rumus utang manufaktur.',
        'Karena bank tidak pernah menerbitkan laporan keuangan.',
        'Karena saham perbankan tidak memiliki harga penutupan harian.',
      ],
      correctIndex: 0,
      explanation:
        'Model Altman Z dirancang khusus untuk perusahaan manufaktur dan perdagangan, bukan neraca perbankan yang berbisnis mengelola simpanan nasabah.',
    },
  },
  {
    id: 'research-workbench-20-submodules',
    code: '06',
    track: 'FUNDAMENTAL_VALUATION',
    title: 'Institutional Research Workbench 20 Submodul Analisis Emiten',
    subtitle: 'Menguasai alur lengkap dari Overview, Profil Bisnis, Kualitas Laba, Tiga Laporan hingga Debat Tesis dan Arsip',
    route: '/research-workbench/overview',
    routeLabel: 'Buka Research Workbench',
    provenance: 'MODEL_BASED',
    overview:
      'Menyediakan dua puluh submodul berurutan dari 01 Overview, 02 Company Workspace, 03 Profile, 04 Business Model, 05 Segments, 06 Industry Peers, 07 Governance, 08 Financials, 09 Earnings Quality, 10 Fundamental Score, 11 Forecasting, 12 Valuation, 13 Scenarios, 14 Thesis, 15 Bull Bear Debate, 16 Evidence Manager, 17 Catalysts Risks, 18 Version Control, 19 Analyst Report, hingga 20 History Archive.',
    theory:
      'Institutional Equity Research Pipeline, Accrual Earnings Quality Audit, Evidence-Linked Investment Memo, dan Adversarial Debiasing.',
    formula:
      'Kualitas Akrual = Free Cash Flow / Laba Bersih, Skor Fundamental = Jumlah (Bobot Dimensi x Skor Dimensi)',
    variables:
      'Bukti sumber laporan tahunan, tingkat keyakinan, bobot dimensi fundamental, serta versi revisi memo riset.',
    sourceFiles: [
      'src/pages/InstitutionalResearchWorkbenchPage.tsx',
      'src/modules/research-workbench/OverviewWorkspaceViews.tsx',
      'src/modules/research-workbench/BusinessAndFinancialsViews.tsx',
      'src/modules/research-workbench/ThesisDebateEvidenceViews.tsx',
    ],
    apiEndpoints: ['GET /api/v1/research-workbench/overview', 'GET /api/v1/research-workbench/company/:symbol'],
    dbTables: ['research_workspaces', 'research_thesis_evidence', 'research_debates', 'research_analyst_reports'],
    idxExampleTitle: 'Menilai Kualitas Laba dan Membangun Argumen Bull vs Bear Emiten Konsumer',
    idxExampleSteps: [
      'Pada submodul 04 Business Model dan 05 Segment Analysis, analis memetakan segmen produk utama penyumbang margin laba tertinggi.',
      'Di submodul 09 Earnings Quality, analis membandingkan laba bersih terhadap arus kas operasional untuk memastikan pertumbuhan bukan hasil piutang menumpuk.',
      'Terakhir, seluruh argumen pro dan kontra di submodul 14 hingga 17 dikunci dengan tautan halaman bukti laporan keuangan dan diekspor lewat submodul 19 Analyst Report.',
    ],
    interpretation:
      'Semakin lengkap catatan bukti di Evidence Manager dan perdebatan Bull vs Bear, semakin tahan tesis investasi Anda dari bias emosional saat harga bergejolak.',
    limitations:
      'Sebagian catatan kualitatif seperti parit bisnis dan argumen debat membutuhkan ketelitian pengisian oleh pengguna sendiri.',
    quiz: {
      prompt: 'Apa fungsi utama memisahkan submodul 15 Bull/Bear Debate dan 16 Evidence Manager di Research Workbench?',
      options: [
        'Memaksa analis menguji skenario terburuk dan menautkan setiap klaim ke sumber data terverifikasi sebelum membeli.',
        'Menghapus seluruh laporan keuangan masa lalu dari database.',
        'Mengubah harga saham secara langsung di papan perdagangan BEI.',
      ],
      correctIndex: 0,
      explanation:
        'Debat dua arah dan manajemen bukti mengurangi bias konfirmasi sehingga keputusan investasi berdiri di atas fakta yang bisa diaudit.',
    },
  },
  {
    id: 'valuation-dcf-ddm',
    code: '07',
    track: 'FUNDAMENTAL_VALUATION',
    title: 'Lab Valuasi Multi-Model, Three-Statement Forecast dan Konversi USD',
    subtitle: 'Menghitung nilai intrinsik dengan 5Y DCF, Reverse DCF, Two-Stage DDM, APV dan Residual Income',
    route: '/valuation',
    routeLabel: 'Buka Lab Valuasi',
    provenance: 'MODEL_BASED',
    overview:
      'Mengambil laporan keuangan tahunan live lengkap dengan konversi otomatis kurs USD ke IDR bagi emiten komoditas, lalu menyusun proyeksi tiga laporan keuangan dan valuasi Football Field.',
    theory:
      'Discounted Cash Flow, Reverse DCF, Two-Stage Dividend Discount Model, Adjusted Present Value, dan Ohlson Residual Income.',
    formula:
      'Enterprise Value = Jumlah PV FCF 5 tahun + PV Terminal Value, Intrinsic Price = (EV - Net Debt) / Shares',
    variables:
      'FCF adalah arus kas bebas tahunan, WACC adalah biaya modal tertimbang, g adalah tingkat pertumbuhan terminal, dan Net Debt adalah utang bersih.',
    sourceFiles: ['src/pages/ResearchAndValuationPages.tsx', 'src/components/valuation/ThreeStatementForecastPanel.tsx', 'src/lib/finance.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol', 'POST /api/market/stocks/:symbol/financials/sync'],
    dbTables: ['financial_periods', 'financial_statements', 'fx_rates'],
    idxExampleTitle: 'Valuasi TLKM dengan DCF vs BMRI dengan Two-Stage DDM',
    idxExampleSteps: [
      'Untuk emiten non-bank seperti TLKM, proyeksi Free Cash Flow lima tahun didiskontokan dengan WACC 10% dan pertumbuhan terminal 3,5% untuk memperoleh Margin of Safety terhadap harga pasar.',
      'Untuk emiten batu bara pelapor dolar seperti ADRO atau ITMG, sistem terlebih dahulu mengalikan seluruh pos USD dengan kurs USD/IDR agar setara dengan harga saham Rupiah.',
      'Untuk emiten perbankan seperti BMRI, analis memilih model Two-Stage DDM dan Residual Income karena arus kas bank berfluktuasi mengikuti penyaluran kredit.',
    ],
    interpretation:
      'Reverse DCF menyingkap ekspektasi pertumbuhan laba berapa persen yang sudah terpasang di harga pasar saat ini; utamakan Margin of Safety minimal 15 sampai 20 persen.',
    limitations:
      'Terminal Value kerap menyumbang lebih dari separuh nilai DCF sehingga perubahan kecil pada asumsi WACC atau pertumbuhan terminal langsung menggeser harga wajar.',
    quiz: {
      prompt: 'Mengapa laporan keuangan emiten pelapor mata uang USD wajib dikalikan kurs USD/IDR sebelum menghitung harga wajar DCF per lembar?',
      options: [
        'Karena harga saham di Bursa Efek Indonesia diperdagangkan dalam Rupiah sehingga tanpa konversi nilai wajar akan salah ribuan kali lipat.',
        'Karena bank di Indonesia hanya menerima dividen dalam Yen Jepang.',
        'Karena rasio PER berubah menjadi nilai negatif tanpa kurs.',
      ],
      correctIndex: 0,
      explanation:
        'Menyamakan satuan mata uang laporan keuangan ke Rupiah wajib dilakukan sebelum membandingkan nilai intrinsik dengan harga pasar BEI.',
    },
  },
  {
    id: 'smart-money-event-study',
    code: '08',
    track: 'TECHNICAL_BACKTEST',
    title: 'Smart Money Lab, Broker L2 Ledger dan News Event Study CAR',
    subtitle: 'Membedakan proksi volume OHLCV secara jujur dari data broker impor serta mengukur abnormal return katalis',
    route: '/smart-money-lab',
    routeLabel: 'Buka Smart Money Lab',
    provenance: 'MODEL_BASED',
    overview:
      'Menghadirkan empat tab analisis yaitu Stock 360 dan Pemeringkat Smart Money berbasis Python, Impor Broker L2 CSV, Studi Peristiwa Berita CAR, serta Riset AI terpadu.',
    theory:
      'Microstructure Proxy Analysis, Relative Volume, Close Location Value, dan Event Study Cumulative Abnormal Return.',
    formula:
      'RVOL = Volume Hari Ini / Rata-Rata Volume 20 Hari, CLV = ((Close - Low) - (High - Close)) / (High - Low)',
    variables:
      'Volume transaksi harian, rentang harga High dan Low harian, serta jendela tanggal peristiwa sebelum dan sesudah berita.',
    sourceFiles: ['src/pages/SmartMoneyLabPage.tsx', 'python/smart_money_lab.py', 'src/server/routes/smartMoney.ts'],
    apiEndpoints: ['GET /api/smart-money/overview', 'POST /api/smart-money/broker-import', 'POST /api/smart-money/event-study'],
    dbTables: ['market_prices', 'smart_money_broker_rows', 'smart_money_events'],
    idxExampleTitle: 'Membaca Konfirmasi Akumulasi RVOL dan CLV serta Dampak Berita',
    idxExampleSteps: [
      'Di tab Stock 360, sebuah saham mencatat lonjakan Relative Volume 2,6 kali normal disertai Close Location Value mendekati +0,85 yang menandakan permintaan menyerap pasokan hingga penutupan.',
      'Apabila pengguna mengimpor file ringkasan broker di tab Broker L2, sistem menggabungkan konsentrasi pembelian bersih broker top secara transparan.',
      'Di tab News and Event Study, grafik Cumulative Abnormal Return menguji apakah harga bereaksi lebih awal sebelum pengumuman resmi diterbitkan.',
    ],
    interpretation:
      'Gunakan RVOL dan CLV sebagai saringan objektif pergerakan dana, dan selalu bedakan label proksi OHLCV dari data broker L2 yang diimpor langsung.',
    limitations:
      'Tanpa unggahan ringkasan broker CSV dari pengguna, aplikasi secara jujur menyatakan analisis aliran dana berasal dari proksi harga dan volume harian.',
    quiz: {
      prompt: 'Apa arti kombinasi RVOL tinggi di atas 2,0x dengan nilai Close Location Value mendekati -1?',
      options: [
        'Terjadi lonjakan volume transaksi namun harga terus ditekan dan ditutup di dasar harian yang menandakan distribusi kuat.',
        'Terjadi pembelian institusi agresif yang menutup harga di puncak tertinggi.',
        'Volume perdagangan sangat sepi dan tidak ada minat pasar.',
      ],
      correctIndex: 0,
      explanation:
        'CLV mendekati -1 berarti harga penutupan jatuh tepat di titik terendah hari itu meskipun volume melonjak tinggi, mencerminkan dominasi tekanan jual.',
    },
  },
  {
    id: 'technical-workbench',
    code: '09',
    track: 'TECHNICAL_BACKTEST',
    title: 'Analisis Teknikal 18+ Indikator dan TradingView Charts',
    subtitle: 'Menyelaraskan indikator tren, osilator mean-reversion dan manajemen jarak stop-loss berbasis ATR',
    route: '/technical',
    routeLabel: 'Buka Analisis Teknikal',
    provenance: 'LIVE',
    overview:
      'Menyediakan grafik Candlestick interaktif berbasis TradingView Lightweight Charts lengkap dengan SMA, EMA, MACD, SuperTrend, Ichimoku, Parabolic SAR, RSI, Bollinger Bands, ADX, ATR, MFI, CMF, OBV, dan VWAP.',
    theory:
      'Wilder Directional Movement System, Volatility Envelopes, dan Volume-Weighted Accumulation Distribution.',
    formula:
      'RSI = 100 - 100 / (1 + AvgGain / AvgLoss), Bollinger Bands = SMA20 +/- 2 Simpangan Baku, True Range = max(H-L, |H-Cprev|, |L-Cprev|)',
    variables:
      'H, L, C adalah harga tertinggi, terendah, dan penutupan harian; ATR adalah rata-rata True Range empat belas hari.',
    sourceFiles: ['src/pages/TechnicalPage.tsx', 'src/lib/quantIndicators.ts', 'src/components/charts/FinancialCandlestickChart.tsx'],
    apiEndpoints: ['GET /api/market/stocks/:symbol'],
    dbTables: ['market_prices'],
    idxExampleTitle: 'Setup Disiplin Saham Bank dengan ADX, RSI dan ATR',
    idxExampleSteps: [
      'Harga menyentuh batas bawah Bollinger Band dengan RSI turun ke zona jenuh jual 25.',
      'Sebelum membeli, analis memeriksa ADX untuk memastikan pasar tidak sedang jatuh bebas atau mulai mereda tren turunnya, serta meninjau pembalikan Money Flow Index.',
      'Jarak stop-loss dipasang secara objektif sebesar dua kali ATR di bawah titik dukungan terbaru agar terhindar dari kebisingan fluktuasi harian.',
    ],
    interpretation:
      'Gunakan indikator tren saat ADX di atas 25 dan hindari menumpuk tiga osilator sejenis sekaligus agar tidak tertipu oleh satu sinyal yang dihitung ulang.',
    limitations:
      'Semua indikator teknikal bersifat mengikuti data masa lalu sehingga selalu memerlukan aturan pembatasan kerugian.',
    quiz: {
      prompt: 'Apa kegunaan praktis indikator Average True Range atau ATR(14) dalam eksekusi transaksi?',
      options: [
        'Mengukur rentang volatilitas harian aktual untuk menentukan jarak stop-loss dan ukuran posisi yang aman.',
        'Meramal angka dividen tahunan perusahaan dua tahun ke depan.',
        'Menggantikan perhitungan nilai wajar DCF secara otomatis.',
      ],
      correctIndex: 0,
      explanation:
        'ATR menyesuaikan jarak batas rugi dengan karakter gejolak volatilitas harian masing-masing saham.',
    },
  },
  {
    id: 'python-backtester-ast',
    code: '10',
    track: 'TECHNICAL_BACKTEST',
    title: 'Backtesting Python Terisolasi, Parser AST DSL dan Aturan Lot BEI',
    subtitle: 'Menghindari look-ahead bias dengan eksekusi bar berikutnya, biaya transaksi riil dan keamanan tanpa eval',
    route: '/backtest',
    routeLabel: 'Buka Backtesting',
    provenance: 'MODEL_BASED',
    overview:
      'Menjalankan mesin simulasi Python terisolasi di backend dengan pemuatan aturan Domain Specific Language via Abstract Syntax Tree tanpa eval dinamis, eksekusi Open bar berikutnya, lot seratus lembar, serta pelacakan MAE dan MFE.',
    theory:
      'Algorithmic Backtesting Integrity, Deterministic AST Evaluation, dan Transaction Friction Modeling.',
    formula:
      'Jumlah Lot = pembulatan ke bawah(Anggaran / (Harga Open t+1 x (1 + fee + slippage) x 100)), Profit Factor = Total Untung / |Total Rugi|',
    variables:
      'Anggaran posisi modal, biaya beli 0,15%, biaya jual plus pajak final 0,25%, dan slippage eksekusi.',
    sourceFiles: ['python/backtester.py', 'python/dsl_evaluator.py', 'python/engine_v2.py', 'src/server/services/pythonQuantRunner.ts', 'src/pages/BacktestPages.tsx'],
    apiEndpoints: ['POST /api/backtest/run', 'GET /api/backtests', 'POST /api/v1/quant/backtest'],
    dbTables: ['backtest_runs', 'backtest_metrics', 'backtest_equity_curves', 'backtest_trades'],
    idxExampleTitle: 'Uji Gesekan Biaya Transaksi pada Strategi Frekuensi Tinggi vs Menengah',
    idxExampleSteps: [
      'Simulasi bermodal Rp100 juta menguji strategi persilangan rata-rata bergerak pada saham LQ45 dengan aturan kelipatan seratus lembar per lot.',
      'Setiap satu putaran beli lalu jual memakan biaya komisi, pajak PPh final 0,1%, serta slippage sekitar 0,60% dari nilai transaksi.',
      'Strategi yang terlalu sering keluar masuk mengalami penurunan tajam pada kurva ekuitas bersih meskipun sebelum dipotong biaya tampak menguntungkan.',
    ],
    interpretation:
      'Prioritaskan strategi dengan Profit Factor di atas 1,4, jumlah transaksi memadai, serta kurva penurunan maksimum yang lebih dangkal dari IHSG.',
    limitations:
      'Strategi teknikal murni bebas dari intipan masa depan, sedangkan strategi rasio fundamental memerlukan kewaspadaan apabila memakai snapshot rasio terbaru.',
    quiz: {
      prompt: 'Mengapa python/dsl_evaluator.py memakai parser Abstract Syntax Tree alih-alih fungsi eval() bawaan Python?',
      options: [
        'Untuk mencegah celah eksekusi kode berbahaya RCE dan hanya mengizinkan operasi matematika serta indikator teknikal resmi.',
        'Agar mesin bisa mengubah tanggal perdagangan menjadi akhir pekan.',
        'Supaya biaya broker otomatis menjadi nol persen.',
      ],
      correctIndex: 0,
      explanation:
        'Parser AST membatasi ekspresi hanya ke daftar putih indikator dan operator aman sehingga menjaga keamanan server dari injeksi kode.',
    },
  },
  {
    id: 'quant-lab-15-submodules',
    code: '11',
    track: 'TECHNICAL_BACKTEST',
    title: 'Quantitative Lab 15 Submodul dari Strategy Builder hingga Walk-Forward',
    subtitle: 'Menjalankan alur riset kuantitatif lengkap mulai dari perancangan strategi, uji rezim pasar, optimasi, hingga Monte Carlo',
    route: '/quant-lab/strategy-builder',
    routeLabel: 'Buka Strategy Builder',
    provenance: 'MODEL_BASED',
    overview:
      'Mengintegrasikan submodul Backtesting Engine, Strategy Builder, Strategy Library, Compare and Stress, Market Regime, Market Data, Technical Indicators, Optimization, Walk-Forward, Monte Carlo, Portfolio Backtest, Trade Journal, Performance, dan Risk Analysis.',
    theory:
      'Out-of-Sample Walk-Forward Validation, Parameter Plateau Mapping, Regime Switching, dan Risk of Ruin Resampling.',
    formula:
      'Walk-Forward Efficiency = Sharpe Out-of-Sample / Sharpe In-Sample, R-Multiple = Laba Bersih / Risiko Awal per Trade',
    variables:
      'Jendela In-Sample untuk optimasi, jendela Out-of-Sample buta untuk pengujian nyata, serta parameter MAE dan MFE pada jurnal perdagangan.',
    sourceFiles: [
      'src/pages/quant/QuantEnginePages.tsx',
      'src/pages/quant/StrategyAndMarketPages.tsx',
      'src/pages/quant/OptimizationAndWalkForwardPages.tsx',
      'src/pages/quant/MonteCarloAndPortfolioPages.tsx',
      'src/pages/quant/TradeJournalPerformanceRiskPages.tsx',
    ],
    apiEndpoints: ['POST /api/v1/quant/backtest', 'POST /api/v1/quant/optimize', 'POST /api/v1/quant/walk-forward', 'POST /api/v1/quant/monte-carlo'],
    dbTables: ['quant_strategies', 'quant_experiments', 'quant_trade_journal'],
    idxExampleTitle: 'Menghindari Parameter Rapuh lewat Peta Panas dan Walk-Forward',
    idxExampleSteps: [
      'Di Strategy Builder dan Strategy Library, Anda merakit strategi tren lalu menjalankan peta panas 2D pada submodul Optimization.',
      'Alih-alih memilih satu titik angka paling tinggi yang terpencil, Anda memilih dataran parameter stabil di mana tetangga parameter juga memberi hasil positif.',
      'Selanjutnya submodul Walk-Forward menguji kestabilan aturan tersebut di beberapa segmen waktu masa depan secara bergulir dan Monte Carlo mengukur peluang kerugian beruntun.',
    ],
    interpretation:
      'Strategi yang layak pakai adalah strategi yang bertahan di jendela Walk-Forward Out-of-Sample dan tidak runtuh saat urutan transaksinya diacak oleh Monte Carlo.',
    limitations:
      'Optimasi terlalu banyak parameter pada histori pendek tetap berisiko menghasilkan kecocokan semu.',
    quiz: {
      prompt: 'Apa tujuan utama menguji strategi memakai Walk-Forward Analysis setelah melakukan Optimization?',
      options: [
        'Membuktikan apakah parameter terbaik benar-benar bertahan pada data baru Out-of-Sample yang belum pernah dilihat saat optimasi.',
        'Memperbesar kurva ekuitas masa lalu dengan menghapus transaksi yang merugi.',
        'Mengubah warna tema grafik di Strategy Library.',
      ],
      correctIndex: 0,
      explanation:
        'Walk-Forward menguji ketahanan strategi secara bergulir pada segmen waktu berikutnya untuk mendeteksi overfitting.',
    },
  },
  {
    id: 'physics-surge-econophysics',
    code: '12',
    track: 'QUANT_RISK',
    title: 'Physics Surge Engine Ekonofisika, Entropi, Hurst dan Proses Hawkes',
    subtitle: 'Mendeteksi kompresi energi pasar sebelum lonjakan harga dengan kalibrasi Brier Score dan filter likuiditas BEI',
    route: '/quant-lab/physics-surge',
    routeLabel: 'Buka Physics Surge Engine',
    provenance: 'EXPERIMENTAL_RESEARCH',
    overview:
      'Mengubah perilaku harga, volatilitas, dan arus volume saham BEI menjadi skor fisika statistik melalui Market Criticality Index, Market Surge Physics Index, dua belas strategi fisika, serta matriks kalibrasi multi-horison.',
    theory:
      'Econophysics Phase Transition, Shannon Information Entropy, Rescaled Range Hurst Exponent, dan Self-Exciting Hawkes Process.',
    formula:
      'Hurst R/S sebanding dengan n^H, Shannon Entropy = -jumlah p_i log2(p_i), Intensitas Hawkes = garis dasar + peluruhan eksponensial lonjakan sebelumnya',
    variables:
      'MCI mengukur kedekatan transisi fase, MSPI mengukur potensi lonjakan gabungan, Brier Score menilai akurasi probabilitas.',
    sourceFiles: ['python/physics_surge_engine.py', 'python/physics_fastapi.py', 'src/pages/quant/PhysicsSurgeEnginePage.tsx', 'src/components/physics/PhysicsDeepDivePanel.tsx'],
    apiEndpoints: ['GET /api/physics/stock/:symbol', 'GET /api/physics/screener', 'POST /api/physics/backtest/run'],
    dbTables: ['market_prices', 'physics_calibration_runs'],
    idxExampleTitle: 'Membaca Sinyal Transisi Fase dan Kelayakan Likuiditas Saham BEI',
    idxExampleSteps: [
      'Saham mengalami konsolidasi ketat di mana Shannon Entropy menyusut sementara nilai Hurst menanjak di atas 0,55 yang menandakan persistensi momentum mulai terbentuk.',
      'Proses Hawkes mencatat peningkatan intensitas gelombang beli berturut-turut di atas garis dasar normal sehingga skor MCI dan MSPI naik ke zona siaga.',
      'Mesin langsung mengecek nilai transaksi harian agar memastikan saham cukup likuid dieksekusi serta menyertakan Brier Score kalibrasi historisnya.',
    ],
    interpretation:
      'Perhatikan skor MCI bersama filter kelayakan likuiditas dan Brier Score pada tabel kalibrasi sebelum mengikuti rencana harga masuk, batas rugi, dan target laba.',
    limitations:
      'Estimasi horison sub-harian ditandai transparan sebagai turunan skala harian apabila feed intraday lima menit langsung tidak aktif.',
    quiz: {
      prompt: 'Apa yang ditunjukkan oleh nilai Eksponen Hurst di atas 0,55 pada pergerakan harga suatu saham?',
      options: [
        'Deret waktu memiliki memori tren persisten di mana pergerakan cenderung berlanjut ke arah yang sama.',
        'Harga bergerak acak sempurna tanpa arah.',
        'Saham tersebut pasti dibekukan perdagangannya oleh bursa.',
      ],
      correctIndex: 0,
      explanation:
        'Nilai Hurst di atas 0,55 menunjukkan persistensi tren yang mendukung strategi momentum, berbeda dengan nilai di bawah 0,45 yang bersifat mean-reverting.',
    },
  },
  {
    id: 'quant-econometrics',
    code: '13',
    track: 'QUANT_RISK',
    title: 'Lab Ekonometrika Empiris Jarque-Bera, ADF, GARCH dan PCA',
    subtitle: 'Membuktikan ekor tebal distribusi return, stasioneritas deret waktu, dan klaster volatilitas BEI',
    route: '/quant-lab',
    routeLabel: 'Buka Lab Ekonometrika',
    provenance: 'LIVE',
    overview:
      'Menghitung statistik uji langsung pada data harga BEI yang mencakup Jarque-Bera, Q-Q plot, korelogram ACF dan PACF, Ljung-Box Q, uji unit root ADF, regresi OLS terhadap IHSG, model volatilitas GARCH(1,1), serta PCA faktor sektor.',
    theory:
      'Engle ARCH dan GARCH Volatility Clustering, Dickey-Fuller Stationarity Test, dan Principal Component Analysis.',
    formula:
      'JB = (n/6)[Skewness^2 + (Kurtosis-3)^2 / 4], Varians GARCH t = omega + alpha x residual^2 + beta x varians sebelumnya',
    variables:
      'Alpha tambah beta mengukur daya tahan guncangan volatilitas, sedangkan statistik tau ADF diuji terhadap nilai kritis stasioneritas.',
    sourceFiles: ['src/lib/quantModels.ts', 'src/pages/QuantLabPage.tsx', 'src/lib/quantNarrative.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol', 'GET /api/market/indices/^JKSE/history'],
    dbTables: ['market_prices', 'index_prices'],
    idxExampleTitle: 'Diagnosa Ekor Tebal dan Klaster Volatilitas Saham BBRI',
    idxExampleSteps: [
      'Pengujian imbal hasil harian BBRI menunjukkan nilai Excess Kurtosis tinggi dengan nilai p Jarque-Bera jauh di bawah 0,001 yang membuktikan distribusi berekor tebal.',
      'Uji Augmented Dickey-Fuller menolak stasioneritas pada level harga mentah namun membuktikan imbal hasil harian sangat stasioner untuk dianalisis.',
      'Model GARCH(1,1) menunjukkan jumlah koefisien alpha dan beta mendekati 0,94 yang menandakan periode gejolak tinggi cenderung bertahan beberapa hari.',
    ],
    interpretation:
      'Jika uji normalitas ditolak kuat, jangan bergantung pada VaR Normal standar karena risiko penurunan ekstrem terjadi lebih sering dari perkiraan kurva lonceng.',
    limitations:
      'Sampel sejarah di bawah seratus dua puluh hari perdagangan dapat menghasilkan parameter GARCH dan matriks PCA yang kurang stabil.',
    quiz: {
      prompt: 'Apa kesimpulan utama saat koefisien alpha tambah beta pada model GARCH(1,1) bernilai sekitar 0,95?',
      options: [
        'Terjadi klaster volatilitas kuat di mana gejolak harga tinggi hari ini cenderung berlanjut dalam beberapa hari ke depan.',
        'Harga saham dijamin bergerak datar tanpa perubahan sama sekali.',
        'Seluruh distribusi return mengikuti kurva Normal murni.',
      ],
      correctIndex: 0,
      explanation:
        'Nilai alpha tambah beta mendekati satu menandakan persistensi volatilitas tinggi sehingga gejolak pasar tidak langsung menghilang dalam semalam.',
    },
  },
  {
    id: 'stochastic-bootstrap-exp',
    code: '14',
    track: 'QUANT_RISK',
    title: 'Simulasi Stokastik SDE, Block Bootstrap dan Lab Eksperimental',
    subtitle: 'Memodelkan lompatan batas ARA/ARB dengan Merton Jump, 21-Day Block Bootstrap, Markov EM dan Entropy',
    route: '/quant-lab',
    routeLabel: 'Simulasi di Lab Kuant',
    provenance: 'SIMULATED',
    overview:
      'Membandingkan enam proses stokastik termasuk Geometric Brownian Motion, Ornstein-Uhlenbeck, Vasicek, Merton Jump, dan Heston, ditambah simulasi portofolio Block Bootstrap serta model eksperimental Bayesian dan Hidden Markov.',
    theory:
      'Ito Stochastic Differential Equations, Non-Parametric Block Bootstrap, 2-State Hidden Markov EM, dan Kullback-Leibler Divergence.',
    formula:
      'GBM: dS = mu S dt + sigma S dW, Merton Jump menambahkan komponen lompatan Poisson untuk guncangan mendadak',
    variables:
      'Mu adalah rata-rata laju pertumbuhan, sigma adalah volatilitas, dan blok dua puluh satu hari menjaga korelasi krisis.',
    sourceFiles: ['src/lib/quantModels.ts', 'src/lib/quantExpansion.ts'],
    apiEndpoints: ['GET /api/market/stocks/:symbol'],
    dbTables: ['market_prices'],
    idxExampleTitle: 'Membandingkan Cholesky Normal terhadap 21-Day Block Bootstrap',
    idxExampleSteps: [
      'Simulasi Cholesky menganggap guncangan harian tersebar normal dan berdiri sendiri antar hari.',
      'Metode 21-Day Block Bootstrap mengambil potongan blok dua puluh satu hari perdagangan utuh dari riwayat nyata saham di portofolio.',
      'Hasil persentil risiko terbawah jauh lebih realistis karena lonjakan korelasi saat pasar panik ikut terbawa utuh.',
    ],
    interpretation:
      'Gunakan Merton Jump atau Block Bootstrap untuk menilai ketahanan mental dan modal menghadapi skenario lompatan harga ekstrem.',
    limitations:
      'Seluruh lintasan masa depan bersifat simulasi probabilistik, bukan ramalan pasti arah harga esok hari.',
    quiz: {
      prompt: 'Mengapa 21-Day Block Bootstrap lebih akurat menangkap risiko krisis dibandingkan simulasi acak harian terpisah?',
      options: [
        'Karena pengambilan blok berurutan menjaga keutuhan pola klaster volatilitas dan lonjakan korelasi antarsaham saat pasar jatuh.',
        'Karena metode ini menghapus seluruh hari dengan imbal hasil negatif.',
        'Karena hanya mengambil satu angka rata-rata tanpa melihat penyimpangan.',
      ],
      correctIndex: 0,
      explanation:
        'Menyampling blok dua puluh satu hari utuh lintas aset menjaga struktur guncangan beruntun dan kebergantungan non-linear di dunia nyata.',
    },
  },
  {
    id: 'risk-euler-optimizer',
    code: '15',
    track: 'QUANT_RISK',
    title: 'Analitik Risiko Euler Component VaR, ADV Likuiditas dan Black-Litterman',
    subtitle: 'Membongkar penyumbang risiko tersembunyi, menguji enam skenario stres, dan mengoptimalkan Risk Parity',
    route: '/risk',
    routeLabel: 'Buka Analitik Risiko',
    provenance: 'MODEL_BASED',
    overview:
      'Menghitung VaR dan Expected Shortfall, dekomposisi Euler Component VaR per saham, enam skenario stress test krisis, hari keluar aman pada batas sepuluh persen ADV, serta optimasi Risk Parity dan Black-Litterman.',
    theory:
      'Euler Homogeneous Risk Decomposition, Artzner Coherent Expected Shortfall, Equal Risk Contribution, dan Black-Litterman Bayesian Model.',
    formula:
      'Component VaR_i = w_i x (Cov(R_i, R_p) / sigma_p) x z, Days to Exit = Nilai Posisi / (0,10 x ADV 30 hari)',
    variables:
      'ADV 30 hari adalah rata-rata nilai transaksi harian tiga puluh hari; CVaR atau Expected Shortfall mengukur rata-rata kerugian di luar batas VaR.',
    sourceFiles: ['src/pages/RiskPage.tsx', 'src/components/risk/PortfolioOptimizerPanel.tsx', 'src/lib/analytics.ts'],
    apiEndpoints: ['GET /api/portfolios', 'GET /api/market/stocks'],
    dbTables: ['market_statistics', 'portfolio_alert_rules'],
    idxExampleTitle: 'Paradoks Saham Bobot Kecil dengan Sumbangan Risiko Terbesar',
    idxExampleSteps: [
      'Portofolio berisi 80% BBCA bervolatilitas 20% dan 20% saham komoditas agresif bervolatilitas 65%.',
      'Saat memeriksa tabel Euler Component VaR, saham berbobot 20% tersebut ternyata menyumbang hampir separuh total risiko kerugian portofolio.',
      'Menerapkan optimasi Risk Parity atau pandangan moderat Black-Litterman menyeimbangkan ulang bobot sehingga risiko terbagi adil.',
    ],
    interpretation:
      'Waspadai jika persentase kontribusi VaR suatu saham jauh melampaui bobot modalnya atau waktu pencairannya melebihi lima hari perdagangan pada batas sepuluh persen ADV.',
    limitations:
      'Kovarians historis bisa melonjak mendadak saat krisis likuiditas sehingga selalu padukan dengan hasil Stress Test.',
    quiz: {
      prompt: 'Mengapa modul Liquidity Resilience membatasi pencairan maksimal sebesar 10% dari rata-rata nilai transaksi harian?',
      options: [
        'Agar perkiraan waktu keluar tetap konservatif tanpa mendorong harga turun drastis akibat dampak pasar sendiri.',
        'Karena bursa melarang penjualan di atas pukul 10 pagi.',
        'Supaya biaya broker berubah menjadi negatif.',
      ],
      correctIndex: 0,
      explanation:
        'Batas partisipasi sepuluh persen ADV merupakan standar manajemen risiko institusional agar likuidasi tidak merusak harga jual sendiri.',
    },
  },
  {
    id: 'fixed-income-options-academy',
    code: '16',
    track: 'FIXED_INCOME_AI',
    title: 'Obligasi SBN Nelson-Siegel, Opsi Black-Scholes dan Lab Akademik FF5',
    subtitle: 'Mengukur sensitivitas suku bunga DV01, lima Greeks derivatif, serta regresi faktor CAPM dan Fama-French',
    route: '/derivatives-bonds',
    routeLabel: 'Buka Obligasi dan Derivatif',
    provenance: 'REFERENCE_BENCHMARK',
    overview:
      'Menghadirkan kurva imbal hasil obligasi pemerintah SBN dengan model Nelson-Siegel, Durasi, Konveksitas, DV01, Bond Ladder, kalkulator opsi Black-Scholes serta Binomial CRR, dan Lab Akademik CAPM/FF5.',
    theory:
      'Nelson-Siegel Term Structure, Modified Duration and Convexity, Black-Scholes-Merton PDE, dan Fama-French Five-Factor Regression.',
    formula:
      'DV01 = (Modified Duration x Harga) / 10.000, Perubahan Harga Obligasi mendekati -ModDur x Perubahan Yield ditambah efek Konveksitas',
    variables:
      'ModDur adalah durasi termodifikasi dalam tahun, Delta hingga Rho adalah lima Greeks sensitivitas harga opsi, dan alpha adalah imbal hasil berlebih.',
    sourceFiles: ['src/pages/FixedIncomeDerivativesPage.tsx', 'src/pages/AcademicResearchLabPage.tsx', 'src/lib/institutionalAnalytics.ts'],
    apiEndpoints: ['GET /api/market/global-macro', 'GET /api/market/indices/^JKSE/history'],
    dbTables: ['index_prices', 'market_prices'],
    idxExampleTitle: 'Menakar Dampak Kenaikan Yield +50 bps pada SBN Tenor 10 Tahun',
    idxExampleSteps: [
      'Sebuah obligasi SBN seri FR senilai Rp500 juta memiliki Modified Duration sebesar 6,80 tahun.',
      'Ketika kenaikan suku bunga mendorong imbal hasil pasar naik 50 basis poin atau 0,50%, nilai pasar obligasi diperkirakan turun sekitar 3,40% atau Rp17 juta.',
      'Di Lab Akademik, Anda melengkapi analisis alokasi dengan mengecek apakah imbal hasil saham berasal dari alpha murni atau sekadar paparan faktor nilai dan ukuran.',
    ],
    interpretation:
      'Menyusun Bond Ladder dengan jatuh tempo bertahap membantu meredam sensitivitas DV01 terhadap gejolak suku bunga mendadak.',
    limitations:
      'Kurva imbal hasil SBN memakai titik acuan benchmark yang dapat disesuaikan dan kalkulator opsi bersifat teoretis model.',
    quiz: {
      prompt: 'Jika Modified Duration sebuah obligasi SBN adalah 7 tahun dan imbal hasil pasar turun sebesar 1%, apa yang terjadi pada harga obligasi?',
      options: [
        'Harga obligasi diperkirakan naik sekitar +7% ditambah bantalan konveksitas positif.',
        'Harga obligasi turun tajam sebesar -7%.',
        'Harga obligasi tidak berubah sama sekali.',
      ],
      correctIndex: 0,
      explanation:
        'Harga obligasi bergerak berlawanan arah dengan tingkat imbal hasilnya, sehingga penurunan yield menaikkan harga wajar obligasi.',
    },
  },
  {
    id: 'ai-reports-journal',
    code: '17',
    track: 'FIXED_INCOME_AI',
    title: 'AI Grounded Intelligence, Jurnal Investasi dan Pusat Laporan Multi-Format',
    subtitle: 'Menghubungkan sintesis AI bebas halusinasi, catatan perilaku investor, dan laporan PDF atau Excel lima format',
    route: '/reports',
    routeLabel: 'Buka Pusat Laporan',
    provenance: 'MODEL_BASED',
    overview:
      'Memadukan riset naratif AI server-side, mesin narasi deterministik, Jurnal Investasi untuk menguji argumen sebelum eksekusi, serta Institutional Report Builder di Pusat Laporan dalam format PDF, XLSX, CSV, JSON, dan HTML.',
    theory:
      'Grounded Financial AI Synthesis, Behavioral Finance Pre-Mortem Journaling, dan Provenance-Tagged Institutional Reporting.',
    formula:
      'Narasi Deterministik = fungsi ambang batas MoS, F-Score, Jarque-Bera dan Hurst; Laporan = agregasi terverifikasi lintas modul',
    variables:
      'Bagian profil perusahaan, valuasi, portofolio, kuantitatif, risiko, keputusan, serta penanda sumber data tiap seksi.',
    sourceFiles: ['src/pages/WorkspaceToolsPages.tsx', 'src/components/reports/InstitutionalReportPrintPanel.tsx', 'src/components/dashboard/MarketIntelligenceSummary.tsx'],
    apiEndpoints: ['POST /api/institutional-reports/generate', 'GET /api/ai/daily-brief', 'POST /api/notes'],
    dbTables: ['research_notes', 'investment_theses', 'institutional_reports'],
    idxExampleTitle: 'Menyusun Paket Laporan Komite dan Pre-Mortem di Jurnal',
    idxExampleSteps: [
      'Sebelum membeli saham baru, Anda menulis kondisi yang membuat Anda bersedia melakukan cut-loss di Jurnal Investasi.',
      'Di Dasbor dan Riset AI, Anda membandingkan pandangan sudut pandang Devils Advocate terhadap tesis tersebut.',
      'Pada akhir bulan, Anda menekan Generate Laporan di Pusat Laporan untuk mengekspor ringkasan lengkap ke PDF dan Excel aman tanpa CVE.',
    ],
    interpretation:
      'Gunakan AI untuk mempercepat pembacaan berita dan mencari sudut pandang berlawanan, sambil tetap berpegang pada angka hitung deterministik sistem.',
    limitations:
      'Pembuatan narasi AI cloud memerlukan kunci API atau penyedia AI aktif; saat tidak tersedia sistem menjaga narasi deterministik agar layar tetap informatif.',
    quiz: {
      prompt: 'Mengapa perhitungan angka rasio keuangan, VaR, dan XIRR di Wealth Management tidak pernah diserahkan kepada tebakan model bahasa AI?',
      options: [
        'Agar seluruh metrik matematis bersifat eksak, deterministik, dapat diaudit, dan bebas risiko halusinasi angka.',
        'Karena model AI tidak mampu menampilkan teks Bahasa Indonesia.',
        'Karena browser melarang perhitungan aritmatika.',
      ],
      correctIndex: 0,
      explanation:
        'Angka keuangan wajib dihitung oleh mesin matematis deterministik, sedangkan AI bertugas menafsirkan konteks berita dan menyusun argumen.',
    },
  },
  {
    id: 'phase3-decision-digital-twin-kg',
    code: '18',
    track: 'DATA_GOVERNANCE_PHASE3',
    title: 'Phase 3 Decision Hub, Digital Twin dan Temporal Knowledge Graph',
    subtitle: 'Mendokumentasikan keputusan investasi, menyimulasikan skenario kembaran digital, dan memetakan relasi kausal lintas waktu',
    route: '/decision-hub',
    routeLabel: 'Buka Decision Workspace',
    provenance: 'MODEL_BASED',
    overview:
      'Mencakup modul P3-M01 Decision Workspace dan Ledger Atribusi Keputusan, P3-M02 Investment Digital Twin untuk simulasi skenario makro atau portofolio, serta P3-M03 Financial Knowledge Graph Temporal.',
    theory:
      'Decision Attribution Accounting, Portfolio Digital Twin Stress Simulation, dan Temporal Graph Causal Propagation.',
    formula:
      'Atribusi Keputusan = Realisasi Imbal Hasil setelah tanggal keputusan dikurangi Ekspektasi Awal pada Decision Ledger',
    variables:
      'Bobot simulasi kembaran digital, guncangan faktor makro, node emiten dan komoditas, serta bobot relasi sebab-akibat temporal.',
    sourceFiles: ['src/pages/DecisionIntelligencePage.tsx', 'src/server/routes/phase3.ts', 'src/components/intelligence/InstitutionalDepthPanels.tsx'],
    apiEndpoints: ['GET /api/phase3/decisions', 'POST /api/phase3/digital-twin/simulate', 'GET /api/phase3/knowledge-graph'],
    dbTables: ['decision_records', 'digital_twin_scenarios', 'knowledge_graph_nodes', 'knowledge_graph_edges'],
    idxExampleTitle: 'Uji Dampak Kenaikan Suku Bunga lewat Digital Twin sebelum Rebalancing',
    idxExampleSteps: [
      'Anda membuka Digital Twin untuk menguji skenario kenaikan suku bunga plus pelemahan kurs terhadap portofolio aktual.',
      'Graf Knowledge Graph Temporal memperlihatkan rantai dampak dari kenaikan biaya dana ke margin emiten properti dan bank.',
      'Setelah menyesuaikan alokasi, Anda mencatat keputusan resmi lengkap dengan target dan alasan ke Decision Attribution Ledger.',
    ],
    interpretation:
      'Decision Ledger memaksa investor membedakan hasil baik yang berasal dari analisis akurat vs hasil kebetulan yang berlawanan dengan asumsi awal.',
    limitations:
      'Bobot hubungan pada Knowledge Graph adalah penyederhanaan struktural yang perlu ditinjau berkala sesuai perubahan model bisnis emiten.',
    quiz: {
      prompt: 'Apa fungsi utama Investment Digital Twin sebelum Anda mengeksekusi transaksi perubahan bobot portofolio besar?',
      options: [
        'Menyimulasikan reaksi portofolio terhadap guncangan makro maupun perubahan alokasi di lingkungan kembaran virtual tanpa risiko uang nyata.',
        'Menghapus catatan transaksi lama secara otomatis.',
        'Mengganti PIN keamanan pengguna setiap hari.',
      ],
      correctIndex: 0,
      explanation:
        'Digital Twin berperan sebagai ruang uji aman untuk melihat dampak skenario sebelum modal sesungguhnya dipindahkan.',
    },
  },
  {
    id: 'phase3-assistant-surveillance-model-risk',
    code: '19',
    track: 'DATA_GOVERNANCE_PHASE3',
    title: 'Phase 3 Asisten Otonom Berfirewall, Surveillance, Model Risk dan Learning Loop',
    subtitle: 'Menjaga keamanan perintah AI, mengawasi risiko prediktif, memantau masa berlaku model, dan menutup umpan balik',
    route: '/research-assistant',
    routeLabel: 'Buka Asisten Riset Phase 3',
    provenance: 'MODEL_BASED',
    overview:
      'Mengintegrasikan P3-M04 Autonomous Research Assistant dengan Prompt Injection Firewall, P3-M06 Predictive Risk Surveillance, P3-M07 Model Risk Management Registry, serta P3-M09 dan P3-M10 Cross-Module Orchestration dan Learning Feedback Loop.',
    theory:
      'AI Prompt Injection Defense, Model Risk Governance SR 11-7 Style, Predictive Drawdown Warning, dan Closed-Loop Calibration.',
    formula:
      'Skor Kalibrasi Umpan Balik = Keselarasan Tingkat Keyakinan Prediksi terhadap Akurasi Realisasi',
    variables:
      'Status validasi model, daftar aturan firewall input, indikator peringatan dini risiko, dan catatan evaluasi hasil keputusan.',
    sourceFiles: ['src/pages/DecisionIntelligencePage.tsx', 'src/components/datacenter/ModelRiskAndEventBusPanel.tsx', 'src/server/routes/phase3.ts'],
    apiEndpoints: ['POST /api/phase3/assistant/query', 'GET /api/phase3/risk-surveillance', 'GET /api/phase3/model-registry', 'GET /api/phase3/learning-feedback'],
    dbTables: ['model_risk_registry', 'risk_surveillance_alerts', 'learning_feedback_events'],
    idxExampleTitle: 'Menolak Manipulasi Teks Berita pada Asisten dan Audit Model Kadaluarsa',
    idxExampleSteps: [
      'Ketika dokumen berita mengandung instruksi tersembunyi untuk membocorkan konfigurasi sistem, Prompt Injection Firewall memblokir pola berbahaya tersebut sebelum masuk ke inti penalaran.',
      'Sementara itu, panel Model Risk Registry menandai model valuasi atau kuantitatif yang melewati tanggal tinjauan agar analis memverifikasi ulang asumsi.',
      'Di akhir siklus, Learning Loop merangkum perbandingan antara tingkat keyakinan awal dan hasil pasar nyata untuk kalibrasi keputusan berikutnya.',
    ],
    interpretation:
      'Tata kelola model mencegah tim terus memercayai formula yang sebenarnya sudah tidak cocok dengan struktur pasar terbaru.',
    limitations:
      'Firewall teks melindungi lapis perintah asisten namun tetap membutuhkan verifikasi manusia terhadap isi angka fakta primer.',
    quiz: {
      prompt: 'Mengapa Model Risk Management and Registry penting dalam platform investasi modern?',
      options: [
        'Untuk mencatat pemilik, asumsi, batasan, dan jadwal validasi ulang setiap model analitik agar tidak dipakai secara buta saat kedaluwarsa.',
        'Untuk menaikkan batas bunga obligasi pemerintah secara otomatis.',
        'Untuk menyembunyikan hasil kerugian backtesting.',
      ],
      correctIndex: 0,
      explanation:
        'Model Risk Management memastikan setiap model perhitungan memiliki dokumentasi batasan, uji validasi berkala, dan status kesiapan yang transparan.',
    },
  },
  {
    id: 'data-center-backup-atlas-uwsae',
    code: '20',
    track: 'DATA_GOVERNANCE_PHASE3',
    title: 'Data Intelligence 17 Submodul, Google Drive Backup, System Atlas dan UWSAE Audit',
    subtitle: 'Menyelaraskan tata kelola data Point-in-Time, backup cloud menyeluruh, peta arsitektur AI, dan audit sistem independen',
    route: '/data-intelligence/overview',
    routeLabel: 'Buka Data Intelligence Center',
    provenance: 'LIVE',
    overview:
      'Menyatukan tujuh belas submodul Institutional Data Intelligence Center dan Operasi Data, backup lokal serta Google Drive Cloud di Pengaturan, Wealth Management System Atlas, Generator AI Arsitektur dan Workflow, serta Universal Web System Audit Engine sepuluh modul.',
    theory:
      'Single Source of Truth Data Governance, Point-in-Time Lineage, Client-Side OAuth Cloud Backup, AST Dependency Analysis, dan Evidence-Based Auditing.',
    formula:
      'Audit Score = Jumlah (Bobot Dimensi x Skor Teruji), Risk Score = Likelihood x Impact; Critical Risk Gate memblokir rilis bila skor kritis aktif',
    variables:
      'Delapan bobot dimensi kualitas sistem, sidik integritas SHA-256 berkas backup, dan pemetaan graf modul ke tabel database.',
    sourceFiles: [
      'src/pages/DataIntelligenceCenterPage.tsx',
      'src/components/settings/GoogleDriveBackupPanel.tsx',
      'src/pages/SystemAtlasPage.tsx',
      'src/pages/ArchitectureAndWorkflowsPage.tsx',
      'src/pages/SystemAuditEnginePage.tsx',
    ],
    apiEndpoints: ['GET /api/v1/data-center/overview', 'POST /api/backup/save-local', 'GET /api/system-atlas/snapshot', 'POST /api/architecture/generate', 'POST /api/audit/run'],
    dbTables: ['data_sources', 'data_quality_issues', 'data_lineage_records', 'audit_runs', 'audit_findings'],
    idxExampleTitle: 'Siklus Pengamanan Data, Pemahaman Arsitektur dan Audit Menyeluruh',
    idxExampleSteps: [
      'Di Data Intelligence Center, data harga dan laporan diperiksa kebersihannya lewat submodul Data Quality dan dicatat tanggal terbit aslinya lewat Point-in-Time.',
      'Pengguna mencadangkan seluruh isi portofolio, jurnal, strategi, dan preferensi ke Google Drive langsung melalui panel Backup sehingga aman lintas perangkat.',
      'Pengembang maupun analis memeriksa keterkaitan kode di System Atlas, menghasilkan diagram alur AI terbaru di Arsitektur dan Workflow, serta memverifikasi nol cacat kritis di UWSAE System Audit.',
    ],
    interpretation:
      'Kombinasi tata kelola data, cloud backup pribadi, peta arsitektur hidup, dan audit berbasis bukti menciptakan kepercayaan jangka panjang atas keandalan seluruh platform.',
    limitations:
      'Pengunggahan Google Drive membutuhkan koneksi internet dan persetujuan masuk akun Google pengguna secara langsung.',
    quiz: {
      prompt: 'Apa peran utama Critical Risk Gate di dalam mesin audit UWSAE?',
      options: [
        'Memblokir status siap produksi secara otomatis apabila ada satu saja temuan kritis aktif walaupun skor rata-rata terlihat tinggi.',
        'Mengubah seluruh hasil gagal menjadi lulus agar dashboard selalu berwarna hijau.',
        'Menghapus seluruh file cadangan di Google Drive.',
      ],
      correctIndex: 0,
      explanation:
        'Sesuai prinsip Zero Fabricated Results, Critical Risk Gate mencegah cacat fatal tertutup oleh rata-rata skor tinggi.',
    },
  },
];

export const THEORY_CURRICULUM_TOPICS: TheoryTopicItem[] = [
  { number: 1, topic: 'Pasar Keuangan dan Mikrostruktur BEI', theorySummary: 'Lot seratus lembar saham, jam perdagangan WIB, likuiditas ADV, serta batas ARA dan ARB.', verifiedModule: 'Pasar BEI dan Likuiditas', route: '/markets', provenance: 'LIVE', note: 'Data pasar BEI disinkronkan dan diperiksa kualitas OHLCV-nya.' },
  { number: 2, topic: 'Pasar Ekuitas IHSG dan Sektor IDX-IC', theorySummary: 'Konstituen IHSG dan LQ45, sebelas sektor IDX-IC, daftar Syariah ISSI, serta aksi korporasi.', verifiedModule: 'Pasar, Sektor dan Dividen', route: '/sectors', provenance: 'LIVE', note: 'Mendukung filter Syariah serta penyesuaian stock split dan rights issue.' },
  { number: 3, topic: 'Pendapatan Tetap dan Kurva SBN', theorySummary: 'Harga bersih obligasi, YTM, Durasi Macaulay dan Modifikasi, Konveksitas, DV01, dan kurva Nelson-Siegel.', verifiedModule: 'Obligasi SBN dan Kurva Makro', route: '/derivatives-bonds', provenance: 'REFERENCE_BENCHMARK', note: 'Kurva SBN memakai acuan benchmark yang dapat diedit pengguna.' },
  { number: 4, topic: 'Analisis Fundamental Kuantitatif', theorySummary: 'Skor kekuatan keuangan Piotroski F-Score, Altman Z-Score, serta peringkat Magic Formula.', verifiedModule: 'Screener Multi-Faktor', route: '/screener', provenance: 'MODEL_BASED', note: 'Altman Z dinonaktifkan otomatis untuk sektor perbankan.' },
  { number: 5, topic: 'Analisis Laporan Keuangan dan Kualitas Laba', theorySummary: 'Laba Rugi, Neraca, Arus Kas, audit kualitas akrual FCF terhadap laba, serta konversi USD ke IDR.', verifiedModule: 'Research Workbench dan Riset', route: '/research-workbench/financials', provenance: 'LIVE', note: 'Mendukung pelacakan bukti sumber di Evidence Manager.' },
  { number: 6, topic: 'Valuasi Ekuitas Intrinsik Multi-Model', theorySummary: 'Five-Year DCF, Reverse DCF, Two-Stage DDM, APV, Owner Earnings, Residual Income, dan Football Field.', verifiedModule: 'Lab Valuasi Multi-Model', route: '/valuation', provenance: 'MODEL_BASED', note: 'Dilengkapi proyeksi tiga laporan keuangan dan matriks sensitivitas.' },
  { number: 7, topic: 'Akuntansi Portofolio dan Kepatuhan IPS', theorySummary: 'AVG_COST vs FIFO, XIRR vs TWR, rebalancing kelipatan lot seratus lembar, atribusi Brinson, dan IPS.', verifiedModule: 'Portofolio, Kepemilikan dan IPS', route: '/portfolio', provenance: 'LIVE', note: 'Terisolasi penuh per profil workspace dan dilindungi PIN.' },
  { number: 8, topic: 'Simulasi Multi-Industri dan Watchlist', theorySummary: 'Perakitan portofolio virtual antarsektor industri bersama pengawasan harga real-time WebSocket.', verifiedModule: 'Simulasi dan Watchlist Alert', route: '/portfolio-simulation', provenance: 'SIMULATED', note: 'Membantu uji diversifikasi sebelum penempatan modal nyata.' },
  { number: 9, topic: 'Modern Portfolio Theory dan Optimasi', theorySummary: 'Efficient Frontier Mean-Variance, Min Variance, Max Sharpe, Risk Parity, dan Black-Litterman.', verifiedModule: 'Panel Optimizer Risiko', route: '/risk', provenance: 'MODEL_BASED', note: 'Memangkas bobot ekstrem dibanding optimasi klasik murni.' },
  { number: 10, topic: 'CAPM dan Asset Pricing Multi-Faktor', theorySummary: 'Security Market Line, Jensen Alpha, Carhart empat faktor, dan Fama-French lima faktor.', verifiedModule: 'Lab Akademik Asset Pricing', route: '/academy', provenance: 'MODEL_BASED', note: 'Menguji sumber imbal hasil saham terhadap faktor risiko empiris.' },
  { number: 11, topic: 'Analisis Teknikal dan Market Breadth', theorySummary: 'Delapan belas indikator di TradingView Charts, A/D Line, persen di atas SMA50, dan McClellan Oscillator.', verifiedModule: 'Analisis Teknikal dan Breadth', route: '/technical', provenance: 'LIVE', note: 'Memisahkan indikator tren saat ADX tinggi vs osilator saat datar.' },
  { number: 12, topic: 'Smart Money Flow dan Event Study', theorySummary: 'Proksi mikrostruktur RVOL dan CLV, impor Broker Level-2 CSV, serta Cumulative Abnormal Return.', verifiedModule: 'Smart Money Lab', route: '/smart-money-lab', provenance: 'MODEL_BASED', note: 'Membedakan secara jujur antara proksi volume dan data broker impor.' },
  { number: 13, topic: 'Keuangan Kuantitatif dan Simulasi Stokastik', theorySummary: 'Proses Ito SDE termasuk Merton Jump dan Heston, opsi Black-Scholes, serta pohon binomial CRR.', verifiedModule: 'Lab Kuantitatif dan Derivatif', route: '/quant-lab', provenance: 'SIMULATED', note: 'Lintasan stokastik diberi label SIMULATED secara jelas.' },
  { number: 14, topic: 'Analisis Deret Waktu Ekonometrika', theorySummary: 'Uji stasioneritas ADF, autokorelasi ACF dan PACF, Ljung-Box Q, Jarque-Bera, GARCH(1,1), dan PCA.', verifiedModule: 'Lab Ekonometrika', route: '/quant-lab', provenance: 'LIVE', note: 'Menguji perilaku statistik nyata return sebelum menyusun strategi.' },
  { number: 15, topic: 'Ekonofisika Physics Surge Engine', theorySummary: 'Market Criticality Index, MSPI, Shannon Entropy, Hurst Exponent, Hawkes Process, dan Brier Score.', verifiedModule: 'Physics Surge Engine', route: '/quant-lab/physics-surge', provenance: 'EXPERIMENTAL_RESEARCH', note: 'Menyertakan filter kelayakan likuiditas eksekusi harian di BEI.' },
  { number: 16, topic: 'Perdagangan Algoritmik dan Quant Lab', theorySummary: 'Lima belas submodul riset sistematis mulai dari Strategy Builder, Optimization, hingga Walk-Forward.', verifiedModule: 'Quantitative Lab', route: '/quant-lab/strategy-builder', provenance: 'MODEL_BASED', note: 'Aturan dievaluasi lewat Abstract Syntax Tree tanpa eval dinamis.' },
  { number: 17, topic: 'Integritas Backtest dan Bias Riset', theorySummary: 'Eksekusi bar berikutnya, biaya beli 0,15% dan jual plus PPh 0,25%, slippage, serta audit look-ahead.', verifiedModule: 'Backtesting Engine Python', route: '/backtest', provenance: 'MODEL_BASED', note: 'Menjaga pembulatan order kelipatan seratus lembar saham BEI.' },
  { number: 18, topic: 'Manajemen Risiko Institusional', theorySummary: 'Historical dan Monte Carlo VaR, Expected Shortfall, Euler Component VaR, Stress Test, dan batas 10% ADV.', verifiedModule: 'Analitik Risiko dan Surveillance', route: '/risk', provenance: 'MODEL_BASED', note: 'Notifikasi pelanggaran risiko dikirim instan via WebSocket.' },
  { number: 19, topic: 'Keuangan Perilaku dan Riset Berbukti', theorySummary: 'Bull dan Bear Debate, Evidence Manager, Jurnal Investasi, serta Decision Attribution Ledger.', verifiedModule: 'Jurnal dan Decision Hub', route: '/journal', provenance: 'LIVE', note: 'Membantu menghindari bias konfirmasi dan keputusan panik.' },
  { number: 20, topic: 'Digital Twin dan Knowledge Graph Temporal', theorySummary: 'Kembaran virtual portofolio untuk uji skenario makro serta graf sebab-akibat emiten lintas waktu.', verifiedModule: 'Digital Twin dan Knowledge Graph', route: '/digital-twin', provenance: 'MODEL_BASED', note: 'Bagian dari orkestrasi intelijen keputusan Phase 3.' },
  { number: 21, topic: 'Asisten AI Aman dan Tata Kelola Model', theorySummary: 'Prompt Injection Firewall, Model Risk Registry, Predictive Surveillance, dan Learning Feedback Loop.', verifiedModule: 'Asisten Riset dan Model Registry', route: '/model-registry', provenance: 'MODEL_BASED', note: 'Menjaga keamanan perintah AI dan jadwal validasi ulang model.' },
  { number: 22, topic: 'Tata Kelola Data dan Point-in-Time', theorySummary: 'Tujuh belas submodul Data Intelligence Center mulai dari Quality Gate, Rekonsiliasi, Lineage hingga Access.', verifiedModule: 'Data Intelligence Center', route: '/data-intelligence/overview', provenance: 'LIVE', note: 'Menjaga tanggal publikasi historis agar riset bebas intip masa depan.' },
  { number: 23, topic: 'Backup Cloud Google Drive dan Pelaporan', theorySummary: 'Penyimpanan utuh data lokal dan cadangan Google Drive, serta ekspor PDF atau Excel OOXML bebas CVE.', verifiedModule: 'Pengaturan Backup dan Laporan', route: '/reports', provenance: 'LIVE', note: 'Dilengkapi sidik integritas SHA-256 dan dialog konfirmasi pemulihan.' },
  { number: 24, topic: 'System Atlas, AI Workflow dan Audit UWSAE', theorySummary: 'Pemetaan dua puluh delapan modul di System Atlas, generator diagram AI, serta sepuluh modul audit UWSAE.', verifiedModule: 'System Atlas, Arsitektur dan Audit', route: '/architecture-workflows', provenance: 'LIVE', note: 'Critical Risk Gate memblokir status siap produksi bila ada cacat fatal.' },
];

export const PRACTICE_EXERCISES: PracticeExerciseItem[] = [
  {
    id: 'ex-lvl1-ledger',
    level: 1,
    levelTitle: 'Level 1 Akuntansi Portofolio',
    title: 'Menghitung Modal Rata-Rata dan Realized P&L FIFO dibanding AVG_COST di BEI',
    prompt:
      'Anda menyetor modal Rp50 juta. Pertama Anda membeli 20 lot atau 2.000 lembar BBCA pada harga Rp9.000 dengan biaya beli 0,15%. Kedua Anda membeli 30 lot pada harga Rp9.500 dengan biaya beli 0,15%. Terakhir Anda menjual 25 lot pada harga Rp10.000 dengan biaya jual termasuk PPh final sebesar 0,25%. Berapakah keuntungan bersih terealisasi menggunakan metode FIFO?',
    options: ['+Rp2.153.375', '+Rp1.652.625', '+Rp2.500.000'],
    correctIndex: 0,
    workedSolution:
      'Lot pertama mengeluarkan modal Rp18.027.000 atau Rp9.013,50 per lembar. Lot kedua mengeluarkan Rp28.542.750 atau Rp9.514,25 per lembar. Penjualan 2.500 lembar pada harga Rp10.000 setelah dipotong biaya 0,25% menghasilkan penerimaan bersih Rp24.937.500. Dengan FIFO, modal yang terjual terdiri dari 2.000 lembar lot pertama ditambah 500 lembar lot kedua senilai total Rp22.784.125, sehingga keuntungan bersihnya sebesar +Rp2.153.375.',
    relatedRoute: '/transactions',
  },
  {
    id: 'ex-lvl2-valuation',
    level: 2,
    levelTitle: 'Level 2 Fundamental dan Valuasi',
    title: 'Memilih Model Valuasi Bank vs Non-Bank serta Konversi Kurs USD',
    prompt:
      'Saat menilai emiten batu bara pelapor USD seperti ADRO dibanding bank besar seperti BBCA, langkah mana yang paling tepat?',
    options: [
      'Laporan keuangan USD wajib dikalikan kurs USD/IDR sebelum menghitung DCF per saham, sedangkan bank lebih tepat dinilai memakai Two-Stage DDM atau Residual Income.',
      'Bank harus dinilai dengan Altman Z-Score dan target rasio utang di bawah satu kali.',
      'Laporan USD boleh langsung dibagi jumlah saham tanpa konversi kurs karena rasio harga terhadap laba tetap sama.',
    ],
    correctIndex: 0,
    workedSolution:
      'Saham di BEI diperdagangkan dalam Rupiah sehingga arus kas USD harus dikonversi terlebih dahulu. Sementara itu neraca bank menempatkan simpanan nasabah sebagai liabilitas sehingga DDM dan Residual Income jauh lebih akurat.',
    relatedRoute: '/valuation',
  },
  {
    id: 'ex-lvl3-technical',
    level: 3,
    levelTitle: 'Level 3 Teknikal dan Smart Money',
    title: 'Membaca Rezim ADX serta Jebakan Laba Puncak Siklus Komoditas',
    prompt:
      'Sebuah saham komoditas memperlihatkan PER 3,5 kali dan Dividend Yield 16% tepat saat harga komoditas mencetak rekor tertinggi, sementara nilai ADX(14) hanya 14. Bagaimana sikap analis yang disiplin?',
    options: [
      'Waspadai jebakan laba siklikal saat puncak siklus dan gunakan kehati-hatian karena ADX di bawah 20 menandakan pasar tidak sedang berada dalam tren kuat.',
      'Anggap dividen 16% dijamin tetap cair selamanya tanpa memeriksa siklus harga komoditas.',
      'Masuk penuh memakai indikator tren agresif karena ADX rendah menandakan tren sangat kuat.',
    ],
    correctIndex: 0,
    workedSolution:
      'Saham siklikal selalu terlihat paling murah secara rasio historis tepat sebelum laba berbalik turun mengikuti harga komoditas. Secara teknikal ADX di bawah 20 menandakan absennya tren terarah.',
    relatedRoute: '/technical',
  },
  {
    id: 'ex-lvl4-quant',
    level: 4,
    levelTitle: 'Level 4 Kuantitatif dan Euler VaR',
    title: 'Paradoks Risiko Bobot Kecil serta Audit Bias Backtest',
    prompt:
      'Portofolio berisi 70% saham stabil bervolatilitas 20% dan 30% saham bervolatilitas tinggi 65%, sementara hasil backtest menunjukkan strategi teknikal SMA stabil pada uji Walk-Forward. Apa dua kesimpulan tepat?',
    options: [
      'Posisi 30% menyumbang porsi varians dan Euler Component VaR terbesar karena risiko berskala kuadrat volatilitas, dan strategi harga murni SMA terbebas dari bias intip laporan keuangan.',
      'Posisi 30% pasti hanya menyumbang tepat 30% risiko portofolio.',
      'Uji Jarque-Bera dengan nilai p di bawah 0,001 membuktikan asumsi kurva Normal sudah cukup aman.',
    ],
    correctIndex: 0,
    workedSolution:
      'Kontribusi varians sebanding dengan kuadrat perkalian bobot dan volatilitas sehingga saham bergejolak tinggi mendominasi risiko portofolio. Strategi teknikal murni hanya membaca harga historis yang sudah terjadi.',
    relatedRoute: '/risk',
  },
  {
    id: 'ex-lvl5-sbn',
    level: 5,
    levelTitle: 'Level 5 Obligasi SBN dan Durasi',
    title: 'Menghitung Dampak Kenaikan Yield pada Obligasi SBN Seri FR',
    prompt:
      'Anda memegang SBN senilai Rp500 juta dengan Modified Duration 6,80 tahun. Bila imbal hasil pasar naik mendadak sebesar 50 basis poin atau 0,50%, berapakah perkiraan penurunan nilai pasar linearnya?',
    options: ['-Rp17.000.000 (-3,40%)', '+Rp17.000.000 (+3,40%)', '-Rp3.400.000 (-0,68%)'],
    correctIndex: 0,
    workedSolution:
      'Dengan rumus aproksimasi durasi yaitu minus 6,80 dikalikan 0,0050 dikalikan Rp500 juta, perkiraan penurunan nilai pasar adalah Rp17 juta atau minus 3,40 persen sebelum bantalan konveksitas positif.',
    relatedRoute: '/derivatives-bonds',
  },
  {
    id: 'ex-lvl5-governance',
    level: 5,
    levelTitle: 'Level 5 Data Governance dan Audit',
    title: 'Menghindari Bias Point-in-Time dan Memahami Critical Risk Gate',
    prompt:
      'Mengapa submodul Point-in-Time di Data Intelligence Center dan Critical Risk Gate di UWSAE sangat krusial bagi sistem investasi profesional?',
    options: [
      'Point-in-Time menjaga agar simulasi hanya membaca laporan yang benar-benar sudah terbit pada tanggal tersebut, sementara Critical Risk Gate memblokir rilis bila masih ada temuan kritis aktif.',
      'Point-in-Time menghapus seluruh data lama agar ukuran file mengecil, sedangkan Critical Risk Gate mengabaikan error keamanan.',
      'Keduanya hanya digunakan untuk mengganti warna latar belakang dasbor.',
    ],
    correctIndex: 0,
    workedSolution:
      'Menyimpan tanggal publikasi asli mencegah bias mengintip masa depan saat riset historis, dan Critical Risk Gate memastikan tidak ada celah fatal yang lolos hanya karena skor rata-rata tinggi.',
    relatedRoute: '/data-intelligence/point-in-time',
  },
];

export const CAPSTONE_STAGES: CapstoneStageItem[] = [
  {
    stageNumber: 1,
    id: 'cap-1',
    title: 'Mandat IPS, PIN Keamanan dan Akuntansi BEI',
    objective: 'Tetapkan profil Workspace baru, PIN keamanan, metode FIFO, biaya BEI, serta batas risiko IPS.',
    tasks: [
      'Buat profil workspace baru dengan modal awal Rp1.000.000.000 serta pastikan PIN keamanan aktif.',
      'Pilih metode basis biaya FIFO dan pajak dividen 10% di menu Pengaturan.',
      'Simpan batas aturan IPS di Portofolio maksimal satu saham 25%, minimal kas 15%, dan plafon volatilitas 22%.',
    ],
    route: '/settings',
    routeLabel: 'Atur Akun dan PIN',
  },
  {
    stageNumber: 2,
    id: 'cap-2',
    title: 'Screener, Research Workbench dan Valuasi Multi-Model',
    objective: 'Saring emiten berkualitas, lengkapi bukti di Research Workbench, dan hitung nilai intrinsik.',
    tasks: [
      'Saring saham LQ45 dengan ROE minimal 14% dan Piotroski F-Score minimal 6 di Screener.',
      'Lengkapi minimal satu lembar kerja emiten di Research Workbench termasuk Evidence Manager dan Bull/Bear Debate.',
      'Hitung nilai wajar bank dengan Two-Stage DDM serta non-bank dengan Five-Year DCF dan Reverse DCF di Lab Valuasi.',
    ],
    route: '/research-workbench/overview',
    routeLabel: 'Buka Research Workbench',
  },
  {
    stageNumber: 3,
    id: 'cap-3',
    title: 'Smart Money, Ekonometrika dan Walk-Forward Quant Lab',
    objective: 'Verifikasi aliran likuiditas, sifat statistik return, dan ketahanan strategi Python bebas overfitting.',
    tasks: [
      'Periksa skor RVOL dan CLV di Smart Money Lab serta indikator tren di Analisis Teknikal.',
      'Uji normalitas Jarque-Bera, GARCH(1,1), dan Hurst Exponent saham inti di Lab Kuantitatif.',
      'Jalankan backtest di Quant Lab beserta uji Walk-Forward Analysis dengan slippage 15 bps.',
    ],
    route: '/quant-lab/walk-forward',
    routeLabel: 'Uji Walk-Forward',
  },
  {
    stageNumber: 4,
    id: 'cap-4',
    title: 'Simulasi Multi-Industri, Eksekusi Lot dan Euler Risk Parity',
    objective: 'Uji komposisi antarsektor, catat transaksi seratus lembar per lot, dan audit Euler Component VaR.',
    tasks: [
      'Susun rancangan komposisi sektor di Simulasi Multi-Industri lalu catat pembelian aktual kelipatan 100 lembar.',
      'Bandingkan pembobotan Equal Weight dengan Risk Parity dan Black-Litterman di Analitik Risiko.',
      'Pastikan seluruh posisi likuid di bawah lima hari batas 10% ADV dan IPS berstatus patuh.',
    ],
    route: '/risk',
    routeLabel: 'Audit Risiko',
  },
  {
    stageNumber: 5,
    id: 'cap-5',
    title: 'Decision Hub Phase 3, Digital Twin dan Knowledge Graph',
    objective: 'Rekam alasan keputusan ke ledger, uji skenario makro di kembaran digital, dan tinjau graf kausal.',
    tasks: [
      'Simulasikan guncangan suku bunga atau kurs pada Digital Twin sebelum melakukan rebalancing besar.',
      'Catat tesis keputusan beserta tingkat keyakinan ke Decision Attribution Ledger.',
      'Tinjau status validasi model di Model Risk Registry serta umpan balik di Learning Loop.',
    ],
    route: '/decision-hub',
    routeLabel: 'Buka Decision Hub',
  },
  {
    stageNumber: 6,
    id: 'cap-6',
    title: 'Laporan Institusional, Backup Google Drive dan Audit UWSAE',
    objective: 'Ekspor dossier multi-format, amankan seluruh data ke Google Drive, dan tinjau kesiapan sistem.',
    tasks: [
      'Buat dan ekspor laporan komprehensif format PDF serta Excel di Pusat Laporan.',
      'Simpan cadangan aplikasi penuh ke berkas JSON lokal serta unggah ke Google Drive Cloud Backup.',
      'Tinjau peta modul di System Atlas, hasilkan diagram arsitektur AI, dan jalankan verifikasi di UWSAE Audit.',
    ],
    route: '/reports',
    routeLabel: 'Pusat Laporan',
  },
];

export const IDX_GLOSSARY_TERMS: GlossaryEntry[] = [
  { term: 'ADV 30D dan 90D', category: 'IDX_MARKET', indonesian: 'Nilai Transaksi Harian Rata-Rata', definition: 'Rata-rata nilai perdagangan Rupiah harian yang dipakai dengan batas 10% untuk menakar hari keluar likuiditas aman.', route: '/risk' },
  { term: 'ADF Test', category: 'QUANT_RISK', indonesian: 'Uji Stasioneritas Augmented Dickey-Fuller', definition: 'Uji ekonometrika guna memastikan apakah deret waktu imbal hasil sudah stasioner tanpa unit root.', route: '/quant-lab' },
  { term: 'ARA dan ARB', category: 'IDX_MARKET', indonesian: 'Auto Rejection Atas dan Bawah', definition: 'Batas persentase kenaikan dan penurunan harga saham harian di BEI yang menciptakan risiko lompatan harga.', route: '/quant-lab' },
  { term: 'Abstract Syntax Tree', category: 'SYSTEM', indonesian: 'Pohon Sintaks Evaluasi Aman', definition: 'Struktur pengurai aturan strategi di Python tanpa fungsi eval dinamis guna menutup celah keamanan injeksi kode.', route: '/quant-lab/strategy-builder' },
  { term: 'Black-Litterman', category: 'QUANT_RISK', indonesian: 'Model Alokasi Bayesian Black-Litterman', definition: 'Menggabungkan bobot keseimbangan pasar dengan pandangan subjektif analis beserta tingkat keyakinannya.', route: '/risk' },
  { term: 'Block Bootstrap 21D', category: 'QUANT_RISK', indonesian: 'Resampling Blok 21 Hari Trading', definition: 'Metode simulasi Monte Carlo non-parametrik dengan mengambil blok 21 hari historis berurutan agar korelasi krisis tetap utuh.', route: '/quant-lab/monte-carlo' },
  { term: 'Brinson-Fachler', category: 'VALUATION', indonesian: 'Atribusi Kinerja Sektoral', definition: 'Memecah selisih imbal hasil terhadap IHSG menjadi efek alokasi sektor, seleksi saham, dan interaksi.', route: '/portfolio' },
  { term: 'CLV dan RVOL', category: 'IDX_MARKET', indonesian: 'Posisi Harga Penutupan dan Volume Relatif', definition: 'Proksi mikrostruktur di Smart Money Lab untuk membaca apakah lonjakan volume disertai serapan beli hingga penutupan.', route: '/smart-money-lab' },
  { term: 'Critical Risk Gate', category: 'SYSTEM', indonesian: 'Gerbang Penahan Risiko Kritis UWSAE', definition: 'Mekanisme pengaman yang menolak status siap produksi apabila masih ada temuan kritis aktif.', route: '/system-audit' },
  { term: 'DCF dan Reverse DCF', category: 'VALUATION', indonesian: 'Arus Kas Bebas Terdiskonto', definition: 'Menilai harga wajar dari nilai kini arus kas lima tahun ditambah terminal value, atau membaca pertumbuhan tersirat harga pasar.', route: '/valuation' },
  { term: 'Digital Twin', category: 'SYSTEM', indonesian: 'Kembaran Digital Portofolio Phase 3', definition: 'Lingkungan simulasi virtual portofolio nyata untuk menguji guncangan skenario sebelum eksekusi transaksi.', route: '/digital-twin' },
  { term: 'DPK Bank', category: 'IDX_MARKET', indonesian: 'Dana Pihak Ketiga Nasabah', definition: 'Simpanan giro, tabungan, dan deposito nasabah bank yang menjadi alasan Altman Z dinonaktifkan pada emiten perbankan.', route: '/screener' },
  { term: 'DV01 dan Modified Duration', category: 'VALUATION', indonesian: 'Sensitivitas Harga Obligasi SBN', definition: 'DV01 mengukur perubahan nilai Rupiah obligasi untuk setiap pergeseran imbal hasil satu basis poin.', route: '/derivatives-bonds' },
  { term: 'Euler Component VaR', category: 'QUANT_RISK', indonesian: 'Dekomposisi Kontribusi Risiko per Emiten', definition: 'Memecah total Value at Risk portofolio secara aditif eksak untuk mengetahui saham mana penyumbang risiko terbesar.', route: '/risk' },
  { term: 'GARCH(1,1)', category: 'QUANT_RISK', indonesian: 'Volatilitas Bersyarat Autoregresif', definition: 'Model varians deret waktu untuk menangkap fenomena gejolak pasar yang datang berkelompok.', route: '/quant-lab' },
  { term: 'Hawkes Point Process', category: 'QUANT_RISK', indonesian: 'Proses Lonjakan Menular Mandiri', definition: 'Model pada Physics Surge Engine untuk membaca bagaimana satu gelombang transaksi agresif memicu pesanan susulan.', route: '/quant-lab/physics-surge' },
  { term: 'HMETD Rights Issue', category: 'IDX_MARKET', indonesian: 'Hak Memesan Efek Terlebih Dahulu', definition: 'Penambahan saham baru kepada pemegang saham lama yang memperbarui jumlah lembar dan basis biaya rata-rata di ledger.', route: '/transactions' },
  { term: 'Hurst Exponent', category: 'QUANT_RISK', indonesian: 'Eksponen Persistensi Memori Tren', definition: 'Nilai di bawah 0,45 menandakan sifat memantul balik, sekitar 0,50 gerak acak, dan di atas 0,55 tren persisten.', route: '/quant-lab/physics-surge' },
  { term: 'IPS', category: 'SYSTEM', indonesian: 'Investment Policy Statement', definition: 'Mandat aturan tata kelola portofolio pribadi mencakup batas bobot saham, sektor, kas minimum, dan plafon volatilitas.', route: '/portfolio' },
  { term: 'Jarque-Bera', category: 'QUANT_RISK', indonesian: 'Uji Normalitas Kemiringan dan Kurtosis', definition: 'Uji statistik di mana nilai p di bawah 0,05 membuktikan distribusi imbal hasil memiliki ekor tebal tidak normal.', route: '/quant-lab' },
  { term: 'Lot BEI 100 Lembar', category: 'IDX_MARKET', indonesian: 'Satuan Perdagangan Standar Bursa', definition: 'Setiap order saham pasar reguler BEI wajib dalam kelipatan seratus lembar yang dipatuhi ledger maupun backtester.', route: '/backtest' },
  { term: 'Point-in-Time Data', category: 'SYSTEM', indonesian: 'Rekaman Tanggal Publikasi Asli', definition: 'Pencatatan data berdasarkan kapan laporan resmi diumumkan ke publik agar uji historis bebas bias mengintip masa depan.', route: '/data-intelligence/point-in-time' },
  { term: 'PPh Final Jual 0,1%', category: 'IDX_MARKET', indonesian: 'Pajak Penghasilan Penjualan Saham BEI', definition: 'Pajak penjualan bruto saham bursa yang tergabung dalam biaya jual standar 0,25% pada rekonsiliasi portofolio.', route: '/settings' },
  { term: 'Piotroski F-Score', category: 'VALUATION', indonesian: 'Skor Kesehatan Fundamental 0 sampai 9', definition: 'Sembilan pemeriksaan kualitas profitabilitas, arus kas, utang, dan efisiensi operasional perusahaan.', route: '/screener' },
  { term: 'Prompt Injection Firewall', category: 'SYSTEM', indonesian: 'Pelindung Perintah Asisten AI', definition: 'Lapisan penyaring teks pada Phase 3 untuk mencegah instruksi berbahaya tersembunyi membajak asisten riset.', route: '/research-assistant' },
  { term: 'TWR vs XIRR', category: 'VALUATION', indonesian: 'Imbal Hasil Tertimbang Waktu vs Uang', definition: 'TWR mengukur kualitas strategi bebas bias setoran, sedangkan XIRR mengukur imbal hasil aktual uang Rupiah Anda.', route: '/portfolio' },
];
