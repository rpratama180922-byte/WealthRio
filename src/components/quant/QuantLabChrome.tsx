import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  GitBranch,
  Library,
  Database,
  Sliders,
  Grid,
  ArrowLeftRight,
  Shuffle,
  PieChart,
  ClipboardList,
  BarChart3,
  ShieldAlert,
  Briefcase,
  Layers,
  Compass,
  Zap,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { formatPct } from '../../lib/finance.ts';

export const QUANT_LAB_MODULES = [
  { to: '/quant-lab/physics-surge', label: 'Physics Surge', icon: Zap },
  { to: '/quant-lab/factor-research', label: 'Factor & Signals', icon: BarChart3 },
  { to: '/quant-lab/backtesting', label: 'Backtesting', icon: Activity },
  { to: '/quant-lab/strategy-builder', label: 'Strategy Builder', icon: GitBranch },
  { to: '/quant-lab/strategy-library', label: 'Strategy Library', icon: Library },
  { to: '/quant-lab/experiments', label: 'Compare & Stress', icon: Layers },
  { to: '/quant-lab/market-regime', label: 'Market Regime', icon: Compass },
  { to: '/quant-lab/market-data', label: 'Market Data', icon: Database },
  { to: '/quant-lab/indicators', label: 'Indicators', icon: Sliders },
  { to: '/quant-lab/optimization', label: 'Optimization', icon: Grid },
  { to: '/quant-lab/walk-forward', label: 'Walk-Forward', icon: ArrowLeftRight },
  { to: '/quant-lab/monte-carlo', label: 'Monte Carlo', icon: Shuffle },
  { to: '/quant-lab/portfolio', label: 'Portfolio', icon: PieChart },
  { to: '/quant-lab/trade-journal', label: 'Trade Journal', icon: ClipboardList },
  { to: '/quant-lab/performance', label: 'Performance', icon: BarChart3 },
  { to: '/quant-lab/risk', label: 'Risk Analysis', icon: ShieldAlert },
] as const;

export function QuantLabChrome({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  const { activePortfolio } = useTerminal();
  const {
    activeStrategy,
    activeBacktest,
    activeSymbol,
    setActiveSymbol,
    backtestHistory,
    loadBacktestById,
    pythonMode,
    setPythonMode,
    browserPython,
    activateBrowserPython,
  } = useQuantLab();
  const { stocks } = useTerminal();

  return (
    <div className="space-y-2.5">
      {/* Top Breadcrumb & Context Strip */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-2 pb-2.5 border-b border-[var(--wt-border)]">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-[var(--wt-muted)]">
            <Link to="/quant-lab" className="hover:text-[var(--wt-blue)] transition-colors">
              Quantitative Lab
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--wt-text)] font-medium">{title}</span>
            <span aria-hidden="true">·</span>
            <span>
              Strategi: <strong className="text-[var(--wt-text)]">{activeStrategy.name}</strong>
            </span>
            {activeBacktest && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Run Aktif: <strong className="text-[var(--wt-text)]">{activeBacktest.name}</strong> (
                  <span
                    className={
                      activeBacktest.metrics.totalReturnPct >= 0
                        ? 'text-[#166534] dark:text-[#22C55E]'
                        : 'text-[#B91C1C] dark:text-[#F87171]'
                    }
                  >
                    {formatPct(activeBacktest.metrics.totalReturnPct)}
                  </span>
                  {activeBacktest.dataSnapshotId ? ` · Snap ${activeBacktest.dataSnapshotId.slice(0, 8)}` : ''})
                </span>
              </>
            )}
          </div>

          <h1 className="font-heading text-[16px] sm:text-[19px] font-semibold tracking-tight text-[var(--wt-text)] leading-snug">
            {title}
          </h1>
          <p className="text-[11px] sm:text-[12px] text-[var(--wt-muted)] leading-snug max-w-3xl">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          {backtestHistory.length > 0 && (
            <select
              aria-label="Muat riwayat simulasi tersimpan"
              value={activeBacktest?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) void loadBacktestById(e.target.value);
              }}
              className="wt-select !h-8 max-w-[190px] text-[11px]"
            >
              <option value="">Pilih Riwayat Backtest ({backtestHistory.length})</option>
              {backtestHistory.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.universe} · {r.startDate.slice(0, 4)})
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Pilih simbol aktif Quantitative Lab"
            value={activeSymbol}
            onChange={(e) => setActiveSymbol(e.target.value)}
            className="wt-select !h-8 font-mono text-[11px]"
          >
            {(stocks.length > 0
              ? stocks
              : [
                  { symbol: 'BBCA', name: 'Bank Central Asia' },
                  { symbol: 'BBRI', name: 'Bank Rakyat Indonesia' },
                  { symbol: 'BMRI', name: 'Bank Mandiri' },
                  { symbol: 'TLKM', name: 'Telkom Indonesia' },
                  { symbol: 'ASII', name: 'Astra International' },
                ]
            )
              .slice(0, 45)
              .map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
          </select>

          <div className="inline-flex items-center gap-1">
            <select
              aria-label="Pilih lokasi eksekusi Python Quant"
              value={pythonMode}
              onChange={(e) => {
                const mode = e.target.value as 'AUTO' | 'SERVER' | 'BROWSER_WASM';
                setPythonMode(mode);
                if (mode === 'BROWSER_WASM' && browserPython.status !== 'READY') {
                  void activateBrowserPython();
                }
              }}
              className="wt-select !h-8 text-[11px]"
              title="Pilih runtime Python: Auto, Chrome WebAssembly (Pyodide), atau Server"
            >
              <option value="AUTO">Python: Auto (Server / Chrome)</option>
              <option value="BROWSER_WASM">Python: Chrome Browser (WASM)</option>
              <option value="SERVER">Python: Server</option>
            </select>
            {browserPython.status === 'READY' && (
              <span
                className="hidden sm:inline-block font-mono text-[10px] text-[#166534] dark:text-[#22C55E] px-1.5"
                title={browserPython.version ?? 'Pyodide WebAssembly Ready'}
              >
                WASM Ready
              </span>
            )}
            {browserPython.status === 'LOADING' && (
              <span className="hidden sm:inline-block font-mono text-[10px] text-[#92400E] dark:text-[#E5A93B] px-1.5">
                Loading WASM...
              </span>
            )}
          </div>

          {activePortfolio && (
            <Link
              to={`/portfolio/${activePortfolio.id}`}
              className="wt-btn-secondary !h-8 !px-2.5 text-[11px] whitespace-nowrap shrink-0"
              title="Buka portofolio rujukan"
            >
              <Briefcase className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              <span className="hidden sm:inline max-w-[120px] truncate">{activePortfolio.name}</span>
            </Link>
          )}
          {actions}
        </div>
      </div>

      {/* Horizontal Quantitative Lab Sub-Navigation Strip */}
      <nav
        aria-label="Navigasi Modul Quantitative Lab"
        className="flex items-center gap-1 overflow-x-auto wt-no-scrollbar pb-0.5"
      >
        {QUANT_LAB_MODULES.map((m) => {
          const Icon = m.icon;
          return (
            <NavLink
              key={m.to}
              to={m.to}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  isActive
                    ? 'bg-[var(--wt-blue)]/12 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)] border-[var(--wt-blue)]/35'
                    : 'bg-[var(--wt-surface)]/70 text-[var(--wt-muted)] border-[var(--wt-border)] hover:text-[var(--wt-text)] hover:bg-[var(--wt-elevated)]'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{m.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
