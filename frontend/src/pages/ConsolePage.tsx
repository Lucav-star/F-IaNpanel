import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Play, Square, RotateCcw, Trash2, Copy, Terminal } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { StatusDotSvg } from '../components/ui/JawaSvgs';
import { apiFetch, createWebSocketUrl } from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { ConsoleLog, Project } from '../types';

export function ConsolePage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(searchParams.get('project') || '');
  const [logs, setLogs] = useState<ConsoleLog[]>([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const [connected, setConnected] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeProject = projects.find((p) => p.id === projectId) || null;

  const loadProjects = async () => {
    const res = await apiFetch<{ projects: Project[] }>('/api/projects');
    setProjects(res.projects);
    if (!projectId && res.projects.length > 0) {
      setProjectId(res.projects[0].id);
      setSearchParams({ project: res.projects[0].id });
    }
  };

  useEffect(() => {
    void loadProjects();
  }, []);

  useEffect(() => {
    if (!projectId) return;
    setLogs([]);

    const ws = new WebSocket(createWebSocketUrl());
    ws.onopen = () => {
      setConnected(true);
      ws.send(JSON.stringify({ type: 'subscribe_console', projectId }));
    };
    ws.onclose = () => setConnected(false);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type: string;
          projectId?: string;
          logs?: ConsoleLog[];
          stream?: ConsoleLog['stream'];
          line?: string;
          timestamp?: string;
          status?: Project['status'];
        };

        if (msg.type === 'console_history' && msg.projectId === projectId && msg.logs) {
          setLogs(msg.logs);
        } else if (msg.type === 'console_log' && msg.projectId === projectId) {
          setLogs((prev) => [
            ...prev.slice(-999),
            {
              projectId: msg.projectId!,
              stream: msg.stream || 'stdout',
              line: msg.line || '',
              timestamp: msg.timestamp || new Date().toISOString(),
            },
          ]);
        } else if (msg.type === 'project_status' && msg.projectId === projectId && msg.status) {
          setProjects((prev) =>
            prev.map((p) => (p.id === projectId ? { ...p, status: msg.status! } : p))
          );
        }
      } catch {
        // ignore
      }
    };

    return () => ws.close();
  }, [projectId]);

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const triggerAction = async (action: 'start' | 'stop' | 'restart') => {
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/${action}`, { method: 'POST' });
      toast(`Process ${action}`, 'success');
      await loadProjects();
    } catch (err) {
      toast('Action failed', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleClear = async () => {
    if (!projectId) return;
    await apiFetch(`/api/console/${projectId}/clear`, { method: 'POST' });
    setLogs([]);
    toast('Console cleared', 'info');
  };

  const handleCopy = () => {
    const text = logs.map((l) => `[${l.timestamp}] [${l.stream}] ${l.line}`).join('\n');
    void navigator.clipboard.writeText(text);
    toast('Logs copied to clipboard', 'success');
  };

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={Terminal}
        title="No console targets yet"
        description="Create a Telegram Bot or API Service to stream real-time stdout and stderr output."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSearchParams({ project: e.target.value });
            }}
            className="px-3 py-2 rounded-xl bg-cream-50 border-2 border-tinta-900 text-xs text-tinta-900"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.type === 'telegram_bot' ? 'Bot' : 'API'})
              </option>
            ))}
          </select>
          {activeProject && <StatusBadge status={activeProject.status} />}
          <span className={`text-[11px] font-mono ${connected ? 'text-pandan' : 'text-sogan'}`}>
            <span className="inline-flex items-center gap-1.5"><StatusDotSvg active={connected} />{connected ? 'WS LIVE' : 'DISCONNECTED'}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="gold" onClick={() => void triggerAction('start')}>
            <Play className="w-3 h-3" /> Start
          </Button>
          <Button size="sm" variant="danger" onClick={() => void triggerAction('stop')}>
            <Square className="w-3 h-3" /> Stop
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void triggerAction('restart')}>
            <RotateCcw className="w-3 h-3" /> Restart
          </Button>
          <Button size="sm" variant="ghost" onClick={handleCopy}>
            <Copy className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void handleClear()}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
          <label className="flex items-center gap-1.5 text-[11px] text-tinta-700 ml-1 cursor-pointer">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="rounded border-tinta-900 bg-cream-100"
            />
            Auto-scroll
          </label>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden bg-[#050507] border border-tinta-900">
        <div className="h-[520px] overflow-y-auto p-4 font-mono text-xs leading-relaxed space-y-0.5">
          {logs.length === 0 ? (
            <p className="text-[#A89F91]">Waiting for process output...</p>
          ) : (
            logs.map((entry, i) => (
              <div key={`${entry.timestamp}_${i}`} className="flex items-start gap-3">
                <span className="text-[#A89F91] shrink-0 select-none">
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}
                </span>
                <span
                  className={
                    entry.stream === 'stderr'
                      ? 'text-[#FCA5A5] whitespace-pre-wrap break-all'
                      : entry.stream === 'system'
                        ? 'text-[#F4C946] whitespace-pre-wrap break-all'
                        : 'text-[#F7F1E1] whitespace-pre-wrap break-all'
                  }
                >
                  {entry.line}
                </span>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </Card>
    </div>
  );
}
