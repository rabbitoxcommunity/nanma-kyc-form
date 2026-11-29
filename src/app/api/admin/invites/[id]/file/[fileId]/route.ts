import { fail, requireAdmin, route } from '@/lib/server/api';
import { Invite } from '@/lib/server/models';
import { readFile } from '@/lib/server/storage';

type Ctx = { params: Promise<{ id: string; fileId: string }> };
export const GET = route<Ctx>(async (_req, { params }) => {
  await requireAdmin();
  const { id, fileId } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) fail(404, 'Not found');
  const inv = await Invite.findById(id).lean();
  const f = inv?.files.find((x) => String(x._id) === fileId);
  if (!inv || !f) fail(404, 'Not found');
  const buf = await readFile(id, f!.storedName);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': f!.mime || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${encodeURIComponent(f!.originalName || 'file')}"`,
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; object-src 'self'",
    },
  });
});
