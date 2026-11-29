import { fail, requireAdmin, route } from '@/lib/server/api';
import { Invite } from '@/lib/server/models';
import { readFile } from '@/lib/server/storage';

type Ctx = { params: Promise<{ id: string }> };
export const GET = route<Ctx>(async (_req, { params }) => {
  await requireAdmin();
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) fail(404, 'Not found');
  const inv = await Invite.findById(id).lean();
  if (!inv?.signature?.file) fail(404, 'Not found');
  const buf = await readFile(id, inv!.signature!.file!);
  return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } });
});
