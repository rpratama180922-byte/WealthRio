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
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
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
    label: 'Quantitative Lab',
    items: [
      { to: '/quant-lab/backtesting', label: 'Backtesting Engine', icon: Activity },
      { to: '/quant-lab/strategy-builder', label: 'Strategy Builder', icon: GitBranch },
      { to: '/quant-lab/strategy-library', label: 'Strategy Library', icon: Library },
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
    label: 'Alat & Operasi',
    items: [
      { to: '/watchlists', label: 'Watchlist & Alert', icon: Bookmark },
      { to: '/journal', label: 'Jurnal Investasi', icon: BookOpen },
      { to: '/reports', label: 'Pusat Laporan', icon: FileSpreadsheet },
      { to: '/data-center', label: 'Operasi Data', icon: Database },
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
      {/* Subtle Non-Interactive Film Grain Texture */}
      <div className="wt-grain-overlay" aria-hidden="true" />

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px] lg:hidden transition-opacity duration-150"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Left Navigation Rail (Desktop) + Slide Drawer (Mobile) */}
      <aside
        className={`print:hidden fixed lg:sticky top-0 left-0 z-50 h-[100dvh] flex flex-col wt-glass-rail border-r border-[var(--wt-glass-border)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] wt-safe-top wt-safe-bottom ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'w-[68px]' : 'w-[220px]'} shrink-0`}
        aria-label="Navigasi Utama"
      >
        {/* Brand Header */}
        <div className="h-12 sm:h-14 px-3.5 flex items-center justify-between border-b border-[#E2E7F0] dark:border-[#232A3B] shrink-0">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/50"
            aria-label="WealthTerminal Beranda"
          >
            <div className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
              <span className="font-heading font-semibold text-xs tracking-tight text-white">WT</span>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-heading font-semibold text-[13.5px] leading-tight tracking-tight text-[#0F172A] dark:text-[#F1F5F9] truncate">
                  WealthTerminal
                </div>
                <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA] truncate">
                  IDX Wealth Intelligence
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas bilah sisi' : 'Ciutkan bilah sisi'}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-md border border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F4F9] dark:hover:bg-[#1B2030] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/40"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu navigasi"
            className="lg:hidden min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-md text-[#475569] dark:text-[#8C95AA] hover:bg-[#F1F4F9] dark:hover:bg-[#1B2030] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Portfolio Switcher inside Drawer */}
        {!collapsed && portfolios.length > 0 && (
          <div className="sm:hidden px-3 py-2 border-b border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9] dark:bg-[#0B0D13]">
            <label htmlFor="mobile-portfolio-select" className="block text-[10px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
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

        {/* IHSG Live Benchmark Strip inside Sidebar */}
        {!collapsed && ihsg && (
          <div className="px-3.5 py-2.5 border-b border-[#E2E7F0] dark:border-[#232A3B] bg-[#F5F7FA] dark:bg-[#141824]/70">
            <div className="flex items-center justify-between text-[10.5px] gap-1">
              <span className="font-medium text-[#475569] dark:text-[#8C95AA]">IHSG (^JKSE)</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    ihsg.changePct >= 0
                      ? 'text-[#065F46] dark:text-[#1FD195]'
                      : 'text-[#B91C1C] dark:text-[#F05A66]'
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
                  className="p-1 rounded text-[#475569] dark:text-[#8C95AA] hover:text-[#3744D6] dark:hover:text-[#8D9BFF] disabled:opacity-50 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/40"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between mt-0.5">
              <span className="font-mono tabular-nums text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })}
              </span>
              <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#8C95AA]">
                {ihsg.priceDate ?? '—'}
              </span>
            </div>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#475569] dark:text-[#94A3B8]">
                  {group.label}
                </div>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-2.5 min-h-[38px] lg:min-h-0 lg:h-8 rounded-lg text-xs font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/40 ${
                            isActive
                              ? 'bg-[#4F5FEF]/10 text-[#3744D6] dark:bg-[#6C7CFF]/15 dark:text-[#9AA6FF] border border-[#4F5FEF]/25 dark:border-[#6C7CFF]/30'
                              : 'text-[#475569] dark:text-[#8C95AA] hover:bg-[#F1F4F9] dark:hover:bg-[#1B2030] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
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
            </div>
          ))}
        </nav>

        {/* Bottom Workspace User Card */}
        {!collapsed && (
          <div className="px-3.5 py-2.5 border-t border-[#E2E7F0] dark:border-[#232A3B] flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-[#4F5FEF]/15 dark:bg-[#6C7CFF]/20 text-[#3744D6] dark:text-[#9AA6FF] font-heading font-semibold text-xs flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0 text-[11px] text-[#475569] dark:text-[#8C95AA]">
              <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {workspaceUser.name}
              </div>
              <div className="font-mono text-[10px] truncate">
                {activePortfolio ? `${activePortfolio.name}` : `ID · ${workspaceUser.id}`}
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Bar */}
        <header
          className={`print:hidden ${
            uiPreferences.interface.stickyHeader ? 'sticky top-0 z-30 wt-sticky-header' : 'relative z-20'
          } wt-safe-top wt-glass-rail border-b border-[var(--wt-border)]`}
        >
          <div className="h-12 px-2 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2.5">
            {/* Left Zone: Mobile toggle + Global Stock Search + Cmd+K */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 max-w-lg" ref={searchWrapRef}>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md border border-[var(--wt-border)] bg-[var(--wt-elevated)] text-[var(--wt-muted)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
              >
                <Menu className="w-4 h-4" />
              </button>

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
                  placeholder="Cari saham (BBCA...)"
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
                            className={`font-mono tabular-nums text-[11px] ${
                              s.changePct >= 0
                                ? 'text-[#166534] dark:text-[#22C55E]'
                                : 'text-[#B91C1C] dark:text-[#F87171]'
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

            {/* Right Zone: System Health + Notification Bell + Portfolio Switcher + Theme + Workspace User */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <div className="hidden sm:block">
                <SystemHealthControl />
              </div>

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
                    className="absolute -top-0.5 -right-0.5 sm:-top-1 sm:-right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white font-mono text-[9.5px] font-bold flex items-center justify-center"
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

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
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
                    <div className="flex items-center justify-between border-b border-[#E2E7F0] dark:border-[#232A3B] pb-2 gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          Workspace &amp; Portofolio Per User
                        </div>
                        <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">
                          Ganti user otomatis mengganti portofolio aktif
                        </div>
                        {activePortfolio && (
                          <div className="mt-1 font-mono text-[10px] text-[#3744D6] dark:text-[#8D9BFF] truncate">
                            Aktif: {activePortfolio.name} · {formatCompactIDR(activePortfolio.summary.totalValue)}
                          </div>
                        )}
                      </div>
                    </div>

                    {portfolios.length > 0 && (
                      <div className="sm:hidden pb-1.5 border-b border-[#E2E7F0] dark:border-[#232A3B]">
                        <label htmlFor="menu-portfolio-select" className="block text-[10px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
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
                                ? 'border-[#4F5FEF]/40 dark:border-[#6C7CFF]/45 bg-[#4F5FEF]/8 dark:bg-[#6C7CFF]/12'
                                : 'border-transparent hover:bg-[#F1F4F9] dark:hover:bg-[#1B2030]'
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
                                        : 'bg-[#E2E7F0] dark:bg-[#232A3B] text-[#475569] dark:text-[#8C95AA]'
                                    }`}
                                  >
                                    {isActive ? <Check className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                                      {u.name}
                                    </div>
                                    <div className="font-mono text-[10px] text-[#475569] dark:text-[#8C95AA] truncate">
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
                                    className="p-1.5 rounded text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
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
                                    className="p-1.5 rounded text-[#475569] dark:text-[#8C95AA] hover:text-[#3744D6] dark:hover:text-[#8D9BFF]"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  {workspaceUsers.length > 1 && (
                                    <button
                                      type="button"
                                      title="Hapus Profil User"
                                      aria-label={`Hapus ${u.name}`}
                                      onClick={() => deleteWorkspaceUser(u.id)}
                                      className="p-1.5 rounded text-[#475569] dark:text-[#8C95AA] hover:text-[#B91C1C] dark:hover:text-[#F05A66]"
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
                        className="pt-2 border-t border-[#E2E7F0] dark:border-[#232A3B] space-y-2"
                      >
                        <div>
                          <label htmlFor="new-ws-user-name" className="block text-[10px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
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
                          <label htmlFor="new-ws-port-name" className="block text-[10px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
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
                          <label htmlFor="new-ws-init-cash" className="block text-[10px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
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
                          <label htmlFor="new-ws-user-id" className="block text-[10px] font-medium text-[#475569] dark:text-[#8C95AA] mb-1">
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
                            {surfaceStyle === 'glass' ? 'Glass & Grain' : 'Terminal Matte'}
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

        {/* Compact Market Overview Top Strip */}
        {uiPreferences.dashboard.showMarketOverview && (
          <div
            data-testid="market-overview-strip"
            aria-label="Strip Ringkasan Pasar BEI"
            className="print:hidden wt-glass-rail border-b border-[var(--wt-glass-border)] px-2.5 sm:px-6"
          >
          <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-3 py-1.5 overflow-x-auto wt-no-scrollbar text-[10.5px] sm:text-[11px] font-mono tabular-nums whitespace-nowrap">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <Link
                to="/markets"
                className="inline-flex items-center gap-1.5 hover:text-[#3744D6] dark:hover:text-[#8D9BFF] transition-colors"
              >
                <span className="font-semibold text-[#475569] dark:text-[#8C95AA]">IHSG</span>
                <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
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
                      ? 'text-[#065F46] dark:text-[#1FD195] font-semibold'
                      : 'text-[#B91C1C] dark:text-[#F05A66] font-semibold'
                  }
                >
                  {formatPct(marketStrip.ihsgChangePct)}
                </span>
              </Link>
              <span className="text-[#CBD5E1] dark:text-[#323C54]" aria-hidden="true">·</span>
              <span className="text-[#475569] dark:text-[#8C95AA]">
                Vol <strong className="text-[#0F172A] dark:text-[#F1F5F9] font-medium">{formatCompactVolume(marketStrip.totalVolume)}</strong>
              </span>
              <span className="text-[#CBD5E1] dark:text-[#323C54]" aria-hidden="true">·</span>
              <span className="text-[#475569] dark:text-[#8C95AA]">
                MCap <strong className="text-[#0F172A] dark:text-[#F1F5F9] font-medium">{formatCompactIDR(marketStrip.totalMarketCap)}</strong>
              </span>
              <span className="text-[#CBD5E1] dark:text-[#323C54]" aria-hidden="true">·</span>
              <span className="text-[#475569] dark:text-[#8C95AA]">
                A/D{' '}
                <strong className="text-[#065F46] dark:text-[#1FD195] font-medium">{marketStrip.advancers}</strong>
                /
                <strong className="text-[#B91C1C] dark:text-[#F05A66] font-medium">{marketStrip.decliners}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 text-[#475569] dark:text-[#8C95AA]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    marketStrip.isMarketOpen ? 'bg-[#1FD195]' : 'bg-[#64748B] dark:bg-[#8C95AA]'
                  }`}
                  aria-hidden="true"
                />
                <span>{marketStrip.marketStatusLabel}</span>
              </span>
              <span className="text-[#CBD5E1] dark:text-[#323C54]" aria-hidden="true">·</span>
              <span>
                Upd {marketStrip.latestDate}
                {syncedTimeShort ? ` (${syncedTimeShort} WIB)` : ''}
              </span>
              <button
                type="button"
                onClick={() => syncLiveMarket()}
                disabled={syncingLive}
                aria-label="Segarkan data pasar BEI"
                title="Sinkronkan harga live BEI"
                className="inline-flex items-center gap-1 text-[#3744D6] dark:text-[#8D9BFF] hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{syncingLive ? 'Sync...' : 'Sync'}</span>
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Main Scrollable Canvas */}
        <main className="flex-1 min-w-0 p-2.5 sm:p-5 lg:p-6 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-6 max-w-[1600px] w-full mx-auto space-y-3.5 sm:space-y-4 overflow-x-clip">
          {children}
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar (5 Thumb-Zone Tabs) */}
      <nav
        aria-label="Navigasi Cepat Seluler"
        data-testid="mobile-bottom-nav"
        className="print:hidden lg:hidden fixed bottom-0 left-0 right-0 z-30 wt-glass-rail border-t border-[var(--wt-glass-border)] wt-safe-bottom"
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
                  `flex flex-col items-center justify-center h-full px-1 text-[10px] font-medium tracking-tight transition-colors ${
                    isActive
                      ? 'text-[#3744D6] dark:text-[#8D9BFF]'
                      : 'text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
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
            className={`flex flex-col items-center justify-center h-full px-1 text-[10px] font-medium tracking-tight transition-colors ${
              isSecondaryMobileRoute || mobileOpen
                ? 'text-[#3744D6] dark:text-[#8D9BFF]'
                : 'text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <Menu className="w-[18px] h-[18px]" />
            <span className="mt-0.5 truncate max-w-full">Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Toast Container */}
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
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#065F46] dark:text-[#1FD195] shrink-0 mt-0.5" />}
              {t.type === 'error' && <AlertCircle className="w-4 h-4 text-[#B91C1C] dark:text-[#F05A66] shrink-0 mt-0.5" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-[#3744D6] dark:text-[#6C7CFF] shrink-0 mt-0.5" />}
              <div className="flex-1 text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">{t.text}</div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Tutup notifikasi"
                className="text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/40"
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
    </div>
  );
}
