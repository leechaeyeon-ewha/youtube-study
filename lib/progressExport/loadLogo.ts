import { readFile } from "node:fs/promises";
import path from "node:path";

const LOGO_FILE = "logo.png";

export function getProgressExportLogoAbsolutePath(): string {
  return path.join(process.cwd(), "public", LOGO_FILE);
}

export function isPngBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

export function readPngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (!isPngBuffer(buf) || buf.length < 24) return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

export type ProgressExportLogo = {
  buffer: Buffer;
  width: number;
  height: number;
};

/** public/logo.png — 없거나 PNG가 아니면 null */
export async function loadProgressExportLogo(): Promise<ProgressExportLogo | null> {
  try {
    const buffer = await readFile(getProgressExportLogoAbsolutePath());
    if (!isPngBuffer(buffer)) return null;
    const dims = readPngDimensions(buffer);
    if (!dims) return null;
    return { buffer, ...dims };
  } catch {
    return null;
  }
}