export type AuditTestStatus =
  | 'PASS'
  | 'FAIL'
  | 'WARNING'
  | 'NOT_TESTED'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

export interface AuditModuleCatalogItem {
  key: string;
  name: string;
  scoreDimension: string;
  description: string;
}

export interface AuditDiscoveryResponse {
  modules: AuditModuleCatalogItem[];
  stack: {
    projectName: string;
    scannedFilesCount: number;
    languages: Array<{ name: string; fileCount: number; linesCount: number }>;
    frameworks: string[];
    runtimeVersions: Record<string, string>;
    databases: string[];
    apiRoutesCount: number;
    uiRoutesCount: number;
    pythonModulesCount: number;
    externalTools: Record<string, { installed: boolean; detail: string }>;
    entryPoints: string[];
  };
  graph: {
    nodes: Array<{ id: string; label: string; layer: string; inDegree: number; outDegree: number }>;
    edges: Array<{ source: string; target: string }>;
    circularChains: string[][];
    brokenImports: Array<{ file: string; specifier: string }>;
    orphanCandidates: string[];
    duplicateBasenames: Array<{ basename: string; paths: string[] }>;
  };
  uiRoutes: string[];
  dbTables: string[];
  pythonFiles: string[];
  envExampleKeys: string[];
}

export interface AuditRunListItem {
  id: string;
  targetName: string;
  environment: string;
  status: 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'STOPPED' | 'FAILED';
  currentModule: string | null;
  selectedModules: string[];
  overallScore: number | null;
  coveragePct: number;
  confidencePct: number;
  productionReady: boolean;
  criticalGateTriggered: boolean;
  summary: Record<string, unknown>;
  startedAt: string;
  finishedAt: string | null;
}

export interface AuditModuleResultRow {
  id: string;
  runId: string;
  moduleKey: string;
  moduleName: string;
  scoreDimension: string;
  status: AuditTestStatus;
  score: number | null;
  weightPct: number;
  coveragePct: number;
  findingsCount: number;
  passedCount: number;
  failedCount: number;
  warningCount: number;
  blockedCount: number;
  notTestedCount: number;
  evidenceJson: Record<string, unknown>;
  intelligenceJson: {
    descriptive?: string;
    diagnostic?: string;
    impact?: string;
    prescriptive?: string;
    strategicOptions?: {
      quickFix?: string;
      standardFix?: string;
      structuralRefactor?: string;
      longTermArchitecture?: string;
    };
  };
  durationMs: number;
  executedAt: string;
}

export interface AuditFindingRow {
  id: string;
  runId: string;
  moduleKey: string;
  findingCode: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  title: string;
  description: string;
  rootCause: string;
  affectedFile: string | null;
  lineNumber: number | null;
  cvssScore: number | null;
  likelihood: number;
  impact: number;
  riskScore: number;
  remediationStatus: 'OPEN' | 'RESOLVED' | 'ACCEPTED_RISK';
  recommendationQuick: string;
  recommendationStandard: string;
  recommendationStructural: string;
  evidenceText: string | null;
  createdAt: string;
}

export interface AuditTestCaseRow {
  id: string;
  runId: string;
  moduleKey: string;
  testCode: string;
  scenario: string;
  testInput: string;
  expectedResult: string;
  actualResult: string;
  status: AuditTestStatus;
  errorDetails: string | null;
  evidenceText: string | null;
  durationMs: number;
  executedAt: string;
}

export interface AuditRunDetailResponse {
  run: AuditRunListItem & {
    scoreBreakdown: {
      overallScore: number | null;
      coveragePct: number;
      confidencePct: number;
      productionReady: boolean;
      readinessLabel: string;
      criticalGateTriggered: boolean;
      criticalGateReason: string | null;
      counts: {
        pass: number;
        fail: number;
        warning: number;
        blocked: number;
        notTested: number;
        notApplicable: number;
      };
      findingsBySeverity: Record<string, number>;
      dimensions: Array<{
        dimension: string;
        label: string;
        weightPct: number;
        score: number | null;
        status: AuditTestStatus;
        coveragePct: number;
        weightedContribution: number;
        moduleKeys: string[];
      }>;
    };
    stack: AuditDiscoveryResponse['stack'];
    report: {
      generatedAt?: string;
      targetName?: string;
      environment?: string;
      sections?: Array<{
        sectionNumber: number;
        title: string;
        status: AuditTestStatus;
        summary: string;
        bullets: string[];
      }>;
    };
    logs: Array<{ ts: string; level: string; moduleKey: string; message: string }>;
  };
  modules: AuditModuleResultRow[];
  findings: AuditFindingRow[];
  testCases: AuditTestCaseRow[];
  diff: {
    previousRunId: string;
    previousStartedAt: string;
    scoreDelta: number | null;
    coverageDelta: number;
    newFindings: Array<{ findingCode: string; title: string; severity: string }>;
    resolvedFindings: Array<{ findingCode: string; title: string; severity: string }>;
    regressionCount: number;
  } | null;
}

export function statusTone(status: string): 'positive' | 'negative' | 'warning' | 'info' | 'neutral' {
  if (status === 'PASS' || status === 'COMPLETED' || status === 'RESOLVED' || status === 'PRODUCTION-READY') return 'positive';
  if (status === 'FAIL' || status === 'CRITICAL' || status === 'FAILED' || status === 'NOT READY') return 'negative';
  if (status === 'WARNING' || status === 'HIGH' || status === 'MEDIUM' || status === 'CONDITIONAL' || status === 'PAUSED') return 'warning';
  if (status === 'RUNNING' || status === 'INFO') return 'info';
  return 'neutral';
}
