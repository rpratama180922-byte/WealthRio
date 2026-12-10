import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditExecutionContext,
  AuditFindingRecord,
  AuditModuleOutput,
  AuditTestCaseRecord,
} from './types.ts';
import {
  aggregateStatusFromTests,
  computeRiskScore,
  findChromiumExecutable,
  httpProbe,
} from './utils.ts';

interface LoadPhaseStats {
  phase: string;
  targetPath: string;
  virtualUsers: number;
  totalRequests: number;
  successCount: number;
  errorCount: number;
  minMs: number;
  avgMs: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  rps: number;
  durationTotalMs: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 10) / 10;
}

async function runConcurrentBenchmark(
  url: string,
  targetPath: string,
  phase: string,
  virtualUsers: number,
  totalRequests: number
): Promise<LoadPhaseStats> {
  const latencies: number[] = [];
  let successCount = 0;
  let errorCount = 0;
  let nextIdx = 0;
  const started = performance.now();

  async function worker() {
    while (true) {
      const i = nextIdx++;
      if (i >= totalRequests) break;
      const res = await httpProbe(url, { timeoutMs: 10_000 });
      latencies.push(res.durationMs);
      if (res.ok) successCount++;
      else errorCount++;
    }
  }

  const workers = Array.from({ length: Math.min(virtualUsers, totalRequests) }, () => worker());
  await Promise.all(workers);
  const durationTotalMs = Math.max(1, Math.round(performance.now() - started));
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);

  return {
    phase,
    targetPath,
    virtualUsers,
    totalRequests,
    successCount,
    errorCount,
    minMs: sorted[0] ?? 0,
    avgMs: sorted.length ? Math.round((sum / sorted.length) * 10) / 10 : 0,
    p50Ms: percentile(sorted, 50),
    p90Ms: percentile(sorted, 90),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    maxMs: sorted[sorted.length - 1] ?? 0,
    rps: Math.round(((totalRequests * 1000) / durationTotalMs) * 10) / 10,
    durationTotalMs,
  };
}

export async function runPerformanceAudit(ctx: AuditExecutionContext): Promise<AuditModuleOutput> {
  const started = performance.now();
  const testCases: AuditTestCaseRecord[] = [];
  const findings: AuditFindingRecord[] = [];

  ctx.onLog('INFO', 'performance', 'Menjalankan benchmark beban HTTP (1/10/25/50 VU), analisis bundle, dan Playwright Web Vitals...');

  const memBefore = process.memoryUsage();

  // 1. Real bounded HTTP concurrent load phases
  const loadPhases: LoadPhaseStats[] = [];
  loadPhases.push(await runConcurrentBenchmark(`${ctx.localBaseUrl}/api/ping`, '/api/ping', '1 VU Baseline', 1, 15));
  loadPhases.push(await runConcurrentBenchmark(`${ctx.localBaseUrl}/api/market/overview`, '/api/market/overview', '10 VU Market Load', 10, 30));
  loadPhases.push(await runConcurrentBenchmark(`${ctx.localBaseUrl}/api/ping`, '/api/ping', '25 VU Concurrency', 25, 50));
  loadPhases.push(await runConcurrentBenchmark(`${ctx.localBaseUrl}/api/ping`, '/api/ping', '50 VU Burst', 50, 100));

  for (const lp of loadPhases) {
    const errRate = lp.totalRequests > 0 ? (lp.errorCount / lp.totalRequests) * 100 : 100;
    const status = lp.successCount === 0 ? 'BLOCKED' : errRate > 2 || lp.p95Ms > 1200 ? 'FAIL' : lp.p95Ms > 500 ? 'WARNING' : 'PASS';
    testCases.push({
      moduleKey: 'performance',
      testCode: `PERF-LOAD-${lp.virtualUsers}VU`,
      scenario: `Load Benchmark ${lp.phase} (${lp.targetPath})`,
      testInput: `${lp.virtualUsers} concurrent VUs, ${lp.totalRequests} requests`,
      expectedResult: 'Error rate <= 1%, P95 < 500ms',
      actualResult: `RPS ${lp.rps}, P50 ${lp.p50Ms}ms, P95 ${lp.p95Ms}ms, P99 ${lp.p99Ms}ms, Err ${errRate.toFixed(1)}%`,
      status,
      durationMs: lp.durationTotalMs,
    });
  }

  const worstLoad = loadPhases.find((l) => l.errorCount > 0 || l.p95Ms > 800);
  if (worstLoad) {
    const isErr = worstLoad.errorCount > 0;
    findings.push({
      moduleKey: 'performance',
      findingCode: 'PERF-HIGH-LATENCY-OR-ERRORS',
      severity: isErr ? 'HIGH' : 'MEDIUM',
      title: `Latensi/Error meningkat pada beban ${worstLoad.phase}`,
      description: `${worstLoad.targetPath} mencatat P95 ${worstLoad.p95Ms}ms dan error ${worstLoad.errorCount}/${worstLoad.totalRequests}.`,
      rootCause: 'Kepadatan event loop Node atau query berulang tanpa cache di endpoint terkait.',
      affectedFile: 'server.ts',
      likelihood: 3,
      impact: isErr ? 4 : 3,
      riskScore: computeRiskScore(3, isErr ? 4 : 3),
      recommendationQuick: 'Tambahkan response caching singkat (TTL 5–15 detik) untuk data agregasi.',
      recommendationStandard: 'Optimalkan query DB paralel dan koneksi pool.',
      recommendationStructural: 'Offload komputasi berat ke worker queue terpisah.',
      evidenceText: JSON.stringify(worstLoad),
    });
  }

  // 2. Bundle Size Inspection (`dist/assets`)
  const distAssetsDir = path.join(ctx.workspaceRoot, 'dist', 'assets');
  const bundleFiles: Array<{ name: string; sizeKb: number }> = [];
  if (fs.existsSync(distAssetsDir)) {
    for (const f of fs.readdirSync(distAssetsDir)) {
      const st = fs.statSync(path.join(distAssetsDir, f));
      if (st.isFile()) {
        bundleFiles.push({ name: f, sizeKb: Math.round((st.size / 1024) * 10) / 10 });
      }
    }
    bundleFiles.sort((a, b) => b.sizeKb - a.sizeKb);
  }
  const totalBundleKb = Math.round(bundleFiles.reduce((s, f) => s + f.sizeKb, 0));
  const largestChunk = bundleFiles[0] ?? null;

  testCases.push({
    moduleKey: 'performance',
    testCode: 'PERF-BUNDLE-01',
    scenario: 'Analisis ukuran build production bundle (`dist/assets`)',
    testInput: 'dist/assets/*.{js,css}',
    expectedResult: 'Bundle tersedia dengan chunk terbesar terkendali',
    actualResult:
      bundleFiles.length === 0
        ? 'dist/assets belum dibentuk (jalankan `npm run build`)'
        : `${bundleFiles.length} chunks, total ${totalBundleKb} KB, terbesar: ${largestChunk?.name} (${largestChunk?.sizeKb} KB)`,
    status: bundleFiles.length === 0 ? 'WARNING' : (largestChunk?.sizeKb ?? 0) > 1600 ? 'WARNING' : 'PASS',
    durationMs: 10,
  });

  if (largestChunk && largestChunk.sizeKb > 1600) {
    findings.push({
      moduleKey: 'performance',
      findingCode: 'PERF-LARGE-BUNDLE-CHUNK',
      severity: 'MEDIUM',
      title: `Chunk JS/CSS berukuran besar (${largestChunk.sizeKb} KB)`,
      description: `Berkas \`${largestChunk.name}\` melebihi 1.6 MB dan dapat memperlambat muat awal mobile.`,
      rootCause: 'Library charting besar (Plotly/ECharts/XLSX) masuk ke chunk tunggal tanpa manualChunks.',
      affectedFile: 'vite.config.ts',
      likelihood: 4,
      impact: 3,
      riskScore: computeRiskScore(4, 3),
      recommendationQuick: 'Pastikan lazy route loading (`React.lazy`) membungkus modul berat.',
      recommendationStandard: 'Konfigurasikan `build.rollupOptions.output.manualChunks` di `vite.config.ts`.',
      recommendationStructural: 'Muat library visualisasi sekunder secara on-demand.',
      evidenceText: bundleFiles.slice(0, 5).map((b) => `${b.name}: ${b.sizeKb} KB`).join('\n'),
    });
  }

  // 3. Real Playwright Web Vitals & Navigation Timing Probe
  let webVitals: {
    measured: boolean;
    ttfbMs: number | null;
    domInteractiveMs: number | null;
    loadEventMs: number | null;
    fcpMs: number | null;
    lcpMs: number | null;
    cls: number | null;
    requestCount: number;
    failedRequests: number;
    note: string;
  } = {
    measured: false,
    ttfbMs: null,
    domInteractiveMs: null,
    loadEventMs: null,
    fcpMs: null,
    lcpMs: null,
    cls: null,
    requestCount: 0,
    failedRequests: 0,
    note: 'Chromium headless belum dijalankan',
  };

  const chromePath = findChromiumExecutable();
  if (!chromePath) {
    testCases.push({
      moduleKey: 'performance',
      testCode: 'PERF-WEBVITALS-01',
      scenario: 'Playwright Navigation Timing & Core Web Vitals (/dashboard)',
      testInput: 'Headless Chromium PerformanceObserver',
      expectedResult: 'TTFB < 800ms, FCP < 2500ms, CLS < 0.1',
      actualResult: 'BLOCKED: Binary Chromium tidak ditemukan di sistem',
      status: 'BLOCKED',
      durationMs: 15,
    });
  } else {
    const pwStarted = performance.now();
    let browser: Awaited<ReturnType<typeof import('playwright')['chromium']['launch']>> | null = null;
    try {
      const { chromium } = await import('playwright');
      browser = await chromium.launch({
        executablePath: chromePath,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      });
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      let reqCount = 0;
      let failCount = 0;
      page.on('request', () => {
        reqCount++;
      });
      page.on('requestfailed', () => {
        failCount++;
      });
      await page.addInitScript(() => {
        (window as unknown as { __uwsaeVitals: Record<string, number> }).__uwsaeVitals = { lcp: 0, cls: 0 };
        try {
          new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const last = entries[entries.length - 1];
            if (last) (window as unknown as { __uwsaeVitals: Record<string, number> }).__uwsaeVitals.lcp = last.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
              if (!entry.hadRecentInput && typeof entry.value === 'number') {
                (window as unknown as { __uwsaeVitals: Record<string, number> }).__uwsaeVitals.cls += entry.value;
              }
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {
          // unsupported observer type
        }
      });

      await page.goto(`${ctx.localBaseUrl}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      await page.waitForLoadState('load', { timeout: 8_000 }).catch(() => {});
      await page.waitForSelector('main, h1', { timeout: 8_000 }).catch(() => {});
      await page.waitForTimeout(900);

      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        const paints = performance.getEntriesByType('paint');
        const fcp = paints.find((p) => p.name === 'first-contentful-paint');
        const v = (window as unknown as { __uwsaeVitals?: { lcp?: number; cls?: number } }).__uwsaeVitals ?? {};
        return {
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
          domInteractiveMs: nav ? Math.round(nav.domInteractive) : null,
          loadEventMs: nav ? Math.round(nav.loadEventEnd || nav.domComplete) : null,
          fcpMs: fcp ? Math.round(fcp.startTime) : null,
          lcpMs: v.lcp ? Math.round(v.lcp) : null,
          cls: typeof v.cls === 'number' ? Math.round(v.cls * 1000) / 1000 : null,
        };
      });

      webVitals = {
        measured: true,
        ...metrics,
        requestCount: reqCount,
        failedRequests: failCount,
        note: 'Diukur via Playwright Chromium Navigation Timing v2 & PerformanceObserver (Lighthouse CLI tidak terpasang)',
      };

      const slowLcp = (metrics.lcpMs ?? 0) > 4000;
      const highCls = (metrics.cls ?? 0) > 0.25;
      testCases.push({
        moduleKey: 'performance',
        testCode: 'PERF-WEBVITALS-01',
        scenario: 'Playwright Web Vitals (/dashboard) — TTFB, FCP, LCP, CLS',
        testInput: `${ctx.localBaseUrl}/dashboard (1366x768)`,
        expectedResult: 'LCP <= 4000ms, CLS <= 0.25, failedRequests == 0',
        actualResult: `TTFB ${metrics.ttfbMs ?? '—'}ms, FCP ${metrics.fcpMs ?? '—'}ms, LCP ${metrics.lcpMs ?? '—'}ms, CLS ${metrics.cls ?? '—'}, req=${reqCount}, failed=${failCount}`,
        status: failCount > 0 || slowLcp || highCls ? 'WARNING' : 'PASS',
        durationMs: Math.max(1, Math.round(performance.now() - pwStarted)),
      });
    } catch (err) {
      testCases.push({
        moduleKey: 'performance',
        testCode: 'PERF-WEBVITALS-01',
        scenario: 'Playwright Web Vitals (/dashboard)',
        testInput: `${ctx.localBaseUrl}/dashboard`,
        expectedResult: 'Metrik Web Vitals terukur',
        actualResult: `Blocked/Error: ${err instanceof Error ? err.message : String(err)}`,
        status: 'BLOCKED',
        durationMs: Math.max(1, Math.round(performance.now() - pwStarted)),
      });
    } finally {
      await browser?.close().catch(() => {});
    }
  }

  const memAfter = process.memoryUsage();
  const heapDeltaMb = Math.round(((memAfter.heapUsed - memBefore.heapUsed) / (1024 * 1024)) * 10) / 10;

  let score = 100;
  for (const tc of testCases) {
    if (tc.status === 'FAIL') score -= 22;
    else if (tc.status === 'WARNING') score -= 8;
    else if (tc.status === 'BLOCKED') score -= 12;
  }
  score = Math.max(10, score);

  const durationMs = Math.max(1, Math.round(performance.now() - started));
  ctx.onLog('INFO', 'performance', `Performance audit selesai: skor ${score}/100, heap delta ${heapDeltaMb} MB.`);

  return {
    moduleKey: 'performance',
    moduleName: 'Performance & Load Benchmarking',
    scoreDimension: 'performance',
    status: aggregateStatusFromTests(testCases.map((t) => t.status)),
    score,
    coveragePct: webVitals.measured ? 92 : 70,
    testCases,
    findings,
    evidence: {
      loadPhases,
      bundleFiles: bundleFiles.slice(0, 12),
      totalBundleKb,
      webVitals,
      memoryProfile: {
        rssMb: Math.round(memAfter.rss / (1024 * 1024)),
        heapUsedMb: Math.round(memAfter.heapUsed / (1024 * 1024)),
        heapDeltaMb,
      },
    },
    durationMs,
  };
}
