/**
 * Проверка базы farm_data перед запуском: npm run db:check-farm -w server
 * (в Docker: docker compose run --rm server npm run db:check-farm -w server)
 * Ничего не изменяет — только читает структуру и примеры значений.
 */
import sql from 'mssql';
import { config } from '../config';
import { mssqlConfig } from '../repo';
import { MAP, SEX_CODE_NAMES, birthYearOf } from '../repo/mssqlFarm';

const EXPECTED = {
  [MAP.animals]: ['ID', 'TypeOfBeast', 'SexOfBeast', 'Brigade', 'NumberShed', 'NumberCage', 'NumberChip', 'Color', 'Origin', 'Birthday',
    'AppraisalSizeWeight', 'AppraisalSizeLength', 'AppraisalClass', 'AppraisalQuality', 'AppraisalColorMain', 'AppaisalColorTone', 'AppraisalColor',
    'AppraisalExtra1', 'AppraisalExtra2', 'AppraisalExtra3', 'AppraisalExtra4', 'AppraisalExtra5', 'PedigreeMumNumber', 'PedigreeDad1Number',
    'TribalStatusReproductionShort', 'Usage', 'PreUsage', 'NotesCode',
    'full_fYears', 'full_fGaveBirth', 'full_fProcGaveBirth', 'full_fFertility', 'full_fProductYield', 'full_fPreservation',
    ...['cur', 'full'].flatMap((p) => ['CoveredFemales', 'GaveBirth', 'ProcGaveBirth', 'PuppiesBorn', 'Fertility', 'ProductYield', 'Preservation'].map((c) => `${p}_m${c}`))],
  [MAP.years]: ['ID', MAP.yearColumn, 'Dad1', 'Dad2', 'Dad3', ...Array.from({ length: 11 }, (_, i) => `Date${i + 1}`),
    'Live', 'Dead', 'Fell', 'HookedUp', 'DroppedOff', 'Total', 'Male', 'Female', 'ColorFirst', 'Male2', 'Female2', 'ColorSecond', 'Male3', 'Female3', 'ColorThird'],
};

if (config.farmDb !== 'mssql') console.warn('Внимание: FARM_DB не равно mssql — проверяется подключение из .env всё равно.');
const cfg = mssqlConfig();
console.log(`Подключение: ${cfg.server}${config.mssql.instance ? '\\' + config.mssql.instance : ':' + config.mssql.port} / ${cfg.database} / ${cfg.user}`);
let problems = 0;
try {
  const pool = await new sql.ConnectionPool(cfg as sql.config).connect();
  console.log('✔ Подключение установлено');
  for (const [table, cols] of Object.entries(EXPECTED)) {
    const [schema, name] = table.split('.');
    const r = await pool.request().input('s', schema).input('t', name)
      .query('SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=@s AND TABLE_NAME=@t');
    if (!r.recordset.length) { console.log(`✖ Таблица ${table} не найдена`); problems++; continue; }
    const have = new Map(r.recordset.map((x) => [String(x.COLUMN_NAME).toLowerCase(), x.DATA_TYPE]));
    const missing = cols.filter((c) => !have.has(c.toLowerCase()));
    console.log(`${missing.length ? '✖' : '✔'} ${table}: ${r.recordset.length} колонок` + (missing.length ? `, нет: ${missing.join(', ')}` : ''));
    problems += missing.length;
    if (table === MAP.years && missing.includes(MAP.yearColumn)) {
      const cand = r.recordset.map((x) => x.COLUMN_NAME).filter((c: string) => /year|god|год/i.test(c));
      console.log(`   Колонка года «${MAP.yearColumn}» не найдена. Похожие: ${cand.join(', ') || 'нет'} — поправьте MAP.yearColumn в server/src/repo/mssqlFarm.ts`);
    }
  }
  const stat = async (title: string, q: string) => {
    try { const r = await pool.request().query(q); console.log(`  ${title}: ${r.recordset.map((x) => `${x.v ?? 'NULL'} (${x.c})`).join(', ')}`); } catch (e) { console.log(`  ${title}: ошибка — ${(e as Error).message}`); }
  };
  console.log('Значения (проверьте, что совпадают с ожиданиями приложения):');
  await stat('TypeOfBeast', `SELECT TOP 10 TypeOfBeast AS v, COUNT(*) AS c FROM ${MAP.animals} GROUP BY TypeOfBeast ORDER BY c DESC`);
  try {
    const r = await pool.request().query(`SELECT SexOfBeast AS v, COUNT(*) AS c FROM ${MAP.animals} GROUP BY SexOfBeast ORDER BY SexOfBeast`);
    console.log('  SexOfBeast:');
    for (const x of r.recordset) {
      const code = String(x.v ?? '').trim();
      const active = MAP.sexCodes.has(code);
      console.log(`    ${code || 'NULL'} — ${SEX_CODE_NAMES[code] || 'НЕИЗВЕСТНЫЙ КОД'}: ${x.c}${active ? ' (в работе)' : ' (не показывается)'}`);
      if (!SEX_CODE_NAMES[code]) problems++;
    }
  } catch (e) { console.log(`  SexOfBeast: ошибка — ${(e as Error).message}`); }
  await stat('Действующий молодняк по видам (коды 3, 4)', `SELECT TypeOfBeast AS v, COUNT(*) AS c FROM ${MAP.animals} WHERE SexOfBeast IN ('3','4') GROUP BY TypeOfBeast`);
  const sample = await pool.request().query(`SELECT TOP 2000 ID, Birthday FROM ${MAP.animals} WHERE SexOfBeast IN (${[...MAP.sexCodes.keys()].map((c) => `'${c}'`).join(',')}) ORDER BY NEWID()`);
  const years = new Map<string, number>();
  for (const r of sample.recordset) { const y = String(birthYearOf(String(r.ID), r.Birthday, config.currentYear) ?? 'не определён'); years.set(y, (years.get(y) || 0) + 1); }
  console.log(`  Год рождения (выборка 2000 действующих зверей): ${[...years.entries()].sort().map(([y, c]) => `${y} (${c})`).join(', ')}`);
  console.log(`  Год берётся из цифр ID ${MAP.birthYearDigits || '—'} (FARM_BIRTHYEAR_ID_DIGITS), если в Birthday нет года`);
  await pool.close();
} catch (e) {
  problems++;
  console.log(`✖ Ошибка подключения: ${(e as Error).message}`);
  console.log('  Проверьте: TCP/IP включён, порт открыт в брандмауэре, смешанная аутентификация, логин и пароль (см. DEPLOY_WINDOWS.md)');
}
console.log(problems ? `Найдено проблем: ${problems}` : 'Всё в порядке');
process.exit(problems ? 1 : 0);
