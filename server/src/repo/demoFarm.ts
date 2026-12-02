/** Демо-реализация farm_data в памяти: детерминированные тестовые данные лисицы. */
import type { Animal, Appraisal, Species, YearRecord } from '@plem/shared';
import type { FarmRepo } from './types';

function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

export function createDemoData(currentYear: number) {
  const r = rng(42);
  const ri = (a: number, b: number) => Math.floor(a + r() * (b - a + 1));
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const COLORS = ['сч', 'цв', 'кр'], ORIG = ['ф', 'н', '1/2 A', '1/4 B', '1/8 E', '15/16'];
  const CMAIN = ['жемчуг', 'золотая', 'красная', 'снежная', 'сиводушка', 'мрамор'], TONES = ['св', 'ср', 'т', 'кр', 'зол'];
  const appr = (young = false): Appraisal => ({
    weight: r1((young ? 4.8 : 5.5) + r() * 3.7), length: ri(young ? 60 : 64, young ? 76 : 78), cls: young ? null : ri(1, 4), quality: ri(1, 5),
    colorMain: pick(CMAIN), tone: pick(TONES), hue: '', extra1: young ? '' : pick(['-', '3', '4', '5']), extra2: young ? '' : pick(['', 'К', 'Н']), extra3: '', extra4: '', extra5: '',
  });
  const base = (id: string, species: Species, sex: 'F' | 'M', group: Animal['group'], birthYear: number): Animal => ({
    id, species, sex, group, brigade: ri(1, 2), shed: String(ri(1, 12)), cage: String(ri(1, 40)), chip: '', color: pick(COLORS), origin: pick(ORIG),
    birthYear, appraisal: appr(group === 'young'), mumId: null, dadId: null, status: '', usage: '', preUsage: '', notesCode: '',
  });
  const animals = new Map<string, Animal>();
  const males: Animal[] = [];
  for (let i = 1; i <= 18; i++) { const a = base(String(1160000 + i), 'Лисица', 'M', 'male', ri(2018, currentYear - 2)); a.status = pick(['СЭ', 'Э', 'ПП', 'ПП', 'П']); animals.set(a.id, a); males.push(a); }
  const years: YearRecord[] = [];
  const females: Animal[] = [];
  for (let i = 1; i <= 36; i++) {
    const a = base(String(1150000 + i), 'Лисица', 'F', 'female', ri(2017, currentYear - 2));
    a.status = pick(['Э', 'ПП', 'ПП', 'П', 'М']);
    animals.set(a.id, a); females.push(a);
    for (let y = (a.birthYear || 2018) + 1; y <= currentYear; y++) {
      const mate = pick(males).id;
      const empty = r() < 0.15;
      const live = empty ? 0 : ri(0, 10), dead = empty ? 0 : ri(0, 2);
      const off = Math.max(0, live - ri(0, 3));
      years.push({
        femaleId: a.id, year: y, coverings: [{ mate, date: `${y}-02-${String(ri(10, 28))}` }],
        whelping: empty && r() < 0.5 ? null : { date: `${y}-04-${String(ri(10, 28))}`, live, dead, fell: ri(0, 1), hookedUp: 0, droppedOff: off, male: Math.floor(live / 2), female: live - Math.floor(live / 2) },
        colors: [], offspringUsage: '',
      });
    }
  }
  const mothers = years.filter((y) => y.year === currentYear && (y.whelping?.live || 0) > 0);
  for (let i = 1; i <= 60; i++) {
    const rec = pick(mothers);
    const a = base(String(1250000 + i), 'Лисица', r() < 0.5 ? 'F' : 'M', 'young', currentYear);
    const mum = animals.get(rec.femaleId)!;
    a.mumId = mum.id; a.dadId = rec.coverings[0].mate; a.color = mum.color; a.brigade = mum.brigade; a.shed = mum.shed;
    animals.set(a.id, a);
  }
  const sable = base('3150001', 'Соболь', 'F', 'female', 2022); sable.brigade = 3; animals.set(sable.id, sable);
  return { animals, years };
}

export class DemoFarmRepo implements FarmRepo {
  readonly kind = 'demo';
  private animals: Map<string, Animal>;
  private years: YearRecord[];
  constructor(currentYear: number) {
    const d = createDemoData(currentYear);
    this.animals = d.animals; this.years = d.years;
  }
  private clone<T>(x: T): T { return JSON.parse(JSON.stringify(x)); }
  async ping() { return `демо-данные: ${this.animals.size} зверей, ${this.years.length} годовых записей`; }
  async getAnimal(id: string) { const a = this.animals.get(id); return a ? this.clone(a) : null; }
  async countByGroup(species: Species) {
    const c = { female: 0, male: 0, young: 0 };
    for (const a of this.animals.values()) if (a.species === species) c[a.group]++;
    return c;
  }
  async listAnimals(species: Species, opts: { group?: Animal['group']; brigade?: number; ids?: string[] } = {}) {
    return [...this.animals.values()].filter((a) => a.species === species && (!opts.group || a.group === opts.group)
      && (!opts.brigade || a.brigade === opts.brigade) && (!opts.ids || opts.ids.includes(a.id))).map((a) => this.clone(a));
  }
  async updateLocation(id: string, shed: string, cage: string) { const a = this.animals.get(id); if (a) { a.shed = shed; a.cage = cage; } }
  async updateAppraisal(id: string, appraisal: Animal['appraisal']) { const a = this.animals.get(id); if (a) a.appraisal = { ...appraisal }; }
  async getYear(femaleId: string, year: number) { const y = this.years.find((r) => r.femaleId === femaleId && r.year === year); return y ? this.clone(y) : null; }
  async listYears(species: Species, opts: { year?: number; fromYear?: number } = {}) {
    return this.years.filter((y) => this.animals.get(y.femaleId)?.species === species && (!opts.year || y.year === opts.year)
      && (!opts.fromYear || y.year >= opts.fromYear)).map((y) => this.clone(y));
  }
  async saveYear(rec: YearRecord) {
    const i = this.years.findIndex((r) => r.femaleId === rec.femaleId && r.year === rec.year);
    if (i >= 0) this.years[i] = this.clone(rec); else this.years.push(this.clone(rec));
  }
  async writeIndicators(rows: Parameters<FarmRepo['writeIndicators']>[0]) {
    for (const r of rows) {
      const a = this.animals.get(r.id); if (!a) continue;
      if (r.female) a.female = r.female;
      if (r.maleCur) a.maleCur = r.maleCur;
      if (r.maleFull) a.maleFull = r.maleFull;
      if (r.notesCode !== undefined) a.notesCode = r.notesCode;
    }
  }
  async writeSelection(rows: Parameters<FarmRepo['writeSelection']>[0]) {
    for (const r of rows) {
      const a = this.animals.get(r.id); if (!a) continue;
      if (r.status !== undefined) a.status = r.status as Animal['status'];
      if (r.usage !== undefined) a.usage = r.usage;
      if (r.preUsage !== undefined) a.preUsage = r.preUsage;
      if (r.cls !== undefined) a.appraisal.cls = r.cls;
    }
  }
}
