import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Play,
  Square,
  RotateCcw,
  Terminal,
  FolderOpen,
  Trash2,
  KeyRound,
  Package,
  Bot,
  Globe,
  Cpu,
  Sliders,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { CreateProjectModal } from '../components/modals/CreateProjectModal';
import { EnvVarsModal } from '../components/modals/EnvVarsModal';
import { apiFetch } from '../lib/api';
import { formatUptime } from '../lib/utils';
import { useToast } from '../context/ToastContext';
import type { Project, ProjectType } from '../types';

export function ProjectsPage({ filterType }: { filterType?: ProjectType }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [envProject, setEnvProject] = useState<Project | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadProjects = async () => {
    try {
      const url = filterType ? `/api/projects?type=${filterType}` : '/api/projects';
      const res = await apiFetch<{ projects: Project[] }>(url);
      setProjects(res.projects);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProjects();
    const timer = setInterval(() => void loadProjects(), 8000);
    return () => clearInterval(timer);
  }, [filterType]);

  const runAction = async (project: Project, action: 'start' | 'stop' | 'restart' | 'install-deps') => {
    setBusyId(`${project.id}_${action}`);
    try {
      await apiFetch(`/api/projects/${project.id}/${action}`, { method: 'POST' });
      toast(`Action "${action}" executed`, 'success', project.name);
      await loadProjects();
    } catch (err) {
      toast('Action failed', 'error', err instanceof Error ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (project: Project) => {
    if (!window.confirm(`Delete "${project.name}" and all its files? This cannot be undone.`)) return;
    setBusyId(`${project.id}_delete`);
    try {
      await apiFetch(`/api/projects/${project.id}`, { method: 'DELETE' });
      toast('Project deleted', 'info', project.name);
      await loadProjects();
    } catch (err) {
      toast('Delete failed', 'error', err instanceof Error ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const heading =
    filterType === 'telegram_bot'
      ? 'Telegram Bots'
      : filterType === 'api_service'
        ? 'API Services'
        : 'All Projects';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-xl text-tinta-900">{heading}</h2>
          <p className="text-xs text-tinta-700 mt-0.5">
            Each service runs as an isolated OS process managed directly by F-IaNpanel.
          </p>
        </div>
        <Button variant="gold" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4" />
          New {filterType === 'telegram_bot' ? 'Telegram Bot' : filterType === 'api_service' ? 'API Service' : 'Project'}
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52 rounded-2xl" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={filterType === 'api_service' ? Globe : Bot}
          title={`No ${heading.toLowerCase()} yet`}
          description="Create your first project to upload source files, configure environment secrets, and run it live."
          action={
            <Button variant="gold" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> Create {filterType === 'api_service' ? 'API Service' : 'Project'}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((project) => (
            <Card key={project.id} hover className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-sogan/10 border border-tinta-900 flex items-center justify-center shrink-0">
                      {project.type === 'telegram_bot' ? (
                        <Bot className="w-4 h-4 text-tinta-900" />
                      ) : (
                        <Globe className="w-4 h-4 text-tinta-900" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-sm text-tinta-900 truncate">{project.name}</h3>
                      <p className="font-mono text-[10px] text-sogan truncate">
                        {project.id} · {project.runtime}{project.runtimeVersion ? ` ${project.runtimeVersion}` : ''}
                        {project.framework ? ` / ${project.framework}` : ''}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={project.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 p-2.5 rounded-xl bg-cream-200 border-2 border-tinta-900 text-center">
                  <div>
                    <p className="text-[10px] text-sogan flex items-center justify-center gap-1"><Cpu className="w-3 h-3" /> CPU</p>
                    <p className="font-mono text-xs text-tinta-900 mt-0.5">{project.cpuPercent}%</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-sogan">RAM</p>
                    <p className="font-mono text-xs text-tinta-900 mt-0.5">{project.memoryMb} MB</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-sogan">Uptime</p>
                    <p className="font-mono text-xs text-tinta-900 mt-0.5">{formatUptime(project.uptimeSeconds)}</p>
                  </div>
                </div>

                <p className="font-mono text-[11px] text-sogan mt-3 truncate" title={project.startCommand}>
                  $ {project.startCommand}
                </p>
                {project.port && (
                  <p className="text-[11px] text-sogan mt-1">
                    Port: <span className="font-mono">{project.port}</span> · Health: {project.healthStatus}
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-tinta-900/20">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {project.status === 'running' ? (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busyId === `${project.id}_stop`}
                      onClick={() => void runAction(project, 'stop')}
                    >
                      <Square className="w-3 h-3" /> Stop
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="gold"
                      loading={busyId === `${project.id}_start`}
                      onClick={() => void runAction(project, 'start')}
                    >
                      <Play className="w-3 h-3" /> Start
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === `${project.id}_restart`}
                    onClick={() => void runAction(project, 'restart')}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === `${project.id}_install-deps`}
                    onClick={() => void runAction(project, 'install-deps')}
                    title="Install dependencies"
                  >
                    <Package className="w-3 h-3" />
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setEnvProject(project)} title="Environment variables">
                    <KeyRound className="w-3 h-3" />
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/projects/${project.id}`)} title="Manage (Startup, Schedules, Backups, Network, Subusers)">
                    <Sliders className="w-3 h-3" /> Manage
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => navigate(`/console?project=${project.id}`)} title="Console">
                    <Terminal className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => navigate(`/files?project=${project.id}`)} title="Files">
                    <FolderOpen className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto text-sogan hover:text-bata"
                    loading={busyId === `${project.id}_delete`}
                    onClick={() => void handleDelete(project)}
                    title="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <CreateProjectModal
        open={createOpen}
        defaultType={filterType}
        onClose={() => setCreateOpen(false)}
        onCreated={() => void loadProjects()}
      />
      <EnvVarsModal project={envProject} onClose={() => setEnvProject(null)} />
    </div>
  );
}
