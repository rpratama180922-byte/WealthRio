import React, { useEffect } from 'react';
import {
  X,
  RefreshCw,
  Download,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileText,
  Info,
  ExternalLink,
  XCircle,
  HardDrive,
  ShieldCheck,
  Server,
  Layers,
} from 'lucide-react';
import { useDesktopUpdater, type UpdateCenterTab } from '../../hooks/useDesktopUpdater.tsx';
import type { DesktopUpdateStatus } from '../../types/desktop.d.ts';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }) + ' WIB';
}

function getStatusMeta(status: DesktopUpdateStatus): {
  label: string;
  toneClass: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'checking':
      return {
        label: 'Checking for Updates',
        toneClass: 'border-[#0070F2]/35 bg-[#0070F2]/10 text-[#0064D9] dark:text-[#4DB1FF]',
        icon: RefreshCw,
      };
    case 'available':
      return {
        label: 'Update Available',
        toneClass: 'border-[#0070F2]/40 bg-[#0070F2]/12 text-[#0064D9] dark:text-[#4DB1FF]',
        icon: Sparkles,
      };
    case 'downloading':
      return {
        label: 'Downloading Update',
        toneClass: 'border-[#0070F2]/40 bg-[#0070F2]/12 text-[#0064D9] dark:text-[#4DB1FF]',
        icon: Download,
      };
    case 'downloaded':
      return {
        label: 'Download Completed',
        toneClass: 'border-[#256F3A]/40 bg-[#256F3A]/12 text-[#256F3A] dark:text-[#36C987]',
        icon: CheckCircle2,
      };
    case 'installing':
      return {
        label: 'Installing Update',
        toneClass: 'border-[#C35500]/40 bg-[#C35500]/12 text-[#A04500] dark:text-[#F5B04D]',
        icon: RotateCcw,
      };
    case 'up-to-date':
      return {
        label: 'Application Up to Date',
        toneClass: 'border-[#256F3A]/35 bg-[#256F3A]/10 text-[#256F3A] dark:text-[#36C987]',
        icon: CheckCircle2,
      };
    case 'error':
      return {
        label: 'Update Failed',
        toneClass: 'border-[#AA0808]/40 bg-[#AA0808]/10 text-[#AA0808] dark:text-[#FF6B72]',
        icon: AlertTriangle,
      };
    case 'unsupported':
      return {
        label: 'Web Browser Mode',
        toneClass: 'border-[var(--wt-border-strong)] bg-[var(--wt-elevated)] text-[var(--wt-muted)]',
        icon: Info,
      };
    default:
      return {
        label: 'Ready to Check',
        toneClass: 'border-[var(--wt-border-strong)] bg-[var(--wt-elevated)] text-[var(--wt-text)]',
        icon: ShieldCheck,
      };
  }
}

export function UpdateCenterModal() {
  const {
    isDesktop,
    appVersion,
    appInfo,
    updateState,
    backendStatus,
    modalOpen,
    activeTab,
    busyAction,
    closeUpdateCenter,
    setActiveTab,
    checkForUpdates,
    downloadUpdate,
    cancelDownload,
    installUpdate,
    restartBackend,
    openExternalUrl,
  } = useDesktopUpdater();

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeUpdateCenter();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, closeUpdateCenter]);

  if (!modalOpen) return null;

  const statusMeta = getStatusMeta(updateState.status);
  const StatusIcon = statusMeta.icon;
  const isChecking = updateState.status === 'checking' || busyAction === 'checking';
  const isDownloading = updateState.status === 'downloading';
  const isDownloaded = updateState.status === 'downloaded';
  const isInstalling = updateState.status === 'installing' || busyAction === 'installing';
  const isAvailable = updateState.status === 'available';

  const changelogLines = (updateState.changelog || '')
    .split('\n')
    .map((ln) => ln.trimEnd())
    .filter((ln, idx, arr) => ln.length > 0 || (idx > 0 && arr[idx - 1].length > 0));

  const tabs: Array<{ id: UpdateCenterTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'updates', label: 'Update Center', icon: Download },
    { id: 'changelog', label: 'Changelog', icon: FileText },
    { id: 'about', label: 'About Application', icon: Info },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-[2px]"
      onClick={closeUpdateCenter}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-center-title"
      data-testid="update-center-modal"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--wt-border-strong)] bg-[var(--wt-surface)] text-[var(--wt-text)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--wt-border)] bg-[var(--wt-elevated)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0070F2] flex items-center justify-center shrink-0">
              <span className="font-heading font-semibold text-xs text-white">WR</span>
            </div>
            <div className="min-w-0">
              <h2 id="update-center-title" className="font-heading font-semibold text-sm text-[var(--wt-text)] truncate">
                Pusat Pembaruan Desktop {updateState.appName || 'WealthRio'}
              </h2>
              <p className="text-[11px] text-[var(--wt-muted)] truncate">
                {isDesktop
                  ? 'Auto-Update GitHub Releases versi terpasang'
                  : 'Pembaruan & Rilis GitHub (app-update.yml) versi aktif'}{' '}
                <span className="font-mono tabular-nums font-semibold text-[var(--wt-text)]">v{appVersion}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeUpdateCenter}
            aria-label="Tutup Update Center"
            className="w-8 h-8 rounded-lg border border-[var(--wt-border)] flex items-center justify-center text-[var(--wt-muted)] hover:text-[var(--wt-text)] hover:bg-[var(--wt-surface)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs (OpenUI5 IconTabBar) */}
        <div className="px-4 sm:px-5 pt-1 border-b border-[var(--wt-border)] flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`ui5-tab focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40 ${
                  active ? 'ui5-tab-active' : ''
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {activeTab === 'updates' && (
            <>
              {/* Application Information Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                  <div className="text-[10.5px] text-[var(--wt-muted)]">Application Name</div>
                  <div className="font-heading font-semibold text-xs text-[var(--wt-text)] mt-0.5">
                    {updateState.appName || 'WealthRio'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                  <div className="text-[10.5px] text-[var(--wt-muted)]">Current Version</div>
                  <div className="font-mono tabular-nums font-semibold text-xs text-[var(--wt-text)] mt-0.5">
                    v{appVersion}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                  <div className="text-[10.5px] text-[var(--wt-muted)]">Latest Version</div>
                  <div className="font-mono tabular-nums font-semibold text-xs text-[var(--wt-blue)] mt-0.5">
                    {updateState.latestVersion ? `v${updateState.latestVersion}` : '—'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                  <div className="text-[10.5px] text-[var(--wt-muted)]">Build Number</div>
                  <div className="font-mono tabular-nums font-medium text-[11px] text-[var(--wt-text)] mt-0.5 truncate">
                    {appInfo?.buildNumber || updateState.buildNumber || '—'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                  <div className="text-[10.5px] text-[var(--wt-muted)]">Release Date</div>
                  <div className="font-mono tabular-nums font-medium text-[11px] text-[var(--wt-text)] mt-0.5 truncate">
                    {formatDateId(updateState.releaseDate || appInfo?.releaseDate)}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
                  <div className="text-[10.5px] text-[var(--wt-muted)]">Channel &amp; Config</div>
                  <div className="font-mono font-medium text-[11px] text-[var(--wt-text)] mt-0.5 truncate">
                    {updateState.channel || 'latest'} · {updateState.configSource || 'app-update.yml'}
                  </div>
                </div>
              </div>

              {/* Update Status Panel */}
              <div className="p-3.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${statusMeta.toneClass}`}
                  >
                    <StatusIcon className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                    <span>{statusMeta.label}</span>
                  </span>
                  {updateState.lastCheckedAt && (
                    <span className="font-mono tabular-nums text-[10.5px] text-[var(--wt-muted)]">
                      Diperiksa: {formatDateId(updateState.lastCheckedAt)}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[var(--wt-text)] leading-relaxed">{updateState.message}</p>

                {updateState.error && updateState.status === 'error' && (
                  <div className="p-2.5 rounded border border-[#D63C49]/35 bg-[#D63C49]/10 font-mono text-[10.5px] text-[#B91C1C] dark:text-[#F05A66] break-words">
                    Detail: {updateState.error}
                  </div>
                )}

                {/* Real-Time Download Progress Bar */}
                {(isDownloading || isDownloaded) && (
                  <div className="space-y-1.5 pt-1" aria-live="polite">
                    <div className="flex items-center justify-between font-mono tabular-nums text-[11px]">
                      <span className="text-[var(--wt-muted)]">
                        {formatBytes(updateState.progress.transferred)} / {formatBytes(updateState.progress.total)}
                        {updateState.progress.bytesPerSecond > 0
                          ? ` · ${formatBytes(updateState.progress.bytesPerSecond)}/s`
                          : ''}
                      </span>
                      <span className="font-semibold text-[var(--wt-text)]">
                        {updateState.progress.percent.toFixed(1)}%
                      </span>
                    </div>
                    <div
                      className="w-full h-2.5 rounded-full bg-[var(--wt-surface)] border border-[var(--wt-border)] overflow-hidden"
                      role="progressbar"
                      aria-label="Progres unduhan pembaruan"
                      aria-valuenow={Math.round(updateState.progress.percent)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full bg-[#2563EB] dark:bg-[#60A5FA] transition-all duration-200"
                        style={{ width: `${Math.max(0, Math.min(100, updateState.progress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Update Controls */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void checkForUpdates()}
                    disabled={isChecking || isDownloading || isInstalling}
                    className="wt-btn-secondary"
                    data-testid="updater-check-again-btn"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                    <span>{isChecking ? 'Memeriksa...' : 'Check Again'}</span>
                  </button>

                  {isDesktop && isAvailable && (
                    <button
                      type="button"
                      onClick={() => void downloadUpdate()}
                      disabled={busyAction === 'downloading'}
                      className="wt-btn-primary"
                      data-testid="updater-download-btn"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Update</span>
                    </button>
                  )}

                  {!isDesktop && isAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        void openExternalUrl(
                          updateState.downloadUrl || updateState.releaseUrl || `${updateState.repositoryUrl}/releases`
                        )
                      }
                      className="wt-btn-primary"
                      data-testid="updater-web-download-btn"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Installer (GitHub)</span>
                    </button>
                  )}

                  {isDesktop && isDownloading && updateState.canCancel && (
                    <button
                      type="button"
                      onClick={() => void cancelDownload()}
                      disabled={busyAction === 'canceling'}
                      className="wt-btn-secondary text-[#B91C1C] dark:text-[#F05A66]"
                      data-testid="updater-cancel-btn"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Download</span>
                    </button>
                  )}

                  {isDesktop && isDownloaded && (
                    <button
                      type="button"
                      onClick={() => void installUpdate()}
                      disabled={isInstalling}
                      className="wt-btn-primary"
                      data-testid="updater-install-btn"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isInstalling ? 'Memasang...' : 'Restart and Install'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('changelog')}
                    className="wt-btn-secondary"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>View Changelog</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void openExternalUrl(updateState.releaseUrl || `${updateState.repositoryUrl}/releases`)
                    }
                    className="wt-btn-secondary ml-auto"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>GitHub Releases</span>
                  </button>
                </div>
              </div>

              {/* Safe Data Persistence & Layer Separation Notice */}
              <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1.5 text-[11px] text-[var(--wt-muted)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--wt-text)]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#059669] dark:text-[#1FD195]" />
                  <span>Integritas Data &amp; Persetujuan Pengguna</span>
                </div>
                <p className="leading-relaxed">
                  Pembaruan tidak pernah me-restart aplikasi tanpa persetujuan Anda. Seluruh portofolio, transaksi,
                  watchlist, dan database lokal disimpan terpisah di direktori <span className="font-mono">userData</span>{' '}
                  sehingga tetap aman saat aplikasi diperbarui.
                </p>
              </div>
            </>
          )}

          {activeTab === 'changelog' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading font-semibold text-xs text-[var(--wt-text)]">
                    Catatan Rilis {updateState.releaseName || `v${updateState.latestVersion || appVersion}`}
                  </h3>
                  <p className="text-[11px] text-[var(--wt-muted)]">
                    Sumber: GitHub Releases ({updateState.repositoryUrl})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void openExternalUrl(`${updateState.repositoryUrl}/releases`)}
                  className="wt-btn-secondary"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka di GitHub</span>
                </button>
              </div>

              <div className="p-3.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)] max-h-72 overflow-y-auto space-y-1.5 font-mono text-[11px] leading-relaxed">
                {changelogLines.length > 0 ? (
                  changelogLines.map((line, i) => (
                    <div key={i} className={line.startsWith('#') ? 'font-semibold text-[var(--wt-text)] pt-1' : 'text-[var(--wt-muted)]'}>
                      {line || '\u00A0'}
                    </div>
                  ))
                ) : (
                  <p className="text-[var(--wt-muted)] font-sans">
                    Belum ada catatan changelog rilis terbaru. Klik &ldquo;Check Again&rdquo; pada tab Update Center untuk mengambil metadata terbaru dari GitHub Releases.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'about' && (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-heading font-semibold text-sm text-[var(--wt-text)]">
                      {appInfo?.appName || 'WealthRio'} Desktop
                    </span>
                    <div className="text-[11px] font-medium text-[var(--wt-blue)]">Created by Rio Pratama</div>
                  </div>
                  <span className="font-mono tabular-nums px-2 py-0.5 rounded-full bg-[var(--wt-blue-soft)] text-[var(--wt-blue)] font-semibold">
                    v{appVersion}
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--wt-muted)] leading-relaxed">
                  Platform Intelijen Investasi Pasar Modal Indonesia (BEI/IDX), Portfolio Ledger, Analitik Kuantitatif
                  Python, dan AI Financial Intelligence yang berjalan secara native sebagai aplikasi desktop Electron maupun Web Terminal dengan antarmuka OpenUI5 / SAP Fiori Horizon.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[var(--wt-border)] font-mono text-[11px]">
                  <div>
                    <span className="text-[var(--wt-muted)] block text-[10px]">Build Number</span>
                    <span>{appInfo?.buildNumber || updateState.buildNumber || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[var(--wt-muted)] block text-[10px]">Platform / Arch</span>
                    <span>{appInfo ? `${appInfo.platform} (${appInfo.arch})` : 'Web Browser'}</span>
                  </div>
                  <div>
                    <span className="text-[var(--wt-muted)] block text-[10px]">Electron Runtime</span>
                    <span>{appInfo?.electronVersion ? `v${appInfo.electronVersion}` : 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[var(--wt-muted)] block text-[10px]">Node.js Runtime</span>
                    <span>{appInfo?.nodeVersion ? `v${appInfo.nodeVersion}` : 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[var(--wt-muted)] block text-[10px]">Chromium Engine</span>
                    <span>{appInfo?.chromeVersion ? `v${appInfo.chromeVersion}` : 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[var(--wt-muted)] block text-[10px]">Distribution Mode</span>
                    <span>{appInfo?.isPackaged ? 'Packaged Installer' : isDesktop ? 'Development' : 'Web App'}</span>
                  </div>
                </div>
              </div>

              {isDesktop && (
                <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--wt-text)]">
                      <Server className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                      <span>Status Backend Lokal &amp; Direktori Data</span>
                    </div>
                    {backendStatus && backendStatus.state !== 'ready' && (
                      <button
                        type="button"
                        onClick={() => void restartBackend()}
                        disabled={busyAction === 'restarting-backend'}
                        className="wt-btn-secondary !h-7 !px-2 text-[11px]"
                      >
                        <RefreshCw className={`w-3 h-3 ${busyAction === 'restarting-backend' ? 'animate-spin' : ''}`} />
                        <span>Restart Backend</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-1 font-mono text-[11px] text-[var(--wt-muted)]">
                    <div className="flex items-center justify-between">
                      <span>Embedded Server</span>
                      <span className="font-semibold text-[var(--wt-text)]">
                        {backendStatus ? `${backendStatus.state.toUpperCase()} (${backendStatus.mode})` : 'UNKNOWN'}
                      </span>
                    </div>
                    {appInfo?.dataDir && (
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <HardDrive className="w-3 h-3" />
                          Data Lokal
                        </span>
                        <span className="text-right break-all text-[var(--wt-text)]">{appInfo.dataDir}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Separation of Update Scopes (Master Prompt Section 13) */}
              <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1.5 text-[11px] text-[var(--wt-muted)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--wt-text)]">
                  <Layers className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                  <span>Pemisahan Lapisan Pembaruan</span>
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <strong className="text-[var(--wt-text)]">Desktop Application Update:</strong> Memperbarui runtime Electron, shell native, dan bundle lokal melalui GitHub Releases.
                  </li>
                  <li>
                    <strong className="text-[var(--wt-text)]">Frontend Application Update:</strong> Dibundel bersama rilis desktop baru tanpa memutus data lokal pengguna.
                  </li>
                  <li>
                    <strong className="text-[var(--wt-text)]">Backend/API Update:</strong> Server Express lokal ikut terpaket; jika memakai API remote/Cloud Run, pembaruan backend dikelola terpisah.
                  </li>
                  <li>
                    <strong className="text-[var(--wt-text)]">Database Schema Migration:</strong> Skema PostgreSQL eksternal (<span className="font-mono">DATABASE_URL</span>) dikelola via Drizzle migration terpisah dan tidak pernah dihapus otomatis saat update desktop.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
