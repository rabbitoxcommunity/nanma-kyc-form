import { body, fail, json, requireAdmin, route } from '@/lib/server/api';
import { Settings } from '@/lib/server/models';

export const PUT = route(async (req) => {
  await requireAdmin();
  const b = await body<{ maxInvestors?: number; defaultValidityDays?: number; signDrawn?: boolean; signTyped?: boolean }>(req);
  const max = Math.floor(Number(b.maxInvestors));
  if (!(max >= 1 && max <= 10000)) fail(400, 'Maximum investors must be between 1 and 10,000.');
  const days = Number(b.defaultValidityDays);
  if (![3, 7, 15, 30].includes(days)) fail(400, 'Pick a default link validity.');
  if (!b.signDrawn && !b.signTyped) fail(400, 'At least one signing method must stay on.');
  await Settings.updateOne({ _id: 'app' }, { maxInvestors: max, defaultValidityDays: days, signDrawn: !!b.signDrawn, signTyped: !!b.signTyped }, { upsert: true });
  return json({ ok: true });
});
