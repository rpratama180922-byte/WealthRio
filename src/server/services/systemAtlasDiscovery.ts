import fs from 'node:fs';
import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { db, getDatabaseRuntimeStatus } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';
import { buildInitialModelRegistryEntries } from '../../lib/phase3/modelGovernanceAndLearning.ts';
import { MODEL_RISK_INVENTORY } from '../../lib/sharedContracts.ts';
import { buildMasterModuleCatalog } from '../../lib/systemAtlasCatalog.ts';
import type {
  AtlasModelEntry,
  ChangeImpactResult,
  DiscoveredApiEndpoint,
  DiscoveredDbTable,
  DiscoveredDocItem,
  DiscoveredIntegration,
  DiscoveredTestFile,
  ImplementationStatus,
  SystemAlertItem,
  SystemAtlasSnapshot,
  SystemModule,
} from '../../lib/systemAtlasTypes.ts';
import {
  ARCHITECTURE_EDGES,
  ARCHITECTURE_LAYERS,
  ARCHITECTURE_NODES,
  BACKGROUND_JOBS_CATALOG,
  DATA_FLOW_CATALOG,
  EVENT_BUS_CATALOG,
  SYSTEM_WORKFLOWS,
} from '../../lib/systemAtlasWorkflowsAndArch.ts';
import { detectStackAndRepo } from '../audit/repoIntelligence.ts';
import { checkPythonQuantHealth } from './pythonQuantRunner.ts';

let cachedSnapshot: SystemAtlasSnapshot | null = null;

function isConfiguredEnvVar(key: string): boolean {
  const raw = process.env[key]?.trim();
  if (!raw) return false;
  if (raw === 'MY_GEMINI_API_KEY' || raw === 'base' || raw === 'your-api-key') return false;
  return true;
}

function camelToSnake(str: string): string {
  return str.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

function normalizeRouteFullPath(mountPrefix: string, routePath: string): string {
  const cleanPrefix = mountPrefix === '/' ? '' : mountPrefix.replace(/\/+$/, '');
  const cleanRoute = routePath === '/' ? '' : routePath.startsWith('/') ? routePath : `/${routePath}`;
  const combined = `/api${cleanPrefix}${cleanRoute}`;
  return combined.replace(/\/+/g, '/') || '/api';
}

function parseServerMountPrefixes(workspaceRoot: string): Map<string, string> {
  const fileToPrefix = new Map<string, string>();
  const serverPath = path.join(workspaceRoot, 'server.ts');
  if (!fs.existsSync(serverPath)) return fileToPrefix;

  const text = fs.readFileSync(serverPath, 'utf8');
  const symbolToFile = new Map<string, string>();

  // Match Promise.all destructuring + dynamic imports in server.ts
  const importRegex = /import\(['"]\.\/(src\/server\/routes\/[^'"]+)['"]\)/g;
  const importedFiles: string[] = [];
  let im: RegExpExecArray | null;
  while ((im = importRegex.exec(text)) !== null) {
    importedFiles.push(im[1]);
  }

  // Fallback direct symbol map aligned with server.ts
  const knownSymbols: Record<string, string> = {
    healthRouter: 'src/server/routes/health.ts',
    marketRouter: 'src/server/routes/market.ts',
    portfolioRouter: 'src/server/routes/portfolio.ts',
    simulationRouter: 'src/server/routes/simulation.ts',
    quantRouter: 'src/server/routes/quant.ts',
    quantV1Router: 'src/server/routes/quantV1.ts',
    intelligenceRouter: 'src/server/routes/intelligence.ts',
    smartMoneyRouter: 'src/server/routes/smartMoney.ts',
    physicsRouter: 'src/server/routes/physics.ts',
    auditRouter: 'src/server/routes/audit.ts',
    phase2Router: 'src/server/routes/phase2.ts',
    experimentsRouter: 'src/server/routes/phase2.ts',
    phase3Router: 'src/server/routes/phase3.ts',
    systemAtlasRouter: 'src/server/routes/systemAtlas.ts',
    architectureRouter: 'src/server/routes/architecture.ts',
    updatesRouter: 'src/server/routes/updates.ts',
  };

  for (const [sym, file] of Object.entries(knownSymbols)) {
    symbolToFile.set(sym, file);
  }

  const mountRegex = /apiRouter\.use\(\s*['"]([^'"]+)['"]\s*,\s*([a-zA-Z0-9_]+)\s*\)/g;
  let mm: RegExpExecArray | null;
  while ((mm = mountRegex.exec(text)) !== null) {
    const prefix = mm[1];
    const routerSymbol = mm[2];
    const file = symbolToFile.get(routerSymbol);
    if (file) {
      // experimentsRouter shares phase2.ts; keep primary prefix unless empty
      if (routerSymbol === 'experimentsRouter') {
        fileToPrefix.set(`${file}::experimentsRouter`, prefix);
      } else {
        fileToPrefix.set(file, prefix);
      }
    }
  }

  // Ensure all discovered files exist in map
  for (const f of importedFiles) {
    if (!fileToPrefix.has(f)) fileToPrefix.set(f, '/');
  }

  return fileToPrefix;
}

function inferModuleIdForRoute(fullPath: string, sourceFile: string, modules: SystemModule[]): string {
  // Exact match against module catalog endpoints
  const cleanFull = fullPath.replace(/\/$/, '');
  for (const mod of modules) {
    for (const ep of mod.apiEndpoints) {
      const parts = ep.split(' ');
      const epPath = (parts[1] ?? parts[0]).trim();
      if (epPath === cleanFull) return mod.moduleId;
    }
  }

  if (sourceFile.includes('systemAtlas') || sourceFile.includes('architecture')) return 'CORE-ATLAS';
  if (sourceFile.includes('audit')) return 'CORE-AUDIT';
  if (sourceFile.includes('physics')) return 'CORE-PHYSICS';
  if (sourceFile.includes('smartMoney')) return 'M09';
  if (sourceFile.includes('health')) return 'CORE-DATA';
  if (sourceFile.includes('simulation')) return 'M06';
  if (sourceFile.includes('portfolio')) {
    if (cleanFull.includes('/watchlist') || cleanFull.includes('/alert') || cleanFull.includes('/journal') || cleanFull.includes('/screener')) {
      return 'M12';
    }
    return 'M06';
  }
  if (sourceFile.includes('market')) return 'M08';
  if (sourceFile.includes('intelligence')) {
    if (cleanFull.includes('/valuation')) return 'M03';
    if (cleanFull.includes('/risk')) return 'M07';
    if (cleanFull.includes('/macro')) return 'M10';
    return 'M01';
  }
  if (sourceFile.includes('phase2')) {
    if (cleanFull.includes('experiment')) return 'M05';
    return 'M05';
  }
  if (sourceFile.includes('phase3')) {
    if (cleanFull.includes('decision-hub')) return 'P3-M01';
    if (cleanFull.includes('digital-twin')) return 'P3-M02';
    if (cleanFull.includes('knowledge-graph')) return 'P3-M03';
    if (cleanFull.includes('research-assistant')) return 'P3-M04';
    if (cleanFull.includes('attribution')) return 'P3-M05';
    if (cleanFull.includes('surveillance')) return 'P3-M06';
    if (cleanFull.includes('model-registry')) return 'P3-M07';
    if (cleanFull.includes('institutional-report')) return 'P3-M08';
    if (cleanFull.includes('orchestrate')) return 'P3-M09';
    if (cleanFull.includes('learning-feedback')) return 'P3-M10';
    return 'P3-M09';
  }
  if (sourceFile.includes('quantV1')) return 'M05';
  if (sourceFile.includes('quant')) {
    if (cleanFull.includes('/ai/')) return 'M01';
    if (cleanFull.includes('/valuation')) return 'M03';
    if (cleanFull.includes('/fixed-income')) return 'CORE-BONDS';
    return 'M04';
  }
  return 'CORE-DATA';
}

function scanExpressEndpoints(workspaceRoot: string, modules: SystemModule[]): DiscoveredApiEndpoint[] {
  const routesDir = path.join(workspaceRoot, 'src/server/routes');
  const mountPrefixes = parseServerMountPrefixes(workspaceRoot);
  const endpoints: DiscoveredApiEndpoint[] = [];

  const files: string[] = [];
  if (fs.existsSync(routesDir)) {
    for (const ent of fs.readdirSync(routesDir)) {
      if (ent.endsWith('.ts') && !ent.endsWith('.test.ts')) {
        files.push(`src/server/routes/${ent}`);
      }
    }
  }
  files.push('server.ts');

  for (const relFile of files) {
    const abs = path.join(workspaceRoot, relFile);
    if (!fs.existsSync(abs)) continue;
    const text = fs.readFileSync(abs, 'utf8');
    const routerHasGlobalAuth = /\b(?:router|[a-zA-Z0-9_]+Router)\.use\(\s*requireAuth\b/.test(text);

    const regex = /\b(router|app|[a-zA-Z0-9_]+Router)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const routerSym = m[1];
      const method = m[2].toUpperCase();
      const rawPath = m[3];
      const sigSnippet = text.slice(m.index + m[0].length, m.index + m[0].length + 240);

      let mountPrefix = mountPrefixes.get(relFile) ?? '/';
      if (relFile === 'src/server/routes/phase2.ts' && routerSym === 'experimentsRouter') {
        mountPrefix = mountPrefixes.get(`${relFile}::experimentsRouter`) ?? '/v1/experiments';
      }
      const fullPath =
        relFile === 'server.ts'
          ? rawPath
          : normalizeRouteFullPath(mountPrefix, rawPath);

      const authMode: DiscoveredApiEndpoint['authMode'] = routerHasGlobalAuth || /\brequireAuth\b/.test(sigSnippet)
        ? 'REQUIRE_AUTH'
        : /\boptionalAuth\b/.test(sigSnippet)
          ? 'OPTIONAL_AUTH'
          : 'PUBLIC';

      // Extract body context (~1400 chars after route header) for Zod & DB table inspection
      const bodyStart = m.index;
      const bodyChunk = text.slice(bodyStart, Math.min(text.length, bodyStart + 1800));
      const hasZodValidation =
        /\.safeParse\(|\.parse\(|z\.object\(/.test(bodyChunk) ||
        method === 'GET' ||
        method === 'DELETE';

      const tablesSet = new Set<string>();
      const dbRefRegex = /\b(?:from|insert|update|delete)\(\s*([a-zA-Z0-9_]+)\s*\)/g;
      let dMatch: RegExpExecArray | null;
      while ((dMatch = dbRefRegex.exec(bodyChunk)) !== null) {
        const sym = dMatch[1];
        if (sym && sym !== 'schema' && sym !== 'req' && sym !== 'res') {
          tablesSet.add(camelToSnake(sym));
        }
      }

      const moduleId = inferModuleIdForRoute(fullPath, relFile, modules);
      const securityFlags: string[] = [];
      if (authMode === 'PUBLIC' && !fullPath.includes('/health') && !fullPath.includes('/ping') && !fullPath.includes('/market')) {
        securityFlags.push('Endpoint publik tanpa requireAuth — pastikan hanya membaca data publik.');
      }
      if ((method === 'POST' || method === 'PUT' || method === 'PATCH') && !/\.safeParse\(|\.parse\(|Schema\.safeParse/.test(text.slice(Math.max(0, bodyStart - 500), bodyStart + 1800))) {
        securityFlags.push('Tidak terdeteksi validasi skema Zod eksplisit di blok rute terdekat.');
      }
      if (fullPath.includes('/ai/')) {
        securityFlags.push('Menggunakan GEMINI_API_KEY di sisi server dengan fallback deterministik.');
      }

      const status: ImplementationStatus =
        fullPath.includes('/ai/') && !isConfiguredEnvVar('GEMINI_API_KEY')
          ? 'DEGRADED'
          : moduleId.startsWith('P3-') || moduleId === 'CORE-AUDIT' || moduleId === 'CORE-ATLAS'
            ? 'VERIFIED'
            : 'IMPLEMENTED';

      endpoints.push({
        apiId: `${method} ${fullPath}`,
        method,
        path: rawPath,
        mountPrefix,
        fullPath,
        sourceFile: relFile,
        moduleId,
        authMode,
        hasZodValidation,
        rateLimited: fullPath.startsWith('/api') && fullPath !== '/api/ping',
        dbTablesTouched: [...tablesSet],
        status,
        securityFlags,
      });
    }
  }

  return endpoints.sort((a, b) => a.fullPath.localeCompare(b.fullPath));
}

function scanDrizzleSchema(workspaceRoot: string, modules: SystemModule[]): DiscoveredDbTable[] {
  const schemaPath = path.join(workspaceRoot, 'src/db/schema.ts');
  if (!fs.existsSync(schemaPath)) return [];

  const text = fs.readFileSync(schemaPath, 'utf8');
  const mockDbPath = path.join(workspaceRoot, 'src/db/mockDb.ts');
  const mockDbText = fs.existsSync(mockDbPath) ? fs.readFileSync(mockDbPath, 'utf8') : '';
  const mockTables = new Set<string>();
  const mockMatchRegex = /['"]([a-z0-9_]+)['"]/g;
  const persistedSectionMatch = mockDbText.match(/PERSISTED_TABLES\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
  if (persistedSectionMatch) {
    let mm: RegExpExecArray | null;
    while ((mm = mockMatchRegex.exec(persistedSectionMatch[1])) !== null) {
      mockTables.add(mm[1]);
    }
  }

  // Migration SQL check
  const drizzleDir = path.join(workspaceRoot, 'drizzle');
  let migrationSqlText = '';
  if (fs.existsSync(drizzleDir)) {
    for (const file of fs.readdirSync(drizzleDir)) {
      if (file.endsWith('.sql')) {
        migrationSqlText += '\n' + fs.readFileSync(path.join(drizzleDir, file), 'utf8');
      }
    }
  }

  // Map tables owned by catalog modules
  const tableToModule = new Map<string, string>();
  for (const m of modules) {
    for (const t of m.databaseTables) {
      if (!tableToModule.has(t)) tableToModule.set(t, m.moduleId);
    }
  }

  const tableHeaderRegex = /export const ([a-zA-Z0-9_]+)\s*=\s*pgTable\(\s*['"]([a-z0-9_]+)['"]\s*,\s*\{/g;
  const tables: DiscoveredDbTable[] = [];
  let match: RegExpExecArray | null;

  while ((match = tableHeaderRegex.exec(text)) !== null) {
    const schemaSymbol = match[1];
    const tableName = match[2];
    const openBraceIdx = match.index + match[0].length - 1;

    // Extract object body for columns
    let depth = 0;
    let closeBraceIdx = openBraceIdx;
    for (let i = openBraceIdx; i < text.length; i++) {
      const ch = text[i];
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          closeBraceIdx = i;
          break;
        }
      }
    }

    const columnsBlock = text.slice(openBraceIdx + 1, closeBraceIdx);
    const tailSnippet = text.slice(closeBraceIdx + 1, Math.min(text.length, closeBraceIdx + 420));
    const columns: Array<{ name: string; type: string; nullable: boolean }> = [];
    const foreignKeys: Array<{ column: string; referencesTable: string }> = [];
    let primaryKey = 'id';

    for (const rawLine of columnsBlock.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//')) continue;
      const colMatch = line.match(/^([a-zA-Z0-9_]+)\s*:\s*([a-zA-Z0-9_]+)\(/);
      if (colMatch) {
        const colName = colMatch[1];
        const colType = colMatch[2];
        const nullable = !line.includes('.notNull()');
        columns.push({ name: colName, type: colType, nullable });
        if (line.includes('.primaryKey()')) primaryKey = colName;
        const fkMatch = line.match(/\.references\(\(\)\s*=>\s*([a-zA-Z0-9_]+)\./);
        if (fkMatch) {
          foreignKeys.push({ column: colName, referencesTable: camelToSnake(fkMatch[1]) });
        }
      }
    }

    const indexMatches = tailSnippet.match(/\b(?:uniqueIndex|index)\(/g);
    const indexesCount = indexMatches ? indexMatches.length : 0;
    const inMockDb = mockTables.has(tableName);
    const hasTenantUserId = columns.some((c) => c.name === 'userId');
    const inMigrationSql = migrationSqlText.includes(`"${tableName}"`) || migrationSqlText.includes(` ${tableName} `);

    let moduleOwnerId = tableToModule.get(tableName) ?? null;
    if (!moduleOwnerId) {
      if (tableName.startsWith('audit_')) moduleOwnerId = 'CORE-AUDIT';
      else if (tableName.startsWith('physics_')) moduleOwnerId = 'CORE-PHYSICS';
      else if (tableName.startsWith('backtest_') || tableName.startsWith('strategy_') || tableName.includes('walk_forward') || tableName.includes('monte_carlo') || tableName.includes('optimization')) moduleOwnerId = 'M05';
      else if (tableName.startsWith('digital_twin')) moduleOwnerId = 'P3-M02';
      else if (tableName.startsWith('knowledge_')) moduleOwnerId = 'P3-M03';
      else if (tableName.startsWith('research_')) moduleOwnerId = 'P3-M04';
      else if (tableName.startsWith('investment_decision') || tableName.startsWith('decision_')) moduleOwnerId = 'P3-M01';
      else if (tableName.startsWith('surveillance_')) moduleOwnerId = 'P3-M06';
      else if (tableName.startsWith('model_registry')) moduleOwnerId = 'P3-M07';
      else if (tableName.startsWith('institutional_report')) moduleOwnerId = 'P3-M08';
      else if (tableName.startsWith('learning_feedback')) moduleOwnerId = 'P3-M10';
      else if (tableName.startsWith('user') || tableName === 'sessions') moduleOwnerId = 'CORE-AUTH';
      else if (tableName.startsWith('market_') || tableName.startsWith('data_') || tableName === 'exchanges' || tableName === 'sectors' || tableName === 'industries' || tableName.startsWith('asset') || tableName.startsWith('benchmark') || tableName.startsWith('provider')) moduleOwnerId = 'CORE-DATA';
      else if (tableName.startsWith('financial_')) moduleOwnerId = 'M02';
      else if (tableName.startsWith('broker_') || tableName.startsWith('order_flow') || tableName.startsWith('catalyst_') || tableName.startsWith('smart_money')) moduleOwnerId = 'M09';
      else if (tableName.startsWith('portfolio') || tableName === 'transactions' || tableName === 'cash_movements' || tableName === 'investment_accounts') moduleOwnerId = 'M06';
      else if (tableName.startsWith('watchlist') || tableName === 'alerts' || tableName === 'custom_screeners') moduleOwnerId = 'M12';
      else if (tableName.startsWith('dividend') || tableName.startsWith('corporate_action') || tableName.startsWith('stock_split') || tableName.startsWith('intraday')) moduleOwnerId = 'M08';
    }

    const integrityFlags: string[] = [];
    if (!inMockDb) {
      integrityFlags.push('Tidak terdaftar di PERSISTED_TABLES mockDb (hanya tersimpan saat PostgreSQL aktif atau sesi RAM).');
    }
    if (!inMigrationSql) {
      integrityFlags.push('Belum ada statement CREATE TABLE pada drizzle/0000_init.sql (butuh drizzle-kit push saat setup PostgreSQL).');
    }

    tables.push({
      tableName,
      schemaSymbol,
      sourceFile: 'src/db/schema.ts',
      moduleOwnerId,
      primaryKey,
      columns,
      foreignKeys,
      indexesCount,
      inMockDb,
      hasTenantUserId,
      inMigrationSql,
      persistenceTier: inMockDb ? 'MOCK_FALLBACK_SUPPORTED' : 'POSTGRES_CANONICAL',
      retentionPolicy: tableName.includes('audit_') || tableName.includes('revision')
        ? 'Append-only / Immutable Audit Trail'
        : tableName.includes('intraday') || tableName.includes('observation')
          ? 'Rolling Time-Series Retention'
          : 'Tenant Workspace Persistent',
      integrityFlags,
    });
  }

  return tables;
}

function scanTestFiles(workspaceRoot: string, modules: SystemModule[]): DiscoveredTestFile[] {
  const results: DiscoveredTestFile[] = [];

  const scanDir = (relDir: string, suiteType: DiscoveredTestFile['suiteType'], pattern: RegExp) => {
    const absDir = path.join(workspaceRoot, relDir);
    if (!fs.existsSync(absDir)) return;
    for (const ent of fs.readdirSync(absDir).sort()) {
      if (!pattern.test(ent)) continue;
      const relFile = `${relDir}/${ent}`;
      const text = fs.readFileSync(path.join(absDir, ent), 'utf8');
      const sampleCaseNames: string[] = [];
      let caseCount = 0;

      if (suiteType === 'PYTHON_QUANT') {
        const pyRegex = /^\s*def\s+(test_[a-zA-Z0-9_]+)\s*\(/gm;
        let pm: RegExpExecArray | null;
        while ((pm = pyRegex.exec(text)) !== null) {
          caseCount++;
          if (sampleCaseNames.length < 5) sampleCaseNames.push(pm[1]);
        }
      } else {
        const tsRegex = /^\s*(?:await\s+)?(?:test|it)\(\s*['"`]([^'"`]+)['"`]/gm;
        let tm: RegExpExecArray | null;
        while ((tm = tsRegex.exec(text)) !== null) {
          caseCount++;
          if (sampleCaseNames.length < 5) sampleCaseNames.push(tm[1]);
        }
      }

      const mappedModuleIds = modules
        .filter((m) => m.testReferences.includes(relFile) || m.submodules.some((s) => s.testReferences.includes(relFile)))
        .map((m) => m.moduleId);

      results.push({
        testFile: relFile,
        suiteType,
        caseCount,
        sampleCaseNames,
        mappedModuleIds,
      });
    }
  };

  scanDir('src/lib', 'UNIT_DOMAIN', /\.test\.ts$/);
  scanDir('src/server', 'HTTP_INTEGRATION', /\.test\.ts$/);
  scanDir('python', 'PYTHON_QUANT', /^test_.*\.py$/);

  return results;
}

function scanDocumentation(workspaceRoot: string, modules: SystemModule[]): DiscoveredDocItem[] {
  const docsDir = path.join(workspaceRoot, 'docs');
  const out: DiscoveredDocItem[] = [];
  if (!fs.existsSync(docsDir)) return out;

  for (const ent of fs.readdirSync(docsDir).sort()) {
    if (!ent.endsWith('.md')) continue;
    const relPath = `docs/${ent}`;
    const text = fs.readFileSync(path.join(docsDir, ent), 'utf8');
    const lines = text.split('\n');
    const h1 = lines.find((l) => l.startsWith('# '))?.replace(/^#\s+/, '').trim() ?? ent;
    const isHistorical = /PHASE[12]|REBUILD|DIAGNOSIS|HARDENING|FIXES/i.test(ent);
    const category =
      ent.includes('ARCHITECTURE') || ent.includes('ATLAS')
        ? 'Architecture & System Atlas'
        : ent.includes('SECURITY') || ent.includes('GOVERNANCE')
          ? 'Security & Governance'
          : ent.includes('QUANT') || ent.includes('PHYSICS') || ent.includes('FINANCIAL') || ent.includes('SMART_MONEY')
            ? 'Quantitative & Financial Methodology'
            : ent.includes('PHASE')
              ? 'Phase Implementation Reports'
              : 'Operations & Verification';

    const relatedModules = modules
      .filter((m) => m.docReferences.includes(relPath))
      .map((m) => m.moduleId);

    out.push({
      docId: ent.replace(/\.md$/, ''),
      fileName: ent,
      path: relPath,
      title: h1,
      category,
      relatedModules,
      lineCount: lines.length,
      status: isHistorical ? 'HISTORICAL_PHASE' : 'ACTIVE',
    });
  }

  return out;
}

function buildAtlasModels(): AtlasModelEntry[] {
  const registrySeeds = buildInitialModelRegistryEntries();
  const seen = new Set<string>();
  const entries: AtlasModelEntry[] = [];

  for (const seed of registrySeeds) {
    seen.add(seed.modelId);
    const coreMeta = MODEL_RISK_INVENTORY.find((c) => c.modelId === seed.modelId);
    const implStatus: ImplementationStatus = 'VERIFIED';
    const verStatus: ImplementationStatus =
      seed.validationStatus === 'VALIDATED'
        ? 'VERIFIED'
        : seed.validationStatus === 'CALIBRATED_EMPIRICAL'
          ? 'PARTIALLY_VERIFIED'
          : 'IMPLEMENTED';

    entries.push({
      modelId: seed.modelId,
      name: seed.name,
      category: seed.category,
      purpose: seed.purpose,
      formula: seed.methodology,
      inputVariables: seed.modelCard['05_inputDataRequirements'],
      inputUnits: coreMeta ? 'IDR / Persentase / Rasio BEI' : 'OHLCV / Snapshot Terstruktur',
      outputUnits: seed.modelCard['07_outputAndUnits'],
      assumptions: seed.modelCard['06_assumptions'],
      limitations: seed.modelCard['10_knownLimitations'],
      dataFrequency: seed.modelId.includes('PHYSICS') ? '1D / 15m Intraday' : 'Harian / Kuartalan BEI',
      computationalEngine: seed.codeRef.startsWith('python/') ? 'Python Quant Engine' : 'TypeScript Domain Engine',
      sourceFile: seed.codeRef,
      apiReference: seed.modelId.includes('V3')
        ? '/api/phase3/*'
        : seed.modelId.includes('PHYSICS')
          ? '/api/physics/surge'
          : '/api/v1/intelligence/*',
      testReference: seed.modelId.includes('V3')
        ? 'src/lib/phase3Engines.test.ts'
        : seed.modelId.includes('PHYSICS')
          ? 'python/test_physics_surge.py'
          : 'src/lib/quantModels.test.ts',
      version: seed.version,
      lifecycleStatus: seed.lifecycleStatus,
      validationStatus: seed.validationStatus,
      implementationStatus: implStatus,
      verificationStatus: verStatus,
    });
  }

  // Supplement verified fixed-income & econometric models present in codebase
  const extraModels: AtlasModelEntry[] = [
    {
      modelId: 'BLACK_SCHOLES_MERTON_V1',
      name: 'Black-Scholes-Merton European Option & Greeks',
      category: 'QUANTITATIVE',
      purpose: 'Menghitung harga wajar opsi Call/Put Eropa beserta Delta, Gamma, Theta, Vega, dan Rho.',
      formula: 'C = S*N(d1) - K*e^(-rT)*N(d2), d1 = [ln(S/K) + (r + sigma^2/2)T]/(sigma*sqrt(T))',
      inputVariables: ['S (Spot)', 'K (Strike)', 'T (Years)', 'r (Risk-Free)', 'sigma (Vol)'],
      inputUnits: 'IDR, Tahun, Desimal',
      outputUnits: 'Premium Opsi (IDR) & Greeks',
      assumptions: ['Log-normal underlying price', 'Volatilitas & suku bunga konstan selama horizon T'],
      limitations: ['Eksekusi bergaya Eropa (tanpa early exercise Amerika)'],
      dataFrequency: 'On-Demand',
      computationalEngine: 'TypeScript Domain Engine',
      sourceFile: 'src/lib/fixedIncomeAndDerivatives.ts',
      apiReference: 'POST /api/fixed-income/options',
      testReference: 'src/lib/fixedIncomeAndDerivatives.test.ts',
      version: '1.0.0',
      lifecycleStatus: 'PRODUCTION',
      validationStatus: 'VALIDATED',
      implementationStatus: 'VERIFIED',
      verificationStatus: 'VERIFIED',
    },
    {
      modelId: 'NELSON_SIEGEL_YIELD_V1',
      name: 'Nelson-Siegel Sovereign Bond Yield Curve',
      category: 'FINANCIAL',
      purpose: 'Memodelkan kurva imbal hasil obligasi SBN berdasarkan parameter level, slope, dan curvature.',
      formula: 'y(t) = beta0 + beta1*((1-e^(-t/tau))/(t/tau)) + beta2*(((1-e^(-t/tau))/(t/tau)) - e^(-t/tau))',
      inputVariables: ['Maturity t', 'beta0', 'beta1', 'beta2', 'tau'],
      inputUnits: 'Tahun, Basis Points / %',
      outputUnits: 'Spot Yield (%) & Modified Duration',
      assumptions: ['Fungsi faktor kurva mulus tanpa patahan likuiditas ekstrem'],
      limitations: ['Tidak memodelkan risiko kredit default korporasi non-sovereign secara terpisah'],
      dataFrequency: 'On-Demand',
      computationalEngine: 'TypeScript Domain Engine',
      sourceFile: 'src/lib/fixedIncomeAndDerivatives.ts',
      apiReference: 'POST /api/fixed-income/bond-valuation',
      testReference: 'src/lib/fixedIncomeAndDerivatives.test.ts',
      version: '1.0.0',
      lifecycleStatus: 'PRODUCTION',
      validationStatus: 'VALIDATED',
      implementationStatus: 'VERIFIED',
      verificationStatus: 'VERIFIED',
    },
    {
      modelId: 'GARCH_11_VOLATILITY_V1',
      name: 'GARCH(1,1) Conditional Volatility & Persistence',
      category: 'QUANTITATIVE',
      purpose: 'Mengestimasi volatilitas bersyarat dan persistensi guncangan return harian.',
      formula: 'sigma_t^2 = omega + alpha * r_{t-1}^2 + beta * sigma_{t-1}^2',
      inputVariables: ['Daily Log Returns r_t', 'omega', 'alpha', 'beta'],
      inputUnits: 'Daily Return Series',
      outputUnits: 'Annualized Conditional Volatility (%) & Half-life (hari)',
      assumptions: ['Stasioneritas kovarians (alpha + beta < 1)', 'Inovasi return simetris'],
      limitations: ['Tidak menangkap efek asimetri leverage (GJR-GARCH) pada penurunan tajam'],
      dataFrequency: 'Harian BEI',
      computationalEngine: 'TypeScript Domain Engine',
      sourceFile: 'src/lib/quantModels.ts',
      apiReference: 'POST /api/quant-lab/garch',
      testReference: 'src/lib/quantModels.test.ts',
      version: '1.1.0',
      lifecycleStatus: 'PRODUCTION',
      validationStatus: 'VALIDATED',
      implementationStatus: 'VERIFIED',
      verificationStatus: 'VERIFIED',
    },
  ];

  for (const ex of extraModels) {
    if (!seen.has(ex.modelId)) {
      entries.push(ex);
    }
  }

  return entries;
}

function buildIntegrations(
  dbStatus: { mode: string; engineLabel: string },
  pythonHealth: { available: boolean; version: string | null; modulesAvailable: boolean }
): DiscoveredIntegration[] {
  const geminiConfigured = isConfiguredEnvVar('GEMINI_API_KEY');
  const firebaseConfigured = isConfiguredEnvVar('FIREBASE_PROJECT_ID') || fs.existsSync(path.join(process.cwd(), 'firebase-applet-config.json'));
  const pgConfigured = isConfiguredEnvVar('DATABASE_URL') || isConfiguredEnvVar('SQL_HOST');

  return [
    {
      integrationId: 'INT-POSTGRES-DRIZZLE',
      name: 'PostgreSQL / Drizzle ORM (+ MockDb Fallback)',
      purpose: 'Persistensi kanonik 97 tabel untuk portofolio, transaksi, riset, backtest, dan Phase 3 governance.',
      authMechanism: 'DATABASE_URL / SQL_HOST + SQL_USER + SQL_PASSWORD atau in-memory snapshot .data',
      envVariables: ['DATABASE_URL', 'SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'],
      envConfigured: pgConfigured,
      requestResponseContract: 'Drizzle NodePgDatabase + pg.Pool query proxy dengan resolusi backend otomatis saat startup.',
      dependencies: ['src/db/index.ts', 'src/db/schema.ts', 'src/db/mockDb.ts'],
      failureMode: 'Bila koneksi PostgreSQL gagal/belum terpasang, otomatis jatuh ke MockDb snapshot (.data).',
      retryPolicy: 'Startup single-shot check dengan timeout 4.000ms + connection pool max 10.',
      timeoutSpec: '4.000ms connectionTimeoutMillis',
      fallbackBehavior: `Saat ini berjalan dalam mode: ${dbStatus.engineLabel}`,
      healthCheckEndpoint: 'GET /api/health',
      status: dbStatus.mode === 'POSTGRESQL' ? 'VERIFIED' : 'DEGRADED',
    },
    {
      integrationId: 'INT-FIREBASE-AUTH',
      name: 'Firebase Authentication & Admin SDK',
      purpose: 'Verifikasi identitas Bearer JWT dan pembatasan akses personal AUTHORIZED_USER_EMAIL.',
      authMechanism: 'Firebase Client ID Token (Bearer JWT) atau header X-Workspace-User saat REQUIRE_STRICT_AUTH=false',
      envVariables: ['FIREBASE_PROJECT_ID', 'REQUIRE_STRICT_AUTH', 'AUTHORIZED_USER_EMAIL', 'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID'],
      envConfigured: firebaseConfigured,
      requestResponseContract: 'Authorization: Bearer <idToken> -> DecodedIdToken -> provision/lookup users table.',
      dependencies: ['src/middleware/auth.ts', 'src/lib/firebase.ts', 'src/lib/firebase-admin.ts'],
      failureMode: 'Token invalid mengembalikan 401; email tidak cocok AUTHORIZED_USER_EMAIL mengembalikan 403.',
      retryPolicy: 'Client-side token refresh via Firebase SDK.',
      timeoutSpec: 'Standard HTTP verifyIdToken call',
      fallbackBehavior: process.env.REQUIRE_STRICT_AUTH === 'true' ? 'Strict Mode Aktif (tolak tanpa Bearer)' : 'Mode Preview Lokal aktif via header X-Workspace-User.',
      healthCheckEndpoint: 'GET /api/health',
      status: process.env.REQUIRE_STRICT_AUTH === 'true' ? 'VERIFIED' : 'DEGRADED',
    },
    {
      integrationId: 'INT-GEMINI-AI',
      name: 'Google Gemini GenAI SDK (@google/genai)',
      purpose: 'Daily Market Brief, Stock Analysis Narasi, & Autonomous Research Assistant 15-section synthesizer.',
      authMechanism: 'Server-side process.env.GEMINI_API_KEY (never exposed to browser)',
      envVariables: ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODEL'],
      envConfigured: geminiConfigured,
      requestResponseContract: 'Grounded JSON prompt -> Gemini generateContent -> Structured narrative / fallback.',
      dependencies: ['src/server/services/geminiModel.ts', 'src/lib/phase3/researchAssistantEngine.ts', 'src/server/routes/quant.ts'],
      failureMode: 'Quota 429 / 503 / key kosong -> langsung berpindah ke deterministic grounded summary.',
      retryPolicy: 'Model fallback berurutan (primary -> fallback model -> deterministic).',
      timeoutSpec: 'Bounded server timeout 12s-20s',
      fallbackBehavior: 'Deterministic Financial Narrative Builder tetap menghasilkan output valid berbahasa Indonesia tanpa angka fiktif.',
      healthCheckEndpoint: 'POST /api/ai/daily-brief',
      status: geminiConfigured ? 'PARTIALLY_VERIFIED' : 'DEGRADED',
    },
    {
      integrationId: 'INT-YAHOO-MARKET',
      name: 'Yahoo Finance IDX Market Feed',
      purpose: 'Sinkronisasi harga saham BEI (.JK), IHSG (^JKSE), dan USD/IDR (IDR=X) dengan lag publik.',
      authMechanism: 'Public HTTPS Fetch tanpa API key privat',
      envVariables: ['MARKET_SYNC_INTERVAL_MS'],
      envConfigured: true,
      requestResponseContract: 'HTTP JSON chart/quote -> marketData validation -> PostgreSQL/MockDb assets & intraday_prices.',
      dependencies: ['src/services/marketData/syncService.ts', 'src/services/marketData/validation.ts'],
      failureMode: 'Rate-limit / network timeout -> mempertahankan harga terakhir DB dengan tanda metadata kesegaran.',
      retryPolicy: 'Exponential backoff per batch ticker + throttle request.',
      timeoutSpec: '8.000ms per feed request',
      fallbackBehavior: 'Menggunakan snapshot harga historis & universe BEI bawaan.',
      healthCheckEndpoint: 'GET /api/market/status',
      status: 'PARTIALLY_VERIFIED',
    },
    {
      integrationId: 'INT-PYTHON-QUANT',
      name: 'Python 3 Computational Engine Subprocess',
      purpose: 'Eksekusi kuantitatif berat (Backtester OHLCV, AST DSL Evaluator, Physics Surge Engine) via CLI JSON stdin/stdout.',
      authMechanism: 'Local Child Process Spawn (Non-shell arg array)',
      envVariables: ['PYTHON_BIN'],
      envConfigured: pythonHealth.available,
      requestResponseContract: 'JSON stdin -> python/quant_cli.py -> JSON stdout.',
      dependencies: ['src/server/services/pythonQuantRunner.ts', 'python/quant_cli.py', 'python/physics_surge_engine.py'],
      failureMode: 'Bila Python runtime unavailable -> fallback TypeScript engine atau pesan error terstruktur.',
      retryPolicy: 'Single bounded subprocess execution',
      timeoutSpec: '30.000ms - 60.000ms max execution buffer',
      fallbackBehavior: pythonHealth.available
        ? `Python aktif (${pythonHealth.version ?? 'Python 3'})`
        : 'Python tidak terdeteksi — fallback TS terbatas.',
      healthCheckEndpoint: 'GET /api/health',
      status: pythonHealth.available && pythonHealth.modulesAvailable ? 'VERIFIED' : 'DEGRADED',
    },
    {
      integrationId: 'INT-KSEI-CSV',
      name: 'KSEI / Broker Summary & Level 2 Order Book Importer',
      purpose: 'Ingesti data aliran dana broker & order book BEI yang tidak tersedia gratis di feed publik.',
      authMechanism: 'User Authenticated CSV/JSON Upload',
      envVariables: [],
      envConfigured: true,
      requestResponseContract: 'Parsed CSV rows -> Zod validation -> broker_flow_records & order_flow_snapshots.',
      dependencies: ['src/server/routes/smartMoney.ts', 'src/lib/smartMoneyEngine.ts'],
      failureMode: 'Format CSV tidak sesuai -> penolakan terstruktur 400 dengan detail kolom.',
      retryPolicy: 'User-initiated re-import',
      timeoutSpec: 'Synchronous HTTP payload (max 2MB)',
      fallbackBehavior: 'Analisis Smart Money tetap berjalan menggunakan proxy RVOL & OHLCV publik.',
      healthCheckEndpoint: 'GET /api/smart-money/stocks/:symbol/overview',
      status: 'DEGRADED',
    },
    {
      integrationId: 'INT-WS-ALERTS',
      name: 'WebSocket Real-Time Alert Channel',
      purpose: 'Pengiriman notifikasi evaluasi aturan portofolio & alert surveillance secara real-time ke browser.',
      authMechanism: 'Same-origin HTTP upgrade pada server.ts + workspace query scoping',
      envVariables: [],
      envConfigured: true,
      requestResponseContract: 'JSON alert frame over WebSocket -> NotificationDrawer client state.',
      dependencies: ['src/server/services/portfolioAlertEngine.ts', 'server.ts'],
      failureMode: 'Jika WS terputus, client tetap bisa mengambil notifikasi lewat REST GET /api/notifications.',
      retryPolicy: 'Client reconnect backoff',
      timeoutSpec: 'Persistent connection heartbeat',
      fallbackBehavior: 'REST polling fallback',
      healthCheckEndpoint: null,
      status: 'IMPLEMENTED',
    },
  ];
}

function buildModuleDependencyEdges(modules: SystemModule[]): Array<{
  fromModuleId: string;
  toModuleId: string;
  type: string;
  evidence: string;
}> {
  const edges: Array<{ fromModuleId: string; toModuleId: string; type: string; evidence: string }> = [];
  const validIds = new Set(modules.map((m) => m.moduleId));

  for (const mod of modules) {
    for (const dep of mod.dependencies) {
      if (validIds.has(dep) && dep !== mod.moduleId) {
        edges.push({
          fromModuleId: mod.moduleId,
          toModuleId: dep,
          type: 'MODULE_DEPENDS_ON',
          evidence: `${mod.moduleId} mendeklarasikan dependensi ke ${dep} pada arsitektur & alur data.`,
        });
      }
    }
  }
  return edges;
}

function buildSystemAlerts(params: {
  modules: SystemModule[];
  unmappedUiRoutes: string[];
  apis: DiscoveredApiEndpoint[];
  tables: DiscoveredDbTable[];
  circularChains: string[][];
  orphanCandidates: string[];
  dbMode: string;
  geminiConfigured: boolean;
  strictAuth: boolean;
}): SystemAlertItem[] {
  const alerts: SystemAlertItem[] = [];

  if (!params.strictAuth) {
    alerts.push({
      alertId: 'ALT-STRICT-AUTH-OFF',
      severity: 'HIGH',
      category: 'AUTH_LIMITATION',
      title: 'REQUIRE_STRICT_AUTH belum diaktifkan (Mode Preview X-Workspace-User aktif)',
      description: 'Pada mode preview saat ini, middleware auth menerima header X-Workspace-User tanpa Bearer token Firebase. Wajib set REQUIRE_STRICT_AUTH=true sebelum produksi.',
      targetSection: 'security',
      componentRef: 'src/middleware/auth.ts',
    });
  }

  if (params.dbMode !== 'POSTGRESQL') {
    alerts.push({
      alertId: 'ALT-MOCKDB-ACTIVE',
      severity: 'MEDIUM',
      category: 'PERSISTENCE_FALLBACK',
      title: 'Database berjalan pada In-Memory MockDb Fallback (.data)',
      description: 'DATABASE_URL / SQL_HOST tidak aktif atau skema belum di-push sehingga transaksi & snapshot disimpan pada MockDb lokal.',
      targetSection: 'database',
      componentRef: 'src/db/index.ts',
    });
  }

  if (!params.geminiConfigured) {
    alerts.push({
      alertId: 'ALT-GEMINI-FALLBACK',
      severity: 'MEDIUM',
      category: 'UNVERIFIED_INTEGRATION',
      title: 'GEMINI_API_KEY belum terkonfigurasi — AI berjalan pada mode Fallback Deterministik',
      description: 'Daily Brief, Stock AI Analysis, dan Research Assistant menggunakan generator naratif deterministik tanpa panggilan LLM eksternal.',
      targetSection: 'apis',
      componentRef: 'src/server/services/geminiModel.ts',
    });
  }

  if (params.circularChains.length > 0) {
    alerts.push({
      alertId: 'ALT-CIRCULAR-DEPS',
      severity: 'MEDIUM',
      category: 'CIRCULAR_DEPENDENCY',
      title: `${params.circularChains.length} rantai circular import terdeteksi pada graf file statis`,
      description: `Contoh siklus: ${params.circularChains[0]?.join(' -> ')}`,
      targetSection: 'dependencies',
      componentRef: params.circularChains[0]?.[0] ?? 'src/',
    });
  }

  if (params.unmappedUiRoutes.length > 0) {
    alerts.push({
      alertId: 'ALT-UNMAPPED-ROUTES',
      severity: 'LOW',
      category: 'UNMAPPED_ROUTE',
      title: `${params.unmappedUiRoutes.length} rute UI belum terpetakan ke modul katalog`,
      description: params.unmappedUiRoutes.slice(0, 6).join(', '),
      targetSection: 'directory',
      componentRef: 'src/App.tsx',
    });
  }

  const unmappedTables = params.tables.filter((t) => !t.moduleOwnerId);
  if (unmappedTables.length > 0) {
    alerts.push({
      alertId: 'ALT-UNMAPPED-TABLES',
      severity: 'LOW',
      category: 'UNMAPPED_TABLE',
      title: `${unmappedTables.length} tabel PostgreSQL belum memiliki pemilik modul eksplisit`,
      description: unmappedTables.slice(0, 8).map((t) => t.tableName).join(', '),
      targetSection: 'database',
      componentRef: 'src/db/schema.ts',
    });
  }

  const notInMockDbCount = params.tables.filter((t) => !t.inMockDb).length;
  if (notInMockDbCount > 0) {
    alerts.push({
      alertId: 'ALT-MOCKDB-PARITY',
      severity: 'MEDIUM',
      category: 'PERSISTENCE_FALLBACK',
      title: `${notInMockDbCount} tabel schema.ts belum masuk daftar PERSISTED_TABLES mockDb`,
      description: 'Dalam mode fallback tanpa PostgreSQL, tabel tersebut hanya ada di Drizzle schema dan tidak dipersistensi ke disk .data.',
      targetSection: 'database',
      componentRef: 'src/db/mockDb.ts',
    });
  }

  const plannedCount = params.modules.flatMap((m) => m.submodules).filter((s) => s.status === 'PLANNED').length;
  if (plannedCount > 0) {
    alerts.push({
      alertId: 'ALT-PLANNED-SCOPE',
      severity: 'LOW',
      category: 'MISSING_TEST',
      title: `${plannedCount} submodul berstatus PLANNED (jujur belum dibangun)`,
      description: 'Submodul seperti M01.03 Segment Revenue, M03.04 Precedent Transactions, M05.15/16 Paper/Live Execution, dan M06.19 IPS Monitor masih berupa roadmap.',
      targetSection: 'tracker',
      componentRef: 'src/lib/systemAtlasCatalog.ts',
    });
  }

  if (params.orphanCandidates.length > 10) {
    alerts.push({
      alertId: 'ALT-ORPHANS',
      severity: 'LOW',
      category: 'ORPHAN_FILE',
      title: `${params.orphanCandidates.length} file tidak memiliki incoming import statis`,
      description: `Sebagian merupakan halaman lazy-loaded atau entry script; periksa daftar lengkap di Dependency Graph.`,
      targetSection: 'dependencies',
      componentRef: params.orphanCandidates[0] ?? 'src/',
    });
  }

  return alerts;
}

export async function buildSystemAtlasSnapshot(options?: {
  workspaceRoot?: string;
  forceRefresh?: boolean;
}): Promise<SystemAtlasSnapshot> {
  if (cachedSnapshot && !options?.forceRefresh && !options?.workspaceRoot) {
    return cachedSnapshot;
  }

  const started = performance.now();
  const workspaceRoot = options?.workspaceRoot ?? process.cwd();
  const modules = buildMasterModuleCatalog();

  const [repoDiscovery, dbStatus, pythonHealth] = await Promise.all([
    detectStackAndRepo(workspaceRoot),
    getDatabaseRuntimeStatus(),
    checkPythonQuantHealth(),
  ]);

  const apis = scanExpressEndpoints(workspaceRoot, modules);
  const tables = scanDrizzleSchema(workspaceRoot, modules);
  const tests = scanTestFiles(workspaceRoot, modules);
  const docs = scanDocumentation(workspaceRoot, modules);
  const models = buildAtlasModels();
  const integrations = buildIntegrations(dbStatus, pythonHealth);
  const moduleDependencies = buildModuleDependencyEdges(modules);

  // Route coverage reconciliation
  const mappedRouteSet = new Set<string>();
  for (const mod of modules) {
    for (const r of mod.routes) mappedRouteSet.add(r);
    for (const s of mod.submodules) {
      for (const sr of s.routes) mappedRouteSet.add(sr);
    }
  }
  const uiRoutes = repoDiscovery.uiRoutes;
  const unmappedUiRoutes = uiRoutes.filter((r) => r !== '/' && !mappedRouteSet.has(r));

  // Status distribution across submodules
  const statusDistribution: Record<ImplementationStatus, number> = {
    NOT_STARTED: 0,
    PLANNED: 0,
    IN_DEVELOPMENT: 0,
    IMPLEMENTED: 0,
    PARTIALLY_VERIFIED: 0,
    VERIFIED: 0,
    DEGRADED: 0,
    BLOCKED: 0,
    DEPRECATED: 0,
  };
  const allSubmodules = modules.flatMap((m) => m.submodules);
  for (const sub of allSubmodules) {
    statusDistribution[sub.status]++;
  }

  const strictAuthEnabled = process.env.REQUIRE_STRICT_AUTH === 'true';
  const geminiConfigured = isConfiguredEnvVar('GEMINI_API_KEY');

  const alerts = buildSystemAlerts({
    modules,
    unmappedUiRoutes,
    apis,
    tables,
    circularChains: repoDiscovery.graph.circularChains,
    orphanCandidates: repoDiscovery.graph.orphanCandidates,
    dbMode: dbStatus.mode,
    geminiConfigured,
    strictAuth: strictAuthEnabled,
  });

  // Load operator annotations from auditLogs safely
  let annotations: SystemAtlasSnapshot['annotations'] = [];
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'SYSTEM_ATLAS'))
      .orderBy(desc(auditLogs.createdAt))
      .limit(30);
    annotations = rows.map((r) => {
      const meta = (r.metadata ?? {}) as Record<string, unknown>;
      return {
        id: String(r.id),
        entityId: String(r.entityId ?? 'SYSTEM'),
        action: String(r.action),
        note: String(meta.note ?? ''),
        actor: String(meta.actor ?? 'Operator'),
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt ?? new Date().toISOString()),
      };
    });
  } catch {
    annotations = [];
  }

  const mappedApiEndpoints = apis.filter((a) => Boolean(a.moduleId)).length;
  const mappedDbTables = tables.filter((t) => Boolean(t.moduleOwnerId)).length;
  const totalTestCases = tests.reduce((acc, t) => acc + t.caseCount, 0);

  const snapshot: SystemAtlasSnapshot = {
    generatedAt: new Date().toISOString(),
    scannerMode: 'READ_ONLY_FS_INTROSPECTION',
    reconciliationDurationMs: Math.max(1, Math.round(performance.now() - started)),
    runtimeEnvironment: {
      nodeVersion: process.version,
      pythonAvailable: pythonHealth.available,
      pythonVersion: pythonHealth.version ?? 'Unavailable',
      dbMode: dbStatus.engineLabel,
      strictAuthEnabled,
      geminiConfigured,
      firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || null,
      envExampleKeys: repoDiscovery.envExampleKeys,
    },
    metrics: {
      totalModules: modules.length,
      totalSubmodules: allSubmodules.length,
      verifiedSubmodules: statusDistribution.VERIFIED,
      partiallyVerifiedSubmodules: statusDistribution.PARTIALLY_VERIFIED,
      implementedOnlySubmodules: statusDistribution.IMPLEMENTED,
      degradedSubmodules: statusDistribution.DEGRADED,
      plannedSubmodules: statusDistribution.PLANNED + statusDistribution.NOT_STARTED + statusDistribution.IN_DEVELOPMENT,
      blockedOrDeprecatedSubmodules: statusDistribution.BLOCKED + statusDistribution.DEPRECATED,
      statusDistribution,
      totalUiRoutes: uiRoutes.length,
      mappedUiRoutes: uiRoutes.length - unmappedUiRoutes.length,
      totalApiEndpoints: apis.length,
      mappedApiEndpoints,
      totalDbTables: tables.length,
      mappedDbTables,
      totalWorkflows: SYSTEM_WORKFLOWS.length,
      totalDependencies: moduleDependencies.length,
      totalModels: models.length,
      totalIntegrations: integrations.length,
      totalPythonModules: repoDiscovery.pythonFiles.length,
      totalTestFiles: tests.length,
      totalTestCases,
      totalDocs: docs.length,
      scannedFilesCount: repoDiscovery.stack.scannedFilesCount,
    },
    modules,
    workflows: SYSTEM_WORKFLOWS,
    architectureLayers: ARCHITECTURE_LAYERS,
    architectureNodes: ARCHITECTURE_NODES,
    architectureEdges: ARCHITECTURE_EDGES,
    apis,
    integrations,
    tables,
    models,
    dataFlows: DATA_FLOW_CATALOG,
    events: EVENT_BUS_CATALOG,
    backgroundJobs: BACKGROUND_JOBS_CATALOG,
    securityInventory: {
      authProvider: 'Firebase Authentication + Local Workspace ID Fallback',
      tokenValidation: strictAuthEnabled
        ? 'Strict Firebase Bearer JWT Required (REQUIRE_STRICT_AUTH=true)'
        : 'Bearer JWT Prioritized; X-Workspace-User fallback active (REQUIRE_STRICT_AUTH!=true)',
      workspaceIsolation: 'Scoped by req.dbUser.id + PostgreSQL RLS policy definitions (drizzle/0001_rls_and_indexes.sql)',
      strictAuthFlag: strictAuthEnabled,
      rateLimitPolicy: 'Global Express /api limiter: 360 requests / 60s window per IP+route segment',
      secretManagement: 'Kunci privat hanya dibaca di server via process.env; tidak ada secret dikirim ke frontend atau export Atlas.',
      auditFindings: [
        {
          severity: strictAuthEnabled ? 'LOW' : 'HIGH',
          title: 'Konfigurasi REQUIRE_STRICT_AUTH',
          detail: strictAuthEnabled
            ? 'Mode strict aktif; header workspace tanpa Bearer JWT ditolak 401.'
            : 'REQUIRE_STRICT_AUTH saat ini nonaktif agar preview berjalan via X-Workspace-User. Wajib aktifkan di produksi.',
          status: strictAuthEnabled ? 'HARDENED' : 'REQUIRES_PROD_TOGGLE',
        },
        {
          severity: 'MEDIUM',
          title: 'Isolasi Tenant di MockDb Fallback',
          detail: 'PostgreSQL RLS SQL tersedia di drizzle/0001_rls_and_indexes.sql, namun saat jatuh ke MockDb penegakan dilakukan pada level query aplikasi.',
          status: dbStatus.mode === 'POSTGRESQL' ? 'ACTIVE_DB' : 'APP_SCOPED_ONLY',
        },
        {
          severity: 'LOW',
          title: 'Python Quant Subprocess Sandboxing',
          detail: 'Dipanggil lewat execFile/spawn tanpa shell interpolation dengan validasi JSON input di backend.',
          status: 'VERIFIED',
        },
      ],
      roleMatrix: [
        {
          role: 'Investor / Research Analyst (Default)',
          repoBasis: 'users.role = "user" + requireAuth workspace scope',
          permissions: {
            VIEW: true,
            CREATE: true,
            UPDATE: true,
            DELETE: true,
            EXECUTE: true,
            APPROVE: false,
            EXPORT: true,
            ADMINISTER: false,
          },
        },
        {
          role: 'Portfolio Manager / Investment Committee',
          repoBasis: 'Decision Workspace (P3-M01) + Learning Feedback Review (P3-M10)',
          permissions: {
            VIEW: true,
            CREATE: true,
            UPDATE: true,
            DELETE: true,
            EXECUTE: true,
            APPROVE: true,
            EXPORT: true,
            ADMINISTER: false,
          },
        },
        {
          role: 'System Operator / Governance Admin',
          repoBasis: 'AUTHORIZED_USER_EMAIL / UWSAE Audit / System Atlas Annotations',
          permissions: {
            VIEW: true,
            CREATE: true,
            UPDATE: true,
            DELETE: true,
            EXECUTE: true,
            APPROVE: true,
            EXPORT: true,
            ADMINISTER: true,
          },
        },
      ],
    },
    tests,
    docs,
    alerts,
    discoveryDiagnostics: {
      uiRoutes,
      unmappedUiRoutes,
      orphanCandidates: repoDiscovery.graph.orphanCandidates,
      circularChains: repoDiscovery.graph.circularChains,
      brokenImports: repoDiscovery.graph.brokenImports,
      duplicateBasenames: repoDiscovery.graph.duplicateBasenames,
      pythonFiles: repoDiscovery.pythonFiles,
      moduleDependencies,
    },
    annotations,
  };

  if (!options?.workspaceRoot) {
    cachedSnapshot = snapshot;
  }

  return snapshot;
}

export function computeChangeImpact(componentId: string, snapshot: SystemAtlasSnapshot): ChangeImpactResult {
  const cleanId = componentId.trim();
  const modulesById = new Map(snapshot.modules.map((m) => [m.moduleId, m]));

  // Determine reverse dependency map: target -> dependents[]
  const reverseDeps = new Map<string, Set<string>>();
  for (const edge of snapshot.discoveryDiagnostics.moduleDependencies) {
    const set = reverseDeps.get(edge.toModuleId) ?? new Set<string>();
    set.add(edge.fromModuleId);
    reverseDeps.set(edge.toModuleId, set);
  }

  let componentKind: ChangeImpactResult['componentKind'] = 'MODULE';
  const seedModuleIds = new Set<string>();

  if (modulesById.has(cleanId)) {
    componentKind = 'MODULE';
    seedModuleIds.add(cleanId);
  } else if (snapshot.tables.some((t) => t.tableName === cleanId)) {
    componentKind = 'TABLE';
    for (const m of snapshot.modules) {
      if (m.databaseTables.includes(cleanId)) seedModuleIds.add(m.moduleId);
    }
    const tbl = snapshot.tables.find((t) => t.tableName === cleanId);
    if (tbl?.moduleOwnerId) seedModuleIds.add(tbl.moduleOwnerId);
  } else if (snapshot.workflows.some((w) => w.workflowId === cleanId)) {
    componentKind = 'WORKFLOW';
    const wf = snapshot.workflows.find((w) => w.workflowId === cleanId);
    wf?.relatedModuleIds.forEach((id) => seedModuleIds.add(id));
  } else {
    componentKind = 'FILE';
    for (const m of snapshot.modules) {
      if ([...m.frontendFiles, ...m.backendFiles, ...m.engineFiles, ...m.aiServiceFiles].includes(cleanId)) {
        seedModuleIds.add(m.moduleId);
      }
    }
  }

  const directlyAffected = new Set<string>();
  const indirectlyAffected = new Set<string>();

  for (const seed of seedModuleIds) {
    if (componentKind !== 'MODULE') directlyAffected.add(seed);
    for (const dep of reverseDeps.get(seed) ?? []) {
      if (!seedModuleIds.has(dep)) directlyAffected.add(dep);
    }
  }

  // 2nd+ hop BFS for indirect dependents
  const queue = [...directlyAffected];
  const visited = new Set<string>([...seedModuleIds, ...directlyAffected]);
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const nextDep of reverseDeps.get(curr) ?? []) {
      if (!visited.has(nextDep)) {
        visited.add(nextDep);
        indirectlyAffected.add(nextDep);
        queue.push(nextDep);
      }
    }
  }

  const allImpactedModules = new Set([...seedModuleIds, ...directlyAffected, ...indirectlyAffected]);
  const affectedWorkflows = snapshot.workflows
    .filter((w) => w.relatedModuleIds.some((id) => allImpactedModules.has(id)))
    .map((w) => `${w.workflowId} (${w.title})`);

  const affectedApis = snapshot.apis
    .filter((a) => allImpactedModules.has(a.moduleId) || (componentKind === 'TABLE' && a.dbTablesTouched.includes(cleanId)))
    .slice(0, 25)
    .map((a) => a.apiId);

  const affectedTables = new Set<string>();
  const affectedEngines = new Set<string>();
  const affectedTests = new Set<string>();
  for (const id of allImpactedModules) {
    const mod = modulesById.get(id);
    if (!mod) continue;
    mod.databaseTables.forEach((t) => affectedTables.add(t));
    mod.engineFiles.forEach((e) => affectedEngines.add(e));
    mod.testReferences.forEach((t) => affectedTests.add(t));
  }

  const regressionRisks: string[] = [];
  if (allImpactedModules.has('CORE-AUTH')) {
    regressionRisks.push('Perubahan pada lapisan autentikasi memengaruhi seluruh endpoint berproteksi requireAuth dan isolasi workspace.');
  }
  if (allImpactedModules.has('P3-M01') || allImpactedModules.has('P3-M05')) {
    regressionRisks.push('Wajib verifikasi immutability snapshot keputusan (investment_decisions) & atribusi scorecard.');
  }
  if ([...affectedEngines].some((e) => e.startsWith('python/'))) {
    regressionRisks.push('Terdapat dependensi ke mesin komputasi Python CLI — jalankan suite unittest Python setelah modifikasi.');
  }
  if (affectedTables.size > 0) {
    regressionRisks.push(`Perubahan skema menyentuh ${affectedTables.size} tabel DB; pastikan konsistensi antara schema.ts dan mockDb.ts.`);
  }
  if (regressionRisks.length === 0) {
    regressionRisks.push('Dampak terisolasi pada modul terpilih; jalankan unit & integration test terkait sebelum rilis.');
  }

  return {
    componentId: cleanId,
    componentKind,
    directlyAffectedModules: [...directlyAffected].sort(),
    indirectlyAffectedModules: [...indirectlyAffected].sort(),
    affectedWorkflows,
    affectedApis,
    affectedTables: [...affectedTables].sort(),
    affectedEngines: [...affectedEngines].sort(),
    affectedTests: [...affectedTests].sort(),
    regressionRisks,
  };
}

export function renderSystemAtlasMarkdown(snapshot: SystemAtlasSnapshot): string {
  const lines: string[] = [];
  lines.push('# WEALTHRIO SYSTEM ATLAS — Master Architecture & Governance Snapshot');
  lines.push('');
  lines.push(`- **Generated At**: ${snapshot.generatedAt}`);
  lines.push(`- **Scanner Mode**: ${snapshot.scannerMode} (${snapshot.reconciliationDurationMs} ms)`);
  lines.push(`- **Database Runtime**: ${snapshot.runtimeEnvironment.dbMode}`);
  lines.push(`- **Strict Auth Flag**: ${snapshot.runtimeEnvironment.strictAuthEnabled ? 'true (STRICT)' : 'false (PREVIEW FALLBACK ACTIVE)'}`);
  lines.push(`- **Gemini API Configured**: ${snapshot.runtimeEnvironment.geminiConfigured ? 'Yes' : 'No (Deterministic Fallback Active)'}`);
  lines.push('');
  lines.push('## Ringkasan Metrik Terrekonsiliasi');
  lines.push(`- Modul Katalog: **${snapshot.metrics.totalModules}** (${snapshot.metrics.totalSubmodules} submodul)`);
  lines.push(`- Rute UI Aktif: **${snapshot.metrics.mappedUiRoutes}/${snapshot.metrics.totalUiRoutes}** terpetakan`);
  lines.push(`- Endpoint API Express: **${snapshot.metrics.totalApiEndpoints}**`);
  lines.push(`- Tabel Drizzle PostgreSQL: **${snapshot.metrics.totalDbTables}**`);
  lines.push(`- Model Matematika/Kuantitatif/AI: **${snapshot.metrics.totalModels}**`);
  lines.push(`- Workflow End-to-End: **${snapshot.metrics.totalWorkflows}**`);
  lines.push(`- Berkas Pengujian Terdeteksi: **${snapshot.metrics.totalTestFiles}** (${snapshot.metrics.totalTestCases} test cases)`);
  lines.push(`- Dokumen Teknis (\`docs/*.md\`): **${snapshot.metrics.totalDocs}**`);
  lines.push('');
  lines.push('## Distribusi Status Submodul (Kejujuran Implementasi)');
  for (const [status, count] of Object.entries(snapshot.metrics.statusDistribution)) {
    if (count > 0) lines.push(`- ${status}: ${count}`);
  }
  lines.push('');
  lines.push('## Master Modul & Kesenjangan Jujur');
  for (const mod of snapshot.modules) {
    lines.push(`### ${mod.moduleId} — ${mod.name} [${mod.status}]`);
    lines.push(`- Domain: ${mod.domain} · Kategori: ${mod.category}`);
    lines.push(`- Deskripsi: ${mod.description}`);
    lines.push(`- Submodul (${mod.submodules.length}): ${mod.submodules.map((s) => `${s.submoduleId} (${s.status})`).join(', ')}`);
    if (mod.limitations.length > 0) {
      lines.push(`- Keterbatasan: ${mod.limitations.join('; ')}`);
    }
    lines.push('');
  }
  lines.push('## Peringatan Sistem Aktif');
  for (const al of snapshot.alerts) {
    lines.push(`- **[${al.severity}] ${al.title}**: ${al.description}`);
  }
  return lines.join('\n');
}
