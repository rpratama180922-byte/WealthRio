import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AuditRiskLevel, AuditSeverity, AuditTestStatus } from './types.ts';

export interface SafeCommandResult {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  spawnError: string | null;
}

export function resolveConfinedPath(workspaceRoot: string, relPath: string): string {
  const root = path.resolve(workspaceRoot);
  const resolved = path.resolve(root, relPath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error(`Path traversal blocked: ${relPath}`);
  }
  return resolved;
}

export function runCommandSafe(
  bin: string,
  args: string[],
  options: { cwd: string; timeoutMs?: number; maxBuffer?: number } = { cwd: process.cwd() }
): Promise<SafeCommandResult> {
  const started = performance.now();
  const timeoutMs = options.timeoutMs ?? 25_000;
  const maxBuffer = options.maxBuffer ?? 4 * 1024 * 1024;

  return new Promise((resolve) => {
    execFile(
      bin,
      args,
      {
        cwd: options.cwd,
        timeout: timeoutMs,
        maxBuffer,
        shell: false,
        env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
      },
      (err, stdout, stderr) => {
        const durationMs = Math.max(1, Math.round(performance.now() - started));
        if (!err) {
          resolve({
            ok: true,
            exitCode: 0,
            stdout: String(stdout ?? '').slice(0, 60_000),
            stderr: String(stderr ?? '').slice(0, 20_000),
            durationMs,
            timedOut: false,
            spawnError: null,
          });
          return;
        }
        const anyErr = err as Error & { code?: number | string; killed?: boolean; signal?: string };
        const exitCode = typeof anyErr.code === 'number' ? anyErr.code : null;
        const timedOut = Boolean(anyErr.killed) || anyErr.signal === 'SIGTERM';
        resolve({
          ok: false,
          exitCode,
          stdout: String(stdout ?? '').slice(0, 60_000),
          stderr: String(stderr ?? '').slice(0, 20_000),
          durationMs,
          timedOut,
          spawnError: exitCode === null ? anyErr.message : null,
        });
      }
    );
  });
}

export function redactSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/sk-[A-Za-z0-9\-_]{16,}/g, '[REDACTED_SK_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9\-_.~+/]+=*/gi, '$1[REDACTED_TOKEN]')
    .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+(@)/gi, '$1[REDACTED_PASSWORD]$2')
    .replace(/((?:api[_-]?key|secret|password|token)\s*[:=]\s*['"])[^'"]{4,}(['"])/gi, '$1[REDACTED]$2');
}

export function resolveSafeLocalTargetUrl(rawUrl?: string | null): string {
  const isProd = process.env.NODE_ENV === 'production';
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
  const defaultPort =
    Number(process.env.APP_PORT) ||
    (!isProd || (nginxPort > 0 && envPort === nginxPort)
      ? defaultAppPort
      : envPort || defaultAppPort);
  const fallback = `http://127.0.0.1:${defaultPort}`;
  if (!rawUrl || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return fallback;
    const host = parsed.hostname.toLowerCase();
    // Strictly restrict SSRF: allow loopback only for server-side audit probes
    if (host === '127.0.0.1' || host === 'localhost') {
      return `${parsed.protocol}//${parsed.host}`;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function computeRiskScore(likelihood: number, impact: number): number {
  const l = Math.max(1, Math.min(5, Math.round(likelihood)));
  const i = Math.max(1, Math.min(5, Math.round(impact)));
  return l * i;
}

export function riskLevelFromScore(score: number): AuditRiskLevel {
  if (score >= 20) return 'CRITICAL';
  if (score >= 15) return 'HIGH';
  if (score >= 8) return 'MEDIUM';
  return 'LOW';
}

export function severityFromRiskScore(score: number): AuditSeverity {
  if (score >= 20) return 'CRITICAL';
  if (score >= 15) return 'HIGH';
  if (score >= 8) return 'MEDIUM';
  return 'LOW';
}

export function aggregateStatusFromTests(statuses: AuditTestStatus[]): AuditTestStatus {
  const executed = statuses.filter((s) => s !== 'NOT_APPLICABLE');
  if (executed.length === 0) return 'NOT_TESTED';
  if (executed.includes('FAIL')) return 'FAIL';
  if (executed.every((s) => s === 'BLOCKED')) return 'BLOCKED';
  if (executed.every((s) => s === 'NOT_TESTED')) return 'NOT_TESTED';
  if (executed.includes('WARNING') || executed.includes('BLOCKED')) return 'WARNING';
  return 'PASS';
}

export function findChromiumExecutable(): string | null {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates = [
    '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  const msRoot = '/ms-playwright';
  if (fs.existsSync(msRoot)) {
    try {
      const entries = fs.readdirSync(msRoot);
      for (const dir of entries) {
        if (!dir.startsWith('chromium')) continue;
        const p1 = path.join(msRoot, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
        if (fs.existsSync(p1)) return p1;
        const p2 = path.join(msRoot, dir, 'chrome-linux', 'chrome');
        if (fs.existsSync(p2)) return p2;
      }
    } catch {
      // ignore scan failure
    }
  }
  return null;
}

export async function httpProbe(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  } = {}
): Promise<{
  ok: boolean;
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  bodyText: string;
  error: string | null;
}> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });
    const bodyText = await res.text();
    const headersObj: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });
    return {
      ok: res.ok,
      status: res.status,
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      headers: headersObj,
      bodyText: bodyText.slice(0, 1_500_000),
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      headers: {},
      bodyText: '',
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}
