import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { researchWorkbenchRouter } from './routes/researchWorkbench.ts';
import { phase3Router } from './routes/phase3.ts';

function startWorkbenchTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/research-workbench', researchWorkbenchRouter);
  app.use('/api', phase3Router);
  return new Promise<{ server: ReturnType<typeof app.listen>; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const ALPHA_HEADERS = {
  'Content-Type': 'application/json',
  'X-Workspace-User': 'rw_user_alpha',
  'X-Workspace-Name': 'Alpha Equity Analyst',
};

const BETA_HEADERS = {
  'Content-Type': 'application/json',
  'X-Workspace-User': 'rw_user_beta',
  'X-Workspace-Name': 'Beta Portfolio Manager',
};

test('Institutional Research Workbench rejects unauthenticated requests with 401', async () => {
  const { server, baseUrl } = await startWorkbenchTestServer();
  try {
    const routes = [
      { method: 'GET', url: '/api/v1/research-workbench/overview' },
      { method: 'GET', url: '/api/v1/research-workbench/workspace/BBCA' },
      { method: 'POST', url: '/api/v1/research-workbench/workspace/BBCA/run-workflow' },
      { method: 'POST', url: '/api/v1/research-workbench/workspace/BBCA/handoff-decision-hub' },
    ];
    for (const r of routes) {
      const res = await fetch(`${baseUrl}${r.url}`, { method: r.method });
      assert.equal(res.status, 401, `${r.method} ${r.url} must return 401 without auth header`);
    }
  } finally {
    server.close();
  }
});

test('End-to-end 12-Step Research Workbench lifecycle, valuation, debate, versions, isolation, and Decision Hub handoff', async () => {
  const { server, baseUrl } = await startWorkbenchTestServer();
  try {
    // 1. Overview
    const ovRes = await fetch(`${baseUrl}/api/v1/research-workbench/overview`, { headers: ALPHA_HEADERS });
    assert.equal(ovRes.status, 200);
    const ovData = await ovRes.json();
    assert.ok(Array.isArray(ovData.coverageUniverse) && ovData.coverageUniverse.length > 0);

    // 2. Run 12-step coordinated pipeline on BBCA
    const wfRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/run-workflow`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({}),
    });
    assert.equal(wfRes.status, 201);
    const wfData = await wfRes.json();
    assert.equal(wfData.workflowSteps.length, 12);
    assert.ok(wfData.snapshotCode.startsWith('RSNAP_BBCA_'));
    assert.equal(wfData.workspacePayload.submodulesDirectory.length, 20);

    // 3. Update Business Model & Add Segment
    const bmRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/business-model`, {
      method: 'PUT',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        productsServices: ['Transaction Banking & CASA', 'Corporate Lending'],
        revenueModel: 'Low-cost CASA funded net interest margin plus digital payment fees.',
        costStructure: 'Low funding cost with disciplined credit provisioning.',
        customerSegments: ['Retail', 'Corporate'],
        distributionChannels: ['myBCA Mobile', 'Branch Network'],
        supplierDependencies: 'Depositor liquidity and BI-FAST rail.',
        competitivePositioning: 'Market leader in Indonesian transaction banking.',
        businessCycle: 'CYCLICAL_RATE_SENSITIVE',
        revenueConcentrationNote: 'Balanced across corporate and consumer lending.',
        narrativeSummary: 'BBCA maintains a wide transaction banking moat driving structural ROE above 20%.',
        evidenceCategory: 'VERIFIED_FACT',
      }),
    });
    assert.equal(bmRes.status, 200);

    const segRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/segments`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        segmentType: 'GEOGRAPHIC',
        segmentName: 'Jabodetabek & Jawa',
        fiscalYear: 2024,
        revenueSharePct: 78,
        yoyGrowthPct: 11.5,
        operatingMarginPct: 49,
        sourceRef: 'AR_2024',
        dataStatus: 'REPORTED',
      }),
    });
    assert.equal(segRes.status, 201);

    // 4. Configurable Fundamental Score & Reproducible Valuation Run
    const scRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/fundamental-score`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        weights: {
          profitability: 25,
          growth: 15,
          balanceSheet: 15,
          cashFlow: 15,
          earningsQuality: 10,
          capitalEfficiency: 10,
          competitiveStrength: 5,
          governance: 5,
        },
      }),
    });
    assert.equal(scRes.status, 200);
    const scData = await scRes.json();
    assert.equal(scData.scorecard.dimensions.length, 8);

    const valRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/valuation/run`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        revenueGrowth5yPct: 10.5,
        ebitMarginPct: 47,
        terminalGrowthPct: 4.0,
        riskFreeRatePct: 6.85,
        beta: 0.95,
      }),
    });
    assert.equal(valRes.status, 201);
    const valData = await valRes.json();
    assert.ok(valData.run.runCode.startsWith('VAL_BBCA_'));
    assert.ok(Array.isArray(valData.valuation.footballField));

    // 5. Evidence CRUD + Thesis + Bull/Bear Debate + Catalysts/Risks
    const evRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/evidence`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        claim: 'Rasio CASA bertahan di atas 80% per laporan tahunan.',
        source: 'IDX Annual Report 2024',
        publicationDate: '2025-02-15',
        dataPeriod: 'FY2024',
        referencePage: 'Hal. 42',
        evidenceCategory: 'VERIFIED_FACT',
        confidence: 'HIGH',
        verificationStatus: 'PENDING',
      }),
    });
    assert.equal(evRes.status, 201);
    const evJson = await evRes.json();

    const patchEvRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/evidence/${evJson.evidence.id}`, {
      method: 'PATCH',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
    });
    assert.equal(patchEvRes.status, 200);

    // Isolation check: Beta cannot patch Alpha's evidence
    const crossEvRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/evidence/${evJson.evidence.id}`, {
      method: 'PATCH',
      headers: BETA_HEADERS,
      body: JSON.stringify({ verificationStatus: 'DISPUTED' }),
    });
    assert.equal(crossEvRes.status, 404);

    const thRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/thesis`, {
      method: 'PUT',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        title: 'Compounder Kualitas Tinggi Berbasis CASA',
        conviction: 'HIGH',
        rating: 'BUY',
        horizon: '3-5 Tahun',
        targetPrice: 11200,
        entryRationale: 'Keunggulan dana murah dan rasio kredit bermasalah rendah menjaga pertumbuhan laba stabil.',
        exitRationale: 'CASA turun di bawah 75% atau CoC melonjak di atas 1.2%.',
        riskFactors: 'Pembalikan likuiditas antarbank dan perlambatan kredit konsumsi.',
        status: 'ACTIVE',
      }),
    });
    assert.equal(thRes.status, 200);

    const debRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/debate/run`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({ analystBullNote: 'CASA dominan', analystBearNote: 'Valuasi PBV premium' }),
    });
    assert.equal(debRes.status, 201);
    const debData = await debRes.json();
    assert.ok(debData.debate.adjudicatorVerdict.verdictLabel);

    const crRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/catalysts-risks`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        kind: 'CATALYST',
        title: 'Ekspansi Kredit Korporasi & Infrastruktur Q3',
        expectedWindow: 'Q3 2026',
        expectedImpactSummary: 'Pertumbuhan NII di atas panduan manajemen.',
      }),
    });
    assert.equal(crRes.status, 201);

    // 6. Immutable Version Control + Approval + Analyst Report
    const verRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/versions`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({ approveImmediately: false }),
    });
    assert.equal(verRes.status, 201);
    const verJson = await verRes.json();

    const appVerRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/versions/${verJson.version.id}/approve`, {
      method: 'PATCH',
      headers: ALPHA_HEADERS,
    });
    assert.equal(appVerRes.status, 200);
    const appVerJson = await appVerRes.json();
    assert.equal(appVerJson.version.approvalStatus, 'APPROVED');

    const repRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/report`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({ format: 'JSON' }),
    });
    assert.equal(repRes.status, 201);
    const repJson = await repRes.json();
    assert.ok(repJson.exports.markdown.includes('BBCA'));
    assert.ok(repJson.exports.csv.includes('FootballField'));

    // 7. Step 12 Decision Hub Handoff & verify presence in Phase 3 /api/decision-attribution
    const hoRes = await fetch(`${baseUrl}/api/v1/research-workbench/workspace/BBCA/handoff-decision-hub`, {
      method: 'POST',
      headers: ALPHA_HEADERS,
      body: JSON.stringify({
        decisionType: 'BUY',
        alternativeChosen: 'PROCEED',
        horizon: '6M',
        versionId: verJson.version.id,
        notes: 'Siap dieksekusi bertahap oleh komite investasi.',
      }),
    });
    assert.equal(hoRes.status, 201);
    const hoData = await hoRes.json();
    assert.equal(hoData.decision.symbol, 'BBCA');
    assert.ok(hoData.snapshotHash);

    const p3ListRes = await fetch(`${baseUrl}/api/decision-attribution`, { headers: ALPHA_HEADERS });
    assert.equal(p3ListRes.status, 200);
    const p3List = await p3ListRes.json();
    assert.ok(p3List.decisions.some((d: { id: string }) => d.id === hoData.decision.id));
  } finally {
    server.close();
  }
});
