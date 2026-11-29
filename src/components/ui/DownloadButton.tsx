'use client';
import { useState } from 'react';

const nameFrom = (cd: string | null, fallback: string) => {
  if (!cd) return fallback;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (star) return decodeURIComponent(star[1]);
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  return plain ? plain[1] : fallback;
};

/** A download link that shows the button spinner until the file has arrived. */
export function DownloadButton({ href, className = 'btn ghost', children, style }: {
  href: string; className?: string; children: React.ReactNode; style?: React.CSSProperties;
}) {
  const [busy, setBusy] = useState(false);
  const run = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch(href, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nameFrom(r.headers.get('content-disposition'), href.split('/').pop()?.split('?')[0] || 'download');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      // Let the browser handle it (and show the server's message) if the fetch route fails.
      window.location.href = href;
    } finally { setBusy(false); }
  };
  return <a className={className} href={href} onClick={run} aria-busy={busy} aria-disabled={busy || undefined} style={style}>{children}</a>;
}
