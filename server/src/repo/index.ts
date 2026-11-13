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
    return new MssqlFarmRepo(mssqlConfig(), config.currentYear);
  }
  return new DemoFarmRepo(config.currentYear);
}

/** Параметры подключения к farm_data: фиксированный порт (рекомендуется) или имя экземпляра */
export function mssqlConfig() {
  const m = config.mssql;
  return {
    server: m.server, database: m.database, user: m.user, password: m.password,
    ...(m.instance ? {} : { port: m.port }),
    options: { encrypt: m.encrypt, trustServerCertificate: m.trustServerCertificate, ...(m.instance ? { instanceName: m.instance } : {}) },
    pool: { max: 10 },
    connectionTimeout: 15000,
  };
}

export function createPgPool() {
  return new pg.Pool({ connectionString: config.databaseUrl });
}

export function createAppRepo(): AppRepo {
  if (config.appDb === 'postgres') return new PgAppRepo(createPgPool());
  return new MemoryAppRepo(config.farmDb === 'demo'); // демо-пользователи только с демо-данными
}

export type { AppRepo, FarmRepo, UserRecord } from './types';
