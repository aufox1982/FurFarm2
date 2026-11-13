/** Служебная база в памяти — для разработки и демо. Пароль всех демо-пользователей: demo123 */
import bcrypt from 'bcryptjs';
import type { CalcParams, MaleIndicators, SavedSelection, Species } from '@plem/shared';
import type { AppRepo, NewUser, UserRecord } from './types';

export class MemoryAppRepo implements AppRepo {
  readonly kind = 'memory';
  private users: UserRecord[] = [];
  private selections: SavedSelection[] = [];
  private seq = { user: 1, sel: 1 };
  private params: CalcParams[] = [
    { species: 'Лисица', startYear: 2026, totalsYear: 2025 },
    { species: 'Норка', startYear: 2027, totalsYear: 2026 },
    { species: 'Соболь', startYear: 2027, totalsYear: 2026 },
  ];
  constructor(seedDemoUsers = true) {
    if (!seedDemoUsers) return;
    const h = bcrypt.hashSync('demo123', 8);
    const add = (u: Omit<NewUser, 'passwordHash'>) => this.users.push({ ...u, id: this.seq.user++, passwordHash: h, mustChangePassword: false });
    add({ login: 'admin', fullName: 'Администратор', role: 'Администратор', species: null, brigade: null, subsystems: ['arm', 'sel', 'breed', 'admin'], blocked: false });
    add({ login: 'ivanova', fullName: 'Иванова Анна Петровна', role: 'Зверовод', species: 'Лисица', brigade: 1, subsystems: ['arm'], blocked: false });
    add({ login: 'petrov', fullName: 'Петров Сергей Викторович', role: 'Зверовод', species: 'Норка', brigade: 4, subsystems: ['arm'], blocked: false });
    add({ login: 'kim', fullName: 'Ким Елена Юрьевна', role: 'Селекционер / зоотехник', species: 'Лисица', brigade: null, subsystems: ['arm', 'sel', 'breed'], blocked: false });
  }
  async listUsers() { return this.users.map((u) => ({ ...u })); }
  async getUser(id: number) { return this.users.find((u) => u.id === id) || null; }
  async getUserByLogin(login: string) { return this.users.find((u) => u.login.toLowerCase() === login.toLowerCase()) || null; }
  async createUser(u: NewUser) { const rec = { ...u, id: this.seq.user++, mustChangePassword: true }; this.users.push(rec); return rec; }
  async updateUser(id: number, patch: Partial<NewUser> & { mustChangePassword?: boolean }) {
    const u = this.users.find((x) => x.id === id); if (!u) throw new Error('Пользователь не найден');
    Object.assign(u, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    return u;
  }
  async getCalcParams() { return this.params.map((p) => ({ ...p })); }
  async saveCalcParams(p: CalcParams[]) { this.params = p.map((x) => ({ ...x })); }
  async getMaleBaseline(_species: Species) { return new Map<string, Partial<MaleIndicators>>(); }
  async listSelections(species: Species, modeKey?: string) {
    return this.selections.filter((s) => s.species === species && (!modeKey || s.modeKey === modeKey));
  }
  async saveSelection(s: Omit<SavedSelection, 'id' | 'createdAt'>) {
    const i = this.selections.findIndex((x) => x.species === s.species && x.modeKey === s.modeKey && x.name === s.name);
    const rec: SavedSelection = { ...s, id: i >= 0 ? this.selections[i].id : this.seq.sel++, createdAt: new Date().toISOString() };
    if (i >= 0) this.selections[i] = rec; else this.selections.push(rec);
    return rec;
  }
  async deleteSelection(id: number, species: Species) { this.selections = this.selections.filter((s) => !(s.id === id && s.species === species)); }
}
