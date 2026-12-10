import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditExecutionContext,
  AuditFindingRecord,
  AuditModuleOutput,
  AuditTestCaseRecord,
} from './types.ts';
import { aggregateStatusFromTests, computeRiskScore, httpProbe } from './utils.ts';

export async function runReliabilityAudit(ctx: AuditExecutionContext): Promise<AuditModuleOutput> {
  const started = performance.now();
  const testCases: AuditTestCaseRecord[] = [];
  const findings: AuditFindingRecord[] = [];

  ctx.onLog('INFO', 'reliability', 'Menguji resilience API terhadap malformed payload, 404 envelope, health checks, dan error boundary...');

  // 1. Malformed JSON payload handling
  const badJsonRes = await httpProbe(`${ctx.localBaseUrl}/api/physics/backtest/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-workspace-user': ctx.workspaceUserIdHeader,
    },
    body: '{"broken_json": ',
  });
  const badJsonIsStructured = badJsonRes.status >= 400 && badJsonRes.status < 500 && badJsonRes.headers['content-type']?.includes('json');
  testCases.push({
    moduleKey: 'reliability',
    testCode: 'REL-BADJSON-01',
    scenario: 'Ketahanan server terhadap body JSON rusak (Malformed JSON)',
    testInput: 'POST /api/physics/backtest/run body="{"broken_json": "',
    expectedResult: 'HTTP 400 JSON error (tidak crash / tidak HTML)',
    actualResult: badJsonRes.status === 0 ? `Blocked: ${badJsonRes.error}` : `HTTP ${badJsonRes.status} (${badJsonRes.headers['content-type'] || ''})`,
    status: badJsonRes.status === 0 ? 'BLOCKED' : badJsonIsStructured ? 'PASS' : 'WARNING',
    durationMs: badJsonRes.durationMs,
  });

  // 2. Unknown API route 404 JSON envelope
  const notFoundRes = await httpProbe(`${ctx.localBaseUrl}/api/uwsae-nonexistent-route-probe`);
  let notFoundJsonOk = false;
  try {
    const parsed = JSON.parse(notFoundRes.bodyText || '{}') as Record<string, unknown>;
    notFoundJsonOk = parsed.error === 'NOT_FOUND' && parsed.success === false;
  } catch {
    notFoundJsonOk = false;
  }
  testCases.push({
    moduleKey: 'reliability',
    testCode: 'REL-404-ENVELOPE',
    scenario: 'Konsistensi JSON 404 envelope pada route API yang tidak dikenal',
    testInput: 'GET /api/uwsae-nonexistent-route-probe',
    expectedResult: 'HTTP 404 JSON { success: false, error: "NOT_FOUND" }',
    actualResult: notFoundRes.status === 0 ? `Blocked: ${notFoundRes.error}` : `HTTP ${notFoundRes.status} (jsonEnvelope=${notFoundJsonOk})`,
    status: notFoundRes.status === 0 ? 'BLOCKED' : notFoundRes.status === 404 && notFoundJsonOk ? 'PASS' : 'FAIL',
    durationMs: notFoundRes.durationMs,
  });

  // 3. Runtime & Quant Engine Health Checks
  const [rtHealth, qHealth] = await Promise.all([
    httpProbe(`${ctx.localBaseUrl}/api/runtime/health`),
    httpProbe(`${ctx.localBaseUrl}/api/quant/health?smoke=1`, { timeoutMs: 12_000 }),
  ]);
  testCases.push({
    moduleKey: 'reliability',
    testCode: 'REL-HEALTH-RUNTIME',
    scenario: 'Verifikasi `/api/runtime/health` & `/api/quant/health` end-to-end',
    testInput: 'GET /api/runtime/health + /api/quant/health?smoke=1',
    expectedResult: 'HTTP 200 dengan Python runtime & Quant modules ready',
    actualResult: `runtime=${rtHealth.status}, quant=${qHealth.status}`,
    status: rtHealth.status === 0 ? 'BLOCKED' : rtHealth.ok && qHealth.ok ? 'PASS' : 'FAIL',
    durationMs: rtHealth.durationMs + qHealth.durationMs,
  });

  if (!qHealth.ok && qHealth.status > 0) {
    findings.push({
      moduleKey: 'reliability',
      findingCode: 'REL-QUANT-HEALTH-DEGRADED',
      severity: 'HIGH',
      title: 'Quant Engine Health Probe tidak sehat',
      description: `Endpoint /api/quant/health mengembalikan HTTP ${qHealth.status}.`,
      rootCause: 'Runtime Python atau salah satu modul quant gagal merespons smoke probe.',
      affectedFile: 'src/server/services/pythonQuantRunner.ts',
      likelihood: 4,
      impact: 4,
      riskScore: computeRiskScore(4, 4),
      recommendationQuick: 'Periksa path `PYTHON_BIN` dan log `/api/runtime/health`.',
      recommendationStandard: 'Pastikan seluruh modul di `python/` lolos `py_compile`.',
      recommendationStructural: 'Tambahkan circuit-breaker & fallback terstruktur.',
    });
  }

  // 4. React ErrorBoundary & Frontend Retry policy check
  const appPath = path.join(ctx.workspaceRoot, 'src/App.tsx');
  const apiClientPath = path.join(ctx.workspaceRoot, 'src/lib/apiClient.ts');
  const hasErrorBoundary = fs.existsSync(appPath) && fs.readFileSync(appPath, 'utf8').includes('componentDidCatch') ||
    (fs.existsSync(appPath) && fs.readFileSync(appPath, 'utf8').includes('getDerivedStateFromError'));
  const hasRetryTimeout =
    fs.existsSync(apiClientPath) &&
    fs.readFileSync(apiClientPath, 'utf8').includes('AbortController') &&
    fs.readFileSync(apiClientPath, 'utf8').includes('retries');

  testCases.push({
    moduleKey: 'reliability',
    testCode: 'REL-CLIENT-RESILIENCE',
    scenario: 'Keberadaan ErrorBoundary React dan mekanisme timeout + retry API client',
    testInput: 'src/App.tsx & src/lib/apiClient.ts',
    expectedResult: 'ErrorBoundary & AbortController + retry tersedia',
    actualResult: `ErrorBoundary=${hasErrorBoundary}, Retry+Timeout=${hasRetryTimeout}`,
    status: hasErrorBoundary && hasRetryTimeout ? 'PASS' : 'WARNING',
    durationMs: 10,
  });

  let score = 100;
  for (const tc of testCases) {
    if (tc.status === 'FAIL') score -= 25;
    else if (tc.status === 'WARNING') score -= 10;
    else if (tc.status === 'BLOCKED') score -= 15;
  }
  score = Math.max(10, score);

  const durationMs = Math.max(1, Math.round(performance.now() - started));
  ctx.onLog('INFO', 'reliability', `Reliability audit selesai: skor ${score}/100.`);

  return {
    moduleKey: 'reliability',
    moduleName: 'Reliability & Resilience',
    scoreDimension: 'reliability',
    status: aggregateStatusFromTests(testCases.map((t) => t.status)),
    score,
    coveragePct: 90,
    testCases,
    findings,
    evidence: {
      badJsonStatus: badJsonRes.status,
      notFoundJsonOk,
      runtimeHealthStatus: rtHealth.status,
      quantHealthStatus: qHealth.status,
      hasErrorBoundary,
      hasRetryTimeout,
      uptimeSec: Math.round(process.uptime()),
    },
    durationMs,
  };
}

export async function runDeploymentAudit(ctx: AuditExecutionContext): Promise<AuditModuleOutput> {
  const started = performance.now();
  const testCases: AuditTestCaseRecord[] = [];
  const findings: AuditFindingRecord[] = [];

  ctx.onLog('INFO', 'deployment', 'Memeriksa kesiapan build production, Dockerfile, .env.example, kebocoran localhost & CORS...');

  // 1. package.json build & start scripts
  let pkg: { scripts?: Record<string, string> } = {};
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(ctx.workspaceRoot, 'package.json'), 'utf8'));
  } catch {
    pkg = {};
  }
  const hasBuild = Boolean(pkg.scripts?.build);
  const hasStart = Boolean(pkg.scripts?.start);
  const hasDockerfile = fs.existsSync(path.join(ctx.workspaceRoot, 'Dockerfile'));

  testCases.push({
    moduleKey: 'deployment',
    testCode: 'DEP-BUILD-CFG',
    scenario: 'Kesiapan skrip build/start & kontainer Dockerfile untuk Cloud Run',
    testInput: 'package.json + Dockerfile',
    expectedResult: '`build`, `start`, dan `Dockerfile` tersedia',
    actualResult: `build="${pkg.scripts?.build ?? 'missing'}", start="${pkg.scripts?.start ?? 'missing'}", Dockerfile=${hasDockerfile}`,
    status: hasBuild && hasStart && hasDockerfile ? 'PASS' : 'FAIL',
    durationMs: 12,
  });

  // 2. Scan src/ frontend for hardcoded localhost URLs outside tests/audit
  const localhostHits: Array<{ file: string; line: number; text: string }> = [];
  function scanClientDir(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'dist', 'server', 'db'].includes(ent.name)) continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) scanClientDir(abs);
      else if (ent.isFile() && /\.(ts|tsx|js|jsx)$/.test(ent.name) && !ent.name.endsWith('.test.ts')) {
        const lines = fs.readFileSync(abs, 'utf8').split('\n');
        lines.forEach((ln, idx) => {
          if (/https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i.test(ln) && !ln.trim().startsWith('//')) {
            localhostHits.push({
              file: path.relative(ctx.workspaceRoot, abs).replace(/\\/g, '/'),
              line: idx + 1,
              text: ln.trim().slice(0, 100),
            });
          }
        });
      }
    }
  }
  scanClientDir(path.join(ctx.workspaceRoot, 'src'));

  testCases.push({
    moduleKey: 'deployment',
    testCode: 'DEP-LOCALHOST-LEAK',
    scenario: 'Pemindaian URL localhost/127.0.0.1 hardcoded di frontend `src/`',
    testInput: 'Frontend client source files',
    expectedResult: '0 hardcoded localhost URLs di kode frontend',
    actualResult: `${localhostHits.length} kecocokan ditemukan`,
    status: localhostHits.length === 0 ? 'PASS' : 'FAIL',
    evidenceText: localhostHits.map((h) => `${h.file}:${h.line} -> ${h.text}`).join('\n') || 'Clean: 0 hardcoded localhost.',
    durationMs: 25,
  });

  if (localhostHits.length > 0) {
    findings.push({
      moduleKey: 'deployment',
      findingCode: 'DEP-HARDCODED-LOCALHOST',
      severity: 'HIGH',
      title: `${localhostHits.length} referensi localhost hardcoded ditemukan di kode frontend`,
      description: 'URL localhost di browser akan gagal diakses pengguna production.',
      rootCause: 'Endpoint tidak menggunakan `resolveApiUrl` / `VITE_API_BASE_URL` terpusat.',
      affectedFile: localhostHits[0]?.file ?? 'src/',
      lineNumber: localhostHits[0]?.line ?? null,
      likelihood: 5,
      impact: 4,
      riskScore: computeRiskScore(5, 4),
      recommendationQuick: 'Ganti dengan path relatif `/api/...` atau `resolveApiUrl`.',
      recommendationStandard: 'Pusatkan seluruh pemanggilan fetch melalui `src/lib/apiClient.ts`.',
      recommendationStructural: 'Tambahkan lint rule melarang literal `localhost` di bundle client.',
      evidenceText: localhostHits.map((h) => `${h.file}:${h.line}: ${h.text}`).join('\n'),
    });
  }

  // 3. .env.example completeness vs process.env references
  const envExamplePath = path.join(ctx.workspaceRoot, '.env.example');
  const documentedVars = new Set<string>();
  if (fs.existsSync(envExamplePath)) {
    for (const l of fs.readFileSync(envExamplePath, 'utf8').split('\n')) {
      const eq = l.indexOf('=');
      if (eq > 0 && !l.trim().startsWith('#')) documentedVars.add(l.slice(0, eq).trim());
    }
  }
  const usedVars = new Set<string>();
  const envScanTargets = [
    path.join(ctx.workspaceRoot, 'server.ts'),
    path.join(ctx.workspaceRoot, 'src/db'),
    path.join(ctx.workspaceRoot, 'src/middleware'),
    path.join(ctx.workspaceRoot, 'src/server/routes'),
    path.join(ctx.workspaceRoot, 'src/server/services'),
  ];
  const envIgnored = new Set(['NODE_ENV', 'APP_PORT', 'DEFAULT_APP_PORT', 'NGINX_PORT', 'PYTHONPATH']);
  const collectEnvRefs = (targetPath: string) => {
    if (!fs.existsSync(targetPath)) return;
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      for (const ent of fs.readdirSync(targetPath, { withFileTypes: true })) {
        collectEnvRefs(path.join(targetPath, ent.name));
      }
      return;
    }
    if (!targetPath.endsWith('.ts')) return;
    const txt = fs.readFileSync(targetPath, 'utf8');
    const envRegex = /process\.env\.([A-Z0-9_]+)/g;
    let em: RegExpExecArray | null;
    while ((em = envRegex.exec(txt)) !== null) {
      if (!envIgnored.has(em[1])) usedVars.add(em[1]);
    }
  };
  for (const t of envScanTargets) collectEnvRefs(t);
  const missingEnvDocs = [...usedVars].filter((v) => !documentedVars.has(v));
  testCases.push({
    moduleKey: 'deployment',
    testCode: 'DEP-ENV-DOCS',
    scenario: 'Kelengkapan dokumentasi environment variables di `.env.example` (server, db, middleware, services)',
    testInput: `Server env refs (${usedVars.size}) vs .env.example (${documentedVars.size})`,
    expectedResult: 'Semua var utama terdokumentasi di .env.example',
    actualResult: missingEnvDocs.length === 0 ? `Lengkap (${usedVars.size} vars terverifikasi, 0 hilang)` : `Belum terdokumentasi: ${missingEnvDocs.join(', ')}`,
    status: missingEnvDocs.length === 0 ? 'PASS' : 'WARNING',
    durationMs: 10,
  });

  // 4. Production build artifact check (`dist/index.html`)
  const hasDistBuild = fs.existsSync(path.join(ctx.workspaceRoot, 'dist/index.html'));
  testCases.push({
    moduleKey: 'deployment',
    testCode: 'DEP-DIST-ARTIFACT',
    scenario: 'Ketersediaan artifak produksi `dist/index.html` hasil `vite build`',
    testInput: 'dist/index.html',
    expectedResult: 'Artifak build tersedia atau siap dibangun saat CI/Docker',
    actualResult: hasDistBuild ? 'dist/index.html tersedia' : 'dist/ belum dibuat (mode dev aktif; Dockerfile menjalankan `npm run build`)',
    status: hasDistBuild ? 'PASS' : 'WARNING',
    durationMs: 5,
  });

  let score = 100;
  for (const tc of testCases) {
    if (tc.status === 'FAIL') score -= 30;
    else if (tc.status === 'WARNING') score -= 8;
  }
  score = Math.max(10, score);

  const durationMs = Math.max(1, Math.round(performance.now() - started));
  ctx.onLog('INFO', 'deployment', `Deployment readiness audit selesai: skor ${score}/100.`);

  return {
    moduleKey: 'deployment',
    moduleName: 'Deployment & Production Readiness',
    scoreDimension: 'deployment',
    status: aggregateStatusFromTests(testCases.map((t) => t.status)),
    score,
    coveragePct: 95,
    testCases,
    findings,
    evidence: {
      scripts: pkg.scripts ?? {},
      hasDockerfile,
      localhostHits,
      documentedEnvVars: [...documentedVars],
      missingEnvDocs,
      hasDistBuild,
    },
    durationMs,
  };
}
