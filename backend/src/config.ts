import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';

const rootEnvPath = path.resolve(process.cwd(), '.env');
const parentEnvPath = path.resolve(process.cwd(), '..', '.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(parentEnvPath)) {
  dotenv.config({ path: parentEnvPath });
} else {
  dotenv.config();
}

const resolveDir = (envValue: string | undefined, fallbackRelative: string): string => {
  const baseDir = fs.existsSync(path.resolve(process.cwd(), 'backend'))
    ? process.cwd()
    : path.resolve(process.cwd(), '..');
  if (!envValue) return path.resolve(baseDir, fallbackRelative);
  return path.isAbsolute(envValue) ? envValue : path.resolve(baseDir, envValue);
};

const ensureSecret = (value: string | undefined, name: string): string => {
  if (value && value.length >= 24 && !value.startsWith('CHANGE_ME')) {
    return value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  if (process.env.NODE_ENV === 'production') {
    console.warn(`[SECURITY] ${name} is missing or default. Generating ephemeral runtime secret. Set ${name} in .env for persistent sessions.`);
  }
  return generated;
};

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: (process.env.NODE_ENV || 'development') === 'production',
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  publicUrl:
    process.env.PUBLIC_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : ''),
  railwayDomain: process.env.RAILWAY_PUBLIC_DOMAIN || '',
  jwtSecret: ensureSecret(process.env.JWT_SECRET, 'JWT_SECRET'),
  sessionSecret: ensureSecret(process.env.SESSION_SECRET, 'SESSION_SECRET'),
  encryptionKey: ensureSecret(process.env.ENCRYPTION_KEY, 'ENCRYPTION_KEY'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  dataDir: resolveDir(process.env.DATA_DIR, 'data'),
  sqlitePath: resolveDir(process.env.SQLITE_PATH, 'data/f-ianpanel.db'),
  projectsDir: resolveDir(process.env.PROJECTS_DIR, 'data/projects'),
  backupDir: resolveDir(process.env.BACKUP_DIR, 'data/backups'),
  logsDir: resolveDir(process.env.LOGS_DIR, 'data/logs'),
  frontendDistDir: resolveDir(undefined, 'frontend/dist'),
  schemaPath: resolveDir(undefined, 'database/schema.sql'),
  maxUploadSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '50', 10),
  maxProjectsPerUser: parseInt(process.env.MAX_PROJECTS_PER_USER || '10', 10),
  maxTotalProcesses: parseInt(process.env.MAX_TOTAL_PROCESSES || '25', 10),
  apiPortStart: parseInt(process.env.API_PORT_START || '3100', 10),
  apiPortEnd: parseInt(process.env.API_PORT_END || '3999', 10),
  metricsIntervalMs: parseInt(process.env.METRICS_INTERVAL_MS || '5000', 10),
  metricsRetentionHours: parseInt(process.env.METRICS_RETENTION_HOURS || '24', 10),
  allowPublicRegistration: process.env.ALLOW_PUBLIC_REGISTRATION === 'true',
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '180', 10),
  authRateLimitMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '15', 10),
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};

export function ensureDirectories(): void {
  for (const dir of [config.dataDir, config.projectsDir, config.backupDir, config.logsDir, path.dirname(config.sqlitePath)]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}
