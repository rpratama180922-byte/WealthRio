import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Cpu, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useEngineStatus, type EngineRuntimeHealth } from '../../hooks/useEngineStatus.ts';

export type { EngineRuntimeHealth };

export function EngineStatusIndicator() {
  const {
    status,
    isConnected,
    isPartial,
    checking,
    health,
    probeError,
    tooltip,
    refresh,
  } = useEngineStatus(45_000);
  const [open, setOpen] = useState<boolean>(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const dotClass =
    status === 'checking'
      ? 'bg-[#94A3B8] animate-pulse'
      : status === 'connected'
        ? 'bg-[#16A34A]'
        : status === 'degraded'
          ? 'bg-[#F59E0B]'
          : 'bg-[#EF4444]';

  const statusText =
    status === 'checking'
      ? 'Checking...'
      : status === 'connected'
        ? 'Connected'
        : status === 'degraded'
          ? 'Degraded'
          : 'Disconnected';

  const textTone = isConnected
    ? 'text-[#166534] dark:text-[#22C55E]'
    : isPartial
      ? 'text-[#B45309] dark:text-[#FBBF24]'
      : 'text-[#B91C1C] dark:text-[#F87171]';

  const configuredBin = health?.pythonConfiguredBin || health?.pythonExecutable || 'python3';

  return (
    <footer
      data-testid="engine-status-footer"
      aria-label="Engine Status Bar"
      className="print:hidden sticky bottom-[52px] lg:bottom-0 z-20 border-t border-[var(--wt-border)] bg-[var(--wt-navy)]/95 backdrop-blur-md px-2.5 sm:px-5"
    >
      <div className="max-w-[1600px] mx-auto h-7 flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
        <div className="relative flex items-center gap-2 min-w-0" ref={wrapRef}>
          <button
            type="button"
            data-testid="engine-status-indicator"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            title={tooltip}
            aria-label={`Engine Status: ${statusText}`}
            className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-[var(--wt-elevated)] transition-colors min-w-0"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
            <span className="text-[var(--wt-muted)] font-sans font-medium shrink-0">Engine Status:</span>
            <span className={`font-semibold shrink-0 ${textTone}`}>{statusText}</span>
            {health?.pythonVersion && (
              <span className="hidden sm:inline text-[var(--wt-muted)] truncate">
                · {configuredBin} ({health.pythonVersion.replace('Python ', 'Py ')})
              </span>
            )}
            {health?.pythonLatencyMs !== undefined && (
              <span className="hidden md:inline text-[var(--wt-muted)]">· {health.pythonLatencyMs}ms</span>
            )}
          </button>

          {open && (
            <div
              data-testid="engine-status-popover"
              className="absolute left-0 bottom-8 z-50 w-[min(calc(100vw-1rem),23rem)] rounded-lg border border-[var(--wt-border-strong)] bg-[var(--wt-navy)] shadow-2xl p-3 space-y-2 text-xs font-sans"
            >
              <div className="flex items-center justify-between border-b border-[var(--wt-border)] pb-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[var(--wt-blue)]" />
                  <div>
                    <div className="font-heading font-semibold text-[var(--wt-text)]">
                      Python Quant &amp; Physics Runtime
                    </div>
                    <div className="font-mono text-[10px] text-[var(--wt-muted)]">
                      {health ? `Checked ${new Date(health.checkedAt).toLocaleTimeString('id-ID')} WIB` : 'Probe gagal'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={checking}
                  className="wt-btn-secondary !h-7 !px-2"
                  title="Uji koneksi Python runtime sekarang"
                >
                  <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
                  <span className="text-[11px]">Test</span>
                </button>
              </div>

              {health ? (
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Status Koneksi</span>
                    <span className={`inline-flex items-center gap-1 font-mono font-semibold ${textTone}`}>
                      {isConnected ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isPartial ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {statusText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">PYTHON_BIN (.env)</span>
                    <span className="font-mono text-[var(--wt-text)]">{configuredBin}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Resolved Executable</span>
                    <span className="font-mono text-[var(--wt-text)]">{health.pythonExecutable}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Versi Runtime</span>
                    <span className="font-mono text-[var(--wt-text)]">{health.pythonVersion ?? 'Unavailable'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Physics Engine Module</span>
                    <span className={`font-mono font-semibold ${health.physicsEngineReady ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                      {health.physicsEngineReady ? 'READY' : 'UNAVAILABLE'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--wt-muted)]">Latensi Probe</span>
                    <span className="font-mono text-[var(--wt-text)]">{health.pythonLatencyMs ?? health.latencyMs} ms</span>
                  </div>
                  {health.quantMissingModules && health.quantMissingModules.length > 0 && (
                    <div className="p-2 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[10px] font-mono text-[#92400E] dark:text-[#FBBF24]">
                      Modul bermasalah: {health.quantMissingModules.join(', ')}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 text-[11px] text-[#B91C1C] dark:text-[#F87171]">
                  {probeError || 'Runtime Python tidak merespons. Periksa PYTHON_BIN di .env dan server backend.'}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0 text-[var(--wt-muted)]">
          <span className="hidden lg:inline font-sans text-[10.5px] text-[var(--wt-muted)]">
            Wealth Management · Created by <strong className="text-[var(--wt-text)] font-medium">Rio Pratama</strong>
          </span>
          <span className="hidden md:inline">
            Physics Engine: <strong className={health?.physicsEngineReady ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[var(--wt-text)]'}>{health?.physicsEngineReady ? 'Ready' : statusText}</strong>
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={checking}
            aria-label="Segarkan Engine Status"
            title="Uji koneksi Python runtime sekarang"
            className="inline-flex items-center gap-1 hover:text-[var(--wt-text)] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{checking ? 'Testing...' : 'Verify'}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
