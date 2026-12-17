import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import type { ApiFramework, EggDefinition, Project, ProjectType, RestartPolicy, RuntimeType } from '../../types';

interface CreateProjectModalProps {
  open: boolean;
  defaultType?: ProjectType;
  defaultEggId?: string;
  onClose: () => void;
  onCreated: (project: Project) => void;
}

export function CreateProjectModal({
  open,
  defaultType = 'telegram_bot',
  defaultEggId,
  onClose,
  onCreated,
}: CreateProjectModalProps) {
  const { toast } = useToast();
  const [eggs, setEggs] = useState<EggDefinition[]>([]);
  const [eggId, setEggId] = useState<string>(defaultEggId || 'nodejs-20');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<ProjectType>(defaultType);
  const [runtime, setRuntime] = useState<RuntimeType>('nodejs');
  const [runtimeVersion, setRuntimeVersion] = useState<string>('20');
  const [framework, setFramework] = useState<ApiFramework>('express');
  const [startCommand, setStartCommand] = useState('node index.js');
  const [installCommand, setInstallCommand] = useState('npm install --no-audit --no-fund');
  const [restartPolicy, setRestartPolicy] = useState<RestartPolicy>('on-failure');
  const [healthCheckPath, setHealthCheckPath] = useState('/health');
  const [publicUrl, setPublicUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    void apiFetch<{ eggs: EggDefinition[] }>('/api/eggs')
      .then((res) => {
        setEggs(res.eggs);
        const target =
          res.eggs.find((e) => e.id === (defaultEggId || eggId)) || res.eggs[0];
        if (target) applyEgg(target, type);
      })
      .catch(() => null);
  }, [open, defaultEggId]);

  const applyEgg = (egg: EggDefinition, targetType: ProjectType) => {
    setEggId(egg.id);
    setRuntime(egg.runtime);
    setRuntimeVersion(egg.version);
    setInstallCommand(egg.defaultInstallCommand);

    if (targetType === 'telegram_bot') {
      setStartCommand(egg.presets.telegram_bot?.startCommand || (egg.runtime === 'nodejs' ? 'node index.js' : 'python3 bot.py'));
    } else {
      if (egg.runtime === 'nodejs') {
        setFramework('express');
        setStartCommand(egg.presets.express?.startCommand || 'node server.js');
      } else {
        setFramework('fastapi');
        setStartCommand(egg.presets.fastapi?.startCommand || 'uvicorn app:app --host 0.0.0.0 --port 3100');
      }
    }
  };

  const handleEggChange = (nextEggId: string) => {
    const found = eggs.find((e) => e.id === nextEggId);
    if (found) applyEgg(found, type);
  };

  const handleTypeChange = (nextType: ProjectType) => {
    setType(nextType);
    const found = eggs.find((e) => e.id === eggId);
    if (found) applyEgg(found, nextType);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ project: Project }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          type,
          runtime,
          runtimeVersion,
          eggId,
          framework: type === 'api_service' ? framework : null,
          startCommand,
          installCommand,
          restartPolicy,
          healthCheckPath,
          publicUrl: publicUrl || null,
        }),
      });
      toast('Project berhasil dibuat', 'success', `${res.project.name} (${eggId})`);
      onCreated(res.project);
      setName('');
      setDescription('');
      setPublicUrl('');
      onClose();
    } catch (err) {
      toast('Gagal membuat project', 'error', err instanceof Error ? err.message : 'Unable to create project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Buat Project Baru"
      subtitle="Pilih Egg Node.js atau Python beserta versinya"
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Nama Project"
            placeholder="mis. Bot Toko Jawa"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Select label="Tipe Project" value={type} onChange={(e) => handleTypeChange(e.target.value as ProjectType)}>
            <option value="telegram_bot">Telegram Bot</option>
            <option value="api_service">API Service</option>
          </Select>
        </div>

        <Select
          label="Runtime Egg & Versi"
          value={eggId}
          onChange={(e) => handleEggChange(e.target.value)}
        >
          {eggs.length === 0 ? (
            <>
              <option value="nodejs-22">Node.js 22 LTS</option>
              <option value="nodejs-20">Node.js 20 LTS</option>
              <option value="nodejs-18">Node.js 18 LTS</option>
              <option value="python-3.12">Python 3.12</option>
              <option value="python-3.11">Python 3.11</option>
              <option value="python-3.10">Python 3.10</option>
            </>
          ) : (
            eggs.map((egg) => (
              <option key={egg.id} value={egg.id}>
                {egg.name} — {egg.versionLabel} {egg.installed ? '[READY]' : '[FALLBACK]'}
              </option>
            ))
          )}
        </Select>

        <Input
          label="Deskripsi (opsional)"
          placeholder="Catatan singkat layanan ini"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {type === 'api_service' ? (
            <Select
              label="Framework API"
              value={framework}
              onChange={(e) => setFramework(e.target.value as ApiFramework)}
            >
              <option value="express">Express.js</option>
              <option value="fastify">Fastify</option>
              <option value="flask">Flask</option>
              <option value="fastapi">FastAPI</option>
              <option value="custom">Custom</option>
            </Select>
          ) : (
            <Select
              label="Restart Policy"
              value={restartPolicy}
              onChange={(e) => setRestartPolicy(e.target.value as RestartPolicy)}
            >
              <option value="on-failure">On Failure</option>
              <option value="always">Always</option>
              <option value="never">Never</option>
            </Select>
          )}

          <Input
            label="Start Command"
            value={startCommand}
            onChange={(e) => setStartCommand(e.target.value)}
            placeholder="node index.js"
            required
          />
        </div>

        <Input
          label="Install Command (opsional)"
          value={installCommand}
          onChange={(e) => setInstallCommand(e.target.value)}
          placeholder="npm install"
        />

        {type === 'api_service' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Health Check Path"
              value={healthCheckPath}
              onChange={(e) => setHealthCheckPath(e.target.value)}
              placeholder="/health"
            />
            <Input
              label="Public URL (opsional)"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              placeholder="https://api.example.com"
            />
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="gold" loading={submitting}>
            Buat Project
          </Button>
        </div>
      </form>
    </Modal>
  );
}
