import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

function logStructured(level: LogLevel, event: string, meta?: Record<string, unknown>) {
  if (level === 'DEBUG' && process.env.NODE_ENV === 'production') return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ?? {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'ERROR') console.error(line);
  else if (level === 'WARN') console.warn(line);
  else console.log(line);
}

function buildErrorEnvelope(code: string, message: string, details: unknown = null) {
  return {
    success: false,
    error: code,
    message,
    errorDetail: {
      code,
      message,
      details: process.env.NODE_ENV === 'production' ? null : details,
    },
  };
}

function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return true;
  if (hostHeader) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost === hostHeader.toLowerCase()) return true;
    } catch {
      return false;
    }
  }
  const allowList = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowList.includes(origin)) return true;
  return false;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
  const PORT =
    Number(process.env.APP_PORT) ||
    (!isProd || (nginxPort > 0 && envPort === nginxPort)
      ? defaultAppPort
      : envPort || defaultAppPort);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in (err as object)) {
      return res.status(400).json(buildErrorEnvelope('INVALID_JSON', 'Payload JSON tidak valid.'));
    }
    return next(err);
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Vary', 'Origin, X-Workspace-User, Authorization');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

    const origin = req.headers.origin;
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (origin && isOriginAllowed(origin, forwardedHost)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Workspace-User, X-Workspace-Name, X-Requested-With'
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    } else if (origin) {
      logStructured('WARN', 'cors_origin_blocked', { origin, path: req.path });
      if (req.method === 'OPTIONS') {
        return res.status(403).json(buildErrorEnvelope('CORS_FORBIDDEN', 'Origin tidak diizinkan.'));
      }
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    const startMs = performance.now();
    res.on('finish', () => {
      const durationMs = Math.round(performance.now() - startMs);
      if (req.path === '/ping' && res.statusCode < 400) return;
      const lvl: LogLevel = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'DEBUG';
      logStructured(lvl, 'api_request', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs,
      });
    });

    next();
  });

  app.get('/api/ping', (_req, res) => {
    res.json({ ok: true, ts: new Date().toISOString() });
  });

  const apiRouter = express.Router();

  const backendReadyPromise = (async () => {
    const [
      { resolveDatabaseBackend, getDatabaseRuntimeStatus },
      { rateLimit },
      { healthRouter },
      { marketRouter },
      { portfolioRouter },
      { simulationRouter },
      { quantRouter, warmDailyBriefCache },
      { quantV1Router },
      { intelligenceRouter },
      { smartMoneyRouter },
      { physicsRouter },
      { auditRouter },
      { systemAtlasRouter },
      { architectureRouter },
      { dataIntelligenceRouter },
      { researchWorkbenchRouter },
      { phase2Router, experimentsRouter },
      { phase3Router },
      { securityRouter },
      { updatesRouter },
      { ensureLivePricesFresh },
      { registerNotificationSocketServer },
      { checkPythonQuantHealth },
    ] = await Promise.all([
      import('./src/db/index.ts'),
      import('./src/middleware/auth.ts'),
      import('./src/server/routes/health.ts'),
      import('./src/server/routes/market.ts'),
      import('./src/server/routes/portfolio.ts'),
      import('./src/server/routes/simulation.ts'),
      import('./src/server/routes/quant.ts'),
      import('./src/server/routes/quantV1.ts'),
      import('./src/server/routes/intelligence.ts'),
      import('./src/server/routes/smartMoney.ts'),
      import('./src/server/routes/physics.ts'),
      import('./src/server/routes/audit.ts'),
      import('./src/server/routes/systemAtlas.ts'),
      import('./src/server/routes/architecture.ts'),
      import('./src/server/routes/dataIntelligence.ts'),
      import('./src/server/routes/researchWorkbench.ts'),
      import('./src/server/routes/phase2.ts'),
      import('./src/server/routes/phase3.ts'),
      import('./src/server/routes/security.ts'),
      import('./src/server/routes/updates.ts'),
      import('./src/services/marketData/syncService.ts'),
      import('./src/server/services/portfolioAlertEngine.ts'),
      import('./src/server/services/pythonQuantRunner.ts'),
    ]);

    await resolveDatabaseBackend();
    const [dbStat, pyStat] = await Promise.all([getDatabaseRuntimeStatus(), checkPythonQuantHealth()]);
    logStructured('INFO', 'backend_initialized', {
      env: process.env.NODE_ENV || 'development',
      dbMode: dbStat.mode,
      pythonAvailable: pyStat.available,
      pythonModulesOk: pyStat.modulesAvailable,
      aiActive: true,
    });

    apiRouter.use('/', healthRouter);
    apiRouter.use('/security', securityRouter);
    apiRouter.use('/updates', updatesRouter);
    apiRouter.use('/', rateLimit(360, 60_000));
    apiRouter.use('/v1/intelligence', intelligenceRouter);
    apiRouter.use('/v1/data-center', dataIntelligenceRouter);
    apiRouter.use('/v1/research-workbench', researchWorkbenchRouter);
    apiRouter.use('/v1/phase2', phase2Router);
    apiRouter.use('/v1/experiments', experimentsRouter);
    apiRouter.use('/v1', quantV1Router);
    apiRouter.use('/smart-money', smartMoneyRouter);
    apiRouter.use('/physics', physicsRouter);
    apiRouter.use('/audit', auditRouter);
    apiRouter.use('/system-atlas', systemAtlasRouter);
    apiRouter.use('/architecture', architectureRouter);
    apiRouter.use('/market', marketRouter);
    apiRouter.use('/', portfolioRouter);
    apiRouter.use('/', simulationRouter);
    apiRouter.use('/', quantRouter);
    apiRouter.use('/', phase3Router);

    // Structured JSON 404 for unknown API routes
    apiRouter.use((_req, res) => {
      res.status(404).json(buildErrorEnvelope('NOT_FOUND', 'Endpoint API tidak ditemukan.'));
    });

    // Ensure unexpected Express errors on /api/* always return JSON instead of default HTML
    apiRouter.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
      logStructured('ERROR', 'unhandled_api_error', {
        method: req.method,
        path: req.path,
        message: err instanceof Error ? err.message : String(err),
      });
      if (res.headersSent) return;
      res
        .status(500)
        .json(
          buildErrorEnvelope(
            'INTERNAL_ERROR',
            isProd
              ? 'Terjadi kesalahan internal server.'
              : err instanceof Error
                ? err.message
                : 'Terjadi kesalahan internal server.',
            err instanceof Error ? err.stack : null
          )
        );
    });

    registerNotificationSocketServer(httpServer);

    ensureLivePricesFresh()
      .then(() => warmDailyBriefCache())
      .catch((err) => {
        logStructured('WARN', 'initial_market_warmup_failed', {
          message: err instanceof Error ? err.message : String(err),
        });
      });
  })();

  backendReadyPromise.catch((err) => {
    logStructured('ERROR', 'backend_init_failed', {
      message: err instanceof Error ? err.message : String(err),
    });
  });

  app.use('/api', async (req, res, next) => {
    try {
      await backendReadyPromise;
      return apiRouter(req, res, next);
    } catch (err) {
      if (res.headersSent) return;
      return res
        .status(500)
        .json(
          buildErrorEnvelope(
            'INITIALIZATION_ERROR',
            isProd
              ? 'Backend gagal melakukan inisialisasi.'
              : err instanceof Error
                ? err.message
                : 'Backend gagal melakukan inisialisasi.'
          )
        );
    }
  });

  app.use('/api', (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logStructured('ERROR', 'api_boundary_error', {
      method: req.method,
      path: req.path,
      message: err instanceof Error ? err.message : String(err),
    });
    if (res.headersSent) return;
    res
      .status(500)
      .json(
        buildErrorEnvelope(
          'INTERNAL_ERROR',
          isProd
            ? 'Terjadi kesalahan internal server.'
            : err instanceof Error
              ? err.message
              : 'Terjadi kesalahan internal server.'
        )
      );
  });

  const BROWSER_PYTHON_MODULES = new Set([
    'quant_cli.py',
    'engine_v2.py',
    'analytics_v2.py',
    'indicators.py',
    'data_pipeline.py',
    'dsl_evaluator.py',
    'quant_intelligence.py',
    'smart_money_lab.py',
    'physics_surge_engine.py',
    'backtester.py',
  ]);
  const pythonDir = process.env.WEALTHRIO_PYTHON_DIR
    ? path.resolve(process.env.WEALTHRIO_PYTHON_DIR)
    : path.resolve(process.cwd(), 'python');
  app.get('/python-runtime/:filename', (req, res) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!BROWSER_PYTHON_MODULES.has(filename)) {
      return res.status(404).send('Python module not found.');
    }
    const target = path.join(pythonDir, filename);
    if (!fs.existsSync(target)) {
      return res.status(404).send('Python module not found.');
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(target);
  });

  if (!isProd) {
    const vitePromise = import('vite').then(({ createServer }) =>
      createServer({
        server: { middlewareMode: true },
        appType: 'spa',
      })
    );
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    const distDir = process.env.WEALTHRIO_DIST_DIR
      ? path.resolve(process.env.WEALTHRIO_DIST_DIR)
      : path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        return res.status(404).json(buildErrorEnvelope('NOT_FOUND', 'Endpoint API tidak ditemukan.'));
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml);
      }
      return res.status(404).send('Build artifacts not found.');
    });
  }

  const HOST = process.env.APP_HOST?.trim() || '0.0.0.0';
  httpServer.listen(PORT, HOST, () => {
    logStructured('INFO', 'server_listening', {
      port: PORT,
      host: HOST,
      mode: isProd ? 'production' : 'development',
    });
  });

  const gracefulShutdown = (signal: string) => {
    logStructured('INFO', 'server_shutting_down', { signal });
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  logStructured('ERROR', 'server_startup_failed', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
