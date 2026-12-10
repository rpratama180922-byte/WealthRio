'use strict';

const { app, ipcMain, shell } = require('electron');

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'github.com',
  'www.github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'raw.githubusercontent.com',
  'docs.github.com',
]);

function isTrustedSender(event, getAllowedOrigins) {
  try {
    const senderUrl = event && event.senderFrame ? event.senderFrame.url : '';
    if (!senderUrl) return false;
    const parsed = new URL(senderUrl);
    const allowed = typeof getAllowedOrigins === 'function' ? getAllowedOrigins() : [];
    return allowed.includes(parsed.origin);
  } catch {
    return false;
  }
}

function assertTrusted(event, getAllowedOrigins, channel) {
  if (!isTrustedSender(event, getAllowedOrigins)) {
    throw new Error(`Unauthorized IPC sender for channel "${channel}".`);
  }
}

function validateExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_EXTERNAL_HOSTS.has(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function registerIpcHandlers({
  updater,
  buildMeta,
  getAllowedOrigins,
  getBackendStatus,
  restartBackend,
  getDataDir,
  createWindow,
}) {
  const registeredChannels = [
    'app:get-version',
    'app:get-info',
    'updater:get-state',
    'updater:check',
    'updater:download',
    'updater:cancel',
    'updater:install',
    'backend:get-status',
    'backend:restart',
    'app:open-external',
    'app:open-new-window',
  ];

  // Ensure idempotent registration
  for (const ch of registeredChannels) {
    ipcMain.removeHandler(ch);
  }

  ipcMain.handle('app:get-version', (event) => {
    assertTrusted(event, getAllowedOrigins, 'app:get-version');
    return app.getVersion() || buildMeta.version || '1.0.0';
  });

  ipcMain.handle('app:get-info', (event) => {
    assertTrusted(event, getAllowedOrigins, 'app:get-info');
    return {
      appName: buildMeta.appName || app.getName() || 'WealthRio',
      version: app.getVersion() || buildMeta.version || '1.0.0',
      buildNumber: buildMeta.buildNumber || 'dev',
      releaseDate: buildMeta.releaseDate || null,
      commitSha: buildMeta.commitSha || 'local',
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron || '',
      nodeVersion: process.versions.node || '',
      chromeVersion: process.versions.chrome || '',
      isPackaged: app.isPackaged,
      repositoryUrl: updater.repositoryUrl,
      dataDir: typeof getDataDir === 'function' ? getDataDir() : '',
      backendStatus: typeof getBackendStatus === 'function' ? getBackendStatus() : null,
    };
  });

  ipcMain.handle('updater:get-state', (event) => {
    assertTrusted(event, getAllowedOrigins, 'updater:get-state');
    return updater.getState();
  });

  ipcMain.handle('updater:check', async (event) => {
    assertTrusted(event, getAllowedOrigins, 'updater:check');
    return updater.checkForUpdates({ silent: false });
  });

  ipcMain.handle('updater:download', async (event) => {
    assertTrusted(event, getAllowedOrigins, 'updater:download');
    return updater.downloadUpdate();
  });

  ipcMain.handle('updater:cancel', (event) => {
    assertTrusted(event, getAllowedOrigins, 'updater:cancel');
    return updater.cancelDownload();
  });

  ipcMain.handle('updater:install', (event) => {
    assertTrusted(event, getAllowedOrigins, 'updater:install');
    return updater.installUpdate();
  });

  ipcMain.handle('backend:get-status', (event) => {
    assertTrusted(event, getAllowedOrigins, 'backend:get-status');
    return typeof getBackendStatus === 'function' ? getBackendStatus() : null;
  });

  ipcMain.handle('backend:restart', async (event) => {
    assertTrusted(event, getAllowedOrigins, 'backend:restart');
    if (typeof restartBackend !== 'function') {
      return { ok: false, error: 'RESTART_UNSUPPORTED' };
    }
    return restartBackend();
  });

  ipcMain.handle('app:open-external', async (event, rawUrl) => {
    assertTrusted(event, getAllowedOrigins, 'app:open-external');
    const safeUrl = validateExternalUrl(rawUrl);
    if (!safeUrl) {
      return { ok: false, error: 'URL_NOT_ALLOWED' };
    }
    await shell.openExternal(safeUrl);
    return { ok: true };
  });

  ipcMain.handle('app:open-new-window', (event) => {
    assertTrusted(event, getAllowedOrigins, 'app:open-new-window');
    if (typeof createWindow === 'function') {
      createWindow();
      return { ok: true };
    }
    return { ok: false, error: 'WINDOW_CREATION_UNAVAILABLE' };
  });

  return () => {
    for (const ch of registeredChannels) {
      ipcMain.removeHandler(ch);
    }
  };
}

module.exports = {
  registerIpcHandlers,
  validateExternalUrl,
  isTrustedSender,
};
