import { json, route } from '@/lib/server/api';
import { openInvite, sendOtp } from '@/lib/server/investor';

type Ctx = { params: Promise<{ token: string }> };
export const POST = route<Ctx>(async (_req, { params }) => {
  const { invite } = await openInvite((await params).token);
  return json(await sendOtp(invite, 'access'));
});
