import { I } from '@/components/Icons';
import { DownloadButton } from '@/components/ui/DownloadButton';
import { Head, Page } from '@/components/cms/Page';
import { allRows } from '@/lib/server/queries';
import { categoryLabel } from '@/lib/form-config';
import { fmtDate } from '@/lib/format';
import DocList from './DocList';

export const dynamic = 'force-dynamic';

export default async function Documents() {
  const rows = (await allRows()).filter((r) => r.status === 'done')
    .sort((a, b) => +new Date(b.submittedAt!) - +new Date(a.submittedAt!))
    .map((r) => ({ id: r.id, name: r.name, cat: categoryLabel(r.category), files: r.files, size: r.docsSize || 0, sub: fmtDate(r.submittedAt) }));
  return (
    <Page head={<Head crumbs={[{ label: 'Documents' }]} title="Documents" icon="stack"
      actions={rows.length ? <DownloadButton className="btn ghost" href="/api/admin/documents-zip"><I id="download" />Download all</DownloadButton> : null} />}>
      <section><DocList rows={rows} /></section>
    </Page>
  );
}
