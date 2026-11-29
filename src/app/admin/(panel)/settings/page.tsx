import { I } from '@/components/Icons';
import { Head, Page } from '@/components/cms/Page';
import { slotInfo } from '@/lib/server/queries';
import { PasswordForm, SettingsForm } from './Forms';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const s = await slotInfo();
  return (
    <Page head={<Head crumbs={[{ label: 'Settings' }]} title="Settings" icon="gear"
      actions={<button className="btn primary" type="submit" form="settingsForm"><I id="check" />Save changes</button>} />}>
      <section>
        <div className="two-col">
          <SettingsForm used={s.used} initial={{ maxInvestors: s.settings.maxInvestors, defaultValidityDays: s.settings.defaultValidityDays, signDrawn: s.settings.signDrawn, signTyped: s.settings.signTyped }} />
          <PasswordForm />
        </div>
      </section>
    </Page>
  );
}
