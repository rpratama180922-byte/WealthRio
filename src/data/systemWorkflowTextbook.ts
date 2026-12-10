export interface TextbookSection {
  id: string;
  heading: string;
  paragraphs: string[];
  calloutTitle?: string;
  calloutBody?: string;
  technicalStack?: string[];
  workflowSteps?: Array<{
    step: string;
    detail: string;
  }>;
}

export interface TextbookChapter {
  id: string;
  chapterNumber: number;
  title: string;
  subtitle: string;
  readingMinutes: number;
  relatedRoute: string;
  relatedRouteLabel: string;
  keyTerms: string[];
  leadQuote: string;
  sections: TextbookSection[];
  keyTakeaway: string;
}

export const SYSTEM_WORKFLOW_TEXTBOOK: TextbookChapter[] = [
  {
    id: 'bab-1-arsitektur-empat-lapisan',
    chapterNumber: 1,
    title: 'Bab 1 Arsitektur Empat Lapisan dan Keamanan Dasar Wealth Management',
    subtitle: 'Memahami bagaimana browser, Express API Gateway, mesin komputasi Python, lapisan persistensi data, dan sistem kunci PIN bekerja bersama secara terukur.',
    readingMinutes: 9,
    relatedRoute: '/architecture-workflows',
    relatedRouteLabel: 'Buka Arsitektur dan Workflow',
    keyTerms: [
      'Single Page Application',
      'API Gateway',
      'CORS Allowlist',
      'Rate Limiting',
      'Server-Side Proxy',
      'Multi-Workspace Isolation',
      'PIN Security Hash',
    ],
    leadQuote:
      'Platform investasi yang layak dipercaya tidak pernah dimulai dari grafik yang sekadar indah di layar, melainkan dari batas keamanan yang jelas antara antarmuka pengguna, gerbang server, dan mesin hitung matematis.',
    sections: [
      {
        id: 'bab-1-filosofi-empat-lapisan',
        heading: '1.1 Mengapa Wealth Management Dibangun dalam Empat Lapisan Terpisah',
        paragraphs: [
          'Bayangkan Anda masuk ke ruang kendali pusat sebuah perusahaan pengelola dana profesional. Di barisan layar depan, Anda melihat pergerakan harga saham Bursa Efek Indonesia, ringkasan portofolio, serta tombol simulasi strategi yang merespons setiap klik dalam sekejap. Namun di balik kemudahan tersebut, aplikasi Wealth Management membagi seluruh tanggung jawab sistem menjadi empat lapisan yang bekerja secara disiplin dan saling melindungi.',
          'Lapisan pertama adalah Presentation Layer yang berjalan di browser Anda sebagai Single Page Application menggunakan React 19, Vite, dan Tailwind CSS. Tugas utama lapisan ini bukanlah memikul perhitungan matriks kovarians yang berat atau menyimpan kata sandi rahasia, melainkan menampilkan angka keuangan secara cepat, jernih, dan mudah dibaca dari layar ponsel hingga monitor meja lebar.',
          'Lapisan kedua adalah API Gateway dan Security Middleware berbasis Express yang melayani seluruh lalu lintas data pada jalur backend. Setiap permintaan dari browser yang ingin mencatat transaksi, menarik laporan keuangan, atau menjalankan optimasi tidak pernah diizinkan menyentuh database secara langsung. Permintaan itu harus melewati pemeriksaan asal domain lewat CORS Allowlist, pembatasan kecepatan permintaan lewat Rate Limiting, isolasi profil pengguna lewat middleware otentikasi workspace, serta validasi ketat memakai skema Zod.',
          'Lapisan ketiga adalah Computation Orchestration dan AI Gateway tempat otak analitik bekerja. Di sini terdapat mesin kuantitatif Python untuk simulasi backtesting dan model ekonofisika, proksi kecerdasan buatan di sisi server agar kunci API tetap tersembunyi, serta koordinator audit otomatis UWSAE yang memeriksa kesehatan aplikasi secara menyeluruh. Lapisan keempat adalah Persistence Layer yang menyimpan riwayat transaksi dan riset secara aman melalui Drizzle ORM menuju PostgreSQL maupun penyimpanan lokal cadangan agar pekerjaan Anda tidak pernah hilang.',
        ],
        calloutTitle: 'Manfaat Nyata Pemisahan Tanggung Jawab',
        calloutBody:
          'Dengan memisahkan tampilan antarmuka dari mesin hitung Python dan kredensial server, layar browser Anda tidak pernah membeku saat simulasi ribuan hari perdagangan berlangsung, sementara kunci rahasia seperti GEMINI_API_KEY tetap aman terkurung di lingkungan server.',
        technicalStack: [
          'src/App.tsx',
          'src/components/layout/TerminalShell.tsx',
          'server.ts',
          'src/middleware/auth.ts',
        ],
      },
      {
        id: 'bab-1-perjalanan-permintaan-dan-retry',
        heading: '1.2 Perjalanan Satu Permintaan dari Klik Browser hingga Jawaban Server',
        paragraphs: [
          'Mari kita ikuti perjalanan nyata ketika Anda membuka salah satu halaman di aplikasi Wealth Management. Begitu aplikasi terbuka, komponen kerangka utama TerminalShell langsung menyiapkan menu navigasi terstruktur, fitur pencarian cepat emiten, tombol pintas Command Palette, serta pemantau kesehatan mesin di bagian bawah layar. Pada saat bersamaan, konteks utama aplikasi menyiapkan utilitas pengiriman jaringan apiClient agar setiap pengambilan data berjalan tangguh.',
          'Dalam jaringan internet maupun lingkungan cloud modern, server terkadang membutuhkan waktu sepersekian detik untuk bangun atau sesekali mengembalikan respons sementara. Utilitas jaringan di sisi klien dirancang cukup cerdas untuk membedakan antara gangguan jaringan sesaat dengan kesalahan input pengguna. Jika ada gangguan sementara pada pengambilan data baca, klien otomatis mencoba mengulang permintaan secara tenang di balik layar sehingga Anda tidak langsung terganggu pesan galat yang membingungkan.',
          'Di sisi server, gerbang Express memasang berbagai pelindung standar industri pada setiap tanggapan API seperti pencegahan penebakan tipe konten, kebijakan rujukan ketat, serta penolakan format JSON yang rusak dengan kode status terstruktur. Semua tanggapan API juga ditandai agar tidak disimpan secara sembarangan oleh cache browser, menjamin angka portofolio yang Anda lihat selalu mencerminkan kondisi terkini.',
        ],
        workflowSteps: [
          {
            step: 'Tahap 1 Interaksi Pengguna',
            detail: 'Pengguna memilih saham, mengubah parameter valuasi, atau menekan tombol simpan transaksi di antarmuka React.',
          },
          {
            step: 'Tahap 2 Pengiriman Aman Klien',
            detail: 'Klien apiClient menyertakan identitas profil workspace aktif serta menerapkan batas waktu tunggu yang terukur.',
          },
          {
            step: 'Tahap 3 Pemeriksaan Gerbang Server',
            detail: 'Middleware Express memverifikasi izin asal permintaan, batas frekuensi akses, serta kebenaran struktur payload masukan.',
          },
          {
            step: 'Tahap 4 Eksekusi dan Pengembalian Data',
            detail: 'Layanan backend mengambil data dari database Drizzle atau menjalankan modul Python lalu mengirimkan hasil JSON yang siap ditampilkan.',
          },
        ],
      },
      {
        id: 'bab-1-keamanan-pin-multi-workspace-dan-health',
        heading: '1.3 Keamanan PIN Lokal, Isolasi Multi-Workspace dan Indikator Engine Status',
        paragraphs: [
          'Data keuangan adalah hal yang sangat pribadi. Karena itu sejak pertama kali Wealth Management dijalankan, modul keamanan PinGate mengajak Anda membuat kode PIN antara empat hingga enam digit angka bersama opsi kunci otomatis ketika layar dibiarkan diam. PIN tersebut tidak pernah disimpan dalam bentuk teks polos yang mudah dibaca, melainkan diubah menjadi sidik hash terenkripsi di sisi server sehingga catatan portofolio, transaksi, dan tesis riset Anda terlindungi setiap kali aplikasi dibuka.',
          'Selain perlindungan PIN, aplikasi juga mendukung pemisahan ruang kerja pengguna melalui Multi-Workspace Isolation. Anda dapat membuat profil berbeda untuk portofolio pribadi, portofolio keluarga, atau akun eksperimen strategi tanpa saling mencampuradukkan saldo kas, daftar pantauan, tata letak dasbor, dan catatan belajar. Setiap kali Anda beralih profil di pojok kanan atas, seluruh data layar diperbarui mengikuti pemilik workspace tersebut.',
          'Terakhir, perhatikan indikator titik status kecil di bilah atas maupun bilah kaki Engine Status Indicator. Aplikasi ini memegang prinsip kejujuran operasional melalui modul useEngineStatus yang secara berkala mengetuk endpoint kesehatan runtime untuk memastikan apakah binary Python, modul matematis seperti numpy dan pandas, konektivitas database, serta mesin AI benar-benar siap digunakan. Titik hijau berarti seluruh mesin siap melayani, kuning menandakan ada bagian opsional yang perlu diperiksa, dan merah segera memberi tahu jika jembatan komputasi terputus.',
        ],
        technicalStack: [
          'src/components/security/PinGate.tsx',
          'src/context/SecurityContext.tsx',
          'src/hooks/useEngineStatus.ts',
          'src/server/routes/security.ts',
          'src/server/routes/health.ts',
        ],
      },
    ],
    keyTakeaway:
      'Fondasi Wealth Management memisahkan tampilan React, gerbang keamanan Express, orkestrasi komputasi Python dan AI, serta penyimpanan data terisolasi yang dilindungi PIN lokal dan dipantau kejujurannya setiap saat.',
  },
  {
    id: 'bab-2-data-intelligence-center-dan-backup',
    chapterNumber: 2,
    title: 'Bab 2 Institutional Data Intelligence Center dan Pipeline Data Pasar BEI',
    subtitle: 'Menelusuri tujuh belas submodul tata kelola data institusional mulai dari pendaftaran sumber, rekonsiliasi harga, Point-in-Time hingga backup cloud Google Drive.',
    readingMinutes: 11,
    relatedRoute: '/data-intelligence/overview',
    relatedRouteLabel: 'Buka Data Intelligence Center',
    keyTerms: [
      'Data Intelligence Center',
      'OHLCV Validation',
      'Corporate Action Adjustment',
      'Point-in-Time Data',
      'Data Lineage',
      'Cross-Source Reconciliation',
      'Google Drive Cloud Backup',
    ],
    leadQuote:
      'Model kuantitatif paling canggih sekalipun akan melahirkan kesimpulan yang menyesatkan bila bahan bakunya masih menyimpan celah tanggal, harga tidak disesuaikan pemecahan saham, atau sumber data yang tidak bisa dilacak asal-usulnya.',
    sections: [
      {
        id: 'bab-2-arsitektur-17-submodul-data',
        heading: '2.1 Peran Tujuh Belas Submodul Institutional Data Intelligence Center',
        paragraphs: [
          'Untuk menjaga agar seluruh modul analitik di Wealth Management berbicara dengan satu kebenaran data yang sama, aplikasi menyediakan Institutional Data Intelligence Center yang terdiri dari tujuh belas submodul khusus. Submodul pertama Data Operations Overview memberi gambaran ringkas tentang status seluruh dataset utama, jumlah rekaman yang terverifikasi, serta daftar modul pengguna yang bergantung pada data tersebut.',
          'Submodul kedua Data Source Registry dan submodul ketiga Market Data Provider Management bertugas mendaftarkan dan memantau kesehatan penyedia data eksternal seperti umpan harga Bursa Efek Indonesia dan kurs nilai tukar. Setiap kali terjadi keterlambatan atau kegagalan pengambilan data, status penyedia langsung berubah agar tim riset mengetahui secara pasti kualitas aliran masuknya.',
          'Selanjutnya, tiga submodul gudang utama bekerja berdampingan. Financial Statement Repository menyimpan laporan laba rugi, neraca, dan arus kas emiten dalam berbagai mata uang pelaporan beserta konversi kursnya. Historical OHLCV Repository menampung riwayat harga pembukaan, tertinggi, terendah, penutupan, dan volume harian secara terstruktur, sementara Intraday Data Repository menyediakan tempat penyimpanan bar harga jangka pendek ketika tersedia.',
        ],
        technicalStack: [
          'src/pages/DataIntelligenceCenterPage.tsx',
          'src/modules/data-intelligence/components/DataOperationsOverview.tsx',
          'src/modules/data-intelligence/components/SourcesAndRepositoriesViews.tsx',
          'src/server/routes/dataIntelligence.ts',
        ],
      },
      {
        id: 'bab-2-normalisasi-kualitas-dan-point-in-time',
        heading: '2.2 Penyesuaian Aksi Korporasi, Gerbang Kualitas dan Manajemen Point-in-Time',
        paragraphs: [
          'Bayangkan sebuah saham tiba-tiba melakukan stock split dengan rasio satu banding lima sehingga harganya terlihat jatuh delapan puluh persen dalam semalam. Tanpa penyesuaian historis, seluruh indikator teknikal dan simulasi backtesting akan menyangka perusahaan tersebut bangkrut. Di sinilah Corporate Action Adjustment Engine bekerja menyesuaikan harga dan volume masa lalu secara konsisten, sementara Data Normalization Engine menyelaraskan satuan mata uang, ukuran lot seratus lembar, dan format tanggal bursa.',
          'Setelah dinormalisasi, data belum langsung dilepas begitu saja. Data Quality and Validation memeriksa hukum dasar pasar seperti memastikan harga tertinggi tidak lebih rendah dari harga penutupan dan volume tidak bernilai negatif, lalu mengkarantina bar yang mencurigakan agar tidak meracuni grafik. Data Reconciliation Center kemudian membandingkan nilai antar sumber penyedia untuk mendeteksi selisih di atas batas toleransi.',
          'Salah satu permata terpenting bagi peneliti kuantitatif berada pada submodul Point-in-Time Data Management bersama Data Lineage and Provenance, Data Freshness Monitoring, dan Data Revision History. Konsep Point-in-Time memastikan sistem mencatat bukan hanya angka laporan keuangan untuk periode tertentu, melainkan juga tanggal kapan angka itu benar-benar dipublikasikan kepada publik. Dengan catatan silsilah data dan sejarah revisi ini, Anda dapat menghindari jebakan mengintip masa depan saat menguji strategi jangka panjang.',
        ],
        calloutTitle: 'Mengapa Point-in-Time Penting bagi Peneliti',
        calloutBody:
          'Laporan keuangan tahun buku Desember biasanya baru terbit resmi pada bulan Maret atau April tahun berikutnya. Menyimpan tanggal publikasi asli mencegah model investasi Anda seolah sudah tahu laba tahunan sebelum diumumkan ke pasar.',
      },
      {
        id: 'bab-2-impor-ekspor-backup-google-drive-dan-operasi-data',
        heading: '2.3 Tata Kelola Akses, Operasi Data dan Backup Cloud Google Drive Menyeluruh',
        paragraphs: [
          'Melengkapi barisan tujuh belas submodul tadi, Data Import and Export memudahkan pertukaran data terstruktur, Data Backup and Recovery menjaga ketahanan pemulihan bencana, dan Data Access Governance mencatat hak akses serta jejak audit keamanan di tingkat institusional. Seluruh submodul tersebut juga terhubung erat dengan halaman Operasi Data yang menyajikan metrik kelengkapan universe saham, tabel database lokal cadangan, serta kamus metodologi sistem.',
          'Lebih jauh lagi bagi pengguna sehari-hari, Wealth Management melengkapi fitur penyelamatan data pribadi melalui modul Simpan Data dan Backup Cloud Google Drive yang dapat diakses langsung dari halaman Pengaturan maupun tombol Backup cepat di bilah atas layar. Dengan satu klik tombol Simpan Data Sekarang, sistem membungkus seluruh data sisi server termasuk portofolio, transaksi, mutasi kas, target alokasi, daftar pantauan, tesis riset, strategi kuantitatif, serta seluruh preferensi tampilan di browser ke dalam satu arsip JSON lengkap disertai pemeriksaan sidik SHA-256.',
          'Jika Anda masuk menggunakan akun Google melalui otorisasi Google Drive resmi, file cadangan tersebut langsung diunggah ke folder khusus di Google Drive pribadi Anda. Kapan pun Anda berpindah perangkat atau ingin mengembalikan kondisi aplikasi ke titik waktu tertentu, Anda cukup memilih file cadangan dari daftar Drive atau mengunggah file JSON lokal, lalu menyetujui dialog pemulihan yang jelas untuk mengembalikan seluruh ekosistem kerja Anda secara utuh.',
        ],
        technicalStack: [
          'src/modules/data-intelligence/components/GovernanceQualityAndDrViews.tsx',
          'src/components/settings/GoogleDriveBackupPanel.tsx',
          'src/components/settings/SaveBackupModal.tsx',
          'src/lib/googleDriveBackup.ts',
        ],
      },
    ],
    keyTakeaway:
      'Tujuh belas submodul Data Intelligence Center memastikan setiap angka di aplikasi telah dinormalisasi, lolos validasi kualitas, terlacak silsilahnya secara Point-in-Time, dan dilindungi oleh sistem backup lokal maupun Google Drive Cloud.',
  },
  {
    id: 'bab-3-dasbor-pasar-bei-watchlist-dan-simulasi',
    chapterNumber: 3,
    title: 'Bab 3 Dasbor Eksekutif, Pasar BEI, Watchlist Real-Time dan Simulasi Multi-Industri',
    subtitle: 'Mengubah ribuan data harga harian, sinyal makro global, arus sektor IDX-IC, dan pengingat portofolio menjadi keputusan investasi yang tenang dan terarah.',
    readingMinutes: 8,
    relatedRoute: '/markets',
    relatedRouteLabel: 'Buka Pasar BEI',
    keyTerms: [
      'Market Breadth',
      'McClellan Oscillator',
      'IDX-IC Sector Rotation',
      'Global Macro Pulse',
      'WebSocket Smart Alerts',
      'Multi-Industry Simulation',
    ],
    leadQuote:
      'Pergerakan indeks utama sering kali menipu pandangan mata, karena kenaikan segelintir saham berkapitalisasi raksasa dapat menyembunyikan pelemahan yang terjadi di sebagian besar pasar.',
    sections: [
      {
        id: 'bab-3-dasbor-dan-denyut-makro',
        heading: '3.1 Dasbor Eksekutif, Denyut Makro Global dan Ringkasan Berita AI',
        paragraphs: [
          'Halaman Dasbor berfungsi sebagai pusat kendali harian bagi investor. Dalam satu pandangan layar yang terinspirasi oleh kejelasan tata letak SAP Fiori Horizon, Anda langsung melihat nilai total kekayaan portofolio, imbal hasil harian, porsi kas yang menganggur, hingga perbandingan kinerja terhadap tolok ukur IHSG. Di bawahnya terdapat Institutional Macro Strip dan Global Macro Pulse yang memantau arah suku bunga acuan Bank Indonesia, kurs Rupiah terhadap Dolar AS, imbal hasil obligasi pemerintah AS sepuluh tahun, serta harga komoditas strategis seperti batu bara, nikel, dan emas yang sangat memengaruhi emiten Indonesia.',
          'Melengkapi angka makro tersebut, Kalender Ekonomi mencatat jadwal rilis data ekonomi penting dan menghubungkannya dengan sensitivitas return antar sektor. Di sisi kanan atas atau panel kecerdasan dasbor, fitur Daily Intelligence Brief dan Market Intelligence Summary memanfaatkan mesin AI Wealth Management untuk merangkum berita pasar modal Indonesia terbaru menjadi narasi berbahasa Indonesia yang mengalir serta langsung menandai saham mana di portofolio Anda yang terdampak positif, netral, atau perlu diwaspadai.',
        ],
        technicalStack: [
          'src/pages/DashboardPage.tsx',
          'src/components/dashboard/DailyIntelligenceBrief.tsx',
          'src/components/dashboard/MarketIntelligenceSummary.tsx',
          'src/components/market/GlobalMacroPulsePanel.tsx',
        ],
      },
      {
        id: 'bab-3-pasar-bei-screener-dividen-sektor',
        heading: '3.2 Membaca Kesehatan Pasar BEI, Peta Panas Sektor, Screener dan Dividen',
        paragraphs: [
          'Pada halaman Pasar BEI dan Daftar Saham, aplikasi menampilkan seluruh semesta emiten pilihan beserta halaman detail individual emiten ketika Anda mengetikkan kode empat huruf seperti BBCA atau TLKM di kotak pencarian atas. Alih-alih hanya menampilkan angka indeks IHSG, sistem menghitung statistik Market Breadth seperti garis Advance terhadap Decline, persentase saham yang masih bertahan di atas rata-rata bergerak lima puluh hari, serta McClellan Oscillator. Jika indeks menghijau tetapi mayoritas saham berada di bawah garis trennya, sistem memberi sinyal bahwa reli pasar tersebut sempit.',
          'Sementara itu, halaman Intelijen Sektor mengelompokkan emiten sesuai klasifikasi resmi sebelas sektor IDX-IC dalam bentuk peta panas treemap visual agar Anda dapat melihat ke mana arus rotasi dana sedang bergerak. Bagi pemburu pendapatan pasif, halaman Dividen dan Aksi Korporasi merekap riwayat pembagian dividen tunai, imbal hasil dividen tahunan, jadwal pemecahan saham, serta aksi hak memesan efek terlebih dahulu. Untuk menyaring kandidat secara cepat, halaman Screener menggabungkan filter rasio valuasi, status kesesuaian Syariah ISSI, Piotroski F-Score, Altman Z-Score, dan peringkat Magic Formula dalam satu tabel interaktif.',
        ],
        technicalStack: [
          'src/pages/MarketsAndStocksPages.tsx',
          'src/pages/ScreenerPage.tsx',
          'src/components/market/MarketHeatmap.tsx',
          'src/components/market/SectorDistributionHeatmap.tsx',
        ],
      },
      {
        id: 'bab-3-watchlist-alert-dan-simulasi-multi-industri',
        heading: '3.3 Watchlist WebSocket Real-Time dan Simulasi Portofolio Multi-Industri',
        paragraphs: [
          'Disiplin investasi membutuhkan pengawasan tanpa harus memelototi grafik setiap menit. Modul Watchlist dan Alert memungkinkan Anda menyusun daftar pantauan khusus beserta harga target beli atau batas peringatan risiko. Di balik layar, mesin Portfolio Alert Engine berkomunikasi melalui jalur WebSocket sehingga begitu harga saham menyentuh ambang batas bobot portofolio, batas Value at Risk, atau target harga pantauan, notifikasi langsung muncul pada laci lonceng di bilah atas layar.',
          'Sebelum mengucurkan uang sungguhan, Anda juga dapat menguji ide penyusunan portofolio lintas sektor di modul Simulasi Multi-Industri. Halaman ini memungkinkan Anda merakit komposisi virtual dari berbagai industri utama seperti perbankan, telekomunikasi, konsumer, energi, dan infrastruktur, mengatur bobot alokasi modal awal, melihat proyeksi diversifikasi serta metrik risiko gabungannya, lalu mengekspor buku besar simulasi tersebut untuk dipelajari lebih lanjut.',
        ],
        technicalStack: [
          'src/pages/PortfolioSimulatorPage.tsx',
          'src/components/portfolio/PortfolioAlertsPanel.tsx',
          'src/server/services/portfolioAlertEngine.ts',
        ],
      },
    ],
    keyTakeaway:
      'Kombinasi Dasbor Eksekutif, Market Breadth BEI, Peta Sektor IDX-IC, Screener Multi-Faktor, Smart Alerts WebSocket, dan Simulasi Multi-Industri memberi Anda radar pasar yang objektif dari gambaran makro hingga tingkat emiten.',
  },
  {
    id: 'bab-4-akuntansi-portofolio-ledger-dan-ooxml',
    chapterNumber: 4,
    title: 'Bab 4 Akuntansi Ledger Portofolio, XIRR versus TWR, IPS dan Ekspor Bebas CVE',
    subtitle: 'Menelusuri bagaimana buku besar transaksi memodelkan fee broker, pajak penjualan BEI, metode basis biaya, atribusi Brinson, hingga pembuatan file Excel yang aman.',
    readingMinutes: 8,
    relatedRoute: '/portfolio',
    relatedRouteLabel: 'Buka Portofolio',
    keyTerms: [
      'Transaction Ledger',
      'AVG_COST vs FIFO',
      'XIRR dan TWR',
      'Brinson-Fachler Attribution',
      'Herfindahl-Hirschman Index',
      'Investment Policy Statement',
      'Zero-CVE OOXML',
    ],
    leadQuote:
      'Menghitung imbal hasil investasi tanpa memisahkan setoran modal baru dari kinerja aset sama seperti menimbang berat badan sambil terus menggendong tas yang bertambah penuh.',
    sections: [
      {
        id: 'bab-4-rekonsiliasi-ledger-dan-aturan-bei',
        heading: '4.1 Buku Besar Transaksi Kronologis, Biaya Broker dan Aturan Lot BEI',
        paragraphs: [
          'Banyak aplikasi pencatat saham pemula terjebak pada kesalahan mendasar dengan hanya menyimpan jumlah lembar dan harga beli rata-rata secara statis. Begitu investor melakukan pembelian bertahap, menjual sebagian posisi, menerima dividen tunai, atau menghadapi pemecahan saham, angka keuntungannya menjadi kabur. Modul Portofolio, Kepemilikan, dan Transaksi di Wealth Management bekerja dengan pendekatan akuntansi buku besar kronologis yang memutar ulang setiap catatan transaksi sejak hari pertama.',
          'Mesin rekonsiliasi keuangan di balik modul ini memahami sepenuhnya aturan Bursa Efek Indonesia. Setiap pembelian dan penjualan dikelompokkan dalam satuan lot berisi seratus lembar saham. Biaya beli broker ikut menambah nilai modal per unit kepemilikan, sementara saat transaksi penjualan terjadi, sistem otomatis memotong biaya jual broker beserta Pajak Penghasilan Final sebesar nol koma satu persen dari nilai penjualan bruto. Sistem juga memvalidasi agar Anda tidak pernah bisa menjual saham melebihi jumlah lembar yang tersedia di buku besar.',
          'Melalui menu Pengaturan, Anda bebas memilih metode akuntansi basis biaya sesuai kebiasaan pencatatan Anda, yakni Weighted Average Cost yang merata-ratakan seluruh modal masuk atau First-In First-Out yang menganggap saham yang dibeli paling awal akan terjual lebih dahulu. Setiap aksi dividen, penyetoran dana RDN, penarikan dana, stock split, maupun hak memesan efek terlebih dahulu langsung terhitung rapi ke dalam saldo kas dan laba terealisasi.',
        ],
        technicalStack: [
          'src/lib/finance.ts',
          'src/pages/PortfolioPages.tsx',
          'src/components/portfolio/AssetAllocationXRay.tsx',
          'src/components/portfolio/TransactionModal.tsx',
        ],
      },
      {
        id: 'bab-4-xirr-twr-brinson-dan-ips',
        heading: '4.2 Memahami XIRR versus TWR, X-Ray Konsentrasi dan Kepatuhan IPS',
        paragraphs: [
          'Untuk mengukur kualitas keputusan Anda secara adil, halaman Portofolio menyajikan dua ukuran imbal hasil berstandar internasional secara berdampingan. Time-Weighted Return atau TWR memotong garis waktu portofolio setiap kali terjadi setoran atau penarikan dana lalu mengalikan pertumbuhan tiap sub-periode secara geometris. Hasilnya murni mengukur kecakapan Anda memilih saham dan pantas dibandingkan langsung dengan IHSG. Sebaliknya, XIRR menghitung tingkat pengembalian tahunan berdasarkan waktu dan besaran tiap rupiah arus kas yang keluar masuk.',
          'Jika angka TWR Anda berhasil mengalahkan indeks pasar namun XIRR tertinggal di bawahnya, itu pertanda jujur bahwa strategi pemilihan saham Anda bagus tetapi Anda cenderung menyetor modal tambahan ketika harga sudah terlanjur mahal. Selain itu, fitur Asset Allocation X-Ray dan Atribusi Brinson-Fachler membedah sumber keunggulan return menjadi efek alokasi sektor dibandingkan efek pemilihan saham di dalam sektor tersebut.',
          'Terakhir, agar portofolio tidak diam-diam menumpuk pada satu atau dua saham saja, sistem menghitung Herfindahl-Hirschman Index beserta jumlah saham efektif. Panel Investment Policy Statement kemudian mengaudit secara langsung apakah portofolio Anda mematuhi aturan yang telah Anda tetapkan sendiri, misalnya batas maksimal bobot satu saham, batas maksimal satu sektor, kewajiban saldo kas minimum, plafon volatilitas, maupun kepatuhan daftar saham Syariah ISSI.',
        ],
      },
      {
        id: 'bab-4-ekspor-excel-bebas-kerentanan',
        heading: '4.3 Mengapa Generator Laporan Excel Dibangun Mandiri Tanpa Pustaka Rentan',
        paragraphs: [
          'Investor terbiasa mengunduh riwayat transaksi dan laporan portofolio ke dalam lembar kerja Excel. Pada awal pengembangan banyak aplikasi web, tugas tersebut sering diserahkan ke pustaka pihak ketiga yang belakangan diketahui memiliki celah keamanan berat tanpa perbaikan resmi. Demi menjaga standar keamanan aplikasi tetap bersih, Wealth Management membangun penulis format OOXML PKZIP secara mandiri di dalam modul xlsxWriter.',
          'Dengan generator mandiri tersebut, setiap file Excel multi-sheet yang Anda unduh dari halaman Kepemilikan, Transaksi, Riset, maupun Pusat Laporan tetap rapi terbaca di Microsoft Excel maupun LibreOffice Calc sekaligus bebas sepenuhnya dari kerentanan rantai pasok perangkat lunak pihak ketiga.',
        ],
        calloutTitle: 'Integritas Pembukuan Deterministik',
        calloutBody:
          'Mengubah metode akuntansi atau menambah transaksi di masa lalu tidak akan pernah merusak saldo, karena seluruh riwayat dihitung ulang dari transaksi dasar secara deterministik dan dapat direproduksi.',
        technicalStack: [
          'src/lib/portfolioXRay.ts',
          'src/lib/quantExpansion.ts',
          'src/lib/xlsxWriter.ts',
          'src/lib/exporters.ts',
        ],
      },
    ],
    keyTakeaway:
      'Pembukuan buku besar menjaga kepatuhan aturan lot dan pajak BEI, TWR dan XIRR memisahkan keterampilan strategi dari waktu arus kas, IPS menjaga disiplin risiko, dan generator OOXML mandiri menjamin keamanan ekspor laporan.',
  },
  {
    id: 'bab-5-research-workbench-dan-valuasi',
    chapterNumber: 5,
    title: 'Bab 5 Institutional Research Workbench dan Studio Valuasi Multi-Model',
    subtitle: 'Mengupas lengkap dua puluh submodul meja kerja analis institusional beserta pemodelan tiga laporan keuangan, DCF, DDM dan perdebatan tesis Bull versus Bear.',
    readingMinutes: 11,
    relatedRoute: '/research-workbench/overview',
    relatedRouteLabel: 'Buka Research Workbench',
    keyTerms: [
      'Research Workbench',
      'Three-Statement Model',
      'Discounted Cash Flow',
      'Two-Stage DDM',
      'Residual Income',
      'Margin of Safety',
      'Football Field Chart',
    ],
    leadQuote:
      'Harga saham adalah apa yang Anda bayar hari ini di papan bursa, sementara nilai intrinsik dan kualitas bukti riset adalah jangkar yang menjaga ketenangan Anda saat pasar bergejolak.',
    sections: [
      {
        id: 'bab-5-dua-puluh-submodul-workbench-bagian-pertama',
        heading: '5.1 Submodul Satu hingga Sepuluh Meja Kerja Riset Emiten',
        paragraphs: [
          'Untuk melakukan riset mendalam layaknya analis ekuitas institusional, Wealth Management menyediakan dua modul yang saling terhubung, yakni Lab Valuasi dan Riset bersama Institutional Research Workbench yang memuat dua puluh submodul berurutan. Alur dimulai dari submodul 01 Research Overview yang menampilkan peta seluruh emiten dalam pantauan riset beserta status tinjauannya, lalu masuk ke 02 Company Workspace sebagai meja kerja utama untuk satu perusahaan pilihan Anda.',
          'Submodul 03 Company Profile dan 04 Business Model membantu Anda merangkum latar belakang perusahaan, posisi kompetitif, keunggulan parit bisnis, serta penggerak pendapatan utama. Submodul 05 Segment Analysis memecah kontribusi pendapatan dan margin laba per lini usaha agar Anda melihat divisi mana yang benar-benar mencetak uang, sementara 06 Industry and Peers membandingkan rasio perusahaan dengan para pesaing sejenis di sektor yang sama, dan 07 Governance menilai tata kelola manajemen serta struktur kepemilikan.',
          'Selanjutnya pada sisi angka keras, submodul 08 Financial Statements menyajikan laporan laba rugi, neraca, dan arus kas historis lengkap dengan penyesuaian konversi kurs bagi emiten pelapor dolar AS. Submodul 09 Earnings Quality menguji apakah laba bersih didukung arus kas operasional nyata atau sekadar angka akuntansi, sedangkan 10 Fundamental Score menghitung skor kekuatan fundamental secara transparan lengkap dengan bobot masing-masing dimensi.',
        ],
        technicalStack: [
          'src/pages/InstitutionalResearchWorkbenchPage.tsx',
          'src/modules/research-workbench/OverviewWorkspaceViews.tsx',
          'src/modules/research-workbench/BusinessAndFinancialsViews.tsx',
          'src/pages/ResearchAndValuationPages.tsx',
        ],
      },
      {
        id: 'bab-5-dua-puluh-submodul-workbench-bagian-kedua',
        heading: '5.2 Submodul Sebelas hingga Dua Puluh Proyeksi, Valuasi dan Pertahanan Tesis',
        paragraphs: [
          'Setelah memahami masa lalu perusahaan, submodul 11 Forecasting menyusun proyeksi terintegrasi tiga laporan keuangan lima tahun ke depan. Angka arus kas bebas hasil proyeksi tersebut langsung mengalir ke submodul 12 Valuation Modeling yang dipadukan bersama Lab Valuasi untuk menghitung nilai wajar menggunakan lima lensa sekaligus, yakni Discounted Cash Flow lima tahun, Reverse DCF untuk membaca asumsi pertumbuhan yang sudah terpasang di harga pasar saat ini, Two-Stage Dividend Discount Model yang sangat cocok untuk saham perbankan BEI, Adjusted Present Value, serta Residual Income.',
          'Semua rentang harga wajar dari model yang berbeda itu dirangkum ke dalam grafik Football Field bersama matriks sensitivitas biaya modal terhadap pertumbuhan terminal pada submodul 13 Scenario and Sensitivity. Dengan tampilan ini, Anda langsung melihat seberapa besar bantalan keamanan atau Margin of Safety sebelum memutuskan membeli.',
          'Tahapan akhir riset berfokus pada ketajaman argumen agar analis terhindar dari bias konfirmasi. Submodul 14 Investment Thesis mendokumentasikan alasan utama investasi dan target harga, diikuti 15 Bull and Bear Debate tempat Anda menuliskan argumen paling optimistis sekaligus skenario terburuk yang bisa menggagalkan tesis tersebut. Setiap klaim wajib ditautkan ke bukti sumber pada 16 Evidence Manager, dipetakan katalis serta risiko utamanya di 17 Catalysts and Risks, disimpan riwayat revisinya di 18 Version Control, disusun menjadi laporan profesional di 19 Analyst Report, dan diarsipkan rapi di 20 History and Archive.',
        ],
        calloutTitle: 'Memilih Model Valuasi Sesuai Sektor BEI',
        calloutBody:
          'Jangan pernah memakai arus kas manufaktur biasa untuk menilai saham bank seperti BBCA atau BBRI karena dana simpanan nasabah tercatat sebagai liabilitas operasional. Gunakan Two-Stage DDM atau Residual Income untuk perbankan, serta konversi kurs USD ke IDR terlebih dahulu untuk emiten komoditas pelapor dolar.',
        technicalStack: [
          'src/modules/research-workbench/ValuationAndForecastViews.tsx',
          'src/modules/research-workbench/ThesisDebateEvidenceViews.tsx',
          'src/components/valuation/ThreeStatementForecastPanel.tsx',
          'src/components/research/BusinessMoatAndDiagnosticsPanel.tsx',
        ],
      },
    ],
    keyTakeaway:
      'Dua puluh submodul Research Workbench dan Lab Valuasi menyatukan riset kualitatif bisnis, audit kualitas laba, proyeksi tiga laporan keuangan, valuasi multi-model, dan dokumentasi bukti tesis dalam satu alur kerja yang dapat diaudit.',
  },
  {
    id: 'bab-6-smart-money-lab-dan-analisis-teknikal',
    chapterNumber: 6,
    title: 'Bab 6 Smart Money Lab, Analisis Teknikal dan Deteksi Likuiditas Mikrostruktur',
    subtitle: 'Membedah cara kerja proksi aliran dana institusi tanpa halusinasi, studi peristiwa berita, serta pembacaan delapan belas indikator teknikal di grafik TradingView.',
    readingMinutes: 8,
    relatedRoute: '/smart-money-lab',
    relatedRouteLabel: 'Buka Smart Money Lab',
    keyTerms: [
      'Smart Money Lab',
      'Relative Volume',
      'Close Location Value',
      'Broker Level-2 Ledger',
      'Event Study CAR',
      'TradingView Lightweight Charts',
      'Average True Range',
    ],
    leadQuote:
      'Kejujuran terhadap asal data jauh lebih berharga daripada tebakan kosong, sehingga sistem selalu membedakan dengan tegas antara fakta broker yang diimpor pengguna dan proksi volume harian.',
    sections: [
      {
        id: 'bab-6-smart-money-dan-kejujuran-provenance',
        heading: '6.1 Smart Money Lab Memisahkan Fakta Broker dari Proksi Mikrostruktur',
        paragraphs: [
          'Di pasar modal Indonesia, istilah pelacakan arus dana besar atau bandarmologi sangat populer di kalangan pelaku pasar. Namun secara ilmiah, banyak platform memberi kesan seolah mengetahui identitas pembeli di balik layar padahal tidak memiliki umpan data broker resmi. Smart Money Lab di Wealth Management mengambil sikap yang jujur dan transparan melalui empat tab kerja terstruktur.',
          'Tab pertama Stock 360 dan pemeringkat Smart Money menghitung sinyal mikrostruktur objektif berbasis data harga dan volume harian yang diproses di modul Python smart_money_lab. Dua ukuran utamanya adalah Relative Volume yang membandingkan volume hari ini terhadap rata-rata dua puluh hari terakhir, serta Close Location Value yang menilai di titik mana harga penutupan berakhir antara harga terendah dan tertinggi harian. Lonjakan volume berlipat ganda yang ditutup dekat harga tertinggi memberi sinyal penyerapan pasokan yang kuat, sedangkan volume besar yang ditutup di dasar harian memberi sinyal tekanan distribusi.',
          'Jika Anda memiliki catatan ringkasan kode broker atau Order Book Level-2 dalam format CSV, tab kedua Broker L2 memungkinkan Anda mengimpor data nyata tersebut agar analisis akumulasi dan distribusi bersih dihitung dari angka sesungguhnya. Tab ketiga News and Event Study menjalankan perhitungan Cumulative Abnormal Return untuk melihat apakah sebuah berita atau aksi korporasi memicu reaksi harga tidak wajar sebelum atau sesudah tanggal pengumuman, sementara tab keempat menyusun ringkasan riset berbantuan AI berdasarkan seluruh temuan tersebut.',
        ],
        technicalStack: [
          'src/pages/SmartMoneyLabPage.tsx',
          'src/components/smartmoney/SmartMoneyStock360Tab.tsx',
          'src/components/smartmoney/SmartMoneyBrokerL2Tab.tsx',
          'src/components/smartmoney/SmartMoneyNewsEventTab.tsx',
          'python/smart_money_lab.py',
        ],
      },
      {
        id: 'bab-6-workbench-analisis-teknikal',
        heading: '6.2 Workbench Analisis Teknikal dan Disiplin Membaca Indikator',
        paragraphs: [
          'Setelah memetakan nilai fundamental dan aliran likuiditas, halaman Analisis Teknikal membantu Anda menentukan waktu masuk dan keluar yang lebih presisi di atas kanvas grafik interaktif TradingView Lightweight Charts. Di sini tersedia lebih dari delapan belas indikator populer yang terbagi menjadi indikator pengikut tren seperti SMA, EMA, MACD, SuperTrend, Parabolic SAR, dan Ichimoku Cloud, indikator pengukur momentum atau kejenuhan seperti RSI dan Stochastic, serta pengukur volatilitas dan aliran uang seperti Bollinger Bands, ATR, VWAP, OBV, dan Chaikin Money Flow.',
          'Kesalahan paling umum pemula adalah memasang terlalu banyak osilator yang sebenarnya mengukur hal sama sehingga merasa yakin padahal mendapat satu sinyal yang diulang tiga kali. Workbench ini mendorong disiplin membaca rezim tren terlebih dahulu melalui Average Directional Index. Saat nilai ADX berada di atas dua puluh lima, indikator tren bekerja jauh lebih andal. Sebaliknya ketika pasar bergerak menyamping di bawah dua puluh, strategi pantulan batas Bollinger atau RSI lebih relevan. Terakhir, ukuran ATR membantu menentukan jarak stop-loss yang objektif agar tidak mudah tersapu fluktuasi normal harian.',
        ],
        technicalStack: [
          'src/pages/TechnicalPage.tsx',
          'src/lib/quantIndicators.ts',
          'src/components/charts/FinancialCandlestickChart.tsx',
        ],
      },
    ],
    keyTakeaway:
      'Smart Money Lab memadukan proksi volume RVOL dan CLV, impor Broker L2 nyata, serta studi peristiwa CAR secara transparan, lalu disambungkan ke Workbench Analisis Teknikal agar waktu eksekusi lebih terukur.',
  },
  {
    id: 'bab-7-quant-lab-dan-backtesting-python',
    chapterNumber: 7,
    title: 'Bab 7 Quantitative Lab Lima Belas Submodul dan Mesin Backtesting Python AST',
    subtitle: 'Menguji aturan perdagangan sistematis pada subproses Python terisolasi tanpa fungsi eval, lengkap dengan eksekusi bar berikutnya, satuan seratus lembar, dan optimasi Walk-Forward.',
    readingMinutes: 10,
    relatedRoute: '/quant-lab/backtesting',
    relatedRouteLabel: 'Buka Quantitative Lab',
    keyTerms: [
      'Quantitative Lab',
      'Abstract Syntax Tree',
      'Next-Bar Execution',
      'Walk-Forward Optimization',
      'Monte Carlo Bootstrap',
      'Market Regime Detection',
      'MAE dan MFE',
    ],
    leadQuote:
      'Uji sejarah yang menipu akun investor hampir selalu berakar dari dua kelalaian teknis, yaitu mengeksekusi sinyal di harga bar yang sama dan melupakan biaya broker beserta pajak transaksi.',
    sections: [
      {
        id: 'bab-7-arsitektur-aman-backtester-dan-ast',
        heading: '7.1 Mengapa Backtester Berjalan di Subproses Python dengan Parser AST Aman',
        paragraphs: [
          'Ketika Anda menguji strategi di halaman Backtesting atau masuk ke ruang kerja Quantitative Lab, aturan strategi Anda tidak diterjemahkan secara sembarangan. Di sisi server, pengelola subproses pythonQuantRunner memanggil skrip Python melalui aliran data stdin dengan menonaktifkan akses shell sistem operasi. Cara ini memastikan input teks dari pengguna tidak pernah bisa berubah menjadi perintah berbahaya di tingkat server.',
          'Di dalam modul python dsl_evaluator, aturan strategi baik dari Strategy Builder visual maupun ekspresi formula diurai menggunakan Abstract Syntax Tree atau pohon sintaks terstruktur yang hanya mengizinkan operasi matematika dasar, perbandingan logika, dan daftar indikator resmi. Tidak ada pemanggilan fungsi eval dinamis yang membuka celah keamanan. Setiap sinyal yang lahir pada penutupan hari perdagangan t baru dieksekusi oleh mesin engine_v2 pada pembukaan hari t tambah satu dengan penambahan slippage, pembulatan lot seratus lembar, biaya beli broker, serta potongan biaya jual dan pajak final BEI.',
        ],
        workflowSteps: [
          {
            step: 'Tahap 1 Rancang Aturan Strategi',
            detail: 'Pengguna merakit logika entri, keluar, dan manajemen posisi di Strategy Builder atau memilih templat di Strategy Library.',
          },
          {
            step: 'Tahap 2 Validasi dan Isolasi Subproses',
            detail: 'Express memeriksa payload lewat skema Zod lalu meneruskannya lewat stdin JSON ke runtime Python tanpa akses shell.',
          },
          {
            step: 'Tahap 3 Evaluasi AST dan Simulasi Order BEI',
            detail: 'Parser AST menghitung indikator secara vektor dan engine_v2 mengeksekusi order next-bar dalam kelipatan seratus lembar.',
          },
          {
            step: 'Tahap 4 Rekaman Jurnal dan Eksperimen',
            detail: 'Setiap transaksi dicatat kerugian maksimum dan potensi laba maksimumnya untuk dievaluasi di Trade Journal serta Performance Analytics.',
          },
        ],
        technicalStack: [
          'src/server/services/pythonQuantRunner.ts',
          'python/quant_cli.py',
          'python/dsl_evaluator.py',
          'python/engine_v2.py',
          'python/backtester.py',
        ],
      },
      {
        id: 'bab-7-eksplorasi-lima-belas-submodul-quant-lab',
        heading: '7.2 Menjelajahi Lima Belas Submodul Quantitative Lab dari Strategi hingga Monte Carlo',
        paragraphs: [
          'Quantitative Lab menghadirkan lima belas submodul khusus yang membentuk siklus riset sistematis lengkap. Selain Physics Surge Engine yang akan dibahas mendalam pada bab tersendiri, Anda memulai alur di Backtesting Engine untuk menguji strategi tunggal, Strategy Builder untuk merakit logika tanpa menulis kode rumit, dan Strategy Library yang menyimpan koleksi strategi siap pakai.',
          'Setelah mendapatkan hasil awal, submodul Compare and Stress Experiments memungkinkan Anda membandingkan beberapa strategi secara berdampingan di bawah kondisi pasar tertekan. Submodul Market Regime mengidentifikasi apakah bursa sedang berada dalam fase tren naik tenang, bergejolak tinggi, atau menurun, sementara Market Data dan Technical Indicators memeriksa kualitas deret harga dan perilaku sinyal indikator secara langsung.',
          'Untuk mencegah jebakan overfitting atau hafalan data masa lalu, submodul Optimization memetakan peta panas kombinasi parameter agar Anda memilih area yang stabil, bukan satu puncak tajam yang rapuh. Selanjutnya Walk-Forward memotong data secara bergulir untuk menguji strategi pada segmen masa depan yang belum pernah dilihatnya. Monte Carlo melakukan ribuan pengacakan blok transaksi untuk mengukur peluang Risk of Ruin, Portfolio Backtest menguji strategi pada level gabungan banyak saham sekaligus, Trade Journal mencatat metrik MAE, MFE, dan R-Multiple per transaksi, serta Performance dan Risk Analysis merangkum rasio Sharpe, Sortino, dan kurva penurunan maksimum.',
        ],
        calloutTitle: 'Waspadai Bias Rasio Fundamental Historis',
        calloutBody:
          'Strategi teknikal murni seperti persilangan Moving Average atau RSI hanya membaca harga historis yang sudah terjadi pada tanggal tersebut sehingga bebas look-ahead bias. Untuk strategi penyaringan rasio fundamental jangka panjang, selalu periksa penanda Point-in-Time agar tidak membaca angka keuangan masa depan.',
        technicalStack: [
          'src/pages/BacktestPages.tsx',
          'src/pages/quant/QuantEnginePages.tsx',
          'src/pages/quant/StrategyAndMarketPages.tsx',
          'src/pages/quant/OptimizationAndWalkForwardPages.tsx',
          'src/pages/quant/MonteCarloAndPortfolioPages.tsx',
          'src/pages/quant/TradeJournalPerformanceRiskPages.tsx',
        ],
      },
    ],
    keyTakeaway:
      'Lima belas submodul Quantitative Lab bersama eksekusi Python berbasis parser AST aman membawa riset strategi dari sekadar coba-coba menjadi proses rekayasa sistematis yang tahan uji overfitting dan friksi pasar BEI.',
  },
  {
    id: 'bab-8-physics-surge-engine',
    chapterNumber: 8,
    title: 'Bab 8 Ekonofisika Physics Surge Engine dan Kalibrasi Multi-Horison',
    subtitle: 'Memahami bagaimana konsep termodinamika energi, entropi Shannon, eksponen Hurst, proses Hawkes, dan filter likuiditas BEI membaca potensi lonjakan harga.',
    readingMinutes: 8,
    relatedRoute: '/quant-lab/physics-surge',
    relatedRouteLabel: 'Buka Physics Surge Engine',
    keyTerms: [
      'Physics Surge Engine',
      'Market Criticality Index',
      'Market Surge Physics Index',
      'Shannon Entropy',
      'Hurst Exponent',
      'Hawkes Point Process',
      'Brier Score Calibration',
    ],
    leadQuote:
      'Sebelum air mendidih atau tekanan tektonik melepaskan gempa, sistem alam selalu melewati fase akumulasi energi terkompresi, dan dinamika likuiditas pasar modal menunjukkan pola yang sangat mirip.',
    sections: [
      {
        id: 'bab-8-dari-termodinamika-ke-pergerakan-harga',
        heading: '8.1 Logika Ekonofisika Membaca Tekanan Terkompresi Sebelum Lonjakan',
        paragraphs: [
          'Sebagian besar indikator teknikal klasik baru bereaksi sesudah harga bergerak jauh karena rumusnya mengandalkan perataan data ke belakang. Physics Surge Engine di dalam modul python physics_surge_engine menawarkan sudut pandang yang berbeda dengan meminjam konsep dari fisika statistik dan termodinamika. Pergerakan harga, penyempitan rentang harian, serta percepatan volume dipandang sebagai sistem partikel yang mengakumulasi energi potensial sebelum berubah menjadi energi kinetik.',
          'Ketika sebuah saham bergerak dalam rentang sempit namun mulai menyerap aliran transaksi selektif tanpa menembus batas dukungan bawah, sistem membaca terjadinya kompresi tekanan pasar. Mesin lalu menyatukan berbagai ukuran fisika ini ke dalam dua indeks skor utama, yakni Market Criticality Index untuk menandai kedekatan sistem terhadap titik transisi fase, serta Market Surge Physics Index sebagai peringkat komposit potensi lonjakan.',
        ],
        technicalStack: [
          'python/physics_surge_engine.py',
          'python/physics_fastapi.py',
          'src/server/routes/physics.ts',
          'src/pages/quant/PhysicsSurgeEnginePage.tsx',
        ],
      },
      {
        id: 'bab-8-tiga-pilar-fisika-dan-kejujuran-kalibrasi',
        heading: '8.2 Entropi Shannon, Eksponen Hurst, Proses Hawkes dan Kalibrasi Jujur',
        paragraphs: [
          'Di balik skor komposit tersebut bekerja tiga pilar matematis yang saling melengkapi. Pertama adalah Shannon Entropy yang mengukur tingkat keacakan distribusi imbal hasil terbaru. Saat entropi menurun di tengah konsolidasi harga yang rapat, artinya perilaku pelaku pasar mulai mengerucut ke satu arah konsensus. Kedua adalah Eksponen Hurst yang dihitung melalui metode Rescaled Range untuk mendeteksi memori deret waktu, apakah harga cenderung acak, cenderung memantul balik, atau memiliki persistensi tren kuat yang siap melaju.',
          'Ketiga adalah Hawkes Point Process yang memodelkan sifat penularan mandiri dari lonjakan aktivitas pasar. Dalam kenyataan bursa, satu gelombang beli institusi sering memicu pesanan susulan dalam jeda singkat sehingga intensitas kejadian meningkat tajam di atas garis normal. Mesin kemudian mengevaluasi sinyal lewat dua belas strategi fisika, memeriksa kelayakan likuiditas eksekusi harian di BEI agar tidak merekomendasikan saham tidak likuid, menyusun zona masuk, batas rugi, dan target laba.',
          'Lebih penting lagi, modul ini tidak mengklaim angka probabilitas secara ajaib. Melalui matriks kalibrasi multi-horison untuk target kenaikan satu hingga lima persen, sistem melampirkan Out-of-Sample Precision beserta Brier Score guna menilai seberapa jujur prediksi masa lalunya, dan memberi label transparan apabila estimasi horison pendek diturunkan dari data harian saat umpan intraday langsung tidak aktif.',
        ],
        calloutTitle: 'Filter Likuiditas Menyelamatkan Eksekusi Riil',
        calloutBody:
          'Sinyal lonjakan di saham berkapitalisasi kecil dengan transaksi harian tipis sering kali tidak bisa dieksekusi di dunia nyata karena memicu lonjakan slippage ekstrem. Karena itu Physics Surge selalu menyertakan estimasi biaya dampak pasar sebelum sinyal dianggap layak.',
        technicalStack: [
          'src/components/physics/PhysicsDeepDivePanel.tsx',
          'src/components/physics/PhysicsDiagnosticsAndJournalTab.tsx',
        ],
      },
    ],
    keyTakeaway:
      'Physics Surge Engine menerjemahkan kompresi energi, entropi Shannon, persistensi Hurst, dan intensitas Hawkes menjadi sinyal terkalibrasi lengkap dengan Brier Score serta uji kelayakan likuiditas BEI.',
  },
  {
    id: 'bab-9-ekonometrika-risiko-obligasi-dan-akademi',
    chapterNumber: 9,
    title: 'Bab 9 Lab Ekonometrika, Manajemen Risiko Euler VaR, Obligasi SBN dan Lab Akademik',
    subtitle: 'Menyatukan uji statistik deret waktu, dekomposisi risiko Euler, optimasi Black-Litterman, kurva imbal hasil obligasi SBN Nelson-Siegel, harga opsi, dan regresi multi-faktor Fama-French.',
    readingMinutes: 9,
    relatedRoute: '/risk',
    relatedRouteLabel: 'Buka Analitik Risiko',
    keyTerms: [
      'Jarque-Bera dan ADF',
      'GARCH Volatility',
      'Euler Component VaR',
      'Expected Shortfall',
      'Black-Litterman',
      'Nelson-Siegel SBN',
      'Black-Scholes-Merton',
      'Fama-French Five-Factor',
    ],
    leadQuote:
      'Risiko sebuah saham tidak diukur dari seberapa besar bobot modalnya di buku besar, melainkan dari seberapa keras korelasi dan volatilitasnya mengguncang portofolio ketika krisis tiba.',
    sections: [
      {
        id: 'bab-9-lab-ekonometrika-dan-stokastik',
        heading: '9.1 Lab Ekonometrika Uji Normalitas, Stasioneritas, GARCH dan Simulasi Stokastik',
        paragraphs: [
          'Sebelum memodelkan portofolio, Lab Ekonometrika mengajak Anda memeriksa sifat statistik nyata saham Indonesia. Uji Jarque-Bera membuktikan bahwa imbal hasil saham hampir selalu memiliki ekor tebal di mana kejadian ekstrem turun atau naik terjadi jauh lebih sering daripada asumsi kurva lonceng Normal. Uji Augmented Dickey-Fuller memverifikasi apakah deret imbal hasil sudah stasioner sehingga sah digunakan dalam pemodelan regresi, sementara korelogram ACF dan Ljung-Box memeriksa keberadaan pola autokorelasi.',
          'Karena volatilitas pasar cenderung datang berkelompok di mana hari bergejolak sering diikuti hari bergejolak berikutnya, model GARCH satu-satu mengukur persistensi guncangan harian dan Principal Component Analysis memetakan faktor penggerak utama lintas sektor. Di sisi simulasi, Anda dapat membandingkan enam persamaan diferensial stokastik termasuk Merton Jump Diffusion yang memodelkan risiko lompatan harga mendadak layaknya batas Auto Rejection BEI.',
        ],
        technicalStack: [
          'src/pages/QuantLabPage.tsx',
          'src/lib/quantModels.ts',
          'src/lib/quantNarrative.ts',
        ],
      },
      {
        id: 'bab-9-euler-var-adv-dan-black-litterman',
        heading: '9.2 Analitik Risiko Euler Component VaR, Likuiditas ADV dan Optimasi Black-Litterman',
        paragraphs: [
          'Pada halaman Analitik Risiko, fokus bergeser dari pergerakan satu saham menuju keselamatan portofolio keseluruhan. Selain menghitung Value at Risk historis, parametrik, dan simulasi Monte Carlo beserta Expected Shortfall yang menakar rata-rata kerugian pada skenario terburuk, mesin Euler Component VaR memecah total risiko tersebut secara aditif ke masing-masing saham.',
          'Sering kali satu posisi kecil dengan volatilitas tinggi ternyata menyumbang hampir separuh risiko ekor seluruh portofolio. Modul Liquidity Resilience juga mengukur berapa hari kerja yang dibutuhkan untuk mencairkan setiap posisi secara aman dengan batas konservatif sepuluh persen dari rata-rata nilai transaksi harian. Untuk memperbaiki kelemahan optimasi Markowitz klasik yang sensitif terhadap perubahan data, Panel Optimizer menyediakan pendekatan Equal Risk Contribution atau Risk Parity serta model Black-Litterman yang memadukan keseimbangan pasar dengan pandangan subjektif analis.',
        ],
        technicalStack: [
          'src/pages/RiskPage.tsx',
          'src/components/risk/PortfolioOptimizerPanel.tsx',
          'src/components/risk/VolatilityAnalysisCard.tsx',
        ],
      },
      {
        id: 'bab-9-obligasi-sbn-derivatif-dan-akademi',
        heading: '9.3 Obligasi Pemerintah SBN, Derivatif Opsi dan Lab Akademik CAPM Fama-French',
        paragraphs: [
          'Manajemen kekayaan yang utuh tidak berhenti di pasar saham. Halaman Obligasi dan Derivatif memodelkan struktur tenor kurva imbal hasil SBN Indonesia dan obligasi pemerintah AS melalui kurva Nelson-Siegel, menghitung harga wajar kupon tetap, Macaulay dan Modified Duration, Konveksitas, serta DV01 yang mengukur berapa rupiah nilai obligasi berubah ketika yield bergerak satu basis poin. Tersedia pula kalkulator penetapan harga opsi Black-Scholes-Merton beserta lima Greeks serta pohon binomial Cox-Ross-Rubinstein.',
          'Bagi pengguna yang mendalami teori keuangan empiris, Lab Akademik menyajikan eksperimen regresi CAPM untuk melihat Security Market Line dan Jensen Alpha, model empat faktor Carhart, hingga lima faktor Fama-French guna membongkar apakah imbal hasil unggul sebuah saham benar-benar berasal dari keterampilan murni atau sekadar mengikuti paparan faktor ukuran, nilai buku, profitabilitas, dan investasi.',
        ],
        technicalStack: [
          'src/pages/FixedIncomeDerivativesPage.tsx',
          'src/pages/AcademicResearchLabPage.tsx',
          'src/lib/institutionalAnalytics.ts',
        ],
      },
    ],
    keyTakeaway:
      'Dari uji Jarque-Bera dan GARCH hingga Euler Component VaR, Black-Litterman, kurva SBN Nelson-Siegel, serta regresi Fama-French, seluruh perangkat analisis risiko lintas aset hadir dalam satu bahasa yang konsisten.',
  },
  {
    id: 'bab-10-intelijen-keputusan-phase-3',
    chapterNumber: 10,
    title: 'Bab 10 Intelijen Keputusan Phase 3 dari Digital Twin hingga Learning Loop',
    subtitle: 'Menjelajahi tujuh modul kecerdasan keputusan tingkat lanjut mulai dari ruang keputusan terstruktur, simulasi kembaran digital, graf pengetahuan temporal, firewall asisten AI, pengawasan risiko prediktif, hingga tata kelola model.',
    readingMinutes: 10,
    relatedRoute: '/decision-hub',
    relatedRouteLabel: 'Buka Decision Workspace',
    keyTerms: [
      'Decision Attribution Ledger',
      'Investment Digital Twin',
      'Temporal Knowledge Graph',
      'Prompt Injection Firewall',
      'Predictive Risk Surveillance',
      'Model Risk Management',
      'Learning Feedback Loop',
    ],
    leadQuote:
      'Keputusan investasi yang baik tetap membutuhkan audit di masa depan agar kita tahu apakah hasilnya datang dari proses berpikir yang tajam atau sekadar kebetulan pasar.',
    sections: [
      {
        id: 'bab-10-decision-hub-digital-twin-dan-knowledge-graph',
        heading: '10.1 Decision Workspace, Investment Digital Twin dan Temporal Knowledge Graph',
        paragraphs: [
          'Lapisan Intelijen Keputusan Phase 3 dirancang untuk menjawab pertanyaan paling sulit dalam dunia investasi: bagaimana merangkai seluruh hasil riset fundamental, sinyal kuantitatif, dan profil risiko menjadi keputusan yang dapat dipertanggungjawabkan dari waktu ke waktu. Submodul Decision Workspace dan Decision Attribution Ledger berperan sebagai catatan resmi setiap keputusan beli, tahan, atau jual lengkap dengan alasan dasar, tingkat keyakinan, serta perbandingan kondisi aktual beberapa bulan kemudian.',
          'Sebelum mengeksekusi perubahan portofolio besar, modul Digital Twin dan Skenario menciptakan kembaran virtual dari portofolio Anda. Di atas kembaran digital ini, Anda bisa menyimulasikan guncangan makro seperti kenaikan suku bunga mendadak, pelemahan nilai tukar Rupiah, atau koreksi sektor tertentu untuk melihat reaksi nilai aset tanpa harus mempertaruhkan uang nyata. Sementara itu, modul Financial Knowledge Graph Temporal memetakan hubungan sebab-akibat antar emiten, sektor IDX-IC, komoditas, dan indikator makro secara dinamis mengikuti dimensi waktu agar dampak berantai sebuah peristiwa mudah terlihat.',
        ],
        technicalStack: [
          'src/pages/DecisionIntelligencePage.tsx',
          'src/server/routes/phase3.ts',
          'src/lib/decisionIntelligence/',
        ],
      },
      {
        id: 'bab-10-asisten-otonom-surveillance-model-risk-dan-learning-loop',
        heading: '10.2 Asisten Riset Berfirewall, Pengawasan Risiko, Registry Model dan Learning Loop',
        paragraphs: [
          'Ketika memanfaatkan AI untuk menyaring dokumen riset, keamanan perintah menjadi prioritas utama. Modul Autonomous Research Assistant dilengkapi lapisan Prompt Injection Firewall yang menyaring masukan teks agar perintah berbahaya atau manipulasi tersembunyi di dalam teks berita tidak bisa membajak perilaku asisten. Seluruh hasil rangkumannya dikaitkan kembali ke referensi data nyata agar tetap dapat diverifikasi.',
          'Di sisi pertahanan aktif, modul Predictive Risk Surveillance mengamati tanda awal kerusakan struktur risiko lintas portofolio dan memicu peringatan dini sebelum kerugian membesar. Semua model kuantitatif maupun penilaian yang berjalan di aplikasi juga didaftarkan dan dipantau tanggal validasi, pemilik, serta batas asumsi penggunaannya di dalam Model Risk Management and Registry sehingga tidak ada model usang yang terus dipakai tanpa pengawasan.',
          'Terakhir, modul Cross-Module Intelligence Orchestration dan Continuous Learning Feedback Loop menutup lingkaran belajar organisasi. Sistem membandingkan perkiraan awal pada Decision Ledger terhadap realisasi imbal hasil pasar, mengukur akurasi kalibrasi, lalu memberi umpan balik objektif mengenai di sektor atau rezim pasar mana penilaian Anda paling tajam dan di mana letak titik buta yang perlu diperbaiki.',
        ],
        calloutTitle: 'Audit Proses Melawan Bias Hasil',
        calloutBody:
          'Untung besar dari keputusan yang serampangan tetap merupakan proses yang rapuh, sementara rugi kecil dari disiplin manajemen risiko yang tepat adalah bagian sehat dari statistik jangka panjang.',
        technicalStack: [
          'src/components/intelligence/InstitutionalDepthPanels.tsx',
          'src/components/intelligence/PortfolioIntelligencePanels.tsx',
          'src/components/datacenter/ModelRiskAndEventBusPanel.tsx',
        ],
      },
    ],
    keyTakeaway:
      'Tujuh modul Phase 3 menghubungkan catatan keputusan, simulasi kembaran digital, graf pengetahuan temporal, asisten AI aman berfirewall, pengawasan risiko prediktif, registri model, dan lingkaran evaluasi berkelanjutan.',
  },
  {
    id: 'bab-11-laporan-jurnal-dan-pengaturan-ekosistem',
    chapterNumber: 11,
    title: 'Bab 11 Pusat Laporan Institusional, Jurnal Investasi, Pengaturan dan Backup Cloud',
    subtitle: 'Menggabungkan hasil analisis lintas modul ke dalam laporan multi-format, menjaga disiplin psikologi lewat jurnal, serta mengamankan seluruh ekosistem kerja ke penyimpanan lokal dan Google Drive.',
    readingMinutes: 7,
    relatedRoute: '/reports',
    relatedRouteLabel: 'Buka Pusat Laporan',
    keyTerms: [
      'Institutional Report Builder',
      'Multi-Format Export',
      'Behavioral Finance Journal',
      'AI Multi-Provider Config',
      'Network Diagnostics',
      'Google Drive Cloud Backup',
    ],
    leadQuote:
      'Analisis terbaik tidak ada artinya jika tidak terdokumentasi menjadi catatan yang bisa dibaca kembali enam bulan kemudian dengan kepala dingin.',
    sections: [
      {
        id: 'bab-11-pusat-laporan-dan-jurnal-investasi',
        heading: '11.1 Pusat Laporan Institusional dan Jurnal Investasi Bebas Emosi',
        paragraphs: [
          'Setelah melakukan penyaringan emiten, pemodelan valuasi, hingga audit risiko, Anda membutuhkan dokumen ringkas untuk evaluasi bulanan atau arsip komite investasi. Pusat Laporan Institusional menyediakan penyusun laporan otomatis yang merangkai bagian profil perusahaan, valuasi, kondisi portofolio, sinyal kuantitatif, profil risiko, dan ringkasan keputusan ke dalam satu paket utuh lengkap dengan penanda sumber data dan peringatan jika ada bagian yang masih kosong. Laporan tersebut bisa langsung diekspor ke format PDF siap cetak, workbook Excel, CSV, JSON, maupun halaman HTML.',
          'Di sisi psikologi investasi, halaman Jurnal Investasi menjaga kewarasan berpikir di tengah fluktuasi harga harian. Dengan menuliskan alasan pembelian, skenario katalis, serta kondisi apa yang membuat Anda harus mengakui kesalahan dan menjual sebelum menyentuh tombol beli, Anda membangun perisai melawan bias emosional saat pasar panik maupun euforia.',
        ],
        technicalStack: [
          'src/pages/WorkspaceToolsPages.tsx',
          'src/components/reports/InstitutionalReportPrintPanel.tsx',
        ],
      },
      {
        id: 'bab-11-pengaturan-ai-multi-provider-jaringan-dan-backup',
        heading: '11.2 Pengaturan Mesin AI Multi-Provider, Diagnostik Jaringan dan Cloud Backup',
        paragraphs: [
          'Halaman Pengaturan bertindak sebagai panel kendali pribadi Anda atas perilaku aplikasi Wealth Management. Anda dapat menyesuaikan preferensi tema Morning Horizon terang atau Evening Horizon gelap, kepadatan tabel tampilan, metode akuntansi dasar biaya, tarif pajak dividen dan komisi broker, serta mengelola kode PIN keamanan aplikasi.',
          'Pada bagian Mesin AI dan Diagnostik Jaringan, aplikasi mendukung fleksibilitas tinggi melalui arsitektur AI multi-provider. Selain mesin bawaan Wealth Management Quant AI yang aktif otomatis tanpa kunci API, Anda dapat menghubungkan penyedia cloud terbuka atau lokal seperti Pollinations, Groq, OpenRouter, DeepSeek, OpenAI, maupun Ollama di komputer pribadi Anda lalu melakukan tes latensi secara langsung. Di bawahnya, panel Simpan Data dan Backup Cloud Google Drive memastikan seluruh isi aplikasi bisa disimpan ke berkas JSON lokal maupun disinkronkan ke folder cadangan pribadi di Google Drive Anda.',
        ],
        technicalStack: [
          'src/components/settings/SecurityAiNetworkPanels.tsx',
          'src/components/settings/GoogleDriveBackupPanel.tsx',
          'src/server/services/aiProviderService.ts',
        ],
      },
    ],
    keyTakeaway:
      'Pusat Laporan multi-format, Jurnal Investasi, pengaturan AI multi-provider yang fleksibel, serta Backup Cloud Google Drive menutup siklus operasional harian pengguna dengan rapi dan aman.',
  },
  {
    id: 'bab-12-system-atlas-ai-workflow-dan-uwsae',
    chapterNumber: 12,
    title: 'Bab 12 System Atlas, Arsitektur Workflow Berbasis AI dan UWSAE Audit Independen',
    subtitle: 'Memahami bagaimana aplikasi memetakan dirinya sendiri lintas dua puluh delapan modul utama, menyusun diagram alur otomatis berbasis AI, dan mengaudit kesehatannya melalui sepuluh mesin uji.',
    readingMinutes: 10,
    relatedRoute: '/system-audit',
    relatedRouteLabel: 'Buka System Audit UWSAE',
    keyTerms: [
      'System Atlas',
      'Change Impact Analysis',
      'AI Architecture Generator',
      'Mermaid Flow Diagram',
      'UWSAE Audit Engine',
      'Critical Risk Gate',
      'Zero Fabricated Results',
    ],
    leadQuote:
      'Perangkat lunak finansial yang matang tidak mengandalkan ingatan manusia untuk menjaga kualitasnya, melainkan memiliki peta kode yang hidup dan mesin penguji independen yang siap menolak rilis ketika menemukan cacat kritis.',
    sections: [
      {
        id: 'bab-12-system-atlas-dan-ai-workflow-generator',
        heading: '12.1 Wealth Management System Atlas dan Penjelasan Arsitektur oleh AI',
        paragraphs: [
          'Seiring bertumbuhnya jumlah fitur hingga puluhan modul dan ratusan file kode, mengetahui komponen mana terhubung ke tabel atau endpoint API mana menjadi tantangan besar. Halaman Wealth Management System Atlas memecahkan masalah ini lewat lima belas bagian inspeksi mulai dari Direktori Master seluruh dua puluh delapan modul beserta ratusan submodulnya, Penjelajah Modul, Peta Arsitektur sepuluh lapis, Alur Kerja end-to-end, Analis Dampak Perubahan dependensi, Registri API, Skema Database, Registri Model, Aliran Data, Keamanan, Infrastruktur, Pelacak Fitur, Pengujian, hingga Dokumentasi.',
          'Sementara itu, halaman Arsitektur dan Workflow melangkah satu tahap lebih hidup dengan memadukan enam diagram alur Mermaid statis yang dapat diperbesar maupun diunduh dalam format SVG dan PNG bersama Generator Penjelasan AI Arsitektur dan Workflow. Saat Anda memilih fokus sistem atau mengajukan pertanyaan tertentu, server mengumpulkan peta rute UI, router Express, mesin Python, dan tabel database nyata aplikasi ini lalu meminta model AI menyusun penjelasan naratif yang mengalir beserta diagram alur Mermaid terbaru sesuai isi aktual aplikasi saat itu.',
        ],
        technicalStack: [
          'src/pages/SystemAtlasPage.tsx',
          'src/lib/systemAtlasCatalog.ts',
          'src/pages/ArchitectureAndWorkflowsPage.tsx',
          'src/server/routes/architecture.ts',
          'src/components/architecture/MermaidDiagramCanvas.tsx',
        ],
      },
      {
        id: 'bab-12-sepuluh-mesin-uji-uwsae-dan-critical-gate',
        heading: '12.2 Universal Web System Audit Engine Sepuluh Mesin Uji dan Critical Risk Gate',
        paragraphs: [
          'Berbeda dengan dashboard pajangan yang selalu memamerkan warna hijau palsu, Universal Web System Audit Engine atau UWSAE di halaman System Audit benar-benar mengeksekusi pengujian nyata atas seluruh tubuh aplikasi secara bertahap dengan kendali Jeda, Lanjut, Hentikan, dan Uji Ulang Gagal. Mesin ini terdiri dari sepuluh penguji independen mulai dari pemindaian graf ketergantungan kode untuk mendeteksi impor rusak atau berputar, analisis kualitas kode, eksekusi unit test Python dan TypeScript serta input negatif API, pemeriksaan konektivitas Drizzle ORM dan kontrak JSON, hingga pemindaian celah keamanan OWASP dan CVE paket dependensi.',
          'Pada jalur pengujian pengalaman pengguna dan keandalan, modul performa menguji beban koneksi konkuren beserta ukuran bundle hasil kompilasi, modul aksesibilitas menyuntikkan pemindai axe-core ke dalam browser headless Chromium sungguhan untuk memastikan kepatuhan keterbacaan standar WCAG, modul kompatibilitas memeriksa enam ukuran layar dari ponsel sempit hingga desktop lebar guna mencegah teks meluber ke samping, modul keandalan menguji ketahanan terhadap input rusak, dan modul kesiapan rilis memeriksa artefak produksi.',
          'Setiap hasil dihitung menggunakan delapan bobot dimensi dan formula skor risiko Likelihood dikalikan Impact. Di puncak sistem berdiri Critical Risk Gate yang bertindak tegas sesuai prinsip Zero Fabricated Results. Jika ada satu saja temuan berstatus kritis atau dimensi keamanan serta fungsional jatuh di bawah ambang aman, gerbang akan otomatis memblokir status siap produksi walaupun skor rata-rata terlihat tinggi, lalu menyajikan rekomendasi lima bagian dari perbaikan cepat hingga perbaikan struktur jangka panjang dalam bahasa Indonesia yang jelas.',
        ],
        workflowSteps: [
          {
            step: 'Fase 1 Pemetaan Kode dan Graf Dependensi',
            detail: 'Memindai file TSX, TypeScript, dan Python serta memverifikasi tidak ada impor rusak atau ketergantungan melingkar.',
          },
          {
            step: 'Fase 2 Eksekusi Sepuluh Mesin Uji Nyata',
            detail: 'Menjalankan tes unit backend dan Python, uji beban API, audit keamanan CVE, dan pemeriksaan browser headless.',
          },
          {
            step: 'Fase 3 Penilaian Risiko dan Critical Risk Gate',
            detail: 'Membobot delapan dimensi kualitas dan memblokir status siap rilis bila ditemukan cacat kritis aktif.',
          },
          {
            step: 'Fase 4 Intelijen Perbaikan dan Riwayat Banding',
            detail: 'Menyajikan langkah perbaikan bertahap dan membandingkan skor audit antar sesi sebelum dan sesudah perbaikan.',
          },
        ],
        technicalStack: [
          'src/pages/SystemAuditEnginePage.tsx',
          'src/server/audit/auditCoordinator.ts',
          'src/server/audit/repoIntelligence.ts',
          'src/server/audit/functionalAndApiEngine.ts',
          'src/server/audit/securityAuditEngine.ts',
          'src/server/audit/scoringAndIntelligence.ts',
        ],
      },
    ],
    keyTakeaway:
      'System Atlas menjaga peta seluruh dua puluh delapan modul tetap terang benderang, Generator AI menyusun diagram alur hidup sesuai kondisi aktual kode, dan UWSAE menjadi penjaga mutu berbasis bukti nyata.',
  },
];
