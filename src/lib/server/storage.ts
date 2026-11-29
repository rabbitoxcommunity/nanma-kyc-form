import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import { env } from './env';
import { randomName } from './crypto';

const root = () => path.resolve(env.storageDir);
export const investorDir = (inviteId: string) => path.join(root(), 'investors', inviteId);

function safe(inviteId: string, name: string) {
  if (!/^[a-f0-9]{24}$/.test(inviteId) || !/^[a-zA-Z0-9._-]+$/.test(name)) throw new Error('Bad path');
  return path.join(investorDir(inviteId), name);
}

/** Detects the real type from the first bytes. Never trust the browser's type. */
export function sniff(buf: Buffer): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  if (buf.length > 4 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}
export const extFor = (mime: string) => (mime === 'application/pdf' ? '.pdf' : mime === 'image/png' ? '.png' : '.jpg');

export async function saveFile(inviteId: string, buf: Buffer, ext: string, name?: string) {
  const dir = investorDir(inviteId);
  await fs.mkdir(dir, { recursive: true, mode: 0o750 });
  const stored = name ?? randomName(ext);
  const p = safe(inviteId, stored);
  await fs.writeFile(p + '.tmp', buf, { mode: 0o640 });
  await fs.rename(p + '.tmp', p);
  return stored;
}
export const readFile = (inviteId: string, name: string) => fs.readFile(safe(inviteId, name));
export const filePath = (inviteId: string, name: string) => safe(inviteId, name);
export async function removeFile(inviteId: string, name: string) {
  try { await fs.unlink(safe(inviteId, name)); } catch { /* already gone */ }
}
