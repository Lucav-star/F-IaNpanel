import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Bot,
  Globe,
  Cpu,
  HardDrive,
  MemoryStick,
  Network,
  Clock,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Card } from '../components/ui/Card';
import { ArrowDownJawaSvg, ArrowUpJawaSvg } from '../components/ui/JawaSvgs';
import { Skeleton } from '../components/ui/Skeleton';
import { apiFetch, createWebSocketUrl } from '../lib/api';
import { formatBytes, formatDate, formatUptime } from '../lib/utils';
import type { AuditLog, SystemMetrics } from '../types';

interface OverviewResponse {
  metrics: SystemMetrics;
  counts: {
    totalProjects: number;
    totalBots: number;
    runningBots: number;
    totalApis: number;
    runningApis: number;
    runningTotal: number;
    errorTotal: number;
    activeProcesses: number;
  };
  history: SystemMetrics[];
  recentActivities: AuditLog[];
}

export function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = async () => {
    try {
      const res = await apiFetch<OverviewResponse>('/api/monitoring/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();

    const ws = new WebSocket(createWebSocketUrl());
    ws.onopen = () => ws.send(JSON.stringify({ type: 'subscribe_metrics' }));
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type: string; data?: SystemMetrics };
        if (msg.type === 'system_metrics' && msg.data) {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  metrics: msg.data!,
                  history: [...prev.history.slice(-39), msg.data!],
                }
              : prev
          );
        }
      } catch {
        // ignore
      }
    };

    const interval = setInterval(() => void loadOverview(), 15000);
    return () => {
      clearInterval(interval);
      ws.close();
    };
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  const { metrics, counts, history, recentActivities } = data;
  const healthLabel = metrics.cpuPercent < 85 && metrics.ramPercent < 90 ? 'Optimal' : 'High Load';

  const kpis = [
    {
      label: 'Total Projects',
      value: counts.totalProjects || 0,
      sub: `${counts.runningTotal || 0} active processes`,
      icon: FolderKanban,
      to: '/projects',
    },
    {
      label: 'Running Telegram Bots',
      value: counts.runningBots || 0,
      sub: `${counts.totalBots || 0} total bots`,
      icon: Bot,
      to: '/bots',
    },
    {
      label: 'API Services',
      value: counts.runningApis || 0,
      sub: `${counts.totalApis || 0} configured APIs`,
      icon: Globe,
      to: '/apis',
    },
    {
      label: 'Server Health',
      value: healthLabel,
      sub: `Uptime ${formatUptime(metrics.uptimeSeconds)}`,
      icon: ShieldCheck,
      to: '/monitoring',
    },
  ];

  const chartData = history.map((h) => ({
    time: new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    cpu: h.cpuPercent,
    ram: h.ramPercent,
  }));

  return (
    <div className="space-y-6">
      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to}>
              <Card hover className="h-full flex flex-col justify-between group">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-sogan/10 border border-tinta-900 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-tinta-900" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-sogan/70 group-hover:text-tinta-900 transition-colors" />
                </div>
                <div className="mt-4">
                  <p className="font-display font-bold text-2xl text-tinta-900">{kpi.value}</p>
                  <p className="text-xs font-medium text-tinta-700 mt-0.5">{kpi.label}</p>
                  <p className="text-[11px] text-sogan mt-1">{kpi.sub}</p>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Live Resource Strips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-tinta-700 mb-2">
            <span className="flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-tinta-900" /> CPU Usage</span>
            <span className="font-mono text-tinta-900">{metrics.cpuPercent}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-cream-300 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-sogan to-kunyit transition-all duration-500" style={{ width: `${Math.min(100, metrics.cpuPercent)}%` }} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-tinta-700 mb-2">
            <span className="flex items-center gap-1.5"><MemoryStick className="w-3.5 h-3.5 text-tinta-900" /> RAM Usage</span>
            <span className="font-mono text-tinta-900">{metrics.ramUsedMb} / {metrics.ramTotalMb} MB</span>
          </div>
          <div className="h-1.5 rounded-full bg-cream-300 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-sogan to-kunyit transition-all duration-500" style={{ width: `${Math.min(100, metrics.ramPercent)}%` }} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-tinta-700 mb-2">
            <span className="flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5 text-tinta-900" /> Disk Usage</span>
            <span className="font-mono text-tinta-900">{metrics.diskUsedGb} / {metrics.diskTotalGb} GB</span>
          </div>
          <div className="h-1.5 rounded-full bg-cream-300 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-bata to-kunyit transition-all duration-500" style={{ width: `${Math.min(100, metrics.diskPercent)}%` }} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-tinta-700 mb-2">
            <span className="flex items-center gap-1.5"><Network className="w-3.5 h-3.5 text-tinta-900" /> Network I/O</span>
            <span className="font-mono text-tinta-900 text-[11px]"><span className="inline-flex items-center gap-1"><ArrowDownJawaSvg />{formatBytes(metrics.netRxBytesPerSec)}/s</span></span>
          </div>
          <p className="text-[11px] font-mono text-sogan"><span className="inline-flex items-center gap-1"><ArrowUpJawaSvg />{formatBytes(metrics.netTxBytesPerSec)}/s</span> · Load {metrics.loadAvg[0]}</p>
        </Card>
      </div>

      {/* Charts + Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-tinta-900">Resource Utilization</h2>
              <p className="text-xs text-sogan">Live host CPU and RAM telemetry streamed from backend</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-tinta-700">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-sogan" /> CPU</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-kunyit" /> RAM</span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6B4226" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6B4226" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="ramGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E2AE22" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#E2AE22" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,25,23,0.10)" />
                <XAxis dataKey="time" tick={{ fill: '#6B4226', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#6B4226', fontSize: 10 }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFDF7',
                    borderColor: '#1C1917',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#1C1917',
                  }}
                />
                <Area type="monotone" dataKey="cpu" stroke="#6B4226" strokeWidth={2} fill="url(#cpuGrad)" name="CPU %" />
                <Area type="monotone" dataKey="ram" stroke="#D4A017" strokeWidth={1.6} fill="url(#ramGrad)" name="RAM %" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-semibold text-base text-tinta-900">Recent Activities</h2>
            <Clock className="w-4 h-4 text-sogan" />
          </div>
          <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
            {recentActivities.length === 0 ? (
              <p className="text-xs text-sogan py-8 text-center">No recent audit activities recorded yet.</p>
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="p-2.5 rounded-xl bg-cream-100 border-2 border-tinta-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-sogan">{act.action.replace(/_/g, ' ')}</span>
                    <span className="text-[10px] text-sogan">{formatDate(act.createdAt)}</span>
                  </div>
                  <p className="text-[11px] text-tinta-700 mt-0.5 truncate">
                    {act.username || 'system'}{act.details ? ` · ${act.details}` : ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
