import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  Layers,
  ArrowLeftRight,
  Globe,
  Building2,
  Filter,
  Sparkles,
  Calculator,
  CandlestickChart,
  Coins,
  PieChart,
  ShieldAlert,
  FlaskConical,
  Sigma,
  Landmark,
  GraduationCap,
  BookOpenCheck,
  Bookmark,
  BookOpen,
  FileSpreadsheet,
  Database,
  Settings,
  Search,
  Sun,
  Moon,
  User,
  UserPlus,
  Check,
  ChevronDown,
  Pencil,
  Trash2,
  Copy,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Info,
  RefreshCw,
  Bell,
  Command,
  Sliders,
  Activity,
  GitBranch,
  Library,
  Grid,
  Shuffle,
  ClipboardList,
  BarChart3,
  Compass,
  Radar,
  Zap,
  ShieldCheck,
  Workflow,
  Network,
  Cpu,
  Boxes,
  Bot,
  Download,
  Lock,
  CloudUpload,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useSecurity } from '../../context/SecurityContext.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import {
  computeMarketStripSnapshot,
  formatCompactVolume,
  useDebouncedValue,
} from '../../lib/responsiveTerminal.ts';
import type { UiDensity } from '../../lib/uiPreferences.ts';
import { CommandPaletteModal } from './CommandPaletteModal.tsx';
import { NotificationDrawer } from './NotificationDrawer.tsx';
import { SystemHealthControl } from './SystemHealthControl.tsx';
import { EngineStatusIndicator } from './EngineStatusIndicator.tsx';
import { useEngineStatus } from '../../hooks/useEngineStatus.ts';
import { useDesktopUpdater } from '../../hooks/useDesktopUpdater.tsx';
import { DesktopBridge } from '../desktop/DesktopBridge.tsx';
import { SaveBackupModal } from '../settings/SaveBackupModal.tsx';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Ringkasan & Portofolio',
    items: [
      { to: '/dashboard', label: 'Dasbor', icon: LayoutDashboard },
      { to: '/portfolio', label: 'Portofolio', icon: Briefcase },
      { to: '/portfolio-simulation', label: 'Simulasi Multi-Industri', icon: PieChart },
      { to: '/holdings', label: 'Kepemilikan', icon: Layers },
      { to: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Pasar & Emiten BEI',
    items: [
      { to: '/markets', label: 'Pasar BEI', icon: Globe },
      { to: '/stocks', label: 'Daftar Saham', icon: Building2 },
      { to: '/screener', label: 'Screener', icon: Filter },
      { to: '/dividends', label: 'Dividen & Aksi', icon: Coins },
      { to: '/sectors', label: 'Intelijen Sektor', icon: PieChart },
    ],
  },
  {
    label: 'Riset & Kuantitatif',
    items: [
      { to: '/smart-money-lab', label: 'Smart Money Lab', icon: Radar },
      { to: '/research', label: 'Riset & AI', icon: Sparkles },
      { to: '/valuation', label: 'Lab Valuasi', icon: Calculator },
      { to: '/technical', label: 'Analisis Teknikal', icon: CandlestickChart },
      { to: '/risk', label: 'Analitik Risiko', icon: ShieldAlert },
      { to: '/backtest', label: 'Backtesting', icon: FlaskConical },
      { to: '/quant-lab', label: 'Lab Ekonometrika', icon: Sigma },
      { to: '/derivatives-bonds', label: 'Obligasi & Derivatif', icon: Landmark },
      { to: '/academy', label: 'Lab Akademik', icon: GraduationCap },
      { to: '/learning', label: 'Modul Pembelajaran', icon: BookOpenCheck },
    ],
  },
  {
    label: 'Intelijen Keputusan (Phase 3)',
    items: [
      { to: '/decision-hub', label: 'Decision Workspace & Ledger', icon: Network },
      { to: '/digital-twin', label: 'Digital Twin & Skenario', icon: Boxes },
      { to: '/knowledge-graph', label: 'Knowledge Graph Temporal', icon: GitBranch },
      { to: '/research-assistant', label: 'Asisten Riset Otonom', icon: Bot },
      { to: '/risk-surveillance', label: 'Risk Surveillance & Alert', icon: ShieldAlert },
      { to: '/model-registry', label: 'Model Risk & Registry', icon: Cpu },
      { to: '/learning-feedback', label: 'Orkestrasi & Learning Loop', icon: Workflow },
    ],
  },
  {
    label: 'Quantitative Lab',
    items: [
      { to: '/quant-lab/physics-surge', label: 'Physics Surge Engine', icon: Zap },
      { to: '/quant-lab/backtesting', label: 'Backtesting Engine', icon: Activity },
      { to: '/quant-lab/strategy-builder', label: 'Strategy Builder', icon: GitBranch },
      { to: '/quant-lab/strategy-library', label: 'Strategy Library', icon: Library },
      { to: '/quant-lab/experiments', label: 'Compare & Stress', icon: Layers },
      { to: '/quant-lab/market-regime', label: 'Market Regime', icon: Compass },
      { to: '/quant-lab/market-data', label: 'Market Data', icon: Database },
      { to: '/quant-lab/indicators', label: 'Technical Indicators', icon: Sliders },
      { to: '/quant-lab/optimization', label: 'Optimization', icon: Grid },
      { to: '/quant-lab/walk-forward', label: 'Walk-Forward', icon: ArrowLeftRight },
      { to: '/quant-lab/monte-carlo', label: 'Monte Carlo', icon: Shuffle },
      { to: '/quant-lab/portfolio', label: 'Portfolio Backtest', icon: PieChart },
      { to: '/quant-lab/trade-journal', label: 'Trade Journal', icon: ClipboardList },
      { to: '/quant-lab/performance', label: 'Performance', icon: BarChart3 },
      { to: '/quant-lab/risk', label: 'Risk Analysis', icon: ShieldAlert },
    ],
  },
  {
    label: 'INSTITUTIONAL DATA INTELLIGENCE CENTER',
    items: [
      { to: '/data-intelligence/overview', label: '01 Data Operations Overview', icon: Activity },
      { to: '/data-intelligence/sources', label: '02 Data Source Registry', icon: Database },
      { to: '/data-intelligence/providers', label: '03 Market Data Provider Management', icon: Globe },
      { to: '/data-intelligence/financial-statements', label: '04 Financial Statement Repository', icon: FileSpreadsheet },
      { to: '/data-intelligence/historical-ohlcv', label: '05 Historical OHLCV Repository', icon: CandlestickChart },
      { to: '/data-intelligence/intraday', label: '06 Intraday Data Repository', icon: Zap },
      { to: '/data-intelligence/corporate-actions', label: '07 Corporate Action Adjustment Engine', icon: Coins },
      { to: '/data-intelligence/normalization', label: '08 Data Normalization Engine', icon: Sliders },
      { to: '/data-intelligence/quality', label: '09 Data Quality & Validation', icon: ShieldCheck },
      { to: '/data-intelligence/reconciliation', label: '10 Data Reconciliation Center', icon: ArrowLeftRight },
      { to: '/data-intelligence/point-in-time', label: '11 Point-in-Time Data Management', icon: Compass },
      { to: '/data-intelligence/lineage', label: '12 Data Lineage & Provenance', icon: GitBranch },
      { to: '/data-intelligence/freshness', label: '13 Data Freshness Monitoring', icon: RefreshCw },
      { to: '/data-intelligence/revisions', label: '14 Data Revision History', icon: ClipboardList },
      { to: '/data-intelligence/import-export', label: '15 Data Import & Export', icon: Shuffle },
      { to: '/data-intelligence/backup-recovery', label: '16 Data Backup & Recovery', icon: Boxes },
      { to: '/data-intelligence/access-governance', label: '17 Data Access Governance', icon: ShieldAlert },
    ],
  },
  {
    label: 'INSTITUTIONAL RESEARCH WORKBENCH',
    items: [
      { to: '/research-workbench/overview', label: '01 Research Overview', icon: Activity },
      { to: '/research-workbench/workspace', label: '02 Company Workspace', icon: Sparkles },
      { to: '/research-workbench/profile', label: '03 Company Profile', icon: Building2 },
      { to: '/research-workbench/business-model', label: '04 Business Model', icon: Briefcase },
      { to: '/research-workbench/segments', label: '05 Segment Analysis', icon: PieChart },
      { to: '/research-workbench/industry-peers', label: '06 Industry & Peers', icon: Globe },
      { to: '/research-workbench/governance', label: '07 Governance', icon: ShieldCheck },
      { to: '/research-workbench/financials', label: '08 Financial Statements', icon: FileSpreadsheet },
      { to: '/research-workbench/earnings-quality', label: '09 Earnings Quality', icon: ShieldAlert },
      { to: '/research-workbench/fundamental-score', label: '10 Fundamental Score', icon: BarChart3 },
      { to: '/research-workbench/forecasting', label: '11 Forecasting', icon: Layers },
      { to: '/research-workbench/valuation', label: '12 Valuation Modeling', icon: Calculator },
      { to: '/research-workbench/scenarios', label: '13 Scenario & Sensitivity', icon: Sliders },
      { to: '/research-workbench/thesis', label: '14 Investment Thesis', icon: BookOpen },
      { to: '/research-workbench/debate', label: '15 Bull/Bear Debate', icon: ArrowLeftRight },
      { to: '/research-workbench/evidence', label: '16 Evidence Manager', icon: CheckCircle2 },
      { to: '/research-workbench/catalysts-risks', label: '17 Catalysts & Risks', icon: Zap },
      { to: '/research-workbench/versions', label: '18 Version Control', icon: GitBranch },
      { to: '/research-workbench/report', label: '19 Analyst Report', icon: BookOpenCheck },
      { to: '/research-workbench/archive', label: '20 History & Archive', icon: Database },
    ],
  },
  {
    label: 'Arsitektur & Sistem',
    items: [
      { to: '/system-atlas', label: 'Wealth Management System Atlas', icon: Layers },
      { to: '/architecture-workflows', label: 'Arsitektur & Workflow', icon: Workflow },
    ],
  },
  {
    label: 'Alat & Operasi',
    items: [
      { to: '/watchlists', label: 'Watchlist & Alert', icon: Bookmark },
      { to: '/journal', label: 'Jurnal Investasi', icon: BookOpen },
      { to: '/reports', label: 'Pusat Laporan', icon: FileSpreadsheet },
      { to: '/data-center', label: 'Operasi Data', icon: Database },
      { to: '/system-audit', label: 'System Audit (UWSAE)', icon: ShieldCheck },
      { to: '/settings', label: 'Pengaturan', icon: Settings },
    ],
  },
];

const MOBILE_PRIMARY_ROUTES = new Set(['/dashboard', '/markets', '/watchlists', '/portfolio']);

export function TerminalShell({ children }: { children: React.ReactNode }) {
  const {
    theme,
    toggleTheme,
    workspaceUser,
    workspaceUsers,
    switchWorkspaceUser,
    createWorkspaceUser,
    renameWorkspaceUser,
    deleteWorkspaceUser,
    notify,
    stocks,
    portfolios,
    activePortfolio,
    activePortfolioId,
    setActivePortfolioId,
    authLoading,
    overview,
    syncingLive,
    syncLiveMarket,
    lastSyncedAt,
    toasts,
    dismissToast,
    uiPreferences,
    updateUiPreferences,
    unreadNotificationCount,
  } = useTerminal();

  const navigate = useNavigate();
  const location = useLocation();
  const engineStatus = useEngineStatus(45_000);
  const { appVersion, updateState, openUpdateCenter } = useDesktopUpdater();
  const { status: pinStatus, lockApp } = useSecurity();
  const hasPendingUpdate = updateState.status === 'available' || updateState.status === 'downloaded';
  const collapsed = uiPreferences.interface.sidebarCollapsed;
  const setCollapsed = (nextOrUpdater: boolean | ((prev: boolean) => boolean)) => {
    void updateUiPreferences((prev) => ({
      ...prev,
      interface: {
        ...prev.interface,
        sidebarCollapsed:
          typeof nextOrUpdater === 'function'
            ? nextOrUpdater(prev.interface.sidebarCollapsed)
            : nextOrUpdater,
      },
    }));
  };

  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [navFilter, setNavFilter] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () =>
      new Set([
        'Ringkasan & Portofolio',
        'Pasar & Emiten BEI',
        'Riset & Kuantitatif',
        'Alat & Operasi',
      ])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 140);
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newPortfolioName, setNewPortfolioName] = useState('');
  const [newInitialCash, setNewInitialCash] = useState('');
  const [newUserId, setNewUserId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingUserName, setEditingUserName] = useState('');
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const userMenuWrapRef = useRef<HTMLDivElement | null>(null);

  const activeNavMeta = useMemo(() => {
    for (const grp of NAV_GROUPS) {
      const hit = grp.items.find(
        (it) => location.pathname === it.to || location.pathname.startsWith(`${it.to}/`)
      );
      if (hit) return { groupLabel: grp.label, itemLabel: hit.label };
    }
    return { groupLabel: 'Ringkasan & Portofolio', itemLabel: 'Dasbor' };
  }, [location.pathname]);

  useEffect(() => {
    setExpandedGroups((prev) => {
      if (prev.has(activeNavMeta.groupLabel)) return prev;
      const next = new Set(prev);
      next.add(activeNavMeta.groupLabel);
      return next;
    });
  }, [activeNavMeta.groupLabel]);

  const toggleNavGroup = (label: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const filteredNavGroups = useMemo(() => {
    const q = navFilter.trim().toLowerCase();
    if (!q) return NAV_GROUPS;
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          g.label.toLowerCase().includes(q) ||
          it.to.toLowerCase().includes(q)
      ),
    })).filter((g) => g.items.length > 0);
  }, [navFilter]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'wt:navigate' && typeof ev.data.route === 'string') {
        navigate(ev.data.route);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [navigate]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (authLoading || portfolios.length === 0) return;
    if (!location.pathname.startsWith('/portfolio/')) return;
    const routeId = location.pathname.slice('/portfolio/'.length).split('/')[0];
    if (routeId && !portfolios.some((p) => p.id === routeId)) {
      const targetId = activePortfolio?.id ?? portfolios[0].id;
      navigate(`/portfolio/${targetId}`, { replace: true });
    }
  }, [workspaceUser.id, portfolios, activePortfolio?.id, authLoading, location.pathname, navigate]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (userMenuWrapRef.current && !userMenuWrapRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
        setEditingUserId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return stocks.slice(0, 6);
    return stocks
      .filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sectorName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [debouncedSearch, stocks]);

  const ihsg = overview?.indices.find((i) => i.symbol === '^JKSE');
  const marketStrip = useMemo(
    () => computeMarketStripSnapshot(overview, stocks),
    [overview, stocks]
  );

  const syncedTimeShort = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      })
    : null;

  const isSecondaryMobileRoute = !MOBILE_PRIMARY_ROUTES.has(location.pathname);

  const userInitial = (workspaceUser.name || 'U').trim().charAt(0).toUpperCase();

  const surfaceStyle = uiPreferences.interface.surfaceStyle;
  const density = uiPreferences.interface.density;

  const toggleSurfaceFx = () => {
    void updateUiPreferences((prev) => ({
      ...prev,
      interface: {
        ...prev.interface,
        surfaceStyle: prev.interface.surfaceStyle === 'glass' ? 'terminal' : 'glass',
      },
    }));
  };

  const cycleDensity = () => {
    const order: UiDensity[] = ['compact', 'default', 'comfortable'];
    const next = order[(order.indexOf(density) + 1) % order.length];
    void updateUiPreferences((prev) => ({
      ...prev,
      interface: { ...prev.interface, density: next },
    }));
  };

  return (
    <div
      className={`wt-dvh-shell wt-ambient-canvas flex text-[var(--wt-text)] ${
        surfaceStyle === 'terminal' ? 'wt-fx-matte' : ''
      }`}
    >
      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[1px] lg:hidden transition-opacity duration-150"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* OpenUI5 / SAP Fiori SideNavigation (Desktop) + Slide Drawer (Mobile) */}
      <aside
        className={`print:hidden fixed lg:sticky top-0 left-0 z-50 h-[100dvh] flex flex-col bg-[var(--wt-navy)] border-r border-[var(--wt-border)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] wt-safe-top wt-safe-bottom ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'w-[68px]' : 'w-[244px]'} shrink-0`}
        aria-label="Navigasi Utama"
      >
        {/* SAP Fiori Brand Header */}
        <div className="h-[52px] px-3.5 flex items-center justify-between border-b border-[var(--wt-border)] shrink-0">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
            aria-label="Wealth Management Beranda"
          >
            <div className="w-8 h-8 rounded-lg bg-[#0070F2] shadow-xs flex items-center justify-center shrink-0">
              <span className="font-heading font-bold text-xs tracking-tight text-white">WM</span>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-heading font-semibold text-[13.5px] leading-tight tracking-tight text-[var(--wt-text)] truncate">
                  Wealth Management
                </div>
                <div className="text-[10px] text-[var(--wt-muted)] truncate">
                  Created by Rio Pratama
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas bilah sisi' : 'Ciutkan bilah sisi'}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] hover:border-[var(--wt-blue)] hover:bg-[var(--wt-elevated)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu navigasi"
            className="lg:hidden min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[var(--wt-muted)] hover:bg-[var(--wt-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Portfolio Switcher inside Drawer */}
        {!collapsed && portfolios.length > 0 && (
          <div className="sm:hidden px-3 py-2 border-b border-[var(--wt-border)] bg-[var(--wt-elevated)]">
            <label htmlFor="mobile-portfolio-select" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
              Portofolio Aktif
            </label>
            <select
              id="mobile-portfolio-select"
              value={activePortfolioId}
              onChange={(e) => setActivePortfolioId(e.target.value)}
              className="wt-select w-full !h-9"
            >
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* IHSG Live Benchmark Micro-Tile inside SideNavigation */}
        {!collapsed && ihsg && (
          <div className="px-3.5 py-2.5 border-b border-[var(--wt-border)] bg-[var(--wt-elevated)]/65">
            <div className="flex items-center justify-between text-[10.5px] gap-1">
              <span className="font-semibold text-[var(--wt-muted)]">IHSG (^JKSE)</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    ihsg.changePct >= 0 ? 'text-[var(--wt-positive)]' : 'text-[var(--wt-negative)]'
                  }`}
                >
                  {formatPct(ihsg.changePct)}
                </span>
                <button
                  type="button"
                  onClick={() => syncLiveMarket()}
                  disabled={syncingLive}
                  aria-label="Sinkronkan data live BEI"
                  title="Sinkronkan harga live IHSG & saham BEI"
                  className="p-1 rounded-md text-[var(--wt-muted)] hover:text-[var(--wt-blue)] disabled:opacity-50 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between mt-0.5">
              <span className="font-mono tabular-nums text-[13.5px] font-bold text-[var(--wt-text)]">
                {ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })}
              </span>
              <span className="font-mono tabular-nums text-[10px] text-[var(--wt-muted)]">
                {ihsg.priceDate ?? '—'}
              </span>
            </div>
          </div>
        )}

        {/* Sidebar Quick Module Filter (OpenUI5 SideNavigation Search) */}
        {!collapsed && (
          <div className="px-2.5 pt-2.5 pb-1.5 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Filter menu modul..."
                aria-label="Filter menu navigasi modul"
                className="wt-input w-full !h-7.5 pl-8 pr-6 text-[11px]"
              />
              {navFilter && (
                <button
                  type="button"
                  onClick={() => setNavFilter('')}
                  aria-label="Hapus filter menu"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Collapsible OpenUI5 Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-1.5">
          {filteredNavGroups.map((group) => {
            const isSearching = navFilter.trim().length > 0;
            const isOpen = collapsed || isSearching || expandedGroups.has(group.label);
            return (
              <div key={group.label} className="space-y-0.5">
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => toggleNavGroup(group.label)}
                    aria-expanded={isOpen}
                    className="w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-1.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--wt-muted)] hover:text-[var(--wt-text)] hover:bg-[var(--wt-elevated)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
                  >
                    <span className="truncate text-left">{group.label}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <span className="px-1.5 py-0.2 rounded-full bg-[var(--wt-elevated)] text-[9.5px] font-mono tabular-nums text-[var(--wt-muted)]">
                        {group.items.length}
                      </span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform duration-150 ${isOpen ? 'rotate-0' : '-rotate-90'}`}
                      />
                    </span>
                  </button>
                )}
                {isOpen && (
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <li key={item.to}>
                          <NavLink
                            to={item.to}
                            title={collapsed ? item.label : undefined}
                            className={({ isActive }) =>
                              `flex items-center gap-2.5 px-2.5 min-h-[36px] lg:min-h-0 lg:h-8 rounded-lg text-[12px] transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40 ${
                                isActive
                                  ? 'ui5-sidenav-item-active'
                                  : 'font-medium text-[var(--wt-muted)] hover:bg-[var(--wt-elevated)] hover:text-[var(--wt-text)]'
                              }`
                            }
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            {!collapsed && <span className="truncate">{item.label}</span>}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Workspace User Card & App Version */}
        {!collapsed && (
          <div className="px-3 py-2.5 border-t border-[var(--wt-border)] space-y-2 bg-[var(--wt-elevated)]/40">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-[var(--wt-blue-soft)] text-[var(--wt-blue)] font-heading font-semibold text-xs flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0 text-[11px] text-[var(--wt-muted)]">
                <div className="font-semibold text-[var(--wt-text)] truncate">
                  {workspaceUser.name}
                </div>
                <div className="font-mono text-[10px] truncate">
                  {activePortfolio ? `${activePortfolio.name}` : `ID · ${workspaceUser.id}`}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openUpdateCenter('updates')}
              data-testid="sidebar-version-button"
              aria-label={`WealthRio versi ${appVersion} — Buka Update Center`}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] hover:border-[var(--wt-blue)] flex items-center justify-between text-[10.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
            >
              <span className="font-mono tabular-nums font-medium text-[var(--wt-text)] truncate">
                WealthRio v{appVersion}
              </span>
              <span
                className={`font-semibold shrink-0 ${
                  hasPendingUpdate ? 'text-[var(--wt-blue)]' : 'text-[var(--wt-muted)]'
                }`}
              >
                {hasPendingUpdate ? 'Update' : 'Updates'}
              </span>
            </button>
            <div className="text-center text-[10px] text-[var(--wt-muted)] tracking-wide">
              Created by Rio Pratama
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* OpenUI5 / SAP Fiori ShellBar Top Header */}
        <header
          className={`print:hidden ${
            uiPreferences.interface.stickyHeader ? 'sticky top-0 z-30 wt-sticky-header' : 'relative z-20'
          } wt-safe-top ui5-shellbar`}
        >
          <div className="h-[52px] px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
            {/* Left Zone: Mobile toggle + Route Context Breadcrumb + Global Stock Search */}
            <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0 max-w-2xl" ref={searchWrapRef}>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)] text-[var(--wt-muted)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--wt-elevated)] border border-[var(--wt-border)] text-[11px] shrink-0 max-w-[240px]">
                <span className="text-[var(--wt-muted)] truncate">{activeNavMeta.groupLabel.split(' ')[0]}</span>
                <span className="text-[var(--wt-border-strong)]" aria-hidden="true">/</span>
                <span className="font-semibold text-[var(--wt-text)] truncate">{activeNavMeta.itemLabel}</span>
              </div>

              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="global-stock-search" className="sr-only">
                  Cari emiten BEI berdasarkan ticker atau nama perusahaan
                </label>
                <input
                  id="global-stock-search"
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchResults.length > 0) {
                      navigate(`/stocks/${searchResults[0].symbol}`);
                      setSearchOpen(false);
                      setSearchQuery('');
                    } else if (e.key === 'Escape') {
                      setSearchOpen(false);
                    }
                  }}
                  placeholder="Cari saham BEI (BBCA, BMRI, TLKM...)"
                  className="wt-input w-full !h-10 sm:!h-8 pl-8 pr-2 sm:pr-3 placeholder:text-[var(--wt-muted)]"
                />

                {searchOpen && searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-9 z-50 wt-glass-strong rounded-lg border border-[var(--wt-border-strong)] shadow-xl max-h-80 overflow-y-auto">
                    {searchResults.map((s) => (
                      <button
                        key={s.symbol}
                        type="button"
                        onClick={() => {
                          navigate(`/stocks/${s.symbol}`);
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[var(--wt-elevated)] border-b last:border-b-0 border-[var(--wt-border)] transition-colors duration-120"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--wt-blue)]">
                              {s.symbol}
                            </span>
                            <span className="text-[11px] text-[var(--wt-muted)] truncate">
                              {s.sectorName}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--wt-text)] truncate">{s.name}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono tabular-nums text-xs font-medium">{formatIDR(s.close)}</div>
                          <div
                            className={`font-mono tabular-nums text-[11px] font-semibold ${
                              s.changePct >= 0
                                ? 'text-[var(--wt-positive)]'
                                : 'text-[var(--wt-negative)]'
                            }`}
                          >
                            {formatPct(s.changePct)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                data-testid="command-palette-trigger"
                onClick={() => setCommandOpen(true)}
                title="Command Center (Ctrl+K / Cmd+K)"
                aria-label="Buka Command Center (Ctrl+K)"
                className="hidden sm:inline-flex wt-btn-secondary !h-8 !px-2 gap-1 font-mono text-[10.5px] text-[var(--wt-muted)]"
              >
                <Command className="w-3 h-3" />
                <span>K</span>
              </button>
            </div>

            {/* Right Zone: Python Engine Dot + System Health + Update Center + Notification Bell + Portfolio Switcher + Theme + Workspace User */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="header-engine-status-dot"
                onClick={() => void engineStatus.refresh()}
                title={engineStatus.tooltip}
                aria-label={engineStatus.tooltip}
                className="inline-flex items-center justify-center wt-btn-secondary !h-11 !w-9 sm:!h-8 sm:!w-auto sm:!px-2 sm:!min-h-0 gap-1.5"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    engineStatus.status === 'checking'
                      ? 'bg-[var(--wt-muted)] animate-pulse'
                      : engineStatus.status === 'connected'
                        ? 'bg-[var(--wt-positive)]'
                        : engineStatus.status === 'degraded'
                          ? 'bg-[var(--wt-warning)]'
                          : 'bg-[var(--wt-negative)]'
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden xl:inline font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Py
                </span>
              </button>

              <div className="hidden sm:block">
                <SystemHealthControl />
              </div>

              <button
                type="button"
                data-testid="header-save-backup-trigger"
                onClick={() => setBackupModalOpen(true)}
                aria-label="Simpan Data & Backup Google Drive"
                title="Simpan Data & Backup Google Drive"
                className="wt-btn-secondary !h-11 !w-11 sm:!h-8 sm:!w-auto sm:!px-2.5 sm:!min-h-0 gap-1.5"
              >
                <CloudUpload className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                <span className="hidden xl:inline text-[11px] font-medium">Backup</span>
              </button>

              <button
                type="button"
                data-testid="update-center-trigger"
                onClick={() => openUpdateCenter('updates')}
                aria-label={`Update Center WealthRio v${appVersion}`}
                title={`Update Center WealthRio v${appVersion}`}
                className="relative wt-btn-secondary !h-11 !w-11 sm:!h-8 sm:!w-8 sm:!min-h-0 !px-0"
              >
                <Download className="w-3.5 h-3.5" />
                {hasPendingUpdate && (
                  <span
                    className="absolute top-1 right-1 sm:top-0.5 sm:right-0.5 w-2 h-2 rounded-full bg-[var(--wt-blue-fill)]"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                data-testid="notification-bell-button"
                onClick={() => setNotifOpen(true)}
                aria-label={`Pusat Notifikasi (${unreadNotificationCount} belum dibaca)`}
                title="Pusat Notifikasi & Smart Alerts"
                className="relative wt-btn-secondary !h-11 !w-11 sm:!h-8 sm:!w-8 sm:!min-h-0 !px-0"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadNotificationCount > 0 && (
                  <span
                    data-testid="notification-unread-badge"
                    className="absolute -top-0.5 -right-0.5 sm:-top-1 sm:-right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--wt-negative)] text-white font-mono text-[9.5px] font-bold flex items-center justify-center"
                  >
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </button>

              <div className="hidden sm:flex items-center gap-1.5">
                <label htmlFor="active-portfolio-select" className="sr-only">
                  Pilih portofolio aktif
                </label>
                <select
                  id="active-portfolio-select"
                  value={activePortfolioId}
                  onChange={(e) => setActivePortfolioId(e.target.value)}
                  className="wt-select !h-8 max-w-[180px] lg:max-w-[220px]"
                >
                  {portfolios.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {pinStatus?.pinConfigured && (
                <button
                  type="button"
                  data-testid="shell-lock-app-btn"
                  onClick={lockApp}
                  aria-label="Kunci aplikasi dengan PIN"
                  title="Kunci Aplikasi dengan PIN"
                  className="wt-btn-secondary !h-11 !w-11 sm:!h-8 sm:!w-8 sm:!min-h-0 !px-0"
                >
                  <Lock className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke Morning Horizon Terang' : 'Ubah ke Evening Horizon Gelap'}
                title={theme === 'dark' ? 'Morning Horizon Terang' : 'Evening Horizon Gelap'}
                className="wt-btn-secondary !h-11 !w-11 sm:!h-8 sm:!w-8 sm:!min-h-0 !px-0"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>

              <div className="relative" ref={userMenuWrapRef}>
                <button
                  type="button"
                  data-testid="workspace-user-switcher"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  aria-expanded={userMenuOpen}
                  aria-label={`Profil user aktif: ${workspaceUser.name}`}
                  className="wt-btn-secondary !h-11 sm:!h-8 sm:!min-h-0 !px-2 sm:!px-2.5 max-w-[84px] sm:max-w-[180px]"
                >
                  <User className="w-3.5 h-3.5 text-[var(--wt-blue)] shrink-0" />
                  <span className="truncate text-[11px] sm:text-xs font-medium">{workspaceUser.name}</span>
                  <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
                </button>

                {userMenuOpen && (
                  <div
                    className="absolute right-0 top-10 z-50 w-[min(calc(100vw-1rem),20rem)] rounded-xl wt-glass-strong shadow-xl p-3 space-y-2.5 text-xs"
                    data-testid="workspace-user-menu"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--wt-border)] pb-2 gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--wt-text)]">
                          Workspace &amp; Portofolio Per User
                        </div>
                        <div className="text-[10px] text-[var(--wt-muted)]">
                          Ganti user otomatis mengganti portofolio aktif
                        </div>
                        {activePortfolio && (
                          <div className="mt-1 font-mono text-[10px] text-[var(--wt-blue)] truncate">
                            Aktif: {activePortfolio.name} · {formatCompactIDR(activePortfolio.summary.totalValue)}
                          </div>
                        )}
                      </div>
                    </div>

                    {portfolios.length > 0 && (
                      <div className="sm:hidden pb-1.5 border-b border-[var(--wt-border)]">
                        <label htmlFor="menu-portfolio-select" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                          Portofolio Milik {workspaceUser.name}
                        </label>
                        <select
                          id="menu-portfolio-select"
                          value={activePortfolioId}
                          onChange={(e) => setActivePortfolioId(e.target.value)}
                          className="wt-select w-full !h-8 text-xs"
                        >
                          {portfolios.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1 max-h-52 overflow-y-auto">
                      {workspaceUsers.map((u) => {
                        const isActive = u.id === workspaceUser.id;
                        const isEditing = editingUserId === u.id;
                        return (
                          <div
                            key={u.id}
                            className={`flex items-center justify-between gap-1.5 p-2 rounded-lg border transition-colors ${
                              isActive
                                ? 'border-[var(--wt-blue)]/45 bg-[var(--wt-blue-soft)]'
                                : 'border-transparent hover:bg-[var(--wt-elevated)]'
                            }`}
                          >
                            {isEditing ? (
                              <form
                                className="flex-1 flex items-center gap-1"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  renameWorkspaceUser(u.id, editingUserName);
                                  setEditingUserId(null);
                                }}
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingUserName}
                                  onChange={(e) => setEditingUserName(e.target.value)}
                                  aria-label="Ubah nama user"
                                  className="wt-input !h-7 flex-1 text-xs"
                                />
                                <button type="submit" className="wt-btn-primary !h-7 !px-2 text-[11px]">
                                  Simpan
                                </button>
                              </form>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    switchWorkspaceUser(u.id);
                                    setUserMenuOpen(false);
                                  }}
                                  className="flex-1 min-w-0 text-left flex items-center gap-2"
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                      isActive
                                        ? 'bg-[var(--wt-blue-fill)] text-white'
                                        : 'bg-[var(--wt-elevated)] text-[var(--wt-muted)] border border-[var(--wt-border)]'
                                    }`}
                                  >
                                    {isActive ? <Check className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="font-medium text-[var(--wt-text)] truncate">
                                      {u.name}
                                    </div>
                                    <div className="font-mono text-[10px] text-[var(--wt-muted)] truncate">
                                      {u.id}
                                    </div>
                                  </div>
                                </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    title="Salin ID User"
                                    aria-label={`Salin ID ${u.name}`}
                                    onClick={() => {
                                      navigator.clipboard?.writeText(u.id).catch(() => {});
                                      notify('info', `ID User "${u.id}" disalin.`);
                                    }}
                                    className="p-1.5 rounded text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Ubah Nama User"
                                    aria-label={`Ubah nama ${u.name}`}
                                    onClick={() => {
                                      setEditingUserId(u.id);
                                      setEditingUserName(u.name);
                                    }}
                                    className="p-1.5 rounded text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  {workspaceUsers.length > 1 && (
                                    <button
                                      type="button"
                                      title="Hapus Profil User"
                                      aria-label={`Hapus ${u.name}`}
                                      onClick={() => deleteWorkspaceUser(u.id)}
                                      className="p-1.5 rounded text-[var(--wt-muted)] hover:text-[var(--wt-negative)]"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {showAddUser ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!newUserName.trim() || creatingUser) return;
                          setCreatingUser(true);
                          try {
                            const cashVal = newInitialCash.trim() ? Number(newInitialCash) : undefined;
                            await createWorkspaceUser(newUserName, newUserId || undefined, {
                              portfolioName: newPortfolioName.trim() || undefined,
                              initialCash: cashVal && Number.isFinite(cashVal) && cashVal > 0 ? cashVal : undefined,
                            });
                            setNewUserName('');
                            setNewPortfolioName('');
                            setNewInitialCash('');
                            setNewUserId('');
                            setShowAddUser(false);
                            setUserMenuOpen(false);
                          } catch {
                            // error toast handled by context
                          } finally {
                            setCreatingUser(false);
                          }
                        }}
                        className="pt-2 border-t border-[var(--wt-border)] space-y-2"
                      >
                        <div>
                          <label htmlFor="new-ws-user-name" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                            Nama User Baru
                          </label>
                          <input
                            id="new-ws-user-name"
                            type="text"
                            required
                            minLength={2}
                            maxLength={60}
                            value={newUserName}
                            onChange={(e) => setNewUserName(e.target.value)}
                            placeholder="Contoh: Budi / Keluarga"
                            className="wt-input w-full !h-8 text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="new-ws-port-name" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                            Nama Portofolio Awal (Opsional)
                          </label>
                          <input
                            id="new-ws-port-name"
                            type="text"
                            maxLength={80}
                            value={newPortfolioName}
                            onChange={(e) => setNewPortfolioName(e.target.value)}
                            placeholder={`Portofolio ${newUserName.trim() || 'Baru'}`}
                            className="wt-input w-full !h-8 text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="new-ws-init-cash" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                            Modal Kas Awal RDN (IDR, Opsional)
                          </label>
                          <input
                            id="new-ws-init-cash"
                            type="number"
                            min={0}
                            step="100000"
                            value={newInitialCash}
                            onChange={(e) => setNewInitialCash(e.target.value)}
                            placeholder="Contoh: 25000000"
                            className="wt-input w-full !h-8 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label htmlFor="new-ws-user-id" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                            ID User Kustom (Opsional, muat ulang data lama)
                          </label>
                          <input
                            id="new-ws-user-id"
                            type="text"
                            maxLength={48}
                            value={newUserId}
                            onChange={(e) => setNewUserId(e.target.value)}
                            placeholder="Otomatis jika dikosongkan"
                            className="wt-input w-full !h-8 font-mono text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowAddUser(false)}
                            className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                          >
                            Batal
                          </button>
                          <button type="submit" disabled={creatingUser} className="wt-btn-primary !h-7 !px-3 text-[11px]">
                            {creatingUser ? 'Membuat...' : 'Buat & Masuk'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setShowAddUser(true)}
                          className="wt-btn-primary w-full !h-8 text-xs"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Tambah / Muat User Lain</span>
                        </button>
                        <button
                          type="button"
                          data-testid="density-cycle-toggle"
                          onClick={cycleDensity}
                          className="wt-btn-secondary w-full !h-7.5 justify-between px-2.5 text-[11px]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Sliders className="w-3 h-3" />
                            <span>Kepadatan UI</span>
                          </span>
                          <span className="font-mono font-semibold text-[var(--wt-blue)] uppercase">
                            {density}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="surface-fx-toggle"
                          onClick={toggleSurfaceFx}
                          className="wt-btn-secondary w-full !h-7.5 justify-between px-2.5 text-[11px]"
                        >
                          <span>Tampilan Surface</span>
                          <span className="font-mono font-semibold text-[var(--wt-blue)]">
                            {surfaceStyle === 'glass' ? 'Horizon Elevated' : 'Horizon Flat'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Compact SAP Fiori Market Overview Sub-Bar */}
        {uiPreferences.dashboard.showMarketOverview && (
          <div
            data-testid="market-overview-strip"
            aria-label="Strip Ringkasan Pasar BEI"
            className="print:hidden bg-[var(--wt-surface)] border-b border-[var(--wt-border)] px-2.5 sm:px-6"
          >
            <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-3 py-1.5 overflow-x-auto wt-no-scrollbar text-[10.5px] sm:text-[11px] font-mono tabular-nums whitespace-nowrap">
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <Link
                  to="/markets"
                  className="inline-flex items-center gap-1.5 hover:text-[var(--wt-blue)] transition-colors"
                >
                  <span className="font-semibold text-[var(--wt-muted)]">IHSG</span>
                  <span className="font-semibold text-[var(--wt-text)]">
                    {marketStrip.ihsgClose !== null
                      ? marketStrip.ihsgClose.toLocaleString('id-ID', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : '—'}
                  </span>
                  <span
                    className={
                      (marketStrip.ihsgChangePct ?? 0) >= 0
                        ? 'text-[var(--wt-positive)] font-semibold'
                        : 'text-[var(--wt-negative)] font-semibold'
                    }
                  >
                    {formatPct(marketStrip.ihsgChangePct)}
                  </span>
                </Link>
                <span className="text-[var(--wt-muted)]">
                  Vol <strong className="text-[var(--wt-text)] font-medium">{formatCompactVolume(marketStrip.totalVolume)}</strong>
                </span>
                <span className="text-[var(--wt-muted)]">
                  MCap <strong className="text-[var(--wt-text)] font-medium">{formatCompactIDR(marketStrip.totalMarketCap)}</strong>
                </span>
                <span className="text-[var(--wt-muted)]">
                  Naik/Turun{' '}
                  <strong className="text-[var(--wt-positive)] font-medium">{marketStrip.advancers}</strong>
                  /
                  <strong className="text-[var(--wt-negative)] font-medium">{marketStrip.decliners}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 text-[var(--wt-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      marketStrip.isMarketOpen ? 'bg-[var(--wt-positive)]' : 'bg-[var(--wt-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{marketStrip.marketStatusLabel}</span>
                </span>
                <span>
                  Data {marketStrip.latestDate}
                  {syncedTimeShort ? ` ${syncedTimeShort} WIB` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => syncLiveMarket()}
                  disabled={syncingLive}
                  aria-label="Segarkan data pasar BEI"
                  title="Sinkronkan harga live BEI"
                  className="inline-flex items-center gap-1 text-[var(--wt-blue)] hover:underline disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{syncingLive ? 'Sync...' : 'Sync'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Scrollable Canvas */}
        <main className="flex-1 min-w-0 p-2.5 sm:p-5 lg:p-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6 max-w-[1600px] w-full mx-auto space-y-3.5 sm:space-y-4 overflow-x-clip">
          {children}
        </main>

        {/* Persistent Engine Status Bar */}
        <EngineStatusIndicator />
      </div>

      {/* Mobile Sticky Bottom Navigation Bar (OpenUI5 Horizon Tab Bar) */}
      <nav
        aria-label="Navigasi Cepat Seluler"
        data-testid="mobile-bottom-nav"
        className="print:hidden lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--wt-surface)] border-t border-[var(--wt-border)] wt-safe-bottom"
      >
        <div className="grid grid-cols-5 h-[52px] sm:h-14 items-center">
          {[
            { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
            { to: '/markets', label: 'Pasar', icon: Globe },
            { to: '/watchlists', label: 'Watchlist', icon: Bookmark },
            { to: '/portfolio', label: 'Portofolio', icon: Briefcase },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center h-full px-1 text-[10px] font-medium tracking-tight transition-colors ${
                    isActive
                      ? 'text-[var(--wt-blue)]'
                      : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        className="absolute top-0 left-3 right-3 h-[2.5px] rounded-b-full bg-[var(--wt-blue-fill)]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="w-[18px] h-[18px]" />
                    <span className={`mt-0.5 truncate max-w-full ${isActive ? 'font-semibold' : ''}`}>
                      {tab.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu lainnya"
            className={`relative flex flex-col items-center justify-center h-full px-1 text-[10px] font-medium tracking-tight transition-colors ${
              isSecondaryMobileRoute || mobileOpen
                ? 'text-[var(--wt-blue)]'
                : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
            }`}
          >
            {(isSecondaryMobileRoute || mobileOpen) && (
              <span
                className="absolute top-0 left-3 right-3 h-[2.5px] rounded-b-full bg-[var(--wt-blue-fill)]"
                aria-hidden="true"
              />
            )}
            <Menu className="w-[18px] h-[18px]" />
            <span className="mt-0.5 truncate max-w-full">Lainnya</span>
          </button>
        </div>
      </nav>

      {/* OpenUI5 MessageToast Container */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-4 right-2 sm:right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-1rem)] sm:w-full pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl wt-glass-strong shadow-xl text-xs"
            >
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[var(--wt-positive)] shrink-0 mt-0.5" />}
              {t.type === 'error' && <AlertCircle className="w-4 h-4 text-[var(--wt-negative)] shrink-0 mt-0.5" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-[var(--wt-blue)] shrink-0 mt-0.5" />}
              <div className="flex-1 text-[var(--wt-text)] leading-relaxed">{t.text}</div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Tutup notifikasi"
                className="text-[var(--wt-muted)] hover:text-[var(--wt-text)] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <CommandPaletteModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenNotifications={() => setNotifOpen(true)}
      />

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      <SaveBackupModal open={backupModalOpen} onClose={() => setBackupModalOpen(false)} />
      <DesktopBridge />
    </div>
  );
}
