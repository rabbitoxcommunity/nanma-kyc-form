import { json, route } from '@/lib/server/api';
import { endAdminSession } from '@/lib/server/session';

export const POST = route(async () => {
  await endAdminSession();
  return json({ ok: true });
});
