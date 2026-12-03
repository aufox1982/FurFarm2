/**
 * Работа с реальной базой farm_data (MS SQL).
 *
 * Сверено с базой (02–03.12.2026):
 *   - SexOfBeast — числовой код пола и группы (SEX_CODE_NAMES): 1 самец, 2 самка, 3/4 молодняк ♂/♀ — действующие
 *     (FARM_SEX_CODES в .env); 6/7 и 5/8 — архив основного стада и молодняка, 0 — ошибки ввода; не показываются;
 *   - Birthday — текст «ДД.ММ» без года; год рождения берётся из цифр ID (FARM_BIRTHYEAR_ID_DIGITS);
 *   - FarmYears: запись года — ID самки + колонка Year.
 */
import sql from 'mssql';
import type { Animal, Appraisal, Group, Sex, Species, Status, YearRecord } from '@plem/shared';
import type { FarmRepo } from './types';

/** «2:female,1:male,4:young-female,3:young-male» → код → пол и группа */
function parseSexCodes(spec: string) {
  const m = new Map<string, { sex: Sex; group: Group }>();
  for (const part of spec.split(',').map((x) => x.trim()).filter(Boolean)) {
    const [code, kind] = part.split(':').map((x) => x.trim());
    const g = ({ female: ['F', 'female'], male: ['M', 'male'], 'young-female': ['F', 'young'], 'young-male': ['M', 'young'] } as const)[kind as 'female'];
    if (g) m.set(code, { sex: g[0], group: g[1] });
  }
  return m;
}

export const MAP = {
  animals: 'dbo.FarmAnimals',
  years: 'dbo.FarmYears',
  yearColumn: process.env.FARM_YEAR_COLUMN || 'Year',
  sexCodes: parseSexCodes(process.env.FARM_SEX_CODES || '2:female,1:male,4:young-female,3:young-male'),
  /** позиции цифр года рождения в ID (с 1), например «3-4»: 22269062 → 26 → 2026; пусто — не брать из ID */
  birthYearDigits: process.env.FARM_BIRTHYEAR_ID_DIGITS ?? '3-4',
};
/** Все коды SexOfBeast в farm_data (подтверждено 03.12.2026). Действующие задаются FARM_SEX_CODES, остальные не показываются */
export const SEX_CODE_NAMES: Record<string, string> = {
  '1': 'самец', '2': 'самка', '3': 'самец молодняка', '4': 'самка молодняка',
  '6': 'самец, архив', '7': 'самка, архив', '5': 'самец молодняка, архив', '8': 'самка молодняка, архив', '0': 'ошибка ввода',
};
export const codeFor = (sex: Sex, group: Group) => [...MAP.sexCodes.entries()].find(([, v]) => v.sex === sex && v.group === group)?.[0];
const ACTIVE_CODES = () => [...MAP.sexCodes.keys()].map((c) => `'${c.replace(/'/g, '')}'`).join(',');

/** Год рождения: из полной даты в Birthday или из цифр ID */
export function birthYearOf(id: string, birthday: unknown, currentYear: number): number | null {
  if (birthday instanceof Date) return birthday.getFullYear();
  const b = birthday ? String(birthday).trim() : '';
  const full = b.match(/(\d{4})/) || b.match(/^\d{1,2}[./-]\d{1,2}[./-](\d{2})$/);
  if (full) { const y = Number(full[1]); return y < 100 ? 2000 + y : y; }
  const pos = MAP.birthYearDigits.match(/^(\d+)-(\d+)$/);
  if (pos) {
    const yy = id.slice(Number(pos[1]) - 1, Number(pos[2]));
    if (/^\d{2}$/.test(yy)) { const y = 2000 + Number(yy); if (y <= currentYear) return y; }
  }
  return null;
}

const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const ymd = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : '');

export class MssqlFarmRepo implements FarmRepo {
  readonly kind = 'mssql';
  private pool: Promise<sql.ConnectionPool> | null = null;
  constructor(private cfg: sql.config, private currentYear: number) {}
  /** Подключение при первом запросе; если SQL Server ещё не поднялся (после перезагрузки) — повтор при следующем запросе */
  private connect() {
    if (!this.pool) {
      this.pool = new sql.ConnectionPool(this.cfg).connect();
      this.pool.catch(() => { this.pool = null; });
    }
    return this.pool;
  }
  private async q(text: string, params: Record<string, unknown> = {}) {
    const req = (await this.connect()).request();
    for (const [k, v] of Object.entries(params)) {
      // ID — varchar: передаём тем же типом, чтобы работал индекс
      if (k === 'id' && typeof v === 'string') req.input(k, sql.VarChar(50), v); else req.input(k, v as never);
    }
    return req.query(text);
  }

  async ping() {
    const r = await this.q(`SELECT COUNT(*) AS c FROM ${MAP.animals}`);
    return `MS SQL farm_data: ${r.recordset[0].c} записей в ${MAP.animals}`;
  }

  private toAnimal(r: Record<string, unknown>): Animal | null {
    const kind = MAP.sexCodes.get(s(r.SexOfBeast).trim());
    if (!kind) return null; // архив, выбывшие или неизвестный код
    const birth = birthYearOf(s(r.ID), r.Birthday, this.currentYear);
    const sex = kind.sex;
    const appraisal: Appraisal = {
      weight: n(r.AppraisalSizeWeight), length: n(r.AppraisalSizeLength), cls: n(r.AppraisalClass), quality: n(r.AppraisalQuality),
      colorMain: s(r.AppraisalColorMain), tone: s(r.AppaisalColorTone), hue: s(r.AppraisalColor),
      extra1: s(r.AppraisalExtra1), extra2: s(r.AppraisalExtra2), extra3: s(r.AppraisalExtra3), extra4: s(r.AppraisalExtra4), extra5: s(r.AppraisalExtra5),
    };
    const a: Animal = {
      id: s(r.ID), species: s(r.TypeOfBeast) as Species, sex, group: kind.group,
      brigade: n(r.Brigade), shed: s(r.NumberShed), cage: s(r.NumberCage), chip: s(r.NumberChip), color: s(r.Color), origin: s(r.Origin),
      birthYear: birth, appraisal, mumId: s(r.PedigreeMumNumber) || null, dadId: s(r.PedigreeDad1Number) || null,
      status: s(r.TribalStatusReproductionShort) as Status | '', usage: s(r.Usage), preUsage: s(r.PreUsage), notesCode: s(r.NotesCode),
    };
    if (a.group === 'female' && r.full_fYears !== undefined && r.full_fYears !== null) {
      a.female = { years: n(r.full_fYears) || 0, litters: n(r.full_fGaveBirth) || 0, litterPct: n(r.full_fProcGaveBirth) || 0, fertility: n(r.full_fFertility) || 0,
        yield: n(r.full_fProductYield) || 0, preservation: n(r.full_fPreservation) || 0, lastLive: n(r.last_Live) || 0, lastDroppedOff: n(r.last_DroppedOff) || 0 };
    }
    if (a.group === 'male' && r.cur_mCoveredFemales !== undefined && r.cur_mCoveredFemales !== null) {
      const m = (p: string) => ({ covered: n(r[`${p}_mCoveredFemales`]) || 0, gaveBirth: n(r[`${p}_mGaveBirth`]) || 0, gaveBirthPct: n(r[`${p}_mProcGaveBirth`]) || 0,
        born: n(r[`${p}_mPuppiesBorn`]) || 0, fertility: n(r[`${p}_mFertility`]) || 0, yield: n(r[`${p}_mProductYield`]) || 0, preservation: n(r[`${p}_mPreservation`]) || 0 });
      a.maleCur = m('cur'); a.maleFull = m('full');
    }
    return a;
  }

  /** последний год воспроизводства самки подтягивается подзапросом */
  private selectAnimals(where: string) {
    return `SELECT a.*, y.Live AS last_Live, y.DroppedOff AS last_DroppedOff FROM ${MAP.animals} a
      LEFT JOIN ${MAP.years} y ON y.ID = a.ID AND y.${MAP.yearColumn} = @cy WHERE ${where}`;
  }
  async getAnimal(id: string) {
    const r = await this.q(this.selectAnimals('a.ID = @id'), { id, cy: this.currentYear });
    // по одному ID могут быть архивные строки — берём действующую
    return r.recordset.map((x) => this.toAnimal(x)).find((a): a is Animal => !!a) || null;
  }
  async countByGroup(species: Species) {
    const r = await this.q(`SELECT SexOfBeast AS code, COUNT(*) AS c FROM ${MAP.animals} WHERE TypeOfBeast = @sp AND SexOfBeast IN (${ACTIVE_CODES()}) GROUP BY SexOfBeast`, { sp: species });
    const out: Record<Group, number> = { female: 0, male: 0, young: 0 };
    for (const x of r.recordset) { const k = MAP.sexCodes.get(String(x.code).trim()); if (k) out[k.group] += Number(x.c); }
    return out;
  }
  async listAnimals(species: Species, opts: { group?: Animal['group']; brigade?: number; ids?: string[] } = {}) {
    const codes = opts.group
      ? [...MAP.sexCodes.entries()].filter(([, v]) => v.group === opts.group).map(([c]) => `'${c.replace(/'/g, '')}'`).join(',')
      : ACTIVE_CODES();
    const where = `a.TypeOfBeast = @sp AND a.SexOfBeast IN (${codes || "''"})` + (opts.brigade ? ' AND a.Brigade = @br' : '');
    const r = await this.q(this.selectAnimals(where), { sp: species, br: opts.brigade, cy: this.currentYear });
    return r.recordset.map((x) => this.toAnimal(x)).filter((a): a is Animal => !!a && (!opts.ids || opts.ids.includes(a.id)));
  }
  async updateLocation(id: string, shed: string, cage: string) {
    await this.q(`UPDATE ${MAP.animals} SET NumberShed = @shed, NumberCage = @cage WHERE ID = @id`, { id, shed, cage });
  }
  async updateAppraisal(id: string, a: Appraisal) {
    await this.q(`UPDATE ${MAP.animals} SET AppraisalSizeWeight=@w, AppraisalSizeLength=@l, AppraisalClass=@c, AppraisalQuality=@q,
      AppraisalColorMain=@cm, AppaisalColorTone=@t, AppraisalColor=@h, AppraisalExtra1=@x1, AppraisalExtra2=@x2, AppraisalExtra3=@x3,
      AppraisalExtra4=@x4, AppraisalExtra5=@x5 WHERE ID=@id`,
    { id, w: a.weight, l: a.length, c: a.cls, q: a.quality, cm: a.colorMain, t: a.tone, h: a.hue, x1: a.extra1, x2: a.extra2, x3: a.extra3, x4: a.extra4, x5: a.extra5 });
  }

  private toYear(r: Record<string, unknown>): YearRecord {
    const dads = [s(r.Dad1), s(r.Dad2), s(r.Dad3)].filter(Boolean);
    const dates = Array.from({ length: 10 }, (_, i) => ymd(r[`Date${i + 1}`])).filter(Boolean);
    // В исходной таблице нет связи «дата ↔ самец»: даты привязываются к Dad1, если самец один, иначе по порядку
    const coverings = dates.map((date, i) => ({ date, mate: dads[Math.min(i, dads.length - 1)] || '' }));
    const colors = [['Male', 'Female', 'ColorFirst'], ['Male2', 'Female2', 'ColorSecond'], ['Male3', 'Female3', 'ColorThird']]
      .map(([m, f, c]) => ({ male: n(r[m]), female: n(r[f]), color: s(r[c]) })).filter((x) => x.color || x.male || x.female);
    return {
      femaleId: s(r.ID), year: Number(r[MAP.yearColumn]), coverings,
      whelping: r.Date11 || n(r.Live) !== null ? { date: ymd(r.Date11) || null, live: n(r.Live) || 0, dead: n(r.Dead) || 0, fell: n(r.Fell) || 0,
        hookedUp: n(r.HookedUp) || 0, droppedOff: n(r.DroppedOff) || 0, male: n(r.Male) || 0, female: n(r.Female) || 0 } : null,
      colors, offspringUsage: s(r.PreUsage),
    };
  }
  async getYear(femaleId: string, year: number) {
    const r = await this.q(`SELECT * FROM ${MAP.years} WHERE ID=@id AND ${MAP.yearColumn}=@y`, { id: femaleId, y: year });
    return r.recordset[0] ? this.toYear(r.recordset[0]) : null;
  }
  async listYears(species: Species, opts: { year?: number; fromYear?: number } = {}) {
    const r = await this.q(`SELECT y.* FROM ${MAP.years} y JOIN ${MAP.animals} a ON a.ID = y.ID WHERE a.TypeOfBeast=@sp`
      + (opts.year ? ` AND y.${MAP.yearColumn}=@y` : '') + (opts.fromYear ? ` AND y.${MAP.yearColumn}>=@fy` : ''), { sp: species, y: opts.year, fy: opts.fromYear });
    return r.recordset.map((x) => this.toYear(x));
  }
  async saveYear(rec: YearRecord) {
    const dads = [...new Set(rec.coverings.map((c) => c.mate).filter(Boolean))];
    const p: Record<string, unknown> = { id: rec.femaleId, y: rec.year };
    const set: string[] = [];
    for (let i = 0; i < 3; i++) { p[`d${i}`] = dads[i] || null; set.push(`Dad${i + 1}=@d${i}`); }
    for (let i = 0; i < 10; i++) { p[`dt${i}`] = rec.coverings[i]?.date || null; set.push(`Date${i + 1}=@dt${i}`); }
    const w = rec.whelping;
    Object.assign(p, { d11: w?.date || null, live: w?.live ?? null, dead: w?.dead ?? null, fell: w?.fell ?? null, hu: w?.hookedUp ?? null, off: w?.droppedOff ?? null,
      tot: w ? (w.live || 0) + (w.dead || 0) : null, ml: w?.male ?? null, fm: w?.female ?? null });
    set.push('Date11=@d11', 'Live=@live', 'Dead=@dead', 'Fell=@fell', 'HookedUp=@hu', 'DroppedOff=@off', 'Total=@tot', 'Male=@ml', 'Female=@fm');
    [['Male', 'Female', 'ColorFirst'], ['Male2', 'Female2', 'ColorSecond'], ['Male3', 'Female3', 'ColorThird']].forEach(([m, f, c], i) => {
      if (i === 0) return; // Male/Female первой строки цвета — это поля щенения
      const col = rec.colors[i];
      p[`cm${i}`] = col?.male ?? null; p[`cf${i}`] = col?.female ?? null; set.push(`${m}=@cm${i}`, `${f}=@cf${i}`);
      p[`cc${i}`] = col?.color || null; set.push(`${c}=@cc${i}`);
    });
    p.cc0 = rec.colors[0]?.color || null; set.push('ColorFirst=@cc0');
    const exists = await this.q(`SELECT 1 AS x FROM ${MAP.years} WHERE ID=@id AND ${MAP.yearColumn}=@y`, p);
    if (!exists.recordset.length) await this.q(`INSERT INTO ${MAP.years} (ID, ${MAP.yearColumn}) VALUES (@id, @y)`, p);
    await this.q(`UPDATE ${MAP.years} SET ${set.join(', ')} WHERE ID=@id AND ${MAP.yearColumn}=@y`, p);
  }
  async writeIndicators(rows: Parameters<FarmRepo['writeIndicators']>[0]) {
    for (const r of rows) {
      const p: Record<string, unknown> = { id: r.id };
      const set: string[] = [];
      const put = (col: string, v: unknown) => { p[col] = v; set.push(`${col}=@${col}`); };
      if (r.female) {
        put('full_fYears', r.female.years); put('full_fGaveBirth', r.female.litters); put('full_fProcGaveBirth', r.female.litterPct);
        put('full_fFertility', r.female.fertility); put('full_fProductYield', r.female.yield); put('full_fPreservation', r.female.preservation);
      }
      for (const [pre, m] of [['cur', r.maleCur], ['full', r.maleFull]] as const) if (m) {
        put(`${pre}_mCoveredFemales`, m.covered); put(`${pre}_mGaveBirth`, m.gaveBirth); put(`${pre}_mProcGaveBirth`, m.gaveBirthPct);
        put(`${pre}_mPuppiesBorn`, m.born); put(`${pre}_mFertility`, m.fertility); put(`${pre}_mProductYield`, m.yield); put(`${pre}_mPreservation`, m.preservation);
      }
      if (r.notesCode !== undefined) put('NotesCode', r.notesCode);
      if (set.length) await this.q(`UPDATE ${MAP.animals} SET ${set.join(', ')} WHERE ID=@id`, p);
    }
  }
  async writeSelection(rows: Parameters<FarmRepo['writeSelection']>[0]) {
    for (const r of rows) {
      const p: Record<string, unknown> = { id: r.id };
      const set: string[] = [];
      if (r.status !== undefined) { p.st = r.status || null; set.push('TribalStatusReproductionShort=@st'); }
      if (r.usage !== undefined) { p.us = r.usage; set.push('Usage=@us'); }
      if (r.preUsage !== undefined) { p.pu = r.preUsage; set.push('PreUsage=@pu'); }
      if (r.cls !== undefined) { p.cl = r.cls; set.push('AppraisalClass=@cl'); }
      if (set.length) await this.q(`UPDATE ${MAP.animals} SET ${set.join(', ')} WHERE ID=@id`, p);
    }
  }
}
