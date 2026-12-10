import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Activity, Database, Wifi, Sparkles, Terminal } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';
import { StatusTextBadge } from '../ui/TerminalPrimitives.tsx';

export type SubsystemBadgeStatus = 'LIVE' | 'DELAYED' | 'STALE' | 'MOCK' | 'OFFLINE' | 'ERROR' | 'RECONNECTING';

export interface SystemHealthSnapshot {
  checkedAt: string;
  overallStatus: SubsystemBadgeStatus;
  backend: { status: SubsystemBadgeStatus; uptimeSec: number; latencyMs: number };
  database: {
    status: SubsystemBadgeStatus;
    mode: string;
    isMock: boolean;
    engine: string;
    fallbackReason: string | null;
    latencyMs: number;
  };
  marketData: {
    status: SubsystemBadgeStatus;
    latestDate: string | null;
    daysOld: number;
    lastJob: {
      providerCode: string;
      jobType: string;
      status: string;
      recordsProcessed: number;
      recordsRejected: number;
      startedAt: string;
      errorSummary: string | null;
    } | null;
    providersCount: number;
    providersHealthy: number;
  };
  websocket: { status: SubsystemBadgeStatus; connectedClients: number };
  ai: { status: SubsystemBadgeStatus; configured: boolean };
  pythonEngine: { status: SubsystemBadgeStatus; version: string | null };
}

function statusToTone(status: SubsystemBadgeStatus): 'positive' | 'warning' | 'negative' | 'neutral' {
  if (status === 'LIVE') return 'positive';
  if (status === 'DELAYED' || status === 'MOCK' || status === 'RECONNECTING') return 'warning';
  if (status === 'ERROR' || status === 'STALE' || status === 'OFFLINE') return 'negative';
  return 'neutral';
}

export function SystemHealthControl() {
  const { realtimeConnected, syncLiveMarket, syncingLive } = useTerminal();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<SystemHealthSnapshot | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const fetchSystemHealth = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const data = await fetchJson<SystemHealthSnapshot>('/api/health/system', { signal });
      setHealth(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchSystemHealth(controller.signal);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchSystemHealth();
      }
    }, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchSystemHealth]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const dbStatus: SubsystemBadgeStatus = !health
    ? 'OFFLINE'
    : health.database.status;
  const dbBadgeLabel =
    !health ? 'OFFLINE' : health.database.isMock ? 'LOCAL' : health.database.status;
  const pillLabel =
    !health
      ? loading
        ? 'Checking...'
        : 'Offline'
      : health.database.isMock
        ? 'Local DB'
        : health.marketData.status === 'STALE'
          ? 'Stale Data'
          : 'Live';

  const dotColor =
    !health
      ? 'bg-[#EF4444]'
      : health.marketData.status !== 'LIVE'
        ? 'bg-[#F59E0B]'
        : 'bg-[#16A34A]';

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        data-testid="db-status-indicator"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Status Kesehatan Sistem: ${pillLabel}`}
        title={
          health
            ? `${health.database.engine} (${health.database.latencyMs}ms) · Pasar: ${health.marketData.status}`
            : 'Periksa kesehatan sistem & database'
        }
        className="wt-btn-secondary !px-2"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
        <span className="hidden md:inline font-mono text-[11px]">{pillLabel}</span>
        {health && (
          <span className="hidden xl:inline font-mono tabular-nums text-[10px] text-[var(--wt-muted)]">
            {health.database.latencyMs}ms
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="system-health-popover"
          className="absolute right-0 top-10 z-50 w-[min(calc(100vw-1rem),22rem)] rounded-lg border border-[var(--wt-border-strong)] bg-[var(--wt-navy)] shadow-2xl p-3 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between border-b border-[var(--wt-border)] pb-2">
            <div>
              <div className="font-heading font-semibold text-[var(--wt-text)]">
                Kesehatan Sistem &amp; Kualitas Data
              </div>
              <div className="font-mono text-[10px] text-[var(--wt-muted)]">
                {health ? `Diperiksa ${new Date(health.checkedAt).toLocaleTimeString('id-ID')} WIB` : 'Tidak dapat menjangkau API'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => fetchSystemHealth()}
              disabled={loading}
              className="wt-btn-secondary !h-7 !px-2"
              title="Uji ulang semua subsistem"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {health ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
                <div className="flex items-center gap-2 min-w-0">
                  <Database className="w-3.5 h-3.5 text-[var(--wt-muted)] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--wt-text)] truncate">
                      {health.database.isMock ? 'Penyimpanan Lokal (.data)' : health.database.engine}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--wt-muted)]">
                      {health.database.isMock
                        ? health.database.fallbackReason === 'CONNECTION_UNREACHABLE'
                          ? 'Mode lokal aktif · PostgreSQL belum terjangkau'
                          : `Snapshot persisten lokal aktif · ${health.database.latencyMs} ms`
                        : `Latensi ${health.database.latencyMs} ms`}
                    </div>
                  </div>
                </div>
                <StatusTextBadge label={dbBadgeLabel} tone={health.database.isMock ? 'neutral' : statusToTone(dbStatus)} />
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)]">
                <div className="flex items-center gap-2 min-w-0">
                  <Activity className="w-3.5 h-3.5 text-[var(--wt-muted)] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--wt-text)]">Feed Data Pasar BEI</div>
                    <div className="font-mono text-[10px] text-[var(--wt-muted)] truncate">
                      Bar: {health.marketData.latestDate ?? '—'} ({health.marketData.daysOld}h) · {health.marketData.providersHealthy}/{health.marketData.providersCount} sehat
                    </div>
                  </div>
                </div>
                <StatusTextBadge label={health.marketData.status} tone={statusToTone(health.marketData.status)} />
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
                <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                  <div className="flex items-center gap-1 text-[var(--wt-muted)]">
                    <Wifi className="w-3 h-3" />
                    <span>WebSocket</span>
                  </div>
                  <StatusTextBadge
                    label={realtimeConnected ? 'LIVE' : 'RECONNECTING'}
                    tone={realtimeConnected ? 'positive' : 'warning'}
                  />
                </div>
                <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                  <div className="flex items-center gap-1 text-[var(--wt-muted)]">
                    <Sparkles className="w-3 h-3" />
                    <span>Gemini AI</span>
                  </div>
                  <StatusTextBadge
                    label={health.ai.status}
                    tone={statusToTone(health.ai.status)}
                  />
                </div>
                <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                  <div className="flex items-center gap-1 text-[var(--wt-muted)]">
                    <Terminal className="w-3 h-3" />
                    <span>Python</span>
                  </div>
                  <StatusTextBadge
                    label={health.pythonEngine.status}
                    tone={statusToTone(health.pythonEngine.status)}
                  />
                </div>
              </div>

              {health.marketData.lastJob && (
                <div className="text-[10px] font-mono text-[var(--wt-muted)] px-1">
                  Sync terakhir: {health.marketData.lastJob.providerCode} ({health.marketData.lastJob.status}) · {health.marketData.lastJob.recordsProcessed} diproses, {health.marketData.lastJob.recordsRejected} ditolak
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 text-[#B91C1C] dark:text-[#F87171] text-[11px]">
              Server kesehatan tidak merespons. Periksa apakah backend Node berjalan di port 3000.
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--wt-border)]">
            <button
              type="button"
              onClick={() => syncLiveMarket()}
              disabled={syncingLive}
              className="wt-btn-secondary !h-7"
            >
              <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
              <span>{syncingLive ? 'Menyinkronkan...' : 'Sync Pasar BEI'}</span>
            </button>
            <Link
              to="/data-center"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline"
            >
              Pusat Data &amp; Log →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
