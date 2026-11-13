import pg from 'pg';
import { config } from '../config';
import type { AppRepo, FarmRepo } from './types';
import { DemoFarmRepo } from './demoFarm';
import { MssqlFarmRepo } from './mssqlFarm';
import { MemoryAppRepo } from './memoryApp';
import { PgAppRepo } from './pgApp';

export function createFarmRepo(): FarmRepo {
  if (config.farmDb === 'mssql') {
    const m = config.mssql;
    return new MssqlFarmRepo({
      server: m.server, port: m.port, database: m.database, user: m.user, password: m.password,
      options: { encrypt: m.encrypt, trustServerCertificate: m.trustServerCertificate },
      pool: { max: 10 },
    }, config.currentYear);
  }
  return new DemoFarmRepo(config.currentYear);
}

export function createPgPool() {
  return new pg.Pool({ connectionString: config.databaseUrl });
}

export function createAppRepo(): AppRepo {
  if (config.appDb === 'postgres') return new PgAppRepo(createPgPool());
  return new MemoryAppRepo(true);
}

export type { AppRepo, FarmRepo, UserRecord } from './types';
