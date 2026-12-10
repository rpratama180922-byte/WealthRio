import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditFindings,
  auditModuleResults,
  auditRuns,
  auditTestCases,
} from '../../db/schema.ts';
import { runAccessibilityAudit, runCompatibilityAudit } from './accessibilityAndCompatEngine.ts';
import { runCodeQualityAudit } from './codeQualityAnalyzer.ts';
import { runApiDatabaseAudit, runFunctionalAudit } from './functionalAndApiEngine.ts';
import { runPerformanceAudit } from './performanceEngine.ts';
import { detectStackAndRepo, runRepoArchitectureAudit } from './repoIntelligence.ts';
import { runDeploymentAudit, runReliabilityAudit } from './reliabilityAndDeployEngine.ts';
import {
  buildComprehensiveReport,
  computeRunScoring,
  generateModuleIntelligence,
} from './scoringAndIntelligence.ts';
import { runSecurityAudit } from './securityAuditEngine.ts';
import {
  AUDIT_MODULE_CATALOG,
  SCORE_DIMENSION_WEIGHTS,
  type AuditExecutionContext,
  type AuditFindingRecord,
  type AuditHistoryDiff,
  type AuditModuleKey,
  type AuditModuleOutput,
  type AuditRemediationStatus,
  type AuditRunStatus,
  type AuditSeverity,
  type DetectedStackProfile,
} from './types.ts';
import { resolveSafeLocalTargetUrl } from './utils.ts';

interface ExecutionController {
  paused: boolean;
  stopped: boolean;
  resumeResolvers: Array<() => void>;
}

declare global {
  var _uwsaeControllers: Map<string, ExecutionController> | undefined;
}

function getControllers(): Map<string, ExecutionController> {
  if (!global._uwsaeControllers) {
    global._uwsaeControllers = new Map<string, ExecutionController>();
  }
  return global._uwsaeControllers;
}

const MODULE_RUNNERS: Record<AuditModuleKey, (ctx: AuditExecutionContext) => Promise<AuditModuleOutput>> = {
  repo_architecture: runRepoArchitectureAudit,
  code_quality: runCodeQualityAudit,
  functional: runFunctionalAudit,
  api_database: runApiDatabaseAudit,
  security: runSecurityAudit,
  performance: runPerformanceAudit,
  accessibility: runAccessibilityAudit,
  compatibility: runCompatibilityAudit,
  reliability: runReliabilityAudit,
  deployment: runDeploymentAudit,
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitIfPaused(runId: string): Promise<'CONTINUE' | 'STOPPED'> {
  const ctrl = getControllers().get(runId);
  if (!ctrl) return 'CONTINUE';
  if (ctrl.stopped) return 'STOPPED';
  while (ctrl.paused && !ctrl.stopped) {
    await new Promise<void>((resolve) => {
      ctrl.resumeResolvers.push(resolve);
      setTimeout(resolve, 400);
    });
  }
  return ctrl.stopped ? 'STOPPED' : 'CONTINUE';
}

export async function startAuditRun(params: {
  userId: string;
  environment?: string;
  selectedModules?: AuditModuleKey[];
  workspaceUserIdHeader: string;
  targetBaseUrl?: string;
  retestFromRunId?: string;
}): Promise<{ runId: string; status: AuditRunStatus; selectedModules: AuditModuleKey[] }> {
  const workspaceRoot = process.cwd();
  const localBaseUrl = resolveSafeLocalTargetUrl(params.targetBaseUrl);
  const environment = (params.environment || 'LOCAL_DEV').trim().slice(0, 40);
  const allKeys = AUDIT_MODULE_CATALOG.map((m) => m.key);
  const validModuleSet = new Set<string>(allKeys);
  const selectedModules: AuditModuleKey[] =
    params.selectedModules && params.selectedModules.length > 0
      ? params.selectedModules.filter((m): m is AuditModuleKey => validModuleSet.has(m))
      : allKeys;

  const [created] = await db
    .insert(auditRuns)
    .values({
      userId: params.userId,
      targetName: 'WealthTerminal / WealthRio',
      targetRoot: '.',
      environment,
      status: 'RUNNING',
      currentModule: selectedModules[0] ?? null,
      selectedModules,
      logsJson: [
        {
          ts: new Date().toISOString(),
          level: 'INFO',
          moduleKey: 'coordinator',
          message: `Memulai sesi audit UWSAE (${environment}) dengan ${selectedModules.length} modul.`,
        },
      ],
    })
    .returning();

  const runId = created.id;
  const ctrl: ExecutionController = { paused: false, stopped: false, resumeResolvers: [] };
  getControllers().set(runId, ctrl);

  // Execute asynchronously so UI can stream/poll live status & use Pause/Resume/Stop
  void executeAuditPipeline({
    runId,
    userId: params.userId,
    workspaceRoot,
    localBaseUrl,
    workspaceUserIdHeader: params.workspaceUserIdHeader,
    environment,
    selectedModules,
    retestFromRunId: params.retestFromRunId,
  });

  return { runId, status: 'RUNNING', selectedModules };
}

async function executeAuditPipeline(params: {
  runId: string;
  userId: string;
  workspaceRoot: string;
  localBaseUrl: string;
  workspaceUserIdHeader: string;
  environment: string;
  selectedModules: AuditModuleKey[];
  retestFromRunId?: string;
}): Promise<void> {
  const { runId, workspaceRoot, localBaseUrl, workspaceUserIdHeader, environment, selectedModules, retestFromRunId } =
    params;
  const logs: Array<{ ts: string; level: string; moduleKey: string; message: string }> = [
    {
      ts: new Date().toISOString(),
      level: 'INFO',
      moduleKey: 'coordinator',
      message: `Inisialisasi pipeline UWSAE (${selectedModules.length} modul) target ${localBaseUrl}.`,
    },
  ];

  const appendLog = (level: 'INFO' | 'WARN' | 'ERROR', moduleKey: string, message: string) => {
    logs.push({ ts: new Date().toISOString(), level, moduleKey, message });
    if (logs.length > 250) logs.shift();
  };

  try {
    const discovery = await detectStackAndRepo(workspaceRoot);
    const stack: DetectedStackProfile = discovery.stack;
    await db
      .update(auditRuns)
      .set({ stackJson: stack as unknown as Record<string, unknown>, logsJson: logs })
      .where(eq(auditRuns.id, runId));

    const completedModules: AuditModuleOutput[] = [];
    const allFindings: AuditFindingRecord[] = [];
    let aborted = false;

    for (const modKey of selectedModules) {
      const gate = await waitIfPaused(runId);
      if (gate === 'STOPPED') {
        aborted = true;
        appendLog('WARN', 'coordinator', 'Eksekusi audit dihentikan oleh pengguna.');
        break;
      }

      await db
        .update(auditRuns)
        .set({ currentModule: modKey, logsJson: logs })
        .where(eq(auditRuns.id, runId));

      const runner = MODULE_RUNNERS[modKey];
      const execCtx: AuditExecutionContext = {
        runId,
        workspaceRoot,
        localBaseUrl,
        workspaceUserIdHeader,
        environment,
        onLog: appendLog,
        shouldAbort: () => Boolean(getControllers().get(runId)?.stopped),
      };

      let out: AuditModuleOutput;
      try {
        out = await runner(execCtx);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog('ERROR', modKey, `Modul gagal dieksekusi: ${msg}`);
        const desc = AUDIT_MODULE_CATALOG.find((m) => m.key === modKey)!;
        out = {
          moduleKey: modKey,
          moduleName: desc.name,
          scoreDimension: desc.scoreDimension,
          status: 'BLOCKED',
          score: null,
          coveragePct: 0,
          testCases: [
            {
              moduleKey: modKey,
              testCode: `${modKey.toUpperCase()}-ERR`,
              scenario: `Eksekusi modul ${desc.name}`,
              testInput: workspaceRoot,
              expectedResult: 'Modul berjalan tanpa exception fatal',
              actualResult: `Error: ${msg}`,
              status: 'BLOCKED',
              errorDetails: msg,
              durationMs: 10,
            },
          ],
          findings: [],
          evidence: { executionError: msg },
          durationMs: 10,
        };
      }

      out.intelligence = generateModuleIntelligence(out);
      completedModules.push(out);
      allFindings.push(...out.findings);

      const passCnt = out.testCases.filter((t) => t.status === 'PASS').length;
      const failCnt = out.testCases.filter((t) => t.status === 'FAIL').length;
      const warnCnt = out.testCases.filter((t) => t.status === 'WARNING').length;
      const blkCnt = out.testCases.filter((t) => t.status === 'BLOCKED').length;
      const ntCnt = out.testCases.filter((t) => t.status === 'NOT_TESTED').length;
      const dimWeight = SCORE_DIMENSION_WEIGHTS[out.scoreDimension].weightPct;

      await db.insert(auditModuleResults).values({
        runId,
        moduleKey: out.moduleKey,
        moduleName: out.moduleName,
        scoreDimension: out.scoreDimension,
        status: out.status,
        score: out.score !== null ? String(out.score) : null,
        weightPct: String(dimWeight),
        coveragePct: String(out.coveragePct),
        findingsCount: out.findings.length,
        passedCount: passCnt,
        failedCount: failCnt,
        warningCount: warnCnt,
        blockedCount: blkCnt,
        notTestedCount: ntCnt,
        evidenceJson: out.evidence,
        intelligenceJson: out.intelligence as unknown as Record<string, unknown>,
        durationMs: out.durationMs,
      });

      if (out.testCases.length > 0) {
        await db.insert(auditTestCases).values(
          out.testCases.map((tc) => ({
            runId,
            moduleKey: tc.moduleKey,
            testCode: tc.testCode,
            scenario: tc.scenario,
            testInput: tc.testInput,
            expectedResult: tc.expectedResult,
            actualResult: tc.actualResult,
            status: tc.status,
            errorDetails: tc.errorDetails ?? null,
            evidenceText: tc.evidenceText ?? null,
            durationMs: tc.durationMs,
          }))
        );
      }

      if (out.findings.length > 0) {
        await db.insert(auditFindings).values(
          out.findings.map((f) => ({
            runId,
            moduleKey: f.moduleKey,
            findingCode: f.findingCode,
            severity: f.severity,
            title: f.title,
            description: f.description,
            rootCause: f.rootCause,
            affectedFile: f.affectedFile ?? null,
            lineNumber: f.lineNumber ?? null,
            cvssScore: f.cvssScore !== undefined && f.cvssScore !== null ? String(f.cvssScore) : null,
            likelihood: f.likelihood,
            impact: f.impact,
            riskScore: f.riskScore,
            remediationStatus: 'OPEN',
            recommendationQuick: f.recommendationQuick,
            recommendationStandard: f.recommendationStandard,
            recommendationStructural: f.recommendationStructural,
            evidenceText: f.evidenceText ?? null,
          }))
        );
      }

      const interimScoring = computeRunScoring(completedModules, selectedModules);
      await db
        .update(auditRuns)
        .set({
          overallScore: interimScoring.overallScore !== null ? String(interimScoring.overallScore) : null,
          coveragePct: String(interimScoring.coveragePct),
          confidencePct: String(interimScoring.confidencePct),
          productionReady: interimScoring.productionReady,
          criticalGateTriggered: interimScoring.criticalGateTriggered,
          scoreBreakdownJson: interimScoring as unknown as Record<string, unknown>,
          logsJson: logs,
        })
        .where(eq(auditRuns.id, runId));

      await sleep(20);
    }

    const finalScoring = computeRunScoring(completedModules, selectedModules);
    const retestNote = retestFromRunId
      ? `Uji ulang (Retest) dari Run ${retestFromRunId.slice(0, 8)} mengeksekusi ${selectedModules.length} modul terdampak.`
      : undefined;
    const report = buildComprehensiveReport({
      targetName: 'WealthTerminal / WealthRio',
      environment,
      stack,
      scoring: finalScoring,
      modules: completedModules,
      findings: allFindings,
      retestNote,
    });

    const finalStatus: AuditRunStatus = aborted ? 'STOPPED' : 'COMPLETED';
    appendLog('INFO', 'coordinator', `Audit selesai (${finalStatus}) — Skor ${finalScoring.overallScore ?? 'N/A'}/100, Coverage ${finalScoring.coveragePct}%.`);

    await db
      .update(auditRuns)
      .set({
        status: finalStatus,
        currentModule: null,
        overallScore: finalScoring.overallScore !== null ? String(finalScoring.overallScore) : null,
        coveragePct: String(finalScoring.coveragePct),
        confidencePct: String(finalScoring.confidencePct),
        productionReady: finalScoring.productionReady,
        criticalGateTriggered: finalScoring.criticalGateTriggered,
        scoreBreakdownJson: finalScoring as unknown as Record<string, unknown>,
        summaryJson: {
          readinessLabel: finalScoring.readinessLabel,
          criticalGateReason: finalScoring.criticalGateReason,
          counts: finalScoring.counts,
          findingsBySeverity: finalScoring.findingsBySeverity,
          retestFromRunId: retestFromRunId ?? null,
        },
        reportJson: report as unknown as Record<string, unknown>,
        logsJson: logs,
        finishedAt: new Date(),
      })
      .where(eq(auditRuns.id, runId));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog('ERROR', 'coordinator', `Pipeline error: ${msg}`);
    await db
      .update(auditRuns)
      .set({
        status: 'FAILED',
        currentModule: null,
        logsJson: logs,
        finishedAt: new Date(),
      })
      .where(eq(auditRuns.id, runId));
  } finally {
    getControllers().delete(runId);
  }
}

export async function controlAuditRun(
  runId: string,
  userId: string,
  action: 'PAUSE' | 'RESUME' | 'STOP' | 'RERUN_FAILED',
  workspaceUserIdHeader: string,
  targetBaseUrl?: string
): Promise<{ ok: boolean; status: string; newRunId?: string; message: string }> {
  const [run] = await db.select().from(auditRuns).where(eq(auditRuns.id, runId)).limit(1);
  if (!run || run.userId !== userId) {
    return { ok: false, status: 'NOT_FOUND', message: 'Sesi audit tidak ditemukan.' };
  }

  const ctrl = getControllers().get(runId);

  if (action === 'PAUSE') {
    if (!ctrl || run.status !== 'RUNNING') {
      return { ok: false, status: run.status, message: 'Hanya audit berstatus RUNNING yang dapat dijeda.' };
    }
    ctrl.paused = true;
    await db.update(auditRuns).set({ status: 'PAUSED' }).where(eq(auditRuns.id, runId));
    return { ok: true, status: 'PAUSED', message: 'Audit dijeda setelah modul aktif selesai.' };
  }

  if (action === 'RESUME') {
    if (!ctrl || run.status !== 'PAUSED') {
      return { ok: false, status: run.status, message: 'Sesi audit tidak dalam status PAUSED.' };
    }
    ctrl.paused = false;
    for (const r of ctrl.resumeResolvers.splice(0)) r();
    await db.update(auditRuns).set({ status: 'RUNNING' }).where(eq(auditRuns.id, runId));
    return { ok: true, status: 'RUNNING', message: 'Eksekusi audit dilanjutkan.' };
  }

  if (action === 'STOP') {
    if (ctrl) {
      ctrl.stopped = true;
      ctrl.paused = false;
      for (const r of ctrl.resumeResolvers.splice(0)) r();
    }
    await db
      .update(auditRuns)
      .set({ status: 'STOPPED', finishedAt: new Date(), currentModule: null })
      .where(eq(auditRuns.id, runId));
    return { ok: true, status: 'STOPPED', message: 'Audit dihentikan.' };
  }

  // RERUN_FAILED
  const mods = await db.select().from(auditModuleResults).where(eq(auditModuleResults.runId, runId));
  const failedOrWarn = mods
    .filter((m) => m.status === 'FAIL' || m.status === 'WARNING' || m.status === 'BLOCKED')
    .map((m) => m.moduleKey as AuditModuleKey);
  const modulesToRun: AuditModuleKey[] =
    failedOrWarn.length > 0 ? failedOrWarn : (run.selectedModules as AuditModuleKey[]);

  const restarted = await startAuditRun({
    userId,
    environment: run.environment,
    selectedModules: modulesToRun,
    workspaceUserIdHeader,
    targetBaseUrl,
    retestFromRunId: runId,
  });
  return {
    ok: true,
    status: 'RUNNING',
    newRunId: restarted.runId,
    message: `Menjalankan ulang ${modulesToRun.length} modul terdampak.`,
  };
}

export async function getAuditHistoryWithDiff(userId: string) {
  const runs = await db
    .select()
    .from(auditRuns)
    .where(eq(auditRuns.userId, userId))
    .orderBy(desc(auditRuns.startedAt))
    .limit(20);

  return runs.map((r) => ({
    id: r.id,
    targetName: r.targetName,
    environment: r.environment,
    status: r.status,
    currentModule: r.currentModule,
    selectedModules: r.selectedModules,
    overallScore: r.overallScore !== null ? Number(r.overallScore) : null,
    coveragePct: Number(r.coveragePct),
    confidencePct: Number(r.confidencePct),
    productionReady: r.productionReady,
    criticalGateTriggered: r.criticalGateTriggered,
    summary: r.summaryJson,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
  }));
}

export async function getAuditRunDetail(runId: string, userId: string) {
  const [run] = await db.select().from(auditRuns).where(eq(auditRuns.id, runId)).limit(1);
  if (!run || run.userId !== userId) return null;

  const [modules, findings, tests, prevRuns] = await Promise.all([
    db.select().from(auditModuleResults).where(eq(auditModuleResults.runId, runId)),
    db.select().from(auditFindings).where(eq(auditFindings.runId, runId)),
    db.select().from(auditTestCases).where(eq(auditTestCases.runId, runId)),
    db
      .select()
      .from(auditRuns)
      .where(eq(auditRuns.userId, userId))
      .orderBy(desc(auditRuns.startedAt))
      .limit(10),
  ]);

  // Compute diff vs previous completed run
  const prevRun = prevRuns.find((p) => p.id !== runId && (p.status === 'COMPLETED' || p.status === 'STOPPED'));
  let diff: AuditHistoryDiff | null = null;
  if (prevRun) {
    const prevFindings = await db.select().from(auditFindings).where(eq(auditFindings.runId, prevRun.id));
    const prevCodes = new Set(prevFindings.map((f) => f.findingCode));
    const currCodes = new Set(findings.map((f) => f.findingCode));

    const newFindings = findings
      .filter((f) => !prevCodes.has(f.findingCode))
      .map((f) => ({ findingCode: f.findingCode, title: f.title, severity: f.severity as AuditSeverity }));
    const resolvedFindings = prevFindings
      .filter((f) => !currCodes.has(f.findingCode))
      .map((f) => ({ findingCode: f.findingCode, title: f.title, severity: f.severity as AuditSeverity }));

    const currScore = run.overallScore !== null ? Number(run.overallScore) : null;
    const prevScore = prevRun.overallScore !== null ? Number(prevRun.overallScore) : null;
    diff = {
      previousRunId: prevRun.id,
      previousStartedAt: prevRun.startedAt instanceof Date ? prevRun.startedAt.toISOString() : String(prevRun.startedAt),
      scoreDelta: currScore !== null && prevScore !== null ? Math.round((currScore - prevScore) * 10) / 10 : null,
      coverageDelta: Math.round((Number(run.coveragePct) - Number(prevRun.coveragePct)) * 10) / 10,
      newFindings,
      resolvedFindings,
      regressionCount: newFindings.length,
    };
  }

  return {
    run: {
      id: run.id,
      targetName: run.targetName,
      environment: run.environment,
      status: run.status,
      currentModule: run.currentModule,
      selectedModules: run.selectedModules,
      overallScore: run.overallScore !== null ? Number(run.overallScore) : null,
      coveragePct: Number(run.coveragePct),
      confidencePct: Number(run.confidencePct),
      productionReady: run.productionReady,
      criticalGateTriggered: run.criticalGateTriggered,
      scoreBreakdown: run.scoreBreakdownJson,
      stack: run.stackJson,
      summary: run.summaryJson,
      report: run.reportJson,
      logs: run.logsJson,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
    },
    modules: modules.map((m) => ({
      ...m,
      score: m.score !== null ? Number(m.score) : null,
      weightPct: Number(m.weightPct),
      coveragePct: Number(m.coveragePct),
    })),
    findings: findings.map((f) => ({
      ...f,
      cvssScore: f.cvssScore !== null ? Number(f.cvssScore) : null,
    })),
    testCases: tests,
    diff,
  };
}

export async function updateFindingRemediation(
  findingId: string,
  userId: string,
  status: AuditRemediationStatus
) {
  const [finding] = await db.select().from(auditFindings).where(eq(auditFindings.id, findingId)).limit(1);
  if (!finding) return null;
  const [run] = await db.select().from(auditRuns).where(eq(auditRuns.id, finding.runId)).limit(1);
  if (!run || run.userId !== userId) return null;

  const [updated] = await db
    .update(auditFindings)
    .set({ remediationStatus: status })
    .where(eq(auditFindings.id, findingId))
    .returning();
  return updated;
}

export function renderAuditHtmlReport(detail: NonNullable<Awaited<ReturnType<typeof getAuditRunDetail>>>): string {
  const esc = (s: unknown) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const report = detail.run.report as { sections?: Array<{ sectionNumber: number; title: string; status: string; summary: string; bullets: string[] }> };
  const sectionsHtml = (report?.sections ?? [])
    .map(
      (sec) => `
      <section style="margin-bottom:20px;padding:16px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;">
        <h2 style="margin:0 0 8px 0;font-size:16px;color:#0f172a;">${sec.sectionNumber}. ${esc(sec.title)} <span style="font-size:12px;color:#475569;">[${esc(sec.status)}]</span></h2>
        <p style="margin:0 0 8px 0;font-size:13px;color:#334155;">${esc(sec.summary)}</p>
        <ul style="margin:0;padding-left:18px;font-size:12px;color:#475569;">
          ${(sec.bullets ?? []).map((b) => `<li style="margin-bottom:4px;">${esc(b)}</li>`).join('')}
        </ul>
      </section>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>UWSAE Audit Report — ${esc(detail.run.targetName)}</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;padding:28px;max-width:1040px;margin:0 auto;">
  <header style="margin-bottom:24px;border-bottom:2px solid #0f172a;padding-bottom:12px;">
    <h1 style="margin:0;font-size:22px;">UNIVERSAL WEB SYSTEM AUDIT ENGINE (UWSAE)</h1>
    <p style="margin:4px 0 0 0;font-size:13px;color:#475569;">Target: ${esc(detail.run.targetName)} · Environment: ${esc(detail.run.environment)} · Overall Score: ${esc(detail.run.overallScore ?? 'N/A')}/100 · Coverage: ${esc(detail.run.coveragePct)}%</p>
  </header>
  ${sectionsHtml}
</body>
</html>`;
}

export function renderAuditCsvReport(detail: NonNullable<Awaited<ReturnType<typeof getAuditRunDetail>>>): string {
  const csvCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [
    ['Type', 'Module', 'Code', 'Severity/Status', 'Title/Scenario', 'RootCause/Expected', 'File/Actual', 'RiskScore/DurationMs'].map(csvCell).join(','),
  ];
  for (const f of detail.findings) {
    lines.push(
      ['FINDING', f.moduleKey, f.findingCode, f.severity, f.title, f.rootCause, f.affectedFile ?? '', f.riskScore]
        .map(csvCell)
        .join(',')
    );
  }
  for (const t of detail.testCases) {
    lines.push(
      ['TEST_CASE', t.moduleKey, t.testCode, t.status, t.scenario, t.expectedResult, t.actualResult, t.durationMs]
        .map(csvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}
