import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { systemAtlasRouter } from './routes/systemAtlas.ts';

function startAtlasTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/system-atlas', systemAtlasRouter);
  return new Promise<{ server: ReturnType<typeof app.listen>; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const OPERATOR_HEADERS = {
  'Content-Type': 'application/json',
  'X-Workspace-User': 'atlas_operator_test',
  'X-Workspace-Name': 'Atlas Operator',
};

test('System Atlas endpoints reject unauthenticated requests with 401', async () => {
  const { server, baseUrl } = await startAtlasTestServer();
  try {
    const endpoints = [
      '/api/system-atlas/snapshot',
      '/api/system-atlas/overview',
      '/api/system-atlas/modules',
      '/api/system-atlas/modules/M01',
      '/api/system-atlas/dependencies/impact/M06',
      '/api/system-atlas/export?format=json',
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep}`);
      assert.equal(res.status, 401, `${ep} must reject unauthenticated callers`);
    }
  } finally {
    server.close();
  }
});

test('System Atlas snapshot discovers live repository tables, routes, tests, and docs accurately', async () => {
  const { server, baseUrl } = await startAtlasTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/system-atlas/snapshot`, { headers: OPERATOR_HEADERS });
    assert.equal(res.status, 200);
    const snap = await res.json();

    assert.equal(snap.scannerMode, 'READ_ONLY_FS_INTROSPECTION');
    assert.equal(snap.metrics.totalModules, 28);
    assert.ok(snap.metrics.totalSubmodules >= 120);
    assert.ok(snap.metrics.totalDbTables >= 95, `Expected >= 95 Drizzle tables, got ${snap.metrics.totalDbTables}`);
    assert.ok(snap.metrics.totalApiEndpoints >= 150, `Expected >= 150 Express endpoints, got ${snap.metrics.totalApiEndpoints}`);
    assert.ok(snap.metrics.totalUiRoutes >= 50, `Expected >= 50 UI routes, got ${snap.metrics.totalUiRoutes}`);
    assert.ok(snap.metrics.totalTestFiles >= 20);
    assert.ok(snap.metrics.totalDocs >= 25);
    assert.equal(snap.workflows.length, 10);
    assert.ok(snap.apis.some((a: { fullPath: string }) => a.fullPath.includes('/api/system-atlas/snapshot')));
    assert.ok(snap.tables.some((t: { tableName: string }) => t.tableName === 'audit_logs'));
  } finally {
    server.close();
  }
});

test('System Atlas change impact, annotations persistence, and safe export work end-to-end', async () => {
  const { server, baseUrl } = await startAtlasTestServer();
  try {
    // 1. Impact analysis for M06 (Portfolio & Holdings)
    const impRes = await fetch(`${baseUrl}/api/system-atlas/dependencies/impact/M06`, { headers: OPERATOR_HEADERS });
    assert.equal(impRes.status, 200);
    const imp = await impRes.json();
    assert.equal(imp.componentKind, 'MODULE');
    assert.ok(imp.directlyAffectedModules.length >= 1);
    assert.ok(imp.affectedWorkflows.some((w: string) => w.includes('WF-003')));

    // 2. Module 404 check
    const notFoundRes = await fetch(`${baseUrl}/api/system-atlas/modules/NON_EXISTENT_99`, { headers: OPERATOR_HEADERS });
    assert.equal(notFoundRes.status, 404);

    // 3. Operator annotation validation & persistence
    const badNote = await fetch(`${baseUrl}/api/system-atlas/annotations`, {
      method: 'POST',
      headers: OPERATOR_HEADERS,
      body: JSON.stringify({ entityId: 'M06', action: 'REVIEW_NOTE', note: 'x' }),
    });
    assert.equal(badNote.status, 400);

    const goodNote = await fetch(`${baseUrl}/api/system-atlas/annotations`, {
      method: 'POST',
      headers: OPERATOR_HEADERS,
      body: JSON.stringify({
        entityId: 'M06',
        action: 'VERIFICATION_NOTE',
        note: 'Verified cash ledger invariant and multi-currency IDR rounding.',
      }),
    });
    assert.equal(goodNote.status, 201);
    const notePayload = await goodNote.json();
    assert.ok(notePayload.annotations.some((a: { note: string }) => a.note.includes('cash ledger invariant')));

    // 4. Markdown & JSON export contain zero secrets
    const mdRes = await fetch(`${baseUrl}/api/system-atlas/export?format=md`, { headers: OPERATOR_HEADERS });
    assert.equal(mdRes.status, 200);
    const mdText = await mdRes.text();
    assert.ok(mdText.includes('WEALTHRIO SYSTEM ATLAS'));
    assert.ok(!mdText.includes('AIzaSy'), 'Export must never leak Google API keys');
    assert.ok(!mdText.includes('-----BEGIN PRIVATE KEY-----'), 'Export must never leak private keys');

    // 5. Resync POST
    const syncRes = await fetch(`${baseUrl}/api/system-atlas/sync`, {
      method: 'POST',
      headers: OPERATOR_HEADERS,
    });
    assert.equal(syncRes.status, 200);
    const syncData = await syncRes.json();
    assert.ok(syncData.syncedAt);
  } finally {
    server.close();
  }
});
