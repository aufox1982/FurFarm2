/** Администрирование: пользователи, параметры расчёта, проверка подключения к farm_data */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { ROLES, SPECIES, type SettingsResponse } from '@plem/shared';
import { HttpError, publicUser } from '../auth';
import { config } from '../config';
import type { AppRepo, FarmRepo } from '../repo';
import { h } from './util';

const userSchema = z.object({
  login: z.string().min(2).max(50),
  fullName: z.string().min(2).max(200),
  role: z.enum(ROLES as [string, ...string[]]),
  species: z.enum(SPECIES).nullable(),
  brigade: z.number().int().nullable(),
  subsystems: z.array(z.enum(['arm', 'sel', 'breed', 'admin'])),
  blocked: z.boolean(),
  password: z.string().min(6).optional(),
});

export function adminRoutes(app: AppRepo, farm: FarmRepo) {
  const r = Router();

  r.get('/users', h(async (_req, res) => { res.json((await app.listUsers()).map(publicUser)); }));

  r.post('/users', h(async (req, res) => {
    const b = userSchema.parse(req.body);
    if (await app.getUserByLogin(b.login)) throw new HttpError(400, 'Пользователь с таким логином уже есть');
    const password = b.password || randomBytes(6).toString('base64url');
    const u = await app.createUser({ ...b, role: b.role as never, species: b.role === 'Администратор' ? null : b.species, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json({ user: publicUser(u), temporaryPassword: b.password ? undefined : password });
  }));

  r.put('/users/:id', h(async (req, res) => {
    const b = userSchema.partial().parse(req.body);
    const { password, ...rest } = b;
    const patch = { ...rest, role: rest.role as never, ...(rest.role === 'Администратор' ? { species: null } : {}),
      ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) };
    res.json(publicUser(await app.updateUser(Number(req.params.id), patch)));
  }));

  r.post('/users/:id/reset-password', h(async (req, res) => {
    const password = randomBytes(6).toString('base64url');
    await app.updateUser(Number(req.params.id), { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true });
    res.json({ temporaryPassword: password });
  }));

  r.get('/settings', h(async (_req, res) => {
    const out: SettingsResponse = {
      calcParams: await app.getCalcParams(), currentYear: config.currentYear,
      farmDb: { mode: farm.kind, server: config.farmDb === 'mssql' ? config.mssql.server : '—', database: config.farmDb === 'mssql' ? config.mssql.database : 'демо' },
    };
    res.json(out);
  }));

  r.put('/settings/calc-params', h(async (req, res) => {
    const list = z.array(z.object({ species: z.enum(SPECIES), startYear: z.number().int(), totalsYear: z.number().int() })).parse(req.body);
    await app.saveCalcParams(list);
    res.json({ ok: true });
  }));

  r.post('/settings/test-farm-db', h(async (_req, res) => {
    try { res.json({ ok: true, message: await farm.ping() }); } catch (e) { res.json({ ok: false, message: (e as Error).message }); }
  }));

  return r;
}
