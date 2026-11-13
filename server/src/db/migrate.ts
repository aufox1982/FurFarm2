/** Создаёт таблицы служебной базы PostgreSQL: npm run db:migrate -w server */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createPgPool } from '../repo';

const here = dirname(fileURLToPath(import.meta.url));
const pool = createPgPool();
await pool.query(readFileSync(join(here, 'schema.sql'), 'utf8'));
console.log('Схема служебной базы создана');
await pool.end();
