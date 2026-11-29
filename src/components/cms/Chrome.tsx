'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { I } from '../Icons';
import { api } from '@/lib/client';

const NavCtx = createContext<{ open: boolean; setOpen: (v: boolean) => void }>({ open: false, setOpen: () => {} });

const NAV = [
  { href: '/admin', key: 'dashboard', label: 'Dashboard', icon: 'home' },
  { href: '/admin/investors', key: 'investors', label: 'Investors', icon: 'users' },
  { href: '/admin/invite', key: 'invite', label: 'Invite links', icon: 'link' },
  { href: '/admin/documents', key: 'documents', label: 'Documents', icon: 'stack' },
];

function active(path: string) {
  if (path.startsWith('/admin/investors')) return 'investors';
  if (path.startsWith('/admin/invite')) return 'invite';
  if (path.startsWith('/admin/documents')) return 'documents';
  if (path.startsWith('/admin/settings')) return 'settings';
  return 'dashboard';
}

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <NavCtx.Provider value={{ open, setOpen }}>{children}</NavCtx.Provider>;
}

export function Drawer({ email }: { email: string }) {
  const { open, setOpen } = useContext(NavCtx);
  const path = usePathname();
  const router = useRouter();
  const on = active(path);
  useEffect(() => setOpen(false), [path, setOpen]);
  const [out, setOut] = useState(false);
  const signOut = async () => {
    if (out) return;
    setOut(true);
    await api('/api/admin/logout', 'POST', {}).catch(() => {});
    router.replace('/admin/login');
    router.refresh();
  };
  return (
    <div className={`drawer${open ? ' open' : ''}`}>
      <div className="scrim" onClick={() => setOpen(false)} />
      <nav className="sheet" aria-label="Main">
        <div className="logo"><svg><use href="#logo" /></svg><div><b>NANMA MALL</b><small>KYC Admin</small></div></div>
        <div className="cap">Manage</div>
        {NAV.map((n) => (
          <Link key={n.key} href={n.href} className={on === n.key ? 'on' : ''}><I id={n.icon} />{n.label}</Link>
        ))}
        <div className="cap" style={{ marginTop: 14 }}>Account</div>
        <Link href="/admin/settings" className={on === 'settings' ? 'on' : ''}><I id="gear" />Settings</Link>
        <div className="foot">Signed in as {email}
          <a href="#" onClick={(e) => { e.preventDefault(); signOut(); }} aria-busy={out} style={{ padding: '10px 0', marginTop: 6 }}>{out ? <span className="spin" aria-hidden="true" /> : <I id="logout" />}{out ? 'Signing out…' : 'Sign out'}</a>
        </div>
      </nav>
    </div>
  );
}

export function MobileBar({ initials }: { initials: string }) {
  const { setOpen } = useContext(NavCtx);
  return (
    <div className="bar">
      <button className="menu-btn" aria-label="Open menu" onClick={() => setOpen(true)}><I id="menu" /></button>
      <div className="logo"><svg><use href="#logo" /></svg><div><b>NANMA MALL</b><small>KYC Admin</small></div></div>
      <div className="me"><span>LLP Admin</span><div className="av">{initials}</div></div>
    </div>
  );
}
