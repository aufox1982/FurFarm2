/** Контракт REST API, общий для сервера, web и мобильного клиента. */
import type { Animal, CalcParams, Covering, LitterColor, Role, SavedSelection, Species, Subsystem, User, Whelping, YearRecord } from './types';
import type { SelectionInput, SelectionResult } from './selection';

export interface LoginRequest { login: string; password: string; species?: Species }
export interface LoginResponse { token: string; user: User; species: Species | null; needsSpecies: boolean }
export interface MeResponse { user: User; species: Species | null }

export interface AnimalCard { animal: Animal; year: number; record: YearRecord | null; whelpCode: string }
export interface SaveCoveringsRequest { coverings: Covering[] }
export interface SaveWhelpingRequest { whelping: Whelping }
export interface SaveColorsRequest { colors: LitterColor[] }

export interface SelectionPool { animals: Animal[]; parents: Animal[]; usedIds: string[]; history: SavedSelection[] }
export interface RunSelectionResponse extends SelectionResult { saved: SavedSelection }
export type RunSelectionRequest = SelectionInput;

export interface CalcRequest { groups: ('F' | 'M')[] }
export interface CalcResponse { log: string[] }

export interface UserInput {
  login: string; fullName: string; role: Role; species: Species | null; brigade: number | null;
  subsystems: Subsystem[]; blocked: boolean; password?: string;
}
export interface SettingsResponse { calcParams: CalcParams[]; currentYear: number; farmDb: { mode: string; server: string; database: string } }

export interface ApiError { error: string }
