import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import { z } from 'zod';
import { getDb } from '../db';
import { config } from '../config';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  allocateAvailablePort,
  getProcessRuntimeStats,
  installProjectDependencies,
  restartProjectProcess,
  startProjectProcess,
  stopProjectProcess,
} from '../services/processManager';
import { ensureProjectDir } from '../services/fileService';
import { recordAudit } from '../services/auditService';
import { decryptSecret, encryptSecret, getProjectRoot, maskSecret, sanitizeEnvKey, validateStartCommand } from '../utils/security';

const router = Router();
router.use(requireAuth);

const createProjectSchema = z.object({
  name: z.string().min(2).max(64),
  description: z.string().max(240).optional().default(''),
  type: z.enum(['telegram_bot', 'api_service']),
  runtime: z.enum(['nodejs', 'python']),
  runtimeVersion: z.string().max(24).nullable().optional(),
  eggId: z.string().max(40).nullable().optional(),
  framework: z.enum(['express', 'fastify', 'flask', 'fastapi', 'custom']).nullable().optional(),
  startCommand: z.string().min(2).max(200),
  installCommand: z.string().max(200).optional().default(''),
  restartPolicy: z.enum(['always', 'on-failure', 'never']).optional().default('on-failure'),
  healthCheckPath: z.string().max(120).optional().default('/health'),
  publicUrl: z.string().max(255).nullable().optional(),
});

const updateProjectSchema = createProjectSchema.partial();

const envVarSchema = z.object({
  key: z.string().min(1).max(64),
  value: z.string().max(4096),
  isSecret: z.boolean().optional().default(true),
});

function serializeProject(row: Record<string, unknown>) {
  const id = String(row.id);
  const stats = getProcessRuntimeStats(id);
  const db = getDb();
  const envCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM project_env_vars WHERE project_id = ?`).get(id) as {
      cnt: number;
    }
  ).cnt;

  return {
    id,
    ownerId: String(row.owner_id),
    name: String(row.name),
    description: String(row.description || ''),
    type: row.type,
    runtime: row.runtime,
    runtimeVersion: row.runtime_version ?? null,
    eggId: row.egg_id ?? null,
    framework: row.framework ?? null,
    status: row.status,
    startCommand: String(row.start_command),
    installCommand: String(row.install_command || ''),
    restartPolicy: row.restart_policy,
    port: row.port ?? null,
    publicUrl: row.public_url ?? null,
    healthCheckPath: String(row.health_check_path || '/health'),
    healthStatus: row.health_status || 'unknown',
    pid: stats.pid,
    cpuPercent: stats.cpuPercent,
    memoryMb: stats.memoryMb,
    uptimeSeconds: stats.uptimeSeconds,
    restartCount: Number(row.restart_count || 0),
    lastExitCode: row.last_exit_code ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    envCount,
  };
}

function getAuthorizedProject(projectId: string, userId: string, role: string) {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId) as
    | Record<string, unknown>
    | undefined;
  if (!row) return { error: 404 as const, row: null };
  if (role !== 'owner' && role !== 'admin' && row.owner_id !== userId) {
    return { error: 403 as const, row: null };
  }
  return { error: null, row };
}

router.get('/', (req, res) => {
  const db = getDb();
  const typeFilter = typeof req.query.type === 'string' ? req.query.type : '';
  const isPrivileged = req.user!.role === 'owner' || req.user!.role === 'admin';

  let rows: Array<Record<string, unknown>>;
  if (isPrivileged) {
    rows = typeFilter
      ? (db.prepare(`SELECT * FROM projects WHERE type = ? ORDER BY created_at DESC`).all(typeFilter) as Array<Record<string, unknown>>)
      : (db.prepare(`SELECT * FROM projects ORDER BY created_at DESC`).all() as Array<Record<string, unknown>>);
  } else {
    rows = typeFilter
      ? (db.prepare(`SELECT * FROM projects WHERE owner_id = ? AND type = ? ORDER BY created_at DESC`).all(req.user!.id, typeFilter) as Array<Record<string, unknown>>)
      : (db.prepare(`SELECT * FROM projects WHERE owner_id = ? ORDER BY created_at DESC`).all(req.user!.id) as Array<Record<string, unknown>>);
  }

  res.json({ projects: rows.map(serializeProject) });
});

router.post('/', validateBody(createProjectSchema), (req, res) => {
  const db = getDb();
  const data = req.body as z.infer<typeof createProjectSchema>;

  const cmdCheck = validateStartCommand(data.startCommand);
  if (!cmdCheck.valid) {
    res.status(400).json({ error: cmdCheck.reason });
    return;
  }

  const userProjectCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM projects WHERE owner_id = ?`).get(req.user!.id) as {
      cnt: number;
    }
  ).cnt;
  if (req.user!.role === 'user' && userProjectCount >= config.maxProjectsPerUser) {
    res.status(403).json({ error: `Project limit reached (${config.maxProjectsPerUser})` });
    return;
  }

  const id = `proj_${crypto.randomBytes(6).toString('hex')}`;
  const port = data.type === 'api_service' ? allocateAvailablePort() : null;

  db.prepare(
    `INSERT INTO projects
      (id, owner_id, name, description, type, runtime, runtime_version, egg_id, framework, start_command, install_command, restart_policy, port, public_url, health_check_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    data.name,
    data.description,
    data.type,
    data.runtime,
    data.runtimeVersion ?? null,
    data.eggId ?? null,
    data.type === 'api_service' ? data.framework || (data.runtime === 'nodejs' ? 'express' : 'fastapi') : null,
    data.startCommand,
    data.installCommand,
    data.restartPolicy,
    port,
    data.publicUrl ?? null,
    data.healthCheckPath || '/health'
  );

  // Create isolated project workspace directory
  ensureProjectDir(id);

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'PROJECT_CREATE',
    targetType: 'project',
    targetId: id,
    details: `${data.name} (${data.type}/${data.runtime})`,
    ipAddress: req.ip || '',
  });

  const created = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as Record<string, unknown>;
  res.status(201).json({ project: serializeProject(created) });
});

router.get('/:id', (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }
  res.json({ project: serializeProject(row) });
});

router.patch('/:id', validateBody(updateProjectSchema), (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  const data = req.body as z.infer<typeof updateProjectSchema>;
  if (data.startCommand) {
    const cmdCheck = validateStartCommand(data.startCommand);
    if (!cmdCheck.valid) {
      res.status(400).json({ error: cmdCheck.reason });
      return;
    }
  }

  const db = getDb();
  db.prepare(
    `UPDATE projects SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      start_command = COALESCE(?, start_command),
      install_command = COALESCE(?, install_command),
      restart_policy = COALESCE(?, restart_policy),
      health_check_path = COALESCE(?, health_check_path),
      public_url = COALESCE(?, public_url),
      framework = COALESCE(?, framework),
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    data.name ?? null,
    data.description ?? null,
    data.startCommand ?? null,
    data.installCommand ?? null,
    data.restartPolicy ?? null,
    data.healthCheckPath ?? null,
    data.publicUrl ?? null,
    data.framework ?? null,
    req.params.id
  );

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'PROJECT_UPDATE',
    targetType: 'project',
    targetId: req.params.id,
    ipAddress: req.ip || '',
  });

  const updated = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
  res.json({ project: serializeProject(updated) });
});

router.delete('/:id', async (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  await stopProjectProcess(req.params.id);
  const root = getProjectRoot(req.params.id);
  if (fs.existsSync(root)) {
    fs.rmSync(root, { recursive: true, force: true });
  }

  const db = getDb();
  db.prepare(`DELETE FROM projects WHERE id = ?`).run(req.params.id);

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'PROJECT_DELETE',
    targetType: 'project',
    targetId: req.params.id,
    details: String(row.name),
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

router.post('/:id/start', async (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  try {
    await startProjectProcess(req.params.id);
    recordAudit({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'PROJECT_START',
      targetType: 'project',
      targetId: req.params.id,
      ipAddress: req.ip || '',
    });
    res.json({ ok: true, status: 'running' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to start project' });
  }
});

router.post('/:id/stop', async (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  await stopProjectProcess(req.params.id);
  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'PROJECT_STOP',
    targetType: 'project',
    targetId: req.params.id,
    ipAddress: req.ip || '',
  });
  res.json({ ok: true, status: 'stopped' });
});

router.post('/:id/restart', async (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  try {
    await restartProjectProcess(req.params.id);
    recordAudit({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'PROJECT_RESTART',
      targetType: 'project',
      targetId: req.params.id,
      ipAddress: req.ip || '',
    });
    res.json({ ok: true, status: 'running' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restart project' });
  }
});

router.post('/:id/install-deps', async (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  try {
    await installProjectDependencies(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Dependency installation failed' });
  }
});

// Environment variables (encrypted at rest, never returned raw for secrets)
router.get('/:id/env', (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  const db = getDb();
  const vars = db
    .prepare(
      `SELECT id, project_id AS projectId, key, value_encrypted, is_secret AS isSecret, updated_at AS updatedAt
       FROM project_env_vars WHERE project_id = ? ORDER BY key ASC`
    )
    .all(req.params.id) as Array<{
    id: string;
    projectId: string;
    key: string;
    value_encrypted: string;
    isSecret: number;
    updatedAt: string;
  }>;

  res.json({
    envVars: vars.map((v) => {
      const plain = decryptSecret(v.value_encrypted);
      return {
        id: v.id,
        projectId: v.projectId,
        key: v.key,
        valuePreview: v.isSecret ? maskSecret(plain) : plain,
        isSecret: Boolean(v.isSecret),
        updatedAt: v.updatedAt,
      };
    }),
  });
});

router.post('/:id/env', validateBody(envVarSchema), (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  const { key, value, isSecret } = req.body as z.infer<typeof envVarSchema>;
  const normalizedKey = key.trim().toUpperCase();
  if (!sanitizeEnvKey(normalizedKey)) {
    res.status(400).json({ error: 'Invalid environment variable key (use A-Z, 0-9, underscore)' });
    return;
  }

  const db = getDb();
  const encrypted = encryptSecret(value);

  db.prepare(
    `INSERT INTO project_env_vars (id, project_id, key, value_encrypted, is_secret)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(project_id, key) DO UPDATE SET
       value_encrypted = excluded.value_encrypted,
       is_secret = excluded.is_secret,
       updated_at = datetime('now')`
  ).run(crypto.randomUUID(), req.params.id, normalizedKey, encrypted, isSecret ? 1 : 0);

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'ENV_UPSERT',
    targetType: 'project',
    targetId: req.params.id,
    details: normalizedKey,
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

router.delete('/:id/env/:key', (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  const db = getDb();
  db.prepare(`DELETE FROM project_env_vars WHERE project_id = ? AND key = ?`).run(
    req.params.id,
    req.params.key.toUpperCase()
  );

  res.json({ ok: true });
});

// API request logs & analytics
router.get('/:id/api-stats', (req, res) => {
  const { error, row } = getAuthorizedProject(req.params.id, req.user!.id, req.user!.role);
  if (error || !row) {
    res.status(error || 404).json({ error: error === 403 ? 'Forbidden' : 'Project not found' });
    return;
  }

  const db = getDb();
  const summary = db
    .prepare(
      `SELECT
         COUNT(*) AS totalRequests,
         SUM(CASE WHEN status_code BETWEEN 200 AND 299 THEN 1 ELSE 0 END) AS status2xx,
         SUM(CASE WHEN status_code BETWEEN 400 AND 499 THEN 1 ELSE 0 END) AS status4xx,
         SUM(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) AS status5xx,
         ROUND(COALESCE(AVG(response_time_ms), 0), 1) AS avgResponseMs
       FROM api_request_logs WHERE project_id = ?`
    )
    .get(req.params.id);

  const logs = db
    .prepare(
      `SELECT id, project_id AS projectId, method, path, status_code AS statusCode,
              response_time_ms AS responseTimeMs, ip_address AS ipAddress, created_at AS createdAt
       FROM api_request_logs WHERE project_id = ?
       ORDER BY created_at DESC LIMIT 50`
    )
    .all(req.params.id);

  res.json({ summary, logs });
});

export default router;
