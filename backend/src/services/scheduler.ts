import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { config } from '../config';
import { getDb } from '../db';
import { getProjectRoot } from '../utils/security';
import { restartProjectProcess, startProjectProcess, stopProjectProcess } from './processManager';
import { recordAudit } from './auditService';

let schedulerTimer: NodeJS.Timeout | null = null;

export function createProjectBackup(
  projectId: string,
  name: string,
  createdBy: string | null = null
): { id: string; name: string; sizeBytes: number; checksumSha256: string } {
  const projectRoot = getProjectRoot(projectId);
  if (!fs.existsSync(projectRoot)) {
    fs.mkdirSync(projectRoot, { recursive: true });
  }

  const backupDir = path.join(config.backupDir, projectId);
  fs.mkdirSync(backupDir, { recursive: true });

  const id = `bkp_${crypto.randomBytes(6).toString('hex')}`;
  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || id;
  const fileName = `${safeName}-${Date.now()}.zip`;
  const zipPath = path.join(backupDir, fileName);

  const zip = new AdmZip();
  const walkAndAdd = (dir: string, relPrefix: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.git') {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      const arcPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walkAndAdd(fullPath, arcPath);
      } else {
        zip.addLocalFile(fullPath, relPrefix);
      }
    }
  };
  walkAndAdd(projectRoot, '');
  zip.writeZip(zipPath);

  const buf = fs.readFileSync(zipPath);
  const checksumSha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const sizeBytes = buf.length;

  const db = getDb();
  db.prepare(
    `INSERT INTO project_backups (id, project_id, name, file_path, size_bytes, checksum_sha256, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, projectId, name, zipPath, sizeBytes, checksumSha256, createdBy);

  recordAudit({
    userId: createdBy,
    username: createdBy ? null : 'scheduler',
    action: 'BACKUP_CREATE',
    targetType: 'project',
    targetId: projectId,
    details: `${name} (${Math.round(sizeBytes / 1024)} KB)`,
  });

  return { id, name, sizeBytes, checksumSha256 };
}

export async function runScheduleAction(scheduleId: string): Promise<void> {
  const db = getDb();
  const sched = db
    .prepare(
      `SELECT id, project_id, name, action, interval_minutes FROM project_schedules WHERE id = ?`
    )
    .get(scheduleId) as
    | { id: string; project_id: string; name: string; action: string; interval_minutes: number }
    | undefined;

  if (!sched) return;

  try {
    if (sched.action === 'start') {
      await startProjectProcess(sched.project_id);
    } else if (sched.action === 'stop') {
      await stopProjectProcess(sched.project_id);
    } else if (sched.action === 'restart') {
      await restartProjectProcess(sched.project_id);
    } else if (sched.action === 'backup') {
      createProjectBackup(sched.project_id, `auto_${sched.name}`, null);
    }
    recordAudit({
      username: 'scheduler',
      action: `SCHEDULE_RUN_${sched.action.toUpperCase()}`,
      targetType: 'project',
      targetId: sched.project_id,
      details: sched.name,
    });
  } catch (err) {
    console.error(`[SCHEDULER] Failed schedule ${sched.id}:`, err);
  } finally {
    const nextRun = new Date(Date.now() + Math.max(1, sched.interval_minutes) * 60000).toISOString();
    db.prepare(
      `UPDATE project_schedules SET last_run_at = datetime('now'), next_run_at = ? WHERE id = ?`
    ).run(nextRun, sched.id);
  }
}

export function startTaskScheduler(): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(async () => {
    try {
      const db = getDb();
      const nowIso = new Date().toISOString();
      const due = db
        .prepare(
          `SELECT id FROM project_schedules
           WHERE is_active = 1 AND (next_run_at IS NULL OR next_run_at <= ?)`
        )
        .all(nowIso) as Array<{ id: string }>;

      for (const s of due) {
        await runScheduleAction(s.id);
      }
    } catch (err) {
      console.error('[SCHEDULER] Tick error:', err);
    }
  }, 30000);
}

export function stopTaskScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
