import { fail, json, route } from '@/lib/server/api';
import { openInvite } from '@/lib/server/investor';
import { Invite, logEvent, nextReference } from '@/lib/server/models';
import { categoriesFor, docsFor, validateStep, type KycData } from '@/lib/form-config';
import { buildPdfs, orderUploads } from '@/lib/server/pdf';
import { filePath, readFile, removeFile, saveFile } from '@/lib/server/storage';
import { submittedMail } from '@/lib/server/mail';
import { env } from '@/lib/server/env';
import { clientIp, userAgent } from '@/lib/server/rate-limit';
import { firstName } from '@/lib/format';

type Ctx = { params: Promise<{ token: string }> };
export const maxDuration = 120;

export const POST = route<Ctx>(async (req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  // The investor signs the printed KYC form by hand, so there is no e-signature step.
  const method = 'manual';

  const data = (invite.data || {}) as KycData;
  for (const step of [1, 3, 4]) {
    const errs = validateStep(step, data);
    if (Object.keys(errs).length) return json({ error: 'Some details are missing. Please check this step.', step, errors: errs }, 422);
  }
  if (!categoriesFor(invite.categoryPreset).some((c) => c.key === data.category)) {
    return json({ error: 'Pick who is investing.', step: 1, errors: { category: 'Pick one of the listed options' } }, 422);
  }
  const have = new Set(invite.files.map((f) => f.docKey));
  const missing = docsFor(data).filter((d) => d.required && !have.has(d.key));
  if (missing.length) {
    const bankOnly = missing.every((d) => d.key.startsWith('bank'));
    return json({ error: `Please add: ${missing.map((m) => m.label).join(', ')}.`, step: bankOnly ? 3 : 2 }, 422);
  }

  // one submission at a time
  const locked = await Invite.findOneAndUpdate(
    { _id: invite._id, submittedAt: null, $or: [{ submitLock: null }, { submitLock: { $lt: new Date(Date.now() - 5 * 60_000) } }] },
    { $set: { submitLock: new Date() } },
  );
  if (!locked) fail(409, 'Your application is already being submitted.');

  try {
    const id = String(invite._id);
    const reference = invite.reference || (await nextReference(env.refPrefix));
    const keep = orderUploads(data, invite.files);
    const uploads = await Promise.all(keep.map(async (f) => ({
      docKey: f.docKey, label: f.label || f.docKey, originalName: f.originalName || '', mime: f.mime || '', buf: await readFile(id, f.storedName),
    })));
    const submittedAt = new Date();
    const ip = await clientIp();
    const pdf = await buildPdfs({ reference, data, email: invite.email, submittedAt, signature: { method, ip }, uploads });
    const kycName = await saveFile(id, pdf.kyc, '.pdf', `${reference}.pdf`);
    const docsName = await saveFile(id, pdf.docs, '.pdf', `${reference}-documents.pdf`);

    const dropped = invite.files.filter((f) => !keep.includes(f));
    await Invite.updateOne({ _id: invite._id }, {
      $set: {
        submittedAt, reference, files: keep, otp: [],
        signature: { method, signedAt: submittedAt, ip, userAgent: await userAgent() },
        pdf: { kyc: kycName, kycSize: pdf.kyc.length, kycPages: pdf.kycPages, docs: docsName, docsSize: pdf.docs.length, docsPages: pdf.docsPages },
        step: 5,
      },
      $unset: { submitLock: 1, returnedAt: 1, returnNote: 1 },
    });
    for (const f of dropped) await removeFile(id, f.storedName);
    const corrected = !!invite.returnedAt;
    await logEvent(invite._id, 'submitted', corrected ? `${invite.name} corrected and resubmitted their KYC` : `${invite.name} submitted their KYC (to be signed by hand)`);

    try {
      const attach = pdf.kyc.length <= 8 * 1024 * 1024;
      await submittedMail({ to: invite.email, name: invite.name, reference, corrected, pdfPath: attach ? filePath(id, kycName) : undefined });
      await logEvent(invite._id, 'emailed', attach ? 'KYC PDF emailed to investor' : 'Confirmation emailed to investor (PDF too large to attach)');
    } catch (e) {
      console.error('submitted mail failed', e);
      await logEvent(invite._id, 'mail-failed', 'Could not email the confirmation to the investor');
    }
    return json({ reference, pages: pdf.kycPages, size: pdf.kyc.length, firstName: firstName(data.name || invite.name) });
  } catch (e) {
    await Invite.updateOne({ _id: invite._id }, { $unset: { submitLock: 1 } });
    throw e;
  }
});
