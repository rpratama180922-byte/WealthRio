export type AuditTestStatus =
  | 'PASS'
  | 'FAIL'
  | 'WARNING'
  | 'NOT_TESTED'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

export type AuditRunStatus = 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'STOPPED' | 'FAILED';

export type AuditSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type AuditRiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type AuditRemediationStatus = 'OPEN' | 'RESOLVED' | 'ACCEPTED_RISK';

export type AuditModuleKey =
  | 'repo_architecture'
  | 'code_quality'
  | 'functional'
  | 'api_database'
  | 'security'
  | 'performance'
  | 'accessibility'
  | 'compatibility'
  | 'reliability'
  | 'deployment';

export type AuditScoreDimensionKey =
  | 'functional'
  | 'security'
  | 'performance'
  | 'code_quality'
  | 'reliability'
  | 'accessibility'
  | 'compatibility'
  | 'deployment';

export interface AuditModuleDescriptor {
  key: AuditModuleKey;
  name: string;
  scoreDimension: AuditScoreDimensionKey;
  description: string;
}

export const AUDIT_MODULE_CATALOG: AuditModuleDescriptor[] = [
  {
    key: 'repo_architecture',
    name: 'Repository & Architecture Discovery',
    scoreDimension: 'code_quality',
    description: 'Deteksi multi-stack, pemetaan modul, dependency graph, circular & broken imports, serta orphan files.',
  },
  {
    key: 'code_quality',
    name: 'Code Quality & Static Analysis',
    scoreDimension: 'code_quality',
    description: 'TypeScript compiler check, Python AST complexity & syntax check, deteksi linter eksternal & code smells.',
  },
  {
    key: 'functional',
    name: 'Functional & Logic Testing',
    scoreDimension: 'functional',
    description: 'Eksekusi test suite unit/integrasi nyata, validasi bisnis, boundary tests & CRUD smoke verification.',
  },
  {
    key: 'api_database',
    name: 'API & Database Integration',
    scoreDimension: 'functional',
    description: 'Kontrak HTTP endpoint, konsistensi error envelope, konektivitas DB, integritas skema & isolasi data.',
  },
  {
    key: 'security',
    name: 'Security & OWASP Top 10',
    scoreDimension: 'security',
    description: 'Pemindaian rahasia teredaksi, injeksi/XSS/SSRF, dependency CVE (bun audit), header keamanan & auth probe.',
  },
  {
    key: 'performance',
    name: 'Performance & Load Benchmarking',
    scoreDimension: 'performance',
    description: 'Benchmark beban HTTP konkurensi (1/10/25/50 VU), P50/P95/P99 latency, ukuran bundle & Playwright Web Vitals.',
  },
  {
    key: 'accessibility',
    name: 'Accessibility (WCAG 2.2 AA)',
    scoreDimension: 'accessibility',
    description: 'Audit otomatis axe-core pada halaman terender, navigasi keyboard & label formulir.',
  },
  {
    key: 'compatibility',
    name: 'Browser & Device Compatibility',
    scoreDimension: 'compatibility',
    description: 'Pengujian viewport 320px–1920px pada Chromium headless, deteksi overflow/overlap, chart render & ketersediaan browser.',
  },
  {
    key: 'reliability',
    name: 'Reliability & Resilience',
    scoreDimension: 'reliability',
    description: 'Uji ketahanan error handling, 404/invalid JSON handling, health checks, retry & profil memori/CPU.',
  },
  {
    key: 'deployment',
    name: 'Deployment & Production Readiness',
    scoreDimension: 'deployment',
    description: 'Verifikasi build production, Dockerfile, kelengkapan .env.example, kebocoran localhost & konfigurasi CORS.',
  },
];

export const SCORE_DIMENSION_WEIGHTS: Record<AuditScoreDimensionKey, { label: string; weightPct: number }> = {
  functional: { label: 'Functional Integrity & API/DB', weightPct: 25 },
  security: { label: 'Security & OWASP Top 10', weightPct: 20 },
  performance: { label: 'Performance & Load', weightPct: 15 },
  code_quality: { label: 'Code Quality & Architecture', weightPct: 10 },
  reliability: { label: 'Reliability & Resilience', weightPct: 10 },
  accessibility: { label: 'Accessibility (WCAG)', weightPct: 8 },
  compatibility: { label: 'Browser & Device Compatibility', weightPct: 7 },
  deployment: { label: 'Deployment Readiness', weightPct: 5 },
};

export interface AuditTestCaseRecord {
  moduleKey: AuditModuleKey;
  testCode: string;
  scenario: string;
  testInput: string;
  expectedResult: string;
  actualResult: string;
  status: AuditTestStatus;
  errorDetails?: string | null;
  evidenceText?: string | null;
  durationMs: number;
  executedAt?: string;
}

export interface AuditFindingRecord {
  id?: string;
  moduleKey: AuditModuleKey;
  findingCode: string;
  severity: AuditSeverity;
  title: string;
  description: string;
  rootCause: string;
  affectedFile?: string | null;
  lineNumber?: number | null;
  cvssScore?: number | null;
  likelihood: number; // 1-5
  impact: number; // 1-5
  riskScore: number; // likelihood * impact
  remediationStatus?: AuditRemediationStatus;
  recommendationQuick: string;
  recommendationStandard: string;
  recommendationStructural: string;
  evidenceText?: string | null;
}

export interface IndonesianAuditIntelligence {
  descriptive: string;
  diagnostic: string;
  impact: string;
  prescriptive: string;
  strategicOptions: {
    quickFix: string;
    standardFix: string;
    structuralRefactor: string;
    longTermArchitecture: string;
  };
}

export interface AuditModuleOutput {
  moduleKey: AuditModuleKey;
  moduleName: string;
  scoreDimension: AuditScoreDimensionKey;
  status: AuditTestStatus;
  score: number | null; // null when NOT_TESTED or BLOCKED
  coveragePct: number; // 0..100
  testCases: AuditTestCaseRecord[];
  findings: AuditFindingRecord[];
  evidence: Record<string, unknown>;
  intelligence?: IndonesianAuditIntelligence;
  durationMs: number;
}

export interface AuditExecutionContext {
  runId: string;
  workspaceRoot: string;
  localBaseUrl: string;
  workspaceUserIdHeader: string;
  environment: string;
  onLog: (level: 'INFO' | 'WARN' | 'ERROR', moduleKey: string, message: string) => void;
  shouldAbort?: () => boolean;
}

export interface DetectedStackProfile {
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
}

export interface DependencyGraphData {
  nodes: Array<{
    id: string;
    label: string;
    layer: 'frontend' | 'backend' | 'database' | 'python' | 'config';
    inDegree: number;
    outDegree: number;
  }>;
  edges: Array<{ source: string; target: string }>;
  circularChains: string[][];
  brokenImports: Array<{ file: string; specifier: string }>;
  orphanCandidates: string[];
  duplicateBasenames: Array<{ basename: string; paths: string[] }>;
}

export interface DimensionBreakdownItem {
  dimension: AuditScoreDimensionKey;
  label: string;
  weightPct: number;
  score: number | null;
  status: AuditTestStatus;
  coveragePct: number;
  weightedContribution: number;
  moduleKeys: AuditModuleKey[];
}

export interface AuditRunScoringSummary {
  overallScore: number | null;
  coveragePct: number;
  confidencePct: number;
  productionReady: boolean;
  readinessLabel: 'PRODUCTION-READY' | 'CONDITIONAL' | 'NOT READY' | 'INCOMPLETE AUDIT';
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
  findingsBySeverity: Record<AuditSeverity, number>;
  dimensions: DimensionBreakdownItem[];
}

export interface AuditComprehensiveReport {
  generatedAt: string;
  targetName: string;
  environment: string;
  sections: Array<{
    sectionNumber: number;
    title: string;
    status: AuditTestStatus;
    summary: string;
    bullets: string[];
    metrics?: Record<string, string | number | boolean | null>;
  }>;
}

export interface AuditHistoryDiff {
  previousRunId: string;
  previousStartedAt: string;
  scoreDelta: number | null;
  coverageDelta: number;
  newFindings: Array<{ findingCode: string; title: string; severity: AuditSeverity }>;
  resolvedFindings: Array<{ findingCode: string; title: string; severity: AuditSeverity }>;
  regressionCount: number;
}
