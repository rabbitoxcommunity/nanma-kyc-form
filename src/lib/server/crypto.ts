import 'server-only';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { env } from './env';

/** 32 random bytes, URL safe. The database only keeps its hash. */
export const newToken = () => randomBytes(24).toString('base64url');
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export const newOtp = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const hashOtp = (inviteId: string, purpose: string, code: string) =>
  createHmac('sha256', env.sessionSecret).update(`${inviteId}:${purpose}:${code}`).digest('hex');

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const randomName = (ext: string) => `${randomBytes(16).toString('hex')}${ext}`;
