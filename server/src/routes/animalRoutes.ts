/** АРМ Зверовода: карточка, местоположение, гон, щенение, цвет помёта, бонитировка, картотека */
import { Router } from 'express';
import { z } from 'zod';
import { whelpCode, type AnimalCard, type YearRecord } from '@plem/shared';
import { HttpError, type AuthedRequest } from '../auth';
import type { FarmRepo } from '../repo';
import { h } from './util';

const intField = z.coerce.number().int().min(0).max(99);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате ГГГГ-ММ-ДД');

export function animalRoutes(farm: FarmRepo, currentYear: number) {
  const r = Router();

  /** Зверь доступен, только если его вид совпадает с видом пользователя */
  async function load(req: AuthedRequest, id: string) {
    const a = await farm.getAnimal(id);
    if (!a) throw new HttpError(404, `Животное с ID ${id} не найдено среди действующих (возможно, в архиве)`);
    if (a.species !== req.species) throw new HttpError(403, 'Доступ к данному виду животного запрещён');
    return a;
  }
  const emptyYear = (femaleId: string): YearRecord => ({ femaleId, year: currentYear, coverings: [], whelping: null, colors: [], offspringUsage: '' });

  r.get('/', h(async (req, res) => {
    const a = req as AuthedRequest;
    const group = req.query.group as 'female' | 'male' | 'young' | undefined;
    const brigade = req.query.brigade ? Number(req.query.brigade) : undefined;
    const limit = Math.min(Number(req.query.limit) || 1000, 20000);
    const list = await farm.listAnimals(a.species!, { group, brigade });
    res.setHeader('X-Total-Count', String(list.length));
    res.json(list.slice(0, limit));
  }));

  /** Количество действующих зверей по группам — для начальной страницы */
  r.get('/summary', h(async (req, res) => { res.json(await farm.countByGroup((req as AuthedRequest).species!)); }));

  r.get('/:id', h(async (req, res) => {
    const a = await load(req as AuthedRequest, req.params.id);
    let record: YearRecord | null = null;
    if (a.group === 'female') record = await farm.getYear(a.id, currentYear);
    if (a.group === 'male') {
      const years = await farm.listYears(a.species, { year: currentYear });
      record = { ...emptyYear(a.id), coverings: years.flatMap((y) => y.coverings.filter((c) => c.mate === a.id).map((c) => ({ mate: y.femaleId, date: c.date }))) };
    }
    const card: AnimalCard = { animal: a, year: currentYear, record, whelpCode: whelpCode(record?.whelping) };
    res.json(card);
  }));

  r.patch('/:id/location', h(async (req, res) => {
    const a = await load(req as AuthedRequest, req.params.id);
    const b = z.object({ shed: z.string().max(10), cage: z.string().max(10) }).parse(req.body);
    await farm.updateLocation(a.id, b.shed.trim(), b.cage.trim());
    res.json({ ok: true });
  }));

  r.put('/:id/coverings', h(async (req, res) => {
    const ar = req as AuthedRequest;
    const a = await load(ar, req.params.id);
    if (a.group === 'young') throw new HttpError(400, 'Гон вносится только для зверей основного стада');
    const list = z.array(z.object({ mate: z.string().min(1, 'Укажите номер'), date: dateStr })).max(10, 'Не более 10 покрытий').parse(req.body.coverings);
    for (const c of list) {
      const m = await farm.getAnimal(c.mate);
      if (!m || m.species !== a.species) throw new HttpError(400, `Зверь ${c.mate} не найден (вид «${a.species}»)`);
      if (m.sex === a.sex || m.group === 'young') throw new HttpError(400, `${c.mate}: нужен ${a.sex === 'F' ? 'самец' : 'самка'} основного стада`);
    }
    if (a.group === 'female') {
      if (new Set(list.map((c) => c.mate)).size > 3) throw new HttpError(400, 'В годовой записи не более 3 самцов (Dad1–Dad3)');
      const rec = (await farm.getYear(a.id, currentYear)) || emptyYear(a.id);
      rec.coverings = list;
      await farm.saveYear(rec);
    } else {
      // самец: покрытия хранятся в годовых записях самок
      const years = await farm.listYears(a.species, { year: currentYear });
      const touched = new Set<string>();
      for (const y of years) if (y.coverings.some((c) => c.mate === a.id)) { y.coverings = y.coverings.filter((c) => c.mate !== a.id); touched.add(y.femaleId); }
      const byFemale = new Map(years.map((y) => [y.femaleId, y]));
      for (const c of list) {
        const y = byFemale.get(c.mate) || emptyYear(c.mate);
        byFemale.set(c.mate, y);
        if (y.coverings.length >= 10) throw new HttpError(400, `У самки ${c.mate} уже 10 покрытий`);
        y.coverings.push({ mate: a.id, date: c.date });
        y.coverings.sort((p, q) => p.date.localeCompare(q.date));
        touched.add(c.mate);
      }
      for (const id of touched) await farm.saveYear(byFemale.get(id)!);
    }
    res.json({ ok: true, count: list.length });
  }));

  r.put('/:id/whelping', h(async (req, res) => {
    const a = await load(req as AuthedRequest, req.params.id);
    if (a.group !== 'female') throw new HttpError(400, 'Щенение вносится только для самок');
    const w = z.object({ date: dateStr, live: intField, dead: intField, fell: intField, hookedUp: intField, droppedOff: intField, male: intField, female: intField }).parse(req.body.whelping);
    const rec = (await farm.getYear(a.id, currentYear)) || emptyYear(a.id);
    rec.whelping = w;
    await farm.saveYear(rec);
    res.json({ ok: true, total: w.live + w.dead, whelpCode: whelpCode(w) });
  }));

  r.put('/:id/colors', h(async (req, res) => {
    const a = await load(req as AuthedRequest, req.params.id);
    if (a.group !== 'female') throw new HttpError(400, 'Цвет помёта вносится только для самок');
    const colors = z.array(z.object({ male: intField.nullable(), female: intField.nullable(), color: z.string().max(20) })).max(3, 'Не более 3 строк').parse(req.body.colors);
    const rec = (await farm.getYear(a.id, currentYear)) || emptyYear(a.id);
    rec.colors = colors;
    // первая строка цвета хранится в тех же колонках Male/Female, что и щенение
    if (rec.whelping && colors[0]) { rec.whelping.male = colors[0].male ?? rec.whelping.male; rec.whelping.female = colors[0].female ?? rec.whelping.female; }
    await farm.saveYear(rec);
    res.json({ ok: true });
  }));

  r.put('/:id/appraisal', h(async (req, res) => {
    const a = await load(req as AuthedRequest, req.params.id);
    const numOrNull = z.union([z.coerce.number(), z.null()]);
    const ap = z.object({
      weight: numOrNull, length: numOrNull, cls: numOrNull, quality: numOrNull, colorMain: z.string(), tone: z.string(), hue: z.string(),
      extra1: z.string(), extra2: z.string(), extra3: z.string(), extra4: z.string(), extra5: z.string(),
    }).parse(req.body.appraisal);
    await farm.updateAppraisal(a.id, ap);
    res.json({ ok: true });
  }));

  return r;
}
