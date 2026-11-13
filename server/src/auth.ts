import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import type { Species, Subsystem, User } from '@plem/shared';
import { config } from './config';
import type { AppRepo, UserRecord } from './repo';

export interface TokenPayload { uid: number; species: Species | null }
export interface AuthedRequest extends Request { user: User; species: Species | null }

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

export const signToken = (p: TokenPayload) => jwt.sign(p, config.jwtSecret, { expiresIn: '12h' });
export const publicUser = (u: UserRecord): User => ({
  id: u.id, login: u.login, fullName: u.fullName, role: u.role, species: u.species, brigade: u.brigade, subsystems: u.subsystems, blocked: u.blocked,
});
export const isAdmin = (u: User) => u.role === 'Администратор';

export function authenticate(app: AppRepo) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const h = req.headers.authorization || '';
      const token = h.startsWith('Bearer ') ? h.slice(7) : '';
      if (!token) throw new HttpError(401, 'Требуется вход в программу');
      let payload: TokenPayload;
      try { payload = jwt.verify(token, config.jwtSecret) as TokenPayload; } catch { throw new HttpError(401, 'Сеанс истёк, войдите заново'); }
      const u = await app.getUser(payload.uid);
      if (!u || u.blocked) throw new HttpError(401, 'Пользователю запрещён вход в программу');
      const r = req as AuthedRequest;
      r.user = publicUser(u);
      // вид зверя: у обычного пользователя — закреплённый, у администратора — выбранный при входе
      r.species = u.species ?? payload.species;
      next();
    } catch (e) { next(e); }
  };
}

export const requireSubsystem = (s: Subsystem) => (req: Request, _res: Response, next: NextFunction) => {
  const r = req as AuthedRequest;
  if (!r.user.subsystems.includes(s) && !isAdmin(r.user)) return next(new HttpError(403, 'Нет доступа к подсистеме'));
  next();
};

export const requireSpecies = (req: Request, _res: Response, next: NextFunction) => {
  if (!(req as AuthedRequest).species) return next(new HttpError(400, 'Выберите «Вид животного»'));
  next();
};
