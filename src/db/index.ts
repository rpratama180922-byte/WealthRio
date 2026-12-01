import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { mockDb, mockPool } from './mockDb.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function isValidPostgresUrl(raw?: string): boolean {
  const val = raw?.trim();
  if (!val) return false;
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') return false;
    const host = parsed.hostname.trim().toLowerCase();
    const hasUnixSocket = Boolean(parsed.searchParams.get('host')?.startsWith('/'));
    if (!hasUnixSocket && (!host || host === 'base')) return false;
    return true;
  } catch {
    return false;
  }
}

const rawSqlHost = process.env.SQL_HOST?.trim() ?? '';
const hasValidSqlHost = Boolean(rawSqlHost && rawSqlHost.toLowerCase() !== 'base');
const hasValidDatabaseUrl = isValidPostgresUrl(process.env.DATABASE_URL);
const hasSqlConfig = hasValidSqlHost || hasValidDatabaseUrl;

let realPool: Pool | null = null;
let realDb: NodePgDatabase<typeof schema> | null = null;

if (hasSqlConfig) {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(
      hasValidDatabaseUrl
        ? {
            connectionString: process.env.DATABASE_URL,
            max: 10,
            connectionTimeoutMillis: 4000,
          }
        : {
            host: rawSqlHost,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            max: 10,
            connectionTimeoutMillis: 4000,
          }
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  realPool = global._postgresPool;
  realDb = drizzle(realPool, { schema });
}

let isResolved = !hasSqlConfig;
let fallbackReason: 'NO_SQL_CONFIG' | 'SCHEMA_NOT_INITIALIZED' | 'CONNECTION_UNREACHABLE' | null =
  hasSqlConfig ? null : 'NO_SQL_CONFIG';
let activeDb: NodePgDatabase<typeof schema> =
  hasSqlConfig && realDb ? realDb : (mockDb as unknown as NodePgDatabase<typeof schema>);
let activePool: Pool =
  hasSqlConfig && realPool ? realPool : (mockPool as unknown as Pool);
let resolvePromise: Promise<void> | null = null;

if (!hasSqlConfig) {
  console.warn('[AI Studio] SQL_HOST/DATABASE_URL not configured — using in-memory database fallback');
}

export async function resolveDatabaseBackend(): Promise<void> {
  if (isResolved) return;
  if (resolvePromise) return resolvePromise;

  resolvePromise = (async () => {
    if (!hasSqlConfig || !realPool || !realDb) {
      activeDb = mockDb as unknown as NodePgDatabase<typeof schema>;
      activePool = mockPool as unknown as Pool;
      fallbackReason = 'NO_SQL_CONFIG';
      isResolved = true;
      return;
    }

    try {
      const check = await realPool.query("SELECT to_regclass('public.assets') AS tbl");
      const hasAssetsTable = Boolean(check.rows?.[0]?.tbl);
      if (hasAssetsTable) {
        activeDb = realDb;
        activePool = realPool;
        fallbackReason = null;
      } else {
        console.warn(
          '[AI Studio] PostgreSQL connected but schema tables not initialized — using in-memory database fallback'
        );
        activeDb = mockDb as unknown as NodePgDatabase<typeof schema>;
        activePool = mockPool as unknown as Pool;
        fallbackReason = 'SCHEMA_NOT_INITIALIZED';
      }
    } catch (err) {
      console.warn(
        `[AI Studio] PostgreSQL unreachable (${err instanceof Error ? err.message : String(err)}) — using in-memory database fallback`
      );
      activeDb = mockDb as unknown as NodePgDatabase<typeof schema>;
      activePool = mockPool as unknown as Pool;
      fallbackReason = 'CONNECTION_UNREACHABLE';
      if (global._postgresPool === realPool) {
        global._postgresPool = undefined;
      }
      realPool.end().catch(() => {});
    } finally {
      isResolved = true;
    }
  })();

  return resolvePromise;
}

export async function getDatabaseRuntimeStatus(): Promise<{
  mode: 'POSTGRESQL' | 'MOCK_MEMORY';
  isMock: boolean;
  engineLabel: string;
  fallbackReason: string | null;
}> {
  await resolveDatabaseBackend();
  const isMock = activePool === (mockPool as unknown as Pool);
  return {
    mode: isMock ? 'MOCK_MEMORY' : 'POSTGRESQL',
    isMock,
    engineLabel: isMock ? 'In-Memory Mock Snapshot (.data)' : 'Cloud SQL PostgreSQL',
    fallbackReason,
  };
}

export const createPool = (): Pool => activePool;

const pool = new Proxy(mockPool as unknown as Pool, {
  get(_target, prop) {
    if (prop === 'query') {
      return async (...args: unknown[]) => {
        await resolveDatabaseBackend();
        return (activePool as any).query(...args);
      };
    }
    const target = activePool as any;
    const val = target[prop];
    return typeof val === 'function' ? val.bind(target) : val;
  },
});

function makeDeferredBuilder(rootMethod: string, rootArgs: unknown[]) {
  const steps: Array<{ method: string; args: unknown[] }> = [];
  const proxy: any = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          return (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolveDatabaseBackend()
              .then(() => {
                let q = (activeDb as any)[rootMethod](...rootArgs);
                for (const s of steps) {
                  q = q[s.method](...s.args);
                }
                return q;
              })
              .then(onFulfilled, onRejected);
        }
        if (prop === 'catch') {
          return (onRejected?: (e: unknown) => unknown) =>
            proxy.then(undefined, onRejected);
        }
        return (...args: unknown[]) => {
          steps.push({ method: String(prop), args });
          return proxy;
        };
      },
    }
  );
  return proxy;
}

const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_target, prop) {
    const method = String(prop);
    if (isResolved) {
      const val = (activeDb as any)[method];
      return typeof val === 'function' ? val.bind(activeDb) : val;
    }
    if (method === 'execute') {
      return async (...args: unknown[]) => {
        await resolveDatabaseBackend();
        return (activeDb as any).execute(...args);
      };
    }
    if (['select', 'selectDistinct', 'insert', 'update', 'delete'].includes(method)) {
      return (...args: unknown[]) => makeDeferredBuilder(method, args);
    }
    const val = (activeDb as any)[method];
    return typeof val === 'function' ? val.bind(activeDb) : val;
  },
});

export { db, pool };
