import { body, fail, json, requireAdmin, route, str } from '@/lib/server/api';
import { Invite, getSettings, logEvent } from '@/lib/server/models';
import { issueLink } from '@/lib/server/invites';
import { askDocsMail } from '@/lib/server/mail';
import { statusOf } from '@/lib/status';

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  await requireAdmin();
  const id = (await params).id;
  if (!/^[a-f0-9]{24}$/.test(id)) fail(404, 'Not found');
  const inv = await Invite.findById(id);
  if (!inv) fail(404, 'Not found');
  const b = await body<{ action?: string; note?: string; message?: string }>(req);
  const st = statusOf(inv!);
  const done = st === 'done';

  switch (b.action) {
    case 'resend':
    case 'remind': {
      if (done) fail(400, 'This investor has already submitted.');
      const s = await getSettings();
      // An expired or revoked link gets a fresh validity period.
      const expiresAt = st === 'exp' || st === 'rev' ? new Date(Date.now() + s.defaultValidityDays * 86400_000) : undefined;
      if (st === 'rev') inv!.revokedAt = undefined;
      // A new link starts unlocked, so the investor can open it on any device once.
      inv!.deviceHash = undefined; inv!.deviceLockedAt = undefined;
      await issueLink(inv!, { reminder: b.action === 'remind', expiresAt });
      await logEvent(inv!._id, 'invited', b.action === 'remind' ? `Reminder sent to ${inv!.name}` : `New link sent to ${inv!.name}`);
      return json({ ok: true, message: b.action === 'remind' ? 'Reminder sent' : st === 'exp' || st === 'rev' ? 'New link sent' : 'Link sent again' });
    }
    case 'extend': {
      if (done) fail(400, 'This investor has already submitted.');
      const base = Math.max(Date.now(), new Date(inv!.expiresAt).getTime());
      inv!.expiresAt = new Date(base + 7 * 86400_000);
      await inv!.save();
      await logEvent(inv!._id, 'extended', `Link for ${inv!.name} extended by 7 days`);
      return json({ ok: true, message: 'Link extended by 7 days' });
    }
    case 'resetdevice': {
      if (done) fail(400, 'This investor has already submitted.');
      inv!.deviceHash = undefined; inv!.deviceLockedAt = undefined;
      await inv!.save();
      await logEvent(inv!._id, 'device-reset', `Device lock for ${inv!.name}'s link reset`);
      return json({ ok: true, message: 'Device reset. The link will lock to the next device that verifies.' });
    }
    case 'revoke': {
      if (done) fail(400, 'This investor has already submitted.');
      inv!.revokedAt = new Date();
      await inv!.save();
      await logEvent(inv!._id, 'revoked', `Link for ${inv!.name} revoked`);
      return json({ ok: true, message: 'Link revoked' });
    }
    case 'verify':
    case 'unverify': {
      if (!done) fail(400, 'Only submitted applications can be verified.');
      inv!.verifiedAt = b.action === 'verify' ? new Date() : undefined;
      await inv!.save();
      await logEvent(inv!._id, 'verified-llp', b.action === 'verify' ? `${inv!.name} marked as verified` : `${inv!.name} marked as not verified`);
      return json({ ok: true, message: b.action === 'verify' ? 'Marked as verified' : 'Verification removed' });
    }
    case 'note': {
      inv!.note = str(b.note, 4000) || '';
      await inv!.save();
      return json({ ok: true, message: 'Note saved' });
    }
    case 'return': {
      if (!done) fail(400, 'Only submitted applications can be returned.');
      const note = str(b.message, 2000);
      if (!note) fail(400, 'Write what the investor should correct.');
      const s = await getSettings();
      // Reopen the form with everything they filled in and uploaded. The last PDF stays viewable until they submit again.
      inv!.submittedAt = undefined; inv!.verifiedAt = undefined; inv!.revokedAt = undefined;
      inv!.returnedAt = new Date(); inv!.returnNote = note!; inv!.returnCount = (inv!.returnCount || 0) + 1;
      inv!.deviceHash = undefined; inv!.deviceLockedAt = undefined;
      await issueLink(inv!, { expiresAt: new Date(Date.now() + s.defaultValidityDays * 86400_000) });
      await logEvent(inv!._id, 'returned', `Returned to ${inv!.name} for corrections: ${note}`);
      return json({ ok: true, message: 'Returned to the investor with a new link' });
    }
    case 'askdocs': {
      const message = str(b.message, 2000);
      if (!message) fail(400, 'Write what the investor should send.');
      await askDocsMail({ to: inv!.email, name: inv!.name, message: message!, reference: inv!.reference || undefined });
      await logEvent(inv!._id, 'askdocs', `Asked ${inv!.name} for more documents`);
      return json({ ok: true, message: 'Email sent to the investor' });
    }
  }
  fail(400, 'Unknown action');
  return json({});
});
