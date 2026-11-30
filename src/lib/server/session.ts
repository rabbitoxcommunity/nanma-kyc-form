import 'server-only';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { createHash, randomBytes } from 'crypto';
import { env } from './env';
import { db } from './db';
import { Admin, Invite } from './models';

export const ADMIN_COOKIE = 'nk_admin';
export const INVESTOR_COOKIE = 'nk_inv';
const key = () => new TextEncoder().encode(env.sessionSecret);

async function sign(payload: Record<string, unknown>, expSeconds: number) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + expSeconds).sign(key());
}
async function verify(token?: string) {
  if (!token) return null;
  try { return (await jwtVerify(token, key())).payload; } catch { return null; }
}

/* ---------- admin ---------- */
export async function startAdminSession(adminId: string, version: number, remember: boolean) {
  const exp = remember ? 30 * 86400 : 12 * 3600;
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, await sign({ sub: adminId, v: version, k: 'admin' }, exp), {
    httpOnly: true, secure: env.secureCookies, sameSite: 'lax', path: '/', ...(remember ? { maxAge: exp } : {}),
  });
}
export async function endAdminSession() { (await cookies()).delete(ADMIN_COOKIE); }

/** The signed-in admin, or null. Checks the session version so a password change signs out old sessions. */
export async function currentAdmin() {
  const p = await verify((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!p || p.k !== 'admin' || typeof p.sub !== 'string') return null;
  await db();
  const a = await Admin.findById(p.sub).lean();
  if (!a || a.sessionVersion !== p.v) return null;
  return a;
}

/* ---------- investor device ---------- */
// A long-lived random id for this browser. An invite is locked to the first browser that verifies it.
export const DEVICE_COOKIE = 'nk_dev';
const hashDevice = (id: string) => createHash('sha256').update(`dev:${id}`).digest('hex');

/** The hash of this browser's device id, or '' if it has none yet. Safe to call while rendering a page. */
export async function currentDeviceHash() {
  const v = (await cookies()).get(DEVICE_COOKIE)?.value;
  return v && /^[A-Za-z0-9_-]{20,64}$/.test(v) ? hashDevice(v) : '';
}

/** Like currentDeviceHash, but gives the browser an id first if it has none. Only in route handlers. */
export async function ensureDeviceHash() {
  const jar = await cookies();
  let v = jar.get(DEVICE_COOKIE)?.value;
  if (!v || !/^[A-Za-z0-9_-]{20,64}$/.test(v)) {
    v = randomBytes(24).toString('base64url');
    jar.set(DEVICE_COOKIE, v, { httpOnly: true, secure: env.secureCookies, sameSite: 'lax', path: '/', maxAge: 365 * 86400 });
  }
  return hashDevice(v);
}

/** True when the invite isn't locked yet, or is locked to this browser. */
export async function deviceAllowed(inv: { deviceHash?: string | null }) {
  return !inv.deviceHash || inv.deviceHash === (await currentDeviceHash());
}

/* ---------- investor ---------- */
// A session cookie (no max age) that also expires after 2 hours: every new visit asks for a fresh OTP.
export async function startInvestorSession(inviteId: string, tokenHash: string) {
  (await cookies()).set(INVESTOR_COOKIE, await sign({ sub: inviteId, t: tokenHash.slice(0, 16), k: 'inv' }, 2 * 3600), {
    httpOnly: true, secure: env.secureCookies, sameSite: 'strict', path: '/',
  });
}
export async function endInvestorSession() { (await cookies()).delete(INVESTOR_COOKIE); }

export async function investorSession(tokenHash: string) {
  const p = await verify((await cookies()).get(INVESTOR_COOKIE)?.value);
  if (!p || p.k !== 'inv' || typeof p.sub !== 'string' || p.t !== tokenHash.slice(0, 16)) return null;
  return p.sub;
}

/** Loads the invite for a token. With `session`, also requires the investor's verified session. */
export async function loadInvite(token: string, opts: { session?: boolean } = {}) {
  const { hashToken } = await import('./crypto');
  await db();
  const th = hashToken(token);
  const inv = await Invite.findOne({ tokenHash: th });
  if (!inv) return { error: 'invalid' as const };
  if (opts.session) {
    const sid = await investorSession(th);
    if (sid !== String(inv._id)) return { error: 'session' as const, invite: inv };
  }
  return { invite: inv, tokenHash: th };
}
