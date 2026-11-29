import { json, route } from '@/lib/server/api';
import { IFSC_RE } from '@/lib/form-config';
import { clientIp, limit } from '@/lib/server/rate-limit';

type Ctx = { params: Promise<{ code: string }> };
const cache = new Map<string, string | null>();

// Looks up the bank and branch for an Indian IFSC, using Razorpay's free public IFSC API.
export const GET = route<Ctx>(async (_req, { params }) => {
  const code = (await params).code.toUpperCase();
  if (!IFSC_RE.test(code)) return json({ bank: null });
  if (cache.has(code)) return json({ bank: cache.get(code) });
  if (!limit(`ifsc:${await clientIp()}`, 60, 3600_000)) return json({ bank: null });
  try {
    const r = await fetch(`https://ifsc.razorpay.com/${code}`, { signal: AbortSignal.timeout(3500) });
    const bank = r.ok ? ((await r.json()) as { BANK?: string; BRANCH?: string }) : null;
    const label = bank?.BANK ? `${bank.BANK}${bank.BRANCH ? ', ' + bank.BRANCH : ''}` : null;
    cache.set(code, label);
    return json({ bank: label });
  } catch {
    return json({ bank: null });
  }
});
