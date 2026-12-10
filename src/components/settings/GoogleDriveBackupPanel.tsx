import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Save,
  CloudUpload,
  CloudDownload,
  RefreshCw,
  Trash2,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  FolderArchive,
  HardDrive,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  initGoogleDriveAuth,
  googleDriveSignIn,
  googleDriveSignOut,
  getCachedDriveAccessToken,
  clearCachedDriveAccessToken,
} from '../../lib/firebase.ts';
import {
  collectClientAppState,
  restoreClientAppState,
  listDriveBackupFiles,
  uploadNewDriveBackup,
  overwriteDriveBackup,
  downloadDriveBackup,
  deleteDriveBackup,
  DriveAuthExpiredError,
  type DriveBackupFileItem,
} from '../../lib/googleDriveBackup.ts';

interface FullExportBundle {
  schemaVersion: string;
  exportedAt: string;
  storageMode?: string;
  checksumSha256?: string;
  summary?: {
    totalRecords?: number;
    portfoliosCount?: number;
    transactionsCount?: number;
    watchlistsCount?: number;
    thesesCount?: number;
    notesCount?: number;
    quantStrategiesCount?: number;
    researchWorkspacesCount?: number;
  };
  userData?: Record<string, unknown>;
  clientState?: Record<string, string>;
}

interface SaveLocalResponse {
  ok: boolean;
  savedAt: string;
  storageMode: string;
  flushedMockSnapshot: boolean;
  fileName: string;
  checksumSha256: string;
  summary: {
    totalRecords: number;
    portfoliosCount: number;
    transactionsCount: number;
  };
}

type PendingAction =
  | {
      kind: 'OVERWRITE_DRIVE';
      file: DriveBackupFileItem;
    }
  | {
      kind: 'DELETE_DRIVE';
      file: DriveBackupFileItem;
    }
  | {
      kind: 'RESTORE_DRIVE';
      file: DriveBackupFileItem;
      payload: Record<string, unknown>;
      summaryText: string;
    }
  | {
      kind: 'RESTORE_LOCAL_FILE';
      fileName: string;
      payload: Record<string, unknown>;
      summaryText: string;
    };

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTimeId(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function summarizeBackupPayload(payload: Record<string, unknown>): string {
  const sum = payload.summary as Record<string, unknown> | undefined;
  if (sum && typeof sum.totalRecords === 'number') {
    const pCount = typeof sum.portfoliosCount === 'number' ? sum.portfoliosCount : 0;
    const tCount = typeof sum.transactionsCount === 'number' ? sum.transactionsCount : 0;
    const nCount = (typeof sum.thesesCount === 'number' ? sum.thesesCount : 0) + (typeof sum.notesCount === 'number' ? sum.notesCount : 0);
    return `${sum.totalRecords} total rekaman (${pCount} portofolio, ${tCount} transaksi, ${nCount} tesis/catatan)`;
  }
  const ports = Array.isArray(payload.portfolios) ? payload.portfolios.length : 0;
  return `${ports} portofolio pada format cadangan klasik`;
}

export function GoogleDriveBackupPanel({ compact = false }: { compact?: boolean }) {
  const {
    apiFetch,
    notify,
    refreshPortfolios,
    refreshWatchlists,
    refreshJournal,
    refreshPortfolioAlerts,
    refreshWorkspaceSettingsAndState,
    workspaceUser,
  } = useTerminal();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(() => getCachedDriveAccessToken());
  const [needsAuth, setNeedsAuth] = useState(() => !getCachedDriveAccessToken());
  const [signingIn, setSigningIn] = useState(false);

  const [savingLocal, setSavingLocal] = useState(false);
  const [lastLocalSave, setLastLocalSave] = useState<SaveLocalResponse | null>(null);

  const [driveFiles, setDriveFiles] = useState<DriveBackupFileItem[]>([]);
  const [loadingDriveFiles, setLoadingDriveFiles] = useState(false);
  const [uploadingDrive, setUploadingDrive] = useState(false);
  const [mutatingAction, setMutatingAction] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  const fetchDriveFilesWithToken = useCallback(async (token: string) => {
    setLoadingDriveFiles(true);
    setDriveError(null);
    try {
      const files = await listDriveBackupFiles(token);
      setDriveFiles(files);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearCachedDriveAccessToken();
        setDriveToken(null);
        setNeedsAuth(true);
        setDriveError(err.message);
      } else {
        setDriveError(err instanceof Error ? err.message : 'Gagal memuat daftar cadangan Google Drive.');
      }
    } finally {
      setLoadingDriveFiles(false);
    }
  }, []);

  useEffect(() => {
    const unsub = initGoogleDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveToken(token);
        setNeedsAuth(false);
      },
      (user) => {
        setDriveUser(user);
        setDriveToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (driveToken && !needsAuth) {
      void fetchDriveFilesWithToken(driveToken);
    }
  }, [driveToken, needsAuth, fetchDriveFilesWithToken]);

  const buildFullClientAndServerBundle = useCallback(async (): Promise<FullExportBundle> => {
    const serverBundle = await apiFetch<FullExportBundle>('/api/backup/full-export');
    const clientState = collectClientAppState();
    return {
      ...serverBundle,
      clientState,
    };
  }, [apiFetch]);

  const handleSaveLocalNow = async () => {
    setSavingLocal(true);
    try {
      const clientState = collectClientAppState();
      const res = await apiFetch<SaveLocalResponse>('/api/backup/save-local', {
        method: 'POST',
        body: JSON.stringify({ clientState }),
      });
      setLastLocalSave(res);
      notify(
        'success',
        `Seluruh data aplikasi (${res.summary.totalRecords} rekaman) berhasil disimpan ke penyimpanan lokal.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan data lokal.');
    } finally {
      setSavingLocal(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    try {
      const fullBundle = await buildFullClientAndServerBundle();
      const blob = new Blob([JSON.stringify(fullBundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `WealthRio_FullBackup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', 'Cadangan lengkap seluruh data aplikasi berhasil diunduh.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengunduh cadangan lengkap.');
    }
  };

  const handleLocalFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Isi file bukan JSON cadangan Wealth Management yang valid.');
      }
      const payload = parsed as Record<string, unknown>;
      setPendingAction({
        kind: 'RESTORE_LOCAL_FILE',
        fileName: file.name,
        payload,
        summaryText: summarizeBackupPayload(payload),
      });
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membaca file cadangan JSON.');
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setDriveError(null);
    try {
      const result = await googleDriveSignIn();
      setDriveUser(result.user);
      setDriveToken(result.accessToken);
      setNeedsAuth(false);
      notify('success', `Terhubung ke Google Drive (${result.user.email || 'Akun Google'}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setDriveError(msg);
      notify('error', msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleDriveSignOut();
    setDriveUser(null);
    setDriveToken(null);
    setDriveFiles([]);
    setNeedsAuth(true);
    notify('info', 'Koneksi Google Drive diputuskan.');
  };

  const handleUploadNewToDrive = async () => {
    const token = driveToken || getCachedDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setUploadingDrive(true);
    setDriveError(null);
    try {
      const bundle = await buildFullClientAndServerBundle();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const safeName = workspaceUser.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24) || 'Investor';
      const fileName = `WealthManagement_Backup_${safeName}_${stamp}.json`;
      const created = await uploadNewDriveBackup(token, fileName, bundle, {
        totalRecords: bundle.summary?.totalRecords ?? 0,
        checksumSha256: bundle.checksumSha256,
      });
      setDriveFiles((prev) => [created, ...prev.filter((f) => f.id !== created.id)]);
      notify('success', `Backup lengkap berhasil diunggah ke Google Drive (${created.name}).`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearCachedDriveAccessToken();
        setDriveToken(null);
        setNeedsAuth(true);
        setDriveError(err.message);
      }
      notify('error', err instanceof Error ? err.message : 'Gagal mengunggah backup ke Google Drive.');
    } finally {
      setUploadingDrive(false);
    }
  };

  const handlePrepareDriveRestore = async (file: DriveBackupFileItem) => {
    const token = driveToken || getCachedDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setMutatingAction(true);
    setDriveError(null);
    try {
      const payload = await downloadDriveBackup(token, file.id);
      setPendingAction({
        kind: 'RESTORE_DRIVE',
        file,
        payload,
        summaryText: summarizeBackupPayload(payload),
      });
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearCachedDriveAccessToken();
        setDriveToken(null);
        setNeedsAuth(true);
        setDriveError(err.message);
      }
      notify('error', err instanceof Error ? err.message : 'Gagal mengunduh file cadangan dari Google Drive.');
    } finally {
      setMutatingAction(false);
    }
  };

  const executeRestorePayload = async (payload: Record<string, unknown>, sourceLabel: string) => {
    const res = await apiFetch<{ ok: boolean; restoredAt: string; restoredCounts: Record<string, number> }>(
      '/api/backup/full-restore',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (payload.clientState && typeof payload.clientState === 'object' && !Array.isArray(payload.clientState)) {
      restoreClientAppState(payload.clientState as Record<string, unknown>);
    }
    await Promise.all([
      refreshPortfolios(),
      refreshWatchlists(),
      refreshJournal(),
      refreshPortfolioAlerts(),
      refreshWorkspaceSettingsAndState(),
    ]);
    const totalRestored = Object.values(res.restoredCounts ?? {}).reduce((a, b) => a + b, 0);
    notify('success', `Berhasil memulihkan ${totalRestored} item data aplikasi dari ${sourceLabel}.`);
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setMutatingAction(true);
    setDriveError(null);
    try {
      if (action.kind === 'RESTORE_LOCAL_FILE') {
        await executeRestorePayload(action.payload, action.fileName);
        setPendingAction(null);
        return;
      }

      if (action.kind === 'RESTORE_DRIVE') {
        await executeRestorePayload(action.payload, `Google Drive (${action.file.name})`);
        setPendingAction(null);
        return;
      }

      const token = driveToken || getCachedDriveAccessToken();
      if (!token) {
        setNeedsAuth(true);
        setPendingAction(null);
        return;
      }

      if (action.kind === 'OVERWRITE_DRIVE') {
        const bundle = await buildFullClientAndServerBundle();
        const updated = await overwriteDriveBackup(token, action.file.id, bundle);
        setDriveFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        notify('success', `File cadangan "${updated.name}" di Google Drive berhasil diperbarui.`);
      } else if (action.kind === 'DELETE_DRIVE') {
        await deleteDriveBackup(token, action.file.id);
        setDriveFiles((prev) => prev.filter((f) => f.id !== action.file.id));
        notify('info', `File cadangan "${action.file.name}" telah dihapus dari Google Drive.`);
      }
      setPendingAction(null);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearCachedDriveAccessToken();
        setDriveToken(null);
        setNeedsAuth(true);
        setDriveError(err.message);
      }
      notify('error', err instanceof Error ? err.message : 'Operasi backup/restore gagal dijalankan.');
    } finally {
      setMutatingAction(false);
    }
  };

  return (
    <Panel testId="google-drive-backup-panel">
      <SectionHeader
        title="Simpan Data Aplikasi & Backup Cloud Google Drive"
        meta={[
          lastLocalSave ? `Tersimpan ${formatDateTimeId(lastLocalSave.savedAt)}` : 'Backup Penuh v2',
          !needsAuth && driveUser ? `Google Drive: ${driveUser.email || 'Terhubung'}` : 'Google Drive Belum Terhubung',
        ]}
      />

      <div className="wt-panel-pad space-y-4 text-xs">
        {/* Local Save & Full JSON Export / Import */}
        <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]/60 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5 max-w-2xl">
              <div className="font-semibold text-[var(--wt-text)] flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                <span>Simpan Data &amp; Cadangan Lokal (Isi Aplikasi Keseluruhan)</span>
              </div>
              <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">
                Mencakup seluruh portofolio, transaksi, mutasi kas, target alokasi, watchlist, alert, tesis &amp; catatan riset, strategi kuantitatif, data research workbench, serta preferensi tampilan dan pengaturan akun.
              </p>
            </div>
            {lastLocalSave && (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[var(--wt-positive)]/10 text-[var(--wt-positive)] text-[11px] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lastLocalSave.summary.totalRecords} rekaman tersimpan</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveLocalNow}
              disabled={savingLocal}
              data-testid="save-data-local-btn"
              className="wt-btn-primary"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingLocal ? 'Menyimpan Data...' : 'Simpan Data Sekarang'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadFullBackup}
              data-testid="download-full-backup-btn"
              className="wt-btn-secondary"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh File Backup (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="restore-local-file-btn"
              className="wt-btn-secondary"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Pulihkan dari File (.json)</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleLocalFilePicked}
              className="hidden"
              aria-label="Pilih file cadangan JSON untuk dipulihkan"
            />
          </div>

          {lastLocalSave && (
            <div className="text-[10.5px] font-mono text-[var(--wt-muted)] flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-[var(--wt-border)]/70">
              <span>File: {lastLocalSave.fileName}</span>
              <span>Mode: {lastLocalSave.storageMode}</span>
              <span>SHA-256: {lastLocalSave.checksumSha256.slice(0, 16)}…</span>
            </div>
          )}
        </div>

        {/* Google Drive Cloud Backup Section */}
        <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-semibold text-[var(--wt-text)] flex items-center gap-1.5">
                <FolderArchive className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                <span>Backup Cloud Google Drive (Wealth Management)</span>
              </div>
              <p className="text-[11px] text-[var(--wt-muted)]">
                Simpan salinan cadangan penuh aplikasi ke Google Drive pribadi Anda di folder WealthRio Backups agar aman lintas perangkat dan mudah dipulihkan kapan saja.
              </p>
            </div>

            {!needsAuth && driveUser && (
              <div className="flex items-center gap-2">
                <div className="text-right">
                  <div className="text-[11px] font-semibold text-[var(--wt-text)]">
                    {driveUser.displayName || 'Akun Google'}
                  </div>
                  <div className="text-[10px] text-[var(--wt-muted)] font-mono">{driveUser.email}</div>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  className="wt-btn-secondary !h-8 !px-2.5 text-[11px]"
                  title="Putuskan koneksi Google Drive"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Keluar</span>
                </button>
              </div>
            )}
          </div>

          {driveError && (
            <div className="p-2.5 rounded-lg border border-[var(--wt-negative)]/40 bg-[var(--wt-negative)]/10 text-[var(--wt-negative)] flex items-start gap-2 text-[11px]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{driveError}</span>
            </div>
          )}

          {needsAuth ? (
            <div className="p-3 rounded-lg border border-dashed border-[var(--wt-border-strong)] bg-[var(--wt-elevated)]/40 flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-[var(--wt-muted)] max-w-lg">
                Masuk dengan akun Google Anda untuk mengaktifkan unggah, sinkronisasi, dan pemulihan file backup aplikasi di folder <strong className="text-[var(--wt-text)]">WealthRio Backups</strong> Google Drive Anda.
              </div>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                data-testid="google-drive-signin-btn"
                className="gsi-material-button inline-flex items-center gap-2.5 h-10 px-4 rounded-md border border-[#747775]/40 bg-white text-[#1F1F1F] hover:bg-[#F8FAFD] active:bg-[#E8EAED] shadow-xs font-medium text-[13px] transition-colors disabled:opacity-60"
              >
                <span className="gsi-material-button-icon w-4 h-4 shrink-0">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </span>
                <span className="gsi-material-button-contents">
                  {signingIn ? 'Menghubungkan...' : 'Sign in with Google'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUploadNewToDrive}
                    disabled={uploadingDrive || mutatingAction}
                    data-testid="upload-new-drive-backup-btn"
                    className="wt-btn-primary"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>{uploadingDrive ? 'Mengunggah Backup...' : 'Backup Penuh ke Google Drive'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => driveToken && void fetchDriveFilesWithToken(driveToken)}
                    disabled={loadingDriveFiles}
                    className="wt-btn-secondary"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingDriveFiles ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang Daftar</span>
                  </button>
                </div>
                <span className="text-[11px] text-[var(--wt-muted)]">
                  {driveFiles.length} file cadangan tersimpan di Drive
                </span>
              </div>

              <div className={`border border-[var(--wt-border)] rounded-lg overflow-hidden ${compact ? 'max-h-56 overflow-y-auto' : ''}`}>
                {loadingDriveFiles && driveFiles.length === 0 ? (
                  <div className="p-4 text-center text-[11px] text-[var(--wt-muted)]">
                    Memuat daftar cadangan dari Google Drive...
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="p-4 text-center text-[11px] text-[var(--wt-muted)]">
                    Belum ada file cadangan di folder WealthRio Backups. Klik tombol Backup Penuh ke Google Drive di atas untuk menyimpan salinan pertama Anda.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--wt-border)]">
                    {driveFiles.map((file) => (
                      <div
                        key={file.id}
                        className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--wt-surface)] hover:bg-[var(--wt-elevated)]/40 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-[11.5px] font-semibold text-[var(--wt-text)] truncate">
                            {file.name}
                          </div>
                          <div className="text-[10.5px] text-[var(--wt-muted)] flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                            <span>Diperbarui: {formatDateTimeId(file.modifiedTime)}</span>
                            <span>Ukuran: {formatBytes(file.size)}</span>
                            {file.appProperties?.totalRecords && (
                              <span>{file.appProperties.totalRecords} rekaman</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPendingAction({ kind: 'OVERWRITE_DRIVE', file })}
                            disabled={mutatingAction}
                            title="Timpa file cadangan ini dengan kondisi aplikasi terkini"
                            className="wt-btn-secondary !h-7 !px-2 text-[11px]"
                          >
                            <CloudUpload className="w-3 h-3" />
                            <span>Perbarui</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrepareDriveRestore(file)}
                            disabled={mutatingAction}
                            title="Pulihkan seluruh data aplikasi dari file cadangan ini"
                            className="wt-btn-secondary !h-7 !px-2 text-[11px] text-[var(--wt-blue)]"
                          >
                            <CloudDownload className="w-3 h-3" />
                            <span>Pulihkan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingAction({ kind: 'DELETE_DRIVE', file })}
                            disabled={mutatingAction}
                            title="Hapus file cadangan ini dari Google Drive"
                            className="wt-btn-secondary !h-7 !px-2 text-[11px] text-[var(--wt-negative)]"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Explicit User Confirmation Dialog for Mutating / Destructive Operations */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--wt-border-strong)] bg-[var(--wt-surface)] shadow-2xl p-4 space-y-3 text-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--wt-warning)]/15 text-[var(--wt-warning)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 id="drive-confirm-title" className="font-heading text-sm font-semibold text-[var(--wt-text)]">
                  {pendingAction.kind === 'OVERWRITE_DRIVE' && 'Timpa File Cadangan di Google Drive?'}
                  {pendingAction.kind === 'DELETE_DRIVE' && 'Hapus File Cadangan dari Google Drive?'}
                  {(pendingAction.kind === 'RESTORE_DRIVE' || pendingAction.kind === 'RESTORE_LOCAL_FILE') &&
                    'Pulihkan Data Aplikasi dari Cadangan?'}
                </h3>
                <p className="text-[11.5px] text-[var(--wt-muted)] leading-relaxed">
                  {pendingAction.kind === 'OVERWRITE_DRIVE' && (
                    <>
                      Isi file <strong className="font-mono text-[var(--wt-text)]">{pendingAction.file.name}</strong> di Google Drive akan ditimpa dengan data aplikasi Anda saat ini. Versi sebelumnya akan tergantikan.
                    </>
                  )}
                  {pendingAction.kind === 'DELETE_DRIVE' && (
                    <>
                      Anda yakin ingin menghapus file <strong className="font-mono text-[var(--wt-text)]">{pendingAction.file.name}</strong> secara permanen dari Google Drive? Tindakan ini tidak dapat dibatalkan.
                    </>
                  )}
                  {pendingAction.kind === 'RESTORE_DRIVE' && (
                    <>
                      Data portofolio, transaksi, watchlist, tesis/catatan, pengaturan, dan preferensi pada profil aktif akan dipulihkan dari file Google Drive <strong className="font-mono text-[var(--wt-text)]">{pendingAction.file.name}</strong> ({pendingAction.summaryText}).
                    </>
                  )}
                  {pendingAction.kind === 'RESTORE_LOCAL_FILE' && (
                    <>
                      Data portofolio, transaksi, watchlist, tesis/catatan, pengaturan, dan preferensi pada profil aktif akan dipulihkan dari file <strong className="font-mono text-[var(--wt-text)]">{pendingAction.fileName}</strong> ({pendingAction.summaryText}).
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--wt-border)]">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={mutatingAction}
                className="wt-btn-secondary"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingAction}
                disabled={mutatingAction}
                data-testid="confirm-backup-mutation-btn"
                className={
                  pendingAction.kind === 'DELETE_DRIVE'
                    ? 'wt-btn-primary !bg-[var(--wt-negative)] !border-[var(--wt-negative)]'
                    : 'wt-btn-primary'
                }
              >
                {mutatingAction
                  ? 'Memproses...'
                  : pendingAction.kind === 'OVERWRITE_DRIVE'
                    ? 'Ya, Timpa File'
                    : pendingAction.kind === 'DELETE_DRIVE'
                      ? 'Ya, Hapus Permanen'
                      : 'Ya, Pulihkan Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
