import Link from 'next/link';
import { I } from '../Icons';
import { MobileBar } from './Chrome';

type Crumb = { label: string; href?: string };

export function Head({ crumbs = [], title, icon, actions, lead }: { crumbs?: Crumb[]; title: React.ReactNode; icon?: string; actions?: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <div className={`head${lead ? ' dhead' : ''}`}>
      <div className="ht">
        {lead ?? (icon ? <span className="hicon"><I id={icon} /></span> : null)}
        <div style={{ minWidth: 0 }}>
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/admin">KYC Admin</Link>
            {crumbs.map((c, i) => (
              <span key={i} style={{ display: 'contents' }}><span>/</span>{c.href ? <Link href={c.href}>{c.label}</Link> : c.label}</span>
            ))}
          </nav>
          <h1>{title}</h1>
        </div>
      </div>
      {actions ? <div className={`act${lead ? ' dact' : ''}`}>{actions}</div> : null}
    </div>
  );
}

export function Page({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="band">
        <div className="wrap">
          <MobileBar initials="NM" />
          {head}
        </div>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
