import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { healthRouter } from './routes/health.ts';
import { physicsRouter } from './routes/physics.ts';
import { resolveDatabaseBackend } from '../db/index.ts';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  await resolveDatabaseBackend();
  const app = express();
  app.use(express.json());
  app.use('/api', healthRouter);
  app.use('/api/physics', physicsRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Engine Status & Physics Surge API full integration', async () => {
  await withServer(async (baseUrl) => {
    const authHeaders = {
      'Content-Type': 'application/json',
      'X-Workspace-User': 'test-physics-user',
    };

    // 1. Runtime & Physics Engine health checks
    const rtRes = await fetch(`${baseUrl}/api/runtime/health?refresh=1`);
    assert.equal(rtRes.status, 200);
    const rtJson = (await rtRes.json()) as Record<string, unknown>;
    assert.equal(rtJson.pythonRuntimeAvailable, true);
    assert.equal(rtJson.physicsEngineReady, true);
    assert.ok(typeof rtJson.pythonConfiguredBin === 'string');

    const physHealthRes = await fetch(`${baseUrl}/api/physics/health`);
    assert.equal(physHealthRes.status, 200);
    const physHealth = (await physHealthRes.json()) as { python: { connected: boolean; physicsReady: boolean } };
    assert.equal(physHealth.python.connected, true);
    assert.equal(physHealth.python.physicsReady, true);

    // 2. Universe & Scanner
    const uniRes = await fetch(`${baseUrl}/api/physics/universe`);
    assert.equal(uniRes.status, 200);
    const uniJson = (await uniRes.json()) as { count: number };
    assert.ok(uniJson.count >= 5);

    const scanRes = await fetch(`${baseUrl}/api/physics/scanner?horizon=120m&targetPct=2`);
    assert.equal(scanRes.status, 200);
    const scanJson = (await scanRes.json()) as { universeCount: number; rankings: Array<{ symbol: string }> };
    assert.ok(scanJson.universeCount >= 5);
    assert.ok(scanJson.rankings.length >= 5);

    // 3. Single Stock Deep Analysis + Sub-endpoints
    const targetSym = scanJson.rankings[0].symbol;
    const stockRes = await fetch(`${baseUrl}/api/physics/stock/${targetSym}`);
    assert.equal(stockRes.status, 200);
    const stockJson = (await stockRes.json()) as {
      symbol: string;
      mci: number;
      mspi: number;
      dataAvailability: { tier3_trades: { status: string }; tier4_orderbook: { status: string } };
      prediction: { matrix: unknown[] };
      strategies: unknown[];
      insights: { descriptive: string; finalConclusion: { finalDecision: string } };
    };
    assert.equal(stockJson.symbol, targetSym);
    assert.equal(stockJson.dataAvailability.tier3_trades.status, 'INSUFFICIENT_DATA');
    assert.equal(stockJson.dataAvailability.tier4_orderbook.status, 'UNAVAILABLE');
    assert.equal(stockJson.prediction.matrix.length, 5);
    assert.equal(stockJson.strategies.length, 12);
    assert.ok(stockJson.insights.descriptive.length > 20);
    assert.ok(stockJson.insights.finalConclusion.finalDecision.length > 0);

    // 4. Signal Journal Record -> History -> Evaluate
    const recRes = await fetch(`${baseUrl}/api/physics/signals/record`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        symbol: targetSym,
        horizonKey: '120m',
        targetPct: 2.0,
        signalState: 'PRE_SURGE',
        regime: 'Criticality',
        mci: stockJson.mci,
        mspi: stockJson.mspi,
        calibratedProbPct: 48.5,
        expectedNetReturnPct: 0.75,
        entryPrice: 5000,
        stopLoss: 4850,
        takeProfit1: 5100,
        takeProfit2: 5250,
      }),
    });
    assert.equal(recRes.status, 201);

    const histRes = await fetch(`${baseUrl}/api/physics/signals/history`, { headers: authHeaders });
    assert.equal(histRes.status, 200);
    const histJson = (await histRes.json()) as { count: number };
    assert.ok(histJson.count >= 1);

    // 5. Model Diagnostics (E1-E6) + Retrain + Rollback
    const retrainRes = await fetch(`${baseUrl}/api/physics/models/retrain`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ horizonBars: 3, targetPct: 2 }),
    });
    assert.equal(retrainRes.status, 201);
    const retrainJson = (await retrainRes.json()) as {
      runId: string;
      diagnostics: { ablationComparison: unknown[] };
    };
    assert.equal(retrainJson.diagnostics.ablationComparison.length, 6);

    const rbRes = await fetch(`${baseUrl}/api/physics/models/rollback`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ runId: retrainJson.runId }),
    });
    assert.equal(rbRes.status, 200);

    // 6. Backtest Run
    const btRes = await fetch(`${baseUrl}/api/physics/backtest/run`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ symbol: targetSym, holdingBars: 3, minMspi: 55 }),
    });
    assert.equal(btRes.status, 200);
    const btJson = (await btRes.json()) as { equityCurve: unknown[] };
    assert.ok(btJson.equityCurve.length > 5);
  });
});
