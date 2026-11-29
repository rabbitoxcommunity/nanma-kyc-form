import Link from 'next/link';
import { I } from '@/components/Icons';
import { LinkPending } from '@/components/ui/LinkPending';
import { Head, Page } from '@/components/cms/Page';
import { ActionButton } from '@/components/cms/Actions';
import { allRows, recentEvents, slotInfo } from '@/lib/server/queries';
import { STATUS_TINT, STEPS } from '@/lib/status';
import { crore, fmtRelative, fmtShort, initials, relDay } from '@/lib/format';

export const dynamic = 'force-dynamic';

const GROUPS: [string, string[]][] = [
  ['Individual – Resident', ['ind']], ['NRI / OCI', ['nri']], ['Company', ['co']], ['Partnership / LLP', ['firm', 'llp']], ['HUF / Trust', ['huf', 'trust']],
];

export default async function Dashboard() {
  const [rows, slots, events] = await Promise.all([allRows(), slotInfo(), recentEvents(8)]);
  const done = rows.filter((r) => r.status === 'done');
  const prog = rows.filter((r) => r.status === 'prog');
  const waiting = rows.filter((r) => ['sent', 'exp', 'rev'].includes(r.status));
  const invited = rows.length;
  const funnel: [string, number][] = [
    ['Invited', invited],
    ['Opened and verified email', rows.filter((r) => r.status === 'done' || r.status === 'prog' || r.step > 0).length],
    ['Submitted', done.length],
    ['Verified by LLP', done.filter((r) => r.verified).length],
  ];
  const total = done.reduce((a, r) => a + r.contribution, 0);
  const pius = done.reduce((a, r) => a + r.pius, 0);
  const week = Date.now() + 7 * 86400_000;
  const expiring = rows.filter((r) => (r.status === 'sent' || r.status === 'prog') && new Date(r.expiresAt).getTime() < week)
    .sort((a, b) => +new Date(a.expiresAt) - +new Date(b.expiresAt)).slice(0, 5);
  const review = done.filter((r) => !r.verified).sort((a, b) => +new Date(b.submittedAt!) - +new Date(a.submittedAt!));
  const recentlyVerified = done.filter((r) => r.verified).sort((a, b) => +new Date(b.verifiedAt!) - +new Date(a.verifiedAt!)).slice(0, 2);
  const reviewList = [...review.slice(0, 4).map((r) => [r, `Submitted ${relDay(r.submittedAt!)}`] as const),
    ...recentlyVerified.map((r) => [r, `Verified ${relDay(r.verifiedAt!)}`] as const)].slice(0, 5);

  return (
    <Page head={<Head title="Dashboard" icon="home" actions={<Link className="btn primary" href="/admin/invite"><LinkPending /><I id="plus" />Create invite link</Link>} />}>
      <section id="dash">
        <div className="stats">
          <div className="stat"><small>Slots used</small><b className="tnum">{slots.used} <span>/ {slots.max}</span></b><div className="mini"><i style={{ width: `${Math.min(100, (slots.used / Math.max(1, slots.max)) * 100)}%` }} /></div></div>
          <div className="stat"><small>Submitted</small><b className="tnum">{done.length}</b></div>
          <div className="stat"><small>In progress</small><b className="tnum">{prog.length}</b></div>
          <div className="stat"><small>Waiting or expired</small><b className="tnum">{waiting.length}</b></div>
        </div>
        <div className="dgrid">
          <div className="card pad span2">
            <div className="chead"><h3 className="gtitle" style={{ margin: 0 }}><span className="n"><I id="chart" /></span>Where investors are</h3><span className="muted">{invited} invited</span></div>
            <div className="funnel">{funnel.map((f, i) => (
              <div className="frow" key={f[0]}><span className="fl">{f[0]}</span><span className="fbar"><i style={{ width: `${invited ? (f[1] / invited) * 100 : 0}%`, opacity: 1 - i * 0.13 }} /></span><b className="tnum">{f[1]}</b></div>
            ))}</div>
          </div>
          <div className="card pad">
            <div className="chead"><h3 className="gtitle" style={{ margin: 0 }}><span className="n"><I id="bank" /></span>Proposed capital</h3></div>
            <div className="bignum tnum">{crore(total)}</div>
            <p className="muted" style={{ margin: '2px 0 16px' }}>from {done.length} submitted · {pius} PIUs</p>
            <ul className="catlist">{GROUPS.map(([label, keys]) => {
              const g = done.filter((r) => keys.includes(r.category || ''));
              return <li key={label}><span>{label}</span><em className="tnum">{g.length}</em><b className="tnum">{crore(g.reduce((a, r) => a + r.contribution, 0))}</b></li>;
            })}</ul>
          </div>
          <div className="card pad">
            <div className="chead"><h3 className="gtitle" style={{ margin: 0 }}><span className="n"><I id="clock" /></span>Links expiring this week</h3></div>
            {expiring.length ? <ul className="mini-list">{expiring.map((r) => (
              <li key={r.id}><Link href={`/admin/investors/${r.id}`}><span className="ini sm" style={{ background: STATUS_TINT[r.status][0], color: STATUS_TINT[r.status][1] }}>{initials(r.name)}</span>
                <span className="t"><b>{r.name}</b><small>{r.status === 'prog' ? `Step ${Math.max(1, r.step)} of 5` : 'Not opened'} · closes {fmtShort(r.expiresAt)}</small></span></Link>
                <ActionButton id={r.id} action="extend" name={r.name} className="btn ghost sm">Extend</ActionButton></li>
            ))}</ul> : <p className="muted" style={{ margin: 0 }}>No open links close in the next 7 days.</p>}
          </div>
          <div className="card pad">
            <div className="chead"><h3 className="gtitle" style={{ margin: 0 }}><span className="n"><I id="check" /></span>Ready to review</h3><span className="muted">{review.length} waiting</span></div>
            {reviewList.length ? <ul className="mini-list">{reviewList.map(([r, sub]) => (
              <li key={r.id}><Link href={`/admin/investors/${r.id}`}><span className="ini sm" style={{ background: '#EAF0FC', color: '#1446AE' }}>{initials(r.name)}</span><span className="t"><b>{r.name}</b><small>{sub}</small></span></Link>
                <Link className="btn ghost sm" href={`/admin/investors/${r.id}`}><LinkPending />Open</Link></li>
            ))}</ul> : <p className="muted" style={{ margin: 0 }}>Nothing to review yet.</p>}
            <Link className="morelink" href="/admin/investors?f=done">See all submitted <I id="arrowr" /></Link>
          </div>
          <div className="card pad">
            <div className="chead"><h3 className="gtitle" style={{ margin: 0 }}><span className="n"><I id="bell" /></span>Recent activity</h3></div>
            {events.length ? <ul className="timeline">{events.map((e) => (
              <li key={String(e._id)}>{e.invite ? <Link href={`/admin/investors/${e.invite}`}>{e.message}</Link> : e.message}<small>{fmtRelative(e.at)}</small></li>
            ))}</ul> : <p className="muted" style={{ margin: 0 }}>Activity shows here once you send links.</p>}
          </div>
        </div>
      </section>
    </Page>
  );
}
