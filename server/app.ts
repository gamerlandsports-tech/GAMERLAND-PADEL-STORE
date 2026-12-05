import express from 'express';
import cookieParser from 'cookie-parser';
import { ensureDbReady } from './db.js';
import { attachUser } from './auth.js';
import { authRouter } from './routes/auth.js';
import { storeRouter } from './routes/store.js';
import { adminRouter } from './routes/admin.js';

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());

  // Ensure DB schema & initial seed exist before handling API requests
  app.use('/api', async (_req, _res, next) => {
    try {
      await ensureDbReady();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', (req, res, next) => {
    attachUser(req, res, next).catch(next);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/store', storeRouter);
  app.use('/api/admin', adminRouter);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'gamerland-padel-store',
      dbMode: process.env.TURSO_DATABASE_URL ? 'turso-cloud' : 'local-sqlite',
      blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    });
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API Error:', err);
    const message = err instanceof Error ? err.message : 'Error interno del servidor.';
    res.status(500).json({ error: message });
  });

  return app;
}
