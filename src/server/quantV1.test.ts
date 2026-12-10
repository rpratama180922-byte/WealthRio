import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { quantV1Router } from './routes/quantV1.ts';
import { STRATEGY_LIBRARY_TEMPLATES } from '../lib/strategyTemplates.ts';

function startV1Server() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1', quantV1Router);
  return new Promise<{ server: ReturnType<typeof app.listen>; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('GET /api/v1/indicators/catalog and /indicators/:symbol return real Python computed series', async () => {
  const { server, baseUrl } = await startV1Server();
  try {
    const catRes = await fetch(`${baseUrl}/api/v1/indicators/catalog`);
    assert.equal(catRes.status, 200);
    const cat = (await catRes.json()) as { indicators: Array<{ code: string }> };
    assert.equal(cat.indicators.length, 43);

    const indRes = await fetch(`${baseUrl}/api/v1/indicators/BBCA?timeframe=1D&indicators=SMA:20,RSI:14,SUPERTREND:10:3`);
    assert.equal(indRes.status, 200);
    const indBody = (await indRes.json()) as { bars: unknown[]; indicators: Array<{ code: string; series: Record<string, unknown[]> }> };
    assert.ok(indBody.bars.length > 20);
    assert.equal(indBody.indicators.length, 3);
    assert.equal(indBody.indicators[0].code, 'SMA');
  } finally {
    server.close();
  }
});

test('POST /api/v1/strategies/validate rejects look-ahead DSL and accepts valid template', async () => {
  const { server, baseUrl } = await startV1Server();
  try {
    const okRes = await fetch(`${baseUrl}/api/v1/strategies/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(STRATEGY_LIBRARY_TEMPLATES[0]),
    });
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as { valid: boolean };
    assert.equal(okJson.valid, true);

    const badRes = await fetch(`${baseUrl}/api/v1/strategies/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Lookahead',
        entryRules: [
          {
            id: 'g1',
            logic: 'AND',
            conditions: [
              {
                id: 'c1',
                left: { kind: 'PRICE', field: 'close', shift: -1 },
                operator: '>',
                right: { kind: 'CONSTANT', value: 1000 },
              },
            ],
          },
        ],
        exitRules: [],
        riskRules: {},
      }),
    });
    assert.equal(badRes.status, 200);
    const badJson = (await badRes.json()) as { valid: boolean; errors: string[] };
    assert.equal(badJson.valid, false);
    assert.ok(badJson.errors.length >= 1);
  } finally {
    server.close();
  }
});

test('POST /api/v1/backtest/run executes OHLCV backtest with exact accounting reconciliation & async polling', async () => {
  const { server, baseUrl } = await startV1Server();
  try {
    const res = await fetch(`${baseUrl}/api/v1/backtest/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Sync V2',
        mode: 'MULTI_ASSET',
        strategyType: 'TREND',
        strategyDsl: STRATEGY_LIBRARY_TEMPLATES[0],
        universe: 'LQ45',
        timeframe: '1D',
        startDate: '2024-06-03',
        endDate: '2026-11-24',
        initialCapital: 100_000_000,
        executionTiming: 'NEXT_BAR_OPEN',
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      reconciliation: { reconciled: boolean; reconciliationDiff: number };
      equityCurve: unknown[];
      metrics: { numTrades: number };
    };
    assert.equal(body.reconciliation.reconciled, true);
    assert.ok(body.reconciliation.reconciliationDiff < 1.0);
    assert.ok(body.equityCurve.length > 20);

    // Async execution + polling
    const asyncRes = await fetch(`${baseUrl}/api/v1/backtest/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Async V2',
        mode: 'SINGLE_ASSET',
        universe: 'CUSTOM',
        customSymbols: ['BBCA'],
        strategyType: 'MA_CROSSOVER',
        async: true,
      }),
    });
    assert.equal(asyncRes.status, 202);
    const queued = (await asyncRes.json()) as { runId: string; status: string };
    assert.ok(queued.runId);

    let completed = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 200));
      const poll = await fetch(`${baseUrl}/api/v1/backtest/${queued.runId}`);
      const pj = (await poll.json()) as { status: string; result?: { reconciliation?: { reconciled: boolean } } };
      if (pj.status === 'COMPLETED') {
        completed = true;
        assert.equal(pj.result?.reconciliation?.reconciled, true);
        break;
      }
    }
    assert.equal(completed, true);
  } finally {
    server.close();
  }
});

test('POST /api/v1/optimization/run, /walk-forward/run, /monte-carlo/run, and /market-data/import succeed', async () => {
  const { server, baseUrl } = await startV1Server();
  try {
    const optRes = await fetch(`${baseUrl}/api/v1/optimization/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: 'GRID',
        objectiveMetric: 'SHARPE_RATIO',
        maxCombinations: 6,
        universe: 'CUSTOM',
        customSymbols: ['BBCA', 'BBRI'],
        paramGrid: { fastPeriod: [8, 12], slowPeriod: [25, 35, 45] },
      }),
    });
    assert.equal(optRes.status, 200);
    const opt = (await optRes.json()) as { best: unknown; heatmap: unknown };
    assert.ok(opt.best);
    assert.ok(opt.heatmap);

    const mcRes = await fetch(`${baseUrl}/api/v1/monte-carlo/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: 'TRADE_BOOTSTRAP',
        iterations: 200,
        initialCapital: 100_000_000,
        ruinThresholdPct: 30,
        tradeReturnsPct: [2.1, -1.4, 3.8, -0.9, 1.5, 4.2],
      }),
    });
    assert.equal(mcRes.status, 200);
    const mc = (await mcRes.json()) as { percentiles: { p50: number }; fanChart: unknown[] };
    assert.ok(mc.percentiles.p50 > 0);
    assert.equal(mc.fanChart.length, 6);

    const csvRes = await fetch(`${baseUrl}/api/v1/market-data/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol: 'BBCA',
        timeframe: '1D',
        csv: 'date,open,high,low,close,volume\n2026-10-01,9500,9600,9450,9550,20000000\n2026-10-02,9550,9700,9500,9650,25000000',
      }),
    });
    assert.equal(csvRes.status, 200);
    const csvJson = (await csvRes.json()) as { bars: unknown[] };
    assert.equal(csvJson.bars.length, 2);
  } finally {
    server.close();
  }
});

test('POST /api/v1/experiments/compare, /backtest/stress-test, /market-regime, and /strategies/from-hypothesis succeed', async () => {
  const { server, baseUrl } = await startV1Server();
  try {
    const cmpRes = await fetch(`${baseUrl}/api/v1/experiments/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        universe: 'CUSTOM',
        customSymbols: ['BBCA', 'BBRI'],
        strategies: [
          { name: 'Trend Test', strategyType: 'TREND', strategyDsl: STRATEGY_LIBRARY_TEMPLATES[0] },
          { name: 'Momentum Test', strategyType: 'MOMENTUM' },
        ],
      }),
    });
    assert.equal(cmpRes.status, 200);
    const cmpJson = (await cmpRes.json()) as { strategies: unknown[]; equitySeries: unknown[] };
    assert.equal(cmpJson.strategies.length, 2);
    assert.ok(cmpJson.equitySeries.length > 10);

    const stressRes = await fetch(`${baseUrl}/api/v1/backtest/stress-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Stress API Test',
        universe: 'CUSTOM',
        customSymbols: ['BBCA'],
        strategyType: 'MA_CROSSOVER',
      }),
    });
    assert.equal(stressRes.status, 200);
    const stressJson = (await stressRes.json()) as { scenarios: unknown[]; passCount: number };
    assert.equal(stressJson.scenarios.length, 8);
    assert.equal(typeof stressJson.passCount, 'number');

    const regRes = await fetch(`${baseUrl}/api/v1/market-regime`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol: '^JKSE', timeframe: '1D' }),
    });
    assert.equal(regRes.status, 200);
    const regJson = (await regRes.json()) as { currentRegime: string; timeline: unknown[] };
    assert.ok(regJson.currentRegime.length > 2);
    assert.ok(regJson.timeline.length > 10);

    const hypRes = await fetch(`${baseUrl}/api/v1/strategies/from-hypothesis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hypothesis: 'Beli ketika RSI di bawah 35 dan harga di atas EMA 20 dengan stop loss 5%',
        universe: 'LQ45',
        timeframe: '1D',
      }),
    });
    assert.equal(hypRes.status, 200);
    const hypJson = (await hypRes.json()) as { requiresConfirmation: boolean; validation: { valid: boolean } };
    assert.equal(hypJson.requiresConfirmation, true);
    assert.equal(hypJson.validation.valid, true);
  } finally {
    server.close();
  }
});

test('GET /api/v1/backtest/:run_id rejects unauthenticated and cross-user access with 403 while permitting owner', async () => {
  const { server, baseUrl } = await startV1Server();
  try {
    const startRes = await fetch(`${baseUrl}/api/v1/backtest/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-User': 'owner-alice-001',
      },
      body: JSON.stringify({
        name: 'Owner Scoped Job',
        mode: 'SINGLE_ASSET',
        universe: 'CUSTOM',
        customSymbols: ['BBCA'],
        strategyType: 'MA_CROSSOVER',
        async: true,
      }),
    });
    assert.equal(startRes.status, 202);
    const { runId } = (await startRes.json()) as { runId: string };
    assert.ok(runId);

    // Unauthenticated caller must get 403
    const anonPoll = await fetch(`${baseUrl}/api/v1/backtest/${encodeURIComponent(runId)}`);
    assert.equal(anonPoll.status, 403);

    // Different user must get 403
    const otherUserPoll = await fetch(`${baseUrl}/api/v1/backtest/${encodeURIComponent(runId)}`, {
      headers: { 'X-Workspace-User': 'attacker-bob-002' },
    });
    assert.equal(otherUserPoll.status, 403);

    // Actual owner must be allowed and reach COMPLETED
    let completed = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 200));
      const ownerPoll = await fetch(`${baseUrl}/api/v1/backtest/${encodeURIComponent(runId)}`, {
        headers: { 'X-Workspace-User': 'owner-alice-001' },
      });
      assert.ok(ownerPoll.status === 200);
      const body = (await ownerPoll.json()) as { status: string };
      if (body.status === 'COMPLETED') {
        completed = true;
        break;
      }
    }
    assert.equal(completed, true);
  } finally {
    server.close();
  }
});
