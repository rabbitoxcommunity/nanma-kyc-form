import 'server-only';
import { headers } from 'next/headers';

// In-memory limiter. The app runs as one Node process under PM2, so this is enough.
const hits = new Map<string, number[]>();

export function limit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return false; }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 20000) for (const [k, v] of hits) if (!v.some((t) => now - t < 3600_000)) hits.delete(k);
  return true;
}

export async function clientIp() {
  const h = await headers();
  return h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
}

export async function userAgent() {
  return ((await headers()).get('user-agent') || '').slice(0, 300);
}
