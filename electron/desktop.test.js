'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

// Stub minimal electron module for pure unit testing outside Electron runtime
const electronStub = {
  app: {
    isPackaged: false,
    getVersion: () => '1.2.0',
    getName: () => 'WealthRio',
  },
  net: {
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.3.0',
        name: 'WealthRio v1.3.0',
        body: '<h2>Perubahan</h2><ul><li>Fitur baru</li><li>Perbaikan bug</li></ul>',
        published_at: '2026-12-10T00:00:00Z',
      }),
    }),
  },
  ipcMain: {
    _handlers: new Map(),
    handle(ch, fn) {
      this._handlers.set(ch, fn);
    },
    removeHandler(ch) {
      this._handlers.delete(ch);
    },
  },
  shell: {
    openExternal: async () => {},
  },
};

const origLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return electronStub;
  return origLoad.apply(this, arguments);
};

const {
  compareSemver,
  formatReleaseNotes,
  createUpdaterService,
  resolveAppUpdateConfig,
  MSG_UP_TO_DATE,
} = require('./updater');
const { validateExternalUrl, isTrustedSender, registerIpcHandlers } = require('./ipc-handlers');

test('compareSemver compares semantic versions accurately', () => {
  assert.equal(compareSemver('1.0.1', '1.0.0'), 1);
  assert.equal(compareSemver('v1.3.0', '1.2.0'), 1);
  assert.equal(compareSemver('1.2.0', '1.2.0'), 0);
  assert.equal(compareSemver('1.2.0', '2.0.0'), -1);
  assert.equal(compareSemver('v2.0.0', 'v1.9.9'), 1);
});

test('formatReleaseNotes sanitizes HTML safely into plain text lines', () => {
  const html = '<h3>Release v1.2.0</h3><ul><li>Fix chart</li><li><script>alert(1)</script>Perf boost</li></ul>';
  const cleaned = formatReleaseNotes(html);
  assert.ok(!cleaned.includes('<script>'));
  assert.ok(!cleaned.includes('<h3>'));
  assert.ok(cleaned.includes('Release v1.2.0'));
  assert.ok(cleaned.includes('- Fix chart'));
});

test('validateExternalUrl enforces https and strict GitHub allowlist', () => {
  assert.equal(
    validateExternalUrl('https://github.com/shoesre7-wq/WealthRio/releases'),
    'https://github.com/shoesre7-wq/WealthRio/releases'
  );
  assert.equal(validateExternalUrl('http://github.com/shoesre7-wq/WealthRio'), null);
  assert.equal(validateExternalUrl('javascript:alert(1)'), null);
  assert.equal(validateExternalUrl('file:///etc/passwd'), null);
  assert.equal(validateExternalUrl('https://evil.example.com/phish'), null);
});

test('isTrustedSender accepts app origin and rejects untrusted origins', () => {
  const getAllowed = () => ['http://127.0.0.1:41234'];
  assert.equal(isTrustedSender({ senderFrame: { url: 'http://127.0.0.1:41234/dashboard' } }, getAllowed), true);
  assert.equal(isTrustedSender({ senderFrame: { url: 'https://evil.example.com/' } }, getAllowed), false);
  assert.equal(isTrustedSender({ senderFrame: { url: 'file:///tmp/index.html' } }, getAllowed), false);
  assert.equal(isTrustedSender({}, getAllowed), false);
});

test('updater detects newer release in dev read-only check and enforces packaged-only download', async () => {
  const events = [];
  const updater = createUpdaterService({
    buildMeta: { appName: 'WealthRio', version: '1.2.0', buildNumber: 'test-1' },
    broadcast: (ch, payload) => events.push({ ch, payload }),
  });

  const state = await updater.checkForUpdates({ silent: false });
  assert.equal(state.status, 'available');
  assert.equal(state.currentVersion, '1.2.0');
  assert.equal(state.latestVersion, '1.3.0');
  assert.ok(state.changelog.includes('Fitur baru'));
  assert.ok(events.some((e) => e.ch === 'updater:status' && e.payload.status === 'available'));

  const dl = await updater.downloadUpdate();
  assert.equal(dl.ok, false);
  updater.dispose();
});

test('updater reports up-to-date message when latest equals current version', async () => {
  electronStub.net.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      tag_name: 'v1.2.0',
      name: 'WealthRio v1.2.0',
      body: 'Network SWR, Multi-Provider AI, PIN Security release',
      published_at: '2026-12-10T00:00:00Z',
    }),
  });
  const updater = createUpdaterService({
    buildMeta: { appName: 'WealthRio', version: '1.2.0', buildNumber: 'test-2' },
    broadcast: () => {},
  });
  const state = await updater.checkForUpdates({ silent: false });
  assert.equal(state.status, 'up-to-date');
  assert.equal(state.message, MSG_UP_TO_DATE);
  updater.dispose();
});

test('registerIpcHandlers rejects untrusted senders and serves trusted app:get-version', async () => {
  const updater = createUpdaterService({
    buildMeta: { appName: 'WealthRio', version: '1.2.0', buildNumber: 'test-3' },
    broadcast: () => {},
  });
  const cleanup = registerIpcHandlers({
    updater,
    buildMeta: { appName: 'WealthRio', version: '1.2.0', buildNumber: 'test-3', releaseDate: null },
    getAllowedOrigins: () => ['http://127.0.0.1:45555'],
    getBackendStatus: () => ({ state: 'ready', mode: 'embedded', port: 45555 }),
    restartBackend: async () => ({ ok: true }),
    getDataDir: () => path.join('/tmp', 'wealthrio-data'),
    createWindow: () => {},
  });

  const getVersionHandler = electronStub.ipcMain._handlers.get('app:get-version');
  assert.equal(
    getVersionHandler({ senderFrame: { url: 'http://127.0.0.1:45555/settings' } }),
    '1.2.0'
  );
  assert.throws(() => {
    getVersionHandler({ senderFrame: { url: 'https://untrusted.example.com/' } });
  }, /Unauthorized IPC sender/);

  const openExtHandler = electronStub.ipcMain._handlers.get('app:open-external');
  const blocked = await openExtHandler(
    { senderFrame: { url: 'http://127.0.0.1:45555/settings' } },
    'https://malicious.example.com'
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'URL_NOT_ALLOWED');

  cleanup();
  updater.dispose();
});

test('resolveAppUpdateConfig reads app-update.yml and populates updater channel and configSource', () => {
  const cfg = resolveAppUpdateConfig();
  assert.equal(cfg.provider, 'github');
  assert.equal(cfg.owner, 'shoesre7-wq');
  assert.equal(cfg.repo, 'WealthRio');
  assert.equal(cfg.channel, 'latest');
  assert.equal(cfg.vPrefixedTagName, true);
  assert.equal(cfg.updaterCacheDirName, 'wealthrio-updater');
  assert.ok(cfg.configPath && cfg.configPath.endsWith('app-update.yml'));

  const updater = createUpdaterService({
    buildMeta: { appName: 'WealthRio', version: '1.2.0', buildNumber: 'test-4' },
    broadcast: () => {},
  });
  const st = updater.getState();
  assert.equal(st.channel, 'latest');
  assert.equal(st.configSource, 'app-update.yml');
  assert.equal(st.repositoryUrl, 'https://github.com/shoesre7-wq/WealthRio');
  updater.dispose();
});
