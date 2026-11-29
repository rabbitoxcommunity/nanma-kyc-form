'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { I } from '@/components/Icons';
import { DownloadButton } from '@/components/ui/DownloadButton';
import { initials, mb } from '@/lib/format';

type R = { id: string; name: string; cat: string; files: number; size: number; sub: string };
const PAGE = 25;

export default function DocList({ rows }: { rows: R[] }) {
  const [q, setQ] = useState('');
  const [n, setN] = useState(PAGE);
  const shown = useMemo(() => rows.filter((r) => (r.name + r.cat).toLowerCase().includes(q.toLowerCase())), [rows, q]);
  return (
    <div className="card">
      <div className="tools"><label className="search"><I id="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }} placeholder="Search investor" aria-label="Search documents" /></label></div>
      <div>
        {shown.slice(0, n).map((r) => (
          <div className="drow" key={r.id}>
            <Link className="who" href={`/admin/investors/${r.id}`}><span className="ini" style={{ background: '#EAF0FC', color: '#1446AE' }}>{initials(r.name)}</span><span style={{ minWidth: 0 }}><b>{r.name}</b><small>{r.cat}</small></span></Link>
            <div className="dinfo"><span className="pdfico">PDF</span><span><b className="tnum">{r.files} documents · {mb(r.size)}</b><small className="muted">Submitted {r.sub}</small></span></div>
            <div className="dbtns">
              <a className="btn primary sm" href={`/api/admin/invites/${r.id}/pdf/docs`} target="_blank" rel="noopener"><I id="stack" />Open PDF</a>
              <DownloadButton className="btn ghost sm" href={`/api/admin/invites/${r.id}/pdf/docs?download=1`}><I id="download" />Download</DownloadButton>
            </div>
          </div>
        ))}
        {!shown.length ? <p className="empty">{rows.length ? 'No investors match.' : 'Merged PDFs show here once investors submit.'}</p> : null}
      </div>
      <div className="listfoot"><span>Showing {Math.min(n, shown.length)} of {shown.length}{q ? ` matching (${rows.length} submitted)` : ' submitted investors'}. Every submission includes all required documents, merged into one PDF.</span>
        {n < shown.length ? <button type="button" className="btn ghost sm" onClick={() => setN(n + PAGE)}>Load more</button> : null}</div>
    </div>
  );
}
