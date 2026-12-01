import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Router } from 'express';
import { desc } from 'drizzle-orm';
import { db, getDatabaseRuntimeStatus, pool } from '../../db/index.ts';
import { dataProviders, dataSyncJobs, marketPrices } from '../../db/schema.ts';
import { getRealtimeClientCount } from '../services/portfolioAlertEngine.ts';

const execFileAsync = promisify(execFile);

let cachedPythonInfo: { available: boolean; version: string | null; checkedAt: number } | null = null;

async function checkPythonRuntime(): Promise<{ available: boolean; version: string | null }> {
  const now = Date.now();
  if (cachedPythonInfo && now - cachedPythonInfo.checkedAt < 60_000) {
    return { available: cachedPythonInfo.available, version: cachedPythonInfo.version };
  }
  try {
    const { stdout, stderr } = await execFileAsync('python3', ['--version'], { timeout: 2500 });
    const text = (stdout || stderr || '').trim();
    cachedPythonInfo = { available: true, version: text || 'Python 3', checkedAt: now };
    return { available: true, version: cachedPythonInfo.version };
  } catch {
    cachedPythonInfo = { available: false, version: null, checkedAt: now };
    return { available: false, version: null };
  }
}

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'WealthTerminal',
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/health/db', async (_req, res) => {
  const startedAt = performance.now();
  try {
    const status = await getDatabaseRuntimeStatus();
    await pool.query('SELECT 1 AS ok');
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    res.json({
      connected: true,
      mode: status.mode,
      isMock: status.isMock,
      engine: status.engineLabel,
      fallbackReason: status.fallbackReason,
      latencyMs,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Database connectivity check failed:', err instanceof Error ? err.message : err);
    res.status(503).json({
      connected: false,
      mode: 'OFFLINE',
      isMock: false,
      engine: 'Database Offline',
      message: 'Koneksi database tidak tersedia.',
      checkedAt: new Date().toISOString(),
    });
  }
});

healthRouter.get('/health/system', async (_req, res) => {
  const startedAt = performance.now();
  try {
    const [dbStatus, pythonStatus, latestPriceRows, latestJobs, providers] = await Promise.all([
      getDatabaseRuntimeStatus(),
      checkPythonRuntime(),
      db.select({ priceDate: marketPrices.priceDate }).from(marketPrices).orderBy(desc(marketPrices.priceDate)).limit(1),
      db.select().from(dataSyncJobs).orderBy(desc(dataSyncJobs.startedAt)).limit(5),
      db.select().from(dataProviders),
    ]);

    let dbConnected = true;
    try {
      await pool.query('SELECT 1 AS ok');
    } catch {
      dbConnected = false;
    }
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

    const latestDate = latestPriceRows[0]?.priceDate ?? null;
    const daysOld = latestDate
      ? Math.max(0, Math.floor((Date.now() - new Date(`${latestDate}T00:00:00Z`).getTime()) / 86_400_000))
      : 999;

    const latestJob = latestJobs[0] ?? null;
    const marketStatus: 'LIVE' | 'DELAYED' | 'STALE' | 'OFFLINE' | 'ERROR' =
      !latestDate
        ? 'OFFLINE'
        : latestJob?.status === 'FAILED'
          ? 'ERROR'
          : daysOld <= 2
            ? 'LIVE'
            : daysOld <= 5
              ? 'DELAYED'
              : 'STALE';

    const aiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    const wsClients = getRealtimeClientCount();

    res.json({
      checkedAt: new Date().toISOString(),
      overallStatus: !dbConnected
        ? 'ERROR'
        : dbStatus.isMock
          ? 'MOCK'
          : marketStatus === 'STALE'
            ? 'DELAYED'
            : 'LIVE',
      backend: {
        status: 'LIVE',
        uptimeSec: Math.round(process.uptime()),
        latencyMs,
      },
      database: {
        status: !dbConnected ? 'OFFLINE' : dbStatus.isMock ? 'MOCK' : 'LIVE',
        mode: dbStatus.mode,
        isMock: dbStatus.isMock,
        engine: dbStatus.engineLabel,
        fallbackReason: dbStatus.fallbackReason,
        latencyMs,
      },
      marketData: {
        status: marketStatus,
        latestDate,
        daysOld,
        lastJob: latestJob
          ? {
              providerCode: latestJob.providerCode,
              jobType: latestJob.jobType,
              status: latestJob.status,
              recordsProcessed: latestJob.recordsProcessed,
              recordsRejected: latestJob.recordsRejected,
              startedAt: latestJob.startedAt,
              errorSummary: latestJob.errorSummary,
            }
          : null,
        providersCount: providers.length,
        providersHealthy: providers.filter((p) => p.healthStatus === 'HEALTHY').length,
      },
      websocket: {
        status: 'LIVE',
        connectedClients: wsClients,
      },
      ai: {
        status: aiConfigured ? 'LIVE' : 'OFFLINE',
        configured: aiConfigured,
      },
      pythonEngine: {
        status: pythonStatus.available ? 'LIVE' : 'OFFLINE',
        version: pythonStatus.version,
      },
    });
  } catch (err) {
    console.error('System health check failed:', err instanceof Error ? err.message : err);
    res.status(500).json({
      checkedAt: new Date().toISOString(),
      overallStatus: 'ERROR',
      message: 'Gagal memeriksa kesehatan sistem.',
    });
  }
});
