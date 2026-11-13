/** Смоук-тесты API на демо-данных: npm test -w server */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { MODES } from '@plem/shared';
import { createApp } from './app';
import { DemoFarmRepo } from './repo/demoFarm';
import { MemoryAppRepo } from './repo/memoryApp';

let server: Server;
let base = '';
const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() as any };
};

before(async () => {
  server = createApp(new DemoFarmRepo(2026), new MemoryAppRepo(true), { currentYear: 2026 }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test('вход, вид зверя и доступ', async () => {
  assert.equal((await call('POST', '/api/auth/login', { login: 'ivanova', password: 'wrong' })).status, 401);
  const z = await call('POST', '/api/auth/login', { login: 'ivanova', password: 'demo123' });
  assert.equal(z.body.species, 'Лисица');
  assert.equal((await call('GET', '/api/animals/3150001', undefined, z.body.token)).body.error, 'Доступ к данному виду животного запрещён');
  assert.equal((await call('GET', '/api/selection/pool?mode=F', undefined, z.body.token)).status, 403);
  const adm = await call('POST', '/api/auth/login', { login: 'admin', password: 'demo123' });
  assert.equal(adm.body.needsSpecies, true);
  assert.equal((await call('GET', '/api/animals/1150004', undefined, adm.body.token)).body.error, 'Выберите «Вид животного»');
});

test('АРМ: щенение, гон, местоположение', async () => {
  const { body: { token } } = await call('POST', '/api/auth/login', { login: 'ivanova', password: 'demo123' });
  const card = await call('GET', '/api/animals/1150004', undefined, token);
  assert.equal(card.body.animal.group, 'female');
  const w = await call('PUT', '/api/animals/1150004/whelping', { whelping: { date: '2026-04-22', live: 6, dead: 1, fell: 0, hookedUp: 0, droppedOff: 5, male: 3, female: 3 } }, token);
  assert.deepEqual([w.body.total, w.body.whelpCode], [7, 'б']);
  assert.equal((await call('PUT', '/api/animals/1150004/coverings', { coverings: [{ mate: '1150005', date: '2026-02-10' }] }, token)).status, 400);
  assert.equal((await call('PUT', '/api/animals/1160002/coverings', { coverings: [{ mate: '1150004', date: '2026-02-11' }] }, token)).status, 200);
  const after = await call('GET', '/api/animals/1150004', undefined, token);
  assert.ok(after.body.record.coverings.some((c: any) => c.mate === '1160002'));
  assert.equal((await call('PATCH', '/api/animals/1150004/location', { shed: '7', cage: '15' }, token)).status, 200);
});

test('отбор: расчёт показателей, самки, молодняк', async () => {
  const { body: { token } } = await call('POST', '/api/auth/login', { login: 'kim', password: 'demo123' });
  const noCalc = await call('POST', '/api/selection/run', { mode: 'F', name: 'x', filters: {}, thresholds: MODES.F.defaults, cull: [], keepClasses: 2, onlyPreselected: true }, token);
  assert.equal(noCalc.status, 400);
  const calc = await call('POST', '/api/indicators/calc', { groups: ['F', 'M'] }, token);
  assert.equal(calc.status, 200);
  const pool = await call('GET', '/api/selection/pool?mode=F', undefined, token);
  const filters = { color: ['кр', 'сч', 'цв'], origin: [...new Set<string>(pool.body.animals.map((a: any) => a.origin))], birthYear: [...new Set<string>(pool.body.animals.map((a: any) => String(a.birthYear)))] };
  const run = await call('POST', '/api/selection/run', { mode: 'F', name: 'Основной отбор', filters, thresholds: MODES.F.defaults, cull: ['2П'], keepClasses: 2, onlyPreselected: true }, token);
  assert.equal(run.status, 200);
  assert.equal(run.body.total, 36);
  assert.equal(run.body.saved.name, 'Основной отбор');
  const yp = await call('POST', '/api/selection/run', { mode: 'YP', sex: 'F', name: 'Предв.', filters: { color: ['кр', 'сч', 'цв'], origin: ['ф', 'н', '1/2 A', '1/4 B', '1/8 E', '15/16'] }, thresholds: MODES.YP.defaults, cull: [], keepClasses: 2, onlyPreselected: true }, token);
  assert.equal(yp.status, 200);
  assert.ok(yp.body.total > 0);
  const hist = await call('GET', '/api/selection/history', undefined, token);
  assert.equal(hist.body.length, 2);
});

test('администрирование', async () => {
  const adm = await call('POST', '/api/auth/login', { login: 'admin', password: 'demo123', species: 'Лисица' });
  const created = await call('POST', '/api/admin/users', { login: 'new', fullName: 'Новый зверовод', role: 'Зверовод', species: 'Соболь', brigade: 3, subsystems: ['arm'], blocked: false }, adm.body.token);
  assert.equal(created.status, 201);
  assert.ok(created.body.temporaryPassword);
  const z = await call('POST', '/api/auth/login', { login: 'ivanova', password: 'demo123' });
  assert.equal((await call('GET', '/api/admin/users', undefined, z.body.token)).status, 403);
});
