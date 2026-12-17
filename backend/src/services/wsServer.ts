import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import url from 'url';
import { verifyToken, AuthUser } from '../middleware/auth';
import { getDb } from '../db';
import { ConsoleLogEntry, getProjectLogs } from './processManager';
import { SystemMetrics } from './monitoring';

interface AuthenticatedSocket extends WebSocket {
  user?: AuthUser;
  subscribedProjects: Set<string>;
  subscribeMetrics: boolean;
  isAlive: boolean;
}

let wss: WebSocketServer | null = null;

function canAccessProject(user: AuthUser, projectId: string): boolean {
  if (user.role === 'owner' || user.role === 'admin') return true;
  const db = getDb();
  const row = db
    .prepare(`SELECT owner_id FROM projects WHERE id = ?`)
    .get(projectId) as { owner_id: string } | undefined;
  return row?.owner_id === user.id;
}

export function initWebSocketServer(server: HttpServer): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (rawWs, req) => {
    const ws = rawWs as AuthenticatedSocket;
    ws.subscribedProjects = new Set();
    ws.subscribeMetrics = false;
    ws.isAlive = true;

    const parsed = url.parse(req.url || '', true);
    let token = typeof parsed.query.token === 'string' ? parsed.query.token : '';

    if (!token && req.headers.cookie) {
      const match = req.headers.cookie.match(/(?:^|;\s*)fian_token=([^;]+)/);
      if (match) token = decodeURIComponent(match[1]);
    }

    const user = token ? verifyToken(token) : null;
    if (!user) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    ws.user = user;
    ws.send(JSON.stringify({ type: 'connected', user: { id: user.id, username: user.username, role: user.role } }));

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString('utf-8')) as {
          type?: string;
          projectId?: string;
        };

        if (msg.type === 'subscribe_console' && msg.projectId && ws.user) {
          if (!canAccessProject(ws.user, msg.projectId)) {
            ws.send(JSON.stringify({ type: 'error', message: 'Forbidden' }));
            return;
          }
          ws.subscribedProjects.add(msg.projectId);
          const history = getProjectLogs(msg.projectId, 200);
          ws.send(JSON.stringify({ type: 'console_history', projectId: msg.projectId, logs: history }));
        } else if (msg.type === 'unsubscribe_console' && msg.projectId) {
          ws.subscribedProjects.delete(msg.projectId);
        } else if (msg.type === 'subscribe_metrics') {
          ws.subscribeMetrics = true;
        } else if (msg.type === 'unsubscribe_metrics') {
          ws.subscribeMetrics = false;
        }
      } catch {
        // Ignore malformed packets
      }
    });
  });

  const heartbeat = setInterval(() => {
    if (!wss) return;
    wss.clients.forEach((rawClient) => {
      const client = rawClient as AuthenticatedSocket;
      if (!client.isAlive) {
        client.terminate();
        return;
      }
      client.isAlive = false;
      client.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));
}

export function broadcastConsoleLog(entry: ConsoleLogEntry): void {
  if (!wss) return;
  const payload = JSON.stringify({ type: 'console_log', ...entry });
  wss.clients.forEach((rawClient) => {
    const client = rawClient as AuthenticatedSocket;
    if (client.readyState === WebSocket.OPEN && client.subscribedProjects.has(entry.projectId)) {
      client.send(payload);
    }
  });
}

export function broadcastProjectStatus(
  projectId: string,
  status: string,
  meta?: Record<string, unknown>
): void {
  if (!wss) return;
  const payload = JSON.stringify({ type: 'project_status', projectId, status, ...meta });
  wss.clients.forEach((rawClient) => {
    const client = rawClient as AuthenticatedSocket;
    if (client.readyState === WebSocket.OPEN && client.user && canAccessProject(client.user, projectId)) {
      client.send(payload);
    }
  });
}

export function broadcastSystemMetrics(metrics: SystemMetrics): void {
  if (!wss) return;
  const payload = JSON.stringify({ type: 'system_metrics', data: metrics });
  wss.clients.forEach((rawClient) => {
    const client = rawClient as AuthenticatedSocket;
    if (client.readyState === WebSocket.OPEN && client.subscribeMetrics) {
      client.send(payload);
    }
  });
}
