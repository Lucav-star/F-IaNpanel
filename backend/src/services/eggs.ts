import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

export interface EggPreset {
  label: string;
  startCommand: string;
  entryFile: string;
}

export interface EggDefinition {
  id: string;
  name: string;
  aksara: string;
  runtime: 'nodejs' | 'python';
  version: string;
  versionLabel: string;
  binaryCandidates: string[];
  supportedTypes: Array<'telegram_bot' | 'api_service'>;
  defaultInstallCommand: string;
  presets: Record<string, EggPreset>;
  recommendedEnv: string[];
}

export interface EggWithStatus extends EggDefinition {
  installed: boolean;
  detectedVersion: string | null;
  resolvedBinary: string | null;
}

let cachedEggs: EggDefinition[] | null = null;

function loadEggsCatalog(): EggDefinition[] {
  if (cachedEggs) return cachedEggs;
  const candidates = [
    path.resolve(process.cwd(), 'config/eggs.json'),
    path.resolve(process.cwd(), '../config/eggs.json'),
    path.resolve(__dirname, '../../../config/eggs.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      cachedEggs = JSON.parse(fs.readFileSync(p, 'utf-8')) as EggDefinition[];
      return cachedEggs;
    }
  }
  return [];
}

function detectBinaryVersion(bin: string, runtime: 'nodejs' | 'python'): string | null {
  try {
    const out = execFileSync(bin, [runtime === 'nodejs' ? '-v' : '--version'], {
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf-8',
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

export function getEggsCatalogWithStatus(): EggWithStatus[] {
  const eggs = loadEggsCatalog();

  return eggs.map((egg) => {
    let installed = false;
    let detectedVersion: string | null = null;
    let resolvedBinary: string | null = null;

    for (const candidate of egg.binaryCandidates) {
      const ver = detectBinaryVersion(candidate, egg.runtime);
      if (!ver) continue;

      if (egg.runtime === 'nodejs') {
        // node -v returns e.g. "v20.11.0"
        const majorMatch = ver.match(/^v?(\d+)\./);
        if (majorMatch && majorMatch[1] === egg.version) {
          installed = true;
          detectedVersion = ver;
          resolvedBinary = candidate;
          break;
        }
        // Fallback info if a generic `node` exists with a different major
        if (!detectedVersion && candidate === 'node') {
          detectedVersion = ver;
          resolvedBinary = candidate;
        }
      } else {
        // python3 --version returns e.g. "Python 3.12.3"
        const pyMatch = ver.match(/Python\s+(\d+\.\d+)/i);
        if (pyMatch && pyMatch[1] === egg.version) {
          installed = true;
          detectedVersion = ver;
          resolvedBinary = candidate;
          break;
        }
        if (!detectedVersion && (candidate === 'python3' || candidate === 'python')) {
          detectedVersion = ver;
          resolvedBinary = candidate;
        }
      }
    }

    return {
      ...egg,
      installed,
      detectedVersion,
      resolvedBinary,
    };
  });
}

export function findEggById(eggId: string): EggDefinition | null {
  const eggs = loadEggsCatalog();
  return eggs.find((e) => e.id === eggId) || null;
}

export function resolveExecutableForEgg(
  requestedBin: string,
  runtimeVersion: string | null
): string {
  if (!runtimeVersion) return requestedBin;

  if (requestedBin === 'python3' || requestedBin === 'python') {
    const versioned = `python${runtimeVersion}`;
    if (detectBinaryVersion(versioned, 'python')) {
      return versioned;
    }
  }

  return requestedBin;
}
