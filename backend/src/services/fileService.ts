import fs from 'fs';
import path from 'path';
import { getProjectRoot, resolveSafeProjectPath } from '../utils/security';

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: string;
  extension: string;
}

export function ensureProjectDir(projectId: string): string {
  const root = getProjectRoot(projectId);
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

export function listFiles(projectId: string, relativeDir = ''): FileEntry[] {
  ensureProjectDir(projectId);
  const targetDir = resolveSafeProjectPath(projectId, relativeDir);
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    throw new Error('Directory not found');
  }

  const root = getProjectRoot(projectId);
  const items = fs.readdirSync(targetDir, { withFileTypes: true });
  const entries: FileEntry[] = [];

  for (const item of items) {
    const fullPath = path.join(targetDir, item.name);
    try {
      const stat = fs.statSync(fullPath);
      const relPath = path.relative(root, fullPath).replace(/\\/g, '/');
      entries.push({
        name: item.name,
        path: relPath,
        isDirectory: item.isDirectory(),
        size: item.isDirectory() ? 0 : stat.size,
        modifiedAt: stat.mtime.toISOString(),
        extension: item.isDirectory() ? '' : path.extname(item.name).toLowerCase(),
      });
    } catch {
      // Skip unreadable entries
    }
  }

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return entries;
}

export function searchFiles(projectId: string, query: string): FileEntry[] {
  const root = ensureProjectDir(projectId);
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const results: FileEntry[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6 || results.length >= 100) return;
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      if (item.name === 'node_modules' || item.name === '.git' || item.name === '__pycache__') {
        continue;
      }
      const fullPath = path.join(dir, item.name);
      const relPath = path.relative(root, fullPath).replace(/\\/g, '/');
      if (item.name.toLowerCase().includes(q)) {
        try {
          const stat = fs.statSync(fullPath);
          results.push({
            name: item.name,
            path: relPath,
            isDirectory: item.isDirectory(),
            size: item.isDirectory() ? 0 : stat.size,
            modifiedAt: stat.mtime.toISOString(),
            extension: item.isDirectory() ? '' : path.extname(item.name).toLowerCase(),
          });
        } catch {
          // ignore
        }
      }
      if (item.isDirectory()) walk(fullPath, depth + 1);
    }
  };

  walk(root, 0);
  return results;
}

export function readProjectFile(projectId: string, relativePath: string): string {
  const target = resolveSafeProjectPath(projectId, relativePath);
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    throw new Error('File not found');
  }
  const stat = fs.statSync(target);
  if (stat.size > 5 * 1024 * 1024) {
    throw new Error('File is too large to edit in browser (max 5 MB)');
  }
  return fs.readFileSync(target, 'utf-8');
}

export function writeProjectFile(projectId: string, relativePath: string, content: string): void {
  ensureProjectDir(projectId);
  const target = resolveSafeProjectPath(projectId, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf-8');
}

export function createProjectFolder(projectId: string, relativePath: string): void {
  ensureProjectDir(projectId);
  const target = resolveSafeProjectPath(projectId, relativePath);
  fs.mkdirSync(target, { recursive: true });
}

export function renameProjectEntry(projectId: string, oldPath: string, newPath: string): void {
  const src = resolveSafeProjectPath(projectId, oldPath);
  const dst = resolveSafeProjectPath(projectId, newPath);
  if (!fs.existsSync(src)) {
    throw new Error('Source file or folder not found');
  }
  if (fs.existsSync(dst)) {
    throw new Error('Destination already exists');
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.renameSync(src, dst);
}

export function deleteProjectEntry(projectId: string, relativePath: string): void {
  const root = getProjectRoot(projectId);
  const target = resolveSafeProjectPath(projectId, relativePath);
  if (target === root) {
    throw new Error('Cannot delete project root directory');
  }
  if (!fs.existsSync(target)) {
    throw new Error('File or folder not found');
  }
  fs.rmSync(target, { recursive: true, force: true });
}
