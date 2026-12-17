import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { getDb } from '../db';
import { decryptSecret, getProjectRoot, validateStartCommand } from '../utils/security';
import { getProcessResourceUsage } from './monitoring';
import { resolveExecutableForEgg } from './eggs';

export interface ConsoleLogEntry {
  projectId: string;
  stream: 'stdout' | 'stderr' | 'system';
  line: string;
  timestamp: string;
}

interface ManagedProcess {
  projectId: string;
  child: ChildProcess;
  startedAt: number;
  manuallyStopped: boolean;
  restartTimer: NodeJS.Timeout | null;
  cpuPercent: number;
  memoryMb: number;
}

const MAX_LOG_BUFFER = 1000;
const managedProcesses = new Map<string, ManagedProcess>();
const logBuffers = new Map<string, ConsoleLogEntry[]>();

type LogListener = (entry: ConsoleLogEntry) => void;
type StatusListener = (projectId: string, status: string, meta?: Record<string, unknown>) => void;

let logListener: LogListener | null = null;
let statusListener: StatusListener | null = null;
let resourcePollTimer: NodeJS.Timeout | null = null;

export function setProcessListeners(onLog: LogListener, onStatus: StatusListener): void {
  logListener = onLog;
  statusListener = onStatus;
}

function appendLog(projectId: string, stream: 'stdout' | 'stderr' | 'system', raw: string): void {
  const lines = raw.split(/\r?\n/);
  let buffer = logBuffers.get(projectId);
  if (!buffer) {
    buffer = [];
    logBuffers.set(projectId, buffer);
  }

  for (const line of lines) {
    if (!line.length && stream !== 'system') continue;
    const entry: ConsoleLogEntry = {
      projectId,
      stream,
      line,
      timestamp: new Date().toISOString(),
    };
    buffer.push(entry);
    if (buffer.length > MAX_LOG_BUFFER) {
      buffer.shift();
    }
    if (logListener) logListener(entry);

    // Append to persistent project log file
    try {
      const logFile = path.join(config.logsDir, `${projectId}.log`);
      fs.appendFileSync(logFile, `[${entry.timestamp}] [${stream.toUpperCase()}] ${line}\n`);
    } catch {
      // Non-fatal
    }
  }
}

export function getProjectLogs(projectId: string, limit = 300): ConsoleLogEntry[] {
  const buffer = logBuffers.get(projectId) || [];
  return buffer.slice(-Math.min(limit, MAX_LOG_BUFFER));
}

export function clearProjectLogs(projectId: string): void {
  logBuffers.set(projectId, []);
  const logFile = path.join(config.logsDir, `${projectId}.log`);
  if (fs.existsSync(logFile)) {
    fs.writeFileSync(logFile, '', 'utf-8');
  }
}

export function getActiveProcessCount(): number {
  return managedProcesses.size;
}

export function getProcessRuntimeStats(projectId: string): {
  pid: number | null;
  uptimeSeconds: number;
  cpuPercent: number;
  memoryMb: number;
} {
  const proc = managedProcesses.get(projectId);
  if (!proc) {
    return { pid: null, uptimeSeconds: 0, cpuPercent: 0, memoryMb: 0 };
  }
  return {
    pid: proc.child.pid ?? null,
    uptimeSeconds: Math.floor((Date.now() - proc.startedAt) / 1000),
    cpuPercent: proc.cpuPercent,
    memoryMb: proc.memoryMb,
  };
}

function loadProjectEnv(projectId: string, port: number | null): NodeJS.ProcessEnv {
  const db = getDb();
  const rows = db
    .prepare(`SELECT key, value_encrypted FROM project_env_vars WHERE project_id = ?`)
    .all(projectId) as Array<{ key: string; value_encrypted: string }>;

  // Clean minimal environment to avoid leaking panel secrets (JWT_SECRET, ENCRYPTION_KEY, etc.)
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: process.env.HOME || '/tmp',
    LANG: process.env.LANG || 'en_US.UTF-8',
    NODE_ENV: 'production',
    PYTHONUNBUFFERED: '1',
    FIAN_PROJECT_ID: projectId,
  };

  if (port !== null) {
    env.PORT = String(port);
  }

  for (const row of rows) {
    const val = decryptSecret(row.value_encrypted);
    if (val !== '') {
      env[row.key] = val;
    }
  }

  return env;
}

function updateProjectStatus(projectId: string, status: string, exitCode?: number | null, incrementRestart = false): void {
  const db = getDb();
  if (incrementRestart) {
    db.prepare(
      `UPDATE projects SET status = ?, last_exit_code = ?, restart_count = restart_count + 1, updated_at = datetime('now') WHERE id = ?`
    ).run(status, exitCode ?? null, projectId);
  } else if (exitCode !== undefined) {
    db.prepare(
      `UPDATE projects SET status = ?, last_exit_code = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(status, exitCode, projectId);
  } else {
    db.prepare(`UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      status,
      projectId
    );
  }
  if (statusListener) {
    statusListener(projectId, status, getProcessRuntimeStats(projectId));
  }
}

export function allocateAvailablePort(): number {
  const db = getDb();
  const usedRows = db
    .prepare(`SELECT port FROM projects WHERE port IS NOT NULL`)
    .all() as Array<{ port: number }>;
  const used = new Set(usedRows.map((r) => r.port));

  for (let p = config.apiPortStart; p <= config.apiPortEnd; p++) {
    if (!used.has(p)) return p;
  }
  throw new Error('No available API ports in configured range');
}

export async function startProjectProcess(projectId: string): Promise<void> {
  if (managedProcesses.has(projectId)) {
    throw new Error('Project is already running');
  }

  if (managedProcesses.size >= config.maxTotalProcesses) {
    throw new Error(`Maximum concurrent process limit reached (${config.maxTotalProcesses})`);
  }

  const db = getDb();
  const project = db
    .prepare(
      `SELECT id, name, start_command, restart_policy, port, restart_count, runtime_version FROM projects WHERE id = ?`
    )
    .get(projectId) as
    | {
        id: string;
        name: string;
        start_command: string;
        restart_policy: string;
        port: number | null;
        restart_count: number;
        runtime_version: string | null;
      }
    | undefined;

  if (!project) {
    throw new Error('Project not found');
  }

  const projectRoot = getProjectRoot(projectId);
  if (!fs.existsSync(projectRoot)) {
    fs.mkdirSync(projectRoot, { recursive: true });
  }

  const parsed = validateStartCommand(project.start_command);
  if (!parsed.valid) {
    updateProjectStatus(projectId, 'error');
    appendLog(projectId, 'system', `[F-IaNpanel] Rejected start command: ${parsed.reason}`);
    throw new Error(parsed.reason || 'Invalid start command');
  }

  const env = loadProjectEnv(projectId, project.port);
  updateProjectStatus(projectId, 'starting');
  appendLog(projectId, 'system', `[F-IaNpanel] Starting "${project.name}" -> ${parsed.bin} ${parsed.args.join(' ')}`);

  const resolvedBin = resolveExecutableForEgg(parsed.bin, project.runtime_version);
  if (resolvedBin !== parsed.bin) {
    appendLog(projectId, 'system', `[F-IaNpanel] Using versioned egg binary: ${resolvedBin}`);
  }

  const child = spawn(resolvedBin, parsed.args, {
    cwd: projectRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  const entry: ManagedProcess = {
    projectId,
    child,
    startedAt: Date.now(),
    manuallyStopped: false,
    restartTimer: null,
    cpuPercent: 0,
    memoryMb: 0,
  };

  managedProcesses.set(projectId, entry);
  updateProjectStatus(projectId, 'running');

  child.stdout?.on('data', (chunk: Buffer) => {
    appendLog(projectId, 'stdout', chunk.toString('utf-8'));
  });

  child.stderr?.on('data', (chunk: Buffer) => {
    appendLog(projectId, 'stderr', chunk.toString('utf-8'));
  });

  child.on('error', (err) => {
    appendLog(projectId, 'system', `[F-IaNpanel] Process error: ${err.message}`);
    managedProcesses.delete(projectId);
    updateProjectStatus(projectId, 'error', -1);
  });

  child.on('exit', (code, signal) => {
    const current = managedProcesses.get(projectId);
    const wasManual = current?.manuallyStopped ?? false;
    if (current?.restartTimer) clearTimeout(current.restartTimer);
    managedProcesses.delete(projectId);

    appendLog(
      projectId,
      'system',
      `[F-IaNpanel] Process exited (code: ${code ?? 'null'}, signal: ${signal ?? 'none'})`
    );

    if (wasManual) {
      updateProjectStatus(projectId, 'stopped', code);
      return;
    }

    const crashed = code !== 0;
    const latestRow = getDb()
      .prepare(`SELECT restart_policy, restart_count FROM projects WHERE id = ?`)
      .get(projectId) as { restart_policy: string; restart_count: number } | undefined;

    const shouldRestart =
      latestRow &&
      (latestRow.restart_policy === 'always' ||
        (latestRow.restart_policy === 'on-failure' && crashed));

    if (shouldRestart && (latestRow.restart_count ?? 0) < 10) {
      const delayMs = Math.min(30000, 2000 * Math.pow(1.5, latestRow.restart_count || 0));
      appendLog(
        projectId,
        'system',
        `[F-IaNpanel] Auto-restart scheduled in ${Math.round(delayMs / 1000)}s (policy: ${latestRow.restart_policy})`
      );
      updateProjectStatus(projectId, 'crashed', code, true);
      setTimeout(() => {
        if (!managedProcesses.has(projectId)) {
          void startProjectProcess(projectId).catch((err) => {
            appendLog(projectId, 'system', `[F-IaNpanel] Auto-restart failed: ${err.message}`);
          });
        }
      }, delayMs);
    } else {
      updateProjectStatus(projectId, crashed ? 'crashed' : 'stopped', code);
    }
  });
}

export async function stopProjectProcess(projectId: string): Promise<void> {
  const proc = managedProcesses.get(projectId);
  if (!proc) {
    updateProjectStatus(projectId, 'stopped');
    return;
  }

  proc.manuallyStopped = true;
  if (proc.restartTimer) clearTimeout(proc.restartTimer);
  updateProjectStatus(projectId, 'stopping');
  appendLog(projectId, 'system', '[F-IaNpanel] Sending SIGTERM...');

  await new Promise<void>((resolve) => {
    const timeout = setTimeout(() => {
      if (managedProcesses.has(projectId)) {
        appendLog(projectId, 'system', '[F-IaNpanel] Force terminating with SIGKILL...');
        proc.child.kill('SIGKILL');
      }
      resolve();
    }, 6000);

    proc.child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });

    try {
      proc.child.kill('SIGTERM');
    } catch {
      clearTimeout(timeout);
      resolve();
    }
  });

  managedProcesses.delete(projectId);
  updateProjectStatus(projectId, 'stopped');
}

export async function restartProjectProcess(projectId: string): Promise<void> {
  const db = getDb();
  db.prepare(`UPDATE projects SET restart_count = 0 WHERE id = ?`).run(projectId);
  await stopProjectProcess(projectId);
  await new Promise((r) => setTimeout(r, 400));
  await startProjectProcess(projectId);
}

export async function installProjectDependencies(projectId: string): Promise<void> {
  const db = getDb();
  const project = db
    .prepare(`SELECT id, runtime, install_command FROM projects WHERE id = ?`)
    .get(projectId) as { id: string; runtime: string; install_command: string } | undefined;
  if (!project) throw new Error('Project not found');

  const projectRoot = getProjectRoot(projectId);
  let bin = '';
  let args: string[] = [];

  if (project.runtime === 'nodejs') {
    if (!fs.existsSync(path.join(projectRoot, 'package.json'))) {
      appendLog(projectId, 'system', '[F-IaNpanel] No package.json found. Skipping npm install.');
      return;
    }
    bin = 'npm';
    args = ['install', '--no-audit', '--no-fund'];
  } else {
    if (!fs.existsSync(path.join(projectRoot, 'requirements.txt'))) {
      appendLog(projectId, 'system', '[F-IaNpanel] No requirements.txt found. Skipping pip install.');
      return;
    }
    bin = 'pip3';
    args = ['install', '--break-system-packages', '-r', 'requirements.txt'];
  }

  appendLog(projectId, 'system', `[F-IaNpanel] Installing dependencies -> ${bin} ${args.join(' ')}`);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd: projectRoot,
      env: {
        PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
        HOME: process.env.HOME || '/tmp',
      },
      shell: false,
    });

    child.stdout?.on('data', (d: Buffer) => appendLog(projectId, 'stdout', d.toString('utf-8')));
    child.stderr?.on('data', (d: Buffer) => appendLog(projectId, 'stderr', d.toString('utf-8')));
    child.on('error', (err) => {
      appendLog(projectId, 'system', `[F-IaNpanel] Install failed: ${err.message}`);
      reject(err);
    });
    child.on('exit', (code) => {
      if (code === 0) {
        appendLog(projectId, 'system', '[F-IaNpanel] Dependencies installed successfully.');
        resolve();
      } else {
        appendLog(projectId, 'system', `[F-IaNpanel] Dependency install exited with code ${code}`);
        reject(new Error(`Install exited with code ${code}`));
      }
    });
  });
}

export function startProcessResourcePoller(): void {
  if (resourcePollTimer) return;
  resourcePollTimer = setInterval(async () => {
    for (const proc of managedProcesses.values()) {
      if (proc.child.pid) {
        const stats = await getProcessResourceUsage(proc.child.pid);
        proc.cpuPercent = stats.cpuPercent;
        proc.memoryMb = stats.memoryMb;
      }
    }
  }, 5000);
}

export async function shutdownAllProcesses(): Promise<void> {
  if (resourcePollTimer) {
    clearInterval(resourcePollTimer);
    resourcePollTimer = null;
  }
  const ids = Array.from(managedProcesses.keys());
  await Promise.all(ids.map((id) => stopProjectProcess(id)));
}
