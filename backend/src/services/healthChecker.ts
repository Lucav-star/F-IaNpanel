import http from 'http';
import crypto from 'crypto';
import { getDb } from '../db';

let healthTimer: NodeJS.Timeout | null = null;

function checkHttpHealth(port: number, path: string): Promise<{ ok: boolean; statusCode: number; responseTimeMs: number }> {
  return new Promise((resolve) => {
    const start = Date.now();
    const safePath = path.startsWith('/') ? path : `/${path}`;
    const req = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: safePath,
        timeout: 4000,
      },
      (res) => {
        res.resume();
        const statusCode = res.statusCode ?? 0;
        resolve({
          ok: statusCode >= 200 && statusCode < 400,
          statusCode,
          responseTimeMs: Date.now() - start,
        });
      }
    );
    req.on('error', () => {
      resolve({ ok: false, statusCode: 0, responseTimeMs: Date.now() - start });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, statusCode: 0, responseTimeMs: Date.now() - start });
    });
  });
}

export async function runApiHealthChecks(): Promise<void> {
  const db = getDb();
  const apis = db
    .prepare(
      `SELECT id, port, health_check_path FROM projects
       WHERE type = 'api_service' AND status = 'running' AND port IS NOT NULL`
    )
    .all() as Array<{ id: string; port: number; health_check_path: string }>;

  for (const api of apis) {
    const result = await checkHttpHealth(api.port, api.health_check_path || '/health');
    const healthStatus = result.ok ? 'healthy' : 'unhealthy';
    db.prepare(`UPDATE projects SET health_status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      healthStatus,
      api.id
    );

    if (result.statusCode > 0) {
      db.prepare(
        `INSERT INTO api_request_logs (id, project_id, method, path, status_code, response_time_ms, ip_address)
         VALUES (?, ?, 'GET', ?, ?, ?, '127.0.0.1')`
      ).run(
        crypto.randomUUID(),
        api.id,
        api.health_check_path || '/health',
        result.statusCode,
        result.responseTimeMs
      );
    }
  }
}

export function startHealthChecker(): void {
  if (healthTimer) return;
  healthTimer = setInterval(() => {
    void runApiHealthChecks();
  }, 30000);
}

export function stopHealthChecker(): void {
  if (healthTimer) {
    clearInterval(healthTimer);
    healthTimer = null;
  }
}
