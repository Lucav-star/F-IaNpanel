import { useEffect, useState } from 'react';
import { Globe, Activity, Plus, BarChart3 } from 'lucide-react';
import { ProjectsPage } from './ProjectsPage';
import { Card } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/Badge';
import { apiFetch } from '../lib/api';
import type { ApiStats, Project } from '../types';

export function ApiHostingPage() {
  const [apis, setApis] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [stats, setStats] = useState<ApiStats | null>(null);

  useEffect(() => {
    void apiFetch<{ projects: Project[] }>('/api/projects?type=api_service').then((res) => {
      setApis(res.projects);
      if (res.projects.length > 0 && !selectedId) setSelectedId(res.projects[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    void apiFetch<ApiStats>(`/api/projects/${selectedId}/api-stats`).then(setStats).catch(() => setStats(null));
  }, [selectedId]);

  return (
    <div className="space-y-8">
      <ProjectsPage filterType="api_service" />

      {apis.length > 0 && (
        <Card className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-4 h-4 text-tinta-900" />
              <h3 className="font-display font-semibold text-base text-tinta-900">API Request & Health Analytics</h3>
            </div>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-cream-50 border-2 border-tinta-900 text-xs text-tinta-900"
            >
              {apis.map((api) => (
                <option key={api.id} value={api.id}>
                  {api.name} (:{api.port})
                </option>
              ))}
            </select>
          </div>

          {stats && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
                  <p className="text-[10px] text-sogan">Total Checks/Hits</p>
                  <p className="font-mono text-lg text-tinta-900 mt-0.5">{stats.summary.totalRequests || 0}</p>
                </div>
                <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
                  <p className="text-[10px] text-sogan">2xx OK</p>
                  <p className="font-mono text-lg text-pandan mt-0.5">{stats.summary.status2xx || 0}</p>
                </div>
                <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
                  <p className="text-[10px] text-sogan">4xx Client</p>
                  <p className="font-mono text-lg text-sogan mt-0.5">{stats.summary.status4xx || 0}</p>
                </div>
                <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
                  <p className="text-[10px] text-sogan">5xx Server</p>
                  <p className="font-mono text-lg text-bata mt-0.5">{stats.summary.status5xx || 0}</p>
                </div>
                <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
                  <p className="text-[10px] text-sogan">Avg Latency</p>
                  <p className="font-mono text-lg text-sogan mt-0.5">{stats.summary.avgResponseMs || 0} ms</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-sogan border-b border-tinta-900/20">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Method</th>
                      <th className="py-2 pr-4 font-medium">Path</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 pr-4 font-medium">Latency</th>
                      <th className="py-2 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-tinta-900/15">
                    {stats.logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-sogan">
                          <Activity className="w-4 h-4 mx-auto mb-1 text-sogan/70" />
                          No request logs recorded yet. Start the API service to begin health monitoring.
                        </td>
                      </tr>
                    ) : (
                      stats.logs.map((log) => (
                        <tr key={log.id} className="text-tinta-800 font-mono">
                          <td className="py-2 pr-4 text-tinta-900">{log.method}</td>
                          <td className="py-2 pr-4">{log.path}</td>
                          <td className="py-2 pr-4">
                            <StatusBadge status={log.statusCode < 400 ? 'healthy' : 'unhealthy'} />
                            <span className="ml-2">{log.statusCode}</span>
                          </td>
                          <td className="py-2 pr-4">{log.responseTimeMs} ms</td>
                          <td className="py-2 text-sogan">{log.createdAt}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
