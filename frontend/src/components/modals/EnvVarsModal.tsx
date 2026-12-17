import React, { useEffect, useState } from 'react';
import { Trash2, Plus, KeyRound } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import type { EnvVar, Project } from '../../types';

interface EnvVarsModalProps {
  project: Project | null;
  onClose: () => void;
}

export function EnvVarsModal({ project, onClose }: EnvVarsModalProps) {
  const { toast } = useToast();
  const [vars, setVars] = useState<EnvVar[]>([]);
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [isSecret, setIsSecret] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadVars = async () => {
    if (!project) return;
    try {
      const res = await apiFetch<{ envVars: EnvVar[] }>(`/api/projects/${project.id}/env`);
      setVars(res.envVars);
    } catch (err) {
      toast('Error', 'error', err instanceof Error ? err.message : 'Unable to load variables');
    }
  };

  useEffect(() => {
    void loadVars();
  }, [project?.id]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSaving(true);
    try {
      await apiFetch(`/api/projects/${project.id}/env`, {
        method: 'POST',
        body: JSON.stringify({ key, value, isSecret }),
      });
      setKey('');
      setValue('');
      toast('Variable saved', 'success');
      await loadVars();
    } catch (err) {
      toast('Save failed', 'error', err instanceof Error ? err.message : 'Invalid variable');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (envKey: string) => {
    if (!project) return;
    try {
      await apiFetch(`/api/projects/${project.id}/env/${encodeURIComponent(envKey)}`, { method: 'DELETE' });
      toast('Variable removed', 'info');
      await loadVars();
    } catch (err) {
      toast('Delete failed', 'error', err instanceof Error ? err.message : 'Unable to delete');
    }
  };

  return (
    <Modal
      open={Boolean(project)}
      onClose={onClose}
      title={`Environment Variables`}
      subtitle={project ? `${project.name} — Encrypted with AES-256-GCM at rest` : ''}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleAdd} className="space-y-3 mb-5 pb-5 border-b border-tinta-900/20">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="KEY"
            placeholder="BOT_TOKEN"
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
            required
          />
          <Input
            label="VALUE"
            type={isSecret ? 'password' : 'text'}
            placeholder="Enter value"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
        </div>
        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 text-xs text-tinta-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isSecret}
              onChange={(e) => setIsSecret(e.target.checked)}
              className="rounded border-tinta-900 bg-cream-100 text-sogan"
            />
            Mask value as secret
          </label>
          <Button type="submit" variant="gold" size="sm" loading={saving}>
            <Plus className="w-3.5 h-3.5" /> Save Variable
          </Button>
        </div>
      </form>

      <div className="space-y-2 max-h-64 overflow-y-auto">
        {vars.length === 0 ? (
          <div className="text-center py-6 text-xs text-sogan flex flex-col items-center gap-2">
            <KeyRound className="w-5 h-5 text-sogan/70" />
            No environment variables configured yet.
          </div>
        ) : (
          vars.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-cream-100 border-2 border-tinta-900"
            >
              <div className="min-w-0">
                <p className="font-mono text-xs text-sogan truncate">{v.key}</p>
                <p className="font-mono text-[11px] text-sogan truncate mt-0.5">{v.valuePreview}</p>
              </div>
              <button
                onClick={() => void handleDelete(v.key)}
                className="p-1.5 rounded-lg text-sogan hover:text-bata hover:bg-bata-soft transition-colors"
                title="Delete variable"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
