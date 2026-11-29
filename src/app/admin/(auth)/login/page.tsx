import '@/styles/cms.css';
import { redirect } from 'next/navigation';
import { FullLogo, IconSprite } from '@/components/Icons';
import { currentAdmin } from '@/lib/server/session';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in · Nanma Mall KYC Admin' };

export default async function LoginPage() {
  if (await currentAdmin()) redirect('/admin');
  return (
    <>
      <IconSprite />
      <div className="auth">
        <aside className="auth-brand">
          <FullLogo className="auth-logo" />
          <p>Investor KYC admin for Nanma Mall Thodupuzha LLP</p>
        </aside>
        <div className="auth-main">
          <FullLogo className="auth-mark" />
          <LoginForm />
          <p className="auth-foot">© {new Date().getFullYear()} Nanma Mall Thodupuzha LLP</p>
        </div>
      </div>
    </>
  );
}
