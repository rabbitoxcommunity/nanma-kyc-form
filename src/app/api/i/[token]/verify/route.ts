import { body, json, route } from '@/lib/server/api';
import { fail } from '@/lib/server/api';
import { DEVICE_IN_USE, checkOtp, openInvite } from '@/lib/server/investor';
import { ensureDeviceHash, startInvestorSession } from '@/lib/server/session';
import { Invite, logEvent } from '@/lib/server/models';

type Ctx = { params: Promise<{ token: string }> };
export const POST = route<Ctx>(async (req, { params }) => {
  const { invite, tokenHash } = await openInvite((await params).token);
  const { code } = await body<{ code?: string }>(req);
  await checkOtp(invite, 'access', code);
  // Lock the link to this browser on its first verification (atomic, so two browsers can't both win).
  const dev = await ensureDeviceHash();
  if (!invite.deviceHash) {
    const r = await Invite.updateOne({ _id: invite._id, $or: [{ deviceHash: { $exists: false } }, { deviceHash: null }, { deviceHash: '' }] }, { $set: { deviceHash: dev, deviceLockedAt: new Date() } });
    if (!r.modifiedCount) fail(423, DEVICE_IN_USE);
  } else if (invite.deviceHash !== dev) fail(423, DEVICE_IN_USE);
  const first = !invite.emailVerifiedAt;
  if (first) invite.emailVerifiedAt = new Date();
  invite.lastVerifiedAt = new Date();
  if (!invite.step) invite.step = 1;
  await invite.save();
  await startInvestorSession(String(invite._id), tokenHash);
  if (first) await logEvent(invite._id, 'verified', `${invite.name} opened the link and verified their email`);
  return json({ ok: true });
});
