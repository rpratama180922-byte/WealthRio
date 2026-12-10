import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { dataIntelligenceRouter } from './routes/dataIntelligence.ts';

function startDataIntelTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/data-center', dataIntelligenceRouter);
  return new Promise<{ server: ReturnType<typeof app.listen>; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const ADMIN_HEADERS = {
  'Content-Type': 'application/json',
  'X-Workspace-User': 'test_data_officer',
  'X-Workspace-Name': 'Data Officer',
  'X-Data-Role': 'INSTITUTIONAL_ADMIN',
};

const VIEWER_HEADERS = {
  'Content-Type': 'application/json',
  'X-Workspace-User': 'test_data_viewer',
  'X-Workspace-Name': 'Data Viewer',
  'X-Data-Role': 'VIEWER',
};

const createdBackupPaths: string[] = [];

test.after(() => {
  for (const relPath of createdBackupPaths) {
    try {
      const full = path.resolve(process.cwd(), relPath);
      if (fs.existsSync(full)) {
        fs.unlinkSync(full);
      }
    } catch {
      // ignore cleanup failures
    }
  }
});

test('Protected Data Intelligence routes enforce 401 unauthenticated and 403 POLICY_DENIED for VIEWER role', async () => {
  const { server, baseUrl } = await startDataIntelTestServer();
  try {
    // 401 when unauthenticated
    const unauthBackups = await fetch(`${baseUrl}/api/v1/data-center/backups`);
    assert.equal(unauthBackups.status, 401);

    const unauthImport = await fetch(`${baseUrl}/api/v1/data-center/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bars: [] }),
    });
    assert.equal(unauthImport.status, 401);

    // 403 POLICY_DENIED when VIEWER tries restricted actions
    const viewerBackups = await fetch(`${baseUrl}/api/v1/data-center/backups`, { headers: VIEWER_HEADERS });
    assert.equal(viewerBackups.status, 403);
    const viewerBackupsBody = await viewerBackups.json();
    assert.equal(viewerBackupsBody.error, 'POLICY_DENIED');

    const viewerImport = await fetch(`${baseUrl}/api/v1/data-center/import`, {
      method: 'POST',
      headers: VIEWER_HEADERS,
      body: JSON.stringify({
        bars: [{ symbol: 'BBCA', priceDate: '2026-11-20', open: 10000, high: 10100, low: 9950, close: 10050, volume: 100000 }],
      }),
    });
    assert.equal(viewerImport.status, 403);
  } finally {
    server.close();
  }
});

test('Overview dashboard, Data Source Registry & Provider Routing work end-to-end', async () => {
  const { server, baseUrl } = await startDataIntelTestServer();
  try {
    const ovRes = await fetch(`${baseUrl}/api/v1/data-center/overview`);
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.ok(ov.kpis.totalDatasets >= 4);
    assert.ok(ov.sources.length >= 3);
    assert.ok(ov.rules.length >= 9);

    const createSrcRes = await fetch(`${baseUrl}/api/v1/data-center/sources`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        sourceCode: 'TEST_BLOOMBERG_LINK',
        providerName: 'Institutional Feed Adapter',
        category: 'DAILY_OHLCV',
        integrationType: 'REST_API',
        priorityOrder: 2,
      }),
    });
    assert.equal(createSrcRes.status, 201);
    const created = await createSrcRes.json();
    assert.equal(created.source.sourceCode, 'TEST_BLOOMBERG_LINK');

    const patchRes = await fetch(`${baseUrl}/api/v1/data-center/sources/TEST_BLOOMBERG_LINK`, {
      method: 'PATCH',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ priorityOrder: 4, connectionStatus: 'STANDBY' }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.source.priorityOrder, 4);
    assert.equal(patched.source.connectionStatus, 'STANDBY');
  } finally {
    server.close();
  }
});

test('Quarantine gate blocks invalid OHLCV bars from market_prices and allows governed resolution', async () => {
  const { server, baseUrl } = await startDataIntelTestServer();
  try {
    // Submit 1 completely corrupted bar (negative close + broken High < Low)
    const badDate = '2026-11-18';
    const importRes = await fetch(`${baseUrl}/api/v1/data-center/import`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        bars: [
          { symbol: 'BBCA', priceDate: badDate, open: 10000, high: 9500, low: 10200, close: -50, volume: 1000000 },
        ],
      }),
    });
    assert.equal(importRes.status, 422);
    const importBody = await importRes.json();
    assert.equal(importBody.writtenCount, 0);
    assert.ok(importBody.validation.summary.quarantined >= 1);

    // Verify corrupted bar did NOT enter canonical OHLCV endpoint
    const ohlcvRes = await fetch(`${baseUrl}/api/v1/data-center/ohlcv/BBCA?limit=500`);
    assert.equal(ohlcvRes.status, 200);
    const ohlcvBody = await ohlcvRes.json();
    const leaked = ohlcvBody.bars.find((b: { priceDate: string; rawClose: number }) => b.priceDate === badDate && b.rawClose < 0);
    assert.equal(leaked, undefined, 'Corrupted negative price bar must NEVER enter canonical OHLCV');

    // Verify quarantine finding exists and can be resolved by governance officer
    const qRes = await fetch(`${baseUrl}/api/v1/data-center/quality`);
    const qBody = await qRes.json();
    const openFinding = qBody.results.find(
      (r: { entityKey: string; recordDate: string; resolutionStatus: string }) =>
        r.entityKey === 'BBCA' && r.recordDate === badDate && r.resolutionStatus === 'OPEN'
    );
    assert.ok(openFinding, 'Expected OPEN finding in data_quality_results');

    const resolveRes = await fetch(`${baseUrl}/api/v1/data-center/quality/results/${openFinding.id}/resolve`, {
      method: 'PATCH',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ resolutionStatus: 'DISMISSED', reason: 'Verified corrupted test tick discarded' }),
    });
    assert.equal(resolveRes.status, 200);
    const resolveBody = await resolveRes.json();
    assert.equal(resolveBody.result.resolutionStatus, 'DISMISSED');
  } finally {
    server.close();
  }
});

test('Point-in-Time financial statement revision enforces anti-lookahead asOf filtering and logs revision history', async () => {
  const { server, baseUrl } = await startDataIntelTestServer();
  try {
    const revRes = await fetch(`${baseUrl}/api/v1/data-center/financial-statements/revision`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        symbol: 'BBCA',
        periodKey: 'FY 2026 TEST',
        effectiveDate: '2026-12-31',
        publicationDate: '2027-02-20',
        availableAt: '2027-02-20T09:00:00.000Z',
        revisionReason: 'PiT integration test publication',
        payload: {
          totalAssets: 1500000,
          totalLiabilities: 1200000,
          totalEquity: 300000,
        },
      }),
    });
    assert.equal(revRes.status, 201);

    // Query BEFORE publication date -> future version must be blocked
    const beforeRes = await fetch(
      `${baseUrl}/api/v1/data-center/point-in-time/query?datasetCode=DS_FINANCIAL_STATEMENTS&symbol=BBCA&asOf=2027-01-15T00:00:00.000Z`
    );
    assert.equal(beforeRes.status, 200);
    const beforeBody = await beforeRes.json();
    assert.equal(
      beforeBody.visibleRecords.some((r: { periodKey: string }) => r.periodKey === 'FY 2026 TEST'),
      false,
      'PiT query must not expose filings dated after asOf'
    );
    assert.ok(beforeBody.excludedFutureCount >= 1);

    // Query AFTER publication date -> filing becomes visible
    const afterRes = await fetch(
      `${baseUrl}/api/v1/data-center/point-in-time/query?datasetCode=DS_FINANCIAL_STATEMENTS&symbol=BBCA&asOf=2027-03-01T00:00:00.000Z`
    );
    assert.equal(afterRes.status, 200);
    const afterBody = await afterRes.json();
    assert.equal(
      afterBody.visibleRecords.some((r: { periodKey: string }) => r.periodKey === 'FY 2026 TEST'),
      true
    );

    const histRes = await fetch(`${baseUrl}/api/v1/data-center/revisions?symbol=BBCA`);
    assert.equal(histRes.status, 200);
    const histBody = await histRes.json();
    assert.ok(histBody.revisions.some((r: { periodKey: string }) => r.periodKey === 'FY 2026 TEST'));
  } finally {
    server.close();
  }
});

test('Corporate action computation, cross-source reconciliation, CSV export & DR backup/restore SHA-256 verification pass', async () => {
  const { server, baseUrl } = await startDataIntelTestServer();
  try {
    // Corporate action preview
    const caRes = await fetch(`${baseUrl}/api/v1/data-center/corporate-actions/adjust`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        symbol: 'BBCA',
        actionType: 'STOCK_SPLIT',
        effectiveDate: '2024-06-01',
        ratioNumerator: 5,
        ratioDenominator: 1,
        apply: false,
      }),
    });
    assert.equal(caRes.status, 200);
    const caBody = await caRes.json();
    assert.equal(caBody.step.singleEventFactor, 0.2);

    // Reconciliation run
    const reconRes = await fetch(`${baseUrl}/api/v1/data-center/reconciliation/run`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ symbol: 'BBCA', tolerancePct: 0.5 }),
    });
    assert.equal(reconRes.status, 201);
    const reconBody = await reconRes.json();
    assert.ok(reconBody.run.runCode.startsWith('RECON_'));

    // Sanitized CSV Export
    const expRes = await fetch(`${baseUrl}/api/v1/data-center/export?datasetCode=DS_DAILY_OHLCV&symbol=BBCA&format=csv`, {
      headers: ADMIN_HEADERS,
    });
    assert.equal(expRes.status, 200);
    assert.ok((expRes.headers.get('content-type') || '').includes('text/csv'));
    const csvText = await expRes.text();
    assert.ok(csvText.startsWith('symbol,priceDate,rawOpen,'));

    // Backup snapshot & Restore Integrity Verification
    const bkpRes = await fetch(`${baseUrl}/api/v1/data-center/backups`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ scope: 'GOVERNANCE_METADATA_ONLY', notes: 'Integration test snapshot' }),
    });
    assert.equal(bkpRes.status, 201);
    const bkpBody = await bkpRes.json();
    assert.ok(bkpBody.record.checksumSha256);
    if (bkpBody.record.filePath) {
      createdBackupPaths.push(bkpBody.record.filePath);
    }

    const restoreRes = await fetch(`${baseUrl}/api/v1/data-center/backups/${bkpBody.record.id}/restore-test`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
    });
    assert.equal(restoreRes.status, 201);
    const restoreBody = await restoreRes.json();
    assert.equal(restoreBody.testRecord.status, 'PASSED');
    assert.equal(restoreBody.testRecord.checksumMatched, true);
    assert.equal(restoreBody.testRecord.schemaMatched, true);
  } finally {
    server.close();
  }
});
