import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs';

const execFileAsync = promisify(execFile);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Vary', 'Origin, X-Workspace-User, Authorization');
    next();
  });

  app.get('/api/ping', (_req, res) => {
    res.json({ ok: true, ts: new Date().toISOString() });
  });

  // Production runtime diagnostics: verifies that the deployed container can
  // import both Python entry points and reports integration configuration
  // without ever exposing secret values.
  app.get('/api/runtime/health', async (_req, res) => {
    const pythonBin = process.env.PYTHON_BIN || 'python3';
    let pythonVersion: string | null = null;
    let pythonError: string | null = null;
    try {
      const result = await execFileAsync(
        pythonBin,
        ['-c', "import sys; sys.path.insert(0, 'python'); import quant_cli, backtester; print(sys.version.split()[0])"],
        { cwd: process.cwd(), timeout: 10_000 },
      );
      pythonVersion = result.stdout.trim();
    } catch (error) {
      pythonError = error instanceof Error ? error.message : String(error);
    }

    const requiredPythonFiles = [
      'python/quant_cli.py',
      'python/backtester.py',
      'python/engine_v2.py',
      'python/analytics_v2.py',
      'python/indicators.py',
      'python/data_pipeline.py',
      'python/dsl_evaluator.py',
    ];
    const missingPythonFiles = requiredPythonFiles.filter(
      (file) => !fs.existsSync(path.resolve(process.cwd(), file)),
    );
    const pythonReady = Boolean(pythonVersion) && missingPythonFiles.length === 0;
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

    res.status(pythonReady ? 200 : 503).json({
      status: pythonReady ? 'ready' : 'degraded',
      runtime: {
        nodeVersion: process.version,
        pythonBin,
        pythonVersion,
        quantEngineReady: pythonReady,
        missingPythonFiles,
        ...(pythonError ? { pythonError } : {}),
      },
      integrations: {
        geminiConfigured,
        databaseConfigured: Boolean(process.env.DATABASE_URL?.trim()),
      },
      checkedAt: new Date().toISOString(),
    });
  });

  const apiRouter = express.Router();

  const backendReadyPromise = (async () => {
    const [
      { resolveDatabaseBackend },
      { rateLimit },
      { healthRouter },
      { marketRouter },
      { portfolioRouter },
      { simulationRouter },
      { quantRouter, warmDailyBriefCache },
      { quantV1Router },
      { ensureLivePricesFresh },
      { registerNotificationSocketServer },
    ] = await Promise.all([
      import('./src/db/index.ts'),
      import('./src/middleware/auth.ts'),
      import('./src/server/routes/health.ts'),
      import('./src/server/routes/market.ts'),
      import('./src/server/routes/portfolio.ts'),
      import('./src/server/routes/simulation.ts'),
      import('./src/server/routes/quant.ts'),
      import('./src/server/routes/quantV1.ts'),
      import('./src/services/marketData/syncService.ts'),
      import('./src/server/services/portfolioAlertEngine.ts'),
    ]);

    await resolveDatabaseBackend();

    apiRouter.use('/', healthRouter);
    apiRouter.use('/', rateLimit(360, 60_000));
    apiRouter.use('/v1', quantV1Router);
    apiRouter.use('/market', marketRouter);
    apiRouter.use('/', portfolioRouter);
    apiRouter.use('/', simulationRouter);
    apiRouter.use('/', quantRouter);

    // Structured JSON 404 for unknown API routes
    apiRouter.use((_req, res) => {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint API tidak ditemukan.' });
    });

    // Ensure unexpected Express errors on /api/* always return JSON instead of default HTML
    apiRouter.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error('Unhandled /api error:', err);
      if (res.headersSent) return;
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan internal server.',
      });
    });

    registerNotificationSocketServer(httpServer);

    ensureLivePricesFresh()
      .then(() => warmDailyBriefCache())
      .catch((err) => {
        console.warn('Initial live market/brief warm-up failed:', err instanceof Error ? err.message : err);
      });
  })();

  backendReadyPromise.catch((err) => {
    console.error('Failed during backend module initialization:', err);
  });

  app.use('/api', async (req, res, next) => {
    try {
      await backendReadyPromise;
      return apiRouter(req, res, next);
    } catch (err) {
      if (res.headersSent) return;
      return res.status(500).json({
        error: 'INITIALIZATION_ERROR',
        message: err instanceof Error ? err.message : 'Backend gagal melakukan inisialisasi.',
      });
    }
  });

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled /api boundary error:', err);
    if (res.headersSent) return;
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Terjadi kesalahan internal server.',
    });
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
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint API tidak ditemukan.' });
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml);
      }
      return res.status(404).send('Build artifacts not found.');
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`WealthTerminal server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WealthTerminal server:', err);
  process.exit(1);
});
