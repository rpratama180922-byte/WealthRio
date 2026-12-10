import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Search,
  Trash2,
  X,
  RefreshCw,
  Settings,
  ExternalLink,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  inferNotificationCategory,
  inferNotificationPriority,
  type NotificationCategory,
  type NotificationPriority,
} from '../../lib/portfolioAlerts.ts';
import { StatusTextBadge } from '../ui/TerminalPrimitives.tsx';

const CATEGORY_OPTIONS: Array<{ value: 'ALL' | NotificationCategory; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'MARKET', label: 'Pasar' },
  { value: 'PORTFOLIO', label: 'Portofolio' },
  { value: 'TECHNICAL', label: 'Teknikal' },
  { value: 'BACKTEST', label: 'Backtest' },
  { value: 'DIVIDEND', label: 'Dividen' },
  { value: 'FUNDAMENTAL', label: 'Fundamental' },
  { value: 'SYSTEM', label: 'Sistem' },
];

export function NotificationDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const {
    portfolioNotifications,
    unreadNotificationCount,
    realtimeConnected,
    activePortfolio,
    evaluatePortfolioAlertsNow,
    markNotificationRead,
    markAllNotificationsRead,
    deletePortfolioNotification,
    uiPreferences,
    updateUiPreferences,
  } = useTerminal();

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NotificationCategory>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | NotificationPriority>('ALL');
  const [query, setQuery] = useState('');
  const [evaluating, setEvaluating] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return portfolioNotifications.filter((n) => {
      const cat = inferNotificationCategory(n);
      const prio = inferNotificationPriority(n);
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      if (priorityFilter !== 'ALL' && prio !== priorityFilter) return false;
      if (
        q &&
        !n.title.toLowerCase().includes(q) &&
        !n.message.toLowerCase().includes(q) &&
        !n.symbol.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [portfolioNotifications, categoryFilter, priorityFilter, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleEvaluate = async () => {
    setEvaluating(true);
    try {
      await evaluatePortfolioAlertsNow(activePortfolio?.id);
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex justify-end bg-black/55 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pusat Notifikasi Terminal"
      data-testid="notification-drawer"
    >
      <div
        className="w-full max-w-md h-full bg-[var(--wt-navy)] border-l border-[var(--wt-border)] flex flex-col shadow-2xl wt-safe-top wt-safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--wt-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[var(--wt-blue)] shrink-0" />
            <div className="min-w-0">
              <div className="font-heading text-xs sm:text-sm font-semibold text-[var(--wt-text)] truncate">
                Pusat Notifikasi &amp; Smart Alerts
              </div>
              <div className="text-[10px] font-mono text-[var(--wt-muted)]">
                {unreadNotificationCount} belum dibaca · WebSocket {realtimeConnected ? 'Aktif' : 'Reconnect'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                updateUiPreferences((prev) => ({
                  ...prev,
                  notifications: { ...prev.notifications, sound: !prev.notifications.sound },
                }))
              }
              title={uiPreferences.notifications.sound ? 'Matikan suara alert' : 'Aktifkan suara alert'}
              aria-label="Toggle suara notifikasi"
              className="wt-btn-secondary !w-7 !h-7 !px-0"
            >
              {uiPreferences.notifications.sound ? (
                <Volume2 className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/settings');
              }}
              title="Pengaturan Notifikasi"
              aria-label="Buka pengaturan notifikasi"
              className="wt-btn-secondary !w-7 !h-7 !px-0"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel notifikasi"
              className="wt-btn-secondary !w-7 !h-7 !px-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="px-3 py-2 border-b border-[var(--wt-border)] space-y-2 bg-[var(--wt-surface)]">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari ticker atau isi pesan..."
                aria-label="Cari notifikasi berdasarkan ticker atau pesan"
                className="wt-input w-full pl-8"
              />
            </div>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | NotificationPriority)}
              aria-label="Filter prioritas"
              className="wt-select w-28"
            >
              <option value="ALL">Semua Level</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto wt-no-scrollbar">
            {CATEGORY_OPTIONS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategoryFilter(c.value)}
                className={`min-h-[32px] sm:min-h-0 sm:h-6 px-2.5 rounded font-mono text-[10px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  categoryFilter === c.value
                    ? 'bg-[var(--wt-blue-fill)] border-[var(--wt-blue-fill)] text-white'
                    : 'bg-[var(--wt-bg)] border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
            <button
              type="button"
              onClick={handleEvaluate}
              disabled={evaluating}
              className="inline-flex items-center gap-1 text-[var(--wt-blue)] hover:underline font-medium disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${evaluating ? 'animate-spin' : ''}`} />
              <span>Evaluasi Aturan Sekarang</span>
            </button>
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead()}
                className="inline-flex items-center gap-1 text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai Semua Dibaca</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--wt-border)]">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <div className="text-xs font-medium text-[var(--wt-text)]">
                Tidak ada notifikasi pada filter ini
              </div>
              <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">
                Atur target harga, P/L, atau pantau sinyal teknikal di halaman Watchlist &amp; Portofolio.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/watchlists');
                }}
                className="wt-btn-secondary mt-2"
              >
                Kelola Aturan Alert
              </button>
            </div>
          ) : (
            filtered.map((n) => {
              const cat = inferNotificationCategory(n);
              const prio = inferNotificationPriority(n);
              const route =
                n.actionRoute ||
                (n.symbol && n.symbol !== 'SYSTEM' ? `/stocks/${n.symbol}` : '/dashboard');
              const prioTone =
                prio === 'CRITICAL'
                  ? 'negative'
                  : prio === 'HIGH'
                    ? 'warning'
                    : n.severity === 'positive'
                      ? 'positive'
                      : 'info';
              return (
                <div
                  key={n.id}
                  className={`px-4 py-3 space-y-1.5 transition-colors ${
                    n.isRead ? 'opacity-75' : 'bg-[var(--wt-blue)]/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {!n.isRead && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--wt-blue)] shrink-0" aria-hidden="true" />
                      )}
                      <StatusTextBadge label={cat} tone="neutral" />
                      <StatusTextBadge label={prio} tone={prioTone} />
                      {n.symbol && n.symbol !== 'SYSTEM' && (
                        <span className="font-mono text-[10.5px] font-semibold text-[var(--wt-blue)]">
                          {n.symbol}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[var(--wt-muted)] shrink-0">
                      {new Date(n.triggeredAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-[var(--wt-text)]">{n.title}</div>
                  <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{n.message}</p>

                  <div className="flex items-center justify-between pt-1 text-[10.5px]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.isRead) void markNotificationRead(n.id);
                          onClose();
                          navigate(route);
                        }}
                        className="inline-flex items-center gap-1 text-[var(--wt-blue)] hover:underline font-medium"
                      >
                        <span>Buka Terkait</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
                        >
                          Tandai Dibaca
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deletePortfolioNotification(n.id)}
                      aria-label="Hapus notifikasi"
                      className="p-1.5 rounded text-[var(--wt-muted)] hover:text-[#DC2626] dark:hover:text-[#F87171]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
