import * as SQLite from 'expo-sqlite';

/**
 * Banco local único do app. Usado tanto pelas telas quanto pela tarefa de GPS
 * em segundo plano (que roda fora da árvore React), por isso é um singleton
 * e não um <SQLiteProvider>.
 */
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('controle-veiculo.db').then(async (db) => {
      await migrate(db);
      return db;
    });
  }
  return dbPromise;
}

/**
 * Migrações versionadas por PRAGMA user_version.
 * Para evoluir o banco, adicione um novo item ao array (nunca edite os antigos).
 */
const MIGRATIONS: string[] = [
  // v1: veículos, leituras de odômetro, trechos de GPS, abastecimentos, trocas de óleo, configurações
  `
  CREATE TABLE vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    brand TEXT,
    model TEXT NOT NULL,
    year INTEGER NOT NULL,
    plate TEXT,
    tank_liters REAL,
    km_per_liter REAL,
    oil_interval_km INTEGER NOT NULL DEFAULT 10000,
    created_at TEXT NOT NULL
  );

  CREATE TABLE odometer_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    km INTEGER NOT NULL,
    source TEXT NOT NULL,           -- 'manual' | 'photo'
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_readings_vehicle ON odometer_readings(vehicle_id, created_at);

  -- Distância somada pelo GPS entre uma leitura de odômetro e outra.
  CREATE TABLE gps_segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    km REAL NOT NULL,
    recorded_at TEXT NOT NULL
  );
  CREATE INDEX idx_segments_vehicle ON gps_segments(vehicle_id, recorded_at);

  CREATE TABLE fuel_ups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    km INTEGER NOT NULL,
    liters REAL,
    full_tank INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE oil_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    km INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  `,
];

async function migrate(db: SQLite.SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    version += 1;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string | null }>(
    'SELECT value FROM settings WHERE key = ?',
    key,
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string | null): Promise<void> {
  const db = await getDb();
  if (value === null) {
    await db.runAsync('DELETE FROM settings WHERE key = ?', key);
  } else {
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      value,
    );
  }
}

export const nowIso = () => new Date().toISOString();
