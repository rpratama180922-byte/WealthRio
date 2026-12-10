import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRiskScore,
  redactSecrets,
  resolveConfinedPath,
  resolveSafeLocalTargetUrl,
  riskLevelFromScore,
} from './audit/utils.ts';
import { detectStackAndRepo, runRepoArchitectureAudit } from './audit/repoIntelligence.ts';
import { runAccessibilityAudit } from './audit/accessibilityAndCompatEngine.ts';
import { runDeploymentAudit } from './audit/reliabilityAndDeployEngine.ts';
import {
  buildComprehensiveReport,
  computeRunScoring,
  generateModuleIntelligence,
} from './audit/scoringAndIntelligence.ts';
import type { AuditExecutionContext, AuditModuleOutput } from './audit/types.ts';

function makeContext(): AuditExecutionContext {
  return {
    runId: 'test-self-audit-run',
    workspaceRoot: process.cwd(),
    localBaseUrl: 'http://127.0.0.1:3000',
    workspaceUserIdHeader: 'uwsae_test_iso',
    environment: 'LOCAL_DEV',
    onLog: () => {},
  };
}

describe('UWSAE Security Helpers & Risk Engine', () => {
  it('blocks path traversal outside workspace root', () => {
    assert.throws(() => resolveConfinedPath(process.cwd(), '../../etc/passwd'), /Path traversal blocked/);
    const safe = resolveConfinedPath(process.cwd(), 'package.json');
    assert.ok(safe.endsWith('package.json'));
  });

  it('blocks SSRF external/metadata URLs and falls back to safe loopback', () => {
    assert.equal(resolveSafeLocalTargetUrl('http://169.254.169.254/latest/meta-data/'), 'http://127.0.0.1:3000');
    assert.equal(resolveSafeLocalTargetUrl('https://evil.example.com/api'), 'http://127.0.0.1:3000');
    assert.equal(resolveSafeLocalTargetUrl('http://127.0.0.1:3000/api'), 'http://127.0.0.1:3000');
  });

  it('redacts sensitive tokens, API keys, and DB passwords cleanly', () => {
    const raw = 'const k="AIzaSyDummySecretValue1234567890123456"; postgres://admin:Sup3rSecretPass@db.host/app Bearer eyJhbGciOi.abc.def';
    const clean = redactSecrets(raw);
    assert.ok(!clean.includes('AIzaSyDummySecretValue'));
    assert.ok(!clean.includes('Sup3rSecretPass'));
    assert.ok(!clean.includes('eyJhbGciOi'));
    assert.ok(clean.includes('[REDACTED_GOOGLE_KEY]'));
    assert.ok(clean.includes('[REDACTED_PASSWORD]'));
    assert.ok(clean.includes('[REDACTED_TOKEN]'));
  });

  it('computes Risk Score = Likelihood x Impact with accurate category bands', () => {
    assert.equal(computeRiskScore(5, 5), 25);
    assert.equal(riskLevelFromScore(20), 'CRITICAL');
    assert.equal(riskLevelFromScore(16), 'HIGH');
    assert.equal(riskLevelFromScore(10), 'MEDIUM');
    assert.equal(riskLevelFromScore(4), 'LOW');
  });
});

describe('UWSAE Weighted Scoring, Critical Gate & Zero Fabricated Results', () => {
  it('excludes NOT_TESTED dimensions instead of turning them into 0 or 100', () => {
    const partialModules: AuditModuleOutput[] = [
      {
        moduleKey: 'functional',
        moduleName: 'Functional',
        scoreDimension: 'functional',
        status: 'PASS',
        score: 90,
        coveragePct: 100,
        testCases: [
          {
            moduleKey: 'functional',
            testCode: 'F1',
            scenario: 'Unit pass',
            testInput: 'x',
            expectedResult: 'ok',
            actualResult: 'ok',
            status: 'PASS',
            durationMs: 5,
          },
        ],
        findings: [],
        evidence: {},
        durationMs: 10,
      },
    ];

    const summary = computeRunScoring(partialModules);
    assert.equal(summary.overallScore, 90);
    assert.equal(summary.coveragePct, 12.5); // 1 of 2 functional modules (25% weight / 2)
    assert.equal(summary.readinessLabel, 'INCOMPLETE AUDIT');
    assert.equal(summary.productionReady, false);
    const secDim = summary.dimensions.find((d) => d.dimension === 'security');
    assert.equal(secDim?.score, null);
    assert.equal(secDim?.status, 'NOT_TESTED');
  });

  it('enforces Critical Risk Gate even when overall average score is high', () => {
    const highAvgWithCritical: AuditModuleOutput[] = [
      {
        moduleKey: 'functional',
        moduleName: 'Functional',
        scoreDimension: 'functional',
        status: 'PASS',
        score: 98,
        coveragePct: 100,
        testCases: [],
        findings: [],
        evidence: {},
        durationMs: 10,
      },
      {
        moduleKey: 'security',
        moduleName: 'Security',
        scoreDimension: 'security',
        status: 'FAIL',
        score: 65,
        coveragePct: 100,
        testCases: [],
        findings: [
          {
            moduleKey: 'security',
            findingCode: 'SEC-CRIT-TEST',
            severity: 'CRITICAL',
            title: 'Critical Secret Leak',
            description: 'Hardcoded key',
            rootCause: 'Literal key in source',
            likelihood: 5,
            impact: 5,
            riskScore: 25,
            recommendationQuick: 'Rotate key',
            recommendationStandard: 'Use env',
            recommendationStructural: 'Secret manager',
          },
        ],
        evidence: {},
        durationMs: 10,
      },
      {
        moduleKey: 'performance',
        moduleName: 'Performance',
        scoreDimension: 'performance',
        status: 'PASS',
        score: 95,
        coveragePct: 100,
        testCases: [],
        findings: [],
        evidence: {},
        durationMs: 10,
      },
      {
        moduleKey: 'deployment',
        moduleName: 'Deployment',
        scoreDimension: 'deployment',
        status: 'PASS',
        score: 100,
        coveragePct: 100,
        testCases: [],
        findings: [],
        evidence: {},
        durationMs: 10,
      },
    ];

    const summary = computeRunScoring(highAvgWithCritical);
    assert.ok((summary.overallScore ?? 0) > 85);
    assert.equal(summary.criticalGateTriggered, true);
    assert.equal(summary.productionReady, false);
    assert.equal(summary.readinessLabel, 'NOT READY');
  });
});

describe('UWSAE Repository Discovery & Self-Audit', () => {
  it('detects multi-stack WealthTerminal repo with 0 broken local imports', async () => {
    const disc = await detectStackAndRepo(process.cwd());
    assert.ok(disc.stack.scannedFilesCount > 50);
    assert.ok(disc.uiRoutes.length >= 20);
    assert.ok(disc.apiRoutes.length >= 20);
    assert.ok(disc.dbTables.includes('audit_runs'));
    assert.equal(disc.graph.brokenImports.length, 0);
  });

  it('executes repo_architecture and deployment self-audit and builds 18-section report', async () => {
    const ctx = makeContext();
    const disc = await detectStackAndRepo(ctx.workspaceRoot);
    const repoMod = await runRepoArchitectureAudit(ctx);
    const depMod = await runDeploymentAudit(ctx);
    repoMod.intelligence = generateModuleIntelligence(repoMod);
    depMod.intelligence = generateModuleIntelligence(depMod);

    assert.ok(repoMod.score !== null && repoMod.score >= 70);
    assert.ok(depMod.score !== null && depMod.score >= 70);
    assert.ok(repoMod.intelligence.descriptive.includes(String(repoMod.testCases.length)));

    const scoring = computeRunScoring([repoMod, depMod]);
    const report = buildComprehensiveReport({
      targetName: 'WealthTerminal Self-Audit',
      environment: 'LOCAL_DEV',
      stack: disc.stack,
      scoring,
      modules: [repoMod, depMod],
      findings: [...repoMod.findings, ...depMod.findings],
    });
    assert.equal(report.sections.length, 18);
    assert.equal(report.sections[0].title, 'Executive Summary');
    assert.equal(report.sections[17].title, 'Final Technical Assessment');
  });

  it('never claims no failures when testCases contain FAIL entries without findings', () => {
    const modWithFailOnly: AuditModuleOutput = {
      moduleKey: 'functional',
      moduleName: 'Functional & Logic Testing',
      scoreDimension: 'functional',
      status: 'FAIL',
      score: 72,
      coveragePct: 92,
      testCases: [
        {
          moduleKey: 'functional',
          testCode: 'FUNC-QUANT-LIVE',
          scenario: 'Live probe',
          testInput: 'GET /api/physics/stock/BBCA',
          expectedResult: 'HTTP 200',
          actualResult: 'HTTP 200 (missing field)',
          status: 'FAIL',
          errorDetails: 'Missing field X',
          durationMs: 25,
        },
      ],
      findings: [],
      evidence: {},
      durationMs: 25,
    };

    const intel = generateModuleIntelligence(modWithFailOnly);
    assert.ok(!intel.diagnostic.includes('Tidak ditemukan kegagalan'));
    assert.ok(!intel.prescriptive.includes('Pertahankan kondisi hijau'));
    assert.ok(intel.diagnostic.includes('FUNC-QUANT-LIVE'));
    assert.ok(intel.prescriptive.includes('FUNC-QUANT-LIVE'));
  });

  it('runs real static TSX accessibility & contrast probes cleanly without fabricating DOM axe results', async () => {
    const ctx = makeContext();
    const a11y = await runAccessibilityAudit(ctx);
    const semanticTc = a11y.testCases.find((t) => t.testCode === 'A11Y-STATIC-SEMANTIC');
    const contrastTc = a11y.testCases.find((t) => t.testCode === 'A11Y-STATIC-CONTRAST');
    const srTc = a11y.testCases.find((t) => t.testCode === 'A11Y-MANUAL-SR');
    assert.equal(semanticTc?.status, 'PASS');
    assert.equal(contrastTc?.status, 'PASS');
    assert.equal(srTc?.status, 'NOT_TESTED');
  });
});
