'use strict';

const {
  app,
  BrowserWindow,
  Notification,
  dialog,
  session,
  shell,
  utilityProcess,
} = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const { createAppMenu } = require('./menu');
const { registerIpcHandlers, validateExternalUrl } = require('./ipc-handlers');
const { createUpdaterService } = require('./updater');

const APP_NAME = 'WealthRio';
const DEV_SERVER_URL = process.env.ELECTRON_DEV_URL || 'http://127.0.0.1:3000';
const IS_DEV_MODE =
  process.argv.includes('--dev') ||
  Boolean(process.env.ELECTRON_DEV_URL) ||
  process.env.NODE_ENV === 'development';

app.setName(APP_NAME);

// Single-instance lock prevents duplicate embedded server instances and protects local data integrity
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let isQuitting = false;
let backendProcess = null;
let backendPort = null;
let appOrigin = null;
let appStartUrl = null;
let updaterService = null;

const backendState = {
  mode: IS_DEV_MODE ? 'external-dev' : 'embedded',
  state: 'starting', // starting | ready | degraded | stopped | error
  url: null,
  port: null,
  pid: null,
  lastError: null,
  restartCount: 0,
};

function loadBuildMetadata() {
  const candidates = [
    path.join(app.getAppPath(), 'dist-electron', 'build-meta.json'),
    path.resolve(__dirname, '..', 'dist-electron', 'build-meta.json'),
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
      }
    } catch {
      // fall through
    }
  }
  return {
    appName: APP_NAME,
    version: app.getVersion() || '1.0.0',
    buildNumber: app.isPackaged ? 'packaged' : 'dev-local',
    commitSha: 'local',
    releaseDate: null,
  };
}

function getPersistentDataDir() {
  const dir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function loadUserEnvFile() {
  const envFile = path.join(app.getPath('userData'), '.env');
  if (!fs.existsSync(envFile)) return {};
  const parsed = {};
  try {
    const raw = fs.readFileSync(envFile, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) {
        parsed[key] = val;
      }
    }
  } catch (err) {
    console.warn('[main] Failed to parse userData .env:', err instanceof Error ? err.message : String(err));
  }
  return parsed;
}

function resolveWindowIconPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'icons', 'icon.png'),
    path.join(app.getAppPath(), 'public', 'icons', 'icon.png'),
    path.resolve(__dirname, '..', 'public', 'icons', 'icon.png'),
    path.resolve(__dirname, '..', 'build', 'installer-resources', 'icon.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
}

function broadcastToWindows(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

function notifyDesktop(title, body) {
  try {
    if (Notification.isSupported()) {
      const n = new Notification({
        title,
        body,
        icon: resolveWindowIconPath(),
      });
      n.show();
    }
  } catch {
    // ignore OS notification failures on headless/minimal systems
  }
}

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else resolve(port);
      });
    });
  });
}

function probeHttpPing(targetUrl, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    const req = http.get(targetUrl, (res) => {
      res.resume();
      if (!settled) {
        settled = true;
        resolve(res.statusCode >= 200 && res.statusCode < 400);
      }
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      if (!settled) {
        settled = true;
        resolve(false);
      }
    });
    req.on('error', () => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    });
  });
}

async function waitForServerReady(baseUrl, maxWaitMs = 25000) {
  const healthUrl = `${baseUrl.replace(/\/+$/, '')}/api/health`;
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const ok = await probeHttpPing(healthUrl, 1500);
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function resolveEmbeddedRuntimePaths() {
  const appPath = app.getAppPath();
  const isPackaged = app.isPackaged;
  const serverEntry = path.join(appPath, 'dist-electron', 'server.mjs');
  const distDir = isPackaged
    ? path.join(process.resourcesPath, 'dist')
    : path.resolve(__dirname, '..', 'dist');
  const pythonDir = isPackaged
    ? path.join(process.resourcesPath, 'python')
    : path.resolve(__dirname, '..', 'python');
  const resourcesDir = isPackaged
    ? process.resourcesPath
    : path.resolve(__dirname, '..');
  return { serverEntry, distDir, pythonDir, resourcesDir };
}

function updateBackendState(patch) {
  Object.assign(backendState, patch);
  broadcastToWindows('backend:status', { ...backendState });
}

function stopEmbeddedBackend() {
  if (!backendProcess) return;
  const proc = backendProcess;
  backendProcess = null;
  try {
    proc.kill();
  } catch {
    // ignore shutdown race
  }
  updateBackendState({ state: 'stopped', pid: null });
}

async function startEmbeddedBackend() {
  if (IS_DEV_MODE) {
    const devParsed = new URL(DEV_SERVER_URL);
    appOrigin = devParsed.origin;
    appStartUrl = DEV_SERVER_URL;
    updateBackendState({
      mode: 'external-dev',
      state: 'starting',
      url: appStartUrl,
      port: Number(devParsed.port) || 3000,
      pid: null,
      lastError: null,
    });
    const ready = await waitForServerReady(appStartUrl, 15000);
    if (ready) {
      updateBackendState({ state: 'ready', lastError: null });
      return { ok: true, url: appStartUrl };
    }
    const errMsg = `Server development (${appStartUrl}) tidak merespons. Pastikan "npm run dev" berjalan.`;
    updateBackendState({ state: 'error', lastError: errMsg });
    return { ok: false, error: errMsg, url: appStartUrl };
  }

  stopEmbeddedBackend();

  const { serverEntry, distDir, pythonDir, resourcesDir } = resolveEmbeddedRuntimePaths();
  if (!fs.existsSync(serverEntry)) {
    const errMsg = `Bundled desktop server tidak ditemukan (${serverEntry}). Jalankan "npm run build && npm run build:server".`;
    updateBackendState({ state: 'error', lastError: errMsg });
    return { ok: false, error: errMsg };
  }

  const port = await findAvailablePort();
  backendPort = port;
  const baseUrl = `http://127.0.0.1:${port}`;
  appOrigin = new URL(baseUrl).origin;
  appStartUrl = baseUrl;

  const dataDir = getPersistentDataDir();
  const userEnv = loadUserEnvFile();

  updateBackendState({
    mode: 'embedded',
    state: 'starting',
    url: baseUrl,
    port,
    pid: null,
    lastError: null,
  });

  const childEnv = {
    ...process.env,
    ...userEnv,
    NODE_ENV: 'production',
    APP_HOST: '127.0.0.1',
    APP_PORT: String(port),
    PORT: String(port),
    WEALTHRIO_DATA_DIR: dataDir,
    WEALTHRIO_DIST_DIR: distDir,
    WEALTHRIO_PYTHON_DIR: pythonDir,
    WEALTHRIO_RESOURCES_DIR: resourcesDir,
  };

  let lastStderr = '';
  const child = utilityProcess.fork(serverEntry, [], {
    cwd: resourcesDir,
    env: childEnv,
    stdio: 'pipe',
    serviceName: 'WealthRioBackend',
  });
  backendProcess = child;

  if (child.stdout) {
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) console.log(`[backend] ${text}`);
    });
  }
  if (child.stderr) {
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) {
        lastStderr = text.slice(-500);
        console.error(`[backend] ${text}`);
      }
    });
  }

  child.on('spawn', () => {
    updateBackendState({ pid: child.pid || null });
  });

  child.on('exit', (code) => {
    if (backendProcess === child) {
      backendProcess = null;
    }
    if (isQuitting) {
      updateBackendState({ state: 'stopped', pid: null });
      return;
    }
    const errMsg = `Server lokal WealthRio berhenti tak terduga (kode keluar: ${code}). ${lastStderr}`.trim();
    console.error(`[main] ${errMsg}`);
    updateBackendState({
      state: 'error',
      pid: null,
      lastError: errMsg,
    });
    notifyDesktop(
      `${APP_NAME} — Backend Lokal Terhenti`,
      'Server backend lokal tidak tersedia. Anda dapat me-restart backend dari Update Center atau memuat ulang jendela.'
    );
  });

  const ready = await waitForServerReady(baseUrl, 25000);
  if (!ready) {
    const errMsg = `Server backend lokal gagal merespons pada ${baseUrl}. ${lastStderr}`.trim();
    updateBackendState({ state: 'error', lastError: errMsg });
    notifyDesktop(`${APP_NAME} — Backend Tidak Tersedia`, errMsg);
    return { ok: false, error: errMsg, url: baseUrl };
  }

  updateBackendState({ state: 'ready', lastError: null });
  return { ok: true, url: baseUrl };
}

async function restartEmbeddedBackend() {
  if (IS_DEV_MODE) {
    const ready = await waitForServerReady(DEV_SERVER_URL, 5000);
    updateBackendState({
      state: ready ? 'ready' : 'error',
      lastError: ready ? null : `Server dev (${DEV_SERVER_URL}) belum aktif.`,
    });
    return { ok: ready, state: { ...backendState } };
  }

  backendState.restartCount += 1;
  const res = await startEmbeddedBackend();
  if (res.ok) {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        void win.loadURL(res.url);
      }
    }
  }
  return { ok: res.ok, error: res.error || null, state: { ...backendState } };
}

function getAllowedOrigins() {
  const origins = new Set();
  if (appOrigin) origins.add(appOrigin);
  if (IS_DEV_MODE) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }
  return Array.from(origins);
}

function buildFallbackErrorPageDataUrl(reason) {
  const safeReason = String(reason || 'Backend lokal tidak merespons.')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>WealthRio — Layanan Lokal Tidak Tersedia</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#090D16; color:#F1F5F9; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }
    .card { max-width:520px; width:100%; background:#151F30; border:1px solid #232A3B; border-radius:12px; padding:24px; }
    h1 { margin:0 0 8px; font-size:18px; color:#F05A66; }
    p { margin:0 0 16px; font-size:13px; line-height:1.6; color:#A5B2C6; }
    pre { background:#0B0D13; border:1px solid #232A3B; border-radius:8px; padding:12px; font-size:12px; color:#E2E8F0; overflow:auto; white-space:pre-wrap; }
    button { background:#2563EB; color:#fff; border:none; border-radius:8px; padding:10px 16px; font-size:13px; font-weight:600; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Server Backend Lokal Tidak Tersedia</h1>
    <p>WealthRio Desktop tetap menjaga seluruh data lokal Anda secara aman. Namun server backend internal belum merespons saat ini.</p>
    <pre>${safeReason}</pre>
    <button onclick="window.location.reload()">Muat Ulang Aplikasi</button>
  </div>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function createWindow(targetRoute = '') {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: `${APP_NAME} — IDX Wealth Intelligence`,
    backgroundColor: '#090D16',
    icon: resolveWindowIconPath(),
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Security: disallow embedded webviews
  win.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  // Security: restrict navigation strictly to trusted app origins
  win.webContents.on('will-navigate', (event, navigationUrl) => {
    try {
      const parsed = new URL(navigationUrl);
      const allowed = getAllowedOrigins();
      if (allowed.includes(parsed.origin)) {
        return;
      }
      event.preventDefault();
      const safeExt = validateExternalUrl(navigationUrl);
      if (safeExt) {
        void shell.openExternal(safeExt);
      }
    } catch {
      event.preventDefault();
    }
  });

  // Security: block arbitrary popups; allow safe external HTTPS links in OS browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    const safeExt = validateExternalUrl(url);
    if (safeExt) {
      void shell.openExternal(safeExt);
    }
    return { action: 'deny' };
  });

  let shown = false;
  const showWindowSafely = () => {
    if (shown || win.isDestroyed()) return;
    shown = true;
    win.show();
  };

  win.once('ready-to-show', showWindowSafely);
  const fallbackShowTimer = setTimeout(showWindowSafely, 4000);
  win.on('closed', () => clearTimeout(fallbackShowTimer));

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // ERR_ABORTED (normal during route transitions/reloads)
    console.warn(`[main] Window failed to load (${errorCode}): ${errorDescription} [${validatedURL}]`);
    if (!win.isDestroyed() && !String(validatedURL || '').startsWith('data:')) {
      void win.loadURL(
        buildFallbackErrorPageDataUrl(`${errorDescription} (Code ${errorCode})\nTarget: ${validatedURL || appStartUrl}`)
      );
      showWindowSafely();
    }
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[main] Renderer process terminated:', details);
    notifyDesktop(
      `${APP_NAME} — Renderer Terhenti`,
      'Jendela aplikasi mengalami gangguan tak terduga. Data lokal Anda tetap aman.'
    );
  });

  const base = appStartUrl || DEV_SERVER_URL;
  const loadTarget = targetRoute ? `${base.replace(/\/+$/, '')}${targetRoute}` : base;

  if (backendState.state === 'ready') {
    void win.loadURL(loadTarget);
  } else {
    void win.loadURL(buildFallbackErrorPageDataUrl(backendState.lastError || 'Backend sedang diinisialisasi.'));
    showWindowSafely();
  }

  return win;
}

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    const existing = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    } else {
      createWindow();
    }
  });

  process.on('uncaughtException', (err) => {
    console.error('[main] Uncaught exception:', err instanceof Error ? err.stack || err.message : String(err));
  });

  process.on('unhandledRejection', (reason) => {
    console.error('[main] Unhandled rejection:', reason instanceof Error ? reason.stack || reason.message : String(reason));
  });

  app.whenReady().then(async () => {
    try {
      await session.defaultSession.setProxy({ mode: 'system' });
    } catch (proxyErr) {
      console.warn('[main] System proxy sync notice:', proxyErr instanceof Error ? proxyErr.message : String(proxyErr));
    }

    const buildMeta = loadBuildMetadata();

    updaterService = createUpdaterService({
      buildMeta,
      broadcast: broadcastToWindows,
      onBeforeInstall: () => {
        isQuitting = true;
        stopEmbeddedBackend();
      },
    });

    registerIpcHandlers({
      updater: updaterService,
      buildMeta,
      getAllowedOrigins,
      getBackendStatus: () => ({ ...backendState }),
      restartBackend: restartEmbeddedBackend,
      getDataDir: getPersistentDataDir,
      createWindow: () => createWindow(),
    });

    createAppMenu({
      createWindow: () => createWindow(),
      updater: updaterService,
      buildMeta,
    });

    const boot = await startEmbeddedBackend();
    if (!boot.ok) {
      console.error('[main] Backend boot warning:', boot.error);
    }

    createWindow();

    // Optional non-blocking background update check shortly after launch
    updaterService.scheduleStartupCheck(6000);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  }).catch((err) => {
    console.error('[main] Fatal startup error:', err);
    dialog.showErrorBox(
      `${APP_NAME} — Startup Error`,
      err instanceof Error ? err.message : String(err)
    );
    app.quit();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (updaterService) {
      updaterService.dispose();
    }
    stopEmbeddedBackend();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
