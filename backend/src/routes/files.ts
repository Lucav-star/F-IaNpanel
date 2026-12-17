import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { getDb } from '../db';
import { config } from '../config';
import { requireAuth } from '../middleware/auth';
import {
  createProjectFolder,
  deleteProjectEntry,
  ensureProjectDir,
  listFiles,
  readProjectFile,
  renameProjectEntry,
  searchFiles,
  writeProjectFile,
} from '../services/fileService';
import { resolveSafeProjectPath } from '../utils/security';
import { isValidZipHeader, safeExtractZip } from '../utils/zip';
import { recordAudit } from '../services/auditService';

const router = Router();
router.use(requireAuth);

const upload = multer({
  dest: os.tmpdir(),
  limits: {
    fileSize: config.maxUploadSizeMb * 1024 * 1024,
  },
});

function checkAccess(projectId: string, userId: string, role: string): boolean {
  if (role === 'owner' || role === 'admin') return true;
  const db = getDb();
  const row = db.prepare(`SELECT owner_id FROM projects WHERE id = ?`).get(projectId) as
    | { owner_id: string }
    | undefined;
  return row?.owner_id === userId;
}

router.get('/:projectId', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  try {
    const dir = typeof req.query.path === 'string' ? req.query.path : '';
    const entries = listFiles(req.params.projectId, dir);
    res.json({ path: dir, entries });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to list files' });
  }
});

router.get('/:projectId/search', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  res.json({ entries: searchFiles(req.params.projectId, q) });
});

router.get('/:projectId/content', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const filePath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!filePath) {
    res.status(400).json({ error: 'File path required' });
    return;
  }
  try {
    const content = readProjectFile(req.params.projectId, filePath);
    res.json({ path: filePath, content });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to read file' });
  }
});

router.put('/:projectId/content', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const { path: filePath, content } = req.body as { path?: string; content?: string };
  if (!filePath || typeof content !== 'string') {
    res.status(400).json({ error: 'path and content are required' });
    return;
  }
  try {
    writeProjectFile(req.params.projectId, filePath, content);
    recordAudit({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'FILE_SAVE',
      targetType: 'project',
      targetId: req.params.projectId,
      details: filePath,
      ipAddress: req.ip || '',
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save file' });
  }
});

router.post('/:projectId/folder', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const { path: folderPath } = req.body as { path?: string };
  if (!folderPath) {
    res.status(400).json({ error: 'Folder path required' });
    return;
  }
  try {
    createProjectFolder(req.params.projectId, folderPath);
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create folder' });
  }
});

router.post('/:projectId/rename', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const { oldPath, newPath } = req.body as { oldPath?: string; newPath?: string };
  if (!oldPath || !newPath) {
    res.status(400).json({ error: 'oldPath and newPath are required' });
    return;
  }
  try {
    renameProjectEntry(req.params.projectId, oldPath, newPath);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rename failed' });
  }
});

router.delete('/:projectId', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const targetPath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!targetPath) {
    res.status(400).json({ error: 'Path required' });
    return;
  }
  try {
    deleteProjectEntry(req.params.projectId, targetPath);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Delete failed' });
  }
});

router.post('/:projectId/upload', upload.single('file'), (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }

  const destSubdir = typeof req.body.path === 'string' ? req.body.path : '';
  const extractZip = req.body.extract === 'true';

  try {
    ensureProjectDir(req.params.projectId);
    const destDir = resolveSafeProjectPath(req.params.projectId, destSubdir);
    fs.mkdirSync(destDir, { recursive: true });

    const originalName = path.basename(req.file.originalname);
    const isZip = originalName.toLowerCase().endsWith('.zip');

    if (extractZip && isZip) {
      if (!isValidZipHeader(req.file.path)) {
        throw new Error('Invalid ZIP file signature');
      }
      const result = safeExtractZip(req.file.path, destDir);
      fs.unlinkSync(req.file.path);
      recordAudit({
        userId: req.user!.id,
        username: req.user!.username,
        action: 'ZIP_UPLOAD_EXTRACT',
        targetType: 'project',
        targetId: req.params.projectId,
        details: `${originalName} (${result.extractedFiles} files)`,
        ipAddress: req.ip || '',
      });
      res.json({ ok: true, extracted: true, ...result });
      return;
    }

    const finalPath = resolveSafeProjectPath(
      req.params.projectId,
      path.posix.join(destSubdir.replace(/\\/g, '/'), originalName)
    );
    fs.copyFileSync(req.file.path, finalPath);
    fs.unlinkSync(req.file.path);

    res.json({ ok: true, filename: originalName });
  } catch (err) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
  }
});

router.post('/:projectId/extract', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const { path: zipRelPath } = req.body as { path?: string };
  if (!zipRelPath) {
    res.status(400).json({ error: 'ZIP file path required' });
    return;
  }
  try {
    const zipFullPath = resolveSafeProjectPath(req.params.projectId, zipRelPath);
    if (!isValidZipHeader(zipFullPath)) {
      throw new Error('Invalid ZIP archive');
    }
    const result = safeExtractZip(zipFullPath, path.dirname(zipFullPath));
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'ZIP extraction failed' });
  }
});

router.get('/:projectId/download', (req, res) => {
  if (!checkAccess(req.params.projectId, req.user!.id, req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const filePath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!filePath) {
    res.status(400).json({ error: 'Path required' });
    return;
  }
  try {
    const fullPath = resolveSafeProjectPath(req.params.projectId, filePath);
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.download(fullPath, path.basename(fullPath));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Download failed' });
  }
});

export default router;
