import '@/styles/cms.css';
import { redirect } from 'next/navigation';
import { IconSprite } from '@/components/Icons';
import { Drawer, NavProvider } from '@/components/cms/Chrome';
import { ToastProvider } from '@/components/cms/Toast';
import { ConfirmProvider } from '@/components/ui/Confirm';
import { currentAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Nanma Mall KYC Admin' };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect('/admin/login');
  return (
    <ToastProvider>
      <ConfirmProvider>
      <NavProvider>
        <IconSprite />
        <div className="shell">
          <Drawer email={admin.email} />
          {children}
        </div>
      </NavProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
