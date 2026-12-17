import os from 'os';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { config } from '../config';
import { getDb } from '../db';

const execFileAsync = promisify(execFile);

export interface SystemMetrics {
  timestamp: string;
  cpuPercent: number;
  ramUsedMb: number;
  ramTotalMb: number;
  ramPercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  diskPercent: number;
  netRxBytesPerSec: number;
  netTxBytesPerSec: number;
  loadAvg: [number, number, number];
  uptimeSeconds: number;
  processCount: number;
}

let prevCpuTimes: { idle: number; total: number } | null = null;
let prevNetStats: { rx: number; tx: number; ts: number } | null = null;
let latestMetrics: SystemMetrics | null = null;
let metricsTimer: NodeJS.Timeout | null = null;
let activeChildProcessCountFn: () => number = () => 0;
let broadcastFn: ((metrics: SystemMetrics) => void) | null = null;

function readCpuUsage(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type of Object.keys(cpu.times) as (keyof typeof cpu.times)[]) {
      total += cpu.times[type];
    }
    idle += cpu.times.idle;
  }

  if (!prevCpuTimes) {
    prevCpuTimes = { idle, total };
    return 0;
  }

  const idleDiff = idle - prevCpuTimes.idle;
  const totalDiff = total - prevCpuTimes.total;
  prevCpuTimes = { idle, total };

  if (totalDiff <= 0) return 0;
  const usage = ((totalDiff - idleDiff) / totalDiff) * 100;
  return Math.max(0, Math.min(100, Number(usage.toFixed(1))));
}

function readNetworkRates(): { rxBps: number; txBps: number } {
  try {
    if (!fs.existsSync('/proc/net/dev')) {
      return { rxBps: 0, txBps: 0 };
    }
    const content = fs.readFileSync('/proc/net/dev', 'utf-8');
    const lines = content.split('\n').slice(2);
    let rx = 0;
    let tx = 0;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('lo:')) continue;
      const parts = trimmed.split(/[:\s]+/).filter(Boolean);
      if (parts.length >= 10) {
        rx += parseInt(parts[1], 10) || 0;
        tx += parseInt(parts[9], 10) || 0;
      }
    }
    const now = Date.now();
    if (!prevNetStats) {
      prevNetStats = { rx, tx, ts: now };
      return { rxBps: 0, txBps: 0 };
    }
    const dt = (now - prevNetStats.ts) / 1000;
    const rxBps = dt > 0 ? Math.max(0, Math.round((rx - prevNetStats.rx) / dt)) : 0;
    const txBps = dt > 0 ? Math.max(0, Math.round((tx - prevNetStats.tx) / dt)) : 0;
    prevNetStats = { rx, tx, ts: now };
    return { rxBps, txBps };
  } catch {
    return { rxBps: 0, txBps: 0 };
  }
}

async function readDiskUsage(): Promise<{ usedGb: number; totalGb: number; percent: number }> {
  try {
    const { stdout } = await execFileAsync('df', ['-k', config.dataDir]);
    const lines = stdout.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].trim().split(/\s+/);
      const totalKb = parseInt(parts[1], 10) || 0;
      const usedKb = parseInt(parts[2], 10) || 0;
      const totalGb = Number((totalKb / (1024 * 1024)).toFixed(2));
      const usedGb = Number((usedKb / (1024 * 1024)).toFixed(2));
      const percent = totalKb > 0 ? Number(((usedKb / totalKb) * 100).toFixed(1)) : 0;
      return { usedGb, totalGb, percent };
    }
  } catch {
    // Fallback if df is unavailable
  }
  return { usedGb: 0, totalGb: 0, percent: 0 };
}

export async function sampleSystemMetrics(): Promise<SystemMetrics> {
  const cpuPercent = readCpuUsage();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const ramTotalMb = Math.round(totalMem / (1024 * 1024));
  const ramUsedMb = Math.round(usedMem / (1024 * 1024));
  const ramPercent = totalMem > 0 ? Number(((usedMem / totalMem) * 100).toFixed(1)) : 0;
  const disk = await readDiskUsage();
  const net = readNetworkRates();
  const load = os.loadavg();

  const snapshot: SystemMetrics = {
    timestamp: new Date().toISOString(),
    cpuPercent,
    ramUsedMb,
    ramTotalMb,
    ramPercent,
    diskUsedGb: disk.usedGb,
    diskTotalGb: disk.totalGb,
    diskPercent: disk.percent,
    netRxBytesPerSec: net.rxBps,
    netTxBytesPerSec: net.txBps,
    loadAvg: [Number(load[0].toFixed(2)), Number(load[1].toFixed(2)), Number(load[2].toFixed(2))],
    uptimeSeconds: Math.floor(os.uptime()),
    processCount: activeChildProcessCountFn(),
  };

  latestMetrics = snapshot;
  return snapshot;
}

export function getLatestMetrics(): SystemMetrics | null {
  return latestMetrics;
}

export function getMetricsHistory(minutes = 60): SystemMetrics[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT timestamp, cpu_percent AS cpuPercent, ram_used_mb AS ramUsedMb,
              ram_total_mb AS ramTotalMb, ram_percent AS ramPercent,
              disk_used_gb AS diskUsedGb, disk_total_gb AS diskTotalGb,
              disk_percent AS diskPercent, net_rx_bps AS netRxBytesPerSec,
              net_tx_bps AS netTxBytesPerSec, load_avg_1, load_avg_5, load_avg_15,
              process_count AS processCount
       FROM metrics_history
       WHERE timestamp >= datetime('now', ?)
       ORDER BY timestamp ASC
       LIMIT 500`
    )
    .all(`-${Math.max(5, Math.min(minutes, 1440))} minutes`) as Array<Record<string, number | string>>;

  return rows.map((r) => ({
    timestamp: String(r.timestamp),
    cpuPercent: Number(r.cpuPercent),
    ramUsedMb: Number(r.ramUsedMb),
    ramTotalMb: Number(r.ramTotalMb),
    ramPercent: Number(r.ramPercent),
    diskUsedGb: Number(r.diskUsedGb),
    diskTotalGb: Number(r.diskTotalGb),
    diskPercent: Number(r.diskPercent),
    netRxBytesPerSec: Number(r.netRxBytesPerSec),
    netTxBytesPerSec: Number(r.netTxBytesPerSec),
    loadAvg: [Number(r.load_avg_1), Number(r.load_avg_5), Number(r.load_avg_15)],
    uptimeSeconds: Math.floor(os.uptime()),
    processCount: Number(r.processCount),
  }));
}

export function startMetricsCollector(
  getProcessCount: () => number,
  onBroadcast?: (metrics: SystemMetrics) => void
): void {
  activeChildProcessCountFn = getProcessCount;
  broadcastFn = onBroadcast ?? null;

  // Initial prime
  readCpuUsage();
  readNetworkRates();

  const tick = async () => {
    try {
      const m = await sampleSystemMetrics();
      const db = getDb();
      db.prepare(
        `INSERT INTO metrics_history
          (timestamp, cpu_percent, ram_used_mb, ram_total_mb, ram_percent,
           disk_used_gb, disk_total_gb, disk_percent, net_rx_bps, net_tx_bps,
           load_avg_1, load_avg_5, load_avg_15, process_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        m.timestamp,
        m.cpuPercent,
        m.ramUsedMb,
        m.ramTotalMb,
        m.ramPercent,
        m.diskUsedGb,
        m.diskTotalGb,
        m.diskPercent,
        m.netRxBytesPerSec,
        m.netTxBytesPerSec,
        m.loadAvg[0],
        m.loadAvg[1],
        m.loadAvg[2],
        m.processCount
      );

      // Retention cleanup
      db.prepare(
        `DELETE FROM metrics_history WHERE timestamp < datetime('now', ?)`
      ).run(`-${config.metricsRetentionHours} hours`);

      if (broadcastFn) broadcastFn(m);
    } catch (err) {
      console.error('[METRICS] Collection error:', err);
    }
  };

  setTimeout(() => void tick(), 1500);
  metricsTimer = setInterval(() => void tick(), Math.max(2000, config.metricsIntervalMs));
}

export function stopMetricsCollector(): void {
  if (metricsTimer) {
    clearInterval(metricsTimer);
    metricsTimer = null;
  }
}

export async function getProcessResourceUsage(pid: number): Promise<{ cpuPercent: number; memoryMb: number }> {
  try {
    if (!fs.existsSync(`/proc/${pid}/status`)) {
      return { cpuPercent: 0, memoryMb: 0 };
    }
    const statusText = fs.readFileSync(`/proc/${pid}/status`, 'utf-8');
    const rssMatch = statusText.match(/^VmRSS:\s+(\d+)\s+kB/m);
    const memoryMb = rssMatch ? Number((parseInt(rssMatch[1], 10) / 1024).toFixed(1)) : 0;

    // Lightweight %cpu via ps if available
    const { stdout } = await execFileAsync('ps', ['-p', String(pid), '-o', '%cpu=']);
    const cpuPercent = parseFloat(stdout.trim()) || 0;
    return { cpuPercent: Number(cpuPercent.toFixed(1)), memoryMb };
  } catch {
    return { cpuPercent: 0, memoryMb: 0 };
  }
}
