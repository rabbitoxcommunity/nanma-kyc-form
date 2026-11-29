import { fail, requireAdmin, route } from '@/lib/server/api';
import { Invite } from '@/lib/server/models';
import { readFile } from '@/lib/server/storage';

type Ctx = { params: Promise<{ id: string; kind: string }> };
export const GET = route<Ctx>(async (req, { params }) => {
  await requireAdmin();
  const { id, kind } = await params;
  if (!/^[a-f0-9]{24}$/.test(id) || !['kyc', 'docs'].includes(kind)) fail(404, 'Not found');
  const inv = await Invite.findById(id).lean();
  const name = kind === 'kyc' ? inv?.pdf?.kyc : inv?.pdf?.docs;
  if (!inv || !name) fail(404, 'Not found');
  const buf = await readFile(id, name!);
  const dl = new URL(req.url).searchParams.has('download');
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
});
