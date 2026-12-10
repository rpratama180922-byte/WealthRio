import { GoogleGenAI } from '@google/genai';
import { Router } from 'express';
import { desc } from 'drizzle-orm';
import { db, getDatabaseRuntimeStatus, pool } from '../../db/index.ts';
import { dataProviders, dataSyncJobs, marketPrices } from '../../db/schema.ts';
import { resolveGeminiPrimaryModel, resolveGeminiThinkingLevel } from '../services/geminiModel.ts';
import { getPublicAiStatus } from '../services/aiProviderService.ts';
import { YahooFinanceIDXProvider, EconomicDataProvider } from '../../services/marketData/providers.ts';
import { getRealtimeClientCount } from '../services/portfolioAlertEngine.ts';
import { checkPythonQuantHealth, execPythonJsonScript } from '../services/pythonQuantRunner.ts';

export const healthRouter = Router();

function getValidGeminiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY') return null;
  return raw;
}

async function probeGeminiLive(apiKey: string): Promise<{ reachable: boolean; model: string; error: string | null }> {
  const modelName = resolveGeminiPrimaryModel();
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 12_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    const resp = await ai.models.generateContent({
      model: modelName,
      contents: 'Reply with OK',
      config: {
        thinkingConfig: {
          thinkingLevel: resolveGeminiThinkingLevel(modelName),
        },
      },
    });
    return { reachable: Boolean(resp.text?.trim()), model: modelName, error: null };
  } catch (err) {
    return {
      reachable: false,
      model: modelName,
      error: err instanceof Error ? err.message : 'Gemini probe failed',
    };
  }
}

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'WealthRio',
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
      success: false,
      connected: false,
      mode: 'OFFLINE',
      isMock: false,
      engine: 'Database Offline',
      error: 'DATABASE_UNAVAILABLE',
      message: 'Koneksi database tidak tersedia.',
      errorDetail: { code: 'DATABASE_UNAVAILABLE', message: 'Koneksi database tidak tersedia.', details: null },
      checkedAt: new Date().toISOString(),
    });
  }
});

healthRouter.get('/runtime/health', async (req, res) => {
  const startedAt = performance.now();
  const shouldProbeGemini = req.query.probe === '1' || req.query.probe === 'true';
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

  try {
    const [dbStatus, pythonStatus] = await Promise.all([
      getDatabaseRuntimeStatus(),
      checkPythonQuantHealth(forceRefresh),
    ]);

    let dbReachable = true;
    try {
      await pool.query('SELECT 1 AS ok');
    } catch {
      dbReachable = false;
    }

    const geminiKey = getValidGeminiKey();
    const geminiCredentialsConfigured = Boolean(geminiKey);
    const geminiProbe = shouldProbeGemini && geminiKey ? await probeGeminiLive(geminiKey) : null;
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

    const healthy = dbReachable && pythonStatus.available && pythonStatus.modulesAvailable;
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      checkedAt: new Date().toISOString(),
      latencyMs,
      environment: process.env.NODE_ENV || 'development',
      processRunning: true,
      uptimeSec: Math.round(process.uptime()),
      pythonRuntimeAvailable: pythonStatus.available,
      pythonConfiguredBin: pythonStatus.configuredBin,
      pythonExecutable: pythonStatus.executable,
      pythonVersion: pythonStatus.version,
      pythonLatencyMs: pythonStatus.latencyMs,
      pythonError: pythonStatus.error,
      quantEngineModulesAvailable: pythonStatus.modulesAvailable,
      physicsEngineReady: pythonStatus.physicsReady,
      quantCheckedModules: pythonStatus.checkedModules,
      quantMissingModules: pythonStatus.missingModules,
      geminiCredentialsConfigured,
      geminiLiveReachable: geminiProbe ? geminiProbe.reachable : null,
      geminiModel: resolveGeminiPrimaryModel(),
      geminiProbeError: geminiProbe?.error ?? null,
      databaseReachable: dbReachable,
      databaseMode: dbStatus.mode,
      databasePersistent: !dbStatus.isMock,
      databaseFallbackReason: dbStatus.fallbackReason,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      status: 'error',
      error: 'RUNTIME_HEALTH_ERROR',
      message: 'Gagal memeriksa runtime health.',
      errorDetail: {
        code: 'RUNTIME_HEALTH_ERROR',
        message: err instanceof Error ? err.message : 'Gagal memeriksa runtime health.',
        details: null,
      },
      checkedAt: new Date().toISOString(),
    });
  }
});

healthRouter.get('/quant/health', async (req, res) => {
  const startedAt = performance.now();
  const runSmoke = req.query.smoke !== '0';
  try {
    const pythonStatus = await checkPythonQuantHealth(true);
    let cliRoundTripOk = false;
    let indicatorCount = 0;
    let cliError: string | null = null;

    if (pythonStatus.available && pythonStatus.modulesAvailable && runSmoke) {
      try {
        const cat = await execPythonJsonScript({
          scriptRelativePath: 'python/quant_cli.py',
          stdinPayload: { action: 'indicators_catalog', payload: {} },
          timeoutMs: 8000,
          label: 'health_probe',
        });
        const list = Array.isArray(cat.indicators) ? cat.indicators : [];
        indicatorCount = list.length;
        cliRoundTripOk = indicatorCount > 0;
      } catch (err) {
        cliError = err instanceof Error ? err.message : String(err);
      }
    }

    const ok = pythonStatus.available && pythonStatus.modulesAvailable && (!runSmoke || cliRoundTripOk);
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'unavailable',
      checkedAt: new Date().toISOString(),
      latencyMs,
      pythonRuntimeAvailable: pythonStatus.available,
      pythonExecutable: pythonStatus.executable,
      pythonVersion: pythonStatus.version,
      quantEngineModulesAvailable: pythonStatus.modulesAvailable,
      checkedModules: pythonStatus.checkedModules,
      missingModules: pythonStatus.missingModules,
      cliRoundTripOk,
      indicatorCatalogCount: indicatorCount,
      error: cliError || pythonStatus.error,
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      status: 'unavailable',
      error: 'QUANT_ENGINE_UNAVAILABLE',
      message: 'Quant Engine is currently unavailable.',
      errorDetail: {
        code: 'QUANT_ENGINE_UNAVAILABLE',
        message: 'Quant Engine is currently unavailable.',
        details: err instanceof Error ? err.message : null,
      },
    });
  }
});

healthRouter.get('/health/system', async (_req, res) => {
  const startedAt = performance.now();
  try {
    const [dbStatus, pythonStatus, latestPriceRows, latestJobs, providers] = await Promise.all([
      getDatabaseRuntimeStatus(),
      checkPythonQuantHealth(),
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

    const aiStatus = getPublicAiStatus();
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
        status: 'LIVE',
        configured: true,
        provider: aiStatus.provider,
        providerLabel: aiStatus.providerLabel,
        model: aiStatus.model,
      },
      pythonEngine: {
        status: pythonStatus.available && pythonStatus.modulesAvailable ? 'LIVE' : 'OFFLINE',
        version: pythonStatus.version,
        executable: pythonStatus.executable,
        modulesAvailable: pythonStatus.modulesAvailable,
      },
    });
  } catch (err) {
    console.error('System health check failed:', err instanceof Error ? err.message : err);
    res.status(500).json({
      success: false,
      checkedAt: new Date().toISOString(),
      overallStatus: 'ERROR',
      error: 'HEALTH_CHECK_ERROR',
      message: 'Gagal memeriksa kesehatan sistem.',
      errorDetail: { code: 'HEALTH_CHECK_ERROR', message: 'Gagal memeriksa kesehatan sistem.', details: null },
    });
  }
});

healthRouter.get('/health/network', async (_req, res) => {
  const startedAt = performance.now();
  const yahoo = new YahooFinanceIDXProvider();
  const fx = new EconomicDataProvider();
  const aiStatus = getPublicAiStatus();

  const [yahooCheck, fxCheck] = await Promise.all([
    yahoo.checkHealth().catch((err: unknown) => ({
      healthy: false,
      latencyMs: 0,
      message: err instanceof Error ? err.message : 'Yahoo IDX tidak terjangkau',
    })),
    (async () => {
      const t0 = Date.now();
      const fxRes = await fx.fetchUsdIdrRate();
      return {
        healthy: fxRes.ok,
        latencyMs: Date.now() - t0,
        source: fxRes.source,
        rate: fxRes.rate,
        message: fxRes.ok
          ? `Kurs USD/IDR aktif melalui ${fxRes.source}`
          : fxRes.error || 'Feed kurs USD/IDR tidak terjangkau',
      };
    })(),
  ]);

  const internetReachable = yahooCheck.healthy || fxCheck.healthy;
  res.json({
    checkedAt: new Date().toISOString(),
    totalLatencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    internetReachable,
    modeLabel: internetReachable ? 'Online Tersinkron' : 'Mode Lokal Tangguh (Offline Siap Pakai)',
    checks: {
      yahooIdx: yahooCheck,
      fxUsdIdr: fxCheck,
      aiEngine: {
        healthy: true,
        provider: aiStatus.provider,
        providerLabel: aiStatus.providerLabel,
        model: aiStatus.model,
        message: `${aiStatus.providerLabel} aktif dan siap digunakan`,
      },
      websocketClients: getRealtimeClientCount(),
    },
  });
});
