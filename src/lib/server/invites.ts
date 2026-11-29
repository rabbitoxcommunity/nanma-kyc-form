import 'server-only';
import { Invite, logEvent } from './models';
import { hashToken, newToken } from './crypto';
import { inviteMail } from './mail';
import { env } from './env';
import { fmtDateTime } from '../format';

/** Slots count every invite that was not revoked. */
export const slotsUsed = () => Invite.countDocuments({ revokedAt: null });

export const inviteLink = (token: string) => `${env.appUrl}/i/${token}`;

/** Gives the invite a fresh token (the old link stops working) and emails it. */
export async function issueLink(inv: InstanceType<typeof Invite>, opts: { reminder?: boolean; expiresAt?: Date } = {}) {
  const token = newToken();
  inv.tokenHash = hashToken(token);
  if (opts.expiresAt) inv.expiresAt = opts.expiresAt;
  inv.set('otp', []);
  await inv.save();
  const link = inviteLink(token);
  await inviteMail({ to: inv.email, name: inv.name, link, closes: fmtDateTime(inv.expiresAt), reminder: opts.reminder });
  return link;
}

export { logEvent };
