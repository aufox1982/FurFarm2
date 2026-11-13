-- Служебная база приложения (PostgreSQL). Учётные данные о зверях остаются в farm_data (MS SQL).

CREATE TABLE IF NOT EXISTS users (
  id              SERIAL PRIMARY KEY,
  login           TEXT NOT NULL UNIQUE,
  full_name       TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  role            TEXT NOT NULL,
  species         TEXT NULL,          -- закреплённый вид зверя; NULL — выбор при входе
  brigade         INTEGER NULL,
  subsystems      TEXT[] NOT NULL DEFAULT '{arm}',
  blocked         BOOLEAN NOT NULL DEFAULT FALSE,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Параметры расчёта «за все годы» по виду: год начала учёта и год загруженных итогов
CREATE TABLE IF NOT EXISTS calc_params (
  species     TEXT PRIMARY KEY,
  start_year  INTEGER NOT NULL,
  totals_year INTEGER NOT NULL
);

-- Итоги показателей самцов на год начала учёта (ПОКР_ИтогиНа2025 и т.п.), загружаются из Excel
CREATE TABLE IF NOT EXISTS male_baseline (
  species   TEXT NOT NULL,
  animal_id TEXT NOT NULL,
  covered   INTEGER NOT NULL DEFAULT 0,
  gave_birth INTEGER NOT NULL DEFAULT 0,
  born      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (species, animal_id)
);

-- Сохранённые отборы (нижняя таблица листа «Отбор стадо самки»)
CREATE TABLE IF NOT EXISTS selections (
  id          SERIAL PRIMARY KEY,
  mode_key    TEXT NOT NULL,
  species     TEXT NOT NULL,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  counts      JSONB NOT NULL,
  total       INTEGER NOT NULL,
  kept        INTEGER NOT NULL,
  animal_ids  TEXT[] NOT NULL,
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (mode_key, species, name)
);

INSERT INTO calc_params (species, start_year, totals_year) VALUES
  ('Лисица', 2026, 2025), ('Норка', 2027, 2026), ('Соболь', 2027, 2026)
ON CONFLICT (species) DO NOTHING;
