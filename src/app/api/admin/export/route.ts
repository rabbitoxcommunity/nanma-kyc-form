import { requireAdmin, route } from '@/lib/server/api';
import { Invite } from '@/lib/server/models';
import { STATUS_LABEL, statusOf } from '@/lib/status';
import { categoryLabel, commAddressOf, residentialLabel, receivingAccount, type KycData } from '@/lib/form-config';
import { fmtDate, fmtDateTime } from '@/lib/format';

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formulas
  return `"${s.replace(/"/g, '""')}"`;
};

export const GET = route(async () => {
  await requireAdmin();
  const list = await Invite.find().sort({ createdAt: -1 }).lean();
  const head = ['Reference', 'Name', 'Email', 'Mobile', 'Status', 'Verified by LLP', 'Category', 'PAN', 'Date of birth', 'Permanent address', 'Communication address', 'Residential status',
    'Contribution (INR)', 'PIUs', 'Source of funds', 'Nominee', 'Nominee relationship', 'Nominee email', 'Nominee mobile', 'Pays from: bank', 'Pays from: account', 'Pays from: IFSC/SWIFT',
    'Receives into: bank', 'Receives into: account', 'Receives into: IFSC', 'Invited', 'Link expires', 'Submitted', 'Documents'];
  const rows = list.map((i) => {
    const d = (i.data || {}) as KycData;
    const r = receivingAccount(d);
    return [i.reference, i.name, i.email, i.mobile, STATUS_LABEL[statusOf(i)][1], i.verifiedAt ? fmtDate(i.verifiedAt) : '', d.category ? categoryLabel(d.category) : '', d.pan, d.dob,
      d.address, commAddressOf(d), d.residentialStatus ? residentialLabel(d.residentialStatus) : '', d.contribution, d.pius, (d.sources || []).join('; '), d.nomineeName, d.nomineeRelation, d.nomineeEmail, d.nomineeMobile,
      d.b1?.bank, d.b1?.account, d.b1?.ifsc, r.bank, r.account, r.ifsc, fmtDateTime(i.createdAt), fmtDateTime(i.expiresAt), i.submittedAt ? fmtDateTime(i.submittedAt) : '', i.submittedAt ? i.files.length : ''];
  });
  const csv = '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  return new Response(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="nanma-kyc-investors-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' },
  });
});
