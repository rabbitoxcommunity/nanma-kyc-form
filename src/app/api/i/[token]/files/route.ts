import { fail, json, route } from '@/lib/server/api';
import { openInvite, publicFiles } from '@/lib/server/investor';
import { ALLOWED_UPLOAD_TYPES, DOCS_BY_CATEGORY, DOCS_EVERY, DOC_BANK1, DOC_BANK2, MAX_UPLOAD_BYTES } from '@/lib/form-config';
import { extFor, removeFile, saveFile, sniff } from '@/lib/server/storage';
import { checkPdf } from '@/lib/server/pdf';
import { limit } from '@/lib/server/rate-limit';
import { Invite } from '@/lib/server/models';

type Ctx = { params: Promise<{ token: string }> };
const ALL_DOCS = [...DOCS_EVERY, ...Object.values(DOCS_BY_CATEGORY).flatMap((c) => c.docs), DOC_BANK1, DOC_BANK2];

export const POST = route<Ctx>(async (req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  if (!limit(`up:${invite._id}`, 120, 3600_000)) fail(429, 'Too many uploads. Please wait a little.');
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) fail(413, 'Too large. Files must be 3 MB or less.');
  const form = await req.formData().catch(() => fail(400, 'Upload failed. Please try again.'));
  const docKey = String(form!.get('docKey') || '');
  const file = form!.get('file');
  const def = ALL_DOCS.find((d) => d.key === docKey);
  if (!def) fail(400, 'Unknown document');
  if (!(file instanceof File)) fail(400, 'Choose a file to upload');
  const f = file as File;
  if (f.size > MAX_UPLOAD_BYTES) fail(413, 'Too large. Files must be 3 MB or less, so upload a smaller file.');
  if (!f.size) fail(400, 'This file is empty.');
  const buf = Buffer.from(await f.arrayBuffer());
  const mime = sniff(buf);
  if (!mime || !(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(mime)) fail(415, 'Only PDF, JPG or PNG files can be uploaded.');
  if (mime === 'application/pdf') await checkPdf(buf).catch((e) => fail(422, (e as Error).message));

  const stored = await saveFile(String(invite._id), buf, extFor(mime!));
  // Atomic updates, so uploads running at the same time can't overwrite each other.
  const before = await Invite.findOneAndUpdate({ _id: invite._id }, { $pull: { files: { docKey } } });
  const after = await Invite.findOneAndUpdate({ _id: invite._id }, {
    $push: { files: { docKey, label: def!.label, originalName: (f.name || 'upload').slice(0, 120), storedName: stored, size: buf.length, mime, uploadedAt: new Date() } },
  }, { new: true });
  for (const o of before?.files.filter((x) => x.docKey === docKey) || []) await removeFile(String(invite._id), o.storedName);
  return json({ files: publicFiles(after!.files) });
});

export const DELETE = route<Ctx>(async (req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true });
  const docKey = new URL(req.url).searchParams.get('docKey');
  const before = await Invite.findOneAndUpdate({ _id: invite._id }, { $pull: { files: { docKey } } });
  for (const o of before?.files.filter((x) => x.docKey === docKey) || []) await removeFile(String(invite._id), o.storedName);
  const after = await Invite.findById(invite._id, { files: 1 }).lean();
  return json({ files: publicFiles(after!.files) });
});
