import { body, json, route } from '@/lib/server/api';
import { checkOtp, openInvite } from '@/lib/server/investor';
import { startInvestorSession } from '@/lib/server/session';
import { logEvent } from '@/lib/server/models';

type Ctx = { params: Promise<{ token: string }> };
export const POST = route<Ctx>(async (req, { params }) => {
  const { invite, tokenHash } = await openInvite((await params).token);
  const { code } = await body<{ code?: string }>(req);
  await checkOtp(invite, 'access', code);
  const first = !invite.emailVerifiedAt;
  if (first) invite.emailVerifiedAt = new Date();
  invite.lastVerifiedAt = new Date();
  if (!invite.step) invite.step = 1;
  await invite.save();
  await startInvestorSession(String(invite._id), tokenHash);
  if (first) await logEvent(invite._id, 'verified', `${invite.name} opened the link and verified their email`);
  return json({ ok: true });
});
