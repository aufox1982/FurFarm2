import type {
  Animal, Appraisal, CalcParams, FemaleIndicators, Group, MaleIndicators, SavedSelection, Species, User, YearRecord, Role, Subsystem,
} from '@plem/shared';

/** Доступ к учётной базе farm_data (MS SQL) */
export interface FarmRepo {
  readonly kind: string;
  ping(): Promise<string>;
  getAnimal(id: string): Promise<Animal | null>;
  countByGroup(species: Species): Promise<Record<Group, number>>;
  listAnimals(species: Species, opts?: { group?: Group; brigade?: number; ids?: string[] }): Promise<Animal[]>;
  updateLocation(id: string, shed: string, cage: string): Promise<void>;
  updateAppraisal(id: string, appraisal: Appraisal): Promise<void>;
  getYear(femaleId: string, year: number): Promise<YearRecord | null>;
  listYears(species: Species, opts?: { year?: number; fromYear?: number }): Promise<YearRecord[]>;
  saveYear(rec: YearRecord): Promise<void>;
  writeIndicators(rows: { id: string; female?: FemaleIndicators; maleCur?: MaleIndicators; maleFull?: MaleIndicators; notesCode?: string }[]): Promise<void>;
  writeSelection(rows: { id: string; status?: string; usage?: string; preUsage?: string; cls?: number | null }[]): Promise<void>;
}

export interface UserRecord extends User { passwordHash: string; mustChangePassword: boolean }
export interface NewUser { login: string; fullName: string; role: Role; species: Species | null; brigade: number | null; subsystems: Subsystem[]; blocked: boolean; passwordHash: string }

/** Служебная база: пользователи, параметры, сохранённые отборы */
export interface AppRepo {
  readonly kind: string;
  listUsers(): Promise<UserRecord[]>;
  getUser(id: number): Promise<UserRecord | null>;
  getUserByLogin(login: string): Promise<UserRecord | null>;
  createUser(u: NewUser): Promise<UserRecord>;
  updateUser(id: number, u: Partial<NewUser> & { mustChangePassword?: boolean }): Promise<UserRecord>;
  getCalcParams(): Promise<CalcParams[]>;
  saveCalcParams(p: CalcParams[]): Promise<void>;
  /** Итоги показателей самцов на год начала учёта (загружаются из Excel) */
  getMaleBaseline(species: Species): Promise<Map<string, Partial<MaleIndicators>>>;
  listSelections(species: Species, modeKey?: string): Promise<SavedSelection[]>;
  saveSelection(s: Omit<SavedSelection, 'id' | 'createdAt'>): Promise<SavedSelection>;
  deleteSelection(id: number, species: Species): Promise<void>;
}
