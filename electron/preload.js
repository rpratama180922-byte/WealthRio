'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_EVENT_CHANNELS = Object.freeze({
  UPDATE_STATUS: 'updater:status',
  MENU_ACTION: 'app:menu-action',
  BACKEND_STATUS: 'backend:status',
});

/**
 * Creates a memory-safe event subscription on an allowlisted IPC channel.
 * Returns an unsubscribe function to prevent listener leaks across mounts.
 */
function createSafeSubscription(channel, callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('Event callback must be a function.');
  }
  const listener = (_event, payload) => {
    try {
      callback(payload);
    } catch {
      // Never allow renderer callback errors to break preload bridge
    }
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const desktopAPI = Object.freeze({
  isDesktop: true,
  platform: process.platform,

  getAppVersion: () => ipcRenderer.invoke('app:get-version'),
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),

  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  cancelDownload: () => ipcRenderer.invoke('updater:cancel'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  getUpdateState: () => ipcRenderer.invoke('updater:get-state'),

  getBackendStatus: () => ipcRenderer.invoke('backend:get-status'),
  restartBackend: () => ipcRenderer.invoke('backend:restart'),

  openExternal: (url) => {
    if (typeof url !== 'string' || url.trim().length === 0) {
      return Promise.resolve({ ok: false, error: 'INVALID_URL' });
    }
    return ipcRenderer.invoke('app:open-external', url.trim());
  },

  openNewWindow: () => ipcRenderer.invoke('app:open-new-window'),

  onUpdateStatus: (callback) =>
    createSafeSubscription(ALLOWED_EVENT_CHANNELS.UPDATE_STATUS, callback),

  onMenuAction: (callback) =>
    createSafeSubscription(ALLOWED_EVENT_CHANNELS.MENU_ACTION, callback),

  onBackendStatus: (callback) =>
    createSafeSubscription(ALLOWED_EVENT_CHANNELS.BACKEND_STATUS, callback),
});

contextBridge.exposeInMainWorld('desktopAPI', desktopAPI);
