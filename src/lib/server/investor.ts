import 'server-only';
import { fail } from './api';
import { deviceAllowed, loadInvite } from './session';
import { hashOtp, newOtp, safeEqual } from './crypto';
import { otpMail } from './mail';
import { limit, clientIp } from './rate-limit';
import { statusOf } from '../status';
import type { Invite } from './models';

type InviteHydrated = InstanceType<typeof Invite>;

/** Loads an open invite for an investor request. Fails with a clear message otherwise. */
export async function openInvite(token: string, opts: { session?: boolean; allowSubmitted?: boolean } = {}) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) fail(404, "This link isn't valid.");
  const ip = await clientIp();
  if (!limit(`tok:${ip}`, 300, 15 * 60_000)) fail(429, 'Too many requests. Please wait a few minutes.');
  const r = await loadInvite(token, opts);
  if (r.error === 'invalid') fail(404, "This link isn't valid.");
  const inv = r.invite!;
  const st = statusOf(inv);
  if (st === 'rev') fail(404, "This link isn't valid.");
  if (st === 'done' && !opts.allowSubmitted) fail(409, 'This application has already been submitted.');
  if (st === 'exp') fail(410, 'This link has expired. Please ask the LLP for a new one.');
  if (!(await deviceAllowed(inv))) fail(423, DEVICE_IN_USE);
  if (r.error === 'session') fail(401, 'Your session ended. Please verify your email again.');
  return { invite: inv as InviteHydrated, tokenHash: r.tokenHash! };
}

export const DEVICE_IN_USE = 'This link is already in use on another device. If that was you, continue on that device, or ask Nanma Mall Thodupuzha LLP to reset the link.';

const OTP_TTL = 10 * 60_000;
const RESEND_GAP = 45_000;

export async function sendOtp(inv: InviteHydrated, purpose: 'access' | 'sign') {
  const now = Date.now();
  const ip = await clientIp();
  if (!limit(`otp-ip:${ip}`, 20, 3600_000)) fail(429, 'Too many codes requested. Please try again later.');
  const recent = (inv.otpSends || []).filter((d) => now - new Date(d).getTime() < 3600_000);
  if (recent.length >= 6) fail(429, 'Too many codes sent in the last hour. Please try again later.');
  const prev = inv.otp.find((o) => o.purpose === purpose);
  if (prev?.sentAt && now - new Date(prev.sentAt).getTime() < RESEND_GAP) {
    return { wait: Math.ceil((RESEND_GAP - (now - new Date(prev.sentAt).getTime())) / 1000) };
  }
  const code = newOtp();
  const entry = { purpose, codeHash: hashOtp(String(inv._id), purpose, code), expiresAt: new Date(now + OTP_TTL), attempts: 0, sentAt: new Date(now) };
  inv.set('otp', [...inv.otp.filter((o) => o.purpose !== purpose), entry]);
  inv.set('otpSends', [...recent, new Date(now)]);
  await inv.save();
  await otpMail({ to: inv.email, code, purpose });
  return { wait: RESEND_GAP / 1000 };
}

/** Checks a code. Five wrong tries uses up the code. Clears it on success. */
export async function checkOtp(inv: InviteHydrated, purpose: 'access' | 'sign', code: unknown) {
  const o = inv.otp.find((x) => x.purpose === purpose);
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) fail(400, 'Enter the 6-digit code.');
  if (!o || !o.codeHash || !o.expiresAt) fail(400, 'Please ask for a new code.');
  if (new Date(o!.expiresAt!).getTime() < Date.now()) fail(400, 'This code has expired. Please ask for a new one.');
  if ((o!.attempts || 0) >= 5) fail(429, 'Too many wrong tries. Please ask for a new code.');
  if (!safeEqual(o!.codeHash!, hashOtp(String(inv._id), purpose, code as string))) {
    o!.attempts = (o!.attempts || 0) + 1;
    inv.markModified('otp');
    await inv.save();
    const left = 5 - o!.attempts;
    fail(400, left > 0 ? `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Please ask for a new code.');
  }
  inv.set('otp', inv.otp.filter((x) => x.purpose !== purpose));
}

export const publicFiles = (files: { _id?: unknown; docKey: string; originalName?: string | null; size?: number | null; mime?: string | null }[]) =>
  files.map((f) => ({ id: String(f._id), docKey: f.docKey, name: f.originalName, size: f.size, mime: f.mime }));
