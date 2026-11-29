import { body, fail, json, route } from '@/lib/server/api';
import { checkOtp, openInvite } from '@/lib/server/investor';
import { Invite, getSettings, logEvent, nextReference } from '@/lib/server/models';
import { docsFor, validateStep, type KycData } from '@/lib/form-config';
import { buildPdfs, orderUploads } from '@/lib/server/pdf';
import { filePath, readFile, removeFile, saveFile, sniff } from '@/lib/server/storage';
import { submittedMail } from '@/lib/server/mail';
import { env } from '@/lib/server/env';
import { clientIp, userAgent } from '@/lib/server/rate-limit';
import { firstName } from '@/lib/format';

type Ctx = { params: Promise<{ token: string }> };
export const maxDuration = 120;

export const POST = route<Ctx>(async (req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  const b = await body<{ method?: string; signature?: string; typedName?: string; code?: string }>(req);
  const settings = await getSettings();
  const method = b.method === 'typed' ? 'typed' : 'drawn';
  if (method === 'typed' && !settings.signTyped) fail(400, 'Typed signatures are turned off. Please draw your signature.');
  if (method === 'drawn' && !settings.signDrawn) fail(400, 'Drawn signatures are turned off. Please type your name.');

  const data = (invite.data || {}) as KycData;
  for (const step of [1, 3, 4]) {
    const errs = validateStep(step, data);
    if (Object.keys(errs).length) return json({ error: 'Some details are missing. Please check this step.', step, errors: errs }, 422);
  }
  const have = new Set(invite.files.map((f) => f.docKey));
  const missing = docsFor(data).filter((d) => d.required && !have.has(d.key));
  if (missing.length) {
    const bankOnly = missing.every((d) => d.key.startsWith('bank'));
    return json({ error: `Please add: ${missing.map((m) => m.label).join(', ')}.`, step: bankOnly ? 3 : 2 }, 422);
  }

  // signature image
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(b.signature || '');
  if (!m) fail(400, 'Please sign before you submit.');
  const png = Buffer.from(m![1], 'base64');
  if (png.length > 800_000 || sniff(png) !== 'image/png') fail(400, 'Please sign again.');
  const typedName = (b.typedName || '').trim().slice(0, 120);
  if (method === 'typed') {
    if (!typedName) fail(400, 'Type your full name to sign.');
    await checkOtp(invite, 'sign', b.code);
    await invite.save();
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
    const pdf = await buildPdfs({ reference, data, email: invite.email, submittedAt, signature: { method, png, typedName, ip }, uploads });
    const sigName = await saveFile(id, png, '.png', 'signature.png');
    const kycName = await saveFile(id, pdf.kyc, '.pdf', `${reference}.pdf`);
    const docsName = await saveFile(id, pdf.docs, '.pdf', `${reference}-documents.pdf`);

    const dropped = invite.files.filter((f) => !keep.includes(f));
    await Invite.updateOne({ _id: invite._id }, {
      $set: {
        submittedAt, reference, files: keep, otp: [],
        signature: { method, typedName: method === 'typed' ? typedName : undefined, file: sigName, signedAt: submittedAt, ip, userAgent: await userAgent() },
        pdf: { kyc: kycName, kycSize: pdf.kyc.length, kycPages: pdf.kycPages, docs: docsName, docsSize: pdf.docs.length, docsPages: pdf.docsPages },
        step: 5,
      },
      $unset: { submitLock: 1 },
    });
    for (const f of dropped) await removeFile(id, f.storedName);
    await logEvent(invite._id, 'submitted', `${invite.name} signed (${method === 'typed' ? 'typed name + OTP' : 'drawn signature'}) and submitted their KYC`);

    try {
      const attach = pdf.kyc.length <= 8 * 1024 * 1024;
      await submittedMail({ to: invite.email, name: invite.name, reference, pdfPath: attach ? filePath(id, kycName) : undefined });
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
