import frameworkDiagramImg from '../assets/images/system_framework_architecture_1796603457677.jpg';
import endToEndWorkflowImg from '../assets/images/end_to_end_system_workflow_1796603456885.jpg';
import uwsaeWorkflowImg from '../assets/images/uwsae_audit_pipeline_workflow_1796603457874.jpg';
import physicsWorkflowImg from '../assets/images/python_quant_physics_workflow_1796603459016.jpg';
import fullstackFirestoreInfographicImg from '../assets/images/wt_fullstack_firestore_infographic_1796615673687.jpg';
import mermaidPortfolioPipelineImg from '../assets/images/mermaid_portfolio_data_pipeline_1796615672146.jpg';
import mermaidQuantBacktestImg from '../assets/images/mermaid_quant_backtest_workflow_1796615674846.jpg';
import mermaidSmartMoneyCycleImg from '../assets/images/mermaid_smart_money_cycle_1796615673664.jpg';

export type ArchitectureTierKey = 'FRONTEND' | 'GATEWAY' | 'COMPUTE' | 'DATA';

export interface FrameworkNodeSpec {
  id: string;
  tier: ArchitectureTierKey;
  title: string;
  subtitle: string;
  accent: 'blue' | 'positive' | 'warning' | 'neutral';
  roleSummary: string;
  keyPaths: string[];
  guarantees: string[];
  upstream: string[];
  downstream: string[];
}

export interface WorkflowStageSpec {
  step: number;
  title: string;
  actor: string;
  modulePath: string;
  gate: string;
  output: string;
  accent: 'blue' | 'positive' | 'warning' | 'negative' | 'neutral';
}

export interface MermaidWorkflowSpec {
  id: string;
  orderLabel: string;
  title: string;
  category: 'Core Data & Portfolio' | 'Quant & Ekonofisika' | 'Market Intelligence' | 'Platform & Audit';
  subtitle: string;
  badgeLabel: string;
  readingMinutes: number;
  relatedRoute: string;
  relatedRouteLabel: string;
  mermaidCode: string;
  renderedImageSrc: string;
  renderedFileName: string;
  narrativeTitle: string;
  narrativeParagraphs: string[];
  architecturalTakeaway: string;
  stages: WorkflowStageSpec[];
}

export interface VisualBlueprintSpec {
  id: string;
  category: 'Infografis Stack' | 'Mermaid Workflow' | 'Framework & Audit';
  title: string;
  subtitle: string;
  scope: string;
  fileName: string;
  imageSrc: string;
  highlights: string[];
}

export interface TechStackIntegrationBridge {
  id: string;
  from: string;
  to: string;
  protocol: string;
  securityControl: string;
  whyItMatters: string;
}

export const TECH_STACK_OVERVIEW = {
  headline:
    'Infografis Arsitektur Teknologi Wealth Management: Harmoni React, Express, Python, Firestore dan Google Drive',
  leadSummary:
    'Sebuah terminal investasi modern tidak boleh mencampuradukkan tampilan antarmuka dengan perhitungan statistik berat atau penyimpanan kredensial rahasia. Wealth Management karya Rio Pratama memisahkan tanggung jawab menjadi empat lapisan terukur agar pengalaman riset terasa instan di layar, tetap aman di Express API Gateway, presisi di Python Backend Engine, serta konsisten di lapisan persistensi Cloud Firestore, Drizzle ORM, dan Google Drive Backup.',
  featuredInfographicSrc: fullstackFirestoreInfographicImg,
  featuredInfographicFileName: 'WealthManagement_Tech_Stack_Architecture_Infographic.jpg',
  keyNarratives: [
    {
      title: 'Mengapa Memisahkan React Frontend, Python Compute, dan Data Layer?',
      body: 'Browser sangat unggul dalam merender antarmuka interaktif berbasis React 19, Vite 8, dan ECharts, tetapi tidak dirancang menjalankan simulasi Monte Carlo 10.000 jalur atau menyimpan kunci privat API. Di sisi lain, Python 3.11 dengan NumPy dan Pandas sangat cepat untuk vektorisasi data deret waktu BEI, sedangkan Cloud Firestore, Drizzle ORM, dan Google Drive Backup menjaga catatan portofolio, watchlist, dan histori riset tetap sinkron serta terisolasi antar pengguna. Melalui jembatan Express 4 API Gateway di Port 3000, seluruh teknologi terbaik di kelasnya ini bekerja seperti orkestra tanpa saling membebani.',
    },
    {
      title: 'Bagaimana Peran Cloud Firestore, Firebase Auth, dan Google Drive Backup?',
      body: 'Identitas pengguna dan batas akses workspace diamankan melalui Firebase Authentication beserta verifikasi JWT token di middleware server Express, selaras dengan konfigurasi Cloud Firestore. Pemisahan ini memastikan setiap profil investor hanya dapat membaca dan memodifikasi buku besar portofolio, aturan Smart Alerts, dan laporan riset miliknya sendiri. Sementara itu data pasar historis BEI serta tabel relasional analitik dikelola secara deterministik melalui Drizzle ORM dengan fallback snapshot lokal agar aplikasi tetap tangguh, dan seluruh data pengguna dapat dicadangkan langsung ke Google Drive pribadi.',
    },
    {
      title: 'Mengapa useEngineStatus dan Zero-Eval AST Menjadi Penjaga Mutu Harian?',
      body: 'Di bilah atas TerminalShell, hook useEngineStatus melakukan heartbeat probe berkala ke endpoint kesehatan runtime sehingga pengguna selalu tahu secara jujur apakah Python backend engine terhubung dan responsif. Di sisi keamanan, alih alih mengevaluasi ekspresi strategi secara mentah dengan fungsi eval, seluruh aturan Strategy Builder dikompilasi ke JSON DSL dan dieksekusi melalui whitelist AST parser di dalam modul python/dsl_evaluator.py.',
    },
  ],
  integrationBridges: [
    {
      id: 'bridge-react-express',
      from: 'React 19 Frontend (Browser)',
      to: 'Express 4 API Gateway (Port 3000)',
      protocol: 'HTTPS REST JSON, Authorization Bearer, X-Workspace-User, dan Heartbeat Probe',
      securityControl: 'CORS Allowlist, HTTP Security Headers (CSP, nosniff, HSTS), Validasi Input Zod',
      whyItMatters:
        'Menjamin tidak ada permintaan lintas origin yang tidak sah atau payload cacat yang pernah menyentuh mesin komputasi maupun database.',
    },
    {
      id: 'bridge-express-python',
      from: 'Express API Gateway',
      to: 'Python 3.11 Quant & Physics Engine',
      protocol: 'IPC Subprocess stdin dan stdout JSON (execFile shell false) serta FastAPI Bridge',
      securityControl: 'Zero Shell Interpolation, Whitelist AST DSL Sandbox tanpa eval, Timeout Guard',
      whyItMatters:
        'Menjalankan backtesting next-bar, optimasi Walk-Forward, dan termodinamika Physics Surge dalam proses terisolasi yang aman dari injeksi kode.',
    },
    {
      id: 'bridge-express-data',
      from: 'Express Gateway & Auth Middleware',
      to: 'Firestore, Drizzle ORM & Google Drive Backup',
      protocol: 'Firebase Admin verifyIdToken, Parameterized Drizzle Queries, dan Drive OAuth Scope drive.file',
      securityControl: 'Isolasi Tenant Per Pengguna, Parameterized SQL, PIN Gate, dan Redaksi Rahasia di Log',
      whyItMatters:
        'Memastikan konsistensi data buku besar transaksi, profil risiko, dan hasil audit agar tidak pernah bercampur antar workspace sekaligus punya cadangan cloud pribadi.',
    },
    {
      id: 'bridge-express-gemini',
      from: 'Smart Money, Research Workbench & Architecture Orchestrator',
      to: 'Gemini AI (@google/genai) & RSS Feeds',
      protocol: 'Server-Side Proxy via process.env.GEMINI_API_KEY dengan Prompt Sanitization',
      securityControl: 'Zero Client-Side Secret Exposure dan Sanitasi Prompt Injection pada Headline Eksternal',
      whyItMatters:
        'Menjaga kunci API AI sepenuhnya tersembunyi di server sambil menyaring potensi manipulasi teks dari berita atau unggahan eksternal.',
    },
  ] as TechStackIntegrationBridge[],
};

export const FRAMEWORK_TIERS: Array<{
  key: ArchitectureTierKey;
  label: string;
  description: string;
}> = [
  {
    key: 'FRONTEND',
    label: 'Lapisan 1: React 19 Frontend dan Visualisasi Terminal (Vite 8, Tailwind v4, ECharts)',
    description:
      'Antarmuka SPA 40 lebih rute dengan grafik candlestick dan kurva ekuitas responsif, probe koneksi engine real-time, serta ekspor dokumen zero-CVE di sisi klien.',
  },
  {
    key: 'GATEWAY',
    label: 'Lapisan 2: Express 4 API Gateway, Firebase Auth dan Validasi Kontrak (Port 3000)',
    description:
      'Pintu gerbang REST terpusat yang memverifikasi token Firebase Auth, menegakkan CORS allowlist, menyaring payload dengan Zod, dan menyajikan aset Vite.',
  },
  {
    key: 'COMPUTE',
    label: 'Lapisan 3: Python 3.11 Backend Engine, Gemini AI Proxy dan UWSAE Coordinator',
    description:
      'Otak komputasi terpisah: backtester next-bar BEI berbasis AST whitelist, mesin termodinamika Physics Surge, sintesis Gemini AI server-side, dan auditor 10 modul.',
  },
  {
    key: 'DATA',
    label: 'Lapisan 4: Cloud Firestore, Drizzle ORM, Google Drive Backup dan Market Universe BEI',
    description:
      'Persistensi dokumen Firestore dan Firebase Auth, skema relasional Drizzle PostgreSQL dengan Snapshot Store, backup Google Drive pribadi, serta verifikasi Playwright Chromium.',
  },
];

export const FRAMEWORK_NODES: FrameworkNodeSpec[] = [
  {
    id: 'ui-shell',
    tier: 'FRONTEND',
    title: 'TerminalShell dan useEngineStatus Probe',
    subtitle: 'Navigasi 40+ rute dan Heartbeat /api/runtime/health',
    accent: 'blue',
    roleSummary:
      'Mengatur rangka navigasi utama Wealth Management, Command Palette (Ctrl+K), preferensi tema dan kepadatan, serta memantau status koneksi Python runtime secara periodik lewat dot indikator di header dan footer.',
    keyPaths: [
      'src/components/layout/TerminalShell.tsx',
      'src/components/layout/EngineStatusIndicator.tsx',
      'src/hooks/useEngineStatus.ts',
      'src/context/TerminalContext.tsx',
    ],
    guarantees: [
      'Polling otomatis /api/runtime/health menampilkan indikator hijau atau merah secara jujur tanpa telemetry palsu',
      'Kepatuhan WCAG 2.1 AA meliputi kontras warna, label kontrol, dan navigasi keyboard penuh',
    ],
    upstream: ['Interaksi Pengguna di Browser'],
    downstream: ['Express API Gateway (/api/*)', 'Router Halaman Modul'],
  },
  {
    id: 'ui-charts',
    tier: 'FRONTEND',
    title: 'Visualisasi Finansial dan Mermaid Docs',
    subtitle: 'ECharts, Lightweight Charts, dan Mermaid SVG',
    accent: 'blue',
    roleSummary:
      'Merender candlestick OHLCV BEI, kurva ekuitas dan underwater drawdown, heatmap sensitivitas parameter, graf dependensi UWSAE, serta diagram Mermaid interaktif untuk dokumentasi arsitektur.',
    keyPaths: [
      'src/lib/echartsLoader.ts',
      'src/lib/chartEngine.ts',
      'src/components/architecture/MermaidDiagramCanvas.tsx',
      'src/components/ui/TerminalPrimitives.tsx',
    ],
    guarantees: [
      'Downsampling OHLCV deterministik agar grafik tetap halus di desktop maupun layar mobile 375px',
      'Rendering Mermaid dengan securityLevel strict dan DOMParser tanpa raw HTML injection',
    ],
    upstream: ['API Pasar BEI dan Hasil Simulasi Python'],
    downstream: ['Canvas Browser dan Ekspor SVG atau PNG Dokumentasi'],
  },
  {
    id: 'ui-exporters',
    tier: 'FRONTEND',
    title: 'Ekspor Laporan Institusional (0-CVE) & Backup Drive',
    subtitle: 'OOXML xlsxWriter, jsPDF, JSON Backup, Google Drive API',
    accent: 'positive',
    roleSummary:
      'Menghasilkan workbook Excel (.xlsx) valid secara native tanpa library SheetJS yang rentan CVE, laporan PDF portofolio, riset Smart Money 5-level, serta pencadangan dan pemulihan Google Drive penuh.',
    keyPaths: [
      'src/lib/xlsxWriter.ts',
      'src/lib/exporters.ts',
      'src/components/settings/GoogleDriveBackupPanel.tsx',
      'src/pages/ReportsPage.tsx',
    ],
    guarantees: [
      'Zero-dependency ZIP dan OOXML generator meniadakan risiko Prototype Pollution dan ReDoS',
      'Backup Google Drive memakai OAuth scope terbatas drive.file khusus arsip aplikasi',
    ],
    upstream: ['Portofolio, Trade Journal, Audit UWSAE, dan Snapshot Lokal'],
    downstream: ['File Lokal (.xlsx, .pdf, .csv, .json) dan Google Drive Pribadi'],
  },
  {
    id: 'gw-express',
    tier: 'GATEWAY',
    title: 'Express REST Gateway dan Vite Bridge',
    subtitle: 'server.ts, Port 3000, dan Domain Routers',
    accent: 'blue',
    roleSummary:
      'Menyatukan API backend (/api/*) dengan Vite dev middlewares atau bundle produksi dist dalam satu proses port 3000 serta menerapkan header keamanan ketat dan penanganan error JSON terstandar.',
    keyPaths: [
      'server.ts',
      'src/server/routes/portfolio.ts',
      'src/server/routes/quant.ts',
      'src/server/routes/architecture.ts',
    ],
    guarantees: [
      'Middleware SyntaxError menangkap payload JSON cacat dengan HTTP 400 terstruktur',
      'Header CSP, X-Content-Type-Options nosniff, Referrer-Policy, dan HSTS aktif di seluruh rute API',
    ],
    upstream: ['TerminalShell dan apiFetch Client'],
    downstream: ['Python Quant Runner', 'Gemini AI Proxy', 'Data Layer'],
  },
  {
    id: 'gw-auth',
    tier: 'GATEWAY',
    title: 'Firebase Auth, PIN Gate dan Workspace Isolation',
    subtitle: 'verifyIdToken, CORS Allowlist, dan Multi-User Isolation',
    accent: 'positive',
    roleSummary:
      'Memverifikasi token JWT Firebase Auth pada header Authorization, menjaga sesi layar terkunci dengan PIN Gate opsional, dan mengisolasi seluruh query portofolio, watchlist, serta catatan riset ke workspace masing masing.',
    keyPaths: [
      'src/middleware/auth.ts',
      'src/components/security/PinGate.tsx',
      'src/lib/firebase.ts',
      'src/lib/firebase-admin.ts',
    ],
    guarantees: [
      'CORS Allowlist ketat memblokir origin tidak dikenal sebelum memproses mutasi state',
      'Pemisahan identitas pengguna mencegah kebocoran data lintas profil investor',
    ],
    upstream: ['Permintaan HTTP Klien dan Firebase Auth SDK'],
    downstream: ['Route Portofolio, Research Workbench, Smart Money dan Alerts'],
  },
  {
    id: 'gw-zod',
    tier: 'GATEWAY',
    title: 'Validasi Kontrak Zod dan Input Guard',
    subtitle: 'Skema Ketat dan Zero Argument Injection',
    accent: 'neutral',
    roleSummary:
      'Memvalidasi tipe transaksi BEI, parameter strategi backtest, ticker 4 huruf, dan input tanggal sebelum dikirim ke database maupun subproses Python.',
    keyPaths: [
      'src/server/services/hypothesisCompiler.ts',
      'src/server/routes/researchWorkbench.ts',
      'src/lib/finance.ts',
    ],
    guarantees: [
      'Menolak input ilegal di garis terdepan dengan pesan kesalahan spesifik HTTP 400',
      'Mensterilkan parameter sebelum dikirim ke bridge JSON subproses Python',
    ],
    upstream: ['Form UI Portofolio, Strategy Builder, dan Research Workbench'],
    downstream: ['Python CLI Bridge dan DB Mutators'],
  },
  {
    id: 'cmp-python',
    tier: 'COMPUTE',
    title: 'Python 3.11 Quant dan Backtesting Engine',
    subtitle: 'quant_cli.py, engine_v2.py, dsl_evaluator.py',
    accent: 'positive',
    roleSummary:
      'Menjalankan backtesting next-bar khusus pasar BEI dengan aturan 1 lot sama dengan 100 lembar, fee beli dan jual, pajak penjualan, slippage, optimasi parameter, Walk-Forward OOS, dan 10.000 jalur Monte Carlo.',
    keyPaths: [
      'python/quant_cli.py',
      'python/engine_v2.py',
      'python/dsl_evaluator.py',
      'python/analytics_v2.py',
      'src/server/services/pythonQuantRunner.ts',
    ],
    guarantees: [
      'Parser DSL berbasis whitelist AST menggantikan eval dinamis secara menyeluruh',
      'Unit test Python menjaga akurasi lot BEI, Sharpe atau Sortino, VaR, dan bootstrap',
    ],
    upstream: ['Express Quant Router dan Seri Harga OHLCV'],
    downstream: ['Kurva Ekuitas, Trade Journal dan Fan Chart Risiko'],
  },
  {
    id: 'cmp-physics',
    tier: 'COMPUTE',
    title: 'Physics Surge, Research Workbench & Smart Money Analytics',
    subtitle: 'Termodinamika, Hawkes, RVOL/CLV, DCF & Event Study',
    accent: 'warning',
    roleSummary:
      'Menghitung energi potensial pasar, entropi Shannon, eksponen Hurst, intensitas Hawkes, anomali volume RVOL, proxy Bandarmology CLV, studi peristiwa AR/CAR, serta valuasi DCF multi-model.',
    keyPaths: [
      'python/physics_surge_engine.py',
      'python/physics_fastapi.py',
      'src/server/routes/physics.ts',
      'src/server/routes/smartMoney.ts',
      'src/server/routes/researchWorkbench.ts',
    ],
    guarantees: [
      'Membedakan tegas antara data broker riil KSEI dengan indikator proxy OHLCV',
      'Kalibrasi probabilitas multi-horison (5D, 10D, 20D) beserta pemeriksaan likuiditas Amihud',
    ],
    upstream: ['OHLCV BEI, Impor Broker atau L2, dan Berita Katalis'],
    downstream: ['Sinyal Rezim Kritis, Peringkat Surge, Thesis Debate dan Fusi Sinyal'],
  },
  {
    id: 'cmp-gemini',
    tier: 'COMPUTE',
    title: 'Gemini AI Proxy, Architecture Generator & UWSAE',
    subtitle: '@google/genai Server-Side dan Audit 10 Modul',
    accent: 'blue',
    roleSummary:
      'Menjalankan sintesis riset Smart Money 5-Level, generasi narasi serta diagram Mermaid arsitektur sistem dari konteks kode hidup lewat kunci server GEMINI_API_KEY, sekaligus menampung koordinator audit UWSAE.',
    keyPaths: [
      'src/server/services/geminiModel.ts',
      'src/server/routes/architecture.ts',
      'src/server/services/smartMoneyResearch.ts',
      'src/server/audit/auditCoordinator.ts',
    ],
    guarantees: [
      'Server-side secret isolation menjaga API key tidak pernah bocor ke kode frontend',
      'Critical Risk Gate memblokir status Production-Ready bila ada temuan CRITICAL atau FAIL',
    ],
    upstream: ['Riset AI, Architecture Generator, Smart Money Catalyst Lab, dan Audit Runner'],
    downstream: ['Diagram Flow AI, Laporan 5-Level Opsi A sampai E, dan Audit 18 Seksi'],
  },
  {
    id: 'data-firestore',
    tier: 'DATA',
    title: 'Cloud Firestore dan Firebase App Config',
    subtitle: 'Firebase Auth dan Real-Time Document Store',
    accent: 'positive',
    roleSummary:
      'Lapisan cloud NoSQL Firestore (terkonfigurasi lewat firebase-applet-config.json) dan layanan identitas Firebase Auth yang menjembatani sesi pengguna, sinkronisasi workspace, dan preferensi lintas perangkat.',
    keyPaths: [
      'firebase-applet-config.json',
      'src/lib/firebase.ts',
      'src/lib/firebase-admin.ts',
    ],
    guarantees: [
      'Terisolasi per proyek Firebase dengan database ID terpisah',
      'Terintegrasi dengan middleware verifikasi token di server Express',
    ],
    upstream: ['Firebase Client SDK dan Express Auth Middleware'],
    downstream: ['State Sesi Pengguna dan Sinkronisasi Cloud Workspace'],
  },
  {
    id: 'data-drizzle',
    tier: 'DATA',
    title: 'Drizzle ORM, Data Intelligence 17 Submodul & Universe BEI',
    subtitle: 'PostgreSQL / Snapshot Fallback dan 11 Sektor IDX-IC',
    accent: 'neutral',
    roleSummary:
      'Menyimpan tabel relasional portofolio, transaksi, arus kas, broker flow, order book snapshot, backtest runs, keputusan Phase 3, serta data harga OHLCV seluruh emiten BEI dengan skema TypeScript ketat.',
    keyPaths: [
      'src/db/schema.ts',
      'src/db/index.ts',
      'src/db/mockDb.ts',
      'src/server/routes/dataIntelligence.ts',
      'src/data/idxStocks.ts',
    ],
    guarantees: [
      'Resolusi otomatis PostgreSQL atau fallback in-memory snapshot agar aplikasi zero downtime',
      'Query terparameterisasi mencegah injeksi SQL di seluruh endpoint',
    ],
    upstream: ['Portfolio Router, Data Intelligence Center, dan Market Sync Service'],
    downstream: ['reconcilePortfolioLedger, Screener, Backtest, Decision Hub, dan Reports'],
  },
  {
    id: 'data-verify',
    tier: 'DATA',
    title: 'Verifikasi Headless Browser dan Supply Chain',
    subtitle: 'Playwright Chromium, axe-core, dan Supply Chain 0-CVE',
    accent: 'warning',
    roleSummary:
      'Memastikan mutu visual dan keamanan nyata dengan membuka rute produksi lewat Playwright Chromium, memindai kepatuhan WCAG 2.1 AA via axe-core, serta mengaudit lockfile dari CVE.',
    keyPaths: [
      'src/server/audit/accessibilityAndCompatEngine.ts',
      'src/server/audit/securityAuditEngine.ts',
      'package.json',
    ],
    guarantees: [
      'Zero CVE terbuka pada lockfile setelah eliminasi xlsx dan pembaruan override dependensi',
      'Matriks uji responsif desktop dan mobile memastikan nol horizontal overflow',
    ],
    upstream: ['UWSAE Runtime Audit Coordinator'],
    downstream: ['Skor Aksesibilitas, Keamanan, dan Kesiapan Deploy'],
  },
];

export const MERMAID_WORKFLOWS: MermaidWorkflowSpec[] = [
  {
    id: 'portfolio-data-pipeline',
    orderLabel: 'Diagram 01',
    title: 'Portfolio Data Pipeline (Siklus Buku Besar, Rekonsiliasi dan Pelaporan)',
    category: 'Core Data & Portfolio',
    subtitle:
      'Alur data transaksi dan kas RDN dari input investor hingga rekonsiliasi Average Cost atau FIFO, valuasi XIRR dan TWR, IPS drift, serta ekspor OOXML',
    badgeLabel: 'Mermaid Flowchart · Akuntansi Portofolio',
    readingMinutes: 6,
    relatedRoute: '/portfolio',
    relatedRouteLabel: 'Buka Modul Portofolio',
    renderedImageSrc: mermaidPortfolioPipelineImg,
    renderedFileName: 'Mermaid_Portfolio_Data_Pipeline.jpg',
    mermaidCode: `flowchart LR
    U["Investor / UI Portofolio\nBeli, Jual, Dividen, Split, Kas RDN"] --> G{"Express API Gateway\nFirebase Auth + Zod Guard"}
    G -->|Valid| L[("Ledger Transaksi & Arus Kas\nFirestore + Drizzle ORM")]
    G -->|Tolak| E["HTTP 400/401 Error\nPesan Validasi Ketat"]
    L --> R["reconcilePortfolioLedger Engine\nAVG_COST vs FIFO + Split Ratio\nCek Aturan Lot & Saldo Kas"]
    M["BEI Live Price Sync\nOHLCV + Kurs IDR/USD"] --> V["Mark-to-Market & Analytics Kernel\nUnrealized P/L, XIRR, TWR\nBrinson-Fachler & HHI"]
    R --> V
    V --> IPS{"Cek Investment Policy\nDrift & Risk Alert Rules"}
    IPS -->|Terpicu| AL["Smart Alerts & Notifikasi\nTampil di Bell Drawer"]
    IPS -->|Normal| OUT["Output Terpadu Terminal\nDasbor, Laporan PDF & OOXML .xlsx 0-CVE"]`,
    narrativeTitle: 'Mengapa Buku Besar Transaksi Lebih Akurat daripada Sekadar Mencatat Saldo Saham?',
    narrativeParagraphs: [
      'Banyak aplikasi investasi pemula terjebak pada kesalahan mendasar karena hanya menyimpan jumlah saham dan harga beli rata rata secara statis. Begitu investor melakukan pembelian bertahap, menjual sebagian posisi, menerima dividen tunai, atau menghadapi pemecahan saham (stock split), angka keuntungan seketika menjadi kabur. Portfolio Data Pipeline di Wealth Management dirancang dengan pendekatan transaction-ledger first, sehingga setiap angka kepemilikan selalu lahir dari ulang putar historis yang dapat diaudit.',
      'Perjalanan dimulai saat Anda mencatat transaksi di antarmuka React, baik Beli, Jual, Dividen, Split, Deposit, maupun Penarikan RDN. Permintaan terlebih dahulu melintasi Express API Gateway untuk memeriksa token otorisasi Firebase Auth dan skema validasi Zod. Jika aturan dasar terpenuhi, misalnya jumlah unit dan harga bernilai positif serta tanggal valid, entri dicatat permanen ke tabel transaksi beserta konteks akun RDN.',
      'Pada tahap inti, fungsi deterministik reconcilePortfolioLedger memutar ulang seluruh transaksi secara kronologis sesuai metode akuntansi pilihan portofolio, yaitu Average Cost (AVG_COST) atau First-In First-Out (FIFO). Di sini sistem otomatis menghitung biaya broker, pajak penjualan bursa Indonesia, penyesuaian rasio stock split secara retrospektif, serta memblokir posisi jual melebihi kepemilikan apabila short position dinonaktifkan.',
      'Setelah posisi bersih terbentuk, data dipadukan dengan harga pasar terbaru (Mark-to-Market BEI) untuk menghitung metrik institusional seperti XIRR sebagai imbal hasil tahunan tertimbang waktu dan arus kas, Time-Weighted Return (TWR) untuk membandingkan murni keahlian memilih saham melawan IHSG, konsentrasi indeks Herfindahl-Hirschman (HHI), serta deviasi terhadap target alokasi Investment Policy Statement (IPS). Terakhir, hasil yang sama menggerakkan aturan Smart Alerts dan siap diekspor ke workbook Excel native melalui OOXML xlsxWriter tanpa celah keamanan SheetJS.',
    ],
    architecturalTakeaway:
      'Setiap metrik portofolio di Wealth Management bersifat deterministik dan reproducible: mengubah metode AVG_COST ke FIFO atau mengimpor ulang riwayat transaksi langsung merekonstruksi seluruh XIRR, realisasi P/L, dan peringatan konsentrasi HHI tanpa manipulasi manual.',
    stages: [
      {
        step: 1,
        title: 'Input Transaksi & Mutasi Kas',
        actor: 'Browser / PortfolioPages',
        modulePath: 'src/pages/PortfolioPages.tsx · TransactionsPage',
        gate: 'Validasi ticker BEI, lot, biaya, dan tanggal di UI serta Zod schema',
        output: 'Payload mutasi transaksi terstruktur',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Otorisasi & Persistensi Ledger',
        actor: 'Express Gateway + DB',
        modulePath: 'src/server/routes/portfolio.ts · src/db/schema.ts',
        gate: 'Isolasi workspaceUser, Firebase Auth JWT, dan SQL terparameterisasi',
        output: 'Catatan ledger abadi dan saldo kas RDN konsisten',
        accent: 'positive',
      },
      {
        step: 3,
        title: 'Kernel Rekonsiliasi AVG_COST / FIFO',
        actor: 'Finance Ledger Engine',
        modulePath: 'src/lib/finance.ts (reconcilePortfolioLedger)',
        gate: 'Kronologi tanggal transaksi, split ratio, dan proteksi oversell',
        output: 'Cost basis, realized P/L, lot tersisa, dan arus kas XIRR',
        accent: 'blue',
      },
      {
        step: 4,
        title: 'Mark-to-Market, XIRR/TWR & HHI',
        actor: 'Portfolio Analytics Kernel',
        modulePath: 'src/services/marketData/syncService.ts · portfolio.ts',
        gate: 'Sinkronisasi harga penutupan terbaru IHSG dan saham .JK',
        output: 'Nilai wajar portofolio, alpha sektoral, dan deviasi IPS',
        accent: 'warning',
      },
      {
        step: 5,
        title: 'Smart Alerts & Ekspor 0-CVE',
        actor: 'Alert Engine + OOXML Writer',
        modulePath: 'portfolioAlertEngine.ts · src/lib/xlsxWriter.ts',
        gate: 'Evaluasi aturan konsentrasi atau drawdown dan struktur ZIP OOXML valid',
        output: 'Notifikasi aktif beserta file .xlsx, .pdf, dan laporan JSON',
        accent: 'positive',
      },
    ],
  },
  {
    id: 'quant-backtesting-engine',
    orderLabel: 'Diagram 02',
    title: 'Quant Backtesting Engine Flow (DSL AST Sandbox, Next-Bar BEI & Walk-Forward)',
    category: 'Quant & Ekonofisika',
    subtitle:
      'Eksekusi strategi kuantitatif dari Strategy Builder JSON DSL hingga simulasi lot BEI, optimasi Walk-Forward, dan Bootstrap Monte Carlo',
    badgeLabel: 'Mermaid Flowchart · Mesin Python Quant',
    readingMinutes: 7,
    relatedRoute: '/quant-lab/backtesting',
    relatedRouteLabel: 'Buka Backtesting Engine',
    renderedImageSrc: mermaidQuantBacktestImg,
    renderedFileName: 'Mermaid_Quant_Backtesting_Workflow.jpg',
    mermaidCode: `flowchart LR
    SB["Strategy Builder & Library\nAturan IF/AND/OR/NOT -> JSON DSL"] --> API["Express Quant Gateway\n/api/quant/* + Zod Check"]
    API --> BR["Python Subprocess Bridge\nexecFile shell: false"]
    BR --> AST{"Whitelist AST Evaluator\ndsl_evaluator.py Zero-Eval"}
    AST -->|Operator Ilegal| REJ["Tolak Ekspresi & Error"]
    AST -->|Lolos Whitelist| ENG["Next-Bar IDX Kernel\nengine_v2.py 100 Lot + Fee BEI"]
    ENG --> WF["Walk-Forward OOS\nRolling IS / Val / OOS"]
    ENG --> MC["Monte Carlo Bootstrap\n1.000 - 10.000 Jalur Ekuitas"]
    WF --> MET["Analytics Kernel\nSharpe, Sortino, MAE/MFE, VaR"]
    MC --> MET
    MET --> UI["ECharts Dashboard & Trade Journal\nKurva Ekuitas & Underwater DD"]`,
    narrativeTitle: 'Bagaimana Mesin Backtest Mencegah Ilusi Profit (Look-Ahead Bias dan Overfitting)?',
    narrativeParagraphs: [
      'Dalam riset kuantitatif, bahaya terbesar bukanlah strategi yang merugi saat diuji, melainkan strategi yang tampak gemilang di atas kertas namun hancur ketika dijalankan dengan uang sungguhan. Hal itu hampir selalu dipicu tiga dosa utama: look-ahead bias karena mengintip harga penutupan hari yang sama saat mengeksekusi sinyal, mengabaikan biaya transaksi dan aturan fraksi lot BEI, serta overfitting karena terus mengutak atik parameter hingga cocok sempurna dengan masa lalu.',
      'Quant Backtesting Engine Flow di Wealth Management menutup seluruh celah tersebut secara struktural. Dari halaman Strategy Builder atau Strategy Library, aturan logika strategi dikemas ke format JSON Domain-Specific Language (DSL) dan dikirim ke Express Gateway. Setelah lolos validasi skema Zod, Express memanggil interpreter Python 3.11 melalui pythonQuantRunner tanpa akses shell.',
      'Di dalam Python, aturan DSL terlebih dahulu dibedah oleh modul python/dsl_evaluator.py yang menggunakan Whitelist AST Evaluator, bukan fungsi eval dinamis, sehingga hanya operator matematis dan indikator teknikal resmi yang boleh berjalan. Setelah indikator dihitung, engine_v2.py menjalankan eksekusi Next-Bar: sinyal yang muncul pada penutupan hari T baru dieksekusi pada harga pembukaan hari T+1 dengan pembulatan ke kelipatan 1 lot (100 saham), lengkap bersama potongan fee beli, pajak jual final bursa, dan estimasi slippage.',
      'Lebih jauh lagi, hasil simulasi utama tidak berhenti pada satu kurva ekuitas tunggal. Sistem menyediakan cabang validasi Walk-Forward Analysis yang memecah data historis menjadi jendela rolling In-Sample dan Out-of-Sample untuk mengukur konsistensi pada data yang belum pernah dilihat model, serta simulasi Block Bootstrap Monte Carlo hingga 10.000 jalur acak guna mengungkap distribusi skenario terburuk (Risk of Ruin, VaR 95/99%, dan CVaR). Semua metrik risiko termasuk MAE/MFE dan R-multiple tiap transaksi kemudian divisualisasikan via ECharts di browser.',
    ],
    architecturalTakeaway:
      'Keamanan sandbox AST (zero eval) berpadu dengan eksekusi next-bar realistis bursa Indonesia dan validasi Out-of-Sample memastikan hanya strategi berketahanan statistik nyata yang lolos ke tahap keputusan modal.',
    stages: [
      {
        step: 1,
        title: 'Kompilasi JSON DSL & Parameter',
        actor: 'Strategy Builder / Backtest UI',
        modulePath: 'StrategyBuilderPage.tsx · hypothesisCompiler.ts',
        gate: 'Validasi struktur rule tree IF/AND/OR/NOT dan rentang tanggal BEI',
        output: 'Spesifikasi strategi JSON DSL terstruktur',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Subprocess Bridge & AST Whitelist',
        actor: 'Express -> Python DSL Parser',
        modulePath: 'pythonQuantRunner.ts · python/dsl_evaluator.py',
        gate: 'execFile tanpa shell ditambah AST whitelist operator (0 eval dinamis)',
        output: 'Vektor sinyal beli/jual bebas look-ahead bias',
        accent: 'positive',
      },
      {
        step: 3,
        title: 'Simulasi Eksekusi Next-Bar BEI',
        actor: 'Engine v2 Kernel',
        modulePath: 'python/quant_cli.py · python/engine_v2.py',
        gate: 'Aturan 100 lembar/lot, eksekusi open T+1, fee dan pajak jual IDX',
        output: 'Daftar paired trades dan seri ekuitas harian',
        accent: 'warning',
      },
      {
        step: 4,
        title: 'Walk-Forward & Bootstrap Monte Carlo',
        actor: 'Validation & Stress Kernel',
        modulePath: 'python/analytics_v2.py · WalkForwardPage.tsx',
        gate: 'Rolling IS/OOS efficiency ratio dan 1.000 hingga 10.000 bootstrap paths',
        output: 'Pita probabilitas P5 sampai P95 dan skor ketahanan overfitting',
        accent: 'blue',
      },
      {
        step: 5,
        title: 'Visualisasi ECharts & Trade Autopsy',
        actor: 'Quant Lab Pages',
        modulePath: 'echartsLoader.ts · TradeJournalPerformanceRiskPages.tsx',
        gate: 'Tabular numerals dan MAE/MFE per trade terverifikasi',
        output: 'Kurva ekuitas, underwater drawdown, dan heatmap bulanan',
        accent: 'positive',
      },
    ],
  },
  {
    id: 'smart-money-intelligence-cycle',
    orderLabel: 'Diagram 03',
    title: 'Smart Money Lab Intelligence Cycle (Fusi Aliran Dana, Event Study & Riset 5-Level)',
    category: 'Market Intelligence',
    subtitle:
      'Siklus tertutup dari audit integritas OHLCV, impor Broker KSEI atau L2, kalkulasi RVOL/CLV, fusi sinyal dan Hard Risk Gates hingga monitoring pasca-katalis',
    badgeLabel: 'Mermaid Loop · Smart Money & Catalyst Lab',
    readingMinutes: 7,
    relatedRoute: '/smart-money-lab',
    relatedRouteLabel: 'Buka Smart Money Lab',
    renderedImageSrc: mermaidSmartMoneyCycleImg,
    renderedFileName: 'Mermaid_Smart_Money_Intelligence_Cycle.jpg',
    mermaidCode: `flowchart LR
    S1["Tahap 1: Ingesti & Audit Feed\nOHLCV BEI, CSV Broker KSEI,\nOrder Book L2 & Berita Katalis RSS"] --> S2["Tahap 2: Analitik Kuantitatif Python\nRVOL Volume Anomaly, CLV Bandarmology Proxy,\nEvent Study AR/CAR & Amihud Liquidity"]
    S2 --> S3{"Tahap 3: Signal Fusion Level 1-5\n& Hard Risk Gates\nCek Konflik Sinyal & Data Quality Score"}
    S3 --> S4["Tahap 4: Synthesizer Riset 5-Level\nGemini AI Server Proxy + Engine Deterministik\nOpsi Strategis A-E & Strategy Autopsy"]
    S4 --> S5["Tahap 5: Eksekusi & Monitoring Loop\nAction Stance, Watchlist Alert &\nPemantauan Pasca-Katalis"]
    S5 -->|Umpan Balik Bar & Katalis Baru| S1`,
    narrativeTitle: 'Mengubah Sinyal Akumulasi dan Berita Pasar Menjadi Keputusan Disiplin Tanpa Halusinasi',
    narrativeParagraphs: [
      'Di bursa saham seperti BEI, pergerakan harga jarang ditentukan oleh satu faktor saja. Di satu sisi, trader mengamati anomali volume dan pola akumulasi institusional, sementara di sisi lain pasar digerakkan oleh katalis berita korporasi dan kondisi likuiditas. Tantangan utamanya adalah menjaga kejujuran data: banyak aplikasi menyebut indikator volume harian sebagai aliran bandar asli padahal tidak memiliki data broker KSEI. Smart Money Lab memecahkan masalah ini lewat siklus kecerdasan lima tahap yang jujur dan tertutup.',
      'Pada Tahap 1, sistem menelan empat aliran informasi sekaligus: seri harga OHLCV beserta skor audit kelengkapan bar, data riil Broker Summary KSEI jika diimpor pengguna lewat CSV, snapshot Order Book L2, serta berita katalis makro atau emiten yang seluruh teks eksternalnya disanitasi terhadap pola prompt injection.',
      'Pada Tahap 2, mesin Python menghitung metrik mikrostruktur pasar seperti Relative Volume (RVOL) untuk menangkap lonjakan partisipasi tidak biasa, Close Location Value (CLV) dan proxy akumulasi berbasis OHLCV yang diberi label jujur PROXY jika feed KSEI belum tersedia, Abnormal Return dan Cumulative Abnormal Return (AR/CAR) dari Event Study di sekitar tanggal katalis, serta rasio ilikuiditas Amihud agar saham berlikuiditas tipis tidak menjebak modal besar.',
      'Pada Tahap 3, modul Signal Fusion Level 1 hingga 5 menggabungkan rezim pasar IHSG, kekuatan sektor relatif, anomali aliran dana, dan katalis melalui Hard Risk Gates, misalnya langsung membatasi bobot keyakinan apabila skor kualitas data rendah atau terdapat konflik antara sinyal teknikal dan fundamental. Selanjutnya pada Tahap 4, proksi server-side Gemini AI menyusun laporan terstruktur berisi lima pilihan strategi (Opsi A hingga E) lengkap dengan titik invalidasi dan Strategy Autopsy. Pada Tahap 5, hasil tersebut menjadi Watchlist Alerts yang memantau realisasi pasar hari berikutnya dan kembali memberi umpan balik ke Tahap 1.',
    ],
    architecturalTakeaway:
      'Smart Money Lab memisahkan tegas data VERIFIED vs PROXY, menyaring teks eksternal sebelum menyentuh Gemini AI, dan menutup siklus analitik dengan monitoring pasca-katalis yang dapat diaudit ulang.',
    stages: [
      {
        step: 1,
        title: 'Ingesti Multi-Feed & Sanitasi Berita',
        actor: 'SmartMoney Router & Importer',
        modulePath: 'src/server/routes/smartMoney.ts · smartMoneyResearch.ts',
        gate: 'Audit skor OHLCV, pemisahan feed riil KSEI/L2, dan anti prompt-injection',
        output: 'Paket konteks pasar bersih dan status ketersediaan data',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Kernel RVOL, CLV, Event Study & Amihud',
        actor: 'Python Smart Money CLI',
        modulePath: 'python/quant_cli.py · backend_quant',
        gate: 'Deteksi anomali statistik volume, skor proxy akumulasi, dan AR/CAR',
        output: 'Vektor fitur mikrostruktur dan skor likuiditas terukur',
        accent: 'positive',
      },
      {
        step: 3,
        title: 'Signal Fusion & Hard Risk Gates',
        actor: 'Fusion & Calibration Layer',
        modulePath: 'src/server/routes/smartMoney.ts · smartMoneyResearch.ts',
        gate: 'Pengecekan konflik faktor dan penalti bobot jika data KSEI atau L2 absen',
        output: 'Composite Score, Direction, dan Calibrated Confidence Level',
        accent: 'warning',
      },
      {
        step: 4,
        title: 'Sintesis 5-Level & Opsi Strategis A-E',
        actor: 'Gemini AI Proxy + Fallback',
        modulePath: 'src/server/services/smartMoneyResearch.ts · geminiModel.ts',
        gate: 'Struktur What/Why/So What/What Next serta aturan invalidasi per opsi',
        output: 'Laporan terstruktur 5 level dan Strategy Autopsy',
        accent: 'blue',
      },
      {
        step: 5,
        title: 'Watchlist Alerts & Feedback Loop',
        actor: 'Alert Engine & Smart Money UI',
        modulePath: 'src/pages/SmartMoneyLabPage.tsx · portfolioAlertEngine.ts',
        gate: 'Pemicu harga atau volume dan evaluasi performa sinyal pasca-peristiwa',
        output: 'Siklus pemantauan berkelanjutan kembali ke Tahap 1',
        accent: 'positive',
      },
    ],
  },
  {
    id: 'fullstack-tech-stack-integration',
    orderLabel: 'Diagram 04',
    title: 'Integrasi Full-Stack End-to-End (React, Express, Python, Firestore, Drizzle & Drive)',
    category: 'Platform & Audit',
    subtitle:
      'Arsitektur menyeluruh empat lapisan teknologi, alur otentikasi Firebase, jembatan IPC Python, sinkronisasi data layer, dan Google Drive Backup',
    badgeLabel: 'Mermaid Subgraph · Tech Stack Integration',
    readingMinutes: 6,
    relatedRoute: '/data-center',
    relatedRouteLabel: 'Buka Data Intelligence',
    renderedImageSrc: fullstackFirestoreInfographicImg,
    renderedFileName: 'WealthManagement_Tech_Stack_Architecture_Infographic.jpg',
    mermaidCode: `flowchart LR
    subgraph L1["1. React 19 Frontend"]
      UI["Terminal UI 40+ Rute\nVite 8 + Tailwind v4"]
      VIZ["ECharts & Mermaid SVG\nxlsxWriter 0-CVE + Drive Backup"]
      PROBE["useEngineStatus Hook\nDot Hijau/Merah"]
    end

    subgraph L2["2. Express 4 API Gateway"]
      SEC["CORS Allowlist + CSP + HSTS"]
      AUTH["Firebase Auth JWT Guard\nWorkspace Isolation"]
      ZOD["Zod Contract Validation"]
    end

    subgraph L3["3. Compute & Audit"]
      PY["Python 3.11 Backend Engine\nquant_cli, engine_v2 & physics"]
      AI["Gemini AI Server Proxy\n@google/genai + Architecture Gen"]
      UW["UWSAE Audit Coordinator\nCritical Risk Gate"]
    end

    subgraph L4["4. Firestore, Drizzle & Cloud Backup"]
      FS[("Cloud Firestore DB\nFirebase Persistence")]
      PG[("Drizzle ORM Store\nPostgreSQL + OHLCV BEI")]
      GD[("Google Drive Backup\ndrive.file Full Snapshot")]
    end

    UI --> SEC
    PROBE -->|/api/runtime/health| SEC
    SEC --> AUTH --> ZOD
    ZOD -->|execFile JSON| PY
    ZOD -->|Server Secret| AI
    ZOD -->|Trigger| UW
    AUTH <--> FS
    ZOD <--> PG
    PY <--> PG
    UI <--> GD`,
    narrativeTitle: 'Membaca Peta Jalan Sistem Secara Utuh: Dari Klik di Browser Hingga Subproses Python dan Cloud Storage',
    narrativeParagraphs: [
      'Diagram keempat ini adalah peta udara seluruh aplikasi Wealth Management. Jika tiga diagram sebelumnya membedah masing masing alur kerja spesifik, diagram subgraph ini menunjukkan bagaimana seluruh teknologi inti saling terhubung lintas lapisan jaringan dan memori.',
      'Di Lapisan 1 (Browser), aplikasi React 19 bekerja cepat dengan Vite 8 dan Tailwind CSS v4. Selain merender grafik ECharts, diagram Mermaid, dan workbook Excel native lewat xlsxWriter, komponen TerminalShell menempelkan hook useEngineStatus yang terus mengirim sinyal pemeriksaan ke endpoint kesehatan runtime untuk memastikan backend Python benar benar aktif. Pengguna juga dapat melakukan pencadangan penuh langsung ke Google Drive melalui panel Cloud Backup.',
      'Begitu permintaan meninggalkan browser, permintaan disambut oleh Lapisan 2 (Express 4 API Gateway) di port 3000. Di sinilah seluruh keamanan ditegakkan: CORS Allowlist memvalidasi asal domain, middleware Firebase Auth memverifikasi identitas token JWT, dan validator Zod memastikan tidak ada angka atau karakter aneh yang menerobos ke lapisan bawah.',
      'Di Lapisan 3, permintaan dialirkan sesuai spesialisasinya: kalkulasi matematis dan ekonofisika masuk ke Python 3.11 Backend Engine, riset naratif serta generator arsitektur diproses secara rahasia oleh Gemini AI Server Proxy, sedangkan inspeksi kualitas dijalankan oleh UWSAE. Terakhir, di Lapisan 4 (Data Layer), catatan pengguna terhubung dengan Cloud Firestore, tabel relasional Drizzle ORM beserta universe pasar BEI, serta arsip Google Drive pribadi.',
    ],
    architecturalTakeaway:
      'Tidak ada komponen yang memotong jalur: Frontend tidak pernah menyentuh secret key AI atau SQL secara langsung, Python tidak pernah terpapar ke internet terbuka, dan Data Layer terlindungi oleh validasi berlapis.',
    stages: [
      {
        step: 1,
        title: 'Antarmuka SPA & Status Probe',
        actor: 'React 19 + Vite 8',
        modulePath: 'TerminalShell.tsx · useEngineStatus.ts',
        gate: 'Polling konektivitas runtime dan kepatuhan aksesibilitas WCAG 2 AA',
        output: 'Tampilan terpadu 40 lebih rute dan sinyal siap pakai',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Gerbang Keamanan & Auth Firebase',
        actor: 'Express 4 + Firebase Admin',
        modulePath: 'server.ts · src/middleware/auth.ts',
        gate: 'CORS Allowlist, header CSP/HSTS, dan verifyIdToken JWT',
        output: 'Konteks pengguna terisolasi (req.dbUser.id)',
        accent: 'positive',
      },
      {
        step: 3,
        title: 'Komputasi Terisolasi (Python & AI)',
        actor: 'Python 3.11 + @google/genai',
        modulePath: 'pythonQuantRunner.ts · src/server/routes/architecture.ts',
        gate: 'Subprocess shell false, timeout terukur, dan zero client API key',
        output: 'Hasil kalkulasi kuantitatif dan sintesis arsitektur maupun riset',
        accent: 'warning',
      },
      {
        step: 4,
        title: 'Lapisan Data Firestore, Drizzle & Google Drive',
        actor: 'Firestore + Drizzle DB + Drive API',
        modulePath: 'firebase-applet-config.json · src/db/index.ts · GoogleDriveBackupPanel.tsx',
        gate: 'Isolasi dokumen/relasional, fallback snapshot otomatis, dan OAuth drive.file',
        output: 'Persistensi tangguh portofolio, transaksi, riset, dan backup cloud',
        accent: 'positive',
      },
    ],
  },
  {
    id: 'physics-surge-workflow',
    orderLabel: 'Diagram 05',
    title: 'Pipeline Physics Surge Engine & Kalibrasi Multi-Horison BEI',
    category: 'Quant & Ekonofisika',
    subtitle:
      'Alur ekonofisika pasar: ingesti OHLCV 4-tier, termodinamika energi pasar, Shannon Entropy, Hurst Exponent, dan kalibrasi 5D/10D/20D',
    badgeLabel: 'Mermaid Flowchart · Ekonofisika Pasar',
    readingMinutes: 5,
    relatedRoute: '/quant-lab/physics-surge',
    relatedRouteLabel: 'Buka Physics Surge Engine',
    renderedImageSrc: physicsWorkflowImg,
    renderedFileName: 'Python_Quant_Physics_Workflow.jpg',
    mermaidCode: `flowchart LR
    D1["Ingesti OHLCV 4-Tier BEI\nNormalisasi Volume & Aksi Korporasi"] --> K1["Kernel Termodinamika & Chaos\nEnergi Kinetik/Potensial, Shannon Entropy,\nHurst Exponent R/S & Proses Titik Hawkes"]
    K1 --> ST["Evaluasi 12 Strategi Fisika\nSkor Criticality MCI / MSPI\n& Filter Likuiditas Minimum"]
    ST --> CAL["Kalibrasi Multi-Horison OOS\nProbabilitas 5D, 10D & 20D\nBrier Reliability Curve"]
    CAL --> UI["Dashboard Physics Surge\nRanking Emiten Potensial, MAE/MFE\n& Kontrol Filter WCAG AA"]`,
    narrativeTitle: 'Meminjam Hukum Termodinamika dan Teori Chaos untuk Mendeteksi Fase Kritis Saham BEI',
    narrativeParagraphs: [
      'Berbeda dari indikator teknikal konvensional seperti Moving Average yang sering tertinggal (lagging), Physics Surge Engine melihat pasar modal sebagai sistem fisika kompleks yang mengalami akumulasi tekanan energi sebelum terjadi lonjakan pergerakan harga (phase transition). Workflow ini terintegrasi langsung dengan modul Quantitative Lab dan Physics Surge.',
      'Alur kerja dimulai dari ingesti data OHLCV BEI lintas empat tier likuiditas yang memastikan setiap bar harga bebas anomali volume negatif atau celah pemecahan saham. Data bersih tersebut kemudian masuk ke python/physics_surge_engine.py untuk dihitung energi kinetik serta potensial harganya, tingkat ketidakteraturan informasi melalui Shannon Entropy, kecenderungan tren persisten versus mean-reverting menggunakan Hurst Exponent, serta intensitas ledakan transaksi berantai lewat model proses titik Hawkes.',
      'Hasil perhitungan fisika ini dirangkum menjadi indeks kritikalitas (MCI/MSPI) dan diuji ke dalam 12 strategi fisika sebelum melewati proses kalibrasi multi-horison Out-of-Sample pada 5 hari, 10 hari, dan 20 hari perdagangan. Dengan kurva reliabilitas kalibrasi Brier ini, angka probabilitas lonjakan yang tampil di layar bukan sekadar skor kosmetik, melainkan peluang terkalibrasi yang siap dipantau melalui jurnal diagnostik MAE/MFE dan R-multiple.',
    ],
    architecturalTakeaway:
      'Menggabungkan metrik fisika non-linear (Entropy, Hurst, Hawkes) dengan kalibrasi probabilitas out-of-sample agar sinyal lonjakan harga memiliki dasar matematis yang terukur.',
    stages: [
      {
        step: 1,
        title: 'Ingesti OHLCV 4-Tier',
        actor: 'Market Universe Pipeline',
        modulePath: 'src/data/idxStocks.ts · python/physics_surge_engine.py',
        gate: 'Validasi bar harga, volume non-negatif, dan penyesuaian aksi korporasi',
        output: 'Seri waktu harga dan volume ternormalisasi',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Kernel Termodinamika & Chaos',
        actor: 'Physics Surge Module',
        modulePath: 'python/physics_surge_engine.py · physics_fastapi.py',
        gate: 'Perhitungan energi pasar, Shannon Entropy, Hurst R/S, dan Hawkes',
        output: 'Skor Criticality (MCI/MSPI) dan fase pasar',
        accent: 'warning',
      },
      {
        step: 3,
        title: 'Evaluasi 12 Strategi Fisika',
        actor: 'Signal Aggregator',
        modulePath: 'python/physics_surge_engine.py · dsl_evaluator.py',
        gate: 'Filter ambang batas likuiditas dan batas risiko drawdown',
        output: 'Sinyal komposit lintas strategi fisika',
        accent: 'positive',
      },
      {
        step: 4,
        title: 'Kalibrasi Multi-Horison 5D/10D/20D',
        actor: 'Calibration Engine',
        modulePath: 'PhysicsDiagnosticsAndJournalTab.tsx',
        gate: 'Validasi out-of-sample dan kurva reliabilitas Brier',
        output: 'Probabilitas terkalibrasi, MAE/MFE, dan ranking emiten',
        accent: 'blue',
      },
    ],
  },
  {
    id: 'research-phase3-decision-cycle',
    orderLabel: 'Diagram 06',
    title: 'Alur Research Workbench (20 Submodul) menuju Decision Hub Phase 3',
    category: 'Market Intelligence',
    subtitle:
      'Dari penyaringan screener dan three-statement DCF forecast di Research Workbench hingga Digital Twin, Knowledge Graph, dan Attribution Scorecard Phase 3',
    badgeLabel: 'Mermaid Flowchart · Research & Phase 3 Decision',
    readingMinutes: 6,
    relatedRoute: '/research-workbench',
    relatedRouteLabel: 'Buka Research Workbench',
    renderedImageSrc: endToEndWorkflowImg,
    renderedFileName: 'WealthManagement_Research_Phase3_Workflow.jpg',
    mermaidCode: `flowchart LR
    RW1["Research Workbench 20 Submodul\nScreener, Business Moat & Earnings Quality"] --> VAL["Valuasi Multi-Model\nThree-Statement Forecast, DCF, SOTP & Comps"]
    VAL --> DEB["Thesis Builder & Debate\nArgumen Bullish vs Bearish + Bukti Primer"]
    DEB --> DH["Phase 3 Decision Hub\nImmutability Snapshot & Risk Approval"]
    DH --> DT["Digital Twin & Knowledge Graph\nStress Test Portofolio & Kausalitas Sektoral"]
    DH --> ATTR["Attribution Scorecard & Learning Loop\nAudit Akurasi Tesis vs Realisasi Pasar"]`,
    narrativeTitle: 'Menghubungkan Riset Fundamental Mendalam Langsung ke Tata Kelola Keputusan Institusional',
    narrativeParagraphs: [
      'Sering kali catatan riset fundamental terpisah jauh dari keputusan beli atau jual di buku besar. Di Wealth Management, Institutional Research Workbench yang terdiri dari 20 submodul dihubungkan secara langsung ke ekosistem Phase 3 Decision Intelligence Hub sehingga setiap keputusan investasi memiliki jejak bukti yang utuh.',
      'Proses dimulai ketika analis memeriksa kualitas laba (earnings quality), parit bisnis (business moat), serta proyeksi laporan keuangan tiga pilar berupa laba rugi, neraca, dan arus kas. Setelah nilai wajar dihitung lewat model DCF, komparatif EV/EBITDA maupun Sum-of-the-Parts (SOTP), analis menyusun tesis lengkap dengan argumen pro dan kontra sebelum menerbitkan proposal keputusan.',
      'Proposal tersebut masuk ke Phase 3 Decision Hub untuk diuji melalui Digital Twin Simulator dan Knowledge Graph guna melihat dampak konsentrasi sektoral serta guncangan makro. Begitu keputusan disetujui, sistem membekukan snapshot alasan saat itu agar di masa depan Attribution Scorecard dan Learning Feedback Loop dapat menilai secara objektif apakah imbal hasil berasal dari ketepatan tesis atau sekadar keberuntungan pasar.',
    ],
    architecturalTakeaway:
      'Integrasi hulu ke hilir antara Research Workbench 20 submodul dan Phase 3 Decision Hub menghilangkan bias ingatan (hindsight bias) dengan membekukan snapshot asumsi sebelum modal dialokasikan.',
    stages: [
      {
        step: 1,
        title: 'Screening & Kualitas Fundamental',
        actor: 'Research Workbench UI',
        modulePath: 'src/pages/ResearchWorkbenchPage.tsx · BusinessMoatAndDiagnosticsPanel.tsx',
        gate: 'Verifikasi rasio solvabilitas, efisiensi modal, dan earnings quality',
        output: 'Profil fundamental dan skor daya tahan bisnis emiten',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Proyeksi 3-Statement & Valuasi DCF',
        actor: 'Valuation Engine',
        modulePath: 'src/modules/research-workbench/ValuationAndForecastViews.tsx',
        gate: 'Konsistensi WACC, terminal growth, dan skenario Bear/Base/Bull',
        output: 'Rentang nilai wajar intrinsik dan margin of safety',
        accent: 'positive',
      },
      {
        step: 3,
        title: 'Debat Tesis & Proposal Keputusan',
        actor: 'Thesis Debate Workspace',
        modulePath: 'src/modules/research-workbench/ThesisDebateEvidenceViews.tsx',
        gate: 'Penyertaan bukti primer dan pemicu invalidasi tesis',
        output: 'Dokumen tesis terstruktur siap diuji komite keputusan',
        accent: 'warning',
      },
      {
        step: 4,
        title: 'Digital Twin, Knowledge Graph & Attribution',
        actor: 'Phase 3 Orchestrator',
        modulePath: 'src/pages/DecisionIntelligencePage.tsx · src/server/routes/phase3.ts',
        gate: 'Snapshot keputusan immutable dan pemantauan Learning Feedback Loop',
        output: 'Simulasi dampak portofolio dan skor atribusi historis',
        accent: 'blue',
      },
    ],
  },
  {
    id: 'data-intelligence-backup-security',
    orderLabel: 'Diagram 07',
    title: 'Data Intelligence (17 Submodul), PIN Gate dan Backup Google Drive',
    category: 'Core Data & Portfolio',
    subtitle:
      'Alur kerja pusat kualitas data pasar BEI, Domain Event Bus, Model Risk Governance, proteksi PIN Gate lokal, serta backup penuh ke Google Drive pribadi',
    badgeLabel: 'Mermaid Flowchart · Data, Security & Cloud Backup',
    readingMinutes: 5,
    relatedRoute: '/settings',
    relatedRouteLabel: 'Buka Pengaturan & Backup',
    renderedImageSrc: frameworkDiagramImg,
    renderedFileName: 'WealthManagement_Data_Security_Backup_Workflow.jpg',
    mermaidCode: `flowchart LR
    ING["Data Intelligence 17 Submodul\nMarket Feed BEI, Corporate Action & Quality Check"] --> BUS["Domain Event Bus & Model Risk Registry\nDeteksi Drift Data & Anomali Harga"]
    BUS --> SEC{"Lapisan Keamanan Akses\nFirebase Auth JWT + Local PIN Gate"}
    SEC -->|Terverifikasi| WORK["Workspace Investor Aktif\nPortofolio, Watchlist, Journal & Research Notes"]
    WORK --> EXP["Full Snapshot Packager\nwealthrio-full-backup-v2 JSON"]
    EXP --> GD["Google Drive Backup API\nOAuth Scope drive.file Pribadi"]
    GD -->|Restore Kapan Saja| WORK`,
    narrativeTitle: 'Menjaga Kebersihan Data Sekaligus Menjamin Kendali Penuh atas Cadangan Aset Digital Anda',
    narrativeParagraphs: [
      'Data pasar yang kotor atau cadangan aplikasi yang hilang bisa merusak evaluasi investasi berbulan bulan. Oleh karena itu Wealth Management dilengkapi Data Intelligence Center berisi 17 submodul yang memantau kelengkapan harga OHLCV, pencatatan aksi korporasi seperti dividen dan stock split, serta kesehatan aliran Domain Event Bus di belakang layar.',
      'Di sisi privasi, seluruh ruang kerja dapat diamankan memakai Firebase Authentication ditambah PIN Gate lokal sebagai kunci pelindung cepat sebelum orang lain melihat nominal portofolio di layar Anda. Semua preferensi, buku besar transaksi, catatan jurnal, watchlist, serta konfigurasi riset dikemas rapi oleh Full Snapshot Packager.',
      'Dengan integrasi Google Drive Backup resmi memakai ruang lingkup izin terbatas drive.file, Anda cukup satu klik untuk menyimpan cadangan penuh ke Google Drive pribadi maupun memulihkannya kembali di perangkat lain tanpa khawatir pihak ketiga membaca file lain di akun Anda.',
    ],
    architecturalTakeaway:
      'Kombinasi audit mutu data 17 submodul, PIN Gate, Firebase Auth, dan backup Google Drive berscope sempit memberi keandalan operasional setara terminal profesional sekaligus kedaulatan penuh atas data pribadi.',
    stages: [
      {
        step: 1,
        title: 'Ingesti & Audit Mutu 17 Submodul',
        actor: 'Data Intelligence Center',
        modulePath: 'src/pages/DataIntelligenceCenterPage.tsx · dataIntelligence.ts',
        gate: 'Pengecekan gap bar harian, outlier harga, dan kalender corporate action',
        output: 'Data feed bersih siap konsumsi modul kuantitatif dan riset',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Event Bus & Model Risk Monitoring',
        actor: 'Platform Telemetry Core',
        modulePath: 'src/server/services/domainEventBus.ts · ModelRiskAndEventBusPanel.tsx',
        gate: 'Validasi kontrak event dan status model analytics',
        output: 'Log peristiwa terstruktur dan alarm drift data',
        accent: 'warning',
      },
      {
        step: 3,
        title: 'Verifikasi Firebase Auth & PIN Gate',
        actor: 'Security Context Layer',
        modulePath: 'src/components/security/PinGate.tsx · SecurityContext.tsx',
        gate: 'Verifikasi PIN lokal serta token sesi pengguna',
        output: 'Akses workspace terproteksi dari pihak tidak berwenang',
        accent: 'positive',
      },
      {
        step: 4,
        title: 'Snapshot Full Backup ke Google Drive',
        actor: 'Google Drive Backup Engine',
        modulePath: 'src/components/settings/GoogleDriveBackupPanel.tsx',
        gate: 'OAuth 2.0 scope drive.file dan validasi integritas checksum JSON',
        output: 'Arsip cadangan cloud pribadi siap restore kapan saja',
        accent: 'positive',
      },
    ],
  },
  {
    id: 'uwsae-audit-pipeline',
    orderLabel: 'Diagram 08',
    title: 'Pipeline Audit Otomatis UWSAE & Critical Risk Gate',
    category: 'Platform & Audit',
    subtitle:
      'Alur verifikasi mutu otomatis: discovery arsitektur, pemindaian OWASP dan CVE, uji Playwright axe-core, serta Critical Risk Gate',
    badgeLabel: 'Mermaid Flowchart · Quality Assurance',
    readingMinutes: 5,
    relatedRoute: '/system-audit',
    relatedRouteLabel: 'Buka Modul UWSAE Audit',
    renderedImageSrc: uwsaeWorkflowImg,
    renderedFileName: 'UWSAE_Audit_Pipeline_Workflow.jpg',
    mermaidCode: `flowchart LR
    A["Discovery & AST Graph\nrepoIntelligence.ts\nCek Broken Imports & Rute API/UI"] --> B["Static OWASP & CVE Audit\nsecurityAuditEngine.ts + Supply Chain\nZero XSS / Zero Eval / 0 CVE"]
    B --> C["Runtime & Headless Browser\nLoad Probe + Playwright Chromium\naxe-core WCAG 2.1 AA + 6 Viewport"]
    C --> D{"Critical Risk Gate\nAda Temuan CRITICAL / FAIL\natau Dimensi Di Bawah 50?"}
    D -->|Ya: Blokir| E["Status: NOT READY\nTemuan + Likelihood x Impact\nRencana Quick/Standard/Structural"]
    D -->|Lolos Bersih| F["Status: PRODUCTION-READY\nSkor Tertimbang + Ekspor 18 Seksi"]`,
    narrativeTitle: 'Bagaimana Aplikasi Mengaudit Dirinya Sendiri Secara Jujur Tanpa Skor Kosmetik?',
    narrativeParagraphs: [
      'Keandalan kode finansial tidak boleh bergantung pada ingatan manual pengembang. Itulah alasan Wealth Management memiliki Universal Web System Audit Engine (UWSAE) yang terpisah di sidebar, sementara blueprint alur kerjanya didokumentasikan lengkap di sini.',
      'Proses audit dimulai dengan Discovery dan Dependency Graph di repoIntelligence.ts yang memetakan seluruh file TypeScript dan Python, rute React, endpoint Express, dan tabel Drizzle untuk memastikan tidak ada impor rusak (broken imports). Selanjutnya securityAuditEngine.ts melakukan pemindaian pola OWASP Top 10 seperti larangan eval dinamis, raw HTML XSS sink, dan command injection sekaligus memeriksa CVE pada lockfile dependensi.',
      'Pada tahap pengujian langsung, UWSAE menyalakan probe HTTP beban dan meluncurkan browser headless Chromium lewat Playwright bersama injeksi axe-core untuk menguji kontras warna serta aksesibilitas elemen nyata. Semua hasil masuk ke Critical Risk Gate di scoringAndIntelligence.ts: apabila satu saja temuan CRITICAL aktif atau ada dimensi logika yang gagal, gerbang otomatis memblokir label Production-Ready dan menyusun narasi perbaikan 5 bagian hingga siap diekspor sebagai laporan 18 seksi.',
    ],
    architecturalTakeaway:
      'UWSAE menerapkan prinsip Zero Fabricated Results: dimensi yang belum dijalankan diberi label NOT_TESTED, dan Critical Risk Gate memastikan status Production-Ready hanya diberikan setelah bukti uji nyata lolos bersih.',
    stages: [
      {
        step: 1,
        title: 'Discovery & Graf Dependensi',
        actor: 'Repo Intelligence',
        modulePath: 'src/server/audit/repoIntelligence.ts',
        gate: 'Deteksi broken imports, circular dependencies, dan stack inventory',
        output: 'Peta rute UI/API, tabel DB, dan modul Python',
        accent: 'blue',
      },
      {
        step: 2,
        title: 'Static OWASP & CVE Scan',
        actor: 'Security Engine',
        modulePath: 'src/server/audit/securityAuditEngine.ts',
        gate: 'Blokade eval dinamis, XSS sink, shell injection, dan cek CVE lockfile',
        output: 'Daftar temuan CVSS dan skor keamanan objektif',
        accent: 'warning',
      },
      {
        step: 3,
        title: 'Runtime Load & Browser WCAG',
        actor: 'Playwright + Performance Probe',
        modulePath: 'accessibilityAndCompatEngine.ts · performanceEngine.ts',
        gate: 'Probe latensi API, axe-core WCAG 2.1 AA, dan matriks viewport',
        output: 'Skor aksesibilitas, error konsol, dan latensi nyata',
        accent: 'blue',
      },
      {
        step: 4,
        title: 'Critical Risk Gate & Laporan 18 Seksi',
        actor: 'Scoring & Intelligence',
        modulePath: 'scoringAndIntelligence.ts · AuditObservatoryAndReports.tsx',
        gate: 'Blokir Production-Ready jika ada temuan Critical atau Fail aktif',
        output: 'Skor tertimbang serta ekspor JSON, CSV, HTML, dan PDF',
        accent: 'positive',
      },
    ],
  },
];

export const ALL_VISUAL_INFOGRAPHICS: VisualBlueprintSpec[] = [
  {
    id: 'bp-techstack-infographic',
    category: 'Infografis Stack',
    title: 'Infografis Arsitektur Teknologi Full-Stack (React, Express, Python, Firestore & Drizzle)',
    subtitle:
      'Visualisasi lengkap integrasi antarmuka React 19, gateway keamanan Express 4, mesin komputasi Python 3.11, dan lapisan data Firestore beserta Drizzle',
    scope: 'Menjelaskan batas keamanan, protokol komunikasi REST/IPC, dan sinkronisasi data lintas 4 lapisan.',
    fileName: 'WealthManagement_Tech_Stack_Architecture_Infographic.jpg',
    imageSrc: fullstackFirestoreInfographicImg,
    highlights: [
      'React 19, Vite 8, ECharts, dan probe koneksi runtime useEngineStatus',
      'Express 4 API Gateway (Port 3000), CORS Allowlist, dan Firebase Auth JWT',
      'Python 3.11 Quant & Physics Backend Engine serta Gemini AI Server Proxy',
      'Cloud Firestore Document Store, Drizzle ORM, dan Google Drive Backup',
    ],
  },
  {
    id: 'bp-mermaid-portfolio',
    category: 'Mermaid Workflow',
    title: 'Alur Kerja Portfolio Data Pipeline (Ledger, Rekonsiliasi & OOXML)',
    subtitle:
      'Siklus pemrosesan transaksi beli/jual/dividen/split menuju AVG_COST/FIFO, mark-to-market BEI, XIRR/TWR/HHI, dan ekspor bebas CVE',
    scope: 'Menjamin integritas akuntansi portofolio tanpa distorsi saldo atau kerentanan SheetJS.',
    fileName: 'Mermaid_Portfolio_Data_Pipeline.jpg',
    imageSrc: mermaidPortfolioPipelineImg,
    highlights: [
      'Gerbang otorisasi Firebase Auth dan validasi kontrak skema Zod',
      'Mesin deterministik reconcilePortfolioLedger (AVG_COST vs FIFO)',
      'Mark-to-market live BEI untuk kalkulasi XIRR, TWR, Brinson-Fachler, dan HHI',
      'Ekspor laporan native OOXML (.xlsx) bebas CVE beserta Smart Alerts IPS',
    ],
  },
  {
    id: 'bp-mermaid-quant',
    category: 'Mermaid Workflow',
    title: 'Alur Kerja Quant Backtesting Engine (AST Sandbox & Walk-Forward)',
    subtitle:
      'Kompilasi Strategy Builder DSL menuju Python Subprocess, Whitelist AST Evaluator, Next-Bar IDX, Walk-Forward, dan Monte Carlo',
    scope: 'Mencegah look-ahead bias, eksekusi eval berbahaya, dan overfitting strategi saham Indonesia.',
    fileName: 'Mermaid_Quant_Backtesting_Workflow.jpg',
    imageSrc: mermaidQuantBacktestImg,
    highlights: [
      'Kompilasi visual rule tree menjadi JSON DSL tanpa evaluasi kode dinamis',
      'Eksekusi Next-Bar IDX realistis (kelipatan 100 lembar/lot, fee, dan pajak)',
      'Cabang validasi ketahanan: Rolling Walk-Forward OOS dan 10.000 Monte Carlo',
      'Pelaporan lengkap Sharpe, Sortino, MAE/MFE, dan VaR/CVaR di ECharts',
    ],
  },
  {
    id: 'bp-mermaid-smartmoney',
    category: 'Mermaid Workflow',
    title: 'Siklus Kecerdasan Smart Money Lab (5-Stage Intelligence Loop)',
    subtitle:
      'Ingesti multi-sumber (OHLCV, KSEI CSV, L2, RSS) menuju analitik RVOL/CLV/Event Study, Signal Fusion dan Risk Gates, serta riset 5-Level',
    scope: 'Siklus umpan balik berkesinambungan dengan pemisahan jujur antara data riil dan proxy.',
    fileName: 'Mermaid_Smart_Money_Intelligence_Cycle.jpg',
    imageSrc: mermaidSmartMoneyCycleImg,
    highlights: [
      'Audit kelengkapan OHLCV dan sanitasi prompt injection pada feed berita RSS',
      'Kalkulasi kuantitatif Python: RVOL, CLV Proxy, AR/CAR, dan Amihud Liquidity',
      'Signal Fusion Level 1 sampai 5 beserta Hard Risk Gates penilai konflik sinyal',
      'Sintesis Gemini AI atau Deterministik Opsi Strategis A sampai E serta Alert Loop',
    ],
  },
  {
    id: 'bp-framework-legacy',
    category: 'Framework & Audit',
    title: 'Blueprint Framework Modular 4-Lapisan Sistem',
    subtitle:
      'Peta struktural komponen internal mulai dari TerminalShell, middleware auth, mesin analitik ganda hingga verifikasi Chromium',
    scope: 'Referensi pemetaan berkas sumber asli TypeScript dan Python di dalam repositori.',
    fileName: 'WealthManagement_Framework_Architecture.jpg',
    imageSrc: frameworkDiagramImg,
    highlights: [
      'Pemisahan jelas antara Presentation, Gateway, Compute, dan Data Store',
      'Zero-dependency xlsxWriter dan override lockfile menjaga 0 CVE',
      'Proksi server-side Gemini AI menjaga rahasia GEMINI_API_KEY',
      'Pengujian headless Chromium dan axe-core terintegrasi dalam pipeline',
    ],
  },
  {
    id: 'bp-e2e-runtime',
    category: 'Framework & Audit',
    title: 'Alur Kerja End-to-End Runtime & Eksekusi Permintaan Terminal',
    subtitle:
      'Pelacakan perjalanan HTTP request dari aksi pengguna dan polling useEngineStatus hingga rendering grafik dan unduhan laporan',
    scope: 'Menjelaskan orkestrasi sinkronisasi harian antarmuka dan backend Python.',
    fileName: 'WealthManagement_End_To_End_Workflow.jpg',
    imageSrc: endToEndWorkflowImg,
    highlights: [
      'Heartbeat real-time useEngineStatus ke /api/runtime/health',
      'Sanitasi payload dan otorisasi workspace sebelum subproses CLI',
      'Isolasi worker komputasi agar UI browser tetap responsif',
      'Output ke ECharts, Lightweight Charts, PDF, dan Excel',
    ],
  },
  {
    id: 'bp-physics-workflow',
    category: 'Framework & Audit',
    title: 'Alur Kerja Physics Surge Engine & Kalibrasi Multi-Horison',
    subtitle:
      'Pemodelan termodinamika energi potensial, entropi Shannon, Hurst, dan Hawkes hingga kalibrasi probabilitas 5D/10D/20D',
    scope: 'Dokumentasi alur kerja laboratorium ekonofisika BEI.',
    fileName: 'Python_Quant_Physics_Workflow.jpg',
    imageSrc: physicsWorkflowImg,
    highlights: [
      'Normalisasi seri harga OHLCV 4-tier lintas sektor IDX-IC',
      'Skoring criticality MCI/MSPI dan evaluasi 12 strategi fisika',
      'Kalibrasi probabilitas out-of-sample multi-horison',
      'Diagnostik tabel R-multiple dan MAE/MFE memenuhi WCAG AA',
    ],
  },
  {
    id: 'bp-uwsae-workflow',
    category: 'Framework & Audit',
    title: 'Alur Kerja Pipeline Audit Otomatis UWSAE (10 Modul)',
    subtitle:
      'Discovery AST menuju Static OWASP, CVE, HTTP Load, Playwright WCAG, Critical Risk Gate, hingga Laporan 18 Seksi',
    scope: 'Siklus verifikasi independen berbasis bukti tanpa skor simulasi palsu.',
    fileName: 'UWSAE_Audit_Pipeline_Workflow.jpg',
    imageSrc: uwsaeWorkflowImg,
    highlights: [
      'Pemindaian graf dependensi dan verifikasi 0 broken imports',
      'Audit OWASP static rules dan lockfile CVE',
      'Uji nyata Playwright Chromium dan axe-core di desktop serta mobile',
      'Critical Risk Gate penentu kelayakan status Production-Ready',
    ],
  },
];
