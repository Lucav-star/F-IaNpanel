#!/usr/bin/env node
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const checkOnly = process.argv.includes('--check');

const dotenv = require(path.join(rootDir, 'backend/node_modules/dotenv'));
const Database = require(path.join(rootDir, 'backend/node_modules/better-sqlite3'));
const bcrypt = require(path.join(rootDir, 'backend/node_modules/bcryptjs'));

const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const sqlitePath = process.env.SQLITE_PATH
  ? path.resolve(rootDir, process.env.SQLITE_PATH)
  : path.join(rootDir, 'data/f-ianpanel.db');

fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
const db = new Database(sqlitePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const schemaPath = path.join(rootDir, 'database/schema.sql');
if (fs.existsSync(schemaPath)) {
  db.exec(fs.readFileSync(schemaPath, 'utf-8'));
}

const existing = db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get();
if (existing.cnt > 0) {
  console.log('ADMIN_EXISTS');
  db.close();
  process.exit(0);
}

if (checkOnly) {
  console.log('ADMIN_MISSING');
  db.close();
  process.exit(0);
}

const username = (process.env.FIAN_ADMIN_USER || 'admin').trim();
const email = (process.env.FIAN_ADMIN_EMAIL || 'admin@localhost.local').trim();
const customProvided = Boolean(process.env.FIAN_ADMIN_PASSWORD);
const plainPassword = process.env.FIAN_ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
const hash = await bcrypt.hash(plainPassword, 12);

db.prepare(
  `INSERT INTO users (id, username, email, password_hash, display_name, role)
   VALUES (?, ?, ?, ?, ?, 'owner')`
).run(crypto.randomUUID(), username, email, hash, 'Panel Owner');

db.close();

if (customProvided) {
  console.log(`ADMIN_CREATED:${username}:CUSTOM`);
} else {
  console.log(`ADMIN_CREATED:${username}:${plainPassword}`);
}
