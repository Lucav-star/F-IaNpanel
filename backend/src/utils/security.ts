import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { config } from '../config';

const ALGO = 'aes-256-gcm';

function deriveKey(): Buffer {
  return crypto.createHash('sha256').update(config.encryptionKey).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) return '';
  const [ivHex, tagHex, dataHex] = parts;
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `${value.slice(0, 2)}${'•'.repeat(Math.min(12, value.length - 4))}${value.slice(-2)}`;
}

export function getProjectRoot(projectId: string): string {
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(projectId)) {
    throw new Error('Invalid project ID format');
  }
  const root = path.resolve(config.projectsDir, projectId);
  const projectsBase = path.resolve(config.projectsDir);
  if (!root.startsWith(projectsBase + path.sep)) {
    throw new Error('Access denied: invalid project directory');
  }
  return root;
}

export function resolveSafeProjectPath(projectId: string, relativePath: string): string {
  const projectRoot = getProjectRoot(projectId);
  const normalized = (relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const target = path.resolve(projectRoot, normalized);

  if (target !== projectRoot && !target.startsWith(projectRoot + path.sep)) {
    throw new Error('Path traversal attempt detected');
  }

  // Verify symlinks cannot escape project directory
  if (fs.existsSync(target)) {
    const realTarget = fs.realpathSync(target);
    const realRoot = fs.existsSync(projectRoot) ? fs.realpathSync(projectRoot) : projectRoot;
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
      throw new Error('Symlink escape attempt detected');
    }
  }

  return target;
}

export function validateStartCommand(command: string): { valid: boolean; bin: string; args: string[]; reason?: string } {
  const trimmed = command.trim();
  if (!trimmed) {
    return { valid: false, bin: '', args: [], reason: 'Start command cannot be empty' };
  }

  // Block dangerous shell chaining / injection operators
  const forbidden = /[;&|`$<>\\]/;
  if (forbidden.test(trimmed)) {
    return {
      valid: false,
      bin: '',
      args: [],
      reason: 'Start command contains disallowed shell operators (; & | ` $ < > \\)',
    };
  }

  const tokens = trimmed.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  if (tokens.length === 0) {
    return { valid: false, bin: '', args: [], reason: 'Invalid start command' };
  }

  const cleanTokens = tokens.map((t) => t.replace(/^["']|["']$/g, ''));
  const bin = cleanTokens[0];
  const allowedBins = new Set(['node', 'npm', 'npx', 'python', 'python3', 'uvicorn', 'gunicorn', 'flask']);

  if (!allowedBins.has(bin)) {
    return {
      valid: false,
      bin: '',
      args: [],
      reason: `Disallowed executable "${bin}". Allowed: ${Array.from(allowedBins).join(', ')}`,
    };
  }

  return { valid: true, bin, args: cleanTokens.slice(1) };
}

export function sanitizeEnvKey(key: string): boolean {
  return /^[A-Z_][A-Z0-9_]{0,63}$/.test(key);
}
