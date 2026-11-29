import { body, json, route } from '@/lib/server/api';
import { openInvite, publicFiles } from '@/lib/server/investor';
import { cleanData } from '@/lib/server/clean';
import { Invite, getSettings, logEvent } from '@/lib/server/models';
import { STEPS } from '@/lib/status';

type Ctx = { params: Promise<{ token: string }> };


export const GET = route<Ctx>(async (_req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  const s = await getSettings();
  return json({
    data: invite.data || {},
    step: invite.step || 1,
    files: publicFiles(invite.files),
    email: invite.email,
    categoryPreset: invite.categoryPreset || '',
    sign: { drawn: s.signDrawn, typed: s.signTyped },
  });
});

export const PUT = route<Ctx>(async (req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  const b = await body<{ data?: unknown; step?: number }>(req);
  const step = Math.min(5, Math.max(1, Math.floor(Number(b.step) || 1)));
  const advanced = step > (invite.step || 0);
  await Invite.updateOne({ _id: invite._id }, { $set: { data: cleanData(b.data) }, $max: { step } });
  if (advanced && step > 1) await logEvent(invite._id, 'step', `${invite.name} reached ${STEPS[step - 1]}`);
  return json({ ok: true, savedAt: new Date().toISOString() });
});
