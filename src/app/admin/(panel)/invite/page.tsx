import { Head, Page } from '@/components/cms/Page';
import { slotInfo } from '@/lib/server/queries';
import InviteForm from './InviteForm';

export const dynamic = 'force-dynamic';

export default async function InvitePage() {
  const s = await slotInfo();
  return (
    <Page head={<Head crumbs={[{ label: 'Invite links', href: '/admin/invite' }, { label: 'New link' }]} title="Create invite link" icon="link" />}>
      <section><InviteForm used={s.used} max={s.max} defaultDays={s.settings.defaultValidityDays} /></section>
    </Page>
  );
}
