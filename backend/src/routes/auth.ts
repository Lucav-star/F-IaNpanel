import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '../db';
import { config } from '../config';
import { requireAuth, requireRole, signToken } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { recordAudit } from '../services/auditService';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(128),
});

const registerSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.string().email().max(128),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(64).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(64).optional(),
  email: z.string().email().max(128).optional(),
  notificationPrefs: z
    .object({
      crashAlerts: z.boolean().optional(),
      healthAlerts: z.boolean().optional(),
      loginAlerts: z.boolean().optional(),
    })
    .optional(),
});

const updateUserRoleSchema = z.object({
  role: z.enum(['owner', 'admin', 'user']),
  isActive: z.boolean().optional(),
});

router.get('/setup-status', (_req, res) => {
  const db = getDb();
  const count = (db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as { cnt: number }).cnt;
  res.json({
    needsSetup: count === 0,
    allowPublicRegistration: config.allowPublicRegistration,
  });
});

router.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res) => {
  const { username, password } = req.body as z.infer<typeof loginSchema>;
  const db = getDb();

  const user = db
    .prepare(
      `SELECT id, username, email, password_hash, display_name, role, is_active
       FROM users WHERE username = ? OR email = ?`
    )
    .get(username, username) as
    | {
        id: string;
        username: string;
        email: string;
        password_hash: string;
        display_name: string;
        role: 'owner' | 'admin' | 'user';
        is_active: number;
      }
    | undefined;

  if (!user || !user.is_active) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    recordAudit({
      username,
      action: 'AUTH_LOGIN_FAILED',
      targetType: 'user',
      targetId: user.id,
      ipAddress: req.ip || '',
    });
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);

  const authUser = {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.display_name,
    role: user.role,
  };
  const token = signToken(authUser);

  res.cookie('fian_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd && Boolean(config.railwayDomain),
    maxAge: 24 * 60 * 60 * 1000,
  });

  recordAudit({
    userId: user.id,
    username: user.username,
    action: 'AUTH_LOGIN',
    targetType: 'user',
    targetId: user.id,
    ipAddress: req.ip || '',
  });

  res.json({ token, user: authUser });
});

router.post('/register', authRateLimiter, validateBody(registerSchema), async (req, res) => {
  const { username, email, password, displayName } = req.body as z.infer<typeof registerSchema>;
  const db = getDb();

  const existingCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as { cnt: number }).cnt;
  const isFirstUser = existingCount === 0;

  if (!isFirstUser && !config.allowPublicRegistration) {
    res.status(403).json({ error: 'Public registration is disabled by administrator' });
    return;
  }

  const conflict = db
    .prepare(`SELECT id FROM users WHERE username = ? OR email = ?`)
    .get(username, email);
  if (conflict) {
    res.status(409).json({ error: 'Username or email is already registered' });
    return;
  }

  const id = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(password, 12);
  const role: 'owner' | 'user' = isFirstUser ? 'owner' : 'user';

  db.prepare(
    `INSERT INTO users (id, username, email, password_hash, display_name, role)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, username, email, passwordHash, displayName || username, role);

  const authUser = {
    id,
    username,
    email,
    displayName: displayName || username,
    role,
  };
  const token = signToken(authUser);

  res.cookie('fian_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd && Boolean(config.railwayDomain),
    maxAge: 24 * 60 * 60 * 1000,
  });

  recordAudit({
    userId: id,
    username,
    action: isFirstUser ? 'OWNER_SETUP' : 'AUTH_REGISTER',
    targetType: 'user',
    targetId: id,
    ipAddress: req.ip || '',
  });

  res.status(201).json({ token, user: authUser });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('fian_token');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, username, email, display_name AS displayName, role,
              is_active AS isActive, notification_prefs AS notificationPrefs,
              created_at AS createdAt, last_login_at AS lastLoginAt
       FROM users WHERE id = ?`
    )
    .get(req.user!.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    user: {
      ...row,
      isActive: Boolean(row.isActive),
      notificationPrefs: JSON.parse(String(row.notificationPrefs || '{}')),
    },
  });
});

router.patch('/me', requireAuth, validateBody(updateProfileSchema), (req, res) => {
  const { displayName, email, notificationPrefs } = req.body as z.infer<typeof updateProfileSchema>;
  const db = getDb();

  if (email) {
    const exists = db
      .prepare(`SELECT id FROM users WHERE email = ? AND id != ?`)
      .get(email, req.user!.id);
    if (exists) {
      res.status(409).json({ error: 'Email already in use' });
      return;
    }
  }

  const current = db
    .prepare(`SELECT display_name, email, notification_prefs FROM users WHERE id = ?`)
    .get(req.user!.id) as { display_name: string; email: string; notification_prefs: string };

  const mergedPrefs = notificationPrefs
    ? { ...JSON.parse(current.notification_prefs || '{}'), ...notificationPrefs }
    : JSON.parse(current.notification_prefs || '{}');

  db.prepare(
    `UPDATE users SET display_name = ?, email = ?, notification_prefs = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(displayName ?? current.display_name, email ?? current.email, JSON.stringify(mergedPrefs), req.user!.id);

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'PROFILE_UPDATE',
    targetType: 'user',
    targetId: req.user!.id,
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

router.post('/change-password', requireAuth, validateBody(changePasswordSchema), async (req, res) => {
  const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
  const db = getDb();

  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(req.user!.id) as { password_hash: string };

  const ok = await bcrypt.compare(currentPassword, row.password_hash);
  if (!ok) {
    res.status(400).json({ error: 'Current password is incorrect' });
    return;
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    newHash,
    req.user!.id
  );

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'PASSWORD_CHANGE',
    targetType: 'user',
    targetId: req.user!.id,
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

// Admin / Owner user management
router.get('/users', requireAuth, requireRole('owner', 'admin'), (_req, res) => {
  const db = getDb();
  const users = db
    .prepare(
      `SELECT id, username, email, display_name AS displayName, role,
              is_active AS isActive, created_at AS createdAt, last_login_at AS lastLoginAt
       FROM users ORDER BY created_at ASC`
    )
    .all()
    .map((u) => ({ ...(u as Record<string, unknown>), isActive: Boolean((u as { isActive: number }).isActive) }));

  res.json({ users });
});

router.patch('/users/:id', requireAuth, requireRole('owner'), validateBody(updateUserRoleSchema), (req, res) => {
  const targetId = req.params.id;
  const { role, isActive } = req.body as z.infer<typeof updateUserRoleSchema>;
  const db = getDb();

  const existing = db.prepare(`SELECT id, role FROM users WHERE id = ?`).get(targetId) as
    | { id: string; role: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  db.prepare(
    `UPDATE users SET role = ?, is_active = COALESCE(?, is_active), updated_at = datetime('now') WHERE id = ?`
  ).run(role, isActive === undefined ? null : isActive ? 1 : 0, targetId);

  recordAudit({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'USER_ROLE_UPDATE',
    targetType: 'user',
    targetId,
    details: `role=${role}, isActive=${isActive ?? 'unchanged'}`,
    ipAddress: req.ip || '',
  });

  res.json({ ok: true });
});

export default router;
