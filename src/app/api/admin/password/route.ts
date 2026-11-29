import bcrypt from 'bcryptjs';
import { body, fail, json, requireAdmin, route } from '@/lib/server/api';
import { Admin } from '@/lib/server/models';
import { startAdminSession } from '@/lib/server/session';

export const POST = route(async (req) => {
  const admin = await requireAdmin();
  const { current, next, confirm } = await body<{ current?: string; next?: string; confirm?: string }>(req);
  if (!(await bcrypt.compare(String(current || ''), admin.passwordHash))) fail(400, 'Current password is wrong.');
  if (!next || next.length < 8) fail(400, 'New password needs at least 8 characters.');
  if (next !== confirm) fail(400, "The new passwords don't match.");
  const version = (admin.sessionVersion || 1) + 1;
  await Admin.updateOne({ _id: admin._id }, { passwordHash: await bcrypt.hash(next!, 12), sessionVersion: version });
  await startAdminSession(String(admin._id), version, false);
  return json({ ok: true });
});
