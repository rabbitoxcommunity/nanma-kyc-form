import archiver from 'archiver';
import { PassThrough, Readable } from 'stream';
import { requireAdmin, route } from '@/lib/server/api';
import { Invite } from '@/lib/server/models';
import { filePath } from '@/lib/server/storage';

export const maxDuration = 300;

export const GET = route(async () => {
  await requireAdmin();
  const list = await Invite.find({ submittedAt: { $ne: null }, 'pdf.docs': { $exists: true } }).sort({ submittedAt: -1 }).lean();
  const zip = archiver('zip', { store: true }); // PDFs are already compressed
  const out = new PassThrough();
  zip.pipe(out);
  for (const i of list) {
    const safeName = i.name.replace(/[^\w .-]+/g, '').trim().slice(0, 60) || 'investor';
    zip.file(filePath(String(i._id), i.pdf!.docs!), { name: `${i.reference} - ${safeName}.pdf` });
  }
  zip.finalize();
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="nanma-kyc-documents-${new Date().toISOString().slice(0, 10)}.zip"`, 'Cache-Control': 'no-store' },
  });
});
