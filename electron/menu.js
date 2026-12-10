'use strict';

const { app, BrowserWindow, Menu, dialog, shell } = require('electron');

function getActiveWindow() {
  const focused = BrowserWindow.getFocusedWindow();
  if (focused && !focused.isDestroyed()) return focused;
  const all = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
  return all[0] || null;
}

function sendMenuAction(action, payload = {}) {
  const win = getActiveWindow();
  if (!win) return false;
  if (win.isMinimized()) win.restore();
  win.focus();
  win.webContents.send('app:menu-action', { action, ...payload });
  return true;
}

function createAppMenu({ createWindow, updater, buildMeta }) {
  const isMac = process.platform === 'darwin';
  const appName = buildMeta.appName || 'WealthRio';
  const version = app.getVersion() || buildMeta.version || '1.0.0';

  const triggerCheckForUpdates = async () => {
    const sent = sendMenuAction('check-for-updates');
    const result = await updater.checkForUpdates({ silent: false });
    if (!sent) {
      await dialog.showMessageBox({
        type: result.status === 'error' ? 'error' : 'info',
        title: `${appName} — Check for Updates`,
        message: result.message || `Versi saat ini: v${version}`,
        detail:
          result.status === 'available'
            ? `Versi saat ini: v${result.currentVersion}\nVersi terbaru: v${result.latestVersion}\n\n${result.changelog || ''}`
            : `Versi saat ini: v${result.currentVersion}`,
      });
    }
  };

  const triggerViewChangelog = () => {
    const sent = sendMenuAction('view-changelog');
    if (!sent) {
      const st = updater.getState();
      void dialog.showMessageBox({
        type: 'info',
        title: `${appName} — Changelog`,
        message: `${appName} v${st.latestVersion || version}`,
        detail: st.changelog || 'Buka jendela aplikasi atau GitHub Releases untuk melihat changelog lengkap.',
      });
    }
  };

  const triggerAboutApplication = () => {
    const sent = sendMenuAction('about');
    if (!sent) {
      void dialog.showMessageBox({
        type: 'info',
        title: `About ${appName}`,
        message: `${appName} Desktop Application`,
        detail: [
          `Version: v${version}`,
          `Build: ${buildMeta.buildNumber || 'dev'}`,
          `Electron: ${process.versions.electron}`,
          `Node.js: ${process.versions.node}`,
          `Repository: ${updater.repositoryUrl}`,
        ].join('\n'),
      });
    }
  };

  const template = [
    ...(isMac
      ? [
          {
            label: appName,
            submenu: [
              { label: `About ${appName} (v${version})`, click: triggerAboutApplication },
              { label: 'Check for Updates...', click: () => void triggerCheckForUpdates() },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Window',
          accelerator: 'CmdOrCtrl+N',
          click: () => createWindow(),
        },
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            const win = getActiveWindow();
            if (win) win.webContents.reload();
          },
        },
        {
          label: 'Minimize',
          accelerator: 'CmdOrCtrl+M',
          role: 'minimize',
        },
        { type: 'separator' },
        isMac ? { label: 'Close Window', role: 'close' } : { label: 'Quit', accelerator: 'CmdOrCtrl+Q', role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', role: 'undo' },
        { label: 'Redo', role: 'redo' },
        { type: 'separator' },
        { label: 'Cut', role: 'cut' },
        { label: 'Copy', role: 'copy' },
        { label: 'Paste', role: 'paste' },
        { label: 'Select All', role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          role: 'reload',
        },
        {
          label: 'Force Reload',
          accelerator: 'CmdOrCtrl+Shift+R',
          role: 'forceReload',
        },
        {
          label: 'Toggle Fullscreen',
          accelerator: isMac ? 'Ctrl+Command+F' : 'F11',
          role: 'togglefullscreen',
        },
        { type: 'separator' },
        {
          label: 'Developer Tools',
          accelerator: isMac ? 'Alt+Command+I' : 'CmdOrCtrl+Shift+I',
          role: 'toggleDevTools',
        },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check for Updates',
          click: () => void triggerCheckForUpdates(),
        },
        {
          label: 'View Changelog',
          click: triggerViewChangelog,
        },
        {
          label: 'About Application',
          click: triggerAboutApplication,
        },
        { type: 'separator' },
        {
          label: 'Visit GitHub Repository',
          click: () => {
            void shell.openExternal(updater.repositoryUrl);
          },
        },
        { type: 'separator' },
        {
          label: `${appName} v${version}`,
          enabled: false,
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
  return menu;
}

module.exports = {
  createAppMenu,
};
