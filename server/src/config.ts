import 'dotenv/config';

const env = process.env;
export const config = {
  port: Number(env.PORT || 4000),
  jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
  corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()),
  currentYear: Number(env.CURRENT_YEAR || new Date().getFullYear()),
  farmDb: (env.FARM_DB || 'demo') as 'demo' | 'mssql',
  mssql: {
    server: env.MSSQL_SERVER || 'localhost',
    /** именованный экземпляр (например MSSQLSERVER01) — через службу SQL Server Browser, UDP 1434 */
    instance: env.MSSQL_INSTANCE || '',
    port: Number(env.MSSQL_PORT || 1433),
    database: env.MSSQL_DATABASE || 'farm_data',
    user: env.MSSQL_USER || '',
    password: env.MSSQL_PASSWORD || '',
    encrypt: env.MSSQL_ENCRYPT === 'true',
    trustServerCertificate: env.MSSQL_TRUST_CERT !== 'false',
  },
  appDb: (env.APP_DB || 'memory') as 'memory' | 'postgres',
  databaseUrl: env.DATABASE_URL || '',
};

if (config.jwtSecret === 'dev-secret-change-me' && env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET не задан');
}
