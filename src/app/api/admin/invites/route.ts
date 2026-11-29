import { body, fail, json, requireAdmin, route, str } from '@/lib/server/api';
import { Invite, getSettings, logEvent } from '@/lib/server/models';
import { hashToken, newToken } from '@/lib/server/crypto';
import { issueLink, slotsUsed } from '@/lib/server/invites';
import { CATEGORIES } from '@/lib/form-config';
import { IST_OFFSET } from '@/lib/format';

export const POST = route(async (req) => {
  await requireAdmin();
  const b = await body<Record<string, string>>(req);
  const name = str(b.name, 200), email = str(b.email, 200)?.toLowerCase(), mobile = str(b.mobile, 30);
  if (!name) fail(400, 'Enter the investor or entity name.');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email.');
  if (!mobile || mobile.replace(/\D/g, '').length < 8) fail(400, 'Enter the mobile number with country code.');
  const category = CATEGORIES.some((c) => c.key === b.category) ? b.category : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') || !/^\d{2}:\d{2}$/.test(b.time || '')) fail(400, 'Pick when the link expires.');
  const expiresAt = new Date(`${b.date}T${b.time}:00${IST_OFFSET}`);
  if (!(expiresAt.getTime() > Date.now() + 60 * 60_000)) fail(400, 'The expiry must be at least an hour from now.');
  if (expiresAt.getTime() > Date.now() + 366 * 86400_000) fail(400, 'The expiry must be within a year.');

  const s = await getSettings();
  if ((await slotsUsed()) >= s.maxInvestors) fail(400, `All ${s.maxInvestors} investor slots are used. Raise the total in Settings.`);
  const open = await Invite.findOne({ email, submittedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }).lean();
  if (open) fail(400, `${email} already has an open link. Open their page to resend it.`);

  const inv = await Invite.create({ name, email, mobile, categoryPreset: category, tokenHash: hashToken(newToken()), expiresAt, data: category ? { category } : {} });
  let link: string;
  try {
    link = await issueLink(inv);
  } catch (e) {
    console.error(e);
    await logEvent(inv._id, 'mail-failed', `Link created for ${name}, but the email could not be sent`);
    return json({ id: String(inv._id), link: null, error: 'The link was created, but the email could not be sent. Check the SMTP settings, then use Resend link on the investor page.' }, 200);
  }
  await logEvent(inv._id, 'invited', `Link sent to ${name}`);
  return json({ id: String(inv._id), link });
});
