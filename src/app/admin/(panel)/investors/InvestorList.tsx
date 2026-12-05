'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { I } from '@/components/Icons';
import { STATUS_LABEL, STATUS_TINT, type Status } from '@/lib/status';
import { initials } from '@/lib/format';

type R = { id: string; name: string; email: string; pan: string; reference: string; status: Status; verified: boolean; category: string; exp: string; left: string };
const FILTERS: [string, string][] = [['all', 'All'], ['done', 'Submitted'], ['ver', 'Verified'], ['ret', 'Returned'], ['prog', 'In progress'], ['sent', 'Link sent'], ['exp', 'Expired']];
const PAGE = 25;
const match = (r: R, f: string) => f === 'all' || (f === 'ver' ? r.verified : r.status === f || (f === 'exp' && r.status === 'rev'));

export default function InvestorList({ rows, initialFilter }: { rows: R[]; initialFilter: string }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState(FILTERS.some((x) => x[0] === initialFilter) ? initialFilter : 'all');
  const [n, setN] = useState(PAGE);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => match(r, f) && [r.name, r.email, r.pan, r.reference].some((x) => x.toLowerCase().includes(s)));
  }, [rows, f, q]);
  return (
    <div className="card">
      <div className="tools">
        <label className="search"><I id="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }} placeholder="Search name, email, PAN or reference" aria-label="Search investors" /></label>
        <div className="filters">{FILTERS.map(([k, l]) => (
          <button key={k} className={f === k ? 'on' : ''} onClick={() => { setF(k); setN(PAGE); }}>{l}<span>{rows.filter((r) => match(r, k)).length}</span></button>
        ))}</div>
      </div>
      <div className="thead cols"><span>Investor</span><span className="c-cat">Category</span><span>Status</span><span className="c-exp">Link expires</span><span /></div>
      {shown.slice(0, n).map((p) => {
        const t = STATUS_TINT[p.status];
        return (
          <div className="row" key={p.id}>
            <Link className="rowhead cols" href={`/admin/investors/${p.id}`}>
              <span className="who"><span className="ini" style={{ background: t[0], color: t[1] }}>{initials(p.name)}</span><span style={{ minWidth: 0 }}><b>{p.name}</b><small>{p.email}{p.reference ? ` · ${p.reference}` : ''}</small></span></span>
              <span className="cat c-cat">{p.category}</span>
              <span>{p.verified ? <span className="badge b-done">Verified</span> : <span className={`badge ${STATUS_LABEL[p.status][0]}`}>{STATUS_LABEL[p.status][1]}</span>}</span>
              <span className="exp c-exp tnum">{p.exp}<small>{p.left}</small></span>
              <span className="chev"><I id="arrowr" /></span>
            </Link>
          </div>
        );
      })}
      {!shown.length ? <p className="empty">{rows.length ? 'No investors match.' : <>No investors yet. <Link className="link" href="/admin/invite">Create the first invite link</Link>.</>}</p> : null}
      <div className="listfoot"><span>Showing {Math.min(n, shown.length)} of {shown.length} investors</span>
        {n < shown.length ? <button className="btn ghost sm" onClick={() => setN(n + PAGE)}>Load more</button> : null}</div>
    </div>
  );
}
