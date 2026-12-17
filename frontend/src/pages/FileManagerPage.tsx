import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Folder,
  FileCode,
  FilePlus,
  FolderPlus,
  Upload,
  Search,
  ChevronRight,
  Download,
  Trash2,
  Save,
  Archive,
  X,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { apiFetch, getToken } from '../lib/api';
import { formatBytes, formatDate } from '../lib/utils';
import { useToast } from '../context/ToastContext';
import type { FileEntry, Project } from '../types';

export function FileManagerPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(searchParams.get('project') || '');
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingFile, setEditingFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiFetch<{ projects: Project[] }>('/api/projects').then((res) => {
      setProjects(res.projects);
      if (!projectId && res.projects.length > 0) {
        setProjectId(res.projects[0].id);
        setSearchParams({ project: res.projects[0].id });
      }
    });
  }, []);

  const loadFiles = async (targetDir = currentPath) => {
    if (!projectId) return;
    try {
      const res = await apiFetch<{ entries: FileEntry[] }>(
        `/api/files/${projectId}?path=${encodeURIComponent(targetDir)}`
      );
      setEntries(res.entries);
    } catch (err) {
      toast('Error loading files', 'error', err instanceof Error ? err.message : 'Unable to browse');
    }
  };

  useEffect(() => {
    if (projectId) {
      setCurrentPath('');
      setEditingFile(null);
      void loadFiles('');
    }
  }, [projectId]);

  const handleOpenEntry = async (entry: FileEntry) => {
    if (entry.isDirectory) {
      setCurrentPath(entry.path);
      await loadFiles(entry.path);
    } else {
      try {
        const res = await apiFetch<{ content: string }>(
          `/api/files/${projectId}/content?path=${encodeURIComponent(entry.path)}`
        );
        setEditingFile(entry.path);
        setFileContent(res.content);
      } catch (err) {
        toast('Cannot open file', 'error', err instanceof Error ? err.message : 'Binary or oversized file');
      }
    }
  };

  const handleSave = async () => {
    if (!projectId || !editingFile) return;
    setSaving(true);
    try {
      await apiFetch(`/api/files/${projectId}/content`, {
        method: 'PUT',
        body: JSON.stringify({ path: editingFile, content: fileContent }),
      });
      toast('File saved', 'success', editingFile);
      await loadFiles(currentPath);
    } catch (err) {
      toast('Save failed', 'error', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFile = async () => {
    const name = window.prompt('New file name (e.g. bot.py or index.js):');
    if (!name || !projectId) return;
    const relPath = currentPath ? `${currentPath}/${name}` : name;
    await apiFetch(`/api/files/${projectId}/content`, {
      method: 'PUT',
      body: JSON.stringify({ path: relPath, content: '' }),
    });
    toast('File created', 'success', name);
    await loadFiles(currentPath);
  };

  const handleCreateFolder = async () => {
    const name = window.prompt('New folder name:');
    if (!name || !projectId) return;
    const relPath = currentPath ? `${currentPath}/${name}` : name;
    await apiFetch(`/api/files/${projectId}/folder`, {
      method: 'POST',
      body: JSON.stringify({ path: relPath }),
    });
    toast('Folder created', 'success', name);
    await loadFiles(currentPath);
  };

  const handleDelete = async (entry: FileEntry) => {
    if (!window.confirm(`Delete "${entry.name}"?`)) return;
    await apiFetch(`/api/files/${projectId}?path=${encodeURIComponent(entry.path)}`, {
      method: 'DELETE',
    });
    if (editingFile === entry.path) setEditingFile(null);
    toast('Deleted', 'info', entry.name);
    await loadFiles(currentPath);
  };

  const handleExtractZip = async (entry: FileEntry) => {
    try {
      const res = await apiFetch<{ extractedFiles: number }>(`/api/files/${projectId}/extract`, {
        method: 'POST',
        body: JSON.stringify({ path: entry.path }),
      });
      toast('ZIP extracted', 'success', `${res.extractedFiles} files extracted`);
      await loadFiles(currentPath);
    } catch (err) {
      toast('Extraction failed', 'error', err instanceof Error ? err.message : 'Invalid ZIP');
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !projectId) return;
    const isZip = file.name.toLowerCase().endsWith('.zip');
    const form = new FormData();
    form.append('file', file);
    form.append('path', currentPath);
    if (isZip) form.append('extract', 'true');

    try {
      await apiFetch(`/api/files/${projectId}/upload`, {
        method: 'POST',
        body: form,
      });
      toast(isZip ? 'ZIP uploaded & extracted' : 'File uploaded', 'success', file.name);
      await loadFiles(currentPath);
    } catch (err) {
      toast('Upload failed', 'error', err instanceof Error ? err.message : 'Error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSearch = async () => {
    if (!projectId) return;
    if (!searchQuery.trim()) {
      await loadFiles(currentPath);
      return;
    }
    const res = await apiFetch<{ entries: FileEntry[] }>(
      `/api/files/${projectId}/search?q=${encodeURIComponent(searchQuery)}`
    );
    setEntries(res.entries);
  };

  const breadcrumbs = currentPath ? currentPath.split('/') : [];

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={Folder}
        title="No projects available"
        description="Create a Telegram Bot or API Service first to manage its project files."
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
                {p.name} ({p.runtime})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-cream-100/70 border border-tinta-900 rounded-xl px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-sogan" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
              placeholder="Search files..."
              className="bg-transparent text-xs text-tinta-900 placeholder:text-sogan/70 focus:outline-none w-36"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="secondary" onClick={() => void handleCreateFile()}>
            <FilePlus className="w-3.5 h-3.5" /> File
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void handleCreateFolder()}>
            <FolderPlus className="w-3.5 h-3.5" /> Folder
          </Button>
          <Button size="sm" variant="gold" onClick={() => fileInputRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" /> Upload / ZIP
          </Button>
          <input ref={fileInputRef} type="file" onChange={handleUpload} className="hidden" />
        </div>
      </Card>

      {/* Breadcrumbs */}
      <div className="flex items-center gap-1 text-xs text-tinta-700 px-1 flex-wrap">
        <button
          onClick={() => {
            setCurrentPath('');
            void loadFiles('');
          }}
          className="hover:text-tinta-900 transition-colors"
        >
          root
        </button>
        {breadcrumbs.map((crumb, idx) => {
          const target = breadcrumbs.slice(0, idx + 1).join('/');
          return (
            <span key={target} className="flex items-center gap-1">
              <ChevronRight className="w-3.5 h-3.5 text-sogan/70" />
              <button
                onClick={() => {
                  setCurrentPath(target);
                  void loadFiles(target);
                }}
                className="hover:text-tinta-900 transition-colors"
              >
                {crumb}
              </button>
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className={editingFile ? 'lg:col-span-5 p-0 overflow-hidden' : 'lg:col-span-12 p-0 overflow-hidden'}>
          <div className="divide-y divide-tinta-900/15">
            {entries.length === 0 ? (
              <div className="p-10 text-center text-xs text-sogan">
                Empty directory. Upload a ZIP project or create files to get started.
              </div>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.path}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-cream-200/70 transition-colors"
                >
                  <button
                    onClick={() => void handleOpenEntry(entry)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    {entry.isDirectory ? (
                      <Folder className="w-4 h-4 text-tinta-900 shrink-0" />
                    ) : (
                      <FileCode className="w-4 h-4 text-tinta-700 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-tinta-900 truncate">{entry.name}</p>
                      <p className="text-[10px] text-sogan">
                        {entry.isDirectory ? 'Folder' : formatBytes(entry.size)} · {formatDate(entry.modifiedAt)}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {!entry.isDirectory && entry.extension === '.zip' && (
                      <button
                        onClick={() => void handleExtractZip(entry)}
                        className="p-1.5 rounded-lg text-tinta-900 hover:bg-kunyit/40"
                        title="Extract ZIP"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!entry.isDirectory && (
                      <a
                        href={`/api/files/${projectId}/download?path=${encodeURIComponent(entry.path)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          window.open(
                            `/api/files/${projectId}/download?path=${encodeURIComponent(entry.path)}&token=${encodeURIComponent(getToken() || '')}`,
                            '_blank'
                          );
                        }}
                        className="p-1.5 rounded-lg text-sogan hover:text-tinta-900 hover:bg-cream-300"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      onClick={() => void handleDelete(entry)}
                      className="p-1.5 rounded-lg text-sogan hover:text-bata hover:bg-bata-soft"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {editingFile && (
          <Card className="lg:col-span-7 flex flex-col p-0 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-tinta-900/20 bg-cream-200">
              <span className="font-mono text-xs text-sogan truncate">{editingFile}</span>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="gold" loading={saving} onClick={() => void handleSave()}>
                  <Save className="w-3.5 h-3.5" /> Save
                </Button>
                <button
                  onClick={() => setEditingFile(null)}
                  className="p-1.5 rounded-lg text-sogan hover:text-tinta-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <textarea
              value={fileContent}
              onChange={(e) => setFileContent(e.target.value)}
              spellCheck={false}
              className="w-full h-[460px] p-4 bg-[#1C1917] text-[#F7F1E1] font-mono text-xs leading-relaxed focus:outline-none resize-none"
            />
          </Card>
        )}
      </div>
    </div>
  );
}
