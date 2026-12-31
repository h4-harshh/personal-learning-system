import * as SQLite from 'expo-sqlite';
import { OFFLINE_MIGRATIONS } from './schema';

export type SqlBindValue = string | number | null;

export interface SqliteExecutor {
  execAsync: (sql: string) => Promise<void>;
  runAsync: (sql: string, params?: SqlBindValue[]) => Promise<void>;
  getFirstAsync: <T>(sql: string, params?: SqlBindValue[]) => Promise<T | null>;
  getAllAsync: <T>(sql: string, params?: SqlBindValue[]) => Promise<T[]>;
}

let dbInstancePromise: Promise<SqliteExecutor> | null = null;

export async function runOfflineMigrations(db: SqliteExecutor): Promise<number> {
  await db.execAsync(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );`,
  );

  const row = await db.getFirstAsync<{ maxVersion: number | null }>(
    'SELECT MAX(version) as maxVersion FROM schema_migrations;',
  );
  let currentVersion = row?.maxVersion ?? 0;

  for (const migration of OFFLINE_MIGRATIONS) {
    if (migration.version <= currentVersion) continue;
    for (const stmt of migration.statements) {
      await db.execAsync(stmt);
    }
    await db.runAsync(
      'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?);',
      [migration.version, new Date().toISOString()],
    );
    currentVersion = migration.version;
  }

  return currentVersion;
}

export async function getOfflineDb(): Promise<SqliteExecutor> {
  if (!dbInstancePromise) {
    dbInstancePromise = (async () => {
      const db = await SQLite.openDatabaseAsync('pls_offline.db');
      const executor: SqliteExecutor = {
        execAsync: (sql) => db.execAsync(sql),
        runAsync: async (sql, params = []) => {
          await db.runAsync(sql, params);
        },
        getFirstAsync: (sql, params = []) => db.getFirstAsync(sql, params),
        getAllAsync: (sql, params = []) => db.getAllAsync(sql, params),
      };
      await runOfflineMigrations(executor);
      return executor;
    })();
  }
  return dbInstancePromise;
}

export function resetOfflineDbForTesting(): void {
  dbInstancePromise = null;
}
