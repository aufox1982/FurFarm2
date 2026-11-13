/* Отдельная учётная запись SQL для приложения «Племенная программа».
   Выполнить в SSMS на экземпляре MASTERSAVVATEVO\MSSQLSERVER01 под администратором.
   Замените <НАДЁЖНЫЙ_ПАРОЛЬ> и укажите его в server/.env (MSSQL_PASSWORD). Учётную запись sa приложению не давать. */
USE [master];
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'plem_app')
  CREATE LOGIN [plem_app] WITH PASSWORD = N'<НАДЁЖНЫЙ_ПАРОЛЬ>', CHECK_POLICY = ON, DEFAULT_DATABASE = [farm_data];
GO
USE [farm_data];
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'plem_app')
  CREATE USER [plem_app] FOR LOGIN [plem_app];
GO
/* Чтение и запись только нужных таблиц; удаление и изменение структуры не разрешаются */
GRANT SELECT, INSERT, UPDATE ON [dbo].[FarmAnimals] TO [plem_app];
GRANT SELECT, INSERT, UPDATE ON [dbo].[FarmYears]   TO [plem_app];
/* Нужно для проверки структуры (npm run db:check-farm) */
GRANT VIEW DEFINITION ON SCHEMA::dbo TO [plem_app];
GO
