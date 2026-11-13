import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { SPECIES, type LoginResponse } from '@plem/shared';
import { HttpError, authenticate, isAdmin, publicUser, signToken, type AuthedRequest } from '../auth';
import type { AppRepo } from '../repo';
import { h } from './util';

const speciesSchema = z.enum(SPECIES);

export function authRoutes(app: AppRepo) {
  const r = Router();

  /** Список логинов для выпадающего списка на форме входа (по ТЗ) */
  r.get('/logins', h(async (_req, res) => {
    const users = await app.listUsers();
    res.json(users.filter((u) => !u.blocked).map((u) => ({ login: u.login, fullName: u.fullName })));
  }));

  r.post('/login', h(async (req, res) => {
    const body = z.object({ login: z.string().min(1), password: z.string().min(1), species: speciesSchema.optional() }).parse(req.body);
    const u = await app.getUserByLogin(body.login);
    if (!u || !(await bcrypt.compare(body.password, u.passwordHash))) throw new HttpError(401, 'Неправильное имя пользователя или пароль');
    if (u.blocked) throw new HttpError(403, 'Пользователю запрещён вход в программу');
    const species = u.species ?? body.species ?? null;
    const out: LoginResponse = { token: signToken({ uid: u.id, species }), user: publicUser(u), species, needsSpecies: !species };
    res.json({ ...out, mustChangePassword: u.mustChangePassword });
  }));

  r.use(authenticate(app));

  r.get('/me', h(async (req, res) => {
    const a = req as AuthedRequest;
    res.json({ user: a.user, species: a.species });
  }));

  /** Администратор выбирает вид зверя (одновременно — один вид) */
  r.post('/species', h(async (req, res) => {
    const a = req as AuthedRequest;
    const species = speciesSchema.parse(req.body.species);
    if (a.user.species && a.user.species !== species && !isAdmin(a.user)) throw new HttpError(403, 'Доступ к данному виду животного запрещён');
    res.json({ token: signToken({ uid: a.user.id, species }), species });
  }));

  r.post('/password', h(async (req, res) => {
    const a = req as AuthedRequest;
    const body = z.object({ current: z.string(), next: z.string().min(6, 'Пароль не короче 6 символов') }).parse(req.body);
    const u = await app.getUser(a.user.id);
    if (!u || !(await bcrypt.compare(body.current, u.passwordHash))) throw new HttpError(400, 'Текущий пароль указан неверно');
    await app.updateUser(u.id, { passwordHash: await bcrypt.hash(body.next, 10), mustChangePassword: false });
    res.json({ ok: true });
  }));

  return r;
}
