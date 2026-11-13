import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whelpCode, femaleIndicators, maleIndicators, notesCodes } from './indicators';
import { runSelection, MODES, validate } from './selection';
import type { Animal, YearRecord } from './types';

const rec = (year: number, live: number, dead: number, off: number, mate = 'M1'): YearRecord => ({
  femaleId: 'F1', year, coverings: [{ mate, date: `${year}-02-10` }],
  whelping: { date: `${year}-04-20`, live, dead, fell: 0, hookedUp: 0, droppedOff: off, male: 0, female: 0 }, colors: [], offspringUsage: '',
});

test('шифр щенения', () => {
  assert.equal(whelpCode(null), 'п');
  assert.equal(whelpCode({ date: '2026-04-01', live: 5, dead: 1, fell: 0, hookedUp: 0, droppedOff: 0, male: 0, female: 0 }), 'б');
  assert.equal(whelpCode({ date: '2026-04-01', live: 0, dead: 3, fell: 0, hookedUp: 0, droppedOff: 0, male: 0, female: 0 }), 'н');
  assert.equal(whelpCode({ date: '2026-04-01', live: 0, dead: 0, fell: 0, hookedUp: 0, droppedOff: 0, male: 0, female: 0 }), 'а');
});

test('показатели самки и самца', () => {
  const recs = [rec(2024, 6, 1, 5), rec(2025, 8, 0, 6), rec(2026, 0, 0, 0)];
  recs[2].whelping = null;
  const f = femaleIndicators(recs, 2023, 2026);
  assert.equal(f.years, 3);
  assert.equal(f.litters, 2);
  assert.equal(f.fertility, 7.5);
  assert.equal(f.preservation, Math.round(11 / 14 * 100));
  assert.deepEqual(notesCodes(recs, 2026), ['1П']);
  const m = maleIndicators('M1', recs);
  assert.equal(m.covered, 3);
  assert.equal(m.gaveBirth, 2);
  assert.equal(m.born, 15);
});

test('отбор самок: первый подходящий статус, выбраковка', () => {
  const mk = (id: string, pct: number, code = ''): Animal => ({
    id, species: 'Лисица', sex: 'F', group: 'female', brigade: 1, shed: '1', cage: '1', chip: '', color: 'сч', origin: 'ф', birthYear: 2022,
    appraisal: { weight: 7, length: 70, cls: 2, quality: 3, colorMain: '', tone: '', hue: '', extra1: '', extra2: '', extra3: '', extra4: '', extra5: '' },
    mumId: null, dadId: null, status: '', usage: '', preUsage: '', notesCode: code,
    female: { years: 3, litters: 3, litterPct: pct, fertility: 9, yield: 5, preservation: 90, lastLive: 6, lastDroppedOff: 5 },
  });
  const animals = [mk('1', 95), mk('2', 60), mk('3', 95, '2П')];
  const input = { mode: 'F' as const, name: 'тест', filters: { color: ['сч'], origin: ['ф'], birthYear: ['2022'] }, thresholds: MODES.F.defaults, cull: ['2П'], keepClasses: 2, onlyPreselected: false };
  assert.equal(validate(input), null);
  const r = runSelection(input, animals, () => undefined);
  assert.equal(r.results.find((x) => x.id === '1')!.status, 'СЭ');
  assert.equal(r.results.find((x) => x.id === '2')!.status, 'ПП');
  assert.equal(r.results.find((x) => x.id === '3')!.status, 'М');
  assert.equal(r.kept, 2);
});
