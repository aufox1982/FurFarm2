/** Отбор зверей: расчёт показателей, пул зверей для формы отбора, проведение отбора, сохранённые отборы, справочники */
import { Router } from 'express';
import { z } from 'zod';
import {
  MODES, indicatorsReady, femaleIndicators, maleIndicators, modeKey, notesCodes, poolFor, runSelection, validate,
  type Animal, type ModeId, type SelectionInput, type SelectionPool,
} from '@plem/shared';
import { HttpError, type AuthedRequest } from '../auth';
import type { AppRepo, FarmRepo } from '../repo';
import { h } from './util';

const condSchema = z.object({
  from: z.number().nullable().optional(), to: z.number().nullable().optional(), values: z.array(z.string()).optional(),
});
const inputSchema = z.object({
  mode: z.enum(['F', 'M', 'YP', 'YF']),
  sex: z.enum(['F', 'M']).optional(),
  name: z.string().max(200),
  filters: z.record(z.array(z.string())),
  thresholds: z.record(z.record(condSchema)),
  cull: z.array(z.string()).default([]),
  keepClasses: z.number().int().min(1).max(5).default(2),
  onlyPreselected: z.boolean().default(true),
});

export function selectionRoutes(farm: FarmRepo, app: AppRepo, currentYear: number) {
  const r = Router();

  /** Расчёт показателей воспроизводства и запись в farm_data */
  async function calculate(species: Animal['species'], groups: ('F' | 'M')[]) {
    const log: string[] = [];
    const params = (await app.getCalcParams()).find((p) => p.species === species);
    const fromYear = params?.startYear;
    const all = await farm.listYears(species);
    const counted = fromYear ? all.filter((y) => y.year >= fromYear) : all;
    if (groups.includes('F')) {
      const females = await farm.listAnimals(species, { group: 'female' });
      const byF = new Map<string, typeof all>();
      for (const y of all) { const l = byF.get(y.femaleId) || []; l.push(y); byF.set(y.femaleId, l); }
      await farm.writeIndicators(females.map((f) => ({
        id: f.id, female: femaleIndicators(byF.get(f.id) || [], f.birthYear, currentYear), notesCode: notesCodes(byF.get(f.id) || [], currentYear).join(','),
      })));
      log.push(`Самки: рассчитано ${females.length} (full_f*, NotesCode)`);
    }
    if (groups.includes('M')) {
      const males = await farm.listAnimals(species, { group: 'male' });
      const baseline = await app.getMaleBaseline(species);
      const cur = all.filter((y) => y.year === currentYear);
      await farm.writeIndicators(males.map((m) => ({ id: m.id, maleCur: maleIndicators(m.id, cur), maleFull: maleIndicators(m.id, counted, baseline.get(m.id)) })));
      log.push(`Самцы: рассчитано ${males.length} (cur_m*, full_m*)` + (fromYear ? `; за все годы — итоги на ${params!.totalsYear} + ${fromYear}…${currentYear}` : ''));
    }
    log.push('Запись в dbo.FarmAnimals завершена');
    return log;
  }

  r.post('/indicators/calc', h(async (req, res) => {
    const a = req as AuthedRequest;
    const groups = z.array(z.enum(['F', 'M'])).min(1).parse(req.body.groups);
    res.json({ log: await calculate(a.species!, groups) });
  }));

  /** Данные для формы отбора: звери группы, родители (для молодняка), уже обработанные ID и история */
  r.get('/selection/pool', h(async (req, res) => {
    const a = req as AuthedRequest;
    const mode = z.enum(['F', 'M', 'YP', 'YF']).parse(req.query.mode) as ModeId;
    const sex = req.query.sex === 'M' ? 'M' : 'F';
    const all = await farm.listAnimals(a.species!);
    const animals = poolFor(mode, all, sex);
    const parentIds = new Set(animals.flatMap((x) => [x.mumId, x.dadId]).filter(Boolean) as string[]);
    const key = modeKey(mode, sex);
    const history = await app.listSelections(a.species!, key);
    const out: SelectionPool = { animals, parents: all.filter((x) => parentIds.has(x.id)), usedIds: [...new Set(history.flatMap((s) => s.animalIds))], history };
    res.json(out);
  }));

  r.post('/selection/run', h(async (req, res) => {
    const a = req as AuthedRequest;
    const input = inputSchema.parse(req.body) as SelectionInput;
    const err = validate(input);
    if (err) throw new HttpError(400, err);
    const mode = MODES[input.mode];
    const all = await farm.listAnimals(a.species!);
    if (mode.needsCalc && !indicatorsReady(input.mode, all)) throw new HttpError(400, 'Сначала выполните «Расчёт показателей воспроизводства»');
    const byId = new Map(all.map((x) => [x.id, x]));
    const result = runSelection(input, all, (id) => (id ? byId.get(id) : undefined));
    if (!result.total) throw new HttpError(400, 'Фильтр пуст — нажмите «Зап. фильтр»');
    await farm.writeSelection(result.results.map((x) => ({ id: x.id, status: x.status, usage: x.usage, preUsage: x.preUsage, cls: x.cls })));
    const saved = await app.saveSelection({
      modeKey: modeKey(input.mode, input.sex), species: a.species!, name: input.name.trim(), description: result.description,
      counts: result.counts, total: result.total, kept: result.kept, animalIds: result.results.map((x) => x.id), createdBy: a.user.login,
    });
    res.json({ ...result, saved });
  }));

  r.get('/selection/history', h(async (req, res) => {
    res.json(await app.listSelections((req as AuthedRequest).species!, req.query.key ? String(req.query.key) : undefined));
  }));
  r.delete('/selection/history/:id', h(async (req, res) => {
    await app.deleteSelection(Number(req.params.id), (req as AuthedRequest).species!);
    res.json({ ok: true });
  }));

  /** Справочник значений для фильтров отбора (по виду зверя) */
  r.get('/dictionaries', h(async (req, res) => {
    const all = await farm.listAnimals((req as AuthedRequest).species!);
    const uniq = (f: (a: Animal) => string) => {
      const m = new Map<string, number>();
      for (const a of all) { const v = f(a); if (v) m.set(v, (m.get(v) || 0) + 1); }
      return [...m.entries()].sort((x, y) => x[0].localeCompare(y[0], 'ru')).map(([value, count]) => ({ value, count }));
    };
    res.json({
      color: uniq((a) => a.color), origin: uniq((a) => a.origin), colorMain: uniq((a) => a.appraisal.colorMain), tone: uniq((a) => a.appraisal.tone),
    });
  }));

  return r;
}
