import Link from 'next/link';
import { I } from '@/components/Icons';
import { LinkPending } from '@/components/ui/LinkPending';
import { DownloadButton } from '@/components/ui/DownloadButton';
import { Head, Page } from '@/components/cms/Page';
import { allRows } from '@/lib/server/queries';
import { categoryLabel } from '@/lib/form-config';
import { fmtDate } from '@/lib/format';
import { leftLabel } from '@/lib/status';
import InvestorList from './InvestorList';

export const dynamic = 'force-dynamic';

export default async function Investors({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const rows = (await allRows()).map((r) => ({
    id: r.id, name: r.name, email: r.email, pan: r.pan || '', reference: r.reference || '', status: r.status, verified: r.verified,
    category: r.category ? categoryLabel(r.category) : 'Not chosen yet', exp: fmtDate(r.expiresAt),
    left: leftLabel({ expiresAt: r.expiresAt, submittedAt: r.submittedAt, revokedAt: r.status === 'rev' ? new Date() : null }),
  }));
  return (
    <Page head={<Head crumbs={[{ label: 'Investors' }]} title="Investors" icon="users" actions={<>
      <DownloadButton className="btn ghost" href="/api/admin/export"><I id="download" />Export</DownloadButton>
      <Link className="btn primary" href="/admin/invite"><LinkPending /><I id="plus" />Create invite link</Link></>} />}>
      <section><InvestorList rows={rows} initialFilter={f || 'all'} /></section>
    </Page>
  );
}
