import { fail, json, route } from '@/lib/server/api';
import { openInvite, sendOtp } from '@/lib/server/investor';
import { getSettings } from '@/lib/server/models';

type Ctx = { params: Promise<{ token: string }> };
export const POST = route<Ctx>(async (_req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  if (!(await getSettings()).signTyped) fail(400, 'Typed signatures are turned off.');
  return json(await sendOtp(invite, 'sign'));
});
