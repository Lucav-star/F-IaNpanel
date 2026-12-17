import AdmZip from 'adm-zip';
import path from 'path';
import fs from 'fs';

const MAX_EXTRACTED_FILES = 2000;
const MAX_EXTRACTED_BYTES = 200 * 1024 * 1024; // 200 MB safety cap

export interface ZipExtractResult {
  extractedFiles: number;
  totalBytes: number;
}

export function safeExtractZip(zipFilePath: string, destinationDir: string): ZipExtractResult {
  if (!fs.existsSync(zipFilePath)) {
    throw new Error('ZIP file not found');
  }

  const zip = new AdmZip(zipFilePath);
  const entries = zip.getEntries();

  if (entries.length > MAX_EXTRACTED_FILES) {
    throw new Error(`ZIP archive contains too many entries (max ${MAX_EXTRACTED_FILES})`);
  }

  const destRoot = path.resolve(destinationDir);
  if (!fs.existsSync(destRoot)) {
    fs.mkdirSync(destRoot, { recursive: true });
  }

  let extractedFiles = 0;
  let totalBytes = 0;

  // Validate all entries before extracting anything (Zip Slip & Zip Bomb protection)
  for (const entry of entries) {
    const entryName = entry.entryName.replace(/\\/g, '/');
    if (entryName.includes('..') || path.isAbsolute(entryName)) {
      throw new Error(`Unsafe ZIP entry detected: ${entryName}`);
    }

    const targetPath = path.resolve(destRoot, entryName);
    if (targetPath !== destRoot && !targetPath.startsWith(destRoot + path.sep)) {
      throw new Error(`ZIP Slip path traversal detected: ${entryName}`);
    }

    totalBytes += entry.header.size || 0;
    if (totalBytes > MAX_EXTRACTED_BYTES) {
      throw new Error('ZIP archive exceeds maximum allowed uncompressed size (200 MB)');
    }
  }

  for (const entry of entries) {
    const entryName = entry.entryName.replace(/\\/g, '/');
    const targetPath = path.resolve(destRoot, entryName);

    if (entry.isDirectory) {
      fs.mkdirSync(targetPath, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, entry.getData());
      extractedFiles++;
    }
  }

  return { extractedFiles, totalBytes };
}

export function isValidZipHeader(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(4);
    fs.readSync(fd, buffer, 0, 4, 0);
    fs.closeSync(fd);
    // PK\x03\x04 or PK\x05\x06 (empty zip)
    return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
  } catch {
    return false;
  }
}
