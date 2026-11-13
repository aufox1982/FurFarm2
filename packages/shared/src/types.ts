/** Общие типы предметной области. Имена SQL-колонок farm_data указаны в комментариях. */

export const SPECIES = ['Лисица', 'Норка', 'Соболь'] as const;
export type Species = (typeof SPECIES)[number];

export type Sex = 'F' | 'M';
/** Половозрастная группа: самка / самец основного стада, молодняк */
export type Group = 'female' | 'male' | 'young';

export const STATUSES = ['СЭ', 'Э', 'ПП', 'П', 'М'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_NAMES: Record<Status, string> = {
  СЭ: 'Супер элита',
  Э: 'Элита',
  ПП: 'Племенной зверь / племенные щенки',
  П: 'П (расшифровку уточнить)',
  М: 'Меховой',
};

/** Бонитировка — колонки Appraisal* в dbo.FarmAnimals */
export interface Appraisal {
  weight: number | null; // AppraisalSizeWeight
  length: number | null; // AppraisalSizeLength
  cls: number | null; // AppraisalClass
  quality: number | null; // AppraisalQuality
  colorMain: string; // AppraisalColorMain
  tone: string; // AppaisalColorTone (так в исходной базе)
  hue: string; // AppraisalColor
  extra1: string; // AppraisalExtra1
  extra2: string;
  extra3: string;
  extra4: string;
  extra5: string;
}

/** Показатели воспроизводства самки за все годы (full_f*) + последний год */
export interface FemaleIndicators {
  years: number; // full_fYears
  litters: number; // full_fGaveBirth
  litterPct: number; // full_fProcGaveBirth
  fertility: number; // full_fFertility
  yield: number; // full_fProductYield
  preservation: number; // full_fPreservation
  lastLive: number; // Live последнего года
  lastDroppedOff: number; // DroppedOff последнего года
}

/** Показатели самца за период (cur_m* — текущий год, full_m* — все годы) */
export interface MaleIndicators {
  covered: number; // mCoveredFemales — ПОКР ♀
  gaveBirth: number; // mGaveBirth — ЩЕН ♀
  gaveBirthPct: number; // mProcGaveBirth — % ЩЕН
  born: number; // mPuppiesBorn — РОД ЩЕН
  fertility: number; // mFertility — ПЛОДОВ
  yield: number; // mProductYield — ВЫХОД
  preservation: number; // mPreservation — % СОХР
}

export interface Animal {
  id: string; // ID
  species: Species; // TypeOfBeast
  sex: Sex; // SexOfBeast
  group: Group;
  brigade: number | null; // Brigade
  shed: string; // NumberShed
  cage: string; // NumberCage
  chip: string; // NumberChip
  color: string; // Color — цветовой тип
  origin: string; // Origin
  birthYear: number | null; // Birthday
  appraisal: Appraisal;
  mumId: string | null; // PedigreeMumNumber
  dadId: string | null; // PedigreeDad1Number
  status: Status | ''; // TribalStatusReproductionShort
  usage: string; // Usage
  preUsage: string; // PreUsage (молодняк)
  notesCode: string; // NotesCode
  female?: FemaleIndicators;
  maleCur?: MaleIndicators;
  maleFull?: MaleIndicators;
}

export interface Covering {
  mate: string;
  date: string; // YYYY-MM-DD
}

export interface Whelping {
  date: string | null; // Date11
  live: number; // Live
  dead: number; // Dead
  fell: number; // Fell
  hookedUp: number; // HookedUp
  droppedOff: number; // DroppedOff
  male: number; // Male
  female: number; // Female
}

export interface LitterColor {
  male: number | null;
  female: number | null;
  color: string;
}

/** Годовая запись воспроизводства самки — dbo.FarmYears */
export interface YearRecord {
  femaleId: string;
  year: number;
  /** Dad1..Dad3 — самцы, Date1..Date10 — даты покрытий */
  coverings: Covering[];
  whelping: Whelping | null;
  /** Male/Female/ColorFirst, Male2/Female2/ColorSecond, Male3/Female3/ColorThird */
  colors: LitterColor[];
  /** Племенное использование потомства (результат предварительного отбора) */
  offspringUsage: string;
}

export type Role = 'Зверовод' | 'Селекционер / зоотехник' | 'Аналитик / руководитель' | 'Администратор';
export const ROLES: Role[] = ['Зверовод', 'Селекционер / зоотехник', 'Аналитик / руководитель', 'Администратор'];
export type Subsystem = 'arm' | 'sel' | 'breed' | 'admin';
export const SUBSYSTEMS: { key: Subsystem; title: string; description: string }[] = [
  { key: 'arm', title: 'АРМ Зверовода', description: 'Поиск зверя по ID/QR, гон, щенение, цвет помёта, бонитировка' },
  { key: 'sel', title: 'Отбор зверей', description: 'Расчёт показателей, отбор самок, самцов и молодняка' },
  { key: 'breed', title: 'Селекция', description: 'Раздел в разработке' },
  { key: 'admin', title: 'Администрирование', description: 'Пользователи и параметры' },
];

export interface User {
  id: number;
  login: string;
  fullName: string;
  role: Role;
  /** Закреплённый вид зверя; null — выбор при входе (администратор) */
  species: Species | null;
  brigade: number | null;
  subsystems: Subsystem[];
  blocked: boolean;
}

/** Параметры расчёта показателей «за все годы» по виду */
export interface CalcParams {
  species: Species;
  startYear: number; // начало учёта в программе
  totalsYear: number; // год, на который загружены итоги
}

export interface SavedSelection {
  id: number;
  modeKey: string;
  species: Species;
  name: string;
  description: string;
  counts: Record<string, number>;
  total: number;
  kept: number;
  animalIds: string[];
  createdAt: string;
  createdBy: string;
}
