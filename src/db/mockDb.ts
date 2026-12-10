import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName, is, SQL, Table } from 'drizzle-orm';

type Row = Record<string, unknown>;

const MOCK_DB_SNAPSHOT_PATH = process.env.WEALTHRIO_DATA_DIR
  ? path.resolve(process.env.WEALTHRIO_DATA_DIR, 'wealthterminal-mockdb.json')
  : path.resolve(process.cwd(), '.data', 'wealthterminal-mockdb.json');
const IS_TEST_RUNTIME =
  process.env.NODE_ENV === 'test' ||
  process.execArgv.some((a) => a.includes('--test')) ||
  process.argv.some((a) => a.includes('.test.'));

const PERSISTED_TABLES = new Set([
  'users',
  'user_settings',
  'user_preferences',
  'exchanges',
  'sectors',
  'industries',
  'assets',
  'asset_identifiers',
  'asset_metadata',
  'market_indices',
  'benchmark_definitions',
  'provider_mappings',
  'company_profiles',
  'shareholders',
  'dividends',
  'corporate_actions',
  'stock_splits',
  'portfolios',
  'investment_accounts',
  'transactions',
  'cash_movements',
  'portfolio_targets',
  'watchlists',
  'watchlist_items',
  'alerts',
  'custom_screeners',
  'investment_theses',
  'research_notes',
  'portfolio_alert_rules',
  'portfolio_notifications',
  'audit_logs',
  'financial_periods',
  'financial_statements',
  'financial_statement_items',
  'financial_ratios',
  'data_providers',
  'data_sync_jobs',
  'data_sync_logs',
  'data_source_observations',
  'strategies',
  'strategy_versions',
  'strategy_rules',
  'quant_strategies',
  'strategy_parameters',
  'backtest_configs',
  'backtest_runs',
  'backtest_metrics',
  'backtest_equity_curves',
  'backtest_trades',
  'backtest_positions',
  'backtest_logs',
  'optimization_runs',
  'walk_forward_runs',
  'monte_carlo_runs',
  'portfolio_allocations',
  'research_experiments',
  'risk_snapshots',
  'market_data_sources',
  'market_instruments',
  'market_data_imports',
  'market_bars',
  'broker_flow_records',
  'order_flow_snapshots',
  'catalyst_news_entries',
  'smart_money_reports',
  'intraday_prices',
  'physics_signal_journal',
  'physics_model_runs',
  'audit_runs',
  'audit_module_results',
  'audit_findings',
  'audit_test_cases',
  'digital_twins',
  'digital_twin_snapshots',
  'digital_twin_scenarios',
  'knowledge_nodes',
  'knowledge_edges',
  'research_workflows',
  'research_executions',
  'investment_decisions',
  'decision_revisions',
  'surveillance_thresholds',
  'surveillance_alerts',
  'model_registry_entries',
  'institutional_report_runs',
  'learning_feedback_items',
  'intelligence_pipeline_runs',
  'data_quality_issues',
  'price_adjustments',
  'dividend_payments',
  'rights_issues',
  'data_sources',
  'dataset_registry',
  'dataset_versions',
  'data_ingestion_jobs',
  'data_quality_rules',
  'data_quality_results',
  'data_reconciliation_runs',
  'data_point_in_time_versions',
  'data_revision_history',
  'data_lineage_records',
  'corporate_action_adjustments',
  'data_access_policies',
  'backup_records',
  'recovery_test_records',
  'research_workspaces',
  'research_sections',
  'company_research_snapshots',
  'business_model_assessments',
  'segment_analysis',
  'fundamental_scores',
  'valuation_model_runs',
  'thesis_evidence',
  'thesis_risks',
  'catalyst_records',
  'research_debates',
  'research_versions',
  'analyst_report_versions',
]);

function serializeSnapshotValue(val: unknown): unknown {
  if (val instanceof Date) return { __wtDate: val.toISOString() };
  if (Array.isArray(val)) return val.map(serializeSnapshotValue);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeSnapshotValue(v);
    }
    return out;
  }
  return val;
}

function deserializeSnapshotValue(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(deserializeSnapshotValue);
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.__wtDate === 'string' && Object.keys(obj).length === 1) {
      return new Date(obj.__wtDate);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = deserializeSnapshotValue(v);
    }
    return out;
  }
  return val;
}

let persistTimer: NodeJS.Timeout | null = null;

function writeMockDbSnapshotSync(): boolean {
  if (IS_TEST_RUNTIME) return false;
  try {
    const store = global._mockSqlTables;
    if (!store) return false;
    const payload: Record<string, unknown[]> = {};
    for (const tbl of PERSISTED_TABLES) {
      const rows = store.get(tbl);
      if (rows && rows.length > 0) {
        payload[tbl] = rows.map((r) => serializeSnapshotValue(r));
      }
    }
    fs.mkdirSync(path.dirname(MOCK_DB_SNAPSHOT_PATH), { recursive: true });
    const tmp = `${MOCK_DB_SNAPSHOT_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmp, MOCK_DB_SNAPSHOT_PATH);
    return true;
  } catch (err) {
    console.warn('mockDb snapshot save warning:', err instanceof Error ? err.message : err);
    return false;
  }
}

export function flushMockDbSnapshotNow(): boolean {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  return writeMockDbSnapshotSync();
}

function scheduleSnapshotSave(tableName: string): void {
  if (IS_TEST_RUNTIME || !PERSISTED_TABLES.has(tableName)) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    writeMockDbSnapshotSync();
  }, 150);
}

interface TableMeta {
  tableName: string;
  columns: Record<string, any>;
  colNameToJsKey: Map<string, string>;
}

const tableMetaCache = new WeakMap<object, TableMeta>();

function getMeta(table: Table): TableMeta {
  let meta = tableMetaCache.get(table);
  if (!meta) {
    const tableName = getTableName(table);
    const columns = getTableColumns(table) as Record<string, any>;
    const colNameToJsKey = new Map<string, string>();
    for (const [jsKey, col] of Object.entries(columns)) {
      colNameToJsKey.set(col.name, jsKey);
    }
    meta = { tableName, columns, colNameToJsKey };
    tableMetaCache.set(table, meta);
  }
  return meta;
}

const UNIQUE_KEY_GROUPS: Record<string, string[][]> = {
  users: [['id'], ['uid']],
  user_settings: [['id'], ['userId']],
  user_preferences: [['id'], ['userId']],
  user_secrets: [['id'], ['userId', 'providerCode']],
  exchanges: [['id'], ['code']],
  sectors: [['id'], ['code']],
  industries: [['id'], ['code']],
  assets: [['id'], ['symbol']],
  asset_identifiers: [['id'], ['scheme', 'value']],
  asset_metadata: [['id'], ['assetId']],
  trading_calendars: [['id'], ['exchangeId', 'tradeDate']],
  portfolio_assets: [['id'], ['portfolioId', 'assetId']],
  holdings_snapshots: [['id'], ['portfolioId', 'assetId', 'snapshotDate']],
  portfolio_snapshots: [['id'], ['portfolioId', 'snapshotDate']],
  market_prices: [['id'], ['assetId', 'priceDate']],
  intraday_prices: [['id'], ['assetId', 'timestampUtc', 'interval']],
  market_indices: [['id'], ['symbol']],
  index_prices: [['id'], ['indexId', 'priceDate']],
  fx_rates: [['id'], ['baseCurrency', 'quoteCurrency', 'rateDate']],
  market_statistics: [['id'], ['assetId', 'statDate']],
  company_profiles: [['id'], ['assetId']],
  shareholders: [['id'], ['assetId', 'holderName', 'asOfDate']],
  corporate_actions: [['id'], ['assetId', 'actionType', 'effectiveDate']],
  stock_splits: [['id'], ['assetId', 'effectiveDate']],
  financial_periods: [['id'], ['fiscalYear', 'fiscalQuarter', 'periodType']],
  financial_statements: [['id'], ['assetId', 'periodId', 'statementType']],
  financial_statement_items: [['id'], ['statementId', 'lineCode']],
  financial_ratios: [['id'], ['assetId', 'periodId']],
  dividends: [['id'], ['assetId', 'exDate', 'dividendType']],
  watchlist_items: [['id'], ['watchlistId', 'assetId']],
  portfolio_targets: [['id'], ['portfolioId', 'assetId']],
  benchmark_definitions: [['id'], ['symbol']],
  backtest_metrics: [['id'], ['runId']],
  backtest_equity_curves: [['id'], ['runId', 'curveDate']],
  data_providers: [['id'], ['code']],
  provider_mappings: [['id'], ['providerId', 'assetId']],
  market_data_sources: [['id'], ['code']],
  market_instruments: [['id'], ['assetId'], ['symbol']],
  market_bars: [['id'], ['instrumentId', 'timeframe', 'barTimestamp']],
  quant_strategies: [['id'], ['userId', 'slug']],
  strategy_parameters: [['id'], ['quantStrategyId', 'paramKey']],
  strategy_rules: [['id']],
  backtest_configs: [['id']],
  optimization_runs: [['id']],
  walk_forward_runs: [['id']],
  monte_carlo_runs: [['id']],
  portfolio_allocations: [['id']],
  broker_flow_records: [['id'], ['userId', 'symbol', 'tradeDate', 'brokerCode']],
  order_flow_snapshots: [['id']],
  catalyst_news_entries: [['id']],
  smart_money_reports: [['id']],
  audit_runs: [['id']],
  audit_module_results: [['id'], ['runId', 'moduleKey']],
  audit_findings: [['id']],
  audit_test_cases: [['id']],
  digital_twins: [['id'], ['userId', 'entityType', 'entityId']],
  digital_twin_snapshots: [['id'], ['twinId', 'version']],
  digital_twin_scenarios: [['id']],
  knowledge_nodes: [['id'], ['userId', 'nodeKey']],
  knowledge_edges: [['id'], ['userId', 'edgeKey']],
  research_workflows: [['id']],
  research_executions: [['id']],
  investment_decisions: [['id']],
  decision_revisions: [['id']],
  surveillance_thresholds: [['id'], ['userId', 'metricCode']],
  surveillance_alerts: [['id']],
  model_registry_entries: [['id'], ['userId', 'modelId']],
  institutional_report_runs: [['id']],
  learning_feedback_items: [['id']],
  intelligence_pipeline_runs: [['id']],
  data_sources: [['id'], ['sourceCode']],
  dataset_registry: [['id'], ['datasetCode']],
  dataset_versions: [['id'], ['datasetId', 'versionNumber']],
  data_ingestion_jobs: [['id']],
  data_quality_rules: [['id'], ['ruleCode']],
  data_quality_results: [['id']],
  data_reconciliation_runs: [['id']],
  data_point_in_time_versions: [['id'], ['datasetCode', 'entityKey', 'periodKey', 'version']],
  data_revision_history: [['id']],
  data_lineage_records: [['id'], ['lineageCode']],
  corporate_action_adjustments: [['id']],
  data_access_policies: [['id'], ['policyCode']],
  backup_records: [['id'], ['backupCode']],
  recovery_test_records: [['id']],
  research_workspaces: [['id'], ['userId', 'symbol']],
  research_sections: [['id'], ['workspaceId', 'sectionKey']],
  company_research_snapshots: [['id']],
  business_model_assessments: [['id'], ['workspaceId']],
  segment_analysis: [['id']],
  fundamental_scores: [['id']],
  valuation_model_runs: [['id']],
  thesis_evidence: [['id']],
  thesis_risks: [['id']],
  catalyst_records: [['id']],
  research_debates: [['id']],
  research_versions: [['id'], ['workspaceId', 'versionNumber']],
  analyst_report_versions: [['id']],
};

declare global {
  var _mockSqlTables: Map<string, Row[]> | undefined;
  var _mockSqlSnapshotLoaded: boolean | undefined;
}

function getStore(): Map<string, Row[]> {
  if (!global._mockSqlTables) {
    global._mockSqlTables = new Map<string, Row[]>();
  }
  if (!global._mockSqlSnapshotLoaded && !IS_TEST_RUNTIME) {
    global._mockSqlSnapshotLoaded = true;
    try {
      if (fs.existsSync(MOCK_DB_SNAPSHOT_PATH)) {
        const raw = JSON.parse(fs.readFileSync(MOCK_DB_SNAPSHOT_PATH, 'utf8')) as Record<string, unknown[]>;
        for (const [tbl, rows] of Object.entries(raw)) {
          if (Array.isArray(rows)) {
            global._mockSqlTables.set(
              tbl,
              rows.map((r) => deserializeSnapshotValue(r) as Row)
            );
          }
        }
        // Guard against legacy snapshots that persisted transactions/statements without master assets
        const loadedAssets = global._mockSqlTables.get('assets') ?? [];
        const validAssetIds = new Set(loadedAssets.map((a) => String(a.id)));
        const loadedTxs = global._mockSqlTables.get('transactions') ?? [];
        const hasOrphanedTxAsset = loadedTxs.some(
          (t) => t.assetId !== null && t.assetId !== undefined && !validAssetIds.has(String(t.assetId))
        );
        const hasOrphanedFinancials =
          loadedAssets.length === 0 &&
          ((global._mockSqlTables.get('financial_statements')?.length ?? 0) > 0 ||
            (global._mockSqlTables.get('portfolio_targets')?.length ?? 0) > 0 ||
            (global._mockSqlTables.get('watchlist_items')?.length ?? 0) > 0);
        if (hasOrphanedTxAsset || hasOrphanedFinancials) {
          console.warn('mockDb snapshot has orphaned asset references; clearing for clean re-seed.');
          global._mockSqlTables.clear();
          try {
            fs.unlinkSync(MOCK_DB_SNAPSHOT_PATH);
          } catch {
            // ignore unlink error
          }
        }
      }
    } catch (err) {
      console.warn('mockDb snapshot load warning:', err instanceof Error ? err.message : err);
    }
  }
  return global._mockSqlTables;
}

function getTableRows(tableName: string): Row[] {
  const store = getStore();
  let rows = store.get(tableName);
  if (!rows) {
    rows = [];
    store.set(tableName, rows);
  }
  return rows;
}

function cloneValue<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return new Date(val.getTime()) as unknown as T;
  if (Array.isArray(val)) return val.map((item) => cloneValue(item)) as unknown as T;
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = cloneValue(v);
    }
    return out as unknown as T;
  }
  return val;
}

function normalizeColumnValue(col: any, val: unknown): unknown {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (col.columnType === 'PgTimestamp') {
    if (val instanceof Date) return val;
    if (typeof val === 'string' || typeof val === 'number') return new Date(val);
  }
  return cloneValue(val);
}

function applyRowDefaults(table: Table, input: Row): Row {
  const meta = getMeta(table);
  const out: Row = {};
  for (const [jsKey, col] of Object.entries(meta.columns)) {
    const raw = input[jsKey];
    if (raw !== undefined) {
      out[jsKey] = normalizeColumnValue(col, raw);
    } else if (col.columnType === 'PgUUID' && col.primary && col.hasDefault) {
      out[jsKey] = crypto.randomUUID();
    } else if (col.columnType === 'PgTimestamp' && col.hasDefault) {
      out[jsKey] = new Date();
    } else if (col.hasDefault && col.default !== undefined && !(col.default instanceof SQL)) {
      out[jsKey] = cloneValue(col.default);
    } else {
      out[jsKey] = null;
    }
  }
  return out;
}

function isColumnObj(x: unknown): x is { table: Table; name: string } {
  return Boolean(x && typeof x === 'object' && 'table' in x && 'name' in x && is((x as any).table, Table));
}

function getChunkSqlText(chunk: unknown): string {
  if (!chunk || typeof chunk !== 'object') return '';
  if (Array.isArray((chunk as any).value)) {
    return (chunk as any).value.join('');
  }
  return '';
}

function unwrapParam(chunk: unknown): unknown {
  if (chunk && typeof chunk === 'object' && 'value' in chunk && (chunk as any).constructor?.name === 'Param') {
    return (chunk as any).value;
  }
  return chunk;
}

function readColumnFromContext(col: { table: Table; name: string }, ctx: Map<string, Row | null>): unknown {
  const meta = getMeta(col.table);
  const row = ctx.get(meta.tableName);
  if (!row) return undefined;
  const jsKey = meta.colNameToJsKey.get(col.name);
  if (!jsKey) return undefined;
  return row[jsKey];
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Date && typeof b === 'string') return a.getTime() === new Date(b).getTime();
  if (typeof a === 'string' && b instanceof Date) return new Date(a).getTime() === b.getTime();
  return a === b;
}

function evaluateSqlPredicate(cond: unknown, ctx: Map<string, Row | null>): boolean {
  if (!cond) return true;
  if (!(cond instanceof SQL)) return Boolean(cond);

  const chunks = (cond as any).queryChunks as unknown[];
  if (!chunks || chunks.length === 0) return true;

  // Compound logical SQL (and(...) / or(...))
  const nestedSqlIndices: number[] = [];
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i] instanceof SQL) {
      nestedSqlIndices.push(i);
    }
  }
  if (nestedSqlIndices.length > 0) {
    const joinedText = chunks
      .map((c) => (c instanceof SQL ? '' : getChunkSqlText(c).toLowerCase()))
      .join(' ');
    if (joinedText.includes(' or ')) {
      return nestedSqlIndices.some((idx) => evaluateSqlPredicate(chunks[idx], ctx));
    }
    return nestedSqlIndices.every((idx) => evaluateSqlPredicate(chunks[idx], ctx));
  }

  // Leaf predicate: eq, isNull, inArray
  const fullText = chunks.map(getChunkSqlText).join(' ').toLowerCase();
  const colChunks = chunks.filter(isColumnObj);

  if (fullText.includes(' is null') && colChunks.length === 1) {
    const val = readColumnFromContext(colChunks[0], ctx);
    return val === null || val === undefined;
  }

  if (fullText.includes(' is not null') && colChunks.length === 1) {
    const val = readColumnFromContext(colChunks[0], ctx);
    return val !== null && val !== undefined;
  }

  if (fullText.includes(' in ') && colChunks.length === 1) {
    const targetVal = readColumnFromContext(colChunks[0], ctx);
    const arrChunk = chunks.find((c) => Array.isArray(c) || (c && typeof c === 'object' && (c as any).constructor?.name === 'Param' && Array.isArray((c as any).value)));
    const rawArr = Array.isArray(arrChunk) ? arrChunk : unwrapParam(arrChunk);
    if (!Array.isArray(rawArr) || rawArr.length === 0) return false;
    return rawArr.some((item) => {
      const v = unwrapParam(item);
      return valuesEqual(targetVal, v);
    });
  }

  if (
    fullText.includes(' <= ') ||
    fullText.includes(' >= ') ||
    fullText.includes(' < ') ||
    fullText.includes(' > ') ||
    fullText.includes(' != ') ||
    fullText.includes(' <> ') ||
    fullText.includes(' = ')
  ) {
    let leftVal: unknown;
    let rightVal: unknown;
    if (colChunks.length === 2) {
      leftVal = readColumnFromContext(colChunks[0], ctx);
      rightVal = readColumnFromContext(colChunks[1], ctx);
      if (leftVal === undefined || leftVal === null || rightVal === undefined || rightVal === null) return false;
    } else if (colChunks.length === 1) {
      leftVal = readColumnFromContext(colChunks[0], ctx);
      const paramChunk = chunks.find((c) => c && typeof c === 'object' && (c as any).constructor?.name === 'Param');
      rightVal = unwrapParam(paramChunk);
    } else {
      return true;
    }

    if (fullText.includes(' <= ')) return compareValues(leftVal, rightVal) <= 0;
    if (fullText.includes(' >= ')) return compareValues(leftVal, rightVal) >= 0;
    if (fullText.includes(' != ') || fullText.includes(' <> ')) return !valuesEqual(leftVal, rightVal);
    if (fullText.includes(' < ')) return compareValues(leftVal, rightVal) < 0;
    if (fullText.includes(' > ')) return compareValues(leftVal, rightVal) > 0;
    if (fullText.includes(' = ')) return valuesEqual(leftVal, rightVal);
  }

  return true;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a);
  const sb = String(b);
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

function sortContexts(contexts: Array<Map<string, Row | null>>, orderClauses: unknown[]) {
  if (!orderClauses.length) return contexts;
  const specs = orderClauses
    .map((clause) => {
      if (!(clause instanceof SQL)) return null;
      const chunks = (clause as any).queryChunks as unknown[];
      const col = chunks.find(isColumnObj);
      if (!col) return null;
      const text = chunks.map(getChunkSqlText).join(' ').toLowerCase();
      const dir = text.includes(' desc') ? -1 : 1;
      return { col, dir };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  if (!specs.length) return contexts;
  return [...contexts].sort((ctxA, ctxB) => {
    for (const { col, dir } of specs) {
      const va = readColumnFromContext(col, ctxA);
      const vb = readColumnFromContext(col, ctxB);
      const cmp = compareValues(va, vb);
      if (cmp !== 0) return cmp * dir;
    }
    return 0;
  });
}

function projectRow(
  projection: Record<string, unknown> | undefined,
  baseTableName: string,
  ctx: Map<string, Row | null>
): Row {
  if (!projection) {
    return cloneValue(ctx.get(baseTableName) ?? {});
  }
  const out: Row = {};
  for (const [key, sel] of Object.entries(projection)) {
    if (is(sel, Table)) {
      const tblName = getTableName(sel);
      const row = ctx.get(tblName);
      out[key] = row ? cloneValue(row) : null;
    } else if (isColumnObj(sel)) {
      const val = readColumnFromContext(sel, ctx);
      out[key] = val !== undefined ? cloneValue(val) : null;
    } else {
      out[key] = null;
    }
  }
  return out;
}

class MockSelectBuilder {
  private projection?: Record<string, unknown>;
  private distinct: boolean;
  private baseTable!: Table;
  private joins: Array<{ type: 'left' | 'inner'; table: Table; on: unknown }> = [];
  private whereCond: unknown = null;
  private orderClauses: unknown[] = [];
  private limitCount: number | null = null;

  constructor(projection?: Record<string, unknown>, distinct = false) {
    this.projection = projection;
    this.distinct = distinct;
  }

  from(table: Table) {
    this.baseTable = table;
    return this;
  }

  leftJoin(table: Table, on: unknown) {
    this.joins.push({ type: 'left', table, on });
    return this;
  }

  innerJoin(table: Table, on: unknown) {
    this.joins.push({ type: 'inner', table, on });
    return this;
  }

  where(cond: unknown) {
    this.whereCond = cond;
    return this;
  }

  orderBy(...clauses: unknown[]) {
    this.orderClauses = clauses;
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  private execute(): Row[] {
    const baseMeta = getMeta(this.baseTable);
    const baseRows = getTableRows(baseMeta.tableName);

    let contexts: Array<Map<string, Row | null>> = baseRows.map((row) => {
      const m = new Map<string, Row | null>();
      m.set(baseMeta.tableName, row);
      return m;
    });

    for (const join of this.joins) {
      const joinMeta = getMeta(join.table);
      const joinRows = getTableRows(joinMeta.tableName);
      const nextContexts: Array<Map<string, Row | null>> = [];

      // Try hash-indexing simple eq(col1, col2) joins for O(N) performance
      let hashPair: { leftCol: { table: Table; name: string }; rightCol: { table: Table; name: string } } | null = null;
      if (join.on instanceof SQL) {
        const chunks = (join.on as any).queryChunks as unknown[];
        const fullTxt = chunks.map(getChunkSqlText).join(' ').toLowerCase();
        const cols = chunks.filter(isColumnObj);
        if (fullTxt.includes(' = ') && cols.length === 2) {
          const [c0, c1] = cols;
          if (getTableName(c0.table) === joinMeta.tableName && getTableName(c1.table) !== joinMeta.tableName) {
            hashPair = { leftCol: c1, rightCol: c0 };
          } else if (getTableName(c1.table) === joinMeta.tableName && getTableName(c0.table) !== joinMeta.tableName) {
            hashPair = { leftCol: c0, rightCol: c1 };
          }
        }
      }

      if (hashPair) {
        const rightJsKey = joinMeta.colNameToJsKey.get(hashPair.rightCol.name);
        const index = new Map<unknown, Row[]>();
        if (rightJsKey) {
          for (const jRow of joinRows) {
            const k = jRow[rightJsKey];
            if (k === null || k === undefined) continue;
            const normK = k instanceof Date ? k.getTime() : k;
            let bucket = index.get(normK);
            if (!bucket) {
              bucket = [];
              index.set(normK, bucket);
            }
            bucket.push(jRow);
          }
        }

        for (const ctx of contexts) {
          const leftVal = readColumnFromContext(hashPair.leftCol, ctx);
          const normLeft = leftVal instanceof Date ? leftVal.getTime() : leftVal;
          const matches = leftVal !== null && leftVal !== undefined ? index.get(normLeft) ?? [] : [];
          if (matches.length > 0) {
            for (const jRow of matches) {
              const candidate = new Map(ctx);
              candidate.set(joinMeta.tableName, jRow);
              nextContexts.push(candidate);
            }
          } else if (join.type === 'left') {
            const candidate = new Map(ctx);
            candidate.set(joinMeta.tableName, null);
            nextContexts.push(candidate);
          }
        }
      } else {
        for (const ctx of contexts) {
          let matchedAny = false;
          for (const jRow of joinRows) {
            const candidate = new Map(ctx);
            candidate.set(joinMeta.tableName, jRow);
            if (evaluateSqlPredicate(join.on, candidate)) {
              nextContexts.push(candidate);
              matchedAny = true;
            }
          }
          if (!matchedAny && join.type === 'left') {
            const candidate = new Map(ctx);
            candidate.set(joinMeta.tableName, null);
            nextContexts.push(candidate);
          }
        }
      }
      contexts = nextContexts;
    }

    if (this.whereCond) {
      contexts = contexts.filter((ctx) => evaluateSqlPredicate(this.whereCond, ctx));
    }

    if (this.orderClauses.length > 0) {
      contexts = sortContexts(contexts, this.orderClauses);
    }

    let result = contexts.map((ctx) => projectRow(this.projection, baseMeta.tableName, ctx));

    if (this.distinct) {
      const seen = new Set<string>();
      result = result.filter((r) => {
        const key = JSON.stringify(r);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    if (this.limitCount !== null) {
      result = result.slice(0, this.limitCount);
    }

    return result;
  }

  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

class MockInsertBuilder {
  private table: Table;
  private rowsToInsert: Row[] = [];
  private conflictMode: 'none' | 'nothing' | 'update' = 'none';
  private conflictTarget: unknown = null;
  private conflictSet: Record<string, unknown> = {};
  private shouldReturn = false;

  constructor(table: Table) {
    this.table = table;
  }

  values(vals: Row | Row[]) {
    this.rowsToInsert = Array.isArray(vals) ? vals : [vals];
    return this;
  }

  onConflictDoNothing() {
    this.conflictMode = 'nothing';
    return this;
  }

  onConflictDoUpdate(opts: { target: unknown; set: Record<string, unknown> }) {
    this.conflictMode = 'update';
    this.conflictTarget = opts.target;
    this.conflictSet = opts.set;
    return this;
  }

  returning() {
    this.shouldReturn = true;
    return this;
  }

  private getUniqueGroups(): string[][] {
    const meta = getMeta(this.table);
    const groups: string[][] = [...(UNIQUE_KEY_GROUPS[meta.tableName] ?? [])];
    for (const [jsKey, col] of Object.entries(meta.columns)) {
      if ((col.primary || col.isUnique) && !groups.some((g) => g.length === 1 && g[0] === jsKey)) {
        groups.push([jsKey]);
      }
    }
    return groups;
  }

  private makeGroupKey(row: Row, group: string[]): string | null {
    const parts: string[] = [];
    for (const k of group) {
      const v = row[k];
      if (v === null || v === undefined) return null;
      parts.push(v instanceof Date ? String(v.getTime()) : String(v));
    }
    return parts.join('\u0000');
  }

  private execute(): Row[] {
    const meta = getMeta(this.table);
    const storeRows = getTableRows(meta.tableName);
    const affected: Row[] = [];

    let targetJsKeys: string[] | undefined;
    if (this.conflictTarget) {
      const cols = Array.isArray(this.conflictTarget) ? this.conflictTarget : [this.conflictTarget];
      targetJsKeys = cols
        .filter(isColumnObj)
        .map((c) => meta.colNameToJsKey.get(c.name))
        .filter((k): k is string => Boolean(k));
    }

    const groups =
      this.conflictMode === 'none'
        ? []
        : targetJsKeys && targetJsKeys.length > 0
          ? [targetJsKeys]
          : this.getUniqueGroups();

    const groupMaps = groups.map((group) => {
      const map = new Map<string, Row>();
      for (const existingRow of storeRows) {
        const key = this.makeGroupKey(existingRow, group);
        if (key !== null) map.set(key, existingRow);
      }
      return { group, map };
    });

    for (const raw of this.rowsToInsert) {
      const candidate = applyRowDefaults(this.table, raw);
      let conflictRow: Row | undefined;

      for (const { group, map } of groupMaps) {
        const key = this.makeGroupKey(candidate, group);
        if (key !== null) {
          const hit = map.get(key);
          if (hit) {
            conflictRow = hit;
            break;
          }
        }
      }

      if (conflictRow) {
        if (this.conflictMode === 'nothing') {
          continue;
        }
        if (this.conflictMode === 'update') {
          for (const [jsKey, setVal] of Object.entries(this.conflictSet)) {
            if (setVal === undefined) continue;
            const col = meta.columns[jsKey];
            if (setVal instanceof SQL) {
              const txt = ((setVal as any).queryChunks as unknown[]).map(getChunkSqlText).join('');
              const match = /excluded\.([a-z0-9_]+)/i.exec(txt);
              if (match) {
                const srcJsKey = meta.colNameToJsKey.get(match[1]);
                if (srcJsKey && candidate[srcJsKey] !== undefined) {
                  conflictRow[jsKey] = cloneValue(candidate[srcJsKey]);
                }
              }
            } else if (col) {
              conflictRow[jsKey] = normalizeColumnValue(col, setVal);
            } else {
              conflictRow[jsKey] = cloneValue(setVal);
            }
          }
          affected.push(this.shouldReturn ? cloneValue(conflictRow) : conflictRow);
          continue;
        }
      }

      storeRows.push(candidate);
      for (const { group, map } of groupMaps) {
        const key = this.makeGroupKey(candidate, group);
        if (key !== null) map.set(key, candidate);
      }
      if (this.shouldReturn) {
        affected.push(cloneValue(candidate));
      }
    }

    if (this.rowsToInsert.length > 0) {
      scheduleSnapshotSave(meta.tableName);
    }
    return this.shouldReturn ? affected : [];
  }

  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

class MockUpdateBuilder {
  private table: Table;
  private patch: Record<string, unknown> = {};
  private whereCond: unknown = null;
  private shouldReturn = false;

  constructor(table: Table) {
    this.table = table;
  }

  set(values: Record<string, unknown>) {
    this.patch = values;
    return this;
  }

  where(cond: unknown) {
    this.whereCond = cond;
    return this;
  }

  returning() {
    this.shouldReturn = true;
    return this;
  }

  private execute(): Row[] {
    const meta = getMeta(this.table);
    const storeRows = getTableRows(meta.tableName);
    const updated: Row[] = [];

    for (const row of storeRows) {
      const ctx = new Map<string, Row | null>([[meta.tableName, row]]);
      if (!this.whereCond || evaluateSqlPredicate(this.whereCond, ctx)) {
        for (const [jsKey, val] of Object.entries(this.patch)) {
          if (val === undefined) continue;
          const col = meta.columns[jsKey];
          row[jsKey] = col ? normalizeColumnValue(col, val) : cloneValue(val);
        }
        updated.push(cloneValue(row));
      }
    }

    if (updated.length > 0) {
      scheduleSnapshotSave(meta.tableName);
    }
    return this.shouldReturn ? updated : [];
  }

  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

class MockDeleteBuilder {
  private table: Table;
  private whereCond: unknown = null;

  constructor(table: Table) {
    this.table = table;
  }

  where(cond: unknown) {
    this.whereCond = cond;
    return this;
  }

  private execute(): Row[] {
    const meta = getMeta(this.table);
    const storeRows = getTableRows(meta.tableName);
    const remaining: Row[] = [];
    const deleted: Row[] = [];

    for (const row of storeRows) {
      const ctx = new Map<string, Row | null>([[meta.tableName, row]]);
      if (!this.whereCond || evaluateSqlPredicate(this.whereCond, ctx)) {
        deleted.push(row);
      } else {
        remaining.push(row);
      }
    }

    getStore().set(meta.tableName, remaining);
    if (deleted.length > 0) {
      scheduleSnapshotSave(meta.tableName);
    }
    return deleted;
  }

  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

function flattenSqlText(sqlObj: unknown): string {
  if (!sqlObj || typeof sqlObj !== 'object') return String(sqlObj ?? '');
  if (sqlObj instanceof SQL) {
    return ((sqlObj as any).queryChunks as unknown[])
      .map((c) => (c instanceof SQL ? flattenSqlText(c) : getChunkSqlText(c)))
      .join(' ');
  }
  return '';
}

function executeRawSql(sqlObj: unknown): { rows: Row[] } {
  const text = flattenSqlText(sqlObj);

  // 1. Freshness check on market_indices + index_prices
  if (text.includes('FROM market_indices mi')) {
    const idxRows = getTableRows('market_indices');
    const ipRows = getTableRows('index_prices');
    const rows = idxRows.map((mi) => {
      const matching = ipRows
        .filter((ip) => ip.indexId === mi.id)
        .sort((a, b) => compareValues(b.priceDate, a.priceDate));
      const latest = matching[0];
      return {
        symbol: mi.symbol,
        source_provider: latest?.sourceProvider ?? null,
        fetched_at: latest?.fetchedAt ? (latest.fetchedAt instanceof Date ? latest.fetchedAt.toISOString() : String(latest.fetchedAt)) : null,
        price_date: latest?.priceDate ?? null,
      };
    });
    return { rows };
  }

  // 2. Baseline price check count
  if (text.includes('IDX_REFERENCE_BASELINE') && text.includes('COUNT(*)')) {
    const mpRows = getTableRows('market_prices');
    const latestByAsset = new Map<string, Row>();
    for (const r of mpRows) {
      const aid = String(r.assetId);
      const prev = latestByAsset.get(aid);
      if (!prev || compareValues(r.priceDate, prev.priceDate) > 0) {
        latestByAsset.set(aid, r);
      }
    }
    let cnt = 0;
    for (const r of latestByAsset.values()) {
      if (r.sourceProvider === 'IDX_REFERENCE_BASELINE') cnt++;
    }
    return { rows: [{ cnt }] };
  }

  // 3. Latest prices map across all assets
  if (text.includes('FROM market_prices mp') && text.includes('JOIN assets a')) {
    const assetRows = getTableRows('assets');
    const assetById = new Map(assetRows.map((a) => [String(a.id), a]));
    const mpRows = getTableRows('market_prices');
    const byAsset = new Map<string, Row[]>();
    for (const mp of mpRows) {
      const aid = String(mp.assetId);
      let arr = byAsset.get(aid);
      if (!arr) {
        arr = [];
        byAsset.set(aid, arr);
      }
      arr.push(mp);
    }

    const out: Row[] = [];
    for (const [aid, bars] of byAsset.entries()) {
      const asset = assetById.get(aid);
      if (!asset) continue;
      bars.sort((a, b) => compareValues(b.priceDate, a.priceDate));
      const r1 = bars[0];
      const r2 = bars[1] ?? r1;
      out.push({
        symbol: asset.symbol,
        close: Number(r1.close),
        prev_close: Number(r2.close),
        price_date: r1.priceDate,
        source_provider: r1.sourceProvider,
        fetched_at: r1.fetchedAt instanceof Date ? r1.fetchedAt.toISOString() : String(r1.fetchedAt),
        volume: Number(r1.volume),
      });
    }
    return { rows: out };
  }

  return { rows: [] };
}

export const mockPool = {
  query: async (_sql: string) => ({ rows: [{ ok: 1 }] }),
  on: () => mockPool,
};

const mockDbCore = {
  select(projection?: Record<string, unknown>) {
    return new MockSelectBuilder(projection, false);
  },
  selectDistinct(projection?: Record<string, unknown>) {
    return new MockSelectBuilder(projection, true);
  },
  insert(table: Table) {
    return new MockInsertBuilder(table);
  },
  update(table: Table) {
    return new MockUpdateBuilder(table);
  },
  delete(table: Table) {
    return new MockDeleteBuilder(table);
  },
  async execute(sqlObj: unknown) {
    return executeRawSql(sqlObj);
  },
};

export const mockDb = {
  ...mockDbCore,
  async transaction<T>(fn: (tx: typeof mockDbCore) => Promise<T>): Promise<T> {
    return fn(mockDbCore);
  },
};
