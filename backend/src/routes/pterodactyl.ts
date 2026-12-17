import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import { z } from 'zod';
import { getDb } from '../db';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { createProjectBackup, runScheduleAction } from '../services/scheduler';
import { safeExtractZip } from '../utils/zip';
import { getProjectRoot, validateStartCommand } from '../utils/security';
import { recordAudit } from '../services/auditService';

const router = Router();
router.use(requireAuth);

function hasProjectAccess(projectId: string, userId: string, role: string): boolean {
  if (role === 'owner' || role === 'admin') return true;
  const db = getDb();
  const proj = db.prepare(`SELECT owner_id FROM projects WHERE id = ?`).get(projectId) as
    | { owner_id: string }
    | undefined;
  if (!proj) return false;
  if (proj.owner_id === userId) return true;
  const sub = db
    .prepare(`SELECT id FROM project_subusers WHERE project_id = ? AND user_id = ?`)
    .get(projectId, userId);
  return Boolean(sub);
}

// ---------- STARTUP PARAMETERS ----------
const startupSchema = z.object({
  startCommand: z.string().min(2).max(200),
  installCommand: z.string().max(200).optional().default(''),
  restartPolicy: z.enum(['always', 'on-failure', 'never']).optional(),
  eggId: z.string().max(40).nullable().optional(),
  runtimeVersion: z.string().max(24).nullable().optional(),
});

router.put('/:projectId/startup', validateBody(startupSchema), (req, res) => {
  const { projectId } = req.params;
  if (!hasProjectAccess(projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const data = req.body as z.infer<typeof startupSchema>;
  const check = validateStartCommand(data.startCommand);
  if (!check.valid) {
    res.status(400).json({ error: check.reason });
    return;
  }

  const db = getDb();
  db.prepare(
    `UPDATE projects SET
       start_command = ?,
       install_command = ?,
       restart_policy = COALESCE(?, restart_policy),
       egg_id = COALESCE(?, egg_id),
       runtime_version = COALESCE(?, runtime_version),
       updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    data.startCommand,
    data.installCommand,
    data.restartPolicy ?? null,
    data.eggId ?? null,
    data.runtimeVersion ?? null,
    projectId
  );

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'STARTUP_UPDATE',
    targetType: 'project',
    targetId: projectId,
    details: data.startCommand,
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

// ---------- SCHEDULES (CRON TASKS) ----------
const scheduleSchema = z.object({
  name: z.string().min(2).max(64),
  action: z.enum(['start', 'stop', 'restart', 'backup']),
  intervalMinutes: z.number().int().min(1).max(10080),
  isActive: z.boolean().optional().default(true),
});

router.get('/:projectId/schedules', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const rows = getDb()
    .prepare(
      `SELECT id, project_id AS projectId, name, action, interval_minutes AS intervalMinutes,
              is_active AS isActive, last_run_at AS lastRunAt, next_run_at AS nextRunAt, created_at AS createdAt
       FROM project_schedules WHERE project_id = ? ORDER BY created_at DESC`
    )
    .all(req.params.projectId) as Array<Record<string, unknown>>;
  res.json({ schedules: rows.map((r) => ({ ...r, isActive: Boolean(r.isActive) })) });
});

router.post('/:projectId/schedules', validateBody(scheduleSchema), (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const d = req.body as z.infer<typeof scheduleSchema>;
  const id = `sch_${crypto.randomBytes(6).toString('hex')}`;
  const nextRun = new Date(Date.now() + d.intervalMinutes * 60000).toISOString();

  getDb()
    .prepare(
      `INSERT INTO project_schedules (id, project_id, name, action, interval_minutes, is_active, next_run_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, req.params.projectId, d.name, d.action, d.intervalMinutes, d.isActive ? 1 : 0, nextRun);

  res.status(201).json({ ok: true, id });
});

router.post('/:projectId/schedules/:scheduleId/run', async (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  await runScheduleAction(req.params.scheduleId);
  res.json({ ok: true });
});

router.delete('/:projectId/schedules/:scheduleId', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  getDb()
    .prepare(`DELETE FROM project_schedules WHERE id = ? AND project_id = ?`)
    .run(req.params.scheduleId, req.params.projectId);
  res.json({ ok: true });
});

// ---------- BACKUPS ----------
router.get('/:projectId/backups', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const rows = getDb()
    .prepare(
      `SELECT id, project_id AS projectId, name, size_bytes AS sizeBytes,
              checksum_sha256 AS checksumSha256, is_locked AS isLocked, created_at AS createdAt
       FROM project_backups WHERE project_id = ? ORDER BY created_at DESC`
    )
    .all(req.params.projectId) as Array<Record<string, unknown>>;
  res.json({ backups: rows.map((r) => ({ ...r, isLocked: Boolean(r.isLocked) })) });
});

router.post('/:projectId/backups', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const name = typeof req.body?.name === 'string' && req.body.name.trim()
    ? req.body.name.trim()
    : `backup-${new Date().toISOString().slice(0, 10)}`;
  try {
    const result = createProjectBackup(req.params.projectId, name, req.user!.id);
    res.status(201).json({ backup: result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Backup failed' });
  }
});

router.post('/:projectId/backups/:backupId/restore', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const row = getDb()
    .prepare(`SELECT file_path, name FROM project_backups WHERE id = ? AND project_id = ?`)
    .get(req.params.backupId, req.params.projectId) as { file_path: string; name: string } | undefined;

  if (!row || !fs.existsSync(row.file_path)) {
    res.status(404).json({ error: 'Backup file not found' });
    return;
  }
  try {
    const result = safeExtractZip(row.file_path, getProjectRoot(req.params.projectId));
    recordAudit({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'BACKUP_RESTORE',
      targetType: 'project',
      targetId: req.params.projectId,
      details: `${row.name} (${result.extractedFiles} files)`,
      ipAddress: req.ip || '',
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Restore failed' });
  }
});

router.get('/:projectId/backups/:backupId/download', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const row = getDb()
    .prepare(`SELECT file_path, name FROM project_backups WHERE id = ? AND project_id = ?`)
    .get(req.params.backupId, req.params.projectId) as { file_path: string; name: string } | undefined;

  if (!row || !fs.existsSync(row.file_path)) {
    res.status(404).json({ error: 'Backup file not found' });
    return;
  }
  res.download(row.file_path, `${row.name}.zip`);
});

router.delete('/:projectId/backups/:backupId', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare(`SELECT file_path FROM project_backups WHERE id = ? AND project_id = ?`)
    .get(req.params.backupId, req.params.projectId) as { file_path: string } | undefined;
  if (row && fs.existsSync(row.file_path)) fs.unlinkSync(row.file_path);
  db.prepare(`DELETE FROM project_backups WHERE id = ? AND project_id = ?`).run(
    req.params.backupId,
    req.params.projectId
  );
  res.json({ ok: true });
});

// ---------- NETWORK / PORT ALLOCATIONS ----------
const allocSchema = z.object({
  host: z.string().min(1).max(64).optional().default('0.0.0.0'),
  port: z.number().int().min(1024).max(65535),
  notes: z.string().max(120).optional().default(''),
  isPrimary: z.boolean().optional().default(false),
});

router.get('/:projectId/allocations', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const rows = getDb()
    .prepare(
      `SELECT id, project_id AS projectId, host, port, notes, is_primary AS isPrimary, created_at AS createdAt
       FROM project_allocations WHERE project_id = ? ORDER BY is_primary DESC, port ASC`
    )
    .all(req.params.projectId) as Array<Record<string, unknown>>;
  res.json({ allocations: rows.map((r) => ({ ...r, isPrimary: Boolean(r.isPrimary) })) });
});

router.post('/:projectId/allocations', validateBody(allocSchema), (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const d = req.body as z.infer<typeof allocSchema>;
  const db = getDb();
  const id = `alc_${crypto.randomBytes(6).toString('hex')}`;
  try {
    if (d.isPrimary) {
      db.prepare(`UPDATE project_allocations SET is_primary = 0 WHERE project_id = ?`).run(req.params.projectId);
      db.prepare(`UPDATE projects SET port = ? WHERE id = ?`).run(d.port, req.params.projectId);
    }
    db.prepare(
      `INSERT INTO project_allocations (id, project_id, host, port, notes, is_primary)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.projectId, d.host, d.port, d.notes, d.isPrimary ? 1 : 0);
    res.status(201).json({ ok: true, id });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Port already allocated' });
  }
});

router.delete('/:projectId/allocations/:allocId', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  getDb()
    .prepare(`DELETE FROM project_allocations WHERE id = ? AND project_id = ?`)
    .run(req.params.allocId, req.params.projectId);
  res.json({ ok: true });
});

// ---------- SUBUSERS / PERMISSIONS ----------
const subuserSchema = z.object({
  usernameOrEmail: z.string().min(1).max(128),
  permissions: z.array(z.string()).default(['control.console', 'file.read']),
});

router.get('/:projectId/subusers', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const rows = getDb()
    .prepare(
      `SELECT s.id, s.project_id AS projectId, s.user_id AS userId, s.permissions,
              u.username, u.email, u.display_name AS displayName, s.created_at AS createdAt
       FROM project_subusers s
       JOIN users u ON u.id = s.user_id
       WHERE s.project_id = ?`
    )
    .all(req.params.projectId) as Array<Record<string, unknown>>;
  res.json({
    subusers: rows.map((r) => ({
      ...r,
      permissions: JSON.parse(String(r.permissions || '[]')),
    })),
  });
});

router.post('/:projectId/subusers', validateBody(subuserSchema), (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const d = req.body as z.infer<typeof subuserSchema>;
  const db = getDb();
  const user = db
    .prepare(`SELECT id, username FROM users WHERE username = ? OR email = ?`)
    .get(d.usernameOrEmail, d.usernameOrEmail) as { id: string; username: string } | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const id = `sub_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(
    `INSERT INTO project_subusers (id, project_id, user_id, permissions)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(project_id, user_id) DO UPDATE SET permissions = excluded.permissions`
  ).run(id, req.params.projectId, user.id, JSON.stringify(d.permissions));
  res.status(201).json({ ok: true });
});

router.delete('/:projectId/subusers/:subuserId', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  getDb()
    .prepare(`DELETE FROM project_subusers WHERE id = ? AND project_id = ?`)
    .run(req.params.subuserId, req.params.projectId);
  res.json({ ok: true });
});

// ---------- PER-PROJECT ACTIVITY LOG ----------
router.get('/:projectId/activity', (req, res) => {
  if (!hasProjectAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const rows = getDb()
    .prepare(
      `SELECT id, user_id AS userId, username, action, target_type AS targetType,
              target_id AS targetId, details, ip_address AS ipAddress, created_at AS createdAt
       FROM audit_logs WHERE target_id = ? ORDER BY created_at DESC LIMIT 80`
    )
    .all(req.params.projectId);
  res.json({ logs: rows });
});

export default router;
