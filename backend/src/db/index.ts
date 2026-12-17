import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { config, ensureDirectories } from '../config';

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;

  ensureDirectories();
  const db = new Database(config.sqlitePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  const schemaFile = fs.existsSync(config.schemaPath)
    ? config.schemaPath
    : path.resolve(__dirname, 'schema.sql');

  if (fs.existsSync(schemaFile)) {
    const schemaSql = fs.readFileSync(schemaFile, 'utf-8');
    db.exec(schemaSql);
  }

  db.prepare(
    `INSERT OR IGNORE INTO schema_migrations (version) VALUES ('001_init')`
  ).run();


  // Idempotent column migrations for Eggs support on existing SQLite databases
  const cols = db.prepare(`PRAGMA table_info(projects)`).all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('egg_id')) {
    db.exec(`ALTER TABLE projects ADD COLUMN egg_id TEXT DEFAULT NULL`);
  }
  if (!colNames.has('runtime_version')) {
    db.exec(`ALTER TABLE projects ADD COLUMN runtime_version TEXT DEFAULT NULL`);
  }

  // Reset transient running states on fresh boot because child processes do not survive container restarts
  db.prepare(
    `UPDATE projects SET status = 'stopped', health_status = 'unknown' WHERE status IN ('running', 'starting', 'stopping')`
  ).run();

  dbInstance = db;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
