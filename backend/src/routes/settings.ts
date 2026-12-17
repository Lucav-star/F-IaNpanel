import { Router } from 'express';
import os from 'os';
import { config } from '../config';
import { getDb } from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { getRecentAudits, recordAudit } from '../services/auditService';

const router = Router();
router.use(requireAuth);

router.get('/server', (_req, res) => {
  const db = getDb();
  const customSettings = db.prepare(`SELECT key, value FROM panel_settings`).all() as Array<{
    key: string;
    value: string;
  }>;
  const settingsMap: Record<string, string> = {};
  for (const s of customSettings) settingsMap[s.key] = s.value;

  res.json({
    appName: 'F-IaNpanel',
    version: '1.0.0',
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    nodeVersion: process.version,
    port: config.port,
    publicUrl: config.publicUrl || null,
    railwayDomain: config.railwayDomain || null,
    ephemeralWarning:
      'Railway container filesystems are ephemeral without a persistent Volume. SQLite data and project files may reset when a container is replaced.',
    limits: {
      maxUploadSizeMb: config.maxUploadSizeMb,
      maxProjectsPerUser: config.maxProjectsPerUser,
      maxTotalProcesses: config.maxTotalProcesses,
      apiPortRange: `${config.apiPortStart}-${config.apiPortEnd}`,
    },
    settings: settingsMap,
  });
});

router.put('/server', requireRole('owner', 'admin'), (req, res) => {
  const allowedKeys = new Set(['panelTitle', 'defaultTheme', 'defaultRestartPolicy', 'allowRegistrationBanner']);
  const body = req.body as Record<string, string>;
  const db = getDb();

  const stmt = db.prepare(
    `INSERT INTO panel_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );

  for (const [k, v] of Object.entries(body)) {
    if (allowedKeys.has(k) && typeof v === 'string') {
      stmt.run(k, v.slice(0, 200));
    }
  }

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'SETTINGS_UPDATE',
    targetType: 'panel',
    details: Object.keys(body).filter((k) => allowedKeys.has(k)).join(', '),
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

router.get('/audit-logs', requireRole('owner', 'admin'), (req, res) => {
  const limit = parseInt(String(req.query.limit || '50'), 10) || 50;
  res.json({ logs: getRecentAudits(limit) });
});

export default router;
