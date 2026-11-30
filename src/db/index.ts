import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { mockDb, mockPool } from './mockDb.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const hasSqlConfig = Boolean(process.env.SQL_HOST || process.env.DATABASE_URL);

export const createPool = (): Pool => {
  if (!hasSqlConfig) {
    return mockPool as unknown as Pool;
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool(
      process.env.DATABASE_URL
        ? {
            connectionString: process.env.DATABASE_URL,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
        : {
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

let db: NodePgDatabase<typeof schema>;
if (hasSqlConfig) {
  db = drizzle(pool, { schema });
} else {
  console.warn('[AI Studio] SQL_HOST/DATABASE_URL not configured — using in-memory database fallback');
  db = mockDb as unknown as NodePgDatabase<typeof schema>;
}

export { db, pool };
