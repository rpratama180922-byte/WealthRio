'use strict';

const { app, net } = require('electron');

const REPO_OWNER = process.env.WEALTHRIO_UPDATE_OWNER || 'shoesre7-wq';
const REPO_NAME = process.env.WEALTHRIO_UPDATE_REPO || 'WealthRio';
const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
const RELEASES_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;

const MSG_UP_TO_DATE = 'Anda sudah menggunakan versi terbaru aplikasi.';
const MSG_CHECK_FAILED = 'Tidak dapat memeriksa pembaruan. Periksa koneksi internet dan coba kembali.';

function normalizeVersion(raw) {
  if (!raw || typeof raw !== 'string') return '0.0.0';
  return raw.trim().replace(/^v/i, '');
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a).split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function stripHtmlTags(input) {
  return String(input || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatReleaseNotes(releaseNotes) {
  if (!releaseNotes) return '';
  if (typeof releaseNotes === 'string') {
    return stripHtmlTags(releaseNotes);
  }
  if (Array.isArray(releaseNotes)) {
    return releaseNotes
      .map((entry) => {
        if (!entry) return '';
        const ver = entry.version ? `### v${normalizeVersion(entry.version)}\n` : '';
        const note = stripHtmlTags(entry.note || '');
        return `${ver}${note}`.trim();
      })
      .filter(Boolean)
      .join('\n\n');
  }
  return '';
}

function createUpdaterService({ buildMeta, broadcast }) {
  let autoUpdater = null;
  let CancellationToken = null;
  let activeCancelToken = null;
  let startupTimer = null;
  let checkInFlight = false;
  let silentCheckActive = false;
  let downloadInFlight = false;

  const isPackaged = app.isPackaged;
  const currentVersion = app.getVersion() || buildMeta.version || '1.0.0';
  const allowAutoInstallOnQuit = process.env.WEALTHRIO_AUTO_INSTALL_ON_QUIT === 'true';

  const state = {
    appName: buildMeta.appName || 'WealthRio',
    currentVersion,
    latestVersion: currentVersion,
    buildNumber: buildMeta.buildNumber || 'dev',
    releaseDate: buildMeta.releaseDate || null,
    releaseName: null,
    changelog: '',
    status: 'idle', // idle | checking | available | downloading | downloaded | installing | up-to-date | error | unsupported
    progress: {
      percent: 0,
      transferred: 0,
      total: 0,
      bytesPerSecond: 0,
    },
    message: 'Siap memeriksa pembaruan dari GitHub Releases.',
    error: null,
    lastCheckedAt: null,
    canCancel: false,
    isPackaged,
    repositoryUrl: REPO_URL,
  };

  function emitState(patch = {}) {
    Object.assign(state, patch);
    const snapshot = getState();
    if (typeof broadcast === 'function') {
      broadcast('updater:status', snapshot);
    }
    return snapshot;
  }

  function getState() {
    return {
      ...state,
      progress: { ...state.progress },
    };
  }

  function setupElectronUpdater() {
    try {
      const updaterPkg = require('electron-updater');
      autoUpdater = updaterPkg.autoUpdater;
      CancellationToken = updaterPkg.CancellationToken;
    } catch (err) {
      console.error('[updater] Failed to load electron-updater:', err instanceof Error ? err.message : String(err));
      autoUpdater = null;
      return;
    }

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = allowAutoInstallOnQuit;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;

    autoUpdater.on('checking-for-update', () => {
      emitState({
        status: 'checking',
        error: null,
        message: 'Memeriksa pembaruan terbaru di GitHub Releases...',
      });
    });

    autoUpdater.on('update-available', (info) => {
      checkInFlight = false;
      const nextVer = normalizeVersion(info && info.version ? String(info.version) : currentVersion);
      emitState({
        status: 'available',
        latestVersion: nextVer,
        releaseDate: (info && info.releaseDate) || state.releaseDate,
        releaseName: (info && info.releaseName) || `v${nextVer}`,
        changelog: formatReleaseNotes(info && info.releaseNotes) || 'Lihat catatan rilis lengkap di GitHub Releases.',
        progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
        error: null,
        lastCheckedAt: new Date().toISOString(),
        canCancel: false,
        message: `Pembaruan versi v${nextVer} tersedia untuk diunduh.`,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      checkInFlight = false;
      const latestVer = normalizeVersion(info && info.version ? String(info.version) : currentVersion);
      emitState({
        status: 'up-to-date',
        latestVersion: latestVer,
        releaseDate: (info && info.releaseDate) || state.releaseDate,
        releaseName: (info && info.releaseName) || `v${latestVer}`,
        changelog: formatReleaseNotes(info && info.releaseNotes) || state.changelog,
        progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
        error: null,
        lastCheckedAt: new Date().toISOString(),
        canCancel: false,
        message: MSG_UP_TO_DATE,
      });
    });

    autoUpdater.on('download-progress', (progressObj) => {
      const percent = Number.isFinite(progressObj && progressObj.percent)
        ? Math.max(0, Math.min(100, Number(progressObj.percent.toFixed(1))))
        : 0;
      emitState({
        status: 'downloading',
        progress: {
          percent,
          transferred: Number(progressObj && progressObj.transferred) || 0,
          total: Number(progressObj && progressObj.total) || 0,
          bytesPerSecond: Number(progressObj && progressObj.bytesPerSecond) || 0,
        },
        canCancel: Boolean(activeCancelToken),
        error: null,
        message: `Mengunduh pembaruan... ${percent.toFixed(1)}%`,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      downloadInFlight = false;
      activeCancelToken = null;
      const nextVer = normalizeVersion(info && info.version ? String(info.version) : state.latestVersion);
      emitState({
        status: 'downloaded',
        latestVersion: nextVer,
        releaseDate: (info && info.releaseDate) || state.releaseDate,
        releaseName: (info && info.releaseName) || `v${nextVer}`,
        changelog: formatReleaseNotes(info && info.releaseNotes) || state.changelog,
        progress: {
          percent: 100,
          transferred: state.progress.total || state.progress.transferred,
          total: state.progress.total || state.progress.transferred,
          bytesPerSecond: 0,
        },
        canCancel: false,
        error: null,
        message: `Versi v${nextVer} selesai diunduh dan diverifikasi. Klik Restart & Install untuk menerapkan.`,
      });
    });

    autoUpdater.on('update-cancelled', () => {
      downloadInFlight = false;
      activeCancelToken = null;
      emitState({
        status: 'available',
        progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
        canCancel: false,
        error: null,
        message: 'Unduhan pembaruan dibatalkan oleh pengguna.',
      });
    });

    autoUpdater.on('error', (err) => {
      checkInFlight = false;
      downloadInFlight = false;
      activeCancelToken = null;
      const detail = err instanceof Error ? err.message : String(err || 'Unknown updater error');
      const isNoReleases = /no published versions on github/i.test(detail);
      if (isNoReleases) {
        emitState({
          status: 'up-to-date',
          latestVersion: currentVersion,
          releaseName: `v${currentVersion}`,
          changelog: 'Belum ada GitHub Release yang dipublikasikan untuk repository ini.',
          canCancel: false,
          lastCheckedAt: new Date().toISOString(),
          error: null,
          message: MSG_UP_TO_DATE,
        });
        return;
      }
      if (silentCheckActive) {
        console.warn('[updater] Silent background check skipped:', detail);
        return;
      }
      console.warn('[updater] Error:', detail);
      emitState({
        status: 'error',
        canCancel: false,
        lastCheckedAt: new Date().toISOString(),
        error: detail,
        message: MSG_CHECK_FAILED,
      });
    });
  }

  /**
   * Read-only GitHub Releases API check used when running unpackaged in development mode
   * so developers can test update detection and changelog presentation without crashing.
   */
  async function checkGitHubReleasesReadOnly() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const fetchImpl = typeof net.fetch === 'function' ? net.fetch.bind(net) : globalThis.fetch;
      const response = await fetchImpl(RELEASES_API_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `WealthRio-Desktop/${currentVersion}`,
        },
        signal: controller.signal,
      });

      if (response.status === 404) {
        return emitState({
          status: 'up-to-date',
          latestVersion: currentVersion,
          releaseName: `v${currentVersion}`,
          changelog: 'Belum ada GitHub Release yang dipublikasikan untuk repository ini.',
          error: null,
          lastCheckedAt: new Date().toISOString(),
          canCancel: false,
          message: MSG_UP_TO_DATE,
        });
      }

      if (!response.ok) {
        throw new Error(`GitHub Releases API HTTP ${response.status}`);
      }

      const payload = await response.json();
      const latestTag = normalizeVersion(payload.tag_name || payload.name || currentVersion);
      const releaseNotes = formatReleaseNotes(payload.body || '');
      const cmp = compareSemver(latestTag, currentVersion);

      if (cmp > 0) {
        return emitState({
          status: 'available',
          latestVersion: latestTag,
          releaseDate: payload.published_at || state.releaseDate,
          releaseName: payload.name || `v${latestTag}`,
          changelog: releaseNotes || 'Lihat detail pembaruan pada GitHub Releases.',
          error: null,
          lastCheckedAt: new Date().toISOString(),
          canCancel: false,
          message: `Pembaruan versi v${latestTag} tersedia di GitHub Releases (mode development).`,
        });
      }

      return emitState({
        status: 'up-to-date',
        latestVersion: latestTag,
        releaseDate: payload.published_at || state.releaseDate,
        releaseName: payload.name || `v${latestTag}`,
        changelog: releaseNotes || state.changelog,
        error: null,
        lastCheckedAt: new Date().toISOString(),
        canCancel: false,
        message: MSG_UP_TO_DATE,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkForUpdates(options = {}) {
    const silent = Boolean(options.silent);
    if (checkInFlight) {
      return getState();
    }
    if (downloadInFlight || state.status === 'downloaded' || state.status === 'installing') {
      return getState();
    }

    checkInFlight = true;
    silentCheckActive = silent;
    if (!silent) {
      emitState({
        status: 'checking',
        error: null,
        message: 'Memeriksa pembaruan terbaru di GitHub Releases...',
      });
    }

    try {
      if (!isPackaged) {
        const result = await checkGitHubReleasesReadOnly();
        checkInFlight = false;
        silentCheckActive = false;
        return result;
      }

      if (!autoUpdater) {
        checkInFlight = false;
        silentCheckActive = false;
        if (silent) return getState();
        return emitState({
          status: 'error',
          error: 'UPDATER_UNAVAILABLE',
          lastCheckedAt: new Date().toISOString(),
          message: MSG_CHECK_FAILED,
        });
      }

      await autoUpdater.checkForUpdates();
      checkInFlight = false;
      silentCheckActive = false;
      return getState();
    } catch (err) {
      checkInFlight = false;
      silentCheckActive = false;
      const detail = err instanceof Error ? err.message : String(err);
      if (/no published versions on github/i.test(detail)) {
        return emitState({
          status: 'up-to-date',
          latestVersion: currentVersion,
          releaseName: `v${currentVersion}`,
          changelog: 'Belum ada GitHub Release yang dipublikasikan untuk repository ini.',
          error: null,
          lastCheckedAt: new Date().toISOString(),
          canCancel: false,
          message: MSG_UP_TO_DATE,
        });
      }
      console.warn('[updater] Check failed:', detail);
      if (silent) {
        return emitState({
          status: 'idle',
          error: null,
          lastCheckedAt: new Date().toISOString(),
          message: 'Pemeriksaan pembaruan otomatis dilewati (offline atau GitHub tidak terjangkau).',
        });
      }
      return emitState({
        status: 'error',
        error: detail,
        lastCheckedAt: new Date().toISOString(),
        canCancel: false,
        message: MSG_CHECK_FAILED,
      });
    }
  }

  async function downloadUpdate() {
    if (downloadInFlight) {
      return { ok: true, state: getState(), message: 'Proses unduhan sedang berjalan.' };
    }
    if (state.status !== 'available') {
      return {
        ok: false,
        state: getState(),
        message: 'Tidak ada pembaruan siap diunduh saat ini.',
      };
    }

    if (!isPackaged) {
      return {
        ok: false,
        state: emitState({
          status: 'error',
          error: 'DEV_MODE_UNPACKAGED',
          message:
            'Unduhan installer otomatis hanya tersedia pada aplikasi desktop terpaket (installer). Pada mode development, buka halaman GitHub Releases secara manual.',
        }),
        message: 'Unduhan otomatis hanya tersedia pada build terpaket.',
      };
    }

    if (!autoUpdater) {
      return {
        ok: false,
        state: emitState({
          status: 'error',
          error: 'UPDATER_UNAVAILABLE',
          message: MSG_CHECK_FAILED,
        }),
        message: MSG_CHECK_FAILED,
      };
    }

    downloadInFlight = true;
    activeCancelToken = CancellationToken ? new CancellationToken() : null;
    emitState({
      status: 'downloading',
      progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
      canCancel: Boolean(activeCancelToken),
      error: null,
      message: 'Memulai unduhan paket pembaruan...',
    });

    try {
      await autoUpdater.downloadUpdate(activeCancelToken || undefined);
      return { ok: true, state: getState(), message: state.message };
    } catch (err) {
      downloadInFlight = false;
      const wasCancelled =
        err && (err.name === 'CancelledError' || String(err.message || '').toLowerCase().includes('cancel'));
      activeCancelToken = null;
      if (wasCancelled) {
        const next = emitState({
          status: 'available',
          progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
          canCancel: false,
          error: null,
          message: 'Unduhan pembaruan dibatalkan.',
        });
        return { ok: true, state: next, message: next.message };
      }
      const detail = err instanceof Error ? err.message : String(err);
      const next = emitState({
        status: 'error',
        canCancel: false,
        error: detail,
        message: MSG_CHECK_FAILED,
      });
      return { ok: false, state: next, message: next.message };
    }
  }

  function cancelDownload() {
    if (!downloadInFlight || !activeCancelToken) {
      return {
        ok: false,
        state: getState(),
        message: 'Tidak ada proses unduhan aktif yang dapat dibatalkan.',
      };
    }
    try {
      activeCancelToken.cancel();
      downloadInFlight = false;
      activeCancelToken = null;
      const next = emitState({
        status: 'available',
        progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
        canCancel: false,
        error: null,
        message: 'Unduhan pembaruan dibatalkan.',
      });
      return { ok: true, state: next, message: next.message };
    } catch (err) {
      return {
        ok: false,
        state: getState(),
        message: err instanceof Error ? err.message : 'Gagal membatalkan unduhan.',
      };
    }
  }

  function installUpdate() {
    if (!isPackaged || !autoUpdater) {
      return {
        ok: false,
        state: getState(),
        message: 'Instalasi otomatis hanya tersedia pada aplikasi terpaket.',
      };
    }
    if (state.status !== 'downloaded') {
      return {
        ok: false,
        state: getState(),
        message: 'Paket pembaruan belum selesai diunduh.',
      };
    }
    emitState({
      status: 'installing',
      canCancel: false,
      message: 'Memulai ulang aplikasi untuk memasang pembaruan...',
    });

    setImmediate(() => {
      try {
        autoUpdater.quitAndInstall(false, true);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        emitState({
          status: 'error',
          error: detail,
          message: 'Gagal memulai instalasi pembaruan. Coba lagi.',
        });
      }
    });

    return { ok: true, state: getState(), message: state.message };
  }

  function scheduleStartupCheck(delayMs = 6000) {
    if (process.env.WEALTHRIO_DISABLE_AUTO_UPDATE_CHECK === 'true') {
      return;
    }
    if (startupTimer) clearTimeout(startupTimer);
    startupTimer = setTimeout(() => {
      startupTimer = null;
      void checkForUpdates({ silent: true });
    }, delayMs);
    if (typeof startupTimer.unref === 'function') {
      startupTimer.unref();
    }
  }

  function dispose() {
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (activeCancelToken) {
      try {
        activeCancelToken.cancel();
      } catch {
        // ignore cancel errors during shutdown
      }
      activeCancelToken = null;
    }
  }

  setupElectronUpdater();

  return {
    getState,
    checkForUpdates,
    downloadUpdate,
    cancelDownload,
    installUpdate,
    scheduleStartupCheck,
    dispose,
    repositoryUrl: REPO_URL,
  };
}

module.exports = {
  createUpdaterService,
  compareSemver,
  formatReleaseNotes,
  MSG_UP_TO_DATE,
  MSG_CHECK_FAILED,
  REPO_URL,
};
