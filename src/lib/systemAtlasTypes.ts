/**
 * WealthRio System Atlas — Canonical Metadata & Architecture Contracts
 * Strict Implementation Truthfulness (§2.3): IMPLEMENTED != VERIFIED.
 */

export type ImplementationStatus =
  | 'NOT_STARTED'
  | 'PLANNED'
  | 'IN_DEVELOPMENT'
  | 'IMPLEMENTED'
  | 'PARTIALLY_VERIFIED'
  | 'VERIFIED'
  | 'DEGRADED'
  | 'BLOCKED'
  | 'DEPRECATED';

export type ArchitectureLayerId =
  | 'L1_EXPERIENCE'
  | 'L2_FRONTEND'
  | 'L3_API_GATEWAY'
  | 'L4_BUSINESS_LOGIC'
  | 'L5_COMPUTATIONAL'
  | 'L6_AI_INTELLIGENCE'
  | 'L7_DATA_ACCESS'
  | 'L8_PERSISTENCE'
  | 'L9_EXTERNAL'
  | 'L10_INFRASTRUCTURE';

export type ArchitectureEdgeRelation =
  | 'CALLS'
  | 'DEPENDS_ON'
  | 'READS_FROM'
  | 'WRITES_TO'
  | 'PUBLISHES'
  | 'SUBSCRIBES_TO'
  | 'EXECUTES'
  | 'AUTHENTICATES_WITH'
  | 'EXPORTS_TO'
  | 'IMPORTS_FROM';

export type AtlasSectionId =
  | 'overview'
  | 'directory'
  | 'explorer'
  | 'architecture'
  | 'workflows'
  | 'dependencies'
  | 'apis'
  | 'database'
  | 'models'
  | 'data-flow'
  | 'security'
  | 'tracker'
  | 'verification'
  | 'infrastructure'
  | 'documentation';

export interface SystemSubmodule {
  submoduleId: string;
  parentModuleId: string;
  name: string;
  description: string;
  status: ImplementationStatus;
  functionalScope: string;
  userInputs: string[];
  processingLogic: string;
  outputs: string[];
  routes: string[];
  frontendFiles: string[];
  backendFiles: string[];
  engineFiles: string[];
  apiEndpoints: string[];
  databaseTables: string[];
  dependencies: string[];
  workflowIds: string[];
  modelIds: string[];
  testReferences: string[];
  knownIssues: string[];
  futureImprovements: string[];
}

export interface SystemModule {
  moduleId: string;
  name: string;
  domain: 'Core Product' | 'Phase 3 Institutional' | 'Platform & Quant Core';
  category: string;
  description: string;
  businessPurpose: string;
  owner: string;
  status: ImplementationStatus;
  layers: ArchitectureLayerId[];
  route?: string;
  routes: string[];
  submodules: SystemSubmodule[];
  frontendFiles: string[];
  backendFiles: string[];
  engineFiles: string[];
  aiServiceFiles: string[];
  apiEndpoints: string[];
  databaseTables: string[];
  dependencies: string[];
  workflowIds: string[];
  modelIds: string[];
  testReferences: string[];
  docReferences: string[];
  limitations: string[];
  securityNotes: string[];
  lastVerifiedAt?: string;
  verificationEvidence: string[];
}

export type WorkflowSwimlaneActor =
  | 'User'
  | 'Frontend'
  | 'API'
  | 'Backend'
  | 'Quant Engine'
  | 'AI Engine'
  | 'Database'
  | 'External Provider';

export interface WorkflowStepSpec {
  stepOrder: number;
  stepId: string;
  title: string;
  actor: WorkflowSwimlaneActor;
  trigger: string;
  userAction: string;
  inputData: string;
  responsibleModuleId: string;
  frontendComponent: string | null;
  apiEndpoint: string | null;
  backendService: string | null;
  engineRef: string | null;
  databaseRead: string[];
  databaseWrite: string[];
  output: string;
  validationRule: string;
  errorHandling: string;
  failurePath: string;
  nextStepId: string | null;
  testReferences: string[];
}

export interface WorkflowDefinition {
  workflowId: string;
  title: string;
  category: string;
  summary: string;
  status: ImplementationStatus;
  relatedModuleIds: string[];
  swimlaneActors: WorkflowSwimlaneActor[];
  flowchartMermaid: string;
  swimlaneMermaid: string;
  validationGuarantees: string[];
  failureModes: string[];
  steps: WorkflowStepSpec[];
}

export interface ArchitectureNodeSpec {
  nodeId: string;
  label: string;
  layer: ArchitectureLayerId;
  componentType: string;
  status: ImplementationStatus;
  description: string;
  sourceFiles: string[];
  moduleIds: string[];
  views: string[];
}

export interface ArchitectureEdgeSpec {
  edgeId: string;
  sourceNodeId: string;
  targetNodeId: string;
  relation: ArchitectureEdgeRelation;
  protocolOrMechanism: string;
  evidenceRef: string;
}

export interface DiscoveredApiEndpoint {
  apiId: string;
  method: string;
  path: string;
  mountPrefix: string;
  fullPath: string;
  sourceFile: string;
  moduleId: string;
  authMode: 'REQUIRE_AUTH' | 'OPTIONAL_AUTH' | 'PUBLIC' | 'UNKNOWN';
  hasZodValidation: boolean;
  rateLimited: boolean;
  dbTablesTouched: string[];
  status: ImplementationStatus;
  securityFlags: string[];
}

export interface DiscoveredDbTable {
  tableName: string;
  schemaSymbol: string;
  sourceFile: string;
  moduleOwnerId: string | null;
  primaryKey: string;
  columns: Array<{ name: string; type: string; nullable: boolean }>;
  foreignKeys: Array<{ column: string; referencesTable: string }>;
  indexesCount: number;
  inMockDb: boolean;
  hasTenantUserId: boolean;
  inMigrationSql: boolean;
  persistenceTier: 'POSTGRES_CANONICAL' | 'MOCK_FALLBACK_SUPPORTED' | 'EPHEMERAL_ONLY';
  retentionPolicy: string;
  integrityFlags: string[];
}

export interface DiscoveredIntegration {
  integrationId: string;
  name: string;
  purpose: string;
  authMechanism: string;
  envVariables: string[]; // key names ONLY, never values
  envConfigured: boolean;
  requestResponseContract: string;
  dependencies: string[];
  failureMode: string;
  retryPolicy: string;
  timeoutSpec: string;
  fallbackBehavior: string;
  healthCheckEndpoint: string | null;
  status: ImplementationStatus;
}

export interface DiscoveredDataFlow {
  flowId: string;
  name: string;
  source: string;
  ingestionMethod: string;
  rawDestination: string;
  transformation: string;
  validation: string;
  canonicalDestination: string;
  downstreamConsumers: string[];
  eventTrigger: string;
  updateFrequency: string;
  ownerModuleId: string;
  provenanceNote: string;
}

export interface DiscoveredEventSpec {
  eventName: string;
  publisherModule: string;
  subscribers: string[];
  triggerCondition: string;
  deliveryMechanism: 'IN_MEMORY_EVENT_BUS' | 'WEBSOCKET' | 'AUDIT_LOG_PERSISTED';
  idempotencyStrategy: string;
  retryPolicy: string;
  persistenceNote: string;
  testReference: string | null;
}

export interface DiscoveredBackgroundJob {
  jobId: string;
  name: string;
  trigger: string;
  executionEnvironment: string;
  persistenceType: 'POSTGRES_OR_MOCK_TABLE' | 'PROCESS_LOCAL_MEMORY';
  timeoutOrLimits: string;
  retryAndCancel: string;
  recoveryAfterRestart: string;
  sourceFile: string;
  warningFlag: string | null;
}

export interface DiscoveredTestFile {
  testFile: string;
  suiteType: 'UNIT_DOMAIN' | 'HTTP_INTEGRATION' | 'PYTHON_QUANT';
  caseCount: number;
  sampleCaseNames: string[];
  mappedModuleIds: string[];
}

export interface DiscoveredDocItem {
  docId: string;
  fileName: string;
  path: string;
  title: string;
  category: string;
  relatedModules: string[];
  lineCount: number;
  status: 'ACTIVE' | 'HISTORICAL_PHASE';
}

export interface SystemAlertItem {
  alertId: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category:
    | 'UNMAPPED_ROUTE'
    | 'UNMAPPED_API'
    | 'UNMAPPED_TABLE'
    | 'CIRCULAR_DEPENDENCY'
    | 'ORPHAN_FILE'
    | 'MISSING_TEST'
    | 'AUTH_LIMITATION'
    | 'PERSISTENCE_FALLBACK'
    | 'UNVERIFIED_INTEGRATION';
  title: string;
  description: string;
  targetSection: AtlasSectionId;
  componentRef: string;
}

export interface ChangeImpactResult {
  componentId: string;
  componentKind: 'MODULE' | 'TABLE' | 'WORKFLOW' | 'FILE';
  directlyAffectedModules: string[];
  indirectlyAffectedModules: string[];
  affectedWorkflows: string[];
  affectedApis: string[];
  affectedTables: string[];
  affectedEngines: string[];
  affectedTests: string[];
  regressionRisks: string[];
}

export interface AtlasModelEntry {
  modelId: string;
  name: string;
  category: string;
  purpose: string;
  formula: string;
  inputVariables: string[];
  inputUnits: string;
  outputUnits: string;
  assumptions: string[];
  limitations: string[];
  dataFrequency: string;
  computationalEngine: string;
  sourceFile: string;
  apiReference: string;
  testReference: string;
  version: string;
  lifecycleStatus: string;
  validationStatus: string;
  implementationStatus: ImplementationStatus;
  verificationStatus: ImplementationStatus;
}

export interface SystemAtlasSnapshot {
  generatedAt: string;
  scannerMode: 'READ_ONLY_FS_INTROSPECTION';
  reconciliationDurationMs: number;
  runtimeEnvironment: {
    nodeVersion: string;
    pythonAvailable: boolean;
    pythonVersion: string;
    dbMode: string;
    strictAuthEnabled: boolean;
    geminiConfigured: boolean;
    firebaseProjectId: string | null;
    envExampleKeys: string[];
  };
  metrics: {
    totalModules: number;
    totalSubmodules: number;
    verifiedSubmodules: number;
    partiallyVerifiedSubmodules: number;
    implementedOnlySubmodules: number;
    degradedSubmodules: number;
    plannedSubmodules: number;
    blockedOrDeprecatedSubmodules: number;
    statusDistribution: Record<ImplementationStatus, number>;
    totalUiRoutes: number;
    mappedUiRoutes: number;
    totalApiEndpoints: number;
    mappedApiEndpoints: number;
    totalDbTables: number;
    mappedDbTables: number;
    totalWorkflows: number;
    totalDependencies: number;
    totalModels: number;
    totalIntegrations: number;
    totalPythonModules: number;
    totalTestFiles: number;
    totalTestCases: number;
    totalDocs: number;
    scannedFilesCount: number;
  };
  modules: SystemModule[];
  workflows: WorkflowDefinition[];
  architectureLayers: Array<{
    layerId: ArchitectureLayerId;
    name: string;
    order: number;
    description: string;
  }>;
  architectureNodes: ArchitectureNodeSpec[];
  architectureEdges: ArchitectureEdgeSpec[];
  apis: DiscoveredApiEndpoint[];
  integrations: DiscoveredIntegration[];
  tables: DiscoveredDbTable[];
  models: AtlasModelEntry[];
  dataFlows: DiscoveredDataFlow[];
  events: DiscoveredEventSpec[];
  backgroundJobs: DiscoveredBackgroundJob[];
  securityInventory: {
    authProvider: string;
    tokenValidation: string;
    workspaceIsolation: string;
    strictAuthFlag: boolean;
    rateLimitPolicy: string;
    secretManagement: string;
    auditFindings: Array<{ severity: 'HIGH' | 'MEDIUM' | 'LOW'; title: string; detail: string; status: string }>;
    roleMatrix: Array<{
      role: string;
      repoBasis: string;
      permissions: Record<'VIEW' | 'CREATE' | 'UPDATE' | 'DELETE' | 'EXECUTE' | 'APPROVE' | 'EXPORT' | 'ADMINISTER', boolean>;
    }>;
  };
  tests: DiscoveredTestFile[];
  docs: DiscoveredDocItem[];
  alerts: SystemAlertItem[];
  discoveryDiagnostics: {
    uiRoutes: string[];
    unmappedUiRoutes: string[];
    orphanCandidates: string[];
    circularChains: string[][];
    brokenImports: Array<{ file: string; specifier: string }>;
    duplicateBasenames: Array<{ basename: string; paths: string[] }>;
    pythonFiles: string[];
    moduleDependencies: Array<{ fromModuleId: string; toModuleId: string; type: string; evidence: string }>;
  };
  annotations: Array<{
    id: string;
    entityId: string;
    action: string;
    note: string;
    actor: string;
    createdAt: string;
  }>;
}
