import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Card } from '../components/ui/Card';
import { ArrowDownJawaSvg, ArrowUpJawaSvg } from '../components/ui/JawaSvgs';
import { apiFetch } from '../lib/api';
import { formatBytes, formatUptime } from '../lib/utils';
import type { SystemMetrics } from '../types';

export function MonitoringPage() {
  const [range, setRange] = useState(60);
  const [history, setHistory] = useState<SystemMetrics[]>([]);
  const [current, setCurrent] = useState<SystemMetrics | null>(null);

  const load = async () => {
    const [curRes, histRes] = await Promise.all([
      apiFetch<{ metrics: SystemMetrics }>('/api/monitoring/current'),
      apiFetch<{ history: SystemMetrics[] }>(`/api/monitoring/history?minutes=${range}`),
    ]);
    setCurrent(curRes.metrics);
    setHistory(histRes.history);
  };

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => clearInterval(timer);
  }, [range]);

  const data = history.map((h) => ({
    time: new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    cpu: h.cpuPercent,
    ram: h.ramPercent,
    rxKb: Number((h.netRxBytesPerSec / 1024).toFixed(1)),
    txKb: Number((h.netTxBytesPerSec / 1024).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold text-xl text-tinta-900">System Telemetry</h2>
          <p className="text-xs text-tinta-700 mt-0.5">Actual container metrics sampled and persisted in SQLite.</p>
        </div>
        <div className="flex items-center gap-1.5 bg-cream-50 border-2 border-tinta-900 rounded-xl p-1">
          {[15, 60, 360, 1440].map((m) => (
            <button
              key={m}
              onClick={() => setRange(m)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                range === m ? 'bg-kunyit text-tinta-900 border-2 border-tinta-900' : 'text-sogan hover:text-tinta-900'
              }`}
            >
              {m < 60 ? `${m}m` : `${m / 60}h`}
            </button>
          ))}
        </div>
      </div>

      {current && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <p className="text-xs text-sogan">CPU Load Avg</p>
            <p className="font-mono text-lg text-tinta-900 mt-1">{current.loadAvg.join(' / ')}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-sogan">Memory Allocated</p>
            <p className="font-mono text-lg text-tinta-900 mt-1">{current.ramUsedMb} MB</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-sogan">Network Throughput</p>
            <p className="font-mono text-sm text-sogan mt-1.5">
              <span className="inline-flex items-center gap-1"><ArrowDownJawaSvg />{formatBytes(current.netRxBytesPerSec)}/s</span> · <span className="inline-flex items-center gap-1"><ArrowUpJawaSvg />{formatBytes(current.netTxBytesPerSec)}/s</span>
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-sogan">Host Uptime</p>
            <p className="font-mono text-lg text-tinta-900 mt-1">{formatUptime(current.uptimeSeconds)}</p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h3 className="font-display font-semibold text-sm text-tinta-900 mb-4">CPU & RAM History (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,25,23,0.10)" />
                <XAxis dataKey="time" tick={{ fill: '#6B4226', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#6B4226', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFDF7', borderColor: '#1C1917', borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="cpu" stroke="#6B4226" fill="rgba(107,66,38,0.18)" name="CPU %" />
                <Area type="monotone" dataKey="ram" stroke="#D4A017" fill="rgba(212,160,23,0.22)" name="RAM %" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h3 className="font-display font-semibold text-sm text-tinta-900 mb-4">Network Traffic (KB/s)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,25,23,0.10)" />
                <XAxis dataKey="time" tick={{ fill: '#6B4226', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#6B4226', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFDF7', borderColor: '#1C1917', borderRadius: 12, fontSize: 12 }} />
                <Line type="monotone" dataKey="rxKb" stroke="#6B4226" strokeWidth={2} dot={false} name="RX KB/s" />
                <Line type="monotone" dataKey="txKb" stroke="#2D6A4F" strokeWidth={2} dot={false} name="TX KB/s" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
