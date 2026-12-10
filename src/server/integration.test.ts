import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { spawn } from 'node:child_process';
import { healthRouter } from './routes/health.ts';
import { portfolioRouter } from './routes/portfolio.ts';
import { marketRouter } from './routes/market.ts';
import { quantRouter } from './routes/quant.ts';
import { simulationRouter } from './routes/simulation.ts';
import { securityRouter } from './routes/security.ts';
import { registerNotificationSocketServer } from './services/portfolioAlertEngine.ts';

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api', healthRouter);
  app.use('/api/market', marketRouter);
  app.use('/api', portfolioRouter);
  app.use('/api', quantRouter);
  app.use('/api', simulationRouter);
  app.use('/api/security', securityRouter);
  return new Promise<{ server: ReturnType<typeof app.listen>; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      registerNotificationSocketServer(server);
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('Database connectivity check endpoint returns honest runtime status', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/health/db`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.connected, true);
    assert.ok(data.mode === 'POSTGRESQL' || data.mode === 'MOCK_MEMORY');
    assert.equal(
      data.engine,
      data.mode === 'POSTGRESQL' ? 'Cloud SQL PostgreSQL' : 'In-Memory Mock Snapshot (.data)'
    );
    assert.equal(typeof data.latencyMs, 'number');
    assert.ok(data.latencyMs >= 1);
  } finally {
    server.close();
  }
});

test('Private portfolio routes enforce 401 when unauthenticated', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res1 = await fetch(`${baseUrl}/api/portfolios`);
    assert.equal(res1.status, 401);

    const res2 = await fetch(`${baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portfolioId: '00000000-0000-0000-0000-000000000000', txType: 'BUY', txDate: '2026-01-01', units: 100, price: 9000 }),
    });
    assert.equal(res2.status, 401);

    const res3 = await fetch(`${baseUrl}/api/backtests`);
    assert.equal(res3.status, 401);
  } finally {
    server.close();
  }
});

test('Public market overview and stock detail endpoints return fast SWR-backed IDX catalog', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const ovRes = await fetch(`${baseUrl}/api/market/overview`);
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.ok(Array.isArray(ov.indices) && ov.indices.length >= 4);
    const ihsg = ov.indices.find((i: { symbol: string }) => i.symbol === '^JKSE');
    assert.ok(ihsg);
    assert.ok(['YAHOO_IDX', 'IDX_REFERENCE_BASELINE'].includes(ihsg.sourceProvider));
    assert.ok(ihsg.close > 0);
    assert.ok(ov.usdIdr && ov.usdIdr.rate > 0);
    assert.ok(
      ['YAHOO_FX', 'FRANKFURTER_ECB', 'OPEN_ER_API', 'IDX_REFERENCE_BASELINE'].includes(
        ov.usdIdr.sourceProvider
      )
    );

    const stocksRes = await fetch(`${baseUrl}/api/market/stocks`);
    assert.equal(stocksRes.status, 200);
    const st = await stocksRes.json();
    assert.ok(Array.isArray(st.stocks) && st.stocks.length >= 30);
    const validStocks = st.stocks.filter((s: { close: number }) => s.close > 0);
    assert.ok(validStocks.length >= 25);

    const bbcaRes = await fetch(`${baseUrl}/api/market/stocks/BBCA`);
    assert.equal(bbcaRes.status, 200);
    const bbca = await bbcaRes.json();
    assert.equal(bbca.asset.symbol, 'BBCA');
    assert.ok(Array.isArray(bbca.prices) && bbca.prices.length >= 200);
    assert.ok(['YAHOO_IDX', 'IDX_REFERENCE_BASELINE'].includes(bbca.prices[bbca.prices.length - 1].sourceProvider));
    assert.ok(Array.isArray(bbca.statements) && bbca.statements.length >= 3);
    assert.ok(
      bbca.statements.some(
        (s: { statementType: string; items: unknown[] }) => s.statementType === 'INCOME' && s.items.length >= 2
      )
    );
    assert.ok(
      bbca.statements.some(
        (s: { statementType: string; items: unknown[] }) => s.statementType === 'BALANCE' && s.items.length >= 3
      )
    );
    assert.ok(
      bbca.statements.some(
        (s: { statementType: string; items: unknown[] }) => s.statementType === 'CASHFLOW' && s.items.length >= 1
      )
    );

    const finSyncRes = await fetch(`${baseUrl}/api/market/stocks/BBCA/financials/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(finSyncRes.status, 200);
    const finSync = await finSyncRes.json();
    assert.equal(finSync.ok, true);
    assert.equal(finSync.sourceProvider, 'YAHOO_FUNDAMENTALS');
    assert.ok(finSync.periodsUpdated >= 3);
  } finally {
    server.close();
  }
});

test('Python backtester runs cleanly via Express POST /api/backtest/run', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/backtest/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Test Momentum',
        strategyType: 'MOMENTUM',
        universe: 'LQ45',
        startDate: '2025-02-01',
        endDate: '2026-11-24',
        initialCapital: 100000000,
        rebalancingFrequency: 'MONTHLY',
        maxPositions: 5,
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.metrics);
    assert.ok(Array.isArray(data.equityCurve) && data.equityCurve.length > 20);
    assert.ok(data.monteCarlo);
    assert.ok(data.walkForward);
  } finally {
    server.close();
  }
});

test('Python CLI unit test suite passes', async () => {
  const code = await new Promise<number>((resolve, reject) => {
    const p = spawn('python3', ['-m', 'unittest', 'discover', '-s', 'python', '-v'], { stdio: 'pipe' });
    p.on('error', reject);
    p.on('close', (c) => resolve(c ?? 1));
  });
  assert.equal(code, 0);
});

test('Authenticated portfolio creation, initial cash deposit, concurrent seeding lock, and deletion work cleanly', async () => {
  const { adminAuth } = await import('../lib/firebase-admin.ts');
  const { db } = await import('../db/index.ts');
  const { users } = await import('../db/schema.ts');
  const { eq } = await import('drizzle-orm');

  const originalVerify = adminAuth.verifyIdToken.bind(adminAuth);
  const testUid = `test-port-uid-${Date.now()}`;
  (adminAuth as unknown as { verifyIdToken: (tok: string) => Promise<Record<string, unknown>> }).verifyIdToken = async () => ({
    uid: testUid,
    email: 'rpratama180922@gmail.com',
    name: 'Portfolio Test User',
  });

  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Concurrent first-login calls must only seed 1 starter portfolio (not 4)
    const [rPort, rWl, rJrn, rSet] = await Promise.all([
      fetch(`${baseUrl}/api/portfolios`, { headers: { Authorization: 'Bearer test-tok' } }),
      fetch(`${baseUrl}/api/watchlists`, { headers: { Authorization: 'Bearer test-tok' } }),
      fetch(`${baseUrl}/api/journal`, { headers: { Authorization: 'Bearer test-tok' } }),
      fetch(`${baseUrl}/api/settings`, { headers: { Authorization: 'Bearer test-tok' } }),
    ]);
    assert.equal(rPort.status, 200);
    assert.equal(rWl.status, 200);
    assert.equal(rJrn.status, 200);
    assert.equal(rSet.status, 200);

    const initialBundle = await rPort.json();
    assert.equal(initialBundle.portfolios.length, 1);

    // 2. Short 1-char name fails validation cleanly with 400
    const badRes = await fetch(`${baseUrl}/api/portfolios`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', strategyType: 'CORE_VALUE', costBasisMethod: 'AVG_COST' }),
    });
    assert.equal(badRes.status, 400);

    // 3. Valid creation with initialCash persists and reconciles cash balance
    const createRes = await fetch(`${baseUrl}/api/portfolios`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Portofolio Dividen 2026',
        description: 'Mandat dividen defensif',
        strategyType: 'DIVIDEND_INCOME',
        costBasisMethod: 'FIFO',
        initialCash: 50_000_000,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.name, 'Portofolio Dividen 2026');

    const bundleRes = await fetch(`${baseUrl}/api/portfolios`, {
      headers: { Authorization: 'Bearer test-tok' },
    });
    assert.equal(bundleRes.status, 200);
    const bundle = await bundleRes.json();
    assert.equal(bundle.portfolios.length, 2);
    const newPort = bundle.portfolios.find((p: { id: string }) => p.id === created.id);
    assert.ok(newPort);
    assert.equal(newPort.summary.cashBalance, 50_000_000);
    assert.equal(newPort.summary.totalValue, 50_000_000);

    // 4. Delete created portfolio succeeds, then deleting sole remaining portfolio returns 400
    const delRes = await fetch(`${baseUrl}/api/portfolios/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-tok' },
    });
    assert.equal(delRes.status, 200);

    const remainingId = bundle.portfolios.find((p: { id: string }) => p.id !== created.id).id;
    const delLastRes = await fetch(`${baseUrl}/api/portfolios/${remainingId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-tok' },
    });
    assert.equal(delLastRes.status, 400);
  } finally {
    (adminAuth as unknown as { verifyIdToken: typeof originalVerify }).verifyIdToken = originalVerify;
    await db.delete(users).where(eq(users.uid, testUid));
    server.close();
  }
});

test('Daily Intelligence Brief status endpoint and grounded brief generation handle unconfigured and populated states cleanly', async () => {
  const { clearDailyBriefCacheForTest, generateDailyBriefWithDeps } = await import('./routes/quant.ts');
  clearDailyBriefCacheForTest();

  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const { server, baseUrl } = await startTestServer();
  try {
    // 1. GET status returns 200 with configured=true (always-active WealthRio Quant AI) and real IDX marketSnapshot even when GEMINI_API_KEY is unset
    const statusRes = await fetch(`${baseUrl}/api/ai/daily-brief`);
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.equal(statusData.configured, true);
    assert.ok(typeof statusData.provider === 'string' && statusData.provider.length > 0);
    assert.ok(statusData.marketSnapshot?.ihsg?.close > 0);
    assert.ok(statusData.marketSnapshot?.usdIdr?.rate > 0);

    // 2. POST returns 200 OK with active persuasive Indonesian brief even without GEMINI_API_KEY (zero 503 block)
    const activeRes = await fetch(`${baseUrl}/api/ai/daily-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRefresh: false }),
    });
    assert.equal(activeRes.status, 200);
    const activeData = await activeRes.json();
    assert.ok(typeof activeData.headline === 'string' && activeData.headline.length > 8);
    assert.ok(typeof activeData.summary === 'string' && activeData.summary.length > 20);

    // 3. Verify generateDailyBriefWithDeps sends gemini-4-hydrogen + googleSearch and parses persuasive brief + sources
    let capturedModel = '';
    let capturedTools: unknown = null;
    const generated = await generateDailyBriefWithDeps(
      {
        latestDate: statusData.marketSnapshot.latestDate,
        ihsg: statusData.marketSnapshot.ihsg,
        lq45: statusData.marketSnapshot.lq45,
        usdIdr: statusData.marketSnapshot.usdIdr,
        topGainers: [{ symbol: 'BBCA', name: 'Bank Central Asia', changePct: 1.8, sector: 'Keuangan' }],
        topLosers: [{ symbol: 'TLKM', name: 'Telkom Indonesia', changePct: -0.9, sector: 'Infrastruktur' }],
      },
      {
        apiKey: 'unit-test-key',
        generateContentFn: async (params) => {
          capturedModel = params.model;
          capturedTools = params.config.tools;
          return {
            text: `## Judul Utama
Stabilitas Rupiah Memberi Ruang Akumulasi Saham Unggulan

## Ringkasan Cepat Pasar
Sentimen pasar hari ini terjaga baik karena kebijakan suku bunga domestik tetap mendukung pertumbuhan kredit. Investor ritel bisa tetap tenang dan fokus pada emiten berfundamental sehat.

## Poin Makro Penting
- Suku bunga Bank Indonesia tetap akomodatif untuk menopang konsumsi rumah tangga.
- Kurs Rupiah bergerak stabil sehingga arus dana asing kembali masuk ke saham perbankan besar.

## Peluang & Langkah Bijak Investor
- Cicil saham perbankan dan konsumer secara bertahap agar harga rata-rata terjaga.
- Sisakan kas minimal 15% untuk menjaga fleksibilitas saat ada koreksi sehat.

## Nada Pasar
Optimis Terukur: Kondisi makro dalam negeri masih solid menopang kinerja laba emiten.`,
            candidates: [
              {
                groundingMetadata: {
                  webSearchQueries: ['berita makro ekonomi Indonesia IHSG hari ini'],
                  groundingChunks: [
                    {
                      web: {
                        uri: 'https://www.bi.go.id/id/publikasi/ruang-media/news-release',
                        title: 'Bank Indonesia - Siaran Pers Kebijakan Moneter',
                      },
                    },
                  ],
                },
              },
            ],
          };
        },
      }
    );

    assert.equal(capturedModel, 'gemini-4-hydrogen');
    assert.deepEqual(capturedTools, [{ googleSearch: {} }]);
    assert.equal(generated.tone, 'Optimis Terukur');
    assert.equal(generated.macroPoints.length, 2);
    assert.equal(generated.actionTakeaways.length, 2);
    assert.equal(generated.sources.length, 1);
    assert.equal(generated.sources[0].domain, 'bi.go.id');

    // 4. Verify 504 DEADLINE_EXCEEDED on primary googleSearch call falls back cleanly without crashing
    const callLog: Array<{ model: string; hasTools: boolean }> = [];
    const fallbackResult = await generateDailyBriefWithDeps(
      {
        latestDate: statusData.marketSnapshot.latestDate,
        ihsg: statusData.marketSnapshot.ihsg,
        lq45: statusData.marketSnapshot.lq45,
        usdIdr: statusData.marketSnapshot.usdIdr,
        topGainers: [{ symbol: 'BBCA', name: 'Bank Central Asia', changePct: 1.8, sector: 'Keuangan' }],
        topLosers: [{ symbol: 'TLKM', name: 'Telkom Indonesia', changePct: -0.9, sector: 'Infrastruktur' }],
        liveNews: [
          {
            title: 'BI Pertahankan Suku Bunga Acuan untuk Jaga Stabilitas Rupiah',
            url: 'https://www.bi.go.id/id/publikasi/ruang-media/news-release/bi-rate',
            sourceName: 'bi.go.id',
            publishedAt: null,
          },
        ],
      },
      {
        apiKey: 'unit-test-key',
        generateContentFn: async (params) => {
          callLog.push({ model: params.model, hasTools: Boolean(params.config.tools?.length) });
          if (callLog.length === 1) {
            const deadlineErr = new Error(
              '{"error":{"code":504,"message":"Deadline expired before operation could complete.","status":"DEADLINE_EXCEEDED"}}'
            );
            (deadlineErr as Error & { status?: number }).status = 504;
            throw deadlineErr;
          }
          return {
            text: `## Judul Utama
Pasar Domestik Tetap Terjaga di Tengah Dinamika Global

## Ringkasan Cepat Pasar
IHSG bergerak stabil ditopang oleh fundamental perbankan besar dan kebijakan moneter yang terukur.

## Poin Makro Penting
- Suku bunga terjaga sehingga biaya dana perbankan tetap stabil.

## Peluang & Langkah Bijak Investor
- Fokus pada akumulasi bertahap saham berfundamental kuat.

## Nada Pasar
Netral Waspada: Investor menanti katalis lanjutan sambil menjaga porsi kas.`,
          };
        },
      }
    );

    assert.deepEqual(callLog, [
      { model: 'gemini-4-hydrogen', hasTools: true },
      { model: 'gemini-4-hydrogen', hasTools: false },
    ]);
    assert.equal(fallbackResult.tone, 'Netral Waspada');
    assert.equal(fallbackResult.sources.length, 1);

    // 5. Verify cascading 504 DEADLINE_EXCEEDED across both gemini-4-hydrogen attempts falls back to gemini-3.1-flash-lite
    const liteLog: Array<{ model: string; hasTools: boolean }> = [];
    const liteFallback = await generateDailyBriefWithDeps(
      {
        latestDate: statusData.marketSnapshot.latestDate,
        ihsg: statusData.marketSnapshot.ihsg,
        lq45: statusData.marketSnapshot.lq45,
        usdIdr: statusData.marketSnapshot.usdIdr,
        topGainers: [{ symbol: 'BBCA', name: 'Bank Central Asia', changePct: 1.8, sector: 'Keuangan' }],
        topLosers: [{ symbol: 'TLKM', name: 'Telkom Indonesia', changePct: -0.9, sector: 'Infrastruktur' }],
        liveNews: [
          {
            title: 'BI Pertahankan Suku Bunga Acuan untuk Jaga Stabilitas Rupiah',
            url: 'https://www.bi.go.id/id/publikasi/ruang-media/news-release/bi-rate',
            sourceName: 'bi.go.id',
            publishedAt: null,
          },
        ],
      },
      {
        apiKey: 'unit-test-key',
        generateContentFn: async (params) => {
          liteLog.push({ model: params.model, hasTools: Boolean(params.config.tools?.length) });
          if (liteLog.length <= 2) {
            const deadlineErr = new Error(
              '{"error":{"code":504,"message":"Deadline expired before operation could complete.","status":"DEADLINE_EXCEEDED"}}'
            );
            (deadlineErr as Error & { status?: number }).status = 504;
            throw deadlineErr;
          }
          return {
            text: `## Judul Utama
IHSG Bertahan Positif Saat Pasar Menimbang Arah Suku Bunga

## Ringkasan Cepat Pasar
Pasar saham Indonesia tetap tangguh berkat stabilitas sektor keuangan dan konsumer utama.

## Poin Makro Penting
- Stabilitas suku bunga acuan menjaga daya beli serta margin kredit perbankan.

## Peluang & Langkah Bijak Investor
- Terapkan pembelian bertahap pada saham unggulan likuiditas tinggi.

## Nada Pasar
Optimis Terukur: Arus fundamental domestik tetap solid menopang sentimen.`,
          };
        },
      }
    );

    assert.deepEqual(liteLog, [
      { model: 'gemini-4-hydrogen', hasTools: true },
      { model: 'gemini-4-hydrogen', hasTools: false },
      { model: 'gemini-3.1-flash-lite', hasTools: false },
    ]);
    assert.equal(liteFallback.model, 'gemini-3.1-flash-lite');
    assert.equal(liteFallback.tone, 'Optimis Terukur');

    // 6. Verify honest error propagation (no fake brief) when all retries exhaust with 504 DEADLINE_EXCEEDED
    await assert.rejects(
      () =>
        generateDailyBriefWithDeps(
          {
            latestDate: statusData.marketSnapshot.latestDate,
            ihsg: statusData.marketSnapshot.ihsg,
            lq45: statusData.marketSnapshot.lq45,
            usdIdr: statusData.marketSnapshot.usdIdr,
            topGainers: [],
            topLosers: [],
            liveNews: [
              {
                title: 'BI Pertahankan Suku Bunga Acuan',
                url: 'https://www.bi.go.id/id/press',
                sourceName: 'bi.go.id',
                publishedAt: null,
              },
            ],
          },
          {
            apiKey: 'unit-test-key',
            generateContentFn: async () => {
              const deadlineErr = new Error(
                '{"error":{"code":504,"message":"Deadline expired before operation could complete.","status":"DEADLINE_EXCEEDED"}}'
              );
              (deadlineErr as Error & { status?: number }).status = 504;
              throw deadlineErr;
            },
          }
        ),
      /DEADLINE_EXCEEDED/
    );
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
    clearDailyBriefCacheForTest();
    server.close();
  }
});

test('Market Intelligence Summary endpoint and Search Grounding generator parse IDX news, portfolio impacts, and strategy recommendations', async () => {
  const {
    clearMarketIntelSummaryCacheForTest,
    generateMarketIntelligenceSummaryWithDeps,
  } = await import('./routes/quant.ts');
  clearMarketIntelSummaryCacheForTest();

  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const { server, baseUrl } = await startTestServer();
  try {
    const statusRes = await fetch(
      `${baseUrl}/api/ai/market-intelligence-summary?portfolioId=core-1&focusMode=ALL`
    );
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.equal(statusData.configured, true);
    assert.ok(typeof statusData.provider === 'string' && statusData.provider.length > 0);
    assert.ok(statusData.marketSnapshot?.ihsg?.close > 0);

    const activeRes = await fetch(`${baseUrl}/api/ai/market-intelligence-summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portfolioId: 'core-1',
        portfolioName: 'Core Dividend',
        totalValueIdr: 100_000_000,
        cashPct: 25,
        holdings: [
          {
            symbol: 'BBCA',
            name: 'Bank Central Asia Tbk',
            sectorName: 'Keuangan',
            weightPct: 45,
            dailyChangePct: 1.2,
            unrealizedPnlPct: 10.5,
            marketValue: 45_000_000,
          },
        ],
      }),
    });
    assert.equal(activeRes.status, 200);
    const activeJson = await activeRes.json();
    assert.ok(typeof activeJson.headline === 'string' && activeJson.headline.length > 8);
    assert.ok(typeof activeJson.dailySummary === 'string' && activeJson.dailySummary.length > 20);

    let capturedModel = '';
    let capturedTools: unknown = null;
    const generated = await generateMarketIntelligenceSummaryWithDeps(
      {
        latestDate: statusData.marketSnapshot.latestDate,
        ihsg: statusData.marketSnapshot.ihsg,
        lq45: statusData.marketSnapshot.lq45,
        usdIdr: statusData.marketSnapshot.usdIdr,
        portfolioId: 'core-1',
        portfolioName: 'Core Dividend',
        totalValueIdr: 100_000_000,
        cashPct: 25,
        holdings: [
          {
            symbol: 'BBCA',
            name: 'Bank Central Asia Tbk',
            sectorName: 'Keuangan',
            weightPct: 45,
            dailyChangePct: 1.2,
            unrealizedPnlPct: 10.5,
            marketValue: 45_000_000,
          },
          {
            symbol: 'TLKM',
            name: 'Telkom Indonesia Tbk',
            sectorName: 'Infrastruktur',
            weightPct: 30,
            dailyChangePct: -0.5,
            unrealizedPnlPct: -1.4,
            marketValue: 30_000_000,
          },
        ],
        focusMode: 'ALL',
      },
      {
        apiKey: 'unit-test-key',
        generateContentFn: async (params) => {
          capturedModel = params.model;
          capturedTools = params.config.tools;
          return {
            text: `## Judul Utama
Aliran Modal Asing ke Perbankan Menjaga Optimisme Portofolio BEI

## Sentimen Pasar IDX
Optimis Konstruktif: Stabilitas nilai tukar Rupiah dan solidnya penyaluran kredit mendorong minat beli pada saham berkapitalisasi besar.

## Ringkasan Harian Persuasif
Bursa Efek Indonesia hari ini bergerak sehat seiring masuknya aliran dana asing ke saham unggulan berfundamental kuat. Tetap disiplin pada rencana alokasi agar Anda bisa menikmati pertumbuhan jangka panjang tanpa terburu-buru.

## Berita Terkini IDX
- [Keuangan | Positif] Penyaluran Kredit Nasional Tetap Tangguh: Menopang prospek laba bersih bank-bank besar IDX.
- [Infrastruktur | Netral] Belanja Modal Jaringan Data Meningkat: Fokus efisiensi operasional menjadi penentu margin emiten telekomunikasi.

## Dampak Terhadap Saham Portofolio
- BBCA | Positif | Pertahankan (Hold): Porsi 45% Anda di BBCA diuntungkan langsung oleh sentimen net buy asing pada bank tier-1.
- TLKM | Netral | Akumulasi Bertahap: Koreksi ringan menjadi kesempatan menata harga rata-rata jika porsi masih sesuai batas risiko.

## Rekomendasi Strategi Portofolio
- [Alokasi Kas] Pertahankan Penyangga Kas 25%: Simpan ruang likuiditas untuk mengantisipasi rotasi sektor atau peluang buy on weakness.
- [Menengah] Jaga Batas Konsentrasi Tunggal: Evaluasi pemangkasan ringan bila bobot BBCA melewati 50% total nilai portofolio.`,
            candidates: [
              {
                groundingMetadata: {
                  webSearchQueries: ['berita terbaru IDX IHSG BBCA TLKM hari ini'],
                  groundingChunks: [
                    {
                      web: {
                        uri: 'https://www.idx.co.id/id/berita/pengumuman',
                        title: 'Bursa Efek Indonesia — Berita & Pengumuman Pasar',
                      },
                    },
                  ],
                },
              },
            ],
          };
        },
      }
    );

    assert.equal(capturedModel, 'gemini-4-hydrogen');
    assert.deepEqual(capturedTools, [{ googleSearch: {} }]);
    assert.equal(generated.groundingActive, true);
    assert.equal(generated.sentimentLabel, 'Optimis Konstruktif');
    assert.equal(generated.idxNewsHighlights.length, 2);
    assert.equal(generated.portfolioImpacts.length, 2);
    assert.equal(generated.portfolioImpacts[0].symbol, 'BBCA');
    assert.equal(generated.portfolioImpacts[0].weightPct, 45);
    assert.equal(generated.strategyRecommendations.length, 2);
    assert.equal(generated.sources[0].domain, 'idx.co.id');
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
    clearMarketIntelSummaryCacheForTest();
    server.close();
  }
});

test('Real-time portfolio alert endpoints enforce auth and deliver WebSocket notifications on drop & target profit', async () => {
  const { default: WebSocket } = await import('ws');
  const { adminAuth } = await import('../lib/firebase-admin.ts');
  const { db } = await import('../db/index.ts');
  const { users } = await import('../db/schema.ts');
  const { eq } = await import('drizzle-orm');

  const originalVerify = adminAuth.verifyIdToken.bind(adminAuth);
  const testUid = `test-alert-uid-${Date.now()}`;
  (adminAuth as unknown as { verifyIdToken: (tok: string) => Promise<Record<string, unknown>> }).verifyIdToken = async () => ({
    uid: testUid,
    email: 'rpratama180922@gmail.com',
    name: 'Alert Test User',
  });

  const { server, baseUrl } = await startTestServer();
  const wsUrl = baseUrl.replace(/^http/, 'ws') + '/ws/notifications';
  let ws: InstanceType<typeof WebSocket> | null = null;

  try {
    // 1. Unauthenticated endpoints return 401
    const unauthGet = await fetch(`${baseUrl}/api/portfolio-alerts`);
    assert.equal(unauthGet.status, 401);
    const unauthReadAll = await fetch(`${baseUrl}/api/portfolio-notifications/read-all`, { method: 'POST' });
    assert.equal(unauthReadAll.status, 401);

    // 2. Preview evaluate endpoint works for unauthenticated preview holdings with overrides
    const previewEvalRes = await fetch(`${baseUrl}/api/portfolio-alerts/preview-evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rules: [
          {
            id: 'pv-rule-1',
            portfolioId: 'preview-core',
            symbol: 'BBCA',
            direction: 'DROP_BELOW',
            metric: 'PRICE',
            thresholdValue: 9000,
            cooldownMinutes: 60,
            isActive: true,
            lastTriggeredAt: null,
            lastEvaluatedAt: null,
            note: 'Stop loss BBCA',
            createdAt: new Date().toISOString(),
          },
        ],
        holdingsByPortfolio: {
          'preview-core': [
            {
              symbol: 'BBCA',
              assetName: 'Bank Central Asia',
              units: 1000,
              avgCost: 9500,
              marketPrice: 9500,
              unrealizedPnl: 0,
              unrealizedPnlPct: 0,
            },
          ],
        },
        priceOverrides: { BBCA: 8800 },
      }),
    });
    assert.equal(previewEvalRes.status, 200);
    const previewEvalData = await previewEvalRes.json();
    assert.equal(previewEvalData.notifications.length, 1);
    assert.equal(previewEvalData.notifications[0].severity, 'warning');
    assert.equal(previewEvalData.notifications[0].observedPrice, 8800);

    // 3. Fetch live BBCA price and set up authenticated portfolio + holding at live price
    const bbcaInfoRes = await fetch(`${baseUrl}/api/market/stocks/BBCA`);
    assert.equal(bbcaInfoRes.status, 200);
    const bbcaInfo = await bbcaInfoRes.json();
    const liveBbcaPrice = Number(bbcaInfo.prices[bbcaInfo.prices.length - 1].close);
    assert.ok(liveBbcaPrice > 0);

    const dropThreshold = Math.max(100, Math.round(liveBbcaPrice * 0.9));
    const overrideDropPrice = Math.max(50, Math.round(liveBbcaPrice * 0.85));
    const overrideTpPrice = Math.round(liveBbcaPrice * 1.2);

    const newPortRes = await fetch(`${baseUrl}/api/portfolios`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Portofolio Alert Realtime Test',
        strategyType: 'CORE_VALUE',
        costBasisMethod: 'AVG_COST',
        initialCash: 50_000_000,
      }),
    });
    assert.equal(newPortRes.status, 201);
    const createdPort = await newPortRes.json();
    const portfolioId = createdPort.id as string;

    const buyRes = await fetch(`${baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portfolioId,
        symbol: 'BBCA',
        txType: 'BUY',
        txDate: '2026-11-20',
        units: 500,
        price: liveBbcaPrice,
        feeAmount: 0,
        taxAmount: 0,
      }),
    });
    assert.equal(buyRes.status, 201);

    // 4. Connect real WebSocket client & authenticate
    const receivedFrames: Array<Record<string, unknown>> = [];
    ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket auth timeout')), 5000);
      ws!.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        receivedFrames.push(msg);
        if (msg.type === 'connected') {
          ws!.send(JSON.stringify({ type: 'auth', token: 'test-alert-tok' }));
        } else if (msg.type === 'auth:ok') {
          clearTimeout(timer);
          resolve();
        }
      });
      ws!.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    // 5. Create DROP_BELOW (PRICE = 90% of live) and TARGET_PROFIT_ABOVE (PNL_PCT = +15%) rules
    const dropRuleRes = await fetch(`${baseUrl}/api/portfolio-alerts`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portfolioId,
        symbol: 'BBCA',
        direction: 'DROP_BELOW',
        metric: 'PRICE',
        thresholdValue: dropThreshold,
        cooldownMinutes: 60,
        note: 'Batas turun BBCA',
      }),
    });
    assert.equal(dropRuleRes.status, 201);
    const dropCreated = await dropRuleRes.json();
    assert.equal(dropCreated.triggeredNotifications.length, 0);

    const tpRuleRes = await fetch(`${baseUrl}/api/portfolio-alerts`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portfolioId,
        symbol: 'BBCA',
        direction: 'TARGET_PROFIT_ABOVE',
        metric: 'PNL_PCT',
        thresholdValue: 15,
        cooldownMinutes: 60,
        note: 'TP +15%',
      }),
    });
    assert.equal(tpRuleRes.status, 201);
    const tpCreated = await tpRuleRes.json();
    assert.equal(tpCreated.triggeredNotifications.length, 0);

    // 6. Trigger drop below dropThreshold -> verify WebSocket push
    const waitDropWs = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Drop WS notification timeout')), 5000);
      const handler = (raw: Buffer) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'notification:triggered') {
          const notifs = msg.notifications as Array<Record<string, unknown>>;
          if (notifs.some((n) => n.ruleId === dropCreated.rule.id)) {
            ws!.off('message', handler);
            clearTimeout(timer);
            resolve(msg);
          }
        }
      };
      ws!.on('message', handler);
    });

    const evalDropRes = await fetch(`${baseUrl}/api/portfolio-alerts/evaluate`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ portfolioId, priceOverrides: { BBCA: overrideDropPrice } }),
    });
    assert.equal(evalDropRes.status, 200);
    const dropWsFrame = await waitDropWs;
    const dropNotifs = dropWsFrame.notifications as Array<Record<string, unknown>>;
    assert.equal(dropNotifs[0].symbol, 'BBCA');
    assert.equal(dropNotifs[0].severity, 'warning');
    assert.equal(dropNotifs[0].observedPrice, overrideDropPrice);

    // 7. Trigger target profit +15% (avgCost = liveBbcaPrice -> overrideTpPrice = 1.2x => +20%)
    const waitTpWs = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('TP WS notification timeout')), 5000);
      const handler = (raw: Buffer) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'notification:triggered') {
          const notifs = msg.notifications as Array<Record<string, unknown>>;
          if (notifs.some((n) => n.ruleId === tpCreated.rule.id)) {
            ws!.off('message', handler);
            clearTimeout(timer);
            resolve(msg);
          }
        }
      };
      ws!.on('message', handler);
    });

    const evalTpRes = await fetch(`${baseUrl}/api/portfolio-alerts/evaluate`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ portfolioId, priceOverrides: { BBCA: overrideTpPrice } }),
    });
    assert.equal(evalTpRes.status, 200);
    const tpWsFrame = await waitTpWs;
    const tpNotifs = tpWsFrame.notifications as Array<Record<string, unknown>>;
    assert.equal(tpNotifs[0].severity, 'positive');
    assert.equal(tpNotifs[0].observedPrice, overrideTpPrice);

    // 8. Verify PostgreSQL persistence & read/delete endpoints
    const listRes = await fetch(`${baseUrl}/api/portfolio-alerts?portfolioId=${portfolioId}`, {
      headers: { Authorization: 'Bearer test-alert-tok' },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.rules.length, 2);
    assert.ok(listData.notifications.length >= 2);
    assert.ok(listData.unreadCount >= 2);

    const firstNotifId = listData.notifications[0].id as string;
    const readOneRes = await fetch(`${baseUrl}/api/portfolio-notifications/${firstNotifId}/read`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer test-alert-tok' },
    });
    assert.equal(readOneRes.status, 200);

    const readAllRes = await fetch(`${baseUrl}/api/portfolio-notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-alert-tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ portfolioId }),
    });
    assert.equal(readAllRes.status, 200);

    const listAfterRead = await fetch(`${baseUrl}/api/portfolio-alerts?portfolioId=${portfolioId}`, {
      headers: { Authorization: 'Bearer test-alert-tok' },
    });
    const afterReadData = await listAfterRead.json();
    assert.equal(afterReadData.unreadCount, 0);

    const delRuleRes = await fetch(`${baseUrl}/api/portfolio-alerts/${dropCreated.rule.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-alert-tok' },
    });
    assert.equal(delRuleRes.status, 200);
    assert.ok(receivedFrames.some((f) => f.type === 'auth:ok'));
  } finally {
    ws?.close();
    (adminAuth as unknown as { verifyIdToken: typeof originalVerify }).verifyIdToken = originalVerify;
    await db.delete(users).where(eq(users.uid, testUid));
    server.close();
  }
});

test('Indonesian Economic Calendar endpoint returns chronological events enriched with live IDX sector performance', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/market/economic-calendar`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.match(data.referenceDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(data.events) && data.events.length >= 8);
    assert.ok(data.summary.upcomingCount > 0);
    assert.ok(data.summary.highImpactUpcomingCount > 0);
    assert.ok(data.summary.releasedCount > 0);

    const hasUpcoming = data.events.some((e: { status: string }) => e.status === 'MENDATANG');
    const hasReleased = data.events.some((e: { status: string }) => e.status === 'SUDAH_RILIS');
    assert.equal(hasUpcoming, true);
    assert.equal(hasReleased, true);

    for (const ev of data.events) {
      assert.ok(ev.simpleSummary && ev.simpleSummary.length > 20);
      assert.ok(ev.watchTipSimple && ev.watchTipSimple.length > 15);
      assert.ok(Array.isArray(ev.sectorImpacts) && ev.sectorImpacts.length >= 2);
      for (const si of ev.sectorImpacts) {
        assert.equal(typeof si.liveAvgChangePct, 'number');
      }
    }
  } finally {
    server.close();
  }
});

test('Per-user X-Workspace-User isolation provisions separate Cloud SQL workspaces without Google Sign-In', async () => {
  const { default: WebSocket } = await import('ws');
  const { db } = await import('../db/index.ts');
  const { users } = await import('../db/schema.ts');
  const { inArray } = await import('drizzle-orm');

  const suffix = Date.now().toString(36);
  const userA = `test-ws-a-${suffix}`;
  const userB = `test-ws-b-${suffix}`;

  const { server, baseUrl } = await startTestServer();
  const wsUrl = baseUrl.replace(/^http/, 'ws') + '/ws/notifications';
  let ws: InstanceType<typeof WebSocket> | null = null;

  try {
    // 1. User A gets automatically provisioned workspace with user-coupled portfolio
    const listARes = await fetch(`${baseUrl}/api/portfolios`, {
      headers: { 'X-Workspace-User': userA, 'X-Workspace-Name': 'Investor%20Alpha' },
    });
    assert.equal(listARes.status, 200);
    const listAData = await listARes.json();
    assert.ok(Array.isArray(listAData.portfolios) && listAData.portfolios.length >= 1);
    assert.equal(listAData.portfolios[0].name, 'Portofolio Investor Alpha');
    assert.equal(listAData.portfolios[0].summary.holdings.length, 0);

    // 2. User A creates a custom portfolio with 25,000,000 IDR initial cash
    const createARes = await fetch(`${baseUrl}/api/portfolios`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-User': userA,
        'X-Workspace-Name': 'Investor%20Alpha',
      },
      body: JSON.stringify({
        name: 'Portofolio Khusus Alpha',
        strategyType: 'CORE_VALUE',
        costBasisMethod: 'AVG_COST',
        initialCash: 25_000_000,
      }),
    });
    assert.equal(createARes.status, 201);

    // 3. User B initializes via /api/workspace/init with custom portfolio name & initial cash without seeing User A's portfolio
    const initBRes = await fetch(`${baseUrl}/api/workspace/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspaceId: userB,
        displayName: 'Investor Beta',
        portfolioName: 'Dompet Pensiun Beta',
        initialCash: 15_000_000,
      }),
    });
    assert.equal(initBRes.status, 201);
    const initBData = await initBRes.json();
    assert.equal(initBData.portfolios.length, 1);
    assert.equal(initBData.portfolios[0].name, 'Dompet Pensiun Beta');
    assert.equal(initBData.portfolios[0].summary.cashBalance, 15_000_000);
    assert.equal(
      initBData.portfolios.some((p: { name: string }) => p.name === 'Portofolio Khusus Alpha'),
      false
    );

    // 4. Renaming User A via PATCH /api/workspace/profile updates User A's default portfolio name
    const renameARes = await fetch(`${baseUrl}/api/workspace/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-User': userA,
        'X-Workspace-Name': 'Investor%20Alpha%20Pro',
      },
      body: JSON.stringify({ displayName: 'Investor Alpha Pro' }),
    });
    assert.equal(renameARes.status, 200);
    const listAAfterRename = await fetch(`${baseUrl}/api/portfolios`, {
      headers: { 'X-Workspace-User': userA, 'X-Workspace-Name': 'Investor%20Alpha%20Pro' },
    });
    const listAAfterRenameData = await listAAfterRename.json();
    assert.equal(listAAfterRenameData.portfolios[0].name, 'Portofolio Investor Alpha Pro');

    // 5. WebSocket accepts auth:workspace for User A
    ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Workspace WS auth timeout')), 5000);
      ws!.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'connected') {
          ws!.send(JSON.stringify({ type: 'auth:workspace', userId: userA, displayName: 'Investor Alpha Pro' }));
        } else if (msg.type === 'auth:ok') {
          clearTimeout(timer);
          resolve();
        }
      });
      ws!.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  } finally {
    ws?.close();
    await db.delete(users).where(inArray(users.uid, [`ws:${userA}`, `ws:${userB}`]));
    server.close();
  }
});

test('System health endpoint and Phase H input validations behave cleanly', async () => {
  const { server, baseUrl } = await startTestServer();
  const { db } = await import('../db/index.ts');
  const { users } = await import('../db/schema.ts');
  const { eq } = await import('drizzle-orm');
  const testUser = `ws_phaseh_${Date.now()}`;

  try {
    const sysRes = await fetch(`${baseUrl}/api/health/system`);
    assert.equal(sysRes.status, 200);
    const sys = await sysRes.json();
    assert.ok(sys.backend && sys.database && sys.marketData && sys.websocket && sys.ai && sys.pythonEngine);
    assert.equal(sys.backend.status, 'LIVE');

    // Provision workspace user & get portfolio id
    const portRes = await fetch(`${baseUrl}/api/portfolios`, {
      headers: { 'X-Workspace-User': testUser, 'X-Workspace-Name': 'Tester%20H' },
    });
    assert.equal(portRes.status, 200);
    const portBundle = await portRes.json();
    const portId = portBundle.portfolios[0].id as string;

    // Non-UUID portfolio ID should return 400
    const badUuidRes = await fetch(`${baseUrl}/api/portfolios/not-a-uuid/targets`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Workspace-User': testUser },
      body: JSON.stringify({ targets: [{ symbol: 'BBCA', targetWeightPct: 50 }] }),
    });
    assert.equal(badUuidRes.status, 400);

    // Total targets > 100% should return 400
    const over100Res = await fetch(`${baseUrl}/api/portfolios/${portId}/targets`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Workspace-User': testUser },
      body: JSON.stringify({
        targets: [
          { symbol: 'BBCA', targetWeightPct: 60 },
          { symbol: 'BMRI', targetWeightPct: 55 },
        ],
      }),
    });
    assert.equal(over100Res.status, 400);

    // Watchlist non-UUID should return 400
    const badWlRes = await fetch(`${baseUrl}/api/watchlists/invalid-wl-id/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Workspace-User': testUser },
      body: JSON.stringify({ symbol: 'BBCA' }),
    });
    assert.equal(badWlRes.status, 400);
  } finally {
    await db.delete(users).where(eq(users.uid, `ws:${testUser}`));
    server.close();
  }
});

test('Multi-industry portfolio simulation covers all 11 IDX sectors & 19 industries and applies cleanly to workspace', async () => {
  const { server, baseUrl } = await startTestServer();
  const { db } = await import('../db/index.ts');
  const { users } = await import('../db/schema.ts');
  const { eq } = await import('drizzle-orm');
  const testUser = `ws_sim_${Date.now()}`;

  try {
    // 1. Fetch presets & verify full 11 sectors / 19 industries catalog including BFIN, JSMR, SCMA
    const presetsRes = await fetch(`${baseUrl}/api/portfolio-simulation/presets`);
    assert.equal(presetsRes.status, 200);
    const presetsData = await presetsRes.json();
    assert.equal(presetsData.presets.length, 6);
    assert.equal(presetsData.taxonomy.length, 19);
    assert.equal(presetsData.scenarios.length, 6);

    const universeSymbols = new Set<string>(
      (presetsData.universeSummary as Array<{ symbol: string }>).map((u) => u.symbol)
    );
    assert.ok(universeSymbols.has('BFIN'), 'Expected BFIN (FIN_SVC) in universe');
    assert.ok(universeSymbols.has('JSMR'), 'Expected JSMR (UTILITY) in universe');
    assert.ok(universeSymbols.has('SCMA'), 'Expected SCMA (MEDIA) in universe');

    const coveredIndustries = new Set<string>(
      (presetsData.universeSummary as Array<{ industryCode: string }>).map((u) => u.industryCode)
    );
    for (const tax of presetsData.taxonomy as Array<{ industryCode: string }>) {
      assert.ok(coveredIndustries.has(tax.industryCode), `Expected issuer coverage for industry ${tax.industryCode}`);
    }

    // 2. Run ALL_WEATHER_11_SEKTOR simulation across 12M with quarterly rebalance
    const runRes = await fetch(`${baseUrl}/api/portfolio-simulation/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        presetId: 'ALL_WEATHER_11_SEKTOR',
        initialCapital: 350_000_000,
        monthlyContribution: 5_000_000,
        horizonMonths: 12,
        costBasisMethod: 'AVG_COST',
        rebalanceCadence: 'QUARTERLY',
        scenarioId: 'HISTORICAL_REAL',
        includeDividends: true,
      }),
    });
    assert.equal(runRes.status, 200);
    const runData = await runRes.json();
    const sim = runData.simulation;

    assert.equal(sim.summary.activeSectorsCount, 11);
    assert.equal(sim.summary.activeIndustriesCount, 19);
    assert.ok(sim.summary.totalValue > 0);
    assert.ok(sim.holdings.length >= 19);
    assert.ok(sim.transactions.length > 20);
    assert.ok(sim.equityCurve.length > 10);
    assert.equal(sim.scenarioComparison.length, 6);
    assert.ok(sim.correlationMatrix.labels.length >= 2);
    assert.ok(sim.correlationMatrix.values.length >= 4);
    assert.equal(typeof sim.summary.realizedPnlAvgCost, 'number');
    assert.equal(typeof sim.summary.realizedPnlFifo, 'number');

    // 3. Apply simulation to isolated workspace user and verify persisted portfolio
    const applyRes = await fetch(`${baseUrl}/api/portfolio-simulation/apply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-User': testUser,
        'X-Workspace-Name': 'Sim%20Tester',
      },
      body: JSON.stringify({
        presetId: 'ALL_WEATHER_11_SEKTOR',
        portfolioName: 'Simulasi 11 Sektor Test',
        initialCapital: 350_000_000,
        monthlyContribution: 5_000_000,
        horizonMonths: 12,
        costBasisMethod: 'FIFO',
        rebalanceCadence: 'QUARTERLY',
        scenarioId: 'HISTORICAL_REAL',
        includeDividends: true,
        seedWatchlist: true,
        seedTheses: true,
        seedAlerts: true,
      }),
    });
    assert.equal(applyRes.status, 201);
    const applied = await applyRes.json();
    assert.ok(applied.portfolioId);
    assert.equal(applied.portfolioName, 'Simulasi 11 Sektor Test');
    assert.equal(applied.sectorsCount, 11);
    assert.equal(applied.industriesCount, 19);
    assert.ok(applied.transactionCount > 20);

    const listPortsRes = await fetch(`${baseUrl}/api/portfolios`, {
      headers: { 'X-Workspace-User': testUser },
    });
    assert.equal(listPortsRes.status, 200);
    const listPorts = await listPortsRes.json();
    const matched = (listPorts.portfolios as Array<{ id: string; name: string; summary: { holdings: unknown[] } }>).find(
      (p) => p.id === applied.portfolioId
    );
    assert.ok(matched, 'Applied simulation portfolio must appear in workspace portfolio list');
    assert.ok(matched.summary.holdings.length >= 19);
  } finally {
    await db.delete(users).where(eq(users.uid, `ws:${testUser}`));
    server.close();
  }
});

test('GET /api/runtime/health and /api/quant/health verify Python Quant Engine runtime & CLI round-trip', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const rtRes = await fetch(`${baseUrl}/api/runtime/health`);
    assert.equal(rtRes.status, 200);
    const rtJson = (await rtRes.json()) as {
      status: string;
      pythonRuntimeAvailable: boolean;
      quantEngineModulesAvailable: boolean;
      databaseReachable: boolean;
    };
    assert.equal(rtJson.status, 'ok');
    assert.equal(rtJson.pythonRuntimeAvailable, true);
    assert.equal(rtJson.quantEngineModulesAvailable, true);
    assert.equal(rtJson.databaseReachable, true);

    const qRes = await fetch(`${baseUrl}/api/quant/health`);
    assert.equal(qRes.status, 200);
    const qJson = (await qRes.json()) as {
      status: string;
      cliRoundTripOk: boolean;
      indicatorCatalogCount: number;
    };
    assert.equal(qJson.status, 'ok');
    assert.equal(qJson.cliRoundTripOk, true);
    assert.ok(qJson.indicatorCatalogCount >= 39);
  } finally {
    server.close();
  }
});

test('Invalid placeholder env values (PYTHON_BIN=111111, GEMINI_MODEL=111111) fall back cleanly without breaking Quant or Gemini', async () => {
  const { resolveGeminiPrimaryModel } = await import('./services/geminiModel.ts');
  const { checkPythonQuantHealth, execPythonJsonScript } = await import('./services/pythonQuantRunner.ts');

  const prevPy = process.env.PYTHON_BIN;
  const prevModel = process.env.GEMINI_MODEL;
  process.env.PYTHON_BIN = '111111';
  process.env.GEMINI_MODEL = '111111';

  try {
    assert.equal(resolveGeminiPrimaryModel(), 'gemini-4-hydrogen');
    const pyHealth = await checkPythonQuantHealth(true);
    assert.equal(pyHealth.available, true);
    assert.equal(pyHealth.modulesAvailable, true);
    assert.notEqual(pyHealth.executable, '111111');

    const cat = await execPythonJsonScript({
      scriptRelativePath: 'python/quant_cli.py',
      stdinPayload: { action: 'indicators_catalog', payload: {} },
      timeoutMs: 8000,
      label: 'fallback_probe',
    });
    assert.ok(Array.isArray(cat.indicators) && cat.indicators.length >= 39);
  } finally {
    if (prevPy !== undefined) process.env.PYTHON_BIN = prevPy;
    else delete process.env.PYTHON_BIN;
    if (prevModel !== undefined) process.env.GEMINI_MODEL = prevModel;
    else delete process.env.GEMINI_MODEL;
    await checkPythonQuantHealth(true);
  }
});

test('v1.2.0 Rp titik-koma formatting, PIN security endpoints, active multi-provider AI config, and network diagnostics', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { formatIDR, formatCompactIDR, formatPct } = await import('../lib/finance.ts');

  // 1. Rupiah titik-koma & comma decimal percentage verification
  assert.equal(formatIDR(157727763), 'Rp 157.727.763,00');
  assert.equal(formatIDR(157727763.45), 'Rp 157.727.763,45');
  assert.equal(formatIDR(-2500000, true), '-Rp 2.500.000,00');
  assert.equal(formatIDR(2500000, true), '+Rp 2.500.000,00');
  assert.equal(formatCompactIDR(157727763), 'Rp 157,73 Jt');
  assert.equal(formatCompactIDR(1250000000), 'Rp 1,25 M');
  assert.equal(formatPct(5.15), '+5,15%');
  assert.equal(formatPct(-1.25), '-1,25%');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wealthrio-v12-test-'));
  const prevDataDir = process.env.WEALTHRIO_DATA_DIR;
  process.env.WEALTHRIO_DATA_DIR = tmpDir;

  const { server, baseUrl } = await startTestServer();
  try {
    // 2. PIN security lifecycle: initially unconfigured -> setup -> verify valid/invalid -> update settings
    const status0Res = await fetch(`${baseUrl}/api/security/pin-status`);
    assert.equal(status0Res.status, 200);
    const status0 = await status0Res.json();
    assert.equal(status0.pinConfigured, false);
    assert.equal(status0.onboardingCompleted, false);

    const setupRes = await fetch(`${baseUrl}/api/security/pin-setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pin: '246810',
        confirmPin: '246810',
        hint: 'Angka genap',
        autoLockMinutes: 15,
      }),
    });
    assert.equal(setupRes.status, 200);
    const setupJson = await setupRes.json();
    assert.equal(setupJson.ok, true);
    assert.equal(setupJson.status.pinConfigured, true);
    assert.equal(setupJson.status.pinEnabled, true);
    assert.equal(setupJson.status.onboardingCompleted, true);
    assert.equal(setupJson.status.pinLength, 6);

    const badVerify = await fetch(`${baseUrl}/api/security/pin-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '000000' }),
    });
    assert.equal(badVerify.status, 401);

    const goodVerify = await fetch(`${baseUrl}/api/security/pin-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '246810' }),
    });
    assert.equal(goodVerify.status, 200);
    const goodVerifyJson = await goodVerify.json();
    assert.equal(goodVerifyJson.ok, true);

    // 3. Multi-provider AI config & live test endpoint (always active without Gemini key)
    const aiCfgRes = await fetch(`${baseUrl}/api/ai/config`);
    assert.equal(aiCfgRes.status, 200);
    const aiCfg = await aiCfgRes.json();
    assert.equal(aiCfg.configured, true);
    assert.ok(Array.isArray(aiCfg.availableProviders) && aiCfg.availableProviders.length >= 6);

    const aiTestRes = await fetch(`${baseUrl}/api/ai/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(aiTestRes.status, 200);
    const aiTestJson = await aiTestRes.json();
    assert.equal(aiTestJson.ok, true);

    // 4. Health system & network diagnostics endpoints
    const sysRes = await fetch(`${baseUrl}/api/health/system`);
    assert.equal(sysRes.status, 200);
    const sysJson = await sysRes.json();
    assert.equal(sysJson.ai?.configured, true);

    const netRes = await fetch(`${baseUrl}/api/health/network`);
    assert.equal(netRes.status, 200);
    const netJson = await netRes.json();
    assert.equal(netJson.checks?.aiEngine?.healthy, true);
    assert.ok(typeof netJson.modeLabel === 'string' && netJson.modeLabel.length > 5);
  } finally {
    server.close();
    if (prevDataDir !== undefined) process.env.WEALTHRIO_DATA_DIR = prevDataDir;
    else delete process.env.WEALTHRIO_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

