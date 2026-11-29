import 'server-only';
import { db } from './db';
import { Event, Invite, getSettings } from './models';
import { statusOf, type Status } from '../status';
import type { KycData } from '../form-config';

export type Row = {
  id: string; name: string; email: string; mobile: string; status: Status; verified: boolean; category?: string; pan?: string;
  expiresAt: Date; createdAt: Date; submittedAt?: Date | null; verifiedAt?: Date | null; step: number; files: number;
  contribution: number; pius: number; reference?: string | null; docsSize?: number | null; kycPages?: number | null;
};

export async function allRows(): Promise<Row[]> {
  await db();
  const list = await Invite.find({}, { otp: 0, otpSends: 0, tokenHash: 0, note: 0 }).sort({ createdAt: -1 }).lean();
  return list.map((i) => {
    const d = (i.data || {}) as KycData;
    return {
      id: String(i._id), name: i.name, email: i.email, mobile: i.mobile, status: statusOf(i), verified: !!i.verifiedAt,
      category: d.category || i.categoryPreset || undefined, pan: d.pan, expiresAt: i.expiresAt, createdAt: i.createdAt as Date,
      submittedAt: i.submittedAt, verifiedAt: i.verifiedAt, step: i.step || 0, files: i.files.length,
      contribution: Number(d.contribution) || 0, pius: Number(d.pius) || 0, reference: i.reference, docsSize: i.pdf?.docsSize, kycPages: i.pdf?.kycPages,
    };
  });
}

export async function slotInfo() {
  await db();
  const s = await getSettings();
  const used = await Invite.countDocuments({ revokedAt: null });
  return { max: s.maxInvestors, used, left: Math.max(0, s.maxInvestors - used), settings: s };
}

export async function recentEvents(limit = 8) {
  await db();
  return Event.find({ type: { $nin: ['admin-login'] } }).sort({ at: -1 }).limit(limit).lean();
}
