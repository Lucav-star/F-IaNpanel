import crypto from 'crypto';
import { getDb } from '../db';

export interface AuditInput {
  userId?: string | null;
  username?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: string;
  ipAddress?: string;
}

export function recordAudit(input: AuditInput): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, username, action, target_type, target_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      input.userId ?? null,
      input.username ?? null,
      input.action,
      input.targetType,
      input.targetId ?? null,
      input.details ?? '',
      input.ipAddress ?? ''
    );
  } catch (err) {
    console.error('[AUDIT] Failed to record audit log:', err);
  }
}

export function getRecentAudits(limit = 30) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, user_id AS userId, username, action, target_type AS targetType,
              target_id AS targetId, details, ip_address AS ipAddress, created_at AS createdAt
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(Math.min(limit, 200));
}
