import bcrypt from 'bcryptjs';
import { body, fail, json, route } from '@/lib/server/api';
import { Admin, logEvent } from '@/lib/server/models';
import { startAdminSession } from '@/lib/server/session';
import { clientIp, limit } from '@/lib/server/rate-limit';

export const POST = route(async (req) => {
  const { email, password, remember } = await body<{ email?: string; password?: string; remember?: boolean }>(req);
  const ip = await clientIp();
  const e = String(email || '').toLowerCase().trim();
  if (!limit(`login-ip:${ip}`, 10, 15 * 60_000) || !limit(`login:${e}`, 8, 15 * 60_000)) fail(429, 'Too many tries. Please wait 15 minutes.');
  const admin = await Admin.findOne({ email: e });
  const ok = admin && (await bcrypt.compare(String(password || ''), admin.passwordHash));
  if (!ok) fail(401, 'Email or password is wrong.');
  await startAdminSession(String(admin!._id), admin!.sessionVersion, !!remember);
  await logEvent(null, 'admin-login', `Admin signed in from ${ip}`);
  return json({ ok: true });
});
