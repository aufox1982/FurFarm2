import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { APP_VERSION } from '@plem/shared';
import { config } from './config';
import { HttpError, authenticate, requireSpecies, requireSubsystem } from './auth';
import type { AppRepo, FarmRepo } from './repo';
import { authRoutes } from './routes/authRoutes';
import { animalRoutes } from './routes/animalRoutes';
import { selectionRoutes } from './routes/selectionRoutes';
import { adminRoutes } from './routes/adminRoutes';

export function createApp(farm: FarmRepo, app: AppRepo, opts: { currentYear?: number } = {}) {
  const year = opts.currentYear ?? config.currentYear;
  const server = express();
  const startedAt = new Date().toISOString();
  server.use(helmet());
  server.use(cors({ origin: config.corsOrigins }));
  server.use(express.json({ limit: '1mb' }));

  server.get('/api/health', (_req, res) => { res.json({ ok: true, version: APP_VERSION, startedAt, farmDb: farm.kind, appDb: app.kind, year }); });
  server.use('/api/auth', authRoutes(app));

  const auth = authenticate(app);
  server.use('/api/animals', auth, requireSpecies, requireSubsystem('arm'), animalRoutes(farm, year));
  server.use('/api/admin', auth, requireSubsystem('admin'), adminRoutes(app, farm));
  server.use('/api', auth, requireSpecies, requireSubsystem('sel'), selectionRoutes(farm, app, year));

  server.use((_req, res) => { res.status(404).json({ error: 'Не найдено' }); });
  server.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err instanceof ZodError) return res.status(400).json({ error: err.issues.map((i) => i.message).join('; ') });
    console.error(err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  });
  return server;
}
