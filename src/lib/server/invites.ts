import 'server-only';
import { Invite, logEvent } from './models';
import { hashToken, newToken } from './crypto';
import { inviteMail, returnMail } from './mail';
import { env } from './env';
import { fmtDateTime } from '../format';

/** Slots count every invite that was not revoked. */
export const slotsUsed = () => Invite.countDocuments({ revokedAt: null });

export const inviteLink = (token: string) => `${env.appUrl}/i/${token}`;

/** Gives the invite a fresh token (the old link stops working) and emails it.
 *  A form returned for corrections gets the correction email, with the LLP's note, instead of the invitation. */
export async function issueLink(inv: InstanceType<typeof Invite>, opts: { reminder?: boolean; expiresAt?: Date } = {}) {
  const token = newToken();
  inv.tokenHash = hashToken(token);
  if (opts.expiresAt) inv.expiresAt = opts.expiresAt;
  inv.set('otp', []);
  await inv.save();
  const link = inviteLink(token);
  const closes = fmtDateTime(inv.expiresAt);
  if (inv.returnedAt) await returnMail({ to: inv.email, name: inv.name, link, closes, note: inv.returnNote || '', reference: inv.reference || undefined, reminder: opts.reminder });
  else await inviteMail({ to: inv.email, name: inv.name, link, closes, reminder: opts.reminder });
  return link;
}

export { logEvent };
