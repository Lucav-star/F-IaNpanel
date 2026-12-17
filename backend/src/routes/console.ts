import { Router } from 'express';
import { getDb } from '../db';
import { requireAuth } from '../middleware/auth';
import { clearProjectLogs, getProjectLogs } from '../services/processManager';

const router = Router();
router.use(requireAuth);

function canAccess(projectId: string, userId: string, role: string): boolean {
  if (role === 'owner' || role === 'admin') return true;
  const db = getDb();
  const row = db.prepare(`SELECT owner_id FROM projects WHERE id = ?`).get(projectId) as
    | { owner_id: string }
    | undefined;
  return row?.owner_id === userId;
}

router.get('/:projectId/logs', (req, res) => {
  if (!canAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const limit = parseInt(String(req.query.limit || '300'), 10) || 300;
  res.json({ logs: getProjectLogs(req.params.projectId, limit) });
});

router.post('/:projectId/clear', (req, res) => {
  if (!canAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  clearProjectLogs(req.params.projectId);
  res.json({ ok: true });
});

export default router;
