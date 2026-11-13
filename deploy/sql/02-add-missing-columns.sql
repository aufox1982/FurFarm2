/* НЕОБЯЗАТЕЛЬНО. Добавляет в farm_data колонки, которые использует приложение, если их нет.
   Сначала запустите проверку (db:check-farm) и сделайте резервную копию базы.
   Существующие колонки и данные не изменяются. Типы — предположение, сверьте с листами Excel. */
USE [farm_data];
GO
DECLARE @cols TABLE (tbl sysname, col sysname, typ nvarchar(50));
INSERT INTO @cols VALUES
 ('FarmAnimals','TribalStatusReproductionShort','nvarchar(10)'), ('FarmAnimals','Usage','nvarchar(50)'),
 ('FarmAnimals','PreUsage','nvarchar(50)'), ('FarmAnimals','NotesCode','nvarchar(50)'),
 ('FarmAnimals','full_fYears','int'), ('FarmAnimals','full_fGaveBirth','int'), ('FarmAnimals','full_fProcGaveBirth','decimal(9,2)'),
 ('FarmAnimals','full_fFertility','decimal(9,2)'), ('FarmAnimals','full_fProductYield','decimal(9,2)'), ('FarmAnimals','full_fPreservation','decimal(9,2)'),
 ('FarmAnimals','cur_mCoveredFemales','int'), ('FarmAnimals','cur_mGaveBirth','int'), ('FarmAnimals','cur_mProcGaveBirth','decimal(9,2)'),
 ('FarmAnimals','cur_mPuppiesBorn','int'), ('FarmAnimals','cur_mFertility','decimal(9,2)'), ('FarmAnimals','cur_mProductYield','decimal(9,2)'), ('FarmAnimals','cur_mPreservation','decimal(9,2)'),
 ('FarmAnimals','full_mCoveredFemales','int'), ('FarmAnimals','full_mGaveBirth','int'), ('FarmAnimals','full_mProcGaveBirth','decimal(9,2)'),
 ('FarmAnimals','full_mPuppiesBorn','int'), ('FarmAnimals','full_mFertility','decimal(9,2)'), ('FarmAnimals','full_mProductYield','decimal(9,2)'), ('FarmAnimals','full_mPreservation','decimal(9,2)');
DECLARE @t sysname, @c sysname, @y nvarchar(50), @sql nvarchar(400);
DECLARE cur CURSOR LOCAL FAST_FORWARD FOR SELECT tbl, col, typ FROM @cols;
OPEN cur; FETCH NEXT FROM cur INTO @t, @c, @y;
WHILE @@FETCH_STATUS = 0 BEGIN
  IF COL_LENGTH(N'dbo.' + @t, @c) IS NULL BEGIN
    SET @sql = N'ALTER TABLE dbo.' + QUOTENAME(@t) + N' ADD ' + QUOTENAME(@c) + N' ' + @y + N' NULL';
    EXEC sp_executesql @sql; PRINT N'Добавлена колонка ' + @t + N'.' + @c;
  END
  FETCH NEXT FROM cur INTO @t, @c, @y;
END
CLOSE cur; DEALLOCATE cur;
GO
