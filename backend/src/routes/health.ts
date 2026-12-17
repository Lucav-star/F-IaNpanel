import { Router } from 'express';
import os from 'os';
import { getDb } from '../db';
import { getActiveProcessCount } from '../services/processManager';
import { config } from '../config';

const router = Router();

router.get('/', (_req, res) => {
  try {
    const db = getDb();
    db.prepare('SELECT 1').get();
    res.json({
      status: 'ok',
      app: 'F-IaNpanel',
      version: '1.0.0',
      database: 'connected',
      uptimeSeconds: Math.floor(process.uptime()),
      hostUptimeSeconds: Math.floor(os.uptime()),
      activeProcesses: getActiveProcessCount(),
      environment: config.nodeEnv,
      port: config.port,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      message: err instanceof Error ? err.message : 'Health check failed',
    });
  }
});

export default router;
