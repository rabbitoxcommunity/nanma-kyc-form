import { fail, route } from '@/lib/server/api';
import { openInvite } from '@/lib/server/investor';
import { readFile } from '@/lib/server/storage';

type Ctx = { params: Promise<{ token: string }> };
export const GET = route<Ctx>(async (_req, { params }) => {
  const { invite } = await openInvite((await params).token, { session: true, allowSubmitted: true });
  if (!invite.submittedAt || !invite.pdf?.kyc) fail(404, 'Not ready');
  const buf = await readFile(String(invite._id), invite.pdf!.kyc!);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${invite.reference}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
});
