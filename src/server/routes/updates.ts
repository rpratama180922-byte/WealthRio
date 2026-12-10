import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { DesktopUpdateState } from '../../types/desktop.d.ts';

export const updatesRouter = Router();

const DEFAULT_OWNER = 'shoesre7-wq';
const DEFAULT_REPO = 'WealthRio';
const CACHE_TTL_MS = 5 * 60 * 1000;

const MSG_UP_TO_DATE = 'Anda sudah menggunakan versi terbaru aplikasi.';
const MSG_CHECK_FAILED = 'Tidak dapat memeriksa pembaruan. Periksa koneksi internet dan coba kembali.';

interface AppUpdateManifest {
  configSource: string;
  provider: string;
  owner: string;
  repo: string;
  releaseType: string;
  channel: string;
  vPrefixedTagName: boolean;
  updaterCacheDirName: string;
  repositoryUrl: string;
  releasesApiUrl: string;
  latestYmlUrl: string;
}

interface PackageMeta {
  appName: string;
  currentVersion: string;
  buildNumber: string;
  releaseDate: string | null;
}

let cachedResult: DesktopUpdateState | null = null;
let cachedAtMs = 0;

function parseSimpleYamlMap(rawText: string): Record<string, string | boolean> {
  const result: Record<string, string | boolean> = {};
  for (const line of String(rawText || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let value = trimmed.slice(colonIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value === 'true') result[key] = true;
    else if (value === 'false') result[key] = false;
    else result[key] = value;
  }
  return result;
}

function readAppUpdateManifest(): AppUpdateManifest {
  const rootDir = process.cwd();
  const candidates = [
    path.join(rootDir, 'app-update.yml'),
    path.join(rootDir, 'dev-app-update.yml'),
  ];

  let parsed: Record<string, string | boolean> = {};
  let configSource = 'defaults';

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        parsed = parseSimpleYamlMap(fs.readFileSync(candidate, 'utf8'));
        configSource = path.basename(candidate);
        break;
      }
    } catch {
      // try next candidate
    }
  }

  const owner = String(process.env.WEALTHRIO_UPDATE_OWNER || parsed.owner || DEFAULT_OWNER).trim();
  const repo = String(process.env.WEALTHRIO_UPDATE_REPO || parsed.repo || DEFAULT_REPO).trim();
  const provider = String(parsed.provider || 'github').trim();
  const releaseType = String(parsed.releaseType || 'release').trim();
  const channel = String(parsed.channel || 'latest').trim();
  const vPrefixedTagName = parsed.vPrefixedTagName !== false;
  const updaterCacheDirName = String(parsed.updaterCacheDirName || 'wealthrio-updater').trim();

  return {
    configSource,
    provider,
    owner,
    repo,
    releaseType,
    channel,
    vPrefixedTagName,
    updaterCacheDirName,
    repositoryUrl: `https://github.com/${owner}/${repo}`,
    releasesApiUrl: `https://api.github.com/repos/${owner}/${repo}/releases/latest`,
    latestYmlUrl: `https://github.com/${owner}/${repo}/releases/latest/download/latest.yml`,
  };
}

function readPackageMeta(): PackageMeta {
  const rootDir = process.cwd();
  let currentVersion = '1.2.0';
  let buildNumber = 'web';
  let releaseDate: string | null = null;

  try {
    const pkgPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
      if (pkg.version) currentVersion = String(pkg.version);
    }
  } catch {
    // keep default version
  }

  try {
    const metaPath = path.join(rootDir, 'dist-electron', 'build-meta.json');
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        buildNumber?: string;
        releaseDate?: string | null;
      };
      if (meta.buildNumber) buildNumber = String(meta.buildNumber);
      if (meta.releaseDate) releaseDate = String(meta.releaseDate);
    }
  } catch {
    // keep web build meta
  }

  return {
    appName: 'WealthRio',
    currentVersion,
    buildNumber,
    releaseDate,
  };
}

function normalizeVersion(raw: string | null | undefined): string {
  if (!raw) return '0.0.0';
  return String(raw).trim().replace(/^v/i, '');
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function stripHtmlTags(input: string): string {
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

function pickBestInstallerAsset(
  assets: Array<{ name?: string; browser_download_url?: string }> | undefined,
  fallbackUrl: string
): string {
  if (!Array.isArray(assets) || assets.length === 0) return fallbackUrl;
  const winHit = assets.find(
    (a) => a?.name && (/setup.*\.exe$/i.test(a.name) || /\.exe$/i.test(a.name)) && a.browser_download_url
  );
  if (winHit?.browser_download_url) return winHit.browser_download_url;
  const anyInstaller = assets.find(
    (a) => a?.name && /\.(exe|dmg|AppImage|deb|zip)$/i.test(a.name) && a.browser_download_url
  );
  return anyInstaller?.browser_download_url || fallbackUrl;
}

function buildBaseState(manifest: AppUpdateManifest, pkg: PackageMeta): DesktopUpdateState {
  return {
    appName: pkg.appName,
    currentVersion: pkg.currentVersion,
    latestVersion: pkg.currentVersion,
    buildNumber: pkg.buildNumber,
    releaseDate: pkg.releaseDate,
    releaseName: `WealthRio v${pkg.currentVersion}`,
    changelog:
      'Perbaikan jaringan non-blocking Stale-While-Revalidate, mesin AI multi-provider yang selalu aktif, perlindungan PIN sejak pengaturan awal, tipografi angka proporsional, Google Drive Cloud Backup, dan modul edukasi lengkap.',
    status: 'idle',
    progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
    message: 'Siap memeriksa pembaruan terbaru dari GitHub Releases.',
    error: null,
    lastCheckedAt: null,
    canCancel: false,
    isPackaged: false,
    repositoryUrl: manifest.repositoryUrl,
    releaseUrl: `${manifest.repositoryUrl}/releases`,
    downloadUrl: null,
    channel: manifest.channel,
    configSource: manifest.configSource,
  };
}

async function checkLatestRelease(forceRefresh = false): Promise<DesktopUpdateState> {
  const manifest = readAppUpdateManifest();
  const pkg = readPackageMeta();
  const now = Date.now();

  if (!forceRefresh && cachedResult && now - cachedAtMs < CACHE_TTL_MS) {
    return {
      ...cachedResult,
      currentVersion: pkg.currentVersion,
      buildNumber: pkg.buildNumber,
      channel: manifest.channel,
      configSource: manifest.configSource,
      repositoryUrl: manifest.repositoryUrl,
    };
  }

  const base = buildBaseState(manifest, pkg);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(manifest.releasesApiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `WealthRio-Web/${pkg.currentVersion}`,
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      const next: DesktopUpdateState = {
        ...base,
        status: 'up-to-date',
        latestVersion: pkg.currentVersion,
        changelog: 'Belum ada GitHub Release yang dipublikasikan untuk repository ini.',
        lastCheckedAt: new Date().toISOString(),
        message: MSG_UP_TO_DATE,
      };
      cachedResult = next;
      cachedAtMs = Date.now();
      return next;
    }

    if (response.status === 403 || response.status === 429) {
      const ymlRes = await fetch(manifest.latestYmlUrl, {
        method: 'GET',
        headers: { 'User-Agent': `WealthRio-Web/${pkg.currentVersion}` },
        signal: controller.signal,
      });
      if (ymlRes.ok) {
        const parsedYml = parseSimpleYamlMap(await ymlRes.text());
        const ymlVer = normalizeVersion(String(parsedYml.version || pkg.currentVersion));
        const cmp = compareSemver(ymlVer, pkg.currentVersion);
        const installerPath = typeof parsedYml.path === 'string' ? parsedYml.path : '';
        const dlUrl = installerPath
          ? `${manifest.repositoryUrl}/releases/download/v${ymlVer}/${encodeURIComponent(installerPath)}`
          : `${manifest.repositoryUrl}/releases/tag/v${ymlVer}`;
        const next: DesktopUpdateState = {
          ...base,
          status: cmp > 0 ? 'available' : 'up-to-date',
          latestVersion: ymlVer,
          releaseDate: typeof parsedYml.releaseDate === 'string' ? parsedYml.releaseDate : base.releaseDate,
          releaseName: `WealthRio v${ymlVer}`,
          changelog:
            cmp > 0
              ? 'Pembaruan ditemukan melalui feed latest.yml GitHub Releases.'
              : base.changelog,
          lastCheckedAt: new Date().toISOString(),
          releaseUrl: `${manifest.repositoryUrl}/releases/tag/v${ymlVer}`,
          downloadUrl: cmp > 0 ? dlUrl : null,
          message:
            cmp > 0
              ? `Pembaruan versi v${ymlVer} tersedia di GitHub Releases.`
              : MSG_UP_TO_DATE,
        };
        cachedResult = next;
        cachedAtMs = Date.now();
        return next;
      }
    }

    if (!response.ok) {
      throw new Error(`GitHub Releases API HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const latestTag = normalizeVersion(payload.tag_name || payload.name || pkg.currentVersion);
    const cmp = compareSemver(latestTag, pkg.currentVersion);
    const releaseHtmlUrl = payload.html_url || `${manifest.repositoryUrl}/releases/tag/v${latestTag}`;
    const releaseNotes = stripHtmlTags(payload.body || '');

    const next: DesktopUpdateState = {
      ...base,
      status: cmp > 0 ? 'available' : 'up-to-date',
      latestVersion: latestTag,
      releaseDate: payload.published_at || base.releaseDate,
      releaseName: payload.name || `WealthRio v${latestTag}`,
      changelog: releaseNotes || base.changelog,
      lastCheckedAt: new Date().toISOString(),
      releaseUrl: releaseHtmlUrl,
      downloadUrl: cmp > 0 ? pickBestInstallerAsset(payload.assets, releaseHtmlUrl) : null,
      message:
        cmp > 0
          ? `Pembaruan versi v${latestTag} tersedia di GitHub Releases.`
          : MSG_UP_TO_DATE,
    };
    cachedResult = next;
    cachedAtMs = Date.now();
    return next;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    const errState: DesktopUpdateState = {
      ...base,
      status: 'error',
      error: detail,
      lastCheckedAt: new Date().toISOString(),
      message: MSG_CHECK_FAILED,
    };
    return errState;
  } finally {
    clearTimeout(timer);
  }
}

updatesRouter.get('/config', (_req, res) => {
  const manifest = readAppUpdateManifest();
  const pkg = readPackageMeta();
  res.json({
    ...manifest,
    appName: pkg.appName,
    currentVersion: pkg.currentVersion,
    buildNumber: pkg.buildNumber,
  });
});

updatesRouter.get('/status', async (req, res) => {
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const skipRemote = req.query.check === '0' || req.query.check === 'false';
  if (skipRemote) {
    const manifest = readAppUpdateManifest();
    const pkg = readPackageMeta();
    return res.json(cachedResult || buildBaseState(manifest, pkg));
  }
  const state = await checkLatestRelease(forceRefresh);
  return res.json(state);
});

updatesRouter.post('/check', async (_req, res) => {
  const state = await checkLatestRelease(true);
  return res.json(state);
});
