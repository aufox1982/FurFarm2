/** Служебная база в PostgreSQL (схема — src/db/schema.sql) */
import pg from 'pg';
import type { CalcParams, MaleIndicators, Role, SavedSelection, Species, Subsystem } from '@plem/shared';
import type { AppRepo, NewUser, UserRecord } from './types';

type Row = Record<string, any>;
const toUser = (r: Row): UserRecord => ({
  id: r.id, login: r.login, fullName: r.full_name, role: r.role as Role, species: r.species as Species | null, brigade: r.brigade,
  subsystems: r.subsystems as Subsystem[], blocked: r.blocked, passwordHash: r.password_hash, mustChangePassword: r.must_change_password,
});
const toSel = (r: Row): SavedSelection => ({
  id: r.id, modeKey: r.mode_key, species: r.species, name: r.name, description: r.description, counts: r.counts, total: r.total,
  kept: r.kept, animalIds: r.animal_ids, createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(),
});

export class PgAppRepo implements AppRepo {
  readonly kind = 'postgres';
  constructor(private pool: pg.Pool) {}
  async listUsers() { return (await this.pool.query('SELECT * FROM users ORDER BY id')).rows.map(toUser); }
  async getUser(id: number) { const r = await this.pool.query('SELECT * FROM users WHERE id=$1', [id]); return r.rows[0] ? toUser(r.rows[0]) : null; }
  async getUserByLogin(login: string) { const r = await this.pool.query('SELECT * FROM users WHERE lower(login)=lower($1)', [login]); return r.rows[0] ? toUser(r.rows[0]) : null; }
  async createUser(u: NewUser) {
    const r = await this.pool.query(
      `INSERT INTO users (login, full_name, password_hash, role, species, brigade, subsystems, blocked, must_change_password)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true) RETURNING *`,
      [u.login, u.fullName, u.passwordHash, u.role, u.species, u.brigade, u.subsystems, u.blocked]);
    return toUser(r.rows[0]);
  }
  async updateUser(id: number, u: Partial<NewUser> & { mustChangePassword?: boolean }) {
    const cols: Record<string, unknown> = { login: u.login, full_name: u.fullName, password_hash: u.passwordHash, role: u.role, species: u.species,
      brigade: u.brigade, subsystems: u.subsystems, blocked: u.blocked, must_change_password: u.mustChangePassword };
    const entries = Object.entries(cols).filter(([, v]) => v !== undefined);
    if (entries.length) {
      await this.pool.query(`UPDATE users SET ${entries.map(([k], i) => `${k}=$${i + 2}`).join(', ')} WHERE id=$1`, [id, ...entries.map(([, v]) => v)]);
    }
    const r = await this.getUser(id); if (!r) throw new Error('Пользователь не найден'); return r;
  }
  async getCalcParams() {
    return (await this.pool.query('SELECT * FROM calc_params ORDER BY species')).rows.map((r) => ({ species: r.species, startYear: r.start_year, totalsYear: r.totals_year }));
  }
  async saveCalcParams(p: CalcParams[]) {
    for (const x of p) await this.pool.query(
      `INSERT INTO calc_params (species, start_year, totals_year) VALUES ($1,$2,$3)
       ON CONFLICT (species) DO UPDATE SET start_year=EXCLUDED.start_year, totals_year=EXCLUDED.totals_year`, [x.species, x.startYear, x.totalsYear]);
  }
  async getMaleBaseline(species: Species) {
    const r = await this.pool.query('SELECT * FROM male_baseline WHERE species=$1', [species]);
    return new Map<string, Partial<MaleIndicators>>(r.rows.map((x) => [x.animal_id, { covered: x.covered, gaveBirth: x.gave_birth, born: x.born }]));
  }
  async listSelections(species: Species, modeKey?: string) {
    const r = await this.pool.query('SELECT * FROM selections WHERE species=$1 AND ($2::text IS NULL OR mode_key=$2) ORDER BY id', [species, modeKey ?? null]);
    return r.rows.map(toSel);
  }
  async saveSelection(s: Omit<SavedSelection, 'id' | 'createdAt'>) {
    const r = await this.pool.query(
      `INSERT INTO selections (mode_key, species, name, description, counts, total, kept, animal_ids, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (mode_key, species, name) DO UPDATE SET description=EXCLUDED.description, counts=EXCLUDED.counts, total=EXCLUDED.total,
         kept=EXCLUDED.kept, animal_ids=EXCLUDED.animal_ids, created_by=EXCLUDED.created_by, created_at=now()
       RETURNING *`,
      [s.modeKey, s.species, s.name, s.description, JSON.stringify(s.counts), s.total, s.kept, s.animalIds, s.createdBy]);
    return toSel(r.rows[0]);
  }
  async deleteSelection(id: number, species: Species) { await this.pool.query('DELETE FROM selections WHERE id=$1 AND species=$2', [id, species]); }
}
