import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { resolveDatabaseBackend } from './src/db/index.ts';
import { rateLimit } from './src/middleware/auth.ts';
import { healthRouter } from './src/server/routes/health.ts';
import { marketRouter } from './src/server/routes/market.ts';
import { portfolioRouter } from './src/server/routes/portfolio.ts';
import { quantRouter, warmDailyBriefCache } from './src/server/routes/quant.ts';
import { quantV1Router } from './src/server/routes/quantV1.ts';
import { ensureLivePricesFresh } from './src/services/marketData/syncService.ts';
import { registerNotificationSocketServer } from './src/server/services/portfolioAlertEngine.ts';

async function startServer() {
  await resolveDatabaseBackend();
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

  app.use('/api', healthRouter);

  app.use('/api', rateLimit(180, 60_000));
  app.use('/api/v1', quantV1Router);
  app.use('/api/market', marketRouter);
  app.use('/api', portfolioRouter);
  app.use('/api', quantRouter);

  // Structured JSON 404 for unknown API routes (matches /api, /api/, and /api/*)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint API tidak ditemukan.' });
  });

  // Ensure unexpected Express errors on /api/* always return JSON instead of default HTML
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled /api error:', err);
    if (res.headersSent) return;
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Terjadi kesalahan internal server.',
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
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

  registerNotificationSocketServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`WealthTerminal server listening on http://0.0.0.0:${PORT}`);
    // Trigger initial non-blocking live IDX market synchronization on startup
    ensureLivePricesFresh()
      .then(() => warmDailyBriefCache())
      .catch((err) => {
        console.warn('Initial live market/brief warm-up failed:', err instanceof Error ? err.message : err);
      });
  });
}

startServer().catch((err) => {
  console.error('Failed to start WealthTerminal server:', err);
  process.exit(1);
});
