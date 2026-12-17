import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Play,
  Square,
  RotateCcw,
  Terminal,
  Archive,
  Clock,
  Network,
  Users,
  Sliders,
  Activity,
  Plus,
  Trash2,
  Download,
  RotateCw,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { StatusBadge } from '../components/ui/Badge';
import { BatikTumpalDivider } from '../components/ui/JawaSvgs';
import { apiFetch, getToken } from '../lib/api';
import { formatBytes, formatDate } from '../lib/utils';
import { useToast } from '../context/ToastContext';
import type { AuditLog, Project } from '../types';

type TabKey = 'startup' | 'schedules' | 'backups' | 'network' | 'users' | 'activity';

interface ScheduleRow {
  id: string;
  name: string;
  action: 'start' | 'stop' | 'restart' | 'backup';
  intervalMinutes: number;
  isActive: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

interface BackupRow {
  id: string;
  name: string;
  sizeBytes: number;
  checksumSha256: string;
  createdAt: string;
}

interface AllocationRow {
  id: string;
  host: string;
  port: number;
  notes: string;
  isPrimary: boolean;
}

interface SubuserRow {
  id: string;
  username: string;
  email: string;
  permissions: string[];
}

const ALL_PERMISSIONS = [
  'control.console',
  'control.start',
  'control.stop',
  'control.restart',
  'file.read',
  'file.write',
  'backup.create',
  'schedule.manage',
  'startup.update',
];

export function ServerDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<TabKey>('startup');

  // Startup state
  const [startCommand, setStartCommand] = useState('');
  const [installCommand, setInstallCommand] = useState('');
  const [restartPolicy, setRestartPolicy] = useState<'always' | 'on-failure' | 'never'>('on-failure');

  // Data lists
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [allocations, setAllocations] = useState<AllocationRow[]>([]);
  const [subusers, setSubusers] = useState<SubuserRow[]>([]);
  const [activity, setActivity] = useState<AuditLog[]>([]);

  // Form inputs
  const [schedName, setSchedName] = useState('');
  const [schedAction, setSchedAction] = useState<'start' | 'stop' | 'restart' | 'backup'>('restart');
  const [schedInterval, setSchedInterval] = useState('60');
  const [backupName, setBackupName] = useState('');
  const [allocPort, setAllocPort] = useState('');
  const [allocNotes, setAllocNotes] = useState('');
  const [subIdentifier, setSubIdentifier] = useState('');
  const [subPerms, setSubPerms] = useState<string[]>(['control.console', 'file.read']);

  const loadProject = async () => {
    if (!projectId) return;
    const res = await apiFetch<{ project: Project }>(`/api/projects/${projectId}`);
    setProject(res.project);
    setStartCommand(res.project.startCommand);
    setInstallCommand(res.project.installCommand || '');
    setRestartPolicy(res.project.restartPolicy);
  };

  const loadTabData = async (activeTab: TabKey) => {
    if (!projectId) return;
    if (activeTab === 'schedules') {
      const r = await apiFetch<{ schedules: ScheduleRow[] }>(`/api/projects/${projectId}/schedules`);
      setSchedules(r.schedules);
    } else if (activeTab === 'backups') {
      const r = await apiFetch<{ backups: BackupRow[] }>(`/api/projects/${projectId}/backups`);
      setBackups(r.backups);
    } else if (activeTab === 'network') {
      const r = await apiFetch<{ allocations: AllocationRow[] }>(`/api/projects/${projectId}/allocations`);
      setAllocations(r.allocations);
    } else if (activeTab === 'users') {
      const r = await apiFetch<{ subusers: SubuserRow[] }>(`/api/projects/${projectId}/subusers`);
      setSubusers(r.subusers);
    } else if (activeTab === 'activity') {
      const r = await apiFetch<{ logs: AuditLog[] }>(`/api/projects/${projectId}/activity`);
      setActivity(r.logs);
    }
  };

  useEffect(() => {
    void loadProject();
  }, [projectId]);

  useEffect(() => {
    void loadTabData(tab);
  }, [tab, projectId]);

  const powerAction = async (action: 'start' | 'stop' | 'restart') => {
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/${action}`, { method: 'POST' });
      toast(`Perintah "${action}" dijalankan`, 'success');
      await loadProject();
    } catch (err) {
      toast('Gagal menjalankan aksi', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const saveStartup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/startup`, {
        method: 'PUT',
        body: JSON.stringify({ startCommand, installCommand, restartPolicy }),
      });
      toast('Startup berhasil disimpan', 'success');
      await loadProject();
    } catch (err) {
      toast('Gagal menyimpan startup', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const createSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/schedules`, {
        method: 'POST',
        body: JSON.stringify({
          name: schedName,
          action: schedAction,
          intervalMinutes: parseInt(schedInterval, 10) || 60,
          isActive: true,
        }),
      });
      setSchedName('');
      toast('Jadwal dibuat', 'success');
      await loadTabData('schedules');
    } catch (err) {
      toast('Gagal membuat jadwal', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const createBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/backups`, {
        method: 'POST',
        body: JSON.stringify({ name: backupName || undefined }),
      });
      setBackupName('');
      toast('Backup berhasil dibuat', 'success');
      await loadTabData('backups');
    } catch (err) {
      toast('Backup gagal', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const addAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/allocations`, {
        method: 'POST',
        body: JSON.stringify({
          port: parseInt(allocPort, 10),
          notes: allocNotes,
          isPrimary: allocations.length === 0,
        }),
      });
      setAllocPort('');
      setAllocNotes('');
      toast('Port ditambahkan', 'success');
      await loadTabData('network');
    } catch (err) {
      toast('Gagal menambah port', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const addSubuser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await apiFetch(`/api/projects/${projectId}/subusers`, {
        method: 'POST',
        body: JSON.stringify({ usernameOrEmail: subIdentifier, permissions: subPerms }),
      });
      setSubIdentifier('');
      toast('Subuser disimpan', 'success');
      await loadTabData('users');
    } catch (err) {
      toast('Gagal menambah subuser', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  if (!project) {
    return <p className="text-sm font-mono text-sogan">Memuat detail server...</p>;
  }

  const tabs: Array<{ key: TabKey; label: string; icon: typeof Sliders }> = [
    { key: 'startup', label: 'Startup', icon: Sliders },
    { key: 'schedules', label: 'Schedules', icon: Clock },
    { key: 'backups', label: 'Backups', icon: Archive },
    { key: 'network', label: 'Network', icon: Network },
    { key: 'users', label: 'Subusers', icon: Users },
    { key: 'activity', label: 'Activity', icon: Activity },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button size="sm" variant="secondary" onClick={() => navigate('/projects')}>
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-xl text-tinta-900">{project.name}</h2>
              <StatusBadge status={project.status} />
            </div>
            <p className="font-mono text-[11px] text-sogan">
              {project.id} · {project.runtime}{project.runtimeVersion ? ` ${project.runtimeVersion}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="gold" onClick={() => void powerAction('start')}>
            <Play className="w-3.5 h-3.5" /> Start
          </Button>
          <Button size="sm" variant="danger" onClick={() => void powerAction('stop')}>
            <Square className="w-3.5 h-3.5" /> Stop
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void powerAction('restart')}>
            <RotateCcw className="w-3.5 h-3.5" /> Restart
          </Button>
          <Button size="sm" variant="secondary" onClick={() => navigate(`/console?project=${project.id}`)}>
            <Terminal className="w-3.5 h-3.5" /> Console
          </Button>
        </div>
      </div>

      <BatikTumpalDivider className="w-full h-5 rounded-md overflow-hidden border-2 border-tinta-900" />

      {/* Tab Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold border-2 transition-all shrink-0 ${
                active
                  ? 'bg-kunyit text-tinta-900 border-tinta-900 shadow-brutal-sm'
                  : 'bg-cream-50 text-sogan border-tinta-900/30 hover:border-tinta-900 hover:text-tinta-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'startup' && (
        <Card>
          <h3 className="font-display font-bold text-base text-tinta-900 mb-4">Konfigurasi Startup</h3>
          <form onSubmit={saveStartup} className="space-y-4 max-w-2xl">
            <Input label="Start Command" value={startCommand} onChange={(e) => setStartCommand(e.target.value)} required />
            <Input label="Install Command" value={installCommand} onChange={(e) => setInstallCommand(e.target.value)} />
            <Select label="Restart Policy" value={restartPolicy} onChange={(e) => setRestartPolicy(e.target.value as 'always' | 'on-failure' | 'never')}>
              <option value="on-failure">On Failure</option>
              <option value="always">Always</option>
              <option value="never">Never</option>
            </Select>
            <Button type="submit" variant="gold">Simpan Konfigurasi</Button>
          </form>
        </Card>
      )}

      {tab === 'schedules' && (
        <Card className="space-y-5">
          <form onSubmit={createSchedule} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <Input label="Nama Jadwal" placeholder="Auto Restart Harian" value={schedName} onChange={(e) => setSchedName(e.target.value)} required />
            <Select label="Aksi" value={schedAction} onChange={(e) => setSchedAction(e.target.value as ScheduleRow['action'])}>
              <option value="restart">Restart</option>
              <option value="backup">Backup</option>
              <option value="start">Start</option>
              <option value="stop">Stop</option>
            </Select>
            <Input label="Interval (Menit)" type="number" min={1} value={schedInterval} onChange={(e) => setSchedInterval(e.target.value)} required />
            <Button type="submit" variant="gold"><Plus className="w-3.5 h-3.5" /> Tambah</Button>
          </form>

          <div className="divide-y-2 divide-tinta-900/15">
            {schedules.length === 0 ? (
              <p className="text-xs text-sogan py-4">Belum ada jadwal otomatis.</p>
            ) : (
              schedules.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-tinta-900">{s.name}</p>
                    <p className="font-mono text-[11px] text-sogan">
                      Aksi: {s.action.toUpperCase()} · Tiap {s.intervalMinutes} menit
                      {s.lastRunAt ? ` · Terakhir: ${formatDate(s.lastRunAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void apiFetch(`/api/projects/${projectId}/schedules/${s.id}/run`, { method: 'POST' }).then(() => { toast('Jadwal dijalankan', 'success'); void loadTabData('schedules'); })}>
                      <RotateCw className="w-3 h-3" /> Run
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void apiFetch(`/api/projects/${projectId}/schedules/${s.id}`, { method: 'DELETE' }).then(() => loadTabData('schedules'))}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === 'backups' && (
        <Card className="space-y-5">
          <form onSubmit={createBackup} className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <Input label="Nama Backup" placeholder="sebelum-update" value={backupName} onChange={(e) => setBackupName(e.target.value)} />
            </div>
            <Button type="submit" variant="gold"><Archive className="w-3.5 h-3.5" /> Buat Backup ZIP</Button>
          </form>

          <div className="divide-y-2 divide-tinta-900/15">
            {backups.length === 0 ? (
              <p className="text-xs text-sogan py-4">Belum ada arsip backup.</p>
            ) : (
              backups.map((b) => (
                <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-tinta-900">{b.name}.zip</p>
                    <p className="font-mono text-[11px] text-sogan truncate">
                      {formatBytes(b.sizeBytes)} · SHA256: {b.checksumSha256.slice(0, 12)}… · {formatDate(b.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => window.open(`/api/projects/${projectId}/backups/${b.id}/download?token=${encodeURIComponent(getToken() || '')}`, '_blank')}>
                      <Download className="w-3 h-3" />
                    </Button>
                    <Button size="sm" variant="gold" onClick={() => void apiFetch(`/api/projects/${projectId}/backups/${b.id}/restore`, { method: 'POST' }).then(() => toast('Backup dipulihkan', 'success'))}>
                      Restore
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void apiFetch(`/api/projects/${projectId}/backups/${b.id}`, { method: 'DELETE' }).then(() => loadTabData('backups'))}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === 'network' && (
        <Card className="space-y-5">
          <form onSubmit={addAllocation} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <Input label="Port (1024-65535)" type="number" min={1024} max={65535} value={allocPort} onChange={(e) => setAllocPort(e.target.value)} required />
            <Input label="Catatan" placeholder="Webhook / Metrics" value={allocNotes} onChange={(e) => setAllocNotes(e.target.value)} />
            <Button type="submit" variant="gold"><Plus className="w-3.5 h-3.5" /> Tambah Port</Button>
          </form>

          <div className="divide-y-2 divide-tinta-900/15">
            {allocations.length === 0 ? (
              <p className="text-xs text-sogan py-4">
                {project.port ? `Port default project: ${project.port}` : 'Belum ada alokasi port tambahan.'}
              </p>
            ) : (
              allocations.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-tinta-900">
                      {a.host}:{a.port} {a.isPrimary && <span className="ml-2 text-[10px] px-2 py-0.5 bg-kunyit border border-tinta-900 rounded">PRIMARY</span>}
                    </p>
                    <p className="text-xs text-sogan">{a.notes || 'Tidak ada catatan'}</p>
                  </div>
                  <Button size="sm" variant="danger" onClick={() => void apiFetch(`/api/projects/${projectId}/allocations/${a.id}`, { method: 'DELETE' }).then(() => loadTabData('network'))}>
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === 'users' && (
        <Card className="space-y-5">
          <form onSubmit={addSubuser} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <Input label="Username / Email Subuser" placeholder="operator" value={subIdentifier} onChange={(e) => setSubIdentifier(e.target.value)} required />
              </div>
              <Button type="submit" variant="gold"><Plus className="w-3.5 h-3.5" /> Tambah Subuser</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_PERMISSIONS.map((perm) => (
                <label key={perm} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-tinta-900 bg-cream-100 text-[11px] font-mono font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subPerms.includes(perm)}
                    onChange={(e) =>
                      setSubPerms((prev) => (e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)))
                    }
                  />
                  {perm}
                </label>
              ))}
            </div>
          </form>

          <div className="divide-y-2 divide-tinta-900/15">
            {subusers.length === 0 ? (
              <p className="text-xs text-sogan py-4">Belum ada subuser ditambahkan pada project ini.</p>
            ) : (
              subusers.map((u) => (
                <div key={u.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-tinta-900">{u.username} <span className="font-normal text-sogan text-xs">({u.email})</span></p>
                    <p className="font-mono text-[10px] text-sogan mt-0.5">{u.permissions.join(', ')}</p>
                  </div>
                  <Button size="sm" variant="danger" onClick={() => void apiFetch(`/api/projects/${projectId}/subusers/${u.id}`, { method: 'DELETE' }).then(() => loadTabData('users'))}>
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === 'activity' && (
        <Card className="divide-y-2 divide-tinta-900/15">
          {activity.length === 0 ? (
            <p className="text-xs text-sogan py-4">Belum ada riwayat aktivitas untuk project ini.</p>
          ) : (
            activity.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-tinta-900">{log.action.replace(/_/g, ' ')}</span>
                  <span className="text-sogan ml-2">{log.username || 'system'}{log.details ? ` · ${log.details}` : ''}</span>
                </div>
                <span className="font-mono text-[10px] text-sogan shrink-0">{formatDate(log.createdAt)}</span>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}
