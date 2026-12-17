import { Router } from 'express';
import { getDb } from '../db';
import { requireAuth } from '../middleware/auth';
import { getLatestMetrics, getMetricsHistory, sampleSystemMetrics } from '../services/monitoring';
import { getActiveProcessCount } from '../services/processManager';
import { getRecentAudits } from '../services/auditService';

const router = Router();
router.use(requireAuth);

router.get('/overview', async (req, res) => {
  const db = getDb();
  const isPrivileged = req.user!.role === 'owner' || req.user!.role === 'admin';
  const current = getLatestMetrics() ?? (await sampleSystemMetrics());

  const projectWhere = isPrivileged ? '' : `WHERE owner_id = '${req.user!.id.replace(/'/g, '')}'`;

  const counts = db
    .prepare(
      `SELECT
        COUNT(*) AS totalProjects,
        SUM(CASE WHEN type = 'telegram_bot' THEN 1 ELSE 0 END) AS totalBots,
        SUM(CASE WHEN type = 'telegram_bot' AND status = 'running' THEN 1 ELSE 0 END) AS runningBots,
        SUM(CASE WHEN type = 'api_service' THEN 1 ELSE 0 END) AS totalApis,
        SUM(CASE WHEN type = 'api_service' AND status = 'running' THEN 1 ELSE 0 END) AS runningApis,
        SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) AS runningTotal,
        SUM(CASE WHEN status = 'crashed' OR status = 'error' THEN 1 ELSE 0 END) AS errorTotal
       FROM projects ${projectWhere}`
    )
    .get();

  const history = getMetricsHistory(30);
  const recentActivities = getRecentAudits(15);

  res.json({
    metrics: current,
    counts: {
      ...(counts as Record<string, number>),
      activeProcesses: getActiveProcessCount(),
    },
    history,
    recentActivities,
  });
});

router.get('/current', async (_req, res) => {
  const current = getLatestMetrics() ?? (await sampleSystemMetrics());
  res.json({ metrics: current });
});

router.get('/history', (req, res) => {
  const minutes = parseInt(String(req.query.minutes || '60'), 10) || 60;
  res.json({ history: getMetricsHistory(minutes) });
});

export default router;
