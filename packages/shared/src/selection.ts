/**
 * Механизм отбора зверей — перенос листа Excel «Отбор стадо самки» и ТЗ «Отбор зверей v3».
 * Один и тот же код используют сервер (авторитетный расчёт и запись) и клиенты (предпросмотр, min/max).
 */
import { STATUSES, type Animal } from './types';

export type ModeId = 'F' | 'M' | 'YP' | 'YF';
export type Op = 'from' | 'to';

/** Доступ к родителям для отбора молодняка */
export type Lookup = (id: string | null) => Animal | undefined;

export interface Param {
  key: string;
  label: string;
  sql: string;
  type: 'num' | 'dict';
  get: (a: Animal, lookup: Lookup) => number | string | null | undefined;
  /** показатель зависит от расчёта воспроизводства */
  repro?: boolean;
}
export interface ParamGroup { title: string; params: Param[] }
export interface Outcome { code: string; ops: Op[]; required?: boolean }
export interface FilterField { key: string; label: string; sql: string; get: (a: Animal) => string }

export interface Mode {
  id: ModeId;
  tab: string;
  title: string;
  /** пол молодняка выбирается отдельно */
  sexed: boolean;
  needsCalc: boolean;
  filters: FilterField[];
  groups: ParamGroup[];
  outcomes: Outcome[];
  noneLabel: string;
  /** коды результатов, которые означают «на племя» */
  breeding: string[];
  allowCull: boolean;
  writes: string;
  defaults: Thresholds;
}

/** thresholds[paramKey][outcomeCode] = { from, to } | { values } */
export type Cond = { from?: number | null; to?: number | null; values?: string[] };
export type Thresholds = Record<string, Record<string, Cond>>;

export interface SelectionInput {
  mode: ModeId;
  sex?: 'F' | 'M';
  name: string;
  filters: Record<string, string[]>;
  thresholds: Thresholds;
  cull: string[];
  keepClasses: number;
  onlyPreselected: boolean;
}

const num = (key: string, label: string, sql: string, get: Param['get'], repro = false): Param => ({ key, label, sql, type: 'num', get, repro });
const dict = (key: string, label: string, sql: string, get: Param['get']): Param => ({ key, label, sql, type: 'dict', get });

export const FILTERS: FilterField[] = [
  { key: 'color', label: '1. Цветовой тип', sql: 'Color', get: (a) => a.color || '' },
  { key: 'origin', label: '2. Происхождение', sql: 'Origin', get: (a) => a.origin || '' },
  { key: 'birthYear', label: '3. Возраст (год рождения)', sql: 'Birthday', get: (a) => (a.birthYear ? String(a.birthYear) : '') },
];

const bonit = (withClass: boolean): Param[] => [
  num('length', '4.1 Размер, см', 'AppraisalSizeLength', (a) => a.appraisal.length),
  num('weight', '4.2 Живая масса, кг', 'AppraisalSizeWeight', (a) => a.appraisal.weight),
  ...(withClass ? [num('cls', '4.3 Класс', 'AppraisalClass', (a) => a.appraisal.cls)] : []),
  num('quality', '4.4 Качество', 'AppraisalQuality', (a) => a.appraisal.quality),
  dict('colorMain', '4.5 Цвет', 'AppraisalColorMain', (a) => a.appraisal.colorMain),
  dict('tone', '4.6 Тон', 'AppaisalColorTone', (a) => a.appraisal.tone),
  dict('hue', '4.7 Оттенок', 'AppraisalColor', (a) => a.appraisal.hue),
  dict('extra1', '4.8 Доп. признак 1', 'AppraisalExtra1', (a) => a.appraisal.extra1),
  dict('extra2', '4.9 Доп. признак 2', 'AppraisalExtra2', (a) => a.appraisal.extra2),
  dict('extra3', '4.10 Доп. признак 3', 'AppraisalExtra3', (a) => a.appraisal.extra3),
  dict('extra4', '4.11 Доп. признак 4', 'AppraisalExtra4', (a) => a.appraisal.extra4),
  dict('extra5', '4.12 Доп. признак 5', 'AppraisalExtra5', (a) => a.appraisal.extra5),
];

const HERD_OUTCOMES: Outcome[] = [
  { code: 'СЭ', ops: ['from'] },
  { code: 'Э', ops: ['from', 'to'] },
  { code: 'ПП', ops: ['from', 'to'], required: true },
  { code: 'П', ops: ['from', 'to'], required: true },
  { code: 'М', ops: ['to'], required: true },
];
const m = (a: Animal, p: 'maleCur' | 'maleFull') => a[p];

export const MODES: Record<ModeId, Mode> = {
  F: {
    id: 'F', tab: 'Самки основного стада', title: 'Отбор самок основного стада', sexed: false, needsCalc: true,
    filters: FILTERS, outcomes: HERD_OUTCOMES, noneLabel: 'Не распределено', breeding: ['СЭ', 'Э', 'ПП'], allowCull: true,
    writes: 'dbo.FarmAnimals: TribalStatusReproductionShort, Usage',
    groups: [
      { title: '4. Бонитировка', params: bonit(true) },
      { title: '5. Показатели воспроизводства за все годы', params: [
        num('years', '5.1 Количество лет произв. использования', 'full_fYears', (a) => a.female?.years, true),
        num('litters', '5.2 Количество щенений', 'full_fGaveBirth', (a) => a.female?.litters, true),
        num('litterPct', '5.3 % БР щенений', 'full_fProcGaveBirth', (a) => a.female?.litterPct, true),
        num('fertility', '5.4 Плодовитость', 'full_fFertility', (a) => a.female?.fertility, true),
        num('yield', '5.5 Выход', 'full_fProductYield', (a) => a.female?.yield, true),
        num('preservation', '5.6 % сохранности молодняка', 'full_fPreservation', (a) => a.female?.preservation, true),
      ] },
      { title: '6. Показатели воспроизводства за последний год', params: [
        num('lastLive', '6.1 Родилось живых щенков', 'Live', (a) => a.female?.lastLive, true),
        num('lastOff', '6.2 Отсажено щенков', 'DroppedOff', (a) => a.female?.lastDroppedOff, true),
      ] },
    ],
    defaults: {
      litterPct: { СЭ: { from: 85 }, Э: { from: 70 }, ПП: { from: 50 }, П: { from: 30 }, М: { to: 100 } },
      fertility: { СЭ: { from: 8 }, Э: { from: 6.5 }, ПП: { from: 5 }, П: { from: 3 } },
      yield: { СЭ: { from: 4.5 }, Э: { from: 3.5 }, ПП: { from: 2.5 } },
    },
  },
  M: {
    id: 'M', tab: 'Самцы основного стада', title: 'Отбор самцов основного стада', sexed: false, needsCalc: true,
    filters: FILTERS, outcomes: HERD_OUTCOMES, noneLabel: 'Не распределено', breeding: ['СЭ', 'Э', 'ПП'], allowCull: false,
    writes: 'dbo.FarmAnimals: TribalStatusReproductionShort, Usage',
    groups: [
      { title: '4. Бонитировка', params: bonit(true) },
      { title: '5. Показатели воспроизводства за текущий год', params: [
        num('cCovered', '5.1 ПОКР ♀', 'cur_mCoveredFemales', (a) => m(a, 'maleCur')?.covered, true),
        num('cGave', '5.2 ЩЕН ♀', 'cur_mGaveBirth', (a) => m(a, 'maleCur')?.gaveBirth, true),
        num('cGavePct', '5.3 % ЩЕН', 'cur_mProcGaveBirth', (a) => m(a, 'maleCur')?.gaveBirthPct, true),
        num('cBorn', '5.4 РОД ЩЕН', 'cur_mPuppiesBorn', (a) => m(a, 'maleCur')?.born, true),
        num('cFert', '5.5 ПЛОДОВ', 'cur_mFertility', (a) => m(a, 'maleCur')?.fertility, true),
        num('cYield', '5.6 ВЫХОД', 'cur_mProductYield', (a) => m(a, 'maleCur')?.yield, true),
        num('cPres', '5.7 % СОХР', 'cur_mPreservation', (a) => m(a, 'maleCur')?.preservation, true),
      ] },
      { title: '6. Показатели воспроизводства за все годы', params: [
        num('fCovered', '6.1 ПОКР ♀', 'full_mCoveredFemales', (a) => m(a, 'maleFull')?.covered, true),
        num('fGave', '6.2 ЩЕН ♀', 'full_mGaveBirth', (a) => m(a, 'maleFull')?.gaveBirth, true),
        num('fGavePct', '6.3 % ЩЕН', 'full_mProcGaveBirth', (a) => m(a, 'maleFull')?.gaveBirthPct, true),
        num('fBorn', '6.4 РОД ЩЕН', 'full_mPuppiesBorn', (a) => m(a, 'maleFull')?.born, true),
        num('fFert', '6.5 ПЛОДОВ', 'full_mFertility', (a) => m(a, 'maleFull')?.fertility, true),
        num('fYield', '6.6 ВЫХОД', 'full_mProductYield', (a) => m(a, 'maleFull')?.yield, true),
        num('fPres', '6.7 % СОХР', 'full_mPreservation', (a) => m(a, 'maleFull')?.preservation, true),
      ] },
    ],
    defaults: {
      fGavePct: { СЭ: { from: 90 }, Э: { from: 85 }, ПП: { from: 75 }, П: { from: 60 }, М: { to: 100 } },
      fFert: { СЭ: { from: 7.5 }, Э: { from: 6.5 }, ПП: { from: 5.5 }, П: { from: 4 } },
      fCovered: { ПП: { from: 10 }, П: { from: 6 } },
    },
  },
  YP: {
    id: 'YP', tab: 'Молодняк: предварительный', title: 'Предварительный отбор молодняка', sexed: true, needsCalc: true,
    filters: FILTERS.slice(0, 2), outcomes: [{ code: 'На племя', ops: ['from', 'to'], required: true }], noneLabel: 'Не оставлять',
    breeding: ['На племя'], allowCull: false, writes: 'dbo.FarmYears: PreUsage (Племенное использование потомства)',
    groups: [
      { title: 'Мать — плем. статус и воспроизводство за текущий год', params: [
        dict('mumStatus', 'Плем. статус матери', 'BreedingStatusByReproduction4', (a, l) => l(a.mumId)?.status),
        num('mumLive', 'Родилось живых', 'Live', (a, l) => l(a.mumId)?.female?.lastLive),
        num('mumOff', 'Отсажено', 'DroppedOff', (a, l) => l(a.mumId)?.female?.lastDroppedOff),
        num('mumFert', 'Плодовитость', 'full_fFertility', (a, l) => l(a.mumId)?.female?.fertility),
      ] },
      { title: 'Отец — плем. статус и воспроизводство за текущий год', params: [
        dict('dadStatus', 'Плем. статус отца', 'BreedingStatusByReproduction', (a, l) => l(a.dadId)?.status),
        num('dadPct', '% ЩЕН', 'cur_mProcGaveBirth', (a, l) => l(a.dadId)?.maleCur?.gaveBirthPct),
        num('dadFert', 'ПЛОДОВ', 'cur_mFertility', (a, l) => l(a.dadId)?.maleCur?.fertility),
        num('dadYield', 'ВЫХОД', 'cur_mProductYield', (a, l) => l(a.dadId)?.maleCur?.yield),
      ] },
    ],
    defaults: {
      mumStatus: { 'На племя': { values: ['СЭ', 'Э', 'ПП', 'П'] } },
      dadStatus: { 'На племя': { values: ['СЭ', 'Э', 'ПП', 'П'] } },
      mumLive: { 'На племя': { from: 2 } },
      dadPct: { 'На племя': { from: 60 } },
    },
  },
  YF: {
    id: 'YF', tab: 'Молодняк: окончательный', title: 'Окончательный отбор молодняка', sexed: true, needsCalc: false,
    filters: FILTERS.slice(0, 2), outcomes: [1, 2, 3, 4, 5].map((n) => ({ code: `Класс ${n}`, ops: ['from', 'to'] as Op[] })),
    noneLabel: 'Без класса', breeding: [], allowCull: false, writes: 'dbo.FarmAnimals: AppraisalClass, Usage',
    groups: [{ title: 'Бонитировка молодняка', params: bonit(false) }],
    defaults: {
      weight: { 'Класс 1': { from: 7.2 }, 'Класс 2': { from: 6.4 }, 'Класс 3': { from: 5.8 }, 'Класс 4': { from: 5.2 }, 'Класс 5': { to: 99 } },
      length: { 'Класс 1': { from: 70 }, 'Класс 2': { from: 67 }, 'Класс 3': { from: 64 }, 'Класс 4': { from: 61 } },
      quality: { 'Класс 1': { from: 4 }, 'Класс 2': { from: 3 }, 'Класс 3': { from: 2 } },
    },
  },
};

export const CULL_CODES = ['1П', '2П', '3П', '1Н', '2Н', '3Н', '10', '20', '30'];
export const modeKey = (mode: ModeId, sex?: 'F' | 'M') => (MODES[mode].sexed ? `${mode}${sex || 'F'}` : mode);
/** Рассчитаны ли показатели, нужные режиму (для молодняка — у родителей) */
export function indicatorsReady(mode: ModeId, animals: Animal[]): boolean {
  if (mode === 'F') return animals.some((a) => a.group === 'female' && !!a.female);
  if (mode === 'M') return animals.some((a) => a.group === 'male' && !!a.maleFull);
  if (mode === 'YP') return animals.some((a) => a.group === 'female' && !!a.female) && animals.some((a) => a.group === 'male' && !!a.maleCur);
  return true;
}
export const calcGroupsFor = (mode: ModeId): ('F' | 'M')[] => (mode === 'M' ? ['M'] : mode === 'F' ? ['F'] : ['F', 'M']);
export const allParams = (mode: ModeId) => MODES[mode].groups.flatMap((g) => g.params);

/** Звери, участвующие в режиме отбора */
export function poolFor(mode: ModeId, animals: Animal[], sex?: 'F' | 'M', onlyPreselected = false): Animal[] {
  if (mode === 'F') return animals.filter((a) => a.group === 'female');
  if (mode === 'M') return animals.filter((a) => a.group === 'male');
  const young = animals.filter((a) => a.group === 'young' && a.sex === (sex || 'F'));
  return mode === 'YF' && onlyPreselected ? young.filter((a) => a.preUsage === 'Оставить') : young;
}

export function applyFilters(mode: ModeId, pool: Animal[], filters: Record<string, string[]>): Animal[] {
  return pool.filter((a) => MODES[mode].filters.every((f) => (filters[f.key] || []).includes(f.get(a))));
}

/** «Зап. фильтр»: все значения по зверям, ещё не вошедшим в сохранённые отборы */
export function fillFilters(mode: ModeId, pool: Animal[], usedIds: Set<string>): Record<string, string[]> {
  const rest = pool.filter((a) => !usedIds.has(a.id));
  const out: Record<string, string[]> = {};
  for (const f of MODES[mode].filters) out[f.key] = [...new Set(rest.map(f.get))].filter(Boolean).sort();
  return out;
}

/** «max/min/бонтир»: диапазон числовых и список значений справочных признаков */
export function ranges(mode: ModeId, animals: Animal[], lookup: Lookup): Record<string, [number, number] | string[]> {
  const out: Record<string, [number, number] | string[]> = {};
  for (const p of allParams(mode)) {
    const vals = animals.map((a) => p.get(a, lookup));
    if (p.type === 'dict') out[p.key] = [...new Set(vals.map((v) => String(v ?? '')))].filter(Boolean).sort();
    else {
      const n = vals.filter((v) => v !== null && v !== undefined && v !== '').map(Number).filter((x) => !isNaN(x));
      if (n.length) out[p.key] = [Math.min(...n), Math.max(...n)];
    }
  }
  return out;
}

const filled = (c?: Cond) => !!c && ((c.values && c.values.length > 0) || (c.from !== undefined && c.from !== null) || (c.to !== undefined && c.to !== null));
export const outcomeHasConditions = (mode: ModeId, thr: Thresholds, code: string) => allParams(mode).some((p) => filled(thr[p.key]?.[code]));

export function passes(mode: ModeId, a: Animal, thr: Thresholds, code: string, lookup: Lookup): boolean {
  let any = false;
  for (const p of allParams(mode)) {
    const c = thr[p.key]?.[code];
    if (!filled(c)) continue;
    any = true;
    const v = p.get(a, lookup);
    if (p.type === 'dict') {
      if (!c!.values!.includes(String(v ?? ''))) return false;
    } else {
      if (v === null || v === undefined || v === '') return false;
      if (c!.from !== undefined && c!.from !== null && !(Number(v) >= c!.from)) return false;
      if (c!.to !== undefined && c!.to !== null && !(Number(v) <= c!.to)) return false;
    }
  }
  return any;
}

export function validate(input: SelectionInput): string | null {
  const mode = MODES[input.mode];
  if (!input.name?.trim()) return 'Заполните поле «Название отбора»';
  for (const o of mode.outcomes) if (o.required && !outcomeHasConditions(input.mode, input.thresholds, o.code)) return `Заполните параметры для «${o.code}» — колонка обязательна`;
  return null;
}

export interface AnimalResult { id: string; outcome: string; status?: string; usage?: string; preUsage?: string; cls?: number | null }
export interface SelectionResult { counts: Record<string, number>; total: number; kept: number; results: AnimalResult[]; description: string }

/** Провести отбор: первый подходящий исход по порядку колонок */
export function runSelection(input: SelectionInput, animals: Animal[], lookup: Lookup): SelectionResult {
  const mode = MODES[input.mode];
  const pool = applyFilters(input.mode, poolFor(input.mode, animals, input.sex, input.onlyPreselected), input.filters);
  const counts: Record<string, number> = {};
  for (const o of mode.outcomes) counts[o.code] = 0;
  counts[mode.noneLabel] = 0;
  const results: AnimalResult[] = [];
  let kept = 0;
  for (const a of pool) {
    let outcome = mode.noneLabel;
    const codes = (a.notesCode || '').split(/[,\s]+/).filter(Boolean);
    if (mode.allowCull && codes.some((c) => input.cull.includes(c))) outcome = 'М';
    else for (const o of mode.outcomes) if (outcomeHasConditions(input.mode, input.thresholds, o.code) && passes(input.mode, a, input.thresholds, o.code, lookup)) { outcome = o.code; break; }
    counts[outcome]++;
    const r: AnimalResult = { id: a.id, outcome };
    if (input.mode === 'F' || input.mode === 'M') {
      r.status = (STATUSES as readonly string[]).includes(outcome) ? outcome : '';
      r.usage = mode.breeding.includes(outcome) ? 'Племя' : 'Меховое';
      if (mode.breeding.includes(outcome)) kept++;
    } else if (input.mode === 'YP') {
      r.preUsage = outcome === 'На племя' ? 'Оставить' : 'Нет';
      if (outcome === 'На племя') kept++;
    } else {
      const cls = outcome.startsWith('Класс ') ? Number(outcome.slice(6)) : null;
      r.cls = cls;
      r.usage = cls && cls <= input.keepClasses ? 'Оставить' : 'Забой';
      if (r.usage === 'Оставить') kept++;
    }
    results.push(r);
  }
  const description = mode.filters.map((f) => `${f.label.replace(/^\d\. /, '')} (${(input.filters[f.key] || []).join(', ')})`).join(', ')
    + (mode.allowCull && input.cull.length ? `, выбраковка (${input.cull.join(', ')})` : '')
    + (input.mode === 'YF' ? `, на племя классы 1–${input.keepClasses}` : '');
  return { counts, total: pool.length, kept, results, description };
}
