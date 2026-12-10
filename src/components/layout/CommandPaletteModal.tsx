import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  RefreshCw,
  Bell,
  Settings,
  Sun,
  Moon,
  Sliders,
  Command,
  TrendingUp,
  Layers,
  Clock,
  X,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useDesktopUpdater } from '../../hooks/useDesktopUpdater.tsx';
import { formatIDR, formatPct } from '../../lib/finance.ts';
import { fuzzyMatchScore, type UiDensity } from '../../lib/uiPreferences.ts';

interface CommandItem {
  id: string;
  group: 'Emiten BEI' | 'Navigasi Halaman' | 'Aksi Terminal' | 'Portofolio';
  label: string;
  subtitle?: string;
  rightText?: string;
  rightTone?: 'positive' | 'negative' | 'neutral';
  keywords: string;
  onSelect: () => void;
}

const ROUTE_ITEMS: Array<{ to: string; label: string; subtitle: string; keywords: string }> = [
  { to: '/dashboard', label: 'Dasbor Utama', subtitle: 'Ringkasan ekuitas, widget & intelijen', keywords: 'dashboard home ringkasan' },
  { to: '/portfolio', label: 'Portofolio', subtitle: 'Manajemen portofolio, kas RDN & rebalancing', keywords: 'portfolio kelola' },
  {
    to: '/portfolio-simulation',
    label: 'Simulasi Portofolio Multi-Industri',
    subtitle: 'Blueprint 11 sektor & 19 industri BEI, stress test & terapkan',
    keywords: 'simulasi dummy multi industri sektor portofolio',
  },
  { to: '/holdings', label: 'Kepemilikan Saham', subtitle: 'Daftar posisi lot, avg cost & unrealized P/L', keywords: 'holdings posisi saham' },
  { to: '/transactions', label: 'Buku Besar Transaksi', subtitle: 'Riwayat beli, jual, dividen & mutasi kas', keywords: 'transactions ledger beli jual' },
  { to: '/markets', label: 'Pasar BEI', subtitle: 'IHSG, LQ45, heatmap & breadth pasar', keywords: 'market ihsg pasar bei' },
  { to: '/stocks', label: 'Daftar Emiten', subtitle: 'Katalog lengkap saham IDX & metrik valuasi', keywords: 'stocks emiten katalog' },
  { to: '/screener', label: 'Stock Screener', subtitle: 'Filter multi-faktor PER, PBV, ROE & teknikal', keywords: 'screener filter saham' },
  { to: '/dividends', label: 'Dividen & Aksi Korporasi', subtitle: 'Kalender cum-date, yield & riwayat dividen', keywords: 'dividend dividen aksi korporasi' },
  { to: '/sectors', label: 'Intelijen Sektor', subtitle: 'Rotasi sektor IDX-IC & distribusi return', keywords: 'sectors sektor rotasi' },
  {
    to: '/smart-money-lab',
    label: 'Smart Money & Catalyst Lab',
    subtitle: 'Bandarmology Proxy, Volume Anomaly, Broker/L2 Import, News Event Study & Riset 5-Level',
    keywords: 'smart money bandarmology proxy rvol broker flow l2 catalyst event study',
  },
  { to: '/research', label: 'Riset & AI Intelligence', subtitle: 'Laporan keuangan, analisis naratif & berita IDX', keywords: 'research ai laporan keuangan' },
  {
    to: '/research-workbench/overview',
    label: 'Institutional Research Workbench · Overview (20 Submodules)',
    subtitle: 'Universe cakupan riset BEI, pipeline 12-langkah & status persetujuan',
    keywords: 'institutional research workbench overview equity research pipeline',
  },
  {
    to: '/research-workbench/workspace',
    label: 'Institutional Research Workbench · Company Workspace',
    subtitle: 'Profile, Business Model, Segments, Earnings Quality, Football Field, Bull/Bear Debate & Decision Hub Handoff',
    keywords: 'research workbench company workspace football field thesis bull bear evidence version',
  },
  { to: '/valuation', label: 'Lab Valuasi (DCF & DDM)', subtitle: 'Intrinsic value, WACC, margin of safety', keywords: 'valuation dcf ddm valuasi' },
  { to: '/technical', label: 'Analisis Teknikal', subtitle: 'Candlestick, multi-ticker comparison, RSI & MACD', keywords: 'technical chart grafik indikator' },
  { to: '/risk', label: 'Analitik Risiko', subtitle: 'VaR 95/99%, CVaR, drawdown, stress test & beta', keywords: 'risk risiko var drawdown' },
  { to: '/backtest', label: 'Backtesting Strategi (Python)', subtitle: 'Simulasi walk-forward & Monte Carlo BEI', keywords: 'backtest python simulasi strategi' },
  { to: '/quant-lab', label: 'Lab Ekonometrika', subtitle: 'Black-Litterman, GARCH, regresi & eksperimen', keywords: 'quant lab kuantitatif faktor' },
  {
    to: '/quant-lab/physics-surge',
    label: 'Quantitative Lab · Physics Surge Prediction Engine',
    subtitle: 'Termodinamika energi pasar, criticality, entropy, Hurst, kalibrasi multi-horison & 12 strategi fisika',
    keywords: 'physics surge engine mci mspi thermodynamics criticality entropy hurst hawkes',
  },
  { to: '/quant-lab/backtesting', label: 'Quantitative Lab · Backtesting Engine', subtitle: 'Simulasi OHLCV v2, eksekusi next-bar, lot & biaya BEI', keywords: 'quant lab backtesting engine ohlcv' },
  { to: '/quant-lab/strategy-builder', label: 'Quantitative Lab · Strategy Builder', subtitle: 'Builder visual IF/AND/OR/NOT, flowchart & JSON DSL', keywords: 'strategy builder dsl flowchart aturan' },
  { to: '/quant-lab/strategy-library', label: 'Quantitative Lab · Strategy Library', subtitle: '10 template strategi institusional, kloning & bandingkan', keywords: 'strategy library template klon' },
  { to: '/quant-lab/market-data', label: 'Quantitative Lab · Market Data Explorer', subtitle: 'OHLCV historis, diagnostik kualitas & impor CSV', keywords: 'market data csv import ohlcv' },
  { to: '/quant-lab/indicators', label: 'Quantitative Lab · Technical Indicators', subtitle: '25 indikator teknikal, parameter & overlay chart', keywords: 'technical indicators supertrend rsi macd adx' },
  { to: '/quant-lab/optimization', label: 'Quantitative Lab · Strategy Optimization', subtitle: 'Grid, Random & Bayesian search + heatmap 2D', keywords: 'optimization grid bayesian heatmap' },
  { to: '/quant-lab/walk-forward', label: 'Quantitative Lab · Walk-Forward Analysis', subtitle: 'Rolling & expanding IS/Val/OOS & risiko overfitting', keywords: 'walk forward overfitting oos' },
  { to: '/quant-lab/monte-carlo', label: 'Quantitative Lab · Monte Carlo Simulation', subtitle: '1.000-10.000 bootstrap fan chart & Risk of Ruin', keywords: 'monte carlo bootstrap ruin' },
  { to: '/quant-lab/portfolio', label: 'Quantitative Lab · Portfolio Backtesting', subtitle: 'Equal Weight, Risk Parity, Vol Targeting & korelasi', keywords: 'portfolio backtesting risk parity korelasi' },
  { to: '/quant-lab/trade-journal', label: 'Quantitative Lab · Trade Journal', subtitle: 'Paired trades, MAE/MFE, R-multiple & inspeksi chart', keywords: 'trade journal paired trades r-multiple' },
  { to: '/quant-lab/performance', label: 'Quantitative Lab · Performance Analytics', subtitle: 'Monthly heatmap, annual attribution & rolling Sharpe', keywords: 'performance analytics heatmap rolling sharpe' },
  { to: '/quant-lab/risk', label: 'Quantitative Lab · Risk Analysis', subtitle: 'Underwater drawdown, VaR/CVaR, HHI & likuiditas BEI', keywords: 'risk analysis drawdown var cvar' },
  { to: '/derivatives-bonds', label: 'Obligasi & Derivatif', subtitle: 'Kalkulator YTM SBN, durasi & opsi Black-Scholes', keywords: 'bonds obligasi sbn derivatif' },
  { to: '/academy', label: 'Lab Akademik', subtitle: 'Laboratorium ekonometrika & simulasi interaktif', keywords: 'academy akademik' },
  { to: '/learning', label: 'Modul Pembelajaran & Buku Ajar Sistem', subtitle: 'Buku ajar ribuan kata alur kerja & logika web, kurikulum 12 modul, teori & latihan BEI', keywords: 'learning modul dokumentasi belajar buku ajar textbook workflow logika sistem' },
  { to: '/watchlists', label: 'Watchlist & Smart Alerts', subtitle: 'Pantauan saham & aturan notifikasi otomatis', keywords: 'watchlist alert pantauan' },
  { to: '/journal', label: 'Jurnal Investasi', subtitle: 'Tesis investasi & catatan post-mortem', keywords: 'journal jurnal tesis' },
  { to: '/reports', label: 'Pusat Laporan (PDF/Excel/CSV)', subtitle: 'Ekspor laporan portofolio institusional', keywords: 'reports pdf excel csv ekspor' },
  { to: '/data-center', label: 'Operasi Data & Kesehatan Sistem', subtitle: 'Provider BEI, sync job & kualitas universe', keywords: 'data center sync health kualitas' },
  {
    to: '/data-intelligence/overview',
    label: 'Institutional Data Intelligence Center (17 Submodules)',
    subtitle: 'Data Registry, Quality Quarantine Gate, Corporate Actions, PiT Time-Travel, Lineage, Freshness & DR Backup',
    keywords: 'institutional data intelligence governance quality quarantine point in time pit lineage backup recovery rbac',
  },
  { to: '/system-audit', label: 'Universal Web System Audit Engine (UWSAE)', subtitle: 'Audit teknis otomatis: arsitektur, keamanan OWASP/CVE, performa, WCAG & kompatibilitas', keywords: 'audit uwsae security owasp wcag performance quality' },
  {
    to: '/system-atlas',
    label: 'WealthRio System Atlas (Master Architecture & Registry)',
    subtitle: '28 Modul, 10 Lapisan Arsitektur, 10 Workflows WF-001..010, Change Impact, API, DB ERD & Governance',
    keywords: 'system atlas registry architecture workflow dependency graph impact api database erd model governance security',
  },
  {
    to: '/architecture-workflows',
    label: 'Arsitektur, Mermaid Workflows & Infografis Stack',
    subtitle: 'Diagram Mermaid (Portfolio, Quant Backtest, Smart Money), Infografis React-Python-Firestore & 8 Blueprint 16:9',
    keywords: 'workflow framework architecture mermaid diagram infografis portfolio quant smart money firestore react python',
  },
  { to: '/decision-hub', label: 'Decision Workspace & Attribution Ledger (M01 & M05)', subtitle: '8-Step Evidence, 8 Alternatif, Immutable Snapshot & Scorecard 7-Dimensi', keywords: 'decision intelligence workspace ledger attribution scorecard committee' },
  { to: '/digital-twin', label: 'Advanced Digital Twin & Scenario Intelligence (M02)', subtitle: 'Kembaran digital 7 entitas, Base/Bull/Bear/Stress & Tornado Sensitivity', keywords: 'digital twin scenario shock stress tornado' },
  { to: '/knowledge-graph', label: 'Investment Knowledge Graph Temporal (M03)', subtitle: '19 tipe entitas, 22 relasi, validitas temporal & multi-hop BFS', keywords: 'knowledge graph temporal multi hop relasi' },
  { to: '/research-assistant', label: 'Autonomous Research Assistant & Firewall (M04)', subtitle: '7 agen berbatas, 10 template, laporan 15-bagian & prompt firewall', keywords: 'research assistant ai autonomous 15 section firewall' },
  { to: '/risk-surveillance', label: 'Predictive Risk Surveillance & Governance (M06)', subtitle: '6 kategori risiko, 4 detektor anomali, drawdown probabilistik & false-positive', keywords: 'risk surveillance anomaly ewma mad zscore early warning' },
  { to: '/model-registry', label: 'Model Risk Management & Registry (M07)', subtitle: '18 model terversi, 16-section Model Cards & Validation Engine', keywords: 'model risk management registry model card validation lifecycle' },
  { to: '/learning-feedback', label: 'Orkestrasi Lintas Modul & Learning Loop (M09 & M10)', subtitle: 'Pipeline 5-tahap & antrean persetujuan perbaikan riset manusia', keywords: 'orchestration continuous learning feedback approval' },
  { to: '/settings', label: 'Pengaturan Terminal', subtitle: 'Tampilan, kepadatan, grafik, notifikasi & akun', keywords: 'settings pengaturan density tema' },
];

export function CommandPaletteModal({
  open,
  onClose,
  onOpenNotifications,
}: {
  open: boolean;
  onClose: () => void;
  onOpenNotifications: () => void;
}) {
  const navigate = useNavigate();
  const {
    stocks,
    portfolios,
    setActivePortfolioId,
    workspaceUser,
    theme,
    toggleTheme,
    uiPreferences,
    updateUiPreferences,
    syncLiveMarket,
  } = useTerminal();
  const { appVersion, openUpdateCenter, checkForUpdates } = useDesktopUpdater();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recentStorageKey = `wt_recent_cmd_${workspaceUser.id}`;

  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(recentStorageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(recentStorageKey);
      setRecentIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setRecentIds([]);
    }
  }, [recentStorageKey]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const recordRecent = (id: string) => {
    const next = [id, ...recentIds.filter((r) => r !== id)].slice(0, 6);
    setRecentIds(next);
    try {
      localStorage.setItem(recentStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    for (const r of ROUTE_ITEMS) {
      items.push({
        id: `route:${r.to}`,
        group: 'Navigasi Halaman',
        label: r.label,
        subtitle: r.subtitle,
        rightText: r.to,
        keywords: `${r.label} ${r.subtitle} ${r.keywords} ${r.to}`,
        onSelect: () => navigate(r.to),
      });
    }

    const densityOrder: UiDensity[] = ['compact', 'default', 'comfortable'];
    const currentDensity = uiPreferences.interface.density;
    const nextDensity = densityOrder[(densityOrder.indexOf(currentDensity) + 1) % densityOrder.length];

    items.push(
      {
        id: 'action:sync',
        group: 'Aksi Terminal',
        label: 'Sinkronkan Data Live BEI (.JK)',
        subtitle: 'Ambil harga terbaru seluruh emiten & perbarui alert',
        keywords: 'sync live market yahoo idx segarkan',
        onSelect: () => {
          void syncLiveMarket();
        },
      },
      {
        id: 'action:notifications',
        group: 'Aksi Terminal',
        label: 'Buka Pusat Notifikasi & Smart Alerts',
        subtitle: 'Lihat sinyal pasar, portofolio, teknikal & sistem',
        keywords: 'notifikasi alerts bell lonceng',
        onSelect: () => onOpenNotifications(),
      },
      {
        id: 'action:density',
        group: 'Aksi Terminal',
        label: `Ubah Kepadatan UI (${currentDensity.toUpperCase()} -> ${nextDensity.toUpperCase()})`,
        subtitle: 'Cycle antara Compact, Default, dan Comfortable',
        keywords: 'density compact default comfortable kepadatan ui',
        onSelect: () => {
          void updateUiPreferences((prev) => ({
            ...prev,
            interface: { ...prev.interface, density: nextDensity },
          }));
        },
      },
      {
        id: 'action:theme',
        group: 'Aksi Terminal',
        label: `Ganti Tema (${theme === 'dark' ? 'Light Mode' : 'Dark Mode Institusional'})`,
        subtitle: 'Ubah skema warna gelap atau terang',
        keywords: 'theme dark light mode tema',
        onSelect: () => toggleTheme(),
      },
      {
        id: 'action:surface',
        group: 'Aksi Terminal',
        label: `Ganti Gaya Surface (${uiPreferences.interface.surfaceStyle === 'terminal' ? 'Glass & Grain' : 'Terminal Matte'})`,
        subtitle: 'Pilih tampilan panel solid institusional atau glass',
        keywords: 'surface glass grain matte terminal',
        onSelect: () => {
          void updateUiPreferences((prev) => ({
            ...prev,
            interface: {
              ...prev.interface,
              surfaceStyle: prev.interface.surfaceStyle === 'terminal' ? 'glass' : 'terminal',
            },
          }));
        },
      },
      {
        id: 'action:update-center',
        group: 'Aksi Terminal',
        label: `Update Center — Check for Updates (v${appVersion})`,
        subtitle: 'Periksa pembaruan aplikasi desktop dari GitHub Releases',
        keywords: 'update check pembaruan versi github release desktop',
        onSelect: () => {
          openUpdateCenter('updates');
          void checkForUpdates();
        },
      },
      {
        id: 'action:about-app',
        group: 'Aksi Terminal',
        label: `About WealthRio Desktop (v${appVersion})`,
        subtitle: 'Informasi versi, runtime Electron, lokasi data lokal & changelog',
        keywords: 'about tentang versi version build changelog desktop',
        onSelect: () => openUpdateCenter('about'),
      }
    );

    for (const p of portfolios) {
      items.push({
        id: `portfolio:${p.id}`,
        group: 'Portofolio',
        label: `Aktifkan Portofolio: ${p.name}`,
        subtitle: `${p.strategyType} · ${p.costBasisMethod}`,
        keywords: `portfolio portofolio ${p.name} ${p.strategyType}`,
        onSelect: () => {
          setActivePortfolioId(p.id);
          navigate(`/portfolio/${p.id}`);
        },
      });
    }

    for (const s of stocks) {
      items.push({
        id: `stock:${s.symbol}`,
        group: 'Emiten BEI',
        label: `${s.symbol} — ${s.name}`,
        subtitle: `${s.sectorName} · ${formatIDR(s.close)}`,
        rightText: formatPct(s.changePct),
        rightTone: s.changePct > 0 ? 'positive' : s.changePct < 0 ? 'negative' : 'neutral',
        keywords: `${s.symbol} ${s.name} ${s.sectorName} ${s.industryName}`,
        onSelect: () => navigate(`/stocks/${s.symbol}`),
      });
    }

    return items;
  }, [
    stocks,
    portfolios,
    uiPreferences.interface.density,
    uiPreferences.interface.surfaceStyle,
    theme,
    navigate,
    syncLiveMarket,
    onOpenNotifications,
    updateUiPreferences,
    toggleTheme,
    setActivePortfolioId,
    appVersion,
    openUpdateCenter,
    checkForUpdates,
  ]);

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const recentSet = new Set(recentIds);
      const recentMatches = recentIds
        .map((id) => allItems.find((it) => it.id === id))
        .filter((x): x is CommandItem => Boolean(x));
      const defaults = allItems
        .filter((it) => !recentSet.has(it.id) && (it.group !== 'Emiten BEI' || stocks.slice(0, 5).some((s) => it.id === `stock:${s.symbol}`)))
        .slice(0, 12);
      return [...recentMatches, ...defaults].slice(0, 14);
    }

    return allItems
      .map((item) => ({
        item,
        score: Math.max(fuzzyMatchScore(q, item.label), fuzzyMatchScore(q, item.keywords) * 0.9),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 16)
      .map((x) => x.item);
  }, [query, allItems, recentIds, stocks]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const executeItem = (item: CommandItem) => {
    recordRecent(item.id);
    item.onSelect();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length === 0 ? 0 : (prev - 1 + results.length) % results.length));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      executeItem(results[selectedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] px-3 sm:px-4 bg-black/65 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Center Terminal"
      data-testid="command-palette-modal"
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[var(--wt-border-strong)] bg-[var(--wt-navy)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-[var(--wt-border)]">
          <Search className="w-4 h-4 text-[var(--wt-blue)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Cari saham BEI, buka halaman, atau jalankan perintah..."
            className="flex-1 bg-transparent text-xs sm:text-sm text-[var(--wt-text)] placeholder:text-[var(--wt-muted)] focus:outline-none"
            data-testid="command-palette-input"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup command palette"
            className="p-1 rounded text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[var(--wt-border)]/60">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--wt-muted)]">
              Tidak ada perintah atau emiten yang cocok dengan &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const selected = idx === selectedIndex;
              const isRecent = !query.trim() && recentIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                    selected ? 'bg-[var(--wt-blue)]/15' : 'hover:bg-[var(--wt-elevated)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] flex items-center justify-center shrink-0 text-[var(--wt-muted)]">
                      {isRecent ? (
                        <Clock className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                      ) : item.group === 'Emiten BEI' ? (
                        <TrendingUp className="w-3.5 h-3.5" />
                      ) : item.group === 'Aksi Terminal' ? (
                        item.id.includes('sync') ? (
                          <RefreshCw className="w-3.5 h-3.5" />
                        ) : item.id.includes('notifications') ? (
                          <Bell className="w-3.5 h-3.5" />
                        ) : item.id.includes('theme') ? (
                          theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />
                        ) : (
                          <Sliders className="w-3.5 h-3.5" />
                        )
                      ) : item.group === 'Portofolio' ? (
                        <Layers className="w-3.5 h-3.5" />
                      ) : (
                        <Settings className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[var(--wt-text)] truncate">
                          {item.label}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--wt-muted)] shrink-0">
                          {isRecent ? 'Terbaru' : item.group}
                        </span>
                      </div>
                      {item.subtitle && (
                        <div className="text-[10.5px] text-[var(--wt-muted)] truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.rightText && (
                      <span
                        className={`font-mono text-[11px] tabular-nums font-medium ${
                          item.rightTone === 'positive'
                            ? 'text-[#166534] dark:text-[#22C55E]'
                            : item.rightTone === 'negative'
                              ? 'text-[#B91C1C] dark:text-[#F87171]'
                              : 'text-[var(--wt-muted)]'
                        }`}
                      >
                        {item.rightText}
                      </span>
                    )}
                    <ArrowRight className={`w-3.5 h-3.5 ${selected ? 'text-[var(--wt-blue)]' : 'text-[var(--wt-muted)] opacity-50'}`} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-[var(--wt-border)] bg-[var(--wt-bg)] flex items-center justify-between text-[10px] font-mono text-[var(--wt-muted)]">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigasi</span>
            <span>↵ Pilih</span>
            <span>Esc Tutup</span>
          </div>
          <div className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" />
            <span>K</span>
          </div>
        </div>
      </div>
    </div>
  );
}
