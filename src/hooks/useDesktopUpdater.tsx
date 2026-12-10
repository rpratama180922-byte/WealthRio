import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DesktopAppInfo,
  DesktopBackendStatus,
  DesktopUpdateState,
} from '../types/desktop.d.ts';

export type UpdateCenterTab = 'updates' | 'changelog' | 'about';

const DEFAULT_REPO_URL = 'https://github.com/shoesre7-wq/WealthRio';

const WEB_FALLBACK_UPDATE_STATE: DesktopUpdateState = {
  appName: 'WealthRio',
  currentVersion: '1.2.0',
  latestVersion: '1.2.0',
  buildNumber: 'web',
  releaseDate: null,
  releaseName: 'WealthRio v1.2.0 Jaringan Tangguh, AI Multi-Provider, dan Keamanan PIN',
  changelog:
    'Perbaikan jaringan non-blocking Stale-While-Revalidate, mesin AI multi-provider yang selalu aktif, perlindungan PIN sejak pengaturan awal, tipografi angka proporsional, Google Drive Cloud Backup, dan modul edukasi lengkap.',
  status: 'idle',
  progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
  message: 'Siap memeriksa pembaruan terbaru dari GitHub Releases (app-update.yml).',
  error: null,
  lastCheckedAt: null,
  canCancel: false,
  isPackaged: false,
  repositoryUrl: DEFAULT_REPO_URL,
  releaseUrl: `${DEFAULT_REPO_URL}/releases`,
  downloadUrl: null,
  channel: 'latest',
  configSource: 'app-update.yml',
};

interface DesktopContextValue {
  isDesktop: boolean;
  appVersion: string;
  appInfo: DesktopAppInfo | null;
  updateState: DesktopUpdateState;
  backendStatus: DesktopBackendStatus | null;
  modalOpen: boolean;
  activeTab: UpdateCenterTab;
  busyAction: 'checking' | 'downloading' | 'canceling' | 'installing' | 'restarting-backend' | null;
  openUpdateCenter: (tab?: UpdateCenterTab) => void;
  closeUpdateCenter: () => void;
  setActiveTab: (tab: UpdateCenterTab) => void;
  checkForUpdates: () => Promise<void>;
  downloadUpdate: () => Promise<void>;
  cancelDownload: () => Promise<void>;
  installUpdate: () => Promise<void>;
  restartBackend: () => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
}

const DesktopContext = createContext<DesktopContextValue | null>(null);

export function DesktopProvider({ children }: { children: React.ReactNode }) {
  const api = typeof window !== 'undefined' ? window.desktopAPI : undefined;
  const isDesktop = Boolean(api?.isDesktop);

  const [appVersion, setAppVersion] = useState<string>('1.2.0');
  const [appInfo, setAppInfo] = useState<DesktopAppInfo | null>(null);
  const [updateState, setUpdateState] = useState<DesktopUpdateState>(
    isDesktop
      ? {
          ...WEB_FALLBACK_UPDATE_STATE,
          status: 'idle',
          buildNumber: 'loading...',
          message: 'Siap memeriksa pembaruan terbaru dari GitHub Releases.',
        }
      : WEB_FALLBACK_UPDATE_STATE
  );
  const [backendStatus, setBackendStatus] = useState<DesktopBackendStatus | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<UpdateCenterTab>('updates');
  const [busyAction, setBusyAction] = useState<DesktopContextValue['busyAction']>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!api?.isDesktop) {
      let active = true;
      void fetch('/api/updates/status', { headers: { Accept: 'application/json' } })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as DesktopUpdateState;
        })
        .then((next) => {
          if (!active || !mountedRef.current || !next) return;
          setUpdateState(next);
          if (next.currentVersion) setAppVersion(next.currentVersion);
        })
        .catch(() => {
          if (!active || !mountedRef.current) return;
          setUpdateState((prev) => ({
            ...prev,
            status: 'unsupported',
            message: 'Tidak dapat memuat status pembaruan otomatis dari server.',
          }));
        });
      return () => {
        active = false;
      };
    }

    let unsubUpdate: (() => void) | undefined;
    let unsubMenu: (() => void) | undefined;
    let unsubBackend: (() => void) | undefined;

    void Promise.allSettled([
      api.getAppVersion(),
      api.getAppInfo(),
      api.getUpdateState(),
      api.getBackendStatus(),
    ]).then(([verRes, infoRes, updRes, backRes]) => {
      if (!mountedRef.current) return;
      if (verRes.status === 'fulfilled' && typeof verRes.value === 'string') {
        setAppVersion(verRes.value);
      }
      if (infoRes.status === 'fulfilled' && infoRes.value) {
        setAppInfo(infoRes.value);
        if (infoRes.value.version) setAppVersion(infoRes.value.version);
        if (infoRes.value.backendStatus) setBackendStatus(infoRes.value.backendStatus);
      }
      if (updRes.status === 'fulfilled' && updRes.value) {
        setUpdateState(updRes.value);
      }
      if (backRes.status === 'fulfilled' && backRes.value) {
        setBackendStatus(backRes.value);
      }
    });

    unsubUpdate = api.onUpdateStatus((next) => {
      if (!mountedRef.current || !next) return;
      setUpdateState(next);
      if (next.status !== 'checking' && next.status !== 'downloading' && next.status !== 'installing') {
        setBusyAction(null);
      }
    });

    unsubMenu = api.onMenuAction((evt) => {
      if (!mountedRef.current || !evt) return;
      if (evt.action === 'check-for-updates') {
        setActiveTab('updates');
        setModalOpen(true);
      } else if (evt.action === 'view-changelog') {
        setActiveTab('changelog');
        setModalOpen(true);
      } else if (evt.action === 'about') {
        setActiveTab('about');
        setModalOpen(true);
      }
    });

    unsubBackend = api.onBackendStatus((status) => {
      if (!mountedRef.current || !status) return;
      setBackendStatus(status);
    });

    return () => {
      unsubUpdate?.();
      unsubMenu?.();
      unsubBackend?.();
    };
  }, [api]);

  const openUpdateCenter = useCallback((tab: UpdateCenterTab = 'updates') => {
    setActiveTab(tab);
    setModalOpen(true);
  }, []);

  const closeUpdateCenter = useCallback(() => {
    setModalOpen(false);
  }, []);

  const checkForUpdates = useCallback(async () => {
    setBusyAction('checking');
    if (!api?.isDesktop) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'checking',
        error: null,
        message: 'Memeriksa pembaruan terbaru di GitHub Releases...',
      }));
      try {
        const res = await fetch('/api/updates/check', {
          method: 'POST',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = (await res.json()) as DesktopUpdateState;
        if (mountedRef.current && next) {
          setUpdateState(next);
          if (next.currentVersion) setAppVersion(next.currentVersion);
        }
      } catch (err) {
        if (mountedRef.current) {
          setUpdateState((prev) => ({
            ...prev,
            status: 'error',
            error: err instanceof Error ? err.message : String(err),
            message: 'Tidak dapat memeriksa pembaruan. Periksa koneksi internet dan coba kembali.',
          }));
        }
      } finally {
        if (mountedRef.current) setBusyAction(null);
      }
      return;
    }

    try {
      const next = await api.checkForUpdates();
      if (mountedRef.current && next) {
        setUpdateState(next);
      }
    } catch (err) {
      if (mountedRef.current) {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          error: err instanceof Error ? err.message : String(err),
          message: 'Tidak dapat memeriksa pembaruan. Periksa koneksi internet dan coba kembali.',
        }));
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }, [api]);

  const downloadUpdate = useCallback(async () => {
    if (!api?.isDesktop) return;
    setBusyAction('downloading');
    try {
      const res = await api.downloadUpdate();
      if (mountedRef.current && res?.state) {
        setUpdateState(res.state);
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }, [api]);

  const cancelDownload = useCallback(async () => {
    if (!api?.isDesktop) return;
    setBusyAction('canceling');
    try {
      const res = await api.cancelDownload();
      if (mountedRef.current && res?.state) {
        setUpdateState(res.state);
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }, [api]);

  const installUpdate = useCallback(async () => {
    if (!api?.isDesktop) return;
    setBusyAction('installing');
    try {
      const res = await api.installUpdate();
      if (mountedRef.current && res?.state) {
        setUpdateState(res.state);
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }, [api]);

  const restartBackend = useCallback(async () => {
    if (!api?.isDesktop) return;
    setBusyAction('restarting-backend');
    try {
      const res = await api.restartBackend();
      if (mountedRef.current && res?.state) {
        setBackendStatus(res.state);
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }, [api]);

  const openExternalUrl = useCallback(
    async (url: string) => {
      if (api?.isDesktop) {
        await api.openExternal(url);
        return;
      }
      if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    },
    [api]
  );

  const value = useMemo<DesktopContextValue>(
    () => ({
      isDesktop,
      appVersion,
      appInfo,
      updateState,
      backendStatus,
      modalOpen,
      activeTab,
      busyAction,
      openUpdateCenter,
      closeUpdateCenter,
      setActiveTab,
      checkForUpdates,
      downloadUpdate,
      cancelDownload,
      installUpdate,
      restartBackend,
      openExternalUrl,
    }),
    [
      isDesktop,
      appVersion,
      appInfo,
      updateState,
      backendStatus,
      modalOpen,
      activeTab,
      busyAction,
      openUpdateCenter,
      closeUpdateCenter,
      checkForUpdates,
      downloadUpdate,
      cancelDownload,
      installUpdate,
      restartBackend,
      openExternalUrl,
    ]
  );

  return <DesktopContext.Provider value={value}>{children}</DesktopContext.Provider>;
}

export function useDesktopUpdater(): DesktopContextValue {
  const ctx = useContext(DesktopContext);
  if (!ctx) {
    throw new Error('useDesktopUpdater must be used inside DesktopProvider.');
  }
  return ctx;
}
